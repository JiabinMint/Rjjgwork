@echo off
cd /d "%~dp0.."
docker compose up -d --build
if errorlevel 1 exit /b 1
echo http://localhost:8081
