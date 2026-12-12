-- ============================================================
-- "Notas rápidas" — post-its soltos, sem mural/coluna, disponíveis via um
-- botão flutuante em qualquer página do app (não é parte do módulo Murais;
-- componente em `components/ui/`). Lista plana por usuário, sem ordem
-- manual (sempre por criado_em desc) e sem drag-and-drop.
-- Módulo 100% pessoal — sem camada de "usuários agregados" (mesmo critério
-- de Murais: sem resolverContexto, sem policy de agregado).
-- Idempotente.
-- ============================================================

CREATE TABLE IF NOT EXISTS arqvalor.notas_rapidas (
    id            UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       UUID         NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    texto         TEXT         NOT NULL,
    cor           VARCHAR(7)   NOT NULL DEFAULT '#fef08a',
    criado_em     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    atualizado_em TIMESTAMPTZ  NOT NULL DEFAULT now()
);

DO $$ BEGIN
    ALTER TABLE arqvalor.notas_rapidas ADD CONSTRAINT chk_notas_rapidas_texto_nao_vazio CHECK (btrim(texto) <> '');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
    ALTER TABLE arqvalor.notas_rapidas ADD CONSTRAINT chk_notas_rapidas_texto_tamanho CHECK (char_length(texto) <= 500);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
    ALTER TABLE arqvalor.notas_rapidas ADD CONSTRAINT chk_notas_rapidas_cor CHECK (cor ~ '^#[0-9A-Fa-f]{6}$');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_notas_rapidas_user_id ON arqvalor.notas_rapidas(user_id);

ALTER TABLE arqvalor.notas_rapidas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pol_notas_rapidas_dono ON arqvalor.notas_rapidas;
CREATE POLICY pol_notas_rapidas_dono ON arqvalor.notas_rapidas
    FOR ALL TO authenticated
    USING (user_id = (SELECT auth.uid()))
    WITH CHECK (user_id = (SELECT auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON arqvalor.notas_rapidas TO authenticated;

-- ── Trilha de auditoria ───────────────────────────────────────
-- Mesmo trigger genérico usado pelo resto do sistema — é dado de conteúdo
-- do usuário, mesmo critério das notas de Murais.

DROP TRIGGER IF EXISTS trg_trilha_auditoria ON arqvalor.notas_rapidas;
CREATE TRIGGER trg_trilha_auditoria AFTER INSERT OR UPDATE OR DELETE ON arqvalor.notas_rapidas
    FOR EACH ROW EXECUTE FUNCTION arqvalor.fn_registrar_trilha_auditoria();
