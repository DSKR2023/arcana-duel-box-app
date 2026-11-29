@echo off
rem Rebuilds ArcanaDuelBox_single.html (one file with all code and images inside) from the files in js\ css\ assets\ .
setlocal EnableExtensions
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto no_node
node tools\make_single.js
pause
exit /b 0

:no_node
echo Node.js was not found. Install the LTS version from https://nodejs.org/ and run this file again.
pause
exit /b 1
