@echo off
title RDO-RPG Valentine Client
cd /d "%~dp0.."
echo ===================================================
echo   Starte RDO-RPG Valentine Client (Vite Dev-Server)
echo ===================================================
echo   URL: http://localhost:3000/map-preview.html
echo.
call pnpm run dev:client
if errorlevel 1 pause
