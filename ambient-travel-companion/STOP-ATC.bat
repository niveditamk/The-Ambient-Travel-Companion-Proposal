@echo off
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0STOP-ATC.ps1"
exit /b %ERRORLEVEL%
