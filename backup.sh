#!/usr/bin/env bash
# Backup dos dados do usuario de teste (equivalente a backup.bat)
source "$(dirname "${BASH_SOURCE[0]}")/scripts/comum.sh"
cd "$RAIZ" || exit 1
echo; echo "Fazendo backup dos dados..."
npx ts-node -r dotenv/config tests/backup.ts
