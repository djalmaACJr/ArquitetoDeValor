---
name: novo-endpoint
description: Cria uma nova Edge Function (ou nova rota numa existente) do Arquiteto de Valor seguindo o padrão do projeto — autenticar, db(req), resolverContexto para agregados, CORS, logger — com hook React Query no frontend, entrada no deploy.bat e teste Jest. Use quando o usuário pedir "criar endpoint", "nova função/módulo no backend" ou "nova rota".
argument-hint: "<modulo> [GET|POST|PUT|DELETE ...]"
---

# Novo endpoint — Arquiteto de Valor

Argumento: nome do módulo (pasta em `supabase/functions/`) e rotas. Antes de criar, **leia `ARCHITECTURE.md`** (contrato da API, camadas) e avise o usuário. Se a rota mexe em transações/transferências/agregados, leia também `BUSINESS_RULES.md`.

## 1. Decida: função nova ou rota em função existente?
Prefira estender o módulo existente (`ls supabase/functions`) se o domínio é o mesmo. Função nova só para domínio novo. Nunca crie endpoint fora de `supabase/functions/`.

## 2. Backend (`supabase/functions/<modulo>/index.ts` + `deno.json`)
Modelo: `supabase/functions/lembretes/index.ts` (CRUD simples) e `contas/` (com contexto de agregado). `deno.json` copiado do `lembretes`.
- Handler: `Deno.serve((req) => comOrigem(req, async () => { ... }))` — `comOrigem` registra a origem para CORS.
- `OPTIONS` → `corsPreFlight()`. Depois `const auth = await autenticar(req); if (auth instanceof Response) return auth;`.
- Roteamento por método + `extrairId(req, "<modulo>")` / `extrairAcao(...)`; fallback `erro("Método não suportado", 405)`.
- Cliente do banco: **`db(req)`** (JWT do usuário, RLS ativa). `dbAdmin()`/service_role só em caso administrativo ou cron — nunca para dado de usuário.
- Se o módulo é visível a agregados (Extrato/Objetivos/Investimentos): chame `resolverContexto()` (`_shared/utils.ts`) para ler `X-Contexto-User-Id` e use o `user_id` resultante nas queries; grave `criado_por` = quem digitou. Rotas de gestão pessoal (contas, categorias, import/export) **não** usam contexto. A RLS é a garantia; o header é só dica.
- Filtre sempre por `user_id` nas queries, além da RLS.
- Respostas: `json({ dados })` / `erro(msg, status)`. Erros de RLS/permissão → 403, não 400 com mensagem crua do PostgREST. Validar com helpers (`validarStatus`, `validarCor`, `camposParaAtualizar`, …); olhe `_shared/utils.ts` antes de criar helper novo.
- Datas "de hoje": `hojeBR()`/`mesCorrenteBR()`, nunca `new Date().toISOString()`.
- Operações com várias escritas que devem ser atômicas → RPC no Postgres (migration), não 2+ chamadas PostgREST.
- Logs via `_shared/logger.ts`.
- Rota de **cron**: autenticar por `x-cron-secret` e envolver em `executarComLogDeCron()` (grava em `cron_execucoes`); ver `functions/investimentos`.
- Se precisar de tabela/coluna nova → skill `nova-tabela`.

## 3. Deploy
- Adicione o módulo ao `deploy.bat` (opção numerada no menu, bloco `:label`, e no submenu `--debug`), seguindo o padrão de `lembretes`, e também à lista `MODULOS` do `deploy.sh` (Linux), com o mesmo número. Atualize a numeração citada no CLAUDE.md.
- Não faça deploy sem o usuário pedir: `supabase functions deploy <modulo> --project-ref <ref>`.

## 4. Frontend
- Hook `FrontEnd/src/hooks/useX.ts` com `useQuery`/`useMutation` usando `apiFetch`/`apiMutate` (`lib/api.ts`; resposta `{ ok, dados, erro, status }`). Chaves em `lib/queryKeys.ts`; se afetada por agregados, incorpore o uid de contexto (`useContextoUserId()`). `qc.invalidateQueries` após mutation.
- Páginas só compõem UI; tipos em `types/index.ts`. Tela nova em `pages/`, rota registrada no roteador e item de menu quando couber.
- Nunca acesse tabela de domínio direto do frontend (exceção: `arqvalor.usuarios`).

## 5. Testes
- Jest em `tests/NN_<modulo>.test.ts` (próximo número livre; padrões `CA-XXX01..`): sucesso, validação (400), sem token (401), outro usuário (RLS — ver `07_seguranca_rls`), e agregado se aplicável (`13_agregados`).
- E2E em `FrontEnd/e2e/tests/` se houver tela nova.
- Para rodar: skill `rodar-testes-api`.

## 6. Docs
CLAUDE.md (tabela de `supabase/functions/` e de testes) e `ARCHITECTURE.md` se o contrato mudou.

## Regras
- Reutilize `_shared`; não duplique lógica.
- No fim, relate arquivos criados/alterados e o que ficou pendente (deploy, testes não executados).
