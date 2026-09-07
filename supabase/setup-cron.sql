-- Run separately, after the functions are deployed. Requires Supabase Cron,
-- pg_net, and two Vault secrets created in the Dashboard:
-- eduvix_supabase_url = https://YOUR_PROJECT.supabase.co
-- eduvix_worker_secret = the same value as NOTIFICATION_WORKER_SECRET
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Named jobs are updated by cron.schedule, so re-running does not add a duplicate.
select cron.schedule(
  'eduvix-notifications',
  '* * * * *',
  $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name='eduvix_supabase_url') || '/functions/v1/notification-worker',
      headers := jsonb_build_object(
        'Content-Type','application/json',
        'X-Worker-Secret',(select decrypted_secret from vault.decrypted_secrets where name='eduvix_worker_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 60000
    );
  $job$
);

-- Retain webhook deduplication records for 30 days (Telegram retries for a much
-- shorter window). Keep failed/in-flight records for investigation.
select cron.schedule('eduvix-update-retention','20 3 * * *',
  $$delete from public.telegram_updates where completed_at < now() - interval '30 days'$$
);
