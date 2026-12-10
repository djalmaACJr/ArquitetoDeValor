-- ============================================================
-- Correção de 20261208000001: o aviso de "silêncio" contava como execução.
--
-- fn_verificar_saude_cron calculava max(executado_em) do job externo
-- (backup-db / backup-restore-test) sobre TODAS as linhas dele em
-- cron_execucoes — inclusive as linhas 'Nenhuma execução registrada…' que ela
-- mesma insere. Efeito: o aviso do backup-db sumia no dia seguinte (a linha de
-- aviso, com ~24h, ainda estava dentro da janela de 26h) e voltava no 3º dia; o
-- do backup-restore-test ficava mudo por 8 dias. Agora o max() ignora as linhas
-- de aviso: só execução de verdade (sucesso ou erro relatado pelo workflow)
-- conta como sinal de vida.
--
-- Idempotente: CREATE OR REPLACE.
-- ============================================================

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
  FOR r IN
    SELECT j.jobname, d.start_time, d.return_message
    FROM cron.job_run_details d
    JOIN cron.job j ON j.jobid = d.jobid
    WHERE d.status = 'failed'
      AND d.start_time >= now() - interval '26 hours'
      AND j.jobname <> 'cron-saude-diario' -- não reporta falha de si mesmo (evita loop)
  LOOP
    -- Dedup: mesma falha (job + instante exato) já reportada antes não gera
    -- linha nova, mesmo que a janela de 26h se sobreponha entre execuções.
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

  -- backup-db: diário (≈03:00 BRT). Sem nenhuma execução (sucesso OU erro)
  -- nas últimas 26h, o workflow do GitHub pode simplesmente não ter disparado.
  SELECT max(executado_em) INTO v_ultimo
  FROM arqvalor.cron_execucoes
  WHERE job_nome = 'backup-db'
    AND NOT (status = 'erro' AND COALESCE(erro, '') LIKE 'Nenhuma execução registrada%');
  IF v_ultimo IS NULL OR v_ultimo < now() - interval '26 hours' THEN
    IF NOT EXISTS (
      SELECT 1 FROM arqvalor.cron_execucoes
      WHERE job_nome = 'backup-db' AND status = 'erro'
        AND erro LIKE 'Nenhuma execução registrada%'
        AND executado_em > now() - interval '26 hours'
    ) THEN
      INSERT INTO arqvalor.cron_execucoes (job_nome, status, erro)
      VALUES (
        'backup-db', 'erro',
        'Nenhuma execução registrada nas últimas 26h — o workflow backup-db.yml '
          || 'do GitHub Actions pode não ter disparado (schedule desativado, outage, etc).'
      );
      v_encontradas := v_encontradas + 1;
    END IF;
  END IF;

  -- backup-restore-test: semanal (domingo ≈04:00 BRT). Janela de 8 dias —
  -- 1 dia de folga além da semana, pra não alarmar por um atraso pequeno.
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
          || 'backup-restore-test.yml do GitHub Actions pode não ter disparado '
          || '(schedule desativado, outage, etc).'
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
