-- ============================================================
-- Horário das notificações do navegador (v13.3.0).
-- Cada inscrição escolhe a hora cheia (Brasília) em que recebe os avisos.
-- O job passa a ser avaliado de hora em hora, mas só chama a Edge Function
-- às 9h (sempre, para o vigia continuar valendo) ou quando há inscrição
-- naquela hora. Idempotente.
-- ============================================================

ALTER TABLE arqvalor.push_inscricoes
  ADD COLUMN IF NOT EXISTS hora SMALLINT NOT NULL DEFAULT 9
  CONSTRAINT chk_push_inscricoes_hora CHECK (hora BETWEEN 0 AND 23);

-- p_hora nulo (app/aba em versão anterior) mantém a hora já escolhida.
DROP FUNCTION IF EXISTS arqvalor.fn_registrar_push(TEXT, TEXT, TEXT, TEXT[]);
CREATE OR REPLACE FUNCTION arqvalor.fn_registrar_push(
  p_endpoint TEXT, p_p256dh TEXT, p_auth TEXT, p_tipos TEXT[], p_hora SMALLINT DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = arqvalor, pg_catalog
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'ACESSO_NEGADO';
  END IF;
  INSERT INTO arqvalor.push_inscricoes AS p (user_id, endpoint, p256dh, auth, tipos, hora)
  VALUES (auth.uid(), p_endpoint, p_p256dh, p_auth, p_tipos, COALESCE(p_hora, 9))
  ON CONFLICT (endpoint) DO UPDATE
    SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth,
        tipos = EXCLUDED.tipos, hora = COALESCE(p_hora, p.hora);
END;
$$;
REVOKE EXECUTE ON FUNCTION arqvalor.fn_registrar_push(TEXT, TEXT, TEXT, TEXT[], SMALLINT) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION arqvalor.fn_registrar_push(TEXT, TEXT, TEXT, TEXT[], SMALLINT) TO authenticated;

-- ── Vigia de cron ────────────────────────────────────────────
-- Cópia de 20261210000001 com uma exceção: fora das 9h, o job de notificações
-- pode terminar sem chamar a função.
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
      AND (j.jobname <> 'notificacoes-diario' OR EXTRACT(HOUR FROM d.start_time) = 9)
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

-- ── Agendamento ──────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('cron.job') IS NULL
     OR NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'notificacoes-diario') THEN
    RAISE NOTICE 'Job notificacoes-diario ausente — ver 20261212000001.';
    RETURN;
  END IF;

  PERFORM cron.schedule(
    'notificacoes-diario',
    '0 * * * *',
    $cron$
    SELECT net.http_post(
      url     := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'edge_url_notificacoes_cron'),
      headers := jsonb_build_object(
        'Content-Type',  'application/json',
        'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')
      ),
      body    := '{}'::jsonb,
      timeout_milliseconds := 60000
    )
    WHERE EXTRACT(HOUR FROM now()) = 9
       OR EXISTS (SELECT 1 FROM arqvalor.push_inscricoes WHERE hora = EXTRACT(HOUR FROM now()));
    $cron$
  );
END $$;
