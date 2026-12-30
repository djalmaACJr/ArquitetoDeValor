-- ============================================================
-- Transações — mudança da quantidade de parcelas de uma série, atômica
--
-- `transacoes/index.ts` excluía/criava parcelas, depois corrigia
-- total_parcelas e só então gravava os demais campos, em chamadas separadas:
-- uma falha no meio deixava a série inconsistente. Aqui é tudo ou nada.
-- Mesmo desenho de fn_editar_serie_transferencia (20261211000001).
--
-- SECURITY INVOKER: a RLS do chamador continua valendo.
-- Idempotente: CREATE OR REPLACE.
-- ============================================================

CREATE OR REPLACE FUNCTION arqvalor.fn_editar_serie_transacoes(
  p_id_recorrencia uuid,
  p_total          integer,  -- nova quantidade de parcelas
  p_updates        jsonb,    -- [{id, campos}] das parcelas que permanecem no escopo
  p_novas          jsonb     -- linhas das parcelas novas
)
RETURNS uuid[]               -- ids das parcelas criadas
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = arqvalor, pg_catalog
AS $$
DECLARE
  v_ids   uuid[];
  v_novas uuid[] := '{}';
  v_count integer;
BEGIN
  IF p_total IS NULL OR p_total < 1 THEN
    RAISE EXCEPTION 'TOTAL_INVALIDO: informe a nova quantidade de parcelas.';
  END IF;

  -- A quantidade de uma transferência só muda pelo par (fn_editar_serie_transferencia).
  IF EXISTS (
    SELECT 1 FROM arqvalor.transacoes
     WHERE id_recorrencia = p_id_recorrencia AND id_par_transferencia IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'SERIE_DE_TRANSFERENCIA: use a edição de transferências.';
  END IF;

  -- Redução: exclui as excedentes e os proventos espelhados.
  SELECT array_agg(id) INTO v_ids FROM arqvalor.transacoes
   WHERE id_recorrencia = p_id_recorrencia AND nr_parcela > p_total;
  IF v_ids IS NOT NULL THEN
    v_count := arqvalor.fn_excluir_transacoes_e_dividendos(v_ids);
    IF v_count <> cardinality(v_ids) THEN
      RAISE EXCEPTION 'SERIE_INCOMPLETA: há parcelas desta série que você não pode excluir.';
    END IF;
  END IF;

  IF jsonb_array_length(p_updates) > 0 THEN
    SELECT count(*) INTO v_count FROM arqvalor.fn_atualizar_transacoes_lote(p_updates);
    IF v_count <> jsonb_array_length(p_updates) THEN
      RAISE EXCEPTION 'SERIE_INCOMPLETA: há parcelas desta série que você não pode alterar.';
    END IF;
  END IF;

  -- INSERT genérico de linhas de transacoes (id_par_transferencia ausente = NULL).
  IF jsonb_array_length(p_novas) > 0 THEN
    SELECT array_agg(id) INTO v_novas FROM arqvalor.fn_criar_transferencia(p_novas);
  END IF;

  UPDATE arqvalor.transacoes SET total_parcelas = p_total
   WHERE id_recorrencia = p_id_recorrencia;

  RETURN v_novas;
END;
$$;

REVOKE ALL ON FUNCTION arqvalor.fn_editar_serie_transacoes(uuid, integer, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION arqvalor.fn_editar_serie_transacoes(uuid, integer, jsonb, jsonb) TO authenticated, service_role;
