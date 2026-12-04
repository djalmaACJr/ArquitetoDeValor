import { useMemo, useState } from 'react'
import { ExternalLink, Newspaper, RefreshCw } from 'lucide-react'
import { useNoticias } from '../hooks/useNoticias'
import PainelNoticiasIA from '../components/ui/PainelNoticiasIA'
import TutorialTour from '../components/ui/TutorialTour'
import { TUTORIAL_NOTICIAS } from '../lib/tutoriaisPaginas'
import type { GrupoNoticia } from '../types'

const MUTED = '#8b92a8'
const FILTROS: { id: GrupoNoticia | 'TODAS'; label: string }[] = [
  { id: 'TODAS', label: 'Todas' },
  { id: 'ATIVO', label: 'Meus ativos' },
  { id: 'SETOR', label: 'Setores' },
  { id: 'MERCADO', label: 'Mercado' },
]
const COR: Record<GrupoNoticia, string> = { ATIVO: '#00c896', SETOR: '#4da6ff', MERCADO: '#f0b429' }
const PAGINA = 40

export default function NoticiasPage() {
  const { noticias, falhas, loading, atualizando, erro, atualizar } = useNoticias()
  const [grupo, setGrupo] = useState<GrupoNoticia | 'TODAS'>('TODAS')
  const [tema, setTema] = useState('')
  const [busca, setBusca] = useState('')
  const [limite, setLimite] = useState(PAGINA)
  const [marcadas, setMarcadas] = useState<ReadonlySet<string>>(new Set())
  // marcadas valem mesmo que o filtro mude; quem sumiu numa atualização sai da conta
  const selecionadas = noticias.filter((n) => marcadas.has(n.link))
  const alternar = (link: string) => setMarcadas((s) => {
    const nova = new Set(s)
    if (!nova.delete(link)) nova.add(link)
    return nova
  })

  const doGrupo = useMemo(
    () => noticias.filter((n) => grupo === 'TODAS' || n.temas.some((t) => t.grupo === grupo)),
    [noticias, grupo],
  )
  const temas = useMemo(
    () => [...new Set(doGrupo.flatMap((n) => n.temas.filter((t) => grupo === 'TODAS' || t.grupo === grupo).map((t) => t.rotulo)))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [doGrupo, grupo],
  )
  const termo = busca.trim().toLowerCase()
  const lista = doGrupo.filter((n) =>
    (!tema || n.temas.some((t) => t.rotulo === tema)) &&
    (!termo || `${n.titulo} ${n.fonte}`.toLowerCase().includes(termo)))

  return (
    <div className="p-5">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-1">
        <h1 className="flex items-center gap-2 text-[19px] font-semibold text-white"><Newspaper size={18} /> Notícias</h1>
        <button type="button" onClick={() => atualizar()} disabled={atualizando} data-tutorial="noticias-atualizar"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 text-[13px] text-white/80 hover:bg-white/5 disabled:opacity-50">
          <RefreshCw size={14} className={atualizando ? 'animate-spin' : ''} /> Atualizar
        </button>
      </div>
      <p className="text-[13px] mb-4" style={{ color: MUTED }}>
        Manchetes dos últimos 30 dias sobre os seus ativos, os setores deles e o mercado. Fonte: Google Notícias.
      </p>

      <div className="flex flex-wrap items-center gap-2 mb-4" data-tutorial="noticias-filtros">
        {FILTROS.map((f) => (
          <button key={f.id} type="button" aria-pressed={grupo === f.id}
            onClick={() => { setGrupo(f.id); setTema(''); setLimite(PAGINA) }}
            className={`px-3 py-1.5 rounded-lg text-[13px] font-medium ${grupo === f.id ? 'bg-av-green/15 text-av-green' : 'text-white/60 hover:bg-white/5'}`}>
            {f.label}
          </button>
        ))}
        <select aria-label="Ativo ou assunto" value={tema} onChange={(e) => { setTema(e.target.value); setLimite(PAGINA) }}
          className="bg-[#252d42] border border-white/10 rounded-lg px-3 py-1.5 text-[13px] text-white">
          <option value="">Todos os assuntos</option>
          {temas.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <input aria-label="Procurar nas manchetes" value={busca} onChange={(e) => { setBusca(e.target.value); setLimite(PAGINA) }}
          placeholder="Procurar nas manchetes"
          className="flex-1 min-w-[180px] bg-[#252d42] border border-white/10 rounded-lg px-3 py-1.5 text-[13px] text-white outline-none focus:border-av-green" />
      </div>

      <PainelNoticiasIA noticias={selecionadas.length ? selecionadas : lista}
        marcadas={selecionadas.length} filtro={`${grupo}|${tema}`} aoLimpar={() => setMarcadas(new Set())} />

      {erro && <p className="text-[13px] mb-3 text-av-amber">{erro}</p>}
      {falhas > 0 && <p className="text-[12px] mb-3" style={{ color: MUTED }}>{falhas} busca(s) não responderam; tente atualizar.</p>}

      {loading ? (
        <p className="text-[13px]" style={{ color: MUTED }}>Buscando notícias… pode levar alguns segundos.</p>
      ) : lista.length === 0 ? (
        <p className="text-[13px]" style={{ color: MUTED }}>
          {noticias.length === 0 ? 'Nenhuma notícia. Cadastre posições em Investimentos para acompanhar os seus ativos.' : 'Nada com esses filtros.'}
        </p>
      ) : (
        <ul className="flex flex-col gap-2" data-tutorial="noticias-lista">
          {lista.slice(0, limite).map((n) => (
            <li key={n.link} className={`flex items-start rounded-xl border bg-white/[0.02] hover:bg-white/5 ${marcadas.has(n.link) ? 'border-av-green/60' : 'border-white/10'}`}>
              <label className="pl-4 pr-1 py-3.5 cursor-pointer" title="Marcar para resumir">
                <input type="checkbox" className="w-4 h-4 accent-[#00c896] cursor-pointer" checked={marcadas.has(n.link)}
                  onChange={() => alternar(n.link)} aria-label={`Marcar: ${n.titulo}`} />
              </label>
              <a href={n.link} target="_blank" rel="noopener noreferrer" className="block flex-1 min-w-0 pl-2 pr-4 py-3">
                <span className="flex items-start gap-2 text-[14px] text-white/90">
                  <span className="flex-1">{n.titulo}</span>
                  <ExternalLink size={14} className="shrink-0 mt-1 text-white/40" />
                </span>
                <span className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[12px]" style={{ color: MUTED }}>
                  {n.temas.map((t) => (
                    <span key={t.rotulo} className="px-2 py-0.5 rounded-full bg-white/5" style={{ color: COR[t.grupo] }}>{t.rotulo}</span>
                  ))}
                  <span>{n.fonte} · {new Date(n.data).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
      {lista.length > limite && (
        <button type="button" onClick={() => setLimite((l) => l + PAGINA)} className="mt-3 text-[13px] text-blue-300 hover:text-blue-200">
          Ver mais ({lista.length - limite})
        </button>
      )}

      <TutorialTour pageKey="noticias-v1" passos={TUTORIAL_NOTICIAS} />
    </div>
  )
}
