@echo off
rem Double-click to get the latest Robot360 code on this laptop (git pull). Never deletes or overwrites your own edits:
rem if git can't update cleanly it stops and says so. Sessions and recordings live in Google Drive, not here.
setlocal
cd /d "%~dp0"
title Update Veridian_Robotic
echo Updating %CD%
echo.
where git >nul 2>nul
if errorlevel 1 (
  echo git is not installed on this laptop. Install it with:  winget install Git.Git
  echo then close this window and double-click this file again.
  goto end
)
set "CHG=%TEMP%\veridian_local_changes.txt"
git status --porcelain --untracked-files=no > "%CHG%" 2>nul
for %%A in ("%CHG%") do if %%~zA gtr 0 (
  echo NOTE: these files were changed on this laptop. They are kept; the update goes ahead if it doesn't touch them:
  type "%CHG%"
  echo.
)
git pull --ff-only
if errorlevel 1 (
  echo.
  echo ============================================================
  echo  UPDATE FAILED - nothing was changed on this laptop.
  echo  Usual reasons: no internet, not signed in to GitHub, or a
  echo  file changed here is also changed in the update.
  echo  Send a screenshot of this window in the project chat.
  echo ============================================================
  goto end
)
rem Switch on the commit check (no Insta360 SDK, footage or files over 10 MB in git): .githooks\pre-commit
git config core.hooksPath .githooks
echo.
echo ============================================================
for /f "delims=" %%L in ('git log -1 --format^="%%h  %%s  (%%cr)"') do echo  UP TO DATE: %%L
echo  If Capture Wizard is open, press "Update ^& restart" at the top
echo  of the wizard page (or close its black window and
echo  double-click Capture Wizard.cmd again).
echo ============================================================
:end
echo.
pause
