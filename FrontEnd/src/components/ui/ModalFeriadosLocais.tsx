import { useCallback, useEffect, useState } from 'react'
import { X, MapPin, Trash2, Pencil } from 'lucide-react'
import { useFeriadosLocais } from '../../hooks/useFeriadosLocais'
import type { FeriadoLocal } from '../../types'

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const DIAS_NO_MES = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

interface Props { aberto: boolean; onFechar: () => void }

const dd = (n: number) => String(n).padStart(2, '0')

// Cadastro dos feriados municipais/estaduais do usuário. Não existe base gratuita e
// confiável por município, então quem informa é o usuário — pode ter vários municípios.
export default function ModalFeriadosLocais({ aberto, onFechar }: Props) {
  const { feriados, criar, editar, excluir } = useFeriadosLocais(aberto)
  const [editando, setEditando] = useState<FeriadoLocal | null>(null)
  const [nome, setNome] = useState('')
  const [dia, setDia] = useState('')
  const [mes, setMes] = useState(1)
  const [todoAno, setTodoAno] = useState(true)
  const [ano, setAno] = useState(String(new Date().getFullYear()))
  const [municipio, setMunicipio] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [perguntando, setPerguntando] = useState<string | null>(null) // nome do feriado recém-salvo

  // Ao fechar, a pergunta "cadastrar outro?" não pode voltar na próxima abertura.
  const fechar = useCallback(() => { setPerguntando(null); onFechar() }, [onFechar])

  useEffect(() => {
    if (!aberto) return
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar() }
    document.addEventListener('keydown', fn)
    return () => document.removeEventListener('keydown', fn)
  }, [aberto, fechar])

  if (!aberto) return null

  const municipios = [...new Set(feriados.map(f => f.municipio).filter((m): m is string => !!m))]

  function limpar() {
    setEditando(null); setNome(''); setDia(''); setMes(1); setTodoAno(true); setErro(null)
  }

  function carregar(f: FeriadoLocal) {
    setPerguntando(null); setEditando(f); setNome(f.nome); setDia(String(f.dia)); setMes(f.mes)
    setTodoAno(f.ano == null); if (f.ano != null) setAno(String(f.ano))
    setMunicipio(f.municipio ?? ''); setErro(null)
  }

  async function salvar() {
    const d = Number(dia)
    if (!nome.trim()) { setErro('Informe o nome do feriado.'); return }
    if (!Number.isInteger(d) || d < 1 || d > DIAS_NO_MES[mes - 1]) { setErro(`Informe um dia válido para ${MESES[mes - 1]}.`); return }
    const a = Number(ano)
    if (!todoAno && (!Number.isInteger(a) || a < 1900 || a > 2200)) { setErro('Informe um ano válido.'); return }
    setSalvando(true); setErro(null)
    const campos = { nome: nome.trim(), dia: d, mes, ano: todoAno ? null : a, municipio: municipio.trim() || null }
    const res = editando ? await editar(editando.id, campos) : await criar(campos)
    setSalvando(false)
    if (!res.ok) { setErro(res.erro ?? 'Erro ao salvar.'); return }
    limpar()
    setPerguntando(campos.nome)
  }

  const campo = 'bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 py-2 text-[15px] outline-none focus:border-[var(--text-muted)]'

  return (
    <>
      <div className="fixed inset-0 bg-black/60 z-[200]" onClick={fechar} />
      <div role="dialog" aria-modal="true" aria-label="Meus feriados locais"
        className="fixed z-[201] top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(560px,calc(100vw-32px))] max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            <MapPin size={16} style={{ color: 'var(--skin-acento, var(--av-green))' }} />
            <h2 className="text-[18px] font-semibold">Meus feriados locais</h2>
          </div>
          <button onClick={fechar} aria-label="Fechar"
            className="w-8 h-8 rounded-lg border border-[var(--border-subtle)] flex items-center justify-center hover:border-[var(--text-muted)]">
            <X size={14} />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-5">
          <p className="text-[14px]" style={{ color: 'var(--text-muted)' }}>
            Feriados municipais e estaduais mudam de cidade para cidade, então você informa os seus (como 8 de dezembro em Salvador).
            Cadastre os municípios que quiser e desligue os que não valem agora.
          </p>

          {perguntando ? (
            <div role="alert" className="flex flex-col gap-3 rounded-lg border border-[var(--border-subtle)] p-4">
              <p className="text-[15px]">“{perguntando}” foi salvo. Quer cadastrar outro feriado?</p>
              <div className="flex gap-2 justify-end">
                <button type="button" onClick={fechar}
                  className="px-4 py-2 rounded-lg border border-[var(--border-subtle)] text-[15px] hover:border-[var(--text-muted)]">Não, fechar</button>
                <button type="button" autoFocus onClick={() => setPerguntando(null)}
                  className="px-4 py-2 rounded-lg text-[15px] font-semibold bg-av-green text-[#0a0f1a]">Sim, cadastrar outro</button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <h3 className="text-[16px] font-semibold">{editando ? 'Editar feriado' : 'Novo feriado'}</h3>
              <input value={nome} onChange={e => setNome(e.target.value)} maxLength={100} placeholder="Nome (ex.: Dia da Conceição)"
                aria-label="Nome do feriado" className={campo} />
              <div className="flex gap-2 flex-wrap">
                <input value={dia} onChange={e => setDia(e.target.value.replace(/\D/g, '').slice(0, 2))} inputMode="numeric"
                  placeholder="Dia" aria-label="Dia" className={`${campo} w-20`} />
                <select value={mes} onChange={e => setMes(Number(e.target.value))} aria-label="Mês" className={`${campo} capitalize`}>
                  {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </select>
                <label className="flex items-center gap-1.5 text-[14px]">
                  <input type="checkbox" checked={todoAno} onChange={e => setTodoAno(e.target.checked)} /> Todo ano
                </label>
                {!todoAno && (
                  <input value={ano} onChange={e => setAno(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric"
                    aria-label="Ano" className={`${campo} w-24`} />
                )}
              </div>
              <input value={municipio} onChange={e => setMunicipio(e.target.value)} maxLength={80} list="municipios-feriados"
                placeholder="Município/UF (opcional, ex.: Salvador/BA)" aria-label="Município" className={campo} />
              <datalist id="municipios-feriados">{municipios.map(m => <option key={m} value={m} />)}</datalist>

              {erro && <p role="alert" className="text-[14px]" style={{ color: '#f87171' }}>{erro}</p>}
              <div className="flex gap-2 justify-end">
                {editando && (
                  <button type="button" onClick={limpar}
                    className="px-4 py-2 rounded-lg border border-[var(--border-subtle)] text-[15px] hover:border-[var(--text-muted)]">Cancelar edição</button>
                )}
                <button type="button" onClick={salvar} disabled={salvando}
                  className="px-4 py-2 rounded-lg text-[15px] font-semibold bg-av-green text-[#0a0f1a] disabled:opacity-50">
                  {salvando ? 'Salvando…' : editando ? 'Salvar alterações' : 'Adicionar feriado'}
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-5">
            <h3 className="text-[16px] font-semibold">Feriados cadastrados</h3>
          {feriados.length === 0 ? (
            <p className="text-[14px]" style={{ color: 'var(--text-muted)' }}>Nenhum feriado local cadastrado.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-[var(--border-faint)] border border-[var(--border-subtle)] rounded-lg">
              {feriados.map(f => (
                <li key={f.id} className="flex items-center gap-3 px-3 py-2" style={{ opacity: f.ativo ? 1 : 0.55 }}>
                  <input type="checkbox" checked={f.ativo} aria-label={`Mostrar ${f.nome}`}
                    onChange={e => void editar(f.id, { ativo: e.target.checked })} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] truncate">{f.nome}</p>
                    <p className="text-[13px] truncate" style={{ color: 'var(--text-muted)' }}>
                      {dd(f.dia)}/{dd(f.mes)}{f.ano != null ? `/${f.ano}` : ' · todo ano'}{f.municipio ? ` · ${f.municipio}` : ''}
                    </p>
                  </div>
                  <button type="button" aria-label={`Editar ${f.nome}`} onClick={() => carregar(f)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--tint-2)]"><Pencil size={14} /></button>
                  <button type="button" aria-label={`Excluir ${f.nome}`}
                    onClick={() => { if (window.confirm(`Excluir "${f.nome}"?`)) void excluir(f.id) }}
                    className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--tint-2)]"><Trash2 size={14} /></button>
                </li>
              ))}
            </ul>
          )}

          </div>
        </div>
      </div>
    </>
  )
}
