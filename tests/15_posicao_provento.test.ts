// CA-POS01..05 — provento anterior ao início da posição (ticker migrado). Lib pura, roda no api-base.
import { eventoAnteriorAPosicao } from '../supabase/functions/investimentos/posicaoProvento'

describe('eventoAnteriorAPosicao', () => {
  it('CA-POS01: PCIP11 migrado em 03/12 — evento com Data COM 10/11 é ignorado', () => {
    expect(eventoAnteriorAPosicao('2026-11-10', '2026-11-17', '2026-12-03')).toBe(true)
  })
  it('CA-POS02: Data COM no mesmo dia do início da posição conta', () => {
    expect(eventoAnteriorAPosicao('2026-12-03', '2026-12-15', '2026-12-03')).toBe(false)
  })
  it('CA-POS03: evento futuro continua sendo provisionado', () => {
    expect(eventoAnteriorAPosicao('2026-12-28', '2027-01-15', '2026-12-03')).toBe(false)
  })
  it('CA-POS04: sem Data COM, usa a data de pagamento', () => {
    expect(eventoAnteriorAPosicao(null, '2026-11-17', '2026-12-03')).toBe(true)
    expect(eventoAnteriorAPosicao(undefined, '2026-12-17', '2026-12-03')).toBe(false)
  })
  it('CA-POS05: sem início conhecido (sem operações) não filtra', () => {
    expect(eventoAnteriorAPosicao('2026-11-10', '2026-11-17', null)).toBe(false)
  })
})
