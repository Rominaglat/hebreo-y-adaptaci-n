// The weekly email draws the same map as the portal. Both copies must agree.
import { describe, expect, it } from 'vitest';
import { computeJourney, STAGES } from './journey';
import { computeEmailMap, EMAIL_STAGES, mapEncouragement, renderEmailMap } from '../../../supabase/functions/_shared/journey-map';

const ids = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}-${i}`);
const courses = [...new Set(STAGES.flatMap((s) => s.parts.map((p) => p.courseId)))].map((id) => ({ id, title: `Curso <${id.slice(0, 4)}>` }));
const lessonIdsByCourse: Record<string, string[]> = {};
const lessonIdsByModule: Record<string, string[]> = {};
STAGES.forEach((s) => s.parts.forEach((p) => {
  if (p.moduleIds) p.moduleIds.forEach((m) => { lessonIdsByModule[m] = ids(m, 5); });
  else lessonIdsByCourse[p.courseId] = ids(p.courseId, 7);
}));
const structure = { courses, lessonIdsByCourse, lessonIdsByModule };
const stageLessons = (i: number) => STAGES[i].parts.flatMap((p) =>
  p.moduleIds ? p.moduleIds.flatMap((m) => lessonIdsByModule[m]) : lessonIdsByCourse[p.courseId]);

describe('weekly email map', () => {
  it('has the portal stage split and texts', () => {
    expect(EMAIL_STAGES).toEqual(STAGES.map((s) => ({
      badge: s.badge, emoji: s.emoji, name: s.name.es, outcome: s.outcome.es, parts: s.parts,
    })));
  });

  it('puts every student where the portal does', () => {
    const all = STAGES.flatMap((_, i) => stageLessons(i));
    for (const placement of [null, 0, 1, 2, 3]) {
      for (let n = 0; n <= all.length; n++) {
        const done = new Set(all.slice(0, n));
        const portal = computeJourney({ ...structure, completedLessonIds: done, placementStage: placement });
        const mail = computeEmailMap(structure, done, placement);
        expect(mail.currentIndex).toBe(portal.currentIndex);
        expect(mail.stages).toEqual(portal.stages.map(({ status, total, done: d, pct }) => ({ status, total, done: d, pct })));
        expect(mail.next?.id).toBe(portal.stages[portal.currentIndex]?.courses.find((c) => c.pct < 100)?.id);
      }
    }
  });

  it('promises the exact number of lessons to the next stage', () => {
    const a = stageLessons(0);
    for (let n = 0; n < a.length; n++) {
      const m = computeEmailMap(structure, new Set(a.slice(0, n)), null);
      if (m.currentIndex !== 0) break;
      const at = (k: number) => computeEmailMap(structure, new Set(a.slice(0, n + k)), null).currentIndex;
      expect(at(m.toNextStage)).toBe(1);
      expect(at(m.toNextStage - 1)).toBe(0);
    }
  });

  it('does not tell a placed beginner that they finished a stage', () => {
    expect(mapEncouragement(computeEmailMap(structure, new Set(), 2))).toContain('empieza aquí');
  });

  it('escapes course titles and renders with everything finished', () => {
    expect(renderEmailMap(computeEmailMap(structure, new Set(), null), 'https://x/')).not.toContain('<e10c>');
    const all = new Set(STAGES.flatMap((_, i) => stageLessons(i)));
    const html = renderEmailMap(computeEmailMap(structure, all, null), 'https://x/');
    expect(html).toContain('todo el camino');
    expect(html).not.toContain('undefined');
  });
});
