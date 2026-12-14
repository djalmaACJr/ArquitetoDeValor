@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

rem (Tambem usado pelo disparo agendado do backup, as 03:00, via pg_cron.)
rem Define o secret GITHUB_DISPATCH_TOKEN nas Edge Functions do Supabase.
rem Ele permite o botao "Fazer backup agora" em /admin/crons: a funcao `crons`
rem pede ao GitHub pra rodar o workflow backup-db.yml (workflow_dispatch).
rem
rem Crie o token em GitHub > Settings > Developer settings > Personal access tokens >
rem Fine-grained tokens:
rem   - Repository access: SOMENTE o repositorio ArquitetoDeValor
rem   - Permissions > Repository > Actions: Read and write  (nada mais)
rem   - Validade curta (ex.: 90 dias) - anote para renovar
rem Sem o secret, o botao responde "Disparo manual nao configurado" (nada quebra).

set PROJECT_REF=ftpelncgrakpphytfrfo

echo ================================
echo   GITHUB_DISPATCH_TOKEN
echo ================================
echo.
set /p GH_TOKEN="Token (fine-grained, so Actions: Read and write): "

if "%GH_TOKEN%"=="" (
  echo Nenhum token informado. Nada foi alterado.
  pause
  goto fim
)

echo.
echo Sera definido: GITHUB_DISPATCH_TOKEN  (projeto %PROJECT_REF%)
set /p confirma="Aplicar? (s/N): "
if /i not "%confirma%"=="s" (
  echo Cancelado. Nenhuma alteracao feita.
  pause
  goto fim
)

echo.
supabase secrets set GITHUB_DISPATCH_TOKEN="%GH_TOKEN%" --project-ref %PROJECT_REF%
if errorlevel 1 (
  echo.
  echo [ERRO] Falha ao definir o secret. Confira o login: supabase login
  pause
  goto fim
)

echo.
echo Secret definido. Conferindo (so os nomes aparecem, nunca os valores):
supabase secrets list --project-ref %PROJECT_REF% | findstr /i "GITHUB_DISPATCH_TOKEN"
echo.
echo Pronto. As Edge Functions leem o novo valor na proxima invocacao
echo (nao precisa redeployar a funcao, mas o endpoint novo precisa de deploy: deploy.bat).
pause

:fim
endlocal
