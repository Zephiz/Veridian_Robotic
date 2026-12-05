@echo off
title Robot360 - robot check (read-only)
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is needed: winget install OpenJS.NodeJS.LTS & pause & exit /b 1)
node pipeline\pose-logger.mjs --check %*
pause
