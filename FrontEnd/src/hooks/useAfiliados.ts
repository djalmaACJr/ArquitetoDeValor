// src/hooks/useAfiliados.ts
//
// Links de afiliados por marketplace (configuração GLOBAL do sistema). Qualquer
// usuário autenticado lê; só admin grava (RLS de config_afiliados + 403 da Edge
// Function `afiliados`). Edição em AdminAfiliadosPage; leitura pelo futuro módulo
// de pesquisa de preços.

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, apiMutate } from '../lib/api'
import { qk } from '../lib/queryKeys'
import { useAuth } from './useAuth'

export interface ConfigAfiliado {
  marketplace:   string
  identificador: string | null
  modelo_link:   string | null
  ativo:         boolean
  peso:          number
  atualizado_em: string
}

export type CamposAfiliado = Partial<Pick<ConfigAfiliado, 'identificador' | 'modelo_link' | 'ativo' | 'peso'>>

export function useAfiliados(enabled = true) {
  const { session } = useAuth()
  const qc = useQueryClient()
  const uid = session?.user?.id ?? null

  const { data, isLoading, error } = useQuery({
    queryKey: qk.afiliados(uid),
    queryFn: async (): Promise<ConfigAfiliado[]> => {
      const res = await apiFetch<ConfigAfiliado[]>('/afiliados')
      if (!res.ok) throw new Error(res.erro ?? 'Erro ao carregar os links de afiliados')
      return res.dados ?? []
    },
    enabled: !!uid && enabled,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  })

  const salvar = async (marketplace: string, campos: CamposAfiliado) => {
    const res = await apiMutate<ConfigAfiliado>(`/afiliados/${marketplace}`, 'PUT', campos)
    if (res.ok) await qc.invalidateQueries({ queryKey: qk.afiliados(uid) })
    return res
  }

  const remover = async (marketplace: string) => {
    const res = await apiMutate<{ ok: boolean }>(`/afiliados/${marketplace}`, 'DELETE')
    if (res.ok) await qc.invalidateQueries({ queryKey: qk.afiliados(uid) })
    return res
  }

  return { configs: data ?? [], loading: isLoading, erro: error, salvar, remover }
}
