@echo off
title Stop Documenting National Resilience Museum Showcase
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Stop-MuseumExperience.ps1"
timeout /t 3 >nul
