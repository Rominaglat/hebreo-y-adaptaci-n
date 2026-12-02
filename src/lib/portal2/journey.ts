// Portal 2.0 — the learning map ("Mi camino").
//
// The student's path is split into STAGES; each stage groups 1–2 courses.
// Where a student stands is computed only from lessons they actually
// completed (lesson_completions), plus — for brand-new students — the stage
// the placement questionnaire suggested.
//

export type Lang = 'es' | 'he' | 'en';
type L10n = Record<Lang, string>;

/** A course, or only some of its modules, that belongs to a stage. */
export interface StagePart {
  courseId: string;
  /** Only these modules count for the stage (omit = the whole course). */
  moduleIds?: string[];
}

export interface StageDef {
  key: string;
  /** Short label on the map pin, e.g. "A". */
  badge: string;
  name: L10n;
  parts: StagePart[];
  /** "At the end of this stage you will be able to…" */
  outcome: L10n;
  /** How it changes your life in Israel. */
  lifeImpact: L10n;
  emoji: string;
}

const COURSE = {
  fundamentos: 'e10c66aa-739e-4cf9-87c4-b370702b60c3', // Fundamentos del hebreo y comunicación
  comunicacion: '28f3d489-156f-4602-8a4e-109dd7a36f0d', // Comunicación correcta y práctica
  ezraA: '6fbfecff-32ee-4f90-b169-33496824f9ce', // Ezra nivel A – Grabaciones
  ezraB: '487e5f25-7504-4e6c-908d-446a2c81daa4', // Ezra B
  verbo: 'd7da89cd-9f62-480d-b98e-6c60de282fdb', // El corazón del verbo – Presente y pasado
  conversacional: '5a926c48-bbf6-4e66-b19a-18902d7691d9', // Hebreo conversacional
  pro: 'ba2f221f-1f2b-49aa-9193-a27a5d6b16ee', // Hebreo conversacional PRO
  // Proyección y matices (e79e71a5-155f-4274-bcc6-cabad78ed0d8) is still
  // unpublished; Romina wants it between stages C and D once it is ready.
};
const MODULE = {
  ezraA1: '72a0bbbc-30dc-4bbe-8bc6-28e2e861227c', // Ezra A – Primer ciclo
  ezraA2: 'bdc2e760-ade8-40e0-86e4-cef0244c2b10', // Ezra A – Segundo ciclo
  ezraB1: '0a6a8ae2-8c6b-4147-8897-f326d76dd419', // Ezra B – Primer ciclo
  ezraB2: '8dc2398b-d7af-4ed5-93bd-3354e5840ed6', // Ezra B – Segundo ciclo
};

// Stage split and texts by Romina (2026-12-02).
export const STAGES: StageDef[] = [
  {
    key: 'A',
    badge: 'A',
    emoji: '🌱',
    name: { es: 'La base', he: 'הבסיס', en: 'The basics' },
    parts: [
      { courseId: COURSE.fundamentos },
      { courseId: COURSE.comunicacion },
      { courseId: COURSE.ezraA, moduleIds: [MODULE.ezraA1] },
    ],
    outcome: {
      es: 'Armar oraciones simples, hacer preguntas y usar los números.',
      he: 'לחבר משפטים פשוטים, לשאול שאלות ולהשתמש במספרים.',
      en: 'Build simple sentences, ask questions and use numbers.',
    },
    lifeImpact: {
      es: 'Rompé la barrera y comenzá a comunicarte.',
      he: 'שוברים את המחסום ומתחילים לתקשר.',
      en: 'Break the barrier and start communicating.',
    },
  },
  {
    key: 'B',
    badge: 'B',
    emoji: '💬',
    name: { es: 'Comunicar bien', he: 'לתקשר נכון', en: 'Communicate well' },
    parts: [
      // Ezra A "Segundo ciclo" is not in Romina's split yet — placed here
      // (right before Ezra B) until she confirms.
      { courseId: COURSE.ezraA, moduleIds: [MODULE.ezraA2] },
      { courseId: COURSE.ezraB, moduleIds: [MODULE.ezraB1] },
    ],
    outcome: {
      es: 'Todo lo anterior y además usar preposiciones y conectores, conjugarlos, y decir hay / no hay (יש / אין).',
      he: 'כל מה שבשלב הקודם, ובנוסף להשתמש במילות יחס ומילות קישור ולהטות אותן, ולהשתמש ב-יש / אין.',
      en: 'Everything before, plus using and inflecting prepositions and connectors, and saying there is / there isn’t (יש / אין).',
    },
    lifeImpact: {
      es: 'Orientate en cualquier lugar y caminá hacia donde quieras.',
      he: 'מתמצאים בכל מקום והולכים לאן שרוצים.',
      en: 'Find your way anywhere and go wherever you want.',
    },
  },
  {
    key: 'C',
    badge: 'C',
    emoji: '⚡',
    name: { es: 'Los verbos', he: 'הפעלים', en: 'The verbs' },
    parts: [
      { courseId: COURSE.verbo },
      { courseId: COURSE.ezraB, moduleIds: [MODULE.ezraB2] },
    ],
    outcome: {
      es: 'Ampliar tu comunicación con verbos activos y reflexivos en presente y pasado, reconocer familias de palabras y pasar de יש / אין al verbo להיות.',
      he: 'להרחיב את התקשורת עם פעלים אקטיביים ורפלקסיביים בהווה ובעבר, לזהות משפחות מילים ולהמיר יש / אין לפועל להיות.',
      en: 'Expand your communication with active and reflexive verbs in present and past, recognise word families and turn יש / אין into the verb להיות.',
    },
    lifeImpact: {
      es: 'Es tiempo de moverse y tomar las riendas.',
      he: 'הגיע הזמן לזוז ולקחת את המושכות לידיים.',
      en: 'Time to get moving and take the reins.',
    },
  },
  {
    key: 'D',
    badge: 'D',
    emoji: '🗣️',
    name: { es: 'Conversación', he: 'שיחה', en: 'Conversation' },
    parts: [
      { courseId: COURSE.conversacional },
      { courseId: COURSE.pro },
    ],
    outcome: {
      es: 'Expresar un proceso, describir con precisión, explicar la lógica de una situación, dar tu opinión, comparar y contrastar, contar una experiencia, hablar de tus planes y expresarte con más libertad.',
      he: 'לבטא תהליך, לתאר במדויק, להביע לוגיקה של סיטואציות, להביע דעה, להשוות ולנגד, לספר חוויה, לבטא תוכניות עתידיות, לנסח את עצמך ולדבר בחופשיות.',
      en: 'Describe a process, be precise, explain the logic of a situation, give your opinion, compare and contrast, tell an experience, talk about plans and express yourself freely.',
    },
    lifeImpact: {
      es: 'Es momento de solicitar lo que quisiste y no pudiste decir —turnos, aumentos— y soltar todo lo que no dijiste.',
      he: 'הגיע הרגע לבקש את מה שרצית ולא הצלחת להגיד: תורים, העלאה בשכר, ולשחרר את כל מה שלא אמרת.',
      en: 'Time to ask for what you wanted but couldn’t say — appointments, a raise — and let out everything you held back.',
    },
  },
];

/** Always open, outside the stages — "side quests". */
export const EXTRA_COURSE_IDS = [
  '8cf1d6af-4e15-4dbf-b818-7a563e22b7d9', // Cortitos e importantes
  'a3808155-e5b1-4152-9f57-527e75e75e6a', // VIVOS – comunidad VIP
  '01074cb4-daa9-4915-8b52-de88b4dc0bea', // Hebreo para todos
  '4f03c989-4cc4-4b15-bdbf-03f0e8a984d0', // Sesiones entre alumnos – Salas de estudio
  'ccbb083c-46fb-45b6-b04e-cc5b3db14247', // Porqué estoy aquí (open content)
];

/** Every course that appears on the map (stages + extras). */
export const MAP_COURSE_IDS = [...new Set([...STAGES.flatMap((s) => s.parts.map((p) => p.courseId)), ...EXTRA_COURSE_IDS])];

/**
 * True when this module of this course belongs to a stage BEFORE the one the
 * placement questionnaire put the student in. Mirrors portal2_lesson_skipped()
 * in the database (migration 20261202120000_portal2_launch.sql).
 */
export function isModuleSkippedByPlacement(courseId: string, moduleId: string, placementStage: number | null): boolean {
  if (placementStage === null) return false;
  return STAGES.slice(0, placementStage).some((s) =>
    s.parts.some((p) => p.courseId === courseId && (!p.moduleIds || p.moduleIds.includes(moduleId))),
  );
}

/** A stage counts as finished at this share of its lessons. */
export const STAGE_DONE_THRESHOLD = 0.9;
/** Plan horizon shown to the student. */
export const PLAN_WEEKS = 13;
/**
 * Pace used for the time estimates when the student has no recent history
 * (~3 h of study a week ≈ 3 lessons). Students who studied in the last 4
 * weeks are planned at their own pace instead.
 */
export const DEFAULT_LESSONS_PER_WEEK = 3;
/** Lessons in the last 4 weeks needed before we trust the personal pace. */
const MIN_RECENT_FOR_PERSONAL_PACE = 4;

export interface CourseProgress {
  /** Unique per stage row (course id, plus modules when only part of it counts). */
  key: string;
  /** Course id — where the row links to. */
  id: string;
  title: string;
  /** Module names when only part of the course belongs to the stage. */
  subtitle: string | null;
  thumbnailUrl: string | null;
  total: number;
  done: number;
  pct: number;
}

export type StageStatus = 'done' | 'skipped' | 'current' | 'upcoming';

export interface StageProgress {
  def: StageDef;
  index: number;
  courses: CourseProgress[];
  total: number;
  done: number;
  pct: number;
  status: StageStatus;
  /** Estimated weeks for the whole stage at the planning pace. */
  weeks: number;
  /** Planned finish date (only for current/upcoming stages). */
  plannedEnd: Date | null;
  /** True when the planned finish falls within the 3-month plan. */
  inPlan: boolean;
}

export interface JourneyInput {
  courses: { id: string; title: string; thumbnail_url?: string | null }[];
  /** Visible lessons per course id. */
  lessonIdsByCourse: Record<string, string[]>;
  /** Visible lessons per module id (needed for stages that take only some modules). */
  lessonIdsByModule?: Record<string, string[]>;
  moduleTitles?: Record<string, string>;
  /** Lessons the student completed in the last 28 days (for the personal pace). */
  recentCompletions?: number;
  completedLessonIds: Set<string>;
  /** Stage index suggested by the placement questionnaire (new students). */
  placementStage: number | null;
  today?: Date;
}

export interface Journey {
  stages: StageProgress[];
  /** Index of the stage the student is in now (STAGES.length = all done). */
  currentIndex: number;
  extras: CourseProgress[];
  totalDone: number;
  hasAnyProgress: boolean;
  /** Stage the student is expected to be in at the end of the plan. */
  planTargetIndex: number;
  /** Lessons per week used for the estimates. */
  pace: number;
  /** True when the pace comes from the student's own last 4 weeks. */
  paceIsPersonal: boolean;
}

function partProgress(input: JourneyInput, part: StagePart): CourseProgress | null {
  const course = input.courses.find((c) => c.id === part.courseId);
  if (!course) return null;
  const lessons = part.moduleIds
    ? part.moduleIds.flatMap((m) => input.lessonIdsByModule?.[m] ?? [])
    : input.lessonIdsByCourse[part.courseId] ?? [];
  if (lessons.length === 0 && part.moduleIds) return null;
  const done = lessons.filter((l) => input.completedLessonIds.has(l)).length;
  const subtitle = part.moduleIds
    ? part.moduleIds.map((m) => input.moduleTitles?.[m]).filter(Boolean).join(' · ') || null
    : null;
  return {
    key: part.moduleIds ? `${part.courseId}:${part.moduleIds.join(',')}` : part.courseId,
    id: part.courseId,
    title: course.title,
    subtitle,
    thumbnailUrl: course.thumbnail_url ?? null,
    total: lessons.length,
    done,
    pct: lessons.length ? Math.round((done / lessons.length) * 100) : 0,
  };
}

const addDays = (d: Date, days: number) => new Date(d.getTime() + days * 86_400_000);

export function computeJourney(input: JourneyInput): Journey {
  const today = input.today ?? new Date();
  const placement = input.placementStage;

  const stages: StageProgress[] = STAGES.map((def, index) => {
    const courses = def.parts
      .map((part) => partProgress(input, part))
      .filter((c): c is CourseProgress => c !== null);
    const total = courses.reduce((s, c) => s + c.total, 0);
    const done = courses.reduce((s, c) => s + c.done, 0);
    const finished = total > 0 && done / total >= STAGE_DONE_THRESHOLD;
    return {
      def,
      index,
      courses,
      total,
      done,
      pct: total ? Math.round((done / total) * 100) : 0,
      status: finished ? 'done' : 'upcoming',
      weeks: 0,
      plannedEnd: null,
      inPlan: false,
    } as StageProgress;
  });

  // Stages before the placement start are "skipped" (already known), unless
  // the student actually finished them.
  if (placement !== null) {
    stages.forEach((s) => {
      if (s.index < placement && s.status !== 'done') s.status = 'skipped';
    });
  }

  // Current stage: the first one that is neither done nor skipped.
  let currentIndex = stages.findIndex((s) => s.status === 'upcoming');
  if (currentIndex === -1) currentIndex = stages.length;
  else stages[currentIndex].status = 'current';

  // Pace: the student's own (last 4 weeks) when there is enough of it.
  const recent = input.recentCompletions ?? 0;
  const paceIsPersonal = recent >= MIN_RECENT_FOR_PERSONAL_PACE;
  const pace = paceIsPersonal ? Math.max(1, recent / 4) : DEFAULT_LESSONS_PER_WEEK;
  stages.forEach((s) => { s.weeks = Math.max(1, Math.ceil(s.total / pace)); });

  // 3-month plan: remaining lessons of the current stage, then full stages.
  let cursor = today;
  const planEnd = addDays(today, PLAN_WEEKS * 7);
  let planTargetIndex = currentIndex;
  for (let i = currentIndex; i < stages.length; i++) {
    const s = stages[i];
    const remainingLessons = i === currentIndex ? s.total - s.done : s.total;
    cursor = addDays(cursor, Math.max(1, Math.round((remainingLessons / pace) * 7)));
    s.plannedEnd = cursor;
    s.inPlan = cursor <= planEnd;
    if (s.inPlan) planTargetIndex = Math.min(i + 1, stages.length);
  }

  const extras = EXTRA_COURSE_IDS
    .map((courseId) => partProgress(input, { courseId }))
    .filter((c): c is CourseProgress => c !== null);

  const totalDone = input.completedLessonIds.size;

  return {
    stages,
    currentIndex,
    extras,
    totalDone,
    hasAnyProgress: totalDone > 0,
    planTargetIndex,
    pace,
    paceIsPersonal,
  };
}
