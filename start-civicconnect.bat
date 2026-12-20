@echo off
cd /d "%~dp0"
title CivicConnect Full-Stack Server (Citizen + Admin + Staff)

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js nahi mila. Kripya Node.js install karein.
  pause
  exit /b 1
)

echo ================================================================
echo   Starting CivicConnect v2.0 Full-Stack Server...
echo   - Citizen Dashboard : http://localhost:3000/
echo   - Admin Portal      : http://localhost:3000/admin
echo   - Staff Portal      : http://localhost:3000/staff
echo   - Login / Register  : http://localhost:3000/login
echo ================================================================
echo.
echo   Browser 2 second me khud open ho jayega...
echo   Band karne ke liye is black window ko close kar dein.
echo.

start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3000/"
node server.js
pause
