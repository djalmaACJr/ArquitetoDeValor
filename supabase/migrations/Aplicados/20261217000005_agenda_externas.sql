-- ============================================================
-- Agenda: agendas externas (Google Agenda / Outlook / Hotmail) em leitura.
-- O usuário cola o endereço ICS da agenda dele ("endereço secreto no formato
-- iCal" do Google; link ICS publicado do Outlook). A Edge Function busca o
-- arquivo no servidor (o navegador não alcança por CORS) e a Agenda mostra os
-- eventos só para leitura. A `url` é uma credencial: quem a tem lê a agenda.
-- Módulo 100% pessoal: sem policy de agregado, sem resolverContexto.
-- Fora da trilha de auditoria (cadastro/preferência). Idempotente.
-- ============================================================

CREATE TABLE IF NOT EXISTS arqvalor.agenda_externas (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome          TEXT        NOT NULL,
  url           TEXT        NOT NULL,
  cor           TEXT        NOT NULL DEFAULT '#4285f4',
  ativo         BOOLEAN     NOT NULL DEFAULT true,
  criado_em     TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_agenda_externas_nome') THEN
    ALTER TABLE arqvalor.agenda_externas ADD CONSTRAINT chk_agenda_externas_nome
      CHECK (btrim(nome) <> '' AND char_length(nome) <= 80);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_agenda_externas_url') THEN
    ALTER TABLE arqvalor.agenda_externas ADD CONSTRAINT chk_agenda_externas_url
      CHECK (url ~ '^https://' AND char_length(url) <= 2000);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_agenda_externas_cor') THEN
    ALTER TABLE arqvalor.agenda_externas ADD CONSTRAINT chk_agenda_externas_cor
      CHECK (cor ~ '^#[0-9A-Fa-f]{6}$');
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_agenda_externas_user_id ON arqvalor.agenda_externas(user_id);

ALTER TABLE arqvalor.agenda_externas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pol_agenda_externas_dono ON arqvalor.agenda_externas;
CREATE POLICY pol_agenda_externas_dono ON arqvalor.agenda_externas
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON arqvalor.agenda_externas TO authenticated;

CREATE OR REPLACE FUNCTION arqvalor.fn_atualizar_agenda_externa_ts()
RETURNS TRIGGER LANGUAGE plpgsql
SET search_path = arqvalor AS $$
BEGIN
  NEW.atualizado_em = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_atualizar_agenda_externa ON arqvalor.agenda_externas;
CREATE TRIGGER trg_atualizar_agenda_externa
  BEFORE UPDATE ON arqvalor.agenda_externas
  FOR EACH ROW EXECUTE FUNCTION arqvalor.fn_atualizar_agenda_externa_ts();

-- ── Exclusão de conta / "Limpar dados" ────────────────────────
-- Base: 20261217000004 (versão mais recente) + DELETE de agenda_externas.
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
