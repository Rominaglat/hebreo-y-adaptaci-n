// Portal 2.0 — the learning map ("Mi camino").
//
// The student's path is split into STAGES; each stage groups 1–2 courses.
// Where a student stands is computed only from lessons they actually
// completed (lesson_completions), plus — for brand-new students — the stage
// the placement questionnaire suggested.
//
// NOTE: stage contents/texts are a first proposal pending Romina's review.

export type Lang = 'es' | 'he' | 'en';
type L10n = Record<Lang, string>;

export interface StageDef {
  key: string;
  /** Short label on the map pin, e.g. "A". */
  badge: string;
  name: L10n;
  courseIds: string[];
  /** "At the end of this stage you will be able to…" */
  outcome: L10n;
  /** How it changes your life in Israel. */
  lifeImpact: L10n;
  /** Realistic weeks at ~3 h/week. */
  weeks: number;
  emoji: string;
}

export const STAGES: StageDef[] = [
  {
    key: 'A',
    badge: 'A',
    emoji: '🌱',
    name: { es: 'La base', he: 'הבסיס', en: 'The basics' },
    courseIds: [
      'e10c66aa-739e-4cf9-87c4-b370702b60c3', // Fundamentos del hebreo y comunicación
      '6fbfecff-32ee-4f90-b169-33496824f9ce', // Ezra nivel A
    ],
    outcome: {
      es: 'Leer en hebreo, presentarte y entender las frases básicas del día a día.',
      he: 'לקרוא עברית, להציג את עצמך ולהבין את המשפטים הבסיסיים של היומיום.',
      en: 'Read Hebrew, introduce yourself and understand everyday basic phrases.',
    },
    lifeImpact: {
      es: 'Lees los carteles de la calle y saludas en hebreo sin pasar al español.',
      he: 'קוראים שלטים ברחוב ומברכים בעברית בלי לעבור לספרדית.',
      en: 'You read street signs and greet people in Hebrew.',
    },
    weeks: 4,
  },
  {
    key: 'B',
    badge: 'B',
    emoji: '💬',
    name: { es: 'Comunicar bien', he: 'לתקשר נכון', en: 'Communicate well' },
    courseIds: [
      '28f3d489-156f-4602-8a4e-109dd7a36f0d', // Comunicación correcta y práctica
      '487e5f25-7504-4e6c-908d-446a2c81daa4', // Ezra B
    ],
    outcome: {
      es: 'Armar frases correctas y mantener un intercambio corto sin pasar al español.',
      he: 'לבנות משפטים נכונים ולנהל שיחה קצרה בלי לעבור לספרדית.',
      en: 'Build correct sentences and hold a short exchange.',
    },
    lifeImpact: {
      es: 'Pides en un café, hablas con el vecino o resuelves un trámite simple en hebreo.',
      he: 'מזמינים בבית קפה, מדברים עם השכן או מסדרים סידור פשוט בעברית.',
      en: 'You order at a café, chat with a neighbour or handle a simple errand.',
    },
    weeks: 4,
  },
  {
    key: 'C',
    badge: 'C',
    emoji: '❤️',
    name: { es: 'El corazón del verbo', he: 'לב הפועל', en: 'The heart of the verb' },
    courseIds: [
      'd7da89cd-9f62-480d-b98e-6c60de282fdb', // El corazón del verbo – Presente y pasado
    ],
    outcome: {
      es: 'Usar los verbos en presente y pasado para contar lo que haces y lo que hiciste.',
      he: 'להשתמש בפעלים בהווה ובעבר כדי לספר מה אתם עושים ומה עשיתם.',
      en: 'Use verbs in present and past to tell what you do and did.',
    },
    lifeImpact: {
      es: 'Cuentas tu día y te explicas en el médico o en el trabajo con tus propias palabras.',
      he: 'מספרים על היום שלכם ומסבירים את עצמכם אצל הרופא או בעבודה במילים שלכם.',
      en: 'You tell your day and explain yourself at the doctor or at work.',
    },
    weeks: 5,
  },
  {
    key: 'D',
    badge: 'D',
    emoji: '🗣️',
    name: { es: 'Conversación', he: 'שיחה', en: 'Conversation' },
    courseIds: [
      '5a926c48-bbf6-4e66-b19a-18902d7691d9', // Hebreo conversacional
      'ba2f221f-1f2b-49aa-9193-a27a5d6b16ee', // Hebreo conversacional PRO
    ],
    outcome: {
      es: 'Sostener una conversación real, entender respuestas rápidas y dar tu opinión.',
      he: 'לנהל שיחה אמיתית, להבין תשובות מהירות ולהביע דעה.',
      en: 'Hold a real conversation, follow fast replies and give your opinion.',
    },
    lifeImpact: {
      es: 'Hablas con israelíes sin miedo: en el trabajo, con amigos y en la familia.',
      he: 'מדברים עם ישראלים בלי פחד: בעבודה, עם חברים ובמשפחה.',
      en: 'You talk with Israelis without fear — at work, with friends, with family.',
    },
    weeks: 6,
  },
];

/** Always open, outside the stages — "side quests". */
export const EXTRA_COURSE_IDS = [
  '8cf1d6af-4e15-4dbf-b818-7a563e22b7d9', // Cortitos e importantes
  'a3808155-e5b1-4152-9f57-527e75e75e6a', // VIVOS – comunidad VIP
  '01074cb4-daa9-4915-8b52-de88b4dc0bea', // Hebreo para todos
  '4f03c989-4cc4-4b15-bdbf-03f0e8a984d0', // Sesiones entre alumnos – Salas de estudio
  'ccbb083c-46fb-45b6-b04e-cc5b3db14247', // Porqué estoy aquí
];

/** A stage counts as finished at this share of its lessons. */
export const STAGE_DONE_THRESHOLD = 0.9;
/** Plan horizon shown to the student. */
export const PLAN_WEEKS = 13;

export interface CourseProgress {
  id: string;
  title: string;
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
  /** Planned finish date (only for current/upcoming stages). */
  plannedEnd: Date | null;
  /** True when the planned finish falls within the 3-month plan. */
  inPlan: boolean;
}

export interface JourneyInput {
  courses: { id: string; title: string; thumbnail_url?: string | null }[];
  /** Visible lessons per course id. */
  lessonIdsByCourse: Record<string, string[]>;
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
}

function courseProgress(input: JourneyInput, id: string): CourseProgress | null {
  const course = input.courses.find((c) => c.id === id);
  if (!course) return null;
  const lessons = input.lessonIdsByCourse[id] ?? [];
  const done = lessons.filter((l) => input.completedLessonIds.has(l)).length;
  return {
    id,
    title: course.title,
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
    const courses = def.courseIds
      .map((id) => courseProgress(input, id))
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

  // 3-month plan: remaining share of the current stage, then full stages.
  let cursor = today;
  const planEnd = addDays(today, PLAN_WEEKS * 7);
  let planTargetIndex = currentIndex;
  for (let i = currentIndex; i < stages.length; i++) {
    const s = stages[i];
    const remaining = i === currentIndex && s.total ? 1 - s.done / s.total : 1;
    cursor = addDays(cursor, Math.max(1, Math.round(s.def.weeks * 7 * remaining)));
    s.plannedEnd = cursor;
    s.inPlan = cursor <= planEnd;
    if (s.inPlan) planTargetIndex = Math.min(i + 1, stages.length);
  }

  const extras = EXTRA_COURSE_IDS
    .map((id) => courseProgress(input, id))
    .filter((c): c is CourseProgress => c !== null);

  const totalDone = input.completedLessonIds.size;

  return {
    stages,
    currentIndex,
    extras,
    totalDone,
    hasAnyProgress: totalDone > 0,
    planTargetIndex,
  };
}
