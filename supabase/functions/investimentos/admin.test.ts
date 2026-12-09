// Validação de POST /investimentos/cron-report (rotaCronReport). Só cobre os
// caminhos que respondem ANTES de gravar em cron_execucoes (secret, método,
// corpo, whitelist de job, tamanho do resumo) — nenhum deles toca o banco.
import { rotaCronReport } from "./admin.ts";

const SECRET = "segredo-de-teste";
Deno.env.set("BACKUP_REPORT_SECRET", SECRET);

const igual = (a: unknown, b: unknown) => { if (a !== b) throw new Error(`${a} != ${b}`); };

function req(corpo: unknown, opts: { secret?: string | null; method?: string } = {}): Request {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.secret !== null) headers["x-cron-secret"] = opts.secret ?? SECRET;
  return new Request("http://localhost/investimentos/cron-report", {
    method: opts.method ?? "POST",
    headers,
    body: opts.method === "GET" ? undefined : (typeof corpo === "string" ? corpo : JSON.stringify(corpo)),
  });
}

Deno.test("cron-report: sem secret ou com secret errado → 401", async () => {
  igual((await rotaCronReport(req({ job_nome: "backup-db", status: "sucesso" }, { secret: null }))).status, 401);
  igual((await rotaCronReport(req({ job_nome: "backup-db", status: "sucesso" }, { secret: "errado" }))).status, 401);
});

Deno.test("cron-report: método diferente de POST → 405", async () => {
  igual((await rotaCronReport(req({}, { method: "GET" }))).status, 405);
});

Deno.test("cron-report: corpo inválido ou incompleto → 400", async () => {
  igual((await rotaCronReport(req("não é json"))).status, 400);
  igual((await rotaCronReport(req({ status: "sucesso" }))).status, 400);
  igual((await rotaCronReport(req({ job_nome: "backup-db", status: "talvez" }))).status, 400);
});

Deno.test("cron-report: job fora da whitelist (ex.: job interno) → 400", async () => {
  const r = await rotaCronReport(req({ job_nome: "snapshot-diario", status: "erro", erro: "forjado" }));
  igual(r.status, 400);
});

Deno.test("cron-report: resumo acima do limite → 400", async () => {
  const r = await rotaCronReport(req({ job_nome: "backup-db", status: "sucesso", resumo: { lixo: "x".repeat(5000) } }));
  igual(r.status, 400);
});
