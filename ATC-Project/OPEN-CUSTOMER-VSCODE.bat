@echo off
setlocal
set "TARGET=%~dp0ATC-Customer-Website"
where code >nul 2>nul && (start "" code -n "%TARGET%" & exit /b 0)
if exist "%LOCALAPPDATA%\Programs\Microsoft VS Code\Code.exe" (start "" "%LOCALAPPDATA%\Programs\Microsoft VS Code\Code.exe" -n "%TARGET%" & exit /b 0)
if exist "%ProgramFiles%\Microsoft VS Code\Code.exe" (start "" "%ProgramFiles%\Microsoft VS Code\Code.exe" -n "%TARGET%" & exit /b 0)
echo Microsoft VS Code executable not found. Open "%TARGET%" manually in VS Code.
exit /b 1
