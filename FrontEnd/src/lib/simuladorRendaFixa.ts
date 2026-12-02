// Simulador/comparador de renda fixa (pessoa física) — lib pura, sem rede/React.
//
// Convenções (documentadas em BUSINESS_RULES.md):
//  • Prazo em MESES inteiros; pós-fixado capitaliza em dias úteis (252/ano → 21 por mês).
//  • IR regressivo calculado POR APORTE (cada aporte tem o próprio prazo); base = rendimento bruto.
//  • Prazo ≥ 1 mês ⇒ IOF não incide (zera no dia 30). Não é calculado.
//  • Tesouro: custódia B3 de 0,20% a.a., descontada mês a mês do saldo. No Tesouro Selic só
//    incide sobre o que passa de R$ 10 mil (isenção da B3); nos demais, sobre todo o saldo.
//  • Poupança: 0,5% a.m. + TR se Selic > 8,5% a.a.; senão 70% da Selic/12 + TR. Isenta.
//  • Premissas (CDI/Selic/IPCA/TR) ficam constantes, a menos que `cenario` informe Selic/IPCA
//    diferentes por ano (CDI acompanha a Selic; produtos prefixados não mudam).

import { aliquotaIR, aliquotaIOF, diasDeMeses } from './irRendaFixa'
import { ehDiaUtil, nomeFeriado } from './calendarioBR'

export interface Premissas {
  cdiAA: number        // % a.a.
  selicAA: number      // meta Selic, % a.a. (define o regime da poupança)
  selicOverAA?: number // Selic over, % a.a. (default = selicAA − 0,10)
  ipcaAA: number       // % a.a.
  trAA: number         // TR, % a.a. (hoje ≈ 0)
  // Cenário futuro (opcional): Selic e IPCA por ano de simulação (índice 0 = ano 1). A lista curta
  // estende o último valor. CDI e Selic over acompanham a Selic mantendo o spread de hoje.
  cenario?: { selicAA?: number[]; ipcaAA?: number[] }
}

export type BaseRendimento = 'CDI_PCT' | 'SELIC_PCT' | 'PRE' | 'IPCA_MAIS' | 'POUPANCA'

export type ProdutoId =
  | 'CDB' | 'LCI' | 'LCA' | 'CRI_CRA' | 'DEBENTURE_INC'
  | 'TESOURO_SELIC' | 'TESOURO_PRE' | 'TESOURO_IPCA' | 'POUPANCA'

export interface ProdutoSim {
  id: ProdutoId
  label: string
  base: BaseRendimento
  taxa: number          // CDI_PCT/SELIC_PCT: % do índice; PRE/IPCA_MAIS: % a.a.; POUPANCA: ignorada
  isento: boolean
  resgateAntecipado: boolean   // permite sacar antes do vencimento (IOF incide nos 30 primeiros dias se não isento)
  custodiaAA: number    // fração a.a. (0,002 = 0,20%)
  custodiaIsentaAte?: number   // R$: parte do saldo isenta de custódia (Tesouro Selic: 10.000)
}

export type UnidadePrazo = 'D' | 'M' | 'A'

// Converte a quantidade ao trocar a unidade do prazo: mês avulso = 30 dias, ano = 365 dias
// (2 meses → 60 dias; 14 meses → 425 dias). Sempre arredonda para inteiro (1080 dias → 3 anos).
export function converterPrazo(qtd: number, de: UnidadePrazo, para: UnidadePrazo): number {
  if (de === para || !(qtd > 0)) return qtd
  const meses = de === 'A' ? qtd * 12 : de === 'M' ? qtd : qtd / (365 / 12)
  if (para === 'A') return Math.max(1, Math.round(meses / 12))
  const inteiros = Math.max(1, Math.round(meses))
  if (para === 'M') return inteiros
  return Math.floor(inteiros / 12) * 365 + (inteiros % 12) * 30
}

export interface EntradaSimulacao {
  valorInicial: number
  aporteMensal: number
  meses: number             // pode ser fracionário: prazo em dias → dias × 12 / 365
  aporteNoInicio: boolean   // true: aportes no início de cada mês (1º junto do inicial); false: no fim
}

export interface PontoEvolucao { mes: number; investido: number; bruto: number; liquido: number }

export interface ResultadoProduto {
  produto: ProdutoSim
  investido: number
  saldoBruto: number
  rendimentoBruto: number
  ir: number
  custodia: number             // custódia B3 descontada (Tesouro)
  saldoLiquido: number
  rendimentoLiquido: number
  ganhoLiquidoPct: number      // rendimento líquido ÷ investido
  aliquotaMediaIR: number      // IR ÷ rendimento bruto
  evolucao: PontoEvolucao[]    // mês 0..N (líquido = se resgatasse naquele mês)
}

// Catálogo com taxas de referência editáveis na tela.
export const PRODUTOS_PADRAO: ProdutoSim[] = [
  { id: 'CDB',           label: 'CDB',                    base: 'CDI_PCT',   taxa: 100, isento: false, resgateAntecipado: true, custodiaAA: 0 },
  { id: 'LCI',           label: 'LCI',                    base: 'CDI_PCT',   taxa: 90,  isento: true, resgateAntecipado: false,  custodiaAA: 0 },
  { id: 'LCA',           label: 'LCA',                    base: 'CDI_PCT',   taxa: 90,  isento: true, resgateAntecipado: false,  custodiaAA: 0 },
  { id: 'CRI_CRA',       label: 'CRI / CRA',              base: 'IPCA_MAIS', taxa: 7.5, isento: true, resgateAntecipado: false,  custodiaAA: 0 },
  { id: 'DEBENTURE_INC', label: 'Debênture incentivada',  base: 'IPCA_MAIS', taxa: 6.5, isento: true, resgateAntecipado: false,  custodiaAA: 0 },
  { id: 'TESOURO_SELIC', label: 'Tesouro Selic',          base: 'SELIC_PCT', taxa: 100, isento: false, resgateAntecipado: true, custodiaAA: 0.002, custodiaIsentaAte: 10000 },
  { id: 'TESOURO_PRE',   label: 'Tesouro Prefixado',      base: 'PRE',       taxa: 13,  isento: false, resgateAntecipado: true, custodiaAA: 0.002 },
  { id: 'TESOURO_IPCA',  label: 'Tesouro IPCA+',          base: 'IPCA_MAIS', taxa: 7,   isento: false, resgateAntecipado: true, custodiaAA: 0.002 },
  { id: 'POUPANCA',      label: 'Poupança',               base: 'POUPANCA',  taxa: 0,   isento: true, resgateAntecipado: true,  custodiaAA: 0 },
]

const DU_MES = 21
const DU_ANO = 252
const EPS = 1e-9

// Valor de uma premissa por ano do cenário (índice 0 = ano 1). Lista curta = último valor se estende.
function doAno(lista: number[] | undefined, ano: number, base: number): number {
  if (!lista || lista.length === 0) return base
  return lista[Math.min(ano, lista.length - 1)] ?? base
}

// Taxas em vigor no mês de calendário `t` (0 = início da simulação). O CDI e a Selic over
// acompanham a Selic do ano mantendo o spread de hoje (ex.: CDI = Selic − 0,10).
export function taxasDoMes(prem: Premissas, t: number) {
  const ano = Math.floor(t / 12)
  const selic = doAno(prem.cenario?.selicAA, ano, prem.selicAA)
  const ipca = doAno(prem.cenario?.ipcaAA, ano, prem.ipcaAA)
  const cdi = prem.cdiAA + (selic - prem.selicAA)
  const selicOver = (prem.selicOverAA ?? prem.selicAA - 0.10) + (selic - prem.selicAA)
  return { selic, ipca, cdi, selicOver }
}

// Fator de rendimento BRUTO de UM mês de calendário `t`, antes da custódia.
function fatorDoMes(p: ProdutoSim, prem: Premissas, t: number): number {
  const x = taxasDoMes(prem, t)
  switch (p.base) {
    case 'CDI_PCT':
    case 'SELIC_PCT': {
      const aa = p.base === 'CDI_PCT' ? x.cdi : x.selicOver
      const dFull = Math.pow(1 + aa / 100, 1 / DU_ANO) - 1
      return Math.pow(1 + dFull * (p.taxa / 100), DU_MES)
    }
    case 'PRE':
      return Math.pow(1 + p.taxa / 100, 1 / 12)
    case 'IPCA_MAIS':
      return Math.pow((1 + x.ipca / 100) * (1 + p.taxa / 100), 1 / 12)
    case 'POUPANCA': {
      const trm = Math.pow(1 + prem.trAA / 100, 1 / 12) - 1
      const base = x.selic > 8.5 ? 0.005 : (0.7 * x.selic / 100) / 12
      return (1 + base) * (1 + trm)
    }
  }
}

// Fatores acumulados: F(t) = produto dos fatores dos meses 0..t−1. Rendimento entre dois
// instantes m<h = F(h) / F(m) (vale também com premissas que mudam ao longo do prazo).
// `t` pode ser fracionário (prazo informado em dias): a fração final usa o fator do mês elevado à fração.
function acumulados(p: ProdutoSim, prem: Premissas, meses: number): (t: number) => number {
  const n = Math.floor(meses + EPS)
  const F = [1]
  for (let t = 0; t < n; t++) F.push(F[t] * fatorDoMes(p, prem, t))
  return (t: number) => {
    const i = Math.floor(t + EPS)
    return Math.abs(t - i) < EPS ? F[i] : F[i] * Math.pow(fatorDoMes(p, prem, i), t - i)
  }
}

// Fator de rendimento BRUTO após k meses a partir do início (≥ 0), antes da custódia.
export function fatorAcumulado(p: ProdutoSim, k: number, prem: Premissas): number {
  return acumulados(p, prem, k)(k)
}

// Aportes feitos até o resgate em `h` (posição = mês em que o dinheiro entra).
function depositos(ent: EntradaSimulacao, h: number): { mes: number; valor: number }[] {
  const lista: { mes: number; valor: number }[] = []
  if (ent.valorInicial > 0) lista.push({ mes: 0, valor: ent.valorInicial })
  if (ent.aporteMensal > 0) {
    const ini = ent.aporteNoInicio ? 0 : 1
    const fim = ent.aporteNoInicio ? Math.ceil(h - EPS) - 1 : Math.floor(h + EPS)
    for (let m = ini; m <= fim; m++) lista.push({ mes: m, valor: ent.aporteMensal })
  }
  return lista
}

function saldoEm(p: ProdutoSim, ent: EntradaSimulacao, F: (t: number) => number, h: number, custodia = 0) {
  let investido = 0, bruto = 0, ir = 0
  for (const d of depositos(ent, h)) {
    const k = h - d.mes
    const f = F(h) / F(d.mes)
    const valorBruto = d.valor * f
    const ganho = valorBruto - d.valor
    investido += d.valor
    bruto += valorBruto
    if (!p.isento && ganho > 0) ir += ganho * aliquotaIR(diasDeMeses(k))
  }
  return { investido, bruto, ir, custodia, liquido: bruto - ir - custodia }
}

// Instantes de resgate avaliados: 0, 1, 2… e o prazo final (que pode ser fracionário).
function horizontes(meses: number): number[] {
  const hs: number[] = []
  for (let h = 0; h <= Math.floor(meses + EPS); h++) hs.push(h)
  if (meses - hs[hs.length - 1] > EPS) hs.push(meses)
  return hs
}

// Custódia B3 acumulada até cada instante de `hs`. Cobrada sobre o saldo bruto, proporcional ao
// tempo, descontada a parcela isenta (Tesouro Selic: R$ 10 mil).
function custodiaAcumulada(p: ProdutoSim, ent: EntradaSimulacao, F: (t: number) => number, hs: number[]): number[] {
  const acum = [0]
  for (let i = 1; i < hs.length; i++) {
    const base = p.custodiaAA > 0 ? Math.max(0, saldoEm(p, ent, F, hs[i]).bruto - (p.custodiaIsentaAte ?? 0)) : 0
    acum.push(acum[i - 1] + (p.custodiaAA / 12) * (hs[i] - hs[i - 1]) * base)
  }
  return acum
}

export function calcularProduto(p: ProdutoSim, ent: EntradaSimulacao, prem: Premissas): ResultadoProduto {
  const evolucao: PontoEvolucao[] = []
  const F = acumulados(p, prem, ent.meses)
  const hs = horizontes(ent.meses)
  const cust = custodiaAcumulada(p, ent, F, hs)
  let fim = saldoEm(p, ent, F, 0, 0)
  hs.forEach((h, i) => {
    fim = saldoEm(p, ent, F, h, cust[i])
    evolucao.push({ mes: h, investido: fim.investido, bruto: fim.bruto, liquido: fim.liquido })
  })
  const rendBruto = fim.bruto - fim.investido
  const rendLiq = fim.liquido - fim.investido
  return {
    produto: p,
    investido: fim.investido,
    saldoBruto: fim.bruto,
    rendimentoBruto: rendBruto,
    ir: fim.ir,
    custodia: fim.custodia,
    saldoLiquido: fim.liquido,
    rendimentoLiquido: rendLiq,
    ganhoLiquidoPct: fim.investido > 0 ? (rendLiq / fim.investido) * 100 : 0,
    aliquotaMediaIR: rendBruto > 0 ? fim.ir / rendBruto : 0,
    evolucao,
  }
}

export interface LinhaComparativo extends ResultadoProduto {
  difLiquidoVsEscolhido: number   // saldo líquido − saldo líquido do escolhido
  escolhido: boolean
}

// Calcula todos os produtos com as mesmas entradas e ordena pelo saldo líquido.
export function compararProdutos(
  produtos: ProdutoSim[], ent: EntradaSimulacao, prem: Premissas, escolhidoId: ProdutoId,
): LinhaComparativo[] {
  const res = produtos.map((p) => calcularProduto(p, ent, prem))
  const ref = res.find((r) => r.produto.id === escolhidoId)?.saldoLiquido ?? 0
  return res
    .map((r) => ({ ...r, difLiquidoVsEscolhido: r.saldoLiquido - ref, escolhido: r.produto.id === escolhidoId }))
    .sort((a, b) => b.saldoLiquido - a.saldoLiquido)
}

// ── Rendimento dia a dia (primeiros 30 dias) ─────────────────
export interface PontoDia {
  dia: number              // dias corridos desde a aplicação (0..30)
  diasUteis: number        // dias úteis (seg–sex, sem feriados) já rendidos, contando o próprio dia
  feriado?: string         // nome do feriado, se a data for feriado
  util: boolean            // a data desta linha é dia útil (rende até o fim do dia)
  bruto: number
  rendimentoBruto: number
  iof: number              // IOF se resgatasse neste dia (0 se não aplicável)
  aliquotaIOF: number      // fração do rendimento retida de IOF neste dia
  ir: number
  liquido: number
  rendimentoLiquido: number
}

export interface OpcoesDiario { dias?: number; inicio?: Date; inicioDiaSemana?: number; comIOF?: boolean }

// Valor aplicado de uma vez; mostra o saldo ao fim de cada dia (o rendimento do dia útil já está incluído). IOF incide sobre o rendimento
// (tabela regressiva, zera no dia 30) e só para produtos tributados que permitem resgate antes do
// vencimento; a base do IR é o rendimento já descontado do IOF. Custódia B3 ignorada (cobrança semestral).
// Poupança só credita o rendimento no aniversário (dia 30). Com `inicio` (data da aplicação) usa o calendário real com feriados nacionais; sem ele, só inicioDiaSemana (0=dom … 6=sáb).
export function rendimentoDiario(p: ProdutoSim, valor: number, prem: Premissas, op: OpcoesDiario = {}): PontoDia[] {
  const n = op.dias ?? 30, dow0 = op.inicioDiaSemana ?? 1, comIOF = op.comIOF ?? true
  const x = taxasDoMes(prem, 0)
  const mensal = fatorDoMes(p, prem, 0)
  const pontos: PontoDia[] = []
  let du = 0
  for (let d = 0; d <= n; d++) {
    const dt = op.inicio ? new Date(op.inicio.getFullYear(), op.inicio.getMonth(), op.inicio.getDate() + d) : undefined
    const util = d > 0 && (dt ? ehDiaUtil(dt) : ((dow0 + d) % 7) >= 1 && ((dow0 + d) % 7) <= 5)
    if (util) du++
    let f = 1
    switch (p.base) {
      case 'CDI_PCT':
      case 'SELIC_PCT': {
        const aa = p.base === 'CDI_PCT' ? x.cdi : x.selicOver
        f = Math.pow(1 + (Math.pow(1 + aa / 100, 1 / DU_ANO) - 1) * (p.taxa / 100), du)
        break
      }
      case 'PRE': f = Math.pow(1 + p.taxa / 100, du / DU_ANO); break
      case 'IPCA_MAIS': f = Math.pow(mensal, (d * 12) / 365); break
      case 'POUPANCA': f = d >= 30 ? mensal : 1; break
    }
    const bruto = valor * f
    const rend = bruto - valor
    const aliqIOF = comIOF && p.resgateAntecipado && !p.isento && d > 0 ? aliquotaIOF(d) : 0
    const iof = rend > 0 ? rend * aliqIOF : 0
    const ir = !p.isento && rend > 0 ? (rend - iof) * aliquotaIR(d) : 0
    pontos.push({
      dia: d, diasUteis: du, util, feriado: dt ? nomeFeriado(dt) : undefined, bruto, rendimentoBruto: rend, iof, aliquotaIOF: aliqIOF, ir,
      liquido: bruto - iof - ir, rendimentoLiquido: rend - iof - ir,
    })
  }
  return pontos
}
