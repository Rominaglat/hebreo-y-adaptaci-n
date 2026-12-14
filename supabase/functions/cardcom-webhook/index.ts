// cardcom-webhook — opens, extends and closes portal access from Cardcom events.
//
// Called by Make, which forwards both Cardcom webhooks untouched:
//   POST kind=purchase|recurring&<Cardcom fields> (form-encoded), or
//   POST { "kind": ..., "payload": { ...Cardcom fields } }
//   X-API-Key: the same key Make already uses for external-api. Standing-order
//   events may instead be verified by the Secret field Cardcom puts in them.
//
// Accounts are created through external-api users.create, so the invite mail,
// the staff guard and the enrollment sync stay in one place.
//
// Anything not understood is stored as needs_attention and mailed to the team;
// it never opens or closes access. verify_jwt=false: the key is checked here.

import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { field, safePayload } from "../_shared/cardcom.ts";
import { processPurchase, processRecurring, type Deps, type Outcome, type PortalUser } from "../_shared/cardcom-process.ts";
import { MATCH_DIGITS_MIN, isMatchableInput, matchPhone, matchQueryVariants } from "../_shared/phone-match.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SITE_URL = (Deno.env.get("INVITE_SITE_URL") ?? "https://app.rominahebreo.com").replace(/\/$/, "");
const FROM_EMAIL = Deno.env.get("ANNOUNCE_FROM_EMAIL") ?? Deno.env.get("INVITE_FROM_EMAIL") ?? "Hebreo y Adaptación <noreply@example.com>";
const ALERT_EMAIL = Deno.env.get("CARDCOM_ALERT_EMAIL") ?? "almaanabella83@gmail.com";
const REPLY_TO = Deno.env.get("INVITE_REPLY_TO") ?? null;
const STALE_MS = 5 * 60_000;

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

async function sendResend(to: string, mail: { subject: string; html?: string; text: string }) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM_EMAIL, to: [to], ...mail, ...(REPLY_TO ? { reply_to: REPLY_TO } : {}) }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}`);
}

/** Purchases are unique by deal; order updates by their exact content. */
async function dedupeKey(kind: string, payload: Record<string, unknown>): Promise<string> {
  const deal = kind === "purchase" ? field(payload, "internaldealnumber") : null;
  if (deal) return `purchase:${deal}`;
  const bytes = new TextEncoder().encode(JSON.stringify(Object.entries(payload).sort(([a], [b]) => a.localeCompare(b))));
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return `${kind}:${[...hash].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

function realDeps(db: SupabaseClient, apiKey: string): Deps {
  const must = <T>({ data, error }: { data: T; error: unknown }): T => { if (error) throw error; return data; };
  return {
    now: new Date(),
    siteUrl: SITE_URL,
    async findByEmail(email) {
      const rows = must(await db.from("profiles").select("id,email,full_name,phone").eq("email", email).is("deleted_at", null).limit(1));
      return (rows?.[0] as PortalUser) ?? null;
    },
    async findByPhone(phone) {
      if (!isMatchableInput(phone)) return null;
      const filter = matchQueryVariants(phone)
        .map((digits) => `phone.ilike.%${digits.slice(-MATCH_DIGITS_MIN).split("").join("%")}%`).join(",");
      const rows = must(await db.from("profiles").select("id,email,full_name,phone,deleted_at").or(filter).limit(500)) ?? [];
      if (rows.length >= 500) return null;
      const match = matchPhone(phone, rows.map((r) => ({ ...r, deletedAt: r.deleted_at })));
      return match.status === "matched" && match.matches[0].email ? (match.matches[0] as unknown as PortalUser) : null;
    },
    async currentLimit(userId) {
      const row = must(await db.from("access_limits").select("expires_at,revoked_at").eq("user_id", userId).maybeSingle());
      return row && !row.revoked_at ? row.expires_at : null;
    },
    async grantAccess({ email, fullName, phone, accessHours }) {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/external-api`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-API-Key": apiKey },
        body: JSON.stringify({
          action: "users.create",
          data: {
            // Only used if the account is new. Same rule the Make scenario has always
            // used, because the WhatsApp welcome message relies on it.
            password: (phone ?? "").replace(/\D/g, "").length >= 6 ? phone!.replace(/\D/g, "") : crypto.randomUUID(),
            email, full_name: fullName, phone, role: "student", courses: "all",
            ...(accessHours ? { access_hours: accessHours } : {}),
          },
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body?.user?.id) throw new Error(`users.create ${res.status} ${body?.code ?? ""}`);
      return { userId: body.user.id, isNew: body.updated === false };
    },
    async saveSubscription(row) {
      must(await db.from("cardcom_subscriptions").upsert(row, { onConflict: "deal_number" }));
    },
    async findSubscription(recurringId, accountId) {
      if (recurringId) {
        const rows = must(await db.from("cardcom_subscriptions").select("*").eq("recurring_id", recurringId).limit(2));
        if (rows?.length === 1) return rows[0];
      }
      if (accountId) {
        // Only safe when the customer has a single live subscription with no known order id.
        const rows = must(await db.from("cardcom_subscriptions").select("*").eq("account_id", accountId)
          .eq("status", "active").is("recurring_id", null).limit(2));
        if (rows?.length === 1) return rows[0];
      }
      return null;
    },
    async updateSubscription(id, patch) {
      must(await db.from("cardcom_subscriptions").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id));
    },
    async setAccessLimit(userId, until) {
      const roles = must(await db.from("user_roles").select("role").eq("user_id", userId)) ?? [];
      if (roles.some((r) => ["admin", "super_admin", "instructor"].includes(r.role))) return;
      if (!until) { must(await db.from("access_limits").delete().eq("user_id", userId)); return; }
      must(await db.from("access_limits").upsert({
        user_id: userId, expires_at: until.toISOString(), revoked_at: null, created_by: null,
        source: "api", updated_at: new Date().toISOString(),
      }));
    },
    sendMail: (to, mail) => sendResend(to, mail),
  };
}

serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const db = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // Make sends form fields (it escapes names with quotes safely); JSON also works.
  const raw = await req.text();
  let kind: unknown, payload: Record<string, unknown> | undefined;
  try {
    ({ kind, payload } = JSON.parse(raw));
  } catch {
    const { kind: k, ...rest } = Object.fromEntries(new URLSearchParams(raw));
    kind = k;
    payload = Object.keys(rest).length ? rest : undefined;
  }
  if ((kind !== "purchase" && kind !== "recurring") || !payload || typeof payload !== "object" || Array.isArray(payload)) {
    return json({ error: "invalid_body" }, 400);
  }

  const { data: settings, error: settingsErr } = await db.from("tenant_settings").select("api_key").limit(1).maybeSingle();
  if (settingsErr || !settings?.api_key) return json({ error: "unavailable" }, 503);
  const apiKey: string = settings.api_key;
  // Standing-order events carry the terminal's shared secret, so Make needs no key
  // for them. Purchases open accounts and always need the API key.
  const secret = Deno.env.get("CARDCOM_WEBHOOK_SECRET");
  const trusted = req.headers.get("X-API-Key") === apiKey
    || (kind === "recurring" && !!secret && field(payload, "Secret") === secret);
  if (!trusted) return json({ error: "unauthorized" }, 401);

  // Claim before doing anything, so two deliveries of one payment cannot both run.
  const key = await dedupeKey(kind, payload);
  const stamp = () => new Date().toISOString();
  const { error: claimErr } = await db.from("cardcom_events").insert({ dedupe_key: key, kind, payload: safePayload(payload) });
  if (claimErr) {
    if (claimErr.code !== "23505") { console.error("[cardcom] claim failed:", claimErr); return json({ error: "unavailable" }, 503); }
    // Seen before: run again only if the earlier attempt failed or died midway.
    const { data: retaken } = await db.from("cardcom_events").update({ status: "processing", updated_at: stamp() })
      .eq("dedupe_key", key)
      .or(`status.eq.failed,and(status.eq.processing,updated_at.lt.${new Date(Date.now() - STALE_MS).toISOString()})`)
      .select("id");
    if (!retaken?.length) return json({ ok: true, status: "duplicate" });
  }

  let outcome: Outcome | { status: "failed"; note: string; plan?: undefined };
  try {
    const deps = realDeps(db, apiKey);
    outcome = kind === "purchase" ? await processPurchase(payload, deps) : await processRecurring(payload, deps);
  } catch (e) {
    console.error("[cardcom] processing failed:", e);
    outcome = { status: "failed", note: String((e as Error)?.message ?? e).slice(0, 300) };
  }
  const { error: finishErr } = await db.from("cardcom_events")
    .update({ status: outcome.status, note: outcome.note, updated_at: stamp() }).eq("dedupe_key", key);
  if (finishErr) console.error("[cardcom] event update failed:", finishErr);

  if (outcome.status === "failed" || outcome.status === "needs_attention") {
    const who = [field(payload, "intTo", "CardOwnerName", "acc.CompanyName"), field(payload, "UserEmail", "acc.Email"),
      field(payload, "InvMobile", "CardOwnerPhone", "acc.PhMobile"),
      field(payload, "RecurringId") && `orden ${field(payload, "RecurringId")}`].filter(Boolean).join(" · ");
    await sendResend(ALERT_EMAIL, {
      subject: `Cardcom: revisar ${kind === "purchase" ? "un pago" : "una suscripción"}`,
      text: `Este evento necesita revisión manual.\n\n${who || "Sin datos de contacto"}\nMonto: ${field(payload, "suminfull") ?? "-"}\nMotivo: ${outcome.note}\n`,
    }).catch((e) => console.error("[cardcom] alert failed:", e));
  }
  // 500 on failure makes Make show the run as an error and allows a replay.
  return json({ ok: outcome.status !== "failed", status: outcome.status, note: outcome.note, plan: outcome.plan ?? null },
    outcome.status === "failed" ? 500 : 200);
});
