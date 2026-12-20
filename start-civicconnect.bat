@echo off
title CivicConnect Full-Stack Server (Citizen + Admin + Staff)
echo ================================================================
echo   Starting CivicConnect v2.0 Full-Stack Server...
echo   - Citizen Dashboard : http://localhost:3000/
echo   - Admin Portal      : http://localhost:3000/admin
echo   - Staff Portal      : http://localhost:3000/staff
echo   - Login / Register  : http://localhost:3000/login
echo ================================================================
echo.
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3000/"
node server.js
pause
