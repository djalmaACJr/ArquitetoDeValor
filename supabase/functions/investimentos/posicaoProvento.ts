// Lib pura (sem Deno/Supabase) — testável no Jest.

// O provento só é do usuário se ele já tinha a posição na Data COM. Ativo
// migrado/renomeado (RBRR11 → PCIP11, via transferencias-ativo) ganha posição
// nova com histórico de proventos da B3 anterior à migração — sem este corte o
// cron multiplicava o rate antigo pela quantidade ATUAL e lançava como "pago"
// um provento que o usuário já recebeu (ou nem tinha direito) no ativo antigo.
// Usa a Data COM; sem ela, cai na data de pagamento (nunca pode ser anterior
// ao início da posição). Sem início conhecido (sem operações) não filtra.
export function eventoAnteriorAPosicao(
  dataCom: string | null | undefined, payDate: string, inicioPosicao: string | null,
): boolean {
  if (!inicioPosicao) return false;
  const ref = (dataCom ?? "").slice(0, 10) || payDate.slice(0, 10);
  return ref < inicioPosicao;
}
