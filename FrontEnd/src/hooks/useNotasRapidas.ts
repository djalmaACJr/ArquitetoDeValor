// src/hooks/useNotasRapidas.ts
// "Notas rápidas" — post-it flutuante disponível em qualquer página, fora
// de qualquer mural (components/ui/NotasRapidasFlutuante.tsx). Lista plana
// por usuário, sem hierarquia. 100% pessoal (sem usuários agregados), mesmo
// padrão de useMurais.
import { useQueryClient, useQuery } from '@tanstack/react-query'
import { apiFetch, apiMutate } from '../lib/api'
import { qk } from '../lib/queryKeys'
import { useContextoUserId } from './useEspacoAtivo'
import type { NotaRapida } from '../types'

export type { NotaRapida }

interface OpResult<T = void> { ok: boolean; dados: T | null; erro: string | null }

const SEM_NOTAS: NotaRapida[] = []

async function fetchNotasRapidas(): Promise<NotaRapida[]> {
  const res = await apiFetch<NotaRapida[]>('/notas_rapidas')
  if (!res.ok) throw new Error(res.erro ?? 'Erro ao carregar notas rápidas')
  return res.dados ?? []
}

/** `ativo`: só busca as notas quando o painel está aberto. */
export function useNotasRapidas(ativo = true) {
  const qc  = useQueryClient()
  const uid = useContextoUserId()

  const { data: notas = SEM_NOTAS, isLoading: loading, error } = useQuery({
    queryKey: qk.notasRapidas(uid),
    queryFn:  fetchNotasRapidas,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    enabled: !!uid && ativo,
  })

  const invalidar = () => qc.invalidateQueries({ queryKey: qk.notasRapidas(uid) })

  const criar = async (texto: string, cor?: string): Promise<OpResult<NotaRapida>> => {
    const res = await apiMutate<NotaRapida>('/notas_rapidas', 'POST', { texto, cor })
    if (res.ok) await invalidar()
    return { ok: res.ok, dados: res.dados, erro: res.erro }
  }

  const editar = async (id: string, payload: { texto?: string; cor?: string; altura?: number | null }): Promise<OpResult<NotaRapida>> => {
    const res = await apiMutate<NotaRapida>(`/notas_rapidas/${id}`, 'PUT', payload)
    if (res.ok) await invalidar()
    return { ok: res.ok, dados: res.dados, erro: res.erro }
  }

  const excluir = async (id: string): Promise<OpResult> => {
    const res = await apiMutate(`/notas_rapidas/${id}`, 'DELETE')
    if (res.ok) await invalidar()
    return { ok: res.ok, dados: null, erro: res.erro }
  }

  return { notas, loading, error: error ? (error as Error).message : null, criar, editar, excluir }
}
