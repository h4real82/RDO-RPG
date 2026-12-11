@echo off
cd /d "%~dp0.."
node scripts\serve-valentine-map.mjs data\runtime\valentine\map-preview-2026-10-27 --open
if errorlevel 1 pause
