#!/usr/bin/env bash
# Define os secrets do Resend usados pela Edge Function entrada_email (equivalente ao .bat):
#   RESEND_API_KEY         chave da API (re_...)
#   RESEND_WEBHOOK_SECRET  segredo de assinatura do webhook (whsec_...)
# O valor e digitado oculto e nunca e exibido de volta.
source "$(dirname "${BASH_SOURCE[0]}")/scripts/comum.sh"
exigir_supabase
definir() { # definir <nome> <prefixo esperado>
  local valor
  echo; echo "-- $1 --"
  read -rsp "Cole o valor (oculto): " valor; echo
  if [ -z "$valor" ]; then echo "Nenhum valor informado. $1 nao foi alterado."; return 0; fi
  if [[ "$valor" != "$2"* ]]; then
    echo "O valor nao comeca com \"$2\" - parece o item errado. $1 nao foi alterado."; return 1
  fi
  confirmar "Aplicar $1 no projeto $PROJECT_REF?" || { echo "Cancelado. $1 nao foi alterado."; return 0; }
  definir_secrets "$1=$valor" || { echo "[ERRO] Falha ao definir $1. Confira o login: supabase login"; return 1; }
  echo "$1 definido. Conferindo (o valor nunca aparece):"
  conferir_secret "$1"
}

echo "=== Secrets do Resend ==="
echo "  1 - RESEND_API_KEY        (comeca com re_)"
echo "  2 - RESEND_WEBHOOK_SECRET (comeca com whsec_)"
echo "  3 - Os dois, em sequencia"
read -rp "Opcao: " OPCAO
rc=0
case "$OPCAO" in
  1) definir RESEND_API_KEY re_ || rc=1 ;;
  2) definir RESEND_WEBHOOK_SECRET whsec_ || rc=1 ;;
  3) definir RESEND_API_KEY re_ || rc=1; definir RESEND_WEBHOOK_SECRET whsec_ || rc=1 ;;
  *) falhar "Opcao invalida. Nada foi alterado." ;;
esac
echo; echo "As Edge Functions leem o novo valor na proxima invocacao (nao precisa redeployar)."
exit $rc
