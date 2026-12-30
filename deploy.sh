#!/usr/bin/env bash
# Deploy das Edge Functions do Supabase (equivalente a deploy.bat; mesma numeracao).
# Modulo novo: acrescente em MODULOS (aqui) e tambem no deploy.bat.
# Uso: ./deploy.sh            menu
#      ./deploy.sh <opcao>    direto (ex.: ./deploy.sh 16)
source "$(dirname "${BASH_SOURCE[0]}")/scripts/comum.sh"
# "opcao:funcao:descricao", na ordem do deploy de todos
MODULOS=(
  "2:contas:" "3:categorias:" "4:transacoes:" "5:transferencias:" "6:version:versao"
  "7:limpar:" "8:excluir_conta:" "9:filtros:" "10:assistente:" "11:lembretes:"
  "12:chat_mascote:" "13:ia_configs:" "14:faturas:" "15:objetivos:" "16:investimentos:"
  "17:convite:" "18:auditoria:" "19:agregados:compartilhamento"
  "20:entrada_email:webhook do e-mail de entrada / Resend"
  "25:crons:cron jobs / disparo do backup; publica tambem notificacoes"
  "26:notificacoes:inscricoes de notificacao do navegador"
  "27:murais:notas estilo post-it em quadros kanban"
  "28:notas_rapidas:post-it flutuante fora de murais"
  "29:agenda_feed:link ICS da Agenda para Google/Outlook"
  "30:feriados_locais:feriados municipais cadastrados na Agenda"
  "31:agenda_externas:agendas Google/Outlook vistas na Agenda"
)
FLAGS=()

listar_modulos() {
  local m n f d
  echo "   1 - Todos os modulos"
  for m in "${MODULOS[@]}"; do
    IFS=: read -r n f d <<< "$m"
    printf '  %2s - %s%s\n' "$n" "$f" "${d:+ ($d)}"
  done
}

# publicar <funcao...>: tenta todas e, no fim, lista as que falharam
publicar() {
  local f falhas=()
  for f in "$@"; do
    echo; echo "[DEPLOY${FLAGS[*]:+ ${FLAGS[*]}}] $f..."
    if supabase functions deploy "$f" --project-ref "$PROJECT_REF" "${FLAGS[@]}"; then
      echo "[OK] $f"
    else
      echo "[ERRO] $f"; falhas+=("$f")
    fi
  done
  echo
  [ ${#falhas[@]} -eq 0 ] || falhar "Falhou o deploy de: ${falhas[*]}"
  echo "=== Deploy concluido! ==="
  echo "Logs: https://supabase.com/dashboard/project/$PROJECT_REF/functions"
}

publicar_opcao() {
  local m n f d todas=()
  for m in "${MODULOS[@]}"; do
    IFS=: read -r n f d <<< "$m"
    todas+=("$f")
    if [ "$1" = "$n" ]; then
      if [ "$f" = crons ]; then publicar crons notificacoes; else publicar "$f"; fi
      return
    fi
  done
  [ "$1" = 1 ] || falhar "Opcao invalida!"
  publicar "${todas[@]}"
}

config_log() {
  local n nivel
  echo "  1 - DEBUG   2 - INFO   3 - ERROR (producao)   4 - NONE"
  read -rp "Digite o nivel (1-4): " n
  case "$n" in
    1) nivel=debug ;; 2) nivel=info ;; 3) nivel=error ;; 4) nivel=none ;;
    *) falhar "Nivel invalido. Nada foi alterado." ;;
  esac
  definir_secrets "LOG_LEVEL=$nivel" "ENVIRONMENT=production" || falhar "Falha ao definir. Confira: supabase login"
  echo "[OK] Logs configurados para: $nivel"
}

config_ia_key() {
  local chave
  cat <<'T'

=== IA_KEYS_ENCRYPTION_KEY ===
Criptografa (AES-256-GCM) as api_keys de IA em arqvalor.usuarios.ia_configs.
[!] ATENCAO: trocar este secret depois que ja houver chaves cadastradas TORNA
    ELAS ILEGIVEIS: todos precisarao recadastrar. Defina UMA vez por ambiente.
T
  confirmar "Continuar e gerar uma chave nova?" || return 0
  chave="$(node -e "console.log(require('crypto').randomBytes(32).toString('base64'))")" || falhar "Falha ao gerar a chave."
  echo "Chave gerada (guarde em local seguro como backup):"
  echo "  $chave"
  confirmar "Aplicar este valor como secret IA_KEYS_ENCRYPTION_KEY?" || { echo "Cancelado. Nenhuma alteracao feita."; return 0; }
  definir_secrets "IA_KEYS_ENCRYPTION_KEY=$chave" || falhar "Falha ao definir. Confira: supabase login"
  echo "[OK] Configurado. Faca deploy de ia_configs e chat_mascote para usarem o novo valor."
}

exigir_supabase
cd "$RAIZ" || exit 1

opcao="${1:-}"
if [ -z "$opcao" ]; then
  echo "=== DEPLOY - Supabase Functions ==="
  listar_modulos
  echo "  ---------------- CONFIGURACAO / OPCOES ----------------"
  echo "  21 - Configurar nivel de logs"
  echo "  22 - Configurar IA_KEYS_ENCRYPTION_KEY (cripto das api_keys de IA)"
  echo "  23 - Deploy com --debug"
  echo "  24 - Definir secrets do Resend"
  read -rp "Digite a opcao desejada (1-31): " opcao
fi

case "$opcao" in
  21) config_log ;;
  22) config_ia_key ;;
  23) FLAGS=(--debug); listar_modulos; read -rp "Modulo para deploy com --debug: " opcao; publicar_opcao "$opcao" ;;
  24) exec "$RAIZ/definir_secrets_resend.sh" ;;
  *)  publicar_opcao "$opcao" ;;
esac
