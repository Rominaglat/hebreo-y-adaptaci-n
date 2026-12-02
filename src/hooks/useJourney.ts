import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { computeJourney, MAP_COURSE_IDS, type Journey } from '@/lib/portal2/journey';
import { loadPlacement, type PlacementResult } from '@/lib/portal2/placement';

interface Structure {
  courses: { id: string; title: string; thumbnail_url: string | null }[];
  lessonIdsByCourse: Record<string, string[]>;
  lessonIdsByModule: Record<string, string[]>;
  moduleTitles: Record<string, string>;
}

interface Completions {
  ids: Set<string>;
  /** Completed in the last 28 days. */
  recent: number;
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
  const [completed, setCompleted] = useState<Completions | null>(null);
  const [placement, setPlacement] = useState<PlacementResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Course structure (same for everyone).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [coursesRes, modulesRes, lessonsRes] = await Promise.all([
        supabase.from('courses').select('id, title, thumbnail_url').in('id', MAP_COURSE_IDS),
        supabase.from('modules').select('id, course_id, title').in('course_id', MAP_COURSE_IDS),
        supabase.from('lessons').select('id, module_id, is_hidden'),
      ]);
      if (cancelled) return;
      if (coursesRes.error || modulesRes.error || lessonsRes.error) {
        setError((coursesRes.error || modulesRes.error || lessonsRes.error)!.message);
        return;
      }
      const courseOfModule = new Map<string, string>();
      const moduleTitles: Record<string, string> = {};
      (modulesRes.data ?? []).forEach((m) => {
        courseOfModule.set(m.id, m.course_id);
        moduleTitles[m.id] = m.title;
      });
      const lessonIdsByCourse: Record<string, string[]> = {};
      const lessonIdsByModule: Record<string, string[]> = {};
      (lessonsRes.data ?? []).forEach((l) => {
        if (l.is_hidden) return;
        const courseId = courseOfModule.get(l.module_id);
        if (!courseId) return;
        (lessonIdsByCourse[courseId] ??= []).push(l.id);
        (lessonIdsByModule[l.module_id] ??= []).push(l.id);
      });
      setStructure({
        courses: (coursesRes.data ?? []).filter((c) => MAP_COURSE_IDS.includes(c.id)),
        lessonIdsByCourse,
        lessonIdsByModule,
        moduleTitles,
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
        .select('lesson_id, user_id, completed_at')
        .eq('user_id', targetId);
      if (cancelled) return;
      if (err) { setError(err.message); return; }
      const rows = (data ?? []).filter((r) => r.user_id === targetId);
      const since = Date.now() - 28 * 86_400_000;
      setCompleted({
        ids: new Set(rows.map((r) => r.lesson_id)),
        recent: rows.filter((r) => r.completed_at && new Date(r.completed_at).getTime() >= since).length,
      });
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
      lessonIdsByModule: structure.lessonIdsByModule,
      moduleTitles: structure.moduleTitles,
      completedLessonIds: completed.ids,
      recentCompletions: completed.recent,
      // Students with real progress are placed by what they watched.
      placementStage: completed.ids.size > 0 ? null : placement?.stage ?? null,
    });
  }, [structure, completed, placement]);

  return { journey, placement, loading: !journey && !error, error, targetId };
}
