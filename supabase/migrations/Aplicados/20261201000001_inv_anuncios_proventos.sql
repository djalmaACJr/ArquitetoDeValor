-- ============================================================
-- Anúncios de proventos de AÇÕES lidos da CVM (dataset IPE: Fato Relevante,
-- Aviso aos Acionistas, Comunicado ao Mercado).
--
-- Motivação (dez/2026): a Petrobras anunciou remuneração extraordinária em
-- 23/11 (Data COM 07/12, pagamento 23/12), mas o cadastro de proventos da B3
-- (única fonte do cron `dividendos-br-diario`) levou 8+ dias para refletir —
-- sem projeção no extrato e sem aviso de Data COM nesse intervalo. O IPE da CVM
-- já traz o documento no dia; o job `anuncios-proventos-diario` lê o texto,
-- extrai valor/datas (anuncioProvento.ts) e:
--   • provisiona PROJECAO no extrato quando a extração é inequívoca (só CRIA —
--     nunca altera um provento que já exista; a B3 reconcilia depois);
--   • deixa os demais como aviso informativo com o link do documento.
--
-- Mesmo padrão de `inv_fatos_relevantes` (FIIs): dado PÚBLICO compartilhado,
-- sem user_id, fora de backup/limpeza por usuário; leitura a todos os
-- autenticados, escrita só via service_role (o cron usa dbAdmin()).
-- ============================================================

CREATE TABLE IF NOT EXISTS arqvalor.inv_anuncios_proventos (
    protocolo       TEXT        PRIMARY KEY,           -- Protocolo_Entrega do IPE (TEXTO, ex.: 009512IPE231120260140470306-42; estável)
    versao          INTEGER     NOT NULL DEFAULT 1,    -- Versao do documento (retificação sobe)
    cnpj            TEXT        NOT NULL,
    companhia       TEXT        NOT NULL,
    raizes          TEXT[]      NOT NULL DEFAULT '{}', -- raízes de ticker da companhia (PETR, ...) — chave do casamento com a carteira
    categoria       TEXT        NOT NULL,
    assunto         TEXT        NOT NULL,
    data_entrega    DATE        NOT NULL,
    url_documento   TEXT        NOT NULL,
    valor_por_acao  NUMERIC(20,8),                     -- NULL = não extraído com certeza
    data_com        DATE,
    data_pagamento  DATE,
    tipo            TEXT,                              -- 'Dividendos' | 'JSCP' (nomes de inv_tipos_dividendo)
    extraordinario  BOOLEAN     NOT NULL DEFAULT false,
    analisado       BOOLEAN     NOT NULL DEFAULT false, -- true = texto baixado e interpretado (mesmo sem achar nada)
    baixado_em      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inv_anuncios_proventos_entrega
    ON arqvalor.inv_anuncios_proventos (data_entrega DESC);
CREATE INDEX IF NOT EXISTS idx_inv_anuncios_proventos_raizes
    ON arqvalor.inv_anuncios_proventos USING GIN (raizes);

ALTER TABLE arqvalor.inv_anuncios_proventos ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'arqvalor' AND tablename = 'inv_anuncios_proventos'
          AND policyname = 'inv_anuncios_proventos_select'
    ) THEN
        CREATE POLICY inv_anuncios_proventos_select ON arqvalor.inv_anuncios_proventos
            FOR SELECT TO authenticated USING (true);
    END IF;
END $$;

GRANT SELECT                         ON arqvalor.inv_anuncios_proventos TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON arqvalor.inv_anuncios_proventos TO service_role;

-- "Visto" do aviso informativo, por usuário: array de protocolos (texto).
-- Mesma exceção de acesso direto a `usuarios` dos demais avisos de login.
ALTER TABLE arqvalor.usuarios
    ADD COLUMN IF NOT EXISTS anuncios_proventos_vistos JSONB NOT NULL DEFAULT '[]'::jsonb;

-- ── Agendamento (pg_cron + pg_net) ─────────────────────────────────────
-- Mesmo padrão de 20260827000003_inv_fatos_relevantes.sql.
--
-- Vault: o segredo `edge_url_anuncios_proventos_cron` (URL da Edge Function) é
-- criado AQUI, logo abaixo, de forma idempotente — sem passo manual. A URL não é
-- sensível (endpoint público, só alcançável com o `cron_secret` no header), mesmo
-- padrão de 20261006000008_fix_cron_cvm_acoes_secret_ausente.sql. O `cron_secret`
-- já existe (usado pelos outros jobs). Sem a URL o job falharia ANTES de chegar na
-- Edge Function — quem pega isso é `fn_verificar_saude_cron()` (/admin/crons).
--
-- Horário: 11:20 UTC = 08:20 BRT. O dataset IPE da CVM é regerado de manhã
-- (~07:00), então roda depois disso.

-- Segredo da URL no Vault. `vault.create_secret` não tem IF NOT EXISTS nativo →
-- checa antes. Em bloco próprio e tolerante: se o Vault não estiver pronto neste
-- ambiente, avisa e segue (o agendamento abaixo também não derruba a migration).
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'edge_url_anuncios_proventos_cron') THEN
        PERFORM vault.create_secret(
            'https://ftpelncgrakpphytfrfo.supabase.co/functions/v1/investimentos/anuncios-proventos-cron',
            'edge_url_anuncios_proventos_cron',
            'URL da Edge Function do cron diário de anúncios de proventos (CVM/IPE) — usada por net.http_post em anuncios-proventos-diario.'
        );
        RAISE NOTICE 'Secret edge_url_anuncios_proventos_cron criado no Vault.';
    ELSE
        RAISE NOTICE 'Secret edge_url_anuncios_proventos_cron já existia — nada a fazer.';
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Vault indisponível — crie manualmente o secret edge_url_anuncios_proventos_cron (%).', SQLERRM;
END $$;

DO $$
BEGIN
    BEGIN
        CREATE EXTENSION IF NOT EXISTS pg_cron;
        CREATE EXTENSION IF NOT EXISTS pg_net;
    EXCEPTION WHEN OTHERS THEN
        RAISE NOTICE 'pg_cron/pg_net: habilite pelas Extensions do Dashboard (%).', SQLERRM;
    END;

    IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        RAISE NOTICE 'pg_cron ausente — agendamento NÃO criado. Reexecute após habilitar.';
        RETURN;
    END IF;

    PERFORM cron.unschedule('anuncios-proventos-diario')
    WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'anuncios-proventos-diario');

    PERFORM cron.schedule(
        'anuncios-proventos-diario',
        '20 11 * * *',
        $cron$
        SELECT net.http_post(
            url     := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'edge_url_anuncios_proventos_cron'),
            headers := jsonb_build_object(
                'Content-Type',  'application/json',
                'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')
            ),
            body    := '{}'::jsonb,
            -- Baixa o ZIP do IPE (~2 MB) + até 15 PDFs: timeout amplo.
            timeout_milliseconds := 120000
        );
        $cron$
    );
    RAISE NOTICE 'Agendamento "anuncios-proventos-diario" criado (11:20 UTC = 08:20 BRT, diário).';
END $$;
