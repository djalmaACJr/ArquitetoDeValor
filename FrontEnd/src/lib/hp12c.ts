// Simulador da calculadora financeira HP-12C — motor puro (sem React/rede).
//
// Modelo: pilha RPN de 4 níveis (X, Y, Z, T) + LSTx, registradores financeiros (n, i, PV, PMT, FV),
// modo BEGIN/END, 10 memórias (0-9), fluxo de caixa (CFo/CFj/Nj → NPV/IRR) e AMORT.
// Teclas com função alternativa usam os prefixos f (dourado) e g (azul).
// Fora do escopo (teclas desabilitadas na tela): programação (R/S, SST), EEX, Σ+ e estatística, datas, depreciação, bonds.
import { resolverFinanceira, type Incognita } from './calculadoraFinanceira'

export type Shift = 'f' | 'g' | null
export type Prefixo = 'STO' | 'RCL' | null
export type RegFin = 'N' | 'I' | 'PV' | 'PMT' | 'FV'

export interface Hp12cEstado {
  stack: [number, number, number, number]   // X, Y, Z, T
  lastX: number
  entry: string | null          // número sendo digitado (null = X já é um valor calculado)
  lift: boolean                 // próxima digitação empurra a pilha?
  regs: Record<'n' | 'i' | 'pv' | 'pmt' | 'fv', number>
  begin: boolean
  mem: number[]                 // memórias 0..9
  shift: Shift
  prefixo: Prefixo
  cf0: number
  fluxos: { v: number; count: number }[]
  decimals: number
  erro: string | null
}

export function estadoInicial(): Hp12cEstado {
  return {
    stack: [0, 0, 0, 0], lastX: 0, entry: null, lift: false,
    regs: { n: 0, i: 0, pv: 0, pmt: 0, fv: 0 }, begin: false, mem: Array(10).fill(0),
    shift: null, prefixo: null, cf0: 0, fluxos: [], decimals: 2, erro: null,
  }
}

const REG_KEY: Record<RegFin, keyof Hp12cEstado['regs']> = { N: 'n', I: 'i', PV: 'pv', PMT: 'pmt', FV: 'fv' }
const ehRegFin = (k: string): k is RegFin => k in REG_KEY
const MAX_FLUXOS = 5000

// ─────────────── Formatação do visor ───────────────
export function textoVisor(s: Hp12cEstado): string {
  if (s.erro) return s.erro
  if (s.entry != null) return s.entry.replace('.', ',')
  const x = s.stack[0]
  if (!Number.isFinite(x)) return 'Error 0'
  if (Math.abs(x) >= 1e10) return x.toExponential(5).replace('.', ',')
  const t = x.toFixed(s.decimals)
  return (Number(t) === 0 ? t.replace('-', '') : t).replace('.', ',')
}

// ─────────────── Helpers de pilha ───────────────
function comX(s: Hp12cEstado, x: number, lift = true): Hp12cEstado {
  return { ...s, stack: [x, s.stack[1], s.stack[2], s.stack[3]], entry: null, lift }
}
function empurrar(s: Hp12cEstado, x: number): Hp12cEstado {
  return { ...s, stack: [x, s.stack[0], s.stack[1], s.stack[2]], entry: null, lift: true }
}
function finalizar(s: Hp12cEstado): Hp12cEstado {
  if (s.entry == null) return s
  const x = parseFloat(s.entry)
  return { ...s, stack: [Number.isFinite(x) ? x : 0, s.stack[1], s.stack[2], s.stack[3]], entry: null, lift: true }
}
const falhar = (s: Hp12cEstado, msg: string): Hp12cEstado => ({ ...s, erro: msg, entry: null, shift: null, prefixo: null })

function binaria(s0: Hp12cEstado, op: (y: number, x: number) => number): Hp12cEstado {
  const s = finalizar(s0)
  const [x, y, z, t] = s.stack
  const r = op(y, x)
  if (!Number.isFinite(r)) return falhar(s, 'Error 0')
  return { ...s, lastX: x, stack: [r, z, t, t], lift: true }
}
function unaria(s0: Hp12cEstado, f: (x: number) => number): Hp12cEstado {
  const s = finalizar(s0)
  const x = s.stack[0], r = f(x)
  if (!Number.isFinite(r)) return falhar(s, 'Error 0')
  return { ...comX(s, r), lastX: x }
}

// ─────────────── Financeiro ───────────────
function compFin(s0: Hp12cEstado, reg: RegFin): Hp12cEstado {
  const s = finalizar(s0)
  const r = s.regs
  const inc: Incognita = reg
  const res = resolverFinanceira(inc, { pv: r.pv, pmt: r.pmt, fv: r.fv, n: r.n, taxaPct: r.i, inicio: s.begin })
  if (res.erro) return falhar(s, 'Error 5')
  let v = res.valor
  if (reg === 'N') v = Math.ceil(v - 1e-9)   // a HP-12C arredonda n para cima
  const chave = REG_KEY[reg]
  return { ...comX({ ...s, regs: { ...s.regs, [chave]: v } }, v) }
}
function guardarFin(s0: Hp12cEstado, reg: RegFin): Hp12cEstado {
  const s = finalizar(s0)
  return { ...s, regs: { ...s.regs, [REG_KEY[reg]]: s.stack[0] }, lift: true }
}

const expandir = (s: Hp12cEstado): number[] | null => {
  const arr = [s.cf0]
  for (const f of s.fluxos) {
    const c = Math.max(0, Math.floor(f.count))
    if (arr.length + c > MAX_FLUXOS) return null
    for (let k = 0; k < c; k++) arr.push(f.v)
  }
  return arr
}
const vpl = (cfs: number[], taxa: number) => cfs.reduce((a, cf, k) => a + cf / Math.pow(1 + taxa, k), 0)

function calcNpv(s0: Hp12cEstado): Hp12cEstado {
  const s = finalizar(s0), cfs = expandir(s)
  if (!cfs) return falhar(s, 'Error 6')
  const v = vpl(cfs, s.regs.i / 100)
  return comX({ ...s, regs: { ...s.regs, pv: v } }, v)
}

function calcIrr(s0: Hp12cEstado): Hp12cEstado {
  const s = finalizar(s0), cfs = expandir(s)
  if (!cfs) return falhar(s, 'Error 6')
  if (!cfs.some((c) => c > 0) || !cfs.some((c) => c < 0)) return falhar(s, 'Error 3')
  const f = (r: number) => vpl(cfs, r)
  const grade: number[] = []
  for (let r = -0.9; r < 1; r += 0.01) grade.push(Math.round(r * 100) / 100)
  for (let r = 1; r <= 20; r += 0.25) grade.push(r)
  let a = grade[0], fa = f(a)
  for (const b of grade.slice(1)) {
    const fb = f(b)
    if (Number.isFinite(fa) && Number.isFinite(fb) && fa !== 0 && (fa > 0) !== (fb > 0)) {
      let lo = a, hi = b, flo = fa
      for (let k = 0; k < 200; k++) {
        const m = (lo + hi) / 2, fm = f(m)
        if ((fm > 0) === (flo > 0)) { lo = m; flo = fm } else hi = m
      }
      const irr = ((lo + hi) / 2) * 100
      return comX({ ...s, regs: { ...s.regs, i: irr } }, irr)
    }
    a = b; fa = fb
  }
  return falhar(s, 'Error 3')
}

// AMORT: amortiza x pagamentos a partir do saldo em PV. X = juros pagos, Y = principal; PV passa a ser o novo saldo.
function calcAmort(s0: Hp12cEstado): Hp12cEstado {
  const s = finalizar(s0)
  const k = Math.floor(s.stack[0])
  if (!(k >= 1) || k > 1200) return falhar(s, 'Error 5')
  const i = s.regs.i / 100, pmt = s.regs.pmt
  let bal = s.regs.pv, juros = 0, principal = 0
  for (let p = 0; p < k; p++) {
    const base = s.begin ? bal + pmt : bal
    const jr = -base * i, pr = pmt - jr
    juros += jr; principal += pr; bal += pr
  }
  return {
    ...s, regs: { ...s.regs, pv: bal }, stack: [juros, principal, s.stack[2], s.stack[3]], entry: null, lift: true, lastX: s.stack[0],
  }
}

// ─────────────── Digitação ───────────────
function digitar(s: Hp12cEstado, tecla: string): Hp12cEstado {
  let base = s
  let entry = s.entry
  if (entry == null) {
    if (s.lift) base = empurrar(s, s.stack[0])      // empurra o X atual para Y
    entry = tecla === '.' ? '0.' : tecla
  } else if (tecla === '.') {
    if (entry.includes('.')) return s
    entry += '.'
  } else {
    if (entry.replace(/[-.]/g, '').length >= 10) return s
    entry = entry === '0' ? tecla : entry === '-0' ? `-${tecla}` : entry + tecla
  }
  const x = parseFloat(entry)
  return { ...base, entry, stack: [Number.isFinite(x) ? x : 0, base.stack[1], base.stack[2], base.stack[3]], lift: false }
}

// ─────────────── Tecla ───────────────
export type Tecla =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.'
  | 'CHS' | 'ENTER' | 'CLX' | '+' | '-' | '*' | '/'
  | 'N' | 'I' | 'PV' | 'PMT' | 'FV'
  | 'YX' | 'RECIP' | 'PCTT' | 'DPCT' | 'PCT' | 'RDN' | 'XY'
  | 'F' | 'G' | 'STO' | 'RCL'

const ehDigito = (k: string) => k.length === 1 && k >= '0' && k <= '9'

export function pressionar(estado: Hp12cEstado, tecla: Tecla): Hp12cEstado {
  // Após um erro, qualquer tecla só limpa o aviso.
  if (estado.erro) return { ...estado, erro: null, shift: null, prefixo: null }

  if (tecla === 'F') return { ...estado, shift: estado.shift === 'f' ? null : 'f' }
  if (tecla === 'G') return { ...estado, shift: estado.shift === 'g' ? null : 'g' }
  if (tecla === 'STO' || tecla === 'RCL') return { ...estado, prefixo: tecla, shift: null }

  const sh = estado.shift
  let s: Hp12cEstado = { ...estado, shift: null }

  // STO / RCL pendente
  if (s.prefixo) {
    const modo = s.prefixo
    s = { ...s, prefixo: null }
    if (ehDigito(tecla)) {
      const idx = Number(tecla)
      if (modo === 'STO') { const f = finalizar(s); const mem = [...f.mem]; mem[idx] = f.stack[0]; return { ...f, mem } }
      const f = finalizar(s)
      return f.lift ? empurrar(f, f.mem[idx]) : comX(f, f.mem[idx])
    }
    if (ehRegFin(tecla)) {
      const chave = REG_KEY[tecla]
      if (modo === 'STO') { const f = finalizar(s); return { ...f, regs: { ...f.regs, [chave]: f.stack[0] } } }
      const f = finalizar(s)
      return f.lift ? empurrar(f, f.regs[chave]) : comX(f, f.regs[chave])
    }
    return s   // tecla inválida cancela o prefixo
  }

  // Dígitos: com f definem as casas decimais; com g (7/8) escolhem BEGIN/END.
  if (ehDigito(tecla)) {
    if (sh === 'f') return { ...s, decimals: Number(tecla) }
    if (sh === 'g') {
      if (tecla === '7') return { ...s, begin: true }
      if (tecla === '8') return { ...s, begin: false }
      return s
    }
    return digitar(s, tecla)
  }
  if (tecla === '.') return sh ? s : digitar(s, tecla)

  switch (tecla) {
    case 'CHS': {
      if (s.entry != null) {
        const e = s.entry.startsWith('-') ? s.entry.slice(1) : `-${s.entry}`
        return { ...s, entry: e, stack: [parseFloat(e) || 0, s.stack[1], s.stack[2], s.stack[3]] }
      }
      return comX(s, -s.stack[0], s.lift)
    }
    case 'ENTER': { const f = finalizar(s); return { ...f, stack: [f.stack[0], f.stack[0], f.stack[1], f.stack[2]], lift: false } }
    case 'CLX': {
      if (sh === 'f') return { ...estadoInicial(), decimals: s.decimals }   // f CLEAR REG
      return { ...s, entry: null, stack: [0, s.stack[1], s.stack[2], s.stack[3]], lift: false }
    }
    case '+': return binaria(s, (y, x) => y + x)
    case '-': return binaria(s, (y, x) => y - x)
    case '*': return binaria(s, (y, x) => y * x)
    case '/': return binaria(s, (y, x) => (x === 0 ? NaN : y / x))
    case 'N': case 'I': case 'PV': case 'PMT': case 'FV': return teclaFin(s, tecla, sh)
    case 'YX': return sh === 'g' ? unaria(s, (x) => (x < 0 ? NaN : Math.sqrt(x))) : binaria(s, (y, x) => Math.pow(y, x))
    case 'RECIP': return sh === 'g' ? unaria(s, Math.exp) : unaria(s, (x) => (x === 0 ? NaN : 1 / x))
    case 'PCTT': return sh === 'g' ? unaria(s, (x) => (x <= 0 ? NaN : Math.log(x))) : percentual(s, 'T')
    case 'DPCT': return sh === 'g' ? unaria(s, (x) => x - Math.trunc(x)) : percentual(s, 'D')
    case 'PCT': return sh === 'g' ? unaria(s, Math.trunc) : percentual(s, 'P')
    case 'RDN': { const f = finalizar(s); const [x, y, z, t] = f.stack; return { ...f, stack: [y, z, t, x], lift: true } }
    case 'XY': {
      if (sh === 'f') return { ...s, regs: { ...s.regs, n: 0, i: 0, pv: 0, pmt: 0, fv: 0 } }   // f CLEAR FIN
      if (sh === 'g') { const f = finalizar(s); return empurrar(f, f.lastX) }                   // g LSTx
      const f = finalizar(s); const [x, y, z, t] = f.stack; return { ...f, stack: [y, x, z, t], lift: true }
    }
  }
  return s
}

function teclaFin(s: Hp12cEstado, tecla: RegFin, sh: Shift): Hp12cEstado {
  if (sh === 'g') {
    const f = finalizar(s)
    const x = f.stack[0]
    switch (tecla) {
      case 'N': return { ...f, ...comX({ ...f, regs: { ...f.regs, n: x * 12 } }, x * 12) }     // g 12×
      case 'I': return { ...comX({ ...f, regs: { ...f.regs, i: x / 12 } }, x / 12) }           // g 12÷
      case 'PV': return { ...f, cf0: x, fluxos: [], lift: true }                                // g CFo
      case 'PMT': return { ...f, fluxos: [...f.fluxos, { v: x, count: 1 }], lift: true }        // g CFj
      case 'FV': {                                                                              // g Nj
        if (!f.fluxos.length) return falhar(f, 'Error 6')
        const fl = [...f.fluxos]; fl[fl.length - 1] = { ...fl[fl.length - 1], count: x }
        return { ...f, fluxos: fl, lift: true }
      }
    }
  }
  if (sh === 'f') {
    switch (tecla) {
      case 'N': return calcAmort(s)
      case 'PV': return calcNpv(s)
      case 'PMT': { const f = finalizar(s); const p = Math.pow(10, f.decimals); return comX(f, Math.round(f.stack[0] * p) / p) }   // f RND
      case 'FV': return calcIrr(s)
      default: return s
    }
  }
  // Sem prefixo: digitou um número → guarda; senão → calcula.
  return s.entry != null ? guardarFin(s, tecla) : compFin(s, tecla)
}

function percentual(s0: Hp12cEstado, tipo: 'P' | 'D' | 'T'): Hp12cEstado {
  const s = finalizar(s0)
  const [x, y] = s.stack
  let r: number
  if (tipo === 'P') r = (y * x) / 100          // %
  else if (tipo === 'D') r = y === 0 ? NaN : ((x - y) / y) * 100   // Δ%
  else r = y === 0 ? NaN : (x / y) * 100       // %T
  if (!Number.isFinite(r)) return falhar(s, 'Error 0')
  return { ...comX(s, r), lastX: x }
}

// ─────────────── Sequências em texto (exemplos guiados e testes) ───────────────
const ALIAS: Record<string, Tecla> = {
  N: 'N', I: 'I', PV: 'PV', PMT: 'PMT', FV: 'FV', CHS: 'CHS', ENTER: 'ENTER', CLX: 'CLX',
  YX: 'YX', RECIP: 'RECIP', '1/X': 'RECIP', '%T': 'PCTT', PCTT: 'PCTT', 'Δ%': 'DPCT', 'D%': 'DPCT', DPCT: 'DPCT',
  '%': 'PCT', PCT: 'PCT', 'R↓': 'RDN', RDN: 'RDN', 'X<>Y': 'XY', 'X≷Y': 'XY', XY: 'XY',
  F: 'F', G: 'G', STO: 'STO', RCL: 'RCL', '+': '+', '-': '-', '*': '*', '×': '*', '/': '/', '÷': '/',
}

/** Converte "1000 CHS PV 12 n" em teclas. Números viram dígitos; lança erro em token desconhecido. */
export function sequenciaParaTeclas(texto: string): Tecla[] {
  const teclas: Tecla[] = []
  for (const tok of texto.trim().split(/\s+/).filter(Boolean)) {
    if (/^[0-9]*[.,]?[0-9]+$|^[0-9]+[.,]$/.test(tok)) {
      for (const ch of tok.replace(',', '.')) teclas.push(ch as Tecla)
      continue
    }
    const t = ALIAS[tok.toUpperCase()]
    if (!t) throw new Error(`Tecla desconhecida: ${tok}`)
    teclas.push(t)
  }
  return teclas
}

export function executarSequencia(estado: Hp12cEstado, texto: string): Hp12cEstado {
  return sequenciaParaTeclas(texto).reduce(pressionar, estado)
}

// ─────────────── Layout do teclado (estilo HP-12C) ───────────────
export interface DefTecla {
  id: Tecla | 'RS' | 'SST' | 'ON' | 'EEX' | 'SIGMA'
  label: string
  f?: string               // função dourada (acima da tecla)
  g?: string               // função azul (na face inferior)
  tipo?: 'f' | 'g' | 'enter'
  desabilitada?: boolean
}

// Ordem de leitura da grade de 10 colunas; ENTER ocupa 2 linhas (linhas 3 e 4, coluna 6).
export const TECLADO: DefTecla[] = [
  { id: 'N', label: 'n', f: 'AMORT', g: '12×' }, { id: 'I', label: 'i', g: '12÷' }, { id: 'PV', label: 'PV', f: 'NPV', g: 'CFo' },
  { id: 'PMT', label: 'PMT', f: 'RND', g: 'CFj' }, { id: 'FV', label: 'FV', f: 'IRR', g: 'Nj' }, { id: 'CHS', label: 'CHS' },
  { id: '7', label: '7', g: 'BEG' }, { id: '8', label: '8', g: 'END' }, { id: '9', label: '9' }, { id: '/', label: '÷' },

  { id: 'YX', label: 'yˣ', g: '√x' }, { id: 'RECIP', label: '1/x', g: 'eˣ' }, { id: 'PCTT', label: '%T', g: 'LN' },
  { id: 'DPCT', label: 'Δ%', g: 'FRAC' }, { id: 'PCT', label: '%', g: 'INTG' }, { id: 'EEX', label: 'EEX', desabilitada: true },
  { id: '4', label: '4' }, { id: '5', label: '5' }, { id: '6', label: '6' }, { id: '*', label: '×' },

  { id: 'RS', label: 'R/S', desabilitada: true }, { id: 'SST', label: 'SST', desabilitada: true }, { id: 'RDN', label: 'R↓' },
  { id: 'XY', label: 'x≷y', f: 'CLEAR FIN', g: 'LSTx' }, { id: 'CLX', label: 'CLx', f: 'CLEAR REG' },
  { id: 'ENTER', label: 'ENTER', tipo: 'enter' },
  { id: '1', label: '1' }, { id: '2', label: '2' }, { id: '3', label: '3' }, { id: '-', label: '−' },

  { id: 'ON', label: 'ON', desabilitada: true }, { id: 'F', label: 'f', tipo: 'f' }, { id: 'G', label: 'g', tipo: 'g' },
  { id: 'STO', label: 'STO' }, { id: 'RCL', label: 'RCL' },
  { id: '0', label: '0' }, { id: '.', label: '·' }, { id: 'SIGMA', label: 'Σ+', desabilitada: true }, { id: '+', label: '+' },
]
