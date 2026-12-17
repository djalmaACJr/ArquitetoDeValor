// ============================================================
// Arquiteto de Valor — Testes automatizados
// tests/19_feriados_locais.test.ts
//
// Cobre critérios de aceite: CA-FLO01 a CA-FLO07
// ============================================================

import { api, apiSemAuth } from "./setup";

const ids: string[] = [];

describe("Feriados locais — CA-FLO01 a CA-FLO07", () => {
  afterAll(async () => {
    for (const id of ids) await api(`/feriados_locais/${id}`, "DELETE");
  });

  test("CA-FLO01 — cria feriado local (todo ano, com município)", async () => {
    const { status, data } = await api("/feriados_locais", "POST", {
      nome: "Jest Imaculada", mes: 12, dia: 8, municipio: "Jest City",
    });
    expect(status).toBe(201);
    expect(data.dados.id).toBeTruthy();
    expect(data.dados.ano ?? null).toBeNull();
    expect(data.dados.ativo).toBe(true);
    ids.push(data.dados.id);
  });

  test("CA-FLO02 — lista inclui o criado", async () => {
    const { status, data } = await api("/feriados_locais");
    expect(status).toBe(200);
    expect((data.dados as any[]).some(f => f.id === ids[0])).toBe(true);
  });

  test("CA-FLO03 — edita e desativa", async () => {
    const { status, data } = await api(`/feriados_locais/${ids[0]}`, "PUT", { ativo: false, nome: "Jest Imaculada 2" });
    expect(status).toBe(200);
    expect(data.dados.ativo).toBe(false);
    expect(data.dados.nome).toBe("Jest Imaculada 2");
  });

  test("CA-FLO04 — rejeita dia inexistente (30/02) e mês inválido", async () => {
    const a = await api("/feriados_locais", "POST", { nome: "Jest ruim", mes: 2, dia: 30 });
    expect(a.status).toBe(400);
    const b = await api("/feriados_locais", "POST", { nome: "Jest ruim", mes: 13, dia: 1 });
    expect(b.status).toBe(400);
  });

  test("CA-FLO05 — rejeita nome vazio", async () => {
    const { status } = await api("/feriados_locais", "POST", { nome: "  ", mes: 1, dia: 1 });
    expect(status).toBe(400);
  });

  test("CA-FLO06 — sem token devolve 401", async () => {
    const { status } = await apiSemAuth("/feriados_locais");
    expect(status).toBe(401);
  });

  test("CA-FLO07 — exclui", async () => {
    const id = ids.pop()!;
    const { status } = await api(`/feriados_locais/${id}`, "DELETE");
    expect([200, 204]).toContain(status);
    const { data } = await api("/feriados_locais");
    expect((data.dados as any[]).some(f => f.id === id)).toBe(false);
  });
});
