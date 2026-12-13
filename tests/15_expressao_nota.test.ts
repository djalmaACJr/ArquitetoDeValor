import { paraExpressao } from '../FrontEnd/src/lib/expressaoNota'

describe('Calculadora das notas — leitura do texto selecionado', () => {
  it('CA-EXP01 — milhar e decimal no formato brasileiro', () => {
    expect(paraExpressao('1.234,56 + 10')).toBe('1234.56 + 10')
    expect(paraExpressao('2.000.000-1')).toBe('2000000-1')
  })

  it('CA-EXP02 — ponto que não é de milhar continua decimal', () => {
    expect(paraExpressao('10.5*2')).toBe('10.5*2')
    expect(paraExpressao('1234.567')).toBe('1234.567')
    expect(paraExpressao('0.125*2')).toBe('0.125*2')
  })

  it('CA-EXP03 — ignora o que vem depois do "=" e texto comum', () => {
    expect(paraExpressao('1,5+1 = 2,5')).toBe('1.5+1')
    expect(paraExpressao('pagar aluguel')).toBeNull()
  })
})
