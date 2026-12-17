// Cardcom payments → portal access. Pure logic: no network, no database, so
// every money-related decision is covered by cardcom.test.ts.
//
// Two webhooks feed this (both arrive through Make, which forwards them as is):
//   purchase   the payment page, once per successful checkout
//   recurring  the standing order ("הוראת קבע"): RecordType=MasterRecurring on
//              every change to the order, RecordType=DetailRecurring on every
//              charge made or attempted against it
//
// Rule of thumb: when a payload is not understood, nobody gets or loses access.
// The event is stored as needs_attention and a person is told.

export const DAY_MS = 86_400_000;

/** Semester access: 6 months plus a week, so a late first renewal locks nobody out. */
export const SEMESTER_MONTHS = 6;
export const GRACE_DAYS = 7;

export type PlanId = 'mensual_234' | 'mensual_244' | 'mensual_297' | 'semestral' | 'regreso_99' | 'oferta_99';
export interface Plan { id: PlanId; kind: 'monthly' | 'semester'; charged: number; monthlyAfter: number; /** Months at the first price before monthlyAfter (monthly plans). */ introMonths?: number }

// The amount is the only field that tells the pages apart: the 234 and 244 pages
// share one product name.
const PLANS: Plan[] = [
  { id: 'mensual_234', kind: 'monthly', charged: 234, monthlyAfter: 234 },
  { id: 'mensual_244', kind: 'monthly', charged: 244, monthlyAfter: 244 },
  { id: 'mensual_297', kind: 'monthly', charged: 297, monthlyAfter: 297 },
  { id: 'semestral', kind: 'semester', charged: 1485, monthlyAfter: 297 },
  // Win-back offer for former students: first month 99, then their old 244 every month.
  { id: 'regreso_99', kind: 'monthly', charged: 99, monthlyAfter: 244, introMonths: 1 },
  // The same first month for new students from the ads (/oferta), then the regular 297.
  // Its Cardcom item name carries "297"; that is how it is told apart from the 244 one.
  { id: 'oferta_99', kind: 'monthly', charged: 99, monthlyAfter: 297, introMonths: 1 },
];

export function planById(id: PlanId): Plan | null {
  return PLANS.find((p) => p.id === id) ?? null;
}

export function planForAmount(amount: number | null, product: string | null = null): Plan | null {
  if (amount === 99 && product && /297/.test(product)) return planById('oferta_99');
  return PLANS.find((p) => p.charged === amount) ?? null;
}

type Raw = Record<string, unknown>;

/** Case-insensitive lookup; Cardcom mixes `responsecode` with `RecurringOrderID`. */
export function field(raw: Raw, ...names: string[]): string | null {
  const byLower = new Map(Object.entries(raw).map(([k, v]) => [k.toLowerCase(), v]));
  for (const name of names) {
    const v = byLower.get(name.toLowerCase());
    if (v === null || v === undefined || typeof v === 'object') continue;
    const s = String(v).trim();
    if (s) return s;
  }
  return null;
}

/** "1,485.00" → 1485 */
export function amountOf(v: string | null): number | null {
  if (!v) return null;
  const n = Number(v.replace(/[,\s₪]/g, ''));
  return Number.isFinite(n) ? n : null;
}

/** Accepts ISO and Cardcom's dd/MM/yyyy. Anything else is null, never a guess. */
export function dateOf(v: string | null): Date | null {
  if (!v) return null;
  const il = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (il) {
    const [d, m, y] = [Number(il[1]), Number(il[2]), Number(il[3])];
    const date = new Date(Date.UTC(y, m - 1, d, 12));
    return date.getUTCDate() === d && date.getUTCMonth() === m - 1 ? date : null;
  }
  if (!/^\d{4}-\d{2}-\d{2}/.test(v)) return null;
  const date = new Date(v);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function addMonths(from: Date, months: number): Date {
  const d = new Date(from);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}

// Never stored: the card token, the shared secret and national ID.
const DROP = new Set(['token', 'secret', 'cardownerid', 'cardnumber', 'cvv', 'userip', 'cardyear', 'cardmonth', 'lest4numbers']);
export function safePayload(raw: Raw): Raw {
  return Object.fromEntries(Object.entries(raw).filter(([k]) => !DROP.has(k.toLowerCase())));
}

export interface Purchase {
  approved: boolean;
  dealNumber: string | null;
  email: string | null;
  fullName: string | null;
  phone: string | null;
  amount: number | null;
  product: string | null;
  recurringId: string | null;
  accountId: string | null;
}

export function parsePurchase(raw: Raw): Purchase {
  const email = field(raw, 'UserEmail', 'InvEmail')?.toLowerCase() ?? null;
  const code = field(raw, 'responsecode');
  return {
    approved: code !== null && Number(code) === 0,
    dealNumber: field(raw, 'internaldealnumber'),
    email: email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : null,
    fullName: field(raw, 'intTo', 'CardOwnerName'),
    phone: field(raw, 'InvMobile', 'CardOwnerPhone', 'InvPhone'),
    amount: amountOf(field(raw, 'suminfull')),
    product: field(raw, 'ProdName'),
    recurringId: field(raw, 'RecurringOrderID'),
    accountId: field(raw, 'RecurringAccountID', 'AccountId'),
  };
}

export interface RecurringChange {
  recurringId: string | null;
  accountId: string | null;
  active: boolean | null;
  nextBillAt: Date | null;
  chargesMade: number | null;
}

export function parseRecurring(raw: Raw): RecurringChange {
  const active = field(raw, 'IsActive')?.toLowerCase();
  return {
    recurringId: field(raw, 'RecurringId'),
    accountId: field(raw, 'AccountId'),
    active: active === 'true' || active === '1' ? true : active === 'false' || active === '0' ? false : null,
    nextBillAt: dateOf(field(raw, 'NextDateToBill')),
    chargesMade: amountOf(field(raw, 'NumOfPaymentsAlreadyCharged')),
  };
}

/** When a semester purchase ends. Renewing early adds to the days still left. */
export function semesterEnd(now: Date, currentLimit: Date | null): Date {
  const start = currentLimit && currentLimit > now
    ? new Date(Math.max(now.getTime(), currentLimit.getTime() - GRACE_DAYS * DAY_MS))
    : now;
  return addMonths(start, SEMESTER_MONTHS);
}

/** One charge against a standing order. `pending` = still in Cardcom's queue. */
export interface ChargeReport { recurringId: string | null; accountId: string | null; result: 'paid' | 'failed' | 'pending' }

/** null when the payload is about the order itself and not about a charge. */
export function parseCharge(raw: Raw): ChargeReport | null {
  if (field(raw, 'RecordType')?.toLowerCase() !== 'detailrecurring') return null;
  const status = field(raw, 'Status')?.toUpperCase() ?? '';
  // "ResposeCode" is how Cardcom spells it.
  const code = field(raw, 'ResposeCode', 'ResponseCode');
  const declined = code !== null && Number(code) !== 0;
  const result = status === 'SUCCESSFUL' || status === 'PAYBYOTHERE' ? 'paid'
    : status === 'LOSTDEBT' || status === 'DEBTAUTOBILLING' || declined ? 'failed'
    : 'pending';
  return { recurringId: field(raw, 'RecurringId'), accountId: field(raw, 'AccountId'), result };
}

export interface Subscription {
  id: string;
  user_id: string | null;
  plan: PlanId;
  status: 'active' | 'cancelled';
  started_at: string;
  promo_ends_at: string | null;
  next_bill_at: string | null;
  charges_made: number | null;
  payment_failed_at: string | null;
}

export interface RecurringDecision {
  patch: Partial<Subscription> & { last_charge_at?: string; cancelled_at?: string };
  /** undefined = leave access alone, null = remove the limit, Date = close then. */
  accessUntil?: Date | null;
  attention?: string;
}

export function decideRecurring(sub: Subscription, change: RecurringChange, now: Date): RecurringDecision {
  const patch: RecurringDecision['patch'] = {};
  if (change.nextBillAt) patch.next_bill_at = change.nextBillAt.toISOString();

  if (change.active === false) {
    if (sub.status === 'cancelled') return { patch };
    patch.status = 'cancelled';
    patch.cancelled_at = now.toISOString();
    // They keep what they already paid for.
    const promoEnd = dateOf(sub.promo_ends_at);
    const paidUntil = promoEnd && promoEnd > now
      ? promoEnd
      : change.nextBillAt ?? dateOf(sub.next_bill_at);
    if (!paidUntil) return { patch, attention: 'cancelled_without_end_date' };
    return { patch, accessUntil: paidUntil > now ? paidUntil : now };
  }

  // A missing baseline counts as zero: wrongly keeping access open for someone who
  // pays is harmless, wrongly closing it is not.
  const charged = change.chargesMade !== null && change.chargesMade > (sub.charges_made ?? 0);
  if (change.chargesMade !== null) patch.charges_made = change.chargesMade;
  if (charged) patch.last_charge_at = now.toISOString();

  if (change.active === true && sub.status === 'cancelled') {
    return { patch, attention: 'reactivated_after_cancel' };
  }
  // First 297 charge after the promo: the subscription is now an ordinary monthly one.
  const promoEnd = dateOf(sub.promo_ends_at);
  if (charged && sub.plan === 'semestral' && promoEnd && now.getTime() >= promoEnd.getTime() - 3 * DAY_MS) {
    return { patch, accessUntil: null };
  }
  return { patch };
}

/**
 * A failed charge leaves a week to fix the card; Cardcom retries meanwhile. Only
 * the first failure counts, so retries do not keep pushing the deadline.
 */
export function decideCharge(sub: Subscription, result: ChargeReport['result'], now: Date): RecurringDecision & { firstFailure?: boolean } {
  if (result === 'pending' || sub.status === 'cancelled') return { patch: {} };
  const promoEnd = dateOf(sub.promo_ends_at);
  const inPromo = sub.plan === 'semestral' && promoEnd !== null && now.getTime() < promoEnd.getTime() - 3 * DAY_MS;
  if (result === 'failed') {
    if (sub.payment_failed_at || inPromo) return { patch: {} };
    return {
      patch: { payment_failed_at: now.toISOString() },
      accessUntil: new Date(now.getTime() + GRACE_DAYS * DAY_MS),
      firstFailure: true,
    };
  }
  const patch: RecurringDecision['patch'] = { last_charge_at: now.toISOString(), payment_failed_at: null };
  // Inside the six months the end date stands, whatever was charged.
  return inPromo ? { patch } : { patch, accessUntil: null };
}

export type NoticeKind = 'price_change_45d' | 'price_change_21d' | 'renewal_3d';

/**
 * Consumer law (13א) wants written notice 30–60 days before a promotional price
 * ends, and another 21 days before. The windows have slack so a few failed cron
 * days still land inside the legal period.
 */
export function noticeDue(
  sub: Pick<Subscription, 'plan' | 'status' | 'promo_ends_at'> & { notice_45d_at: string | null; notice_21d_at: string | null; notice_3d_at?: string | null },
  now: Date,
): NoticeKind | null {
  const end = dateOf(sub.promo_ends_at);
  if (sub.status !== 'active' || !end) return null;
  const days = (end.getTime() - now.getTime()) / DAY_MS;
  // Win-back: one month at 99, then 244. Romina promised a mail 3 days before.
  if (sub.plan === 'regreso_99' || sub.plan === 'oferta_99') return days <= 3 && days > 0 && !sub.notice_3d_at ? 'renewal_3d' : null;
  if (sub.plan !== 'semestral') return null;
  if (days <= 45 && days > 30 && !sub.notice_45d_at) return 'price_change_45d';
  if (days <= 21 && days > 0 && !sub.notice_21d_at) return 'price_change_21d';
  return null;
}
