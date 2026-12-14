// The weekly email for students who never set a weekly goal: who gets it and what
// it says. Pure (no Deno or network imports), unit-tested beside this file.

import { esc, firstName } from './lifecycle-templates.ts';
import { renderEmailMap, type EmailMap } from './journey-map.ts';

/** After this long away the mail pauses; it resumes by itself once they return. */
export const WEEKLY_MAX_IDLE_DAYS = 30;

export interface WeeklyStudent { id: string; email: string | null; createdAt: string; lastActiveAt: string | null }

export interface WeeklyExclusions {
  /** Any student with a goal row: they get the goal email, or switched it off. */
  withGoal: ReadonlySet<string>;
  doNotContact: ReadonlySet<string>;
  cancelled: ReadonlySet<string>;
  accessClosed: ReadonlySet<string>;
  unsubscribed: ReadonlySet<string>;
}

export function selectWeeklySummary(students: WeeklyStudent[], x: WeeklyExclusions, weekEnd: Date, now: Date): WeeklyStudent[] {
  const idleLimit = now.getTime() - WEEKLY_MAX_IDLE_DAYS * 86_400_000;
  return students.filter((s) =>
    !!s.email &&
    !x.withGoal.has(s.id) && !x.doNotContact.has(s.id) && !x.cancelled.has(s.id) &&
    !x.accessClosed.has(s.id) && !x.unsubscribed.has(s.id) &&
    // Joined after the week being summed up: nothing to tell them yet.
    new Date(s.createdAt).getTime() < weekEnd.getTime() &&
    new Date(s.lastActiveAt ?? s.createdAt).getTime() > idleLimit);
}

export interface WeeklySummaryInput {
  fullName: string | null;
  lessons: number;
  /** Lessons in the week before. */
  previousLessons: number;
  minutes: number;
  reviewedLessons: number;
  map: EmailMap | null;
  siteUrl: string;
  ctaUrl: string;
  unsubscribeUrl: string;
}

const lecciones = (n: number) => `${n} ${n === 1 ? 'lección' : 'lecciones'}`;

function duration(minutes: number): string {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function weeklySummaryEmail(i: WeeklySummaryInput): { subject: string; html: string } {
  const name = firstName(i.fullName);
  const comma = name ? `, ${name}` : '';
  const studied = i.lessons > 0 || i.minutes > 0;

  const subject = !studied ? `Te extrañamos${comma} — una lección y empiezas 🌱`
    : i.lessons > 0 ? `Tu semana en hebreo${comma}: ${lecciones(i.lessons)} 💛`
    : `Tu semana en hebreo${comma} 💛`;

  const message = !studied ? 'Esta semana no registramos lecciones. No pasa nada: una sola lección hoy alcanza para volver. 🌱'
    : i.lessons > i.previousLessons && i.previousLessons > 0 ? '¡Vas en aumento! Esta semana hiciste más que la anterior. Esa constancia es la que construye el idioma. 🔥'
    : '¡Bien hecho! Cada rato que le dedicas al hebreo suma. Sigamos esta semana. 💪';

  const big = i.lessons > 0 ? lecciones(i.lessons) : duration(i.minutes);
  const small = i.lessons > 0 ? (i.lessons === 1 ? 'completada esta semana' : 'completadas esta semana') : 'de estudio esta semana';
  const row = (html: string) => `<div style="font-size:14px;color:#3D2E26;margin:8px 0">${html}</div>`;
  const diff = i.lessons - i.previousLessons;
  const rows = [
    i.lessons > 0 && i.minutes > 0 ? row(`⏱ <b>${duration(i.minutes)} de estudio</b> esta semana`) : '',
    i.reviewedLessons > 0 ? row(`🔁 <b>Repasaste ${lecciones(i.reviewedLessons)}</b> — cada repaso suma a tu tiempo de estudio`) : '',
    studied && i.previousLessons > 0 && diff !== 0
      ? row(`${diff > 0 ? '↑' : '↓'} ${lecciones(Math.abs(diff))} ${diff > 0 ? 'más' : 'menos'} que la semana pasada`) : '',
  ].join('');

  const html = `<!doctype html><html lang="es" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#FBF4DE;font-family:system-ui,Arial,sans-serif">
  <div style="max-width:560px;margin:0 auto;padding:24px">
    <div style="background:#C4582A;background:linear-gradient(135deg,#C4582A,#A14823);color:#FBF4DE;padding:18px 22px;border-radius:16px 16px 0 0;font-weight:800">🎓 Romina Hebreo</div>
    <div style="background:#fff;padding:24px;border-radius:0 0 16px 16px">
      <p style="font-size:18px;font-weight:700;color:#2A2320;margin:0 0 12px">¡Hola${esc(comma)}! 👋</p>
      ${studied ? `<p style="font-size:26px;font-weight:800;color:#2A2320;margin:0">${big} <span style="font-size:15px;font-weight:600;color:#8A7A6D">${small}</span></p>` : ''}
      <div style="font-size:14px;line-height:1.55;color:#3D2E26;background:#FBF7EE;border-left:3px solid #C4582A;padding:10px 12px;border-radius:8px;margin:16px 0">${message}</div>
      ${rows}
      ${i.map ? renderEmailMap(i.map, `${i.siteUrl}/mi-camino`) : ''}
      <a href="${esc(i.ctaUrl)}" style="display:inline-block;margin-top:14px;background:#C4582A;color:#fff;font-weight:800;padding:13px 22px;border-radius:12px;text-decoration:none">Continuar aprendiendo →</a>
      <div style="border-top:1px solid #F1E7D6;margin:22px 0 0;padding:16px 0 0;font-size:13px;line-height:1.55;color:#3D2E26">🎯 <b>¿Te pones una meta semanal?</b> Elige cuánto quieres estudiar y cada lunes te contamos cómo vas. <a href="${esc(i.siteUrl)}/mi-camino" style="color:#C4582A;font-weight:700">Definir mi meta</a></div>
    </div>
    <div style="text-align:center;font-size:11px;color:#9a8b7d;padding:14px;line-height:1.7">
      Recibes este correo porque eres parte de Hebreo y Adaptación.<br>
      <a href="${esc(i.unsubscribeUrl)}" style="color:#9a8b7d">Darse de baja</a>
    </div>
  </div></body></html>`;
  return { subject, html };
}
