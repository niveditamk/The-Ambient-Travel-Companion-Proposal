@echo off
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0START-ALL.ps1" -Target customer %*
exit /b %ERRORLEVEL%
