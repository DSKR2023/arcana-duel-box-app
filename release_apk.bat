@echo off
rem Builds the Android app (APK) and publishes it to the download project on GitHub.
rem Raise the version first if needed:  node toolsersion.js bump
setlocal EnableExtensions
cd /d "%~dp0"
title ARCANA DUEL BOX - release the Android app
node toolselease_apk.js
pause
