// src/hooks/useCompras.ts
//
// Assistente de compras: endereços de entrega e pesquisas de preço (APIs das lojas integradas e/ou a
// IA do próprio usuário procurando na internet). Módulo 100% pessoal — sem contexto de agregado. A pesquisa pode levar
// de 30 s a 2 min; enquanto houver uma EXECUTANDO a lista é atualizada sozinha.

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, apiMutate } from '../lib/api'
import { qk } from '../lib/queryKeys'
import { useAuth } from './useAuth'
import type { EnderecoEntrega, CriteriosCompra, PesquisaCompra, PontoHistoricoCompra } from '../types'

/** Fontes que a pesquisa deste usuário vai consultar. */
export interface FontesCompra { mercadolivre: boolean; amazon: boolean; ia: boolean }

export type CamposEndereco = Partial<Omit<EnderecoEntrega, 'id'>>

export function useEnderecosEntrega() {
  const { session } = useAuth()
  const qc = useQueryClient()
  const uid = session?.user?.id ?? null

  const { data, isLoading } = useQuery({
    queryKey: qk.enderecosEntrega(uid),
    queryFn: async (): Promise<EnderecoEntrega[]> => {
      const res = await apiFetch<EnderecoEntrega[]>('/compras/enderecos')
      if (!res.ok) throw new Error(res.erro ?? 'Erro ao carregar os endereços')
      return res.dados ?? []
    },
    enabled: !!uid,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  })

  const depois = async <T,>(p: Promise<T & { ok: boolean }>) => {
    const res = await p
    if (res.ok) await qc.invalidateQueries({ queryKey: qk.enderecosEntrega(uid) })
    return res
  }

  return {
    enderecos: data ?? [],
    loading: isLoading,
    criar:   (campos: CamposEndereco) => depois(apiMutate<EnderecoEntrega>('/compras/enderecos', 'POST', campos)),
    editar:  (id: string, campos: CamposEndereco) => depois(apiMutate<EnderecoEntrega>(`/compras/enderecos/${id}`, 'PUT', campos)),
    excluir: (id: string) => depois(apiMutate<{ ok: boolean }>(`/compras/enderecos/${id}`, 'DELETE')),
  }
}

export function useFontesCompra() {
  const { session } = useAuth()
  const uid = session?.user?.id ?? null
  const { data } = useQuery({
    queryKey: qk.comprasFontes(uid),
    queryFn: async (): Promise<FontesCompra> => {
      const res = await apiFetch<FontesCompra>('/compras/fontes')
      if (!res.ok || !res.dados) throw new Error(res.erro ?? 'Erro ao consultar as fontes')
      return res.dados
    },
    enabled: !!uid,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  })
  return data ?? null
}

/** Preços de cada execução de uma pesquisa, em ordem do tempo (só busca quando `ativo`). */
export function useHistoricoPrecos(pesquisaId: string, ativo: boolean) {
  const { session } = useAuth()
  const uid = session?.user?.id ?? null
  const { data, isLoading, error } = useQuery({
    queryKey: qk.comprasHistorico(uid, pesquisaId),
    queryFn: async (): Promise<PontoHistoricoCompra[]> => {
      const res = await apiFetch<PontoHistoricoCompra[]>(`/compras/pesquisas/${pesquisaId}/historico`)
      if (!res.ok) throw new Error(res.erro ?? 'Erro ao carregar o histórico de preços')
      return res.dados ?? []
    },
    enabled: !!uid && ativo,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  })
  return { pontos: data ?? [], loading: isLoading, erro: error ? (error as Error).message : null }
}

export function usePesquisasCompra() {
  const { session } = useAuth()
  const qc = useQueryClient()
  const uid = session?.user?.id ?? null

  const { data, isLoading } = useQuery({
    queryKey: qk.comprasPesquisas(uid),
    queryFn: async (): Promise<PesquisaCompra[]> => {
      const res = await apiFetch<PesquisaCompra[]>('/compras/pesquisas')
      if (!res.ok) throw new Error(res.erro ?? 'Erro ao carregar as pesquisas')
      return res.dados ?? []
    },
    enabled: !!uid,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    refetchInterval: q => (q.state.data?.some(p => p.status === 'EXECUTANDO') ? 5000 : false),
  })

  const recarregar = () => qc.invalidateQueries({ queryKey: qk.comprasPesquisas(uid) })

  /** Cria a pesquisa (a entrevista). Não executa: chame `executar` em seguida. */
  const criar = async (campos: CriteriosCompra & { endereco_id: string }) => {
    const res = await apiMutate<PesquisaCompra>('/compras/pesquisas', 'POST', campos)
    if (res.ok) await recarregar()
    return res
  }

  /** Consulta as lojas integradas e/ou a IA do usuário (que usa a chave dele). Pode levar até ~2 min. */
  const executar = async (id: string) => {
    const res = await apiMutate<PesquisaCompra>(`/compras/pesquisas/${id}/executar`, 'POST')
    await recarregar() // erro também muda o status da pesquisa
    qc.invalidateQueries({ queryKey: ['compras-historico'] }) // nova execução = novo ponto no gráfico
    return res
  }

  const excluir = async (id: string) => {
    const res = await apiMutate<{ ok: boolean }>(`/compras/pesquisas/${id}`, 'DELETE')
    if (res.ok) await recarregar()
    return res
  }

  return { pesquisas: data ?? [], loading: isLoading, criar, executar, excluir }
}
