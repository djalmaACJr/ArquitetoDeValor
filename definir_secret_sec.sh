#!/usr/bin/env bash
# Define o secret SEC_CONTACT_EMAIL nas Edge Functions (equivalente ao .bat de mesmo nome).
# A SEC (EDGAR) exige um contato no User-Agent e devolve 403 sem ele. Sem o secret, so a
# fonte de stocks/REITs fica desligada. O e-mail escolhido aparece nos logs da SEC.
source "$(dirname "${BASH_SOURCE[0]}")/scripts/comum.sh"
exigir_supabase
echo "=== SEC_CONTACT_EMAIL ==="
read -rp "E-mail de contato: " EMAIL
[ -n "$EMAIL" ] || { echo "Nenhum e-mail informado. Nada foi alterado."; exit 0; }
[[ "$EMAIL" =~ ^[^\ @\']+@[^\ @\']+\.[^\ @\']+$ ]] || falhar "\"$EMAIL\" nao parece um e-mail valido. Nada foi alterado."
confirmar "Definir SEC_CONTACT_EMAIL=$EMAIL no projeto $PROJECT_REF?" || { echo "Cancelado. Nenhuma alteracao feita."; exit 0; }
definir_secrets "SEC_CONTACT_EMAIL=$EMAIL" || falhar "Falha ao definir o secret. Confira o login: supabase login"
echo "Secret definido. Conferindo:"
conferir_secret SEC_CONTACT_EMAIL
echo "Pronto. Vale a partir da proxima invocacao (nao precisa redeployar)."
