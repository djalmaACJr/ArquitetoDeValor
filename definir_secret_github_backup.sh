#!/usr/bin/env bash
# Define o secret GITHUB_DISPATCH_TOKEN nas Edge Functions (equivalente ao .bat de mesmo nome).
# Usado pelo botao "Fazer backup agora" em /admin/crons e pelo disparo das 03:00 (pg_cron).
#
# Crie o token em GitHub > Settings > Developer settings > Personal access tokens >
# Fine-grained tokens:
#   - Repository access: SOMENTE o repositorio ArquitetoDeValor
#   - Permissions > Repository > Actions: Read and write  (nada mais)
#   - Validade curta (ex.: 90 dias) - anote para renovar
source "$(dirname "${BASH_SOURCE[0]}")/scripts/comum.sh"
exigir_supabase
echo "=== GITHUB_DISPATCH_TOKEN ==="
read -rsp "Token (fine-grained, so Actions: Read and write; oculto): " TOKEN; echo
[ -n "$TOKEN" ] || { echo "Nenhum token informado. Nada foi alterado."; exit 0; }
confirmar "Definir GITHUB_DISPATCH_TOKEN no projeto $PROJECT_REF?" || { echo "Cancelado. Nenhuma alteracao feita."; exit 0; }
definir_secrets "GITHUB_DISPATCH_TOKEN=$TOKEN" || falhar "Falha ao definir o secret. Confira o login: supabase login"
echo "Secret definido. Conferindo (o valor nunca aparece):"
conferir_secret GITHUB_DISPATCH_TOKEN
echo "Pronto. Vale a partir da proxima invocacao (nao precisa redeployar)."
