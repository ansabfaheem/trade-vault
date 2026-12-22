@echo off
setlocal
pushd "%~dp0"

echo ==================================================
echo   TRADEVAULT - Initial Setup
echo ==================================================
echo.

where node >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Node.js is not installed or not in PATH.
    echo Please download and install Node.js LTS from:
    echo https://nodejs.org/
    echo After installing Node.js, re-run Setup.bat.
    pause
    popd
    exit /b 1
)

echo [1/4] Creating local storage directories...
if not exist "data" mkdir "data"
if not exist "storage" mkdir "storage"
if not exist "storage\screenshots" mkdir "storage\screenshots"
if not exist "storage\audio" mkdir "storage\audio"
if not exist "storage\thumbnails" mkdir "storage\thumbnails"
if not exist "backups" mkdir "backups"
if not exist "logs" mkdir "logs"

echo [2/4] Installing server dependencies...
if not exist "server\node_modules" (
    call npm install --prefix "server"
    if %ERRORLEVEL% neq 0 (
        echo [ERROR] Server dependency installation failed.
        pause
        popd
        exit /b 1
    )
) else (
    echo Server dependencies already installed.
)

echo [3/4] Installing client dependencies...
if not exist "client\node_modules" (
    call npm install --prefix "client"
    if %ERRORLEVEL% neq 0 (
        echo [ERROR] Client dependency installation failed.
        pause
        popd
        exit /b 1
    )
) else (
    echo Client dependencies already installed.
)

echo [4/4] Building TRADEVAULT frontend and backend...
call npm run build
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Build failed.
    pause
    popd
    exit /b 1
)

echo.
echo Setup complete! Double-click "Start Trading Journal.bat" to launch TRADEVAULT.
pause
popd
exit /b 0
