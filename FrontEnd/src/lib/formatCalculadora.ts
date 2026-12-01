// Constantes e helpers de formatação das calculadoras de decisão.
export const MUTED = '#8b92a8'
export const VERDE = '#00c896'
export const AMBAR = '#f0b429'
export const VERMELHO = '#f87171'

export const num = (v: string) => { const n = parseFloat(v.replace(',', '.')); return Number.isFinite(n) ? n : 0 }
export const pct = (v: number, casas = 2) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`
