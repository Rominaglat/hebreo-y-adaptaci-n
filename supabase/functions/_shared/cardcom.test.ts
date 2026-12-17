import { describe, it, expect, vi } from 'vitest';
import {
  addMonths, amountOf, dateOf, decideRecurring, noticeDue, parseCharge, parsePurchase, parseRecurring, planForAmount, safePayload, semesterEnd, type Subscription,
} from './cardcom.ts';
import { processPurchase, processRecurring, type Deps } from './cardcom-process.ts';
import { priceNoticeEmail, purchaseEmail } from './cardcom-emails.ts';

const NOW = new Date('2026-12-13T10:00:00Z');
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000);
const purchase = (over = {}) => ({
  responsecode: '0', internaldealnumber: '555', UserEmail: 'Ana@Mail.com', intTo: 'Ana Pérez', InvMobile: '050-1234567',
  suminfull: '1485', ProdName: 'Comunidad VIP 2.0 · 6 meses', RecurringOrderID: '20001', RecurringAccountID: '1001',
  Token: 'tok', CardOwnerID: '123', ...over,
});
const sub = (over: Partial<Subscription> = {}): Subscription => ({
  id: 's1', user_id: 'u1', plan: 'semestral', status: 'active', started_at: NOW.toISOString(),
  promo_ends_at: addMonths(NOW, 6).toISOString(), next_bill_at: null, charges_made: 0,
  payment_failed_at: null, ...over,
});
const stored = (over: Partial<Subscription> = {}) => ({ ...sub(over), payer_email: 'ana@mail.com', full_name: 'Ana Pérez' });
const deps = (over: Partial<Deps> = {}): Deps => ({
  now: NOW, siteUrl: 'https://app.test',
  findByEmail: vi.fn(async () => null), findByPhone: vi.fn(async () => null), currentLimit: vi.fn(async () => null),
  grantAccess: vi.fn(async () => ({ userId: 'u1', isNew: true })), saveSubscription: vi.fn(async () => {}),
  findSubscription: vi.fn(async () => null), updateSubscription: vi.fn(async () => {}),
  setAccessLimit: vi.fn(async () => {}), sendMail: vi.fn(async () => {}), ...over,
});

describe('parsing', () => {
  it('reads amounts and both date formats, and refuses to guess', () => {
    expect(amountOf('1,485.00')).toBe(1485);
    expect(amountOf('abc')).toBeNull();
    expect(dateOf('13/06/2027')?.toISOString()).toBe('2027-06-13T12:00:00.000Z');
    expect(dateOf('2027-06-13T00:00:00')).not.toBeNull();
    expect(dateOf('31/02/2027')).toBeNull();
    expect(dateOf('soon')).toBeNull();
  });
  it('tells the pages apart by amount', () => {
    expect([234, 244, 297, 1485, 99].map((a) => planForAmount(a)?.id)).toEqual(['mensual_234', 'mensual_244', 'mensual_297', 'semestral', 'regreso_99']);
    expect(planForAmount(99)).toMatchObject({ kind: 'monthly', monthlyAfter: 244 });
    expect(planForAmount(30)).toBeNull();
    expect(planForAmount(99, 'Comunidad VIP · Tu primer mes a ₪99')?.id).toBe('regreso_99');
    expect(planForAmount(99, 'Comunidad VIP · Primer mes ₪99, luego ₪297')).toMatchObject({ id: 'oferta_99', monthlyAfter: 297 });
  });
  it('a missing response code is not an approval', () => {
    expect(parsePurchase(purchase({ responsecode: '' })).approved).toBe(false);
    expect(parsePurchase(purchase({ responsecode: '33' })).approved).toBe(false);
  });
  it('never stores the card token or the ID number', () => {
    const kept = safePayload(purchase({ Secret: 'x' }));
    for (const k of ['Token', 'CardOwnerID', 'Secret']) expect(kept).not.toHaveProperty(k);
    expect(kept).toHaveProperty('UserEmail');
  });
  it('clamps month ends', () => {
    expect(addMonths(new Date('2026-08-31T10:00:00Z'), 6).toISOString()).toBe('2027-02-28T10:00:00.000Z');
  });
});

describe('purchase', () => {
  it('semester: opens six months plus a week and confirms by mail', async () => {
    const d = deps();
    expect(await processPurchase(purchase(), d)).toMatchObject({ status: 'done', plan: 'semestral' });
    const hours = (addMonths(NOW, 6).getTime() - NOW.getTime()) / 3_600_000 + 7 * 24;
    expect(d.grantAccess).toHaveBeenCalledWith({ email: 'ana@mail.com', fullName: 'Ana Pérez', phone: '050-1234567', accessHours: hours });
    expect(d.saveSubscription).toHaveBeenCalledWith(expect.objectContaining({ plan: 'semestral', recurring_id: '20001', promo_ends_at: addMonths(NOW, 6).toISOString() }));
    expect(d.sendMail).toHaveBeenCalledTimes(1);
  });
  it('monthly: opens without a limit', async () => {
    const d = deps();
    await processPurchase(purchase({ suminfull: '297' }), d);
    expect(d.grantAccess).toHaveBeenCalledWith(expect.objectContaining({ accessHours: null }));
  });
  it('win-back: no access limit, price change a month later, mail promises the 3-day notice', async () => {
    const d = deps({ findByEmail: vi.fn(async () => ({ id: 'u9', email: 'ana@mail.com', full_name: 'Ana Pérez', phone: null })) as Deps['findByEmail'] });
    expect(await processPurchase(purchase({ suminfull: '99' }), d)).toMatchObject({ status: 'done', plan: 'regreso_99' });
    expect(d.grantAccess).toHaveBeenCalledWith(expect.objectContaining({ accessHours: null }));
    expect(d.saveSubscription).toHaveBeenCalledWith(expect.objectContaining({ plan: 'regreso_99', promo_ends_at: addMonths(NOW, 1).toISOString() }));
    const mail = (d.sendMail as ReturnType<typeof vi.fn>).mock.calls[0][1];
    expect(mail.text).toContain('Desde el 13 de enero de 2027: 244 ₪ por mes');
    expect(mail.text).toContain('3 días antes');
  });
  it('win-back cancelled inside the first month keeps access to its end', () => {
    const s = sub({ plan: 'regreso_99', promo_ends_at: day(20).toISOString() });
    expect(decideRecurring(s, { recurringId: '1', accountId: '1', active: false, nextBillAt: day(20), chargesMade: 1 }, NOW).accessUntil).toEqual(day(20));
  });
  it('an early renewal adds to the remaining days', () => {
    const paidUntil = day(20);
    const limit = new Date(paidUntil.getTime() + 7 * 86_400_000);
    expect(semesterEnd(NOW, limit)).toEqual(addMonths(paidUntil, 6));
    expect(semesterEnd(NOW, day(-5))).toEqual(addMonths(NOW, 6));
  });
  it('uses the existing account when the phone matches, instead of a second one', async () => {
    const d = deps({
      findByPhone: vi.fn(async () => ({ id: 'old', email: 'viejo@mail.com', full_name: 'Ana P', phone: '0501234567' })),
      grantAccess: vi.fn(async () => ({ userId: 'old', isNew: false })),
    });
    expect((await processPurchase(purchase({ suminfull: '244' }), d)).note).toBe('matched_by_phone');
    expect(d.grantAccess).toHaveBeenCalledWith(expect.objectContaining({ email: 'viejo@mail.com', fullName: 'Ana P' }));
    const [to, mail] = (d.sendMail as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(to).toBe('ana@mail.com');
    expect(mail.text).toContain('viejo@mail.com');
  });
  it.each([
    ['declined', { responsecode: '33' }, 'ignored'],
    ['a 30 ₪ test', { suminfull: '30' }, 'needs_attention'],
    ['no email', { UserEmail: '' }, 'needs_attention'],
  ])('%s: no access is opened', async (_n, over, status) => {
    const d = deps();
    expect((await processPurchase(purchase(over), d)).status).toBe(status);
    expect(d.grantAccess).not.toHaveBeenCalled();
    expect(d.sendMail).not.toHaveBeenCalled();
  });
  it('flags, but does not fail, when the mail fails or the order id is missing', async () => {
    expect(await processPurchase(purchase(), deps({ sendMail: vi.fn(async () => { throw new Error('x'); }) })))
      .toMatchObject({ status: 'needs_attention', note: 'access_open_but_confirmation_email_failed' });
    expect(await processPurchase(purchase({ RecurringOrderID: '' }), deps()))
      .toMatchObject({ status: 'needs_attention', note: 'access_open_but_no_recurring_order' });
  });
});

describe('standing order changes', () => {
  const change = (over = {}) => ({ recurringId: '20001', accountId: '1001', active: true as boolean | null, nextBillAt: null as Date | null, chargesMade: null as number | null, ...over });
  it('cancelling keeps what was already paid for', () => {
    expect(decideRecurring(sub(), change({ active: false, nextBillAt: day(3) }), NOW).accessUntil).toEqual(addMonths(NOW, 6));
    expect(decideRecurring(sub({ plan: 'mensual_297', promo_ends_at: null }), change({ active: false, nextBillAt: day(12) }), NOW).accessUntil).toEqual(day(12));
  });
  it('cancelling with no known date closes nothing and asks a person', () => {
    const r = decideRecurring(sub({ plan: 'mensual_244', promo_ends_at: null }), change({ active: false }), NOW);
    expect(r.accessUntil).toBeUndefined();
    expect(r.attention).toBe('cancelled_without_end_date');
  });
  it('the first 297 charge after the promo removes the limit, even with no baseline', () => {
    const ending = { promo_ends_at: day(-1).toISOString() };
    expect(decideRecurring(sub(ending), change({ chargesMade: 1 }), NOW).accessUntil).toBeNull();
    expect(decideRecurring(sub({ ...ending, charges_made: null }), change({ chargesMade: 1 }), NOW).accessUntil).toBeNull();
  });
  it('an update without a new charge leaves access alone', () => {
    expect(decideRecurring(sub({ promo_ends_at: day(-1).toISOString(), charges_made: 1 }), change({ chargesMade: 1 }), NOW).accessUntil).toBeUndefined();
    expect(decideRecurring(sub(), change({ active: null }), NOW)).toEqual({ patch: {} });
  });
  it('a repeated cancellation does nothing more', () => {
    expect(decideRecurring(sub({ status: 'cancelled' }), change({ active: false }), NOW).accessUntil).toBeUndefined();
  });
  it('an unknown order is only raised when it was cancelled', async () => {
    expect((await processRecurring({ RecurringId: '9', IsActive: 'True' }, deps())).status).toBe('ignored');
    expect((await processRecurring({ RecurringId: '9', IsActive: 'False' }, deps())).status).toBe('needs_attention');
  });
  it('applies a cancellation to the student', async () => {
    const d = deps({ findSubscription: vi.fn(async () => stored({ plan: 'mensual_297', promo_ends_at: null })) });
    expect(await processRecurring({ RecurringId: '20001', IsActive: 'False', NextDateToBill: '01/01/2027' }, d)).toMatchObject({ status: 'done', note: 'cancelled' });
    expect(d.setAccessLimit).toHaveBeenCalledWith('u1', new Date('2027-01-01T12:00:00Z'));
  });
});

describe('charges against the standing order', () => {
  const charge = (over = {}) => ({ RecordType: 'DetailRecurring', RecurringId: '20001', AccountId: '1001', Status: 'SUCCESSFUL', ResposeCode: '0', ...over });
  const failed = charge({ Status: 'PENDINGFORPROCESSING', ResposeCode: '33' });
  const monthly = { plan: 'mensual_297' as const, promo_ends_at: null };
  const withSub = (over: Partial<Subscription>, more: Partial<Deps> = {}) => deps({ findSubscription: vi.fn(async () => stored(over)), ...more });

  it('reads the real order payload Cardcom sent on 2026-12-13', () => {
    const real = { AccountId: '1001', RecurringId: '20001', RecordType: 'MasterRecurring', NextDateToBill: '13/01/2027 00/00', NumOfPaymentsAlreadyCharged: '1', IsActive: 'True' };
    expect(parseCharge(real)).toBeNull();
    expect(parseRecurring(real)).toEqual({ recurringId: '20001', accountId: '1001', active: true, nextBillAt: new Date('2027-01-13T12:00:00Z'), chargesMade: 1 });
  });
  it('a cancellation exactly as Cardcom sends it closes access at the next billing date', async () => {
    // Shape of the order cancelled on 2026-12-11, contact details removed.
    const cancelled = { AccountId: '1000', RecurringId: '20000', RecordType: 'MasterRecurring', Secret: 'x', InternalDecription: 'Comunidad VIP 2.0 · mensual',
      CreateDate: '11/12/2026 00/00', NextDateToBill: '11/01/2027 00/00', TotalNumOfBills: '99999', NumOfPaymentsAlreadyCharged: '1', IsActive: 'False', 'FlexItem.Price': '1.0000' };
    const d = withSub({ ...monthly, charges_made: 1 });
    expect(await processRecurring(cancelled, d)).toMatchObject({ status: 'done', note: 'cancelled' });
    expect(d.setAccessLimit).toHaveBeenCalledWith('u1', new Date('2027-01-11T12:00:00.000Z'));
    expect(d.updateSubscription).toHaveBeenCalledWith('s1', expect.objectContaining({ status: 'cancelled' }));
    expect(safePayload(cancelled)).not.toHaveProperty('Secret');
  });
  it('first failure: a week of access, one mail to the student, one alert', async () => {
    const d = withSub(monthly);
    expect(await processRecurring(failed, d)).toMatchObject({ status: 'needs_attention', note: 'charge_failed_student_notified' });
    expect(d.setAccessLimit).toHaveBeenCalledWith('u1', day(7));
    expect(d.sendMail).toHaveBeenCalledTimes(1);
  });
  it('retries that fail again neither extend the week nor mail again', async () => {
    const d = withSub({ ...monthly, payment_failed_at: day(-2).toISOString() });
    expect((await processRecurring(failed, d)).note).toBe('charge_failed_again');
    expect(d.setAccessLimit).not.toHaveBeenCalled();
    expect(d.sendMail).not.toHaveBeenCalled();
  });
  it('a later success removes the limit', async () => {
    const d = withSub({ ...monthly, payment_failed_at: day(-2).toISOString() });
    await processRecurring(charge(), d);
    expect(d.setAccessLimit).toHaveBeenCalledWith('u1', null);
    expect(d.updateSubscription).toHaveBeenCalledWith('s1', expect.objectContaining({ payment_failed_at: null }));
  });
  it('a charge still waiting is not a failure', async () => {
    const d = withSub(monthly);
    expect((await processRecurring(charge({ Status: 'PENDINGFORPROCESSING', ResposeCode: '' }), d)).status).toBe('ignored');
    expect(d.setAccessLimit).not.toHaveBeenCalled();
  });
  it('inside the six months the end date never moves', async () => {
    for (const raw of [failed, charge()]) {
      const d = withSub({});
      await processRecurring(raw, d);
      expect(d.setAccessLimit).not.toHaveBeenCalled();
      expect(d.sendMail).not.toHaveBeenCalled();
    }
  });
  it('a cancelled subscription is never reopened by a late charge report', async () => {
    const d = withSub({ ...monthly, status: 'cancelled' });
    await processRecurring(charge(), d);
    expect(d.setAccessLimit).not.toHaveBeenCalled();
  });
});

describe('price notices', () => {
  const n = (days: number, over = {}) => noticeDue({ plan: 'semestral', status: 'active', promo_ends_at: day(days).toISOString(), notice_45d_at: null, notice_21d_at: null, ...over }, NOW);
  it('fires inside the legal windows only, once each', () => {
    expect([60, 46, 45, 31, 30, 22, 21, 1, -1].map((x) => n(x))).toEqual(
      [null, null, 'price_change_45d', 'price_change_45d', null, null, 'price_change_21d', 'price_change_21d', null]);
    expect(n(40, { notice_45d_at: 'x' })).toBeNull();
    expect(n(40, { status: 'cancelled' })).toBeNull();
  });
  it('win-back: one mail 3 days before the 244 starts', () => {
    const w = (days: number, over = {}) => n(days, { plan: 'regreso_99', notice_3d_at: null, ...over });
    expect([20, 4, 3, 1, -1].map((x) => w(x))).toEqual([null, null, 'renewal_3d', 'renewal_3d', null]);
    expect(w(2, { notice_3d_at: 'x' })).toBeNull();
    expect(n(2, { plan: 'mensual_297' })).toBeNull();
    expect(n(2, { plan: 'oferta_99', notice_3d_at: null })).toBe('renewal_3d');
  });
});

describe('mail', () => {
  it('win-back purchase email states the first-month price and the 244 that follows', () => {
    const m = purchaseEmail({ fullName: 'Ana', plan: planForAmount(99)!, isNewUser: false, portalEmail: 'a@b.com', promoEndsAt: null, siteUrl: 'https://app.test' });
    expect(m.text).toContain('Primer mes: 99 ₪.');
    expect(m.text).toContain('Desde el segundo mes: 244 ₪ por mes');
  });

  it('win-back notice names the date and the 244', () => {
    const m = priceNoticeEmail('renewal_3d', { fullName: 'Ana', promoEndsAt: addMonths(NOW, 1), monthlyAfter: 244, siteUrl: 'https://app.test' });
    expect(m.subject).toBe('En 3 días tu suscripción continúa a 244 ₪ por mes');
    expect(m.text).toContain('el 13 de enero de 2027 termina tu primer mes');
  });
  it('semester confirmation states the later price and its date', () => {
    const m = purchaseEmail({ fullName: 'Ana <b>', plan: planForAmount(1485)!, isNewUser: true, portalEmail: 'a@b.com', promoEndsAt: addMonths(NOW, 6), siteUrl: 'https://app.test' });
    expect(m.text).toContain('1.485 ₪ en 6 cuotas de 247,50 ₪');
    expect(m.text).toContain('Desde el 13 de junio de 2027: 297 ₪ por mes');
    expect(m.html).not.toContain('<b>');
  });
  it('monthly confirmation and the notice carry the right price', () => {
    expect(purchaseEmail({ fullName: null, plan: planForAmount(244)!, isNewUser: false, portalEmail: 'a@b.com', promoEndsAt: null, siteUrl: 'https://app.test' }).text).toContain('244 ₪ por mes');
    expect(priceNoticeEmail('price_change_45d', { fullName: 'Ana', promoEndsAt: addMonths(NOW, 6), monthlyAfter: 297, siteUrl: 'https://app.test' }).subject).toContain('13 de junio de 2027');
  });
});
