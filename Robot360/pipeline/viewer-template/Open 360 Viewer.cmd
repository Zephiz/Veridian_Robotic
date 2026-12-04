@echo off
title 360 viewer
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is needed: https://nodejs.org & pause & exit /b 1)
node serve.mjs --open
pause
