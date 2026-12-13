// src/lib/utils.ts

// ── Meses ─────────────────────────────────────────────────────────────────────
// Único array de meses abreviados pt-BR — usado por utils, CalendarioDashboard,
// MonthPicker e quem mais precisar.
export const MESES_ABREV = [
  'Jan','Fev','Mar','Abr','Mai','Jun',
  'Jul','Ago','Set','Out','Nov','Dez',
] as const

// ── Formatação de moeda — instância singleton (performance) ───────────────────
const _BRL = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
})
export function formatBRL(value: number): string {
  return _BRL.format(value)
}

const _USD = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
})
export function formatUSD(value: number): string {
  return _USD.format(value)
}

// Formata na moeda NATIVA do ativo de investimento (posições e operações são
// gravadas na moeda do ativo — ex.: USD para stocks/ETFs internacionais).
export function formatMoeda(value: number, moeda?: string | null): string {
  return (moeda ?? 'BRL').toUpperCase() === 'BRL' ? formatBRL(value) : formatUSD(value)
}

// Parse de string no formato BR ("1.234,56" → 1234.56). Aceita também
// formato direto ("1234.56"). Retorna 0 quando não consegue interpretar.
export function parsearValorBR(v: string): number {
  return parseFloat(v.replace(/\./g, '').replace(',', '.')) || 0
}

// ── Datas ─────────────────────────────────────────────────────────────────────
export function formatData(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y.slice(2)}`
}

/**
 * Estima a idade (anos completos) a partir de uma data de nascimento ISO
 * ("YYYY-MM-DD" — normalmente com dia 01, já que só guardamos mês/ano).
 * Retorna null quando a data é vazia/ inválida.
 */
export function estimarIdade(dataNascimento: string | null | undefined): number | null {
  if (!dataNascimento) return null
  const [y, m, d] = dataNascimento.split('-').map(Number)
  if (!y || !m) return null
  const hoje = new Date()
  let idade = hoje.getFullYear() - y
  // Ainda não fez aniversário este ano → subtrai 1.
  const mesAtual = hoje.getMonth() + 1
  const diaAtual = hoje.getDate()
  if (mesAtual < m || (mesAtual === m && diaAtual < (d || 1))) idade -= 1
  return idade >= 0 && idade <= 130 ? idade : null
}

/**
 * Formata "YYYY-MM" como label de mês.
 * @param formato 'curto'  → "Abr/26"  (padrão, para gráficos/selects)
 *                'longo'  → "Abril/2026" (para cabeçalhos)
 *                'label'  → "Terça-feira, 14/04/2026" (para agrupamento de lista)
 */
export function mesLabel(
  mes: string,
  formato: 'curto' | 'longo' | 'label' = 'curto'
): string {
  const [yStr, mStr] = mes.split('-')
  const y = parseInt(yStr, 10)
  const m = parseInt(mStr, 10)

  if (Number.isNaN(y) || Number.isNaN(m)) return mes  // fallback seguro

  const date = new Date(y, m - 1, 1)

  if (formato === 'curto') {
    return `${MESES_ABREV[m - 1]}/${String(y).slice(2)}`
  }
  if (formato === 'longo') {
    const nome = date.toLocaleDateString('pt-BR', { month: 'long' })
    return `${nome.charAt(0).toUpperCase()}${nome.slice(1)}/${y}`
  }
  // 'label' — para cabeçalho de grupo de data na lista de lançamentos
  const label = date.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function mesAtual(): string {
  return dataParaYM(new Date())
}

// Converte um Date em string "YYYY-MM-DD" no fuso LOCAL (não UTC).
//
// REGRA DE OURO: NUNCA usar `<date>.toISOString().slice(0, 10)` para
// representar uma data civil — toISOString devolve UTC e em UTC-3 (BR)
// vira o dia seguinte a partir das 21h local. Use SEMPRE esta função
// (ou `hojeLocal()` quando o Date é `new Date()`).
export function dataParaYMD(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Mesmo formato, mas para o ano-mês "YYYY-MM".
export function dataParaYM(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

// Data de hoje no fuso LOCAL no formato YYYY-MM-DD.
export function hojeLocal(): string {
  return dataParaYMD(new Date())
}

// Avança/retrocede `delta` meses sobre "YYYY-MM". Retorna nova string "YYYY-MM".
export function proximoMes(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

// Última data (YYYY-MM-DD) do mês "YYYY-MM".
export function ultimoDiaMes(ym: string): string {
  const [y, m] = ym.split('-').map(Number)
  return dataParaYMD(new Date(y, m, 0)) // dia 0 do mês seguinte = último dia do mês atual
}

// Última data (YYYY-MM-DD) do mês anterior a "YYYY-MM". Útil para
// calcular saldo-base usado por Dashboard / Extrato.
export function ultimoDiaMesAnterior(ym: string): string {
  const [y, m] = ym.split('-').map(Number)
  return dataParaYMD(new Date(y, m - 1, 0))
}

export function mesesDisponiveis(qtd = 12): string[] {
  const meses: string[] = []
  const d = new Date()
  for (let i = 0; i < qtd; i++) {
    meses.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
    d.setMonth(d.getMonth() - 1)
  }
  return meses
}

export function clsx(...classes: (string | boolean | undefined | null)[]): string {
  return classes.filter(Boolean).join(' ')
}

// ── Grupos de conta ───────────────────────────────────────────────────────────
export type GrupoConta = {
  label: string
  tipos: string[]
  cor: string
}

export const GRUPOS_CONTA: GrupoConta[] = [
  { label: 'Corrente / Remunerada',     tipos: ['CORRENTE', 'REMUNERACAO'],  cor: '#00c896' },
  { label: 'Cartão de crédito',         tipos: ['CARTAO'],                   cor: '#ff6b4a' },
  { label: 'Investimento / Carteira',   tipos: ['INVESTIMENTO', 'CARTEIRA'], cor: '#00c896' },
]

export const CORES_CATEGORIA = [
  '#7F77DD', '#00c896', '#ff6b4a', '#f0b429', '#4da6ff', '#888780', '#D85A30', '#1D9E75',
]

// ── Status de transação — labels, cores e opções de filtro ────────────────────
export const STATUS_LABEL: Record<string, string> = {
  PAGO:     'Pago',
  PENDENTE: 'Pendente',
  PROJECAO: 'Projeção',
}

export const STATUS_COR: Record<string, string> = {
  PAGO:     '#00c896',
  PENDENTE: '#4da6ff',
  PROJECAO: '#f0b429',
}

export const STATUS_BG: Record<string, string> = {
  PAGO:     'rgba(0,200,150,.12)',
  PENDENTE: 'rgba(77,166,255,.12)',
  PROJECAO: 'rgba(240,180,41,.12)',
}

export const STATUS_OPCOES: { value: string; label: string; cor: string }[] = [
  { value: 'PAGO',     label: 'Pago',     cor: '#00c896' },
  { value: 'PENDENTE', label: 'Pendente', cor: '#4da6ff' },
  { value: 'PROJECAO', label: 'Projeção', cor: '#f0b429' },
]

/** Dia (YYYY-MM-DD) no fuso de Brasília de um timestamp; data sem hora volta como está. */
export function diaBR(iso: string | null | undefined): string | null {
  if (!iso) return null
  if (iso.length === 10) return iso
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
}
