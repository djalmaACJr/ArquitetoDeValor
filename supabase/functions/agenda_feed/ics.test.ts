import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { dobrar, escaparTexto, montarIcs, type LembreteIcs } from "./ics.ts";

const base: LembreteIcs = {
  id: "abc", data: "2026-12-20", data_fim: null, descricao: "Reunião", status: "PENDENTE",
  hora_inicio: null, hora_fim: null, local: null, repete: null, repete_ate: null,
  atualizado_em: "2026-12-17T12:00:00.000Z",
};

Deno.test("dia inteiro: DTEND é o dia seguinte (exclusivo)", () => {
  const ics = montarIcs([base]);
  assertStringIncludes(ics, "DTSTART;VALUE=DATE:20261220");
  assertStringIncludes(ics, "DTEND;VALUE=DATE:20261221");
  assertStringIncludes(ics, "UID:abc@arquitetodevalor");
});

Deno.test("vários dias: DTEND = data_fim + 1", () => {
  assertStringIncludes(montarIcs([{ ...base, data_fim: "2026-12-22" }]), "DTEND;VALUE=DATE:20261223");
});

Deno.test("com horário usa o fuso de São Paulo; sem hora_fim dura 1h", () => {
  const ics = montarIcs([{ ...base, hora_inicio: "14:00:00", hora_fim: null }]);
  assertStringIncludes(ics, "DTSTART;TZID=America/Sao_Paulo:20261220T140000");
  assertStringIncludes(ics, "DTEND;TZID=America/Sao_Paulo:20261220T150000");
});

Deno.test("repetição semanal com fim: UNTIL em data (dia inteiro) ou UTC (com hora)", () => {
  const diaInteiro = montarIcs([{ ...base, repete: "SEMANAL", repete_ate: "2027-01-31" }]);
  assertStringIncludes(diaInteiro, "RRULE:FREQ=WEEKLY;UNTIL=20270131");
  const comHora = montarIcs([{ ...base, hora_inicio: "09:00", hora_fim: "10:00", repete: "MENSAL", repete_ate: "2027-01-31" }]);
  assertStringIncludes(comHora, "RRULE:FREQ=MONTHLY;UNTIL=20270201T025959Z");
});

Deno.test("concluído ganha ✓; texto é escapado", () => {
  const ics = montarIcs([{ ...base, status: "CONCLUIDO", descricao: "A, B; C\nD" }]);
  assertStringIncludes(ics, "SUMMARY:✓ A\\, B\; C\\nD");
  assertEquals(escaparTexto("a\\b"), "a\\\\b");
});

Deno.test("linhas terminam em CRLF e nenhuma passa de 75 octetos", () => {
  const ics = montarIcs([{ ...base, descricao: "ç".repeat(120) }]);
  assert(ics.endsWith("\r\n"));
  const enc = new TextEncoder();
  for (const linha of ics.split("\r\n")) assert(enc.encode(linha).length <= 75, linha);
  assertEquals(dobrar("curta"), ["curta"]);
});
