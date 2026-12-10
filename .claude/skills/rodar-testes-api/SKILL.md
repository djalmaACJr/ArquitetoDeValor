---
name: rodar-testes-api
description: Roda a suíte Jest da API do Arquiteto de Valor evitando as armadilhas conhecidas (usuário B já agregado → JA_AGREGADO, limite de convites, timeout sob carga no Supabase Free) e limpa usuários de teste órfãos. Use quando o usuário pedir "rodar os testes da API", "rodar o jest", "testar o backend" ou validar uma mudança de Edge Function/RLS.
argument-hint: "[arquivo ou padrão, ex.: 13_agregados | base | pesados]"
---

# Rodar testes da API — Arquiteto de Valor

Comando base (raiz do repo): `npx jest --runInBand`. Ele roda contra o **Supabase real** (`tests/.env`): é lento e consome crédito de CPU do compute Free. Confirme com o usuário antes de rodar a suíte inteira; um arquivo só pode rodar direto.

## Escolha do escopo
- Argumento = nome/trecho de arquivo → `npx jest --runInBand <padrão>` (ex.: `tests/13_agregados`).
- `base` → 01–10, 14 e 15 (espelha o job `api-base` da CI). Bibliotecas puras (`14_*`, `15_*`) não usam rede e rodam rápido.
- `pesados` → 11–13 (`api-pesados`). Na CI há `sleep 300` antes para recuperar o burst de CPU; localmente, não rode logo depois de `base` — espere alguns minutos ou aceite timeouts.
- Sem argumento → pergunte entre `base`, `pesados` ou tudo (tudo = `base`, pausa de ~5 min, `pesados`). A ordem por nome é garantida por `tests/sequencer.js`.

## Armadilhas (do CLAUDE.md)
1. **`13_agregados` e `TEST_EMAIL_B`**: se B já for agregada real de A, o `beforeAll` falha com `JA_AGREGADO`. Rode com `TEST_EMAIL_B= TEST_PASSWORD_B=` (vazias) para criar um B temporário — exige `SUPABASE_SERVICE_ROLE_KEY`. No PowerShell: `$env:TEST_EMAIL_B=''; $env:TEST_PASSWORD_B=''; npx jest --runInBand tests/13_agregados`. Confirme que existe a chave (sem imprimir o valor).
2. **`99_limpar`** apaga os dados de teste. Exclua-a (`--testPathIgnorePatterns 99_limpar`) se for rodar de novo logo em seguida ou quiser inspecionar os dados.
3. **`CA-AGR65`** consome o limite de 100 convites/hora da conta. Se ainda precisar convidar de verdade na mesma hora, pule-o (`-t` com negação não existe: use `--testNamePattern` com regex que o exclua, ex.: `"^(?!.*CA-AGR65)"`).
4. **Timeout sob carga** (`11_objetivos`, `CA-INV26`): não é bug de código — é o compute burstable. Antes de mexer em código, rode o arquivo isolado; se passar sozinho, é carga. Não aumente timeouts sem combinar.
5. **Usuários órfãos** `jest-rls-*@example.com` de rodadas interrompidas: remova via `fn_excluir_dados_usuario` + `auth.admin.deleteUser` (precisa da service key). Só faça com autorização do usuário e liste antes o que será apagado.

## Reportar
Resumo por arquivo (passou/falhou), os nomes dos casos que falharam (`CA-XXX`) com a mensagem do erro, e a sua leitura: falha real × timeout/carga × ambiente (vínculo B). Se algo falhar, diga com a saída — não minimize. Se algo foi pulado (99_limpar, CA-AGR65, pesados), diga.

## Regras
- Nunca imprima chaves/senhas de `.env`.
- Mudou comportamento? Atualize o teste correspondente (regra do projeto) — esta skill só executa e interpreta.
