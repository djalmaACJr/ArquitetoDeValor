-- Nota de corte da regra "Comprar?" (Configurações de Investimentos).
-- Comprar = nota do ativo ACIMA deste valor e peso abaixo do ideal.
-- NULL = padrão do app (5,5). Lida/escrita direto em usuarios, como
-- inv_pesos_criterio.
ALTER TABLE arqvalor.usuarios
    ADD COLUMN IF NOT EXISTS inv_nota_corte_compra NUMERIC(4,2)
    CHECK (inv_nota_corte_compra BETWEEN 0 AND 10);
