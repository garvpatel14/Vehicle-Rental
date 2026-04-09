@echo off
color 0A
echo ===================================================
echo     VehicleBook - Full-Stack Local Server
echo ===================================================

echo [1/2] Starting Python Geofence Monitor in background...
start "Geofence Monitor" cmd /c "cd python && title Geofence Monitor && python geofence_monitor.py"

echo [2/2] Starting PHP Local Web Server...
echo Opening dashboard in your browser...
timeout /t 2 /nobreak >nul
start http://localhost:8000

echo.
echo Server is running at http://localhost:8000
echo Press Ctrl+C here to stop the web server.
echo ===================================================
php -S localhost:8000
