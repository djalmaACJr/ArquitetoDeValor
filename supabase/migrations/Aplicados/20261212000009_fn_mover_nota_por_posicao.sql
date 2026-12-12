-- ============================================================
-- fn_mover_nota: `p_nova_ordem` passa a ser a POSIÇÃO (índice 0..n) na
-- coluna de destino, não o valor gravado em `ordem`, e as colunas de
-- origem e destino são renumeradas sem buracos (0..n-1).
--
-- Antes: excluir uma nota (DELETE simples, sem renumerar) deixava buracos
-- em `ordem` (ex.: 0, 2, 3); o board manda o índice da nota-alvo, a RPC o
-- tratava como valor gravado e o arrasto não movia nada ou caía no lugar
-- errado. Renumerar aqui também conserta murais que já têm buracos.
-- A UNIQUE (coluna_id, ordem) é DEFERRABLE INITIALLY DEFERRED, então os
-- estados intermediários da renumeração não a violam.
-- Mesma assinatura, permissões e checagens de posse da versão anterior.
-- Idempotente.
-- ============================================================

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
    v_qtd        INTEGER;
    v_pos        INTEGER;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'ACESSO_NEGADO';
    END IF;

    SELECT coluna_id INTO v_coluna_old
      FROM arqvalor.murais_notas WHERE id = p_nota_id AND user_id = v_uid;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Nota não encontrada';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM arqvalor.murais_colunas WHERE id = p_coluna_id AND user_id = v_uid) THEN
        RAISE EXCEPTION 'Coluna destino não encontrada';
    END IF;

    -- Quantas notas o destino tem sem a que está sendo movida; a posição
    -- pedida é limitada a [0, v_qtd] (v_qtd = "no fim").
    SELECT count(*) INTO v_qtd
      FROM arqvalor.murais_notas
     WHERE coluna_id = p_coluna_id AND user_id = v_uid AND id <> p_nota_id;
    v_pos := LEAST(GREATEST(COALESCE(p_nova_ordem, 0), 0), v_qtd);

    -- Destino: renumera as demais em sequência, pulando a posição da movida.
    WITH outras AS (
        SELECT id, (row_number() OVER (ORDER BY ordem, criado_em, id) - 1)::INTEGER AS idx
          FROM arqvalor.murais_notas
         WHERE coluna_id = p_coluna_id AND user_id = v_uid AND id <> p_nota_id
    )
    UPDATE arqvalor.murais_notas n
       SET ordem = CASE WHEN o.idx >= v_pos THEN o.idx + 1 ELSE o.idx END
      FROM outras o
     WHERE n.id = o.id
       AND n.ordem <> CASE WHEN o.idx >= v_pos THEN o.idx + 1 ELSE o.idx END;

    UPDATE arqvalor.murais_notas
       SET coluna_id = p_coluna_id, ordem = v_pos, atualizado_em = now()
     WHERE id = p_nota_id AND user_id = v_uid;

    -- Origem (se for outra coluna): fecha o buraco renumerando em sequência.
    IF v_coluna_old <> p_coluna_id THEN
        WITH restantes AS (
            SELECT id, (row_number() OVER (ORDER BY ordem, criado_em, id) - 1)::INTEGER AS idx
              FROM arqvalor.murais_notas
             WHERE coluna_id = v_coluna_old AND user_id = v_uid
        )
        UPDATE arqvalor.murais_notas n
           SET ordem = r.idx
          FROM restantes r
         WHERE n.id = r.id AND n.ordem <> r.idx;
    END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION arqvalor.fn_mover_nota(UUID, UUID, INTEGER) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION arqvalor.fn_mover_nota(UUID, UUID, INTEGER) TO authenticated;
