// Simulador HP-12C — motor puro; roda no job api-base.
import { estadoInicial, executarSequencia, textoVisor, sequenciaParaTeclas, type Hp12cEstado } from '../FrontEnd/src/lib/hp12c'

const rodar = (seq: string, base: Hp12cEstado = estadoInicial()) => executarSequencia(base, seq)
const visor = (seq: string, base?: Hp12cEstado) => textoVisor(rodar(seq, base))

describe('HP-12C — pilha RPN e aritmética', () => {
  it('CA-HP01 — RPN: (3 + 4) × 5 = 35', () => { expect(visor('3 ENTER 4 + 5 *')).toBe('35,00') })
  it('CA-HP02 — a ordem de y e x importa na subtração e divisão', () => {
    expect(visor('10 ENTER 4 -')).toBe('6,00')
    expect(visor('1 ENTER 8 /')).toBe('0,13')
    expect(visor('1 ENTER 8 / f 4')).toBe('0,1250')
  })
  it('CA-HP03 — CHS na digitação e no resultado', () => {
    expect(visor('5 CHS')).toBe('-5')
    expect(visor('5 ENTER 3 + CHS')).toBe('-8,00')
  })
  it('CA-HP04 — x≷y, R↓ e g LSTx', () => {
    expect(visor('1 ENTER 2 XY')).toBe('1,00')
    expect(visor('1 ENTER 2 ENTER 3 ENTER 4 RDN')).toBe('3,00')
    expect(visor('6 ENTER 2 / g XY')).toBe('2,00')    // LSTx = último X antes da divisão
  })
  it('CA-HP05 — %, Δ% e %T mantêm Y', () => {
    expect(visor('200 ENTER 15 %')).toBe('30,00')
    expect(visor('50 ENTER 60 Δ%')).toBe('20,00')
    expect(visor('80 ENTER 20 %T')).toBe('25,00')
  })
  it('CA-HP06 — funções de uma tecla: 1/x, yˣ, √x, eˣ, LN, FRAC, INTG', () => {
    expect(visor('4 RECIP')).toBe('0,25')
    expect(visor('2 ENTER 10 YX')).toBe('1024,00')
    expect(visor('16 g YX')).toBe('4,00')
    expect(visor('1 g RECIP')).toBe('2,72')
    expect(visor('1 g PCTT')).toBe('0,00')
    expect(visor('3,75 g DPCT')).toBe('0,75')
    expect(visor('3,75 g PCT')).toBe('3,00')
  })
  it('CA-HP07 — erros: divisão por zero e limpeza na tecla seguinte', () => {
    const e = rodar('1 ENTER 0 /')
    expect(textoVisor(e)).toBe('Error 0')
    expect(textoVisor(rodar('5', e))).toBe('0,00')   // a tecla após o erro só limpa o aviso
  })
  it('CA-HP08 — casas decimais com f e f RND', () => {
    expect(visor('2 ENTER 3 / f 0')).toBe('1')
    expect(visor('2 ENTER 3 / f 4')).toBe('0,6667')
    const s = rodar('2 ENTER 3 / f 2 f PMT 3 *')   // RND arredonda para 0,67 antes de multiplicar
    expect(s.stack[0]).toBeCloseTo(2.01, 9)
  })
})

describe('HP-12C — memórias e CLEAR', () => {
  it('CA-HP09 — STO/RCL em memória', () => {
    expect(visor('5 STO 1 CLX RCL 1')).toBe('5,00')
    expect(visor('7 STO 3 2 RCL 3 +')).toBe('9,00')
  })
  it('CA-HP10 — f CLEAR REG zera tudo e f CLEAR FIN só os financeiros', () => {
    const a = rodar('5 STO 1 100 PV f CLX')
    expect(a.mem[1]).toBe(0); expect(a.regs.pv).toBe(0)
    const b = rodar('5 STO 1 100 PV f XY')
    expect(b.mem[1]).toBe(5); expect(b.regs.pv).toBe(0)
  })
})

describe('HP-12C — financeiro', () => {
  it('CA-HP11 — FV de um aporte único: 1000 CHS PV, 12 n, 1 i → 1.126,83', () => {
    expect(visor('1000 CHS PV 12 n 1 i FV')).toBe('1126,83')
  })
  it('CA-HP12 — PMT de um financiamento: -945,60', () => { expect(visor('10000 PV 12 n 2 i PMT')).toBe('-945,60') })
  it('CA-HP13 — n é arredondado para cima (69,66 → 70)', () => {
    expect(visor('1000 CHS PV 2000 FV 1 i n')).toBe('70,00')
  })
  it('CA-HP14 — taxa i a partir de PV/PMT/n', () => {
    expect(visor('10000 PV 945,60 CHS PMT 12 n i')).toBe('2,00')
  })
  it('CA-HP15 — g 12× e g 12÷ guardam em n e i', () => {
    const a = rodar('2 g N'); expect(a.regs.n).toBe(24)
    const b = rodar('18 g I'); expect(b.regs.i).toBe(1.5)
  })
  it('CA-HP16 — g BEG antecipa o pagamento (FV de aportes ×(1+i))', () => {
    const fim = rodar('100 CHS PMT 12 n 1 i FV').stack[0]
    const ini = rodar('g 7 100 CHS PMT 12 n 1 i FV').stack[0]
    expect(ini).toBeCloseTo(fim * 1.01, 6)
    expect(rodar('g 7 g 8').begin).toBe(false)
  })
  it('CA-HP17 — RCL de registrador financeiro', () => {
    expect(visor('500 PMT CLX RCL PMT')).toBe('500,00')
  })
  it('CA-HP18 — sem solução dá Error 5', () => { expect(visor('1000 PV 2000 FV 12 n i')).toBe('Error 5') })
  it('CA-HP19 — NPV e IRR com fluxos de caixa (CFo/CFj/Nj)', () => {
    const base = rodar('1000 CHS g PV 400 g PMT 3 g FV 10 i')
    const npv = rodar('f PV', base)
    expect(npv.stack[0]).toBeCloseTo(-1000 + 400 * (1 - Math.pow(1.1, -3)) / 0.1, 6)
    const irr = rodar('f FV', base)
    // a 'taxa interna' zera o VPL
    const r = irr.stack[0] / 100
    expect(-1000 + 400 * (1 - Math.pow(1 + r, -3)) / r).toBeCloseTo(0, 6)
    expect(irr.regs.i).toBeCloseTo(irr.stack[0], 9)
  })
  it('CA-HP20 — IRR sem troca de sinal dá erro', () => { expect(visor('100 g PV 50 g PMT f FV')).toBe('Error 3') })
  it('CA-HP21 — AMORT: juros no X, principal no Y e novo saldo em PV', () => {
    const s = rodar('1000 PV 2 i 100 CHS PMT 1 f N')
    expect(s.stack[0]).toBeCloseTo(-20, 9)       // juros
    expect(s.stack[1]).toBeCloseTo(-80, 9)       // principal
    expect(s.regs.pv).toBeCloseTo(920, 9)        // novo saldo
    const dois = rodar('2 f N', s)               // continua do saldo atual
    expect(dois.regs.pv).toBeCloseTo(920 * 1.02 * 1.02 - 100 * 1.02 - 100, 9)
  })
  it('CA-HP22 — o financiamento quita após n amortizações (saldo ≈ 0)', () => {
    const s = rodar('10000 PV 12 n 2 i PMT')
    const q = rodar('12 f N', s)
    expect(q.regs.pv).toBeCloseTo(0, 6)
    expect(q.stack[0] + q.stack[1]).toBeCloseTo(12 * s.regs.pmt, 6)   // juros + principal = soma dos pagamentos
  })
})

describe('HP-12C — sequências em texto', () => {
  it('CA-HP23 — token desconhecido lança erro; vírgula decimal é aceita', () => {
    expect(() => sequenciaParaTeclas('1 foo')).toThrow()
    expect(sequenciaParaTeclas('1,5')).toEqual(['1', '.', '5'])
  })
})

describe('HP-12C — sequências dos exemplos guiados (valores editáveis)', () => {
  it('CA-HP24 — as sequências geradas dão o resultado esperado com valores padrão e alterados', () => {
    expect(visor('1000 CHS PV 12 n 1 i FV')).toBe('1126,83')
    expect(visor('2000 CHS PV 24 n 2 i FV')).toBe('3216,87')
    expect(visor('1 ENTER 100 / 1 + 12 YX 1 - 100 *')).toBe('12,68')                       // 1% a.m. → a.a.
    expect(visor('1,5 ENTER 100 / 1 + 12 YX 1 - 100 *')).toBe('19,56')
    expect(visor('1000 CHS g PV 400 g PMT 3 g FV 10 i f PV')).toBe('-5,26')                // VPL
    expect(visor('1000 CHS g PV 400 g PMT 3 g FV f FV')).toBe('9,70')                      // TIR
    expect(visor('10000 PV 12 n 2 i PMT 1 f N')).toBe('-200,00')                           // juros da 1ª parcela
  })
})
