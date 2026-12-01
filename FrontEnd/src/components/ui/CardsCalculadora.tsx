// Blocos visuais compartilhados pelas calculadoras de decisão (à vista × parcelado, alugar × comprar).
import { MUTED } from '../../lib/formatCalculadora'

export function Card({ children, className = '', ...rest }: { children: React.ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`rounded-xl border border-white/10 bg-[#1a1f2e] p-4 ${className}`} {...rest}>{children}</div>
}

export function Destaque({ titulo, valor, cor = '#e8eaf0', sub, ...rest }: { titulo: string; valor: string; cor?: string; sub?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className="rounded-lg bg-[#252d42] px-3 py-2.5" {...rest}>
      <p className="text-[12px] uppercase tracking-wide" style={{ color: MUTED }}>{titulo}</p>
      <p className="text-[20px] font-bold" style={{ color: cor }}>{valor}</p>
      {sub && <p className="text-[12px]" style={{ color: MUTED }}>{sub}</p>}
    </div>
  )
}
