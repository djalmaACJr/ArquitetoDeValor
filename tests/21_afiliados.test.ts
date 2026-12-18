// ============================================================
// Arquiteto de Valor — Testes automatizados
// tests/21_afiliados.test.ts
//
// Links de afiliados (configuração global, só admin escreve): CA-AFI01 a CA-AFI07.
// O usuário de teste NÃO é admin: prova-se o que ele pode (ler) e o que não pode (gravar/remover);
// o caminho de admin é verificado manualmente em /admin/afiliados.
// ============================================================

import { api, apiSemAuth } from "./setup";

describe("Links de afiliados — CA-AFI01 a CA-AFI07", () => {
  test("CA-AFI01 — sem token → 401", async () => {
    const { status } = await apiSemAuth("/afiliados");
    expect(status).toBe(401);
  });

  test("CA-AFI02 — usuário comum lista (200, array)", async () => {
    const { status, data } = await api("/afiliados");
    expect(status).toBe(200);
    expect(Array.isArray(data.dados)).toBe(true);
  });

  test("CA-AFI03 — usuário comum não grava: 403 (RLS)", async () => {
    const { status } = await api("/afiliados/amazon", "PUT", { identificador: "jest-20", modelo_link: "{url}?tag={id}" });
    expect(status).toBe(403);
  });

  test("CA-AFI04 — usuário comum não remove: 403", async () => {
    const { status } = await api("/afiliados/amazon", "DELETE");
    expect(status).toBe(403);
  });

  test("CA-AFI05 — marketplace desconhecido → 404", async () => {
    const { status } = await api("/afiliados/lojaqualquer", "PUT", { identificador: "x" });
    expect(status).toBe(404);
  });

  test("CA-AFI06 — modelo inválido (http / esquema perigoso) → 400", async () => {
    for (const modelo of ["http://exemplo.com/{id}", "javascript:alert(1)//{url}", "{url}?x={desconhecido}"]) {
      const { status } = await api("/afiliados/amazon", "PUT", { modelo_link: modelo });
      expect(status).toBe(400);
    }
  });
  test("CA-AFI07 — peso fora de 1..10 → 400", async () => {
    for (const peso of [0, 11, 2.5, "alto"]) {
      const { status } = await api("/afiliados/amazon", "PUT", { peso });
      expect(status).toBe(400);
    }
  });
});
