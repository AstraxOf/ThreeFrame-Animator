@echo off
title ThreeFrame Animator
cd /d "%~dp0"
rem Get the latest version from GitHub, then start this file again, as it may have changed
if "%~1"=="--updated" goto updated
where node >nul 2>nul && (node actualizar.js & "%~f0" --updated)
:updated
set "ELECTRON=node_modules\electron\dist\electron.exe"
set "FFMPEG=node_modules\ffmpeg-static\ffmpeg.exe"

if exist "%ELECTRON%" if exist "%FFMPEG%" goto open

echo First run: getting everything ready. This needs internet and takes a few minutes.
echo Primera vez: preparando todo. Necesita internet y tarda unos minutos.
echo.

where node >nul 2>nul && goto packages
echo Node.js is missing. Press a key to install it, or close this window to cancel.
echo Falta Node.js. Pulsa una tecla para instalarlo, o cierra la ventana para cancelar.
pause >nul
where winget >nul 2>nul || goto nonode
winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node >nul 2>nul || goto nonode

:packages
call npm install
rem Some npm versions skip install scripts, so fetch the two programs directly if needed
if not exist "%ELECTRON%" node instalar.js
if not exist "%FFMPEG%" node node_modules\ffmpeg-static\install.js
if not exist "%ELECTRON%" goto failed
if not exist "%FFMPEG%" goto failed

:open
start "" "%ELECTRON%" .
exit /b 0

:nonode
echo.
echo Could not install Node.js. Get the LTS version from https://nodejs.org and open this file again.
echo No se pudo instalar Node.js. Descarga la version LTS de https://nodejs.org y abre este archivo otra vez.
pause
exit /b 1

:failed
echo.
echo The download failed. Check your internet connection and open this file again.
echo Fallo la descarga. Revisa tu internet y abre este archivo otra vez.
pause
exit /b 1
