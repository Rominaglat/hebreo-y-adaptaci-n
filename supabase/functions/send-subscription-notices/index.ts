// send-subscription-notices — tells students in writing that their promotional
// price is about to end: semester 45 and 21 days before, win-back (99 → 244) 3 days before.
//
// Daily pg_cron. Public (verify_jwt=false) like send-lifecycle-emails: the body
// only accepts dryRun, so a stranger can at most trigger a notice already due.
// The notice column is claimed before sending, so overlapping runs send once.

import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { noticeDue, planById, type NoticeKind, type PlanId } from "../_shared/cardcom.ts";
import { priceNoticeEmail } from "../_shared/cardcom-emails.ts";

const SITE_URL = (Deno.env.get("INVITE_SITE_URL") ?? "https://app.rominahebreo.com").replace(/\/$/, "");
const FROM_EMAIL = Deno.env.get("ANNOUNCE_FROM_EMAIL") ?? Deno.env.get("INVITE_FROM_EMAIL") ?? "Hebreo y Adaptación <noreply@example.com>";
const REPLY_TO = Deno.env.get("INVITE_REPLY_TO") ?? null;
const COLUMN: Record<NoticeKind, string> = { price_change_45d: "notice_45d_at", price_change_21d: "notice_21d_at", renewal_3d: "notice_3d_at" };

serve(async (req) => {
  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const dryRun = (await req.json().catch(() => ({})))?.dryRun === true;
  const now = new Date();

  const { data: subs, error } = await db.from("cardcom_subscriptions")
    .select("id,payer_email,full_name,plan,status,promo_ends_at,notice_45d_at,notice_21d_at,notice_3d_at")
    .in("plan", ["semestral", "regreso_99", "oferta_99"]).eq("status", "active").gt("promo_ends_at", now.toISOString());
  if (error) { console.error("[notices] read failed:", error); return json({ error: "unavailable" }, 500); }

  const result = { due: 0, sent: 0, failed: 0 };
  for (const sub of subs ?? []) {
    const kind = noticeDue(sub, now);
    if (!kind) continue;
    result.due++;
    if (dryRun) continue;
    const column = COLUMN[kind];
    const { data: claimed } = await db.from("cardcom_subscriptions")
      .update({ [column]: now.toISOString() }).eq("id", sub.id).is(column, null).select("id");
    if (!claimed?.length) continue;
    try {
      const mail = priceNoticeEmail(kind, { fullName: sub.full_name, promoEndsAt: new Date(sub.promo_ends_at), monthlyAfter: planById(sub.plan as PlanId)?.monthlyAfter ?? 297, siteUrl: SITE_URL });
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: FROM_EMAIL, to: [sub.payer_email], ...mail, ...(REPLY_TO ? { reply_to: REPLY_TO } : {}) }),
      });
      if (!res.ok) throw new Error(`Resend ${res.status}`);
      result.sent++;
    } catch (e) {
      console.error("[notices] send failed:", e);
      result.failed++;
      // Release the claim so tomorrow's run tries again.
      await db.from("cardcom_subscriptions").update({ [column]: null }).eq("id", sub.id);
    }
  }
  return json({ ok: true, dryRun, ...result }, result.failed ? 500 : 200);
});
