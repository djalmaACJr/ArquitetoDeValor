-- ============================================================
-- Notas rápidas — altura do post-it (em pixels), persistida pra se manter
-- igual na próxima exibição. Sem `largura`: o painel flutuante tem largura
-- fixa (260px) e as notas ficam numa lista de coluna única, diferente do
-- board de Murais (onde largura também é ajustável). Redimensionamento via
-- alça arrastável no próprio post-it (ItemNota, em
-- components/ui/NotasRapidasFlutuante.tsx), mesmo padrão de NotaCard.tsx.
-- Faixa de valores espelha o clamp aplicado no frontend.
-- Idempotente.
-- ============================================================

ALTER TABLE arqvalor.notas_rapidas ADD COLUMN IF NOT EXISTS altura INTEGER;

DO $$ BEGIN
    ALTER TABLE arqvalor.notas_rapidas ADD CONSTRAINT chk_notas_rapidas_altura CHECK (altura IS NULL OR (altura BETWEEN 70 AND 320));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
