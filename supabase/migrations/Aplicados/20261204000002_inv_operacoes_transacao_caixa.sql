-- Liquidação de ativo: o dinheiro recebido vira um lançamento no extrato,
-- ligado à perna de VENDA para ser removido junto com a transferência.
ALTER TABLE arqvalor.inv_operacoes
    ADD COLUMN IF NOT EXISTS transacao_caixa_id UUID
    REFERENCES arqvalor.transacoes(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_inv_operacoes_transacao_caixa
    ON arqvalor.inv_operacoes (transacao_caixa_id) WHERE transacao_caixa_id IS NOT NULL;
