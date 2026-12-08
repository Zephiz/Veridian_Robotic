@echo off
rem robot360 check ^| new ^| process ^| view ^| las ^| site ^| bim  (in PowerShell: .\robot360 check)
where node >nul 2>nul || (echo Node.js is needed: winget install OpenJS.NodeJS.LTS & exit /b 1)
node "%~dp0pipeline\robot360.mjs" %*
