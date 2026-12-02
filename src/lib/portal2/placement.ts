// Portal 2.0 — placement questionnaire for brand-new students.
//
// Friendly multiple choice, no grades and no "wrong answer" feedback: every
// question has a "not yet" option, and the result is only a suggested
// starting stage on the map. Draft pending Romina's approval.

import type { Lang } from './journey';

type L10n = Record<Lang, string>;

export interface PlacementOption {
  label: L10n;
  points: number;
}

export interface PlacementQuestion {
  id: string;
  prompt: L10n;
  /** Hebrew text shown big (for the small reading checks). */
  hebrew?: string;
  options: PlacementOption[];
  /** Goal question — personalises the message, does not change the level. */
  scored: boolean;
}

const NOT_YET: L10n = { es: 'Todavía no lo sé', he: 'עוד לא יודע/ת', en: "I don't know yet" };

export const PLACEMENT_QUESTIONS: PlacementQuestion[] = [
  {
    id: 'time',
    scored: true,
    prompt: { es: '¿Hace cuánto estudias hebreo?', he: 'כמה זמן את/ה לומד/ת עברית?', en: 'How long have you been studying Hebrew?' },
    options: [
      { label: { es: 'Recién empiezo', he: 'רק מתחיל/ה', en: 'Just starting' }, points: 0 },
      { label: { es: 'Menos de 6 meses', he: 'פחות מחצי שנה', en: 'Less than 6 months' }, points: 1 },
      { label: { es: 'Entre 6 meses y 2 años', he: 'בין חצי שנה לשנתיים', en: '6 months to 2 years' }, points: 2 },
      { label: { es: 'Más de 2 años', he: 'יותר משנתיים', en: 'More than 2 years' }, points: 3 },
    ],
  },
  {
    id: 'reading',
    scored: true,
    prompt: { es: '¿Puedes leer las letras hebreas?', he: 'את/ה יכול/ה לקרוא את האותיות?', en: 'Can you read the Hebrew letters?' },
    options: [
      { label: { es: 'Todavía no', he: 'עדיין לא', en: 'Not yet' }, points: 0 },
      { label: { es: 'Algunas letras', he: 'חלק מהאותיות', en: 'Some letters' }, points: 1 },
      { label: { es: 'Leo, pero despacio', he: 'קורא/ת, אבל לאט', en: 'Yes, slowly' }, points: 2 },
      { label: { es: 'Leo con fluidez', he: 'קורא/ת בשטף', en: 'Yes, fluently' }, points: 3 },
    ],
  },
  {
    id: 'greeting',
    scored: true,
    prompt: { es: '¿Qué significa esta frase?', he: 'מה פירוש המשפט?', en: 'What does this sentence mean?' },
    hebrew: 'שָׁלוֹם, מָה שְׁלוֹמְךָ?',
    options: [
      { label: { es: 'Hola, ¿cómo estás?', he: 'שלום, מה שלומך?', en: 'Hi, how are you?' }, points: 2 },
      { label: { es: 'Buenos días', he: 'בוקר טוב', en: 'Good morning' }, points: 0 },
      { label: { es: 'Muchas gracias', he: 'תודה רבה', en: 'Thank you' }, points: 0 },
      { label: NOT_YET, points: 0 },
    ],
  },
  {
    id: 'introduce',
    scored: true,
    prompt: {
      es: '¿Puedes presentarte en hebreo? (nombre, de dónde eres, a qué te dedicas)',
      he: 'את/ה יכול/ה להציג את עצמך בעברית? (שם, מאיפה, במה עוסק/ת)',
      en: 'Can you introduce yourself in Hebrew?',
    },
    options: [
      { label: { es: 'Todavía no', he: 'עדיין לא', en: 'Not yet' }, points: 0 },
      { label: { es: 'Con ayuda', he: 'עם עזרה', en: 'With help' }, points: 1 },
      { label: { es: 'Sí, con frases simples', he: 'כן, במשפטים פשוטים', en: 'Yes, simply' }, points: 2 },
      { label: { es: 'Sí, sin problema', he: 'כן, בלי בעיה', en: 'Yes, easily' }, points: 3 },
    ],
  },
  {
    id: 'past',
    scored: true,
    prompt: { es: '¿Qué palabra completa la frase? «Ayer yo ___ al súper»', he: 'איזו מילה משלימה את המשפט?', en: 'Which word completes the sentence? "Yesterday I ___ to the store"' },
    hebrew: 'אֶתְמוֹל אֲנִי ___ לַסּוּפֶּר',
    options: [
      { label: { es: 'הָלַכְתִּי', he: 'הָלַכְתִּי', en: 'הָלַכְתִּי' }, points: 3 },
      { label: { es: 'הוֹלֵךְ', he: 'הוֹלֵךְ', en: 'הוֹלֵךְ' }, points: 0 },
      { label: { es: 'אֵלֵךְ', he: 'אֵלֵךְ', en: 'אֵלֵךְ' }, points: 0 },
      { label: NOT_YET, points: 0 },
    ],
  },
  {
    id: 'street',
    scored: true,
    prompt: {
      es: 'En la calle, en el banco o en el súper, cuando te hablan en hebreo…',
      he: 'ברחוב, בבנק או בסופר, כשמדברים איתך בעברית…',
      en: 'In the street, at the bank or the store, when people speak Hebrew to you…',
    },
    options: [
      { label: { es: 'Paso al español o al inglés', he: 'עובר/ת לספרדית או לאנגלית', en: 'I switch to Spanish/English' }, points: 0 },
      { label: { es: 'Entiendo algo, pero no respondo', he: 'מבין/ה קצת, אבל לא עונה', en: 'I understand a bit but don’t answer' }, points: 1 },
      { label: { es: 'Me defiendo con frases cortas', he: 'מסתדר/ת במשפטים קצרים', en: 'I manage with short phrases' }, points: 2 },
      { label: { es: 'Converso sin problema', he: 'משוחח/ת בלי בעיה', en: 'I talk without problems' }, points: 3 },
    ],
  },
  {
    id: 'goal',
    scored: false,
    prompt: { es: '¿Qué te gustaría lograr en los próximos 3 meses?', he: 'מה הכי חשוב לך להשיג בשלושת החודשים הקרובים?', en: 'What would you like to achieve in the next 3 months?' },
    options: [
      { label: { es: 'Leer y entender lo que veo', he: 'לקרוא ולהבין מה שאני רואה', en: 'Read and understand what I see' }, points: 0 },
      { label: { es: 'Hablar en la calle sin miedo', he: 'לדבר ברחוב בלי פחד', en: 'Speak in the street without fear' }, points: 0 },
      { label: { es: 'Usar el hebreo en el trabajo', he: 'להשתמש בעברית בעבודה', en: 'Use Hebrew at work' }, points: 0 },
      { label: { es: 'Entender a mi familia y amigos', he: 'להבין את המשפחה והחברים', en: 'Understand family and friends' }, points: 0 },
    ],
  },
];

/** answers: question id → chosen option index. Returns a stage index 0..3. */
export function placementStage(answers: Record<string, number>): number {
  let score = 0;
  for (const q of PLACEMENT_QUESTIONS) {
    if (!q.scored) continue;
    const idx = answers[q.id];
    if (idx !== undefined) score += q.options[idx]?.points ?? 0;
  }
  // Can't read yet → always start at the base, whatever else was answered.
  if ((answers.reading ?? 0) <= 1) return 0;
  if (score >= 14) return 3;
  if (score >= 10) return 2;
  if (score >= 5) return 1;
  return 0;
}

// ── Storage (demo: per-browser; at launch this moves to the profile) ──
const key = (userId: string) => `portal2:placement:${userId}`;

export interface PlacementResult {
  stage: number;
  goal: number | null;
  answeredAt: string;
}

export function loadPlacement(userId: string): PlacementResult | null {
  try {
    const raw = localStorage.getItem(key(userId));
    return raw ? (JSON.parse(raw) as PlacementResult) : null;
  } catch {
    return null;
  }
}

export function savePlacement(userId: string, result: PlacementResult) {
  try {
    localStorage.setItem(key(userId), JSON.stringify(result));
  } catch { /* ignore */ }
  window.dispatchEvent(new Event('portal2:placement'));
}
