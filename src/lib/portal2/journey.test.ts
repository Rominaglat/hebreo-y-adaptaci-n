import { describe, expect, it } from 'vitest';
import { computeJourney, isModuleSkippedByPlacement, STAGES, type JourneyInput } from './journey';
import { placementStage } from './placement';

const parts = STAGES.flatMap((s) => s.parts);
const courses = [...new Set(parts.map((p) => p.courseId))].map((id) => ({ id, title: id }));
const moduleIds = [...new Set(parts.flatMap((p) => p.moduleIds ?? []))];
// Courses split across stages get their lessons from the module map.
const lessonIdsByModule = Object.fromEntries(
  moduleIds.map((m) => [m, Array.from({ length: 10 }, (_, i) => `${m}-l${i}`)]),
);
const lessonIdsByCourse = Object.fromEntries(
  courses.map((c) => [c.id, Array.from({ length: 10 }, (_, i) => `${c.id}-l${i}`)]),
);
const lessonsOf = (p: (typeof parts)[number]) =>
  p.moduleIds ? p.moduleIds.flatMap((m) => lessonIdsByModule[m]) : lessonIdsByCourse[p.courseId];

const input = (completed: string[], placementStage: number | null = null): JourneyInput => ({
  courses,
  lessonIdsByCourse,
  lessonIdsByModule,
  completedLessonIds: new Set(completed),
  placementStage,
  today: new Date('2026-12-01T00:00:00Z'),
});

const allOf = (stageIdx: number) => STAGES[stageIdx].parts.flatMap(lessonsOf);

describe('computeJourney', () => {
  it('starts a brand-new student at stage A', () => {
    const j = computeJourney(input([]));
    expect(j.currentIndex).toBe(0);
    expect(j.stages[0].status).toBe('current');
    expect(j.hasAnyProgress).toBe(false);
  });

  it('marks a finished stage done and moves to the next one', () => {
    const j = computeJourney(input(allOf(0)));
    expect(j.stages[0].status).toBe('done');
    expect(j.currentIndex).toBe(1);
    expect(j.stages[1].status).toBe('current');
  });

  it('counts a stage as done at 90% of its lessons', () => {
    const lessons = allOf(0);
    const j = computeJourney(input(lessons.slice(0, Math.ceil(lessons.length * 0.9))));
    expect(j.stages[0].status).toBe('done');
  });

  it('skips stages before the placement result', () => {
    const j = computeJourney(input([], 2));
    expect(j.stages[0].status).toBe('skipped');
    expect(j.stages[1].status).toBe('skipped');
    expect(j.currentIndex).toBe(2);
  });

  it('keeps a finished stage as done even when placement is later', () => {
    const j = computeJourney(input(allOf(0), 2));
    expect(j.stages[0].status).toBe('done');
    expect(j.stages[1].status).toBe('skipped');
  });

  it('plans upcoming stages in order with growing dates', () => {
    const j = computeJourney(input([]));
    const ends = j.stages.map((s) => s.plannedEnd!.getTime());
    expect([...ends].sort((a, b) => a - b)).toEqual(ends);
    expect(j.stages[0].inPlan).toBe(true);
  });

  it('counts only the listed modules of a course split across stages', () => {
    const ezraB = STAGES[1].parts.find((p) => p.moduleIds)!;
    const j = computeJourney(input(lessonsOf(ezraB)));
    const row = j.stages[1].courses.find((c) => c.key.startsWith(ezraB.courseId))!;
    expect(row.pct).toBe(100);
    // The same course's other module (stage C) is untouched.
    const other = j.stages[2].courses.find((c) => c.id === ezraB.courseId);
    expect(other?.pct ?? 0).toBe(0);
  });

  it('plans at the default pace, or at the student\'s own recent pace', () => {
    const slow = computeJourney(input([]));
    expect(slow.paceIsPersonal).toBe(false);
    const fast = computeJourney({ ...input(['x']), recentCompletions: 40 });
    expect(fast.paceIsPersonal).toBe(true);
    expect(fast.stages[1].weeks).toBeLessThan(slow.stages[1].weeks);
  });

  it('reports everything done when all stages are finished', () => {
    const j = computeJourney(input(STAGES.flatMap((_, i) => allOf(i))));
    expect(j.currentIndex).toBe(STAGES.length);
    expect(j.stages.every((s) => s.status === 'done')).toBe(true);
  });
});


describe('placementStage', () => {
  it('puts someone who cannot read yet at the base', () => {
    expect(placementStage({ time: 3, reading: 0, introduce: 3, street: 3, past: 0 })).toBe(0);
  });
  it('puts a fluent speaker at the conversation stage', () => {
    expect(placementStage({ time: 3, reading: 3, greeting: 0, introduce: 3, past: 0, street: 3 })).toBe(3);
  });
  it('puts a beginner who reads slowly at stage B', () => {
    expect(placementStage({ time: 1, reading: 2, greeting: 0, introduce: 1, past: 3, street: 0 })).toBe(1);
  });
});


describe('isModuleSkippedByPlacement', () => {
  // A course split between stage B and stage C (Ezra B).
  const ezraB2 = STAGES[2].parts.find((p) => p.moduleIds)!;
  const ezraB = STAGES[1].parts.find((p) => p.courseId === ezraB2.courseId)!;
  it('skips earlier-stage modules only', () => {
    expect(isModuleSkippedByPlacement(ezraB.courseId, ezraB.moduleIds![0], 2)).toBe(true);
    expect(isModuleSkippedByPlacement(ezraB2.courseId, ezraB2.moduleIds![0], 2)).toBe(false);
  });
  it('skips nothing without placement', () => {
    expect(isModuleSkippedByPlacement(STAGES[0].parts[0].courseId, 'any', null)).toBe(false);
  });
});
