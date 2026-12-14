// Extração de provento a partir do texto de Fato Relevante da CVM — lib pura, sem rede/Supabase.
import {
  assuntoEhProvento, extrairProvento, podeProvisionar,
} from '../supabase/functions/investimentos/anuncioProvento'

// Texto REAL do Fato Relevante da Petrobras de 23/11/2026 (remuneração extraordinária),
// baixado do dataset IPE da CVM — com a quebra de linha/espaçamento típica de PDF.
const PETROBRAS = `
Petrobras informa sobre remuneração extraordinária aos acionistas

Rio de Janeiro, 23 de novembro de 2026 - A Petróleo Brasileiro S.A. - Petrobras informa que seu
Conselho de Administração (CA), em reunião realizada hoje, aprovou o pagamento de remuneração
extraordinária aos acionistas no valor de R$ 15,60 bilhões, equivalente a R$ 1,21035949 por ação
ordinária e preferencial em circulação, a ser pago em parcela única e integralmente sob a forma de
dividendos intercalares.

Data base: para os detentores de ações de emissão da Petrobras negociadas na B3, a data base será em
07 de dezembro de 2026. As ações da Petrobras serão negociadas ex-direitos a partir de 08 de dezembro
de 2026.

Forma de pagamento: O provento será pago em parcela única no dia 23 de dezembro de 2026, no valor
de R$ 1,21035949 por ação ordinária e preferencial em circulação, integralmente sob a forma de
dividendos.

Detentores de ADRs negociados na NYSE: record date e ex-date será em 09 de dezembro de 2026 e o
pagamento será feito a partir de 31 de dezembro de 2026.
`

describe('extrairProvento', () => {
  it('CA-ANP01 — Fato Relevante real da Petrobras: valor, Data COM, pagamento e tipo', () => {
    const r = extrairProvento(PETROBRAS)
    expect(r.valorPorAcao).toBeCloseTo(1.21035949, 8)
    expect(r.dataCom).toBe('2026-12-07')
    expect(r.dataPagamento).toBe('2026-12-23') // não confunde com o pagamento dos ADRs (31/12)
    expect(r.tipo).toBe('Dividendos')
    expect(r.extraordinario).toBe(true)
    expect(podeProvisionar(r)).toBe(true)
  })

  it('CA-ANP02 — dois valores por ação diferentes (JCP + dividendo) → não chuta o valor', () => {
    const r = extrairProvento(
      'Aprovado JCP de R$ 0,20 por ação e dividendos de R$ 0,47 por ação. Data base 21/08/2026. Pagamento em 21/12/2026.')
    expect(r.valorPorAcao).toBeNull()
    expect(r.tipo).toBeNull() // JCP + dividendo = misto
    expect(podeProvisionar(r)).toBe(false)
  })

  it('CA-ANP03 — datas no formato dd/mm/aaaa e JCP', () => {
    const r = extrairProvento(
      'O Conselho aprovou juros sobre o capital próprio de R$ 0,35 bruto por ação. A data base é 10/12/2026 e o pagamento ocorrerá em 20/02/2027.')
    expect(r.valorPorAcao).toBeCloseTo(0.35, 8)
    expect(r.dataCom).toBe('2026-12-10')
    expect(r.dataPagamento).toBe('2027-02-20')
    expect(r.tipo).toBe('JSCP')
    expect(r.extraordinario).toBe(false)
  })

  it('CA-ANP04 — pagamento igual/anterior à Data COM é descartado (pegou a data base)', () => {
    const r = extrairProvento(
      'Dividendos de R$ 1,00 por ação. Data base: 07/12/2026. O pagamento aos acionistas com posição em 07/12/2026 será informado.')
    expect(r.dataCom).toBe('2026-12-07')
    expect(r.dataPagamento).toBeNull()
    expect(podeProvisionar(r)).toBe(false)
  })

  it('CA-ANP05 — texto sem valor por ação não é provisionável', () => {
    const r = extrairProvento('A companhia aprovou remuneração aos acionistas. Detalhes serão divulgados.')
    expect(r.valorPorAcao).toBeNull()
    expect(podeProvisionar(r)).toBe(false)
  })

  it('CA-ANP06 — data inexistente (31/02) é rejeitada', () => {
    const r = extrairProvento('Dividendos de R$ 1,00 por ação. Data base 31/02/2026.')
    expect(r.dataCom).toBeNull()
  })
  it('CA-ANP08 — "imputados ao dividendo obrigatório" não torna o JCP ambíguo (TOTVS/Mahle)', () => {
    for (const clausula of ['os quais serão imputados os dividendos obrigatórios',
      'e serão imputados ao valor do dividendo mínimo obrigatório']) {
      const r = extrairProvento(`Juros sobre capital próprio de R$ 0,16 por ação, ${clausula}. Serão pagos em 30 de dezembro de 2026.`)
      expect(r.tipo).toBe('JSCP')
    }
  })

  it('CA-ANP09 — "posição acionária de" é a Data COM', () => {
    const r = extrairProvento('Os juros serão pagos em 26 de maio de 2027, levando em consideração a posição acionária de 16 de dezembro de 2026.')
    expect(r.dataCom).toBe('2026-12-16')
    expect(r.dataPagamento).toBe('2027-05-26')
  })
})

describe('assuntoEhProvento', () => {
  it('CA-ANP07 — reconhece assuntos de remuneração e ignora o resto', () => {
    expect(assuntoEhProvento('Petrobras informa sobre remuneração extraordinária aos acionistas')).toBe(true)
    expect(assuntoEhProvento('Pagamento de Juros sobre o Capital Próprio')).toBe(true)
    expect(assuntoEhProvento('Comunicado sobre distribuição de dividendos')).toBe(true)
    expect(assuntoEhProvento('Petrobras aprova Plano de Negócios 2027-2031')).toBe(false)
    expect(assuntoEhProvento('Relatório Fiscal 3T26')).toBe(false)
  })
})
