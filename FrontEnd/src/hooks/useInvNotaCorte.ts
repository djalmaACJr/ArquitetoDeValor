// Nota de corte da regra "Comprar?" (arqvalor.usuarios.inv_nota_corte_compra).
// Preferência pessoal, lida/escrita direto via supabase client (exceção
// arqvalor.usuarios, como useInvPesos). NULL no banco = padrão do app.

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { qk } from '../lib/queryKeys'
import { useAuth } from './useAuth'
import { NOTA_CORTE_PADRAO } from '../lib/questionarioAtivos'

export function useInvNotaCorte() {
  const qc = useQueryClient()
  const { session } = useAuth()
  const uid = session?.user?.id ?? null

  const { data, isLoading: loading } = useQuery<number | null>({
    queryKey: qk.invNotaCorte(uid),
    queryFn: async () => {
      const { data, error } = await supabase
        .schema('arqvalor')
        .from('usuarios')
        .select('inv_nota_corte_compra')
        .eq('id', uid!)
        .single()
      if (error) throw error
      return data?.inv_nota_corte_compra != null ? Number(data.inv_nota_corte_compra) : null
    },
    enabled: !!uid,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  })

  const salvar = async (nota: number): Promise<{ ok: boolean; erro?: string }> => {
    if (!uid) return { ok: false, erro: 'Sessão expirada' }
    const { error } = await supabase
      .schema('arqvalor')
      .from('usuarios')
      .update({ inv_nota_corte_compra: nota })
      .eq('id', uid)
    if (error) return { ok: false, erro: error.message }
    await qc.invalidateQueries({ queryKey: qk.invNotaCorte(uid) })
    return { ok: true }
  }

  return { notaCorte: data ?? NOTA_CORTE_PADRAO, loading, salvar }
}
