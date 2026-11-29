@echo off
rem FIRST-TIME setup of the GitHub repository + GitHub Pages (needs Node.js, Git and the GitHub CLI "gh").
rem After this, use update_web.bat to publish updates.
setlocal EnableExtensions
cd /d "%~dp0"
title ARCANA DUEL BOX - GitHub setup
where node >nul 2>nul
if errorlevel 1 goto no_node
where git >nul 2>nul
if errorlevel 1 goto no_git
where gh >nul 2>nul
if errorlevel 1 goto no_gh
set "GHUSER="
set /p GHUSER=GitHub user name to publish under:
if not defined GHUSER goto end
node tools\github_setup.js --user "%GHUSER%"
:end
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

:no_gh
echo The GitHub CLI (gh) was not found. Install it from https://cli.github.com/ , run "gh auth login", then run this file again.
pause
exit /b 1
