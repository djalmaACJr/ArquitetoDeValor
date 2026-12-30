#!/usr/bin/env bash
# APAGA os dados do usuario de teste (suite 99_limpar; equivalente a limpar_test.bat).
# Prefira a opcao 9 de rodar_testes.sh, que faz backup antes e restore depois.
source "$(dirname "${BASH_SOURCE[0]}")/scripts/comum.sh"
cd "$RAIZ" || exit 1
salvar_saida test-results npx jest tests/99_limpar.test.ts --runInBand --verbose --testPathIgnorePatterns=""
