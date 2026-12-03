@echo off
REM ======================================================================
REM  KindPDF - build and install the desktop app (KindPDF.exe)
REM
REM  Double-click this file. It will:
REM    1. set up the build tools (first time only: a few minutes)
REM    2. build the website part (npm run build)
REM    3. build KindPDF.exe (PyInstaller)
REM    4. install it to %LOCALAPPDATA%\Programs\KindPDF
REM    5. put KindPDF shortcuts on the Desktop and in the Start menu
REM  Run it again after code changes to update the installed app.
REM  Your files (My Files) live in %LOCALAPPDATA%\KindPDF and are never touched.
REM  Everything is logged to build_log.txt in this folder.
REM ======================================================================
setlocal
cd /d "%~dp0"
set "ROOT=%~dp0"
set "LOG=%~dp0build_log.txt"
set "INSTALL=%LOCALAPPDATA%\Programs\KindPDF"
echo ==== %date% %time% ==== > "%LOG%"

tasklist /FI "IMAGENAME eq KindPDF.exe" 2>nul | find /I "KindPDF.exe" >nul
if not errorlevel 1 (
  echo KindPDF is open. Please close KindPDF first, then run this again.
  echo STOPPED: KindPDF.exe was running >> "%LOG%"
  pause
  exit /b 1
)

echo [1/5] Setting up the build tools (first time: a few minutes)...
echo [1/5] build venv >> "%LOG%"
if not exist "packaging\venv\Scripts\python.exe" (
  py -m venv packaging\venv >> "%LOG%" 2>&1
  if errorlevel 1 goto fail
)
packaging\venv\Scripts\python.exe -m pip install --upgrade pip >> "%LOG%" 2>&1
packaging\venv\Scripts\python.exe -m pip install -r backend\requirements.txt -r packaging\requirements-desktop.txt >> "%LOG%" 2>&1
if errorlevel 1 goto fail

echo [2/5] Building the website part...
echo [2/5] npm run build >> "%LOG%"
cd /d "%ROOT%frontend"
if not exist node_modules (
  call npm install >> "%LOG%" 2>&1
  if errorlevel 1 goto fail
)
set "GENERATE_SOURCEMAP=false"
call npm run build >> "%LOG%" 2>&1
if errorlevel 1 goto fail
cd /d "%ROOT%"

echo [3/5] Building KindPDF.exe (a few minutes)...
echo [3/5] pyinstaller >> "%LOG%"
packaging\venv\Scripts\python.exe -m PyInstaller --noconfirm --clean --distpath packaging\dist --workpath packaging\build packaging\kindpdf.spec >> "%LOG%" 2>&1
if errorlevel 1 goto fail
if not exist "packaging\dist\KindPDF\KindPDF.exe" goto fail

echo [4/5] Installing to %INSTALL% ...
echo [4/5] install to %INSTALL% >> "%LOG%"
robocopy "packaging\dist\KindPDF" "%INSTALL%" /MIR /NP /NJH /NFL /NDL >> "%LOG%" 2>&1
if errorlevel 8 goto fail

echo [5/5] Creating the Desktop and Start menu shortcuts...
echo [5/5] shortcuts >> "%LOG%"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ws = New-Object -ComObject WScript.Shell;" ^
  "foreach ($dir in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) {" ^
  "  $lnk = $ws.CreateShortcut((Join-Path $dir 'KindPDF.lnk'));" ^
  "  $lnk.TargetPath = '%INSTALL%\KindPDF.exe';" ^
  "  $lnk.WorkingDirectory = '%INSTALL%';" ^
  "  $lnk.IconLocation = '%INSTALL%\KindPDF.exe,0';" ^
  "  $lnk.Description = 'KindPDF - the PDF editor anyone can use';" ^
  "  $lnk.Save() }" >> "%LOG%" 2>&1
if errorlevel 1 goto fail

echo ==== DONE ==== >> "%LOG%"
echo.
echo All done! KindPDF is installed.
echo Open it any time from the KindPDF icon on your Desktop or in the Start menu.
echo Starting KindPDF now...
start "" "%INSTALL%\KindPDF.exe"
pause
exit /b 0

:fail
echo ==== FAILED ==== >> "%LOG%"
echo.
echo Something went wrong. Tell Claude - the details are in build_log.txt
pause
exit /b 1
