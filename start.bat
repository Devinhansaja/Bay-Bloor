@echo off
title Bay and Bloor Store
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 24 or newer is needed. Install it from https://nodejs.org
  pause
  exit /b 1
)
if not exist "dist\index.html" (
  echo Building the shop for the first time. This needs the internet and may take a minute...
  call npm ci
  if errorlevel 1 (
    pause
    exit /b 1
  )
  call npm run build
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
node --disable-warning=ExperimentalWarning server/set-password.js --if-missing
if errorlevel 1 (
  pause
  exit /b 1
)
start "" http://localhost:3000
node --disable-warning=ExperimentalWarning server/app.js
pause
