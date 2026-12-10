// Apoio à declaração do Imposto de Renda (pessoa física), a partir das
// operações registradas. É um apoio de preenchimento, não apuração oficial:
// não trata day trade, IR retido na fonte, come-cotas nem bonificações.
//  - Custo médio por ativo (somando todas as contas).
//  - Ações e ETFs: 15%; vendas de AÇÕES até R$ 20 mil no mês isentam o lucro
//    de ações. FII: 20%. Prejuízo compensa lucro futuro do mesmo grupo
//    (ações+ETF ou FII). DARF 6015; abaixo de R$ 10 acumula.
//  - Cripto no Brasil: 15%, isento até R$ 35 mil de vendas no mês, sem
//    compensação entre meses. DARF 4600.
//  - Exterior (Lei 14.754/2023): 15% sobre o resultado do ano, em reais.
import type { TipoAtivoInvestimento, TipoOperacaoInvestimento } from '../types'

export interface OperacaoIR {
  ativoId: string; ticker: string; nome: string
  tipoAtivo: TipoAtivoInvestimento
  exterior: boolean
  tipo: TipoOperacaoInvestimento
  quantidade: number
  custo: number      // R$ da entrada (qtd × preço)
  valor: number      // R$ total da operação (valor da venda)
  data: string
  criadoEm: string
  idPar: string | null // transferência de ativo: não é compra nem venda
}

export interface ProventoIR { ticker: string; tipo: string; valor: number; data: string }

export interface BemIR {
  ativoId: string; ticker: string; nome: string; tipoAtivo: TipoAtivoInvestimento; exterior: boolean
  quantidade: number; custoAnterior: number; custo: number // 31/12 do ano anterior e do ano
}

export interface GrupoMes { vendas: number; resultado: number }
export interface MesIR {
  mes: string
  acoes: GrupoMes; etf: GrupoMes; fii: GrupoMes; cripto: GrupoMes
  acoesIsentas: boolean; criptoIsenta: boolean
  prejuizoUsado: number
  irRendaVariavel: number; irCripto: number
  darfRendaVariavel: number; darfCripto: number // a pagar (≥ R$ 10, com acumulados)
}

export interface RelatorioIR {
  ano: number
  bens: BemIR[]
  meses: MesIR[]
  prejuizoComum: number; prejuizoFII: number // a compensar depois de dezembro
  exterior: { resultado: number; prejuizoUsado: number; ir: number }
  proventos: { ticker: string; tipo: string; valor: number }[]
}

const c2 = (v: number) => Math.round(v * 100) / 100
const novoGrupo = (): GrupoMes => ({ vendas: 0, resultado: 0 })
const RENDA_FIXA = new Set<TipoAtivoInvestimento>(['RENDA_FIXA', 'TESOURO_DIRETO'])

export function montarRelatorioIR(
  operacoes: OperacaoIR[], proventos: ProventoIR[], ano: number, hoje: string,
): RelatorioIR {
  const limite = [`${ano}-12-31`, hoje].sort()[0]
  const ordenadas = operacoes
    .filter((o) => o.data <= limite)
    .sort((a, b) => a.data.localeCompare(b.data)
      // no mesmo dia, entradas antes das saídas (compra e venda no dia)
      || Number(ehSaida(a)) - Number(ehSaida(b))
      || a.criadoEm.localeCompare(b.criadoEm))

  // Transferência dentro do mesmo ativo (troca de conta) não muda nada.
  const custoRecebido = new Map<string, number>() // custo que entrou no outro lado do par
  for (const o of ordenadas) if (o.idPar && !ehSaida(o)) custoRecebido.set(o.idPar, o.custo)
  const ativosDoPar = new Map<string, Set<string>>()
  for (const o of ordenadas) {
    if (!o.idPar) continue
    const s = ativosDoPar.get(o.idPar) ?? new Set<string>()
    s.add(o.ativoId)
    ativosDoPar.set(o.idPar, s)
  }

  type Saldo = { base: OperacaoIR; qtd: number; custo: number }
  const saldos = new Map<string, Saldo>()
  const anteriores = new Map<string, number>()
  const meses = new Map<string, MesIR>()
  const exteriorPorAno = new Map<number, number>()

  const mesDe = (chave: string): MesIR => {
    let m = meses.get(chave)
    if (!m) {
      m = {
        mes: chave, acoes: novoGrupo(), etf: novoGrupo(), fii: novoGrupo(), cripto: novoGrupo(),
        acoesIsentas: false, criptoIsenta: false, prejuizoUsado: 0,
        irRendaVariavel: 0, irCripto: 0, darfRendaVariavel: 0, darfCripto: 0,
      }
      meses.set(chave, m)
    }
    return m
  }

  let fotografado = false
  const fotografarAnterior = () => {
    for (const [id, s] of saldos) anteriores.set(id, s.custo)
    fotografado = true
  }

  for (const o of ordenadas) {
    if (!fotografado && o.data > `${ano - 1}-12-31`) fotografarAnterior()
    if (o.idPar && ativosDoPar.get(o.idPar)?.size === 1) continue

    const s = saldos.get(o.ativoId) ?? { base: o, qtd: 0, custo: 0 }
    saldos.set(o.ativoId, s)

    if (o.tipo === 'COMPRA' || o.tipo === 'APORTE') { s.qtd += o.quantidade; s.custo += o.custo; continue }
    if (o.tipo === 'RENDIMENTO') { s.qtd += o.quantidade; continue }
    if (!ehSaida(o)) continue

    const media = s.qtd > 0 ? s.custo / s.qtd : 0
    const qtd = Math.min(o.quantidade, s.qtd)
    const custoSaida = qtd * media
    s.qtd -= qtd
    s.custo -= custoSaida
    if (s.qtd <= 1e-8) { s.qtd = 0; s.custo = 0 }
    // Troca de ativo leva o custo (sem ganho); com valor de saída diferente é liquidação (venda).
    const troca = !!o.idPar && Math.abs(o.valor - (custoRecebido.get(o.idPar) ?? o.valor)) <= 0.01
    if (troca || RENDA_FIXA.has(o.tipoAtivo)) continue // sem ganho a apurar aqui

    const resultado = o.valor - custoSaida
    if (o.exterior) {
      const a = Number(o.data.slice(0, 4))
      exteriorPorAno.set(a, (exteriorPorAno.get(a) ?? 0) + resultado)
      continue
    }
    const m = mesDe(o.data.slice(0, 7))
    const grupo = o.tipoAtivo === 'ACOES' ? m.acoes
      : o.tipoAtivo === 'FII' ? m.fii
      : o.tipoAtivo === 'CRIPTOMOEDAS' ? m.cripto : m.etf
    grupo.vendas += o.valor
    grupo.resultado += resultado
  }
  if (!fotografado) fotografarAnterior()

  // Apuração mês a mês, do primeiro mês com venda até dezembro do ano (o
  // prejuízo e o DARF abaixo de R$ 10 vêm de anos anteriores).
  let prejComum = 0, prejFII = 0, pendRV = 0, pendCripto = 0
  for (const chave of [...meses.keys()].sort()) {
    const m = meses.get(chave)!
    m.acoesIsentas = m.acoes.vendas > 0 && m.acoes.vendas <= 20_000
    m.criptoIsenta = m.cripto.vendas > 0 && m.cripto.vendas <= 35_000

    // Lucro isento de ações não entra; prejuízo de ações sempre compensa.
    const acoes = m.acoesIsentas && m.acoes.resultado > 0 ? 0 : m.acoes.resultado
    const comum = acoes + m.etf.resultado
    const compensar = (base: number, prejuizo: number) => {
      if (base <= 0) return { tributavel: 0, prejuizo: prejuizo - base, usado: 0 }
      const usado = Math.min(base, prejuizo)
      return { tributavel: base - usado, prejuizo: prejuizo - usado, usado }
    }
    const rc = compensar(comum, prejComum)
    const rf = compensar(m.fii.resultado, prejFII)
    prejComum = rc.prejuizo
    prejFII = rf.prejuizo
    m.prejuizoUsado = c2(rc.usado + rf.usado)
    m.irRendaVariavel = c2(rc.tributavel * 0.15 + rf.tributavel * 0.20)
    m.irCripto = m.criptoIsenta ? 0 : c2(Math.max(0, m.cripto.resultado) * 0.15)

    pendRV = c2(pendRV + m.irRendaVariavel)
    if (pendRV >= 10) { m.darfRendaVariavel = pendRV; pendRV = 0 }
    pendCripto = c2(pendCripto + m.irCripto)
    if (pendCripto >= 10) { m.darfCripto = pendCripto; pendCripto = 0 }
  }

  let prejExterior = 0
  let exterior = { resultado: 0, prejuizoUsado: 0, ir: 0 }
  const anosExterior = [...exteriorPorAno.keys()].filter((a) => a < ano).sort()
  for (const a of anosExterior) {
    const r = exteriorPorAno.get(a)!
    prejExterior = r < 0 ? prejExterior - r : Math.max(0, prejExterior - r)
  }
  const resExterior = exteriorPorAno.get(ano) ?? 0
  const usado = resExterior > 0 ? Math.min(resExterior, prejExterior) : 0
  exterior = {
    resultado: c2(resExterior), prejuizoUsado: c2(usado),
    ir: c2(Math.max(0, resExterior - usado) * 0.15),
  }

  const bens: BemIR[] = [...saldos.entries()]
    .map(([ativoId, s]) => ({
      ativoId, ticker: s.base.ticker, nome: s.base.nome, tipoAtivo: s.base.tipoAtivo, exterior: s.base.exterior,
      quantidade: s.qtd, custo: c2(s.custo), custoAnterior: c2(anteriores.get(ativoId) ?? 0),
    }))
    .filter((b) => b.custo > 0 || b.custoAnterior > 0 || b.quantidade > 0)
    .sort((a, b) => a.tipoAtivo.localeCompare(b.tipoAtivo) || a.ticker.localeCompare(b.ticker))

  const somaProventos = new Map<string, { ticker: string; tipo: string; valor: number }>()
  for (const p of proventos) {
    if (!p.data.startsWith(`${ano}-`) || p.data > limite) continue
    const k = `${p.tipo}|${p.ticker}`
    const item = somaProventos.get(k) ?? { ticker: p.ticker, tipo: p.tipo, valor: 0 }
    item.valor = c2(item.valor + p.valor)
    somaProventos.set(k, item)
  }

  return {
    ano, bens,
    meses: [...meses.values()].filter((m) => m.mes.startsWith(`${ano}-`)).sort((a, b) => a.mes.localeCompare(b.mes)),
    prejuizoComum: c2(prejComum), prejuizoFII: c2(prejFII),
    exterior,
    proventos: [...somaProventos.values()].sort((a, b) => a.tipo.localeCompare(b.tipo) || b.valor - a.valor),
  }
}

function ehSaida(o: { tipo: TipoOperacaoInvestimento }): boolean {
  return o.tipo === 'VENDA' || o.tipo === 'RESGATE'
}
