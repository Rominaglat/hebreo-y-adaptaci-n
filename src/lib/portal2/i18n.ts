import { useCallback } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import type { Lang } from './journey';

type L10n = Record<Lang, string>;

// Portal 2.0 strings. Kept apart from LanguageContext so the 2.0 work stays
// in one place; "{x}" placeholders are filled by tr(key, vars).
const STRINGS: Record<string, L10n> = {
  'nav.journey': { es: 'Mi camino', he: 'המסלול שלי', en: 'My path' },

  'journey.title': { es: 'Tu camino en hebreo', he: 'המסלול שלך בעברית', en: 'Your Hebrew path' },
  'journey.subtitle': {
    es: 'Cada etapa es un paso concreto. Toca una etapa para ver qué vas a lograr.',
    he: 'כל שלב הוא צעד ברור. לחצו על שלב כדי לראות מה תשיגו בו.',
    en: 'Each stage is a concrete step. Tap a stage to see what you will achieve.',
  },
  'journey.youAreIn': { es: 'Estás en la etapa', he: 'את/ה בשלב', en: 'You are in stage' },
  'journey.allDone': { es: '¡Completaste todas las etapas! 🎉', he: 'סיימת את כל השלבים! 🎉', en: 'You completed every stage! 🎉' },
  'journey.inThreeMonths': { es: 'En 3 meses vas a llegar a', he: 'בעוד 3 חודשים תגיע/י ל', en: 'In 3 months you will reach' },
  'journey.lessonsDone': { es: '{n} clases completadas', he: '{n} שיעורים הושלמו', en: '{n} lessons completed' },
  'journey.youAreHere': { es: 'Estás aquí', he: 'את/ה כאן', en: 'You are here' },
  'journey.stage': { es: 'Etapa', he: 'שלב', en: 'Stage' },
  'journey.status.done': { es: 'Completada', he: 'הושלם', en: 'Completed' },
  'journey.status.skipped': { es: 'Ya lo sabes', he: 'כבר יודע/ת', en: 'Already known' },
  'journey.status.current': { es: 'Ahora', he: 'עכשיו', en: 'Now' },
  'journey.status.upcoming': { es: 'Próxima', he: 'בהמשך', en: 'Coming up' },
  'journey.outcome': { es: 'Al terminar esta etapa vas a poder…', he: 'בסוף השלב הזה תוכל/י…', en: 'By the end of this stage you will…' },
  'journey.life': { es: 'Cómo cambia tu día a día', he: 'מה זה משנה ביומיום', en: 'How your daily life changes' },
  'journey.time': { es: 'Tiempo estimado', he: 'זמן משוער', en: 'Estimated time' },
  'journey.weeks': { es: '~{n} semanas', he: '~{n} שבועות', en: '~{n} weeks' },
  'journey.finishBy': { es: 'Terminas aprox. el {d}', he: 'מסיימים בערך ב-{d}', en: 'You finish around {d}' },
  'journey.courses': { es: 'Cursos de esta etapa', he: 'הקורסים בשלב', en: 'Courses in this stage' },
  'journey.continue': { es: 'Continuar', he: 'להמשיך', en: 'Continue' },
  'journey.start': { es: 'Empezar', he: 'להתחיל', en: 'Start' },
  'journey.review': { es: 'Repasar', he: 'לחזור', en: 'Review' },
  'journey.lessons': { es: '{done}/{total} clases', he: '{done}/{total} שיעורים', en: '{done}/{total} lessons' },
  'journey.plan': { es: 'Tu plan para los próximos 3 meses', he: 'התוכנית שלך ל-3 החודשים הקרובים', en: 'Your plan for the next 3 months' },
  'journey.planHint': {
    es: 'Calculado a tu ritmo actual. Si avanzas más rápido, llegas antes 🚀',
    he: 'מחושב לפי הקצב הנוכחי. מתקדמים מהר יותר? מגיעים מוקדם יותר 🚀',
    en: 'Based on your current pace. Go faster and you arrive sooner 🚀',
  },
  'journey.planHintDefault': {
    es: 'Estimado para unas 3 horas de estudio por semana. Cada uno a su ritmo: cuando empieces a avanzar, el plan se ajusta a vos.',
    he: 'הערכה לפי כ-3 שעות לימוד בשבוע. כל אחד בקצב שלו: ברגע שמתחילים להתקדם, התוכנית מתאימה את עצמה אליך.',
    en: 'Estimated for about 3 hours of study a week. Everyone has their own pace: once you start, the plan adapts to you.',
  },
  'journey.extras': { es: 'Siempre disponible', he: 'תמיד פתוח', en: 'Always available' },
  'journey.extrasHint': {
    es: 'Ampliá tus posibilidades de estar en tema en diversas circunstancias.',
    he: 'מרחיבים את האפשרות להיות בעניינים במגוון מצבים.',
    en: 'Broaden your ability to keep up in all kinds of situations.',
  },
  'journey.placementCta': {
    es: '¿Por dónde empiezo? Responde 7 preguntas rápidas y te mostramos tu punto de partida.',
    he: 'מאיפה להתחיל? עונים על 7 שאלות קצרות ומקבלים נקודת התחלה.',
    en: 'Where do I start? Answer 7 quick questions to get your starting point.',
  },
  'live.title': { es: '¡No te pierdas los lives de esta semana! 🎥', he: 'לא לפספס את הלייבים של השבוע! 🎥', en: 'Don’t miss this week’s lives! 🎥' },
  'live.body': {
    es: 'Para tu etapa ({stage}) los encuentros en vivo son:',
    he: 'בשלב שלך ({stage}) המפגשים החיים הם:',
    en: 'For your stage ({stage}) the live sessions are:',
  },
  'live.tue': { es: 'Martes', he: 'יום שלישי', en: 'Tuesday' },
  'live.thu': { es: 'Jueves', he: 'יום חמישי', en: 'Thursday' },
  'live.israelTime': { es: 'Horario de Israel', he: 'לפי שעון ישראל', en: 'Israel time' },
  'live.next': { es: 'Próximo', he: 'הבא', en: 'Next' },
  'live.today': { es: 'Hoy', he: 'היום', en: 'Today' },
  'live.ok': { es: '¡Ahí estaré!', he: 'אהיה שם!', en: 'I’ll be there!' },
  'live.calendar': { es: 'Ver calendario', he: 'ללוח השנה', en: 'See calendar' },
  'journey.placementButton': { es: 'Descubrir mi nivel', he: 'לגלות את הרמה שלי', en: 'Find my level' },
  'journey.viewStudent': { es: 'Ver el mapa de un alumno', he: 'צפייה במפה של תלמיד', en: "View a student's map" },
  'journey.viewingStudent': { es: 'Estás viendo el mapa de', he: 'את/ה צופה במפה של', en: 'You are viewing the map of' },
  'journey.searchStudent': { es: 'Buscar alumno por nombre o email…', he: 'חיפוש תלמיד לפי שם או מייל…', en: 'Search student by name or email…' },
  'journey.backToMine': { es: 'Volver a mi mapa', he: 'חזרה למפה שלי', en: 'Back to my map' },

  'welcome.badge': { es: 'Nuevo', he: 'חדש', en: 'New' },
  'welcome.title': { es: '¡Bienvenido/a al Portal 2.0, {name}!', he: 'ברוכים הבאים לפורטל 2.0, {name}!', en: 'Welcome to Portal 2.0, {name}!' },
  'welcome.body': {
    es: 'Renovamos tu portal para que sepas siempre dónde estás y qué sigue: un mapa con tu camino, una guía paso a paso y todo más claro.',
    he: 'חידשנו את הפורטל כדי שתמיד תדעו איפה אתם ומה הלאה: מפה של המסלול, הדרכה צעד אחר צעד והכול ברור יותר.',
    en: 'We renewed your portal so you always know where you are and what comes next.',
  },
  'welcome.feature.map': { es: 'Tu mapa de etapas', he: 'מפת השלבים שלך', en: 'Your stage map' },
  'welcome.feature.guide': { es: 'Guía paso a paso', he: 'הדרכה צעד אחר צעד', en: 'Step-by-step guide' },
  'welcome.feature.plan': { es: 'Plan de 3 meses', he: 'תוכנית ל-3 חודשים', en: '3-month plan' },
  'welcome.next': { es: 'Empezar', he: 'מתחילים', en: "Let's start" },
  'welcome.later': { es: 'Ahora no', he: 'לא עכשיו', en: 'Not now' },
  'welcome.quizIntro': {
    es: 'Para armar tu mapa, cuéntanos un poco de ti. No es un examen: no hay respuestas malas 😊',
    he: 'כדי לבנות את המפה, ספרו לנו קצת על עצמכם. זה לא מבחן: אין תשובות לא נכונות 😊',
    en: "To build your map, tell us a little about you. It's not a test 😊",
  },
  'welcome.question': { es: 'Pregunta {i} de {n}', he: 'שאלה {i} מתוך {n}', en: 'Question {i} of {n}' },
  'welcome.back': { es: 'Atrás', he: 'חזרה', en: 'Back' },
  'welcome.analyzing': { es: 'Armando tu mapa…', he: 'בונים את המפה שלך…', en: 'Building your map…' },
  'welcome.analyzedProgress': {
    es: 'Miramos las clases que ya hiciste y armamos tu mapa.',
    he: 'הסתכלנו על השיעורים שכבר עשית ובנינו לך את המפה.',
    en: 'We looked at the lessons you already did and built your map.',
  },
  'welcome.resultTitle': { es: 'Tu punto de partida', he: 'נקודת ההתחלה שלך', en: 'Your starting point' },
  'welcome.resultNow': { es: 'Ahora estás en', he: 'עכשיו את/ה ב', en: 'You are now in' },
  'welcome.seeMap': { es: 'Ver mi mapa', he: 'לראות את המפה שלי', en: 'See my map' },

  'tour.next': { es: 'Siguiente', he: 'הבא', en: 'Next' },
  'tour.prev': { es: 'Atrás', he: 'הקודם', en: 'Back' },
  'tour.done': { es: '¡Entendido!', he: 'הבנתי!', en: 'Got it!' },
  'tour.skip': { es: 'Saltar guía', he: 'דילוג', en: 'Skip' },
  'tour.step': { es: '{i} de {n}', he: '{i} מתוך {n}', en: '{i} of {n}' },
  'tour.journey.title': { es: 'Tu mapa', he: 'המפה שלך', en: 'Your map' },
  'tour.journey.body': {
    es: 'Aquí ves en qué etapa estás, qué vas a lograr y qué sigue. Empieza siempre por aquí.',
    he: 'כאן רואים באיזה שלב אתם, מה תשיגו ומה הלאה. תמיד מתחילים מכאן.',
    en: 'See which stage you are in, what you will achieve and what is next.',
  },
  'tour.courses.title': { es: 'Cursos', he: 'קורסים', en: 'Courses' },
  'tour.courses.body': {
    es: 'Todas las clases grabadas. Tu mapa te dice qué curso hacer ahora.',
    he: 'כל השיעורים המוקלטים. המפה אומרת לך איזה קורס לעשות עכשיו.',
    en: 'All recorded lessons. Your map tells you which course is next.',
  },
  'tour.calendar.title': { es: 'Clases en vivo', he: 'שיעורים חיים', en: 'Live classes' },
  'tour.calendar.body': {
    es: 'Cada semana hay un vivo con Romina. Aquí ves la fecha y entras con un clic.',
    he: 'כל שבוע יש לייב עם רומינה. כאן רואים מתי ונכנסים בלחיצה.',
    en: 'Every week there is a live class with Romina. Join from here.',
  },
  'tour.rooms.title': { es: 'Salas de estudio', he: 'חדרי לימוד', en: 'Study rooms' },
  'tour.rooms.body': {
    es: 'Practica hablando con otros alumnos, a tu ritmo y sin presión.',
    he: 'מתרגלים דיבור עם תלמידים אחרים, בקצב שלכם ובלי לחץ.',
    en: 'Practise speaking with other students, no pressure.',
  },
  'tour.ai.title': { es: 'Tu asistente', he: 'העוזר שלך', en: 'Your assistant' },
  'tour.ai.body': {
    es: '¿Una duda sobre una clase? Pregúntale aquí, a cualquier hora.',
    he: 'שאלה על שיעור? שואלים כאן, בכל שעה.',
    en: 'A question about a lesson? Ask here, any time.',
  },
  'tour.help.title': { es: '¿Te perdiste?', he: 'הלכתם לאיבוד?', en: 'Lost?' },
  'tour.help.body': {
    es: 'Este botón siempre está aquí: te muestra esta guía otra vez y el video que explica la comunidad.',
    he: 'הכפתור הזה תמיד כאן: הוא מציג שוב את ההדרכה ואת הסרטון שמסביר את הקהילה.',
    en: 'This button is always here: it replays this guide and the community video.',
  },

  'help.button': { es: 'Ayuda', he: 'עזרה', en: 'Help' },
  'help.tour': { es: 'Ver la guía otra vez', he: 'לראות שוב את ההדרכה', en: 'Replay the guide' },
  'help.video': { es: 'Video: cómo funciona la comunidad', he: 'סרטון: איך הקהילה עובדת', en: 'Video: how the community works' },
  'help.map': { es: 'Ir a mi mapa', he: 'למפה שלי', en: 'Go to my map' },
  'help.quiz': { es: 'Descubrir mi nivel', he: 'לגלות את הרמה שלי', en: 'Find my level' },
  'help.videoSoon': {
    es: 'Aquí va el video de Romina explicando cómo aprovechar la comunidad (vivos, cursos, salas y asistente).',
    he: 'כאן ייכנס הסרטון של רומינה שמסביר איך להפיק את המקסימום מהקהילה.',
    en: "Romina's video explaining how to use the community goes here.",
  },

  'dash.journeyTitle': { es: 'Tu camino', he: 'המסלול שלך', en: 'Your path' },
  'dash.journeyCta': { es: 'Ver mi mapa', he: 'למפה שלי', en: 'See my map' },
};

export function useP2() {
  const { language } = useLanguage();
  const lang = language as Lang;
  const tr = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      let s = STRINGS[key]?.[lang] ?? STRINGS[key]?.es ?? key;
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
      return s;
    },
    [lang],
  );
  const l = useCallback((v: L10n) => v[lang] ?? v.es, [lang]);
  return { tr, l, lang };
}
