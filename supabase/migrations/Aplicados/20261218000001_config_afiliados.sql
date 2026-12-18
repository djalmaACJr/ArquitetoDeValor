-- ============================================================
-- Assistente de compras: links de afiliados por marketplace.
-- Configuração GLOBAL do sistema (não é dado de usuário): uma linha por
-- marketplace, editada só por admin em /admin/afiliados. O futuro módulo de
-- pesquisa de preços lê estas linhas para transformar o link de um produto
-- em link de afiliado. O identificador/modelo de afiliado não é segredo
-- (aparece em qualquer link gerado), por isso todo usuário autenticado lê.
-- Sem user_id: fora de backup/restore, de fn_excluir_dados_usuario e da
-- trilha por usuário (mesmo critério de config_auditoria). Idempotente.
-- ============================================================

CREATE TABLE IF NOT EXISTS arqvalor.config_afiliados (
  marketplace    TEXT        PRIMARY KEY,
  identificador  TEXT,
  modelo_link    TEXT,
  ativo          BOOLEAN     NOT NULL DEFAULT true,
  atualizado_em  TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_por UUID        REFERENCES arqvalor.usuarios(id) ON DELETE SET NULL
);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_config_afiliados_marketplace') THEN
    ALTER TABLE arqvalor.config_afiliados ADD CONSTRAINT chk_config_afiliados_marketplace
      CHECK (marketplace ~ '^[a-z0-9_]{2,30}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_config_afiliados_identificador') THEN
    ALTER TABLE arqvalor.config_afiliados ADD CONSTRAINT chk_config_afiliados_identificador
      CHECK (identificador IS NULL OR char_length(identificador) <= 200);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_config_afiliados_modelo') THEN
    ALTER TABLE arqvalor.config_afiliados ADD CONSTRAINT chk_config_afiliados_modelo
      CHECK (modelo_link IS NULL OR char_length(modelo_link) <= 1000);
  END IF;
END $$;

-- FK de atualizado_por precisa de índice (advisor de FK sem índice).
CREATE INDEX IF NOT EXISTS idx_config_afiliados_atualizado_por ON arqvalor.config_afiliados(atualizado_por);

ALTER TABLE arqvalor.config_afiliados ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS config_afiliados_select ON arqvalor.config_afiliados;
CREATE POLICY config_afiliados_select ON arqvalor.config_afiliados
  FOR SELECT TO authenticated
  USING (true);

-- Escrita só de admin (mesmo padrão EXISTS de config_auditoria/cron_execucoes).
DROP POLICY IF EXISTS config_afiliados_admin_insert ON arqvalor.config_afiliados;
CREATE POLICY config_afiliados_admin_insert ON arqvalor.config_afiliados
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM arqvalor.usuarios u WHERE u.id = (SELECT auth.uid()) AND u.admin = true));

DROP POLICY IF EXISTS config_afiliados_admin_update ON arqvalor.config_afiliados;
CREATE POLICY config_afiliados_admin_update ON arqvalor.config_afiliados
  FOR UPDATE TO authenticated
  USING      (EXISTS (SELECT 1 FROM arqvalor.usuarios u WHERE u.id = (SELECT auth.uid()) AND u.admin = true))
  WITH CHECK (EXISTS (SELECT 1 FROM arqvalor.usuarios u WHERE u.id = (SELECT auth.uid()) AND u.admin = true));

DROP POLICY IF EXISTS config_afiliados_admin_delete ON arqvalor.config_afiliados;
CREATE POLICY config_afiliados_admin_delete ON arqvalor.config_afiliados
  FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM arqvalor.usuarios u WHERE u.id = (SELECT auth.uid()) AND u.admin = true));

REVOKE ALL ON arqvalor.config_afiliados FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON arqvalor.config_afiliados TO authenticated;
