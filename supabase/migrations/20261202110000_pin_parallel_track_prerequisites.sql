-- Rebuilding the prerequisite chain must not touch parallel tracks.
--
-- Background
-- ----------
-- 20260727100000 made the chain derived state: every reorder or publish
-- toggle in the admin Courses page runs rebuild_course_prerequisite_chain(),
-- which links ALL published, non-optional courses into ONE line by
-- order_index. The catalog is not one line, though:
--
--   main track:  Fundamentos → Comunicación → El corazón del verbo
--                → Hebreo conversacional → PRO
--   Ezra track:  Ezra nivel A → Ezra B          (parallel to the main track)
--   open:        Porqué estoy aquí, Cortitos, Salas de estudio
--
-- Simulated on 2026-12-02 against production, the next rebuild would have
-- set: Ezra A ← Porqué estoy aquí (itself ← PRO), Cortitos ← Ezra B,
-- Salas ← Cortitos. Ezra A would have locked for every student who hasn't
-- finished PRO. Publishing "Proyección y matices" would have triggered it.
--
-- Fix
-- ---
-- courses.prerequisite_pinned: a pinned course keeps the prerequisite it has
-- and is left out of the derived chain (it neither gets a new prerequisite
-- nor becomes one). Pinned here = the Ezra track and the open courses, with
-- their current prerequisites unchanged. With this, a rebuild reproduces
-- today's prerequisites exactly (verified by simulation before applying).
--
-- Applied to production on 2026-12-02, ahead of the Portal 2.0 launch.

ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS prerequisite_pinned boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.courses.prerequisite_pinned IS
  'When true, rebuild_course_prerequisite_chain() leaves this course''s prerequisite_course_id as is and keeps it out of the derived chain (parallel tracks such as Ezra, open content).';

UPDATE public.courses
SET prerequisite_pinned = true
WHERE id IN (
  '6fbfecff-32ee-4f90-b169-33496824f9ce', -- Ezra nivel A – Grabaciones
  '487e5f25-7504-4e6c-908d-446a2c81daa4', -- Ezra B
  'ccbb083c-46fb-45b6-b04e-cc5b3db14247', -- Porqué estoy aquí
  '8cf1d6af-4e15-4dbf-b818-7a563e22b7d9', -- Cortitos e importantes
  '4f03c989-4cc4-4b15-bdbf-03f0e8a984d0'  -- Sesiones entre alumnos – Salas de estudio
);

CREATE OR REPLACE FUNCTION public.rebuild_course_prerequisite_chain()
RETURNS integer
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_changed integer;
BEGIN
  WITH chainable AS (
    SELECT c.id,
           LAG(c.id) OVER (
             ORDER BY c.order_index NULLS LAST, c.created_at, c.id
           ) AS prev_id
    FROM public.courses c
    WHERE c.is_optional = false
      AND c.is_published = true
      AND c.prerequisite_pinned = false
  ),
  -- Every NON-pinned course, with the prerequisite it *should* have. A course
  -- missing from `chainable` (optional or unpublished) resolves to NULL.
  -- Pinned courses are not in `target` at all, so they are never updated.
  target AS (
    SELECT c.id, ch.prev_id AS want_prereq
    FROM public.courses c
    LEFT JOIN chainable ch ON ch.id = c.id
    WHERE c.prerequisite_pinned = false
  ),
  upd AS (
    UPDATE public.courses c
    SET prerequisite_course_id = t.want_prereq,
        updated_at             = now()
    FROM target t
    WHERE c.id = t.id
      AND c.prerequisite_course_id IS DISTINCT FROM t.want_prereq
    RETURNING 1
  )
  SELECT count(*)::integer INTO v_changed FROM upd;

  RETURN v_changed;
END;
$$;

REVOKE ALL ON FUNCTION public.rebuild_course_prerequisite_chain() FROM PUBLIC;

COMMENT ON FUNCTION public.rebuild_course_prerequisite_chain() IS
  'Re-derives courses.prerequisite_course_id from order_index across published, non-optional, non-pinned courses. Pinned courses keep their prerequisite. Returns the number of rows re-pointed. Internal — call via admin_reorder_courses / admin_rebuild_course_prerequisites.';
