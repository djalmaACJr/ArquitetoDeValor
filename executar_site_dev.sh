#!/usr/bin/env bash
# Sobe o frontend em modo dev e abre no navegador (equivalente a "executa Site modo dev.bat").
# Ctrl+C encerra o servidor.
source "$(dirname "${BASH_SOURCE[0]}")/scripts/comum.sh"
cd "$RAIZ/FrontEnd" || exit 1
URL=http://localhost:5173/
[ -d node_modules ] || falhar "Dependencias ausentes. Rode: cd FrontEnd && npm ci"

abrir_navegador() {
  local cmd=xdg-open
  command -v firefox >/dev/null 2>&1 && cmd=firefox
  echo; echo ">> Site no ar: $URL"
  echo ">> Abrindo com $cmd (se ele ja estava aberto, procure uma aba nova). Mantenha este terminal aberto."
  "$cmd" "$URL" >/dev/null 2>&1 || echo ">> O navegador nao abriu sozinho. Abra o endereco acima manualmente."
}

if porta_aberta 5173; then
  echo "Ja ha um servidor na porta 5173; abrindo o navegador."
  abrir_navegador &
  exit 0
fi

if ! grep -qsE '^VITE_SUPABASE_ANON_KEY=.+' .env .env.local || { grep -qs 'sua_chave_anon_aqui' .env && ! grep -qsE '^VITE_SUPABASE_ANON_KEY=.+' .env.local; }; then
  echo "[AVISO] Preencha VITE_SUPABASE_ANON_KEY em FrontEnd/.env: sem ela a pagina inicial abre, mas o login falha."
fi

(esperar_porta 5173 30 && abrir_navegador) &
exec npm run dev -- --strictPort
