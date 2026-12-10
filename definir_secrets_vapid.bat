@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

rem Gera o par de chaves VAPID (notificacoes do navegador) e grava como secrets
rem das Edge Functions. Rode UMA vez: trocar as chaves invalida todas as
rem inscricoes e cada usuario precisa ativar de novo.

set PROJECT_REF=ftpelncgrakpphytfrfo
set ARQ=%TEMP%\vapid_%RANDOM%.env

supabase secrets list --project-ref %PROJECT_REF% | findstr /c:"VAPID_PRIVATE_KEY" >nul
if not errorlevel 1 (
  echo VAPID_PRIVATE_KEY ja existe neste projeto.
  set /p confirma="Gerar chaves NOVAS e invalidar as inscricoes atuais? (s/N): "
  if /i not "!confirma!"=="s" goto fim
)

echo Gerando chaves...
call node -e "const c=require('crypto').createECDH('prime256v1');c.generateKeys();require('fs').writeFileSync(process.argv[1],'VAPID_PUBLIC_KEY='+c.getPublicKey().toString('base64url')+'\nVAPID_PRIVATE_KEY='+c.getPrivateKey().toString('base64url')+'\n')" "%ARQ%"
if errorlevel 1 goto erro

call supabase secrets set --env-file "%ARQ%" --project-ref %PROJECT_REF%
set FALHOU=%errorlevel%
del "%ARQ%" >nul 2>&1
if not "%FALHOU%"=="0" goto erro

echo.
echo Pronto: VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY definidos.
pause
goto fim

:erro
echo [ERRO] Nao foi possivel gerar ou gravar as chaves. Confira: supabase login
del "%ARQ%" >nul 2>&1
pause

:fim
endlocal
