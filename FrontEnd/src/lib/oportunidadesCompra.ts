// Oportunidades de compra (página Destaques): ativos com recomendação "Comprar"
// (mesma régua da coluna "Comprar?" de QuadroTipoAtivos: nota acima do corte e
// peso do ativo abaixo do ideal dele) E preço atual abaixo do preço médio pago. Função pura — sem rede.
import { recomendacaoCompra, idealPorAtivoDoTipo, NOTA_CORTE_PADRAO } from './questionarioAtivos'
import type { InvestimentoRankingAtivo, InvestimentoDashboardTipo } from '../types'

export interface OportunidadeCompra {
  ativo: InvestimentoRankingAtivo
  precoMedio: number
  precoAtual: number
  /** R$ que falta pra o ativo chegar à sua fatia ideal. */
  valorSugerido: number
}

export function calcularOportunidadesCompra(
  ativos: InvestimentoRankingAtivo[],
  tipos: InvestimentoDashboardTipo[],
  totalCarteira: number,
  notaCorte: number = NOTA_CORTE_PADRAO,
): OportunidadeCompra[] {
  const tipoPor = new Map(tipos.map((t) => [t.tipo_ativo, t]))

  // % ideal por ativo: a meta do TIPO rateada pela nota (ativo sem nota fica de
  // fora; sem nenhuma nota no tipo, divide igualmente) — igual a QuadroTipoAtivos.
  const porTipo = new Map<string, InvestimentoRankingAtivo[]>()
  for (const a of ativos) {
    if (a.quantidade <= 0) continue
    porTipo.set(a.tipo_ativo, [...(porTipo.get(a.tipo_ativo) ?? []), a])
  }
  const idealPct = new Map<string, number | null>()
  for (const [tipo, lista] of porTipo) {
    const meta = tipoPor.get(tipo as InvestimentoDashboardTipo['tipo_ativo'])?.percentual_ideal ?? 0
    for (const [id, v] of idealPorAtivoDoTipo(lista, meta)) idealPct.set(id, v)
  }

  const out: OportunidadeCompra[] = []
  for (const a of ativos) {
    if (a.quantidade <= 0) continue
    const rec = recomendacaoCompra(a.nota_usuario ?? null, a.participacao_pct, idealPct.get(a.ativo_id), notaCorte)
    if (rec?.recomendacao !== 'COMPRAR') continue
    const precoMedio = a.valor_custo / a.quantidade
    const precoAtual = a.valor_mercado / a.quantidade
    if (!(precoAtual < precoMedio)) continue

    const faltaAtivo = ((idealPct.get(a.ativo_id) ?? 0) / 100) * totalCarteira - a.valor_mercado
    out.push({ ativo: a, precoMedio, precoAtual, valorSugerido: Math.max(0, faltaAtivo) })
  }
  return out
}
