@echo off
setlocal
set "TARGET=%~dp0ATC-Project\FIRST-SETUP.bat"
if not exist "%TARGET%" (
  echo Cannot locate "%TARGET%".
  exit /b 1
)
call "%TARGET%" %*
exit /b %ERRORLEVEL%
