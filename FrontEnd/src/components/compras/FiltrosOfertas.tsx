import { useState } from 'react'
import { X } from 'lucide-react'
import type { ResultadoCompra } from '../../types'
import { FILTROS_VAZIOS, nomeDaLoja, opcoesDe, temFiltro, type FiltrosOfertas } from '../../lib/filtrosOfertas'
import { campoCompras, estiloCampoCompras } from './formatos'

interface Props {
  ofertas: ResultadoCompra[]
  filtros: FiltrosOfertas
  onChange: (f: FiltrosOfertas) => void
  mostrando: number
}

function Grupo({ titulo, opcoes, marcados, onToggle }: { titulo: string; opcoes: { valor: string; qtd: number }[]; marcados: string[]; onToggle: (v: string) => void }) {
  const [todas, setTodas] = useState(false)
  if (opcoes.length < 2) return null
  const lista = todas ? opcoes : opcoes.slice(0, 8)
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[13px]" style={{ color: '#8b92a8' }}>{titulo}</span>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={titulo}>
        {lista.map(o => {
          const ativo = marcados.includes(o.valor)
          return (
            <button key={o.valor} type="button" aria-pressed={ativo} onClick={() => onToggle(o.valor)}
              className="px-2.5 py-1 rounded-full text-[13px] border transition-colors"
              style={ativo ? { color: '#00c896', borderColor: 'rgba(0,200,150,0.4)', background: 'rgba(0,200,150,0.08)' } : { color: '#aab1c5', borderColor: 'rgba(255,255,255,0.1)' }}>
              {o.valor} <span style={{ opacity: 0.7 }}>({o.qtd})</span>
            </button>
          )
        })}
        {opcoes.length > 8 && (
          <button type="button" onClick={() => setTodas(t => !t)} className="px-2 py-1 text-[13px] underline" style={{ color: '#8b92a8' }}>
            {todas ? 'Ver menos' : `Ver todas (${opcoes.length})`}
          </button>
        )}
      </div>
    </div>
  )
}

/** Filtros por loja, marca, modelo, frete grátis e preço máximo; só aparecem os que têm o que separar. */
export default function FiltrosOfertasBarra({ ofertas, filtros, onChange, mostrando }: Props) {
  const lojas = opcoesDe(ofertas, nomeDaLoja)
  const marcas = opcoesDe(ofertas, r => r.marca)
  const modelos = opcoesDe(ofertas, r => r.modelo)
  const algumFrete = ofertas.some(r => r.frete === 0)
  if (ofertas.length < 2) return null

  const alternar = (chave: 'lojas' | 'marcas' | 'modelos') => (v: string) =>
    onChange({ ...filtros, [chave]: filtros[chave].includes(v) ? filtros[chave].filter(x => x !== v) : [...filtros[chave], v] })

  return (
    <div className="rounded-lg border p-3 flex flex-col gap-3" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-[14px] font-medium" style={{ color: '#e8eaf0' }}>Filtrar resultados</span>
        <span className="text-[13px]" style={{ color: '#8b92a8' }}>Mostrando {mostrando} de {ofertas.length}</span>
        {temFiltro(filtros) && (
          <button type="button" onClick={() => onChange(FILTROS_VAZIOS)} className="flex items-center gap-1 text-[13px] underline" style={{ color: '#aab1c5' }}>
            <X size={12} /> Limpar filtros
          </button>
        )}
      </div>
      <Grupo titulo="Loja" opcoes={lojas} marcados={filtros.lojas} onToggle={alternar('lojas')} />
      <Grupo titulo="Marca" opcoes={marcas} marcados={filtros.marcas} onToggle={alternar('marcas')} />
      <Grupo titulo="Modelo" opcoes={modelos} marcados={filtros.modelos} onToggle={alternar('modelos')} />
      <div className="flex items-center gap-4 flex-wrap">
        {algumFrete && (
          <label className="flex items-center gap-1.5 text-[14px]" style={{ color: '#e8eaf0' }}>
            <input type="checkbox" checked={filtros.freteGratis} onChange={e => onChange({ ...filtros, freteGratis: e.target.checked })} /> Só frete grátis
          </label>
        )}
        <label className="flex items-center gap-2 text-[14px]" style={{ color: '#e8eaf0' }}>
          Preço até R$
          <input inputMode="decimal" value={filtros.precoAte ?? ''} placeholder="sem limite" aria-label="Preço máximo"
            onChange={e => { const n = Number(e.target.value.replace(',', '.')); onChange({ ...filtros, precoAte: e.target.value.trim() === '' || !Number.isFinite(n) ? null : n }) }}
            className={`${campoCompras} !w-32 !py-1`} style={estiloCampoCompras} />
        </label>
      </div>
    </div>
  )
}
