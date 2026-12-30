# scripts/comum.sh - funcoes compartilhadas pelos .sh da raiz (equivalentes Linux dos .bat).
# Nao execute direto: cada script faz `source` deste arquivo.
set -uo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROJECT_REF=ftpelncgrakpphytfrfo

# O Playwright deste projeto ainda nao reconhece o Ubuntu 26.04; os navegadores
# do 24.04 funcionam nele. Remova quando uma versao nova do Playwright suportar.
if [ -r /etc/os-release ] && [ "$(. /etc/os-release; echo "$ID-$VERSION_ID")" = "ubuntu-26.04" ]; then
  export PLAYWRIGHT_HOST_PLATFORM_OVERRIDE="${PLAYWRIGHT_HOST_PLATFORM_OVERRIDE:-ubuntu24.04-x64}"
fi

falhar() { echo "[ERRO] $*" >&2; exit 1; }

exigir() { # exigir <comando> <como instalar>
  command -v "$1" >/dev/null 2>&1 || falhar "'$1' nao encontrado. $2"
}

exigir_supabase() {
  exigir supabase "Instale a Supabase CLI (https://supabase.com/docs/guides/cli) e rode: supabase login"
}

pausar() { echo; read -rp "Pressione Enter para continuar... " _ || exit 0; }

# confirmar "pergunta" -> sucesso so com s/S (padrao: nao)
confirmar() {
  local r=""
  read -rp "$1 (s/N): " r || true
  [[ "$r" == [sS] ]]
}

# definir_secrets NOME=VALOR... -> grava nas Edge Functions. Usa arquivo temporario
# (so do usuario) para o valor nao aparecer na lista de processos.
definir_secrets() (
  arq="$(mktemp)" || exit 1
  trap 'rm -f "$arq"' EXIT
  for par in "$@"; do printf "%s='%s'\n" "${par%%=*}" "${par#*=}" >> "$arq"; done
  supabase secrets set --env-file "$arq" --project-ref "$PROJECT_REF"
)

# Mostra so a linha do secret (a CLI lista nome e hash, nunca o valor)
conferir_secret() {
  supabase secrets list --project-ref "$PROJECT_REF" | grep -i -- "$1"
}

# salvar_saida <pasta> <comando...> -> mostra na tela, grava em arquivo e devolve o codigo do comando
salvar_saida() {
  local pasta="$1"; shift
  mkdir -p "$pasta"
  local arq="$pasta/resultado_$(date +%Y-%m-%d_%H-%M-%S).txt"
  echo "Salvando em: $arq"
  "$@" 2>&1 | tee "$arq"
}

porta_aberta() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

esperar_porta() { # esperar_porta <porta> <segundos>
  local i
  for ((i = 0; i < $2 * 2; i++)); do
    porta_aberta "$1" && return 0
    sleep 0.5
  done
  return 1
}
