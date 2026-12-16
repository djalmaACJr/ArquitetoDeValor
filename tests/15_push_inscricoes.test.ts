// CA-PUSH — inscrições de notificação do navegador (API publicada).
import { api, apiSemAuth } from "./setup";

const inscricao = {
  endpoint: `https://fcm.googleapis.com/fcm/send/jest-${Date.now()}`,
  p256dh: "BJestPublicKey", auth: "jestAuth",
};

describe("Notificações — CA-PUSH01 a CA-PUSH06", () => {
  afterAll(async () => {
    await api("/notificacoes", "DELETE", { endpoint: inscricao.endpoint });
  });

  it("CA-PUSH01 — exige autenticação", async () => {
    const { status } = await apiSemAuth("/notificacoes");
    expect(status).toBe(401);
  });
  it("CA-PUSH02 — recusa endpoint fora dos serviços de push (400)", async () => {
    const { status } = await api("/notificacoes", "POST", { ...inscricao, endpoint: "https://exemplo.com/x" });
    expect(status).toBe(400);
  });
  it("CA-PUSH03 — registra, repete sem erro e remove", async () => {
    expect((await api("/notificacoes", "POST", inscricao)).status).toBe(201);
    expect((await api("/notificacoes", "POST", inscricao)).status).toBe(201);
    expect((await api("/notificacoes", "DELETE", { endpoint: inscricao.endpoint })).status).toBe(200);
  });
  it("CA-PUSH05 — escolhe os tipos de aviso e recusa tipo desconhecido", async () => {
    expect((await api("/notificacoes", "POST", { ...inscricao, tipos: ["datacom"] })).status).toBe(201);
    expect((await api("/notificacoes", "POST", { ...inscricao, tipos: ["outro"] })).status).toBe(400);
  });
  it("CA-PUSH06 — aceita a hora do aviso e recusa fora de 0 a 23", async () => {
    expect((await api("/notificacoes", "POST", { ...inscricao, hora: 18 })).status).toBe(201);
    for (const hora of [24, -1, 9.5, "9"]) {
      expect((await api("/notificacoes", "POST", { ...inscricao, hora })).status).toBe(400);
    }
  });
  it("CA-PUSH04 — cron recusa chamada sem o secret (401)", async () => {
    const { status } = await apiSemAuth("/crons/notificacoes-cron", "POST");
    expect(status).toBe(401);
  });
});
