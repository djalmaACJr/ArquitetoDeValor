// Validação do endereço de uma agenda externa (ICS). O servidor busca esse
// endereço por conta do usuário — então só aceitamos https para a internet
// pública (nada de localhost, IP direto, rede interna): evita SSRF.

/** webcal:// (como o Google/Outlook entregam) vira https://. */
export function normalizarUrl(bruta: string): string {
  const u = bruta.trim();
  return /^webcals?:\/\//i.test(u) ? u.replace(/^webcals?:\/\//i, "https://") : u;
}

function ipv4Privado(ip: string): boolean {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = p;
  return a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
    (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
}

export function ipPrivado(ip: string): boolean {
  if (ip.includes(":")) {
    const v = ip.toLowerCase();
    if (v === "::" || v === "::1") return true;
    if (v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") ||
        v.startsWith("fea") || v.startsWith("feb") || v.startsWith("ff")) return true;
    const m = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return m ? ipv4Privado(m[1]) : false;
  }
  return ipv4Privado(ip);
}

/** Mensagem de erro se a URL não pode ser buscada; null se está ok (checagem sintática). */
export function validarUrlExterna(url: string): string | null {
  if (url.length > 2000) return "endereço muito longo";
  let u: URL;
  try { u = new URL(url); } catch { return "endereço inválido"; }
  if (u.protocol !== "https:") return "o endereço precisa começar com https:// (ou webcal://)";
  if (u.username || u.password) return "endereço com usuário/senha não é aceito";
  if (u.port && u.port !== "443") return "porta não permitida";
  const h = u.hostname.toLowerCase();
  if (!h.includes(".") || h.startsWith("[") || /^[\d.]+$/.test(h)) return "use o endereço com nome de domínio, não IP";
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".localhost")) {
    return "endereço não permitido";
  }
  return null;
}
