// Notícias ligadas à carteira (GET /investimentos/noticias). Respeita o espaço
// ativo, como o resto de Investimentos. Nada é gravado: só cache em memória.

import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '../lib/api'
import { qk } from '../lib/queryKeys'
import { useContextoUserId } from './useEspacoAtivo'
import type { RespostaNoticias } from '../types'

export function useNoticias() {
  const uid = useContextoUserId()
  const q = useQuery({
    queryKey: qk.noticias(uid),
    queryFn: async () => {
      const res = await apiFetch<RespostaNoticias>('/investimentos/noticias')
      if (!res.ok || !res.dados) throw new Error(res.erro ?? 'Erro ao carregar notícias')
      return res.dados
    },
    enabled: !!uid,
    staleTime: 15 * 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  })
  return {
    noticias: q.data?.noticias ?? [], falhas: q.data?.falhas ?? 0,
    loading: q.isLoading, atualizando: q.isFetching,
    erro: q.error ? (q.error as Error).message : null,
    atualizar: () => q.refetch(),
  }
}
