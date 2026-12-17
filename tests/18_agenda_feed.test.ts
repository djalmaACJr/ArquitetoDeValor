// ============================================================
// Arquiteto de Valor — Testes automatizados
// tests/18_agenda_feed.test.ts
//
// Cobre critérios de aceite: CA-FEED01 a CA-FEED07
// Link secreto (ICS) da Agenda para Google Agenda / Outlook.
// ============================================================

import { api, apiB, apiSemAuth, clienteComToken, tryGetTokenB } from "./setup";

function dataFutura(dias: number): string {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return d.toISOString().split("T")[0];
}

const tokenDe = (url: string) => url.split("/").pop()!.replace(".ics", "");
// O calendário é público: o teste o busca sem nenhum header de autenticação.
const buscarIcs = (url: string) => fetch(url);

describe("Agenda — link ICS (CA-FEED01..07)", () => {
  let url: string;
  let lembreteId: string;

  afterAll(async () => {
    if (lembreteId) await api(`/lembretes/${lembreteId}`, "DELETE");
    await api("/agenda_feed/link", "DELETE");
  });

  test("CA-FEED01 — sem token de usuário, gerir o link retorna 401", async () => {
    expect((await apiSemAuth("/agenda_feed/link")).status).toBe(401);
    expect((await apiSemAuth("/agenda_feed/link", "POST")).status).toBe(401);
  });

  test("CA-FEED02 — POST cria o link; GET devolve o mesmo", async () => {
    const { status, data } = await api("/agenda_feed/link", "POST");
    expect(status).toBe(201);
    expect(data.dados.url).toMatch(/\/agenda_feed\/[0-9a-f]{64}\.ics$/);
    url = data.dados.url;
    const { data: lido } = await api("/agenda_feed/link");
    expect(lido.dados.url).toBe(url);
  });

  test("CA-FEED03 — o .ics é público e traz os eventos (horário, vários dias, repetição)", async () => {
    const { data: l } = await api("/lembretes", "POST", {
      data: dataFutura(15), data_fim: dataFutura(16), descricao: "Jest Feed, evento; teste",
      hora_inicio: "09:00", hora_fim: "10:00", local: "Sala 1", repete: "SEMANAL",
    });
    lembreteId = l.id;
    const r = await buscarIcs(url);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toContain("text/calendar");
    const ics = await r.text();
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain(`UID:${lembreteId}@arquitetodevalor`);
    expect(ics).toContain("SUMMARY:Jest Feed\\, evento\; teste");
    expect(ics).toContain("RRULE:FREQ=WEEKLY");
    expect(ics).toContain("LOCATION:Sala 1");
  });

  test("CA-FEED04 — token inexistente ou malformado → 404", async () => {
    const base = url.replace(/[0-9a-f]{64}\.ics$/, "");
    expect((await buscarIcs(`${base}${"0".repeat(64)}.ics`)).status).toBe(404);
    expect((await buscarIcs(`${base}curto.ics`)).status).toBe(404);
  });

  test("CA-FEED05 — gerar novo link revoga o anterior", async () => {
    const { data } = await api("/agenda_feed/link", "POST");
    expect(tokenDe(data.dados.url)).not.toBe(tokenDe(url));
    expect((await buscarIcs(url)).status).toBe(404);
    expect((await buscarIcs(data.dados.url)).status).toBe(200);
    url = data.dados.url;
  });

  test("CA-FEED06 — outro usuário não vê o link nem a tabela", async () => {
    const tokenB = await tryGetTokenB();
    if (!tokenB) { console.warn("TEST_EMAIL_B ausente — CA-FEED06 pulado"); return; }
    const { data } = await apiB("/agenda_feed/link");
    expect(data.dados.url).toBeNull();
    const { data: linhas } = await clienteComToken(tokenB).from("agenda_feeds").select("token");
    expect(linhas ?? []).toHaveLength(0);
  });

  test("CA-FEED07 — DELETE desativa o link", async () => {
    expect((await api("/agenda_feed/link", "DELETE")).status).toBe(200);
    expect((await buscarIcs(url)).status).toBe(404);
    const { data } = await api("/agenda_feed/link");
    expect(data.dados.url).toBeNull();
  });
});
