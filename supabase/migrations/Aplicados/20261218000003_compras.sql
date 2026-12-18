-- ============================================================
-- Assistente de compras (usuário final): endereços de entrega, pesquisas e resultados.
--  - enderecos_entrega: onde o usuário recebe (a IA só recebe CEP/cidade/UF, nunca rua/número).
--  - compras_pesquisas: o que ele quer comprar (a "entrevista" fica em `criterios`, JSONB).
--  - compras_resultados: ofertas achadas pela IA; `url_afiliado` só existe quando a loja é um
--    marketplace configurado em config_afiliados.
-- Módulo 100% pessoal: sem policy de agregado, sem resolverContexto. Fora da trilha de
-- auditoria (preferências/cache de pesquisa). Resultados NÃO entram no backup (preço envelhece).
-- Idempotente.
-- ============================================================

CREATE TABLE IF NOT EXISTS arqvalor.enderecos_entrega (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  apelido       TEXT        NOT NULL,
  cep           TEXT        NOT NULL,
  cidade        TEXT        NOT NULL,
  uf            TEXT        NOT NULL,
  logradouro    TEXT,
  numero        TEXT,
  complemento   TEXT,
  principal     BOOLEAN     NOT NULL DEFAULT false,
  criado_em     TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS arqvalor.compras_pesquisas (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  titulo       TEXT        NOT NULL,
  criterios    JSONB       NOT NULL DEFAULT '{}'::jsonb,
  endereco_id  UUID        REFERENCES arqvalor.enderecos_entrega(id) ON DELETE SET NULL,
  status       TEXT        NOT NULL DEFAULT 'PENDENTE',
  resumo       TEXT,
  erro         TEXT,
  executado_em TIMESTAMPTZ,
  criado_em    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS arqvalor.compras_resultados (
  id           UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID          NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pesquisa_id  UUID          NOT NULL REFERENCES arqvalor.compras_pesquisas(id) ON DELETE CASCADE,
  ordem        INTEGER       NOT NULL DEFAULT 0,
  titulo       TEXT          NOT NULL,
  loja         TEXT,
  marketplace  TEXT,
  url_original TEXT          NOT NULL,
  url_afiliado TEXT,
  preco        NUMERIC(12,2),
  frete        NUMERIC(12,2),
  prazo_dias   INTEGER,
  observacao   TEXT,
  criado_em    TIMESTAMPTZ   NOT NULL DEFAULT now()
);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_enderecos_entrega_campos') THEN
    ALTER TABLE arqvalor.enderecos_entrega ADD CONSTRAINT chk_enderecos_entrega_campos CHECK (
      btrim(apelido) <> '' AND char_length(apelido) <= 60
      AND cep ~ '^[0-9]{8}$'
      AND btrim(cidade) <> '' AND char_length(cidade) <= 80
      AND uf ~ '^[A-Z]{2}$'
      AND (logradouro  IS NULL OR char_length(logradouro)  <= 150)
      AND (numero      IS NULL OR char_length(numero)      <= 20)
      AND (complemento IS NULL OR char_length(complemento) <= 80));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_compras_pesquisas_campos') THEN
    ALTER TABLE arqvalor.compras_pesquisas ADD CONSTRAINT chk_compras_pesquisas_campos CHECK (
      btrim(titulo) <> '' AND char_length(titulo) <= 200
      AND status IN ('PENDENTE', 'EXECUTANDO', 'CONCLUIDA', 'ERRO')
      AND (resumo IS NULL OR char_length(resumo) <= 4000)
      AND (erro   IS NULL OR char_length(erro)   <= 1000));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_compras_resultados_campos') THEN
    ALTER TABLE arqvalor.compras_resultados ADD CONSTRAINT chk_compras_resultados_campos CHECK (
      btrim(titulo) <> '' AND char_length(titulo) <= 300
      AND url_original ~ '^https://' AND char_length(url_original) <= 2000
      AND (url_afiliado IS NULL OR (url_afiliado ~ '^https://' AND char_length(url_afiliado) <= 2000))
      AND (loja IS NULL OR char_length(loja) <= 100)
      AND (marketplace IS NULL OR marketplace ~ '^[a-z0-9_]{2,30}$')
      AND (preco IS NULL OR preco >= 0) AND (frete IS NULL OR frete >= 0)
      AND (prazo_dias IS NULL OR prazo_dias BETWEEN 0 AND 365)
      AND (observacao IS NULL OR char_length(observacao) <= 500));
  END IF;
END $$;

-- Um único endereço principal por usuário.
CREATE UNIQUE INDEX IF NOT EXISTS uq_enderecos_entrega_principal ON arqvalor.enderecos_entrega (user_id) WHERE principal;
CREATE INDEX IF NOT EXISTS idx_enderecos_entrega_user_id   ON arqvalor.enderecos_entrega (user_id);
CREATE INDEX IF NOT EXISTS idx_compras_pesquisas_user_id   ON arqvalor.compras_pesquisas (user_id, criado_em DESC);
CREATE INDEX IF NOT EXISTS idx_compras_pesquisas_endereco  ON arqvalor.compras_pesquisas (endereco_id);
CREATE INDEX IF NOT EXISTS idx_compras_resultados_pesquisa ON arqvalor.compras_resultados (pesquisa_id, ordem);
CREATE INDEX IF NOT EXISTS idx_compras_resultados_user_id  ON arqvalor.compras_resultados (user_id);

ALTER TABLE arqvalor.enderecos_entrega  ENABLE ROW LEVEL SECURITY;
ALTER TABLE arqvalor.compras_pesquisas  ENABLE ROW LEVEL SECURITY;
ALTER TABLE arqvalor.compras_resultados ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pol_enderecos_entrega_dono ON arqvalor.enderecos_entrega;
CREATE POLICY pol_enderecos_entrega_dono ON arqvalor.enderecos_entrega
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS pol_compras_pesquisas_dono ON arqvalor.compras_pesquisas;
CREATE POLICY pol_compras_pesquisas_dono ON arqvalor.compras_pesquisas
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS pol_compras_resultados_dono ON arqvalor.compras_resultados;
CREATE POLICY pol_compras_resultados_dono ON arqvalor.compras_resultados
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

REVOKE ALL ON arqvalor.enderecos_entrega, arqvalor.compras_pesquisas, arqvalor.compras_resultados FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON arqvalor.enderecos_entrega, arqvalor.compras_pesquisas, arqvalor.compras_resultados TO authenticated;

CREATE OR REPLACE FUNCTION arqvalor.fn_atualizar_endereco_entrega_ts()
RETURNS TRIGGER LANGUAGE plpgsql
SET search_path = arqvalor AS $$
BEGIN
  NEW.atualizado_em = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_atualizar_endereco_entrega ON arqvalor.enderecos_entrega;
CREATE TRIGGER trg_atualizar_endereco_entrega
  BEFORE UPDATE ON arqvalor.enderecos_entrega
  FOR EACH ROW EXECUTE FUNCTION arqvalor.fn_atualizar_endereco_entrega_ts();

-- ── Exclusão de conta / "Limpar dados" ────────────────────────
-- Base: 20261217000005 (versão mais recente) + compras/endereços.
CREATE OR REPLACE FUNCTION arqvalor._excluir_dados_usuario_interno(p_user_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = arqvalor, pg_catalog
AS $$
BEGIN
  ALTER TABLE arqvalor.categorias    DISABLE TRIGGER USER;
  ALTER TABLE arqvalor.transacoes    DISABLE TRIGGER USER;
  ALTER TABLE arqvalor.contas        DISABLE TRIGGER USER;
  ALTER TABLE arqvalor.inv_operacoes DISABLE TRIGGER USER;

  ALTER TABLE arqvalor.lembretes              DISABLE TRIGGER USER;
  ALTER TABLE arqvalor.filtros_salvos         DISABLE TRIGGER USER;
  ALTER TABLE arqvalor.assistente_lancamentos DISABLE TRIGGER USER;
  ALTER TABLE arqvalor.objetivos              DISABLE TRIGGER USER;
  ALTER TABLE arqvalor.inv_ativos             DISABLE TRIGGER USER;
  ALTER TABLE arqvalor.inv_alocacoes_tipo     DISABLE TRIGGER USER;
  ALTER TABLE arqvalor.inv_posicoes           DISABLE TRIGGER USER;
  ALTER TABLE arqvalor.inv_dividendos         DISABLE TRIGGER USER;
  ALTER TABLE arqvalor.inv_historico_mensal   DISABLE TRIGGER USER;
  ALTER TABLE arqvalor.inv_tipos_dividendo    DISABLE TRIGGER USER;
  ALTER TABLE arqvalor.inv_questionarios      DISABLE TRIGGER USER;
  ALTER TABLE arqvalor.inv_avaliacoes         DISABLE TRIGGER USER;
  ALTER TABLE arqvalor.inv_indicadores        DISABLE TRIGGER USER;
  ALTER TABLE arqvalor.fatura_import_sessao   DISABLE TRIGGER USER;
  ALTER TABLE arqvalor.fatura_import_item     DISABLE TRIGGER USER;
  ALTER TABLE arqvalor.murais_notas           DISABLE TRIGGER USER;
  ALTER TABLE arqvalor.murais_colunas         DISABLE TRIGGER USER;
  ALTER TABLE arqvalor.murais                 DISABLE TRIGGER USER;
  ALTER TABLE arqvalor.notas_rapidas          DISABLE TRIGGER USER;

  DELETE FROM arqvalor.trilha_auditoria WHERE user_id = p_user_id;

  -- Vínculos de agregado — como dono OU como agregado de outra conta.
  DELETE FROM arqvalor.agregados WHERE dono_id = p_user_id OR agregado_id = p_user_id;

  DELETE FROM arqvalor.fatura_import_item   WHERE user_id = p_user_id;
  DELETE FROM arqvalor.fatura_import_sessao WHERE user_id = p_user_id;

  DELETE FROM arqvalor.inv_indicadores      WHERE user_id = p_user_id;
  DELETE FROM arqvalor.inv_historico_mensal WHERE user_id = p_user_id;
  DELETE FROM arqvalor.inv_dividendos       WHERE user_id = p_user_id;
  DELETE FROM arqvalor.inv_operacoes        WHERE user_id = p_user_id;
  DELETE FROM arqvalor.inv_posicoes         WHERE user_id = p_user_id;
  DELETE FROM arqvalor.inv_alocacoes_tipo   WHERE user_id = p_user_id;
  DELETE FROM arqvalor.inv_avaliacoes       WHERE user_id = p_user_id;
  DELETE FROM arqvalor.inv_questionarios    WHERE user_id = p_user_id;
  DELETE FROM arqvalor.inv_proventos_fundo  WHERE user_id = p_user_id;
  DELETE FROM arqvalor.inv_tipos_dividendo  WHERE user_id = p_user_id;
  DELETE FROM arqvalor.inv_ativos           WHERE user_id = p_user_id;

  DELETE FROM arqvalor.objetivos_progresso
    WHERE objetivo_id IN (SELECT id FROM arqvalor.objetivos WHERE user_id = p_user_id);
  DELETE FROM arqvalor.objetivos            WHERE user_id = p_user_id;

  DELETE FROM arqvalor.lembretes              WHERE user_id = p_user_id;
  DELETE FROM arqvalor.filtros_salvos         WHERE user_id = p_user_id;
  DELETE FROM arqvalor.assistente_lancamentos WHERE user_id = p_user_id;

  DELETE FROM arqvalor.murais_notas   WHERE user_id = p_user_id;
  DELETE FROM arqvalor.murais_colunas WHERE user_id = p_user_id;
  DELETE FROM arqvalor.murais         WHERE user_id = p_user_id;

  DELETE FROM arqvalor.notas_rapidas  WHERE user_id = p_user_id;
  DELETE FROM arqvalor.feriados_locais WHERE user_id = p_user_id;
  DELETE FROM arqvalor.agenda_externas WHERE user_id = p_user_id;
  DELETE FROM arqvalor.compras_resultados WHERE user_id = p_user_id;
  DELETE FROM arqvalor.compras_pesquisas  WHERE user_id = p_user_id;
  DELETE FROM arqvalor.enderecos_entrega  WHERE user_id = p_user_id;

  DELETE FROM arqvalor.transacoes WHERE user_id = p_user_id;

  DELETE FROM arqvalor.categorias WHERE user_id = p_user_id AND id_pai IS NOT NULL;
  DELETE FROM arqvalor.categorias WHERE user_id = p_user_id AND id_pai IS NULL;

  DELETE FROM arqvalor.contas     WHERE user_id = p_user_id;

  DELETE FROM arqvalor.usuarios   WHERE id = p_user_id;

  ALTER TABLE arqvalor.categorias    ENABLE TRIGGER USER;
  ALTER TABLE arqvalor.transacoes    ENABLE TRIGGER USER;
  ALTER TABLE arqvalor.contas        ENABLE TRIGGER USER;
  ALTER TABLE arqvalor.inv_operacoes ENABLE TRIGGER USER;

  ALTER TABLE arqvalor.lembretes              ENABLE TRIGGER USER;
  ALTER TABLE arqvalor.filtros_salvos         ENABLE TRIGGER USER;
  ALTER TABLE arqvalor.assistente_lancamentos ENABLE TRIGGER USER;
  ALTER TABLE arqvalor.objetivos              ENABLE TRIGGER USER;
  ALTER TABLE arqvalor.inv_ativos             ENABLE TRIGGER USER;
  ALTER TABLE arqvalor.inv_alocacoes_tipo     ENABLE TRIGGER USER;
  ALTER TABLE arqvalor.inv_posicoes           ENABLE TRIGGER USER;
  ALTER TABLE arqvalor.inv_dividendos         ENABLE TRIGGER USER;
  ALTER TABLE arqvalor.inv_historico_mensal   ENABLE TRIGGER USER;
  ALTER TABLE arqvalor.inv_tipos_dividendo    ENABLE TRIGGER USER;
  ALTER TABLE arqvalor.inv_questionarios      ENABLE TRIGGER USER;
  ALTER TABLE arqvalor.inv_avaliacoes         ENABLE TRIGGER USER;
  ALTER TABLE arqvalor.inv_indicadores        ENABLE TRIGGER USER;
  ALTER TABLE arqvalor.fatura_import_sessao   ENABLE TRIGGER USER;
  ALTER TABLE arqvalor.fatura_import_item     ENABLE TRIGGER USER;
  ALTER TABLE arqvalor.murais_notas           ENABLE TRIGGER USER;
  ALTER TABLE arqvalor.murais_colunas         ENABLE TRIGGER USER;
  ALTER TABLE arqvalor.murais                 ENABLE TRIGGER USER;
  ALTER TABLE arqvalor.notas_rapidas          ENABLE TRIGGER USER;
END;
$$;

REVOKE ALL ON FUNCTION arqvalor._excluir_dados_usuario_interno(UUID) FROM PUBLIC, anon, authenticated, service_role;
