-- Preço Teto (Bazin) das ações: dividendo anual médio por ação/unit dos
-- últimos 5 anos fechados. Preenchido no cadastro e pelo cron cvm-acoes-mensal.
ALTER TABLE arqvalor.inv_ativos ADD COLUMN IF NOT EXISTS acao_dpa_medio NUMERIC;
ALTER TABLE arqvalor.inv_ativos ADD COLUMN IF NOT EXISTS acao_dpa_anos SMALLINT;
