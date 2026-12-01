// Atualização monetária pelo IPCA — lib pura (sem rede/React).
//
// Convenção (a mesma da Calculadora do Cidadão do BCB, conferida contra ela): o período vai do mês
// inicial ao mês final, AMBOS INCLUSIVOS — o valor é do começo do mês inicial. De 12/2020 a 10/2026
// acumulam-se dez/2020..out/2026 (71 meses). O IPCA é mensal: só o mês/ano importa.

export interface PontoIpcaMensal { competencia: string; valor: number }   // valor = % no mês

export interface LinhaAtualizacao {
  competencia: string      // 'YYYY-MM'
  taxa: number             // IPCA do mês, %
  projetado: boolean       // true = mês ainda sem IPCA divulgado, estimado pela taxa de projeção
  acumuladoPct: number     // inflação acumulada desde a data inicial até este mês, %
  valor: number            // valor atualizado até este mês
}

export type ErroAtualizacao = 'SEM_SERIE' | 'PERIODO_INVERTIDO' | 'ANTES_DA_SERIE'

export interface ResultadoAtualizacao {
  erro?: ErroAtualizacao
  valorAtualizado: number
  diferenca: number
  fator: number
  inflacaoAcumuladaPct: number
  linhas: LinhaAtualizacao[]
  mesesProjetados: number
  /** Há meses do período sem IPCA divulgado e sem projeção: o resultado vai só até `ate`. */
  parcial: boolean
  /** Última competência efetivamente usada no cálculo. */
  ate: string
}

export const proximaCompetencia = (c: string): string => {
  const [y, m] = c.split('-').map(Number)
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}
export const competenciaAnterior = (c: string): string => {
  const [y, m] = c.split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

// 'YYYY-MM-DD' (ou 'YYYY-MM') → 'YYYY-MM'.
export const competenciaDe = (data: string): string => data.slice(0, 7)

// Média geométrica mensal dos últimos 12 meses (% ao mês) — taxa padrão para projetar meses sem dado.
export function mediaMensalUltimos12(serie: PontoIpcaMensal[]): number | null {
  const s = [...serie].sort((a, b) => a.competencia.localeCompare(b.competencia)).slice(-12)
  if (s.length < 12) return null
  const acum = s.reduce((a, p) => a * (1 + p.valor / 100), 1)
  return (Math.pow(acum, 1 / 12) - 1) * 100
}

export function atualizarValor(
  serie: PontoIpcaMensal[], valor: number, inicio: string, fim: string,
  opcoes: { projecaoMensalPct?: number | null } = {},
): ResultadoAtualizacao {
  const vazio = (erro: ErroAtualizacao): ResultadoAtualizacao => ({
    erro, valorAtualizado: valor, diferenca: 0, fator: 1, inflacaoAcumuladaPct: 0,
    linhas: [], mesesProjetados: 0, parcial: false, ate: inicio,
  })
  if (serie.length === 0) return vazio('SEM_SERIE')
  if (fim < inicio) return vazio('PERIODO_INVERTIDO')

  const taxas = new Map(serie.map((p) => [p.competencia, p.valor]))
  const ordenada = [...serie].sort((a, b) => a.competencia.localeCompare(b.competencia))
  const primeira = ordenada[0].competencia
  const ultima = ordenada[ordenada.length - 1].competencia
  if (inicio < primeira) return vazio('ANTES_DA_SERIE')

  const proj = opcoes.projecaoMensalPct ?? null
  const linhas: LinhaAtualizacao[] = []
  let fator = 1, mes = competenciaAnterior(inicio), parcial = false, projetados = 0
  while (mes < fim) {
    mes = proximaCompetencia(mes)
    const publicado = mes <= ultima
    if (!publicado && proj == null) { parcial = true; break }
    const taxa = publicado ? (taxas.get(mes) ?? 0) : (proj as number)   // mês sem dado dentro da série: 0%
    if (!publicado) projetados++
    fator *= 1 + taxa / 100
    linhas.push({ competencia: mes, taxa, projetado: !publicado, acumuladoPct: (fator - 1) * 100, valor: valor * fator })
  }
  return {
    valorAtualizado: valor * fator, diferenca: valor * fator - valor, fator,
    inflacaoAcumuladaPct: (fator - 1) * 100, linhas, mesesProjetados: projetados, parcial,
    ate: linhas.length ? linhas[linhas.length - 1].competencia : inicio,
  }
}

export interface GrupoAno {
  ano: string
  linhas: LinhaAtualizacao[]
  ipcaAnoPct: number       // IPCA composto dos meses do ano que entram no período
  acumuladoPct: number     // inflação acumulada desde o início até o fim do ano
  valor: number            // valor atualizado ao fim do ano
  projetados: number       // meses do ano que são projeção
}

// Agrupa as linhas mês a mês por ano (ordem cronológica).
export function agruparPorAno(linhas: LinhaAtualizacao[]): GrupoAno[] {
  const grupos: GrupoAno[] = []
  for (const l of linhas) {
    const ano = l.competencia.slice(0, 4)
    let g = grupos[grupos.length - 1]
    if (!g || g.ano !== ano) { g = { ano, linhas: [], ipcaAnoPct: 0, acumuladoPct: 0, valor: 0, projetados: 0 }; grupos.push(g) }
    g.linhas.push(l)
  }
  for (const g of grupos) {
    g.ipcaAnoPct = (g.linhas.reduce((a, l) => a * (1 + l.taxa / 100), 1) - 1) * 100
    const ult = g.linhas[g.linhas.length - 1]
    g.acumuladoPct = ult.acumuladoPct
    g.valor = ult.valor
    g.projetados = g.linhas.filter((l) => l.projetado).length
  }
  return grupos
}
