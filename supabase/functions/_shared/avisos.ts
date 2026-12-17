// Regras dos avisos de notificação. Puro e sem imports: usado pelo cron
// (Web Push, navegador) e pelo app Android (notificações locais).
export interface ContaAviso { id: string; nome: string; tipo: string; dia_pagamento?: number | null; saldo: number }
export interface DespesaAviso {
  data: string; descricao: string; valor: number; conta_id: string; tipo: string; status: string
  id_par_transferencia?: string | null
}
export interface DataComAviso { ticker: string; data_com: string }
export interface ProventoAviso { ticker: string; data_pagamento: string; valor: number }
export interface LembreteAviso {
  data: string; data_fim?: string | null; descricao: string; hora_inicio?: string | null
  status?: string | null; repete?: "DIARIA" | "SEMANAL" | "MENSAL" | "ANUAL" | null; repete_ate?: string | null
}
export const TIPOS_AVISO = ["contas", "fatura", "datacom", "proventos", "lembretes"] as const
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

const MS_DIA = 86_400_000
const utc = (s: string) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d) }
const diffDias = (a: string, b: string) => Math.round((utc(b) - utc(a)) / MS_DIA)

/** Início da k-ésima ocorrência (k = 0 é a data original); dia que não existe no mês cai no último dia. */
function inicioOcorrencia(data: string, repete: NonNullable<LembreteAviso["repete"]>, k: number): string {
  if (repete === "DIARIA") return somarDias(data, k)
  if (repete === "SEMANAL") return somarDias(data, 7 * k)
  const [y, m, d] = data.split("-").map(Number)
  const total = repete === "MENSAL" ? (m - 1) + k : m - 1
  const ano = repete === "MENSAL" ? y + Math.floor(total / 12) : y + k
  const mes = repete === "MENSAL" ? total % 12 : m - 1
  const ultimo = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate()
  return new Date(Date.UTC(ano, mes, Math.min(d, ultimo))).toISOString().slice(0, 10)
}

/** O lembrete (com vários dias e/ou repetição) cai no dia `data`? Espelha lib/agendaOcorrencias do frontend. */
export function lembreteOcorreEm(l: LembreteAviso, data: string): boolean {
  const dur = l.data_fim ? Math.max(0, diffDias(l.data, l.data_fim)) : 0
  if (!l.repete) return l.data <= data && data <= somarDias(l.data, dur)
  if (data < l.data) return false
  const passoDias = l.repete === "DIARIA" ? 1 : l.repete === "SEMANAL" ? 7 : l.repete === "MENSAL" ? 28 : 365
  const k0 = Math.max(0, Math.floor((diffDias(l.data, data) - dur) / (passoDias === 28 ? 31 : passoDias)) - 1)
  for (let k = k0; k <= k0 + Math.ceil(dur / passoDias) + 4; k++) {
    const ini = inicioOcorrencia(l.data, l.repete, k)
    if (ini > data) return false
    if (l.repete_ate && ini > l.repete_ate) return false
    if (somarDias(ini, dur) >= data) return true
  }
  return false
}

/** Avisos de `de` até `de + dias - 1`, cada um com o dia em que deve aparecer. */
export function montarAvisos(
  dados: { contas: ContaAviso[]; despesas: DespesaAviso[]; datasCom: DataComAviso[]; proventos?: ProventoAviso[]; lembretes?: LembreteAviso[] },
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

    // Lembretes da Agenda (os avisos automáticos do cron de proventos já viram "datacom"/"proventos").
    const doDia = (dados.lembretes ?? []).filter((l) =>
      l.status !== "CONCLUIDO" && !l.descricao.includes("(busca automática):") && lembreteOcorreEm(l, data))
      .sort((a, b) => (a.hora_inicio ?? "").localeCompare(b.hora_inicio ?? ""))
    if (doDia.length > 0) {
      avisos.push({
        tipo: "lembretes", data, chave: `lembretes-${data}`, url: "/agenda",
        titulo: doDia.length === 1 ? "1 lembrete hoje" : `${doDia.length} lembretes hoje`,
        corpo: lista(doDia.map((l) => (l.hora_inicio ? `${l.hora_inicio} ` : "") + l.descricao)),
      })
    }
  }
  return avisos
}
