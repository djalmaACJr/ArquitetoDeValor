import { NavLink } from 'react-router-dom'
import {
  ICONE_RENDA_FIXA, ICONE_ATUALIZACAO, ICONE_PARCELADO, ICONE_ALUGUEL, ICONE_FINANCEIRA, ICONE_ANTECIPACAO, ICONE_HP12C,
} from '../../lib/iconesCalculadoras'

// Abas da área de calculadoras de ferramentas, fora do módulo de Investimentos (cada uma é uma rota).
const ABAS = [
  { to: '/calculadoras', label: 'Renda fixa', end: true, Icone: ICONE_RENDA_FIXA },
  { to: '/calculadoras/atualizacao-monetaria', label: 'Atualização monetária', end: false, Icone: ICONE_ATUALIZACAO },
  { to: '/calculadoras/parcelado-vista', label: 'À vista × parcelado', end: false, Icone: ICONE_PARCELADO },
  { to: '/calculadoras/aluguel-compra', label: 'Alugar × comprar', end: false, Icone: ICONE_ALUGUEL },
  { to: '/calculadoras/financeira', label: 'Financeira', end: false, Icone: ICONE_FINANCEIRA },
  { to: '/calculadoras/antecipacao', label: 'Antecipar parcelas', end: false, Icone: ICONE_ANTECIPACAO },
  { to: '/calculadoras/hp12c', label: 'HP-12C', end: false, Icone: ICONE_HP12C },
] as const

export default function CalculadorasAbas() {
  return (
    <div className="flex gap-1 mb-4 overflow-x-auto whitespace-nowrap border-b border-white/10" role="navigation" aria-label="Calculadoras">
      {ABAS.map(({ to, label, end, Icone }) => (
        <NavLink key={to} to={to} end={end}
          className={({ isActive }) =>
            `flex items-center gap-1.5 px-4 py-2 text-[14px] font-medium -mb-px border-b-2 transition-colors ${
              isActive ? 'border-av-green text-av-green' : 'border-transparent text-white/60 hover:text-white'
            }`}>
          <Icone size={15} aria-hidden="true" />
          {label}
        </NavLink>
      ))}
    </div>
  )
}
