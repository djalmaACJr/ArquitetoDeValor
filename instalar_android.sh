#!/usr/bin/env bash
# Publica o OTA, compila e instala o APK debug via USB (equivalente a instalar_android.bat).
# ATENCAO: o OTA vai para TODOS os aparelhos com o app instalado.
source "$(dirname "${BASH_SOURCE[0]}")/scripts/comum.sh"
export ANDROID_HOME="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}"
ADB="$ANDROID_HOME/platform-tools/adb"
[ -x "$ADB" ] || ADB="$(command -v adb || true)"

echo "=== ARQUITETO DE VALOR - INSTALADOR ANDROID (USB) ==="

# Confere tudo ANTES de publicar: o OTA nao pode sair se a instalacao nem tem como rodar.
exigir java "Instale o JDK 21: sudo apt install openjdk-21-jdk"
[ -d "$ANDROID_HOME" ] || falhar "Android SDK nao encontrado em $ANDROID_HOME (defina ANDROID_HOME)."
[ -n "$ADB" ] || falhar "adb nao encontrado. Instale o platform-tools do Android SDK."
"$ADB" get-state >/dev/null 2>&1 || falhar "Nenhum celular pronto (ou ha mais de um). Conecte via USB, ative a depuracao USB e confira com: $ADB devices"

erro_passo() {
  echo; echo "[ERRO] Falhou no passo $1."
  echo "Passo 1: confira o .env da raiz (chaves do OTA) e a internet."
  echo "Depois disso: verifique se o celular esta conectado e com \"Instalar via USB\" ativo."
  exit 1
}

# 1 vem antes da instalacao: o APK recem-instalado busca o pacote mais recente do
# servidor, que precisa ser este mesmo codigo. O script ja roda o "npm run build".
echo "[1/4] Compilando e publicando atualizacao OTA..."
cd "$RAIZ/FrontEnd" && npm run publish:ota || erro_passo 1

# sync, nao copy: tambem atualiza o registro de plugins nativos no Gradle.
echo "[2/4] Sincronizando arquivos e plugins nativos com o Capacitor..."
npx cap sync android || erro_passo 2

echo "[3/4] Compilando e instalando APK no celular..."
echo ">> OLHE PARA A TELA DO CELULAR AGORA E ACEITE A INSTALACAO <<"
# via bash: o gradlew esta no git sem permissao de execucao
cd android && bash ./gradlew installDebug || erro_passo 3

echo "[4/4] Iniciando o aplicativo no celular..."
"$ADB" shell am start -n br.com.arquitetodevalor.app/br.com.arquitetodevalor.app.MainActivity || erro_passo 4
echo; echo "CONCLUIDO! O app deve estar aberto no seu celular."
