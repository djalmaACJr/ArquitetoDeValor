// supabase/functions/chat_mascote/index.ts
//
// Chat com IA encarnando o mascote escolhido. Suporta 4 provedores
// configurados PELO USUÁRIO em Perfil → Integração com IA:
//   - claude    (Anthropic)
//   - gpt       (OpenAI)
//   - gemini    (Google)
//   - deepseek  (DeepSeek, formato OpenAI-compatível)
//
// A chave de cada usuário fica em `arqvalor.usuarios.ia_api_key` e o
// provedor em `ia_provedor`. Esta função autentica o usuário, lê
// essas colunas e chama o provedor correspondente.
//
// POST /chat_mascote
//   body: { mascote: 'sabio'|'arquiteta'|'gato'|'raposa',
//           mensagem: string,
//           historico?: Array<{role: 'user'|'assistant', content: string}> }
//   resp: { resposta: string }
//
// Se o usuário NÃO configurou a IA, devolve 400 com mensagem
// explicativa. Não há fallback global — cada usuário paga seu próprio
// uso na API escolhida.

import {
  autenticar,
  corsPreFlight,
  db,
  erro,
  json,
} from "../_shared/utils.ts";
import { comOrigem } from "../_shared/utils.ts";
import { contextoVariacaoDiaria } from "../_shared/variacaoDiaria.ts";
import { chamarProvedorIA, ErroIA, lerConfigIAAtiva, parsearImagem } from "../_shared/ia.ts";
import { personaMascote } from "../_shared/mascotes.ts";

interface HistoricoItem {
  role: "user" | "assistant";
  content: string;
}

// Adaptadores por provedor, despacho e leitura da config ativa de IA
// vivem em ../_shared/ia.ts (reaproveitados pelo módulo de investimentos).

// ── Handler principal ────────────────────────────────────────────────

Deno.serve((req: Request) => comOrigem(req, async () => {
  if (req.method === "OPTIONS") return corsPreFlight();
  const auth = await autenticar(req);
  if (auth instanceof Response) return auth;
  const userId = auth;

  if (req.method !== "POST") return erro("Use POST", 405);

  let body: {
    mascote?:    string;
    apelido?:    string;
    mensagem?:   string;
    historico?:  HistoricoItem[];
    /** Texto extra (snapshot dos dados da página) injetado antes da mensagem do usuário. */
    contexto?:   string;
    /** Screenshot em base64 (data URL ou só base64). Usado só por provedores com visão. */
    screenshot?: string;
    /** Config de IA específica a usar (sem trocar a ativa). Vazio → usa a ativa. */
    configId?:   string;
  };
  try {
    body = await req.json();
  } catch {
    return erro("JSON inválido", 400);
  }

  const mascote   = (body.mascote ?? "sabio").toLowerCase();
  const apelido   = (body.apelido ?? "").trim().slice(0, 40);
  const mensagem  = (body.mensagem ?? "").trim();
  const contexto  = (body.contexto ?? "").trim().slice(0, 20_000);  // cap pra evitar abuso
  const screenshot = (body.screenshot ?? "").trim();
  const configId  = (body.configId ?? "").trim() || undefined;
  const historico = Array.isArray(body.historico) ? body.historico.slice(-20) : [];

  if (!mensagem) return erro("Mensagem vazia", 400);
  if (mensagem.length > 2000) return erro("Mensagem muito longa (máx 2000)", 400);

  const persona = personaMascote(mascote, apelido);
  if (!persona) return erro(`Mascote desconhecido: ${mascote}`, 400);

  // Lê a config de IA do próprio usuário (RLS isola) e decripta a chave.
  // `configId` força uma config específica (botão "Conversar" do Perfil) sem
  // trocar a ativa; sem ele, usa a config ativa.
  const cliente = db(req);
  const cfg = await lerConfigIAAtiva(cliente, userId, configId);
  if (!cfg.ok) return erro(cfg.erro, cfg.status);
  const { provedor, apiKey, modelo, buscaWeb } = cfg.config;

  // Injeta contexto da página (texto) antes da pergunta do usuário, separado
  // por delimitador claro pra IA distinguir o que são DADOS e o que é PERGUNTA.
  // Perguntas sobre queda/alta/variação ganham o fechamento diário dos ativos
  // cotados da carteira (a IA não consulta o mercado sozinha).
  const variacao = await contextoVariacaoDiaria(cliente, userId, mensagem, contexto);
  const contextoCompleto = [contexto, variacao].filter(Boolean).join("\n\n---\n\n");
  const mensagemFinal = contextoCompleto
    ? `${contextoCompleto}\n\n---\nPergunta do usuário:\n${mensagem}`
    : mensagem;

  const mensagens: Array<{ role: "user" | "assistant"; content: string }> = [
    ...historico.map(h => ({ role: h.role, content: h.content })),
    { role: "user", content: mensagemFinal },
  ];

  // Screenshot opcional — chamarProvedorIA descarta para provedores sem visão.
  const imagem = parsearImagem(screenshot) ?? undefined;

  try {
    const resposta = await chamarProvedorIA(provedor, { apiKey, persona, mensagens, imagem, modelo: modelo ?? undefined, buscaWeb });
    if (!resposta) return erro("Resposta vazia da IA", 502);
    return json({ resposta });
  } catch (e) {
    console.error("Erro IA:", e);
    // ErroIA já traz mensagem amigável (pt-BR) e o status HTTP adequado.
    if (e instanceof ErroIA) return erro(e.message, e.statusResposta);
    const msg = e instanceof Error ? e.message : String(e);
    return erro(`Não consegui falar com a IA (${provedor}) agora. Tente novamente em instantes. (${msg.slice(0, 160)})`, 502);
  }
}));
