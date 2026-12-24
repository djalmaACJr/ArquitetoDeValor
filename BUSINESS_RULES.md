# 📊 Regras de Negócio — Arquiteto de Valor

> Complementa [`CLAUDE.md`](./CLAUDE.md) e [`ARCHITECTURE.md`](./ARCHITECTURE.md). Foco em **o que** o sistema garante, não em **como** está implementado.

---

## 🏦 Contas

### Tipos (ENUM `tipo_conta`)

| Valor | Descrição |
|---|---|
| `CORRENTE` | Conta corrente bancária |
| `REMUNERACAO` | Conta salário / remuneração |
| `CARTAO` | Cartão de crédito |
| `INVESTIMENTO` | Conta de investimentos |
| `CARTEIRA` | Dinheiro em espécie |
| `OUTROS` | Contas que não se encaixam nos demais tipos (adicionada em `20260929000009`) |

### Campos

- `nome` — 1 a 100 caracteres, obrigatório.
- `saldo_inicial` — `NUMERIC(15,2)`, default `0`. **Para tipo `CARTAO` é sempre `0`** (backend força mesmo se cliente enviar outro valor).
- `cor` — formato hex `#RRGGBB` (validado por regex).
- `icone` — texto livre (emoji ou URL de logo).
- `ativa` — boolean (soft delete).
- `dia_fechamento` / `dia_pagamento` — `INTEGER 1..31`, opcionais. Usados pelo tipo `CARTAO`.
- `limite_credito` — `NUMERIC(15,2)`, opcional. Apenas para tipo `CARTAO` (backend zera o campo para os demais tipos). Check: `>= 0`.

### Saldo

- **Saldo atual** = `saldo_inicial` + Σ(`RECEITA`) − Σ(`DESPESA`) — provido pela view `vw_saldo_contas`. ⚠️ **Soma TODAS as transações até a data, independente de status** (`PAGO`, `PENDENTE` e `PROJECAO` contam igual). NÃO filtre por status no cálculo de saldo — isso é regra de negócio canônica e foi violada várias vezes no passado.
- Saldo é calculado, com uma única exceção: o **fechamento de período** (v7.5.0, `20261104000001`). O usuário define uma data (≤ hoje − 1 ano; `PUT /contas/fechamento`) e o banco guarda por conta, em `conta_fechamento`, o saldo até essa data (inclusive). Saldos de datas ≥ fechamento = snapshot + soma só das transações posteriores; datas anteriores continuam calculadas do zero. Snapshot é cache derivado: lançamento criado/alterado/excluído em data ≤ fechamento, ou mudança de `saldo_inicial`/`tipo` da conta, o ajusta por trigger; `PUT` com a mesma data recalcula. São 2 colunas: `saldo_fechamento` (cartão ignora PROJECAO — view e `fn_saldo_contas_ate`) e `saldo_fechamento_bruto` (todos os status — `fn_saldos_contas_ate_data`, `fn_saldo_conta_ate_data`, `fn_saldo_total_antes_de`, que hoje não aplicam a exceção de cartão). **Só fecha se TODOS os lançamentos do usuário até a data estão `PAGO`** (qualquer conta/tipo); senão `fn_fechar_periodo` levanta `FECHAMENTO_COM_PENDENCIAS` (HTTP 409) e `GET /contas/fechamento/pendencias?data=` (RPC `fn_pendencias_fechamento`, máx. 500) lista os lançamentos para editar/excluir no próprio card (reusa `DrawerLancamento`). **RV-012** (expande a RV-008): havendo fechamento, nenhum lançamento com `data <= data_fechamento` pode ser `PENDENTE`/`PROJECAO` — trigger `trg_validar_lancamento_periodo_fechado` (BEFORE INSERT/UPDATE, vale para API, transferências, import/restore e cron; só revalida quando status/data/conta mudam). O snapshot não entra em backup/restore (é derivado).
- A função `arqvalor.fn_saldos_contas_ate_data(p_user_id, p_data)` retorna saldo PAGO por conta até uma data (usada no Dashboard / Extrato). Rejeita chamada se `p_user_id <> auth.uid()` — corrigido em `20260522000002` (antes, sem essa checagem, permitia vazamento entre usuários). Desde `20261006000010` volta a ser `SECURITY DEFINER`, mas agora com autorização explícita: dono, ou agregado com vínculo ACEITO e módulo EXTRATO — e um agregado só recebe as contas liberadas a ele (o conjunto é calculado uma vez, não por linha). `fn_saldo_total_antes_de` segue a mesma regra.

### Restrições

- ❌ **Não pode excluir conta com lançamentos** (trigger `fn_bloquear_exclusao_conta`).
- ❌ **Não pode CRIAR transação em conta inativa** (trigger `fn_validar_isolamento_usuario` — INSERT, ou UPDATE com mudança de `conta_id`).
- ⚠️ Pode ATUALIZAR transação existente cuja `conta_id` está inativa **desde que `conta_id` não mude** (mudança feita em `20260505000001` — antes bloqueava qualquer UPDATE).
- ❌ Conta de um usuário **nunca** é visível para outro (RLS).

### Cartões

- Tipo `CARTAO` é uma conta como as outras, com três campos extras opcionais: `dia_fechamento`, `dia_pagamento` (`1..31`) e `limite_credito` (`>= 0`).
- `saldo_inicial` é forçado a `0` para cartão — o saldo é apenas a fatura aberta calculada pelos lançamentos.
- O formulário de novo cartão **não** mostra "Saldo inicial"; mostra "Limite de crédito" no lugar.
- ⚠️ **Exceção à regra geral de saldo**: desde `20260526000001`, contas `CARTAO` **ignoram** transações com `status='PROJECAO'` no cálculo de saldo (`vw_saldo_contas`, `fn_saldos_contas_ate_data`, `fn_saldo_conta_ate_data`) — só somam `PAGO`+`PENDENTE`. Demais tipos de conta continuam somando os 3 status igualmente (regra geral inalterada).
- Frontend usa `dia_fechamento`/`dia_pagamento` apenas para exibição/calendário (eventos de fechamento e pagamento).

### Cartões virtuais

- Coluna `contas.cartoes_virtuais JSONB` (array de `{id, sufixo, apelido}`) — **não é tabela própria**, não tem FK em `transacoes`, não tem limite/saldo próprio.
- Só relevante para `tipo = CARTAO`; demais tipos sempre recebem `[]`.
- Validação (backend e frontend, duplicada): `sufixo` — 2 a 8 dígitos numéricos; `apelido` — até 40 caracteres.
- Puramente organizacional: identifica com qual "plástico" (cartão físico ou adicional/virtual) uma compra foi feita. O parser de fatura Nubank detecta o sufixo (`•••• XXXX`) e grava `"Cartão final <sufixo>"` na `observacao` do item — mas **não há resolução automática sufixo → apelido** implementada; a intenção existe em comentário no código, não a funcionalidade.

---

## 🏷️ Categorias

### Estrutura

- Hierarquia de **2 níveis**: pai (`id_pai = NULL`) → filho (`id_pai = <pai>`).
- Não há suporte para níveis adicionais.
- `descricao` — 1 a 50 caracteres.
- `ativa` — soft delete.
- `protegida` — boolean. Quando `true`, não pode ser editada nem removida.

### Categoria "Transferências" (protegida)

- Criada automaticamente no cadastro do usuário (trigger `fn_sincronizar_usuario`).
- Marcada com `protegida = true`, sem `id_pai` (é categoria pai).
- Toda transferência usa essa categoria nos dois lados (débito + crédito).
- Subcategoria padrão: `Entre Contas`, `Reembolsos`.

### Seed inicial (no cadastro)

Categorias pai criadas automaticamente:
**Moradia · Alimentação · Transporte · Saúde · Renda · Transferências**

Cada uma com 2–4 subcategorias (ex.: Moradia → Aluguel, Condomínio, IPTU, Manutenção).

### Restrições

- ❌ Não pode excluir categoria com **subcategorias** (trigger `fn_bloquear_exclusao_categoria`).
- ❌ Não pode excluir categoria com **transações vinculadas** (trigger).
- ❌ `categoria_id` precisa pertencer ao mesmo `user_id` (trigger `fn_validar_isolamento_usuario`).
- ❌ Categoria com `protegida = true`:
  - **Somente `cor` e `icone`** podem ser alterados via UPDATE.
  - **DELETE bloqueado** (trigger `trg_proteger_categoria`).
  - Mudanças em `descricao` / `id_pai` / `ativa` são bloqueadas.
- 🔄 **Cascata de inatividade**: ao mudar uma categoria pai de `ativa=TRUE → FALSE`, todas as filhas com `ativa=TRUE` são automaticamente inativadas (trigger `trg_cascata_inativar_subcategorias`).
- ❌ Não pode CRIAR/atribuir categoria inativa a um lançamento (validação no endpoint `/transacoes`).

---

## 💰 Transações

### Tipos (ENUM `tipo_transacao`)

- `RECEITA` — entrada de valor.
- `DESPESA` — saída de valor.

### Status (ENUM `status_transacao`)

| Valor | Significado |
|---|---|
| `PAGO` | Efetivado / liquidado |
| `PENDENTE` | A pagar/receber, ainda não efetivado |
| `PROJECAO` | Projeção (estimativa, não compromisso firme) |

**Transição especial**: ao mover de `PROJECAO → PAGO`, o trigger `fn_preservar_valor_projetado` salva o valor original em `valor_projetado` (caso o usuário não tenha preenchido).

### Campos obrigatórios

- `conta_id` (válida e ativa, do mesmo usuário)
- `data` (date)
- `descricao` — 2 a 200 caracteres
- `valor` — `NUMERIC(15,2)`, **estritamente > 0**
- `tipo`
- `status` (default `PENDENTE`)

### Recorrência

#### Frequência (recebida pela API, usada apenas para calcular datas)

| Valor | Período |
|---|---|
| `DIARIA` | a cada `intervalo` dia(s) |
| `SEMANAL` | a cada `intervalo` semana(s) |
| `MENSAL` | a cada `intervalo` mês(es) — mesmo dia do mês; se o mês não tem o dia, o último dia dele (31/01 → 28/02 → 31/03) |
| `ANUAL` | a cada `intervalo` ano(s) — mesmo dia/mês (29/02 → 28/02 fora do bissexto) |

⚠️ A frequência **não é persistida no banco**. As parcelas armazenam apenas `data` calculada. Quando o usuário edita escopo `ESTE_E_SEGUINTES`, o backend infere a frequência pelo intervalo mais comum entre parcelas vizinhas (ex.: 30 dias → MENSAL/1) e, se a base é uma parcela encurtada (28/02 de uma série do dia 31), recupera o dia original (`diaAncora`, `_shared/frequencia.ts`).

#### Coluna `tipo_recorrencia` (ENUM `tipo_recorrencia`)

Indica como cada parcela é tratada:

- `PARCELA` — parcela com data efetiva (default).
- `PROJECAO` — parcela ainda projetada (data futura), pode virar `PAGO` automaticamente quando a data chega.

#### Campos vinculados (todos NULL ou todos preenchidos)

- `id_recorrencia` (UUID que agrupa todas as parcelas da série)
- `nr_parcela` (≥ 1)
- `total_parcelas` (≥ `nr_parcela`)
- `tipo_recorrencia` (`PARCELA` | `PROJECAO`)

**Constraint `chk_parcela_consistente`**: os 4 campos estão presentes ou todos `NULL`. Não pode haver mistura.

**Constraint `chk_nr_parcela_range`**: `nr_parcela <= total_parcelas`.

#### `intervalo_recorrencia` (INTEGER)

Coluna existe na tabela (`>= 1`), prevista para representar o intervalo (ex.: a cada 2 meses). **Atualmente não é persistida** pelas inserções do backend — ver "Pontos de atenção" no `ARCHITECTURE.md`.

### Edição/exclusão de recorrência

Escopo (ENUM `escopo_recorr`, recebido na querystring `?escopo=`):

| Escopo | Comportamento |
|---|---|
| `SOMENTE_ESTE` | Altera/remove apenas a parcela atual |
| `ESTE_E_SEGUINTES` | Altera/remove a atual e todas posteriores na série |
| `TODOS` | Altera/remove a série inteira |

**Quantidade de parcelas** (só em `ESTE_E_SEGUINTES`): nunca menor que a parcela editada (422). Em **transferências**, aumentar/reduzir cria ou exclui pares, contas alteradas valem para todo o escopo e as datas só são recalculadas se a data ou a frequência mudarem — tudo numa única transação (`fn_editar_serie_transferencia`). Nos **lançamentos comuns**, mudar a quantidade também é tudo ou nada (`fn_editar_serie_transacoes`). `PUT /transacoes/:id` numa perna não pode mudar `total_parcelas` (422). A frequência só é enviada quando o usuário a altera; sem ela o backend a deduz pelo intervalo mais comum entre parcelas vizinhas (mês/ano antes de semana).

**Estimativa de IR na simulação de venda** (detalhe do ativo, só exibição): ações 15% sobre o lucro, isento se as vendas do mês ≤ R$ 20 mil; FII 20%; ETF 15%; cripto em reais 15%, isenta até R$ 35 mil/mês; exterior 15% anual, sem isenção. **Resgate de renda fixa/tesouro** (só ativos em reais): um lote por aporte (FIFO), IOF antes de 30 dias e IR regressivo de 22,5% a 15%, salvo título isento.

**Default** = `SOMENTE_ESTE`.

### Antecipação de parcelas (`POST /transacoes/:id/antecipar`)

Função `fn_antecipar_parcelas`:

1. Soma `valor` das parcelas com `nr_parcela > N` (mesma `id_recorrencia`).
2. **Deleta** essas parcelas seguintes.
3. Atualiza a parcela atual: `valor = valor + soma`, `total_parcelas = N`, `valor_projetado = valor original`.

**Antecipação parcial** — `POST /transacoes/:id/antecipar` com body `{ "parcelas": [10, 11, 12] }` (nr_parcela) chama `fn_antecipar_parcelas_parcial`: soma e deleta **só** as parcelas listadas; as demais seguem intactas com a numeração original e `total_parcelas` é preservado (ex.: 3/12 vira R$ 4×; sobram 4..9 de 12). Só se todas as seguintes forem listadas o resultado é o da antecipação total (`total_parcelas = N`). `valor_projetado` mantém o 1º valor unitário em antecipações sucessivas. Erros extras: `PARCELA_INVALIDA` (inexistente/não posterior) e `PARCELAS_VAZIAS` → 400. UI: modal "Antecipar" do `DrawerLancamento` (aba "Escolher parcelas").

Erros possíveis:

- `TRANSACAO_NAO_ENCONTRADA`
- `NOT_INSTALLMENT` (não é uma parcela)
- `LAST_INSTALLMENT` (já é a última)

---

## 🔄 Transferências

### Modelo

Toda transferência é representada por **2 transações** ligadas pelo mesmo `id_par_transferencia`:

| Lado | Conta | Tipo | Categoria | Descrição |
|---|---|---|---|---|
| Débito | origem | `DESPESA` | Transferências (protegida) | `[Transf. saída] <descricao>` |
| Crédito | destino | `RECEITA` | Transferências (protegida) | `[Transf. entrada] <descricao>` |

### Regras

- ✅ `conta_origem_id ≠ conta_destino_id`.
- ✅ Ambas as contas precisam existir, pertencer ao usuário e estar **ativas** (verificado em CRIAÇÃO de transferência).
- ✅ `valor > 0`.
- ✅ `descricao` (quando informada): 2 a 200 caracteres.
- ✅ Status válido: `PAGO`, `PENDENTE`, `PROJECAO`.
- ❌ **Não pode existir só um lado** do par — endpoint cria/atualiza/exclui sempre os 2.
- ❌ Categoria de transferência é fixa — frontend/backend não devem expor a escolha.
- ❌ **Não pode excluir uma transação avulsa** que tenha `id_par_transferencia` quando a categoria é protegida — trigger `trg_bloquear_exclusao_transf_avulsa` força uso de `DELETE /transferencias/:id_par`.

### Recorrência em transferências

Quando `total_parcelas > 1` é informado, gera-se uma série inteira de pares (cada par compartilha `id_recorrencia`). Frequência aceita: `DIARIA`, `SEMANAL`, `MENSAL`, `ANUAL`.

### Atomicidade (RPC)

Criação, edição e exclusão do par (ou série, se recorrente) são atômicas via RPC `SECURITY INVOKER`, não via 2+ chamadas PostgREST separadas:

- **Criar**: a Edge Function monta em memória **todas** as linhas do par (2× por parcela, com datas/status/`id_recorrencia`/`id_par_transferencia` já calculados) e delega o INSERT inteiro para `arqvalor.fn_criar_transferencia(p_rows jsonb)` — se qualquer linha falhar (constraint/trigger/RLS), o Postgres faz ROLLBACK de tudo, sem par órfão possível.
- **Editar via `/transacoes` (1 perna)**: `PUT /transacoes/:id` — quando a transação tem `id_par_transferencia` — chama `arqvalor.fn_atualizar_par_transferencia(p_id_par_transferencia, p_campos)`, que espelha `valor`/`data`/`status`/`observacao` nas DUAS pernas num único `UPDATE`, em vez de atualizar só a linha editada. Corrigido em `20260804000001` (bug: marcar 1 perna como PAGO, ex. ao filtrar o Extrato por 1 conta do par, deixava a outra com status antigo).
- **Editar via `/transferencias` (par/série completo)**: `arqvalor.fn_atualizar_transacoes_transferencia(p_updates)` recebe um array `{id, campos}` (2, ou 2×N para série) e aplica tudo num único `UPDATE ... FROM` — substitui os 2 (ou 2×N) `UPDATE`s sequenciais que podiam deixar o par inconsistente se o 2º falhasse depois do 1º ter sucesso (`20260804000002`).
- **Excluir**: `arqvalor.fn_excluir_transferencias(p_ids)` desarma a proteção (`id_par_transferencia = NULL`) e apaga as transações do par/série numa única transação.
- Isso substitui o esquema antigo (INSERTs/UPDATEs sequenciais + compensação manual em caso de falha), que podia deixar "meio par" órfão ou divergente.

---

## 📊 Relatórios e dashboard

### Fontes

- `vw_transacoes_com_saldo` — extrato com saldo acumulado por conta (window function `OVER PARTITION BY conta_id ORDER BY data, criado_em`).

### Baixa (Pagar) no Dashboard

- O quadro **Vencidos Não Confirmados** tem o botão **Pagar** por lançamento — a mesma baixa do Extrato: `PENDENTE` → `PAGO` na hora; `PROJECAO` abre "Confirmar valor real" (o valor projetado é preservado em `valor_projetado`). Pernas de transferência não têm baixa avulsa (não há botão).

### Regras de apresentação

- Sempre baseados em **período** (mês/ano).
- Sempre filtrados por usuário (RLS).
- Despesas agrupadas por categoria pai consolidam as filhas (a view já faz `COALESCE(cat_pai.id, t.categoria_id)`).
- Exportação Excel disponível em Relatórios.

---

## 🔔 Lembretes

### Conceito

Lembretes são avisos pessoais com data, descrição e status. Podem ser avulsos ou vinculados a um lançamento futuro.

### Tabela `lembretes`

| Campo | Tipo | Notas |
|---|---|---|
| `id` | UUID | PK |
| `user_id` | UUID | FK `usuarios` (cascade DELETE) |
| `data` | DATE | obrigatória |
| `descricao` | TEXT | 1..200 caracteres |
| `status` | TEXT | `PENDENTE` \| `CONCLUIDO` (default `PENDENTE`) |
| `lancamento_id` | UUID | FK `transacoes` (cascade DELETE, nullable) |
| `criado_em` | TIMESTAMPTZ | `now()` |
| `atualizado_em` | TIMESTAMPTZ | gerenciado por trigger |

### Regras

- RLS por `user_id = auth.uid()`.
- Endpoint `/lembretes`: `GET` (listar — filtros por `?mes=`, `?ano=`, `?status=`), `POST` (criar), `PUT /:id` (atualizar), `DELETE /:id`.
- Quando `lancamento_id` é informado, o lembrete é excluído automaticamente (cascade) se o lançamento for deletado.
- Componente `ModalLembrete` e `CalendarioDashboard` exibem lembretes no Dashboard por mês.

---

## 🤖 Assistente de Lançamentos

### Conceito

Armazena "lançamentos padrão" do usuário para sugestão automática ao digitar uma descrição. Dado um prefixo, retorna o registro com descrição mais semelhante e `atualizado_em` mais recente.

### Tabela `assistente_lancamentos`

| Campo | Tipo | Notas |
|---|---|---|
| `id` | UUID | PK |
| `user_id` | UUID | FK `usuarios` (cascade DELETE) |
| `descricao` | TEXT | 2..200 caracteres |
| `categoria_id` | UUID | FK `categorias` (ON DELETE SET NULL, nullable) |
| `conta_origem_id` | UUID | FK `contas` (ON DELETE SET NULL, nullable) |
| `conta_destino_id` | UUID | FK `contas` (ON DELETE SET NULL, nullable) |
| `is_transferencia` | BOOLEAN | `DEFAULT FALSE` |
| `criado_em` | TIMESTAMPTZ | `now()` |
| `atualizado_em` | TIMESTAMPTZ | gerenciado por trigger |

### Regras

- RLS por `user_id = auth.uid()`.
- Constraint `chk_assistente_transf`: quando `is_transferencia = TRUE`, `conta_origem_id` e `conta_destino_id` são obrigatórios e distintos.
- Índice único em `(user_id, lower(descricao))` — garante unicidade case-insensitive e suporta upsert por descrição.
- Endpoint `/assistente`:
  - `GET ?q=<termo>` — busca por ILIKE `%termo%` na descrição, ordena por `atualizado_em DESC`, retorna até 5 sugestões.
  - `POST` — upsert (insert ou update) pelo par `(user_id, lower(descricao))`.
  - `DELETE /:id` — remove padrão específico.
- O frontend chama automaticamente o POST após salvar um lançamento com sucesso, para manter os padrões atualizados.

---

## 👁️ Preferências do usuário

### `ocultar_valores`

Coluna `ocultar_valores BOOLEAN NOT NULL DEFAULT false` na tabela `usuarios`.

- Controla se os valores monetários ficam mascarados na UI (Dashboard, Contas, Relatórios).
- Lido e gravado diretamente via Supabase client (schema `arqvalor`) no hook `useOcultarValores` — sem passar por Edge Function.
- Componente `BotaoOcultar` padroniza o botão Ocultar/Mostrar em todas as páginas que exibem valores.
- Migration: `20260513000001_ocultar_valores_usuario.sql`.

---

## 🔖 Filtros salvos

### Conceito

Usuário pode salvar conjuntos nomeados de filtros por página (Dashboard, Extrato, Relatórios) e reaplicá-los depois.

### Tabela `filtros_salvos`

| Campo | Tipo | Notas |
|---|---|---|
| `id` | UUID | PK |
| `user_id` | UUID | FK `auth.users` (cascade DELETE) |
| `pagina` | TEXT | identificador da página (`extrato`, `relatorios`, `dashboard`) |
| `nome` | TEXT | até 50 chars |
| `dados` | JSONB | estrutura livre por página |
| `criado_em` | TIMESTAMPTZ | `now()` |

### Regras

- RLS por `user_id = auth.uid()`.
- Endpoint `/filtros`: `GET` (listar — opcionalmente filtrado por `?pagina=`), `POST` (salvar), `PUT /:id` (renomear), `DELETE /:id`.
- Componente `FiltrosSalvosBtn` reutilizado em todas as 3 páginas.
- Gerenciamento (renomear/excluir) na tela **Perfil**.

---

## 🎯 Objetivos

### Conceito

Uma única tabela/API (`objetivos`) serve 4 tipos de meta financeira, cada um com sua fonte de dados e fórmula de progresso próprias:

| Tipo | Label na UI | O que monitora | `valor_meta` significa | Vínculo |
|---|---|---|---|---|
| `SONHO` | 💰 Patrimônio | Saldo acumulado de 1+ contas | Valor-alvo em R$ do saldo final | `contas_sonho[]` (+ `conta_id` legado) |
| `OBJETIVO` | 🎯 Renda Recorrente | Receita média por período em 1+ categorias | Valor-alvo em R$ **por período** (ex. R$/mês) | `categorias_objetivo[]` (+ `categoria_id` legado) + `frequencia` |
| `PROJETO` | 📦 (oculto na UI atual — em desenvolvimento) | Despesas em 1+ contas (orçamento) | Teto de gasto em R$ | `contas_projeto[]` (+ `categoria_id` como filtro opcional) |
| `CRESCIMENTO` | 📈 Evolução Anual | % de crescimento líquido (receita − despesa) ano a ano em 1+ categorias | Meta de crescimento anual em % | `categorias_objetivo[]` |

Campos comuns: `nome`, `descricao`, `icone`, `cor`, `data_inicio`/`data_fim` (`data_fim >= data_inicio`), `ativo` (soft delete), `valor_atingido`/`percentual`/`status` (**sempre calculados por trigger**, nunca setados pela API), `revisoes` (histórico JSON `{data, valor_meta_anterior, motivo}` a cada mudança de `valor_meta`).

`status` é sempre derivado automaticamente:
- `CANCELADO` se `ativo = false` (via soft-delete no `DELETE`).
- `ATINGIDO` se `percentual >= 100`.
- `EM_PROGRESSO` caso contrário.

### Multi-categorias / multi-contas

Os vínculos singulares originais (`conta_id` para SONHO, `categoria_id` para OBJETIVO) foram generalizados para **arrays** (`contas_sonho`, `categorias_objetivo`), permitindo agregar múltiplas contas/categorias num único objetivo (ex.: "Renda Recorrente" somando "Dividendos" + "Juros" + "Aluguéis"). Os campos singulares foram mantidos por retrocompatibilidade — o cálculo sempre prefere o array quando não vazio, com fallback para o singular.

### Saldo base (SONHO)

`saldo_base` = saldo agregado das contas monitoradas **no dia anterior à `data_inicio`** do objetivo. A partir dele:
- `valor_atingido = saldo_atual − saldo_base` (crescimento desde o início do objetivo, não saldo absoluto).
- Denominador do `percentual` = `valor_meta − saldo_base` (quanto falta crescer no total).
- A view expõe `crescimento_mensal_necessario` = `(valor_meta − saldo_base − valor_atingido) / meses_restantes` — exibido em destaque na tela de detalhe.

### Cálculo de OBJETIVO (renda recorrente)

`valor_atingido` = **média por período** das receitas das categorias monitoradas (não o total acumulado) — dividido pelo número de períodos decorridos conforme `frequencia` (`MENSAL`, `ANUAL`, `SEMANAL` contam o período corrente mesmo que parcial; sem frequência ou `DIARIA` usa o total direto). Isso torna `valor_atingido` diretamente comparável a `valor_meta` (ex.: meta de R$3.000/mês).

### Cálculo de CRESCIMENTO — evolução do método (YoY/YTD/NET)

Não são 4 métricas diferentes, mas melhorias sucessivas na mesma fórmula, aplicadas em migrations sequenciais:
1. **Ano-base fixo** (v1): compara ano corrente vs. o primeiro ano do objetivo — fica desatualizado com o tempo.
2. **YoY** (Year-over-Year): compara ano corrente vs. o ano **imediatamente anterior**.
3. **YTD** (Year-to-Date): quando o ano corrente está incompleto, compara contra o **mesmo trecho de calendário** do ano anterior (offset de dias desde 1º de janeiro, robusto a ano bissexto).
4. **NET** (líquido): soma receita − despesa da(s) categoria(s), não só receita — necessário para categorias de investimento com entradas e saídas.
5. **COMP_YTD**: corrige assimetria remanescente — corta o ano de comparação em `CURRENT_DATE` também, tornando os dois períodos comparados estritamente proporcionais.

✓ **Corrigido em 07/08/2026** (`20260806000006_crescimento_comp_ytd_reconciliado.sql`, AUD-03): a migration `20260605000001_sonho_saldo_base.sql`, ao reescrever as funções de cálculo para adicionar `saldo_base` ao SONHO, tinha reintroduzido — sem intenção — a versão **v1** (ano-base fixo, só receita, sem YTD) do bloco CRESCIMENTO, descartando as melhorias 2–5. Isso fazia `objetivos.valor_atingido`/`percentual`/`status` (card da listagem + RPC de sincronização) divergirem do que `ObjetivoDetalhe.tsx` recalculava no client a partir das transações brutas (versão completa YoY+YTD+NET). A migration de reconciliação recria as duas funções (`fn_atualizar_progresso_objetivo` / `fn_calcular_progresso_objetivo`) unindo `saldo_base` (SONHO) com COMP_YTD (CRESCIMENTO) — banco e tela agora calculam a mesma fórmula.

### Endpoints e sincronização

- `GET /objetivos` (filtros `tipo`/`status`/`ativo`), `GET /objetivos/:id` (inclui `progresso` = snapshots de `objetivos_progresso`), `POST /objetivos`, `PUT /objetivos/:id`, `DELETE /objetivos/:id` (soft — só `ativo=false`).
- `POST /objetivos/sincronizar-progresso` — RPC `fn_sincronizar_progresso_objetivo`, recalcula todos os objetivos ativos do usuário em massa e grava snapshot do dia.
- Snapshots diários (`objetivos_progresso`) alimentam o gráfico de histórico na tela de detalhe (`HistoricoProgresso`, hoje só exibido para SONHO/PROJETO — OBJETIVO/CRESCIMENTO têm visões próprias mais ricas).

---

## 💹 Investimentos

### Conceito e tipos de ativo

Carteira de investimentos com tipos: `ACOES`, `ETF`, `FII`, `REIT` (fundos imobiliários dos EUA), `STOCKS` (ações internacionais), `ETF_INTERNACIONAL`, `RENDA_FIXA`, `CRIPTOMOEDAS`, `TESOURO_DIRETO` (ENUM `tipo_ativo_inv`).

### Modelo posição = soma das operações

Desde a migration de baseline (`20260623000001`), **a posição nunca é editada diretamente em regime normal** — ela é sempre recomputada a partir de todas as suas `inv_operacoes` (função `recomputarPosicao`, na Edge Function, não trigger de banco):

- `COMPRA`/`APORTE`: soma quantidade e custo (afeta preço médio).
- `VENDA`/`RESGATE`: abate quantidade ao preço médio corrente.
- `RENDIMENTO` (só cripto): soma quantidade **sem** alterar custo — dilui o preço médio, e o ganho aparece como valorização.
- `DIVIDENDO`: não altera a posição.
- Operações com `data_operacao` futura são ignoradas no recálculo (não afetam o saldo atual).
- Ao final: grava `quantidade`, `preco_custo` (média), `data_compra` (1ª compra/aporte) e `status` (`ATIVA` se `qtd>0`, senão `ENCERRADA`).
- Posições de `RENDA_FIXA`/`TESOURO_DIRETO` com `rf_vencimento` já passado são **fechadas automaticamente** (gera um `RESGATE` na data de vencimento) a cada snapshot, sem ação do usuário.

### Dividendos ↔ Extrato

Cada `inv_dividendos` pode gerar uma transação `RECEITA`: `status='PROJECAO'` se `data_pagamento > hoje`, senão `PAGO`. A categoria vem de `inv_tipos_dividendo.categoria_id` — **obrigatória**, sem categoria mapeada o lançamento é bloqueado (409). Ativos em moeda estrangeira: valor convertido via PTAX antes de gravar. `POST /dividendos/:id/confirmar` reconcilia `PROJECAO → PAGO` preservando `valor_projetado`.

### DY (Dividend Yield) e YoC (Yield on Cost) — "padrão investidor10"

Cálculo da rota `/investimentos/ranking`:
- Janela: **trailing 12 meses-calendário até hoje** (exclui projeções futuras), mantendo só os 12 mais recentes.
- Para cada mês, usa o `valor_por_cota` (rate) gravado em `inv_dividendos`; quando ausente, estima dividindo o valor recebido pela quantidade que o usuário tinha na data (reconstruída via replay de todas as operações).
- **Fusão de duas fontes por data de pagamento**: `inv_dividendos` (o que o usuário efetivamente recebeu) + `inv_proventos_fundo` (cache do histórico do fundo inteiro, cobre meses **sem posse** — essencial para ativos comprados há menos de 12 meses). Na mesma data, usa o maior rate.
- `rate12m = Σ rate` dos 12 meses.
- **DY** = `rate12m × quantidade_atual ÷ valor_de_mercado × 100`.
- **YoC** = `rate12m × quantidade_atual ÷ valor_de_custo × 100`.
- Também expõe `dy_real`/`yoc_real` (dividendos efetivamente recebidos ÷ mercado/custo) e `posse_12m` (indica ao frontend quando "projetado" ≠ "real" por posse menor que 12 meses).

### P/VP e dados da CVM (FII)

**P/VP** (preço ÷ Valor Patrimonial por cota) é sempre **calculado no frontend** (`precoAtual(l) / l.meta.fii_vp`, `QuadroTipoAtivos.tsx`/`DetalheInvestimentoPage.tsx`) — nunca persistido; o que fica salvo é só o VP (`inv_ativos.fii_vp`).

Nem brapi nem Yahoo trazem fundamentos de FII brasileiro (book value por cota não existe como campo pra esse tipo de ativo nesses provedores) — o **único dado público e oficial** disponível é o Informe Mensal da CVM. Implementado em `cvm.ts`, com **DUAS fontes** (o app não distingue FIAGRO de FII no schema — `tipo_ativo` só tem `FII` — mas a CVM trata como categorias separadas, com datasets/formato/escala diferentes):

- **FII** (`dados.cvm.gov.br/dados/FII/DOC/INF_MENSAL/DADOS/inf_mensal_fii_<ANO>.zip`) — ZIP **anual**, acumula 1 linha por fundo a cada mês que reportar durante o ano, em 2 CSVs (`;`, **Latin-1**, não UTF-8): `inf_mensal_fii_geral_<ANO>.csv` (`CNPJ_Fundo_Classe`, `Codigo_ISIN`, `Segmento_Atuacao`, `Mandato`) e `inf_mensal_fii_complemento_<ANO>.csv` (`Valor_Patrimonial_Cotas`, `Total_Numero_Cotistas`, `Percentual_Dividend_Yield_Mes` — **em fração**, ex. `0.0084` = 0,84%, convertido ×100 na gravação).
- **FIAGRO** (`dados.cvm.gov.br/dados/FIAGRO/DOC/INF_MENSAL/DADOS/inf_mensal_fiagro_<ANOMES>.zip`) — ZIP **mensal** (não anual), 1 CSV combinado por mês (geral+complemento juntos): `CNPJ_Classe` (⚠️ nome de campo diferente do FII), `Codigo_ISIN`, `Classificacao_Autorregulada` (mapeado pra `fii_mandato`; sem equivalente a `Segmento_Atuacao` → `fii_segmento` fica `null`), `Valor_Patrimonial_Cotas`, `Numero_Cotistas`, `Dividend_Yield_Mes` (⚠️ **já em %**, ex. `1.18` = 1,18% — **sem** ×100, escala diferente do FII, confirmado contra dado real de SNAG11/Suno Agro). Fundos atrasam a entrega ~1 mês — busca os últimos 4 meses disponíveis (lista o diretório pra descobrir quais existem) e funde, pegando o mais recente por fundo.
- Por fundo, usa sempre a linha de **maior `Data_Referencia`** e, empatada, **maior `Versao`** (retificação do mesmo mês) — em ambas as fontes.
- **Ticker → CNPJ**: a CVM identifica fundos por CNPJ, não pelo código de negociação B3. A ponte é o `Codigo_ISIN` (formato `BR<4 letras>CTF<dígito>`) — as 4 letras centrais SÃO a raiz do ticker B3 (`BRMXRFCTF008` → `MXRF11`, `BRSNAGCTF000` → `SNAG11`, confirmado contra dado real). Convenção estável (B3/CVM coordenam a emissão do ISIN), sem tabela de mapeamento própria. FII tem prioridade sobre FIAGRO em caso de colisão de raiz (não deveria acontecer — tickers B3 são únicos).
- **Prioridade**: a CVM **sempre sobrescreve** um `fii_vp` digitado manualmente quando encontra o fundo (`fii_vp_origem` vira `'CVM'`) — só fica `'MANUAL'` permanentemente pra fundos fora da cobertura das duas fontes (muito novo, sem negociação, etc.).
- **Gatilhos**: cron semanal `cvm-fii-cron` (todos os usuários, todos os FIIs — ver ARCHITECTURE.md § Cron jobs) + busca síncrona best-effort no cadastro de um FII novo (`POST /investimentos/ativos`, pra não esperar até 7 dias pelo 1º valor). Edição de um FII já existente (PUT) **não** dispara busca síncrona — só marca `fii_vp_origem='MANUAL'` quando o usuário mexe no campo; a atualização de verdade vem do cron semanal seguinte.
- Cache em memória do processo da Edge Function (TTL 1h) evita rebaixar/parsear o ZIP a cada FII cadastrado em sequência.

### Cotação zerada na fonte (liquidação/suspensão)

Yahoo/brapi devolvem `regularMarketPrice = 0` para fundo que deixou de negociar (caso RBRR11, nov/2026: preço travado em 63 com volume 0 e depois 0). `precosBrapi`, `precoAtualYahoo` e os fallbacks de cache de `resolverPrecosAtuais` tratam **preço ≤ 0 como "sem cotação"** — o ativo mantém o último preço válido em vez de zerar o patrimônio.

### Rentabilidade mensal e com proventos

Cálculo puro em `investimentos/desempenho.ts`. Ganho do mês = valor atual − anterior − **fluxo**, onde o fluxo é o valor das operações do período (BRL na data); só quando elas não explicam a mudança de quantidade vale a estimativa Δqtd × preço médio. % do mês = ganho ÷ (valor anterior + aporte). Em Destaques › Posições no lucro, **Variação** = preço contra o custo e **Rentabilidade** = composta mês a mês com proventos (`rentabilidade_com_proventos_pct` do ranking), que define lucro/prejuízo.

### Recomendação "Comprar?"

`recomendacaoCompra` (`lib/questionarioAtivos.ts`) compara a nota e o peso do **ativo** na carteira com a fatia ideal dele (meta do tipo rateada pela nota, `idealPorAtivoDoTipo`). A alocação do tipo não entra. **Comprar**: nota > nota de corte e % carteira < % ideal. A nota de corte é pessoal (Configurações › Regra de compra, `usuarios.inv_nota_corte_compra`, 0–10; vazia = 5,5). **Aguardar**: nota < 5 (ou < corte, se o corte for menor que 5) ou % carteira > % ideal. **Neutro**: os demais. Comparação com 2 casas; sem nota ou sem meta, sem recomendação. Vale para a lista, a página do ativo e as Oportunidades de compra (valor sugerido = fatia ideal − valor atual).

### Preço Teto (Bazin) e Valor Justo (Graham) — Ações

Dois indicadores de valuation exclusivos de `tipo_ativo = 'ACOES'`, com fontes de dado (e por isso escopo de implementação) **completamente diferentes**:

- **Preço Teto** (método Bazin): **dividendo anual médio por ação/unit dos últimos 5 anos fechados ÷ 6% fixo**. Empresa listada há menos tempo divide pelos anos completos. Fonte: Yahoo (`bazin.ts`), gravado em `inv_ativos.acao_dpa_medio`/`acao_dpa_anos` no cadastro e pelo cron `cvm-acoes-mensal` (também para units). Lista e página do ativo usam a mesma conta (`lib/precoTeto.ts`); `null` sem dado ou sem dividendo no período. Não depende dos proventos lançados pelo usuário.
- **Valor Justo** (fórmula de Graham): `√(22,5 × LPA × VPA)`. **Calculado e persistido pelo backend** (`inv_ativos.acao_valor_justo`) a partir de `acao_lpa`/`acao_vpa`, únicos campos que precisam de uma fonte de fundamentos nova — implementado em `cvmAcoes.ts`, mesmo padrão de `cvm.ts` (FII), mas com datasets diferentes da CVM:
  - **FCA** (`dados.cvm.gov.br/dados/CIA_ABERTA/DOC/FCA/DADOS/fca_cia_aberta_<ANO>.zip`) — ZIP anual: `fca_cia_aberta_valor_mobiliario_<ANO>.csv` (`CNPJ_Companhia`, `Codigo_Negociacao`, `Mercado`) é a **ponte ticker → CNPJ** (papel equivalente ao Código ISIN do FII) — dedup pela linha mais recente por `Codigo_Negociacao`, filtrando `Mercado = 'Bolsa'`.
  - **FRE** (`dados.cvm.gov.br/dados/CIA_ABERTA/DOC/FRE/DADOS/fre_cia_aberta_<ANO>.zip`) — ZIP anual (~8MB comprimido): `fre_cia_aberta_capital_social_<ANO>.csv` (`CNPJ_Companhia`, `Tipo_Capital`, `Quantidade_Total_Acoes`) dá o nº total de ações usado como denominador de LPA e VPA, preferindo `Tipo_Capital = 'Capital Emitido'` (fallback: Integralizado, depois Subscrito — a Sanepar não declara Emitido; MBRF tem CNPJ fixo em `CNPJ_POR_RAIZ_EXTRA`, pois o FCA não traz o ticker novo) (ações realmente em circulação — outros valores do dataset, como `'Capital Autorizado'`, são só teto estatutário). ⚠️ **Corrigido em out/2026**: a CVM removeu de vez a seção "Capital Social" do FCA (`fca_cia_aberta_capital_social_<ANO>.csv` não existe mais, não foi renomeada/movida) — essa informação migrou pro FRE, fonte atual. Ver nota em `cvmAcoes.ts`.
  - **DFP + ITR** (`dados.cvm.gov.br/dados/CIA_ABERTA/DOC/{DFP,ITR}/DADOS/`) — **revisado na 7.8.0** (auditoria nov/2026 com dados reais: o cálculo anterior dava R$ 0,08 para PETR4). O cálculo vive em `fundamentosAcao.ts` (puro, testado em `fundamentosAcao.test.ts`); `cvmAcoes.ts` só baixa e roda o cron. Regras:
    - **Escala**: `VL_CONTA` vem em **MIL** em ~98% das linhas (`ESCALA_MOEDA`) — sempre multiplicar por 1000. Era o erro que deixava LPA/VPA/Graham ~1000× menores.
    - **Lucro** = atribuído aos **controladores** (conta de 3º nível `3.xx.01` cuja descrição é "Atribuído a Sócios da Empresa Controladora"), não o consolidado; fallback pro consolidado. **PL** = PL total (conta de 2º nível "Patrimônio Líquido…") **menos** a participação de não controladores. Tudo localizado pela **descrição**, não por código fixo: **bancos** têm outro plano de contas (lucro = `3.09`, PL ≠ `2.03` — a 2.03 deles é "Passivos Financeiros").
    - **Lucro dos últimos 12 meses (LTM)** = DFP do último exercício − ITR do mesmo acumulado do ano anterior (`PENÚLTIMO`) + ITR acumulado do ano corrente (linha de **menor** `DT_INI_EXERC`, não o trimestre isolado); só vale se o ITR começa logo após o exercício da DFP, senão usa o exercício anual. PL vem do balanço mais recente (ITR, senão DFP). `acao_fundamentos_referencia` = data-base usada. DFP: ano-1, com fallback ano-2; ITR: ano corrente (ausente em jan–abr).
    - **Ações**: total de ações do FRE (sempre em unidades) × (1 − tesouraria/integralizado) — a fração vem de `composicao_capital` (DFP/ITR), **invariante à escala** porque essa tabela vem em milhares para várias empresas (Vale, Itaú) e em unidades para outras (BB), sem coluna de escala.
    - **Units** (`acoes_subtipo = 'UNIT'` ou ticker `…11`: TAEE11, KLBN11, SANB11…) **não são calculadas**: LPA/VPA "por ação" não vale por unit (a proporção ON/PN varia) — o usuário informa LPA/VPA à mão.
    - Os CSVs grandes (ITR BPP ~56 MB) são **descompactados em fluxo** (o CSV nunca fica inteiro na memória), filtrando só os CNPJs de interesse, para caber na memória da Edge Function.
  - `Valor Justo = null` quando LPA ou VPA `<= 0` (Graham não se aplica a empresa no prejuízo/patrimônio líquido negativo) — fórmula centralizada em `calcularValorJustoGraham()`, reusada pelo cron E pela edição manual de LPA/VPA em `ativos.ts`, pra nunca haver 2 jeitos de calcular a mesma coisa divergindo.
  - Graham subestima empresas de alto crescimento/pouco patrimônio (ex.: WEGE3, ABEV3) e superestima as de alto ROE com patrimônio grande — é a natureza da fórmula (retorno sobre o patrimônio contábil), não bug de dados.
  - **Prioridade/gatilhos**: mesmo padrão do FII — CVM sempre sobrescreve LPA/VPA digitados manualmente quando encontra a empresa (`acao_fundamentos_origem` vira `'CVM'`); cron mensal `cvm-acoes-cron` (todos os usuários, todas as ações — ver ARCHITECTURE.md § Cron jobs) + busca síncrona best-effort no cadastro de uma ação nova; PUT não dispara busca síncrona, só marca `'MANUAL'`.
  - Cache em memória do processo (TTL 1h, mesmo motivo do FII).

### Renda fixa — taxa escalonada por faixa de valor (`rf_limite_faixa`/`rf_percentual_indice_2`)

Alguns CDBs pagam um percentual do índice até um valor aplicado e outro percentual (normalmente menor) sobre o excedente — ex.: "até R$10.000 rende 120% do CDI; acima disso, 100% do CDI". Só se aplica a `RENDA_FIXA` (não Tesouro) pós-fixado "% do índice" (`rf_indexador=POS_FIXADO` com `rf_percentual_indice` preenchido) — não existe no modo aditivo ("índice + spread") nem em prefixado/híbrido. Os dois campos são tudo-ou-nada (constraint `chk_inv_ativos_rf_faixa_par` + validação espelhada em `validarFaixaRF`).

**Cálculo progressivo (tipo IR)**, não "tudo-ou-nada": `valorRFPosicoes` (`mercado.ts`) ordena os **lotes** (linhas de `inv_posicoes`, não operações individuais) por `data_compra`, mantém um total acumulado dos lotes anteriores e divide CADA lote entre a parte que ainda cabe na 1ª faixa e o excedente — cada parte compõe juros a partir da `data_compra` do próprio lote, com `rf_percentual_indice` (parte 1) e `rf_percentual_indice_2` (parte 2).

⚠️ **Ressalva conhecida**: a divisão é feita por **lote de posição** (`inv_posicoes`), não por operação individual. Como uma posição normalmente agrega TODOS os aportes numa única linha (uma `data_compra` e um `valor_custo` blendados — ver "Modelo posição = soma das operações" abaixo), múltiplos aportes ao longo do tempo que permaneçam na mesma posição contínua são tratados como um único lote datado do 1º aporte — o excedente sobre o limite só reflete corretamente a data real de cada depósito quando cada aporte cria/reabre uma posição própria. Para o caso comum (1 aplicação única, ou uma posição inteiramente resgatada e reaberta a cada novo aporte) o cálculo é exato.

Editar `rf_limite_faixa`/`rf_percentual_indice_2` de um ativo já existente dispara o mesmo recálculo de histórico (`rebuildHistoricoRF`) que mudar indexador/taxa/vencimento.

### Renda Fixa / Tesouro Direto — valor de mercado

Não usa cotação externa — é **derivado do indexador**: `PREFIXADO` usa juros compostos pela taxa fixa; `POS_FIXADO` usa a série mensal do índice (CDI/SELIC/IPCA via SGS do BCB) × `rf_percentual_indice`; `HIBRIDO` compõe a série do índice com o spread (`rf_taxa_fixa`) mês a mês. Para `TESOURO_DIRETO` prefixado/IPCA+, prioriza **marcação a mercado** via `cotacoes_tesouro` (PU); sem PU disponível, cai para a acumulação por índice. Após o vencimento, o valor fica congelado na data de vencimento.

**Títulos "com Juros Semestrais" (NTN-F/NTN-B tradicional) e o reset do juros-sobre-juros**: quando o PU de marcação a mercado está disponível (caso normal), ele já é o preço real de mercado — cai sozinho no dia do cupom, sem precisar de tratamento especial. Só no **fallback** (acumulação por índice, usado quando falta PU pro título/mês) é que isso importava: a série `valorRFAcumulado`/`valorRF` aceita um `datasReset` opcional (datas de cupom já pago, vindas do mesmo CSV do STN usado pro provento — `datasCupomParaAtivo` em `mercado.ts`) e reinicia a composição de juros no cupom mais recente dentro da janela — sem isso, o fallback continuava compondo sobre um valor que já tinha sido pago em dinheiro, inflando a posição (achado real, ago/2026).

**Provento do cupom semestral**: diferente de ações/FII (busca por ticker via B3), o cupom do Tesouro vem de um CSV público único do STN (Tesouro Transparente, dataset "Resgates do Tesouro Direto" → recurso "Pagamento de Cupom de Juros") casado contra TODOS os ativos `TESOURO_DIRETO` "com Juros Semestrais" de uma vez — sem chamada HTTP por ativo, sem rate limit de fonte externa. Só processa eventos com `data_resgate >= hoje` (nunca retroativo — cupons já pagos o usuário lança/lançou na mão; o CSV do STN tem defasagem de alguns meses, reconciliar pra trás arriscaria sobrescrever correção manual). `tipo_dividendo`: procura um tipo do usuário com "tesouro" no nome (`ILIKE`), priorizando o que tiver categoria mapeada — não há um tipo "Tesouro" seedado por padrão como os 4 de ações/FII (`trg_seed_tipos_dividendo`), o usuário cria o seu.

### Rendimento de cripto

`inv_ativos.cripto_rendimento_aa` (%a.a.) modela yield (ex.: USDC) como **crédito de tokens a custo zero**: cada execução de `provisionarRendimentoCripto` (manual via `POST /rendimento-cripto` ou cron `rendimento-cripto-cron`) **apaga e reconstrói do zero** as operações `RENDIMENTO` da posição, materializando **sempre em blocos semanais** (mesmo que `cripto_rendimento_periodicidade` seja DIARIA/MENSAL — essa configuração só afeta a base de composição da taxa dentro do bloco, não a frequência de lançamento), com juros compostos: `tokens = qtd_no_início_do_bloco × ((1 + taxa×dias_periodicidade/365)^(dias_bloco/dias_periodicidade) − 1)`. Início = maior entre a 1ª compra/aporte e `cripto_rendimento_inicio` (se configurado e posterior). Não gera provento/dividendo — o ganho aparece só como valorização (mais tokens × preço).

### Data COM de proventos (aviso de login + calendário)

"Data COM" é a última data em que o investidor precisa ter o ativo em carteira pra ter direito ao próximo provento anunciado (depois dela o papel negocia "ex"). Capturada junto com o resto do provento no cron `dividendos-cron-br` (fonte B3, mesmo endpoint já usado pra `paymentDate`/`rate`/`label` — ver `B3CashDividend`/`mapearCashDividends` em `dividendos.ts`) e persistida em `inv_dividendos.data_com` (nullable — proventos antigos/manuais não têm).

⚠️ **Nome de campo assumido, não verificado ao vivo**: `B3CashDividend.lastDatePrior` é o nome de campo mais provável pra essa data no JSON bruto da B3 (convenção usada por scrapers públicos do mesmo endpoint), mas não há como confirmar a partir de ambiente sem acesso a `sistemaswebb3-listados.b3.com.br`. Best-effort: se o nome real for outro, `data_com` fica sempre `null` silenciosamente — nunca quebra o provento em si (mesmo padrão de tolerância a fonte externa do resto do módulo).

Dois avisos de login, montados em `AppLayout.tsx` (mesmo canto/estilo de `NovidadesProventos`, empilhados):
- **Novidade de proventos** (já existente, `NovidadesProventos`/`useNovidadesProventos`): passou a exibir a Data COM junto com a data de pagamento quando a fonte a devolve — sem mecanismo novo, só um campo a mais no payload (`inv_dividendos_novidades`).
- **Data COM próxima** (novo, `AvisoDataComProxima`/`useAvisosDataCom`): avisa quando algum ativo com posição ativa tem Data COM nos próximos **7 dias corridos** (`DIAS_JANELA`), a partir de proventos ainda em `PROJECAO`. "Visto" é um **conjunto de chaves** `"ticker|data_com"` (`usuarios.datacom_avisos_vistos`, JSONB) — não um timestamp único como `cron_avisos_vistos_em`, porque o conjunto de ativos "na janela" muda todo dia (itens saem quando a data passa, outros entram); dispensar funde as chaves exibidas no momento e poda as que já passaram da data.
- **Anúncios de proventos de ações via CVM (IPE)** (`anunciosProventos.ts` + `anuncioProvento.ts`, job `anuncios-proventos-diario`, 08:20 BRT): o cadastro da B3 (fonte do `dividendos-br-diario`) pode levar 8+ dias para refletir um provento anunciado (Petrobras, nov/2026: Fato Relevante em 23/11, Data COM 07/12, pagamento 23/12 — a B3 ainda não tinha o evento em 01/12). O job lê o dataset IPE da CVM, casa o CNPJ das companhias da carteira (ponte ticker→CNPJ do FCA, a mesma de `cvmAcoes.ts`), baixa o PDF dos Fatos Relevantes/Avisos/Comunicados com assunto de remuneração e extrai **valor por ação, Data COM e pagamento** (`extrairProvento`, puro, testado em `tests/15_anuncio_provento.test.ts`). Cache compartilhado em `inv_anuncios_proventos` (sem `user_id`, fora de backup/limpeza).
  - **Provisiona `PROJECAO` no extrato só quando é inequívoco**: valor por ação único (se o documento traz dois valores — ex.: JCP + dividendo — não lança nada), tipo único (`Dividendos` ou `JSCP`, mesmos nomes do fluxo B3), pagamento futuro e posterior à Data COM, e categoria mapeada para o tipo. Usa `upsertDividendoProvisionado`, então aparece em "Proventos provisionados" e dispara "Data COM próxima".
  - **Só CRIA, nunca altera**: se o MESMO evento já está lançado (da B3, de execução anterior ou pelo usuário), pula — "mesmo" = mesma data de pagamento, ou pagamento a ≤5 dias com valor por cota praticamente igual (±2%). Proximidade sozinha não basta: eventos distintos do mesmo tipo podem pagar com dias de diferença (PETR4: extraordinário 23/12 × ordinários 21/12). A criação usa `semTolerancia` em `upsertDividendoProvisionado`, para nunca "adotar" a projeção vizinha de outro evento. Quando a B3 publicar o evento, o `dividendos-br-diario` reconcilia a projeção (mesma chave ativo+conta+tipo+data) e este job não volta a mexer — evita oscilar o valor entre as duas fontes. O valor é por ação igual para todas as classes (ON/PN); a B3 corrige depois se diferir.
  - **Não inequívoco → aviso informativo** (`AvisoAnuncioProvento`/`useAnunciosProventos`, `GET /investimentos/anuncios-proventos`): título + link do documento, sem lançar nada. "Visto" = array de protocolos em `usuarios.anuncios_proventos_vistos`. `Protocolo_Entrega` do IPE é **texto** (ex.: `009512IPE231120260140470306-42`), não número.
  - Só ações BRL; FIIs seguem por Fundos.NET (plano 8.0). O segredo do Vault `edge_url_anuncios_proventos_cron` é criado pela própria migration (idempotente).

No calendário do Dashboard (`CalendarioDashboard`), a Data COM de proventos do mês exibido aparece como uma marcação própria (dot dourado `#eab308`), com ativo + valor projetado no painel de detalhe do dia — mesmo padrão de extensão de `diasNegativos`/`ultimasParcelas` (prop `Map<data, T[]>`, calculada em `DashboardPage.tsx` a partir de `useDividendos`).

### Avaliação de ativos por mentores de IA

- Cada ativo tem um **questionário por tipo** (`inv_questionarios`, custom por usuário, ou um padrão estático embutido no frontend), com perguntas por critério (`FUNDAMENTOS`, `CRESCIMENTO`, `DIVIDENDOS`, `VALUATION`).
- **FII também é segmentado por `fii_categoria`** (Tijolo/Papel/FoF/Desenvolvimento/FIAGRO/Outro — set/2026): um FII de Papel (CRI/CRA) e um de Tijolo (imóveis físicos) têm riscos opostos, então cada categoria tem suas próprias perguntas específicas (`PERGUNTAS_FII_POR_CATEGORIA` em `questionarioAtivos.ts`), além de 1 pergunta comum a todas (P/VP). `inv_questionarios` ganhou a coluna `fii_categoria` (`TEXT NOT NULL DEFAULT ''`, chave única `user_id, tipo_ativo, fii_categoria` — string vazia em vez de enum nullable de propósito, pra não quebrar `ON CONFLICT`: NULL nunca "colide" numa constraint UNIQUE). `''` é o custom **genérico** de FII (vale para qualquer categoria sem override); uma categoria concreta sobrepõe só os ativos daquela categoria. Resolução em `useInvQuestionarios.questionarioEfetivo(tipo, perfil, pesos, fiiCategoria)`: custom da categoria exata → custom genérico → padrão estático (que já monta o bloco certo pela categoria, caindo em `OUTRO` se a categoria do ativo não for reconhecida). Rotas `GET/PUT/DELETE /investimentos/questionarios/FII` e `POST .../gerar` aceitam `?categoria=` (ausente/vazio = genérico); o Mentor (IA) recebe a categoria no prompt e é instruído a focar nos riscos daquela categoria específica.
- **Pesos por critério** são globais (`usuarios.inv_pesos_criterio`, soma 100), sugeridos pelo **perfil de investidor** (`usuarios.inv_perfil`, derivado de um mini-questionário de suitability): `CONSERVADOR {35,10,35,20}`, `MODERADO {30,25,25,20}`, `ARROJADO {25,40,10,25}` (ordem: Fundamentos/Crescimento/Dividendos/Valuation).
- **Avaliação manual**: usuário responde o questionário (`questionario_respostas`), `nota_usuario` = média ponderada por critério.
- **Avaliação por mentores** (uma ou mais IAs configuradas em `usuarios.ia_configs`): cada mentor responde o mesmo questionário para o mesmo ativo (`POST /avaliacoes/mentor`, chamado em paralelo pelo frontend, uma vez por mentor × ativo, sem persistir). `POST /avaliacoes/salvar` consolida: por pergunta, usa a **média** se `|média − mediana| / média < 10%`, senão a **mediana** (reduz impacto de outliers); calcula nota por critério, nota final ponderada pelos pesos, e nível de consenso (`ALTO/MEDIO/BAIXO`) pelo desvio-padrão das notas dos mentores. **O consenso vira a nota oficial do ativo**, sobrescrevendo `inv_ativos.nota_usuario`/`questionario_respostas`.
- **Radares da carteira** (`QuadroRadarCarteira`, `lib/radarCarteira.ts`, 100% client-side, sem tabela nova): (1) *Saúde da carteira* — Diversificação, Liquidez, Retorno, Eficiência e Proteção (0..10), calculadas das posições com saldo (fórmulas na constante `CRITERIO_CARTEIRA_REGRA`, exibidas no tooltip); não aparece no modo histórico. (2) *Qualidade dos ativos* — Fundamentos/Crescimento/Renda/Valuation, média das notas por critério dos ativos avaliados ponderada pelo valor de mercado. Os questionários não ganharam itens: os 5 critérios de carteira não são perguntas sobre um ativo.
- `inv_avaliacoes.historico` guarda até 24 avaliações passadas para indicar tendência (subiu/desceu/manteve).
- `usuarios.inv_avaliacao_agenda.frequencia` é só uma preferência de UI — **não há cron server-side de reavaliação**; a reavaliação roda no navegador orquestrando os mentores, e o app calcula a próxima data esperada.
- **Contexto factual (FII) — Fatos Relevantes/Comunicados (ago/2026)**: por padrão, cada mentor responde só com seu conhecimento de treinamento (nenhum adapter de IA em `_shared/ia.ts` tinha tool-use/busca até então). Pra ativos `FII`, o cron diário `fatos-relevantes-diario` (`POST /crons/fatos-relevantes-cron`) cacheia em `inv_fatos_relevantes` (tabela compartilhada, sem `user_id`) os Fatos Relevantes/Comunicados ao Mercado recentes publicados no Fundos.NET (`fnet.bmfbovespa.com.br`, endpoint público não-oficial — sem CSRF/sessão pra leitura, mas com WAF instável em páginas grandes; ver comentários em `fatosRelevantes.ts`). Na hora de avaliar um FII, `avaliarUmMentor` casa o cache com o ativo por TEXTO (núcleo do ticker × `fundo_pregao`/`fundo_nome` — não há CNPJ cadastrado em `inv_ativos`) e injeta um resumo no prompt, priorizado sobre o conhecimento de treinamento. Falha/ausência dessa fonte nunca impede a avaliação — só perde o reforço.
- **Busca na web nativa (opt-in por mentor, ago/2026)**: cada config de IA (`usuarios.ia_configs`) tem um campo `busca_web` (boolean) — só tem efeito em `claude`/`gpt`/`gemini` (`PROVEDORES_BUSCA_WEB` em `_shared/ia.ts`; os demais ignoram). Quando ligado, `chamarProvedorIA` liga a busca nativa do provedor (`web_search_20250305` da Anthropic, `google_search` do Gemini, `web_search_options` da OpenAI — este último só tem efeito em modelos "-search-preview"). Desligado por padrão (aumenta custo/latência); afeta a avaliação de ativos por mentores, o Conselho (`chat-mentor`, abaixo) e — desde que `lerConfigIAAtiva` passou a devolver `buscaWeb` — também o `chat_mascote`.

### Conselho — chat livre com todos os mentores sobre um ativo (`chat-mentor`, ago/2026)

- Página dedicada (`/investimentos/conselho`, item "Conselho" no `InvestimentosNav`). Complementa o `ChatMascote`: uma conversa 1:1 com um único mentor já é coberta pelo ícone do mascote em qualquer tela (as 4 personas pararam de recusar ativo nomeado — ver item abaixo), então esta página cobre só o modo "Conselho" — perguntar o mesmo a TODOS os mentores configurados de uma vez.
- `POST /investimentos/chat-mentor` (sem sub-rota — só existe esse modo): `lerMentoresIA` resolve todos os mentores configurados; body opcional `mentores_ids` (array de config id) restringe quais participam — vazio/ausente = todos (seletor de checkboxes na página, "Todos os mentores" como padrão). Os participantes respondem em paralelo com uma persona própria (`PERSONA_MENTOR_ATIVOS`, em `chatMentor.ts`, sem a restrição de ativo nomeado), sem exigir que o ativo esteja cadastrado em `inv_ativos`; a config ATIVA do usuário faz mais 1 chamada (independente do recorte de participantes), com persona de "presidente do conselho", sintetizando convergências/divergências num texto de consenso. Falha de 1+ mentores não derruba a chamada (só erro 502 se nenhum responder; 400 se os `mentores_ids` informados não baterem com nenhuma config existente); falha só na síntese ainda devolve as respostas individuais.
- **Anexar carteira (ou parte dela) e/ou extrato**: dois anexos independentes, cada um com seu próprio toggle "enviar só 1x" (desliga sozinho após o envio, igual à política de anexo de tela do `ChatMascote`) — podem ir juntos na mesma mensagem (blocos concatenados antes de virar `contexto`):
  - **Carteira**: snapshot local (ticker/nome/tipo/quantidade/valor aplicado) a partir de `useInvestimentosPosicoes({status:'ATIVA'})`, agrupado por ativo — sem depender de cotação/valor de mercado. Um seletor de tipos (igual ao `SeletorEscopo` do `ChatMascote`) restringe a apenas alguns tipos antes de anexar.
  - **Extrato**: últimos 12 meses de operações (`useInvestimentosOperacoes({de: ...})`) + proventos (`useDividendos`) mesclados e ordenados por data, capados nos 60 registros mais recentes (`MAX_ITENS_EXTRATO`) pra não estourar o payload/tokens — mesma junção conceitual da página `ExtratoInvestimentosPage`, mas sem replicar o merge completo de rótulos/cores da UI.
  - Cada bloco vira texto via `serializarContexto` (mesmo helper de `ContextoIAContext.tsx`) e é enviado como `contexto` no body — o backend concatena com o de Fatos Relevantes antes da pergunta.
- Contexto factual: se a mensagem contiver um ticker com cara de FII (regex `[A-Za-z]{4}11`), busca Fatos Relevantes via `buscarFatosRelevantesParaAtivo` (mesma função da avaliação) — best-effort, nunca bloqueia a resposta.
- **Sem persistência** — histórico fica só no cliente (`useChatMentorAtivos`) e é reenviado a cada mensagem, mesmo padrão do `chat_mascote` em modo `configId`. Não há tabela nova, então não entra nas rotinas de backup/restore.

### Relaxamento das personas do ChatMascote para ativos nomeados (ago/2026)

As 4 personas em `chat_mascote/index.ts` proibiam recomendação de ativo nomeado (`LIMITES`). Ficou trocado por "PODE opinar sobre um ativo específico, sob a ótica [do território daquele mascote]" — cada mascote mantém sua lente (Conselheiro = longo prazo/disciplina, Arquiteta = encaixe no orçamento, Mago Gato = juros compostos/renda passiva, Raposa = risco×retorno/valuation) e pode sugerir o "Conselho" (`/investimentos/conselho`) pra uma análise cruzando várias IAs de uma vez. `lerConfigIAAtiva` (`_shared/ia.ts`) passou a devolver também `buscaWeb` (mesmo cálculo de `lerMentoresIA`), e `chat_mascote/index.ts` passa esse campo pra `chamarProvedorIA` — antes o chat do mascote nunca usava busca na web, mesmo com `busca_web=true` configurado.

### Transferência de ativo (v7.7.0)

Migra a posição de um ativo para outro **carregando o custo, sem ganho/perda** — incorporação, troca de ticker. `POST /investimentos/transferencias-ativo` (`ativo_origem_id`, `conta_origem_id`, `ativo_destino_id`, `conta_destino_id?`, `quantidade_saida?` — padrão a posição inteira —, `quantidade_entrada`, `custo_total?` — padrão qtd × preço médio —, `data_operacao`).

- **Liquidação** (modo próprio no drawer; caso real: RBRR11 → PCIP11): é realização, não troca a custo. `valor_saida` = quantidade × valor de liquidação (VENDA); `custo_total` = cotas inteiras × custo informado (COMPRA); `caixa {valor, data, categoria_id}` vira uma RECEITA no extrato da conta de origem (PROJECAO se futura), ligada à VENDA por `inv_operacoes.transacao_caixa_id` e apagada junto com o par (o vínculo não sobrevive a backup/restore). Cálculo em `lib/liquidacao.ts`: IR = alíquota × ganho, limitado ao dinheiro. A fração de cota não é lançada.
- **Agendamento**: com data futura as operações não mexem no saldo; a rotina diária (`aplicarOperacoesProgramadas`, no snapshot-auto/cron) recalcula as posições quando a data chega.
- **Sem tipo de operação novo**: grava um par **VENDA** (origem) + **COMPRA** (destino) com o MESMO `valor_total` (= custo transferido), ligados por `inv_operacoes.id_par_transferencia` (migration `20261118000001`). Assim `recomputarPosicao`, snapshot, dashboard e DY/YoC continuam intactos: origem encerra (ou abate), destino herda o custo (`preco_unitario = custo ÷ quantidade_entrada`, PM = custo ÷ cotas recebidas).
- Destino precisa estar cadastrado e do **mesmo tipo de ativo** da origem (FII→FII, Ação→Ação; a API recusa tipos diferentes e o drawer só lista/cria destinos do mesmo tipo) e na **mesma moeda** (sem conversão); `conta_destino_id` (padrão: a conta de origem) precisa ser uma conta **ativa do mesmo tipo** da conta de origem — o drawer só lista essas e a API recusa as demais — se ainda não existir, o seletor de destino do drawer tem "➕ Cadastrar novo ativo…", que abre o `DrawerAtivo` de criação por cima e já seleciona o ativo criado (`onCriado`; moeda diferente da origem é recusada com aviso); só tipos de bolsa/cripto (Renda Fixa e Tesouro não). Origem precisa ter exatamente 1 posição ATIVA na conta. Origem ≠ destino (mudar de conta é `migrar-conta`).
- `custo_total` menor que o padrão cobre liquidação parcialmente paga em dinheiro (o restante vira ganho/perda **fora** do sistema — lance o recebimento como provento/resgate à parte).
- Pernas de um par **não podem ser editadas nem excluídas isoladamente** (409): `DELETE /investimentos/transferencias-ativo/:id_par` remove as duas e recalcula as posições. Proventos e histórico do ativo de origem permanecem nele.
- Honra o espaço de agregado (escrita em INVESTIMENTOS); o restore de backup preserva os pares (remapeia `id_par_transferencia`). UI: botão "Transferir" na página do ativo (`DrawerTransferenciaAtivo`).
- **Editar um par já criado** (v10.0.1): sem endpoint de PUT para o par (ver acima), o drawer "edita" excluindo e recriando com os valores novos sob uma única ação — chamado a partir da tag "TRANSFERÊNCIA" na linha da operação em "Operações recentes" (substitui o lápis de editar normal para linhas com `id_par_transferencia`), funciona abrindo pela página de QUALQUER um dos dois lados do par (a origem real vem da perna VENDA via `GET /investimentos/operacoes?id_par_transferencia=`, nunca do ativo da tela). Se a recriação falhar após a exclusão, o toast avisa explicitamente (nunca falha em silêncio) para refazer manualmente. Dispara o mesmo `snapshot-auto` que uma operação normal — sem isso, "Valor de mercado" do destino (às vezes um ativo recém-criado) ficava stale até o cron diário; se a fonte de cotação ainda não tiver o ticker, o toast avisa ("Valor de mercado ainda provisório").
- **Cadastrar o destino durante a transferência** (`DrawerAtivo` com `semPrimeiraMovimentacao`): ao criar o ativo de destino pelo "➕ Cadastrar novo ativo…", o formulário esconde a "1ª compra" (ela duplicava o saldo — a própria transferência, no passo seguinte, é que define quantidade/custo da posição).

### Análise de Relatórios Gerenciais de FIIs (v7.7.0)

Lê o **Relatório Gerencial** mensal (PDF) de cada FII em carteira e pede à IA do usuário uma análise estruturada: `veredito` (POSITIVO/NEUTRO/ATENCAO/NEGATIVO), `resumo`, `pontos_fortes`, `pontos_atencao`, `inconsistencias` e `mudancas` vs. a análise anterior do mesmo fundo. Página `/investimentos/relatorios` (`RelatoriosFiiPage`, item "Relatórios" do `InvestimentosNav`). Código: `relatoriosFii.ts`.

- **Fonte**: Fundos.NET categoria "Relatórios" (id 7), `tipoDocumento = "Relatório Gerencial"`; `downloadDocumento?id=` devolve o PDF sem login (validado ao vivo nov/2026). Texto extraído com `unpdf` e truncado em 45k chars; PDF sem texto (imagem) ou >15MB vira `texto_status='ERRO'`.
- **Cron `relatorios-fii-diario`** (`15 11 * * *` = 08h15 BRT; `POST /crons/relatorios-fii-cron`, `x-cron-secret`): (1) cacheia metadados dos últimos 12 dias em `inv_relatorios_fii` (compartilhada); (2) para cada FII com posição ATIVA de usuário com `usuarios.inv_relatorios_auto = true`, analisa o relatório mais recente ainda não analisado com a **IA ativa do próprio usuário** (máx. 12 análises/execução e ~110s — o resto fica pro dia seguinte). **Opt-in**, porque gasta a chave de IA do usuário (~1 chamada/FII/mês). Requer o segredo do Vault `edge_url_relatorios_fii_cron`.
- **Manual**: `POST /relatorios-fii/analisar` (`ativo_id`, `relatorio_id?`), `GET /relatorios-fii/disponiveis?ativo_id=`, `GET /relatorios-fii`, `PUT`/`DELETE /relatorios-fii/:id`. Sempre sob o **usuário autenticado** — nunca honra o espaço de um dono (gasta a chave de quem pede); a página avisa em espaço de agregado.
- ⚠️ **Casamento ativo ↔ relatório é por TEXTO** (não há CNPJ em `inv_ativos`; o pregão da B3 raramente é o ticker): núcleo do ticker no nome/pregão do relatório OU todas as palavras distintivas (≥2) do `inv_ativos.nome` presentes no nome do fundo. Pode errar em fundos de nome parecido — por isso cada análise traz o link do PDF original. Fundo sem relatório casado simplesmente não é analisado.
- **Análise de resultados de Ações BR e Stocks/REITs (v7.8.0)** — mesma tabela de análises (`inv_analises_relatorio`, coluna nova `documento_id` no lugar de `relatorio_id`), mesmos avisos/selo/histórico de 6 meses/opt-in `inv_relatorios_auto`/escolha de mentor; só a **fonte** muda (`resultadosEmpresas.ts`, cache compartilhado `inv_documentos_resultado`):
  - **STOCKS e REIT → EDGAR (SEC)**: `company_tickers.json` (ticker→CIK) + `submissions/CIK….json` listam os **10-Q/10-K**; o HTML vira texto (`htmlParaTexto`) e só a seção **MD&A** (`extrairMdna`, escolhe a ocorrência mais longa do título — a outra é o sumário) vai pra IA, que traduz/explica em português simples. **A SEC exige contato no User-Agent**: secret `SEC_CONTACT_EMAIL` (sem ele a fonte fica desligada e o sync devolve aviso, sem erro; limite de 10 req/s respeitado com pausa de 150 ms).
  - **ACOES → CVM (dados abertos)**: o PDF do release de resultados **não é baixável** sem sessão de navegador (`frmDownloadDocumento.aspx` devolve uma página ASP.NET); o "documento" é um **resumo numérico** montado do ITR/DFP (`resumirDemonstracoes`: DRE trimestre e acumulado × mesmos períodos do ano anterior + balanço em R$ milhões; funciona também para bancos). Só reprocessa quando o `Last-Modified` do ZIP do ITR é mais novo que o último resumo gravado (`cvmPrecisaAtualizar`); units ficam de fora. PETR3/PETR4 compartilham a mesma análise por (usuário, emissor) no cron.
  - **ETF, renda fixa, tesouro e cripto não têm** relatório periódico que valha analisar (a rota devolve 400).
  - Roda dentro do **mesmo cron** `relatorios-fii-diario` (etapa `processarResultadosCron`, mesmo orçamento de tempo e de análises; resumo do log traz `resultados`). Rotas: as mesmas `/relatorios-fii/*` — `disponiveis`/`analisar` ramificam por `tipo_ativo`; `POST /sincronizar {ativo_id}` busca só aquele papel. Na UI a página "Análise de Relatórios" e o quadro da página do ativo valem para FII, ações, stocks e REITs.
- **Análise em 2 etapas — "Para você" (v7.9.0)**: a etapa 1 (tudo acima) segue genérica e reaproveitável por emissor. A etapa 2, **sob demanda** (botão "Personalizar para mim" no cartão da análise; `POST /relatorios-fii/analise-pessoal {analise_id, config_id?}`), parte da análise da etapa 1 já salva (**não relê o relatório**, então é barata) e cruza com o contexto do dono (`analisePessoal.ts`, lógica pura testada em `analisePessoal.test.ts`): **perfil de investidor** (`usuarios.inv_perfil` + anos até a aposentadoria), **posição** (quantidade, preço médio, rentabilidade sobre o custo em BRL), **peso do ativo e do tipo na carteira** (valor de mercado por par ativo+conta, como no dashboard) vs. a **meta de alocação** do tipo, e **quando entrou na carteira** (1ª operação COMPRA/APORTE do ativo, mesmo que a posição tenha sido encerrada e reaberta) com o tempo de casa. Resultado em `inv_analises_relatorio.analise_pessoal` (JSONB: `alinhamento` ADEQUADO/ATENCAO/REVISAR, `resumo`, até 3 `pontos`, mentor/provedor/modelo; migration `20261120000001`). **Privacidade**: só percentuais, quantidade, preço médio e datas vão à IA do próprio usuário — nunca o patrimônio total em reais. Exige posição ATIVA no ativo (senão 409). Refazer a etapa 1 **zera** a etapa 2 (ficaria desatualizada). Nunca recomenda comprar/vender; é apoio de leitura. O o cron só gera a etapa 2 para quem ligou o 2º opt-in `usuarios.inv_relatorios_pessoal_auto` ("Já fazer também a análise Para você", subordinado a `inv_relatorios_auto`: sem a análise automática ligada não tem efeito; ativo sem posição ativa é pulado) — senão dobraria o gasto de tokens sem o usuário pedir.
- **Assembleias de FIIs (v8.0.0, fase 1)**: fonte Fundos.NET, categoria Assembleia (id 2). Só **convocações** entram (espécies Edital de Convocação, Carta Consulta e Proposta do Administrador; atas/sumários ficam de fora); nelas `dataReferencia` é a data/hora da assembleia (ou da apuração, na consulta formal). Fica no cache enquanto a data não passou (tolerância de 1 dia). Por fundo da carteira, **1 documento por assembleia** (prioridade Edital > Carta > Proposta). A IA do próprio usuário resume: quando, como participar/votar, prazo do voto à distância, pauta traduzida e relevância (ROTINA/IMPORTANTE); o texto do PDF é não confiável (a IA só devolve texto, nunca age). O cron diário gera para quem ligou `inv_relatorios_auto` (mesmo opt-in e mesmo teto de análises por execução); também há o botão "Buscar assembleias dos meus FIIs" na página de análises. Aviso de login (`AvisoAssembleiaFii`) lista as ainda não lidas (`visto_em` nulo, marcado ao passar o mouse no cartão). Os links e e-mails citados no PDF (`extrairContatos`, sem IA) são listados no cartão; o link individual de votação costuma vir só por e-mail do administrador (fase 2). Não é recomendação de voto. **Calendário do Dashboard**: a data/hora da assembleia aparece como marcação própria (dot turquesa `#2dd4bf`, "Assembleia: TICKER · hh:mm", mesma extensão por `Map<data, T[]>` da Data COM); o **prazo para votar à distância** (`inv_analises_assembleia.prazo_voto_em`, extraído pela IA como data/hora estruturada; migration `20261124000002`) entra no mesmo mapa como "Prazo p/ votar: TICKER"; clicar abre a aba Assembleias. Só em "Meus dados" (a análise é do próprio usuário).
- **E-mail de entrada (v8.0.0, fase 2)**: cada usuário tem um endereço próprio `apelido-codigo@entrada.arquitetodevalor.com.br` (apelido 3–20 letras minúsculas/números; código secreto de 16 hex gerado no servidor; renovar o código invalida o endereço antigo na hora). Provedor de entrada: **Resend** (webhook `email.received` → Edge Function `entrada_email`, sem JWT; assinatura Svix verificada sobre o corpo bruto com `RESEND_WEBHOOK_SECRET`; `RESEND_API_KEY` lê o corpo em `GET /emails/receiving/{id}`). **Remetentes**: lista por usuário (`a@b.com` ou `@dominio.com`, vale para subdomínios); BLOQUEADO vence PERMITIDO; remetente desconhecido vai para **QUARENTENA** (trecho de 600 caracteres para decidir) até o usuário aprovar/bloquear; remetente permitido **sem DKIM/DMARC válido também vai para quarentena** (o From é falsificável). **Por padrão o corpo do e-mail não é guardado no app** (só assunto, classificação por palavras-chave e, na quarentena, o trecho). **Opt-in (v8.2.0) `inv_email_enderecos.guardar_corpo`** (padrão FALSE): o webhook grava `inv_email_mensagens.corpo` (texto higienizado, ≤20.000 caracteres) só de remetentes **PERMITIDOS** e nunca em quarentena; a listagem **não** devolve o texto (só `tem_corpo`, coluna gerada) — ele vem por `GET /email-entrada/mensagens/:id/corpo` (RLS dono), exibido como **texto puro** no botão "Ver e-mail completo". Desligar a opção **apaga os corpos já guardados**; a purga por `retencao_dias` apaga a linha inteira. Só vale para e-mails recebidos depois de ligar. **Atalho "Abrir no Gmail" (v8.2.0, `abrir_no_gmail`, padrão FALSE)**: link `mail.google.com/mail/u/0/#search/rfc822msgid:<Message-ID>` montado no frontend a partir do `message_id` já guardado (só se contém `@`; sem isso o id é o do Resend e o Gmail não conhece). Funciona só para e-mail que está na caixa do Gmail do usuário (encaminhamento manual: acha a cópia em Enviados); Hotmail/Outlook não tem equivalente confiável por Message-ID. O **Resend guarda uma cópia por ~30 dias** (política de retenção dele, todos os planos) e **não há API para apagar e-mail recebido**: excluir no app não apaga a cópia do provedor; a tela avisa isso ao usuário; texto de e-mail é não confiável e é higienizado (`higienizarTexto`). O e-mail é só uma dica: datas e prazos vêm do documento oficial do Fundos.NET. **Retenção configurável por usuário** (`inv_email_enderecos.retencao_dias`, 7–365, padrão 90): `fn_email_purgar_mensagens()` (só `service_role`) roda no cron `relatorios-fii-diario` e apaga o que passou do prazo de cada dono (sem endereço cadastrado, 90 dias). Tela: aba **E-mails** em `/investimentos/relatorios?aba=emails` (criar endereço, ligar/pausar, retenção, remetentes, caixa de entrada, instruções Gmail/Outlook); rotas `GET/POST/PUT/DELETE /investimentos/email-entrada` (`emailEntrada.ts`, RLS do dono). Tabelas por usuário ficam fora do backup e saem pela cascata na exclusão da conta. **Resumo por IA (automático, ligável/desligável em `inv_email_enderecos.resumo_ia`, padrão ligado)**: só para e-mail de remetente **PERMITIDO** (autenticado por DKIM/DMARC); quarentena nunca vai à IA. Usa a chave de IA do próprio usuário (`lerConfigIAAtiva`), teto de **10 resumos por 24h por usuário**, só na 1ª entrega da mensagem (reenvio do webhook não gasta IA). A IA devolve classificação, resumo (≤3 frases) e tickers; o texto do e-mail é não confiável (persona manda ignorar instruções e nunca sugerir clicar em link), higienizado e limitado a 8.000 caracteres, e a saída é só texto armazenado. Ticker citado que seja ativo do usuário preenche `ativo_id`; e-mail de assembleia ligado a um FII da carteira mostra aviso para conferir o documento oficial na aba Assembleias. E-mails já aprovados antes (ou aprovados da quarentena) não são resumidos retroativamente.
- **Alerta de FII em liquidação/fusão/transformação/troca de código** (`alertasFii.ts`, `GET /investimentos/alertas-fii`, sem tabela nova): classifica por palavras-chave o `resumo` dos fatos relevantes/comunicados já cacheados em `inv_fatos_relevantes` (últimos 180 dias) dos FIIs com posição ativa; liquidação "financeira" de oferta/emissão é ignorada como ruído. Aparece como (1) aviso vermelho no login (`AvisoFiiMigracao`, dispensável por navegador via localStorage), (2) faixa fixa na página do FII (`BannerFiiMigracao`, com link pro documento e dica de usar "Transferir") e (3) selo "ALERTA" nas linhas de FII. Lê o espaço ativo (agregado vê o alerta dos ativos do dono). Limite: o Fundos.NET só traz um resumo curto; aviso publicado sem descrição não é detectado. **Avisos de análise nova**: análise com `visto_em` nulo é "não lida". No login, `AvisoAnaliseRelatorio` (AppLayout, empilhado com os demais avisos; `GET /relatorios-fii?nao_vistas=1`) lista as não lidas — "Dispensar" só esconde na sessão, a análise segue NOVA até ser marcada como lida. Na página do FII o quadro de relatórios ganha destaque ("N nova(s) análise(s) para verificar") e as linhas de FII nos quadros de ativos mostram o selo "NOVA ANÁLISE". Nada disso aparece dentro do espaço de um dono. **Linguagem e histórico**: a IA é instruída a escrever para leigos (frases curtas, jargão explicado, resumo de 1–2 frases, no máximo 3 itens por lista); o servidor ainda trunca (resumo 500 chars, itens 220, até 4 por lista). O histórico é de **no máximo ~6 meses** (183 dias, por competência; sem competência, pela data de criação): o cron diário apaga as mais antigas (`expurgadas` no log) e a listagem já as filtra. Rota `POST /relatorios-fii/sincronizar {dias}` faz backfill do cache sob demanda (até 120 dias; usada pela UI quando faltam relatórios). **Nome do mentor**: cada análise grava o apelido da config de IA usada (`mentor_nome`, migration `20261118000003`), exibido no aviso de login ("O mentor X analisou…") e nos cartões; análises antigas, sem apelido, caem no apelido da config que casa com provedor+modelo e por fim no nome do provedor. A análise é **apoio de leitura, não recomendação**; resposta da IA fora do JSON esperado é rejeitada (nada é salvo). `inv_analises_relatorio` é derivada/regenerável e **não entra no backup/restore** (mesma classe de cache derivado de `conta_fechamento`); some junto com o ativo (`ON DELETE CASCADE`).

### Snapshot mensal/diário

Cron `snapshot-diario` (ver `ARCHITECTURE.md`) fecha posições de RF/Tesouro vencidas e grava, para o mês corrente, `inv_historico_mensal` por (ativo, conta): valor de mercado (cotação de `cotacoes_ativos`/PTAX/tesouro conforme o tipo), variação % e rentabilidade do mês (descontando fluxos de aporte/resgate). Cotações são cacheadas compartilhadamente (1 busca por ticker, não por usuário).

### Ressalvas conhecidas

- `inv_etf_holdings` (composição de ETF) tem schema criado mas **nenhum consumidor** — não decompor ETFs em holdings ao documentar ou construir features novas sobre essa tabela sem antes verificar se ela foi conectada.

---

## 🧾 Importação de fatura de cartão

### Fluxo

1. **Upload** (`POST /faturas`, multipart): PDF do emissor (Nubank/C6/Inter/MercadoPago, ou parser genérico) + `conta_id` (deve ser `tipo=CARTAO`). PDF com senha é tratado explicitamente (erros `SENHA_OBRIGATORIA`/`SENHA_INCORRETA`); a senha nunca é persistida.
1b. O PDF original é guardado no bucket **privado** `faturas-pdf` (`<user_id>/<sessao_id>.pdf`, `fatura_import_sessao.arquivo_path`) e pode ser baixado por `GET /faturas/:id/pdf` (URL assinada de 60s) — botão "Baixar PDF" na lista e na revisão. PDF protegido vai cifrado como veio (a senha continua sem ser persistida). O arquivo é removido ao excluir a sessão e ao excluir a conta; **não** entra no backup/restore (é binário, fora do JSON). Sessões anteriores à migration `20261105000002` não têm PDF (sem botão). Falha ao guardar o PDF não derruba a importação.
2. O parser do emissor extrai lançamentos → cria `fatura_import_sessao` (`status=EM_ANALISE`) + um `fatura_import_item` por linha.
3. **Classificação** (fase 1, UI): usuário escolhe categoria por item ou marca "Ignorar" (`decisao=IGNORAR`, excluído do resto do fluxo). `POST /faturas/:id/sugerir` roda um motor de matching (ver abaixo) que preenche `categoria_sugerida_id`/`transacao_existente_id` automaticamente; usuário pode aceitar ou vincular manualmente.
4. **Modo de importação** (fase 2, decisão persistida em `fatura_import_sessao.modo_importacao`):
   - **REGISTRO**: 1 lançamento por item da fatura.
   - **CATEGORIA**: 1 lançamento por categoria (ou por grupo separado manualmente), somando os itens — com decisão adicional `separar_por_cartao` (separa por sufixo de cartão virtual detectado).
5. **Preview e confirmação** (fase 3): a soma dos itens não-ignorados **precisa bater com `valor_total`** da fatura (tolerância de 1 centavo) antes de liberar o botão Confirmar. `POST /faturas/:id/confirmar` cria/atualiza as transações reais.

### Motor de matching (`/sugerir`)

Por item: normaliza a descrição (remove sufixo de parcela), busca o melhor padrão aprendido em `assistente_lancamentos` (score de similaridade textual, threshold ≥0.3) para sugerir categoria; se o padrão tem `id_recorrencia_vinculo`, tenta casar direto com a próxima parcela em aberto da mesma série. Senão, busca a melhor transação candidata (`PENDENTE`/`PROJECAO`, mesma conta, janela de datas em torno do vencimento) por similaridade de texto + proximidade de valor + número de parcela — score pondera texto (0.65), valor (0.15), categoria (+0.10) e parcela (+0.20).

### Anti-duplicação ao reimportar/reconfirmar

- Todo item, ao gerar/atualizar uma transação, grava `transacao_criada_id`. Ao **reabrir uma sessão confirmada** e reconfirmar, o backend usa `transacao_existente_id ?? transacao_criada_id` como alvo de UPDATE — evita duplicar a transação já gerada antes. A própria UI avisa que reconfirmar **pode** duplicar (risco residual reconhecido, não garantia absoluta).
- No modo CATEGORIA, uma **guarda anti-overwrite** garante que uma mesma transação-alvo só seja usada por um grupo por confirmação — evita que dois grupos façam UPDATE sequencial na mesma transação e um sobrescreva o valor do outro.
- `hash_match` (chave `conta|data|valor|descrição normalizada`) é calculado por item mas **não usado em nenhuma query de deduplicação hoje** — reenviar o mesmo PDF cria uma nova sessão/novos itens sem bloqueio automático; a prevenção de duplicidade real das transações só acontece nos pontos acima, no momento de confirmar.
- Papel do "grupo" (modo CATEGORIA): por padrão 1 grupo por categoria; o usuário pode separar manualmente um subconjunto em um grupo novo (`grupo_chave`), com descrição própria (`descricao_override`) — persistido, sobrevive a reload/pausa da revisão. Cada grupo vira **uma única transação** na confirmação, somando os itens (sinal RECEITA/DESPESA conforme o líquido).

- **Conferência do total no modo CATEGORIA**: o que vale é o saldo final do cartão no mês (itens + lançamentos não tocados), não só a soma dos itens. Cada grupo atualiza no máximo UMA transação existente (`alvosDosGrupos`, `FrontEnd/src/lib/faturaConciliacao.ts`, espelha `confirmar`); outra transação vinculada a um item do mesmo grupo (ex.: Crunchyroll agrupado em "Streaming" com a Netflix) permanece na conta e entra em "não vinculadas", bloqueando o Confirmar até ser excluída ou o item ser separado em outro grupo.

### Regras de dados

- `tipo` do item (`RECEITA`|`DESPESA`) distingue créditos (estornos/descontos) de débitos — o valor numérico é sempre positivo, o sinal é dado por `tipo`.
- Transição `PROJECAO → PENDENTE` também preserva `valor_projetado` (estendido em `20260530000004` especificamente para o fluxo de confirmação de fatura atualizar uma projeção existente).

⚠️ Ver em `ARCHITECTURE.md` o achado de que a migration fundacional dessas tabelas está corrompida no git — o schema documentado aqui foi reconstruído por evidência indireta, não a partir do DDL fonte.

---

## 📈 Análises client-side (sem tabela própria)

Três páginas processam dados de `transacoes` inteiramente no navegador — não têm edge function, migration nem tabela dedicada:

- **Gastos Recorrentes** (`AssinaturasPage`, antes "Assinaturas"): detecta gastos recorrentes agrupando por categoria + descrição normalizada, calculando intervalo médio entre ocorrências para classificar frequência. Ignora **intencionalmente** o `id_recorrencia` real do banco — é heurística sobre texto/valor/data, não a série de recorrência.
- **Comparativo Mensal** (`ComparativoMensalPage`): compara dois períodos livres lado a lado, somando receita/despesa por categoria (ignora transferências) e gerando insights de variação.
- **Projeção de Economia** (`ProjecaoEconomiaPage`): simula patrimônio futuro por juros compostos a partir da média de receita/despesa dos últimos 6 meses, com sliders de rendimento/redução de despesas/horizonte.

Nenhuma dessas páginas deve ganhar tabela/migration própria sem necessidade real — são views derivadas, por design.

---

## 🔔 Notificações, previsão, previsto x realizado e IR (v11.0.0)

- **Avisos**: contas que vencem no dia, vencimento da fatura do cartão, Data COM de ativos e proventos com pagamento no dia (`20261214000002`); cada tipo pode ser desligado por aparelho. Só dados do próprio usuário.
- **Previsão de caixa**: parte do saldo até o fim do mês anterior e aplica os lançamentos registrados; transferência entre contas selecionadas se anula.
- **Previsto x Realizado**: só entram lançamentos que nasceram como Projeção (`valor_projetado`); em aberto fica fora da diferença; transferências saem; parcela antecipada não é previsão (vai para "pago sem projeção").
- **Imposto de Renda** (apoio): custo médio por ativo; ações/ETF 15% (ações isentas até R$ 20 mil de vendas no mês), FII 20%, cripto 15% (isenta até R$ 35 mil), exterior 15% anual; DARF abaixo de R$ 10 acumula. Troca de ativo leva o custo; saída por valor diferente do custo (liquidação) é venda. Não trata day trade, IRRF, come-cotas nem bonificações.
- **Voz** (Android): preenche o formulário, o usuário revisa e salva; nunca sugere a categoria de transferência.

## 📥 Importação de transações (XLSX/CSV)

### Detecção automática de transferências

Durante a importação, o frontend pareia linhas em transferências quando todas as condições abaixo são satisfeitas:

1. **Descrição** contém o token `transfer` (case-insensitive, sem acentos);
2. **Categoria** normalizada == `transferencias` em ambos os lados;
3. **Mesma data**;
4. **Mesmo valor** (tolerância `< 0,005`);
5. **Tipos opostos** (uma `RECEITA`, outra `DESPESA`);
6. **Contas diferentes**.

Pares formados são importados via `POST /transferencias` (atômico — cria os 2 lançamentos com prefixo `[Transf. saída]`/`[Transf. entrada]`). Linhas que satisfazem o critério mas não acham par são importadas como `/transacoes` normais.

### Reativação automática de contas inativas

Antes de importar, o frontend dá `PUT /contas/:id { ativa: true }` em todas as contas inativas envolvidas. Ao final (mesmo em erro/cancelamento, via `try/finally`), restaura `ativa: false`.

Mesma estratégia em `executarRestore` (backup JSON). Em `limpar` (backend), o `UPDATE id_par_transferencia = NULL` antes do DELETE também precisa que a conta esteja ativa — a edge function reativa antes e:
- Modo `transacoes`: reinativa no fim.
- Modo `tudo`: contas serão deletadas, não reinativa.

---

## 🤝 Usuários agregados (compartilhamento)

### Conceito

"Conta conjunta": um **dono** convida outro usuário já cadastrado (ou a cadastrar) como **agregado**, dando acesso aos seus dados em até 3 módulos — **EXTRATO**, **OBJETIVOS**, **INVESTIMENTOS** — cada um independentemente como só-leitura ou leitura+escrita. O agregado mantém seus próprios dados intactos e separados; só ganha uma janela pros dados do dono, nunca o contrário (o dono não vê os dados do agregado). A UI nunca mistura os dois: um **seletor de espaço** na Sidebar troca entre "Meus dados" e "Conta de \<dono\>".

### Modelo de dados (3 tabelas)

| Tabela | Conteúdo |
|---|---|
| `agregados` | 1 vínculo dono↔agregado. `status` (`PENDENTE`\|`ACEITO`\|`RECUSADO`\|`REVOGADO`), `email_convidado`, `token`+`token_expira_em` (7 dias — nunca exposto pela API pública), `criado_em`/`atualizado_em`/`aceito_em`/`revogado_em`. `agregado_id` fica `NULL` até o convite ser aceito (o convidado pode nem ter conta ainda). |
| `agregados_permissoes` | 1 linha por módulo liberado nesse vínculo: `modulo` (ENUM `EXTRATO`\|`OBJETIVOS`\|`INVESTIMENTOS`) + `pode_escrever` (boolean). Módulo ausente = não liberado. |
| `agregados_contas` | Contas liberadas nesse vínculo — **lista única, compartilhada entre EXTRATO e INVESTIMENTOS** (não existe escopo de conta separado por módulo; liberar uma conta vale para os dois, conforme o módulo em si esteja liberado). |

Único convite "vivo" (`PENDENTE`/`ACEITO`) por par dono+e-mail — um novo convite pro mesmo e-mail reaproveita o `PENDENTE` existente (gera novo token) em vez de duplicar.

### Fluxo de convite

- **E-mail já cadastrado**: link `/aceitar-convite?token=...` → exige login → aceita por token (`fn_aceitar_convite_agregado`) ou, pela tela "Convites que recebi" já logado, por id (`fn_aceitar_convite_agregado_por_id`) — ambos validam o token/vínculo contra o **e-mail da sessão atual** (`usuarios.email`), nunca só posse do link.
- **E-mail sem cadastro**: link `/cadastro?convite_token=...` → o token viaja em `raw_user_meta_data` do `signUp()` → a trigger de criação de usuário (`fn_sincronizar_usuario`) resolve e aceita o vínculo automaticamente. Falha silenciosa (token inválido/expirado) nunca bloqueia o cadastro.
- Revogação tem efeito imediato — RLS reavalia a cada query, sem cache de sessão.
- **Permissões antes do aceite**: o dono pode liberar módulos e contas já com o convite `PENDENTE` (a tela abre o cartão do convidado nas permissões ao enviar). Nada vale até o aceite — o acesso exige `status = 'ACEITO'`.
- **Sair por conta própria**: o agregado pode deixar de acessar o espaço de um dono (só vínculo `ACEITO`). O vínculo vira `REVOGADO` com `saiu_por_agregado = true`: o dono vê o badge "Saiu" e um aviso; o agregado não recebe o aviso de "acesso revogado" por algo que ele mesmo fez. O dono pode convidar a mesma pessoa de novo (só `PENDENTE`/`ACEITO` bloqueiam um novo convite).
- **Avisos de login**: convidado com convite pendente vê o card com Aceitar/Recusar; o dono vê "Convite aceito" e "Agregado saiu"; o agregado vê "Acesso revogado" quando o DONO revoga.

### Escopo por módulo

- **EXTRATO**: conta precisa estar em `agregados_contas`. Lançamento criado pelo agregado (com `pode_escrever`) grava sob o `user_id` do **dono** (isolamento de categorias/contas do dono intocado) com `criado_por` = quem de fato digitou — a UI mostra "lançado por Fulano" quando `criado_por != user_id`.
- **Transferências**: atômicas — se qualquer uma das 2 pernas estiver fora do escopo de conta do agregado, a operação inteira falha (nenhuma perna muda), nunca um par pela metade.
- **INVESTIMENTOS**: operações/dividendos seguem a mesma regra de conta (`inv_posicoes.conta_id`); `inv_ativos`/`inv_questionarios`/`inv_avaliacoes` (sem `conta_id` próprio) ficam visíveis via join em `inv_posicoes` — um ativo aparece se tiver ao menos 1 posição numa conta liberada.
- **OBJETIVOS**: tratamento **diferente por tipo**, porque só 2 dos 4 tipos têm um conceito de "conta" pra checar escopo:
  - `SONHO`/`PROJETO` são amarrados a conta(s) (`contas_sonho[]`/`contas_projeto[]`, com fallback pro `conta_id` legado em SONHO) — só ficam visíveis ao agregado se **todas** as contas monitoradas estiverem liberadas.
  - `OBJETIVO`/`CRESCIMENTO` somam por **categoria em todas as contas do dono** — não existe "escopo de categoria" nesta feature. **Nunca ficam visíveis a um agregado**, mesmo com o módulo OBJETIVOS liberado (decisão final, confirmada com o usuário out/2026 — RLS bloqueia incondicionalmente via `fn_agregado_pode_ver_objetivo`, migration `20261006000007`). Motivo: sem escopo de conta possível, se a mesma categoria recebe lançamentos numa conta liberada **e** numa conta não liberada, o total exibido ao agregado somaria as duas — um vazamento parcial (nunca o lançamento individual, mas o efeito agregado dele) de uma conta que o agregado nem deveria saber que existe. A tela de criação de objetivo (`DrawerObjetivo`) já esconde essas 2 opções de tipo quando o espaço ativo é de um agregado, pra não oferecer uma ação que o backend sempre rejeitaria.
  - `POST /objetivos/sincronizar-progresso` (recálculo em massa) exige `pode_escrever` e opera sobre **todos** os objetivos ativos do dono de uma vez — não filtra por tipo/escopo individualmente (é um refresh de valores já existentes, não uma leitura nova).

### O dono vê o que os agregados fizeram

- A trilha de auditoria grava `ator_id` (= `auth.uid()` de quem executou). Quando `ator_id` ≠ `user_id` (dono), a operação foi de um agregado — criar, **alterar** ou **excluir**; antes só a criação deixava rastro (`criado_por`), edição e exclusão não.
- `GET /agregados/atividade` (RPC `fn_atividade_agregados`) devolve ao dono só as operações dos agregados nos dados dele (nunca as dele próprias nem as de outros donos), com o nome do ator e os snapshots antes/depois. Aparece em **Compartilhamento → Atividade dos agregados**. Um agregado que chama a rota só enxerga o que é dele como dono.
- A retenção segue a da trilha (`config_auditoria.retencao_dias`, padrão 365 dias).

### O que o agregado enxerga na interface

- **Menu**: módulos não liberados somem (Painel/Extratos/grupo Relatórios dependem de EXTRATO; Objetivos; Investimentos). Abrir a URL direto mostra "Acesso não liberado" — rede de segurança de UX, o bloqueio real é a RLS.
- Só com INVESTIMENTOS, o agregado vê no extrato apenas lançamentos ligados a provento/operação (ou criados por ele): não associa proventos lançados à mão, e só exclui um ativo se todas as contas com dados dele estiverem liberadas com escrita.
- **Faixa de contas não compartilhadas**: no espaço do dono, uma faixa avisa que só aparecem as N contas compartilhadas e que as demais não entram em saldos, extratos ou relatórios.
- **Revogado ou saiu com o espaço aberto**: o app volta sozinho para "Meus dados" (antes ficava numa conta vazia, sem o seletor).
- **Editar o que só se pode ler**: conta/categoria do dono visível ao agregado (sem escrita) devolve 403 ao tentar editar.
- **Privacidade do perfil**: o agregado nunca lê o cadastro (`usuarios`) do dono, nem o dono o do agregado — só o nome, por RPC dedicada. Histórico de conversas com a IA, credenciais de IA, perfil de investidor e e-mail ficam fora do compartilhamento (vazamento corrigido em `20261006000013`).

### Páginas que nunca operam sob o espaço do agregado

`ContasPage`, `CategoriasPage` e `ImportExportPage` (backup/exportação/importação/"Limpar dados") são **sempre pessoais** — a gestão de contas/categorias e as operações de backup/restore/limpeza de dados do dono nunca são feitas por um agregado, mesmo com módulos liberados. O backend já garante isso estruturalmente (as rotas de escrita dessas 3 páginas nunca chamam `resolverContexto()` — sempre operam sob o usuário autenticado de verdade, ignorando qualquer header de contexto); o frontend some com a UI de gestão nesse espaço só por clareza para o agregado, não como garantia de segurança.

### Hardening (throttling, expurgo, aviso de revogação)

- **Convites por hora**: `fn_convidar_agregado` limita a 100 convites/hora por dono (throttling contra abuso/spam de e-mail).
- **Cooldown de reenvio**: `fn_reenviar_convite_agregado` recusa (`REENVIO_MUITO_RECENTE`) um 2º reenvio do mesmo convite antes de 60s do 1º — não se aplica ao 1º reenvio depois de criar (coluna dedicada `ultimo_reenvio_em`, nunca reaproveita `atualizado_em`, que a própria criação também seta).
- **Expurgo de convites expirados**: job diário (`pg_cron`, 08:30) roda `fn_expurgar_convites_agregados_expirados()` — convites `PENDENTE` com `token_expira_em` vencido viram `REVOGADO`.
- **Aviso de revogação**: ao logar, um agregado cujo acesso foi revogado desde a última vez que viu os avisos recebe um banner (`usuarios.agregados_avisos_vistos_em` guarda o "visto até").

### Segurança

RLS é a garantia real, não o backend. Toda tabela de domínio ganha uma **policy adicional permissiva** (nunca reescreve a policy de dono existente — Postgres faz `OR` entre permissivas do mesmo comando) via `fn_agregado_tem_acesso(dono_id, modulo, conta_id?, escrita?)`, a única função que decide "este agregado pode ver/editar isto?" — um bug ali conserta tudo de uma vez, não precisa caçar N subqueries. O header `X-Contexto-User-Id` (lido por `resolverContexto()` em cada Edge Function) é só uma dica de "qual filtro aplicar" nas queries explícitas; a Edge Function nunca confia só nele. Detalhe técnico completo (RLS por tabela, RPCs, `resolverContexto()`) em `ARCHITECTURE.md`.

---

## 🔐 Multi-tenant / Isolamento

- Toda tabela de domínio tem `user_id`.
- RLS aplicada com `USING (user_id = auth.uid())` e `WITH CHECK (user_id = auth.uid())`.
- Trigger `fn_validar_isolamento_usuario` impede que uma transação use `conta_id` ou `categoria_id` de outro usuário (defesa adicional além da RLS).
- Edge Functions sempre repassam o JWT do usuário; nunca usam `service_role` para queries de dados de usuário.
- **Única exceção**: **Usuários agregados** (seção acima) — um dono pode liberar leitura/escrita dos próprios dados a outro usuário específico. Implementada como policies *adicionais* permissivas (nunca reescreve a policy de dono acima), nunca afrouxando o isolamento padrão entre dois usuários sem vínculo.

---

## ✅ Validações resumidas

| Campo | Regra |
|---|---|
| `cor` | `^#[0-9A-Fa-f]{6}$` |
| `descricao` (conta) | 1..100 |
| `descricao` (categoria) | 1..50 |
| `descricao` (transação/transferência) | 2..200 |
| `sufixo` (cartão virtual) | `^\d{2,8}$` |
| `apelido` (cartão virtual) | ≤ 40 |
| `nome` (objetivo) | 1..100 |
| `valor_meta` (objetivo) | > 0 (percentual para tipo CRESCIMENTO) |
| `tipo` (objetivo) | `SONHO` \| `OBJETIVO` \| `PROJETO` \| `CRESCIMENTO` |
| `status` (objetivo) | `EM_PROGRESSO` \| `ATINGIDO` \| `CANCELADO` |
| `frequencia` (objetivo) | `DIARIA` \| `SEMANAL` \| `MENSAL` \| `ANUAL` |
| `nota_usuario`/`nota_final` (investimento) | 0..10 |
| `rf_limite_faixa`/`rf_percentual_indice_2` (renda fixa) | ≥ 0; tudo-ou-nada (os dois juntos ou nenhum) |
| `percentual_ideal` (alocação) | 0..100 |
| `status` (fatura) | `EM_ANALISE` \| `CONFIRMADA` \| `CANCELADA` |
| `decisao` (item de fatura) | `PENDENTE` \| `CRIAR` \| `ATUALIZAR` \| `IGNORAR` |
| `tipo` (item de fatura) | `RECEITA` \| `DESPESA` |
| `modo_importacao` (fatura) | `NULL` \| `REGISTRO` \| `CATEGORIA` |
| `valor` | > 0 |
| `valor_projetado` | > 0 quando presente |
| `nr_parcela` | ≥ 1 e ≤ `total_parcelas` |
| `total_parcelas` | ≥ 1 |
| `intervalo_recorrencia` | ≥ 1 |
| `dia_fechamento` / `dia_pagamento` | 1..31 |
| `limite_credito` (cartão) | ≥ 0 (NUMERIC 15,2) |
| `nome` (filtro salvo) | 1..50 |
| `descricao` (lembrete) | 1..200 |
| `status` (lembrete) | `PENDENTE` \| `CONCLUIDO` |
| `descricao` (assistente) | 2..200 |
| `status` | `PAGO` \| `PENDENTE` \| `PROJECAO` |
| `frequencia` (API) | `DIARIA` \| `SEMANAL` \| `MENSAL` \| `ANUAL` |
| `tipo_recorrencia` (banco) | `PARCELA` \| `PROJECAO` |
| `tipo_conta` | `CORRENTE` \| `REMUNERACAO` \| `CARTAO` \| `INVESTIMENTO` \| `CARTEIRA` |
| `tipo_transacao` | `RECEITA` \| `DESPESA` |
| `escopo` | `SOMENTE_ESTE` \| `ESTE_E_SEGUINTES` \| `TODOS` |

---

## 🤖 Mascotes e Integração de IA

### Mascotes

- Quatro mascotes selecionáveis: `arquiteta`, `gato`, `raposa`, `sabio` (rótulo de UI: "Conselheiro"; id interno permanece `sabio`).
- Cada mascote tem um tema visual associado (arquiteta=rosa-bebê, gato=azul, raposa=money green, conselheiro=marrom claro). O usuário pode trocar o tema independente do mascote depois do onboarding.
- **Poses**: `sentado`, `curioso`, `andando`, `comprimentando`, `feliz`, `triste`, `espantado`, `apontando-direita`, `apontando-esquerda`, `apontando-direita-acima`, `apontando-esquerda-acima`.
- Persistência: `arqvalor.usuarios.mascote_preferido` (texto) + `arqvalor.usuarios.layout` (JSONB com tema/apelido). `usuarios.mascote_preferido IS NULL` é tratado como primeiro acesso e dispara `ApresentacaoMascotes`.

### Configurações de IA

- Tabela: `arqvalor.usuarios.ia_configs JSONB` — array de objetos `{ id, provedor, apelido, modelo, api_key_cripto, atualizado_em }`.
- A `api_key` **nunca** é armazenada em texto puro. Antes do INSERT/UPDATE, a Edge Function `ia_configs` cifra com AES-256-GCM usando o secret `IA_KEYS_ENCRYPTION_KEY` (32 bytes). O frontend só recebe uma máscara (`sk-ant-...f4a2`).
- Provedores aceitos: `claude` | `gpt` | `gemini` | `deepseek` | `openrouter` | `mistral` | `cohere`. Cada um tem modelo padrão + flag `gratuito` + flag `visao` (suporta screenshot).
- Endpoint `ia_configs` expõe POST/PUT/DELETE e um `POST /:id/ping` para testar a credencial (chama o provedor com uma mensagem trivial).

### Chat com mascote

- A Edge Function `chat_mascote` recebe `{ mensagem, ia_config_id, contexto?: { texto?: string, screenshot?: base64 } }`, descriptografa a `api_key`, monta o prompt incluindo o apelido do mascote e a persona, e proxia para o provedor escolhido.
- Erros do provedor são traduzidos em mensagens amigáveis (`amigavel()`) — ex.: DeepSeek 402 = "saldo insuficiente"; Gemini 404 = itera modelos `gemini-2.5-flash` → `gemini-2.0-flash` → `gemini-flash-latest` → `gemini-1.5-flash-latest`.
- O contexto (texto + screenshot) só é enviado se o usuário marcar o chip "Enviar dados da tela" no ChatMascote. Provedores sem `visao = true` recebem apenas o texto.

### Tutorial

- O botão da versão (`AppVersion`) abre o `TutorialTour` da página atual.
- Cada passo aponta um seletor `[data-tutorial="..."]`. O mascote do usuário aparece apontando para o elemento. Direção (auto / abaixo / direita / esquerda / acima) configurável por passo em `lib/tutoriaisPaginas.ts`.

---

## 🚫 Restrições críticas (resumo)

- ❌ Misturar dados entre usuários (bloqueado por RLS + trigger `fn_validar_isolamento_usuario`).
- ❌ Quebrar pares de transferência — sempre atômico via RPC `fn_criar_transferencia`/`fn_atualizar_par_transferencia`/`fn_atualizar_transacoes_transferencia`/`fn_excluir_transferencias` (endpoints `/transacoes` e `/transferencias`).
- ❌ Excluir avulso uma transação que tem `id_par_transferencia` com categoria protegida (trigger `trg_bloquear_exclusao_transf_avulsa`).
- ❌ Inconsistência em recorrência — `id_recorrencia/nr_parcela/total_parcelas/tipo_recorrencia` são "tudo ou nada" (`chk_parcela_consistente`).
- ❌ Excluir conta com transações (`fn_bloquear_exclusao_conta`).
- ❌ Excluir categoria com filhos ou lançamentos (`fn_bloquear_exclusao_categoria`).
- ❌ Excluir categoria com `protegida = true`. Edição limitada a `cor`/`icone` (`trg_proteger_categoria`).
- ❌ `valor` ≤ 0 (constraint `valor > 0`).
- ❌ Transferência com mesma conta de origem e destino.
- ❌ Criar lançamento em conta inativa, ou em categoria inativa (validações no endpoint).
- ✅ Atualizar campos não-relacionais (status, descricao, valor) de uma transação cuja conta esteja inativa **é permitido** desde a migration `20260505000001`.
- ❌ Setar manualmente `objetivos.valor_atingido`/`percentual`/`status` pela API — são sempre calculados por trigger.
- ❌ Excluir objetivo fisicamente via API — `DELETE` é soft (`ativo=false` → trigger cancela).
- ❌ Confirmar fatura de cartão fora do fluxo REGISTRO/CATEGORIA sem antes conciliar o total esperado do mês (a UI bloqueia o botão Confirmar quando não bate).
- ⚠️ Cartão ignora transações `PROJECAO` no cálculo de saldo (única exceção à regra geral "soma todos os status") — não reintroduzir esse filtro em outros tipos de conta.

## Prazos que exigem ação

O cron `fatos-relevantes-diario` lê o PDF (até 25 por execução, últimos 90 dias, só FIIs que alguém tem) e grava em `inv_fatos_relevantes` os `prazos` (informar preço médio; direito de preferência) e o `alerta_tipo` (liquidação/incorporação), porque o resumo da bolsa costuma trazer só o nome do fundo. Extração por regras, sem IA (`prazosTexto.ts`). `GET /investimentos/prazos` junta esses prazos aos encontrados nas análises de relatório dos últimos 90 dias, para os ativos em carteira do próprio usuário. O aviso aparece no login, na página do ativo e em Relatórios, inclusive 30 dias depois de vencido, até a pessoa marcar "Já fiz" (`inv_prazos_feitos`; estado de aviso, fora do backup). Nunca é garantia: texto fora dos padrões passa despercebido.

## Notícias da carteira

`GET /investimentos/noticias` (`investimentos/noticias.ts`) busca, no RSS público do Google Notícias, manchetes dos últimos 30 dias sobre: cada ativo com quantidade > 0 (renda fixa e Tesouro não têm busca por título), os setores das ações e segmentos dos FIIs, e o mercado de cada tipo presente. Teto de 80 buscas por chamada (ativos primeiro), 5 manchetes por ativo e 6 por setor/mercado; manchetes repetidas viram uma, com vários rótulos. Nada é gravado (sem tabela, sem backup); o front guarda por 15 minutos. Para fora vão apenas os termos de busca. Em espaço de agregado vale a permissão INVESTIMENTOS.

**Mentor: resumo, interpretação e conversa (opcional)** — `POST /investimentos/noticias` (`noticiasIA.ts`), só no clique: `RESUMO` ou `PERFIL` (leitura pelo perfil de investidor) das notícias marcadas (ou, sem marcação, das mais recentes da lista filtrada), até 40, com os links das matérias exibidos junto da resposta, com a IA do próprio usuário (nunca a do dono em espaço de agregado). A IA recebe só manchetes (não lê a matéria) e, no modo PERFIL, perfil, horizonte, metas e peso % de cada ativo — nunca valores em reais. Não recomenda compra/venda. As manchetes vão numeradas e a IA cita `[n]`, que a tela troca pelo link da matéria (URLs não vão à IA nem vêm dela). A voz é a do mascote ativo (com o apelido; personas em `_shared/mascotes.ts`, as mesmas do `chat_mascote`), com a config de IA ativa por padrão; as regras da tarefa vencem as da persona. Depois da resposta dá para conversar sobre ela (`modo: CONVERSA`: manchetes, resposta anterior, até 12 mensagens de histórico e a pergunta; o perfil só vai se a resposta original foi `PERFIL`). Na conversa, se a config tem `busca_web` (Claude/GPT/Gemini), o mentor pode pesquisar a notícia na web (se a matéria for fechada ou estiver fora do ar, passa a reportagens semelhantes de acesso livre, avisando; os links vêm dos metadados da busca, `fontesWeb` em `_shared/ia.ts`); resumo e interpretação nunca pesquisam. Nada vai para o banco: as 10 últimas respostas (com as conversas) ficam no `localStorage` do navegador, por usuário, e são apagadas no logout.

## 📌 Murais e notas rápidas (v12.0.0)

- **100% pessoal**: murais, colunas, notas e notas rápidas nunca são compartilhados com usuários agregados. No espaço de um agregado as telas `/murais*` ficam indisponíveis ("Murais são só seus") e o menu Murais some — senão o board misturaria os murais do usuário com lançamentos/objetivos/ativos do dono.
- **Vínculos da nota** (`transacao_id`/`objetivo_id`/`ativo_id`/`relatorio_id`) são opcionais e independentes; cada um precisa pertencer ao usuário (404 caso contrário), exceto `relatorio_id`, que aponta para a tabela compartilhada de relatórios e só é validado por existência.
- **Murais "B3" e "Objetivos"**: criados na primeira nota anexada a um ativo/relatório ou objetivo (encontrados pelo nome). Não têm nada de especial no banco.
- **Ordem**: dentro de uma coluna as notas ficam numeradas 0..n-1 sem buracos. Mover uma nota recebe a **posição** desejada no destino (além do fim = no fim) e renumera origem e destino (`fn_mover_nota`).
- **Mural Agenda**: não tem linha própria — é uma visão dos `lembretes` (Atrasados/Hoje/Próximos/Concluídos); editar ali altera o lembrete.
- **Notas rápidas**: texto até 500 caracteres, cor da paleta, altura de 70 a 320 px; mais novas primeiro, sem mural nem ordem.
- **Exclusão**: excluir mural apaga colunas e notas (cascade). "Limpar dados → tudo" e a exclusão de conta apagam murais e notas rápidas; o backup inclui os dois.
