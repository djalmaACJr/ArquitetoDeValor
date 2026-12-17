import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, apiMutate } from '../lib/api'
import { qk } from '../lib/queryKeys'
import { useAuth } from './useAuth'
import type { FeriadoLocal } from '../types'

export type CamposFeriadoLocal = Partial<Pick<FeriadoLocal, 'nome' | 'mes' | 'dia' | 'ano' | 'municipio' | 'ativo'>>
interface OpResult { ok: boolean; erro: string | null }

// Feriados municipais/estaduais que o usuário cadastra. Sempre os dele — módulo pessoal.
export function useFeriadosLocais(enabled = true) {
  const qc = useQueryClient()
  const { session } = useAuth()
  const uid = session?.user?.id ?? null

  const { data: feriados = [], isLoading: loading } = useQuery({
    queryKey: qk.feriadosLocais(uid),
    queryFn: async () => {
      const res = await apiFetch<FeriadoLocal[]>('/feriados_locais')
      // Função ainda não publicada (404): a Agenda segue só com os nacionais.
      if (res.status === 404 || res.status === 0) return []
      if (!res.ok) throw new Error(res.erro ?? 'Erro ao carregar feriados locais')
      return res.dados ?? []
    },
    staleTime: 60_000,
    retry: false,
    enabled: enabled && !!uid,
  })

  const invalidar = () => qc.invalidateQueries({ queryKey: qk.feriadosLocais(uid) })
  const resultado = async (p: Promise<{ ok: boolean; erro: string | null }>): Promise<OpResult> => {
    const res = await p
    if (res.ok) await invalidar()
    return { ok: res.ok, erro: res.erro }
  }

  return {
    feriados, loading,
    criar:  (c: CamposFeriadoLocal) => resultado(apiMutate('/feriados_locais', 'POST', c)),
    editar: (id: string, c: CamposFeriadoLocal) => resultado(apiMutate(`/feriados_locais/${id}`, 'PUT', c)),
    excluir: (id: string) => resultado(apiMutate(`/feriados_locais/${id}`, 'DELETE')),
  }
}
