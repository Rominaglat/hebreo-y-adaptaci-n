-- =============================================================================
-- Cardcom payments: one row per subscription bought on a Cardcom page, plus a
-- log of every webhook received. Written only by the edge functions
-- cardcom-webhook and send-subscription-notices (service_role).
--
-- DATA CLASSIFICATION: role-gated. Names, emails, phones and amounts. Admin /
-- super_admin read; nobody writes from the browser. Card tokens, the webhook
-- secret and national IDs are dropped before anything is stored.
--
-- Additive: nothing existing is changed.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.cardcom_subscriptions (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deal_number    text UNIQUE,
  user_id        uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  payer_email    text NOT NULL,
  full_name      text,
  phone          text,
  plan           text NOT NULL CHECK (plan IN ('mensual_234','mensual_244','mensual_297','semestral')),
  amount         numeric(10,2) NOT NULL,
  recurring_id   text,
  account_id     text,
  status         text NOT NULL DEFAULT 'active' CHECK (status IN ('active','cancelled')),
  started_at     timestamptz NOT NULL,
  promo_ends_at  timestamptz,
  next_bill_at   timestamptz,
  charges_made   integer,
  last_charge_at timestamptz,
  cancelled_at   timestamptz,
  payment_failed_at timestamptz,
  notice_45d_at  timestamptz,
  notice_21d_at  timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cardcom_subscriptions_recurring_idx ON public.cardcom_subscriptions (recurring_id);
CREATE INDEX IF NOT EXISTS cardcom_subscriptions_user_idx ON public.cardcom_subscriptions (user_id);

CREATE TABLE IF NOT EXISTS public.cardcom_events (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Cardcom and Make both retry; the unique key is what stops double handling.
  dedupe_key  text NOT NULL UNIQUE,
  kind        text NOT NULL CHECK (kind IN ('purchase','recurring')),
  status      text NOT NULL DEFAULT 'processing'
                CHECK (status IN ('processing','done','ignored','needs_attention','failed')),
  note        text,
  payload     jsonb NOT NULL,
  resolved_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cardcom_events_open_idx
  ON public.cardcom_events (created_at DESC) WHERE status IN ('needs_attention','failed') AND resolved_at IS NULL;

ALTER TABLE public.cardcom_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cardcom_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read cardcom subscriptions" ON public.cardcom_subscriptions;
CREATE POLICY "Admins read cardcom subscriptions" ON public.cardcom_subscriptions FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.is_super_admin(auth.uid()));
DROP POLICY IF EXISTS "Admins read cardcom events" ON public.cardcom_events;
CREATE POLICY "Admins read cardcom events" ON public.cardcom_events FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.is_super_admin(auth.uid()));

REVOKE ALL ON public.cardcom_subscriptions, public.cardcom_events FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.cardcom_subscriptions, public.cardcom_events FROM authenticated;
