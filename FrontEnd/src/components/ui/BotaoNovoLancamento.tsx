// src/components/ui/BotaoNovoLancamento.tsx
import { Plus, TrendingDown, TrendingUp, ArrowLeftRight, Bell, StickyNote, type LucideIcon } from 'lucide-react'

type TipoTx = 'DESPESA' | 'RECEITA' | 'TRANSFERENCIA'

interface Props {
  onSelect:    (tipo: TipoTx) => void
  onLembrete?: () => void
  /** Abre o painel de notas rápidas (ex.: anexada a um botão/ref no cabeçalho). */
  onNota?:     () => void
  className?:  string
}

const OPCOES: { tipo: TipoTx; label: string; cor: string; Icon: LucideIcon }[] = [
  { tipo: 'DESPESA',       label: 'Despesa',      cor: '#f87171', Icon: TrendingDown   },
  { tipo: 'RECEITA',       label: 'Receita',       cor: '#4ade80', Icon: TrendingUp     },
  { tipo: 'TRANSFERENCIA', label: 'Transferência', cor: '#60a5fa', Icon: ArrowLeftRight },
]

export default function BotaoNovoLancamento({ onSelect, onLembrete, onNota, className }: Props) {
  return (
    <div className={`relative group${className ? ` ${className}` : ''}`}>
      <button
        onClick={() => onSelect('DESPESA')}
        className="w-full sm:w-auto flex items-center justify-center gap-1.5 bg-av-green text-[15px] sm:text-[16px] font-semibold px-3 py-1.5 rounded-lg hover:bg-av-green/90 transition-colors whitespace-nowrap"
        style={{ color: '#0a0f1a' }}
      >
        <Plus size={14} /> Novo lançamento
      </button>

      {/* Dropdown — fade + slide ao passar o mouse */}
      <div
        className="absolute right-0 top-full pt-1 z-50
          opacity-0 -translate-y-1 pointer-events-none
          group-hover:opacity-100 group-hover:translate-y-0 group-hover:pointer-events-auto
          transition-all duration-200 ease-out"
      >
        <div
          className="rounded-xl border border-white/10 shadow-xl overflow-hidden"
          style={{ background: '#1a2235', minWidth: '170px' }}
        >
          {OPCOES.map(({ tipo, label, cor, Icon }) => (
            <button
              key={tipo}
              onClick={() => onSelect(tipo)}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-[17px] font-medium transition-colors hover:bg-white/5"
              style={{ color: '#e8eaf0' }}
            >
              <Icon size={14} style={{ color: cor, flexShrink: 0 }} />
              {label}
            </button>
          ))}

          {(onLembrete || onNota) && <div className="mx-3 border-t border-white/8" />}

          {onLembrete && (
            <button
              onClick={onLembrete}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-[17px] font-medium transition-colors hover:bg-white/5"
              style={{ color: '#e8eaf0' }}
            >
              <Bell size={14} style={{ color: '#f0b429', flexShrink: 0 }} />
              Lembrete
            </button>
          )}

          {onNota && (
            <button
              onClick={onNota}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-[17px] font-medium transition-colors hover:bg-white/5"
              style={{ color: '#e8eaf0' }}
            >
              <StickyNote size={14} style={{ color: '#f0cf5a', flexShrink: 0 }} />
              Nota
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
