-- Agenda: eventos de vários dias (data_fim) e repetição (repete/repete_ate).
-- As repetições NÃO são materializadas: o cliente expande a série na janela visível.
ALTER TABLE arqvalor.lembretes ADD COLUMN IF NOT EXISTS data_fim   DATE;
ALTER TABLE arqvalor.lembretes ADD COLUMN IF NOT EXISTS repete     TEXT;
ALTER TABLE arqvalor.lembretes ADD COLUMN IF NOT EXISTS repete_ate DATE;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_lembretes_data_fim') THEN
    ALTER TABLE arqvalor.lembretes ADD CONSTRAINT chk_lembretes_data_fim
      CHECK (data_fim IS NULL OR data_fim > data);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_lembretes_repete') THEN
    ALTER TABLE arqvalor.lembretes ADD CONSTRAINT chk_lembretes_repete
      CHECK (repete IS NULL OR repete IN ('DIARIA','SEMANAL','MENSAL','ANUAL'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_lembretes_repete_ate') THEN
    ALTER TABLE arqvalor.lembretes ADD CONSTRAINT chk_lembretes_repete_ate
      CHECK (repete_ate IS NULL OR (repete IS NOT NULL AND repete_ate >= data));
  END IF;
  -- Evento de vários dias pode terminar numa hora anterior à de início (ex.: 22:00 → 02:00 do dia seguinte).
  ALTER TABLE arqvalor.lembretes DROP CONSTRAINT IF EXISTS chk_lembretes_horas;
  ALTER TABLE arqvalor.lembretes ADD CONSTRAINT chk_lembretes_horas
    CHECK (hora_fim IS NULL OR (hora_inicio IS NOT NULL AND (hora_fim > hora_inicio OR data_fim IS NOT NULL)));
END $$;
