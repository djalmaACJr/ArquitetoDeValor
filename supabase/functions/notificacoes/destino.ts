// O endpoint vem do navegador e o servidor faz POST nele: só serviços de push
// conhecidos, para não virar um proxy de requisições (SSRF).
const HOSTS = [
  /^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/,
  /\.notify\.windows\.com$/, /^web\.push\.apple\.com$/,
]

export function endpointValido(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== "string" || endpoint.length > 1000) return false
  try {
    const u = new URL(endpoint)
    return u.protocol === "https:" && !u.port && !u.username && HOSTS.some((h) => h.test(u.hostname))
  } catch {
    return false
  }
}
