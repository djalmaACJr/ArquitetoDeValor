import type { ReactNode } from 'react'
import { anguloPostIt } from '../../lib/muralEstilo'

/** Coluna de um mural automático (sem drag): fita, título, contagem e post-its. */
export function AgendaColuna({ nome, cor, icone, total, carregando, children }: {
  nome: string
  cor: string
  icone?: ReactNode
  total: number
  carregando?: boolean
  children: ReactNode
}) {
  return (
    <div data-mural="coluna" className="relative flex flex-col w-[280px] max-h-[75vh] flex-shrink-0 rounded-xl"
      style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 6px 16px rgba(0,0,0,0.25)' }}>
      <div data-mural="fita" className="absolute -top-2 left-7 w-14 h-5 rounded-sm shadow-sm -rotate-6 pointer-events-none"
        style={{ background: `${cor}cc` }} />
      <div className="flex items-center gap-1.5 px-2.5 pt-4 pb-2.5">
        {icone}
        <p className="text-[15px] font-semibold truncate" style={{ color: '#e8eaf0' }}>{nome}</p>
        <span className="text-[12px] flex-shrink-0 px-1.5 py-0.5 rounded-full" style={{ color: '#8b92a8', background: 'rgba(255,255,255,0.07)' }}>
          {total}
        </span>
      </div>
      <div className="flex-1 min-h-[80px] p-2.5 space-y-3 overflow-y-auto">
        {!carregando && total === 0 && (
          <p className="text-[13px] px-1" style={{ color: '#6b7280' }}>Nada aqui.</p>
        )}
        {children}
      </div>
    </div>
  )
}

export function PostItAgenda({ id, cor, pino, data, children }: {
  id: string
  cor: string
  pino: string
  /** YYYY-MM-DD */
  data: string
  children: ReactNode
}) {
  return (
    <div className="group relative rounded-sm shadow-lg select-none flex flex-col p-3 pt-4"
      style={{ background: cor, color: '#1a1f2e', transform: `rotate(${anguloPostIt(id)}deg)` }}>
      <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full shadow-md pointer-events-none"
        style={{ background: `radial-gradient(circle at 30% 30%, #fff, ${pino})` }} />
      {children}
      <span className="inline-flex items-center gap-1 text-[12px] font-medium mt-2 w-fit px-1.5 py-0.5 rounded-md order-1"
        style={{ background: 'rgba(0,0,0,0.15)' }}>
        {data.split('-').reverse().join('/')}
      </span>
    </div>
  )
}
