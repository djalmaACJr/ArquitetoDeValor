// Validação do modelo de link de afiliado (função pura, testada em modelo.test.ts).
// O modelo usa {url} (endereço do produto), {url_codificada} (o mesmo, codificado
// para ir dentro de um parâmetro) e {id} (identificador do afiliado). Depois de
// trocar os marcadores por valores de exemplo, o resultado precisa ser um endereço
// https — nada de javascript:, data: ou http.

export const MARKETPLACES = [
  "mercadolivre", "amazon", "shopee", "magalu", "aliexpress", "americanas", "casasbahia", "kabum",
] as const;

export const LIMITE_IDENTIFICADOR = 200;
export const LIMITE_MODELO = 1000;

const MARCADORES = /\{(url|url_codificada|id)\}/g;

/** Mensagem de erro se o modelo é inválido; null se está ok. */
export function validarModeloLink(modelo: string): string | null {
  if (modelo.length > LIMITE_MODELO) return `modelo_link deve ter no máximo ${LIMITE_MODELO} caracteres`;
  const desconhecido = modelo.replace(MARCADORES, "").match(/[{}]/);
  if (desconhecido) return "modelo_link só aceita os marcadores {url}, {url_codificada} e {id}";
  const exemplo = modelo.replace(MARCADORES, (_m, nome: string) =>
    nome === "url" ? "https://www.exemplo.com.br/produto/123"
    : nome === "url_codificada" ? encodeURIComponent("https://www.exemplo.com.br/produto/123")
    : "meu-id");
  let u: URL;
  try { u = new URL(exemplo); } catch { return "modelo_link não gera um endereço válido"; }
  if (u.protocol !== "https:") return "modelo_link precisa gerar um endereço https://";
  if (u.username || u.password) return "modelo_link não pode ter usuário/senha";
  return null;
}
