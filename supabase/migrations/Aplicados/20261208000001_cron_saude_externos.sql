-- ============================================================
-- Saúde dos crons EXTERNOS (GitHub Actions) — backup-db e
-- backup-restore-test rodam fora do Supabase, agendados pelo próprio
-- GitHub (não via pg_cron), então fn_verificar_saude_cron (20260821000002)
-- não os enxerga: aquele job só lê cron.job_run_details, o log nativo do
-- pg_cron, que nunca tem entrada pra um workflow do GitHub.
--
-- Sem isso, se o GitHub simplesmente não disparar o workflow (schedule
-- desativado por 60 dias de inatividade do repo, outage da plataforma,
-- etc.), não sobra NENHUM rastro — nem sucesso nem erro em
-- cron_execucoes, e nenhum aviso. Essa migration estende o MESMO job
-- diário (cron-saude-diario, 08:00 BRT) com uma checagem por ausência:
-- "faz tempo demais que não vejo uma execução desse job_nome".
--
-- Dedup natural: só insere o aviso de "silêncio" se ainda não tiver um
-- nas últimas 26h pra aquele job_nome — evita duplicar o aviso a cada
-- execução diária do health-check enquanto o problema persiste sem
-- gerar uma linha nova por minuto.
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
  FROM arqvalor.cron_execucoes WHERE job_nome = 'backup-db';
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
  FROM arqvalor.cron_execucoes WHERE job_nome = 'backup-restore-test';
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
