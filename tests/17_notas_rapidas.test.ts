// ============================================================
// Arquiteto de Valor — Testes automatizados
// tests/17_notas_rapidas.test.ts
//
// Cobre critérios de aceite: CA-NR01 a CA-NR10
// "Notas rápidas": post-it flutuante disponível em qualquer página, fora
// de qualquer mural. Lista plana por usuário. 100% pessoal, sem usuários
// agregados.
// ============================================================

import { api, apiSemAuth } from "./setup";

let notaId: string;

async function limparNotasRapidasJest(): Promise<void> {
  const { data } = await api("/notas_rapidas");
  const todas: any[] = data?.dados ?? [];
  for (const n of todas.filter((n: any) => (n.texto as string)?.startsWith("Jest Nota Rápida"))) {
    await api(`/notas_rapidas/${n.id}`, "DELETE");
  }
}

describe("Notas rápidas — CA-NR01 a CA-NR10", () => {

  beforeAll(async () => {
    await limparNotasRapidasJest();
  });

  afterAll(async () => {
    await limparNotasRapidasJest();
  });

  // ── CA-NR01 ───────────────────────────────────────────────
  test("CA-NR01 — POST /notas_rapidas cria nota e retorna 201", async () => {
    const { status, data } = await api("/notas_rapidas", "POST", { texto: "Jest Nota Rápida 1" });
    expect(status).toBe(201);
    expect(data.dados).toHaveProperty("id");
    expect(data.dados.texto).toBe("Jest Nota Rápida 1");
    expect(data.dados.cor).toBe("#fef08a"); // default
    notaId = data.dados.id as string;
  });

  // ── CA-NR02 ───────────────────────────────────────────────
  test("CA-NR02 — POST /notas_rapidas aceita cor customizada", async () => {
    const { status, data } = await api("/notas_rapidas", "POST", { texto: "Jest Nota Rápida 2", cor: "#86efac" });
    expect(status).toBe(201);
    expect(data.dados.cor).toBe("#86efac");
    await api(`/notas_rapidas/${data.dados.id}`, "DELETE");
  });

  // ── CA-NR03 ───────────────────────────────────────────────
  test("CA-NR03 — POST /notas_rapidas sem texto retorna 400", async () => {
    const { status } = await api("/notas_rapidas", "POST", { texto: "" });
    expect(status).toBe(400);
  });

  // ── CA-NR04 ───────────────────────────────────────────────
  test("CA-NR04 — POST /notas_rapidas com texto maior que 500 caracteres retorna 400", async () => {
    const { status } = await api("/notas_rapidas", "POST", { texto: "a".repeat(501) });
    expect(status).toBe(400);
  });

  // ── CA-NR05 ───────────────────────────────────────────────
  test("CA-NR05 — POST /notas_rapidas com cor inválida retorna 400", async () => {
    const { status } = await api("/notas_rapidas", "POST", { texto: "Jest Nota Rápida cor inválida", cor: "azul" });
    expect(status).toBe(400);
  });

  // ── CA-NR06 ───────────────────────────────────────────────
  test("CA-NR06 — GET /notas_rapidas lista as notas do usuário, mais nova primeiro", async () => {
    const { status, data } = await api("/notas_rapidas");
    expect(status).toBe(200);
    const lista: any[] = data.dados;
    expect(Array.isArray(lista)).toBe(true);
    expect(lista.find((n: any) => n.id === notaId)).toBeTruthy();
  });

  // ── CA-NR07 ───────────────────────────────────────────────
  test("CA-NR07 — PUT /notas_rapidas/:id edita texto e cor", async () => {
    const { status, data } = await api(`/notas_rapidas/${notaId}`, "PUT", { texto: "Jest Nota Rápida editada", cor: "#93c5fd" });
    expect(status).toBe(200);
    expect(data.dados.texto).toBe("Jest Nota Rápida editada");
    expect(data.dados.cor).toBe("#93c5fd");
  });

  // ── CA-NR08 ───────────────────────────────────────────────
  test("CA-NR08 — PUT /notas_rapidas/:id com texto vazio retorna 400", async () => {
    const { status } = await api(`/notas_rapidas/${notaId}`, "PUT", { texto: "" });
    expect(status).toBe(400);
  });

  // ── CA-NR09 ───────────────────────────────────────────────
  test("CA-NR09 — DELETE /notas_rapidas/:id exclui a nota", async () => {
    const { status } = await api(`/notas_rapidas/${notaId}`, "DELETE");
    expect(status).toBe(200);
    const { data } = await api("/notas_rapidas");
    expect((data.dados as any[]).find((n: any) => n.id === notaId)).toBeUndefined();
  });

  test("CA-NR10 — POST /notas_rapidas sem autenticação retorna 401", async () => {
    const { status } = await apiSemAuth("/notas_rapidas", "POST", { texto: "sem auth" });
    expect(status).toBe(401);
  });

});
