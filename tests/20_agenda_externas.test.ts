// ============================================================
// Arquiteto de Valor — Testes automatizados
// tests/20_agenda_externas.test.ts
//
// Cobre critérios de aceite: CA-AEX01 a CA-AEX09
// (agendas do Google/Outlook vistas na Agenda, por endereço ICS)
// ============================================================

import { api, apiB, apiSemAuth } from "./setup";

const URL_OK = "https://calendar.google.com/calendar/ical/jest%40example.com/private-abc123/basic.ics";
const ids: string[] = [];

describe("Agendas externas — CA-AEX01 a CA-AEX09", () => {
  afterAll(async () => {
    for (const id of ids) await api(`/agenda_externas/${id}`, "DELETE");
  });

  test("CA-AEX01 — sem token devolve 401", async () => {
    expect((await apiSemAuth("/agenda_externas")).status).toBe(401);
    expect((await apiSemAuth("/agenda_externas/eventos")).status).toBe(401);
  });

  test("CA-AEX02 — cria agenda; webcal:// vira https://", async () => {
    const { status, data } = await api("/agenda_externas", "POST", {
      nome: "Jest Google", url: URL_OK.replace("https://", "webcal://"), cor: "#4da6ff",
    });
    expect(status).toBe(201);
    expect(data.dados.url).toBe(URL_OK);
    expect(data.dados.ativo).toBe(true);
    ids.push(data.dados.id);
  });

  test("CA-AEX03 — lista inclui a criada", async () => {
    const { status, data } = await api("/agenda_externas");
    expect(status).toBe(200);
    expect((data.dados as any[]).some(a => a.id === ids[0])).toBe(true);
  });

  test("CA-AEX04 — rejeita endereços inseguros (http, IP, localhost, porta)", async () => {
    for (const url of ["http://calendar.google.com/a.ics", "https://127.0.0.1/a.ics", "https://localhost/a.ics",
      "https://169.254.169.254/latest", "https://exemplo.com:8443/a.ics", "nada"]) {
      const { status } = await api("/agenda_externas", "POST", { nome: "Jest ruim", url });
      expect(status).toBe(400);
    }
  });

  test("CA-AEX05 — rejeita nome vazio e cor inválida", async () => {
    expect((await api("/agenda_externas", "POST", { nome: " ", url: URL_OK })).status).toBe(400);
    expect((await api("/agenda_externas", "POST", { nome: "Jest", url: URL_OK, cor: "vermelho" })).status).toBe(400);
  });

  test("CA-AEX06 — edita e desativa", async () => {
    const { status, data } = await api(`/agenda_externas/${ids[0]}`, "PUT", { ativo: false, nome: "Jest Google 2" });
    expect(status).toBe(200);
    expect(data.dados.ativo).toBe(false);
    expect(data.dados.nome).toBe("Jest Google 2");
  });

  test("CA-AEX07 — /eventos ignora agendas desativadas", async () => {
    const { status, data } = await api("/agenda_externas/eventos");
    expect(status).toBe(200);
    expect((data.dados as any[]).some(a => a.id === ids[0])).toBe(false);
  });

  test("CA-AEX08 — outro usuário não vê nem altera a agenda", async () => {
    const { data: lista } = await apiB("/agenda_externas");
    expect(((lista?.dados ?? []) as any[]).map(a => a.id)).not.toContain(ids[0]);
    expect([403, 404]).toContain((await apiB(`/agenda_externas/${ids[0]}`, "PUT", { nome: "invadido" })).status);
    expect([403, 404]).toContain((await apiB(`/agenda_externas/${ids[0]}`, "DELETE")).status);
  });

  test("CA-AEX09 — exclui", async () => {
    const id = ids.pop()!;
    expect((await api(`/agenda_externas/${id}`, "DELETE")).status).toBe(200);
    const { data } = await api("/agenda_externas");
    expect((data.dados as any[]).some(a => a.id === id)).toBe(false);
  });
});
