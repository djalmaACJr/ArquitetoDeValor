#!/usr/bin/env bash
# Menu dos testes E2E / Playwright (equivalente a rodar_testes_e2e.bat; mesma numeracao).
source "$(dirname "${BASH_SOURCE[0]}")/scripts/comum.sh"
cd "$RAIZ/FrontEnd" || exit 1
VITE_PID=""
encerrar_vite() { # so o Vite que este script iniciou (setsid: grupo proprio)
  [ -n "$VITE_PID" ] && kill -- "-$VITE_PID" 2>/dev/null
  VITE_PID=""
}
trap encerrar_vite EXIT
trap 'exit 130' INT TERM

preparar() {
  [ -d node_modules/@playwright ] || npm ci || return 1
  # Rapido quando os navegadores ja estao instalados
  npx playwright install firefox chromium || return 1
  porta_aberta 5173 && return 0
  mkdir -p e2e/test-results
  echo "Iniciando \"npm run dev:e2e\" (log em FrontEnd/e2e/test-results/vite.log)..."
  setsid npm run dev:e2e > e2e/test-results/vite.log 2>&1 &
  VITE_PID=$!
  esperar_porta 5173 30 || { echo "[ERRO] O Vite nao subiu:"; tail -n 20 e2e/test-results/vite.log; encerrar_vite; return 1; }
}

rodar() { # rodar <web|mobile> [spec sem .spec.ts]
  local script=test:e2e args=()
  [ "$1" = mobile ] && script=test:e2e:mobile
  [ -n "${2:-}" ] && args=(-- "e2e/tests/$2.spec.ts")
  preparar || return 1
  salvar_saida e2e/test-results npm run "$script" "${args[@]}"
}

while true; do
  cat <<'T'

================================================
  ARQUITETO DE VALOR - TESTES E2E (PLAYWRIGHT)
================================================
  --- Execucao completa ---
   1. Todos web (Firefox)
   2. Todos mobile (Chromium, viewport/toque do Pixel 7)

  --- Por area (web / Firefox) ---
   3. Cadastro                    4. Contas
   5. Categorias                  6. Navegacao e Persistencia
   7. Extrato (Lancamentos)       8. Dashboard
   9. Relatorios                 10. Transferencias
  11. Lembretes                  12. Assistente de Lancamentos
  13. Objetivos                  14. Investimentos
  15. Compartilhamento (Agregados)
  16. Seletor de espaco (Agregados)
  17. Sessao (aba inativa / seguranca)

  --- Por area (mobile) ---
  18. Teclado (campo focado visivel)

  --- Ferramentas ---
  19. Abrir relatorio HTML do ultimo run (Ctrl+C encerra)
  20. Modo visual (--ui)
   0. Sair
T
  read -rp "Digite a opcao (0-20): " OPC || exit 0
  case "$OPC" in
    0) exit 0 ;;
    1) rodar web ;;
    2) rodar mobile ;;
    3) rodar web 00_cadastro ;;
    4) rodar web 01_contas ;;
    5) rodar web 02_categorias ;;
    6) rodar web 03_navegacao ;;
    7) rodar web 04_extrato ;;
    8) rodar web 05_dashboard ;;
    9) rodar web 06_relatorios ;;
    10) rodar web 07_transferencias ;;
    11) rodar web 08_lembretes ;;
    12) rodar web 09_assistente ;;
    13) rodar web 10_objetivos ;;
    14) rodar web 11_investimentos ;;
    15) rodar web 12_agregados ;;
    16) rodar web 13_seletor_espaco ;;
    17) rodar web 12_seguranca_sessao ;;
    18) rodar mobile 14_teclado_mobile ;;
    19) npm run test:e2e:report ;;
    20) preparar && echo "Feche a janela do Playwright para voltar ao menu." && npm run test:e2e:ui ;;
    *) echo "Opcao invalida."; continue ;;
  esac
  pausar
done
