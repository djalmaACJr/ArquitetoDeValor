// supabase/functions/investimentos/admin.ts
// Rotas admin-only. A proteção de verdade é a RLS de cron_execucoes (só
// libera SELECT pra usuarios.admin = true) — este handler só formata a
// resposta; um usuário não-admin recebe { dados: [] } (RLS filtra tudo),
// nunca um 403 que revelasse a existência de dados.
import { json, erro, autenticarCron, registrarExecucaoCron } from "../_shared/utils.ts";
import { logRequest, logError } from "../_shared/logger.ts";
import { Db } from "./shared.ts";

// GET /investimentos/cron-execucoes — histórico das últimas execuções dos
// 4 cron jobs do sistema (dividendos-diario, dividendos-br-diario,
// snapshot-diario, rendimento-cripto-diario). Ver cron_execucoes na
// migration 20260806000002 — nasceu da auditoria 2026-08-06 (cron ficou
// 19 dias falhando sem nenhum sinal visível em lugar nenhum).
export async function rotaCronExecucoes(c: Db, m: string, userId: string, params = new URLSearchParams()) {
  // DELETE /investimentos/cron-execucoes?dias=30[&simular=true] — limpeza manual do histórico
  // (botão "Limpar logs antigos" em /admin/crons). Quem manda é a RPC fn_limpar_cron_execucoes:
  // exige usuarios.admin e RECUSA período < 30 dias (regra "nunca apagar menos de 1 mês" no
  // banco, não só na tela). simular=true só conta quantas seriam apagadas.
  if (m === "DELETE") {
    const dias = Number(params.get("dias") ?? "30");
    if (!Number.isInteger(dias) || dias < 30) {
      return erro("dias deve ser um inteiro ≥ 30 — não é possível limpar execuções com menos de 30 dias", 400);
    }
    const simular = params.get("simular") === "true";
    logRequest("DELETE", "/investimentos/cron-execucoes", { userId, dias, simular });
    const { data, error } = await c.rpc("fn_limpar_cron_execucoes", { p_dias: dias, p_simular: simular });
    if (error) {
      logError("cron-execucoes (limpar)", error);
      if (/ACESSO_NEGADO/.test(error.message)) return erro("Acesso restrito a administradores", 403);
      if (/PERIODO_MINIMO/.test(error.message)) return erro(error.message, 400);
      return erro("Erro ao limpar execuções");
    }
    return json({ dados: { removidas: Number(data) || 0, simulado: simular, dias } });
  }
  if (m !== "GET") return erro("Método não permitido", 405);
  logRequest("GET", "/investimentos/cron-execucoes", { userId });

  const { data, error } = await c.from("cron_execucoes")
    .select("id, job_nome, status, resumo, erro, duracao_ms, executado_em")
    .order("executado_em", { ascending: false })
    .limit(100);
  if (error) { logError("cron-execucoes", error); return erro("Erro ao buscar execuções"); }

  return json({ dados: data ?? [] });
}

// POST /investimentos/cron-report — ingestão de execução de cron job que roda
// FORA do Supabase (GitHub Actions), autenticada pelo mesmo mecanismo x-cron-secret
// dos outros crons (nome do secret próprio: BACKUP_REPORT_SECRET). Usada pelos
// workflows backup-db.yml e backup-restore-test.yml pra registrar sucesso/erro do
// backup diário e do teste semanal de restore em cron_execucoes — mesma tabela/tela
// /admin/crons dos crons internos, sem endpoint/mecanismo paralelo. Diferente dos
// crons internos (que chamam registrarExecucaoCron via executarComLogDeCron, que
// mede a duração em volta do próprio trabalho), aqui o chamador já mediu/sabe o
// resultado — o corpo da requisição é só o relato, não um gatilho de trabalho.
// Só os workflows externos conhecidos podem gravar por aqui: sem a whitelist,
// quem tivesse o BACKUP_REPORT_SECRET poderia forjar o histórico de qualquer
// job interno (ex.: uma falha falsa de snapshot-diario).
export const JOBS_EXTERNOS_PERMITIDOS = ["backup-db", "backup-restore-test"] as const;
const RESUMO_MAX_CHARS = 4000;
const ERRO_MAX_CHARS = 2000;

export async function rotaCronReport(req: Request): Promise<Response> {
  const naoAutorizado = autenticarCron(req, "BACKUP_REPORT_SECRET");
  if (naoAutorizado) return naoAutorizado;
  if (req.method !== "POST") return erro("Método não permitido", 405);

  let corpo: Record<string, unknown>;
  try { corpo = await req.json(); } catch { return erro("Corpo inválido", 400); }

  const jobNome = typeof corpo.job_nome === "string" ? corpo.job_nome.trim() : "";
  const status = corpo.status === "sucesso" || corpo.status === "erro" ? corpo.status : null;
  if (!jobNome || !status) return erro("job_nome e status ('sucesso'|'erro') são obrigatórios", 400);
  if (!(JOBS_EXTERNOS_PERMITIDOS as readonly string[]).includes(jobNome)) {
    return erro(`job_nome inválido: use ${JOBS_EXTERNOS_PERMITIDOS.join(" | ")}`, 400);
  }
  // resumo é JSON livre vindo de fora: limita o tamanho gravado na tabela.
  if (corpo.resumo != null && JSON.stringify(corpo.resumo).length > RESUMO_MAX_CHARS) {
    return erro(`resumo grande demais (máx. ${RESUMO_MAX_CHARS} caracteres)`, 400);
  }

  const duracaoMs = Number.isFinite(corpo.duracao_ms) ? Number(corpo.duracao_ms) : 0;
  const erroMsg = typeof corpo.erro === "string" ? corpo.erro.slice(0, ERRO_MAX_CHARS) : null;

  logRequest("POST", "/investimentos/cron-report", { jobNome, status });
  await registrarExecucaoCron(jobNome, status, corpo.resumo ?? null, erroMsg, duracaoMs);
  return json({ dados: { ok: true } });
}
