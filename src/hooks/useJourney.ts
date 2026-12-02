import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { computeJourney, STAGES, EXTRA_COURSE_IDS, type Journey } from '@/lib/portal2/journey';
import { loadPlacement, type PlacementResult } from '@/lib/portal2/placement';

const MAP_COURSE_IDS = [...STAGES.flatMap((s) => s.courseIds), ...EXTRA_COURSE_IDS];

interface Structure {
  courses: { id: string; title: string; thumbnail_url: string | null }[];
  lessonIdsByCourse: Record<string, string[]>;
}

/**
 * Read-only: loads the course structure and the completed lessons of
 * `studentId` (defaults to the signed-in user; admins may pass another id)
 * and computes the learning map. Writes nothing to the database.
 */
export function useJourney(studentId?: string | null) {
  const { user } = useAuth();
  const targetId = studentId || user?.id || null;
  const [structure, setStructure] = useState<Structure | null>(null);
  const [completed, setCompleted] = useState<Set<string> | null>(null);
  const [placement, setPlacement] = useState<PlacementResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Course structure (same for everyone).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [coursesRes, modulesRes, lessonsRes] = await Promise.all([
        supabase.from('courses').select('id, title, thumbnail_url').in('id', MAP_COURSE_IDS),
        supabase.from('modules').select('id, course_id').in('course_id', MAP_COURSE_IDS),
        supabase.from('lessons').select('id, module_id, is_hidden'),
      ]);
      if (cancelled) return;
      if (coursesRes.error || modulesRes.error || lessonsRes.error) {
        setError((coursesRes.error || modulesRes.error || lessonsRes.error)!.message);
        return;
      }
      const courseOfModule = new Map<string, string>();
      (modulesRes.data ?? []).forEach((m) => courseOfModule.set(m.id, m.course_id));
      const lessonIdsByCourse: Record<string, string[]> = {};
      (lessonsRes.data ?? []).forEach((l) => {
        if (l.is_hidden) return;
        const courseId = courseOfModule.get(l.module_id);
        if (!courseId) return;
        (lessonIdsByCourse[courseId] ??= []).push(l.id);
      });
      setStructure({
        courses: (coursesRes.data ?? []).filter((c) => MAP_COURSE_IDS.includes(c.id)),
        lessonIdsByCourse,
      });
    })();
    return () => { cancelled = true; };
  }, []);

  // Completed lessons of the student being viewed.
  useEffect(() => {
    if (!targetId) return;
    let cancelled = false;
    setCompleted(null);
    (async () => {
      const { data, error: err } = await supabase
        .from('lesson_completions')
        .select('lesson_id, user_id')
        .eq('user_id', targetId);
      if (cancelled) return;
      if (err) { setError(err.message); return; }
      setCompleted(new Set((data ?? []).filter((r) => r.user_id === targetId).map((r) => r.lesson_id)));
    })();
    return () => { cancelled = true; };
  }, [targetId]);

  // Placement answer (stored per browser in the demo).
  const refreshPlacement = useCallback(() => {
    setPlacement(targetId ? loadPlacement(targetId) : null);
  }, [targetId]);
  useEffect(() => {
    refreshPlacement();
    window.addEventListener('portal2:placement', refreshPlacement);
    return () => window.removeEventListener('portal2:placement', refreshPlacement);
  }, [refreshPlacement]);

  const journey: Journey | null = useMemo(() => {
    if (!structure || !completed) return null;
    return computeJourney({
      courses: structure.courses,
      lessonIdsByCourse: structure.lessonIdsByCourse,
      completedLessonIds: completed,
      // Students with real progress are placed by what they watched.
      placementStage: completed.size > 0 ? null : placement?.stage ?? null,
    });
  }, [structure, completed, placement]);

  return { journey, placement, loading: !journey && !error, error, targetId };
}
