// Calculadora financeira (estilo HP-12C): PV, PMT, FV, n e i — resolve qualquer um dos cinco
// a partir dos outros quatro. Lib pura (sem rede/React).
//
// Equação (convenção de sinais do fluxo de caixa: dinheiro que sai é negativo, o que entra é positivo):
//   PV·(1+i)^n + PMT·(1+i·b)·((1+i)^n − 1)/i + FV = 0      b = 0 (pagamento no fim) | 1 (no início)
// `i` é a taxa por período, em fração (0,01 = 1%).
import { raizMonotona } from './comparadorDecisao'

export type Incognita = 'FV' | 'PV' | 'PMT' | 'N' | 'I'

export interface EntradaFinanceira {
  pv: number
  pmt: number
  fv: number
  n: number              // nº de períodos
  taxaPct: number        // % por período
  inicio: boolean        // pagamentos no início do período
}

export interface ResultadoFinanceira {
  erro?: 'SEM_SOLUCAO' | 'DADOS_INVALIDOS'
  incognita: Incognita
  valor: number          // valor encontrado (taxa em %, n em períodos)
  entrada: EntradaFinanceira   // entrada completa, com a incógnita preenchida
}

const EPS = 1e-12

// Fator da anuidade: (1+i·b)·((1+i)^n − 1)/i  (n quando i = 0)
function fatorAnuidade(i: number, n: number, b: number): number {
  if (Math.abs(i) < EPS) return n
  return (1 + i * b) * (Math.pow(1 + i, n) - 1) / i
}

/** Soma dos fluxos no valor futuro — vale 0 quando os cinco valores são consistentes. */
export function residuo(e: EntradaFinanceira): number {
  const i = e.taxaPct / 100, b = e.inicio ? 1 : 0
  return e.pv * Math.pow(1 + i, e.n) + e.pmt * fatorAnuidade(i, e.n, b) + e.fv
}

function grade(): number[] {
  const g: number[] = []
  for (let x = -0.49; x < 0.5; x += 0.01) g.push(Math.round(x * 100) / 100)
  for (let x = 0.5; x <= 10; x += 0.1) g.push(Math.round(x * 10) / 10)
  return g
}

export function resolverFinanceira(incognita: Incognita, e: EntradaFinanceira): ResultadoFinanceira {
  const falha = (erro: 'SEM_SOLUCAO' | 'DADOS_INVALIDOS'): ResultadoFinanceira => ({ erro, incognita, valor: 0, entrada: e })
  const ok = (valor: number, parcial: Partial<EntradaFinanceira>): ResultadoFinanceira =>
    Number.isFinite(valor) ? { incognita, valor, entrada: { ...e, ...parcial } } : falha('SEM_SOLUCAO')

  const i = e.taxaPct / 100, b = e.inicio ? 1 : 0
  if (incognita !== 'I' && i <= -1) return falha('DADOS_INVALIDOS')
  if (incognita !== 'N' && (e.n < 0 || !Number.isFinite(e.n))) return falha('DADOS_INVALIDOS')
  const q = Math.pow(1 + i, e.n)

  switch (incognita) {
    case 'FV': { const fv = -(e.pv * q + e.pmt * fatorAnuidade(i, e.n, b)); return ok(fv, { fv }) }
    case 'PV': { const pv = -(e.fv + e.pmt * fatorAnuidade(i, e.n, b)) / q; return ok(pv, { pv }) }
    case 'PMT': {
      const f = fatorAnuidade(i, e.n, b)
      if (Math.abs(f) < EPS) return falha('SEM_SOLUCAO')
      const pmt = -(e.fv + e.pv * q) / f
      return ok(pmt, { pmt })
    }
    case 'N': {
      if (Math.abs(i) < EPS) {
        if (Math.abs(e.pmt) < EPS) return falha('SEM_SOLUCAO')
        const n = -(e.pv + e.fv) / e.pmt
        return n >= 0 ? ok(n, { n }) : falha('SEM_SOLUCAO')
      }
      const A = e.pmt * (1 + i * b) / i
      const razao = (A - e.fv) / (A + e.pv)
      if (!(razao > 0)) return falha('SEM_SOLUCAO')
      const n = Math.log(razao) / Math.log(1 + i)
      return n >= 0 ? ok(n, { n }) : falha('SEM_SOLUCAO')
    }
    case 'I': {
      if (!(e.n > 0)) return falha('DADOS_INVALIDOS')
      const f = (x: number) => residuo({ ...e, taxaPct: x * 100 })
      // Procura a 1ª troca de sinal numa grade de taxas (de -50% a 1000% por período) e refina por bisecção.
      let ant = -0.5, fAnt = f(ant)
      for (const x of grade()) {
        const fx = f(x)
        if (Number.isFinite(fAnt) && Number.isFinite(fx) && (fAnt > 0) !== (fx > 0)) {
          const raiz = raizMonotona(f, ant, x)
          if (raiz != null) return ok(raiz * 100, { taxaPct: raiz * 100 })
        }
        ant = x; fAnt = fx
      }
      return falha('SEM_SOLUCAO')
    }
  }
}

export interface LinhaPeriodo {
  periodo: number
  juros: number
  pagamento: number
  saldo: number          // valor acumulado ao fim do período (mesmo sinal do PV)
}

/** Evolução período a período (só períodos inteiros; no máx. `limite`). */
export function evolucaoFinanceira(e: EntradaFinanceira, limite = 600): LinhaPeriodo[] {
  const i = e.taxaPct / 100, linhas: LinhaPeriodo[] = []
  const total = Math.min(Math.floor(e.n), limite)
  let s = e.pv
  for (let k = 1; k <= total; k++) {
    if (e.inicio) s += e.pmt
    const juros = s * i
    s += juros
    if (!e.inicio) s += e.pmt
    linhas.push({ periodo: k, juros, pagamento: e.pmt, saldo: s })
  }
  return linhas
}
