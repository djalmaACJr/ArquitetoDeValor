-- ============================================================
-- Ajustes das correções de 20261213000001 (revisão de código). Idempotente.
-- ============================================================

-- 1. Ninguém vincula um provento/operação a um lançamento que não enxerga:
--    sem isso o agregado só de Investimentos forjava o vínculo e passava a
--    alcançar um lançamento comum do extrato. SECURITY INVOKER de propósito
--    (o EXISTS roda sob a RLS de quem escreve).
CREATE OR REPLACE FUNCTION arqvalor.fn_validar_vinculo_lancamento()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_novo uuid := (to_jsonb(NEW) ->> TG_ARGV[0])::uuid;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') OR v_novo IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF v_novo IS NOT DISTINCT FROM (to_jsonb(OLD) ->> TG_ARGV[0])::uuid THEN RETURN NEW; END IF;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM arqvalor.transacoes t WHERE t.id = v_novo AND t.user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'ACESSO_NEGADO: lançamento não encontrado';
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_inv_dividendos_vinculo ON arqvalor.inv_dividendos;
CREATE TRIGGER trg_inv_dividendos_vinculo
  BEFORE INSERT OR UPDATE ON arqvalor.inv_dividendos
  FOR EACH ROW EXECUTE FUNCTION arqvalor.fn_validar_vinculo_lancamento('transacao_extrato_id');

DROP TRIGGER IF EXISTS trg_inv_operacoes_vinculo ON arqvalor.inv_operacoes;
CREATE TRIGGER trg_inv_operacoes_vinculo
  BEFORE INSERT OR UPDATE ON arqvalor.inv_operacoes
  FOR EACH ROW EXECUTE FUNCTION arqvalor.fn_validar_vinculo_lancamento('transacao_caixa_id');

-- 2. O vínculo só vale se for do MESMO dono do lançamento.
CREATE OR REPLACE FUNCTION arqvalor.fn_transacao_de_investimento(p_id uuid, p_dono uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT (p_dono = auth.uid() OR EXISTS (
            SELECT 1 FROM arqvalor.agregados ag
            WHERE ag.agregado_id = auth.uid() AND ag.dono_id = p_dono AND ag.status = 'ACEITO'))
     AND (EXISTS (SELECT 1 FROM arqvalor.inv_dividendos d
                  WHERE d.transacao_extrato_id = p_id AND d.user_id = p_dono)
       OR EXISTS (SELECT 1 FROM arqvalor.inv_operacoes o
                  WHERE o.transacao_caixa_id = p_id AND o.user_id = p_dono));
$$;
REVOKE ALL ON FUNCTION arqvalor.fn_transacao_de_investimento(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION arqvalor.fn_transacao_de_investimento(uuid, uuid) TO authenticated, service_role;

DO $$
DECLARE
  guard constant text :=
    'user_id IN (SELECT ag.dono_id FROM arqvalor.agregados ag '
    'WHERE ag.agregado_id = (SELECT auth.uid()) AND ag.status = ''ACEITO'')';
  regra text;
BEGIN
  regra := format(
    '(%s) AND (arqvalor.fn_agregado_tem_acesso(user_id, ''EXTRATO'', conta_id, %%1$s) OR '
    '((criado_por = (SELECT auth.uid()) OR arqvalor.fn_transacao_de_investimento(id, user_id)) '
    'AND arqvalor.fn_agregado_tem_acesso(user_id, ''INVESTIMENTOS'', conta_id, %%1$s)))', guard);
  EXECUTE format('ALTER POLICY pol_transacoes_agregado_select ON arqvalor.transacoes USING (%s)',
                 format(regra, 'false'));
  EXECUTE format('ALTER POLICY pol_transacoes_agregado_update ON arqvalor.transacoes USING (%1$s) WITH CHECK (%1$s)',
                 format(regra, 'true'));
  EXECUTE format('ALTER POLICY pol_transacoes_agregado_delete ON arqvalor.transacoes USING (%s)',
                 format(regra, 'true'));
END $$;

DROP FUNCTION IF EXISTS arqvalor.fn_transacao_de_investimento(uuid);

-- 3. O progresso da meta é do DONO: não pode depender do que quem salva
--    enxerga no extrato. Todas as consultas da função filtram por NEW.user_id,
--    e a RLS de objetivos (WITH CHECK) continua decidindo quem grava.
ALTER FUNCTION arqvalor.fn_atualizar_progresso_objetivo() SECURITY DEFINER;
REVOKE ALL ON FUNCTION arqvalor.fn_atualizar_progresso_objetivo() FROM PUBLIC, anon, authenticated;
