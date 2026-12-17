// FIIs costumam ter datas "fixas" de provento: Data COM e pagamento seguem uma regra do
// fundo (dia fixo do mês, último dia útil, n-ésimo dia útil) e só variam por fim de semana e
// feriado. Aqui a regra é descoberta pelo histórico de cada ativo e usada para projetar as
// próximas datas. É ESTIMATIVA: o anúncio oficial do fundo sempre vale mais. Função pura.
import { feriadosDoAno } from './feriados'
import { addDias } from './agendaOcorrencias'

export type Ajuste = 'proximo' | 'anterior'
export type Regra =
  | { tipo: 'FIXO'; dia: number; ajuste: Ajuste }
  | { tipo: 'ULTIMO_UTIL' }
  | { tipo: 'NESIMO_UTIL'; n: number }

export interface DataProjetada {
  tipo:  'pagamento' | 'datacom'
  data:  string
  regra: string
}

export interface HistoricoProvento { data_pagamento: string; data_com?: string | null }

const MIN_AMOSTRAS = 3
const MAX_AMOSTRAS = 8

// Dias sem expediente na B3/bancos: feriados nacionais, Carnaval, Sexta-feira Santa, Corpus Christi
// (a Quarta-feira de Cinzas abre à tarde) e os dias 24 e 31 de dezembro.
const cacheFeriados = new Map<number, Set<string>>()
function feriadosSet(ano: number): Set<string> {
  let s = cacheFeriados.get(ano)
  if (!s) {
    s = new Set(feriadosDoAno(ano).filter(f => f.nome !== 'Quarta-feira de Cinzas' && f.nome !== 'Páscoa').map(f => f.data))
    s.add(`${ano}-12-24`); s.add(`${ano}-12-31`)
    cacheFeriados.set(ano, s)
  }
  return s
}

const diaSemana = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay()
export function ehDiaUtil(iso: string): boolean {
  const d = diaSemana(iso)
  return d !== 0 && d !== 6 && !feriadosSet(Number(iso.slice(0, 4))).has(iso)
}
const proximoUtil = (iso: string) => { let d = iso; while (!ehDiaUtil(d)) d = addDias(d, 1); return d }
const anteriorUtil = (iso: string) => { let d = iso; while (!ehDiaUtil(d)) d = addDias(d, -1); return d }
const diasNoMes = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate()
const iso = (a: number, m: number, d: number) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const ultimoUtilDoMes = (a: number, m: number) => anteriorUtil(iso(a, m, diasNoMes(a, m)))
function nesimoUtil(a: number, m: number, n: number): string {
  let d = iso(a, m, 1), k = 0
  for (let i = 0; i < 31; i++) { if (ehDiaUtil(d)) { k++; if (k === n) return d } d = addDias(d, 1) }
  return d
}

/** Data esperada da regra no mês (m = 1..12). */
export function dataDaRegra(r: Regra, a: number, m: number): string {
  if (r.tipo === 'ULTIMO_UTIL') return ultimoUtilDoMes(a, m)
  if (r.tipo === 'NESIMO_UTIL') return nesimoUtil(a, m, r.n)
  const d = iso(a, m, Math.min(r.dia, diasNoMes(a, m)))
  return r.ajuste === 'proximo' ? proximoUtil(d) : anteriorUtil(d)
}

export function descreverRegra(r: Regra): string {
  if (r.tipo === 'ULTIMO_UTIL') return 'último dia útil do mês'
  if (r.tipo === 'NESIMO_UTIL') return `${r.n}º dia útil do mês`
  return `dia ${r.dia}${r.ajuste === 'proximo' ? ' (ou o próximo dia útil)' : ' (ou o dia útil anterior)'}`
}

const mesDe = (d: string) => d.slice(0, 7)
const idxMes = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1

/** Descobre a regra que explica as datas (uma por mês). Tolera 1 exceção a cada 5 amostras. */
export function descobrirRegra(datas: string[]): Regra | null {
  // Uma data por mês, as mais recentes.
  const porMes = new Map<string, string>()
  for (const d of [...datas].sort()) porMes.set(mesDe(d), d)
  const amostras = [...porMes.values()].slice(-MAX_AMOSTRAS)
  if (amostras.length < MIN_AMOSTRAS) return null
  const toleradas = Math.floor(amostras.length / 5)
  const erros = (r: Regra) => amostras.filter(d => dataDaRegra(r, Number(d.slice(0, 4)), Number(d.slice(5, 7))) !== d).length

  const candidatas: Regra[] = [{ tipo: 'ULTIMO_UTIL' }]
  for (let dia = 1; dia <= 31; dia++) {
    candidatas.push({ tipo: 'FIXO', dia, ajuste: 'proximo' }, { tipo: 'FIXO', dia, ajuste: 'anterior' })
  }
  for (let n = 1; n <= 23; n++) candidatas.push({ tipo: 'NESIMO_UTIL', n })
  // Entre as que explicam, prefere a de menos erros; no empate, a ordem acima (último dia útil, depois dia fixo, depois n-ésimo dia útil).
  let melhor: Regra | null = null, menos = Infinity
  for (const r of candidatas) {
    const e = erros(r)
    if (e <= toleradas && e < menos) { melhor = r; menos = e }
  }
  return melhor
}

/** Intervalo, em meses, entre os proventos (1 mensal, 3 trimestral…). Null se irregular. */
function periodicidade(datas: string[]): number | null {
  const meses = [...new Set(datas.map(mesDe))].sort().map(idxMes)
  if (meses.length < MIN_AMOSTRAS) return null
  const gaps = meses.slice(1).map((m, i) => m - meses[i])
  const p = Math.min(...gaps)
  return [1, 2, 3, 6, 12].includes(p) && gaps.every(g => g % p === 0) ? p : null
}

/**
 * Próximas datas de Data COM e pagamento de um FII, pelo histórico dele.
 * - `hoje`: 'AAAA-MM-DD'; só devolve datas a partir de hoje, até `meses` meses à frente.
 * - Mês que já tem provento lançado/anunciado (data real) não é projetado.
 * - Sem proventos nos últimos 4 meses (papel vendido ou fundo parado), não projeta.
 */
export function projetarDatasFii(historico: HistoricoProvento[], hoje: string, meses = 4): DataProjetada[] {
  if (historico.length === 0) return []
  const ultimo = historico.map(h => h.data_pagamento).sort().pop()!
  if (idxMes(mesDe(hoje)) - idxMes(mesDe(ultimo)) > 4) return []

  const saida: DataProjetada[] = []
  const campos: { tipo: DataProjetada['tipo']; datas: string[] }[] = [
    { tipo: 'pagamento', datas: historico.map(h => h.data_pagamento) },
    { tipo: 'datacom', datas: historico.flatMap(h => h.data_com ? [h.data_com] : []) },
  ]
  for (const { tipo, datas } of campos) {
    const regra = descobrirRegra(datas)
    const p = periodicidade(datas)
    if (!regra || !p) continue
    const jaTem = new Set(datas.map(mesDe))
    const base = idxMes(mesDe([...datas].sort().pop()!))
    for (let k = 0; k <= meses; k++) {
      const alvo = idxMes(mesDe(hoje)) + k
      if ((alvo - base) % p !== 0 || alvo <= base) continue
      const a = Math.floor(alvo / 12), m = (alvo % 12) + 1
      const data = dataDaRegra(regra, a, m)
      if (data < hoje || jaTem.has(mesDe(data))) continue
      saida.push({ tipo, data, regra: descreverRegra(regra) })
    }
  }
  return saida.sort((x, y) => x.data.localeCompare(y.data))
}

export interface ProjecaoDoAtivo extends DataProjetada { ativo_id: string; ticker: string }

/** Projeção para todos os FIIs de uma lista de proventos (agrupa por ativo). */
export function projetarFiis(
  proventos: { ativo_id: string; tipo_ativo: string; data_pagamento: string; data_com?: string | null; inv_ativos?: { ticker: string } | null }[],
  hoje: string, meses = 6,
): ProjecaoDoAtivo[] {
  const porAtivo = new Map<string, typeof proventos>()
  for (const p of proventos) {
    if (p.tipo_ativo !== 'FII') continue
    const l = porAtivo.get(p.ativo_id)
    if (l) l.push(p); else porAtivo.set(p.ativo_id, [p])
  }
  const saida: ProjecaoDoAtivo[] = []
  for (const [ativo_id, lista] of porAtivo) {
    const ticker = lista[0].inv_ativos?.ticker ?? 'FII'
    for (const d of projetarDatasFii(
      lista.map(l => ({ data_pagamento: l.data_pagamento.slice(0, 10), data_com: l.data_com?.slice(0, 10) })), hoje, meses,
    )) saida.push({ ...d, ativo_id, ticker })
  }
  return saida
}
