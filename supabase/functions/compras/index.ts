// ============================================================
// Arquiteto de Valor — Edge Function: compras v1 (assistente de compras)
//
//   GET|POST        /compras/enderecos            endereços de entrega do usuário
//   PUT|DELETE      /compras/enderecos/<id>
//   GET|POST        /compras/pesquisas            lista (com ofertas) / cria (a "entrevista")
//   DELETE          /compras/pesquisas/<id>
//   GET             /compras/pesquisas/<id>/historico  preços de cada execução (gráfico ao longo do tempo)
//   POST            /compras/pesquisas/<id>/executar   pesquisa nas APIs das lojas e/ou pela IA
//   GET             /compras/fontes               quais fontes estão disponíveis para o usuário
//
// Fontes de ofertas (fontes.ts/fontesRede.ts): APIs oficiais do Mercado Livre e da Amazon (secrets do
// sistema, sem custo para o usuário) e/ou a IA ATIVA do usuário (Claude, GPT ou Gemini, com busca na
// web — quem paga é a chave dele). À IA vão só o
// pedido e CEP/cidade/UF: rua, número e complemento nunca saem daqui. Cada oferta que for de um
// marketplace configurado em /admin/afiliados ganha o link de afiliado já montado.
// Módulo 100% pessoal: sem resolverContexto/usuários agregados.
// ============================================================
import "@supabase/functions-js/edge-runtime.d.ts";
import {
  json, erro, db, autenticar, verificarExistencia, corsPreFlight, comOrigem, ehUuid, type Db,
} from "../_shared/utils.ts";
import { logError } from "../_shared/logger.ts";
import { chamarProvedorIA, ErroIA, lerConfigIAAtiva, PROVEDORES_BUSCA_WEB, type FonteWeb } from "../_shared/ia.ts";
import {
  LOJAS, detectarMarketplace, filtrarPorCriterios, lerRespostaIA, extrairJson, montarLinkAfiliado,
  montarPedido, montarPersona, ordenarOfertas, type ConfigAfiliado, type Criterios, type Oferta,
} from "./ofertas.ts";
import type { OfertaApi } from "./fontes.ts";
import { amazonConfigurada, buscarAmazon, buscarMercadoLivre, mercadoLivreConfigurado } from "./fontesRede.ts";

const LIMITE_PESQUISAS_DIA = 30;
const EXECUCAO_TRAVADA_MS = 5 * 60_000;
const COLUNAS_ENDERECO = "id, apelido, cep, cidade, uf, logradouro, numero, complemento, principal";

Deno.serve((req: Request) => comOrigem(req, async () => {
  if (req.method === "OPTIONS") return corsPreFlight();

  const auth = await autenticar(req);
  if (auth instanceof Response) return auth;
  const userId = auth;

  const partes = new URL(req.url).pathname.split("/").filter(Boolean);
  const idx = partes.indexOf("compras");
  const recurso = idx >= 0 ? partes[idx + 1] ?? "" : "";
  const id = idx >= 0 ? partes[idx + 2] ?? null : null;
  const acao = idx >= 0 ? partes[idx + 3] ?? null : null;
  const m = req.method;
  const c = db(req);

  try {
    if (id && !ehUuid(id)) return erro("Identificador inválido", 404);
    if (recurso === "enderecos") {
      if (!id) {
        if (m === "GET")  return await listarEnderecos(c, userId);
        if (m === "POST") return await criarEndereco(c, await req.json().catch(() => ({})), userId);
      } else {
        if (m === "PUT")    return await editarEndereco(c, id, await req.json().catch(() => ({})), userId);
        if (m === "DELETE") return await excluirEndereco(c, id, userId);
      }
    }
    if (recurso === "fontes" && m === "GET") return await fontesDisponiveis(c, userId);
    if (recurso === "pesquisas") {
      if (!id) {
        if (m === "GET")  return await listarPesquisas(c, userId);
        if (m === "POST") return await criarPesquisa(c, await req.json().catch(() => ({})), userId);
      } else if (!acao) {
        if (m === "DELETE") return await excluirPesquisa(c, id, userId);
      } else if (acao === "executar" && m === "POST") {
        return await executarPesquisa(c, id, userId);
      } else if (acao === "historico" && m === "GET") {
        return await historicoPrecos(c, id, userId);
      }
    }
    return erro("Rota não encontrada", 404);
  } catch (e) {
    logError("Handler principal compras", e);
    return erro("Erro interno", 500);
  }
}));

// ── Endereços ─────────────────────────────────────────────────

function textoOpcional(v: unknown, max: number, nome: string, campos: Record<string, unknown>, chave: string): string | null {
  if (v === undefined) return null;
  if (v === null || v === "") { campos[chave] = null; return null; }
  if (typeof v !== "string" || v.trim().length > max) return `${nome} deve ter no máximo ${max} caracteres`;
  campos[chave] = v.trim();
  return null;
}

function validarEndereco(body: Record<string, unknown>, campos: Record<string, unknown>, criando: boolean): string | null {
  if (criando || body.apelido !== undefined) {
    const a = typeof body.apelido === "string" ? body.apelido.trim() : "";
    if (!a) return "apelido é obrigatório";
    if (a.length > 60) return "apelido deve ter no máximo 60 caracteres";
    campos.apelido = a;
  }
  if (criando || body.cep !== undefined) {
    const cep = typeof body.cep === "string" ? body.cep.replace(/\D/g, "") : "";
    if (cep.length !== 8) return "CEP deve ter 8 dígitos";
    campos.cep = cep;
  }
  if (criando || body.cidade !== undefined) {
    const cidade = typeof body.cidade === "string" ? body.cidade.trim() : "";
    if (!cidade) return "cidade é obrigatória";
    if (cidade.length > 80) return "cidade deve ter no máximo 80 caracteres";
    campos.cidade = cidade;
  }
  if (criando || body.uf !== undefined) {
    const uf = typeof body.uf === "string" ? body.uf.trim().toUpperCase() : "";
    if (!/^[A-Z]{2}$/.test(uf)) return "UF deve ter 2 letras";
    campos.uf = uf;
  }
  for (const [k, max] of [["logradouro", 150], ["numero", 20], ["complemento", 80]] as const) {
    const e = textoOpcional(body[k], max, k, campos, k);
    if (e) return e;
  }
  if (body.principal !== undefined) {
    if (typeof body.principal !== "boolean") return "principal deve ser verdadeiro ou falso";
    campos.principal = body.principal;
  }
  return null;
}

async function listarEnderecos(c: Db, userId: string) {
  const { data, error } = await c.from("enderecos_entrega").select(COLUNAS_ENDERECO).eq("user_id", userId)
    .order("principal", { ascending: false }).order("apelido", { ascending: true });
  if (error) return erro(error.message, 500);
  return json({ dados: data ?? [] });
}

// Só um endereço principal por usuário (índice único parcial): zera os outros antes de gravar.
async function desmarcarPrincipais(c: Db, userId: string, exceto?: string) {
  let q = c.from("enderecos_entrega").update({ principal: false }).eq("user_id", userId).eq("principal", true);
  if (exceto) q = q.neq("id", exceto);
  const { error } = await q;
  return error;
}

async function criarEndereco(c: Db, body: Record<string, unknown>, userId: string) {
  const campos: Record<string, unknown> = {};
  const err = validarEndereco(body, campos, true);
  if (err) return erro(err);
  const { count } = await c.from("enderecos_entrega").select("id", { count: "exact", head: true }).eq("user_id", userId);
  if ((count ?? 0) >= 10) return erro("Limite de 10 endereços");
  if ((count ?? 0) === 0) campos.principal = true; // o primeiro endereço já é o principal
  if (campos.principal === true) { const e = await desmarcarPrincipais(c, userId); if (e) return erro(e.message, 500); }
  const { data, error } = await c.from("enderecos_entrega").insert({ user_id: userId, ...campos }).select(COLUNAS_ENDERECO).single();
  if (error) return erro(error.message, 500);
  return json({ dados: data }, 201);
}

async function editarEndereco(c: Db, id: string, body: Record<string, unknown>, userId: string) {
  const naoEncontrado = await verificarExistencia(c, "enderecos_entrega", id, "Endereço não encontrado", userId);
  if (naoEncontrado) return naoEncontrado;
  const campos: Record<string, unknown> = {};
  const err = validarEndereco(body, campos, false);
  if (err) return erro(err);
  if (Object.keys(campos).length === 0) return erro("Nenhum campo enviado para atualização");
  if (campos.principal === true) { const e = await desmarcarPrincipais(c, userId, id); if (e) return erro(e.message, 500); }
  const { data, error } = await c.from("enderecos_entrega").update(campos).eq("id", id).eq("user_id", userId).select(COLUNAS_ENDERECO).single();
  if (error) return erro(error.message, 500);
  return json({ dados: data });
}

async function excluirEndereco(c: Db, id: string, userId: string) {
  const naoEncontrado = await verificarExistencia(c, "enderecos_entrega", id, "Endereço não encontrado", userId);
  if (naoEncontrado) return naoEncontrado;
  const { error } = await c.from("enderecos_entrega").delete().eq("id", id).eq("user_id", userId);
  if (error) return erro(error.message, 500);
  return json({ ok: true });
}

// ── Pesquisas ─────────────────────────────────────────────────

function numeroOpcional(v: unknown, nome: string, max: number): { valor?: number; erro?: string } {
  if (v === undefined || v === null || v === "") return {};
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > max) return { erro: `${nome} inválido` };
  return { valor: n };
}

/** Valida a "entrevista" e devolve os critérios normalizados. */
function validarCriterios(b: Record<string, unknown>): { criterios?: Criterios; erro?: string } {
  const produto = typeof b.produto === "string" ? b.produto.trim() : "";
  if (!produto) return { erro: "Diga o que você quer comprar" };
  if (produto.length > 200) return { erro: "produto deve ter no máximo 200 caracteres" };
  const detalhes = typeof b.detalhes === "string" ? b.detalhes.trim() : "";
  if (detalhes.length > 1000) return { erro: "detalhes deve ter no máximo 1000 caracteres" };

  const pmin = numeroOpcional(b.preco_min, "preco_min", 10_000_000);
  const pmax = numeroOpcional(b.preco_max, "preco_max", 10_000_000);
  const prazo = numeroOpcional(b.prazo_max_dias, "prazo_max_dias", 90);
  const e = pmin.erro ?? pmax.erro ?? prazo.erro;
  if (e) return { erro: e };
  if (pmin.valor != null && pmax.valor != null && pmin.valor > pmax.valor) return { erro: "O preço mínimo não pode ser maior que o máximo" };
  if (prazo.valor != null && !Number.isInteger(prazo.valor)) return { erro: "prazo_max_dias inválido" };

  const condicao = b.condicao ?? "QUALQUER";
  if (condicao !== "NOVO" && condicao !== "USADO" && condicao !== "QUALQUER") return { erro: "condicao deve ser NOVO, USADO ou QUALQUER" };
  const prioridade = b.prioridade ?? "EQUILIBRIO";
  if (prioridade !== "PRECO" && prioridade !== "PRAZO" && prioridade !== "EQUILIBRIO") return { erro: "prioridade deve ser PRECO, PRAZO ou EQUILIBRIO" };

  let lojas: string[] | undefined;
  if (b.lojas !== undefined && b.lojas !== null) {
    if (!Array.isArray(b.lojas) || b.lojas.some((l) => typeof l !== "string" || !LOJAS.some((x) => x.slug === l))) return { erro: "lojas inválidas" };
    lojas = [...new Set(b.lojas as string[])];
  }
  const criterios: Criterios = { produto, condicao, prioridade };
  if (detalhes) criterios.detalhes = detalhes;
  if (pmin.valor != null) criterios.preco_min = pmin.valor;
  if (pmax.valor != null) criterios.preco_max = pmax.valor;
  if (prazo.valor != null) criterios.prazo_max_dias = prazo.valor;
  if (lojas && lojas.length > 0) criterios.lojas = lojas;
  return { criterios };
}

const COLUNAS_PESQUISA =
  "id, titulo, criterios, endereco_id, status, resumo, erro, executado_em, criado_em, " +
  "compras_resultados(id, ordem, titulo, loja, marketplace, url_original, url_afiliado, preco, frete, prazo_dias, observacao, imagem_url, marca, modelo)";

type LinhaPesquisa = Record<string, unknown> & { compras_resultados?: { ordem: number }[] };

function formatarPesquisa(p: LinhaPesquisa) {
  const { compras_resultados, ...resto } = p;
  return { ...resto, resultados: [...(compras_resultados ?? [])].sort((a, b) => a.ordem - b.ordem) };
}

async function listarPesquisas(c: Db, userId: string) {
  const { data, error } = await c.from("compras_pesquisas").select(COLUNAS_PESQUISA).eq("user_id", userId)
    .order("criado_em", { ascending: false }).limit(50);
  if (error) return erro(error.message, 500);
  return json({ dados: ((data ?? []) as unknown as LinhaPesquisa[]).map(formatarPesquisa) });
}

async function criarPesquisa(c: Db, body: Record<string, unknown>, userId: string) {
  const v = validarCriterios(body);
  if (v.erro || !v.criterios) return erro(v.erro ?? "Critérios inválidos");

  const enderecoId = body.endereco_id;
  if (typeof enderecoId !== "string" || !ehUuid(enderecoId)) return erro("Escolha o endereço de entrega");
  const semEndereco = await verificarExistencia(c, "enderecos_entrega", enderecoId, "Endereço não encontrado", userId);
  if (semEndereco) return semEndereco;

  const { count } = await c.from("compras_pesquisas").select("id", { count: "exact", head: true }).eq("user_id", userId);
  if ((count ?? 0) >= 100) return erro("Limite de 100 pesquisas: exclua as antigas");

  const { data, error } = await c.from("compras_pesquisas")
    .insert({ user_id: userId, titulo: v.criterios.produto, criterios: v.criterios, endereco_id: enderecoId })
    .select(COLUNAS_PESQUISA).single();
  if (error) return erro(error.message, 500);
  return json({ dados: formatarPesquisa(data as unknown as LinhaPesquisa) }, 201);
}

async function excluirPesquisa(c: Db, id: string, userId: string) {
  const naoEncontrado = await verificarExistencia(c, "compras_pesquisas", id, "Pesquisa não encontrada", userId);
  if (naoEncontrado) return naoEncontrado;
  const { error } = await c.from("compras_pesquisas").delete().eq("id", id).eq("user_id", userId);
  if (error) return erro(error.message, 500);
  return json({ ok: true });
}

async function executarPesquisa(c: Db, id: string, userId: string) {
  const { data: pesquisa } = await c.from("compras_pesquisas")
    .select("id, criterios, endereco_id").eq("id", id).eq("user_id", userId).maybeSingle();
  if (!pesquisa) return erro("Pesquisa não encontrada", 404);

  const criterios = pesquisa.criterios as Criterios;
  if (!pesquisa.endereco_id) return erro("O endereço desta pesquisa foi excluído. Crie uma nova pesquisa com outro endereço.");
  const { data: endereco } = await c.from("enderecos_entrega").select("cep, cidade, uf")
    .eq("id", pesquisa.endereco_id).eq("user_id", userId).maybeSingle();
  if (!endereco) return erro("Endereço de entrega não encontrado", 404);

  // Configuração de afiliados (global) — peso e links.
  const { data: cfgs } = await c.from("config_afiliados").select("marketplace, identificador, modelo_link, ativo, peso");
  const configs = new Map(((cfgs ?? []) as ConfigAfiliado[]).map((x) => [x.marketplace, x]));
  const pesos = new Map([...configs].map(([k, v]) => [k, v.peso]));
  const preferidas = LOJAS.filter((l) => (criterios.lojas?.length ? criterios.lojas.includes(l.slug) : configs.get(l.slug)?.ativo));

  // Fontes de ofertas: (1) APIs dos marketplaces, com a credencial do sistema (grátis para o usuário);
  // (2) a IA ATIVA do usuário com busca na web (gasta a chave dele). Vale ter qualquer uma.
  const querLoja = (slug: string) => !criterios.lojas?.length || criterios.lojas.includes(slug);
  const usarML = mercadoLivreConfigurado() && querLoja("mercadolivre");
  const tagAmazon = configs.get("amazon")?.identificador?.trim() || null;
  const usarAmazon = amazonConfigurada() && !!tagAmazon && configs.get("amazon")?.ativo === true
    && criterios.condicao !== "USADO" && querLoja("amazon");
  const ia = await lerConfigIAAtiva(c, userId);
  const usarIA = ia.ok && PROVEDORES_BUSCA_WEB.has(ia.config.provedor);
  if (!usarML && !usarAmazon && !usarIA) {
    if (!ia.ok) return erro(ia.erro, ia.status);
    return erro("Para pesquisar na internet a IA ativa precisa ser Claude, GPT ou Gemini. Troque em Perfil → Integração com IA.");
  }

  // Limite diário: protege a chave de IA do usuário e as cotas das APIs de repetições acidentais.
  const desde = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { count: hoje } = await c.from("compras_pesquisas").select("id", { count: "exact", head: true })
    .eq("user_id", userId).gte("executado_em", desde);
  if ((hoje ?? 0) >= LIMITE_PESQUISAS_DIA) return erro(`Limite de ${LIMITE_PESQUISAS_DIA} pesquisas por dia. Tente amanhã.`, 429);

  // Reserva a execução: não deixa duas pesquisas iguais rodarem ao mesmo tempo (a travada há mais de 5 min é liberada).
  const agora = new Date().toISOString();
  let reservou = await c.from("compras_pesquisas")
    .update({ status: "EXECUTANDO", erro: null, executado_em: agora })
    .eq("id", id).eq("user_id", userId).neq("status", "EXECUTANDO").select("id");
  if (!reservou.error && (reservou.data?.length ?? 0) === 0) {
    reservou = await c.from("compras_pesquisas")
      .update({ status: "EXECUTANDO", erro: null, executado_em: agora })
      .eq("id", id).eq("user_id", userId).lt("executado_em", new Date(Date.now() - EXECUCAO_TRAVADA_MS).toISOString()).select("id");
  }
  if (reservou.error) return erro(reservou.error.message, 500);
  if ((reservou.data?.length ?? 0) === 0) return erro("Esta pesquisa já está em andamento. Aguarde terminar.", 409);

  const falhar = async (mensagem: string, status: number) => {
    await c.from("compras_pesquisas").update({ status: "ERRO", erro: mensagem.slice(0, 1000) }).eq("id", id).eq("user_id", userId);
    return erro(mensagem, status);
  };

  // A IA às vezes responde em texto corrido (fora do JSON pedido); uma segunda tentativa costuma resolver.
  const pesquisarComIA = async (): Promise<{ texto: string } | { erro: string; status: number }> => {
    const r1 = await chamarIAUmaVez();
    if ("texto" in r1 && extrairJson(r1.texto) === null) {
      const r2 = await chamarIAUmaVez();
      if ("texto" in r2) return r2;
    }
    return r1;
  };
  const chamarIAUmaVez = async (): Promise<{ texto: string } | { erro: string; status: number }> => {
    if (!ia.ok || !usarIA) return { erro: "", status: 0 };
    try {
      const fontesWeb: FonteWeb[] = [];
      const texto = await chamarProvedorIA(ia.config.provedor, {
        apiKey: ia.config.apiKey,
        persona: montarPersona(preferidas, !!criterios.lojas?.length),
        mensagens: [{ role: "user", content: montarPedido(criterios, endereco) }],
        modelo: ia.config.modelo ?? undefined,
        maxTokens: 6000,
        buscaWeb: true,
        fontesWeb,
      });
      return { texto };
    } catch (e) {
      if (e instanceof ErroIA) return { erro: e.message, status: e.statusResposta };
      logError("Pesquisa de compras: IA", e);
      return { erro: "Não foi possível concluir a pesquisa agora. Tente de novo em instantes.", status: 502 };
    }
  };

  // As fontes rodam em paralelo; uma que falha vira aviso e não derruba as outras.
  const [ml, amazon, respostaIA] = await Promise.all([
    usarML ? buscarMercadoLivre(criterios, endereco.cep) : null,
    usarAmazon ? buscarAmazon(criterios, tagAmazon!) : null,
    usarIA ? pesquisarComIA() : null,
  ]);
  const avisos = [ml?.aviso, amazon?.aviso].filter((a): a is string => !!a);
  const ofertasApi = [...(ml?.ofertas ?? []), ...(amazon?.ofertas ?? [])];

  let resumoIA: string | null = null;
  let ofertasIA: Oferta[] = [];
  if (respostaIA && "texto" in respostaIA) {
    const lida = lerRespostaIA(respostaIA.texto);
    if (extrairJson(respostaIA.texto) === null) {
      // Resposta fora do formato mesmo após repetir: não passar por "nenhuma oferta" (enganoso).
      if (ofertasApi.length === 0) return await falhar("A IA respondeu fora do formato esperado. Pesquise de novo; se repetir, tente outra IA em Perfil → Integração com IA.", 502);
      avisos.push("Pesquisa na internet (IA): resposta fora do formato, ignorada.");
    }
    resumoIA = lida.resumo;
    // Se o usuário restringiu as lojas, o que a IA trouxer de outra loja é descartado.
    ofertasIA = criterios.lojas?.length
      ? lida.ofertas.filter((o) => { const m = detectarMarketplace(o.url); return !!m && criterios.lojas!.includes(m); })
      : lida.ofertas;
  } else if (respostaIA) {
    if (ofertasApi.length === 0) return await falhar(respostaIA.erro, respostaIA.status);
    avisos.push("Pesquisa na internet (IA): não foi possível concluir agora.");
  }
  if (!resumoIA && ofertasApi.length === 0 && ofertasIA.length === 0 && avisos.length > 0 && !usarIA) {
    return await falhar(avisos.join(" "), 502); // só havia APIs e todas falharam
  }

  const vistos = new Set<string>();
  const todas = [...ofertasApi, ...ofertasIA].filter((o) => !vistos.has(o.url) && !!vistos.add(o.url));
  const comMarketplace = filtrarPorCriterios(todas, criterios)
    .map((o) => ({ ...o, marketplace: detectarMarketplace(o.url) }));
  const ordenadas = ordenarOfertas(comMarketplace, criterios.prioridade, pesos);

  const linhas = ordenadas.map((o, i) => ({
    user_id: userId, pesquisa_id: id, ordem: i,
    titulo: o.titulo, loja: o.loja, marketplace: o.marketplace,
    url_original: o.url,
    // O link da Amazon vem pronto da API (com a tag) e não pode ser alterado; os demais usam o modelo configurado.
    url_afiliado: (o as OfertaApi).url_afiliado_pronta ?? (o.marketplace ? montarLinkAfiliado(configs.get(o.marketplace), o.url) : null),
    preco: o.preco, frete: o.frete, prazo_dias: o.prazo_dias, observacao: o.observacao,
    imagem_url: o.imagem_url ?? null, marca: o.marca ?? null, modelo: o.modelo ?? null,
  }));

  const { error: eDel } = await c.from("compras_resultados").delete().eq("pesquisa_id", id).eq("user_id", userId);
  if (eDel) return await falhar("Não foi possível salvar os resultados.", 500);
  if (linhas.length > 0) {
    const { error: eIns } = await c.from("compras_resultados").insert(linhas);
    if (eIns) { logError("Pesquisa de compras: salvar", eIns); return await falhar("Não foi possível salvar os resultados.", 500); }
  }
  await guardarHistorico(c, id, userId, agora, linhas);
  const base = resumoIA ?? (linhas.length === 0
    ? "Não encontrei ofertas que atendam ao que você pediu. Tente flexibilizar o preço ou o prazo."
    : `Encontrei ${linhas.length} ${linhas.length === 1 ? "oferta" : "ofertas"} nas lojas consultadas, da melhor para a pior segundo a sua prioridade.`);
  const resumoFinal = [base, ...avisos].join(" ").slice(0, 2000);
  const { data: final, error: eFim } = await c.from("compras_pesquisas")
    .update({ status: "CONCLUIDA", resumo: resumoFinal, erro: null })
    .eq("id", id).eq("user_id", userId).select(COLUNAS_PESQUISA).single();
  if (eFim) return erro(eFim.message, 500);
  return json({ dados: formatarPesquisa(final as unknown as LinhaPesquisa) });
}

/** Guarda o preço de cada oferta desta execução (base do gráfico). Falha aqui só vai para o log: não derruba a pesquisa. */
async function guardarHistorico(
  c: Db, pesquisaId: string, userId: string, coletadoEm: string,
  linhas: { titulo: string; loja: string | null; url_original: string; preco: number | null; frete: number | null }[],
) {
  try {
    const pontos = linhas.filter((l) => l.preco != null).map((l) => ({
      user_id: userId, pesquisa_id: pesquisaId, coletado_em: coletadoEm,
      url_original: l.url_original, titulo: l.titulo, loja: l.loja, preco: l.preco, frete: l.frete,
    }));
    if (pontos.length > 0) {
      const { error } = await c.from("compras_precos_hist").insert(pontos);
      if (error) logError("Pesquisa de compras: histórico", error);
    }
    // Guarda no máximo ~1 ano de histórico por pesquisa.
    const corte = new Date(Date.now() - 400 * 24 * 3600_000).toISOString();
    await c.from("compras_precos_hist").delete().eq("pesquisa_id", pesquisaId).eq("user_id", userId).lt("coletado_em", corte);
  } catch (e) {
    logError("Pesquisa de compras: histórico", e);
  }
}

async function historicoPrecos(c: Db, id: string, userId: string) {
  const naoEncontrado = await verificarExistencia(c, "compras_pesquisas", id, "Pesquisa não encontrada", userId);
  if (naoEncontrado) return naoEncontrado;
  const { data, error } = await c.from("compras_precos_hist")
    .select("coletado_em, url_original, titulo, loja, preco, frete")
    .eq("pesquisa_id", id).eq("user_id", userId)
    .order("coletado_em", { ascending: true }).limit(5000);
  if (error) return erro(error.message, 500);
  return json({ dados: data ?? [] });
}

/** Quais fontes de pesquisa estão disponíveis para este usuário (para a tela explicar o que será consultado). */
async function fontesDisponiveis(c: Db, userId: string) {
  const { data: cfgs } = await c.from("config_afiliados").select("marketplace, identificador, ativo");
  const amazonCfg = (cfgs ?? []).find((x: { marketplace: string }) => x.marketplace === "amazon") as { identificador: string | null; ativo: boolean } | undefined;
  const ia = await lerConfigIAAtiva(c, userId);
  return json({
    dados: {
      mercadolivre: mercadoLivreConfigurado(),
      amazon: amazonConfigurada() && !!amazonCfg?.ativo && !!amazonCfg?.identificador?.trim(),
      ia: ia.ok && PROVEDORES_BUSCA_WEB.has(ia.config.provedor),
    },
  });
}
