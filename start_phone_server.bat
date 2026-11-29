@echo off
rem Lets phones / tablets on the SAME Wi-Fi play the game from this PC (needs Node.js, no internet needed).
rem Keep this window open while playing; close it (or press Ctrl+C) to stop.
setlocal EnableExtensions
cd /d "%~dp0"
title ARCANA DUEL BOX - phone server
where node >nul 2>nul
if errorlevel 1 goto no_node
node tools\lan_server.js
pause
exit /b 0

:no_node
echo Node.js was not found. Install the LTS version from https://nodejs.org/ and run this file again.
pause
exit /b 1
