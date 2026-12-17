import { useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, apiMutate } from '../lib/api'
import { qk } from '../lib/queryKeys'
import { lerIcs, type EventoImportado } from '../lib/ics'
import { useAuth } from './useAuth'
import type { AgendaExterna } from '../types'

export type CamposAgendaExterna = Partial<Pick<AgendaExterna, 'nome' | 'url' | 'cor' | 'ativo'>>
interface OpResult { ok: boolean; erro: string | null }
interface RespostaEventos { id: string; nome: string; cor: string; ics?: string; erro?: string }

export interface AgendaExternaLida {
  id: string; nome: string; cor: string
  eventos: EventoImportado[]
  erro?: string
}

// Agendas do Google/Outlook que o usuário assinou por endereço ICS (só leitura). Sempre as dele — módulo pessoal.
export function useAgendasExternas(enabled = true) {
  const qc = useQueryClient()
  const { session } = useAuth()
  const uid = session?.user?.id ?? null

  const { data: agendas = [], isLoading: loading } = useQuery({
    queryKey: qk.agendasExternas(uid),
    queryFn: async () => {
      const res = await apiFetch<AgendaExterna[]>('/agenda_externas')
      if (res.status === 404 || res.status === 0) return [] // função ainda não publicada
      if (!res.ok) throw new Error(res.erro ?? 'Erro ao carregar agendas externas')
      return res.dados ?? []
    },
    staleTime: 60_000,
    retry: false,
    enabled: enabled && !!uid,
  })

  const temAtiva = agendas.some(a => a.ativo)
  // O servidor busca os .ics (CORS) e guarda cache de 5 min; aqui só interpretamos.
  const { data: brutas = [], isFetching: carregandoEventos } = useQuery({
    queryKey: qk.agendasExternasEventos(uid),
    queryFn: async () => {
      const res = await apiFetch<RespostaEventos[]>('/agenda_externas/eventos')
      if (!res.ok) throw new Error(res.erro ?? 'Erro ao buscar as agendas externas')
      return res.dados ?? []
    },
    staleTime: 5 * 60_000,
    retry: false,
    enabled: enabled && !!uid && temAtiva,
  })

  const lidas = useMemo<AgendaExternaLida[]>(() => brutas.map(b => {
    if (!b.ics) return { id: b.id, nome: b.nome, cor: b.cor, eventos: [], erro: b.erro ?? 'Não foi possível ler a agenda' }
    try { return { id: b.id, nome: b.nome, cor: b.cor, eventos: lerIcs(b.ics).eventos } }
    catch { return { id: b.id, nome: b.nome, cor: b.cor, eventos: [], erro: 'Arquivo de agenda inválido' } }
  }), [brutas])

  const invalidar = async () => {
    await qc.invalidateQueries({ queryKey: qk.agendasExternas(uid) })
    await qc.invalidateQueries({ queryKey: qk.agendasExternasEventos(uid) })
  }
  const resultado = async (p: Promise<{ ok: boolean; erro: string | null }>): Promise<OpResult> => {
    const res = await p
    if (res.ok) await invalidar()
    return { ok: res.ok, erro: res.erro }
  }

  return {
    agendas, lidas, loading, carregandoEventos,
    criar:   (c: CamposAgendaExterna) => resultado(apiMutate('/agenda_externas', 'POST', c)),
    editar:  (id: string, c: CamposAgendaExterna) => resultado(apiMutate(`/agenda_externas/${id}`, 'PUT', c)),
    excluir: (id: string) => resultado(apiMutate(`/agenda_externas/${id}`, 'DELETE')),
    atualizar: invalidar,
  }
}
