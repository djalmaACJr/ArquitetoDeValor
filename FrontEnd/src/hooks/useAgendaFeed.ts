import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, apiMutate } from '../lib/api'
import { qk } from '../lib/queryKeys'
import { useAuth } from './useAuth'

interface Feed { url: string | null }

// Link secreto de assinatura da Agenda (ICS) para Google Agenda / Outlook.
// Sempre do próprio usuário — nunca honra o espaço de um agregado.
export function useAgendaFeed(enabled = true) {
  const qc = useQueryClient()
  const { session } = useAuth()
  const uid = session?.user?.id ?? null
  const chave = qk.agendaFeed(uid)

  const { data, isLoading: loading, error } = useQuery({
    queryKey: chave,
    queryFn: async () => {
      const res = await apiFetch<Feed>('/agenda_feed/link')
      if (!res.ok) throw new Error(res.erro ?? 'Erro ao carregar o link da agenda')
      return res.dados?.url ?? null
    },
    staleTime: 60_000,
    retry: false,
    enabled: enabled && !!uid,
  })

  const gerar = useMutation({
    mutationFn: async () => {
      const res = await apiMutate<Feed>('/agenda_feed/link', 'POST')
      if (!res.ok) throw new Error(res.erro ?? 'Erro ao gerar o link')
      return res.dados?.url ?? null
    },
    onSuccess: url => qc.setQueryData(chave, url),
  })

  const desativar = useMutation({
    mutationFn: async () => {
      const res = await apiMutate('/agenda_feed/link', 'DELETE')
      if (!res.ok) throw new Error(res.erro ?? 'Erro ao desativar o link')
    },
    onSuccess: () => qc.setQueryData(chave, null),
  })

  return {
    url: data ?? null,
    loading,
    error: error ? (error as Error).message : null,
    gerar: gerar.mutateAsync,
    desativar: desativar.mutateAsync,
    ocupado: gerar.isPending || desativar.isPending,
  }
}
