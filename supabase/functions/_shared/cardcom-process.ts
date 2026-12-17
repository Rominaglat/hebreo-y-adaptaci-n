// What happens when a Cardcom webhook arrives. All I/O goes through Deps, so the
// flow is tested with fakes; cardcom-webhook/index.ts supplies the real ones.

import {
  DAY_MS, GRACE_DAYS, addMonths, dateOf, decideCharge, decideRecurring, parseCharge, parsePurchase, parseRecurring, planForAmount, semesterEnd,
  type ChargeReport, type Plan, type Subscription,
} from './cardcom.ts';
import { paymentFailedEmail, purchaseEmail } from './cardcom-emails.ts';
import type { RenderedEmail } from './lifecycle-templates.ts';

export interface StoredSubscription extends Subscription { payer_email: string; full_name: string | null }
export interface PortalUser { id: string; email: string; full_name: string | null; phone: string | null }

export interface Deps {
  now: Date;
  siteUrl: string;
  findByEmail(email: string): Promise<PortalUser | null>;
  /** Exactly one live account with this phone, else null. */
  findByPhone(phone: string): Promise<PortalUser | null>;
  currentLimit(userId: string): Promise<string | null>;
  /** users.create: makes the account (and sends the invite) or updates an existing one. */
  grantAccess(i: { email: string; fullName: string; phone: string | null; accessHours: number | null }): Promise<{ userId: string; isNew: boolean }>;
  saveSubscription(row: Record<string, unknown>): Promise<void>;
  findSubscription(recurringId: string | null, accountId: string | null): Promise<StoredSubscription | null>;
  updateSubscription(id: string, patch: Record<string, unknown>): Promise<void>;
  setAccessLimit(userId: string, until: Date | null): Promise<void>;
  sendMail(to: string, mail: RenderedEmail): Promise<void>;
}

export interface Outcome { status: 'done' | 'ignored' | 'needs_attention'; note: string; plan?: Plan['id'] }

export async function processPurchase(raw: Record<string, unknown>, d: Deps): Promise<Outcome> {
  const p = parsePurchase(raw);
  if (!p.approved) return { status: 'ignored', note: 'payment_not_approved' };
  const plan = planForAmount(p.amount, p.product);
  if (!plan) return { status: 'needs_attention', note: `unknown_amount:${p.amount ?? 'missing'}` };
  if (!p.email) return { status: 'needs_attention', note: 'missing_email' };

  // Existing students often pay with another address. Match by phone before
  // creating a second, empty account for the same person.
  let existing = await d.findByEmail(p.email);
  let note = 'ok';
  if (!existing && p.phone) {
    existing = await d.findByPhone(p.phone);
    if (existing) note = 'matched_by_phone';
  }

  let until: Date | null = null;
  if (plan.kind === 'semester') {
    const limit = existing ? dateOf(await d.currentLimit(existing.id)) : null;
    until = semesterEnd(d.now, limit);
  }
  const accessHours = until ? Math.ceil((until.getTime() + GRACE_DAYS * DAY_MS - d.now.getTime()) / 3_600_000) : null;
  // A first month at a lower price: no access limit (Cardcom keeps charging monthly),
  // only the date the price changes, for the notice and for a cancellation inside it.
  if (!until && plan.introMonths) until = addMonths(d.now, plan.introMonths);

  const portalEmail = existing?.email ?? p.email;
  const fullName = existing?.full_name ?? p.fullName ?? p.email;
  const granted = await d.grantAccess({ email: portalEmail, fullName, phone: existing?.phone ?? p.phone, accessHours });

  await d.saveSubscription({
    deal_number: p.dealNumber,
    user_id: granted.userId,
    payer_email: p.email,
    full_name: p.fullName,
    phone: p.phone,
    plan: plan.id,
    amount: p.amount,
    recurring_id: p.recurringId,
    account_id: p.accountId,
    status: 'active',
    started_at: d.now.toISOString(),
    promo_ends_at: until?.toISOString() ?? null,
  });

  // Access is already open; a failed confirmation must not look like a failed purchase.
  try {
    await d.sendMail(p.email, purchaseEmail({
      fullName, plan, isNewUser: granted.isNew, portalEmail, promoEndsAt: until, siteUrl: d.siteUrl,
    }));
  } catch (e) {
    console.error('[cardcom] confirmation email failed:', e);
    return { status: 'needs_attention', note: 'access_open_but_confirmation_email_failed', plan: plan.id };
  }
  // Without the standing-order id, a later cancellation cannot be matched to this student.
  if (!p.recurringId) return { status: 'needs_attention', note: 'access_open_but_no_recurring_order', plan: plan.id };
  return { status: 'done', note, plan: plan.id };
}

export async function processRecurring(raw: Record<string, unknown>, d: Deps): Promise<Outcome> {
  const charge = parseCharge(raw);
  if (charge) return processCharge(charge, d);
  const change = parseRecurring(raw);
  const sub = await d.findSubscription(change.recurringId, change.accountId);
  if (!sub) {
    // The order is created a moment before the purchase webhook is processed, so
    // only a cancellation of an unknown order is worth a person's time.
    return change.active === false
      ? { status: 'needs_attention', note: 'cancelled_order_not_linked_to_a_student' }
      : { status: 'ignored', note: 'unknown_order' };
  }
  const decision = decideRecurring(sub, change, d.now);
  if (decision.accessUntil !== undefined && sub.user_id) await d.setAccessLimit(sub.user_id, decision.accessUntil);
  if (Object.keys(decision.patch).length) await d.updateSubscription(sub.id, decision.patch);
  if (decision.attention) return { status: 'needs_attention', note: decision.attention };
  return { status: 'done', note: change.active === false ? 'cancelled' : 'updated', plan: sub.plan };
}

async function processCharge(charge: ChargeReport, d: Deps): Promise<Outcome> {
  if (charge.result === 'pending') return { status: 'ignored', note: 'charge_pending' };
  const sub = await d.findSubscription(charge.recurringId, charge.accountId);
  if (!sub) {
    return charge.result === 'failed'
      ? { status: 'needs_attention', note: 'failed_charge_not_linked_to_a_student' }
      : { status: 'ignored', note: 'unknown_order' };
  }
  const decision = decideCharge(sub, charge.result, d.now);
  if (decision.accessUntil !== undefined && sub.user_id) await d.setAccessLimit(sub.user_id, decision.accessUntil);
  if (Object.keys(decision.patch).length) await d.updateSubscription(sub.id, decision.patch);
  if (!decision.firstFailure) return { status: 'done', note: charge.result === 'paid' ? 'charge_paid' : 'charge_failed_again', plan: sub.plan };

  let note = 'charge_failed_student_notified';
  try {
    await d.sendMail(sub.payer_email, paymentFailedEmail({ fullName: sub.full_name, accessUntil: decision.accessUntil as Date }));
  } catch (e) {
    console.error('[cardcom] failed-charge email failed:', e);
    note = 'charge_failed_student_not_notified';
  }
  // Always raised: Romina may want to call before the week is over.
  return { status: 'needs_attention', note, plan: sub.plan };
}
