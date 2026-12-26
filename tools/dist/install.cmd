@echo off
rem Installs Asmora for this user, see docs\INSTALLATION.md. Options go to install.ps1.
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" %*
set code=%errorlevel%
if "%~1"=="" pause
exit /b %code%
