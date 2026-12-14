// Regras dos avisos de notificação. Puro e sem imports: usado pelo cron
// (Web Push, navegador) e pelo app Android (notificações locais).
export interface ContaAviso { id: string; nome: string; tipo: string; dia_pagamento?: number | null; saldo: number }
export interface DespesaAviso {
  data: string; descricao: string; valor: number; conta_id: string; tipo: string; status: string
  id_par_transferencia?: string | null
}
export interface DataComAviso { ticker: string; data_com: string }
export interface ProventoAviso { ticker: string; data_pagamento: string; valor: number }
export const TIPOS_AVISO = ["contas", "fatura", "datacom", "proventos"] as const
export type TipoAviso = typeof TIPOS_AVISO[number]
export interface Aviso { tipo: TipoAviso; data: string; chave: string; titulo: string; corpo: string; url: string }

const brl = (v: number) =>
  "R$ " + v.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".")

function somarDias(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

const lista = (itens: string[]) =>
  itens.length <= 3 ? itens.join(", ") : `${itens.slice(0, 3).join(", ")} e mais ${itens.length - 3}`

/** Avisos de `de` até `de + dias - 1`, cada um com o dia em que deve aparecer. */
export function montarAvisos(
  dados: { contas: ContaAviso[]; despesas: DespesaAviso[]; datasCom: DataComAviso[]; proventos?: ProventoAviso[] },
  de: string, dias = 1,
): Aviso[] {
  const cartoes = new Set(dados.contas.filter((c) => c.tipo === "CARTAO").map((c) => c.id))
  const avisos: Aviso[] = []

  for (let i = 0; i < dias; i++) {
    const data = somarDias(de, i)

    // Compra no cartão não é conta a pagar: quem vence é a fatura.
    const vencendo = dados.despesas.filter((d) =>
      d.data === data && d.tipo === "DESPESA" && d.status !== "PAGO"
      && !d.id_par_transferencia && !cartoes.has(d.conta_id))
    if (vencendo.length > 0) {
      const total = vencendo.reduce((s, d) => s + Number(d.valor), 0)
      avisos.push({
        tipo: "contas", data, chave: `contas-${data}`, url: "/lancamentos",
        titulo: vencendo.length === 1 ? "1 conta vence hoje" : `${vencendo.length} contas vencem hoje`,
        corpo: `${lista(vencendo.map((d) => d.descricao))} (${brl(total)})`,
      })
    }

    const dia = Number(data.slice(8))
    const ultimoDia = new Date(Date.UTC(Number(data.slice(0, 4)), Number(data.slice(5, 7)), 0)).getUTCDate()
    for (const c of dados.contas) {
      if (c.tipo !== "CARTAO" || !c.dia_pagamento || c.saldo >= 0) continue
      // Dia 31 num mês curto vence no último dia.
      if (Math.min(c.dia_pagamento, ultimoDia) !== dia) continue
      avisos.push({
        tipo: "fatura", data, chave: `fatura-${c.id}-${data}`, url: "/lancamentos",
        titulo: `Fatura ${c.nome} vence hoje`,
        corpo: "Confira no extrato o valor a pagar.",
      })
    }

    const tickers = [...new Set(dados.datasCom.filter((d) => d.data_com === data).map((d) => d.ticker))]
    if (tickers.length > 0) {
      avisos.push({
        tipo: "datacom", data, chave: `datacom-${data}`, url: "/investimentos/dividendos",
        titulo: "Data COM hoje",
        corpo: `Último dia com direito ao provento: ${lista(tickers)}`,
      })
    }

    const aReceber = (dados.proventos ?? []).filter((p) => p.data_pagamento === data)
    if (aReceber.length > 0) {
      const ativos = [...new Set(aReceber.map((p) => p.ticker))]
      const total = aReceber.reduce((s, p) => s + Number(p.valor), 0)
      avisos.push({
        tipo: "proventos", data, chave: `proventos-${data}`, url: "/investimentos/dividendos",
        titulo: "Proventos previstos para hoje",
        corpo: `${lista(ativos)} (${brl(total)})`,
      })
    }
  }
  return avisos
}
