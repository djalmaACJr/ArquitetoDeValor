-- Peso de cada marketplace no assistente de compras (1 a 10, padrão 5).
-- Quanto maior, mais o assistente prefere a loja quando as ofertas são parecidas.
-- Idempotente.
ALTER TABLE arqvalor.config_afiliados ADD COLUMN IF NOT EXISTS peso SMALLINT NOT NULL DEFAULT 5;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_config_afiliados_peso') THEN
    ALTER TABLE arqvalor.config_afiliados ADD CONSTRAINT chk_config_afiliados_peso CHECK (peso BETWEEN 1 AND 10);
  END IF;
END $$;
