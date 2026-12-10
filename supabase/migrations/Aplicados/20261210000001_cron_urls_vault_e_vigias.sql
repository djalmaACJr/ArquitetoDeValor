-- 1) URLs dos crons no Vault: /investimentos/ → /crons/. A 20261209000002
--    reescrevia o texto do comando do job, mas a URL está no Vault: não mudou
--    nada e todos os jobs passaram a receber 401.
-- 2) cron-saude-diario avisa quando um job HTTP não registra execução (e volta a
--    detectar cadeia de lotes travada, perdida na 20261208000001).
-- 3) backup-db: aviso às 04:00 BRT se a execução AGENDADA das 03:00 não chegou
--    (disparo manual não conta). Substitui a janela de 26h.
-- Idempotente.

DO $$
DECLARE
  s RECORD;
BEGIN
  IF to_regclass('vault.decrypted_secrets') IS NULL THEN
    RETURN;
  END IF;
  FOR s IN
    SELECT id, decrypted_secret AS url
    FROM vault.decrypted_secrets
    WHERE name LIKE 'edge_url_%'
      AND decrypted_secret LIKE '%/functions/v1/investimentos/%-cron%'
  LOOP
    PERFORM vault.update_secret(s.id, replace(s.url, '/functions/v1/investimentos/', '/functions/v1/crons/'));
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION arqvalor.fn_verificar_saude_cron()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = arqvalor, pg_catalog
AS $$
DECLARE
  v_encontradas INTEGER := 0;
  v_inicio      TIMESTAMPTZ := clock_timestamp();
  r             RECORD;
  v_ultimo      TIMESTAMPTZ;
BEGIN
  -- Falha ANTES de a Edge Function ser chamada (pg_cron/pg_net).
  FOR r IN
    SELECT j.jobname, d.start_time, d.return_message
    FROM cron.job_run_details d
    JOIN cron.job j ON j.jobid = d.jobid
    WHERE d.status = 'failed'
      AND d.start_time >= now() - interval '26 hours'
      AND j.jobname <> 'cron-saude-diario'
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM arqvalor.cron_execucoes
      WHERE job_nome = r.jobname AND status = 'erro' AND executado_em = r.start_time
    ) THEN
      INSERT INTO arqvalor.cron_execucoes (job_nome, status, erro, executado_em)
      VALUES (
        r.jobname, 'erro',
        'Falha ANTES de chegar na Edge Function (pg_cron/pg_net) — detectado por cron-saude-diario: '
          || left(r.return_message, 1500),
        r.start_time
      );
      v_encontradas := v_encontradas + 1;
    END IF;
  END LOOP;

  -- Job que chama Edge Function e não deixou registro: o pg_net é assíncrono,
  -- então um 401/404 aparece como 'succeeded' no pg_cron e a função nunca loga.
  -- O dedup é natural: a linha de erro gravada aqui passa a casar o NOT EXISTS.
  FOR r IN
    SELECT j.jobname, d.start_time
    FROM cron.job_run_details d
    JOIN cron.job j ON j.jobid = d.jobid
    WHERE d.status = 'succeeded'
      AND j.command ILIKE '%net.http_post%'
      AND d.start_time >= now() - interval '26 hours'
      AND d.start_time <  now() - interval '15 minutes'
      AND NOT EXISTS (
        SELECT 1 FROM arqvalor.cron_execucoes e
        WHERE e.job_nome = j.jobname
          AND e.executado_em >= d.start_time
          AND e.executado_em <  d.start_time + interval '30 minutes'
      )
  LOOP
    INSERT INTO arqvalor.cron_execucoes (job_nome, status, erro, executado_em)
    VALUES (
      r.jobname, 'erro',
      'O agendamento disparou, mas a Edge Function não registrou a execução '
        || '(URL errada, secret inválido ou função fora do ar) — detectado por cron-saude-diario.',
      r.start_time
    );
    v_encontradas := v_encontradas + 1;
  END LOOP;

  -- Cadeia de lotes travada no meio (último registro com tem_mais há mais de 2h).
  FOR r IN
    SELECT t.job_nome, t.executado_em, t.resumo
    FROM (
      SELECT job_nome, executado_em, resumo,
             row_number() OVER (PARTITION BY job_nome ORDER BY executado_em DESC) AS rn
      FROM arqvalor.cron_execucoes
      WHERE job_nome NOT LIKE 'debug-%' AND resumo ? 'lote'
    ) t
    WHERE t.rn = 1
      AND (t.resumo -> 'lote' ->> 'tem_mais') = 'true'
      AND t.executado_em < now() - interval '2 hours'
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM arqvalor.cron_execucoes
      WHERE job_nome = r.job_nome AND status = 'erro'
        AND executado_em::date = CURRENT_DATE
        AND erro LIKE 'Cadeia de lotes travada%'
    ) THEN
      INSERT INTO arqvalor.cron_execucoes (job_nome, status, erro)
      VALUES (
        r.job_nome, 'erro',
        format(
          'Cadeia de lotes travada — último lote em %s, offset %s, "tem_mais" ainda true. '
            || 'Detectado por cron-saude-diario.',
          r.executado_em, coalesce(r.resumo -> 'lote' ->> 'offset', '?')
        )
      );
      v_encontradas := v_encontradas + 1;
    END IF;
  END LOOP;

  -- backup-restore-test: semanal. O backup diário tem vigia própria
  -- (fn_verificar_backup_diario).
  SELECT max(executado_em) INTO v_ultimo
  FROM arqvalor.cron_execucoes
  WHERE job_nome = 'backup-restore-test'
    AND NOT (status = 'erro' AND COALESCE(erro, '') LIKE 'Nenhuma execução registrada%');
  IF v_ultimo IS NULL OR v_ultimo < now() - interval '8 days' THEN
    IF NOT EXISTS (
      SELECT 1 FROM arqvalor.cron_execucoes
      WHERE job_nome = 'backup-restore-test' AND status = 'erro'
        AND erro LIKE 'Nenhuma execução registrada%'
        AND executado_em > now() - interval '26 hours'
    ) THEN
      INSERT INTO arqvalor.cron_execucoes (job_nome, status, erro)
      VALUES (
        'backup-restore-test', 'erro',
        'Nenhuma execução registrada nos últimos 8 dias — o workflow '
          || 'backup-restore-test.yml do GitHub Actions pode não ter disparado.'
      );
      v_encontradas := v_encontradas + 1;
    END IF;
  END IF;

  INSERT INTO arqvalor.cron_execucoes (job_nome, status, resumo, duracao_ms)
  VALUES (
    'cron-saude-diario', 'sucesso',
    jsonb_build_object('falhas_detectadas', v_encontradas),
    GREATEST(EXTRACT(MILLISECONDS FROM clock_timestamp() - v_inicio)::INTEGER, 0)
  );
EXCEPTION WHEN OTHERS THEN
  INSERT INTO arqvalor.cron_execucoes (job_nome, status, erro, duracao_ms)
  VALUES (
    'cron-saude-diario', 'erro', SQLERRM,
    GREATEST(EXTRACT(MILLISECONDS FROM clock_timestamp() - v_inicio)::INTEGER, 0)
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION arqvalor.fn_verificar_saude_cron() FROM PUBLIC, anon, authenticated;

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
  -- Sem 'origem' no resumo (workflow antigo) conta como agendada.
  IF NOT EXISTS (
    SELECT 1 FROM arqvalor.cron_execucoes
    WHERE job_nome = 'backup-db'
      AND executado_em >= v_previsto
      AND COALESCE(resumo ->> 'origem', 'schedule') = 'schedule'
  ) THEN
    INSERT INTO arqvalor.cron_execucoes (job_nome, status, erro)
    VALUES (
      'backup-db', 'erro',
      'Nenhuma execução registrada do backup agendado das 03:00 até as 04:00 — '
        || 'o GitHub Actions pode estar atrasado ou não ter disparado.'
    );
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION arqvalor.fn_verificar_backup_diario() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RETURN;
  END IF;
  -- 07:00 UTC = 04:00 BRT (cron.schedule por nome atualiza se já existir)
  PERFORM cron.schedule('backup-db-vigia', '0 7 * * *', 'SELECT arqvalor.fn_verificar_backup_diario();');
END $$;
