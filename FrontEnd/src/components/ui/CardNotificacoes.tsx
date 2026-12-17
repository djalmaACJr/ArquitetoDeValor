// Perfil › Notificações (preferência deste aparelho/navegador).
import { useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { useAuth } from '../../hooks/useAuth'
import {
  desligarNotificacoes, horaDoAviso, ligarNotificacoes, notificacoesLigadas, notificacoesSuportadas,
  salvarHora, salvarTipos, tiposMarcados,
} from '../../lib/notificacoes'
import type { TipoAviso } from '../../../../supabase/functions/_shared/avisos'
import { Toggle } from './shared'

const OPCOES: { tipo: TipoAviso; rotulo: string }[] = [
  { tipo: 'contas', rotulo: 'Contas que vencem no dia' },
  { tipo: 'fatura', rotulo: 'Vencimento da fatura do cartão' },
  { tipo: 'datacom', rotulo: 'Data COM dos seus ativos' },
  { tipo: 'proventos', rotulo: 'Proventos a receber no dia' },
  { tipo: 'lembretes', rotulo: 'Lembretes e eventos da Agenda do dia' },
]

export default function CardNotificacoes() {
  const { session } = useAuth()
  const uid = session?.user?.id
  const [ligadas, setLigadas] = useState<boolean | null>(null)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  if (!uid) return null
  const ativo = ligadas ?? notificacoesLigadas(uid)
  const suportado = notificacoesSuportadas()
  const nativo = Capacitor.isNativePlatform()
  const marcados = tiposMarcados(uid)
  const hora = horaDoAviso(uid)

  const mudarHora = async (nova: number) => {
    setErro('')
    setSalvando(true)
    try {
      const falha = await salvarHora(uid, nova)
      if (falha) setErro(falha)
    } catch {
      setErro('Não foi possível salvar o horário.')
    }
    setSalvando(false)
  }

  const marcar = async (tipo: TipoAviso, marcado: boolean) => {
    setErro('')
    setSalvando(true)
    try {
      const novos = marcado ? [...marcados, tipo] : marcados.filter((t) => t !== tipo)
      const falha = await salvarTipos(uid, novos)
      if (falha) setErro(falha)
    } catch {
      setErro('Não foi possível salvar a escolha.')
    }
    setSalvando(false)
  }

  const mudar = async (ligar: boolean) => {
    setErro('')
    setSalvando(true)
    try {
      if (ligar) {
        const falha = await ligarNotificacoes(uid)
        if (falha) setErro(falha)
        else setLigadas(true)
      } else {
        await desligarNotificacoes(uid)
        setLigadas(false)
      }
    } catch {
      setErro('Não foi possível alterar as notificações neste aparelho.')
    }
    setSalvando(false)
  }

  return (
    <section className="bg-[#1a1f2e] border border-white/10 rounded-xl p-5" data-tutorial="perfil-notificacoes">
      <h2 className="text-[15px] font-semibold text-white/85 mb-1">Notificações</h2>
      <p className="text-[13px] mb-3" style={{ color: '#8b92a8' }}>
        Avisos no horário que você escolher, só sobre o que você marcar.
        {nativo ? ' No app, os avisos são preparados com os dados da última vez em que ele foi aberto.'
          : ' Chegam mesmo com a aba fechada.'}
        {' '}Para pará-los neste aparelho, desligue aqui ou use o botão Sair.
      </p>
      {suportado
        ? <Toggle checked={ativo} onChange={(v) => { if (!salvando) void mudar(v) }} label="Receber notificações neste aparelho" />
        : <p className="text-[13px] text-white/70">
            {nativo ? 'Atualize o app para usar as notificações.' : 'Este navegador não tem suporte a notificações.'}
          </p>}
      {suportado && ativo && (
        <div className="mt-3 ml-1 pl-4 border-l border-white/10 flex flex-col gap-2">
          <label className="flex items-center gap-2 text-[13px] text-white/85">
            Horário dos avisos
            <select value={hora} disabled={salvando} onChange={(e) => void mudarHora(Number(e.target.value))}
              className="bg-[#1a1f2e] border border-white/15 rounded-lg px-2 py-1"
              style={{ color: '#e8eaf0', colorScheme: 'dark' }}>
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>
              ))}
            </select>
            <span style={{ color: '#8b92a8' }}>{nativo ? 'hora do aparelho' : 'horário de Brasília'}</span>
          </label>
          {OPCOES.map((o) => (
            <Toggle key={o.tipo} label={o.rotulo} checked={marcados.includes(o.tipo)}
              onChange={(v) => { if (!salvando) void marcar(o.tipo, v) }} />
          ))}
          {marcados.length === 0 && <p className="text-[13px] text-white/70">Nenhum aviso marcado: nada será enviado.</p>}
        </div>
      )}
      {erro && <p className="text-[13px] mt-2" style={{ color: '#ff5c7a' }}>{erro}</p>}
    </section>
  )
}
