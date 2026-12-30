#!/usr/bin/env bash
# Menu dos testes de API / Jest (equivalente a rodar_testes.bat; mesma numeracao).
source "$(dirname "${BASH_SOURCE[0]}")/scripts/comum.sh"
cd "$RAIZ" || exit 1
rodar() { # rodar [nomes dos arquivos em tests/, sem .test.ts]; vazio = todos
  local arqs=() t
  for t in "$@"; do arqs+=("tests/$t.test.ts"); done
  salvar_saida test-results npx jest "${arqs[@]}" --runInBand --verbose
}

limpar_com_backup() {
  echo; echo "ATENCAO: este teste apagara todos os dados do usuario de teste."
  echo "Um backup sera feito antes e restore depois."
  confirmar "Tem certeza?" || return 0
  ./backup.sh || { echo "[ERRO] Backup falhou; nada foi apagado."; return 1; }
  ./limpar_test.sh
  ./restore.sh || { echo "[ERRO] Restore falhou. O backup esta em tests/backup_data/; tente de novo pela opcao 11."; return 1; }
}

nivel_logs() {
  local n nivel
  echo "  1 - DEBUG    2 - INFO    3 - ERROR    4 - NONE"
  read -rp "Nivel (1-4): " n
  case "$n" in
    1) nivel=debug ;; 2) nivel=info ;; 3) nivel=error ;; 4) nivel=none ;;
    *) echo "Nivel invalido."; return 1 ;;
  esac
  (exigir_supabase) || return 1
  definir_secrets "LOG_LEVEL=$nivel" "ENVIRONMENT=test" && echo "Configurado: $nivel"
}

while true; do
  cat <<'T'

================================================
  ARQUITETO DE VALOR - TESTES AUTOMATIZADOS
================================================
  --- Modulos de dominio ---
   1. Todos os modulos (dominio + seguranca)
   2. Contas              3. Categorias
   4. Transacoes          5. Transferencias
   6. Lembretes           7. Assistente de Lancamentos
   8. Objetivos          18. Investimentos
  19. Agregados (compartilhamento)

  --- Seguranca ---
  13. Todos os testes de seguranca
  14. RLS (isolamento entre usuarios)
  15. Triggers (FK cross-user, protecoes)
  16. RPCs (SECURITY INVOKER)
  17. Auth + CORS

  --- Manutencao ---
   9. Limpar (com backup e restore)
  10. Backup manual
  11. Restore manual
  12. Configurar nivel de logs

   0. Sair
T
  read -rp "Digite a opcao (0-19): " OPC || exit 0
  case "$OPC" in
    0) exit 0 ;;
    1) rodar ;;
    2) rodar 01_contas ;;
    3) rodar 02_categorias ;;
    4) rodar 03_transacoes ;;
    5) rodar 04_transferencias ;;
    6) rodar 05_lembretes ;;
    7) rodar 06_assistente ;;
    8) rodar 11_objetivos ;;
    9) limpar_com_backup ;;
    10) ./backup.sh ;;
    11) echo "ATENCAO: vai recriar dados a partir do ultimo backup."; confirmar "Tem certeza?" && ./restore.sh ;;
    12) nivel_logs ;;
    13) rodar 07_seguranca_rls 08_seguranca_triggers 09_seguranca_rpc 10_seguranca_auth_cors ;;
    14) rodar 07_seguranca_rls ;;
    15) rodar 08_seguranca_triggers ;;
    16) rodar 09_seguranca_rpc ;;
    17) rodar 10_seguranca_auth_cors ;;
    18) rodar 12_investimentos ;;
    19) rodar 13_agregados ;;
    *) echo "Opcao invalida."; continue ;;
  esac
  pausar
done
