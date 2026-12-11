-- Portal 2.0 launch — run ONCE, on launch day, before merging portal-2.0.
--
-- Until now Portal 2.0 kept its per-student state in the browser
-- (localStorage). This moves it to the database and teaches the unlock gate
-- about the placement questionnaire:
--
--   1. portal2_user_state  — placement result + "saw the Portal 2.0 welcome".
--      Students read their own row; staff read all (the "view a student's
--      map" search). Nobody writes it directly — only through the two RPCs
--      below, which validate the input.
--   2. portal2_stage_parts — which course (or which modules of a course)
--      belongs to which stage. Mirrors STAGES in src/lib/portal2/journey.ts;
--      keep the two in sync when the split changes.
--   3. is_lesson_unlocked / is_course_unlocked — a student the questionnaire
--      placed in stage N has the lessons of stages < N treated as done for
--      gating. Example: placed in C ("Los verbos") → El corazón del verbo is
--      open even though Comunicación correcta (stage A) was never watched,
--      and Ezra B ciclo 2 is open without ciclo 1 (stage B). The bodies are
--      the live definitions (= 20260922100000) plus one clause each.
--   4. Always-open extras (Romina, 2026-12-02): Porqué estoy aquí, Cortitos
--      e importantes and Salas de estudio are open content. Porqué estoy aquí
--      was gated behind Hebreo conversacional PRO; is_optional keeps all
--      three out of any future rebuild of the prerequisite chain.
--
-- Placement can only be saved by a student with no completed lessons — a
-- student with progress is placed by what they watched, never by the quiz.

-- ─── 1. Per-student Portal 2.0 state ────────────────────────────────
CREATE TABLE IF NOT EXISTS public.portal2_user_state (
  user_id         uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  placement_stage smallint CHECK (placement_stage BETWEEN 0 AND 3),
  placement_goal  smallint,
  placement_at    timestamptz,
  welcome_seen_at timestamptz,
  updated_at      timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.portal2_user_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS portal2_user_state_select_own ON public.portal2_user_state;
CREATE POLICY portal2_user_state_select_own ON public.portal2_user_state
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS portal2_user_state_select_staff ON public.portal2_user_state;
CREATE POLICY portal2_user_state_select_staff ON public.portal2_user_state
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role IN ('admin', 'super_admin', 'instructor')
  ));

GRANT SELECT ON public.portal2_user_state TO authenticated;

-- ─── 2. Stage → course / modules map ────────────────────────────────
CREATE TABLE IF NOT EXISTS public.portal2_stage_parts (
  stage_index smallint NOT NULL CHECK (stage_index BETWEEN 0 AND 3),
  course_id   uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  -- NULL = the whole course belongs to the stage.
  module_id   uuid REFERENCES public.modules(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS portal2_stage_parts_uniq
  ON public.portal2_stage_parts (stage_index, course_id, COALESCE(module_id, '00000000-0000-0000-0000-000000000000'::uuid));

ALTER TABLE public.portal2_stage_parts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS portal2_stage_parts_read ON public.portal2_stage_parts;
CREATE POLICY portal2_stage_parts_read ON public.portal2_stage_parts
  FOR SELECT TO authenticated USING (true);

GRANT SELECT ON public.portal2_stage_parts TO authenticated;

INSERT INTO public.portal2_stage_parts (stage_index, course_id, module_id) VALUES
  -- A · La base
  (0, 'e10c66aa-739e-4cf9-87c4-b370702b60c3', NULL),                                   -- Fundamentos del hebreo y comunicación
  (0, '28f3d489-156f-4602-8a4e-109dd7a36f0d', NULL),                                   -- Comunicación correcta y práctica
  (0, '6fbfecff-32ee-4f90-b169-33496824f9ce', '72a0bbbc-30dc-4bbe-8bc6-28e2e861227c'), -- Ezra A · Primer ciclo
  -- B · Comunicar bien
  (1, '6fbfecff-32ee-4f90-b169-33496824f9ce', 'bdc2e760-ade8-40e0-86e4-cef0244c2b10'), -- Ezra A · Segundo ciclo
  (1, '487e5f25-7504-4e6c-908d-446a2c81daa4', '0a6a8ae2-8c6b-4147-8897-f326d76dd419'), -- Ezra B · Primer ciclo
  -- C · Los verbos
  (2, 'd7da89cd-9f62-480d-b98e-6c60de282fdb', NULL),                                   -- El corazón del verbo
  (2, '487e5f25-7504-4e6c-908d-446a2c81daa4', '8dc2398b-d7af-4ed5-93bd-3354e5840ed6'), -- Ezra B · Segundo ciclo
  -- D · Conversación
  (3, '5a926c48-bbf6-4e66-b19a-18902d7691d9', NULL),                                   -- Hebreo conversacional
  (3, 'ba2f221f-1f2b-49aa-9193-a27a5d6b16ee', NULL)                                    -- Hebreo conversacional PRO
ON CONFLICT DO NOTHING;

-- ─── Writes: only through validated RPCs ────────────────────────────
CREATE OR REPLACE FUNCTION public.portal2_save_placement(p_stage smallint, p_goal smallint DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'portal2_save_placement: not signed in' USING ERRCODE = '42501';
  END IF;
  IF p_stage IS NULL OR p_stage NOT BETWEEN 0 AND 3 THEN
    RAISE EXCEPTION 'portal2_save_placement: stage must be 0..3' USING ERRCODE = '22023';
  END IF;
  -- Students with real progress are placed by what they watched.
  IF EXISTS (SELECT 1 FROM public.lesson_completions WHERE user_id = v_uid) THEN
    RAISE EXCEPTION 'portal2_save_placement: student already has progress' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.portal2_user_state (user_id, placement_stage, placement_goal, placement_at, updated_at)
  VALUES (v_uid, p_stage, p_goal, now(), now())
  ON CONFLICT (user_id) DO UPDATE
    SET placement_stage = EXCLUDED.placement_stage,
        placement_goal  = EXCLUDED.placement_goal,
        placement_at    = now(),
        updated_at      = now();
END;
$$;

CREATE OR REPLACE FUNCTION public.portal2_mark_welcome_seen()
RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'portal2_mark_welcome_seen: not signed in' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.portal2_user_state (user_id, welcome_seen_at, updated_at)
  VALUES (v_uid, now(), now())
  ON CONFLICT (user_id) DO UPDATE
    SET welcome_seen_at = COALESCE(public.portal2_user_state.welcome_seen_at, now()),
        updated_at      = now();
END;
$$;

REVOKE ALL ON FUNCTION public.portal2_save_placement(smallint, smallint) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.portal2_mark_welcome_seen() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.portal2_save_placement(smallint, smallint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.portal2_mark_welcome_seen() TO authenticated;

-- ─── 3. Placement-aware unlock gate ─────────────────────────────────
-- True when the lesson belongs to a stage BEFORE the one the student was
-- placed in. Internal helper for the two gate functions below.
CREATE OR REPLACE FUNCTION public.portal2_lesson_skipped(p_lesson_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.portal2_user_state s
    JOIN public.lessons l            ON l.id = p_lesson_id
    JOIN public.modules m            ON m.id = l.module_id
    JOIN public.portal2_stage_parts sp
      ON sp.course_id = m.course_id
     AND (sp.module_id IS NULL OR sp.module_id = m.id)
    WHERE s.user_id = p_user_id
      AND s.placement_stage IS NOT NULL
      AND sp.stage_index < s.placement_stage
  );
$$;

REVOKE ALL ON FUNCTION public.portal2_lesson_skipped(uuid, uuid) FROM PUBLIC;

-- is_lesson_unlocked: live definition + placement clause (×2).
CREATE OR REPLACE FUNCTION public.is_lesson_unlocked(p_lesson_id uuid, p_user_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_course_id        uuid;
  v_module_ord       int;
  v_lesson_ord       int;
  v_lessons_in_order boolean;
  v_prereq_course_id uuid;
  v_started_course   boolean;
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = p_user_id
      AND role IN ('admin', 'super_admin', 'instructor')
  ) THEN
    RETURN true;
  END IF;

  -- Rule 1: already completed → open forever. Checked before anything else
  -- so no later gate can revoke it.
  IF EXISTS (
    SELECT 1 FROM public.lesson_completions lc
    WHERE lc.lesson_id = p_lesson_id
      AND lc.user_id = p_user_id
  ) THEN
    RETURN true;
  END IF;

  SELECT c.id, m.order_index, l.order_index, c.lessons_in_order, c.prerequisite_course_id
    INTO v_course_id, v_module_ord, v_lesson_ord, v_lessons_in_order, v_prereq_course_id
  FROM public.lessons l
  JOIN public.modules m ON m.id = l.module_id
  JOIN public.courses c ON c.id = m.course_id
  WHERE l.id = p_lesson_id;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Within-course gate: every earlier VISIBLE lesson must be completed when
  -- the course is sequential.
  IF v_lessons_in_order THEN
    IF EXISTS (
      SELECT 1
      FROM public.lessons prev_l
      JOIN public.modules prev_m ON prev_m.id = prev_l.module_id
      WHERE prev_m.course_id = v_course_id
        AND COALESCE(prev_l.is_hidden, false) = false
        AND (prev_m.order_index, prev_l.order_index)
              < (v_module_ord, v_lesson_ord)
        AND NOT EXISTS (
          SELECT 1 FROM public.lesson_completions lc
          WHERE lc.lesson_id = prev_l.id
            AND lc.user_id = p_user_id
        )
        -- Portal 2.0: lessons of stages the placement skipped count as done.
        AND NOT public.portal2_lesson_skipped(prev_l.id, p_user_id)
    ) THEN
      RETURN false;
    END IF;
  END IF;

  -- Rule 3: has this user done anything at all in this course?
  SELECT EXISTS (
    SELECT 1
    FROM public.lesson_completions lc
    JOIN public.lessons l2  ON l2.id = lc.lesson_id
    JOIN public.modules m2  ON m2.id = l2.module_id
    WHERE m2.course_id = v_course_id
      AND lc.user_id = p_user_id
  ) INTO v_started_course;

  -- Cross-course gate: one explicit prerequisite, enforced only when the user
  -- is enrolled there AND has never started this course.
  IF NOT v_started_course
     AND v_prereq_course_id IS NOT NULL
     AND EXISTS (
       SELECT 1 FROM public.enrollments e
       WHERE e.user_id = p_user_id
         AND e.course_id = v_prereq_course_id
     )
  THEN
    IF EXISTS (
      SELECT 1
      FROM public.lessons prev_l
      JOIN public.modules prev_m ON prev_m.id = prev_l.module_id
      WHERE prev_m.course_id = v_prereq_course_id
        AND COALESCE(prev_l.is_hidden, false) = false
        AND NOT EXISTS (
          SELECT 1 FROM public.lesson_completions lc
          WHERE lc.lesson_id = prev_l.id
            AND lc.user_id = p_user_id
        )
        -- Portal 2.0: lessons of stages the placement skipped count as done.
        AND NOT public.portal2_lesson_skipped(prev_l.id, p_user_id)
    ) THEN
      RETURN false;
    END IF;
  END IF;

  RETURN true;
END;
$function$;

-- is_course_unlocked: live definition + placement clause.
CREATE OR REPLACE FUNCTION public.is_course_unlocked(p_course_id uuid, p_user_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_prereq_course_id uuid;
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = p_user_id
      AND role IN ('admin', 'super_admin', 'instructor')
  ) THEN
    RETURN true;
  END IF;

  SELECT prerequisite_course_id INTO v_prereq_course_id
  FROM public.courses
  WHERE id = p_course_id;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_prereq_course_id IS NULL THEN
    RETURN true;
  END IF;

  -- Not enrolled in the prerequisite → don't gate.
  IF NOT EXISTS (
    SELECT 1 FROM public.enrollments e
    WHERE e.user_id = p_user_id
      AND e.course_id = v_prereq_course_id
  ) THEN
    RETURN true;
  END IF;

  -- Rule 3: already inside this course → the gate opened once and stays open.
  IF EXISTS (
    SELECT 1
    FROM public.lesson_completions lc
    JOIN public.lessons l  ON l.id = lc.lesson_id
    JOIN public.modules m  ON m.id = l.module_id
    WHERE m.course_id = p_course_id
      AND lc.user_id = p_user_id
  ) THEN
    RETURN true;
  END IF;

  -- Otherwise: every VISIBLE lesson of the prerequisite must be complete.
  RETURN NOT EXISTS (
    SELECT 1
    FROM public.lessons prev_l
    JOIN public.modules prev_m ON prev_m.id = prev_l.module_id
    WHERE prev_m.course_id = v_prereq_course_id
      AND COALESCE(prev_l.is_hidden, false) = false
      AND NOT EXISTS (
        SELECT 1 FROM public.lesson_completions lc
        WHERE lc.lesson_id = prev_l.id
          AND lc.user_id = p_user_id
      )
      -- Portal 2.0: lessons of stages the placement skipped count as done.
      AND NOT public.portal2_lesson_skipped(prev_l.id, p_user_id)
  );
END;
$function$;

COMMENT ON FUNCTION public.is_lesson_unlocked(uuid, uuid) IS
  'Sequential + cross-course unlock check. One-way: a completed lesson is always unlocked, hidden lessons never block, the cross-course gate only applies to a course the user has never started, and lessons of stages skipped by the Portal 2.0 placement count as done.';
COMMENT ON FUNCTION public.is_course_unlocked(uuid, uuid) IS
  'Cross-course gate. One-way: a course the user has already started is never re-locked, hidden lessons in the prerequisite never block, and lessons of stages skipped by the Portal 2.0 placement count as done.';

-- ─── 4. Always-open extras ──────────────────────────────────────────
UPDATE public.courses
SET prerequisite_course_id = NULL,
    is_optional            = true,
    updated_at             = now()
WHERE id IN (
  'ccbb083c-46fb-45b6-b04e-cc5b3db14247', -- Porqué estoy aquí
  '8cf1d6af-4e15-4dbf-b818-7a563e22b7d9', -- Cortitos e importantes
  '4f03c989-4cc4-4b15-bdbf-03f0e8a984d0'  -- Sesiones entre alumnos – Salas de estudio
);
