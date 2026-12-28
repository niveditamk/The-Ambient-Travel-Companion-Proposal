@echo off
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0START-ATC.ps1" %*
exit /b %ERRORLEVEL%
