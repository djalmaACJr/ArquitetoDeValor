-- Agenda (módulo estilo Google/Outlook): lembretes ganham horário, cor e local.
-- hora_inicio NULL = evento de dia inteiro (todos os lembretes existentes).
ALTER TABLE arqvalor.lembretes ADD COLUMN IF NOT EXISTS hora_inicio TIME;
ALTER TABLE arqvalor.lembretes ADD COLUMN IF NOT EXISTS hora_fim    TIME;
ALTER TABLE arqvalor.lembretes ADD COLUMN IF NOT EXISTS cor         TEXT;
ALTER TABLE arqvalor.lembretes ADD COLUMN IF NOT EXISTS local       TEXT;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_lembretes_horas') THEN
    ALTER TABLE arqvalor.lembretes ADD CONSTRAINT chk_lembretes_horas
      CHECK (hora_fim IS NULL OR (hora_inicio IS NOT NULL AND hora_fim > hora_inicio));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_lembretes_cor') THEN
    ALTER TABLE arqvalor.lembretes ADD CONSTRAINT chk_lembretes_cor
      CHECK (cor IS NULL OR cor ~ '^#[0-9a-fA-F]{6}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_lembretes_local') THEN
    ALTER TABLE arqvalor.lembretes ADD CONSTRAINT chk_lembretes_local
      CHECK (local IS NULL OR char_length(local) <= 200);
  END IF;
END $$;
