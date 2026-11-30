@echo off
rem Builds the Windows (PC) version and publishes it as a GitHub Release (the exe then tells players a new version exists).
rem Raise the version first if needed:  node tools\version.js bump
setlocal EnableExtensions
cd /d "%~dp0"
title ARCANA DUEL BOX - release the PC version
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found.
  pause
  exit /b 1
)
set "NOTE="
set /p NOTE=What changed? (press Enter to skip):
if defined NOTE (
  node tools\release_pc.js --notes "%NOTE:"='%"
) else (
  node tools\release_pc.js
)
pause
