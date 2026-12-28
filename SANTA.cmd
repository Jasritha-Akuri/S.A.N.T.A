@echo off
setlocal
title S.A.N.T.A Server
cd /d "%~dp0"

where bun >nul 2>nul
if not errorlevel 1 goto usebun
if defined FREEBUFF_BUN goto usebuff

echo Bun was not found.
echo Install Bun from https://bun.sh, or start this file from Freebuff.
pause
exit /b 1

:usebun
bun run src/server.ts
goto end

:usebuff
"%FREEBUFF_BUN%" run src/server.ts
goto end

:end
if errorlevel 1 pause
endlocal
