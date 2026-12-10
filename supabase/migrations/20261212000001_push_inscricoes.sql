-- ============================================================
-- Notificações do navegador (Web Push), v11.0.0.
-- Uma linha por navegador inscrito. Não entra no backup nem na trilha de
-- auditoria: é vínculo com o aparelho, não dado do usuário.
-- Exclusão de conta: ON DELETE CASCADE a partir de arqvalor.usuarios.
-- Cron `notificacoes-diario` (09:00 BRT) envia os avisos do dia.
-- Idempotente.
-- ============================================================

CREATE TABLE IF NOT EXISTS arqvalor.push_inscricoes (
  id        UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id   UUID        NOT NULL REFERENCES arqvalor.usuarios(id) ON DELETE CASCADE,
  endpoint  TEXT        NOT NULL UNIQUE,
  p256dh    TEXT        NOT NULL,
  auth      TEXT        NOT NULL,
  -- Quais avisos este navegador quer receber.
  tipos     TEXT[]      NOT NULL DEFAULT '{contas,fatura,datacom}'
            CHECK (tipos <@ ARRAY['contas','fatura','datacom']),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Quem aplicou a primeira versão deste arquivo (sem `tipos`).
ALTER TABLE arqvalor.push_inscricoes
  ADD COLUMN IF NOT EXISTS tipos TEXT[] NOT NULL DEFAULT '{contas,fatura,datacom}'
  CHECK (tipos <@ ARRAY['contas','fatura','datacom']);
DROP FUNCTION IF EXISTS arqvalor.fn_registrar_push(TEXT, TEXT, TEXT);

CREATE INDEX IF NOT EXISTS idx_push_inscricoes_user ON arqvalor.push_inscricoes (user_id);

ALTER TABLE arqvalor.push_inscricoes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pol_push_inscricoes_dono ON arqvalor.push_inscricoes;
CREATE POLICY pol_push_inscricoes_dono ON arqvalor.push_inscricoes
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

GRANT SELECT, DELETE                 ON arqvalor.push_inscricoes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON arqvalor.push_inscricoes TO service_role;

-- O mesmo navegador pode ter sido usado por outra conta: o vínculo passa para
-- quem está logado agora (senão os avisos do anterior continuariam chegando).
-- Quem tem o endpoint e as chaves é quem controla aquele navegador.
CREATE OR REPLACE FUNCTION arqvalor.fn_registrar_push(p_endpoint TEXT, p_p256dh TEXT, p_auth TEXT, p_tipos TEXT[])
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = arqvalor, pg_catalog
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'ACESSO_NEGADO';
  END IF;
  INSERT INTO arqvalor.push_inscricoes (user_id, endpoint, p256dh, auth, tipos)
  VALUES (auth.uid(), p_endpoint, p_p256dh, p_auth, p_tipos)
  ON CONFLICT (endpoint) DO UPDATE
    SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, tipos = EXCLUDED.tipos;
END;
$$;
REVOKE EXECUTE ON FUNCTION arqvalor.fn_registrar_push(TEXT, TEXT, TEXT, TEXT[]) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION arqvalor.fn_registrar_push(TEXT, TEXT, TEXT, TEXT[]) TO authenticated;

-- ── Agendamento (pg_cron + pg_net) ───────────────────────────
DO $$
DECLARE
  v_base TEXT;
BEGIN
  IF to_regclass('cron.job') IS NULL OR to_regclass('vault.decrypted_secrets') IS NULL THEN
    RAISE NOTICE 'pg_cron/Vault ausentes — agendamento não criado.';
    RETURN;
  END IF;

  -- URL derivada da de outro job (mesmo projeto, mesma função `crons`).
  IF NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'edge_url_notificacoes_cron') THEN
    SELECT regexp_replace(decrypted_secret, '/[^/]+$', '/notificacoes-cron') INTO v_base
      FROM vault.decrypted_secrets
     WHERE name LIKE 'edge_url_%' AND decrypted_secret LIKE '%/functions/v1/crons/%'
     LIMIT 1;
    IF v_base IS NULL THEN
      RAISE NOTICE 'Nenhuma URL de cron no Vault — crie edge_url_notificacoes_cron e reexecute.';
      RETURN;
    END IF;
    PERFORM vault.create_secret(v_base, 'edge_url_notificacoes_cron');
  END IF;

  -- 12:00 UTC = 09:00 BRT (cron.schedule por nome atualiza se já existir).
  PERFORM cron.schedule(
    'notificacoes-diario',
    '0 12 * * *',
    $cron$
    SELECT net.http_post(
      url     := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'edge_url_notificacoes_cron'),
      headers := jsonb_build_object(
        'Content-Type',  'application/json',
        'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')
      ),
      body    := '{}'::jsonb,
      timeout_milliseconds := 60000
    );
    $cron$
  );
END $$;
