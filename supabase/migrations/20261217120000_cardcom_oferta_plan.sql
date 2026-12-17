-- Ads offer for new students: first month 99, then 297 a month.
ALTER TABLE public.cardcom_subscriptions DROP CONSTRAINT IF EXISTS cardcom_subscriptions_plan_check;
ALTER TABLE public.cardcom_subscriptions ADD CONSTRAINT cardcom_subscriptions_plan_check
  CHECK (plan IN ('mensual_234','mensual_244','mensual_297','semestral','regreso_99','oferta_99'));
