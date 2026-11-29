@echo off
rem Publishes an update: version +1 -> builds the Web version into docs\ -> git commit -> git push (GitHub Pages).
rem Version numbers go 0.0.001, 0.0.002, ... 0.0.009, 0.0.01, 0.0.011 ... (see tools\version.js).
rem Needs Node.js and Git. First time only: run setup_github.bat.
setlocal EnableExtensions
cd /d "%~dp0"
title ARCANA DUEL BOX - publish update
where node >nul 2>nul
if errorlevel 1 goto no_node
where git >nul 2>nul
if errorlevel 1 goto no_git
node tools\version.js
echo.
set "NOTE="
set /p NOTE=What changed? (press Enter to skip):
if not defined NOTE goto nonote
set "NOTE=%NOTE:"='%"
node tools\publish.js --message "%NOTE%"
goto afterpub
:nonote
node tools\publish.js
:afterpub
echo.
pause
exit /b 0

:no_node
echo Node.js was not found. Install the LTS version from https://nodejs.org/ and run this file again.
pause
exit /b 1

:no_git
echo Git was not found. Install Git for Windows from https://git-scm.com/ and run this file again.
pause
exit /b 1
