-- ============================================================
-- Correções da revisão de segurança (dez/2026). Idempotente.
-- ============================================================

-- 1. Views sem security_invoker (ignoravam a RLS; nenhum código as usa).
DROP VIEW IF EXISTS arqvalor.vw_resumo_mensal;
DROP VIEW IF EXISTS arqvalor.vw_despesas_por_categoria;

-- 2. usuarios: o cliente não muda admin, email nem id (virar admin / roubar
--    convite). Preferências continuam livres. SECURITY INVOKER de propósito:
--    current_user é quem escreve (os triggers de sync do auth não passam aqui
--    como authenticated).
CREATE OR REPLACE FUNCTION arqvalor.fn_proteger_usuarios()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.admin OR lower(NEW.email) IS DISTINCT FROM lower(auth.jwt() ->> 'email') THEN
      RAISE EXCEPTION 'ACESSO_NEGADO: admin/email não podem ser definidos pelo cliente';
    END IF;
  ELSIF NEW.admin IS DISTINCT FROM OLD.admin
     OR NEW.email IS DISTINCT FROM OLD.email
     OR NEW.id    IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'ACESSO_NEGADO: admin, email e id não podem ser alterados pelo cliente';
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_usuarios_proteger ON arqvalor.usuarios;
CREATE TRIGGER trg_usuarios_proteger
  BEFORE INSERT OR UPDATE ON arqvalor.usuarios
  FOR EACH ROW EXECUTE FUNCTION arqvalor.fn_proteger_usuarios();

-- 3. user_id imutável pelo cliente nas tabelas com acesso de agregado
--    (policies permissivas se somam no WITH CHECK: dava pra "tomar" a linha).
CREATE OR REPLACE FUNCTION arqvalor.fn_bloquear_troca_user_id()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') AND NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'ACESSO_NEGADO: o dono do registro não pode ser alterado';
  END IF;
  RETURN NEW;
END; $$;

DO $$
DECLARE t text;
BEGIN
  FOR t IN
    SELECT DISTINCT p.tablename::text
    FROM pg_policies p
    JOIN information_schema.columns c
      ON c.table_schema = p.schemaname AND c.table_name = p.tablename AND c.column_name = 'user_id'
    WHERE p.schemaname = 'arqvalor' AND p.policyname LIKE '%agregado%'
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_user_id_imutavel ON arqvalor.%I', t);
    EXECUTE format('CREATE TRIGGER trg_user_id_imutavel BEFORE UPDATE ON arqvalor.%I '
                   'FOR EACH ROW EXECUTE FUNCTION arqvalor.fn_bloquear_troca_user_id()', t);
  END LOOP;
END $$;

-- 4. Agregado só de INVESTIMENTOS alcança apenas os lançamentos ligados a
--    investimentos (ou que ele mesmo criou — o espelho nasce antes do vínculo),
--    não o extrato inteiro da conta.
CREATE INDEX IF NOT EXISTS idx_inv_dividendos_transacao_extrato
  ON arqvalor.inv_dividendos (transacao_extrato_id) WHERE transacao_extrato_id IS NOT NULL;

CREATE OR REPLACE FUNCTION arqvalor.fn_transacao_de_investimento(p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH donos AS (
    SELECT auth.uid() AS id
    UNION SELECT ag.dono_id FROM arqvalor.agregados ag
    WHERE ag.agregado_id = auth.uid() AND ag.status = 'ACEITO'
  )
  SELECT EXISTS (SELECT 1 FROM arqvalor.inv_dividendos d
                 WHERE d.transacao_extrato_id = p_id AND d.user_id IN (SELECT id FROM donos))
      OR EXISTS (SELECT 1 FROM arqvalor.inv_operacoes o
                 WHERE o.transacao_caixa_id = p_id AND o.user_id IN (SELECT id FROM donos));
$$;
REVOKE ALL ON FUNCTION arqvalor.fn_transacao_de_investimento(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION arqvalor.fn_transacao_de_investimento(uuid) TO authenticated, service_role;

DO $$
DECLARE
  guard constant text :=
    'user_id IN (SELECT ag.dono_id FROM arqvalor.agregados ag '
    'WHERE ag.agregado_id = (SELECT auth.uid()) AND ag.status = ''ACEITO'')';
  regra text;
BEGIN
  regra := format(
    '(%s) AND (arqvalor.fn_agregado_tem_acesso(user_id, ''EXTRATO'', conta_id, %%1$s) OR '
    '((criado_por = (SELECT auth.uid()) OR arqvalor.fn_transacao_de_investimento(id)) '
    'AND arqvalor.fn_agregado_tem_acesso(user_id, ''INVESTIMENTOS'', conta_id, %%1$s)))', guard);
  EXECUTE format('ALTER POLICY pol_transacoes_agregado_select ON arqvalor.transacoes USING (%s)',
                 format(regra, 'false'));
  EXECUTE format('ALTER POLICY pol_transacoes_agregado_update ON arqvalor.transacoes USING (%1$s) WITH CHECK (%1$s)',
                 format(regra, 'true'));
  EXECUTE format('ALTER POLICY pol_transacoes_agregado_delete ON arqvalor.transacoes USING (%s)',
                 format(regra, 'true'));
END $$;

-- 5. Agregado só exclui um ativo se TODAS as contas com dados dele estiverem
--    liberadas com escrita (o CASCADE apaga sem olhar RLS).
CREATE OR REPLACE FUNCTION arqvalor.fn_agregado_ativo_todo_liberado(p_ativo uuid, p_dono uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM (
      SELECT conta_id FROM arqvalor.inv_posicoes WHERE ativo_id = p_ativo
      UNION SELECT o.conta_id FROM arqvalor.inv_operacoes o
            JOIN arqvalor.inv_posicoes p ON p.id = o.posicao_id WHERE p.ativo_id = p_ativo
      UNION SELECT conta_id FROM arqvalor.inv_dividendos WHERE ativo_id = p_ativo
      UNION SELECT conta_id FROM arqvalor.inv_historico_mensal WHERE ativo_id = p_ativo
    ) s
    WHERE NOT COALESCE(arqvalor.fn_agregado_tem_acesso(p_dono, 'INVESTIMENTOS', s.conta_id, true), false)
  );
$$;
REVOKE ALL ON FUNCTION arqvalor.fn_agregado_ativo_todo_liberado(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION arqvalor.fn_agregado_ativo_todo_liberado(uuid, uuid) TO authenticated, service_role;

ALTER POLICY pol_inv_ativos_agregado_delete ON arqvalor.inv_ativos
  USING (arqvalor.fn_agregado_pode_ver_ativo(id, user_id, true)
         AND arqvalor.fn_agregado_ativo_todo_liberado(id, user_id));

-- 6. Registros CVM compartilhados carregavam o nome que um usuário deu ao ativo.
UPDATE arqvalor.inv_documentos_resultado
   SET texto = replace(texto, 'Empresa: ' || emissor_nome || ' (', 'Empresa: ' || ticker_ref || ' ('),
       emissor_nome = ticker_ref
 WHERE fonte = 'CVM' AND emissor_nome IS DISTINCT FROM ticker_ref;
