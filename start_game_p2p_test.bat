@echo off
rem Opens TWO game windows (separate profiles) on this PC so you can test the P2P connection by yourself.
rem   Window A: press Start > "Play with another player" > Connect > Host > Issue invite code
rem   Window B: ... > Connect > Join > paste the invite code > Issue answer code, then paste it back in window A.
setlocal EnableExtensions
cd /d "%~dp0"
title ARCANA DUEL BOX - P2P test
set "URL=%~dp0index.html"
set "URL=file:///%URL:\=/%"
set "BROWSER="
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" set "BROWSER=%LocalAppData%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER goto no_browser
start "" "%BROWSER%" --app="%URL%" --window-position=0,0 --window-size=900,800 --disable-features=WebRtcHideLocalIpsWithMdns --autoplay-policy=no-user-gesture-required --user-data-dir="%~dp0.browser_profile_A"
start "" "%BROWSER%" --app="%URL%" --window-position=920,0 --window-size=900,800 --disable-features=WebRtcHideLocalIpsWithMdns --autoplay-policy=no-user-gesture-required --user-data-dir="%~dp0.browser_profile_B"
exit /b 0

:no_browser
echo Microsoft Edge or Google Chrome was not found.
echo Open index.html in two different browsers (or one normal + one private window) instead.
pause
exit /b 1
