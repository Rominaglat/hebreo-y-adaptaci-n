import { describe, expect, it } from 'vitest';
import { computeJourney, STAGES, type JourneyInput } from './journey';
import { placementStage } from './placement';

const courses = STAGES.flatMap((s) => s.courseIds).map((id) => ({ id, title: id }));
const lessonIdsByCourse = Object.fromEntries(
  courses.map((c) => [c.id, Array.from({ length: 10 }, (_, i) => `${c.id}-l${i}`)]),
);

const input = (completed: string[], placementStage: number | null = null): JourneyInput => ({
  courses,
  lessonIdsByCourse,
  completedLessonIds: new Set(completed),
  placementStage,
  today: new Date('2026-12-01T00:00:00Z'),
});

const allOf = (stageIdx: number) => STAGES[stageIdx].courseIds.flatMap((id) => lessonIdsByCourse[id]);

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
