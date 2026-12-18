// src/lib/queryKeys.ts
// Chaves centralizadas do TanStack Query — usadas para cache e invalidação.
//
// Convenção: a query key é um array com:
//   [recurso, userId, ...parâmetros]
//
// Por que userId na chave?
//   Defesa em profundidade contra vazamento entre usuários. Mesmo que o
//   `queryClient.clear()` da troca de sessão tenha uma janela com cache
//   residual, queries do user B nunca enxergam dados gravados sob a chave
//   do user A — as chaves são literalmente distintas.
//   Em 2026-05 o user reportou ver dados de outro usuário no Dashboard
//   logo após rodar E2E; com userId na chave isso fica impossível por
//   construção.
//
// Convém usar `null` como uid antes do login resolver — gates `enabled`
// nos hooks evitam executar o fetch nesse caso.

type Uid = string | null

export const qk = {
  contas:      (uid: Uid) => ['contas', uid]      as const,
  categorias:  (uid: Uid) => ['categorias', uid]  as const,
  filtros:     (uid: Uid) => ['filtros', uid]     as const,

  // Lembretes — chave inclui uid + mês para cache por período
  lembretes: (uid: Uid, f: { mes?: string }) => ['lembretes', uid, f] as const,
  agendaFeed: (uid: Uid) => ['agenda-feed', uid] as const,
  feriadosLocais: (uid: Uid) => ['feriados-locais', uid] as const,
  agendasExternas: (uid: Uid) => ['agendas-externas', uid] as const,
  agendasExternasEventos: (uid: Uid) => ['agendas-externas-eventos', uid] as const,

  // Assistente — lista completa de padrões do usuário
  assistente: (uid: Uid) => ['assistente', uid] as const,

  // Transações de UM mês — chave CANÔNICA compartilhada por Dashboard
  // (fase 1 + histórico) e Lançamentos; filtros são aplicados no cliente
  transacoesMes: (uid: Uid, mes: string) => ['transacoes-mes', uid, mes] as const,

  // Perfil do usuário (nome + email da tabela arqvalor.usuarios — não do JWT,
  // que pode estar desincronizado se um dos dois espelhos foi atualizado
  // diretamente via Studio/SQL)
  usuarioPerfil: (uid: Uid) => ['usuario-perfil', uid] as const,

  // Ano do lançamento mais antigo (limite inferior dos relatórios multi-ano)
  primeiroLancamento: (uid: Uid) => ['primeiro-lancamento', uid] as const,

  // Admin — flag e telas restritas a usuarios.admin = true (RLS garante o
  // isolamento real; ver migration 20260806000002_cron_execucoes.sql)
  usuarioAdmin: (uid: Uid) => ['usuario-admin', uid] as const,
  cronExecucoes: (uid: Uid) => ['cron-execucoes', uid] as const,
  afiliados: (uid: Uid) => ['afiliados', uid] as const,
  enderecosEntrega: (uid: Uid) => ['compras-enderecos', uid] as const,
  comprasPesquisas: (uid: Uid) => ['compras-pesquisas', uid] as const,
  comprasFontes: (uid: Uid) => ['compras-fontes', uid] as const,
  comprasHistorico: (uid: Uid, pesquisaId: string) => ['compras-historico', uid, pesquisaId] as const,
  cronAvisosVistos: (uid: Uid) => ['cron-avisos-vistos', uid] as const,
  agregadosAvisosVistos: (uid: Uid) => ['agregados-avisos-vistos', uid] as const,
  trilhaAuditoria: (uid: Uid, f?: unknown) => ['trilha-auditoria', uid, f ?? null] as const,
  configAuditoria: (uid: Uid) => ['config-auditoria', uid] as const,

  // Importação de fatura de cartão
  faturasImport:        (uid: Uid)               => ['faturas-import', uid] as const,
  faturaImportSessao:   (uid: Uid, id: string)   => ['faturas-import', uid, id] as const,

  // Objetivos financeiros
  objetivos:       (uid: Uid, f?: unknown)   => ['objetivos', uid, f ?? null] as const,
  objetivoDetalhe: (uid: Uid, id: string)    => ['objetivos', uid, id]        as const,
  objetivoTxs:      (uid: Uid, id: string)   => ['objetivo-txs', uid, id]       as const,
  objetivoSaldoTxs: (uid: Uid, id: string)   => ['objetivo-saldo-txs', uid, id] as const,

  // Murais (notas estilo post-it em quadros kanban)
  murais: (uid: Uid)             => ['murais', uid]     as const,
  mural:  (uid: Uid, id: string) => ['murais', uid, id] as const,

  // Notas de um mural filtradas por vínculo (ativo/relatório/objetivo/
  // transação) — exibidas direto na página da "coisa", sem precisar abrir
  // o mural. Prefixo fixo ['murais_notas_vinculadas', uid] permite
  // invalidar todo filtro de um usuário de uma vez (ver useAnexarNotaEmMural).
  notasVinculadas: (uid: Uid, f: { ativo_id?: string; objetivo_id?: string; relatorio_id?: number; transacao_id?: string }) =>
    ['murais_notas_vinculadas', uid, f] as const,

  // Notas rápidas (post-it flutuante, fora de qualquer mural)
  notasRapidas: (uid: Uid) => ['notas_rapidas', uid] as const,

  // Investimentos
  invAtivos:     (uid: Uid, f?: unknown) => ['inv-ativos', uid, f ?? null]     as const,
  invAtivo:      (uid: Uid, id: string)  => ['inv-ativos', uid, id]            as const,
  invPosicoes:   (uid: Uid, f?: unknown) => ['inv-posicoes', uid, f ?? null]   as const,
  invOperacoes:  (uid: Uid, f?: unknown) => ['inv-operacoes', uid, f ?? null]  as const,
  invDividendos: (uid: Uid, f?: unknown) => ['inv-dividendos', uid, f ?? null] as const,
  invTiposDividendo: (uid: Uid)          => ['inv-tipos-dividendo', uid]       as const,
  invAvisosDividendos: (uid: Uid)        => ['inv-avisos-dividendos', uid]     as const,
  invNovidadesProventos: (uid: Uid)      => ['inv-novidades-proventos', uid]   as const,
  invDataComVistos: (uid: Uid)           => ['inv-datacom-vistos', uid]        as const,
  invAnunciosProventos: (uid: Uid)       => ['inv-anuncios-proventos', uid]    as const,
  invAnunciosLista: (uid: Uid)           => ['inv-anuncios-lista', uid]       as const,
  invAnunciosVistos: (uid: Uid)         => ['inv-anuncios-vistos', uid]       as const,
  invAlocacoes:  (uid: Uid)              => ['inv-alocacoes', uid]             as const,
  invQuestionarios: (uid: Uid)           => ['inv-questionarios', uid]         as const,
  invAvaliacoes: (uid: Uid)              => ['inv-avaliacoes', uid]            as const,
  invRelatoriosFii: (uid: Uid, ativoId?: string) => ['inv-relatorios-fii', uid, ativoId ?? null] as const,
  noticias:      (uid: Uid)              => ['noticias', uid]                  as const,
  invPrazos:     (uid: Uid)              => ['inv-prazos', uid]                 as const,
  invAlertasFii: (uid: Uid)              => ['inv-alertas-fii', uid]            as const,
  invRelatoriosFiiNaoVistas: (uid: Uid)  => ['inv-relatorios-fii', uid, 'nao-vistas'] as const,
  invRelatoriosFiiPref: (uid: Uid)       => ['inv-relatorios-fii', uid]        as const,
  invRelatoriosFiiAuto: (uid: Uid)       => ['inv-relatorios-fii-auto', uid]   as const,
  invAssembleiasFii:       (uid: Uid)             => ['inv-assembleias-fii', uid]          as const,
  invAssembleiasFiiNaoVistas: (uid: Uid)          => ['inv-assembleias-fii', uid, 'nao-vistas'] as const,
  invEmailEntrada:         (uid: Uid)             => ['inv-email-entrada', uid]            as const,
  invAvaliacaoAgenda: (uid: Uid)         => ['inv-avaliacao-agenda', uid]      as const,
  invIndicadores: (uid: Uid, desde?: string) => ['inv-indicadores', uid, desde ?? null] as const,
  invPerfil:     (uid: Uid)              => ['inv-perfil', uid]                as const,
  invNotaCorte:  (uid: Uid)              => ['inv-nota-corte', uid]            as const,
  invPesos:      (uid: Uid)              => ['inv-pesos', uid]                 as const,
  invHistorico:  (uid: Uid, f?: unknown) => ['inv-historico', uid, f ?? null]  as const,
  invDashboard:  (uid: Uid, contaId?: string | null) => ['inv-dashboard', uid, contaId ?? null] as const,
  invRanking:    (uid: Uid, contaId?: string | null) => ['inv-ranking', uid, contaId ?? null]   as const,
  // Página "Destaques" — mesmo endpoint do ranking, mas com o filtro de
  // período; chave própria (não usa invRanking) pra não colidir de cache
  // com o card do Painel, que sempre busca sem período (TUDO implícito).
  invDestaques:  (uid: Uid, contaId?: string | null, periodo?: string) =>
    ['inv-ranking', uid, contaId ?? null, 'destaques', periodo ?? 'TUDO'] as const,
  // Prefixo 'inv-dashboard' de propósito: cai automaticamente em toda
  // invalidação existente de invDashboardPref(uid) espalhada pelos hooks de
  // investimentos, sem precisar tocar em cada um deles.
  invTotaisPorConta: (uid: Uid) => ['inv-dashboard', uid, 'por-conta'] as const,

  // Prefixos para INVALIDAÇÃO — chave de 2 elementos que casa (por prefixo)
  // todas as variações de parâmetro da mesma família, sem repetir strings
  // cruas nos hooks. (As famílias sem parâmetro acima já servem de prefixo.)
  invAtivosPref:     (uid: Uid) => ['inv-ativos', uid]     as const,
  invPosicoesPref:   (uid: Uid) => ['inv-posicoes', uid]   as const,
  invOperacoesPref:  (uid: Uid) => ['inv-operacoes', uid]  as const,
  invDividendosPref: (uid: Uid) => ['inv-dividendos', uid] as const,
  invHistoricoPref:  (uid: Uid) => ['inv-historico', uid]  as const,
  invDashboardPref:  (uid: Uid) => ['inv-dashboard', uid]  as const,
  invRankingPref:    (uid: Uid) => ['inv-ranking', uid]    as const,
  transacoesMesPref: (uid: Uid) => ['transacoes-mes', uid] as const,
}
