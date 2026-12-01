// src/hooks/useAnunciosProventos.ts
//
// Aviso de login: a CVM publicou um anúncio de remuneração (Fato Relevante etc.)
// de uma AÇÃO da carteira, mas o texto não permitiu extrair valor/data com
// certeza — então NÃO virou projeção no extrato. Mostra o título + link do
// documento pro usuário conferir. (Os anúncios extraídos com certeza já viram
// projeção + aviso "Proventos provisionados"/"Data COM próxima"; ver
// supabase/functions/investimentos/anunciosProventos.ts.)
//
// "Visto" é um array de protocolos em usuarios.anuncios_proventos_vistos —
// mesmo padrão (e mesma exceção de acesso direto a `usuarios`) de useAvisosDataCom.
import { useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { apiFetch } from '../lib/api'
import { qk } from '../lib/queryKeys'
import { useAuth } from './useAuth'

export interface AnuncioProvento {
  protocolo:      string
  companhia:      string
  categoria:      string
  assunto:        string
  data_entrega:   string
  url_documento:  string
  data_com:       string | null
  data_pagamento: string | null
  valor_por_acao: number | null
  tipo:           string | null
  extraordinario: boolean
  tickers:        string[]
}

// Lista completa (aba "Proventos" em Relatórios): todos os anúncios das ações do usuário,
// inclusive os que já viraram projeção no extrato.
export function useAnunciosProventosLista() {
  const { session } = useAuth()
  const uid = session?.user?.id ?? null
  const { data = [], isLoading } = useQuery({
    queryKey: qk.invAnunciosLista(uid),
    queryFn: async (): Promise<AnuncioProvento[]> => {
      const res = await apiFetch<AnuncioProvento[]>('/investimentos/anuncios-proventos?todos=1')
      if (!res.ok) throw new Error(res.erro ?? 'Erro ao carregar anúncios de proventos')
      return res.dados ?? []
    },
    enabled: !!uid,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  })
  return { anuncios: data, loading: isLoading }
}

export function useAnunciosProventos() {
  const qc  = useQueryClient()
  const { session } = useAuth()
  const uid = session?.user?.id ?? null

  const { data: anuncios = [] } = useQuery({
    queryKey: qk.invAnunciosProventos(uid),
    queryFn: async (): Promise<AnuncioProvento[]> => {
      const res = await apiFetch<AnuncioProvento[]>('/investimentos/anuncios-proventos')
      if (!res.ok) throw new Error(res.erro ?? 'Erro ao carregar anúncios de proventos')
      return res.dados ?? []
    },
    enabled: !!uid,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  })

  const { data: vistos = [] } = useQuery({
    queryKey: qk.invAnunciosVistos(uid),
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase
        .schema('arqvalor').from('usuarios')
        .select('anuncios_proventos_vistos').eq('id', uid!).single()
      if (error) throw error
      return (data?.anuncios_proventos_vistos as string[] | null) ?? []
    },
    enabled: !!uid,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  })

  const avisos = useMemo(() => {
    const vistosSet = new Set(vistos)
    return anuncios.filter((a) => !vistosSet.has(a.protocolo))
  }, [anuncios, vistos])

  const dispensar = async () => {
    if (!uid || avisos.length === 0) return
    // Funde só protocolos ainda presentes na lista atual (poda os antigos, evita crescer pra sempre).
    const atuais = new Set(anuncios.map((a) => a.protocolo))
    const nova = [...new Set([...vistos.filter((p) => atuais.has(p)), ...avisos.map((a) => a.protocolo)])]
    qc.setQueryData(qk.invAnunciosVistos(uid), nova)
    await supabase.schema('arqvalor').from('usuarios')
      .update({ anuncios_proventos_vistos: nova }).eq('id', uid)
  }

  return { avisos, dispensar }
}
