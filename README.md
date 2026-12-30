# Arquiteto de Valor

> Aplicação de gestão financeira e patrimonial pessoal — contas, lançamentos, transferências, categorias, lembretes, objetivos financeiros, investimentos, importação de fatura de cartão e relatórios.

![Status](https://img.shields.io/badge/status-em%20desenvolvimento-yellow)
![Testes](https://img.shields.io/badge/testes-Jest%20%2B%20Playwright-brightgreen)
![Stack](https://img.shields.io/badge/stack-React%2019%20%2B%20Supabase-blue)

---

## Sumário

- [Visão geral](#visão-geral)
- [Stack](#stack)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Pré-requisitos](#pré-requisitos)
- [Configuração do ambiente](#configuração-do-ambiente)
- [Rodando o projeto](#rodando-o-projeto)
- [Testes automatizados](#testes-automatizados)
- [Scripts de automação (.bat)](#scripts-de-automação-bat--windows)
- [Scripts de automação (.sh)](#scripts-de-automação-sh--linux)
- [CI/CD](#cicd)
- [Funcionalidades](#funcionalidades)

---

## Visão geral

O **Arquiteto de Valor** é uma aplicação web para controle financeiro e patrimonial pessoal. Permite cadastrar contas bancárias, cartões (com cartões virtuais) e investimentos, lançar receitas e despesas, realizar transferências entre contas, categorizar movimentações, criar lembretes financeiros, acompanhar notícias da carteira e avisos de prazos que exigem ação, importar faturas de cartão de crédito (PDF), acompanhar metas financeiras (Objetivos) e gerir uma carteira de investimentos completa (ações, FIIs, renda fixa, tesouro direto e cripto), com apoio de um assistente de lançamentos e de mentores de IA configuráveis.

A aplicação é composta por:
- **Frontend** — React 19 + Vite 8 + TypeScript + Tailwind CSS
- **Backend** — Supabase (PostgreSQL + Edge Functions em Deno/TypeScript)
- **App Android** — o mesmo frontend empacotado com Capacitor (WebView), com login por digital, sessão mais restritiva e atualização OTA do bundle sem passar pela Play Store

---

## Stack

| Camada | Tecnologia |
|---|---|
| Frontend | React 19, Vite 8 (Rolldown), TypeScript 6, Tailwind CSS 3 |
| Backend | Supabase (PostgreSQL schema `arqvalor`, Edge Functions Deno/TS, Auth, RLS) |
| App Android | Capacitor 8 (`@capacitor/app`, `@capgo/capacitor-native-biometric`, `@capgo/capacitor-updater`) |
| Testes API | Jest + ts-jest |
| Testes E2E | Playwright (Firefox padrão + Chromium/Android opcional) |
| CI/CD | GitHub Actions (7 workflows) |

---

## Estrutura do projeto

```
ArquitetoDeValor/
│
├── FrontEnd/                        # Aplicação React
│   ├── src/
│   │   ├── components/              # layout/ (AppLayout, Sidebar) e ui/ (drawers, quadros, avisos, mascotes)
│   │   ├── context/                 # Auth, estado entre páginas, contexto enviado à IA
│   │   ├── hooks/                   # Um hook por domínio (React Query)
│   │   ├── lib/                     # api.ts, supabase.ts e libs de cálculo puro (calculadoras, radar, yield...)
│   │   ├── pages/                   # Uma página por rota (inventário em CLAUDE.md)
│   │   └── types/                   # Tipos TypeScript globais
│   ├── e2e/                         # Testes E2E Playwright
│   │   ├── playwright.config.ts     # Projetos: auth, data, firefox (padrão), mobile (Android, opcional)
│   │   ├── fixtures/                # auth.json (gerado automaticamente — não commitar)
│   │   └── tests/                   # Suites de testes (00–15 + setup + teardown)
│   ├── android/                     # Projeto nativo gerado pelo Capacitor (build/instalação do APK)
│   ├── capacitor.config.ts          # appId, updateUrl OTA, publicKey de assinatura do bundle
│   ├── scripts/publish-android-ota.mjs # Publica atualização OTA (npm run publish:ota)
│   └── .env.local                   # Chaves Supabase para o Vite (não commitar)
│
├── supabase/
│   ├── functions/                   # Edge Functions (Deno)
│   │   ├── _shared/                 # utils.ts, logger.ts, cripto.ts compartilhados
│   │   ├── contas/
│   │   ├── categorias/
│   │   ├── transacoes/
│   │   ├── transferencias/
│   │   ├── lembretes/
│   │   ├── assistente/
│   │   ├── objetivos/               # CRUD + sincronizar-progresso
│   │   ├── agregados/               # Compartilhamento (conta conjunta): convidar, aceitar, permissões, sair
│   │   ├── investimentos/           # Ativos, posições, dividendos, avaliação IA, cron jobs
│   │   ├── faturas/                 # Importação de fatura (PDF) + parsers/ por emissor
│   │   ├── filtros/
│   │   ├── excluir_conta/
│   │   ├── ia_configs/
│   │   ├── chat_mascote/
│   │   ├── version/
│   │   ├── app_updates/             # OTA do app Android — endpoint público, sem JWT
│   │   ├── convite/                 # Convite de cadastro por e-mail (Brevo)
│   │   ├── auditoria/               # Consulta e retenção da trilha de auditoria
│   │   ├── entrada_email/           # Webhook do e-mail de entrada (Resend), sem JWT
│   │   └── limpar/
│   └── migrations/                  # Migrations idempotentes (CREATE OR REPLACE/IF NOT EXISTS)
│       └── Aplicados/               # Migrations já aplicadas/arquivadas
│
├── tests/                           # Testes automatizados de API (Jest)
│   ├── setup.ts
│   ├── 01_contas.test.ts
│   ├── 02_categorias.test.ts
│   ├── 03_transacoes.test.ts
│   ├── 04_transferencias.test.ts
│   ├── 05_lembretes.test.ts
│   ├── 06_assistente.test.ts
│   ├── 07_seguranca_rls.test.ts     # Isolamento entre usuários
│   ├── 08_seguranca_triggers.test.ts# Triggers e FK cross-user
│   ├── 09_seguranca_rpc.test.ts     # SECURITY INVOKER RPCs
│   ├── 10_seguranca_*.test.ts       # Auth + CORS e escopo da auditoria
│   ├── 11_objetivos.test.ts         # Objetivos Financeiros
│   ├── 12_investimentos.test.ts     # Investimentos
│   ├── 13_agregados.test.ts         # Usuários agregados / compartilhamento
│   ├── 14_*.test.ts, 15_*.test.ts   # Libs de cálculo puro e fechamento de período
│   └── 99_limpar.test.ts            # Limpeza pós-suite (execução manual)
│
├── deploy.bat                       # Menu de deploy das Edge Functions (Windows)
├── rodar_testes.bat                 # Menu de testes de API (Windows)
├── rodar_testes_e2e.bat             # Menu de testes E2E (Windows)
├── backup.bat / restore.bat         # Backup/restauração dos dados do usuário de teste
├── limpar_test.bat                  # Limpeza do usuário de teste (99_limpar) — com cuidado
├── executa Site modo dev.bat        # Sobe o frontend em dev e abre no Firefox
├── instalar_android.bat             # Build + instala o APK debug via USB
├── *.sh                             # Equivalentes Linux dos .bat acima (funções comuns em scripts/comum.sh)
├── version.ts                       # APP_VERSION — versão única do app (web + Android)
├── CLAUDE.md                        # Contexto principal para assistentes de IA
├── ARCHITECTURE.md                  # Detalhe técnico de arquitetura/banco (sob demanda)
├── BUSINESS_RULES.md                # Regras de negócio detalhadas (sob demanda)
└── README.md
```

---

## Pré-requisitos

- [Node.js](https://nodejs.org/) v22 ou superior
- [npm](https://www.npmjs.com/) v9 ou superior
- [Supabase CLI](https://supabase.com/docs/guides/cli) (para deploy das Edge Functions)
- Conta no [Supabase](https://supabase.com/)
- Git
- **(Opcional, só para build do app Android)** [JDK 21 (LTS)](https://adoptium.net/temurin/releases/?version=21) + Android SDK — ver [seção 9](#9-opcional-build-do-app-android)

---

## Configuração do ambiente

### 1. Clonar o repositório

```bash
git clone https://github.com/SEU_USUARIO/ArquitetoDeValor.git
cd ArquitetoDeValor
```

### 2. Instalar dependências do frontend

```bash
cd FrontEnd
npm install
```

### 3. Configurar variáveis de ambiente

Crie o arquivo `FrontEnd/.env` com base no exemplo abaixo:

```env
VITE_SUPABASE_URL=https://SEU_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=sua_anon_key_aqui
```

> As chaves estão disponíveis no painel do Supabase em **Project Settings → API**.

### 4. Configurar variáveis de ambiente para testes de API

Crie o arquivo `.env` na raiz do projeto (use `.env.example` como base):

```env
# Projeto Supabase
SUPABASE_URL=https://SEU_PROJECT_REF.supabase.co
SUPABASE_ANON_KEY=sua_anon_key_aqui   # chave "anon/public", não service_role

# Usuário A — testes de domínio (contas, transações, etc.)
TEST_EMAIL=usuario_de_teste@email.com
TEST_PASSWORD=SenhaDoUsuarioDeTeste

# Usuário B — testes de segurança/RLS (07_seguranca_rls, 08_seguranca_triggers,
# 09_seguranca_rpc). Sem isso, ~9 testes são pulados graciosamente.
TEST_EMAIL_B=outro_usuario@email.com
TEST_PASSWORD_B=SenhaDoUsuarioB
```

> O Jest carrega esse arquivo automaticamente via `dotenv` configurado em `jest.config.js`. O arquivo `tests/.env` também é suportado como alternativa.

### 5. Configurar banco de dados

Execute as migrations via Supabase CLI:

```bash
supabase db push --project-ref SEU_PROJECT_REF
```

Ou acesse o **SQL Editor** do Supabase e execute os arquivos de `supabase/migrations/` em ordem crescente de nome.

### 6. Deploy das Edge Functions

```bash
# Login no Supabase CLI
supabase login

# Deploy de todas as funções
supabase functions deploy --project-ref SEU_PROJECT_REF
```

### 7. Instalar dependências dos testes

```bash
# Testes de API (Jest) — raiz do projeto
npm install

# Testes E2E (Playwright) — pasta FrontEnd
cd FrontEnd
npm install
npx playwright install firefox   # baixa o binário do Firefox para o Playwright
```

### 8. Configurar variáveis do frontend para E2E

Crie `FrontEnd/.env.local` (não commitado):

```env
VITE_SUPABASE_URL=https://SEU_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=sua_anon_key_aqui
```

> O Playwright abre a aplicação no browser — ela precisa dessas chaves para autenticar no Supabase. Em CI elas são injetadas via secrets.

### 9. (Opcional) Build do app Android

A pasta `FrontEnd/android/` já é o projeto nativo gerado pelo Capacitor — só falta ter o JDK e o Android SDK instalados na máquina.

**JDK — precisa ser a versão 21 (LTS), nem 17 nem 24.** O projeto (`app/capacitor.build.gradle` e `capacitor-cordova-android-plugins/build.gradle`) fixa `sourceCompatibility`/`targetCompatibility` em `JavaVersion.VERSION_21`, e o `gradlew.bat` já vem com o Gradle 9.6.1 embutido (não precisa instalar Gradle à parte).

```powershell
# Windows, via winget
winget install EclipseAdoptium.Temurin.21.JDK

# Depois, confirme:
java -version   # deve mostrar "21.x.x"
```

Se preferir instalar manualmente, baixe o **Eclipse Temurin 21** em [adoptium.net](https://adoptium.net/temurin/releases/?version=21) e garanta que `JAVA_HOME` aponte para a instalação (o instalador do Temurin já oferece isso como opção).

**Android SDK** — se você não usa o Android Studio, instale ao menos as `cmdline-tools` e rode `sdkmanager --licenses` + `sdkmanager "platform-tools" "platforms;android-36" "build-tools;36.0.0"`. Se já usa o Android Studio, ele cuida disso sozinho (SDK Manager). Garanta que `ANDROID_HOME`/`ANDROID_SDK_ROOT` aponte pro SDK (normalmente `%LOCALAPPDATA%\Android\Sdk` no Windows) — o `gradlew.bat` também lê o `local.properties` gerado pelo Android Studio como alternativa.

Com JDK 21 e SDK prontos, builde e instale no celular conectado via USB (com "Instalar via USB" ativo no aparelho):

```bash
# Na raiz do repo — build + sync + instala o APK debug
./instalar_android.bat

# Equivalente manual (dentro de FrontEnd/):
npm run build
npx cap sync android
cd android
gradlew.bat installDebug
```

---

## Rodando o projeto

### Frontend (desenvolvimento)

```bash
cd FrontEnd
npm run dev
```

Acesse: [http://localhost:5173](http://localhost:5173)

### Frontend (build de produção)

```bash
cd FrontEnd
npm run build
npm run preview
```

---

## Testes automatizados

### Testes de API (Jest)

Cobrem as Edge Functions do Supabase e as libs de cálculo puro do frontend.

**Via menu interativo (Windows):**
```bash
rodar_testes.bat   # menu numerado: domínio, segurança, manutenção
./rodar_testes.sh  # o mesmo menu no Linux
```

**Via linha de comando:**
```bash
# Na raiz do projeto
npm test                    # todos os módulos (exceto 99_limpar)
npm run test:contas         # módulo específico
```

> `99_limpar.test.ts` apaga todos os dados do usuário de teste. **Não é executado no `npm test`** — rode pelo menu (opção 9) ou via `npm run test:limpar` após fazer backup.

| Arquivo | Módulo |
|---|---|
| `01_contas` … `06_assistente` | Contas, categorias, transações, transferências, lembretes, assistente |
| `07_seguranca_rls`, `08_seguranca_triggers`, `09_seguranca_rpc` | Isolamento entre usuários, triggers e RPCs — requerem `TEST_EMAIL_B` |
| `10_seguranca_auth_cors`, `10_seguranca_auditoria` | Auth, CORS e escopo da trilha de auditoria |
| `11_objetivos`, `12_investimentos` | Objetivos e Investimentos |
| `13_agregados` | Compartilhamento. Se `TEST_EMAIL_B` já é agregada da conta de teste, esvazie `TEST_EMAIL_B`/`TEST_PASSWORD_B` (cria um usuário temporário; precisa de `SUPABASE_SERVICE_ROLE_KEY`) |
| `14_*` | Libs puras: radar, destaques, yield, oportunidades de compra, ordem de transferências, conciliação de fatura |
| `14_liquidacao_ativo` | Contas da liquidação de ativo |
| `15_*` | Anúncio de provento, simuladores e calculadoras (libs puras) e fechamento de período |
| `99_limpar` | Limpeza — somente manual |

### Testes E2E (Playwright)

Cobrem os fluxos do frontend — rodados por padrão no Firefox (projeto `firefox`). Há também um projeto `mobile` opcional (Chromium, viewport/toque de Android — `npm run test:e2e:mobile`), que reexecuta a mesma suíte pra pegar regressões de layout responsivo antes de builds do app Android; não cobre trechos que só existem no app nativo de verdade (biometria, swipe, teclado nativo).

A sessão do Supabase usa `localStorage` no navegador (compartilhada entre abas — `Capacitor.isNativePlatform()` é sempre `false` fora do app Android, mesmo no projeto `mobile`), que é exatamente o que o `storageState` do Playwright persiste entre specs — **não é necessário nenhum modo especial nem variável de ambiente** para rodar localmente:

```bash
cd FrontEnd
npm run test:e2e          # headless, Firefox (sobe o Vite dev server automaticamente)
npm run test:e2e:mobile   # headless, Chromium/Android — opcional
npm run test:e2e:ui       # modo visual (debug)
npm run test:e2e:report   # abre relatório HTML
```

**Via menu interativo (Windows):**
```bash
rodar_testes_e2e.bat
./rodar_testes_e2e.sh   # Linux
```

> Em CI, o `webServer` do Playwright sobe o Vite automaticamente.

> ⚠️ O script `npm run dev:e2e` e o arquivo `.env.e2e` (`VITE_E2E=true`) ainda existem no projeto, mas `FrontEnd/src/lib/supabase.ts` hoje decide o storage por `Capacitor.isNativePlatform()` (não por essa variável) — no navegador (E2E incluso) sempre resolve pra `localStorage`. Trate-os como vestigiais até uma limpeza dedicada.

| Arquivo | Módulo |
|---|---|
| `auth.setup.ts` | Login e salvamento de sessão (`fixtures/auth.json`) |
| `data.setup.ts` | Criação de dados base (contas, categorias) |
| `00_cadastro.spec.ts` | Fluxo de cadastro de novo usuário |
| `01_contas.spec.ts` | E2E-CT01–07 |
| `02_categorias.spec.ts` | E2E-CAT01–04 |
| `03_navegacao.spec.ts` | E2E-NAV01–05 |
| `04_extrato.spec.ts` | E2E-EX01–14 |
| `05_dashboard.spec.ts` | E2E-DB01–07 |
| `06_relatorios.spec.ts` | E2E-REL01–09 (inclui layout dos filtros e API falhando sem loop de render) |
| `07_transferencias.spec.ts` | Fluxos de transferência |
| `08_lembretes.spec.ts` | Fluxos de lembretes |
| `09_assistente.spec.ts` | Sugestões de lançamento |
| `10_objetivos.spec.ts` | E2E-OBJ01–07 — Objetivos Financeiros |
| `11_investimentos.spec.ts` | Fluxos de Investimentos (ativos, posições, dividendos) |
| `12_agregados.spec.ts` | E2E-AGR01–08 — convidar, permissões, "Adicionar todos", quadros por status, convite pelo Perfil, quadro "Atividade dos agregados" |
| `12_seguranca_sessao.spec.ts` | Modal de "aba inativa" e sessão multi-aba |
| `13_seletor_espaco.spec.ts` | E2E-SEL01–10 — 2º usuário real: troca de espaço, menu por módulo, convite pendente, revogação, saída por conta própria (precisa de `SUPABASE_SERVICE_ROLE_KEY`) |
| `14_teclado_mobile.spec.ts` | Rolagem do campo focado (só projeto `mobile`) |
| `15_simulador.spec.ts`, `15_calculadoras.spec.ts` | Calculadoras (renda fixa, atualização monetária, comparadores, financeira, antecipação, HP-12C) |
| `limpeza.setup.ts` | Limpeza prévia do lixo de execuções interrompidas |
| `zz_teardown.spec.ts` | Limpeza de dados E2E pós-suite |

---

## Scripts de automação (.bat — Windows)

Na raiz do repositório há `.bat` que reúnem as tarefas repetitivas do dia a dia. Todos são para **Windows** (rodar com duplo clique ou pelo terminal, a partir da raiz) e mostram um menu numerado quando têm mais de uma opção.

| Script | Para que serve |
|---|---|
| `executa Site modo dev.bat` | Sobe o frontend em modo desenvolvimento (`npm run dev`, numa nova janela) e abre `http://localhost:5173/` no Firefox. Se o Firefox estiver instalado em outro caminho, ajuste a variável `FIREFOX` no arquivo. |
| `deploy.bat` | Menu de **deploy das Edge Functions** do Supabase. `1` = todos os módulos; `2`–`20` = um módulo por vez (contas, categorias, …, convite, auditoria, agregados, **entrada_email**). As opções `21`–`24` são de **configuração**, destacadas no menu: nível de logs, chave de criptografia das API keys de IA (`IA_KEYS_ENCRYPTION_KEY`), deploy com `--debug` e secrets do Resend. O submenu `--debug` lista os módulos de 1 a 20. |
| `rodar_testes.bat` | Menu dos **testes de API (Jest)**: todos os módulos, cada módulo de domínio (contas, categorias, transações, transferências, lembretes, assistente, objetivos, investimentos, **agregados**), os testes de segurança (RLS, triggers, RPCs, auth + CORS), e manutenção: limpeza com backup e restore, backup manual, restore manual e nível de logs. Salva o resultado em `test-results/` (na raiz). |
| `rodar_testes_e2e.bat` | Menu dos **testes E2E (Playwright)**: **1 = Todos web** (Firefox) e **2 = Todos mobile** (Chromium, viewport/toque do Pixel 7); depois, por área no Firefox (cadastro, contas, categorias, navegação, extrato, dashboard, relatórios, transferências, lembretes, assistente, objetivos, investimentos, **compartilhamento**, **seletor de espaço**, sessão), a área mobile (**teclado**) e as ferramentas (abrir o relatório HTML do último run e o modo visual `--ui`). Sobe o Vite sozinho se a porta 5173 estiver livre e salva o resultado em `FrontEnd/e2e/test-results/`. |
| `backup.bat` / `restore.bat` | Backup e restauração dos dados do **usuário de teste** (`tests/backup.ts` e `tests/restore.ts`). São chamados pelo `rodar_testes.bat` na limpeza, mas podem ser usados direto. |
| `limpar_test.bat` | Roda a suíte `99_limpar` (**apaga os dados do usuário de teste**) e salva o resultado em `test-results/`. Não rode sozinho sem backup — prefira a opção de limpeza do `rodar_testes.bat`, que faz backup antes e restore depois. |
| `definir_secret_sec.bat` / `definir_secrets_resend.bat` | Definem os secrets `SEC_CONTACT_EMAIL` (SEC/EDGAR) e do Resend (e-mail de entrada). |
| `instalar_android.bat` | Publica o bundle como atualização OTA (**vai para todos os aparelhos**), sincroniza o Capacitor, instala o **APK debug via USB** e abre o app. `versionName`/`versionCode` são calculados a cada build. |

> Os `.bat` assumem a pasta do projeto em `C:\Pessoal\ArquitetoDeValor` (alguns têm esse caminho fixo no início). Se clonar em outro lugar, ajuste a linha `cd /d ...` de cada um.

## Scripts de automação (.sh — Linux)

Cada `.bat` tem um equivalente `.sh` na raiz, com o mesmo nome e a **mesma numeração de menu** (testados no Ubuntu 26.04). Funcionam em qualquer pasta e são chamados com `./nome.sh`. As funções comuns ficam em `scripts/comum.sh`. **Ao mudar um `.bat`, mude o `.sh` correspondente (e vice-versa).**

Diferenças em relação aos `.bat`:

- `executa Site modo dev.bat` → `executar_site_dev.sh` (o servidor roda no próprio terminal; Ctrl+C encerra).
- `deploy.sh` aceita a opção direto (`./deploy.sh 16`), oferece todos os módulos no modo `--debug` e termina com erro listando os módulos que falharam.
- `rodar_testes_e2e.sh` encerra, ao sair, o Vite que ele mesmo iniciou.
- `instalar_android.sh` confere Java, SDK e celular conectado **antes** de publicar o OTA.
- No Ubuntu 26.04, que o Playwright do projeto ainda não reconhece, `comum.sh` usa os navegadores do 24.04. Para rodar o Playwright fora do menu: `export PLAYWRIGHT_HOST_PLATFORM_OVERRIDE=ubuntu24.04-x64`.

---

## CI/CD

O projeto usa **7 workflows GitHub Actions**. Quatro são de teste, disparados em push ou pull request para `develop` (o `frontend-quality` também em PR para `main`); os outros três cuidam do backup:

| Workflow | O que faz |
|---|---|
| `backend-api-tests.yml` | Executa os testes Jest (Edge Functions) em 2 jobs em sequência: suítes 01–10, 14 e 15 e, após uma pausa de 5 min para o banco de testes recuperar CPU, as pesadas 11–13 |
| `frontend-quality.yml` | ESLint (`npm run lint`) + build de produção com verificação TypeScript (`npm run build`) — o antigo `frontend-lint.yml` foi incorporado aqui |
| `frontend-e2e.yml` | Testes Playwright Firefox (apenas quando `FrontEnd/**` muda) |
| `backend-deno-unit.yml` | Testes unitários Deno das Edge Functions (sem Supabase) |
| `backup-db.yml` | Dump do banco, cifrado e enviado ao repositório privado de backups |
| `backup-restore-test.yml` | Teste semanal de restauração do backup |
| `lembrete-token-github.yml` | Lembra de renovar o token que dispara o backup |

Configure os seguintes **Secrets** no repositório (`Settings → Secrets and variables → Actions`):

| Secret | Usado por | Descrição |
|---|---|---|
| `SUPABASE_URL` | backend-api-tests | URL do projeto Supabase |
| `SUPABASE_ANON_KEY` | backend-api-tests | Chave anon do Supabase |
| `TEST_EMAIL` | backend-api-tests | Email do usuário A de testes |
| `TEST_PASSWORD` | backend-api-tests | Senha do usuário A |
| `TEST_EMAIL_B` | backend-api-tests | Email do usuário B (testes de RLS/segurança) |
| `TEST_PASSWORD_B` | backend-api-tests | Senha do usuário B |
| `VITE_SUPABASE_URL` | frontend-e2e | URL do Supabase (Vite dev server) |
| `VITE_SUPABASE_ANON_KEY` | frontend-e2e | Chave anon (Vite dev server) |

> `TEST_EMAIL_B` e `TEST_PASSWORD_B` são opcionais: sem eles, os ~9 testes de segurança cross-user são pulados graciosamente (não falham o CI).

---

## Funcionalidades

- **Previsão de caixa** e **Previsto x Realizado** (com exportação Excel)
- **Imposto de Renda**: apoio à declaração dos investimentos
- **Notificações** no navegador e no app, e **lançamento por voz** no Android
- **Murais** (v12.0): quadros de notas estilo post-it com colunas de largura livre e arrastar-e-soltar, tabelas com total dentro da nota, busca nas notas, mural Agenda (lembretes), notas ligadas a lançamentos/objetivos/ativos e **notas soltas** com calculadora; menu lateral dividido em módulos, com estilo escolhido no Perfil

- **Contas** — CRUD de contas bancárias, cartões, investimentos e carteira. Campos de dia de fechamento e pagamento para cartões. Saldo calculado dinamicamente.
- **Categorias** — CRUD hierárquico (pai → filho). Categoria "Transferências" protegida (não pode ser excluída nem editada além de cor/ícone).
- **Lançamentos** — Receitas e despesas com suporte a recorrência (diária, semanal, mensal, anual). Escopos de edição: somente este, este e seguintes, todos. Antecipação de parcelas.
- **Transferências** — Movimentação entre contas em par atômico (débito + crédito). Suporte a recorrência.
- **Lembretes** — Avisos financeiros com data e status (pendente/concluído). Podem ser vinculados a lançamentos. Exibidos no calendário do Dashboard.
- **Assistente de Lançamentos** — Sugestão automática de categoria, conta e tipo ao digitar uma descrição, com base em lançamentos anteriores.
- **Filtros Salvos** — Conjuntos nomeados de filtros por página (Dashboard, Extrato, Relatórios), reapliáveis a qualquer momento.
- **Ocultar Valores** — Mascara todos os valores monetários na tela com persistência por usuário no banco.
- **Dashboard** — Resumo mensal, vencidos (com botão **Pagar**, a mesma baixa do Extrato — projeções pedem o valor real), próximos a vencer, evolução mensal em gráfico, saldo por conta, calendário de lembretes.
- **Relatórios** — Análise por categoria e período, exportação para Excel (.xlsx).
- **Gerenciar dados (importação/exportação)** — Importação via planilha Excel e exportação completa dos dados.
- **Objetivos Financeiros** — Criação e acompanhamento de metas com 4 tipos: **Patrimônio** (saldo-alvo em conta), **Renda Recorrente** (meta recorrente por categoria), **Projeto** (orçamento por conta) e **Evolução Anual** (% de crescimento anual por categoria). Dashboard com gráficos de progresso, evolução mensal/anual, comparativo ano a ano e histórico de revisões.
- **Investimentos** — Carteira multi-tipo (ações, FIIs, renda fixa, tesouro direto, cripto, ações/ETFs internacionais). Posições calculadas a partir do histórico de operações (compra/venda/aporte/resgate/rendimento), dividendos com Dividend Yield e Yield on Cost, avaliação de ativos por múltiplos mentores de IA, metas de alocação, snapshot mensal de patrimônio via cron.
- **Importação de Fatura de Cartão** — Upload de PDF (Nubank/C6/Inter/Itaú/MercadoPago/genérico), sandbox de revisão com classificação e matching automático contra lançamentos existentes, lançamento por item ou por categoria/grupo, com validação de que o total bate com a fatura.
- **Cartões Virtuais** — Sub-identificadores organizacionais de um cartão físico (sem limite/saldo próprio), reconhecidos automaticamente na importação de fatura.
- **Análises sobre o extrato** — Gastos recorrentes (assinaturas), comparativo de períodos, progressão anual e projeção de economia.
- **Fechamento de período** — Guarda o saldo de cada conta até uma data (pelo menos 1 ano atrás) para deixar os saldos mais rápidos; exige tudo pago até a data.
- **Relatórios e assembleias** — Análise por IA de relatórios de FIIs e de resultados de ações (CVM) e stocks/REITs (SEC), envio manual de PDF, assembleias de FIIs e e-mail de entrada para comunicados.
- **Conselho, Destaques e anúncios de proventos** — Vários mentores de IA respondem sobre um ativo; rankings e oportunidades da carteira; comunicados da CVM viram projeção no extrato.
- **Calculadoras** (Ferramentas) — Renda fixa, atualização monetária, à vista × parcelado, alugar × comprar, financeira, antecipação de parcelas e HP-12C.
- **Mascotes e Chat com IA** — Assistente conversacional com mentor escolhido pelo usuário, múltiplos provedores de IA (Claude, GPT, Gemini, DeepSeek, OpenRouter, Mistral, Cohere) com credenciais cifradas, tutorial guiado por página e um ambiente visual próprio para o tema de cada mentor.
- **Usuários agregados (conta conjunta)** — O dono convida outra pessoa por e-mail e libera, por módulo (Extrato, Objetivos, Investimentos), leitura ou leitura+escrita, e quais contas ela pode ver. O agregado troca entre "Meus dados" e "Conta de <dono>" no seletor de espaço (nunca os dois ao mesmo tempo), vê só os módulos e contas liberados (o menu esconde o resto e uma faixa avisa que há contas não compartilhadas) e pode deixar de acessar por conta própria. O dono pode definir as permissões antes do aceite, é avisado quando o convite é aceito ou o agregado sai, e pode reconvidar. A segurança é por RLS no banco; a tabela de perfil (`usuarios`) nunca é lida pelo outro lado. O dono acompanha, em **Compartilhamento → Atividade dos agregados**, tudo que os agregados criaram, alteraram ou excluíram nos dados dele (quem, quando e o que mudou). Telas: **Compartilhamento** (`/compartilhamento`) e o quadro "Convidar um agregado" no Perfil.
- **App Android** — Mesmo código React empacotado com Capacitor. Login por digital (biometria, credenciais cifradas em repouso no aparelho), sessão mais restritiva que no desktop (`sessionStorage`, auto-logout de 5min vs 15min, detecção de pause/resume nativo), e atualização OTA do bundle direto do Supabase — sem passar pela Play Store a cada release. O teclado virtual redimensiona a WebView (`@capacitor/keyboard` + `adjustResize`) e o campo digitado é trazido pra área visível; essas duas primeiras partes são nativas e exigem reinstalar o APK.
