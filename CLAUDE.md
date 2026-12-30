# 🧠 Contexto para Assistente (Claude / VSCode)

> Use este arquivo como contexto principal. Para detalhes de arquitetura veja [`ARCHITECTURE.md`](./ARCHITECTURE.md). Para regras de negócio veja [`BUSINESS_RULES.md`](./BUSINESS_RULES.md).

---

## 📥 Carregamento de contexto

- **`CLAUDE.md`** é o contexto base padrão e é suficiente para a maioria das tarefas (UI, hooks, refactors localizados, bugs pontuais, testes, CI).
- **`BUSINESS_RULES.md`** deve ser lido **sob demanda** quando a tarefa envolver: recorrência de transações, antecipação de parcelas, par débito+crédito de transferências, escopo de edição (`SOMENTE_ESTE` / `ESTE_E_SEGUINTES` / `TODOS`), categorias protegidas, cálculo de saldo, **Investimentos** (posições/operações, dividendos/DY/YoC, renda fixa/tesouro, cripto, avaliações por IA), **Objetivos** (Patrimônio/Renda Recorrente/Projeto/Evolução Anual — internamente `SONHO`/`OBJETIVO`/`PROJETO`/`CRESCIMENTO`), **Importação de fatura** ou **Usuários agregados** (compartilhamento de dados — módulos/permissões, escopo de conta, `criado_por`).
- **`ARCHITECTURE.md`** deve ser lido **sob demanda** quando a tarefa envolver: criar novo módulo/endpoint, mexer em RLS/migrations, alterar contrato da API, integrações entre camadas, **cron jobs** (`pg_cron`/`pg_net`), o schema das tabelas de Investimentos/Objetivos/Faturas, ou o mecanismo de contexto (`X-Contexto-User-Id` / `resolverContexto()`) dos **Usuários agregados**.
- Quando precisar ler um desses arquivos extras, avise antes de agir.

---


## 📌 Sobre o projeto

**Arquiteto de Valor** é uma aplicação web de gestão financeira pessoal.

Permite:

- Controle de contas (corrente, remuneração, cartão, investimento, carteira)
- Lançamento de receitas e despesas com recorrência
- Transferências entre contas (par débito + crédito)
- Organização hierárquica por categorias
- Dashboard, relatórios, importação/exportação Excel
- Lembretes/alertas vinculáveis a lançamentos futuros
- Filtros salvos por página (Dashboard, Extrato, Relatórios)
- Assistente de lançamentos (sugestão automática por descrição)
- **Objetivos** (Patrimônio/Renda Recorrente/Projeto/Evolução Anual) — metas financeiras com progresso calculado por trigger
- **Investimentos** — carteira (ações, FIIs, renda fixa, tesouro direto, cripto, stocks/ETFs), dividendos/proventos com DY/YoC, avaliação de ativos por mentores de IA, snapshot mensal de patrimônio
- **Importação de fatura de cartão** (PDF Nubank/C6/Inter/Itaú/MercadoPago/genérico) com matching automático e revisão assistida
- Cartões virtuais (sub-identificadores de um cartão físico, só organizacionais)
- Análises client-side sobre o extrato: Gastos Recorrentes (detecção de recorrência), Comparativo Períodos, Projeção de Economia
- Previsão de caixa, Previsto x Realizado e apoio ao Imposto de Renda (investimentos)
- Notificações (Web Push no navegador, locais no Android) e lançamento por voz (Android)
- **Usuários agregados** ("conta conjunta") — um dono convida outro usuário a ver/editar seus dados de Extrato/Objetivos/Investimentos, com permissão de leitura ou leitura+escrita por módulo e escopo por conta; um **seletor de espaço** na Sidebar troca entre "Meus dados" e "Conta de \<dono\>" sem nunca misturar os dois
- **App Android** (Capacitor, mesmo código React) — login por digital (biometria), auto-logout mais curto e atualização OTA do bundle sem passar pela Play Store

---

## 🏗️ Stack

### Frontend (`FrontEnd/`)

- React **19** + Vite **8** (Rolldown) + TypeScript **6**
- Tailwind CSS 3
- React Router 7
- Radix UI (Select)
- Chart.js 4 + react-chartjs-2
- Lucide React (ícones)
- **`@tanstack/react-query`** — cache + dedup + invalidação para `useContas`, `useCategorias`, `useLancamentos`, `useDashboard`, `useFiltrosSalvos`

### App Android (`FrontEnd/android/`)

- **Capacitor 8** empacota o MESMO build web numa WebView — não é código nativo separado, é `npm run build` + `npx cap sync android`
- Plugins: `@capacitor/app` (ciclo de vida pause/resume), `@capacitor/local-notifications` (avisos), `@capgo/capacitor-speech-recognition` (voz), `@capacitor/keyboard` (redimensiona a WebView junto com o teclado — ver "⌨️ Teclado no Android"), `@capgo/capacitor-native-biometric` (login por digital), `@capgo/capacitor-updater` (atualização OTA do bundle, self-hosted)
- Detecção de plataforma no código React via `Capacitor.isNativePlatform()` (várias telas se comportam diferente: `AppLayout`, `Calculadora`, `DrawerLancamento`, `useAutoLogout`, `LoginPage`, `PerfilPage`, `DashboardPage`, `LancamentosPage`, `lib/supabase.ts`)
- Detalhe completo (biometria, sessão, OTA) na seção "🔐 Sessão + biometria (Android)" mais abaixo

### Backend (Supabase)

- PostgreSQL — schema próprio **`arqvalor`** (não `public`)
- Edge Functions em **Deno + TypeScript** (`supabase/functions/`)
- Supabase Auth (JWT) + RLS por `user_id = auth.uid()`
- Trigger `auth.users → arqvalor.usuarios` cria contas, categorias e lançamentos de exemplo automaticamente (datas relativas a `CURRENT_DATE`, descrições sufixadas "(exemplo)")

### Testes

- **API**: Jest + ts-jest (raiz `tests/`)
- **E2E**: Playwright + Firefox (`FrontEnd/e2e/`)
- **CI**: GitHub Actions (`.github/workflows/`)

---

## 📁 Estrutura relevante

### Frontend — `FrontEnd/src/`

| Pasta | Conteúdo |
|---|---|
| `pages/` | **Financeiro básico**: `DashboardPage`, `LancamentosPage`, `ContasPage`, `CategoriasPage`, `RelatoriosPage`, `ImportExportPage`, `PerfilPage` (inclui seção "Login por digital", só Android, e "Acessibilidade · Tamanho da fonte"), `LoginPage` (oferece ativar biometria após login manual + botão "Entrar com digital", só Android), `CadastroPage`, `RedefinirSenhaPage`, `ApresentacaoMascotes` (onboarding 1º acesso), `SobrePage`. **Análises client-side**: `AssinaturasPage` (detecção de recorrência), `ComparativoMensalPage`, `ProjecaoEconomiaPage`, `ProgressaoAnualPage` (mesmo intervalo de meses em vários anos: nominal, % da receita ou corrigido pelo IPCA). `PrevisaoCaixaPage` (`/previsao`: saldo futuro de 1 a 12 meses, contas agrupadas por tipo; `lib/previsaoCaixa`), `PrevistoRealizadoPage` (`/previsto-realizado`: projetado × pago por categoria/lançamento, exporta Excel; `lib/previstoRealizado`, `lib/previstoRealizadoExcel`; a ordem dos itens do menu Relatórios é do usuário, `hooks/useOrdemMenu`). `ImpostoRendaPage` (`/investimentos/imposto-renda`: apuração mensal, DARF, bens e proventos; `lib/relatorioIR`, apoio, não é apuração oficial). **Pública**: `LandingPage` (raiz `/` só para visitante não autenticado; seções por módulo — Financeiro, Objetivos, Investimentos, Agenda, Murais, Planejamento — com mockups em CSS/SVG, não prints reais; **módulo ou recurso novo exige atualizar a landing junto com o Sobre**, é manual). **Objetivos**: `ObjetivosPage`, `ObjetivoDetalhe`. **Agenda** (`/agenda`, módulo próprio do menu, entre Portfólio e Murais; 100% pessoal, some no espaço de agregado): `AgendaPage` — calendário estilo Google/Outlook (Dia/Semana/Mês/Ano) sobre `lembretes`, que ganharam `hora_inicio`/`hora_fim` (NULL = dia inteiro), `cor` e `local` (migrations `20261217000001`/`02`); vários dias (`data_fim`), repetição (`repete`/`repete_ate`, expandida no cliente por `lib/agendaOcorrencias` — editar/excluir/arrastar vale para a série toda), arrastar para mudar horário/dia/duração; botão "Google / Outlook" (`ModalSincronizarAgenda`: assina o link ICS e importa .ics via `lib/ics`; `hooks/useAgendaFeed`); camada de feriados nacionais (`lib/feriados`, calculados pela Páscoa, sem banco; interruptor em `localStorage`), previsão do tempo de 16 dias (Open-Meteo direto do navegador, só lat/lon da cidade escolhida, que fica em `localStorage`; `lib/previsaoTempo` pura — códigos WMO, títulos, SVG de fundo do dia — e `lib/previsaoTempoRede`; botão "Previsão do tempo" + `ModalPrevisaoTempo`, sem banco nem backup) e eventos B3, só leitura; ← → mudam de período conforme a visão; criação/edição pelo `ModalLembrete` com `agenda`. **Murais** (`/murais`, `/murais/agenda`, `/murais/:id`; item próprio no menu, 100% pessoal — sem usuários agregados): `MuraisPage` (lista de murais — cada card é um mini-quadro com as colunas/notas do mural —, com o card "Agenda" (primeiro por padrão) — os cards são arrastáveis e a ordem fica em `usuarios.ordem_quadros` (chave `murais`, `useOrdemReordenavel`); no espaço de um agregado as 3 rotas mostram "Murais são só seus" via `SomenteMeusDados` em `App.tsx`, e o menu Murais some da Sidebar), `MuralDetalhePage` (board: colunas + notas estilo post-it arrastáveis via `@dnd-kit`, componentes em `components/murais/`), `MuralAgendaPage` (`/murais/agenda` — mural automático, sem linha própria em `murais`/`murais_notas`: lê `lembretes` direto via `useLembretes` e desenha 4 colunas fixas — Atrasados/Hoje/Próximos/Concluídos — no mesmo visual de post-it; editar/concluir/excluir ali edita o lembrete de verdade, igual ao calendário do Dashboard). **Investimentos**: `InvestimentosPage` (painel), `AtivosInvestimentosPage`, `AvaliacoesInvestimentosPage` (mentores IA), `ConfiguracoesInvestimentosPage`, `DetalheInvestimentoPage` (o filtro "Período de análise" fica no cabeçalho fixo e vale para gráficos e `PosicaoNosDestaques`, não para Operações recentes nem Últimos dividendos; lista `PERIODOS_ANALISE` em `lib/destaquesRanking`), `DividendosPage`, `DestaquesInvestimentosPage` (rankings, posições com lucro, oportunidades de compra), `ExtratoInvestimentosPage` (operações + proventos numa lista só), `ConselhoInvestimentosPage` (vários mentores de IA respondem e a config ativa sintetiza), `RelatoriosFiiPage` (`/investimentos/relatorios`: abas Relatórios, Assembleias e E-mails; FIIs, ações e stocks/REITs), `QuestionariosInvestimentosPage`. **Fatura**: `ImportarFaturaPage`. **Notícias** (`/noticias`, item próprio no menu; usa a permissão INVESTIMENTOS): `NoticiasPage` + `useNoticias`; resumo/interpretação/conversa opcional com o mentor (voz do mascote ativo, `_shared/mascotes.ts`) em `components/ui/PainelNoticiasIA` (`investimentos/noticiasIA.ts`). **Calculadoras** (menu lateral Ferramentas → Calculadoras, rotas `/calculadoras/*`, FORA do módulo de Investimentos; links antigos `/investimentos/calculadoras/*` redirecionam; abas em `components/ui/CalculadorasAbas`, ícones em `lib/iconesCalculadoras`): `SimuladorRendaFixaPage` (renda fixa), `AtualizacaoMonetariaPage` (IPCA), `ParceladoVistaPage` (à vista × parcelado com custo de oportunidade), `AluguelCompraPage` (alugar × comprar, financiamento Price/SAC), `CalculadoraFinanceiraPage` (PV/PMT/FV/n/i), `AntecipacaoParcelasPage` (economia ao antecipar parcelas), `Hp12cPage` (simulador HP-12C com exemplos editáveis). Todas são cálculo client-side puro em `lib/` (`comparadorDecisao`, `calculadoraFinanceira`, `antecipacaoParcelas`, `hp12c`, `atualizacaoMonetaria`, `simuladorRendaFixa`) — nada é salvo nem enviado. **Compartilhamento (usuários agregados)**: `CompartilhamentoPage` (`/compartilhamento` — convidar/revogar, editar permissões por módulo e contas liberadas, aceitar/recusar convites recebidos), `AceitarConvitePage` (`/aceitar-convite?token=` — exige login preservando o token). **Admin** (só `usuarios.admin = true`, RLS): `AdminCronsPage` (`/admin/crons` — histórico de execução dos cron jobs, com filtros por job (botões derivados dos dados) e por status, e "Limpar logs antigos": nunca apaga menos de 30 dias, regra imposta pela RPC `fn_limpar_cron_execucoes`), `AdminAuditoriaPage` (`/admin/auditoria` — trilha de auditoria do sistema: quem mudou o quê, quando), `AdminAfiliadosPage` (`/admin/afiliados` — links de afiliados por marketplace do futuro **assistente de compras**: passo a passo de cadastro nos programas (Mercado Livre, Amazon, Shopee, Magalu, AliExpress, Americanas/Casas Bahia/KaBuM via rede) e campos de identificador, **peso** (1–10, padrão 5: preferência da loja quando as ofertas são parecidas) + modelo de link com `{url}`/`{url_codificada}`/`{id}`; catálogo e `montarLinkAfiliado` puros em `lib/marketplacesAfiliados`, hook `useAfiliados`). |
| `components/layout/` | `AppLayout`, `Sidebar` (o grupo Relatórios é `sempreAberto`, sem botão de expandir; inclui `SeletorEspaco`, ver `components/ui/`; desde a v12.0 o menu se divide em módulos Orçamento/Portfólio/Ferramentas/Murais, com ordem Orçamento/Portfólio/Agenda/Murais/Compras (`/compras`, `AssistenteComprasPage` — **assistente de compras do usuário final**: cadastra endereços de entrega (`components/compras/EnderecosEntrega`, até 10, um principal), responde a uma entrevista (`EntrevistaCompra`: produto, detalhes, faixa de preço, novo/usado, prioridade preço/prazo/equilíbrio, prazo máximo, endereço, lojas) e a IA ATIVA dele (Claude/GPT/Gemini, busca na web nativa de `_shared/ia.ts`, gasta a chave dele) pesquisa na internet; ofertas de marketplaces configurados em `/admin/afiliados` ganham o link de afiliado (`ListaPesquisas`, "link de parceiro"); hooks `useCompras`; 100% pessoal, some no espaço de agregado) e, por último e separado por uma linha, Ferramentas; 4 estilos escolhidos no Perfil — `trilha`/`abas`/`secoes`/`antigo`, preferência local ao aparelho em `lib/sidebarEstilo.ts` + `hooks/useSidebarEstilo`). **Murais** (`components/murais/`): `ColunaKanban`, `NotaCard`, `DrawerMural`, `DrawerColuna`, `CalculadoraFlutuante` (calculadora flutuante do board, também embutida em `NotasRapidasFlutuante`; só abre com uma seleção que pareça conta); estilo do mini-quadro dos cards em `lib/muralEstilo.ts`. Tabelas na nota do mural (botão "Inserir tabela"): ficam no próprio `texto` como linhas `\| a \| b \|` (`lib/tabelaNota`, sem mudança no banco); `TextoNota` desenha e soma a coluna na calculadora (arrastar pelos valores ou clicar no título), `EditorNota` edita célula a célula. O botão "Σ total" cria a linha de total: células `=soma`, calculadas na exibição. Largura de coluna: arrastar a borda na 1ª linha (`ColunasTabela`), salva numa linha `\\| ~120 \\| ~60 \\|` antes da tabela. Largura de cada coluna do mural é livre (arrastar a borda direita; duplo clique volta a 280px; notas que couberem ficam lado a lado), preferência `mural-largura-colunas` em `ordem_quadros`. Busca de texto nas notas (`CampoBusca`, `notaContem`, sem acento, no cliente): em `MuraisPage` procura em todos os murais e nas notas soltas (`ResultadosBusca`); no quadro filtra só aquele mural |
| `components/ui/` | **Financeiro básico**: `DrawerLancamento`, `Calculadora`, `BotaoNovoLancamento`, `BotaoOcultar`, `FiltrosLancamentos`, `FiltrosSalvosBtn`, `IconeConta`, `MonthPicker`, `MultiSelect`, `AppVersion` (botão da versão = abre tutorial da página), `CardNotificacoes` (Perfil), `AgendadorNotificacoes` (Android: reagenda os avisos locais), `BotaoVoz` (Android: microfone arrastável, `hooks/useBotaoArrastavel` + `lib/comandoVoz`), `NotasRapidasFlutuante` (post-it soltos fora do módulo Murais, sincronizados no banco — painel **controlado**, sem botão próprio: quem o abre decide onde ancorar, `hooks/useNotasRapidas` + `hooks/usePainelFlutuante`; aberto pela opção "Nota" do menu "Novo lançamento" no Dashboard e pelos botões "Nova nota" (`modo='nova'`) / "Notas soltas" (`modo='lista'`) do menu Murais da Sidebar (`AcoesNotasMurais`); painel arrastável pelo cabeçalho, notas com altura redimensionável (coluna `altura`) e `CalculadoraFlutuante` embutida no cabeçalho (`embutido`), cujo "Enviar para a nota" escreve na nota ativa e fecha a calculadora; nunca no espaço de um agregado), `ModalLembrete`, `CalendarioDashboard`, `CampoSenha` (input de senha com olho, usado em Login/Cadastro/Redefinir), `ContagemLogout` (pílula de contagem regressiva de auto-logout na Sidebar), `ModalNovaCategoriaRapida` + `FormCamposCategoria`/`formCategoriaShared` (form de categoria reutilizável). **Mascotes/IA**: `Mascote`, `MascoteDica`, `MascoteTutorial`, `ChatMascote`, `TutorialTour`, `LoadingMascote`. **Objetivos**: `CardObjetivo`, `DrawerObjetivo`, `FiltrosObjetivos`. **Investimentos**: `DrawerAtivo` (form de ativo + 1ª posição), `DrawerMovimentacoes` (operações de compra/venda/aporte/resgate de um ativo), `InvestimentosNav` (nav sticky entre as páginas do módulo), `NovidadesProventos` (card de novidades do cron de dividendos), `QuadroCorrelacao`, `QuadroSobreposicao`, `QuadroTipoAtivos`, `ResumoPorInstituicao`, `EstimativaIRVenda` (IR na simulação de venda; regras em `lib/irRendaVariavel.ts`), `EstimativaResgateRF` (IOF/IR no resgate de renda fixa/tesouro; `lib/irRendaFixa.ts`), `BotaoNotaMural` (botão + popover que anexa uma nota a um mural "de destino" — encontrado ou criado na hora pelo nome, ver `hooks/useMurais.ts#useAnexarNotaEmMural` — vinculada a um ativo e/ou relatório em `DetalheInvestimentoPage`/`CartaoAnaliseRelatorio` (mural "B3") ou a um objetivo em `ObjetivoDetalhe` (mural "Objetivos")), `NotasVinculadas` (lista, direto na página do ativo/objetivo, as notas já anexadas por `BotaoNotaMural` — lê `GET /murais/notas?ativo_id=|objetivo_id=` via `hooks/useMurais.ts#useNotasVinculadas`, com edição/exclusão inline; some sozinho quando não há nenhuma nota ainda). **Compartilhamento (usuários agregados)**: `SeletorEspaco` (dropdown na Sidebar, só aparece com ≥1 vínculo ACEITO — monta em `Sidebar.tsx`), `AvisoRevogacaoAgregado` (aviso de login quando um dono revogou acesso, montado em `AppLayout`), `AvisoConviteRecebido` (login do convidado: convite pendente com Aceitar/Recusar), `AvisoAgregadoAceitou` e `AvisoAgregadoSaiu` (avisos de login do **dono**: convite aceito / agregado saiu por conta própria), `GuardaModuloAgregado` (envolve o `<Outlet/>`: faixa "contas não compartilhadas" no espaço do dono + aviso "Acesso não liberado" ao abrir direto a URL de um módulo não liberado). `shared` |
| `lib/` (notas e murais) | `notasPainel.ts` (store do painel único de notas soltas, montado em `AppLayout`: `abrirNotas`/`fecharNotas`), `precoMedio.ts` (preço médio do ativo após cada operação, colunas "Qtde após" e "PM após" do detalhe), `notaAtiva.ts` (nota em edição que recebe o resultado da calculadora), `expressaoNota.ts` (seleção de texto → conta, números em formato BR), `arrastarPonteiro.ts` (arraste por ponteiro dos painéis flutuantes). `components/murais/AgendaColuna.tsx`: coluna e post-it do mural Agenda. Na página do ativo, as notas vinculadas são um quadro arrastável (`notas`), criado só quando há nota; `useOrdemReordenavel` aceita `noInicio` para chaves que entram no começo |
| `hooks/` | **Financeiro básico**: `useAuth`, `useCategorias`, `useContas`, `useDashboard`, `useLancamentos`, `useFiltrosSalvos`, `useLembretes`, `useAssistente`, `useOcultarValores`, `useTheme`, `useMascotePreferido` (apelido, tema, primeiro acesso), `useIAPreferencia`, `useChatMascote`, `useUsuarioPerfil` (nome/email/data_nascimento de `usuarios`, não do JWT), `useTutoriaisVistos`, `useFechamentoPeriodo`, `useMediaDespesasMensais` (base da "Reserva" do Dashboard), `usePrimeiroLancamento`, `useAtalhoVoltarNivel` (Backspace em drill-down), `useOrdemReordenavel`/`usePreferenciasOrdemQuadros` (ordem dos quadros), `useSaldoBaseMes` (saldo por conta até fim do mês anterior, RPC `fn_saldos_contas_ate_data`, contexto-aware — ver Usuários agregados), `useOperacaoLonga` (suspende auto-logout durante backup/restore/import longos). **Objetivos**: `useObjetivos`. **Murais**: `useMurais` (CRUD de murais) + `useMuralDetalhe` (mural aberto: colunas/notas, drag-and-drop via `@dnd-kit` com mutação otimista pras RPCs `fn_mover_nota`/`fn_reordenar_colunas`) — módulo 100% pessoal, sem `resolverContexto`/agregados. **Notas rápidas**: `useNotasRapidas` (CRUD de post-it soltos, lista plana sem hierarquia — módulo 100% pessoal, igual a Murais) e `usePainelFlutuante` (posicionamento botão+painel compartilhado entre `CalculadoraFlutuante` e `NotasRapidasFlutuante`). **Investimentos**: `useInvestimentosAtivos`, `useInvestimentosDashboard` (+ `useInvestimentosRanking`, `useInvestimentosAlocacao`), `useInvestimentosHistorico`, `useInvestimentosOperacoes`, `useInvestimentosPosicoes`, `useInvAvaliacaoAgenda`, `useInvAvaliacoes`, `useInvPerfil`, `useInvPesos`, `useInvNotaCorte` (nota de corte do “Comprar?”), `useInvQuestionarios`, `useDividendos`, `useCotacoesTesouro`, `useIndicesEconomicos`, `usePtax`, `useAvisosDividendos`, `useNovidadesProventos`, `useResumoAposentadoria`, `useTiposDividendo`, `useRelatoriosFii`/`useAssembleiasFii`/`useEmailEntrada` (sempre do próprio usuário; as análises gastam a chave de IA dele), `useAlertasFii`, `usePrazosAcao` (prazos que exigem ação; aviso em `AvisoPrazoAcao`), `useAnunciosProventos`, `useAvisosDataCom`, `useChatMentorAtivos`, `useTransferenciaAtivo` (migra posição carregando o custo), `useInvIndicadores`, `useSimuladorRendaFixa`. **Fatura**: `useFaturasImport`. **Compartilhamento (usuários agregados)**: `useAgregados` (CRUD de vínculos como dono: convidar/reenviar/revogar/permissões/contas; exporta também `useConvitesRecebidos` (inclui `sair`), `useAvisosRevogacaoAgregado`, `useAvisosAgregadoAceitou` e `useAvisosAgregadoSaiu`), `useModulosLiberados` (módulos que o dono liberou no espaço ativo, com permissões atuais do vínculo — alimenta o menu da Sidebar e o `GuardaModuloAgregado`), `useEspacoAtivo` (ponte React pro store `lib/espacoAtivo.ts`; exporta `useContextoUserId()` — substituto de `session?.user?.id` em hooks que devem respeitar o seletor de espaço —, `useEmEspacoDeAgregado()` e `usePermissaoModulo(modulo)`). **Admin**: `useAdmin` (lê `usuarios.admin` direto — mesma exceção de acesso da tabela `usuarios`), `useCronExecucoes` (histórico dos cron jobs, via Edge Function), `useTrilhaAuditoria` (trilha de auditoria do sistema, via Edge Function `auditoria`), `useAvisosCron` (falhas de cron não vistas — inclusive falhas que nem chegaram a invocar a Edge Function, ver `AvisosCronAdmin.tsx` em `components/ui/`, montado em `AppLayout`). |
| `context/` | `AuthContext`, `PageStateContext` (persiste filtros entre páginas), `ContextoIAContext` (split SetterCtx + ValueCtx — páginas registram o que estão exibindo para o ChatMascote enviar à IA) |
| `lib/` | `api.ts` (HTTP — anexa o header `X-Contexto-User-Id` automaticamente quando há um espaço de agregado ativo), `supabase.ts` (Auth — storage da sessão varia por plataforma, ver seção Sessão + biometria), `utils.ts`, `constants.ts` (enums), `queryKeys.ts` (chaves do React Query — toda chave de domínio afetada por agregados incorpora o uid de contexto), `logger.ts` (log condicional dev-only), `operacaoLonga.ts` (store de operação longa), `precoTeto.ts` (Preço Teto/Bazin: `inv_ativos.acao_dpa_medio` ÷ 6%; o backend `investimentos/bazin.ts` calcula a média de 5 anos via Yahoo), `questionarioAtivos.ts` (questionário padrão por tipo de ativo, cálculo de nota, fatia ideal por ativo e recomendação “Comprar?”), `perfilInvestidor.ts` (suitability → perfil investidor), `biometria.ts` (login por digital — só Android nativo, wrapper de `@capgo/capacitor-native-biometric`), `espacoAtivo.ts` (store fora do React do espaço ativo — "Meus dados" ou `{dono_id, permissoes}` de um vínculo; persistido em `localStorage` namespaced por uid, lido por `lib/api.ts` fora da árvore React), `tamanhoFonte.ts` (acessibilidade: escala só do texto via `--fonte-escala` no `<html>` (plugin PostCSS em `postcss.config.js` reescreve todo `font-size` px/rem; `font-size` inline em React usa `fonte(px)`; NÃO usar `zoom` — quebra vh/vw, painéis `fixed` e portais), valor separado por uso — PC/celular/app Android — só neste aparelho, chaves `arqvalor:fonte-pc|celular|app`; hook `hooks/useTamanhoFonte`, aplicado em `main.tsx`), `tecladoMobile.ts` (celular: leva o campo focado pra área visível acima do teclado — ver "⌨️ Teclado no Android") |
| `types/index.ts` | Tipos compartilhados (`Conta`, `Transacao`, `Transferencia`, `Categoria`, `Objetivo`, `CartaoVirtual`, …) — re-exporta enums de `lib/constants.ts` |

### Backend — `supabase/`

| Pasta | Conteúdo |
|---|---|
| `functions/_shared/` | `utils.ts` (CORS, JSON helpers, `db()`, `autenticar()`, `extrairId()`, validações), `logger.ts`, `mascotes.ts` (personas dos mascotes, usadas por `chat_mascote` e pelas notícias), `variacaoDiaria.ts` (fechamentos diários dos ativos cotados via Yahoo, injetados como contexto nas IAs — Conselho/`chat_mascote` quando a pergunta fala de queda/alta, e avaliação dos mentores; filtra sempre por `user_id`), `frequencia.ts` (`detectarFrequencia`, `calcularDataParcela` e `diaAncora`: frequência e datas das parcelas; pura) |
| `functions/contas/` | CRUD de contas |
| `functions/categorias/` | CRUD de categorias hierárquicas |
| `functions/transacoes/` | CRUD + recorrência + `POST /:id/antecipar` |
| `functions/transferencias/` | Par débito + crédito atômico |
| `functions/assistente/` | GET busca sugestões via ILIKE; POST upsert por descrição; DELETE remove padrão |
| `functions/lembretes/` | CRUD de lembretes com filtro por mês e cascade por `lancamento_id` |
| `functions/filtros/` | CRUD de filtros nomeados por página (Dashboard, Extrato, Relatórios) |
| `functions/objetivos/` | CRUD de `objetivos` (tipos SONHO/OBJETIVO/PROJETO/CRESCIMENTO) + `POST /sincronizar-progresso` (RPC de recálculo em massa) |
| `functions/murais/` | CRUD de murais/colunas/notas (notas estilo post-it em quadros kanban) + `PUT /murais/notas/:id/mover` (RPC `fn_mover_nota`; `ordem` = posição/índice no destino, e origem/destino são renumerados sem buracos desde `20261212000009`) e `PUT /murais/:id/colunas/ordem` (RPC `fn_reordenar_colunas`) para drag-and-drop atômico. Módulo 100% pessoal — nenhuma rota chama `resolverContexto()`. Nota pode vincular `transacao_id`/`objetivo_id`/`ativo_id`/`relatorio_id`, todos independentes entre si (sem exclusividade mútua); a Edge Function valida posse de cada um (404 se não pertence ao usuário — exceto `relatorio_id`, que referencia a tabela compartilhada `inv_relatorios_fii`, validado só por existência). Os murais chamados "B3" (ativos/relatórios) e "Objetivos" (metas) são convenção de UI (nada de especial no schema): `hooks/useMurais.ts` (`useAnexarNotaEmMural`) encontra o mural pedido ou cria-o na primeira vez, pelo nome; `components/ui/BotaoNotaMural.tsx` é o botão genérico usado em `DetalheInvestimentoPage`/`CartaoAnaliseRelatorio` (mural "B3") e em `ObjetivoDetalhe` (mural "Objetivos"). `GET /murais/notas?ativo_id=|objetivo_id=|relatorio_id=|transacao_id=` lista as notas do usuário por vínculo direto, sem passar por mural/coluna (exige ao menos um filtro, 400 sem nenhum) — alimenta `components/ui/NotasVinculadas.tsx` (via `hooks/useMurais.ts#useNotasVinculadas`), que exibe essas notas na própria página do ativo/objetivo. |
| `functions/agenda_feed/` | Link ICS da Agenda para Google Agenda/Outlook. `GET /agenda_feed/<token>.ics` é **público** (sem JWT, `verify_jwt=false`): o token de 64 hex em `agenda_feeds` é a credencial e o usuário vem dele (`dbAdmin()` só aqui). `GET`/`POST`/`DELETE /agenda_feed/link` (autenticado) lê, cria/troca (revoga o anterior) e desativa o link. `ics.ts` monta o iCalendar (puro, `ics.test.ts`). Módulo 100% pessoal; o link não entra no backup (segredo regenerável). |
| `functions/feriados_locais/` | CRUD de `feriados_locais` (feriados municipais/estaduais que o usuário cadastra na Agenda: nome, dia/mês, todo ano ou ano único, rótulo de município, `ativo`). Sem base gratuita por município, quem informa é o usuário. Módulo 100% pessoal (sem `resolverContexto`). Front: `useFeriadosLocais`, `ModalFeriadosLocais` (botão "Meus feriados"), `lib/feriados#feriadosLocaisDoAno`. Deploy: opção 30. |
| `functions/agenda_externas/` | **Sentido inverso do `agenda_feed`**: ver na Agenda as agendas do Google/Outlook por endereço ICS que o usuário cola (só leitura). CRUD de `agenda_externas` (nome, `url` https, cor, `ativo`; máx. 10) + `GET /agenda_externas/eventos`, que busca os .ics no servidor (CORS), cache de 5 min, e devolve o texto; o front interpreta com `lib/ics` (`hooks/useAgendasExternas`, `ModalAgendasExternas`, botão "Agendas externas"). A `url` é credencial: nunca em log. `destino.ts` impede SSRF (só https:443, sem IP/localhost, DNS público, redirects revalidados, 8 MB/12 s; `destino.test.ts`). Repetições complexas aparecem só na 1ª data. Entra no backup. Deploy: opção 31. |
| `functions/notas_rapidas/` | CRUD de `notas_rapidas` (post-it soltos, lista plana sem mural/coluna/ordem — painel `components/ui/NotasRapidasFlutuante.tsx`, aberto do menu "Novo lançamento" do Dashboard e dos botões "Nova nota"/"Notas soltas" do menu Murais da Sidebar). Módulo 100% pessoal, mesmo critério de Murais — nenhuma rota chama `resolverContexto()`. |
| `functions/agregados/` | Ciclo de vida do compartilhamento ("usuários agregados"): `POST /agregados` convida por e-mail, `POST /:id/reenviar`\|`/revogar`\|`/sair` (o próprio agregado deixa de acessar; só vínculo ACEITO, o dono pode reconvidar), `POST /aceitar`\|`/recusar` (por token, link de e-mail) e `POST /:id/aceitar`\|`/:id/recusar` (por id, tela "Convites que recebi"), `PUT /:id/permissoes` (módulo EXTRATO\|OBJETIVOS\|INVESTIMENTOS + `pode_escrever`), `PUT /:id/contas` (escopo de conta liberada — compartilhado entre Extrato e Investimentos), `GET /agregados`\|`/convites-recebidos`\|`/:id`. Nunca devolve a coluna `token` na API pública. Rotas de escrita de outros módulos (`contas`, `categorias`, `transacoes`, `transferencias`, `objetivos`, `investimentos`) chamam `resolverContexto()` (`_shared/utils.ts`) pra validar o header `X-Contexto-User-Id` contra `fn_agregado_tem_acesso` antes de ler/escrever como o dono — ver `BUSINESS_RULES.md`/`ARCHITECTURE.md`. |
| `functions/investimentos/` | Módulo maior do sistema (~6.500 linhas): CRUD de ativos/posições/operações/dividendos/questionários/avaliações, dashboard/ranking (DY/YoC e rentabilidade com proventos; o desempenho mensal é calculado em `desempenho.ts`, pelo valor das operações), notícias da carteira (`noticias.ts`), cotações compartilhadas (PTAX/índices/tesouro/ativos), import/restore, e a lógica dos cron jobs (`snapshot`, `dividendos`, `dividendos-br`, `rendimento-cripto`, `cupom-tesouro`, `fatos-relevantes`, `relatorios-fii`, `cvm-fii`, `cvm-acoes`, `anuncios-proventos`), **atendidos pela função `crons`** (autenticados por `x-cron-secret` em vez de JWT). Os jobs são envolvidos por `executarComLogDeCron()` (em `crons/index.ts`), que grava sucesso/erro/duração em `cron_execucoes` — consultável por admin em `GET /crons/execucoes` (função `crons`) e exibido em `/admin/crons` no frontend |
| `functions/faturas/` | Importação de fatura de cartão (upload PDF → parse por emissor em `parsers/` → sessão de revisão com matching automático → confirmação em massa por item ou por categoria/grupo). O PDF original fica no bucket privado `faturas-pdf` (`GET /faturas/:id/pdf` devolve URL assinada de 60s; botão "Baixar PDF"). |
| `functions/excluir_conta/` | Exclui todos os dados do usuário (chama `fn_excluir_dados_usuario`) |
| `functions/version/` | Endpoint de versão (introspecção) |
| `functions/limpar/` | Zera dados do usuário por entidade (`transacoes`\|`categorias`\|`contas`\|`investimentos`\|`objetivos`\|`murais`\|tudo — "tudo" também apaga objetivos, murais e notas rápidas; o `DELETE /objetivos` da API é só soft-delete) — reativa contas inativas para destravar UPDATE. Usada tanto pelos testes (`99_limpar.test.ts`) quanto pela feature real "Limpar dados" em `ImportExportPage.tsx` (com modal de confirmação no frontend). Protegida só por JWT+RLS (como qualquer DELETE do sistema) — nunca por secret de ambiente, já que é uma função de produção legítima, não infraestrutura de teste isolada. |
| `functions/ia_configs/` | CRUD das configs de IA por provedor (apelido, modelo, api_key). API key é criptografada em AES-256-GCM antes de ser persistida; frontend só vê máscara (`sk-...f4a2`). Inclui ping para testar credencial. |
| `functions/chat_mascote/` | Recebe mensagem + contexto opcional (texto + screenshot base64) da página, descriptografa a api_key da config escolhida e proxia a chamada para o provedor (Claude / GPT / Gemini / DeepSeek / OpenRouter / Mistral / Cohere). |
| `functions/convite/` | Envia convite de cadastro por e-mail via Brevo (sem rastreamento — não há tabela de convites). Chamada pela seção "Convidar amigos" do Perfil; o compartilhamento via WhatsApp é só um link `wa.me` gerado no frontend, sem endpoint próprio. |
| `functions/app_updates/` | `POST /app_updates` — endpoint **público** (sem JWT) consultado pelo `@capgo/capacitor-updater` a cada abertura do app Android; devolve o bundle OTA mais recente de `arqvalor.app_releases` se houver versão mais nova que a instalada. Publicado por `FrontEnd/scripts/publish-android-ota.mjs` (`npm run publish:ota`), nunca pela API. |
| `functions/entrada_email/` | `POST /entrada_email` — webhook do Resend (e-mail de entrada), **sem JWT**: assinatura Svix obrigatória, usuário resolvido pelo código no destinatário, remetente desconhecido ou sem DKIM/DMARC vai para quarentena; corpo só é guardado com opt-in (`guardar_corpo`). Detalhe em `BUSINESS_RULES.md`. |
| `functions/notificacoes/` | `GET`/`POST`/`DELETE /notificacoes` — inscrição Web Push do próprio navegador (`push_inscricoes`, com os tipos `contas`\|`fatura`\|`datacom`\|`proventos`\|`lembretes` (lembretes/eventos da Agenda do dia, inclusive vários dias e repetição — `lembreteOcorreEm` em `_shared/avisos.ts`, que espelha `lib/agendaOcorrencias`) e a hora cheia do aviso); nunca usa contexto de agregado. `destino.ts` limita o endpoint a serviços de push conhecidos (revalidado no cron). Textos dos avisos em `_shared/avisos.ts` (usado também pelo app). |
| `functions/crons/` | **Todos os cron jobs** do sistema + administração deles (tela `/admin/crons`). `POST /crons/<job>-cron` (12 jobs agendados por pg_cron, entre eles `backup-disparo-cron` (03h BRT, inicia o backup no GitHub) e `notificacoes-cron` (na hora que cada navegador escolheu), `x-cron-secret`, cada um via `executarComLogDeCron`; a lógica fica em `investimentos/*.ts`, importada) e: `GET`/`DELETE /crons/execucoes` (histórico e limpeza ≥ 30 dias, RLS/RPC admin), `POST /crons/report` (relato dos workflows do GitHub, sem JWT, `x-cron-secret` = `BACKUP_REPORT_SECRET`, whitelist `backup-db`/`backup-restore-test`), `POST /crons/backup-disparar` (admin; `workflow_dispatch` do backup via `GITHUB_DISPATCH_TOKEN`). Nunca honra `X-Contexto-User-Id`. |
| `functions/compras/` | Assistente de compras: `GET`/`POST /compras/enderecos` + `PUT`/`DELETE /:id`; `GET`/`POST /compras/pesquisas` (a entrevista vira `criterios` JSONB), `DELETE /:id` e `POST /:id/executar` (limite 30/dia, trava contra execução dupla, 5 min), `GET /compras/fontes` (quais fontes o usuário tem: Mercado Livre, Amazon, IA). **Fontes de ofertas**: (1) **APIs oficiais** — Mercado Livre (a busca `/sites/MLB/search` exige token: `client_credentials` com os secrets `ML_CLIENT_ID`/`ML_CLIENT_SECRET`; frete e prazo reais por CEP em `/items/{id}/shipping_options`) e Amazon (Creators API, `POST creatorsapi.amazon/catalog/v1/searchItems`, secrets `AMAZON_CREATORS_ID`/`AMAZON_CREATORS_SECRET`; a tag é o identificador de `/admin/afiliados`; o `detailPageURL` já traz a tag e vira o link de afiliado SEM alteração; não informa frete/prazo; só item novo) — sem custo para o usuário, secrets via `definir_secrets_lojas.bat`; (2) a **IA ativa do usuário** com busca na web (Claude/GPT/Gemini, gasta a chave dele). As fontes rodam em paralelo; falha de uma vira aviso no resumo, e basta ter uma. À IA vão só o pedido e CEP/cidade/UF (rua/número nunca saem). Lógica pura em `fontes.ts` (`fontes.test.ts`: montar pedido e ler resposta das APIs, só https do domínio da loja); rede e cache de token em `fontesRede.ts`. Também em `ofertas.ts` (`ofertas.test.ts`): domínio→marketplace, leitura/validação da resposta da IA (só https, sem credencial na URL), `montarLinkAfiliado`, filtro por critérios e ordenação (peso do marketplace ±3%). Tabelas `enderecos_entrega`, `compras_pesquisas`, `compras_resultados` (RLS de dono, sem agregado; backup leva endereços e pedidos, não as ofertas). Deploy: opção 33. |
| `functions/afiliados/` | `GET /afiliados` (qualquer autenticado) e `PUT`/`DELETE /afiliados/<marketplace>` (só admin: RLS de `config_afiliados` + 403) — configuração GLOBAL, sem `user_id`, fora de backup/`fn_excluir_dados_usuario`; whitelist de marketplaces e `validarModeloLink` (só gera https) em `modelo.ts` (`modelo.test.ts`). Deploy: opção 32. |
| `functions/auditoria/` | `GET /auditoria` — consulta `trilha_auditoria` (filtros `tabela`/`operacao`/`registro_id`/`user_id`/`desde`/`ate`/`limit`). `GET`/`PUT /auditoria/config` — lê/edita o período de retenção (`config_auditoria.retencao_dias`, padrão 365 dias; apagado automaticamente por um job diário via pg_cron, sem Edge Function envolvida na purga em si). Escopo padrão = só a própria trilha (`user_id = auth.uid()` no handler); a trilha de todos exige `?escopo=todos`, enviado só por `AdminAuditoriaPage` (a RLS continua sendo a garantia: não-admin nunca vê a de outros). Fora isso, sem lógica de admin no handler — roda com o client do próprio usuário e a RLS decide o que cada um vê/edita. Itens trazem `criado_por_nome` só quando quem lançou ≠ dono (conta compartilhada). Consultável em `/admin/auditoria` no frontend. |
| `migrations/` | DDL idempotente (schema, ENUMs, triggers, views, RLS, seed de usuário) |

### Testes

| Pasta | Conteúdo |
|---|---|
| `tests/` | Jest API: `01_contas`, `02_categorias`, `03_transacoes`, `04_transferencias`, `05_lembretes`, `06_assistente`, `07_seguranca_rls`, `08_seguranca_triggers`, `09_seguranca_rpc`, `10_seguranca_auth_cors`, `11_objetivos`, `12_investimentos`, `13_agregados`, `99_limpar` |
| `FrontEnd/e2e/tests/` | Playwright: `00_cadastro`, `01_contas`, `02_categorias`, `03_navegacao`, `04_extrato`, `05_dashboard`, `06_relatorios`, `07_transferencias`, `08_lembretes`, `09_assistente`, `10_objetivos`, `11_investimentos`, `12_agregados` (convite, permissões, "Adicionar todos", quadros por status via `CompartilhamentoPage`, 1 usuário), `12_seguranca_sessao` (modal "aba inativa" multi-tab), `13_seletor_espaco` (SEL01–SEL10, 2º usuário real e dinâmico numa 2ª `BrowserContext`: troca de espaço, menu oculta módulos, faixa de contas não compartilhadas, revogação com o agregado dentro do espaço, convite pendente no login, saída por conta própria), `14_teclado_mobile` (só projeto `mobile`), `15_simulador` (calculadoras de renda fixa e atualização monetária, entrando por Ferramentas), `15_calculadoras` (E2E-CAL01..07: comparadores, financeira, antecipação e HP-12C), `zz_teardown` (+ `auth.setup.ts`, `data.setup.ts`, `helpers.ts`) |

---

## 🧠 Regras de domínio (resumo)

> Detalhe completo em [`BUSINESS_RULES.md`](./BUSINESS_RULES.md).

### Transações (`arqvalor.transacoes`)

- **Tipos** — `RECEITA` | `DESPESA`
- **Status** — `PAGO` | `PENDENTE` | `PROJECAO`
- **Recorrência** — `DIARIA` | `SEMANAL` | `MENSAL` | `ANUAL`
  - Quando recorrente: `id_recorrencia` + `nr_parcela` + `total_parcelas` + `tipo_recorrencia` (`PARCELA` ou `PROJECAO`)
  - Constraint do banco: os 4 campos devem estar **todos presentes ou todos nulos**
- **Edição/exclusão** com escopo: `SOMENTE_ESTE` | `ESTE_E_SEGUINTES` | `TODOS`
- **Antecipação** (`POST /transacoes/:id/antecipar`): consolida parcelas seguintes na atual, preserva `valor_projetado`

### Transferências

- Sempre criam **2 transações** ligadas por `id_par_transferencia`:
  - `DESPESA` na conta origem (descrição prefixada `[Transf. saída]`)
  - `RECEITA` na conta destino
- Categoria fixa **"Transferências"** (categoria pai com `protegida = true`)
- Suporta recorrência (parcelas em par)
- Criação, edição e exclusão são **atômicas via RPC** (`fn_criar_transferencia` / `fn_atualizar_par_transferencia` + `fn_atualizar_transacoes_transferencia` / `fn_excluir_transferencias`, não via 2+ chamadas PostgREST separadas) — ver `ARCHITECTURE.md`

### Objetivos

- Uma única tabela/API para 4 tipos: **SONHO** (saldo acumulado de contas), **OBJETIVO** (receita média por categoria/período), **PROJETO** (orçamento de despesas — ainda oculto na UI), **CRESCIMENTO** (% de evolução anual líquida por categoria)
- Progresso (`valor_atingido`/`percentual`/`status`) é **sempre calculado por trigger**, nunca setado manualmente pela API
- Detalhe completo em `BUSINESS_RULES.md`

### Investimentos

- Maior módulo do sistema: carteira (ações/FIIs/renda fixa/tesouro/cripto/stocks), modelo "posição = soma das operações", dividendos com DY/YoC "padrão investidor10", avaliação de ativos por mentores de IA, snapshot mensal via cron
- Detalhe completo (cálculos, cron jobs, ressalvas conhecidas) em `BUSINESS_RULES.md`

### Importação de fatura

- Upload de PDF → parser por emissor → sessão de revisão (`fatura_import_sessao`/`fatura_import_item`) com matching automático contra lançamentos existentes e contra padrões do Assistente → confirmação em massa (por item ou por categoria/grupo)
- ⚠️ A migration fundacional (`20260527000001_fatura_import.sql`) está **corrompida no histórico do git** (5 bytes) — o DDL original das duas tabelas não existe em nenhum arquivo versionado. Ver ressalva em `ARCHITECTURE.md` antes de mexer no schema dessas tabelas.

### Usuários agregados (compartilhamento)

- Um dono convida outro usuário (`arqvalor.agregados`, status `PENDENTE`/`ACEITO`/`RECUSADO`/`REVOGADO`) e libera módulos (**EXTRATO**/**OBJETIVOS**/**INVESTIMENTOS**) com `pode_escrever` por módulo (`agregados_permissoes`) e um escopo de contas (`agregados_contas`, compartilhado entre Extrato e Investimentos — não há escopo por conta separado por módulo)
- **Nunca mistura contexto**: o agregado troca de espaço via `SeletorEspaco` (Sidebar) — "Meus dados" ou "Conta de \<dono\>", nunca os dois ao mesmo tempo na mesma tela
- Segurança é RLS, não o backend: toda tabela de domínio tem uma policy adicional **permissiva** (nunca reescreve a policy de dono) via `fn_agregado_tem_acesso(dono_id, modulo, conta_id?, escrita?)` — o header `X-Contexto-User-Id` (lido por `resolverContexto()` em cada Edge Function) é só uma dica de "qual filtro aplicar", nunca a garantia real
- Lançamento/operação feita por um agregado com escrita grava sob o `user_id` do **dono** (isolamento de categorias/contas do dono intocado), com `criado_por` = quem de fato digitou, pra auditoria/exibição "lançado por Fulano"
- **Objetivos tipo OBJETIVO/CRESCIMENTO nunca ficam visíveis a um agregado**, mesmo com o módulo OBJETIVOS liberado — só SONHO/PROJETO (amarrados a conta) ficam disponíveis. Motivo: OBJETIVO/CRESCIMENTO somam por categoria em TODAS as contas do dono, sem escopo de conta possível; liberar exporia o total agregado de contas fora do escopo liberado. Decisão final (não "corrigir" sem reabrir com o usuário).
- Páginas de gestão pessoal (`ContasPage`, `CategoriasPage`, `ImportExportPage`) **nunca** operam sob o espaço do agregado — sempre o usuário autenticado de verdade, mesmo vendo "Conta de Fulano"; o backend já garante isso (nenhuma dessas rotas de escrita chama `resolverContexto()`), e o frontend some com a UI de gestão nesse espaço (`useEmEspacoDeAgregado()`) só por clareza, não por segurança
- **O agregado pode sair por conta própria** (`fn_sair_agregado`, `POST /agregados/:id/sair`, só vínculo ACEITO): o vínculo vira `REVOGADO` com `saiu_por_agregado = true` (migration `20261006000012`) — o dono vê "Saiu" e o aviso "Agregado saiu"; o agregado **não** recebe o aviso de "acesso revogado" por algo que ele mesmo fez. O dono pode reconvidar normalmente.
- **Permissões podem ser definidas antes do aceite** (vínculo `PENDENTE` já aceita módulos/contas), mas o acesso só vale com `status = 'ACEITO'` (`fn_agregado_tem_acesso`). Ao enviar um convite, a tela abre o cartão do convidado já nas permissões, com um lembrete.
- **UX do agregado**: módulos não liberados somem do menu (`useModulosLiberados`); abrir a URL direto mostra "Acesso não liberado" (`GuardaModuloAgregado`); no espaço do dono uma faixa avisa que só as contas compartilhadas aparecem. Se o vínculo ativo deixa de estar ACEITO (revogado/saiu), o `SeletorEspaco` volta sozinho pra "Meus dados" (senão o agregado ficava preso numa conta vazia, sem o seletor).
- **O agregado nunca lê a linha de `usuarios` do dono (nem o contrário)**: a policy antiga `pol_usuarios_agregado_select` liberava a linha inteira (chat da IA, `ia_configs`, perfil de investidor, e-mail…) e foi removida em `20261006000013`. Nomes vêm só por RPC `SECURITY DEFINER` que devolve `id`+`nome` (`fn_nomes_usuarios`, `fn_nomes_dos_meus_agregados`, `fn_meus_vinculos_como_agregado`). Nunca criar policy de SELECT em `usuarios` pra outro usuário — RLS não restringe colunas.
- **O dono vê o que os agregados fizeram**: `trilha_auditoria.ator_id` (= `auth.uid()` de quem executou, gravado pelo trigger) + `GET /agregados/atividade` (RPC `fn_atividade_agregados`, só linhas do próprio dono com ator ≠ dono) alimentam o quadro "Atividade dos agregados" em `CompartilhamentoPage` (criar/alterar/excluir). As policies de agregado filtram primeiro por donos com vínculo ACEITO (`20261016000001`) — sem isso, `fn_agregado_tem_acesso` rodava por linha de TODA a tabela e estourava o `statement_timeout` pra quem não é o dono dos dados.
- Editar conta/categoria visível a um agregado devolve **403** (antes: 400 genérico com a mensagem crua do PostgREST).
- Detalhe completo (RLS por tabela, RPCs, fluxo de convite, throttling) em `BUSINESS_RULES.md`/`ARCHITECTURE.md`

### Categorias

- Hierarquia **pai → filho** (1 nível)
- Campo `protegida` (boolean) — `true` para "Transferências". Trigger `trg_proteger_categoria` permite alterar **somente `cor` e `icone`**; bloqueia DELETE e mudanças em `descricao`/`id_pai`/`ativa`.
- Banco bloqueia exclusão se houver subcategorias ou lançamentos vinculados.
- Inativar categoria pai cascateia: trigger `trg_cascata_inativar_subcategorias` inativa as filhas em sequência.
- **Esporádica** (`despesa_esporadica`, vale para despesa E receita): fora das médias da Reserva (despesas e proventos) e da Projeção de economia. Espelhada pai↔filhas pela Edge Function `categorias`: marcar/desmarcar o pai aplica às filhas; marcar/desmarcar uma filha atualiza o pai (marcado só se todas as filhas estão); filha nova herda a marca do pai.

### Contas

- Tipos: `CORRENTE` | `REMUNERACAO` | `CARTAO` | `INVESTIMENTO` | `CARTEIRA` | `OUTROS`
- Cartão: campos opcionais `dia_fechamento` / `dia_pagamento` (1..31) e `limite_credito` (NUMERIC, ≥ 0). Para `CARTAO` o backend força `saldo_inicial = 0`; o formulário esconde "Saldo inicial" e mostra "Limite de crédito" no lugar.
- Banco bloqueia exclusão se houver lançamentos (trigger `fn_bloquear_exclusao_conta`).
- **Fechamento de período** (v7.5.0): `conta_fechamento` guarda o saldo de cada conta até uma data (≤ hoje − 1 ano) e as funções/view de saldo somam só o que vem depois; triggers mantêm o snapshot ao mexer em lançamentos antigos. `GET|PUT|DELETE /contas/fechamento`, card em `ContasPage`. Não entra no backup (cache derivado). Só fecha com todos os lançamentos até a data PAGOS (409 + lista de pendências no card) e, com fechamento, lançamento até a data só pode ser PAGO (RV-012, trigger). Detalhe em `BUSINESS_RULES.md`.
- Saldo calculado pela view `vw_saldo_contas` (= `saldo_inicial` + soma de receitas − despesas). ⚠️ **Saldo soma TODAS as transações até a data, independente de `status`** (PAGO, PENDENTE, PROJECAO contam igual). Não reintroduzir filtro `t.status = 'PAGO'` em views/funções de saldo.
- RPCs `fn_saldos_contas_ate_data(p_user_id, p_data)` e `fn_saldo_conta_ate_data(p_conta_id, p_data)` validam `auth.uid()` — chamadas com user/conta de outro usuário levantam `ACESSO_NEGADO` (corrigido em `20260522000002`). `fn_saldos_contas_ate_data` e `fn_saldo_total_antes_de` são `SECURITY DEFINER` desde `20261006000010` (autorizam por dono ou vínculo ACEITO com EXTRATO e calculam o conjunto de contas liberadas UMA vez — antes chamavam `fn_agregado_tem_acesso` por linha de transação e estouravam `statement timeout` pra agregados); um agregado só recebe as contas liberadas a ele.

### Mascotes + IA

- **Skins por mentor**: cada tema de mentor muda o ambiente (cores em `styles/globals.css`; fonte, fundo, friso, cartões e murais em `styles/skins.css`, desenhos em `public/skins/`). O Clássico não recebe nenhuma regra de `skins.css`. Elemento novo que precise seguir a skin do mural usa `data-mural` (quadro|coluna|fita|mini|mini-coluna). A Agenda usa `data-agenda` (quadro|friso|folha|evento|dia): moldura única com o friso do mentor no topo (a página não usa o friso global), papel do mentor atrás da grade e formatos de evento/dia por skin; cores só por variáveis do tema (`--skin-acento` com reserva no verde do Clássico).
- **Quatro mascotes**: `arquiteta` (rosa-bebê), `gato` (azul), `raposa` (money green), `sabio` (exibido como "Conselheiro", marrom claro). O `id` interno é sempre `sabio`; o rótulo "Conselheiro" é só de apresentação.
- **Onboarding (1º acesso)**: `ApresentacaoMascotes` força escolher mascote → dar apelido → escolher tema antes de liberar o app. Estado vem de `arqvalor.usuarios.mascote_preferido` + `usuarios.layout` + flag derivada `primeiroAcesso` exposta por `useMascotePreferido`.
- **Poses suportadas**: `sentado` | `curioso` | `andando` | `comprimentando` | `feliz` | `triste` | `espantado` | `apontando-{direita,esquerda}[-acima]`. Animações WebM (`mascote-andando.webm`, `mascote-comprimentando.webm`) com fallback MP4 para compatibilidade. Sprites em `FrontEnd/public/mascotes/`.
- **Chat com IA** (`ChatMascote`): o usuário cadastra uma ou mais credenciais em `arqvalor.usuarios.ia_configs` (JSONB). A `api_key` é criptografada em AES-256-GCM via secret `IA_KEYS_ENCRYPTION_KEY` — frontend só recebe máscara.
- **Provedores**: `claude` | `gpt` | `gemini` | `deepseek` | `openrouter` | `mistral` | `cohere`. Metadados em `FrontEnd/src/lib/iaProvedores.ts` (gratuito, modelo padrão, visão).
- **Contexto da página**: `ContextoIAContext` é um split context (SetterCtx + ValueCtx) — páginas (Dashboard, etc.) registram em `SetterCtx` o que estão exibindo; só o `ChatMascote` consome `ValueCtx`, evitando loop de re-render. O usuário escolhe enviar texto e/ou screenshot junto da mensagem.
- **Tutorial guiado**: `TutorialTour` é um overlay com o mascote escolhido apontando para elementos via `data-tutorial="..."` em alvos espalhados pelas páginas. Disparado pelo botão da versão (`AppVersion`). Passos definidos em `FrontEnd/src/lib/tutoriaisPaginas.ts` com `posicao` opcional (`auto` | `abaixo` | `direita` | `esquerda` | `acima`).

---

## ⚠️ Pontos críticos

### 🔐 Segurança (RLS)

- Toda tabela tem `user_id` e policy `USING (user_id = auth.uid())`
- Edge Function nunca usa `service_role` para queries de usuário — usa o JWT do request via `db(req)`
- `dbAdmin()` (service_role) só para casos administrativos

### 🛡️ Proteções do cliente no banco (v12.1)

- `usuarios.admin`, `email` e `id` **não** podem ser alterados pelo cliente (trigger `trg_usuarios_proteger`); preferências continuam livres. Coluna nova sensível em `usuarios` precisa entrar nesse trigger.
- `user_id` é imutável pelo cliente nas tabelas com acesso de agregado (`trg_user_id_imutavel`). Tabela nova com policy de agregado precisa do trigger.
- Views em `arqvalor` sempre com `security_invoker = true` (sem isso ignoram a RLS, e `anon` tem SELECT em tudo por grant).
- Agregado só de INVESTIMENTOS enxerga em `transacoes` apenas o que está ligado a provento/operação ou o que ele criou; para vincular um lançamento é preciso já enxergá-lo (`fn_validar_vinculo_lancamento`). Ao excluir, apagar o lançamento **antes** do vínculo.
- Dado gravado em tabela compartilhada entre usuários nunca vem do cadastro de um deles (ex.: nome do ativo); nome de usuário em e-mail passa por `nomeParaEmail()`.
- Nunca versionar backups nem scripts com credenciais (`Backups/` está no `.gitignore`) — o repositório é público.

### 🔁 Recorrência

- Escopo da alteração precisa ser respeitado
- Constraint `chk_parcela_consistente` impede inconsistências
- Antecipação altera `valor` e `total_parcelas` da parcela ancorada e remove as seguintes

### 🔄 Consistência de transferências

- Nunca pode existir só um lado do par (débito sem crédito ou vice-versa)
- Edição/exclusão precisa atualizar **ambos** os registros
- Quando recorrente, todos os pares da série compartilham `id_recorrencia`
- Trigger `trg_bloquear_exclusao_transf_avulsa` impede DELETE direto em `transacoes` que tenha `id_par_transferencia` quando a categoria é protegida — força uso do endpoint `/transferencias/:id_par`.
- `PUT /transacoes/:id` também respeita o par: se a transação editada tiver `id_par_transferencia`, a Edge Function chama `fn_atualizar_par_transferencia` (espelha valor/data/status/observação nas 2 pernas numa única transação) em vez de fazer `UPDATE` isolado. Corrigido em `20260804000001` — antes, marcar uma perna como PAGO (ex.: filtrando o Extrato por 1 conta do par) deixava a outra com status divergente.
- Edição em lote de uma série de recorrência (escopo `TODOS`/`ESTE_E_SEGUINTES`) também é atômica via `fn_atualizar_transacoes_lote` (`20260804000003`) — antes era um loop de `UPDATE`s que podia falhar parcialmente e ainda retornar HTTP 200.

### 🔁 Validação de isolamento (trigger)

`fn_validar_isolamento_usuario` (trigger BEFORE INSERT OR UPDATE em `transacoes`) revalida posse de `conta_id`/`categoria_id` apenas:
- No **INSERT** (sempre);
- No **UPDATE** somente quando `conta_id` ou `categoria_id` é alterado.

Antes da migration `20260505000001`, qualquer UPDATE em `transacoes` revalidava — bloqueando reclassificações em conta inativa. Hoje você pode atualizar status/descricao/valor sem ativar a conta primeiro.

### 🕒 Fuso horário — "hoje" é sempre America/Sao_Paulo

- **Nunca** use `new Date().toISOString()` (ou qualquer variação que resolva em UTC) pra determinar "a data de hoje" no Deno — Brasil é UTC−3 o ano todo (sem horário de verão desde 2019); das 21h à meia-noite BRT, UTC já virou o dia seguinte. Use `hojeBR()` / `mesCorrenteBR()` de `_shared/utils.ts` (ambos via `Intl.DateTimeFormat('en-CA', {timeZone: 'America/Sao_Paulo'})`).
- No Postgres, `CURRENT_DATE`/`now()` já resolvem no fuso certo — a instância tem `timezone = 'America/Sao_Paulo'` desde `20260806000003_timezone_america_sao_paulo.sql` (`ALTER DATABASE`). Não precisa (nem deve) escrever `AT TIME ZONE` manualmente em código novo por causa disso.
- Achado de auditoria AUD-01 (corrigido em `20260806000003`+Deno): status de parcela `PAGO`/`PENDENTE`, validação RV-008, e encerramento de renda fixa/tesouro no vencimento já foram corrompidos silenciosamente por esse bug — nenhum erro visível, só o dia errado.

---

## 🧩 Padrões de código

### Frontend

- Lógica de negócio nos hooks `useX` — páginas só compõem UI
- Componentes em `components/ui` reutilizáveis
- Tipos centralizados em `src/types/index.ts`; enums em `src/lib/constants.ts` (re-exportados pelo types)
- Comunicação com API via `apiFetch` / `apiMutate` em `lib/api.ts`
  - Resposta padronizada: `{ ok, dados, erro, status }`
  - Header `Authorization: Bearer <jwt>` + `apikey`
- **Cache via React Query**: hooks de domínio usam `useQuery`/`useMutation` com chaves de `lib/queryKeys.ts`. Invalidação após mutation (`qc.invalidateQueries`). `staleTime: 30s`, `refetchOnWindowFocus: false`.
- **Logs**: `lib/logger.ts` expõe `log`/`debug`/`info` no-op em produção (tree-shake via `import.meta.env.DEV`). Use ao invés de `console.log` para debug. `console.warn`/`console.error` permanecem ativos.

### Backend (Edge Functions)

- Cada função: handler `Deno.serve` → `autenticar` → switch por método/rota → função privada
- Helpers do `_shared/utils.ts`:
  - `corsPreFlight()` para `OPTIONS`
  - `json(data, status)` / `erro(msg, status)`
  - `db(req)` cria cliente com schema `arqvalor` e JWT do usuário
  - `extrairId(req, recurso)` / `extrairAcao(req, recurso)`
  - `validarStatus`, `validarCor`, `FREQUENCIAS`, `calcularDataParcela`, `camposParaAtualizar`
- Logging via `_shared/logger.ts` (`logRequest`, `logResponse`, `logError`, …)
- Resposta padrão: `{ dados }` em sucesso, `{ erro }` em falha

---

## 🧪 Testes

### API (Jest) — `tests/`

| Arquivo | Cobertura |
|---|---|
| `01_contas.test.ts` | CA-CONTA01..19 |
| `02_categorias.test.ts` | CA-CAT01..16 |
| `03_transacoes.test.ts` | CA-TX01..36 |
| `04_transferencias.test.ts` | CA-TRF01..22 |
| `05_lembretes.test.ts` | CA-LEM01..11 |
| `06_assistente.test.ts` | CA-ASS01..09 |
| `07_seguranca_rls.test.ts` | Isolamento entre usuários (RLS) |
| `08_seguranca_triggers.test.ts` | Triggers do banco (proteção de categoria, isolamento, exclusão bloqueada, etc.) |
| `09_seguranca_rpc.test.ts` | RPCs `SECURITY INVOKER` (rejeitam `user_id`/`conta_id` de outro usuário) |
| `10_seguranca_auth_cors.test.ts` | Auth e CORS |
| `11_objetivos.test.ts` | CA-OBJ01..17 |
| `12_investimentos.test.ts` | CA-INV01..39 |
| `14_radar_carteira.test.ts` | CA-RAD01..09 — cálculo puro dos radares da página Avaliações (sem rede; roda no job `api-base`) |
| `14_destaques_ranking.test.ts` | CA-DST01..05 — ordenação dos rankings de Destaques e posição do ativo (lib pura, roda no `api-base`) |
| `14_yield_carteira.test.ts` | CA-YLD01..04 — contas de DY/YoC do frontend (`lib/yieldCarteira.ts`; lib pura, roda no `api-base`) |
| `14_ordem_transferencias.test.ts` | CA-ORD01..07 — pernas da transferência coladas, saída antes da entrada, no Extrato (`lib/ordemTransferencias.ts`; lib pura, roda no `api-base`) |
| `14_conciliacao_fatura.test.ts` | CA-CON01..06 — alvos de atualização por grupo na conferência da fatura em modo CATEGORIA (`lib/faturaConciliacao.ts`; lib pura, roda no `api-base`) |
| `15_anuncio_provento.test.ts` | CA-ANP01..09 — extração de valor/Data COM/pagamento do texto de Fato Relevante da CVM (`anuncioProvento.ts`; usa o texto real da Petrobras 23/11/2026; lib pura, roda no `api-base`) |
| `15_simulador_rf.test.ts` | CA-SIM — IR/IOF, simulador de renda fixa e atualização monetária (libs puras, roda no `api-base`) |
| `15_comparador_decisao.test.ts` | CA-DEC01..14 — à vista × parcelado e alugar × comprar (`lib/comparadorDecisao.ts`; lib pura, roda no `api-base`) |
| `15_calculadora_financeira.test.ts` | CA-FIN01..11 — PV/PMT/FV/n/i (`lib/calculadoraFinanceira.ts`; lib pura, roda no `api-base`) |
| `15_antecipacao_parcelas.test.ts` | CA-ANT01..08 — economia ao antecipar parcelas (`lib/antecipacaoParcelas.ts`; lib pura, roda no `api-base`) |
| `15_hp12c.test.ts` | CA-HP01..24 — motor RPN do simulador HP-12C (`lib/hp12c.ts`; lib pura, roda no `api-base`) |
| `15_ir_renda_variavel.test.ts` | CA-IRV01..08 — IR na venda de renda variável e no resgate de renda fixa (libs puras, roda no `api-base`) |
| `15_expressao_nota.test.ts` | CA-EXP01..03 — seleção de texto de nota → expressão da calculadora (`lib/expressaoNota.ts`; lib pura) |
| `15_tabela_nota.test.ts` | CA-TAB01..07 — tabelas no texto da nota e soma de coluna (`lib/tabelaNota.ts`; lib pura) |
| `15_previsao_tempo.test.ts` | CA-TMP01..05 — leitura da resposta Open-Meteo, títulos e desenho de fundo do dia (lib pura, roda no `api-base`) |
| `15_link_afiliado.test.ts` | CA-LAF01..06 — montagem do link de afiliado e catálogo de marketplaces (lib pura, roda no `api-base`) |
| `22_compras.test.ts` | CA-CMP01..11 — endereços e pesquisas do assistente de compras (sem chamar a IA; `SEG-RLS04c` em `07` cobre o isolamento entre usuários) |
| `21_afiliados.test.ts` | CA-AFI01..07 — API de afiliados (usuário comum lê; gravar/remover = 403; modelo inválido = 400) |
| `15_projecao_proventos_fii.test.ts` | CA-PFI01..06 — datas "fixas" de proventos de FII: a regra (dia fixo, último dia útil, n-ésimo dia útil, periodicidade) sai do histórico de `inv_dividendos` e projeta Data COM/pagamento (`lib/projecaoProventosFii.ts`, estimativa; aparece na Agenda como "(previsto)" e em `ProximasDatasFii` na página do FII; lib pura, roda no `api-base`) |
| `15_frequencia.test.ts` | CA-FRQ01..12 — frequência, datas das parcelas (dia 31 em mês curto) e dia de referência de uma série (`_shared/frequencia.ts`; lib pura, roda no `api-base`) |
| `15_comando_voz.test.ts` | CA-VOZ01..13 — interpretação do comando falado: lançamento, lembrete (data/hora/dia da semana) e nota (lib pura) |
| `15_notificacoes.test.ts` | CA-NOT01..05 — montagem dos avisos e endpoints de push aceitos (puro) |
| `15_preco_medio.test.ts` | CA-PM01..04 — preço médio e quantidade após cada operação (`lib/precoMedio.ts`; lib pura) |
| `15_previsao_caixa.test.ts` | CA-PRV01..03 — previsão de caixa (lib pura) |
| `15_previsto_realizado.test.ts` | CA-PRR01..03 — projetado × pago (lib pura) |
| `15_relatorio_ir.test.ts` | CA-DIR01..07 — apuração do IR (lib pura) |
| `15_push_inscricoes.test.ts` | CA-PUSH01..06 — API de inscrições de push |
| `10_seguranca_auditoria.test.ts` | Escopo de `GET /auditoria` (própria trilha por padrão) |
| `14_liquidacao_ativo.test.ts` | CA-LIQ01..02 — contas da liquidação de ativo (`lib/liquidacao.ts`; lib pura) |
| `14_oportunidades_compra.test.ts` | Oportunidades de compra de Destaques (lib pura) |
| `15_fechamento_periodo.test.ts` | Fechamento de período: saldos expostos não mudam; lançamento antigo atualiza o snapshot |
| `13_agregados.test.ts` | CA-AGR01..85 + CA-AGR43b — ciclo de vida do vínculo, leitura/escrita em Extrato/Objetivos/Investimentos por agregado, hardening (throttling/expurgo/aviso de revogação) |
| `16_murais.test.ts` | CA-MUR01..31 — CRUD de mural/coluna/nota, posse de `transacao_id`/`objetivo_id`/`ativo_id`/`relatorio_id` (404), mover/reordenar via RPC, cascade, `GET /murais/notas` por vínculo (400 sem filtro, 401 sem auth) |
| `18_agenda_feed.test.ts` | CA-FEED01..07 — link ICS público da Agenda (criar/revogar/desativar, 404 em token inválido, isolamento entre usuários) |
| `19_feriados_locais.test.ts` | CA-FLO01..07 — CRUD e validação dos feriados locais da Agenda (401 sem token); `15_feriados` cobre `feriadosLocaisDoAno` (CA-FER04) |
| `20_agenda_externas.test.ts` | CA-AEX01..09 — agendas externas (webcal→https, rejeita http/IP/localhost/porta, isolamento entre usuários) |
| `15_agenda_ocorrencias.test.ts` | CA-AGE01..05 — vários dias/repetição da Agenda (lib pura) |
| `15_ics_importacao.test.ts` | CA-ICS01..05 — leitura de .ics do Google/Outlook (lib pura) |
| `17_notas_rapidas.test.ts` | CA-NR01..10 — CRUD de post-it soltos (fora de qualquer mural), validação de texto/cor, sem token (401) |
| `99_limpar.test.ts` | CA-LIM01..11 (limpeza pós-suite) |

> ⚠️ **Higiene dos testes de agregados**: se `TEST_EMAIL_B` for uma conta que **já é agregada** da conta de teste A (vínculo real), o `beforeAll` de `13_agregados` falha com `JA_AGREGADO` e o bloco inteiro quebra — rode com `TEST_EMAIL_B= TEST_PASSWORD_B=` (esvaziadas) pra cada arquivo criar um usuário B temporário (precisa de `SUPABASE_SERVICE_ROLE_KEY`), ou use uma B dedicada sem vínculo. Exclua a `99_limpar` e o `CA-AGR65` (consome o limite de 100 convites/hora da conta) numa rodada em que você ainda precise convidar de verdade. `13_agregados` apaga ao final os vínculos `@example.com` do dono de teste (antes só revogava e a conta chegou a 373); o `zz_teardown` E2E faz o mesmo. Usuários `jest-rls-*@example.com` órfãos (de rodadas interrompidas) podem ser removidos via `fn_excluir_dados_usuario` + `auth.admin.deleteUser`.

> ⚠️ **`11_objetivos.test.ts` pode falhar por timeout sob carga** (achado ago/2026): o projeto Supabase roda no compute compartilhado/burstable (plano **Free** desde 2026-12-02; antes, Pro sem Compute Instance pago). `--runInBand` executa `12_investimentos`/`04_transferencias`/`03_transacoes` (as 3 suítes mais pesadas) logo antes de `11_objetivos`; sob ~6min de carga contínua o burst de CPU esgota e até um `GET /contas` trivial no `beforeAll` pode passar de 60s. Os hooks `beforeAll`/`afterAll` desse arquivo têm timeout de 300s (eram 150s), o `testTimeout` global é 120s e `CA-INV26` tem 180s. **CI em 2 jobs** (`backend-api-tests.yml`): `api-base` roda 01–10, 14 a 17 e `api-pesados` roda 11–13 depois de um `sleep 300` (o crédito de CPU do compute burstable recupera); ajuste a pausa ali se voltar a estourar. **Ordem das suítes**: `jest.config.js` usa `tests/sequencer.js` (ordem por nome, 01…13) — sem isso, em CI sem cache o Jest roda o maior arquivo primeiro, e a `13_agregados` (a maior, ~195s) passou a consumir o burst de CPU antes das suítes pesadas (out/2026: `CA-INV26` e os hooks de `11_objetivos` estouraram na CI). Se voltar a estourar, a causa raiz não é bug de código — é o compute (Compute Instance pago exige plano pago) ou aceitar mais alguma margem.

### Unitários Deno — `supabase/functions/**/*.test.ts`

Testes `Deno.test` de funções puras (parsing, extração, cálculo, validação) que ficam **ao lado do código** das Edge Functions (`investimentos/*.test.ts`, `entrada_email/emailEntrada.test.ts`, `crons/handlers.test.ts`). **Não** entram no Jest (que só enxerga `tests/`). Rodam na CI pelo workflow `backend-deno-unit.yml` (sem Supabase, em paralelo à API) e localmente com:

```bash
cd supabase/functions
deno test --allow-env --allow-read --no-check investimentos/ entrada_email/ crons/ agenda_feed/ agenda_externas/ afiliados/ compras/ _shared/
```

Teste novo de função pura de Edge Function vai nesta pasta, não em `tests/`.

### E2E (Playwright) — `FrontEnd/e2e/tests/`

`00_cadastro`, `01_contas`, `02_categorias`, `03_navegacao`, `04_extrato`, `05_dashboard`, `06_relatorios`, `07_transferencias`, `08_lembretes`, `09_assistente`, `10_objetivos`, `11_investimentos`, `12_agregados`, `12_seguranca_sessao`, `13_seletor_espaco`, `15_simulador`, `15_calculadoras`, `zz_teardown` (+ `auth.setup.ts`, `data.setup.ts`, `helpers.ts`).
Roda no Firefox (`npm run test:e2e`); relatório HTML em `FrontEnd/e2e/report/`.

`13_seletor_espaco.spec.ts` é o único arquivo E2E que precisa de um 2º usuário real logado numa sessão separada (pra ver a troca de espaço acontecer de verdade na UI) — monta esse "agregado" dinamicamente via API direta (signUp + confirmação via Admin API), mesma estratégia do "User B" de `tests/setup.ts` no lado Jest; sem `SUPABASE_SERVICE_ROLE_KEY` no `.env`, o describe inteiro avisa e pula graciosamente. `12_agregados.spec.ts` cobre só o que dá pra testar com 1 usuário (convidar/listar/revogar em `CompartilhamentoPage`); a troca de espaço em si fica em `13_seletor_espaco.spec.ts` de propósito, pra não duplicar o mecanismo de 2º usuário nos dois arquivos.

Projeto extra **`mobile`** (`npm run test:e2e:mobile`) roda a MESMA suíte em viewport/toque de Android (Chromium, `devices['Pixel 7']` — mais próximo da WebView do app do que o Firefox). Não roda por padrão em `npm run test:e2e`. Cobre regressões de layout responsivo/alvo de toque; **não** cobre trechos gateados por `Capacitor.isNativePlatform()` (biometria em `lib/biometria.ts`, swipe de mês, teclado nativo do valor) — esses só existem dentro do app real e continuam dependendo de teste manual no aparelho/emulador.

---

## 🛠️ Como o assistente deve agir

### 🧰 Skills do projeto (`.claude/skills/`)

- Ao **criar tabela nova ou alterar o schema de tabela existente** (coluna, constraint, policy), use a skill `nova-tabela`.
- Ao **criar Edge Function ou rota nova**, use `novo-endpoint`.
- Ao **rodar os testes Jest da API**, use `rodar-testes-api`.
- Releases: `criar-branch-release` e `liberar-versao`.
- Uma feature/módulo novo costuma exigir `nova-tabela` + `novo-endpoint` juntas: invoque as duas, não só uma.

### ✅ Deve

- Seguir a estrutura existente (pastas e padrões)
- Reutilizar hooks, helpers de `_shared/utils.ts` e tipos de `src/types`
- Manter consistência de `user_id` em **todas** as queries
- Considerar impacto em RLS, recorrência e pares de transferência
- Respeitar os ENUMs e constraints do banco
- Atualizar testes quando alterar comportamento
- **Módulo/recurso novo visível ao usuário**: atualizar também a página pública [`LandingPage.tsx`](FrontEnd/src/pages/LandingPage.tsx) (seção + cards) e a `SobrePage` — a landing não se atualiza sozinha
- **Backup/Restore obrigatório para toda tabela nova**: sempre que uma nova tabela de dados do usuário for incorporada ao sistema, ela DEVE ser incluída nas rotinas de backup e restore em [`ImportExportPage.tsx`](FrontEnd/src/pages/ImportExportPage.tsx) — adicionar ao `BackupPayload` + `fazerBackup` (coleta), ao `executarRestore` (recriação com dedup e remapeamento de FKs via `mapaContas`/`mapaCategorias`), à lista "O backup inclui" e, quando fizer sentido, a um escopo "Somente \<tabela\>" no restore. Também avaliar inclusão na exportação Excel.

### ❌ Não deve

- Criar lógica duplicada (sempre olhar o `_shared/utils.ts` antes)
- Acessar tabelas de domínio diretamente do frontend — sempre via Edge Function. **Exceção**: `arqvalor.usuarios` (perfil/preferências) pode ser lida/escrita diretamente via Supabase client, conforme padrão já em `PerfilPage` e `useOcultarValores`
- Ignorar RLS ou usar `service_role` em código de usuário
- Quebrar o par débito + crédito de transferências
- Editar/excluir categoria com `protegida = true`
- Criar endpoints fora de `supabase/functions/`
- Usar schema `public` — todo SQL roda em `arqvalor`

---

## 📍 Onde implementar cada coisa

| Tipo de mudança    | Local                            |
| ------------------ | -------------------------------- |
| Nova tela          | `FrontEnd/src/pages/`            |
| Novo componente    | `FrontEnd/src/components/`       |
| Nova lógica frontend | `FrontEnd/src/hooks/`          |
| Novo tipo          | `FrontEnd/src/types/index.ts`    |
| Novo endpoint      | `supabase/functions/<modulo>/`   |
| Helper backend     | `supabase/functions/_shared/`    |
| Alteração de banco | `supabase/migrations/` (idempotente) |
| Teste API          | `tests/`                         |
| Teste E2E          | `FrontEnd/e2e/tests/`            |

---

## 🚀 Comandos úteis

> Cada `.bat` da raiz (Windows) tem um `.sh` equivalente (Linux), com a mesma numeração de menu; funções comuns em `scripts/comum.sh`. **Mudou um, mude o outro.** Exceção de nome: `executa Site modo dev.bat` → `executar_site_dev.sh`.

### Frontend

```bash
cd FrontEnd
npm run dev          # http://localhost:5173
npm run build
npm run lint
```

### Testes API

```bash
# raiz do projeto
npx jest --runInBand
# ou via menu interativo (Windows / Linux)
./rodar_testes.bat
./rodar_testes.sh
```

### Testes E2E

```bash
cd FrontEnd
npm run test:e2e          # headless
npm run test:e2e:ui       # modo visual (debug)
npm run test:e2e:report   # abre relatório HTML
# ou via menu interativo (Windows / Linux)
./rodar_testes_e2e.bat
./rodar_testes_e2e.sh
```

> **Storage da sessão em E2E**: Playwright roda em navegador desktop (Firefox/Chromium), então `Capacitor.isNativePlatform()` é sempre `false` e o app usa `localStorage` para a sessão Supabase (compartilhada entre abas — ver seção "🔐 Sessão + biometria (Android)"), que é exatamente o que o `storageState` do Playwright persiste entre specs. **Não precisa de comando separado nem de detectar `navigator.webdriver`**.

### Deploy Edge Functions

`deploy.bat` (raiz): opções **1** (todos) e **2–20** (um módulo cada; `29` = `agenda_feed`; `19` = `agregados`, `20` = `entrada_email`, `26` = `notificacoes`, `27` = `murais`, `28` = `notas_rapidas`); **21–24** são de configuração, destacadas no menu (`21` nível de logs, `22` `IA_KEYS_ENCRYPTION_KEY`, `23` deploy com `--debug`, `24` secrets do Resend). O submenu `--debug` lista os módulos de 1 a 20 (mais 25–28). Migrations: `supabase db push --include-all` (a CLI exige `--include-all` quando há migration local anterior à última do remoto — confira antes com `supabase migration list` que só as suas estão pendentes).

```bash
supabase functions deploy --project-ref SEU_PROJECT_REF
```

### Android

```bash
# Build + publica o OTA (vai para todos os aparelhos) + instala via USB (debug), na raiz do repo
./instalar_android.bat
# Só instalar, sem publicar (dentro de FrontEnd/; o app volta ao último OTA publicado):
npm run build && npx cap sync android && cd android && gradlew.bat installDebug

# Publicar atualização OTA (sem passar pela Play Store) — ver seção
# "🔐 Sessão + biometria (Android)"
cd FrontEnd
npm run publish:ota
```

---

## 🔧 Variáveis de ambiente

### `FrontEnd/.env`

```env
VITE_SUPABASE_URL=https://SEU_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=...
```

### `tests/.env` (ou raiz)

```env
SUPABASE_URL=...
SUPABASE_ANON_KEY=...
TEST_EMAIL=...
TEST_PASSWORD=...
```

### Edge Functions (Supabase secrets)

```
ALLOWED_ORIGIN=https://seu-dominio.com   # CORS em produção
# Aceita lista separada por vírgulas: "https://prod.com,https://outro-dominio.com"
# Localhost/127.0.0.1 (qualquer porta) é SEMPRE aceito, não precisa listar.
# Cada handler chama registrarOrigem(req) na 1ª linha; corsHeaders/json/erro
# usam a origem registrada. O primeiro item é o "canônico" (fallback para
# origem não permitida e base de links tipo o de /convite).

# Chave-mestra de 32 bytes (256-bit) para AES-256-GCM. Criptografa as
# api_keys de IA armazenadas em arqvalor.usuarios.ia_configs.
# Gere com:  openssl rand -base64 32
# Defina:    supabase secrets set IA_KEYS_ENCRYPTION_KEY=<valor>
# IMPORTANTE: se perder esta chave, todas as IA configs ficam inacessíveis
# e usuários precisam re-cadastrar.
IA_KEYS_ENCRYPTION_KEY=...

# Web Push (função notificacoes e cron) — definir_secrets_vapid.bat; trocar invalida as inscrições
VAPID_PUBLIC_KEY=...
VAPID_PRIVATE_KEY=...
# VAPID_SUBJECT=https://arquitetodevalor.com.br   # opcional

# Envio de e-mail transacional via Brevo — usado pela função `convite`
# BREVO_API_KEY: chave de API (não a SMTP key) gerada em Brevo → Configurações → SMTP e API
# BREVO_SENDER_EMAIL: remetente autenticado no domínio configurado no Brevo (opcional, tem default)
BREVO_API_KEY=...
BREVO_SENDER_EMAIL=convites@arquitetodevalor.com.br

# E-mail de entrada (função entrada_email) — definir_secrets_resend.bat
RESEND_API_KEY=...
RESEND_WEBHOOK_SECRET=...
ENTRADA_EMAIL_DOMINIO=entrada.arquitetodevalor.com.br   # opcional (tem default)

# Investimentos
SEC_CONTACT_EMAIL=...    # contato exigido pela SEC/EDGAR — definir_secret_sec.bat
POLYGON_API_KEY=...      # dividendos em USD
BRAPI_TOKEN=...          # opcional

# Disparo manual do backup (botão em /admin/crons → POST /crons/backup-disparar)
GITHUB_DISPATCH_TOKEN=... # fine-grained PAT, SÓ este repo, permissão Actions: Read and write — definir_secret_github_backup.bat
# GITHUB_REPO=owner/repo  # opcional (padrão djalmaACJr/ArquitetoDeValor)

# Backup do banco (GitHub Actions → /crons/report)
BACKUP_REPORT_SECRET=... # secret próprio de POST /crons/report; o MESMO valor vai
                         # como secret do repositório no GitHub. Ver "Backup do banco" em ARCHITECTURE.md
```

### `.env` da raiz do repo (script `npm run publish:ota` — NUNCA em `FrontEnd/.env`)

```env
SUPABASE_URL=...
SUPABASE_SERVICE_ROLE_KEY=...          # Dashboard > Project Settings > API — sobe a release pro Storage/tabela, bypassa RLS
CAPGO_UPDATER_PRIVATE_KEY=...          # assina/cifra o bundle (E2E v2). Gere com: npx @capgo/cli key create
# A publicKey correspondente já está embutida em FrontEnd/capacitor.config.ts
# (é pública por natureza — só a privada acima precisa ficar fora do bundle/git).
```

### 🔐 Sessão + biometria (Android)

Defesa contra "sessão esquecida em PC compartilhado". Camadas trabalham juntas e atacam dois problemas distintos: **sessão persistida** e **token vivo demais após inatividade ou roubo**. A estratégia **difere por plataforma** — desktop/web prioriza conveniência (multi-aba), Android prioriza segurança (aparelho pode ser perdido/roubado).

> ⚠️ **Decisão jun/2026, refinada ago/2026 (1ª versão Android)**: a sessão usa `localStorage` no **desktop/web** (padrão do supabase-js) e `sessionStorage` no **app Android nativo** ([lib/supabase.ts](FrontEnd/src/lib/supabase.ts), `Capacitor.isNativePlatform()` decide). No desktop, `localStorage` permite abrir links em **nova aba** (middle-click) sem novo login — sessão compartilhada entre abas, sobrevive ao fechar a aba; abandona-se de propósito a proteção "fechar aba = desloga" nessa plataforma. No Android não existe "várias abas" — lá queremos exatamente o oposto: fechar o app (matar o processo) precisa deslogar por segurança, o que `sessionStorage` garante.

#### Camadas no client (este repo)

1. **Storage por plataforma** ([lib/supabase.ts](FrontEnd/src/lib/supabase.ts)) — `localStorage` no desktop/web (compartilhado entre abas, sobrevive ao fechar aba) vs `sessionStorage` no Android (morre com o processo). Ver decisão acima.
   - ⚠️ **`arqvalor:ultima-atividade` só pode ser zerado num login de verdade, nunca numa restauração de sessão** — o listener `onAuthStateChange` em [main.tsx](FrontEnd/src/main.tsx) zera esse timestamp em todo evento `SIGNED_IN`, mas usa um flag `primeiroEventoAuth` pra NUNCA fazer isso no 1º evento recebido pela aba. Achado real (E2E, out/2026): o SDK do supabase-js aqui dispara `SIGNED_IN` em **todo carregamento com sessão já persistida** (F5, reabrir aba/app), não só num login interativo — sem o guard de "1º evento", um simples reload numa sessão esquecida há horas apagava o timestamp vencido e reiniciava a contagem do zero, destruindo a defesa de "sessão esquecida em PC compartilhado" descrita no item 2 abaixo (o check de `persistida` vencida no mount do `useAutoLogout` encontrava o valor já limpo). Não remova esse guard sem replicar `FrontEnd/e2e/tests/12_seguranca_sessao.spec.ts` (E2E-SEC01/02) contra a mudança.
2. **`useAutoLogout(timeout)`** ([hooks/useAutoLogout.ts](FrontEnd/src/hooks/useAutoLogout.ts) montado em `AppLayout`) — timer de inatividade no client. **15 min no desktop / 5 min no Android** (`Capacitor.isNativePlatform() ? 5 : 15`, decidido em `AppLayout.tsx`) sem mouse/teclado/scroll/click/toque → `signOut()` + redirect `/login?expirado=1` (banner amigável). No Android, a última atividade também é **persistida em `localStorage`** (chave `arqvalor:ultima-atividade`) — o SO pode matar o processo inteiro ao minimizar sem rodar nenhum código de cleanup; ao reabrir, compara com o relógio real e desloga na hora se o limite já tiver passado enquanto o app estava fechado. No nativo, o hook também escuta os eventos `pause`/`resume` do `@capacitor/app` (mais confiável que `visibilitychange` dentro da WebView) — ficar em segundo plano por ≥ 1 min já força reautenticação, com tolerância pra troca rápida de app (ex.: copiar um código de SMS).
   - **Multi-aba no desktop — nunca um `signOut()` decidido por uma aba escondida**: como a sessão é `localStorage` compartilhado (item 1 acima), um `signOut()` disparado por uma aba fora do foco do usuário apagaria o token de TODAS as abas, mesmo com ele ativo em outra. Uma aba com `document.visibilityState === 'hidden'` nunca decide um `signOut()` sozinha: no máximo tenta se fechar silenciosamente (`window.close()`, só funciona se foi aberta via `window.open()` — tem `window.opener`, caso de "abrir ativo em nova aba", ver `AtivosPorCategoria` em `DividendosPage.tsx`); se não conseguir (ou não tiver `opener`), só espera. A decisão de verdade só acontece numa aba em **primeiro plano** (timer expirou nela, ou o usuário acabou de voltar a olhar pra uma que expirou escondida): o hook mostra o modal "Aba inativa" ([lib/avisoFecharAba.ts](FrontEnd/src/lib/avisoFecharAba.ts) + [components/ui/AvisoFecharAba.tsx](FrontEnd/src/components/ui/AvisoFecharAba.tsx)) oferecendo fechar só aquela aba; sem resposta em ~20s, cai no `signOut()` normal (todas as abas).
3. **`limparEstadoCliente()`** ([lib/clientCache.ts](FrontEnd/src/lib/clientCache.ts)) — chamado pelo listener de `onAuthStateChange` em troca de user. Reseta `_saved` em memória das páginas e LS de preferências (inclui `arqvalor:ultima-atividade` e `arqvalor:biometria-recusada` — nunca herdar entre usuários no mesmo aparelho).
4. **Login por digital** ([lib/biometria.ts](FrontEnd/src/lib/biometria.ts), só Android) — wrapper sobre `@capgo/capacitor-native-biometric`. O Supabase não tem provedor de auth biométrico nativo (a digital nunca sai do aparelho); o padrão usado é: `verifyIdentity()` mostra o prompt nativo do SO e só então libera e-mail+senha guardados **criptografados em repouso** (`EncryptedSharedPreferences`) via `setCredentials()`/`getCredentials()`. Login por digital sempre reautentica do zero (`signInWithPassword`) — não é "destravar uma sessão viva", então funciona mesmo depois de um `signOut()` por inatividade. `LoginPage` oferece ativar a digital uma vez após login manual bem-sucedido (recusa fica marcada em `localStorage`, "não perguntar de novo"); `PerfilPage` tem uma seção pra ativar/desativar a qualquer momento (pede a senha atual antes de salvar, pra não gravar um typo).

#### ⌨️ Teclado no Android

O app roda em `targetSdk 36` (edge-to-edge: ocupa a tela inteira). Sem tratamento explícito, o teclado **cobre** a WebView em vez de redimensioná-la e o campo digitado some atrás dele. Três camadas:
1. `android:windowSoftInputMode="adjustResize"` na `MainActivity` (`AndroidManifest.xml`).
2. `@capacitor/keyboard` com `resize: 'native'` + `resizeOnFullScreen: true` (`capacitor.config.ts`) — a WebView encolhe junto com o teclado.
3. `lib/tecladoMobile.ts` (iniciado em `main.tsx`, só em tela de toque): ao focar input/textarea/select, leva o campo pro centro da área visível depois do teclado abrir. Na web mobile o viewport usa `interactive-widget=resizes-content` (`index.html`).

⚠️ As camadas 1–2 são **nativas** — não chegam por OTA: exigem reinstalar o APK (`instalar_android.bat` ou Play Store; `versionCode`/`versionName` são calculados pelo `build.gradle` a cada build). A camada 3 chega por `npm run publish:ota`; o plugin é chamado com `.catch` pra um bundle novo não quebrar num APK antigo sem o plugin. O teclado virtual não existe no navegador de teste: `14_teclado_mobile` cobre só a rolagem do campo — o redimensionamento nativo só se valida no aparelho/emulador.

#### Atualização OTA (Android, `@capgo/capacitor-updater`)

Distribui um novo build web pro app Android **sem passar pela Play Store** — self-hosted no próprio Supabase, sem nuvem da Capgo.

- `npm run publish:ota` (dentro de `FrontEnd/`, script `scripts/publish-android-ota.mjs`): builda `dist/`, zipa e **assina/cifra** o bundle com a chave privada (`@capgo/cli`, E2E v2), sobe pro bucket público `app-releases` no Storage e insere a release em `arqvalor.app_releases`.
- O app consulta `POST /app_updates` (edge function pública, sem JWT) a cada abertura — compara a versão instalada com a mais recente `ativo=true` e devolve `{ version, url, checksum, session_key }` se houver update mais novo. `checksum`/`session_key` aqui são a saída CIFRADA do `bundle encrypt`, não o checksum simples do zip — o plugin só aceita bundles assinados com o par da `publicKey` embutida em [capacitor.config.ts](FrontEnd/capacitor.config.ts).
- `autoUpdate: 'atBackground'` — baixa e aplica no próximo restart do app, sem interromper o uso.
- Variáveis exigidas no `.env` da **raiz do repo** (nunca em `FrontEnd/.env`, que é o bundle público) — ver seção "Variáveis de ambiente" mais abaixo.

#### Camadas no Supabase (Dashboard — configuração externa)

> ⚠️ O projeto está no plano **Free** desde 2026-12-02. Ajustes de sessão exclusivos de plano pago (como o *Inactivity timeout*) podem não estar valendo — confira no Dashboard antes de contar com a defesa server-side.

Dois conceitos **DIFERENTES** que costumam ser confundidos:

| Setting | O que é | Default | Recomendado |
|---|---|---|---|
| **JWT expiry limit** (Auth → Settings → JWT Settings) | Vida útil do **access token**. Quando expira, o supabase-js chama `/token?grant_type=refresh_token` automaticamente em background. **Não afeta UX do user ativo** — o refresh é transparente. Reduzir é defesa em profundidade contra token roubado (XSS, leitura de storage). | 3600s (1h) | 1800s (30min) |
| **Inactivity timeout** (Auth → Settings → Sessions) | Tempo máximo sem usar o refresh token antes dele ser invalidado. Quando o refresh token morre, o próximo refresh do access token falha e o user é forçado a relogar. **Esta é a defesa server-side contra inatividade** (espelha o `useAutoLogout` do client). | Never | 30min – 1h |
| **Refresh token reuse interval** (Auth → Settings → Sessions) | Janela em que o supabase aceita o mesmo refresh token ser usado mais de uma vez (cobre race conditions). | 10s | manter default |

#### Por que ambos os timers (cliente + servidor)?

- O `useAutoLogout` é **rápido e amigável** (mostra banner, navega) mas roda em JS — alguém com DevTools poderia desabilitar.
- O **Inactivity timeout** é **servidor-enforçado** — mesmo que o JS seja sabotado, a próxima chamada de API falha com 401 e o app força login. Ele substitui o `useAutoLogout` em garantia, mas oferece UX pior (a falha vem do server, não como deslogou-graciosamente).
- Por isso usamos os dois: o do client cobre 99% (UX boa) e o do server cobre o resto (defesa real).

#### Resumo prático

Reduzir JWT expiry SEM mexer no Inactivity timeout = nenhum efeito perceptível no user ativo (só refresh mais frequente). Para desconectar usuário parado é o **Inactivity timeout** que importa.

---

## 📌 Observações finais

- Projeto em desenvolvimento ativo
- Priorizar clareza, consistência e manutenção
- Evitar overengineering — a regra simples é melhor que abstração precoce
- Sempre considerar impacto nos testes (API + E2E)
- Migrations devem ser **idempotentes** (`IF NOT EXISTS`, `CREATE OR REPLACE`, blocos `DO/EXCEPTION`)
