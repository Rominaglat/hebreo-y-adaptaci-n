-- Win-back offer for former students: first month 99, then 244 a month.
ALTER TABLE public.cardcom_subscriptions DROP CONSTRAINT IF EXISTS cardcom_subscriptions_plan_check;
ALTER TABLE public.cardcom_subscriptions ADD CONSTRAINT cardcom_subscriptions_plan_check
  CHECK (plan IN ('mensual_234','mensual_244','mensual_297','semestral','regreso_99'));

-- The 3-days-before mail of the win-back plan (claimed before sending, like the others).
ALTER TABLE public.cardcom_subscriptions ADD COLUMN IF NOT EXISTS notice_3d_at timestamptz;
