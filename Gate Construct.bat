@echo off
setlocal
title Gate Construct Launcher
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install Node.js, then run this launcher again.
  pause
  exit /b 1
)

powershell -NoProfile -Command "try { $r=Invoke-RestMethod 'http://127.0.0.1:4177/api/health' -TimeoutSec 1; if ($r.name -eq 'Gate Construct') { exit 0 } } catch {}; exit 1"
if errorlevel 1 start "Gate Construct Server" /min node server.mjs

powershell -NoProfile -Command "$end=(Get-Date).AddSeconds(15); while((Get-Date) -lt $end){try{$r=Invoke-RestMethod 'http://127.0.0.1:4177/api/health' -TimeoutSec 1; if($r.name -eq 'Gate Construct'){exit 0}}catch{}; Start-Sleep -Milliseconds 250}; exit 1"
if errorlevel 1 (
  echo Gate Construct could not start. If an older server is running, stop it and try again.
  pause
  exit /b 1
)

set "GC_URL=http://127.0.0.1:4177/"
set "GC_CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%GC_CHROME%" set "GC_CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist "%GC_CHROME%" set "GC_CHROME=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"
if exist "%GC_CHROME%" (
  start "" "%GC_CHROME%" "%GC_URL%"
) else (
  start "" "%GC_URL%"
)
exit /b 0
