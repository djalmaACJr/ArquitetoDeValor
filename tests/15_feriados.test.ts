import { pascoa, feriadosDoAno, feriadosLocaisDoAno } from '../FrontEnd/src/lib/feriados'

describe('feriados nacionais', () => {
  it('CA-FER01: Páscoa de vários anos', () => {
    expect(pascoa(2024)).toBe('2024-03-31')
    expect(pascoa(2025)).toBe('2025-04-20')
    expect(pascoa(2026)).toBe('2026-04-05')
    expect(pascoa(2027)).toBe('2027-03-28')
  })

  it('CA-FER02: feriados móveis de 2026 saem da Páscoa', () => {
    const f = Object.fromEntries(feriadosDoAno(2026).map(x => [x.nome + x.data, x]))
    expect(f['Carnaval2026-02-16']).toBeDefined()
    expect(f['Carnaval2026-02-17']).toBeDefined()
    expect(f['Quarta-feira de Cinzas2026-02-18'].tipo).toBe('facultativo')
    expect(f['Sexta-feira Santa2026-04-03'].tipo).toBe('feriado')
    expect(f['Corpus Christi2026-06-04'].tipo).toBe('facultativo')
  })

  it('CA-FER03: fixos, em ordem, e Consciência Negra só a partir de 2024', () => {
    const f26 = feriadosDoAno(2026)
    expect(f26.filter(x => x.tipo === 'feriado').map(x => x.data)).toEqual([
      '2026-01-01', '2026-04-03', '2026-04-21', '2026-05-01', '2026-09-07',
      '2026-10-12', '2026-11-02', '2026-11-15', '2026-11-20', '2026-12-25',
    ])
    expect(f26.map(x => x.data)).toEqual([...f26.map(x => x.data)].sort())
    expect(feriadosDoAno(2023).some(x => x.nome === 'Dia da Consciência Negra')).toBe(false)
  })

  it('CA-FER04: feriados locais — todo ano, ano único, inativo e 29/02 inexistente', () => {
    const locais = [
      { nome: 'Imaculada Conceição', mes: 12, dia: 8, ano: null, municipio: 'Salvador', ativo: true },
      { nome: 'Evento único', mes: 3, dia: 10, ano: 2026, municipio: null, ativo: true },
      { nome: 'Desligado', mes: 5, dia: 5, ano: null, municipio: null, ativo: false },
      { nome: 'Bissexto', mes: 2, dia: 29, ano: null, municipio: null, ativo: true },
    ]
    const f26 = feriadosLocaisDoAno(locais, 2026)
    expect(f26.map(x => x.data)).toEqual(['2026-03-10', '2026-12-08'])
    expect(f26[1].tipo).toBe('local')
    expect(f26[1].municipio).toBe('Salvador')
    const f28 = feriadosLocaisDoAno(locais, 2028)
    expect(f28.map(x => x.data)).toEqual(['2028-02-29', '2028-12-08'])
    expect(feriadosLocaisDoAno(locais, 2027).some(x => x.nome === 'Evento único')).toBe(false)
  })
})
