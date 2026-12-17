import { lerIcs, desescaparTexto } from '../FrontEnd/src/lib/ics'

const cal = (...eventos: string[]) =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', ...eventos.map(e => `BEGIN:VEVENT\r\n${e}\r\nEND:VEVENT`), 'END:VCALENDAR'].join('\r\n')

describe('importação de .ics (Google/Outlook)', () => {
  it('CA-ICS01: dia inteiro (DTEND exclusivo) e vários dias', () => {
    const r = lerIcs(cal(
      'DTSTART;VALUE=DATE:20261220\r\nDTEND;VALUE=DATE:20261221\r\nSUMMARY:Aniversário',
      'DTSTART;VALUE=DATE:20261224\r\nDTEND;VALUE=DATE:20261227\r\nSUMMARY:Viagem',
    ))
    expect(r.eventos[0]).toMatchObject({ data: '2026-12-20', data_fim: null, hora_inicio: null, descricao: 'Aniversário' })
    expect(r.eventos[1]).toMatchObject({ data: '2026-12-24', data_fim: '2026-12-26' })
  })

  it('CA-ICS02: UTC vira horário de Brasília; TZID/sem fuso mantém a hora escrita', () => {
    const r = lerIcs(cal(
      'DTSTART:20261220T170000Z\r\nDTEND:20261220T180000Z\r\nSUMMARY:UTC',
      'DTSTART;TZID=America/Sao_Paulo:20261220T093000\r\nDTEND;TZID=America/Sao_Paulo:20261220T103000\r\nSUMMARY:Local',
    ))
    expect(r.eventos[0]).toMatchObject({ data: '2026-12-20', hora_inicio: '14:00', hora_fim: '15:00' })
    expect(r.eventos[1]).toMatchObject({ hora_inicio: '09:30', hora_fim: '10:30' })
  })

  it('CA-ICS03: UTC perto da meia-noite muda o dia; evento que cruza a noite vira vários dias', () => {
    const r = lerIcs(cal(
      'DTSTART:20261221T010000Z\r\nDTEND:20261221T020000Z\r\nSUMMARY:Ontem à noite',
      'DTSTART:20261220T220000\r\nDTEND:20261221T020000\r\nSUMMARY:Madrugada',
    ))
    expect(r.eventos[0]).toMatchObject({ data: '2026-12-20', hora_inicio: '22:00' })
    expect(r.eventos[1]).toMatchObject({ data: '2026-12-20', data_fim: '2026-12-21', hora_inicio: '22:00', hora_fim: '02:00' })
  })

  it('CA-ICS04: repetição simples vira série; complexa vira só o 1º evento (e é contada)', () => {
    const r = lerIcs(cal(
      'DTSTART;VALUE=DATE:20261221\r\nSUMMARY:Semanal\r\nRRULE:FREQ=WEEKLY;UNTIL=20270301',
      'DTSTART;VALUE=DATE:20261221\r\nSUMMARY:Quinzenal\r\nRRULE:FREQ=WEEKLY;INTERVAL=2',
      'DTSTART;VALUE=DATE:20261221\r\nSUMMARY:Dias úteis\r\nRRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE',
    ))
    expect(r.eventos[0]).toMatchObject({ repete: 'SEMANAL', repete_ate: '2027-03-01' })
    expect(r.eventos[1].repete).toBeNull()
    expect(r.eventos[2].repete).toBeNull()
    expect(r.simplificados).toBe(2)
  })

  it('CA-ICS05: cancelados e exceções são ignorados; texto escapado e linhas dobradas', () => {
    const r = lerIcs(cal(
      'DTSTART;VALUE=DATE:20261221\r\nSUMMARY:Cancelado\r\nSTATUS:CANCELLED',
      'DTSTART;VALUE=DATE:20261221\r\nSUMMARY:Exceção\r\nRECURRENCE-ID;VALUE=DATE:20261228',
      'DTSTART;VALUE=DATE:20261221\r\nSUMMARY:Reunião\\, com\; time\\nsala 2\r\nLOCATION:Av. Paulista\\,\r\n  1000',
    ))
    expect(r.ignorados).toBe(2)
    expect(r.eventos).toHaveLength(1)
    expect(r.eventos[0].descricao).toBe('Reunião, com; time\nsala 2')
    expect(r.eventos[0].local).toBe('Av. Paulista, 1000')
    expect(desescaparTexto('a\\\\b')).toBe('a\\b')
  })
})
