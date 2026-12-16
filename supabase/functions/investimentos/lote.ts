// Corte de lotes dos cron jobs: por custo (nº de ativos), nunca dividindo um usuário.
export interface UsuarioLote { userId: string; ativos: number }

/** Usuários a partir de `offset` cuja soma de ativos cabe em `maxAtivos`.
 *  Sempre leva ao menos um, mesmo que sozinho passe do limite. */
export function montarLote(usuarios: UsuarioLote[], offset: number, maxAtivos: number): string[] {
  const lote: string[] = [];
  let soma = 0;
  for (const u of usuarios.slice(offset)) {
    if (lote.length > 0 && soma + u.ativos > maxAtivos) break;
    lote.push(u.userId);
    soma += u.ativos;
  }
  return lote;
}
