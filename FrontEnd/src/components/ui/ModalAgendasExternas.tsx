import { useEffect, useState } from 'react'
import { X, CalendarSync, Trash2, Pencil, RefreshCw } from 'lucide-react'
import { useAgendasExternas } from '../../hooks/useAgendasExternas'
import { CORES_EVENTO } from '../../lib/coresEvento'
import type { AgendaExterna } from '../../types'

interface Props { aberto: boolean; onFechar: () => void }

// Agendas do Google/Outlook/Hotmail vistas aqui (só leitura), por endereço ICS.
export default function ModalAgendasExternas({ aberto, onFechar }: Props) {
  const { agendas, lidas, criar, editar, excluir, atualizar, carregandoEventos } = useAgendasExternas(aberto)
  const [editando, setEditando] = useState<AgendaExterna | null>(null)
  const [nome, setNome] = useState('')
  const [url, setUrl] = useState('')
  const [cor, setCor] = useState(CORES_EVENTO[0])
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!aberto) return
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar() }
    document.addEventListener('keydown', fn)
    return () => document.removeEventListener('keydown', fn)
  }, [aberto, onFechar])

  if (!aberto) return null

  function limpar() { setEditando(null); setNome(''); setUrl(''); setCor(CORES_EVENTO[0]); setErro(null) }
  function carregar(a: AgendaExterna) { setEditando(a); setNome(a.nome); setUrl(a.url); setCor(a.cor); setErro(null) }

  async function salvar() {
    if (!nome.trim()) { setErro('Dê um nome para a agenda.'); return }
    if (!url.trim()) { setErro('Cole o endereço ICS da agenda.'); return }
    setSalvando(true); setErro(null)
    const campos = { nome: nome.trim(), url: url.trim(), cor }
    const res = editando ? await editar(editando.id, campos) : await criar(campos)
    setSalvando(false)
    if (!res.ok) { setErro(res.erro ?? 'Erro ao salvar.'); return }
    limpar()
  }

  const campo = 'bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 py-2 text-[15px] outline-none focus:border-[var(--text-muted)]'
  const situacao = (id: string) => {
    const l = lidas.find(x => x.id === id)
    if (!l) return null
    return l.erro ? { texto: l.erro, ok: false } : { texto: `${l.eventos.length} evento(s) lido(s)`, ok: true }
  }

  return (
    <>
      <div className="fixed inset-0 bg-black/60 z-[200]" onClick={onFechar} />
      <div role="dialog" aria-modal="true" aria-label="Agendas externas"
        className="fixed z-[201] top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(600px,calc(100vw-32px))] max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            <CalendarSync size={16} style={{ color: 'var(--skin-acento, var(--av-green))' }} />
            <h2 className="text-[18px] font-semibold">Agendas externas</h2>
          </div>
          <button onClick={onFechar} aria-label="Fechar"
            className="w-8 h-8 rounded-lg border border-[var(--border-subtle)] flex items-center justify-center hover:border-[var(--text-muted)]"><X size={14} /></button>
        </div>

        <div className="p-5 flex flex-col gap-5">
          <div className="text-[14px] flex flex-col gap-2" style={{ color: 'var(--text-muted)' }}>
            <p>Veja aqui os eventos das suas agendas de outros calendários (Google, Outlook, Apple e qualquer um que publique um link ICS). Eles aparecem só para leitura — para mudar um evento, edite na agenda de origem.</p>
            <p><strong>Google Agenda:</strong> Configurações → sua agenda → Integrar agenda → copie o <em>Endereço secreto no formato iCal</em>.</p>
            <p><strong>Outlook / Hotmail:</strong> Configurações → Calendário → Calendários compartilhados → Publicar um calendário → copie o link <em>ICS</em>.</p>
            <p>O endereço funciona como uma senha: quem o tiver lê a sua agenda. Mudanças na agenda de origem podem levar algumas horas para chegar aqui.</p>
          </div>

          {agendas.length > 0 && (
            <ul className="flex flex-col divide-y divide-[var(--border-faint)] border border-[var(--border-subtle)] rounded-lg">
              {agendas.map(a => {
                const s = a.ativo ? situacao(a.id) : null
                return (
                  <li key={a.id} className="flex items-center gap-3 px-3 py-2" style={{ opacity: a.ativo ? 1 : 0.55 }}>
                    <input type="checkbox" checked={a.ativo} aria-label={`Mostrar ${a.nome}`} onChange={e => void editar(a.id, { ativo: e.target.checked })} />
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ background: a.cor }} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] truncate">{a.nome}</p>
                      {s && <p className="text-[13px] truncate" style={{ color: s.ok ? 'var(--text-muted)' : '#f87171' }}>{s.texto}</p>}
                    </div>
                    <button type="button" aria-label={`Editar ${a.nome}`} onClick={() => carregar(a)}
                      className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--tint-2)]"><Pencil size={14} /></button>
                    <button type="button" aria-label={`Remover ${a.nome}`}
                      onClick={() => { if (window.confirm(`Remover "${a.nome}" da Agenda? A agenda original não é afetada.`)) void excluir(a.id) }}
                      className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--tint-2)]"><Trash2 size={14} /></button>
                  </li>
                )
              })}
            </ul>
          )}
          {agendas.some(a => a.ativo) && (
            <button type="button" onClick={() => void atualizar()} disabled={carregandoEventos}
              className="self-start flex items-center gap-1.5 text-[14px] underline-offset-2 hover:underline disabled:opacity-50" style={{ color: 'var(--text-muted)' }}>
              <RefreshCw size={13} className={carregandoEventos ? 'animate-spin' : ''} /> Atualizar agora
            </button>
          )}

          <div className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-5">
            <h3 className="text-[16px] font-semibold">{editando ? 'Editar agenda' : 'Adicionar agenda'}</h3>
            <input value={nome} onChange={e => setNome(e.target.value)} maxLength={80} placeholder="Nome (ex.: Google pessoal)" aria-label="Nome da agenda" className={campo} />
            <input value={url} onChange={e => setUrl(e.target.value)} placeholder="Endereço ICS (https:// ou webcal://)" aria-label="Endereço ICS" className={campo} autoComplete="off" spellCheck={false} />
            <div className="flex items-center gap-2" role="radiogroup" aria-label="Cor">
              {CORES_EVENTO.map(c => (
                <button key={c} type="button" role="radio" aria-checked={cor === c} aria-label={`Cor ${c}`} onClick={() => setCor(c)}
                  className="w-6 h-6 rounded-full" style={{ background: c, outline: cor === c ? '2px solid var(--text-primary)' : 'none', outlineOffset: 2 }} />
              ))}
            </div>
            {erro && <p role="alert" className="text-[14px]" style={{ color: '#f87171' }}>{erro}</p>}
            <div className="flex gap-2 justify-end">
              {editando && (
                <button type="button" onClick={limpar}
                  className="px-4 py-2 rounded-lg border border-[var(--border-subtle)] text-[15px] hover:border-[var(--text-muted)]">Cancelar edição</button>
              )}
              <button type="button" onClick={salvar} disabled={salvando}
                className="px-4 py-2 rounded-lg text-[15px] font-semibold bg-av-green text-[#0a0f1a] disabled:opacity-50">
                {salvando ? 'Salvando…' : editando ? 'Salvar alterações' : 'Adicionar agenda'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
