-- Prazos que exigem ação do cotista (ex.: informar o preço médio numa
-- liquidação), lidos do PDF dos fatos relevantes/comunicados de FII.
-- Motivação: o prazo do RBRR11 (30/11/2026) estava no documento, mas o
-- resumo da bolsa traz só o nome do fundo.
ALTER TABLE arqvalor.inv_fatos_relevantes
    ADD COLUMN IF NOT EXISTS prazos           JSONB,
    ADD COLUMN IF NOT EXISTS alerta_tipo      TEXT,
    ADD COLUMN IF NOT EXISTS prazos_lidos_em  TIMESTAMPTZ;

-- "Já fiz", por usuário. chave = ativo|tipo|prazo.
CREATE TABLE IF NOT EXISTS arqvalor.inv_prazos_feitos (
    user_id  UUID        NOT NULL DEFAULT auth.uid() REFERENCES arqvalor.usuarios(id) ON DELETE CASCADE,
    chave    TEXT        NOT NULL,
    feito_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, chave)
);

ALTER TABLE arqvalor.inv_prazos_feitos ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'arqvalor' AND tablename = 'inv_prazos_feitos' AND policyname = 'inv_prazos_feitos_dono'
    ) THEN
        CREATE POLICY inv_prazos_feitos_dono ON arqvalor.inv_prazos_feitos
            FOR ALL TO authenticated
            USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
    END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON arqvalor.inv_prazos_feitos TO authenticated, service_role;
GRANT UPDATE ON arqvalor.inv_fatos_relevantes TO service_role;
