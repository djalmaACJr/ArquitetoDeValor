import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { erroHttpIA } from "./ia.ts";

const corpoGemini = (extra: string) => JSON.stringify({ error: { code: 429, status: "RESOURCE_EXHAUSTED", message: `You exceeded your current quota, please check your plan and billing details. ${extra}` } });

Deno.test("Gemini 429 de cota do plano gratuito: explica o faturamento, não 'sem saldo'", () => {
  const e = erroHttpIA("gemini", 429, corpoGemini("Quota exceeded for metric generate_content_free_tier_requests, limit: 20"));
  assertEquals(e.statusResposta, 429);
  assertStringIncludes(e.message, "plano GRATUITO");
  assertStringIncludes(e.message, "Detalhe:");
});

Deno.test("Gemini 429 por minuto: trata como limite temporário, não 'sem saldo'", () => {
  const e = erroHttpIA("gemini", 429, corpoGemini("Quota exceeded for metric GenerateRequestsPerMinute. Please retry in 20s"));
  assertEquals(e.message.includes("sem saldo"), false);
});

Deno.test("sem saldo de verdade (OpenAI) continua 402 e agora traz o detalhe do provedor", () => {
  const e = erroHttpIA("gpt", 429, JSON.stringify({ error: { message: "You exceeded your current quota", code: "insufficient_quota" } }));
  assertEquals(e.statusResposta, 402);
  assertStringIncludes(e.message, "sem saldo");
  assertStringIncludes(e.message, "Detalhe:");
});
