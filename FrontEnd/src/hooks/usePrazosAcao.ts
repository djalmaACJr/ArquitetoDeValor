import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, apiMutate } from '../lib/api'
import { qk } from '../lib/queryKeys'
import { useAuth } from './useAuth'
import { useEmEspacoDeAgregado } from './useEspacoAtivo'

export interface PrazoAcao {
  chave: string; ativo_id: string; ticker: string; prazo: string
  tipo: 'CUSTO_MEDIO' | 'PREFERENCIA'
  titulo: string; fazer: string; consequencia: string; url_documento: string | null
}

// Prazos que exigem ação do usuário. Sempre os próprios (nada no espaço de um dono).
export function usePrazosAcao() {
  const uid = useAuth().session?.user?.id ?? null
  const emAgregado = useEmEspacoDeAgregado()
  const qc = useQueryClient()
  const { data = [] } = useQuery({
    queryKey: qk.invPrazos(uid),
    queryFn: async () => {
      const res = await apiFetch<PrazoAcao[]>('/investimentos/prazos')
      if (!res.ok) throw new Error(res.erro ?? 'Erro ao carregar prazos')
      return res.dados ?? []
    },
    enabled: !!uid && !emAgregado,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  })
  const marcar = useMutation({
    mutationFn: async (chave: string) => {
      const res = await apiMutate('/investimentos/prazos', 'POST', { chave })
      if (!res.ok) throw new Error(res.erro ?? 'Erro ao marcar')
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.invPrazos(uid) }),
  })
  return { prazos: emAgregado ? [] : data, marcarFeito: marcar.mutate, marcando: marcar.isPending }
}
