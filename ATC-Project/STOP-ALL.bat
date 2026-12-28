@echo off
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0STOP-ALL.ps1" %*
exit /b %ERRORLEVEL%
