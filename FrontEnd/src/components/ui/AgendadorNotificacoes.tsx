// App Android: a cada abertura, reagenda no aparelho os avisos dos próximos dias.
import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { useQueries } from '@tanstack/react-query'
import { useAuth } from '../../hooks/useAuth'
import { useContas } from '../../hooks/useContas'
import { useDividendos } from '../../hooks/useDividendos'
import { useLembretes } from '../../hooks/useLembretes'
import { fetchTransacoesMes, TRANSACOES_MES_STALE } from '../../hooks/useLancamentos'
import { agendarNoAparelho, assinarPreferencia, horaDoAviso, notificacoesLigadas, tiposMarcados } from '../../lib/notificacoes'
import { qk } from '../../lib/queryKeys'
import { hojeLocal, mesAtual, proximoMes } from '../../lib/utils'
import { montarAvisos } from '../../../../supabase/functions/_shared/avisos'

const DIAS = 21

// Montado pelo AppLayout só no app e fora do espaço de agregado, então os hooks
// devolvem os dados do próprio usuário.
export default function AgendadorNotificacoes() {
  const { session } = useAuth()
  const uid = session?.user?.id ?? null
  const ligadas = useSyncExternalStore(assinarPreferencia, () => !!uid && notificacoesLigadas(uid))
  const tipos = useSyncExternalStore(assinarPreferencia, () => (uid ? tiposMarcados(uid).join() : ''))
  const hora = useSyncExternalStore(assinarPreferencia, () => (uid ? horaDoAviso(uid) : 9))

  const { contas, loading: carregandoContas } = useContas()
  const { dividendos, loading: carregandoDiv } = useDividendos({}, { enabled: ligadas })
  const { lembretes, loading: carregandoLemb } = useLembretes({ enabled: ligadas })
  const mes = mesAtual()
  const consultas = useQueries({
    queries: [mes, proximoMes(mes, 1)].map((m) => ({
      queryKey: qk.transacoesMes(uid, m),
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchTransacoesMes(m, signal),
      staleTime: TRANSACOES_MES_STALE,
      enabled: ligadas,
    })),
  })
  const pronto = !carregandoContas && !carregandoDiv && !carregandoLemb && consultas.every((q) => q.isSuccess)
  const despesas = consultas.flatMap((q) => q.data ?? [])
  // Só reagenda quando o conteúdo muda.
  const avisos = pronto && ligadas ? JSON.stringify(montarAvisos({
    contas: contas.filter((c) => c.ativa).map((c) => ({
      id: c.conta_id, nome: c.nome, tipo: c.tipo, dia_pagamento: c.dia_pagamento, saldo: c.saldo_atual,
    })),
    despesas,
    datasCom: dividendos.flatMap((d) => d.data_com ? [{ data_com: d.data_com, ticker: d.inv_ativos?.ticker ?? 'ativo' }] : []),
    proventos: dividendos.map((d) => ({
      data_pagamento: d.data_pagamento, valor: d.valor, ticker: d.inv_ativos?.ticker ?? 'ativo',
    })),
    lembretes,
  }, hojeLocal(), DIAS).filter((a) => tipos.split(',').includes(a.tipo))) : null

  const lista = useMemo(() => (avisos === null ? null : JSON.parse(avisos)), [avisos])
  useEffect(() => {
    // Desligadas (ou outro usuário no aparelho): limpa o que estava agendado.
    if (!uid) return
    if (!ligadas) { void agendarNoAparelho([]).catch(() => {}); return }
    if (lista) void agendarNoAparelho(lista, hora).catch(() => {})
  }, [uid, ligadas, lista, hora])

  return null
}
