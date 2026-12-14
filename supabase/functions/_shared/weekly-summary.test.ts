import { describe, expect, it } from 'vitest';
import { selectWeeklySummary, weeklySummaryEmail, type WeeklyStudent, type WeeklySummaryInput } from './weekly-summary';

const now = new Date('2026-12-21T08:00:00Z');
const weekEnd = new Date('2026-12-21T00:00:00Z');
const none = { withGoal: new Set<string>(), doNotContact: new Set<string>(), cancelled: new Set<string>(), accessClosed: new Set<string>(), unsubscribed: new Set<string>() };
const s = (over: Partial<WeeklyStudent> = {}): WeeklyStudent =>
  ({ id: 'a', email: 'a@x.com', createdAt: '2026-10-01T00:00:00Z', lastActiveAt: '2026-12-18T00:00:00Z', ...over });
const picked = (st: WeeklyStudent, x = none) => selectWeeklySummary([st], x, weekEnd, now).length === 1;

describe('selectWeeklySummary', () => {
  it('takes an active student with no goal', () => expect(picked(s())).toBe(true));
  it.each(['withGoal', 'doNotContact', 'cancelled', 'accessClosed', 'unsubscribed'] as const)('leaves out %s', (k) => {
    expect(picked(s(), { ...none, [k]: new Set(['a']) })).toBe(false);
  });
  it('pauses after 30 days away and resumes on return', () => {
    expect(picked(s({ lastActiveAt: '2026-11-20T00:00:00Z' }))).toBe(false);
    expect(picked(s({ lastActiveAt: '2026-11-22T00:00:00Z' }))).toBe(true);
  });
  it('counts from signup when they never came in, and skips brand-new accounts', () => {
    expect(picked(s({ lastActiveAt: null }))).toBe(false);
    expect(picked(s({ lastActiveAt: null, createdAt: '2026-12-10T00:00:00Z' }))).toBe(true);
    expect(picked(s({ createdAt: '2026-12-21T05:00:00Z' }))).toBe(false);
  });
  it('needs an address', () => expect(picked(s({ email: null }))).toBe(false));
});

const mail = (over: Partial<WeeklySummaryInput> = {}) => weeklySummaryEmail({
  fullName: 'Lucía Pérez', lessons: 3, previousLessons: 1, minutes: 80, reviewedLessons: 0, map: null,
  siteUrl: 'https://s', ctaUrl: 'https://s/c', unsubscribeUrl: 'https://u?t=1', ...over,
});

describe('weeklySummaryEmail', () => {
  it('reports lessons, time and the change', () => {
    const m = mail();
    expect(m.subject).toBe('Tu semana en hebreo, Lucía: 3 lecciones 💛');
    expect(m.html).toContain('1 h 20 min de estudio');
    expect(m.html).toContain('↑ 2 lecciones más');
    expect(m.html).toContain('https://u?t=1');
  });
  it('uses the singular', () => {
    expect(mail({ lessons: 1 }).subject).toContain('1 lección 💛');
    expect(mail({ lessons: 1 }).html).toContain('completada esta semana');
  });
  it('credits watching without a finished lesson', () => {
    const m = mail({ lessons: 0, minutes: 25, previousLessons: 0 });
    expect(m.subject).toBe('Tu semana en hebreo, Lucía 💛');
    expect(m.html).toContain('25 min');
    expect(m.html).not.toContain('no registramos');
  });
  it('is gentle after an empty week and does not rub in the drop', () => {
    const m = mail({ lessons: 0, minutes: 0, previousLessons: 5 });
    expect(m.subject).toContain('Te extrañamos, Lucía');
    expect(m.html).not.toContain('menos que');
  });
  it('copes with a missing or hostile name', () => {
    expect(mail({ fullName: null }).html).toContain('¡Hola! 👋');
    expect(mail({ fullName: '<b>x' }).html).not.toContain('<b>x');
  });
});
