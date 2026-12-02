@echo off
REM KindPDF — start (or restart) the backend and frontend in their own windows.
REM Double-click this file to start KindPDF for testing.
REM Any old KindPDF servers on ports 5000 / 3000 are stopped first.

for /f "tokens=5" %%p in ('netstat -ano ^| findstr /r /c:":5000 .*LISTENING"') do taskkill /PID %%p /F >nul 2>&1
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /r /c:":3000 .*LISTENING"') do taskkill /PID %%p /F >nul 2>&1

start "KindPDF backend" /D "%~dp0backend" cmd /k "venv\Scripts\python.exe app.py"
start "KindPDF frontend" /D "%~dp0frontend" cmd /k "set BROWSER=none&& npm start"
