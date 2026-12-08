import { useQueryClient } from '@tanstack/react-query'
import { apiMutate, type OpResult } from '../lib/api'
import { useContextoUserId, useEmEspacoDeAgregado } from './useEspacoAtivo'
import { qk } from '../lib/queryKeys'
import type { ResumoSnapshotAuto } from './useInvestimentosHistorico'

export interface CriarTransferenciaAtivoInput {
  ativo_origem_id:    string
  conta_origem_id:    string
  ativo_destino_id:   string
  conta_destino_id?:  string
  quantidade_saida?:  number   // padrão: posição inteira
  quantidade_entrada: number
  custo_total?:       number   // padrão: qtd saída × preço médio (custo carregado, sem ganho/perda)
  data_operacao:      string
  // liquidação: valor próprio da saída (padrão = custo) e dinheiro recebido
  valor_saida?:       number
  caixa?:             { valor: number; data: string; categoria_id: string }
}

export interface TransferenciaAtivoCriada {
  id_par_transferencia: string
  custo_transferido:    number
}

// `avisoCotacao`: preenchido quando o snapshot rodou mas a fonte de preço
// (brapi/Yahoo) não tinha cotação pra algum ticker envolvido — comum num
// ticker recém-trocado/listado (ex.: RBRR11 → PCIP11 no dia da conversão).
// "Valor de mercado" fica provisório (igual ao custo) até a fonte indexar.
export interface ResultadoTransferencia extends OpResult<TransferenciaAtivoCriada> {
  avisoCotacao?: string
}

// Migra posição de um ativo para outro carregando o custo (liquidação com
// entrega de cotas, incorporação, troca de ticker). Ver BUSINESS_RULES.md.
export function useTransferenciaAtivo() {
  const qc  = useQueryClient()
  const uid = useContextoUserId()
  const emEspacoAgregado = useEmEspacoDeAgregado()

  const invalidarBase = async () => {
    await qc.invalidateQueries({ queryKey: qk.invAtivosPref(uid) })
    await qc.invalidateQueries({ queryKey: qk.invOperacoesPref(uid) })
    await qc.invalidateQueries({ queryKey: qk.invPosicoesPref(uid) })
    await qc.invalidateQueries({ queryKey: qk.invDashboardPref(uid) })
    await qc.invalidateQueries({ queryKey: qk.invRankingPref(uid) })
    await qc.invalidateQueries({ queryKey: qk.invHistoricoPref(uid) })
  }

  // O snapshot do mês corrente (base de "Valor de mercado"/vw_inv_ultimo_mercado
  // e do gráfico "Evolução mensal") só era regravado pelo cron diário ou ao
  // abrir Investimentos — mesmo problema já resolvido em
  // useInvestimentosOperacoes, mas esta rota tinha ficado de fora: o destino
  // de uma transferência (às vezes um ativo recém-criado, sem NENHUM snapshot
  // ainda) ficava com "Valor de mercado" nulo até o dia seguinte. Nunca no
  // espaço de um dono: a rota grava sob o usuário autenticado de verdade, não
  // sob o contexto ativo. Aguarda o resultado (em vez de só disparar e
  // esquecer) pra poder avisar quando a fonte de preço não tinha o ticker.
  const atualizarSnapshotMes = async (): Promise<string | undefined> => {
    if (emEspacoAgregado) return undefined
    const r = await apiMutate<ResumoSnapshotAuto>('/investimentos/snapshot-auto', 'POST', {})
    if (!r.ok) return undefined
    await qc.invalidateQueries({ queryKey: qk.invHistoricoPref(uid) })
    await qc.invalidateQueries({ queryKey: qk.invDashboardPref(uid) })
    await qc.invalidateQueries({ queryKey: qk.invRankingPref(uid) })
    const ignorados = r.dados?.ignorados ?? []
    if (ignorados.length === 0) return undefined
    return `Valor de mercado ainda provisório: ${ignorados.map((i) => `${i.ticker} (${i.motivo})`).join(', ')}.`
  }

  const criar = async (payload: CriarTransferenciaAtivoInput): Promise<ResultadoTransferencia> => {
    const res = await apiMutate<TransferenciaAtivoCriada>('/investimentos/transferencias-ativo', 'POST', payload)
    if (!res.ok) return { ok: false, dados: null, erro: res.erro }
    await invalidarBase()
    const avisoCotacao = await atualizarSnapshotMes()
    return { ok: true, dados: res.dados, erro: null, avisoCotacao }
  }

  const excluir = async (idPar: string): Promise<OpResult> => {
    const res = await apiMutate(`/investimentos/transferencias-ativo/${idPar}`, 'DELETE')
    if (res.ok) { await invalidarBase(); await atualizarSnapshotMes() }
    return { ok: res.ok, dados: null, erro: res.erro }
  }

  return { criar, excluir }
}
