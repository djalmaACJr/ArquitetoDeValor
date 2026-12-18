-- ============================================================
-- Assistente de compras: histórico de preços de cada pesquisa (gráfico ao longo do tempo).
-- Cada vez que a pesquisa é executada, o preço de cada oferta encontrada é guardado aqui;
-- `compras_resultados` continua sendo só a foto da última execução.
-- Módulo 100% pessoal (RLS de dono, sem agregado). Some junto com a pesquisa (ON DELETE CASCADE,
-- inclusive em "Limpar dados" e exclusão de conta). Fora da trilha de auditoria e do backup:
-- é derivado de consultas à internet, como os resultados.
-- Idempotente.
-- ============================================================

CREATE TABLE IF NOT EXISTS arqvalor.compras_precos_hist (
  id           UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID          NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pesquisa_id  UUID          NOT NULL REFERENCES arqvalor.compras_pesquisas(id) ON DELETE CASCADE,
  coletado_em  TIMESTAMPTZ   NOT NULL DEFAULT now(),
  url_original TEXT          NOT NULL,
  titulo       TEXT          NOT NULL,
  loja         TEXT,
  preco        NUMERIC(12,2) NOT NULL,
  frete        NUMERIC(12,2)
);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_compras_precos_hist_campos') THEN
    ALTER TABLE arqvalor.compras_precos_hist ADD CONSTRAINT chk_compras_precos_hist_campos CHECK (
      url_original ~ '^https://' AND char_length(url_original) <= 2000
      AND btrim(titulo) <> '' AND char_length(titulo) <= 300
      AND (loja IS NULL OR char_length(loja) <= 100)
      AND preco >= 0 AND (frete IS NULL OR frete >= 0));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_compras_precos_hist_pesquisa ON arqvalor.compras_precos_hist (pesquisa_id, coletado_em);
CREATE INDEX IF NOT EXISTS idx_compras_precos_hist_user_id  ON arqvalor.compras_precos_hist (user_id);

ALTER TABLE arqvalor.compras_precos_hist ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pol_compras_precos_hist_dono ON arqvalor.compras_precos_hist;
CREATE POLICY pol_compras_precos_hist_dono ON arqvalor.compras_precos_hist
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

REVOKE ALL ON arqvalor.compras_precos_hist FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON arqvalor.compras_precos_hist TO authenticated;
