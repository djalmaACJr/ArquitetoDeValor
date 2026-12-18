export const brl = (n: number | null | undefined) =>
  n == null ? '—' : n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export const cepFormatado = (cep: string) => (cep.length === 8 ? `${cep.slice(0, 5)}-${cep.slice(5)}` : cep)

export const campoCompras = 'w-full rounded-lg px-3 py-2 text-[15px] outline-none border bg-transparent'
export const estiloCampoCompras = { color: '#e8eaf0', borderColor: 'rgba(255,255,255,0.12)' } as const
export const cartaoCompras = { background: '#1a1f2e', borderColor: 'rgba(255,255,255,0.06)' } as const
