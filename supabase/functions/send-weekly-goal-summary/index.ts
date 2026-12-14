// send-weekly-goal-summary — the weekly progress email, in two versions:
//   with a goal     progress towards it; one snapshot row per (user, week_start)
//   without a goal  what they did this week; one lifecycle_email_sends row
//                   (kind weekly_summary) per (user, week_start)
//
// Triggered by pg_cron (Mon 08:00) via pg_net, or manually. Idempotent through
// those rows — a second invocation never double-sends.
// Body (optional): { "dryRun": true, "weekStart": "YYYY-MM-DD" } for testing.
//
// Emails are Spanish (the audience). Public function (verify_jwt=false); abuse
// impact is nil because the send is idempotent per week.

import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { getCorsHeaders } from "../_shared/cors.ts";
import { loadCancelledUserIds, loadSuppressedUserIds } from "../_shared/contact-suppression.ts";
import { countReviewedLessons, creditedMinutes, type CompletedLesson, type WatchedLesson } from "../_shared/study-time.ts";
import { computeEmailMap, EMAIL_MAP_COURSE_IDS, renderEmailMap, type EmailMap, type MapStructure } from "../_shared/journey-map.ts";
import { selectWeeklySummary, weeklySummaryEmail, type WeeklyStudent } from "../_shared/weekly-summary.ts";

const RESEND_API = "https://api.resend.com/emails";
const FROM_EMAIL = Deno.env.get("ANNOUNCE_FROM_EMAIL") ?? Deno.env.get("INVITE_FROM_EMAIL") ?? "Romina Hebreo <noreply@example.com>";
const SITE_URL = (Deno.env.get("INVITE_SITE_URL") ?? "https://app.rominahebreo.com").replace(/\/$/, "");
const REPLY_TO = Deno.env.get("INVITE_REPLY_TO") ?? null;
const DEFAULT_LESSON_MINUTES = 30;
// First week summed up for students without a goal (mailed Monday 2026-12-21).
const SUMMARY_FIRST_WEEK = "2026-12-14";

type Tier = "exceeded" | "met" | "close" | "behind" | "inactive";

function tierFor(pct: number): Tier {
  if (pct <= 0) return "inactive";
  if (pct >= 1.2) return "exceeded";
  if (pct >= 1) return "met";
  if (pct >= 0.7) return "close";
  return "behind";
}

function esc(s: string): string {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// PostgREST caps a response at 1000 rows: page through so a busy week isn't
// silently cut short. A failed page logs and keeps what was read — a partial
// count beats not sending the week's emails at all.
async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const size = 1000;
  const out: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) { console.error("fetchAll page failed", error); return out; }
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < size) return out;
  }
}

function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

function ymd(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

// Monday (UTC) of the week that just ended, relative to `now`.
function lastWeekStart(now: Date): Date {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const daysSinceMonday = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - daysSinceMonday - 7);
  return d;
}

const TIER_COPY: Record<Tier, { subject: (n: string) => string; msg: string }> = {
  exceeded: { subject: (n) => `¡Superaste tu meta esta semana, ${n}! 🏆`, msg: "¡Increíble! Fuiste más allá de tu meta. Esta constancia es justo lo que construye el dominio del idioma. 🔥" },
  met: { subject: (n) => `🎯 ¡Cumpliste tu meta, ${n}!`, msg: "¡Felicidades! Diste justo en el blanco esta semana. Sigue así. 🔥" },
  close: { subject: (n) => `¡Muy cerca, ${n}! Te faltó poquito 🔥`, msg: "Estuviste a nada de tu meta. Un pequeño empujón esta semana y lo logras. 💪" },
  behind: { subject: (n) => `Volvamos al camino esta semana, ${n} 💪`, msg: "Una semana ocupada le pasa a cualquiera. Lo importante es volver — incluso una sola lección hoy te reencamina. Estás más cerca de lo que crees. 🧡" },
  inactive: { subject: (n) => `Te extrañamos, ${n} — una lección y empiezas 🌱`, msg: "Esta semana no registramos actividad. No pasa nada: una sola lección hoy arranca de nuevo tu racha. 🌱" },
};

function buildEmail(opts: {
  name: string; unit: string; target: number; hoursDone: number; lessonsDone: number;
  minutesDone: number; reviewedLessons: number;
  actual: number; pct: number; tier: Tier; streakWeeks: number; trend: number | null;
  ctaUrl: string; unsubscribeUrl: string; map: EmailMap | null;
}): { subject: string; html: string } {
  const copy = TIER_COPY[opts.tier];
  const name = esc(opts.name || "");
  const isHours = opts.unit === "hours";
  const doneStr = isHours ? (opts.hoursDone % 1 ? opts.hoursDone.toFixed(1) : String(opts.hoursDone)) : String(opts.lessonsDone);
  const unitLabel = isHours ? "h" : "lecciones";
  const barPct = Math.max(2, Math.min(100, Math.round(opts.pct * 100)));
  const streakRow = opts.streakWeeks > 0
    ? `<div style="font-size:14px;color:#3D2E26;margin:8px 0">🔥 <b>${opts.streakWeeks === 1 ? "1 semana" : `${opts.streakWeeks} semanas seguidas`}</b> cumpliendo tu meta</div>` : "";
  // An hours goal already leads with study time; a lessons goal gets it as a line.
  const studyRow = (!isHours && opts.minutesDone > 0)
    ? `<div style="font-size:14px;color:#3D2E26;margin:8px 0">⏱ <b>${esc(formatMinutes(opts.minutesDone))} de estudio</b> esta semana</div>` : "";
  const reviewRow = opts.reviewedLessons > 0
    ? `<div style="font-size:14px;color:#3D2E26;margin:8px 0">🔁 <b>Repasaste ${opts.reviewedLessons} ${opts.reviewedLessons === 1 ? "lección" : "lecciones"}</b> — cada repaso suma a tu tiempo de estudio</div>` : "";
  const trendRow = (opts.trend != null && opts.trend !== 0)
    ? `<div style="font-size:14px;color:#3D2E26;margin:8px 0">${opts.trend > 0 ? "↑" : "↓"} ${Math.abs(opts.trend)} ${isHours ? "h" : "lecciones"} ${opts.trend > 0 ? "más" : "menos"} que la semana pasada</div>` : "";

  const html = `<!doctype html><html><body style="margin:0;background:#FBF4DE;font-family:system-ui,Arial,sans-serif">
  <div style="max-width:560px;margin:0 auto;padding:24px">
    <div style="background:linear-gradient(135deg,#C4582A,#A14823);color:#FBF4DE;padding:18px 22px;border-radius:16px 16px 0 0;font-weight:800">🎓 Romina Hebreo</div>
    <div style="background:#fff;padding:24px;border-radius:0 0 16px 16px">
      <p style="font-size:18px;font-weight:700;color:#2A2320;margin:0 0 12px">¡Hola, ${name}! 👋</p>
      <p style="font-size:26px;font-weight:800;color:#2A2320;margin:0">${esc(doneStr)} <span style="font-size:15px;font-weight:600;color:#8A7A6D">/ ${esc(String(opts.target))} ${esc(unitLabel)}</span></p>
      <div style="height:12px;border-radius:999px;background:#F1E7D6;overflow:hidden;margin:12px 0 6px">
        <div style="height:100%;width:${barPct}%;border-radius:999px;background:linear-gradient(90deg,#C4582A,#E0864F)"></div>
      </div>
      <div style="font-size:12px;color:#8A7A6D">${Math.round(opts.pct * 100)}% de tu meta semanal · ${opts.lessonsDone} lecciones completadas</div>
      <div style="font-size:14px;line-height:1.55;color:#3D2E26;background:#FBF7EE;border-left:3px solid #C4582A;padding:10px 12px;border-radius:8px;margin:16px 0">${copy.msg}</div>
      ${studyRow}${reviewRow}${streakRow}${trendRow}
      ${opts.map ? renderEmailMap(opts.map, `${SITE_URL}/mi-camino`) : ""}
      <a href="${esc(opts.ctaUrl)}" style="display:inline-block;margin-top:14px;background:#C4582A;color:#fff;font-weight:800;padding:13px 22px;border-radius:12px;text-decoration:none">Continuar aprendiendo →</a>
    </div>
    <div style="text-align:center;font-size:11px;color:#9a8b7d;padding:14px;line-height:1.7">
      Recibes este correo porque definiste una meta semanal.<br>
      <a href="${esc(opts.unsubscribeUrl)}" style="color:#9a8b7d">Darse de baja</a>
    </div>
  </div></body></html>`;

  return { subject: copy.subject(name), html };
}

/** Students without a goal who should hear about their week. Any failed read throws: nobody is mailed. */
async function loadSummaryAudience(
  admin: ReturnType<typeof createClient>, suppressed: Set<string>, weekEnd: Date, now: Date,
): Promise<{ students: WeeklyStudent[]; names: Map<string, string | null> }> {
  const must = <T>({ data, error }: { data: T[] | null; error: unknown }): T[] => { if (error) throw error; return data ?? []; };
  const roles = must<{ user_id: string }>(await admin.from("user_roles").select("user_id").eq("role", "student"));
  const ids = [...new Set(roles.map((r) => r.user_id))];
  if (!ids.length) return { students: [], names: new Map() };
  const [profiles, activity, goals, prefs, limits, staff, cancelled] = await Promise.all([
    admin.from("profiles").select("id, email, full_name, created_at").in("id", ids).is("deleted_at", null).then(must<{ id: string; email: string | null; full_name: string | null; created_at: string }>),
    admin.from("student_activity").select("user_id, last_active_at").in("user_id", ids).then(must<{ user_id: string; last_active_at: string }>),
    admin.from("student_goals").select("user_id").then(must<{ user_id: string }>),
    admin.from("lifecycle_email_prefs").select("user_id").eq("emails_enabled", false).then(must<{ user_id: string }>),
    admin.from("access_limits").select("user_id, expires_at, revoked_at").then(must<{ user_id: string; expires_at: string | null; revoked_at: string | null }>),
    admin.from("user_roles").select("user_id").in("role", ["admin", "super_admin", "instructor"]).then(must<{ user_id: string }>),
    loadCancelledUserIds(admin),
  ]);
  const lastActive = new Map<string, string>();
  for (const a of activity) {
    const cur = lastActive.get(a.user_id);
    if (!cur || new Date(a.last_active_at) > new Date(cur)) lastActive.set(a.user_id, a.last_active_at);
  }
  const staffIds = new Set(staff.map((r) => r.user_id));
  const students = selectWeeklySummary(
    profiles.filter((p) => !staffIds.has(p.id))
      .map((p) => ({ id: p.id, email: p.email, createdAt: p.created_at, lastActiveAt: lastActive.get(p.id) ?? null })),
    {
      withGoal: new Set(goals.map((g) => g.user_id)),
      doNotContact: suppressed,
      cancelled,
      accessClosed: new Set(limits.filter((l) => l.revoked_at || (l.expires_at && new Date(l.expires_at) <= now)).map((l) => l.user_id)),
      unsubscribed: new Set(prefs.map((p) => p.user_id)),
    }, weekEnd, now);
  return { students, names: new Map(profiles.map((p) => [p.id, p.full_name])) };
}

/** Courses, modules and visible lessons of the map. Null = send the mail without it. */
async function loadMapStructure(admin: ReturnType<typeof createClient>): Promise<MapStructure | null> {
  const [courses, modules] = await Promise.all([
    admin.from("courses").select("id, title").in("id", EMAIL_MAP_COURSE_IDS),
    admin.from("modules").select("id, course_id").in("course_id", EMAIL_MAP_COURSE_IDS),
  ]);
  if (courses.error || modules.error) { console.error("map structure failed", courses.error ?? modules.error); return null; }
  const courseOf = new Map(((modules.data ?? []) as { id: string; course_id: string }[]).map((m) => [m.id, m.course_id]));
  const rows = await fetchAll<{ id: string; module_id: string; is_hidden: boolean | null }>((from, to) =>
    admin.from("lessons").select("id, module_id, is_hidden").in("module_id", [...courseOf.keys()]).order("id").range(from, to));
  if (!rows.length) return null;
  const out: MapStructure = { courses: (courses.data ?? []) as { id: string; title: string }[], lessonIdsByCourse: {}, lessonIdsByModule: {} };
  for (const l of rows) {
    if (l.is_hidden) continue;
    (out.lessonIdsByCourse[courseOf.get(l.module_id)!] ??= []).push(l.id);
    (out.lessonIdsByModule[l.module_id] ??= []).push(l.id);
  }
  return out;
}

serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const jsonResp = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const resendKey = Deno.env.get("RESEND_API_KEY");
    const admin = createClient(supabaseUrl, serviceKey);

    const body = await req.json().catch(() => ({}));
    const dryRun = body?.dryRun === true;
    const now = new Date();
    // SECURITY: weekStart is NOT read from the request. This function is public
    // (cron-triggered), so a caller-supplied week would let an attacker fabricate
    // unlimited distinct weeks and generate unbounded emails — the per-(user,week)
    // idempotency only protects a *fixed* week. Always the last completed week, so
    // at most one (benign, real) send can be triggered per calendar week.
    const weekStartDate = lastWeekStart(now);
    const weekStart = ymd(weekStartDate);
    const weekEnd = new Date(weekStartDate); weekEnd.setUTCDate(weekEnd.getUTCDate() + 7);

    const [{ data: settings }, { data: goals }] = await Promise.all([
      admin.from("tenant_settings").select("default_lesson_minutes").maybeSingle(),
      admin.from("student_goals").select("user_id, unit, target, unsubscribe_token").eq("emails_enabled", true),
    ]);
    const defMin = (settings as { default_lesson_minutes?: number } | null)?.default_lesson_minutes ?? DEFAULT_LESSON_MINUTES;
    const goalRows = (goals ?? []) as { user_id: string; unit: string; target: number; unsubscribe_token: string }[];
    // The do-not-contact list overrides the goal's own email switch. Fails
    // closed: an unreadable list throws and nobody is mailed this run.
    const suppressed = await loadSuppressedUserIds(admin);
    // Trouble with this group must not cost the students with a goal their email.
    const audience = await loadSummaryAudience(admin, suppressed, weekEnd, now).catch((e) => {
      console.error("summary audience failed", e);
      return null;
    });
    const summaryIds = (audience?.students ?? []).map((s) => s.id);
    const userIds = [...goalRows.map((g) => g.user_id), ...summaryIds];
    if (userIds.length === 0) return jsonResp({ week_start: weekStart, considered: 0, sent: 0, skipped: 0 });

    type CompletionRow = { user_id: string; lesson_id: string; lessons: { duration_minutes: number | null } | { duration_minutes: number | null }[] | null };
    type WatchRow = { user_id: string; lesson_id: string; seconds: number };
    const [{ data: expired }, { data: doneSnaps }, { data: profiles }, completions, watchRows, { data: enrolls }, { data: priorSnaps }] = await Promise.all([
      admin.from("access_limits").select("user_id").lte("expires_at", now.toISOString()),
      admin.from("weekly_goal_snapshots").select("user_id").eq("week_start", weekStart),
      admin.from("profiles").select("id, email, full_name").in("id", userIds),
      fetchAll<CompletionRow>((from, to) => admin.from("lesson_completions").select("user_id, lesson_id, lessons(duration_minutes)").in("user_id", userIds).gte("completed_at", weekStartDate.toISOString()).lt("completed_at", weekEnd.toISOString()).order("id").range(from, to)),
      // watched_on is a UTC day, the same boundary as weekStart/weekEnd.
      fetchAll<WatchRow>((from, to) => admin.from("lesson_watch_time").select("user_id, lesson_id, seconds").in("user_id", userIds).gte("watched_on", weekStart).lt("watched_on", ymd(weekEnd)).order("user_id").order("lesson_id").order("watched_on").range(from, to)),
      admin.from("enrollments").select("user_id, course_id, progress_percentage").in("user_id", userIds),
      admin.from("weekly_goal_snapshots").select("user_id, week_start, tier, hours_done, lessons_done").in("user_id", userIds).lt("week_start", weekStart).order("week_start", { ascending: false }),
    ]);

    const expiredSet = new Set(((expired ?? []) as { user_id: string }[]).map((r) => r.user_id));
    const alreadySent = new Set(((doneSnaps ?? []) as { user_id: string }[]).map((r) => r.user_id));
    const profileById = new Map(((profiles ?? []) as { id: string; email: string; full_name: string }[]).map((p) => [p.id, p]));

    // this week's completions and watch time per user
    const completedByUser = new Map<string, CompletedLesson[]>();
    for (const c of completions) {
      const rel = Array.isArray(c.lessons) ? c.lessons[0] : c.lessons;
      const arr = completedByUser.get(c.user_id) ?? [];
      arr.push({ lessonId: c.lesson_id, durationMinutes: rel?.duration_minutes ?? null });
      completedByUser.set(c.user_id, arr);
    }
    const watchedByUser = new Map<string, WatchedLesson[]>();
    for (const w of watchRows) {
      const arr = watchedByUser.get(w.user_id) ?? [];
      arr.push({ lessonId: w.lesson_id, seconds: w.seconds });
      watchedByUser.set(w.user_id, arr);
    }

    // lessons finished before this week, among the ones watched this week → reviews
    const completedBefore = new Map<string, Set<string>>();
    const watchedLessonIds = [...new Set(watchRows.map((w) => w.lesson_id))];
    if (watchedLessonIds.length > 0) {
      const earlier = await fetchAll<{ user_id: string; lesson_id: string }>((from, to) => admin.from("lesson_completions").select("user_id, lesson_id").in("user_id", [...watchedByUser.keys()]).in("lesson_id", watchedLessonIds).lt("completed_at", weekStartDate.toISOString()).order("id").range(from, to));
      for (const e of earlier) {
        const set = completedBefore.get(e.user_id) ?? new Set<string>();
        set.add(e.lesson_id); completedBefore.set(e.user_id, set);
      }
    }

    // the learning map: every lesson each student ever finished, plus the placement quiz
    const [mapStructure, allDone, placements] = await Promise.all([
      loadMapStructure(admin),
      fetchAll<{ user_id: string; lesson_id: string }>((from, to) => admin.from("lesson_completions").select("user_id, lesson_id").in("user_id", userIds).order("id").range(from, to)),
      admin.from("portal2_user_state").select("user_id, placement_stage").in("user_id", userIds),
    ]);
    if (placements.error) console.error("placements failed", placements.error);
    const doneByUser = new Map<string, Set<string>>();
    for (const c of allDone) {
      const set = doneByUser.get(c.user_id) ?? new Set<string>();
      set.add(c.lesson_id); doneByUser.set(c.user_id, set);
    }
    const placementByUser = new Map(((placements.data ?? []) as { user_id: string; placement_stage: number | null }[]).map((p) => [p.user_id, p.placement_stage]));

    // active course (lowest progress < 100) per user, for the CTA
    const ctaCourse = new Map<string, string>();
    for (const e of (enrolls ?? []) as { user_id: string; course_id: string; progress_percentage: number }[]) {
      if (e.progress_percentage >= 100) continue;
      const cur = ctaCourse.get(e.user_id);
      if (!cur) ctaCourse.set(e.user_id, e.course_id);
    }

    // prior snapshots grouped by user (already sorted desc)
    const priorByUser = new Map<string, { week_start: string; tier: string; hours_done: number; lessons_done: number }[]>();
    for (const s of (priorSnaps ?? []) as { user_id: string; week_start: string; tier: string; hours_done: number; lessons_done: number }[]) {
      const arr = priorByUser.get(s.user_id) ?? []; arr.push(s); priorByUser.set(s.user_id, arr);
    }

    let sent = 0, skipped = 0, wouldSend = 0;
    const tierCounts: Record<string, number> = {};

    for (const g of goalRows) {
      if (expiredSet.has(g.user_id) || alreadySent.has(g.user_id) || suppressed.has(g.user_id)) { skipped++; continue; }
      const profile = profileById.get(g.user_id);
      if (!profile?.email) { skipped++; continue; }

      const completed = completedByUser.get(g.user_id) ?? [];
      const watched = watchedByUser.get(g.user_id) ?? [];
      const a = { lessons: completed.length, minutes: creditedMinutes(completed, watched, defMin) };
      const reviewedLessons = countReviewedLessons(watched, completedBefore.get(g.user_id) ?? new Set());
      const hoursDone = a.minutes / 60;
      const actual = g.unit === "hours" ? hoursDone : a.lessons;
      const pct = g.target > 0 ? actual / g.target : 0;
      const tier = tierFor(pct);

      // streak: consecutive immediately-preceding weeks that were met/exceeded
      const prior = priorByUser.get(g.user_id) ?? [];
      let streakWeeks = 0;
      const expectPrev = new Date(weekStartDate);
      for (const s of prior) {
        expectPrev.setUTCDate(expectPrev.getUTCDate() - 7);
        if (s.week_start === ymd(expectPrev) && (s.tier === "met" || s.tier === "exceeded")) streakWeeks++;
        else break;
      }
      if (tier === "met" || tier === "exceeded") streakWeeks += 1;

      // trend vs the immediately prior week
      const prevWeek = new Date(weekStartDate); prevWeek.setUTCDate(prevWeek.getUTCDate() - 7);
      const prevSnap = prior.find((s) => s.week_start === ymd(prevWeek));
      const trend = prevSnap ? (g.unit === "hours" ? Math.round((hoursDone - prevSnap.hours_done) * 10) / 10 : a.lessons - prevSnap.lessons_done) : null;

      // A wrong map is worse than none, so it is dropped when any of its data is missing.
      const map = mapStructure && !placements.error
        ? computeEmailMap(mapStructure, doneByUser.get(g.user_id) ?? new Set(), placementByUser.get(g.user_id) ?? null) : null;
      const courseId = map?.next?.id ?? ctaCourse.get(g.user_id);
      const ctaUrl = courseId ? `${SITE_URL}/courses/${courseId}` : SITE_URL;
      const unsubscribeUrl = `${supabaseUrl}/functions/v1/goal-unsubscribe?token=${g.unsubscribe_token}`;

      const { subject, html } = buildEmail({
        name: profile.full_name?.split(" ")[0] ?? "", unit: g.unit, target: g.target,
        hoursDone, lessonsDone: a.lessons, minutesDone: a.minutes, reviewedLessons,
        actual, pct, tier, streakWeeks, trend, ctaUrl, unsubscribeUrl, map,
      });

      // dryRun returns ONLY aggregate counts — never per-user emails/ids (info leak).
      if (dryRun) { tierCounts[tier] = (tierCounts[tier] ?? 0) + 1; wouldSend++; continue; }

      let resendId: string | null = null, emailStatus = "skipped_no_key";
      if (resendKey) {
        try {
          const resp = await fetch(RESEND_API, {
            method: "POST",
            headers: { "Authorization": `Bearer ${resendKey}`, "Content-Type": "application/json" },
            body: JSON.stringify({
              from: FROM_EMAIL, to: profile.email, subject, html,
              ...(REPLY_TO ? { reply_to: REPLY_TO } : {}),
              // RFC 8058 one-click unsubscribe — compliant clients POST here.
              headers: { "List-Unsubscribe": `<${unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
            }),
          });
          emailStatus = resp.ok ? "sent" : `error_${resp.status}`;
          if (resp.ok) { resendId = (await resp.json())?.id ?? null; sent++; }
        } catch (_) { emailStatus = "error_exception"; }
      }

      await admin.from("weekly_goal_snapshots").insert({
        user_id: g.user_id, week_start: weekStart, unit: g.unit, target: g.target,
        lessons_done: a.lessons, minutes_done: a.minutes, hours_done: hoursDone,
        pct, tier, sent_at: new Date().toISOString(), resend_id: resendId, email_status: emailStatus,
      });
    }

    // ── Students without a goal ──
    const summary = { eligible: summaryIds.length, sent: 0, failed: 0, ...(audience ? {} : { error: "audience_unavailable" }) };
    const summaryLive = weekStart >= SUMMARY_FIRST_WEEK && !!resendKey;
    if (audience && summaryIds.length) {
      const prevStart = new Date(weekStartDate); prevStart.setUTCDate(prevStart.getUTCDate() - 7);
      const before = await fetchAll<{ user_id: string }>((from, to) => admin.from("lesson_completions").select("user_id").in("user_id", summaryIds).gte("completed_at", prevStart.toISOString()).lt("completed_at", weekStartDate.toISOString()).order("id").range(from, to));
      const previous = new Map<string, number>();
      for (const b of before) previous.set(b.user_id, (previous.get(b.user_id) ?? 0) + 1);

      for (const s of audience.students) {
        const completed = completedByUser.get(s.id) ?? [];
        const watched = watchedByUser.get(s.id) ?? [];
        const map = mapStructure && !placements.error
          ? computeEmailMap(mapStructure, doneByUser.get(s.id) ?? new Set(), placementByUser.get(s.id) ?? null) : null;
        const courseId = map?.next?.id ?? ctaCourse.get(s.id);
        const render = (unsubscribeUrl: string) => weeklySummaryEmail({
          fullName: audience.names.get(s.id) ?? null, lessons: completed.length, previousLessons: previous.get(s.id) ?? 0,
          minutes: creditedMinutes(completed, watched, defMin),
          reviewedLessons: countReviewedLessons(watched, completedBefore.get(s.id) ?? new Set()),
          map, siteUrl: SITE_URL, ctaUrl: courseId ? `${SITE_URL}/courses/${courseId}` : SITE_URL, unsubscribeUrl,
        });
        if (dryRun || !summaryLive) { render(""); continue; }

        // Without a working unsubscribe link the mail does not go out.
        const { data: pref } = await admin.from("lifecycle_email_prefs")
          .upsert({ user_id: s.id }, { onConflict: "user_id" }).select("unsubscribe_token").single();
        if (!pref?.unsubscribe_token) { summary.failed++; continue; }
        // Claim before sending, so overlapping runs cannot send twice.
        const { data: claim } = await admin.from("lifecycle_email_sends")
          .insert({ user_id: s.id, kind: "weekly_summary", dedupe_key: weekStart, email_status: "claimed" }).select("id").single();
        if (!claim) continue;

        const unsubscribeUrl = `${supabaseUrl}/functions/v1/lifecycle-unsubscribe?token=${pref.unsubscribe_token}`;
        try {
          const resp = await fetch(RESEND_API, {
            method: "POST",
            headers: { "Authorization": `Bearer ${resendKey}`, "Content-Type": "application/json" },
            body: JSON.stringify({
              from: FROM_EMAIL, to: s.email, ...render(unsubscribeUrl),
              ...(REPLY_TO ? { reply_to: REPLY_TO } : {}),
              headers: { "List-Unsubscribe": `<${unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
            }),
          });
          const out = await resp.json().catch(() => ({}));
          if (!resp.ok) throw new Error(out?.message ?? `Resend ${resp.status}`);
          await admin.from("lifecycle_email_sends").update({ email_status: "sent", resend_id: out?.id ?? null, sent_at: new Date().toISOString() }).eq("id", claim.id);
          summary.sent++;
        } catch (e) {
          await admin.from("lifecycle_email_sends").update({ email_status: "failed", error: String(e).slice(0, 500) }).eq("id", claim.id);
          summary.failed++;
        }
        // Resend allows only a few requests per second.
        await new Promise((ok) => setTimeout(ok, 250));
      }
    }

    return jsonResp({ week_start: weekStart, considered: goalRows.length, sent, skipped, summary, ...(dryRun ? { dryRun: true, wouldSend, tierCounts } : {}) });
  } catch (e) {
    return jsonResp({ error: "unexpected", detail: e instanceof Error ? e.message : String(e) }, 500);
  }
});
