@echo off
title Robot360 - capture wizard (keep open while logging)
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is needed: winget install OpenJS.NodeJS.LTS & pause & exit /b 1)
rem "Update & restart" in the wizard ends the server with code 75: it is started again here, in this window.
set ROBOT360_LAUNCHER=1
set "ARGS=%*"
:run
node pipeline\wizard\server.mjs %ARGS%
if "%errorlevel%"=="75" (
  set "ARGS=%* --no-open --restarted"
  goto run
)
pause
