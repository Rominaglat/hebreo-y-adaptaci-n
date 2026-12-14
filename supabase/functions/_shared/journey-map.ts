// The learning map ("Mi camino") for the weekly email. Pure: no Deno or network
// imports, so vitest runs it beside the portal copy in src/lib/portal2/journey.ts.
// Keep the two in step: src/lib/portal2/journey-email.test.ts checks the stage
// split, the texts and the resulting position against the portal.

export interface EmailStage {
  badge: string;
  emoji: string;
  name: string;
  outcome: string;
  parts: { courseId: string; moduleIds?: string[] }[];
}

export const EMAIL_STAGES: EmailStage[] = [
  {
    badge: "A", emoji: "🌱", name: "La base",
    outcome: "Armar oraciones simples, hacer preguntas y usar los números.",
    parts: [
      { courseId: "e10c66aa-739e-4cf9-87c4-b370702b60c3" },
      { courseId: "28f3d489-156f-4602-8a4e-109dd7a36f0d" },
      { courseId: "6fbfecff-32ee-4f90-b169-33496824f9ce", moduleIds: ["72a0bbbc-30dc-4bbe-8bc6-28e2e861227c"] },
    ],
  },
  {
    badge: "B", emoji: "💬", name: "Comunicar bien",
    outcome: "Todo lo anterior y además usar preposiciones y conectores, conjugarlos, y decir hay / no hay (יש / אין).",
    parts: [
      { courseId: "6fbfecff-32ee-4f90-b169-33496824f9ce", moduleIds: ["bdc2e760-ade8-40e0-86e4-cef0244c2b10"] },
      { courseId: "487e5f25-7504-4e6c-908d-446a2c81daa4", moduleIds: ["0a6a8ae2-8c6b-4147-8897-f326d76dd419"] },
    ],
  },
  {
    badge: "C", emoji: "⚡", name: "Los verbos",
    outcome: "Ampliar tu comunicación con verbos activos y reflexivos en presente y pasado, reconocer familias de palabras y pasar de יש / אין al verbo להיות.",
    parts: [
      { courseId: "d7da89cd-9f62-480d-b98e-6c60de282fdb" },
      { courseId: "487e5f25-7504-4e6c-908d-446a2c81daa4", moduleIds: ["8dc2398b-d7af-4ed5-93bd-3354e5840ed6"] },
    ],
  },
  {
    badge: "D", emoji: "🗣️", name: "Conversación",
    outcome: "Expresar un proceso, describir con precisión, explicar la lógica de una situación, dar tu opinión, comparar y contrastar, contar una experiencia, hablar de tus planes y expresarte con más libertad.",
    parts: [
      { courseId: "5a926c48-bbf6-4e66-b19a-18902d7691d9" },
      { courseId: "ba2f221f-1f2b-49aa-9193-a27a5d6b16ee" },
    ],
  },
];

export const EMAIL_MAP_COURSE_IDS = [...new Set(EMAIL_STAGES.flatMap((s) => s.parts.map((p) => p.courseId)))];

/** A stage counts as finished at this share of its lessons. */
const DONE_SHARE = 0.9;

export interface MapStructure {
  courses: { id: string; title: string }[];
  /** Visible lessons per course / module id. */
  lessonIdsByCourse: Record<string, string[]>;
  lessonIdsByModule: Record<string, string[]>;
}

export type MapStatus = "done" | "skipped" | "current" | "upcoming";

export interface EmailMap {
  stages: { status: MapStatus; total: number; done: number; pct: number }[];
  /** EMAIL_STAGES.length when every stage is finished. */
  currentIndex: number;
  /** Where the student should go now. */
  next: { id: string; title: string; started: boolean } | null;
  /** Lessons left until the current stage counts as finished. */
  toNextStage: number;
}

export function computeEmailMap(s: MapStructure, completed: ReadonlySet<string>, placementStage: number | null): EmailMap {
  const partsOf = (i: number) => EMAIL_STAGES[i].parts.flatMap((part) => {
    const course = s.courses.find((c) => c.id === part.courseId);
    const lessons = part.moduleIds
      ? part.moduleIds.flatMap((m) => s.lessonIdsByModule[m] ?? [])
      : s.lessonIdsByCourse[part.courseId] ?? [];
    if (!course || (part.moduleIds && !lessons.length)) return [];
    return [{ course, total: lessons.length, done: lessons.filter((l) => completed.has(l)).length }];
  });
  const stages: EmailMap["stages"] = EMAIL_STAGES.map((_, i) => {
    const parts = partsOf(i);
    const total = parts.reduce((n, p) => n + p.total, 0);
    const done = parts.reduce((n, p) => n + p.done, 0);
    const finished = total > 0 && done / total >= DONE_SHARE;
    const status: MapStatus = finished ? "done" : placementStage !== null && i < placementStage ? "skipped" : "upcoming";
    return { status, total, done, pct: total ? Math.round((done / total) * 100) : 0 };
  });
  let currentIndex = stages.findIndex((x) => x.status === "upcoming");
  if (currentIndex === -1) return { stages, currentIndex: stages.length, next: null, toNextStage: 0 };
  const cur = stages[currentIndex];
  cur.status = "current";
  const open = partsOf(currentIndex).find((p) => Math.round((p.done / (p.total || 1)) * 100) < 100);
  return {
    stages, currentIndex,
    next: open ? { id: open.course.id, title: open.course.title, started: open.done > 0 } : null,
    toNextStage: Math.max(0, Math.ceil(cur.total * DONE_SHARE - 1e-9) - cur.done),
  };
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const lessons = (n: number) => `${n} ${n === 1 ? "lección" : "lecciones"}`;

/** One line about where the student stands. Says only what the numbers support. */
export function mapEncouragement(m: EmailMap): string {
  const n = EMAIL_STAGES.length;
  if (m.currentIndex >= n) return "¡Recorriste todo el camino! 🏁 Ahora toca mantenerlo vivo: repasa, practica y habla.";
  const cur = m.stages[m.currentIndex];
  const after = EMAIL_STAGES[m.currentIndex + 1];
  const stage = after ? `la etapa ${after.badge}: ${after.name} ${after.emoji}` : "";
  const goal = after ? `llegar a ${stage}` : "completar todo el camino 🏁";
  if (cur.done > 0 && m.toNextStage <= 7) return `¡Ya casi! Te ${m.toNextStage === 1 ? "falta" : "faltan"} solo ${lessons(m.toNextStage)} para ${goal}`;
  if (cur.done > 0) return `Ya completaste ${lessons(cur.done)} de esta etapa. Cada una te acerca ${after ? `a ${stage}` : "al final del camino 🏁"}`;
  if (m.stages.some((x) => x.status === "done")) return "¡Terminaste una etapa y empiezas otra! Lo que ya aprendiste va contigo. 💛";
  return "Tu camino empieza aquí. La primera lección es el paso más importante. 🌱";
}

/** Tables and inline styles only, so it also holds in Outlook and Gmail. */
export function renderEmailMap(m: EmailMap, mapUrl: string): string {
  const GREEN = "#2FA36B", ORANGE = "#C4582A", IDLE = "#EADFCB";
  const n = EMAIL_STAGES.length;
  const line = (color: string) => `<td style="padding:0"><div style="height:5px;line-height:5px;font-size:0;background:${color}">&nbsp;</div></td>`;
  // The road is coloured up to the current stop.
  const road = (i: number) => (i < 0 || i >= n - 1 ? "transparent" : i < m.currentIndex ? GREEN : IDLE);
  const cells = EMAIL_STAGES.map((s, i) => {
    const st = m.stages[i].status;
    const passed = st === "done" || st === "skipped";
    const bg = passed ? GREEN : st === "current" ? ORANGE : "#F6EEDF";
    const tag = st === "current" ? `<span style="display:inline-block;background:#2A2320;color:#fff;font-size:10px;font-weight:700;border-radius:999px;padding:3px 7px;white-space:nowrap">Estás aquí</span>`
      : passed ? `<span style="color:${GREEN};font-size:14px;font-weight:800">✓</span>` : "&nbsp;";
    return `<td width="25%" valign="top" align="center" style="padding:0">
      <div style="height:32px;line-height:22px">${tag}</div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>
        ${line(road(i - 1))}
        <td width="48" align="center" valign="middle" style="width:48px;height:48px;border-radius:24px;background:${bg};font-size:22px;line-height:48px">${s.emoji}</td>
        ${line(road(i))}
      </tr></table>
      <div style="font-size:10.5px;line-height:1.3;color:${st === "current" ? ORANGE : "#6F6054"};font-weight:${st === "upcoming" ? 600 : 800};padding:6px 0 0">${s.badge}<br>${esc(s.name)}</div>
    </td>`;
  }).join("");

  const cur = EMAIL_STAGES[m.currentIndex];
  const p = m.stages[m.currentIndex];
  const detail = cur && p ? `
    <div style="font-size:15px;font-weight:800;color:#2A2320;margin:18px 0 2px">Estás en la etapa ${cur.badge}: ${esc(cur.name)} ${cur.emoji}</div>
    <div style="font-size:12px;color:#8A7A6D">${p.done} de ${p.total} lecciones · ${p.pct}%</div>
    <div style="font-size:13px;line-height:1.5;color:#3D2E26;margin:10px 0 0"><b>Al terminar esta etapa vas a poder:</b> ${esc(cur.outcome).replace(/יש \/ אין/g, '<span style="white-space:nowrap">$&</span>')}</div>
    ${m.next ? `<div style="font-size:13px;line-height:1.5;color:#3D2E26;margin:8px 0 0"><b>Tu próximo paso:</b> ${esc(m.next.title)}</div>` : ""}` : "";

  return `<div style="border-top:1px solid #F1E7D6;margin:22px 0 0;padding:18px 0 0">
    <div style="font-size:16px;font-weight:800;color:#2A2320;margin:0 0 10px">🗺️ Tu camino</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;table-layout:fixed"><tr>${cells}</tr></table>
    ${detail}
    <div style="font-size:14px;line-height:1.55;color:#3D2E26;background:#FBF7EE;border-left:3px solid ${GREEN};padding:10px 12px;border-radius:8px;margin:14px 0 0">${esc(mapEncouragement(m))}</div>
    <div style="margin:10px 0 0"><a href="${esc(mapUrl)}" style="font-size:13px;color:${ORANGE};font-weight:700">Ver mi camino completo</a></div>
  </div>`;
}
