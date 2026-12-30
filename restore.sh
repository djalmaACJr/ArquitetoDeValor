#!/usr/bin/env bash
# Restaura o ultimo backup do usuario de teste (equivalente a restore.bat)
source "$(dirname "${BASH_SOURCE[0]}")/scripts/comum.sh"
cd "$RAIZ" || exit 1
echo; echo "Restaurando dados..."
npx ts-node -r dotenv/config tests/restore.ts
