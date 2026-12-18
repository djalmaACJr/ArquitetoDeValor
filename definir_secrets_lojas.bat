@echo off
chcp 65001 >nul
setlocal

rem Define os secrets das APIs de lojas usadas pela Edge Function `compras` (assistente de compras, v15.0.0):
rem   ML_CLIENT_ID / ML_CLIENT_SECRET            app do Mercado Livre (developers.mercadolivre.com.br > Minhas aplicacoes)
rem   AMAZON_CREATORS_ID / AMAZON_CREATORS_SECRET credenciais da Creators API (Central de Associados > Ferramentas > Creators API)
rem O valor e digitado oculto (nao aparece na tela nem fica no historico) e nunca e exibido de volta.
rem A tag de associado da Amazon NAO e secret: vai em /admin/afiliados (campo Identificador).

set PROJECT_REF=ftpelncgrakpphytfrfo

echo ================================
echo   Secrets das APIs de lojas
echo ================================
echo.
echo   1 - Mercado Livre (ID + Secret, em sequencia)
echo   2 - Amazon Creators API (ID + Secret, em sequencia)
echo   3 - Os quatro
echo.
set /p OPCAO="Opcao: "

if "%OPCAO%"=="1" ( call :ml & goto fim )
if "%OPCAO%"=="2" ( call :amazon & goto fim )
if "%OPCAO%"=="3" ( call :ml & call :amazon & goto fim )
echo Opcao invalida. Nada foi alterado.
goto fim

:ml
call :definir ML_CLIENT_ID
call :definir ML_CLIENT_SECRET
goto :eof

:amazon
call :definir AMAZON_CREATORS_ID
call :definir AMAZON_CREATORS_SECRET
goto :eof

rem --- %1 = nome do secret ---
:definir
set "VALOR="
echo.
echo -- %~1 --
for /f "usebackq delims=" %%i in (`powershell -NoProfile -Command "$s = Read-Host -AsSecureString 'Cole o valor (oculto)'; [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))"`) do set "VALOR=%%i"

if not defined VALOR (
  echo Nenhum valor informado. %~1 nao foi alterado.
  goto :eof
)
echo Valor recebido (oculto). Projeto %PROJECT_REF%.
set /p confirma="Aplicar %~1? (s/N): "
if /i not "%confirma%"=="s" (
  echo Cancelado. %~1 nao foi alterado.
  set "VALOR="
  goto :eof
)
supabase secrets set %~1="%VALOR%" --project-ref %PROJECT_REF%
if errorlevel 1 (
  echo [ERRO] Falha ao definir %~1. Confira o login: supabase login
) else (
  echo %~1 definido. Conferindo (so o nome aparece, nunca o valor^):
  supabase secrets list --project-ref %PROJECT_REF% | findstr /i "%~1"
)
set "VALOR="
goto :eof

:fim
echo.
echo As Edge Functions leem o novo valor na proxima invocacao (nao precisa redeployar).
pause
endlocal
