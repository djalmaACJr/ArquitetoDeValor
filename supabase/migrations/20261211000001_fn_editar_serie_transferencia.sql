-- ============================================================
-- Edição de série de transferências: além de atualizar os pares, mudar a
-- quantidade de parcelas (excluir excedentes / criar novas). Tudo numa única
-- transação, para nunca sobrar meio par nem série pela metade.
-- SECURITY INVOKER: a RLS do chamador vale (dono ou agregado com escrita).
-- Reaproveita as RPCs de par, que já abortam se alguma perna ficar de fora.
-- Idempotente: CREATE OR REPLACE.
-- ============================================================

CREATE OR REPLACE FUNCTION arqvalor.fn_editar_serie_transferencia(
  p_id_recorrencia uuid,
  p_total          integer,  -- NULL = não muda a quantidade
  p_updates        jsonb,    -- [{id, campos}] das pernas que permanecem
  p_novas          jsonb     -- linhas das parcelas novas (formato de fn_criar_transferencia)
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = arqvalor, pg_catalog
AS $$
DECLARE
  v_ids uuid[];
BEGIN
  IF jsonb_array_length(p_updates) > 0 THEN
    PERFORM arqvalor.fn_atualizar_transacoes_transferencia(p_updates);
  END IF;

  IF p_total IS NULL THEN RETURN; END IF;

  SELECT array_agg(id) INTO v_ids FROM arqvalor.transacoes
   WHERE id_recorrencia = p_id_recorrencia AND nr_parcela > p_total;
  IF v_ids IS NOT NULL THEN
    PERFORM arqvalor.fn_excluir_transferencias(v_ids);
  END IF;

  IF jsonb_array_length(p_novas) > 0 THEN
    PERFORM arqvalor.fn_criar_transferencia(p_novas);
  END IF;

  -- Série só pode ser renumerada se o chamador enxerga os dois lados de tudo.
  IF EXISTS (
    SELECT 1 FROM arqvalor.transacoes
     WHERE id_recorrencia = p_id_recorrencia
     GROUP BY id_par_transferencia HAVING count(*) <> 2
  ) THEN
    RAISE EXCEPTION 'SERIE_INCOMPLETA: há parcelas desta série fora do seu escopo — alteração bloqueada para não quebrar os pares.';
  END IF;

  UPDATE arqvalor.transacoes SET total_parcelas = p_total
   WHERE id_recorrencia = p_id_recorrencia;
END;
$$;

REVOKE ALL ON FUNCTION arqvalor.fn_editar_serie_transferencia(uuid, integer, jsonb, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION arqvalor.fn_editar_serie_transferencia(uuid, integer, jsonb, jsonb) TO authenticated, service_role;
