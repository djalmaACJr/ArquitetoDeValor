-- ============================================================
-- Assistente de compras: foto do produto em cada oferta.
-- `imagem_url` é só o ENDEREÇO (https) da foto na loja; nada é baixado/guardado por nós.
-- Idempotente.
-- ============================================================

ALTER TABLE arqvalor.compras_resultados ADD COLUMN IF NOT EXISTS imagem_url TEXT;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_compras_resultados_imagem') THEN
    ALTER TABLE arqvalor.compras_resultados ADD CONSTRAINT chk_compras_resultados_imagem CHECK (
      imagem_url IS NULL OR (imagem_url ~ '^https://' AND char_length(imagem_url) <= 2000));
  END IF;
END $$;

-- Marca e modelo (filtros dos resultados na tela).
ALTER TABLE arqvalor.compras_resultados ADD COLUMN IF NOT EXISTS marca  TEXT;
ALTER TABLE arqvalor.compras_resultados ADD COLUMN IF NOT EXISTS modelo TEXT;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_compras_resultados_marca_modelo') THEN
    ALTER TABLE arqvalor.compras_resultados ADD CONSTRAINT chk_compras_resultados_marca_modelo CHECK (
      (marca IS NULL OR char_length(marca) <= 80) AND (modelo IS NULL OR char_length(modelo) <= 80));
  END IF;
END $$;
