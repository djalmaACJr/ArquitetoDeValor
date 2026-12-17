import { useState, useEffect, useRef } from 'react'
import { X, Bell, Check } from 'lucide-react'
import { useLembretes } from '../../hooks/useLembretes'
import { hojeLocal } from '../../lib/utils'
import { COR_PADRAO_EVENTO, CORES_EVENTO } from '../../lib/coresEvento'
import { addDias, diffDias } from '../../lib/agendaOcorrencias'
import type { Lembrete } from '../../types'

type Repete = '' | 'DIARIA' | 'SEMANAL' | 'MENSAL' | 'ANUAL'

function somarHora(hhmm: string, minutos: number): string {
  const [h, m] = hhmm.split(':').map(Number)
  const t = Math.min(h * 60 + m + minutos, 23 * 60 + 59)
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}

const CAMPO_LIMITE = 'bg-[#252d42] border border-white/10 rounded-lg px-3 py-2 text-[17px] outline-none focus:border-av-green'

const NOMES_MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** Último dia do mês 'AAAA-MM'. */
const fimDoMes = (ym: string) => {
  const [y, m] = ym.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
}

interface Props {
  aberto:            boolean
  onFechar:          () => void
  lembrete?:         Lembrete | null   // se preenchido, abre em modo edição
  dataInicial?:      string            // YYYY-MM-DD
  descricaoInicial?: string
  /** HH:MM — pré-preenche o horário (clique num horário da Agenda). */
  horaInicial?:      string
  /** Mostra horário/cor/local (Agenda). Fora dela o lembrete segue só com data e descrição. */
  agenda?:           boolean
  onSalvo?:          () => void
}

export default function ModalLembrete({ aberto, onFechar, lembrete, dataInicial, descricaoInicial, horaInicial, agenda = false, onSalvo }: Props) {
  const hoje = hojeLocal()
  const { criar, editar } = useLembretes()

  const [data,      setData]      = useState(dataInicial ?? hoje)
  const [descricao, setDescricao] = useState(descricaoInicial ?? '')
  const [status,    setStatus]    = useState<'PENDENTE' | 'CONCLUIDO'>(lembrete?.status ?? 'PENDENTE')
  const [diaInteiro, setDiaInteiro] = useState(false)
  const [horaIni,   setHoraIni]   = useState('09:00')
  const [horaFim,   setHoraFim]   = useState('10:00')
  const [dataFim,   setDataFim]   = useState('')
  const [repete,    setRepete]    = useState<Repete>('')
  // O limite da repetição muda conforme a frequência, mas vira sempre uma data final (repete_ate):
  // diária = dia; semanal = nº de semanas; mensal = mês/ano; anual = ano.
  const [repeteAte, setRepeteAte] = useState('')
  const [semanas, setSemanas] = useState('')
  const [mesNum, setMesNum] = useState('') // '01'..'12'
  const [mesAno, setMesAno] = useState('') // 'AAAA'
  const [anoAte, setAnoAte] = useState('')
  const [cor,       setCor]       = useState<string | null>(null)
  const [local,     setLocal]     = useState('')
  const [salvando,  setSalvando]  = useState(false)
  const [erro,      setErro]      = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!aberto) return
    setData(lembrete?.data ?? dataInicial ?? hoje)
    setDescricao(lembrete?.descricao ?? descricaoInicial ?? '')
    setStatus(lembrete?.status ?? 'PENDENTE')
    const ini = lembrete ? lembrete.hora_inicio?.slice(0, 5) : horaInicial
    // Evento novo nasce com horário; só um evento salvo sem hora abre como "Dia inteiro".
    setDiaInteiro(lembrete ? !ini : false)
    setHoraIni(ini ?? '09:00')
    setHoraFim(lembrete?.hora_fim?.slice(0, 5) ?? (ini ? somarHora(ini, 60) : '10:00'))
    setDataFim(lembrete?.data_fim ?? lembrete?.data ?? dataInicial ?? hoje)
    setRepete(lembrete?.repete ?? '')
    const ate = lembrete?.repete_ate ?? ''
    setRepeteAte(ate)
    setSemanas(ate && lembrete ? String(Math.floor(diffDias(lembrete.data, ate) / 7) + 1) : '')
    setMesNum(ate.slice(5, 7))
    setMesAno(ate.slice(0, 4))
    setAnoAte(ate.slice(0, 4))
    setCor(lembrete?.cor ?? null)
    setLocal(lembrete?.local ?? '')
    setErro(null)
    setTimeout(() => inputRef.current?.focus(), 80)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, lembrete])

  // Fecha com Escape
  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape' && aberto) onFechar() }
    document.addEventListener('keydown', fn)
    return () => document.removeEventListener('keydown', fn)
  }, [aberto, onFechar])

  if (!aberto) return null

  const salvar = async () => {
    if (!descricao.trim()) { setErro('Informe uma descrição.'); return }
    if (!data)             { setErro('Informe uma data.'); return }
    if (agenda && dataFim && dataFim < data) { setErro('A data final não pode ser antes da inicial.'); return }
    let limite: string | null = null
    if (agenda && repete === 'DIARIA' && repeteAte) {
      if (repeteAte < data) { setErro('"Repetir até" deve ser a partir da data inicial.'); return }
      limite = repeteAte
    }
    if (agenda && repete === 'SEMANAL' && semanas.trim()) {
      const n = Number(semanas)
      if (!Number.isInteger(n) || n < 1 || n > 520) { setErro('Informe por quantas semanas o evento se repete (1 a 520).'); return }
      limite = addDias(data, 7 * (n - 1))
    }
    if (agenda && repete === 'MENSAL' && (mesNum || mesAno)) {
      if (!mesNum || !mesAno) { setErro('Escolha o mês e o ano do limite da repetição.'); return }
      const mesAte = `${mesAno}-${mesNum}`
      if (mesAte <= hoje.slice(0, 7)) { setErro('O mês final deve ser depois do mês atual.'); return }
      if (fimDoMes(mesAte) < data) { setErro('O mês final deve ser a partir da data inicial.'); return }
      limite = fimDoMes(mesAte)
    }
    if (agenda && repete === 'ANUAL' && anoAte) {
      const a = Number(anoAte)
      if (!Number.isInteger(a) || a < 1900 || a > 2200) { setErro('Informe um ano válido.'); return }
      if (a <= Number(data.slice(0, 4))) { setErro('O ano final deve ser depois do ano da data inicial.'); return }
      limite = `${a}-12-31`
    }
    if (agenda && !diaInteiro && (!dataFim || dataFim === data) && horaFim <= horaIni) { setErro('O fim deve ser depois do início.'); return }
    setSalvando(true)
    setErro(null)
    // Fora da Agenda não mexe nos campos de horário/cor/local do lembrete.
    const extra = agenda
      ? {
          hora_inicio: diaInteiro ? null : horaIni,
          hora_fim:    diaInteiro ? null : horaFim,
          cor,
          local:       local.trim() || null,
          data_fim:    dataFim && dataFim !== data ? dataFim : null, // mesmo dia = evento de um dia só
          repete:      repete || null,
          repete_ate:  repete ? limite : null,
        }
      : {}
    let res
    if (lembrete) {
      res = await editar(lembrete.id, { data, descricao: descricao.trim(), status, ...extra })
    } else {
      res = await criar({ data, descricao: descricao.trim(), ...extra })
    }
    setSalvando(false)
    if (res.ok) { onSalvo?.(); onFechar() }
    else setErro(res.erro ?? 'Erro ao salvar.')
  }

  return (
    <>
      {/* Overlay */}
      <div
        className="fixed inset-0 bg-black/60 z-[200]"
        onClick={onFechar}
      />

      {/* Modal */}
      <div
        role="dialog"
        aria-modal="true"
        className="fixed z-[201] top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2
          w-[min(420px,calc(100vw-32px))] rounded-2xl border border-white/10 flex flex-col"
        style={{ background: '#1a1f2e' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Bell size={15} style={{ color: '#f0b429' }} />
            <span className="text-[18px] font-semibold" style={{ color: '#e8eaf0' }}>
              {agenda ? (lembrete ? 'Editar evento' : 'Novo evento') : (lembrete ? 'Editar lembrete' : 'Novo lembrete')}
            </span>
          </div>
          <button
            onClick={onFechar}
            className="w-8 h-8 rounded-lg border border-white/10 flex items-center justify-center
              transition-all hover:border-white/30"
            style={{ color: '#8b92a8' }}
          >
            <X size={14} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 flex flex-col gap-4">
          {/* Descrição */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[15px] font-semibold uppercase tracking-wider" style={{ color: '#8b92a8' }}>
              Descrição
            </label>
            <input
              ref={inputRef}
              type="text"
              value={descricao}
              onChange={e => setDescricao(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') salvar() }}
              maxLength={200}
              placeholder="Descrição do lembrete…"
              className="w-full bg-[#252d42] border border-white/10 rounded-lg px-3 py-2
                text-[17px] outline-none focus:border-av-green transition-colors
                placeholder:text-white/30"
              style={{ color: '#e8eaf0' }}
            />
            <span className="text-right text-[14px]" style={{ color: '#8b92a8' }}>
              {descricao.length}/200
            </span>
          </div>

          {!agenda && (
            <div className="flex flex-col gap-1.5">
              <label className="text-[15px] font-semibold uppercase tracking-wider" style={{ color: '#8b92a8' }}>
                Data
              </label>
              <input
                type="date"
                value={data}
                onChange={e => setData(e.target.value)}
                className="w-full bg-[#252d42] border border-white/10 rounded-lg px-3 py-2
                  text-[17px] outline-none focus:border-av-green transition-colors"
                style={{ color: '#e8eaf0', colorScheme: 'dark' }}
              />
            </div>
          )}

          {agenda && (
            <>
              <label className="flex items-center gap-2 text-[16px] cursor-pointer w-fit" style={{ color: '#e8eaf0' }}>
                <input type="checkbox" checked={diaInteiro} onChange={e => setDiaInteiro(e.target.checked)} />
                Dia inteiro
              </label>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5 min-w-0">
                  <label className="text-[15px] font-semibold uppercase tracking-wider" style={{ color: '#8b92a8' }}>Início</label>
                  <input type="date" value={data} aria-label="Data de início"
                    onChange={e => { const n = e.target.value; if (!dataFim || dataFim === data || dataFim < n) setDataFim(n); setData(n) }}
                    className="w-full bg-[#252d42] border border-white/10 rounded-lg px-3 py-2 text-[17px] outline-none focus:border-av-green"
                    style={{ color: '#e8eaf0', colorScheme: 'dark' }} />
                  {!diaInteiro && (
                    <input type="time" value={horaIni} aria-label="Hora de início"
                      onChange={e => { setHoraIni(e.target.value); if (dataFim === data && horaFim <= e.target.value) setHoraFim(somarHora(e.target.value, 60)) }}
                      className="w-full bg-[#252d42] border border-white/10 rounded-lg px-3 py-2 text-[17px] outline-none focus:border-av-green"
                      style={{ color: '#e8eaf0', colorScheme: 'dark' }} />
                  )}
                </div>
                <div className="flex flex-col gap-1.5 min-w-0">
                  <label className="text-[15px] font-semibold uppercase tracking-wider" style={{ color: '#8b92a8' }}>Fim</label>
                  <input type="date" value={dataFim} min={data} aria-label="Data de fim"
                    onChange={e => setDataFim(e.target.value)}
                    className="w-full bg-[#252d42] border border-white/10 rounded-lg px-3 py-2 text-[17px] outline-none focus:border-av-green"
                    style={{ color: '#e8eaf0', colorScheme: 'dark' }} />
                  {!diaInteiro && (
                    <input type="time" value={horaFim} aria-label="Hora de fim"
                      onChange={e => setHoraFim(e.target.value)}
                      className="w-full bg-[#252d42] border border-white/10 rounded-lg px-3 py-2 text-[17px] outline-none focus:border-av-green"
                      style={{ color: '#e8eaf0', colorScheme: 'dark' }} />
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <select value={repete} onChange={e => setRepete(e.target.value as Repete)} aria-label="Repetição"
                  className="bg-[#252d42] border border-white/10 rounded-lg px-3 py-2 text-[17px] outline-none focus:border-av-green"
                  style={{ color: '#e8eaf0', colorScheme: 'dark' }}>
                  <option value="">Não repete</option>
                  <option value="DIARIA">Todos os dias</option>
                  <option value="SEMANAL">Toda semana</option>
                  <option value="MENSAL">Todo mês</option>
                  <option value="ANUAL">Todo ano</option>
                </select>
                {repete === 'DIARIA' && (
                  <>
                    <span className="text-[15px]" style={{ color: '#8b92a8' }}>até</span>
                    <input type="date" value={repeteAte} min={data} aria-label="Repetir até o dia (opcional)"
                      onChange={e => setRepeteAte(e.target.value)} className={CAMPO_LIMITE} style={{ color: '#e8eaf0', colorScheme: 'dark' }} />
                  </>
                )}
                {repete === 'SEMANAL' && (
                  <>
                    <span className="text-[15px]" style={{ color: '#8b92a8' }}>por</span>
                    <input type="number" inputMode="numeric" min={1} max={520} value={semanas} placeholder="semanas"
                      aria-label="Por quantas semanas (opcional)" onChange={e => setSemanas(e.target.value)}
                      className={`${CAMPO_LIMITE} w-28`} style={{ color: '#e8eaf0' }} />
                    <span className="text-[15px]" style={{ color: '#8b92a8' }}>semanas</span>
                  </>
                )}
                {repete === 'MENSAL' && (
                  <>
                    <span className="text-[15px]" style={{ color: '#8b92a8' }}>até</span>
                    <select value={mesNum} onChange={e => setMesNum(e.target.value)} aria-label="Repetir até o mês (opcional)"
                      className={CAMPO_LIMITE} style={{ color: '#e8eaf0', colorScheme: 'dark' }}>
                      <option value="">Mês</option>
                      {NOMES_MESES.map((nome, k) => {
                        const mm = String(k + 1).padStart(2, '0')
                        return <option key={mm} value={mm} disabled={mesAno === hoje.slice(0, 4) && mm <= hoje.slice(5, 7)}>{nome}</option>
                      })}
                    </select>
                    <select value={mesAno} onChange={e => setMesAno(e.target.value)} aria-label="Repetir até o ano (opcional)"
                      className={CAMPO_LIMITE} style={{ color: '#e8eaf0', colorScheme: 'dark' }}>
                      <option value="">Ano</option>
                      {Array.from({ length: 16 }, (_, k) => Number(hoje.slice(0, 4)) + k).map(a => <option key={a} value={a}>{a}</option>)}
                    </select>
                  </>
                )}
                {repete === 'ANUAL' && (
                  <>
                    <span className="text-[15px]" style={{ color: '#8b92a8' }}>até</span>
                    <input type="number" inputMode="numeric" min={Number(data.slice(0, 4)) + 1} max={2200} value={anoAte} placeholder="ano"
                      aria-label="Repetir até o ano (opcional)" onChange={e => setAnoAte(e.target.value.slice(0, 4))}
                      className={`${CAMPO_LIMITE} w-28`} style={{ color: '#e8eaf0' }} />
                  </>
                )}
              </div>
              {repete && lembrete && (
                <p className="text-[13px]" style={{ color: '#8b92a8' }}>Editar ou excluir vale para toda a série.</p>
              )}
              <input type="text" value={local} onChange={e => setLocal(e.target.value)} maxLength={200}
                placeholder="Local (opcional)"
                className="w-full bg-[#252d42] border border-white/10 rounded-lg px-3 py-2 text-[17px] outline-none focus:border-av-green placeholder:text-white/30"
                style={{ color: '#e8eaf0' }} />
              <div className="flex items-center gap-2" role="radiogroup" aria-label="Cor">
                {[null, ...CORES_EVENTO].map(c => (
                  <button key={c ?? 'padrao'} type="button" role="radio" aria-checked={cor === c}
                    title={c ? c : 'Cor padrão'} onClick={() => setCor(c)}
                    className="w-6 h-6 rounded-full border-2 transition-all"
                    style={{ background: c ?? COR_PADRAO_EVENTO, borderColor: cor === c ? '#fff' : 'transparent' }} />
                ))}
              </div>
            </>
          )}

          {/* Status — só ao editar */}
          {lembrete && !(agenda && repete) && (
            <button
              type="button"
              onClick={() => setStatus(s => s === 'CONCLUIDO' ? 'PENDENTE' : 'CONCLUIDO')}
              className="flex items-center gap-2 px-3 py-2 rounded-lg border transition-all text-[16px] font-semibold w-fit"
              style={{
                background: status === 'CONCLUIDO' ? 'rgba(0,200,150,0.1)'  : 'rgba(255,255,255,0.04)',
                border:     status === 'CONCLUIDO' ? '1px solid rgba(0,200,150,0.35)' : '1px solid rgba(255,255,255,0.1)',
                color:      status === 'CONCLUIDO' ? '#00c896' : '#8b92a8',
              }}
            >
              <Check size={13} />
              {status === 'CONCLUIDO' ? 'Concluído' : 'Pendente'}
            </button>
          )}

          {/* Erro */}
          {erro && (
            <p className="text-[16px] bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2"
              style={{ color: '#f87171' }}>
              {erro}
            </p>
          )}
        </div>

        {/* Rodapé */}
        <div className="px-5 pb-5 flex gap-2 justify-end">
          <button
            onClick={onFechar}
            className="px-4 py-2 rounded-lg border border-white/10 text-[16px] font-semibold
              transition-all hover:border-white/30"
            style={{ color: '#8b92a8' }}
          >
            Cancelar
          </button>
          <button
            onClick={salvar}
            disabled={salvando}
            className="px-4 py-2 rounded-lg text-[16px] font-semibold
              transition-all hover:opacity-90 disabled:opacity-50"
            style={{ background: '#f0b429', color: '#1a1f2e' }}
          >
            {salvando ? 'Salvando…' : lembrete ? 'Atualizar' : agenda ? 'Criar evento' : 'Criar lembrete'}
          </button>
        </div>
      </div>
    </>
  )
}
