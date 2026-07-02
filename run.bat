@echo off
setlocal
set "ROOT=%~dp0"
set "RUN_SCRIPT=%ROOT%scripts\run-dev.ps1"

where pwsh.exe >nul 2>nul
if %ERRORLEVEL% EQU 0 (
  start "Local AI Workbench Dev" pwsh.exe -NoLogo -NoExit -ExecutionPolicy Bypass -File "%RUN_SCRIPT%"
  exit /b 0
)

start "Local AI Workbench Dev" powershell.exe -NoLogo -NoExit -ExecutionPolicy Bypass -File "%RUN_SCRIPT%"
