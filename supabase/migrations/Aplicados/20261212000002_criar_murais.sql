-- ============================================================
-- Módulo "Murais" — notas estilo post-it organizadas em quadros kanban.
-- Tabelas: murais, murais_colunas, murais_notas
-- Funções: fn_mover_nota (RPC), fn_reordenar_colunas (RPC)
-- Módulo 100% pessoal — sem camada de "usuários agregados"
-- (sem resolverContexto, sem ModuloAgregado, sem policy de agregado).
-- "mural" em vez de "quadro" de propósito: "quadro" já é usado no projeto
-- para os painéis arrastáveis de Investimentos/Dashboard
-- (usuarios.ordem_quadros / useOrdemReordenavel) — nomes diferentes evitam
-- qualquer ambiguidade com esse outro conceito.
-- Idempotente.
-- ============================================================

-- ── Tabela murais ─────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS arqvalor.murais (
    id            UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       UUID         NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    nome          VARCHAR(100) NOT NULL,
    descricao     TEXT,
    criado_em     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    atualizado_em TIMESTAMPTZ  NOT NULL DEFAULT now()
);

DO $$ BEGIN
    ALTER TABLE arqvalor.murais ADD CONSTRAINT chk_murais_nome_nao_vazio CHECK (btrim(nome) <> '');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_murais_user_id ON arqvalor.murais(user_id);

ALTER TABLE arqvalor.murais ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pol_murais_dono ON arqvalor.murais;
CREATE POLICY pol_murais_dono ON arqvalor.murais
    FOR ALL TO authenticated
    USING (user_id = (SELECT auth.uid()))
    WITH CHECK (user_id = (SELECT auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON arqvalor.murais TO authenticated;

-- ── Tabela murais_colunas ────────────────────────────────────
-- `user_id` duplicado (não só via join em mural_id) — necessário pra RLS
-- simples e pro trigger genérico de auditoria (assume NEW.user_id direto).

CREATE TABLE IF NOT EXISTS arqvalor.murais_colunas (
    id            UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       UUID         NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    mural_id      UUID         NOT NULL REFERENCES arqvalor.murais(id) ON DELETE CASCADE,
    nome          VARCHAR(60)  NOT NULL,
    cor           VARCHAR(7),                 -- acento opcional no cabeçalho da coluna
    ordem         INTEGER      NOT NULL DEFAULT 0,
    criado_em     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    atualizado_em TIMESTAMPTZ  NOT NULL DEFAULT now(),
    -- DEFERRABLE: a RPC de reordenação (fn_reordenar_colunas) atualiza várias
    -- linhas na mesma transação — sem isso, qualquer estado intermediário
    -- com duas colunas na mesma `ordem` violaria a constraint antes do COMMIT.
    CONSTRAINT uq_murais_colunas_ordem UNIQUE (mural_id, ordem) DEFERRABLE INITIALLY DEFERRED
);

DO $$ BEGIN
    ALTER TABLE arqvalor.murais_colunas ADD CONSTRAINT chk_murais_colunas_nome_nao_vazio CHECK (btrim(nome) <> '');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
    ALTER TABLE arqvalor.murais_colunas ADD CONSTRAINT chk_murais_colunas_cor CHECK (cor IS NULL OR cor ~ '^#[0-9A-Fa-f]{6}$');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_murais_colunas_user_id  ON arqvalor.murais_colunas(user_id);
CREATE INDEX IF NOT EXISTS idx_murais_colunas_mural_id ON arqvalor.murais_colunas(mural_id);

ALTER TABLE arqvalor.murais_colunas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pol_murais_colunas_dono ON arqvalor.murais_colunas;
CREATE POLICY pol_murais_colunas_dono ON arqvalor.murais_colunas
    FOR ALL TO authenticated
    USING (user_id = (SELECT auth.uid()))
    WITH CHECK (user_id = (SELECT auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON arqvalor.murais_colunas TO authenticated;

-- ── Tabela murais_notas ───────────────────────────────────────
-- `transacao_id`/`objetivo_id`: vínculo opcional e independente (podem
-- coexistir na mesma nota) — a FK por si só não garante posse (só que a
-- linha existe em algum user_id); a Edge Function valida que pertence ao
-- mesmo usuário antes de criar/editar, igual ao padrão usado em `objetivos`
-- para conta_id/categoria_id.

CREATE TABLE IF NOT EXISTS arqvalor.murais_notas (
    id            UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       UUID         NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    coluna_id     UUID         NOT NULL REFERENCES arqvalor.murais_colunas(id) ON DELETE CASCADE,
    texto         TEXT         NOT NULL,
    cor           VARCHAR(7)   NOT NULL DEFAULT '#fef08a',
    prazo         DATE,
    ordem         INTEGER      NOT NULL DEFAULT 0,
    transacao_id  UUID         REFERENCES arqvalor.transacoes(id) ON DELETE SET NULL,
    objetivo_id   UUID         REFERENCES arqvalor.objetivos(id)  ON DELETE SET NULL,
    criado_em     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    atualizado_em TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT uq_murais_notas_ordem UNIQUE (coluna_id, ordem) DEFERRABLE INITIALLY DEFERRED
);

DO $$ BEGIN
    ALTER TABLE arqvalor.murais_notas ADD CONSTRAINT chk_murais_notas_texto_nao_vazio CHECK (btrim(texto) <> '');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
    ALTER TABLE arqvalor.murais_notas ADD CONSTRAINT chk_murais_notas_texto_tamanho CHECK (char_length(texto) <= 2000);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
    ALTER TABLE arqvalor.murais_notas ADD CONSTRAINT chk_murais_notas_cor CHECK (cor ~ '^#[0-9A-Fa-f]{6}$');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_murais_notas_user_id      ON arqvalor.murais_notas(user_id);
CREATE INDEX IF NOT EXISTS idx_murais_notas_coluna_id    ON arqvalor.murais_notas(coluna_id);
CREATE INDEX IF NOT EXISTS idx_murais_notas_transacao_id ON arqvalor.murais_notas(transacao_id) WHERE transacao_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_murais_notas_objetivo_id  ON arqvalor.murais_notas(objetivo_id)  WHERE objetivo_id  IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_murais_notas_prazo        ON arqvalor.murais_notas(prazo)        WHERE prazo        IS NOT NULL;

ALTER TABLE arqvalor.murais_notas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pol_murais_notas_dono ON arqvalor.murais_notas;
CREATE POLICY pol_murais_notas_dono ON arqvalor.murais_notas
    FOR ALL TO authenticated
    USING (user_id = (SELECT auth.uid()))
    WITH CHECK (user_id = (SELECT auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON arqvalor.murais_notas TO authenticated;

-- ── fn_mover_nota (RPC) ───────────────────────────────────────
-- Move uma nota para (possivelmente outra) coluna, numa posição específica,
-- renumerando as vizinhas atomicamente. Cobre tanto "mover para outra
-- coluna" quanto "só reordenar dentro da mesma coluna" (p_coluna_id = a
-- atual). SECURITY INVOKER: roda com o papel/RLS de quem chama — os filtros
-- por user_id abaixo são defesa em profundidade, a garantia real é a RLS.

CREATE OR REPLACE FUNCTION arqvalor.fn_mover_nota(
    p_nota_id    UUID,
    p_coluna_id  UUID,
    p_nova_ordem INTEGER
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = arqvalor, pg_catalog
AS $$
DECLARE
    v_uid        UUID := (SELECT auth.uid());
    v_coluna_old UUID;
    v_ordem_old  INTEGER;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'ACESSO_NEGADO';
    END IF;

    SELECT coluna_id, ordem INTO v_coluna_old, v_ordem_old
      FROM arqvalor.murais_notas WHERE id = p_nota_id AND user_id = v_uid;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Nota não encontrada';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM arqvalor.murais_colunas WHERE id = p_coluna_id AND user_id = v_uid) THEN
        RAISE EXCEPTION 'Coluna destino não encontrada';
    END IF;

    -- Fecha o buraco na coluna de origem.
    UPDATE arqvalor.murais_notas SET ordem = ordem - 1
      WHERE coluna_id = v_coluna_old AND ordem > v_ordem_old AND user_id = v_uid;

    -- Abre espaço na coluna de destino.
    UPDATE arqvalor.murais_notas SET ordem = ordem + 1
      WHERE coluna_id = p_coluna_id AND ordem >= p_nova_ordem AND user_id = v_uid
        AND id <> p_nota_id;

    UPDATE arqvalor.murais_notas
       SET coluna_id = p_coluna_id, ordem = p_nova_ordem, atualizado_em = now()
     WHERE id = p_nota_id AND user_id = v_uid;
END;
$$;

REVOKE EXECUTE ON FUNCTION arqvalor.fn_mover_nota(UUID, UUID, INTEGER) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION arqvalor.fn_mover_nota(UUID, UUID, INTEGER) TO authenticated;

-- ── fn_reordenar_colunas (RPC) ────────────────────────────────
-- Recebe o array COMPLETO de ids de coluna do mural, na nova ordem, e
-- renumera atomicamente. Rejeita arrays incompletos/inconsistentes.

CREATE OR REPLACE FUNCTION arqvalor.fn_reordenar_colunas(
    p_mural_id      UUID,
    p_ordem_colunas UUID[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = arqvalor, pg_catalog
AS $$
DECLARE
    v_uid UUID := (SELECT auth.uid());
    v_id  UUID;
    v_pos INTEGER := 0;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'ACESSO_NEGADO';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM arqvalor.murais WHERE id = p_mural_id AND user_id = v_uid) THEN
        RAISE EXCEPTION 'Mural não encontrado';
    END IF;

    IF p_ordem_colunas IS NULL OR array_length(p_ordem_colunas, 1) IS NULL THEN
        RAISE EXCEPTION 'Lista de colunas vazia';
    END IF;

    IF (SELECT count(*) FROM arqvalor.murais_colunas WHERE mural_id = p_mural_id) <> array_length(p_ordem_colunas, 1)
       OR EXISTS (
         SELECT 1 FROM unnest(p_ordem_colunas) AS c(id)
         WHERE NOT EXISTS (
           SELECT 1 FROM arqvalor.murais_colunas mc WHERE mc.id = c.id AND mc.mural_id = p_mural_id
         )
       )
    THEN
        RAISE EXCEPTION 'Lista de colunas inconsistente com o mural';
    END IF;

    FOREACH v_id IN ARRAY p_ordem_colunas LOOP
        UPDATE arqvalor.murais_colunas SET ordem = v_pos, atualizado_em = now()
          WHERE id = v_id AND user_id = v_uid;
        v_pos := v_pos + 1;
    END LOOP;
END;
$$;

REVOKE EXECUTE ON FUNCTION arqvalor.fn_reordenar_colunas(UUID, UUID[]) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION arqvalor.fn_reordenar_colunas(UUID, UUID[]) TO authenticated;

-- ── Trilha de auditoria ───────────────────────────────────────
-- Mesmo trigger genérico (fn_registrar_trilha_auditoria, já existente) usado
-- pelo resto do sistema — murais/colunas/notas são dado de conteúdo do
-- usuário, mesmo critério que já vale para `objetivos`/`lembretes`. Mover
-- nota/reordenar colunas via RPC gera uma linha por linha afetada (a nota +
-- vizinhas renumeradas) — ruído esperado, não é bug.

DO $$
DECLARE
  t TEXT;
  tabelas TEXT[] := ARRAY['murais', 'murais_colunas', 'murais_notas'];
BEGIN
  FOREACH t IN ARRAY tabelas LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_trilha_auditoria ON arqvalor.%I', t);
    EXECUTE format(
      'CREATE TRIGGER trg_trilha_auditoria AFTER INSERT OR UPDATE OR DELETE ON arqvalor.%I '
      'FOR EACH ROW EXECUTE FUNCTION arqvalor.fn_registrar_trilha_auditoria()', t);
  END LOOP;
END $$;
