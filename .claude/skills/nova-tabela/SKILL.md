---
name: nova-tabela
description: Checklist para criar uma nova tabela OU alterar uma existente (nova coluna, constraint, índice, policy) no Arquiteto de Valor — migration idempotente com RLS, policy de agregado quando aplicável, trilha de auditoria, limpeza em fn_excluir_dados_usuario, tipo no frontend e inclusão obrigatória em backup/restore. Use quando o usuário pedir "criar tabela X", "nova tabela", "adicionar coluna/campo", "novo cadastro/entidade", "guardar X no banco" ou qualquer mudança de schema em `arqvalor`.
argument-hint: "<nome_da_tabela> [descrição da tabela ou da alteração]"
---

# Nova tabela / alteração de tabela — Arquiteto de Valor

Argumento: nome (snake_case) e propósito. Se faltar, pergunte o que a tabela guarda (ou o que muda). Para **alterar tabela existente**, siga a seção "Alteração de tabela existente" no fim e use as demais seções só no que se aplicar. Antes de escrever, leia `ARCHITECTURE.md` (RLS/migrations) e, se a tabela for visível a agregados, a seção de Usuários agregados de `BUSINESS_RULES.md` — **avise o usuário que vai lê-los**.

## 1. Decisões a confirmar (pergunte só o que não for óbvio)
- É dado **do usuário** (`user_id`) ou **compartilhado** (sem dono, como cotações)? Compartilhada: SELECT para `authenticated`, escrita só por `service_role`/cron.
- Um **agregado** pode ver/editar? Em qual módulo (EXTRATO / OBJETIVOS / INVESTIMENTOS)? Tem `conta_id` (escopo de conta)?
- Entra na **trilha de auditoria** (dados financeiros: sim; preferências/cache: não)?
- Tem lógica de **saldo/progresso**? Nesse caso, trigger — nunca setado pela API.

## 2. Migration (`supabase/migrations/<AAAAMMDDNNNNNN>_<nome>.sql`)
Timestamp maior que o da última migration (veja `ls supabase/migrations supabase/migrations/Aplicados | sort | tail`). Tudo **idempotente** e no schema `arqvalor` (nunca `public`):
- `CREATE TABLE IF NOT EXISTS arqvalor.<t> (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, ..., criado_em TIMESTAMPTZ NOT NULL DEFAULT now())`. Constraints com nome (`chk_...`) criadas em bloco `DO $$ ... IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname=...)`.
- Índice em `user_id` e em toda FK (o advisor reclama de FK sem índice).
- `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` + policy do dono `USING (user_id = (SELECT auth.uid()))` — **`(SELECT auth.uid())`**, não `auth.uid()` solto (initplan, evita avaliar por linha). Policies via `DROP POLICY IF EXISTS` + `CREATE POLICY` ou `DO/EXCEPTION WHEN duplicate_object`.
- `GRANT` só o necessário a `authenticated`.
- **Agregado** (se aplicável): coluna `criado_por UUID REFERENCES arqvalor.usuarios(id) ON DELETE SET NULL` + índice + trigger `fn_default_criado_por`; policies **adicionais e permissivas** (nunca reescreva a do dono) usando `arqvalor.fn_agregado_tem_acesso(user_id, '<MODULO>', conta_id, escrita)`. O INSERT de agregado exige `criado_por = (SELECT auth.uid())`. Modelo: `Aplicados/20261004000001_agregados_fase4_investimentos.sql` e `20261029000001_hardening_advisors_741.sql`. Lembre: as policies de agregado filtram primeiro por donos com vínculo ACEITO (`20261016000001`) para não estourar `statement_timeout`.
- **Auditoria** (se aplicável): `DROP TRIGGER IF EXISTS trg_trilha_auditoria ...; CREATE TRIGGER trg_trilha_auditoria AFTER INSERT OR UPDATE OR DELETE ... EXECUTE FUNCTION arqvalor.fn_registrar_trilha_auditoria();` (exige coluna `id` e `user_id`).
- **Exclusão de conta**: `fn_excluir_dados_usuario(p_user_id)` e a feature "Limpar dados" (`functions/limpar`) precisam apagar a nova tabela — sobretudo se houver FK `RESTRICT` ou ela referenciar `contas`/`categorias` (senão o DELETE da conta/usuário quebra). Recrie a função com `CREATE OR REPLACE` incluindo a tabela (copie a versão mais recente, não a antiga).
- Funções novas: `SET search_path` fixo; `SECURITY DEFINER` só com validação explícita de `auth.uid()`; `REVOKE EXECUTE ... FROM PUBLIC, anon` quando não for pública.
- Datas: `CURRENT_DATE`/`now()` já são America/Sao_Paulo — não escreva `AT TIME ZONE`.

## 3. Backend e tipos
- Endpoint → use a skill `novo-endpoint` (ou estenda uma função existente).
- Tipo em `FrontEnd/src/types/index.ts`; enums em `FrontEnd/src/lib/constants.ts`.

## 4. Backup/Restore — OBRIGATÓRIO (regra do CLAUDE.md)
Em `FrontEnd/src/pages/ImportExportPage.tsx`:
- Tipo `XBackup` + campo opcional no `BackupPayload`.
- `fazerBackup`: coleta (via API, com `extrairLista`, log `addLog`).
- `executarRestore`: recriação com **dedup** e remapeamento de FKs (`mapaContas`/`mapaCategorias`; crie mapa novo se referenciar outra tabela restaurada).
- Lista "O backup inclui" e, se fizer sentido, escopo "Somente <tabela>" no restore.
- Avalie a exportação Excel.
- Não inclua caches derivados (ex.: `conta_fechamento` fica de fora).

## 5. Testes e docs
- `tests/07_seguranca_rls.test.ts`: usuário B não lê/edita/exclui linha do A. Se há agregado: caso em `13_agregados` (sem vínculo → nada; com vínculo sem escrita → 403/vazio).
- Teste funcional do endpoint em `tests/` (numeração por módulo).
- Atualize `CLAUDE.md`/`ARCHITECTURE.md` (schema) e `BUSINESS_RULES.md` se houver regra nova.

## 6. Aplicar
Não aplique a migration sem o usuário pedir. Quando pedir: `supabase migration list` (só as suas pendentes) → `supabase db push --include-all`. Depois mova o arquivo para `supabase/migrations/Aplicados/` se for essa a convenção em uso (confira o histórico recente).

## Alteração de tabela existente (coluna, constraint, índice, policy)
Antes de escrever, **leia a definição atual** (última migration que mexeu na tabela: `grep -rl "<tabela>" supabase/migrations supabase/migrations/Aplicados | sort | tail`) e confira o estado real; não parta da migration original.
- **Coluna nova**: `ADD COLUMN IF NOT EXISTS`. Com `NOT NULL`, dê `DEFAULT` ou faça backfill antes (a tabela tem dados em produção). FK nova → índice nele.
- **Constraint nova ou ampliada** (ex.: CHECK de enum): o nome gerado pelo Postgres pode variar; localize em `pg_constraint` por definição, dropa e recria com nome fixo (modelo: `20261127000001_inv_relatorio_manual.sql`). Confirme que as linhas existentes satisfazem a regra, senão a migration falha.
- **Tipos ENUM**: `ALTER TYPE ... ADD VALUE IF NOT EXISTS` não pode ser usado na mesma transação que usa o valor novo — separe em duas migrations.
- **Policy**: `DROP POLICY IF EXISTS` + `CREATE POLICY`. Nunca reescreva a policy de dono para acomodar agregado; adicione uma permissiva.
- **Funções/triggers que leem a tabela** (saldo, progresso de objetivos, `fn_excluir_dados_usuario`, `fn_atualizar_*`): procure usos da coluna/tabela e atualize com `CREATE OR REPLACE` a partir da **versão mais recente**.
- **Frontend**: atualize o tipo em `types/index.ts` e os formulários/hooks que a usam.
- **Backup/Restore**: a coluna nova precisa entrar em `fazerBackup`/`executarRestore` (e no tipo `XBackup`) — backup antigo sem o campo deve continuar restaurando (trate `undefined` com default).
- **Excel/import** (`ImportExportPage`) e **auditoria** (o snapshot JSONB já pega a coluna sozinho).
- **Testes**: ajuste o teste do endpoint e, se a coluna afeta isolamento/agregado, `07_seguranca_rls`/`13_agregados`.
- Remover/renomear coluna é destrutivo: confirme com o usuário e verifique todos os consumidores (Edge Functions, RPCs, frontend, backup) antes.

## Regras
- Nunca `service_role` em código de usuário; nunca policy de SELECT em `usuarios` para outro usuário.
- Relate no fim o que foi criado e **o que ficou pendente** (testes não rodados, migration não aplicada).
