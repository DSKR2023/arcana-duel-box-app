@echo off
rem ARCANA DUEL BOX launcher. Tries, in this order: packaged exe -> Electron -> Edge/Chrome app window -> default browser.
setlocal EnableExtensions
cd /d "%~dp0"
title ARCANA DUEL BOX
if exist "dist\ArcanaDuelBox-win32-x64\ArcanaDuelBox.exe" goto run_packaged
if exist "node_modules\electron\dist\electron.exe" goto run_electron
goto run_browser

:run_packaged
start "" "dist\ArcanaDuelBox-win32-x64\ArcanaDuelBox.exe"
exit /b 0

:run_electron
start "" "node_modules\electron\dist\electron.exe" "%~dp0."
exit /b 0

:run_browser
where node >nul 2>nul
if not errorlevel 1 start "ARCANA voice sync" /min node tools\voice_sync.js --watch
set "URL=%~dp0index.html"
set "URL=file:///%URL:\=/%"
set "BROWSER="
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" set "BROWSER=%LocalAppData%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER goto run_default
rem a private profile folder keeps the P2P-friendly flag and the saved name/volume next to the game
start "" "%BROWSER%" --app="%URL%" --disable-features=WebRtcHideLocalIpsWithMdns --autoplay-policy=no-user-gesture-required --user-data-dir="%~dp0.browser_profile"
exit /b 0

:run_default
start "" "%~dp0index.html"
exit /b 0
