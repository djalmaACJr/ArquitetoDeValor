-- Os cron jobs agendados via pg_cron/pg_net passam a chamar a Edge Function
-- `crons` (antes: `investimentos`). Só troca o caminho da URL dentro do comando
-- de cada job; horários, secrets e corpo ficam intactos. Idempotente: depois de
-- aplicada não há mais comando com /functions/v1/investimentos/<job>-cron.
--
-- ORDEM DE DEPLOY: publicar a função `crons` ANTES de aplicar esta migration
-- (e só depois republicar `investimentos`, que deixa de atender essas rotas).
DO $$
DECLARE
  j RECORD;
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RETURN;  -- pg_cron ausente (ex.: ambiente local sem a extensão)
  END IF;

  FOR j IN
    SELECT jobid, command
      FROM cron.job
     WHERE command ~ '/functions/v1/investimentos/(snapshot|dividendos|rendimento-cripto|cupom-tesouro|fatos-relevantes|relatorios-fii|cvm-fii|cvm-acoes|anuncios-proventos)[a-z-]*-cron'
  LOOP
    PERFORM cron.alter_job(
      job_id  := j.jobid,
      command := regexp_replace(j.command, '/functions/v1/investimentos/([a-z-]+-cron)', '/functions/v1/crons/\1', 'g')
    );
  END LOOP;
END $$;
