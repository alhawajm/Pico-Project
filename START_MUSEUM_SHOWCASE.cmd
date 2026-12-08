@echo off
title Documenting National Resilience - Museum Showcase
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Start-MuseumExperience.ps1" -Locale ar
if errorlevel 1 (
  echo.
  echo SHOWCASE STARTUP FAILED. Read the message above, then press any key.
  pause >nul
) else (
  echo.
  echo Showcase is ready. This window may now be closed.
  powershell.exe -NoProfile -Command "Start-Sleep -Seconds 5"
)
