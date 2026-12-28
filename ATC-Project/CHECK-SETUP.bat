@echo off
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0CHECK-SETUP.ps1" -Repair %*
exit /b %ERRORLEVEL%
