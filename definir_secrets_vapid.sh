#!/usr/bin/env bash
# Gera o par de chaves VAPID (notificacoes do navegador) e grava como secrets (equivalente ao .bat).
# Rode UMA vez: trocar as chaves invalida todas as inscricoes e cada usuario precisa ativar de novo.
source "$(dirname "${BASH_SOURCE[0]}")/scripts/comum.sh"
exigir_supabase
# Sem conseguir listar nao da para saber se ja existem chaves: para aqui em vez de sobrescrever.
LISTA="$(supabase secrets list --project-ref "$PROJECT_REF")" || falhar "Nao foi possivel listar os secrets. Confira: supabase login"
if grep -q VAPID_PRIVATE_KEY <<< "$LISTA"; then
  echo "VAPID_PRIVATE_KEY ja existe neste projeto."
  confirmar "Gerar chaves NOVAS e invalidar as inscricoes atuais?" || exit 0
fi

echo "Gerando chaves..."
CHAVES="$(node -e "const c=require('crypto').createECDH('prime256v1');c.generateKeys();console.log(c.getPublicKey().toString('base64url')+' '+c.getPrivateKey().toString('base64url'))")" \
  || falhar "Nao foi possivel gerar as chaves."
read -r PUBLICA PRIVADA <<< "$CHAVES"
definir_secrets "VAPID_PUBLIC_KEY=$PUBLICA" "VAPID_PRIVATE_KEY=$PRIVADA" || falhar "Nao foi possivel gravar as chaves. Confira: supabase login"
echo; echo "Pronto: VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY definidos."
