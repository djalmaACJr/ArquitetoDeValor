// ============================================================
// Arquiteto de Valor — Edge Function: investimentos v1
// ============================================================
// Roteia por recurso sob /investimentos/<recurso>:
//   ativos | alocacoes | posicoes | operacoes | dividendos | dashboard
// Mantém o padrão do projeto: uma função por diretório top-level,
// roteamento interno por método/rota, RLS por user_id = auth.uid().
//
// Este arquivo é só o roteador — a lógica de negócio foi extraída (auditoria
// 2026-08-04, achado "monólito de 6.446 linhas sem separação em módulos")
// para os arquivos irmãos abaixo, agrupados por domínio:
//   shared.ts            — tipos/constantes/helpers de data compartilhados
//   ativos.ts             — /ativos, /alocacoes
//   avaliacoes.ts         — /questionarios, /avaliacoes (mentores IA)
//   chatMentor.ts          — /chat-mentor (Conselho: chat livre por ticker
//                            com TODOS os mentores em paralelo + síntese de
//                            consenso; 1:1 com um mentor é via ícone do
//                            mascote, chat_mascote)
//   posicoes.ts           — /posicoes, /operacoes
//   mercado.ts            — cotações externas, PTAX, índices, Tesouro Direto,
//                           cálculo de renda fixa (maior módulo; import
//                           circular intencional com snapshot.ts — ver nota lá)
//   dividendos.ts          — CRUD de dividendos + crons USD (Polygon)/BRL (B3)
//   snapshot.ts            — snapshot mensal, histórico, backfill
//   rendimento-cripto.ts   — yield de cripto (rota manual + cron)
//   import-export.ts       — migrar-conta, atualizar-ativos, importar, restaurar
//   dashboard.ts            — /dashboard, /ranking
//   indicadores.ts          — /indicadores (watchlist de ETF/ETF internacional
//                             usada como benchmark na página Gerenciar dados)
//   noticias.ts           — /noticias (RSS do Google Notícias pela carteira)
// ============================================================
import "@supabase/functions-js/edge-runtime.d.ts";
import { erro, db, autenticar, corsPreFlight, executarComLogDeCron, resolverContexto } from "../_shared/utils.ts";
import { comOrigem } from "../_shared/utils.ts";
import { logError } from "../_shared/logger.ts";

import { rotaAtivos, rotaAlocacoes } from "./ativos.ts";
import { rotaQuestionarios, rotaAvaliacoes } from "./avaliacoes.ts";
import { rotaPosicoes, rotaOperacoes, rotaTransferenciaAtivo } from "./posicoes.ts";
import { rotaPtax, sincronizarPtaxResposta, rotaIndices, sincronizarIndicesResposta, rotaTesouro, sincronizarTesouroResposta, buscaExterna } from "./mercado.ts";
import {
  rotaDividendos, rotaDividendosBuscarBr, rotaDividendosBuscarUsd,
  rotaDividendosBackfillRate, rotaDividendosDiagnostico, rotaAssociarExtratoMassa,
  rotaTiposDividendo, rotaDividendosCron, rotaDividendosCronBr,
  rotaCupomTesouroCron, rotaCupomTesouroBuscar,
} from "./dividendos.ts";
import { rotaHistorico, rotaSnapshotAuto, rotaSnapshotBackfill, rotaSnapshotCron } from "./snapshot.ts";
import { rotaRendimentoCripto, rotaRendimentoCriptoCron } from "./rendimento-cripto.ts";
import { rotaFatosRelevantesCron } from "./fatosRelevantes.ts";
import { rotaRelatoriosFiiCron, rotaRelatoriosFii } from "./relatoriosFii.ts";
import { rotaAssembleiasFii } from "./assembleiasFii.ts";
import { rotaEmailEntrada } from "./emailEntrada.ts";
import { rotaAlertasFii } from "./alertasFii.ts";
import { rotaPrazos } from "./prazosAcao.ts";
import { rotaCvmFiiCron } from "./cvm.ts";
import { rotaCvmAcoesCron } from "./cvmAcoes.ts";
import { rotaAnunciosProventosCron, rotaAnunciosProventos } from "./anunciosProventos.ts";
import { rotaChatMentor } from "./chatMentor.ts";
import {
  rotaMigrarConta, rotaImportar, rotaAtualizarAtivos, rotaNormalizarTesouro, rotaRestaurar,
} from "./import-export.ts";
import { dashboard, ranking } from "./dashboard.ts";
import { rotaCronExecucoes, rotaCronReport, rotaBackupDisparar } from "./admin.ts";
import { rotaIndicadores } from "./indicadores.ts";
import { rotaNoticias } from "./noticias.ts";
import { rotaNoticiasIA } from "./noticiasIA.ts";

Deno.serve((req: Request) => comOrigem(req, async () => {
  if (req.method === "OPTIONS") return corsPreFlight();

  const url     = new URL(req.url);
  const partes  = url.pathname.split("/").filter(Boolean);
  const idxBase = partes.indexOf("investimentos");
  const recurso = idxBase >= 0 ? (partes[idxBase + 1] ?? "") : "";
  const m       = req.method;

  // Job do servidor: autentica por secret (header x-cron-secret), sem JWT
  // de usuário. Tratado ANTES de autenticar() por isso.
  //
  // Todos os crons abaixo passam por executarComLogDeCron(), que grava
  // sucesso/erro + duração em arqvalor.cron_execucoes (tela /admin/crons).
  // Nasceu da auditoria 2026-08-06: dividendos-diario ficou 19 dias
  // falhando sem NENHUM sinal visível — ver comentário na migration
  // 20260806000002_cron_execucoes.sql.
  if (recurso === "snapshot-cron") {
    try { return await executarComLogDeCron("snapshot-diario", () => rotaSnapshotCron(req, m)); }
    catch (e) { logError("Handler snapshot-cron", e); return erro("Erro interno", 500); }
  }

  // Job do servidor: provisiona proventos de ativos em USD (Polygon.io).
  // Também sem JWT — protegido pelo x-cron-secret.
  if (recurso === "dividendos-cron") {
    try { return await executarComLogDeCron("dividendos-diario", () => rotaDividendosCron(req, m)); }
    catch (e) { logError("Handler dividendos-cron", e); return erro("Erro interno", 500); }
  }

  // Job do servidor: provisiona proventos de ativos em BRL (ACOES/ETF/FII)
  // a partir dos dados públicos da B3. Sem JWT — protegido pelo x-cron-secret.
  if (recurso === "dividendos-cron-br") {
    try { return await executarComLogDeCron("dividendos-br-diario", () => rotaDividendosCronBr(req, m)); }
    catch (e) { logError("Handler dividendos-cron-br", e); return erro("Erro interno", 500); }
  }

  // Job do servidor: materializa o rendimento (yield) das criptos como
  // operações RENDIMENTO p/ todos os usuários. Sem JWT — x-cron-secret.
  if (recurso === "rendimento-cripto-cron") {
    try { return await executarComLogDeCron("rendimento-cripto-diario", () => rotaRendimentoCriptoCron(req, m)); }
    catch (e) { logError("Handler rendimento-cripto-cron", e); return erro("Erro interno", 500); }
  }

  // Job do servidor: provisiona pagamento de cupom semestral do Tesouro
  // Direto (Tesouro Transparente/STN). Sem JWT — x-cron-secret. Só futuro
  // (sem janela retroativa) — ver comentário em provisionarCupomTesouro.
  if (recurso === "cupom-tesouro-cron") {
    try { return await executarComLogDeCron("cupom-tesouro-diario", () => rotaCupomTesouroCron(req, m)); }
    catch (e) { logError("Handler cupom-tesouro-cron", e); return erro("Erro interno", 500); }
  }

  // Job do servidor: cacheia Fatos Relevantes/Comunicados de FIIs
  // (Fundos.NET/B3) usados como contexto factual na avaliação por
  // mentores de IA. Sem JWT — x-cron-secret. Ver fatosRelevantes.ts.
  if (recurso === "fatos-relevantes-cron") {
    try { return await executarComLogDeCron("fatos-relevantes-diario", () => rotaFatosRelevantesCron(req, m)); }
    catch (e) { logError("Handler fatos-relevantes-cron", e); return erro("Erro interno", 500); }
  }

  // Job do servidor: relatórios gerenciais de FIIs (Fundos.NET) + análise por
  // IA para quem ligou a análise automática. Sem JWT — x-cron-secret.
  if (recurso === "relatorios-fii-cron") {
    try { return await executarComLogDeCron("relatorios-fii-diario", () => rotaRelatoriosFiiCron(req, m)); }
    catch (e) { logError("Handler relatorios-fii-cron", e); return erro("Erro interno", 500); }
  }

  // Job do servidor: Valor Patrimonial por cota (VP) de FIIs a partir do
  // Informe Mensal da CVM (dado público oficial, sem chave) — alimenta o
  // indicador P/VP. Sem JWT — x-cron-secret. Ver cvm.ts.
  if (recurso === "cvm-fii-cron") {
    try { return await executarComLogDeCron("cvm-fii-semanal", () => rotaCvmFiiCron(req, m)); }
    catch (e) { logError("Handler cvm-fii-cron", e); return erro("Erro interno", 500); }
  }

  // Job do servidor: LPA/VPA de Ações a partir da DFP (Patrimônio Líquido +
  // Lucro Líquido do último exercício anual) e da FCA (nº de ações — ponte
  // ticker→CNPJ) da CVM — alimenta o Valor Justo (Graham). Sem JWT —
  // x-cron-secret. Mensal (não semanal): dataset maior e fundamentos mudam
  // no máximo por trimestre/ano. Ver cvmAcoes.ts.
  if (recurso === "cvm-acoes-cron") {
    try { return await executarComLogDeCron("cvm-acoes-mensal", () => rotaCvmAcoesCron(req, m)); }
    catch (e) { logError("Handler cvm-acoes-cron", e); return erro("Erro interno", 500); }
  }

  // Job do servidor: lê anúncios de proventos de ações na CVM (IPE) e provisiona
  // PROJECAO quando a extração é inequívoca — à frente do cadastro da B3.
  // Sem JWT — x-cron-secret. Ver anunciosProventos.ts.
  if (recurso === "anuncios-proventos-cron") {
    try { return await executarComLogDeCron("anuncios-proventos-diario", () => rotaAnunciosProventosCron(req, m)); }
    catch (e) { logError("Handler anuncios-proventos-cron", e); return erro("Erro interno", 500); }
  }

  // Ingestão de relato de cron que roda FORA do Supabase (GitHub Actions —
  // backup diário + teste semanal de restore). Sem JWT — secret próprio
  // (BACKUP_REPORT_SECRET), não o CRON_SECRET dos crons internos. Ver admin.ts.
  if (recurso === "cron-report") {
    try { return await rotaCronReport(req); }
    catch (e) { logError("Handler cron-report", e); return erro("Erro interno", 500); }
  }

  const auth = await autenticar(req);
  if (auth instanceof Response) return auth;
  const userId = auth;
  const c       = db(req);

  // Agregados — Fase 4 (INVESTIMENTOS): escopo deliberadamente reduzido ao
  // núcleo "ver/lançar a carteira compartilhada" — ativos, posições,
  // operações, dividendos, tipos de dividendo, alocações, histórico mensal,
  // questionários/avaliações (só leitura) e dashboard/ranking. Rotas de
  // manutenção/importação em massa (migrar-conta, importar, restaurar,
  // atualizar-ativos, normalizar-tesouro, snapshot-auto/backfill,
  // dividendos-buscar-*, cupom-tesouro-buscar, backfill-rate, diagnóstico,
  // associar-extrato-massa, rendimento-cripto, chat-mentor) ficam de fora de
  // propósito — nunca honram X-Contexto-User-Id, sempre operam sob o próprio
  // usuário autenticado, mesmo dentro do espaço de um dono. cron-execucoes
  // é admin-only, nunca de agregado.
  try {
    switch (recurso) {
      case "ativos": {
        const ctx = await resolverContexto(req, c, userId, ["INVESTIMENTOS"], m !== "GET");
        if (ctx instanceof Response) return ctx;
        return await rotaAtivos(c, req, m, ctx.userId);
      }
      case "alocacoes": {
        const ctx = await resolverContexto(req, c, userId, ["INVESTIMENTOS"], m !== "GET");
        if (ctx instanceof Response) return ctx;
        return await rotaAlocacoes(c, req, m, ctx.userId);
      }
      case "questionarios": {
        // Só leitura é honrada no contexto do dono — gerar/editar questionário
        // usa a config de IA de quem estiver autenticado, nunca a do dono.
        const ctx = m === "GET"
          ? await resolverContexto(req, c, userId, ["INVESTIMENTOS"])
          : { userId, isAgregado: false };
        if (ctx instanceof Response) return ctx;
        return await rotaQuestionarios(c, req, m, ctx.userId);
      }
      case "avaliacoes": {
        // Mesma razão de questionarios: POST /mentor e /salvar usam a config
        // de IA de quem estiver autenticado — nunca a do dono.
        const ctx = m === "GET"
          ? await resolverContexto(req, c, userId, ["INVESTIMENTOS"])
          : { userId, isAgregado: false };
        if (ctx instanceof Response) return ctx;
        return await rotaAvaliacoes(c, req, m, ctx.userId);
      }
      case "chat-mentor":     return await rotaChatMentor(c, req, m, userId);
      // Gasta a chave de IA de quem pede → sempre o próprio usuário, nunca o contexto de um dono.
      case "relatorios-fii":  return await rotaRelatoriosFii(c, req, m, userId);
      case "assembleias-fii": return await rotaAssembleiasFii(c, req, m, userId);
      case "email-entrada": return await rotaEmailEntrada(c, req, m, userId);
      // Sempre o próprio usuário (nunca o contexto de um dono): aviso informativo de login.
      case "anuncios-proventos": return await rotaAnunciosProventos(c, m, userId, new URL(req.url).searchParams.get("todos") === "1");
      // Ação pessoal: sempre o próprio usuário.
      case "prazos":          return await rotaPrazos(c, req, m, userId);
      case "alertas-fii": {
        const ctx = await resolverContexto(req, c, userId, ["INVESTIMENTOS"]);
        if (ctx instanceof Response) return ctx;
        return await rotaAlertasFii(c, m, ctx.userId);
      }
      case "posicoes": {
        const ctx = await resolverContexto(req, c, userId, ["INVESTIMENTOS"], m !== "GET");
        if (ctx instanceof Response) return ctx;
        return await rotaPosicoes(c, req, m, ctx.userId);
      }
      case "operacoes": {
        const ctx = await resolverContexto(req, c, userId, ["INVESTIMENTOS"], m !== "GET");
        if (ctx instanceof Response) return ctx;
        return await rotaOperacoes(c, req, m, ctx.userId, userId);
      }
      case "transferencias-ativo": {
        const ctx = await resolverContexto(req, c, userId, ["INVESTIMENTOS"], m !== "GET");
        if (ctx instanceof Response) return ctx;
        return await rotaTransferenciaAtivo(c, req, m, ctx.userId, userId);
      }
      case "dividendos": {
        const ctx = await resolverContexto(req, c, userId, ["INVESTIMENTOS"], m !== "GET");
        if (ctx instanceof Response) return ctx;
        return await rotaDividendos(c, req, m, ctx.userId, userId);
      }
      case "dividendos-buscar-br": return await rotaDividendosBuscarBr(c, req, m, userId);
      case "dividendos-buscar-usd": return await rotaDividendosBuscarUsd(c, req, m, userId);
      case "cupom-tesouro-buscar": return await rotaCupomTesouroBuscar(c, req, m, userId);
      case "dividendos-backfill-rate": return await rotaDividendosBackfillRate(c, m, userId);
      case "dividendos-diagnostico": return await rotaDividendosDiagnostico(c, m, userId);
      case "migrar-conta":    return await rotaMigrarConta(c, req, m, userId);
      case "associar-extrato-massa": return await rotaAssociarExtratoMassa(c, m, userId);
      case "rendimento-cripto": return await rotaRendimentoCripto(c, m, userId);
      case "tipos-dividendo": {
        const ctx = await resolverContexto(req, c, userId, ["INVESTIMENTOS"], m !== "GET");
        if (ctx instanceof Response) return ctx;
        return await rotaTiposDividendo(c, req, m, ctx.userId);
      }
      case "historico-mensal": {
        const ctx = m === "GET"
          ? await resolverContexto(req, c, userId, ["INVESTIMENTOS"])
          : { userId, isAgregado: false };
        if (ctx instanceof Response) return ctx;
        return await rotaHistorico(c, req, m, ctx.userId);
      }
      case "snapshot-auto":   return await rotaSnapshotAuto(c, req, m, userId);
      case "snapshot-backfill": return await rotaSnapshotBackfill(c, req, m, userId);
      case "importar":        return await rotaImportar(c, req, m, userId);
      case "atualizar-ativos": return await rotaAtualizarAtivos(c, req, m, userId);
      case "normalizar-tesouro": return await rotaNormalizarTesouro(c, req, m, userId);
      case "restaurar":       return await rotaRestaurar(c, req, m, userId);
      case "noticias": {
        // IA: chave e perfil de quem pede, nunca os de um dono.
        if (m === "POST") return await rotaNoticiasIA(c, req, userId);
        const ctx = await resolverContexto(req, c, userId, ["INVESTIMENTOS"]);
        if (ctx instanceof Response) return ctx;
        return await rotaNoticias(c, m, ctx.userId);
      }
      case "dashboard": {
        if (m !== "GET") return erro("Método não permitido", 405);
        const ctx = await resolverContexto(req, c, userId, ["INVESTIMENTOS"]);
        if (ctx instanceof Response) return ctx;
        return await dashboard(c, url.searchParams, ctx.userId);
      }
      case "ranking": {
        if (m !== "GET") return erro("Método não permitido", 405);
        const ctx = await resolverContexto(req, c, userId, ["INVESTIMENTOS"]);
        if (ctx instanceof Response) return ctx;
        return await ranking(c, url.searchParams, ctx.userId);
      }
      case "busca-externa":   return m === "GET" ? await buscaExterna(url.searchParams) : erro("Método não permitido", 405);
      case "cron-execucoes":  return await rotaCronExecucoes(c, m, userId, url.searchParams);
      case "backup-disparar": return await rotaBackupDisparar(c, m, userId);
      case "indicadores": {
        const ctx = m === "GET"
          ? await resolverContexto(req, c, userId, ["INVESTIMENTOS"])
          : { userId, isAgregado: false };
        if (ctx instanceof Response) return ctx;
        return await rotaIndicadores(c, req, m, ctx.userId);
      }
      case "ptax":
        if (m === "GET")  return await rotaPtax(c, url.searchParams);
        if (m === "POST") return await sincronizarPtaxResposta(c);
        return erro("Método não permitido", 405);
      case "indices":
        if (m === "GET")  return await rotaIndices(c, url.searchParams);
        if (m === "POST") return await sincronizarIndicesResposta(c);
        return erro("Método não permitido", 405);
      case "tesouro":
        if (m === "GET")  return await rotaTesouro(c, url.searchParams);
        if (m === "POST") return await sincronizarTesouroResposta();
        return erro("Método não permitido", 405);
      default:                return erro("Rota não encontrada", 404);
    }
  } catch (e) {
    logError("Handler investimentos", e);
    return erro("Erro interno", 500);
  }
}));
