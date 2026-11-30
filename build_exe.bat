@echo off
rem Builds the distributable version (needs Node.js; internet is needed the first time only).
rem Result folder : dist\ArcanaDuelBox-win32-x64\   (contains ArcanaDuelBox.exe and README.txt)
rem Result zip    : dist\ArcanaDuelBox_win64.zip
rem Voices are left out by default (the zip is meant for other people). Add them for your own copy:  build_exe.bat withvoice
rem Only the files the game needs are copied into a temporary folder first, so original_images, tools,
rem node_modules and the .bat files never end up in the distributed version.
setlocal EnableExtensions
cd /d "%~dp0"
title ARCANA DUEL BOX - build distributable
where node >nul 2>nul
if errorlevel 1 goto no_node
where npm >nul 2>nul
if errorlevel 1 goto no_node

echo [1/5] Installing build tools (first time only)...
call npm install --no-audit --no-fund
if errorlevel 1 goto fail

echo [2/5] Rebuilding the single-file version...
call node tools\make_single.js
if errorlevel 1 goto fail

echo [3/5] Collecting the files needed by the game...
if exist "build_tmp" rmdir /s /q "build_tmp"
mkdir "build_tmp"
copy /y "index.html" "build_tmp\" >nul
copy /y "main.js" "build_tmp\" >nul
copy /y "package.json" "build_tmp\" >nul
xcopy /e /i /y /q "css" "build_tmp\css" >nul
xcopy /e /i /y /q "js" "build_tmp\js" >nul
xcopy /e /i /y /q "assets" "build_tmp\assets" >nul
copy /y "manifest.webmanifest" "build_tmp\" >nul
xcopy /e /i /y /q "icons" "build_tmp\icons" >nul
rem Voices are NOT put in the zip that is handed to other players. For a private build for yourself: build_exe.bat withvoice
if /i "%~1"=="withvoice" (
  echo   - adding the voices ^(slim copies^)...
  python toolsoice_slim.py voice build_tmpoice --cache dist\_voice_slim_cache
  if errorlevel 1 xcopy /e /i /y /q "voice" "build_tmpoice" >nul
)
if not exist "build_tmp\index.html" goto fail
if not exist "build_tmp\assets" goto fail

echo [4/5] Building the Windows exe...
call npx electron-packager build_tmp ArcanaDuelBox --platform=win32 --arch=x64 --out=dist --overwrite
if errorlevel 1 goto fail
if not exist "dist\ArcanaDuelBox-win32-x64\ArcanaDuelBox.exe" goto fail
if exist "tools\dist_README.txt" copy /y "tools\dist_README.txt" "dist\ArcanaDuelBox-win32-x64\README.txt" >nul
rmdir /s /q "build_tmp"

echo [5/5] Making a zip for distribution...
if exist "dist\ArcanaDuelBox_win64.zip" del /q "dist\ArcanaDuelBox_win64.zip"
powershell -NoProfile -Command "Compress-Archive -Path 'dist\ArcanaDuelBox-win32-x64' -DestinationPath 'dist\ArcanaDuelBox_win64.zip' -Force"
if errorlevel 1 goto fail

echo.
echo Done.
echo   Folder : %~dp0dist\ArcanaDuelBox-win32-x64
echo   Zip    : %~dp0dist\ArcanaDuelBox_win64.zip
echo Give the zip (or the whole folder) to other players.
echo They only need to unzip it and double-click ArcanaDuelBox.exe  (Node.js is not needed).
pause
exit /b 0

:no_node
echo Node.js was not found. Install the LTS version from https://nodejs.org/ and run this file again.
pause
exit /b 1

:fail
if exist "build_tmp" rmdir /s /q "build_tmp"
echo.
echo The build failed. Check the messages above (internet connection / antivirus / path with special characters).
pause
exit /b 1
