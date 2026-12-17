// Gerador de iCalendar (RFC 5545) para a Agenda — função pura, sem rede nem banco.
// Fuso fixo America/Sao_Paulo (UTC−3 o ano todo, sem horário de verão desde 2019).

export interface LembreteIcs {
  id:            string;
  data:          string;            // AAAA-MM-DD
  data_fim:      string | null;
  descricao:     string;
  status:        string;            // PENDENTE | CONCLUIDO
  hora_inicio:   string | null;     // HH:MM[:SS] — null = dia inteiro
  hora_fim:      string | null;
  local:         string | null;
  repete:        string | null;     // DIARIA | SEMANAL | MENSAL | ANUAL
  repete_ate:    string | null;
  atualizado_em: string;            // ISO
}

const FREQ: Record<string, string> = { DIARIA: "DAILY", SEMANAL: "WEEKLY", MENSAL: "MONTHLY", ANUAL: "YEARLY" };
const MS_DIA = 86_400_000;

const utc = (s: string) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const somarDias = (s: string, n: number) => ymd(utc(s) + n * MS_DIA);
const compacta = (s: string) => s.replaceAll("-", "");
const hms = (h: string) => { const [hh, mm, ss] = h.split(":"); return `${hh}${mm}${ss ?? "00"}`; };

/** Escapa texto (\ ; , e quebras de linha) conforme RFC 5545 §3.3.11. */
export function escaparTexto(t: string): string {
  return t.replaceAll("\\", "\\\\").replaceAll(";", "\;").replaceAll(",", "\\,").replace(/\r?\n/g, "\\n");
}

/** Dobra linhas em 75 octetos (RFC 5545 §3.1), sem partir um caractere multibyte. */
export function dobrar(linha: string): string[] {
  const enc = new TextEncoder();
  if (enc.encode(linha).length <= 75) return [linha];
  const saida: string[] = [];
  let atual = "";
  let bytes = 0;
  let limite = 75;
  for (const ch of linha) {
    const n = enc.encode(ch).length;
    if (bytes + n > limite) { saida.push(atual); atual = " "; bytes = 1; limite = 75; }
    atual += ch; bytes += n;
  }
  if (atual) saida.push(atual);
  return saida;
}

const stampUtc = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");

function minutos(h: string) { const [hh, mm] = h.split(":").map(Number); return hh * 60 + mm; }
const fmtMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}${String(m % 60).padStart(2, "0")}00`;

function evento(l: LembreteIcs): string[] {
  const out: string[] = ["BEGIN:VEVENT", `UID:${l.id}@arquitetodevalor`];
  const stamp = stampUtc(l.atualizado_em);
  out.push(`DTSTAMP:${stamp}`, `LAST-MODIFIED:${stamp}`);

  const fimData = l.data_fim ?? l.data;
  if (!l.hora_inicio) {
    out.push(`DTSTART;VALUE=DATE:${compacta(l.data)}`, `DTEND;VALUE=DATE:${compacta(somarDias(fimData, 1))}`);
  } else {
    const ini = minutos(l.hora_inicio);
    const fimMin = l.hora_fim ? minutos(l.hora_fim) : Math.min(ini + 60, 24 * 60 - 1);
    out.push(
      `DTSTART;TZID=America/Sao_Paulo:${compacta(l.data)}T${hms(l.hora_inicio)}`,
      `DTEND;TZID=America/Sao_Paulo:${compacta(fimData)}T${l.hora_fim ? hms(l.hora_fim) : fmtMin(fimMin)}`,
    );
  }

  const freq = l.repete ? FREQ[l.repete] : undefined;
  if (freq) {
    let rr = `RRULE:FREQ=${freq}`;
    if (l.repete_ate) {
      // Sem hora: UNTIL é uma data. Com hora: UNTIL em UTC = fim do dia local (23:59:59 BRT = 02:59:59Z do dia seguinte).
      rr += l.hora_inicio ? `;UNTIL=${compacta(somarDias(l.repete_ate, 1))}T025959Z` : `;UNTIL=${compacta(l.repete_ate)}`;
    }
    out.push(rr);
  }

  const concluido = l.status === "CONCLUIDO";
  out.push(`SUMMARY:${escaparTexto((concluido ? "✓ " : "") + l.descricao)}`);
  if (l.local) out.push(`LOCATION:${escaparTexto(l.local)}`);
  out.push("STATUS:CONFIRMED", "TRANSP:" + (l.hora_inicio ? "OPAQUE" : "TRANSPARENT"), "END:VEVENT");
  return out;
}

/** Monta o calendário completo (linhas terminadas em CRLF). */
export function montarIcs(lembretes: LembreteIcs[]): string {
  const linhas: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Arquiteto de Valor//Agenda//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Arquiteto de Valor",
    "X-WR-TIMEZONE:America/Sao_Paulo",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
    "BEGIN:VTIMEZONE",
    "TZID:America/Sao_Paulo",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:-0300",
    "TZOFFSETTO:-0300",
    "TZNAME:-03",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];
  for (const l of lembretes) linhas.push(...evento(l));
  linhas.push("END:VCALENDAR");
  return linhas.flatMap(dobrar).join("\r\n") + "\r\n";
}
