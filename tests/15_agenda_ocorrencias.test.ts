import { ocorrenciasNaJanela, deslocarSerie, ajustarMinutos, inicioDaOcorrencia } from '../FrontEnd/src/lib/agendaOcorrencias'

describe('Agenda: vários dias e repetição', () => {
  it('CA-AGE01: evento de vários dias aparece em toda janela que o toca', () => {
    const s = { data: '2026-12-30', data_fim: '2027-01-02' }
    expect(ocorrenciasNaJanela(s, '2027-01-01', '2027-01-31')).toEqual(['2026-12-30'])
    expect(ocorrenciasNaJanela(s, '2027-01-03', '2027-01-31')).toEqual([])
  })
  it('CA-AGE02: semanal respeita repete_ate e pula direto para a janela', () => {
    const s = { data: '2020-01-06', repete: 'SEMANAL' as const, repete_ate: '2026-12-31' }
    expect(ocorrenciasNaJanela(s, '2026-12-14', '2026-12-20')).toEqual(['2026-12-14'])
    expect(ocorrenciasNaJanela(s, '2027-01-01', '2027-01-31')).toEqual([])
  })
  it('CA-AGE03: mensal no dia 31 cai no último dia do mês curto; anual em 29/02', () => {
    expect(inicioDaOcorrencia('2026-01-31', 'MENSAL', 1)).toBe('2026-02-28')
    expect(inicioDaOcorrencia('2026-01-31', 'MENSAL', 13)).toBe('2027-02-28')
    expect(inicioDaOcorrencia('2024-02-29', 'ANUAL', 1)).toBe('2025-02-28')
  })
  it('CA-AGE04: série longa de vários dias que começou antes da janela ainda aparece', () => {
    const s = { data: '2026-12-01', data_fim: '2026-12-03', repete: 'SEMANAL' as const }
    expect(ocorrenciasNaJanela(s, '2026-12-09', '2026-12-09')).toEqual(['2026-12-08'])
  })
  it('CA-AGE05: arrastar desloca data, data_fim e repete_ate; minutos encaixam em 15', () => {
    expect(deslocarSerie({ data: '2026-12-10', data_fim: '2026-12-12', repete_ate: '2027-01-10' }, 2))
      .toEqual({ data: '2026-12-12', data_fim: '2026-12-14', repete_ate: '2027-01-12' })
    expect(ajustarMinutos(487)).toBe(480)
    expect(ajustarMinutos(-30)).toBe(0)
    expect(ajustarMinutos(5000)).toBe(1440)
  })
})
