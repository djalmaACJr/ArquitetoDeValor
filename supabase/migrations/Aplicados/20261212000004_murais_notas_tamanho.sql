-- ============================================================
-- Murais — tamanho do post-it (largura/altura, em pixels), persistido
-- pra se manter igual na próxima exibição. Redimensionamento é feito no
-- próprio card (NotaCard.tsx), via alça arrastável — não é CSS `resize`
-- nativo (conflitaria com o drag-and-drop do dnd-kit no mesmo elemento).
-- Faixa de valores espelha o clamp aplicado no frontend.
-- Idempotente.
-- ============================================================

ALTER TABLE arqvalor.murais_notas ADD COLUMN IF NOT EXISTS largura INTEGER;
ALTER TABLE arqvalor.murais_notas ADD COLUMN IF NOT EXISTS altura  INTEGER;

DO $$ BEGIN
    ALTER TABLE arqvalor.murais_notas ADD CONSTRAINT chk_murais_notas_largura CHECK (largura IS NULL OR (largura BETWEEN 160 AND 360));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
    ALTER TABLE arqvalor.murais_notas ADD CONSTRAINT chk_murais_notas_altura CHECK (altura IS NULL OR (altura BETWEEN 100 AND 480));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
