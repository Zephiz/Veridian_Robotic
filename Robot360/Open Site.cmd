@echo off
title Robot360 - site viewer
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is needed: winget install OpenJS.NodeJS.LTS & pause & exit /b 1)
rem Opens the only site, or the one named: "Open Site.cmd" office
if "%~1"=="" (node pipeline\robot360.mjs view --site --open) else (node pipeline\robot360.mjs view --site %1 --open)
pause
