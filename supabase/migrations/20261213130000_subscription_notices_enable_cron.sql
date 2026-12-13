-- Starts the daily price-change notices (07:00 UTC). Kept apart from the tables
-- so that creating them and starting to mail students are separate decisions.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'invoke-subscription-notices') THEN
    PERFORM cron.schedule(
      'invoke-subscription-notices',
      '0 7 * * *',
      $cron$SELECT net.http_post(url := 'https://gmepopxxvgcwiqlkpuwd.supabase.co/functions/v1/send-subscription-notices', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb);$cron$
    );
  END IF;
END$$;
