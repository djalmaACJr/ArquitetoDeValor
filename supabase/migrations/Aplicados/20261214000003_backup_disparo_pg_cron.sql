-- Backup do banco disparado pelo pg_cron às 03:00 BRT.
-- O `schedule` do GitHub Actions atrasava 14–17h; ele continua só de reserva.
-- O pg_cron chama POST /crons/backup-disparo-cron, que faz workflow_dispatch
-- do backup-db.yml com origem = 'pg_cron'.
-- Exige o secret GITHUB_DISPATCH_TOKEN e o backup-db.yml (input `origem`) na main.
-- Idempotente.

-- A vigia das 04:00 passa a aceitar o disparo do pg_cron como execução agendada.
CREATE OR REPLACE FUNCTION arqvalor.fn_verificar_backup_diario()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = arqvalor, pg_catalog
AS $$
DECLARE
  -- 03:00 de hoje em São Paulo (a instância já está nesse fuso)
  v_previsto TIMESTAMPTZ := CURRENT_DATE + interval '3 hours';
BEGIN
  -- Sem 'origem' no resumo (workflow antigo) conta como agendada; manual não conta.
  IF NOT EXISTS (
    SELECT 1 FROM arqvalor.cron_execucoes
    WHERE job_nome = 'backup-db'
      AND executado_em >= v_previsto
      AND COALESCE(resumo ->> 'origem', 'schedule') IN ('schedule', 'pg_cron')
  ) THEN
    INSERT INTO arqvalor.cron_execucoes (job_nome, status, erro)
    VALUES (
      'backup-db', 'erro',
      'Nenhuma execução registrada do backup agendado das 03:00 até as 04:00 — '
        || 'confira o job backup-disparo-diario e o workflow no GitHub Actions.'
    );
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION arqvalor.fn_verificar_backup_diario() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  v_url TEXT;
BEGIN
  IF to_regclass('cron.job') IS NULL OR to_regclass('vault.decrypted_secrets') IS NULL THEN
    RAISE NOTICE 'pg_cron/Vault ausentes — agendamento não criado.';
    RETURN;
  END IF;

  -- URL derivada da de outro job (mesmo projeto, mesma função `crons`).
  IF NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'edge_url_backup_disparo_cron') THEN
    SELECT regexp_replace(decrypted_secret, '/[^/]+$', '/backup-disparo-cron') INTO v_url
      FROM vault.decrypted_secrets
     WHERE name LIKE 'edge_url_%' AND decrypted_secret LIKE '%/functions/v1/crons/%'
     LIMIT 1;
    IF v_url IS NULL THEN
      RAISE NOTICE 'Nenhuma URL de cron no Vault — crie edge_url_backup_disparo_cron e reexecute.';
      RETURN;
    END IF;
    PERFORM vault.create_secret(v_url, 'edge_url_backup_disparo_cron');
  END IF;

  -- 06:00 UTC = 03:00 BRT (cron.schedule por nome atualiza se já existir).
  PERFORM cron.schedule(
    'backup-disparo-diario',
    '0 6 * * *',
    $cron$
    SELECT net.http_post(
      url     := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'edge_url_backup_disparo_cron'),
      headers := jsonb_build_object(
        'Content-Type',  'application/json',
        'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')
      ),
      body    := '{}'::jsonb,
      timeout_milliseconds := 30000
    );
    $cron$
  );
END $$;
