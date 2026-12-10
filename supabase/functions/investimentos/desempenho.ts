// Desempenho mensal de um ativo — cálculo PURO (sem rede, sem banco).
//
// ganho = valor atual − valor anterior − fluxo (dinheiro que entrou/saiu).
// O fluxo é o valor REALMENTE pago/recebido nas operações do período. Antes
// era Δquantidade × preço médio, que inventava perda em quem comprava abaixo
// do preço médio (e ganho em quem comprava acima).

export interface MesAnterior { valor_mercado: number; quantidade: number }
export interface OperacaoFluxo { tipo_operacao: string; quantidade: number; valor: number } // valor em BRL

const EPS = 1e-6;

// null = as operações não explicam a mudança de quantidade (histórico
// importado/lançado à mão) → o chamador cai na estimativa pelo preço médio.
export function fluxoDasOperacoes(ops: OperacaoFluxo[], deltaQuantidade: number): number | null {
  let fluxo = 0, qtd = 0;
  for (const o of ops) {
    const q = Number(o.quantidade) || 0, v = Number(o.valor) || 0;
    if (o.tipo_operacao === "COMPRA" || o.tipo_operacao === "APORTE") { qtd += q; fluxo += v; }
    else if (o.tipo_operacao === "VENDA" || o.tipo_operacao === "RESGATE") { qtd -= q; fluxo -= v; }
    else if (o.tipo_operacao === "RENDIMENTO") qtd += q; // tokens a custo zero: é ganho
  }
  return Math.abs(qtd - deltaQuantidade) <= Math.max(EPS, Math.abs(deltaQuantidade) * 1e-6) ? fluxo : null;
}

export function calcularDesempenho(
  valorMercado: number, quantidade: number, precoMedio: number, prev: MesAnterior | null,
  fluxoReal: number | null = null,
): { variacao_percentual: number; rentabilidade_mes: number } {
  if (!prev || prev.valor_mercado <= 0) return { variacao_percentual: 0, rentabilidade_mes: 0 };
  const fluxo = fluxoReal ?? (quantidade - prev.quantidade) * precoMedio;
  const ganho = valorMercado - prev.valor_mercado - fluxo;
  // Base inclui o dinheiro novo: um aporte grande sobre posição pequena não
  // pode transformar poucos reais de ganho em dezenas de por cento.
  const base = Number(prev.valor_mercado) + Math.max(fluxo, 0);
  return {
    variacao_percentual: Number(((ganho / base) * 100).toFixed(4)),
    rentabilidade_mes: Number(ganho.toFixed(2)),
  };
}

// Rentabilidade acumulada COM proventos: compõe mês a mês
// (ganho de preço + proventos do mês) ÷ base do mês.
export function rentabilidadeComProventos(
  meses: { mes_ano: string; rentabilidade_mes: number; variacao_percentual: number; valor_mercado?: number }[],
  proventosPorMes: Map<string, number>,
): number | null {
  const porMes = new Map<string, { ganho: number; base: number }>();
  for (const m of meses) {
    const ganho = Number(m.rentabilidade_mes) || 0, pct = Number(m.variacao_percentual) || 0;
    if (pct === 0) {
      // Preço não variou — ou, o caso comum, é o 1º mês de posse do par
      // (sem "mês anterior" pra comparar, calcularDesempenho força pct=0
      // nesse caso). Sem pct não dá pra reconstruir a base por ganho/pct
      // (divisão por zero), mas um provento pago nesse mês (ex.: FII que já
      // paga no mês da compra) não pode ser simplesmente descartado — usa o
      // valor de mercado do próprio mês como base aproximada só pra não
      // jogar fora o provento da composição.
      const dividendoMes = proventosPorMes.get(m.mes_ano) ?? 0;
      if (dividendoMes > 0 && (m.valor_mercado ?? 0) > 0) {
        const a = porMes.get(m.mes_ano) ?? { ganho: 0, base: 0 };
        a.base += Number(m.valor_mercado);
        porMes.set(m.mes_ano, a);
      }
      continue;
    }
    const a = porMes.get(m.mes_ano) ?? { ganho: 0, base: 0 };
    a.ganho += ganho; a.base += ganho / (pct / 100);
    porMes.set(m.mes_ano, a);
  }
  let fator = 1, usados = 0;
  for (const [mes, { ganho, base }] of porMes) {
    if (!(base > 0)) continue;
    fator *= 1 + (ganho + (proventosPorMes.get(mes) ?? 0)) / base;
    usados++;
  }
  return usados ? Number(((fator - 1) * 100).toFixed(2)) : null;
}
