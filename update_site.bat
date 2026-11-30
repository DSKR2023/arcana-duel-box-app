@echo off
rem Updates the public site on Vercel: home page + browser version + phone version (voices included).
rem Add the word "bump" to raise the version first:  update_site.bat bump
setlocal EnableExtensions
cd /d "%~dp0"
title ARCANA DUEL BOX - update the site (Vercel)
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found.
  pause
  exit /b 1
)
if /i "%~1"=="bump" (
  node tools\deploy_site.js --bump
) else (
  node tools\deploy_site.js
)
pause
