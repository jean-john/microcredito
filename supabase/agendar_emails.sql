-- =====================================================================
--  Agendar o envio diário de emails (07:37, hora de Maputo = 05:37 UTC)
--  Antes de correr: substitua os 3 valores marcados com <<< >>>.
--  Supabase → SQL Editor → New query → colar → Run.
-- =====================================================================
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule(jobid) from cron.job where jobname = 'avisos-diarios';

select cron.schedule(
  'avisos-diarios',
  '37 5 * * *',
  $$
  select net.http_post(
    url     := 'https://<<<ID_DO_PROJECTO>>>.supabase.co/functions/v1/avisos-diarios',
    headers := jsonb_build_object(
                 'Content-Type',  'application/json',
                 'Authorization', 'Bearer <<<ANON_PUBLIC_KEY>>>',
                 'x-segredo',     '<<<AVISOS_SEGREDO>>>'),
    body    := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);

-- Para ver se correu:  select * from cron.job_run_details order by start_time desc limit 5;
