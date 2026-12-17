import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { X, Copy, Check, Upload, RefreshCw, CalendarSync } from 'lucide-react'
import { useAgendaFeed } from '../../hooks/useAgendaFeed'
import { apiMutate } from '../../lib/api'
import { lerIcs } from '../../lib/ics'
import type { Lembrete } from '../../types'

interface Props {
  aberto:     boolean
  onFechar:   () => void
  lembretes:  Lembrete[]   // para não duplicar o que já existe ao importar
}

const LIMITE_IMPORTACAO = 500

const chaveEvento = (data: string, desc: string, hora: string | null) => `${data}|${desc.trim().toLowerCase()}|${hora?.slice(0, 5) ?? ''}`

// Duas formas de ligar a Agenda a outros calendários (Google, Outlook/Hotmail, Apple… qualquer um que aceite ICS):
//  1. assinar o link ICS (a Agenda aparece lá, atualizada sozinha, só leitura);
//  2. importar um arquivo .ics exportado de lá.
export default function ModalSincronizarAgenda({ aberto, onFechar, lembretes }: Props) {
  const qc = useQueryClient()
  const { url, loading, error, gerar, desativar, ocupado } = useAgendaFeed(aberto)
  const [copiado, setCopiado] = useState(false)
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null)
  const [importando, setImportando] = useState(false)
  const arquivoRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!aberto) return
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar() }
    document.addEventListener('keydown', fn)
    return () => document.removeEventListener('keydown', fn)
  }, [aberto, onFechar])

  if (!aberto) return null

  async function copiar() {
    if (!url) return
    try { await navigator.clipboard.writeText(url) } catch { /* sem permissão: o campo continua selecionável */ }
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2000)
  }

  async function acao(fn: () => Promise<unknown>) {
    setMsg(null)
    try { await fn() } catch (e) { setMsg({ tipo: 'erro', texto: (e as Error).message }) }
  }

  async function importar(arquivo: File) {
    setMsg(null)
    setImportando(true)
    try {
      const { eventos, simplificados, ignorados } = lerIcs(await arquivo.text())
      const existentes = new Set(lembretes.map(l => chaveEvento(l.data, l.descricao, l.hora_inicio)))
      const novos = eventos.filter(e => !existentes.has(chaveEvento(e.data, e.descricao, e.hora_inicio)))
      const duplicados = eventos.length - novos.length
      if (novos.length > LIMITE_IMPORTACAO) {
        setMsg({ tipo: 'erro', texto: `O arquivo tem ${novos.length} eventos novos; importe no máximo ${LIMITE_IMPORTACAO} por vez.` })
        return
      }
      let ok = 0, falhas = 0
      for (const e of novos) {
        const res = await apiMutate('/lembretes', 'POST', e)
        if (res.ok) ok++; else falhas++
      }
      await qc.invalidateQueries({ queryKey: ['lembretes'] })
      const partes = [`${ok} evento(s) importado(s)`]
      if (duplicados) partes.push(`${duplicados} já existia(m)`)
      if (simplificados) partes.push(`${simplificados} com repetição complexa entrou só uma vez`)
      if (ignorados) partes.push(`${ignorados} cancelado(s) ou exceção(ões) ignorado(s)`)
      if (falhas) partes.push(`${falhas} falharam`)
      setMsg({ tipo: falhas ? 'erro' : 'ok', texto: partes.join(' · ') + '.' })
    } catch {
      setMsg({ tipo: 'erro', texto: 'Não foi possível ler o arquivo. Use um arquivo .ics exportado de uma agenda.' })
    } finally {
      setImportando(false)
      if (arquivoRef.current) arquivoRef.current.value = ''
    }
  }

  const campo = 'w-full bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 py-2 text-[15px] outline-none'
  const botao = 'flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--border-subtle)] text-[14px] hover:border-[var(--text-muted)] disabled:opacity-50'

  return (
    <>
      <div className="fixed inset-0 bg-black/60 z-[200]" onClick={onFechar} />
      <div role="dialog" aria-modal="true" aria-label="Publicar a Agenda em outros calendários"
        className="fixed z-[201] top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(560px,calc(100vw-32px))] max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            <CalendarSync size={16} style={{ color: 'var(--skin-acento, var(--av-green))' }} />
            <h2 className="text-[18px] font-semibold">Publicar a Agenda em outros calendários</h2>
          </div>
          <button onClick={onFechar} aria-label="Fechar"
            className="w-8 h-8 rounded-lg border border-[var(--border-subtle)] flex items-center justify-center hover:border-[var(--text-muted)]">
            <X size={14} />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-6">
          <section className="flex flex-col gap-3">
            <h3 className="text-[16px] font-semibold">Ver seus eventos em outro calendário</h3>
            <p className="text-[14px]" style={{ color: 'var(--text-muted)' }}>
              Funciona com qualquer calendário que assine uma agenda por link (formato ICS): Google, Outlook, Apple, Thunderbird, Proton e outros, com qualquer e-mail. Assine o link abaixo na outra agenda. Os eventos criados aqui aparecem lá, mas editar lá não muda a Agenda do Arquiteto de Valor.
            </p>

            {loading ? (
              <p className="text-[14px]" style={{ color: 'var(--text-muted)' }}>Carregando…</p>
            ) : url ? (
              <>
                <div className="flex gap-2">
                  <input readOnly value={url} onFocus={e => e.currentTarget.select()} aria-label="Link da agenda" className={campo} />
                  <button type="button" onClick={copiar} className={botao}>
                    {copiado ? <Check size={14} /> : <Copy size={14} />}{copiado ? 'Copiado' : 'Copiar link'}
                  </button>
                </div>
                <div className="flex gap-2 flex-wrap">
                  <button type="button" disabled={ocupado} className={botao}
                    onClick={() => { if (window.confirm('O link atual deixa de funcionar e quem o assinou perde o acesso. Gerar um novo link?')) void acao(gerar) }}>
                    <RefreshCw size={14} /> Gerar novo link
                  </button>
                  <button type="button" disabled={ocupado} className={botao}
                    onClick={() => { if (window.confirm('Desativar o link? os calendários que assinaram deixam de receber seus eventos.')) void acao(desativar) }}>
                    Desativar link
                  </button>
                </div>
              </>
            ) : (
              <div>
                <button type="button" disabled={ocupado} className={botao} onClick={() => void acao(gerar)}>
                  Criar link de assinatura
                </button>
              </div>
            )}

            <div className="text-[14px] flex flex-col gap-2" style={{ color: 'var(--text-secondary)' }}>
              <p><b>Google Agenda:</b> em "Outras agendas", clique em + e escolha "Do URL". Cole o link e adicione.</p>
              <p><b>Outlook ou Hotmail:</b> em "Adicionar agenda", escolha "Assinar da Web". Cole o link e importe.</p>
              <p><b>Outros (Apple, Thunderbird, Proton…):</b> procure a opção de assinar ou adicionar uma agenda por URL/link e cole o endereço.</p>
              <p style={{ color: 'var(--text-muted)' }}>
                O Google costuma atualizar a cada algumas horas e o Outlook em até 3 horas. Quem tem o link vê os seus eventos: não o compartilhe.
                Gere um novo link para revogar o acesso.
              </p>
            </div>
          </section>

          <section className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-5">
            <h3 className="text-[16px] font-semibold">Trazer eventos de um arquivo .ics</h3>
            <p className="text-[14px]" style={{ color: 'var(--text-muted)' }}>
              Exporte sua agenda em formato .ics (no Google: "Configurações → Importar e exportar"; no Outlook e nos demais há opção parecida) e escolha o arquivo aqui.
              Eventos que já existem não são duplicados.
            </p>
            <div>
              <input ref={arquivoRef} type="file" accept=".ics,text/calendar" className="hidden" aria-label="Arquivo .ics"
                onChange={e => { const f = e.target.files?.[0]; if (f) void importar(f) }} />
              <button type="button" disabled={importando} className={botao} onClick={() => arquivoRef.current?.click()}>
                <Upload size={14} /> {importando ? 'Importando…' : 'Escolher arquivo .ics'}
              </button>
            </div>
          </section>

          {(msg || error) && (
            <p role="status" className="text-[14px] rounded-lg px-3 py-2 border"
              style={msg?.tipo === 'ok'
                ? { color: 'var(--text-primary)', borderColor: 'var(--border-subtle)', background: 'var(--tint-2)' }
                : { color: '#f87171', borderColor: 'rgba(248,113,113,0.25)', background: 'rgba(248,113,113,0.08)' }}>
              {msg?.texto ?? error}
            </p>
          )}
        </div>
      </div>
    </>
  )
}
