// Liquidação de ativo (lib pura). Números do caso RBRR11 → PCIP11.
import { calcularLiquidacao } from '../FrontEnd/src/lib/liquidacao'

const base = {
  quantidade: 100, precoMedio: 95, valorPorCota: 69.06834375, fator: 0.9747038,
  precoDestino: 68.6, dinheiroPorCota: 2.203663, aliquotaIrPct: 20,
}

describe('liquidação de ativo', () => {
  it('CA-LIQ01 — cotas inteiras, fração, dinheiro e valores das pernas', () => {
    expect(calcularLiquidacao(base)).toEqual({
      valorSaida: 6906.83, inteiras: 97, fracao: 0.47038, custoEntrada: 6654.2,
      valorFracao: 32.27, dinheiroBruto: 220.37, ir: 0,
    })
  })
  it('CA-LIQ02 — IR só sobre o ganho e nunca maior que o dinheiro', () => {
    expect(calcularLiquidacao({ ...base, precoMedio: 65 }).ir).toBe(81.37)
    expect(calcularLiquidacao({ ...base, precoMedio: 1 }).ir).toBe(220.37)
  })
})
