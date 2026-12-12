-- ============================================================
-- Murais — vínculo opcional de uma nota com um ativo e/ou um relatório
-- de FII da B3 (ex.: nota anexada da página do ativo ou de um relatório
-- em RelatoriosFiiPage). Mesmo padrão já usado para transacao_id/
-- objetivo_id: a FK garante só que a linha existe em algum user_id — a
-- Edge Function valida a posse antes de criar/editar (ver
-- validarPosseVinculos em supabase/functions/murais/index.ts).
-- `relatorio_id` referencia `inv_relatorios_fii`, tabela COMPARTILHADA
-- (sem user_id) — por isso a validação ali é só de existência, não de
-- posse.
-- Idempotente.
-- ============================================================

ALTER TABLE arqvalor.murais_notas
    ADD COLUMN IF NOT EXISTS ativo_id     UUID   REFERENCES arqvalor.inv_ativos(id)        ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS relatorio_id BIGINT REFERENCES arqvalor.inv_relatorios_fii(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_murais_notas_ativo_id     ON arqvalor.murais_notas(ativo_id)     WHERE ativo_id     IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_murais_notas_relatorio_id ON arqvalor.murais_notas(relatorio_id) WHERE relatorio_id IS NOT NULL;
