// ============================================================
// Arquiteto de Valor — Edge Function: crons v1
// ============================================================
// TODOS os cron jobs do sistema e a administração deles (tela /admin/crons).
// Antes as rotas de cron e o admin viviam em investimentos/ (admin.ts) por
// reaproveitamento; aqui ficam só o ROTEAMENTO, a autenticação por secret e o
// log em cron_execucoes (executarComLogDeCron). A lógica de cada job continua
// no módulo do seu domínio (investimentos/*.ts), importada daqui.
//
// Jobs agendados (pg_cron/pg_net → POST, sem JWT, header x-cron-secret):
//   snapshot-cron · dividendos-cron · dividendos-cron-br · rendimento-cripto-cron
//   cupom-tesouro-cron · fatos-relevantes-cron · relatorios-fii-cron
//   cvm-fii-cron · cvm-acoes-cron · anuncios-proventos-cron · notificacoes-cron
//   backup-disparo-cron (só pede ao GitHub pra rodar o backup-db.yml)
//
// Admin / externos:
//   GET    /crons/execucoes?                 histórico (admin via RLS)
//   DELETE /crons/execucoes?dias=30[&simular=true]   limpeza (RPC, ≥ 30 dias)
//   POST   /crons/report                     relato de cron EXTERNO (GitHub
//                                            Actions); sem JWT, x-cron-secret
//                                            = BACKUP_REPORT_SECRET
//   POST   /crons/backup-disparar            dispara o workflow de backup (admin)
//
// ============================================================
import "@supabase/functions-js/edge-runtime.d.ts";
import { erro, db, autenticar, corsPreFlight, comOrigem, executarComLogDeCron } from "../_shared/utils.ts";
import { logError } from "../_shared/logger.ts";
import { rotaSnapshotCron } from "../investimentos/snapshot.ts";
import { rotaDividendosCron, rotaDividendosCronBr, rotaCupomTesouroCron } from "../investimentos/dividendos.ts";
import { rotaRendimentoCriptoCron } from "../investimentos/rendimento-cripto.ts";
import { rotaFatosRelevantesCron } from "../investimentos/fatosRelevantes.ts";
import { rotaRelatoriosFiiCron } from "../investimentos/relatoriosFii.ts";
import { rotaCvmFiiCron } from "../investimentos/cvm.ts";
import { rotaCvmAcoesCron } from "../investimentos/cvmAcoes.ts";
import { rotaAnunciosProventosCron } from "../investimentos/anunciosProventos.ts";
import { rotaNotificacoesCron } from "./notificacoes.ts";
import { rotaCronExecucoes, rotaCronReport, rotaBackupDisparar, rotaBackupDisparoCron } from "./handlers.ts";

Deno.serve((req: Request) => comOrigem(req, async () => {
  if (req.method === "OPTIONS") return corsPreFlight();

  const url     = new URL(req.url);
  const partes  = url.pathname.split("/").filter(Boolean);
  const idxBase = partes.indexOf("crons");
  const recurso = idxBase >= 0 ? (partes[idxBase + 1] ?? "") : "";
  const m       = req.method;

  // Jobs do servidor: sem JWT (autenticam por x-cron-secret dentro de cada rota)
  // e sempre envolvidos por executarComLogDeCron, que grava sucesso/erro +
  // duração em arqvalor.cron_execucoes (auditoria 2026-08-06: um cron ficou
  // 19 dias falhando sem nenhum sinal).
  const JOBS: Record<string, { nome: string; rota: (req: Request, m: string) => Promise<Response> }> = {
    "snapshot-cron":           { nome: "snapshot-diario",           rota: rotaSnapshotCron },
    "dividendos-cron":         { nome: "dividendos-diario",         rota: rotaDividendosCron },
    "dividendos-cron-br":      { nome: "dividendos-br-diario",      rota: rotaDividendosCronBr },
    "rendimento-cripto-cron":  { nome: "rendimento-cripto-diario",  rota: rotaRendimentoCriptoCron },
    "cupom-tesouro-cron":      { nome: "cupom-tesouro-diario",      rota: rotaCupomTesouroCron },
    "fatos-relevantes-cron":   { nome: "fatos-relevantes-diario",   rota: rotaFatosRelevantesCron },
    "relatorios-fii-cron":     { nome: "relatorios-fii-diario",     rota: rotaRelatoriosFiiCron },
    "cvm-fii-cron":            { nome: "cvm-fii-semanal",           rota: rotaCvmFiiCron },
    "cvm-acoes-cron":          { nome: "cvm-acoes-mensal",          rota: rotaCvmAcoesCron },
    "anuncios-proventos-cron": { nome: "anuncios-proventos-diario", rota: rotaAnunciosProventosCron },
    "notificacoes-cron":       { nome: "notificacoes-diario",       rota: rotaNotificacoesCron },
    "backup-disparo-cron":     { nome: "backup-disparo-diario",     rota: rotaBackupDisparoCron },
  };
  const job = JOBS[recurso];
  if (job) {
    try { return await executarComLogDeCron(job.nome, () => job.rota(req, m)); }
    catch (e) { logError(`Handler crons/${recurso}`, e); return erro("Erro interno", 500); }
  }

  // Sem JWT: relato de workflow externo, protegido pelo secret próprio.
  if (recurso === "report") {
    try { return await rotaCronReport(req); }
    catch (e) { logError("Handler crons/report", e); return erro("Erro interno", 500); }
  }

  const auth = await autenticar(req);
  if (auth instanceof Response) return auth;
  const userId = auth;
  // Nunca honra X-Contexto-User-Id: admin é sempre o próprio usuário autenticado.
  const c = db(req);

  try {
    switch (recurso) {
      case "execucoes":        return await rotaCronExecucoes(c, m, userId, url.searchParams);
      case "backup-disparar":  return await rotaBackupDisparar(c, m, userId);
      default:                 return erro("Rota não encontrada", 404);
    }
  } catch (e) {
    logError("Handler crons", e);
    return erro("Erro interno", 500);
  }
}));
