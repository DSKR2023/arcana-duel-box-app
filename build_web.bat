@echo off
rem Builds the Web version: a plain static folder that can be put on any https web host, so phones and PCs
rem can open it, install it as an app and play against each other.
rem Result folder : dist\web\                    (upload this folder to your host)
rem Result zip    : dist\ArcanaDuelBox_web.zip
rem (To publish to GitHub Pages and bump the version, use update_web.bat instead.)
setlocal EnableExtensions
cd /d "%~dp0"
title ARCANA DUEL BOX - build web version
where node >nul 2>nul
if errorlevel 1 goto no_node

echo [1/2] Building dist\web ...
node tools\build_web.js --out dist\web
if errorlevel 1 goto fail

echo [2/2] Making a zip...
if exist "dist\ArcanaDuelBox_web.zip" del /q "dist\ArcanaDuelBox_web.zip"
powershell -NoProfile -Command "Compress-Archive -Path 'dist\web\*' -DestinationPath 'dist\ArcanaDuelBox_web.zip' -Force"
if errorlevel 1 goto fail

echo.
echo Done.
echo   Folder : %~dp0dist\web
echo   Zip    : %~dp0dist\ArcanaDuelBox_web.zip
echo To try it on your phone at home, run start_phone_server.bat. To publish an update, run update_web.bat.
pause
exit /b 0

:no_node
echo Node.js was not found. Install the LTS version from https://nodejs.org/ and run this file again.
pause
exit /b 1

:fail
echo.
echo The build failed. Check the messages above.
pause
exit /b 1
