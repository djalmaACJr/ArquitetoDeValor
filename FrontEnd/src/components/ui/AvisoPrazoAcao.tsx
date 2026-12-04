// Prazos que exigem ação (informar preço médio, preferência). Sem ativoId é o
// aviso de login; com ativoId, ou `fixo`, é uma faixa dentro da página. Só some
// de vez com "Já fiz".
import { useState } from 'react'
import { AlarmClock, ExternalLink, X } from 'lucide-react'
import { usePrazosAcao, type PrazoAcao } from '../../hooks/usePrazosAcao'
import { formatData } from '../../lib/utils'

// eslint-disable-next-line react-refresh/only-export-components
export function contagem(prazo: string) {
  const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
  const dias = Math.round((Date.parse(prazo) - Date.parse(hoje)) / 86_400_000)
  if (dias < 0) return `PRAZO VENCIDO há ${-dias} dia${dias === -1 ? '' : 's'}`
  if (dias === 0) return 'VENCE HOJE'
  return `faltam ${dias} dia${dias === 1 ? '' : 's'}`
}

export function LinkDocumento({ url }: { url: string }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold"
      style={{ background: '#f0b429', color: '#221a0a' }}>
      <ExternalLink size={12} /> Abrir o documento
    </a>
  )
}

export default function AvisoPrazoAcao({ ativoId, fixo }: { ativoId?: string; fixo?: boolean }) {
  const { prazos, marcarFeito, marcando } = usePrazosAcao()
  const [fechado, setFechado] = useState(false)
  const flutuante = !ativoId && !fixo
  const lista: PrazoAcao[] = ativoId ? prazos.filter((p) => p.ativo_id === ativoId) : prazos
  if (lista.length === 0 || (flutuante && fechado)) return null

  return (
    <div role="alert" className={`pointer-events-auto rounded-xl border-2 p-4 ${flutuante ? 'w-[360px] max-w-[calc(100vw-2rem)] shadow-2xl' : ''}`}
      style={{ borderColor: '#f0b429', background: '#2b2008', boxShadow: '0 0 18px rgba(240,180,41,0.35)' }}>
      <div className="flex items-center gap-2">
        <AlarmClock size={16} style={{ color: '#f0b429' }} />
        <p className="flex-1 text-[14px] font-semibold" style={{ color: '#fff' }}>Você precisa agir</p>
        {flutuante && <button type="button" aria-label="Fechar" onClick={() => setFechado(true)} className="hover:opacity-80" style={{ color: '#fff' }}><X size={15} /></button>}
      </div>
      <ul className={`mt-2 space-y-3 ${flutuante ? 'max-h-64 overflow-auto' : ''}`}>
        {lista.map((p) => (
          <li key={p.chave} className="text-[13px]" style={{ color: '#f3ead6' }}>
            <p className="font-semibold" style={{ color: '#fff' }}>{p.ticker}: {p.titulo}</p>
            <p style={{ color: '#f0b429' }}>Até {formatData(p.prazo)} · {contagem(p.prazo)}</p>
            <p>{p.fazer} {p.consequencia}</p>
            <div className="mt-1 flex items-center gap-3 text-[12px]">
              <button type="button" disabled={marcando} onClick={() => marcarFeito(p.chave)} className="px-2.5 py-1 rounded-md border hover:opacity-80" style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.4)' }}>Já fiz</button>
              {p.url_documento && <LinkDocumento url={p.url_documento} />}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
