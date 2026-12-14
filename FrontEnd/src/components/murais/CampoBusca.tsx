import { Search, X } from 'lucide-react'

export default function CampoBusca({ valor, onChange, placeholder }: {
  valor: string
  onChange: (valor: string) => void
  placeholder: string
}) {
  return (
    <div className="relative w-full sm:w-[260px]">
      <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: '#8b92a8' }} />
      <input
        type="text"
        value={valor}
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => { if (e.key === 'Escape') onChange('') }}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full bg-white/[0.04] border border-white/10 rounded-lg pl-8 pr-8 py-2 text-[14px] outline-none focus:border-av-green"
        style={{ color: '#e8eaf0' }}
      />
      {valor && (
        <button type="button" onClick={() => onChange('')} title="Limpar busca"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md flex items-center justify-center hover:bg-white/10"
          style={{ color: '#8b92a8' }}>
          <X size={13} />
        </button>
      )}
    </div>
  )
}
