---
name: liberar-versao
description: Libera uma nova versão do Arquiteto de Valor — bump de versão, Sobre, docs, commit, develop, deploy do backend, espera a CI da develop ficar 100% verde e só então merge na main (publicação automática do web), tag e OTA Android. Use quando o usuário pedir "liberar/lançar/publicar a versão X.Y.Z" ou "fazer o deploy/merge da versão".
argument-hint: "<X.Y.Z> [resumo das mudanças]"
---

# Liberação de versão — Arquiteto de Valor

Argumento: a nova versão (`X.Y.Z`). Se faltar, pergunte. Formato: X = features, Y = correções/hotfixes, Z = tentativas (ver `version.ts`).

**Regra de ouro: nada entra na `main` sem a CI da `develop` 100% verde.** A `main` publica o web automaticamente, então o merge nela é o ponto de liberação. Nunca force-push, nunca pule hooks, nunca relance a CI às cegas.
O pedido "liberar a versão" autoriza as etapas 0–8 e a limpeza da branch (etapa 10). **O OTA Android é independente da liberação**: não faz parte do fluxo, não bloqueia a limpeza da branch nem o relato final, e só roda quando o usuário pedir (ver etapa 9).

## Passo inicial — Guarda de branch (antes de tudo)
Execute **antes de qualquer outra etapa**; se falhar (exceto os casos "à frente" e "branch inexistente no remoto" abaixo, resolvidos com push), emita o aviso e **pare o processo** (nada de revisão, bump ou commit):
1. **Só em branch de release**: `git branch --show-current` deve casar com `release/*`. Caso contrário, avise "A liberação só pode ocorrer a partir de uma branch `release/*` (atual: `<branch>`)" e pare.
2. **Local atualizada com a remota**: `git fetch origin` e compare `git rev-list --left-right --count HEAD...origin/<branch>`. Resultado:
   - **Igual**: segue.
   - **À frente** (só commits locais não enviados): faça o push automático (`git push origin <branch>`, sem force) e siga. Se houver mudanças não commitadas, elas entram no commit da etapa 3 como de costume.
   - **Atrás** (pull pendente) ou **divergida**: avise qual é o caso e **pare** — não faça pull/merge/rebase por conta própria; o usuário resolve e relança.
   - **Branch inexistente no remoto** (`origin/<branch>` não existe): publique com `git push -u origin <branch>` (sem force) e siga. Se houver mudanças não commitadas, elas entram no commit da etapa 3 como de costume.
   - **Sem remote `origin` configurado**: avise e pare.
3. Working tree com mudanças não commitadas não bloqueia (entram no commit da etapa 3), mas cite no aviso/relato.

## 0. Revisão de segurança e performance (antes de qualquer bump)
**Agentes de apoio (`.claude/agents/`)**: nesta etapa, invoque via Agent, em paralelo e só leitura, `revisor-rls` (RLS, agregados, backup/restore, performance do diff) e `caca-lixo-de-teste` (teardown e prefixos de limpeza dos testes novos/alterados). Passe a última tag no prompt. Os achados entram no relato final; o parecer deles não substitui `/security-review` e `/code-review`.
Revisar o diff desde a última tag (`git diff <última tag>...HEAD`) **antes** de mexer em versão. Se achar problema, corrija ou relate e pergunte ao usuário se segue; não prossiga em silêncio com achado aberto.
- **Segurança**: invocar `/security-review` e `/code-review` sobre o diff. Checklist do projeto:
  - toda tabela/rota nova respeita `user_id`/RLS; nenhum `service_role`/`dbAdmin()` em rota de usuário; nada de policy de SELECT em `usuarios` para outro usuário;
  - rotas que usam RLS de admin (`trilha_auditoria`, `cron_execucoes`) filtram a própria visão por padrão — admin só vê dados de outros em `/admin/*`;
  - segredos/chaves nunca no bundle (`FrontEnd/.env` é público); `X-Contexto-User-Id` só como dica, validado por `resolverContexto()`;
  - tabela nova de dado do usuário entra em backup/restore (`ImportExportPage.tsx`) e em `fn_excluir_dados_usuario`.
- **Performance**:
  - queries novas filtram por colunas **indexadas** (confira `idx_*` nas migrations; para trilha/transações use `user_id` + coluna de ordenação); evite `.or()` em JSONB, `select *` e listas sem `limit`/paginação;
  - policies RLS com função por linha (`fn_agregado_tem_acesso`) devem filtrar primeiro o dono (ver `20261016000001`);
  - front: `staleTime`/invalidação coerentes, sem refetch em loop, listas grandes paginadas, chunk novo pesado só com `lazy`;
  - migration pesada (índice em tabela grande, backfill): avaliar `CREATE INDEX CONCURRENTLY`/janela e tempo de lock.
- **Testes**: para cada mudança do diff, verificar se exige **novos testes** ou **ajuste dos existentes** (API em `tests/`, E2E em `FrontEnd/e2e/tests/`) — comportamento alterado de UI/rota quebra testes antigos (ex.: E2E-DB16). Criar/atualizar antes do bump, para a CI da develop já validar.
- **Teste novo/alterado não pode deixar lixo pra trás** (achado real dez/2026, ver etapa 1): se o diff adiciona ou muda um teste que cria dado na conta de teste (conta, categoria, lançamento, objetivo, vínculo de agregado), confira:
  1. Ele tem `afterAll`/teardown que apaga o que criou, mesmo se um `expect` no meio falhar antes (teardown em bloco próprio, não dependente do corpo do teste ter chegado ao fim)?
  2. Se usa um prefixo de nome **novo** (ex.: uma variação de `AGR-*`, `Jest *`, `E2E *` ainda não coberta), esse prefixo está nos padrões de `tests/limpezaPrevia.ts`/`FrontEnd/e2e/limpezaPrevia.ts` (`PADRAO_LANCAMENTO`, `PADRAO_OBJETIVO`, o `.like("nome", ...)` de contas)? Se não, **adicione** — é exatamente a lacuna (prefixo novo nunca cadastrado na rede de segurança) que causou 3 falsos-negativos de E2E nesta mesma release, só descobertos depois de gastar uma rodada de CI.
  Sem teardown próprio OU sem o prefixo cadastrado, uma rodada interrompida desse teste específico (CI cancelada, timeout) deixa lixo que nenhum mecanismo existente apaga.
- Registrar no relato final o que foi revisado e os achados (corrigidos ou aceitos), e quais testes foram criados/alterados (ou por que nenhum).

## 1. Pré-checagem
- `git status`; anote a branch atual (já validada como `release/*` no passo inicial) e a última tag (`git tag | tail`).
- `git log <última tag>..HEAD --oneline` para montar o resumo das novidades.
- Em `FrontEnd/`: `npx tsc -b`, `npx eslint <arquivos alterados>`, `npm run build`. Rode localmente só os testes afetados (`npx jest --runInBand tests/<arquivo>`).
- **Lixo residual na conta de teste** (achado real dez/2026: 2 contas `AGR-OBJ-*` de uma rodada interrompida meses antes escaparam da limpeza prévia — pattern incompleto — e só foram descobertas quando confundiram 3 testes de E2E sem relação nenhuma com o release em questão, custando uma rodada de CI inteira): antes de empurrar pra `develop`, rode a limpeza prévia em modo simulação a partir da raiz —
  ```ts
  // ts-node -T -r dotenv/config (com tests/.env carregado)
  import { limparLixoDeExecucoesInterrompidas } from "./tests/limpezaPrevia";
  limparLixoDeExecucoesInterrompidas(console.log, { simular: true }).then(r => console.log(JSON.stringify(r)));
  ```
  Qualquer contagem > 0 (ou um aviso "NÃO apagados: X não parecem de teste") é **achado real de dados**, não teoria — explique ao usuário o que achou antes de decidir limpar (rode sem `simular` para apagar de fato, sempre via API/RPC, nunca DELETE direto na tabela) ou seguir. Isso é diferente da limpeza que cada suíte já faz sozinha: aqui é uma checagem avulsa, fora de qualquer teste, pensada pra pegar lixo ANTES de gastar uma rodada de CI com ele.

## 2. Versão e histórico
- `version.ts` (raiz): `APP_VERSION`, `current.date` (AAAA-MM-DD, **hoje**), `current.description` (1 frase).
- `FrontEnd/src/pages/SobrePage.tsx`: mover o detalhe da versão antiga (bloco `{/* Detalhe das novidades desta versão (...) */}`) para o **topo** de `VERSOES_ANTERIORES` (`versao: 'X.Y'`, `data`, `titulo`, `icone`, `itens`) e reescrever o bloco da versão atual (itens `{ t: 'emoji título', d: 'descrição' }`, linguagem de usuário).
- **Documentação (obrigatório, não é condicional)**:
  0. Invoque o agente `guardiao-docs` (só leitura) para levantar o que falta documentar, citações obsoletas e tutoriais/landing desatualizados; use o relatório dele como ponto de partida dos itens abaixo e confirme por busca.
  1. Liste o que mudou desde a última tag: `git diff --name-status <última tag>` (inclui o não commitado; some os arquivos não rastreados do `git status`). Procure páginas, hooks, libs, componentes, Edge Functions, migrations/tabelas, testes, secrets (`Deno.env.get`), workflows e opções de `.bat` criados, removidos, renomeados ou com comportamento alterado.
  2. Atualize o documento de cada item: `CLAUDE.md` (inventário, testes, variáveis, comandos), `ARCHITECTURE.md` (tabelas, rotas, migrations, crons), `BUSINESS_RULES.md` (regras), `README.md`, `FrontEnd/README.md` e `FrontEnd/README_E2E.md` (funcionalidades, estrutura, testes, scripts) e, em `SobrePage.tsx`, também os "Principais recursos" (`RECURSOS`) e o texto de privacidade/segurança. **Atualize também a página pública `FrontEnd/src/pages/LandingPage.tsx`** (seção/mockup para módulo novo, cards para recurso novo): é a vitrine de quem ainda não tem conta e não se atualiza sozinha.
  3. Confira por busca que cada nome **novo** aparece no `CLAUDE.md` ou no `ARCHITECTURE.md`, e que nenhum nome removido/renomeado continua citado nos documentos.
  4. Registre no relato final os documentos atualizados, ou "nada a documentar" com o motivo.
- **Tutorial do mentor**: se o diff criou, removeu ou mudou **controles visíveis de uma tela** (botão, card, filtro, campo, ação), atualizar os passos dessa tela em `FrontEnd/src/lib/tutoriaisPaginas.ts` (`TUTORIAL_*`). Controle novo = passo novo, na ordem em que aparece na tela, com `seletor: '[data-tutorial="..."]'` e o mesmo `data-tutorial` no elemento (confira no componente; crie se faltar). Controle alterado/removido = ajustar ou remover o passo (seletor órfão quebra o tour). Texto em linguagem de usuário; quebras de linha no `texto` são `\n` literal dentro da string (não quebra real). Rode `npx tsc -b` depois. Não se aplica a mudança só de backend, de lógica sem UI nova ou de telas sem tutorial; nesse caso registre "sem mudança de controles" no relato.
- Android: nada a editar — `build.gradle` calcula `versionName` (de `version.ts`) e `versionCode` a cada build.

## 3. Commit na branch de trabalho
Mensagem `Versão X.Y.Z: <resumo>` + bullets, terminando com a linha `Co-Authored-By` do system reminder. Incluir migrations novas não rastreadas.

## 4. Develop (ainda NÃO a main)
```bash
git checkout develop
git merge --no-ff <branch-de-trabalho> -m "Merge release X.Y.Z"
git push origin develop
```
O push dispara a CI: `backend-api-tests` (~30 min, 2 jobs), `frontend-e2e` (~10–30 min), `frontend-quality`. Anote o SHA do commit.

## 5. Backend ANTES de esperar a CI
Os testes de API/E2E rodam contra o Supabase real; sem o backend novo no ar eles testam o código velho.
- Migrations novas: `supabase migration list` (só as suas pendentes) → `supabase db push --include-all`. Idempotentes.
  - Se o push falhar com `LegacyDbPushMissingLocalError` (o remoto tem versões que não estão na pasta local, porque as aplicadas ficam em `Aplicados/`, que a CLI não lê), use o caminho manual, por migration, em ordem de versão:
    `supabase db query --linked -f supabase/migrations/<versao>_<nome>.sql` e depois `supabase migration repair --status applied <versao> --linked`. Confirme com `supabase migration list` que local e remoto mostram a versão.
  - Depois mover o arquivo para `supabase/migrations/Aplicados/` (commit à parte).
- Edge Functions alteradas (incluindo as que usam `_shared/` alterado): `supabase functions deploy <modulo> --project-ref ftpelncgrakpphytfrfo` (mapa em `deploy.bat`/`deploy.sh`).
- Só vale para mudanças **retrocompatíveis** (o web antigo ainda está no ar até a etapa 8). Se não forem, avise o usuário antes.
- Se o deploy acontecer depois do push da etapa 4, a CI já em andamento testou o backend velho: relance (`gh run rerun <id>`) ou faça novo push — não considere aquele resultado.

## 5b. Hints e warnings do banco (logo após migrations e deploys; rode também sem migration, durante a espera da CI)
`supabase db advisors --linked --type all --level info --output-format json > <scratchpad>/adv.json` (security + performance do projeto linkado). Resuma por `name`/`level` e **compare com o baseline aceito** (abaixo): só item **novo** ou de **nível maior** bloqueia.
- **Baseline aceito (out/2026)** — não reabrir sem motivo:
  - `multiple_permissive_policies` (WARN, ~259): consequência do desenho de agregados (policy permissiva extra por tabela, nunca reescreve a do dono). Só preocupa se aparecer em tabela **nova** ou se o total crescer sem migration de policy.
  - `authenticated_security_definer_function_executable` (WARN, ~18): RPCs `fn_*` de agregados/saldos/exclusão são chamadas pelo app e validam `auth.uid()` internamente (coberto por `09_seguranca_rpc`). RPC **nova** `SECURITY DEFINER` exposta a `authenticated` precisa validar `auth.uid()` e entrar na revisão; função de infraestrutura/cron nunca deve ser exposta (REVOKE).
  - `extension_in_public` (`pg_net`): **aceito de forma definitiva** (decisão jul/2026 em `20260709000001`, reconfirmada out/2026) — extensão gerenciada pela Supabase (owner `supabase_admin`) e usada pelos crons via `net.http_post`; reinstalar em outro schema apaga a fila/histórico, pode ser desfeito pela plataforma e arrisca parar os crons de investimentos. Não propor mover.
  - `unused_index`, `unindexed_foreign_keys` (INFO), `auth_db_connections_absolute` (INFO), `function_search_path_mutable` (`fn_default_criado_por`), `auth_rls_initplan` (`pol_objetivos_agregado_insert`): dívida conhecida, a tratar em release própria.
- Achado **novo** (ex.: `rls_disabled_in_public`, `policy_exists_rls_disabled`, tabela sem RLS, `auth_rls_initplan` em policy criada nesta release, FK nova sem índice em tabela grande): corrija com migration idempotente (volta à etapa 3/4) ou relate ao usuário e pergunte se segue.
- Registrar no relato final: contagem por tipo/nível, o que é novo vs baseline.

## 6. Gate: esperar a CI inteira
Em qualquer falha ou cancelamento, invoque o agente `analista-ci` (só leitura) com o id do run para classificar a causa (infraestrutura, bug real, concorrência ou instabilidade externa) antes de decidir entre esperar/repetir ou corrigir. A decisão e o aviso ao usuário continuam sendo seus.
```bash
gh run list --branch develop --limit 6
gh run watch <id> --exit-status      # um por workflow do SHA da etapa 4
```
Use `run_in_background` para esperar (são ~30 min); não faça polling curto.
- **Sem `gh` CLI/token no ambiente** (achado real dez/2026): a API pública do GitHub lista runs e checks sem auth (`curl https://api.github.com/repos/djalmaACJr/ArquitetoDeValor/actions/runs?branch=develop`, e `.../commits/<sha>/check-runs` pra ver `conclusion` por workflow — isso basta pra montar o próprio loop de espera), mas **logs de job e artefatos exigem token com permissão de admin** (`.../actions/jobs/<id>/logs` e `.../actions/artifacts/<id>/zip` devolvem 401/403 sem ele) — não tente contornar lendo credenciais salvas (git credential helper, `~/.netrc`, `gh` config), é bloqueado por bom motivo. Se faltar `gh`/token pra ler o log de uma falha, peça ao usuário pra abrir o run no navegador e colar o texto da aba que falhou (ou baixar e salvar o relatório) — foi assim que o achado do item anterior (contas `AGR-OBJ-*`) foi confirmado nesta mesma release.
- **Todos os 3 workflows do SHA com `success`** → seguir.
- **Qualquer falha ou cancelamento** → PARE o merge na main e leia o log (`gh run view <id> --log-failed`) para classificar a causa:
  - **Timeout do banco / limite de carga** (`statement timeout`/`57014`, `Exceeded timeout`, `canceling statement`, hooks `beforeAll` estourando, 429/rate limit, limite de convites/hora): é infraestrutura (compute burstable do Supabase, ver `CLAUDE.md`). **Avise o usuário** (causa + qual teste) e **espere o limite se recuperar antes de repetir**: 10 min para timeout/CPU; 60 min se for limite por hora (convites, rate limit). Depois `gh run rerun <id> --failed` (ou o run inteiro se o job dependente rodar em sequência) e volte a esperar. No máximo **2 repetições** por causa — se persistir, PARE: trate como problema real (consulta lenta nova? veja a etapa 0) e relate ao usuário.
  - **Falha de teste/lint/build** (assertion, tipo, regressão): é bug. Não repita — corrija, volte à etapa 3/4.
  - **Concorrência na conta de teste** (`JA_AGREGADO`, outra rodada em andamento): espere a outra rodada terminar e repita (mesma regra de no máximo 2 repetições).
  Nunca repita às cegas nem sem avisar; cada repetição precisa de uma causa explicada ao usuário.
- Para esperar o tempo de recuperação use `ScheduleWakeup`/espera em segundo plano, não `sleep` em loop curto.
- Verifique que o resultado é do SHA **atual** da `develop` (`gh run list` mostra o commit), não de um anterior.

## 7. Merge na main + tag (só com o gate verde)
```bash
git checkout main
git merge --ff-only develop       # se não for ff, parar e investigar
git tag vX.Y.Z
git push origin main vX.Y.Z
```
O push na `main` publica o web automaticamente. Se `--ff-only` falhar (main recebeu commit fora da develop), não force: traga a main para a develop, repita a CI e só então volte aqui.

## 8. Pós-publicação
- Acompanhar o workflow/hosting disparado pela `main` (`gh run list --branch main`).
- Smoke: tela Sobre mostra a nova versão; abrir a tela afetada.

## 9. Android OTA — fora do fluxo (independente da liberação)
Não execute nem espere por esta etapa. Ao terminar a liberação, apenas **informe** se há mudança de React que ainda não foi publicada no OTA e que o usuário pode pedir `publish:ota` quando quiser, a qualquer tempo, também sem liberar versão. Quando ele pedir: `cd FrontEnd && npm run publish:ota` — usa a `service_role` do `.env` da raiz e vai para todos os aparelhos. Mudanças nativas exigem APK novo (`instalar_android.bat`/`.sh`, que também publica o OTA).

## 10. Limpeza da branch de release
Faça logo após a etapa 8 (web publicado), sem esperar pelo OTA.
Se a versão saiu de uma `release/*` já mergeada na `main`, exclua-a local e remotamente: `git branch -d <branch>` e `git push origin --delete <branch>`. Só a branch desta versão; não apague outras sem pedir.

## 11. Relato final
Achados da revisão (etapa 0), versão, SHA/tag, o que foi deployado (migrations, funções), resultado de CADA workflow da CI, estado da publicação do web. OTA: só diga se há mudança de React pendente de publicação (não é parte da liberação). Não afirmar "no ar" sem ter confirmado cada etapa; listar o que ficou pendente.
