// Resumo / interpretação opcional das notícias pelo mentor (voz do mascote ativo
// + IA cadastrada), com conversa sobre a resposta. Só chama a IA no clique; as
// últimas respostas e conversas ficam neste navegador (por usuário) e são apagadas no logout (apagarResumosNoticias).
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronUp, Send, Sparkles } from 'lucide-react'
import { apiMutate } from '../../lib/api'
import { useAuth } from '../../hooks/useAuth'
import { useIAPreferencia } from '../../hooks/useIAPreferencia'
import { useMascotePreferido } from '../../hooks/useMascotePreferido'
import Mascote, { type MascoteNome } from './Mascote'
import type { Noticia } from '../../types'

const MUTED = '#8b92a8'
const COR = '#00c896'
const MAX = 40 // mesmo teto do backend
type Modo = 'RESUMO' | 'PERFIL'
interface Resposta { texto: string; analisadas: number; mentor: string; fontes_web?: { titulo: string; url: string }[] }
interface Voz { mascote?: string; apelido?: string }
interface Mensagem { role: 'user' | 'assistant'; content: string; web?: { titulo: string; url: string }[] }
type Salva = Resposta & { modo: Modo; fontes: Noticia[]; geradaEm: string; voz?: Voz; conversa?: Mensagem[] }

const paraEnvio = (fontes: Noticia[]) =>
  fontes.map((n) => ({ titulo: n.titulo, fonte: n.fonte, data: n.data, temas: n.temas.map((t) => t.rotulo) }))

const MAX_SALVAS = 10
const chave = (uid: string) => `arqvalor:noticias-ia:${uid}`
const ler = (uid: string): Salva[] => {
  try { const v = JSON.parse(localStorage.getItem(chave(uid)) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
}
const gravar = (uid: string, lista: Salva[]) => {
  try { localStorage.setItem(chave(uid), JSON.stringify(lista)) } catch { /* sem storage: vale só nesta tela */ }
}
const rotulo = (m: Modo) => m === 'RESUMO' ? 'Resumo' : 'Leitura pelo seu perfil'
const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

// Troca as citações [n] (ou [1, 3]) pelo link da matéria e lista as citadas.
// Os endereços vêm da busca de notícias, nunca do texto da IA.
function TextoComLinks({ texto, fontes }: { texto: string; fontes: Noticia[] }) {
  const citadas = new Set<number>()
  const partes = texto.split(/(\[\d+(?:\s*,\s*\d+)*\])/g).map((parte, i) => {
    if (i % 2 === 0) return parte
    const numeros = parte.slice(1, -1).split(',').map(Number)
    if (!numeros.every((n) => fontes[n - 1])) return parte
    return numeros.map((n) => {
      citadas.add(n)
      return (
        <a key={`${i}-${n}`} href={fontes[n - 1].link} title={fontes[n - 1].titulo} target="_blank" rel="noopener noreferrer"
          className="text-blue-300 hover:text-blue-200">[{n}]</a>
      )
    })
  })
  return (
    <>
      <span className="whitespace-pre-wrap">{partes}</span>
      {citadas.size > 0 && (
        <span className="mt-2 flex flex-col gap-1 text-[12.5px]">
          {[...citadas].sort((a, b) => a - b).map((n) => (
            <a key={n} href={fontes[n - 1].link} target="_blank" rel="noopener noreferrer" className="text-blue-300 hover:text-blue-200">
              [{n}] {fontes[n - 1].titulo} — {fontes[n - 1].fonte}
            </a>
          ))}
        </span>
      )}
    </>
  )
}

export default function PainelNoticiasIA({ noticias, marcadas, aoLimpar, filtro }: {
  noticias: Noticia[]; marcadas: number; aoLimpar: () => void; filtro: string
}) {
  // encolhe sozinho quando o tipo ou o assunto das notícias muda
  const [encolhido, setEncolhido] = useState(false)
  const [filtroAnterior, setFiltroAnterior] = useState(filtro)
  if (filtro !== filtroAnterior) { setFiltroAnterior(filtro); setEncolhido(true) }
  const { configs, ativa, carregando } = useIAPreferencia()
  const [configId, setConfigId] = useState('')
  const { mascote, semMascote, apelidoDe } = useMascotePreferido()
  const vozAtual: Voz = semMascote ? {} : { mascote, apelido: apelidoDe(mascote) }
  const nomeAtual = vozAtual.apelido ?? 'Mentor'
  const [pergunta, setPergunta] = useState('')
  const [enviando, setEnviando] = useState<string | null>(null) // pergunta em andamento
  const [pedindo, setPedindo] = useState<Modo | null>(null)
  const { session } = useAuth()
  const uid = session?.user?.id ?? ''
  const [salvas, setSalvas] = useState<Salva[]>(() => ler(uid))
  const [aberta, setAberta] = useState<string | null>(() => ler(uid)[0]?.geradaEm ?? null)
  const resposta = salvas.find((r) => r.geradaEm === aberta) ?? null
  const [erro, setErro] = useState<string | null>(null)
  // ícone de quem respondeu (nenhum, se a pessoa desligou o mascote)
  const icone = (resposta?.voz ?? vozAtual).mascote as MascoteNome | undefined

  async function pedir(modo: Modo) {
    setPedindo(modo); setErro(null); setAberta(null); setEncolhido(false)
    const fontes = noticias.slice(0, MAX)
    const res = await apiMutate<Resposta>('/investimentos/noticias', 'POST', {
      modo,
      config_id: configId || undefined,
      noticias: paraEnvio(fontes),
      ...vozAtual,
    })
    setPedindo(null)
    if (res.ok && res.dados) {
      const nova: Salva = { ...res.dados, modo, fontes, geradaEm: new Date().toISOString(), voz: vozAtual }
      // grava antes do setState: vale mesmo se a pessoa já saiu da página
      const lista = [nova, ...ler(uid)].slice(0, MAX_SALVAS)
      gravar(uid, lista)
      setSalvas(lista); setAberta(nova.geradaEm)
    } else setErro(res.erro ?? 'Falha ao consultar o mentor.')
  }

  async function perguntar(base: Salva) {
    const texto = pergunta.trim()
    if (!texto || enviando !== null) return
    setEnviando(texto); setPergunta(''); setErro(null)
    const res = await apiMutate<Resposta>('/investimentos/noticias', 'POST', {
      modo: 'CONVERSA',
      modo_base: base.modo,
      config_id: configId || undefined,
      noticias: paraEnvio(base.fontes),
      resposta_anterior: base.texto,
      historico: base.conversa ?? [],
      pergunta: texto,
      ...(base.voz ?? vozAtual),
    })
    setEnviando(null)
    if (res.ok && res.dados) {
      const resposta = res.dados.texto
      const lista = ler(uid).map((r): Salva => r.geradaEm !== base.geradaEm ? r : {
        ...r,
        conversa: [...(r.conversa ?? []), { role: 'user' as const, content: texto }, { role: 'assistant' as const, content: resposta, web: res.dados!.fontes_web }].slice(-20),
      })
      gravar(uid, lista); setSalvas(lista)
    } else {
      setPergunta(texto)
      setErro(res.erro ?? 'Falha ao consultar o mentor.')
    }
  }

  if (carregando) return null
  if (configs.length === 0) {
    return (
      <p className="text-[13px] mb-4" style={{ color: MUTED }} data-tutorial="noticias-ia">
        Para pedir ao mentor que resuma as notícias, cadastre uma chave em <Link to="/perfil#integracao-ia" className="text-blue-300">Perfil → Integração com IA</Link>.
      </p>
    )
  }

  const botao = 'flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 text-[13px] text-white/85 hover:bg-white/5 disabled:opacity-50'
  const desligado = pedindo !== null || noticias.length === 0

  return (
    <div className="mb-4" data-tutorial="noticias-ia">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={botao} disabled={desligado} onClick={() => pedir('RESUMO')}>
          <Sparkles size={14} /> {pedindo === 'RESUMO' ? 'Resumindo…' : 'Pedir resumo ao mentor'}
        </button>
        <button type="button" className={botao} disabled={desligado} onClick={() => pedir('PERFIL')}>
          <Sparkles size={14} /> {pedindo === 'PERFIL' ? 'Interpretando…' : 'Mentor, o que isso significa para mim?'}
        </button>
        {configs.length > 1 && (
          <select aria-label="Chave de IA do mentor" value={configId || ativa?.id || ''} onChange={(e) => setConfigId(e.target.value)}
            className="bg-[#252d42] border border-white/10 rounded-lg px-3 py-1.5 text-[13px] text-white">
            {configs.map((c) => <option key={c.id} value={c.id}>{c.nome || c.provedor}</option>)}
          </select>
        )}
        <span className="text-[12px]" style={{ color: MUTED }}>
          {marcadas > 0
            ? `Usa as notícias marcadas (${Math.min(marcadas, MAX)}).`
            : `Marque notícias para escolher; sem marcar, usa as ${Math.min(noticias.length, MAX)} mais recentes da lista.`}
        </span>
        {marcadas > 0 && (
          <button type="button" onClick={aoLimpar} className="text-[12px] text-blue-300 hover:text-blue-200">Limpar marcação</button>
        )}
      </div>
      {erro && !resposta && <p className="text-[13px] mt-2 text-av-amber">{erro}</p>}
      {salvas.length > 0 && (
        <select aria-label="Respostas salvas" value={aberta ?? ''} onChange={(e) => { setAberta(e.target.value || null); setEncolhido(false); setPergunta(''); setErro(null) }}
          className="mt-2 bg-[#252d42] border border-white/10 rounded-lg px-3 py-1.5 text-[13px] text-white">
          <option value="">Respostas salvas ({salvas.length})</option>
          {salvas.map((r) => <option key={r.geradaEm} value={r.geradaEm}>{quando(r.geradaEm)} · {rotulo(r.modo)}</option>)}
        </select>
      )}
      {resposta && (
        <section className="mt-3 rounded-xl border border-white/10 bg-white/[0.02]">
          <button type="button" aria-expanded={!encolhido} onClick={() => setEncolhido(!encolhido)}
            className="w-full px-4 py-3 flex items-center gap-2 text-left cursor-pointer">
            {icone
              ? <Mascote nome={icone} pose="sentado" size={36} className="shrink-0" />
              : <span className="w-2 h-2 rounded-full shrink-0" style={{ background: COR }} />}
            <span className="flex-1 min-w-0">
              <span className="block font-semibold text-[15px]" style={{ color: COR }}>{rotulo(resposta.modo)}</span>
              <span className="block text-[12px]" style={{ color: MUTED }}>{resposta.voz?.apelido ?? 'Mentor'} · {quando(resposta.geradaEm)}</span>
            </span>
            {encolhido ? <ChevronDown size={15} style={{ color: MUTED }} /> : <ChevronUp size={15} style={{ color: MUTED }} />}
          </button>
          <div hidden={encolhido} className="border-t border-white/5 px-4 py-3">
            <div className="mb-4 border-b border-white/10 pb-3">
              <h3 className="text-[13px] font-semibold text-white mb-2">Conversar com {resposta.voz?.apelido ?? nomeAtual}</h3>
              <ul className="flex flex-col gap-2" aria-live="polite">
                {[...(resposta.conversa ?? []), ...(enviando ? [{ role: 'user' as const, content: enviando }] : [])].map((m, i) => (
                  <li key={i} className={`flex items-end gap-2 max-w-[90%] ${m.role === 'user' ? 'self-end' : 'self-start'}`}>
                    {m.role === 'assistant' && icone && <Mascote nome={icone} pose="sentado" size={32} className="shrink-0" />}
                    <div className={`min-w-0 rounded-lg px-3 py-2 text-[13.5px] leading-relaxed text-white/90 whitespace-pre-wrap ${m.role === 'user' ? 'bg-blue-500/20' : 'bg-white/5'}`}>
                    {m.role === 'assistant' ? <TextoComLinks texto={m.content} fontes={resposta.fontes} /> : m.content}
                    {m.web && m.web.length > 0 && (
                      <span className="mt-2 flex flex-col gap-1 text-[12.5px]">
                        <span style={{ color: MUTED }}>Encontrado na web:</span>
                        {m.web.map((f) => (
                          <a key={f.url} href={f.url} target="_blank" rel="noopener noreferrer" className="text-blue-300 hover:text-blue-200">{f.titulo}</a>
                        ))}
                      </span>
                    )}
                    </div>
                  </li>
                ))}
                {enviando && (
                  <li className="flex items-center gap-2 text-[12px]" style={{ color: MUTED }}>
                    {icone && <Mascote nome={icone} pose="curioso" size={32} />} Pensando…
                  </li>
                )}
              </ul>
              <p className="text-[12px] mt-2" style={{ color: MUTED }}>
                {configs.find((c) => c.id === (configId || ativa?.id))?.busca_web
                  ? 'Busca na web ligada: o mentor pode pesquisar a notícia para responder (usa mais da sua chave).'
                  : <>O mentor conhece só os títulos. Para ele pesquisar a notícia, ligue a busca na web em <Link to="/perfil#integracao-ia" className="text-blue-300">Perfil → Integração com IA</Link> (Claude, GPT ou Gemini).</>}
              </p>
              <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); perguntar(resposta) }}>
                <input aria-label="Pergunta ao mentor" value={pergunta} maxLength={1000} onChange={(e) => setPergunta(e.target.value)}
                  placeholder="Pergunte sobre estas notícias…"
                  className="flex-1 min-w-0 bg-[#252d42] border border-white/10 rounded-lg px-3 py-1.5 text-[13px] text-white" />
                <button type="submit" className={botao} disabled={enviando !== null || !pergunta.trim()}>
                  <Send size={14} /> Enviar
                </button>
              </form>
              {erro && <p className="text-[13px] mt-2 text-av-amber">{erro}</p>}
            </div>
            <div className="text-[13.5px] leading-relaxed text-white/85"><TextoComLinks texto={resposta.texto} fontes={resposta.fontes} /></div>
            <details className="mt-3" open={resposta.fontes.length <= 5}>
              <summary className="cursor-pointer text-[13px] text-white/80">Ler as notícias completas ({resposta.fontes.length})</summary>
              <ul className="mt-2 flex flex-col gap-1.5">
                {resposta.fontes.map((n, i) => (
                  <li key={n.link} className="text-[13px] leading-snug">
                    <span style={{ color: MUTED }}>[{i + 1}] </span>
                    <a href={n.link} target="_blank" rel="noopener noreferrer" className="text-blue-300 hover:text-blue-200">{n.titulo}</a>
                    <span style={{ color: MUTED }}> — {n.fonte}</span>
                  </li>
                ))}
              </ul>
            </details>
            <p className="text-[12px] mt-3" style={{ color: MUTED }}>
              Gerado por IA ({resposta.mentor}) a partir de {resposta.analisadas} manchetes, sem ler as matérias (na conversa, pode ter pesquisado na web). Pode errar e não é recomendação de compra ou venda.
            </p>
            <button type="button" className="text-[12px] mt-1 text-red-300 hover:text-red-200"
              onClick={() => { const lista = salvas.filter((r) => r.geradaEm !== resposta.geradaEm); gravar(uid, lista); setSalvas(lista); setAberta(null) }}>
              Apagar esta resposta
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
