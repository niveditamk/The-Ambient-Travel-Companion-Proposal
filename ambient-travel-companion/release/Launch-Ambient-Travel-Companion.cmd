@echo off
title ATC — Ambient Travel Companion Portal
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0apps\desktop\launch-atc.ps1"
if errorlevel 1 (
  echo.
  echo [ATC] Launcher encountered an error. Press any key to close...
  pause >nul
)
