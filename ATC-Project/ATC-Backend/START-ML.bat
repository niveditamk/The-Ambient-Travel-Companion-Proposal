@echo off
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0..\START-ALL.ps1" -Target ml -NoBrowser %*
exit /b %ERRORLEVEL%
