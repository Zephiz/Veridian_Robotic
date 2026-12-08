@echo off
setlocal
rem Starts the capture wizard in a minimised window (Hafiz 8 Dec): this first window opens that one and closes.
rem Quit in the wizard page (or closing the minimised window) stops it. Output also goes to %LOCALAPPDATA%\Robot360\wizard.log.
rem To see the window from the start: set ROBOT360_SHOW_WINDOW=1 before running this.
where node >nul 2>nul || (echo Node.js is needed: winget install OpenJS.NodeJS.LTS & pause & exit /b 1)
if not defined ROBOT360_LAUNCHER if not defined ROBOT360_SHOW_WINDOW (
  set "ROBOT360_LAUNCHER=1"
  start "Robot360 - capture wizard" /min cmd /c ""%~f0" %*"
  exit /b 0
)
title Robot360 - capture wizard (Quit in the wizard page stops it)
cd /d "%~dp0"
rem "Update & restart" in the wizard ends the server with code 75: it is started again here, in this window.
set ROBOT360_LAUNCHER=1
set "ARGS=%*"
:run
node pipeline\wizard\server.mjs %ARGS%
if "%errorlevel%"=="75" (
  set "ARGS=%* --no-open --restarted"
  goto run
)
rem Quit (code 0) closes this window. Anything else is a problem: keep the window open so it can be read.
if not "%errorlevel%"=="0" (
  echo.
  echo The wizard stopped with an error. The log is in %LOCALAPPDATA%\Robot360\wizard.log
  if exist "%LOCALAPPDATA%\Robot360\wizard.log" start "" notepad "%LOCALAPPDATA%\Robot360\wizard.log"
  pause
)
