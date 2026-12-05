@echo off
rem robot360 log ^| new ^| process ^| view ^| las ^| site ^| bim  (in PowerShell: .\robot360 log)
where node >nul 2>nul || (echo Node.js is needed: winget install OpenJS.NodeJS.LTS & exit /b 1)
node "%~dp0pipeline\robot360.mjs" %*
