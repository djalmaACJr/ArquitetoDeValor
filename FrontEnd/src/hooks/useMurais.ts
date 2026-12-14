// src/hooks/useMurais.ts
// Módulo "Murais" — notas estilo post-it em quadros kanban. 100% pessoal
// (sem usuários agregados), mesmo padrão de useContas/useCategorias.
import { useQueries, useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import { apiFetch, apiMutate } from '../lib/api'
import { qk } from '../lib/queryKeys'
import { notaContem } from '../lib/tabelaNota'
import { useContextoUserId } from './useEspacoAtivo'
import type { Mural, MuralColuna, MuralDetalhe, MuralNota } from '../types'

export type { Mural, MuralColuna, MuralNota, MuralDetalhe }

interface OpResult<T = void> { ok: boolean; dados: T | null; erro: string | null }

const SEM_MURAIS: Mural[] = []

// ── Fetchers ──────────────────────────────────────────────────

async function fetchMurais(): Promise<Mural[]> {
  const res = await apiFetch<Mural[]>('/murais')
  if (!res.ok) throw new Error(res.erro ?? 'Erro ao carregar murais')
  return res.dados ?? []
}

async function fetchMuralDetalhe(id: string): Promise<MuralDetalhe> {
  const res = await apiFetch<MuralDetalhe>(`/murais/${id}`)
  if (!res.ok) throw new Error(res.erro ?? 'Mural não encontrado')
  return res.dados!
}

// ── Lista de murais ───────────────────────────────────────────

export function useMurais() {
  const qc  = useQueryClient()
  const uid = useContextoUserId()

  const { data: murais = SEM_MURAIS, isLoading: loading, error } = useQuery({
    queryKey: qk.murais(uid),
    queryFn:  fetchMurais,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    enabled: !!uid,
  })

  const invalidar = () => qc.invalidateQueries({ queryKey: ['murais', uid] })

  const criar = async (nome: string, descricao?: string | null): Promise<OpResult<Mural>> => {
    const res = await apiMutate<Mural>('/murais', 'POST', { nome, descricao: descricao ?? null })
    if (res.ok) await invalidar()
    return { ok: res.ok, dados: res.dados, erro: res.erro }
  }

  const editar = async (id: string, payload: { nome?: string; descricao?: string | null }): Promise<OpResult<Mural>> => {
    const res = await apiMutate<Mural>(`/murais/${id}`, 'PUT', payload)
    if (res.ok) await invalidar()
    return { ok: res.ok, dados: res.dados, erro: res.erro }
  }

  const excluir = async (id: string): Promise<OpResult> => {
    const res = await apiMutate(`/murais/${id}`, 'DELETE')
    if (res.ok) await invalidar()
    return { ok: res.ok, dados: null, erro: res.erro }
  }

  return { murais, loading, error: error ? (error as Error).message : null, criar, editar, excluir }
}

// ── Busca em todos os murais ──────────────────────────────────
export interface NotaEncontrada { id: string; texto: string; cor: string; onde: string; muralId: string }

// Carrega o detalhe de cada mural (mesmo cache do quadro) e filtra no
// aparelho: são poucos murais, e assim a busca ignora acentos.
export function useBuscaNotas(termo: string, murais: Mural[]) {
  const uid = useContextoUserId()
  const consultas = useQueries({
    queries: murais.map(m => ({
      queryKey: qk.mural(uid ?? '', m.id),
      queryFn:  () => fetchMuralDetalhe(m.id),
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      enabled: !!uid,
    })),
  })

  const notas: NotaEncontrada[] = consultas.flatMap(({ data }) => (data?.colunas ?? []).flatMap(coluna =>
    coluna.notas.filter(n => notaContem(n.texto, termo)).map(n => ({
      id: n.id, texto: n.texto, cor: n.cor, onde: `${data!.nome} › ${coluna.nome}`, muralId: data!.id,
    }))))

  return { notas, loading: consultas.some(c => c.isLoading), falhou: consultas.some(c => c.isError) }
}

// ── Editar/excluir nota ───────────────────────────────────────
// Usado pelo quadro e pelas "Notas" da página do ativo/objetivo: invalida os
// dois caches, senão a outra tela fica desatualizada até o staleTime.
function useMutacoesNota() {
  const qc  = useQueryClient()
  const uid = useContextoUserId()
  const invalidar = () => Promise.all([
    qc.invalidateQueries({ queryKey: qk.murais(uid) }),
    qc.invalidateQueries({ queryKey: ['murais_notas_vinculadas', uid] }),
  ])

  const editarNota = async (notaId: string, payload: EditarNotaInput): Promise<OpResult<MuralNota>> => {
    const res = await apiMutate<MuralNota>(`/murais/notas/${notaId}`, 'PUT', payload)
    if (res.ok) await invalidar()
    return { ok: res.ok, dados: res.dados, erro: res.erro }
  }

  const excluirNota = async (notaId: string): Promise<OpResult> => {
    const res = await apiMutate(`/murais/notas/${notaId}`, 'DELETE')
    if (res.ok) await invalidar()
    return { ok: res.ok, dados: null, erro: res.erro }
  }

  return { editarNota, excluirNota }
}

// ── Detalhe de um mural (colunas + notas) ─────────────────────

export interface CriarNotaInput {
  texto:         string
  cor?:          string
  prazo?:        string | null
  transacao_id?: string | null
  objetivo_id?:  string | null
  ativo_id?:     string | null
  relatorio_id?: number | null
  largura?:      number | null
  altura?:       number | null
}

export interface EditarNotaInput {
  texto?:        string
  cor?:          string
  prazo?:        string | null
  transacao_id?: string | null
  objetivo_id?:  string | null
  ativo_id?:     string | null
  relatorio_id?: number | null
  largura?:      number | null
  altura?:       number | null
}

export function useMuralDetalhe(id: string | null) {
  const qc  = useQueryClient()
  const uid = useContextoUserId()
  const queryKey = qk.mural(uid ?? '', id ?? '')

  const { data: mural, isLoading: loading, error } = useQuery({
    queryKey,
    queryFn:  () => fetchMuralDetalhe(id!),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    enabled: !!uid && !!id,
  })

  const invalidar = () => qc.invalidateQueries({ queryKey })

  // Editar nome/descrição do mural a partir da própria tela de detalhe
  // (cabeçalho) — invalida também `qk.murais` pra lista (MuraisPage)
  // refletir o nome novo ao voltar.
  const editarMural = async (payload: { nome?: string; descricao?: string | null }): Promise<OpResult<Mural>> => {
    const res = await apiMutate<Mural>(`/murais/${id}`, 'PUT', payload)
    // `qk.murais` é prefixo do detalhe: uma invalidação cobre os dois.
    if (res.ok) await qc.invalidateQueries({ queryKey: qk.murais(uid) })
    return { ok: res.ok, dados: res.dados, erro: res.erro }
  }

  // ── Colunas ───────────────────────────────────────────────
  const criarColuna = async (nome: string, cor?: string | null): Promise<OpResult<MuralColuna>> => {
    const res = await apiMutate<MuralColuna>(`/murais/${id}/colunas`, 'POST', { nome, cor: cor ?? null })
    if (res.ok) await invalidar()
    return { ok: res.ok, dados: res.dados, erro: res.erro }
  }

  const editarColuna = async (colunaId: string, payload: { nome?: string; cor?: string | null }): Promise<OpResult<MuralColuna>> => {
    const res = await apiMutate<MuralColuna>(`/murais/colunas/${colunaId}`, 'PUT', payload)
    if (res.ok) await invalidar()
    return { ok: res.ok, dados: res.dados, erro: res.erro }
  }

  const excluirColuna = async (colunaId: string): Promise<OpResult> => {
    const res = await apiMutate(`/murais/colunas/${colunaId}`, 'DELETE')
    if (res.ok) await invalidar()
    return { ok: res.ok, dados: null, erro: res.erro }
  }

  // ── Notas ─────────────────────────────────────────────────
  const criarNota = async (colunaId: string, payload: CriarNotaInput): Promise<OpResult<MuralNota>> => {
    const res = await apiMutate<MuralNota>(`/murais/colunas/${colunaId}/notas`, 'POST', payload)
    if (res.ok) await invalidar()
    return { ok: res.ok, dados: res.dados, erro: res.erro }
  }

  const { editarNota, excluirNota } = useMutacoesNota()

  // ── Drag and drop: mutações otimistas ────────────────────
  // onMutate escreve a nova posição no cache ANTES da resposta da API —
  // sem isso, o card "volta" visualmente até o round-trip terminar. onError
  // desfaz via snapshot; onSettled sempre reconcilia com o servidor
  // (garante consistência mesmo se o optimistic update divergir por
  // alguma renumeração que o servidor fez e o cliente não previu).
  const moverNotaMutation = useMutation({
    // apiMutate não lança em erro HTTP — lança aqui pra o onError desfazer
    // o otimista (senão a nota ficava no lugar errado até o refetch).
    mutationFn: async (vars: { notaId: string; colunaId: string; ordem: number }) => {
      const res = await apiMutate(`/murais/notas/${vars.notaId}/mover`, 'PUT', { coluna_id: vars.colunaId, ordem: vars.ordem })
      if (!res.ok) throw new Error(res.erro ?? 'Erro ao mover nota')
      return res
    },
    onMutate: async (vars) => {
      await qc.cancelQueries({ queryKey })
      const anterior = qc.getQueryData<MuralDetalhe>(queryKey)
      if (anterior) {
        qc.setQueryData<MuralDetalhe>(queryKey, atual => atual && moverNotaNoCache(atual, vars))
      }
      return { anterior }
    },
    onError: (_err, _vars, contexto) => {
      if (contexto?.anterior) qc.setQueryData(queryKey, contexto.anterior)
    },
    onSettled: () => { void qc.invalidateQueries({ queryKey }) },
  })

  const reordenarColunasMutation = useMutation({
    mutationFn: async (ordemColunas: string[]) => {
      const res = await apiMutate(`/murais/${id}/colunas/ordem`, 'PUT', { ordem: ordemColunas })
      if (!res.ok) throw new Error(res.erro ?? 'Erro ao reordenar colunas')
      return res
    },
    onMutate: async (ordemColunas) => {
      await qc.cancelQueries({ queryKey })
      const anterior = qc.getQueryData<MuralDetalhe>(queryKey)
      if (anterior) {
        qc.setQueryData<MuralDetalhe>(queryKey, atual => atual && {
          ...atual,
          colunas: ordemColunas
            .map((cid, i) => {
              const col = atual.colunas.find(c => c.id === cid)
              return col ? { ...col, ordem: i } : null
            })
            .filter((c): c is NonNullable<typeof c> => c !== null),
        })
      }
      return { anterior }
    },
    onError: (_err, _vars, contexto) => {
      if (contexto?.anterior) qc.setQueryData(queryKey, contexto.anterior)
    },
    onSettled: () => { void qc.invalidateQueries({ queryKey }) },
  })

  return {
    mural: mural ?? null,
    loading,
    error: error ? (error as Error).message : null,
    editarMural,
    criarColuna, editarColuna, excluirColuna,
    criarNota, editarNota, excluirNota,
    moverNota: (notaId: string, colunaId: string, ordem: number): Promise<OpResult> =>
      moverNotaMutation.mutateAsync({ notaId, colunaId, ordem })
        .then(() => ({ ok: true, dados: null, erro: null }), (e: Error) => ({ ok: false, dados: null, erro: e.message })),
    reordenarColunas: (ordemColunas: string[]): Promise<OpResult> =>
      reordenarColunasMutation.mutateAsync(ordemColunas)
        .then(() => ({ ok: true, dados: null, erro: null }), (e: Error) => ({ ok: false, dados: null, erro: e.message })),
  }
}

// ── Anexar nota a um mural "de destino" (ativo/relatório/objetivo) ────
// Usado pelo botão genérico de "nota" (components/ui/BotaoNotaMural.tsx)
// em telas como DetalheInvestimentoPage, CartaoAnaliseRelatorio e
// ObjetivoDetalhe: encontra (ou cria, na primeira vez) o mural pessoal com
// o nome pedido e sua primeira coluna, e cria a nota já vinculada. Cada
// chamador escolhe o mural (ex.: "B3" para ativos/relatórios, "Objetivos"
// para metas) — mesma função, mural diferente. Sequência de chamadas REST
// comuns, não RPC — o pior caso de uma corrida (dois primeiros cliques bem
// simultâneos no mesmo mural) é 2 murais com o mesmo nome criados, risco
// aceitável pra essa ação manual.
export function useAnexarNotaEmMural() {
  const qc  = useQueryClient()
  const uid = useContextoUserId()

  const anexar = async (payload: {
    muralNome:      string
    muralDescricao: string
    texto:          string
    ativo_id?:      string | null
    relatorio_id?:  number | null
    objetivo_id?:   string | null
  }): Promise<OpResult<MuralNota>> => {
    const listaRes = await apiFetch<Mural[]>('/murais')
    if (!listaRes.ok) return { ok: false, dados: null, erro: listaRes.erro }

    let mural = (listaRes.dados ?? []).find(m => m.nome === payload.muralNome) ?? null
    if (!mural) {
      const criarRes = await apiMutate<Mural>('/murais', 'POST', {
        nome: payload.muralNome,
        descricao: payload.muralDescricao,
      })
      if (!criarRes.ok || !criarRes.dados) return { ok: false, dados: null, erro: criarRes.erro }
      mural = criarRes.dados
    }

    const detalheRes = await apiFetch<MuralDetalhe>(`/murais/${mural.id}`)
    if (!detalheRes.ok || !detalheRes.dados) return { ok: false, dados: null, erro: detalheRes.erro }

    let colunaId = detalheRes.dados.colunas[0]?.id ?? null
    if (!colunaId) {
      const colunaRes = await apiMutate<MuralColuna>(`/murais/${mural.id}/colunas`, 'POST', { nome: 'Notas' })
      if (!colunaRes.ok || !colunaRes.dados) return { ok: false, dados: null, erro: colunaRes.erro }
      colunaId = colunaRes.dados.id
    }

    const notaRes = await apiMutate<MuralNota>(`/murais/colunas/${colunaId}/notas`, 'POST', {
      texto: payload.texto,
      ativo_id: payload.ativo_id ?? null,
      relatorio_id: payload.relatorio_id ?? null,
      objetivo_id: payload.objetivo_id ?? null,
    })
    if (notaRes.ok) {
      await Promise.all([
        qc.invalidateQueries({ queryKey: qk.murais(uid) }),
        // Prefixo fixo invalida todo filtro — ver NotasVinculadas.tsx.
        qc.invalidateQueries({ queryKey: ['murais_notas_vinculadas', uid] }),
      ])
    }
    return { ok: notaRes.ok, dados: notaRes.dados, erro: notaRes.erro }
  }

  return { anexar }
}

// ── Notas vinculadas a uma "coisa" (ativo/objetivo/relatório/transação) ──
// Lê direto pela rota de coleção `GET /murais/notas?...`, sem passar pelo
// mural/coluna — alimenta a exibição "Notas" na própria página do
// ativo/objetivo (DetalheInvestimentoPage, ObjetivoDetalhe). Exige ao menos
// um filtro (mesma exigência da Edge Function).
export interface FiltroNotasVinculadas {
  ativo_id?:     string
  objetivo_id?:  string
  relatorio_id?: number
  transacao_id?: string
}

export function useNotasVinculadas(filtro: FiltroNotasVinculadas) {
  const uid = useContextoUserId()
  const temFiltro = !!(filtro.ativo_id || filtro.objetivo_id || filtro.relatorio_id || filtro.transacao_id)

  const { data: notas = [], isLoading: loading, error } = useQuery({
    queryKey: qk.notasVinculadas(uid, filtro),
    queryFn: async () => {
      const params = new URLSearchParams()
      if (filtro.ativo_id)     params.set('ativo_id', filtro.ativo_id)
      if (filtro.objetivo_id)  params.set('objetivo_id', filtro.objetivo_id)
      if (filtro.relatorio_id != null) params.set('relatorio_id', String(filtro.relatorio_id))
      if (filtro.transacao_id) params.set('transacao_id', filtro.transacao_id)
      const res = await apiFetch<MuralNota[]>(`/murais/notas?${params.toString()}`)
      if (!res.ok) throw new Error(res.erro ?? 'Erro ao carregar notas')
      return res.dados ?? []
    },
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    enabled: !!uid && temFiltro,
  })

  const { editarNota: editar, excluirNota: excluir } = useMutacoesNota()

  return { notas, loading, error: error ? (error as Error).message : null, editar, excluir }
}

// Move uma nota de uma coluna para outra (ou reordena na mesma), aplicando
// no cache local a MESMA lógica de renumeração da RPC fn_mover_nota —
// mantém a UI consistente enquanto a chamada de rede está em voo.
function moverNotaNoCache(
  atual: MuralDetalhe,
  vars: { notaId: string; colunaId: string; ordem: number },
): MuralDetalhe {
  let notaMovida: MuralNota | undefined
  for (const col of atual.colunas) {
    const achada = col.notas.find(n => n.id === vars.notaId)
    if (achada) { notaMovida = achada; break }
  }
  if (!notaMovida) return atual

  const colunas = atual.colunas.map(col => {
    if (col.id === notaMovida!.coluna_id && col.id !== vars.colunaId) {
      // Coluna de origem: remove a nota e fecha o buraco na ordem.
      return { ...col, notas: col.notas.filter(n => n.id !== vars.notaId).map((n, i) => ({ ...n, ordem: i })) }
    }
    return col
  }).map(col => {
    if (col.id === vars.colunaId) {
      const semAMovida = col.notas.filter(n => n.id !== vars.notaId)
      const comAMovida = [...semAMovida]
      const posicao = Math.max(0, Math.min(vars.ordem, comAMovida.length))
      comAMovida.splice(posicao, 0, { ...notaMovida!, coluna_id: vars.colunaId })
      return { ...col, notas: comAMovida.map((n, i) => ({ ...n, ordem: i })) }
    }
    return col
  })

  return { ...atual, colunas }
}
