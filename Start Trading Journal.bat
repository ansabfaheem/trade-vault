@echo off
setlocal
pushd "%~dp0"

echo ==================================================
echo   Starting TRADEVAULT Personal Trading Journal
echo ==================================================
echo.

where node >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Node.js is not installed on this computer.
    echo Please download and install Node.js from https://nodejs.org/
    echo Then double-click "Start Trading Journal.bat" again.
    pause
    popd
    exit /b 1
)

REM Check if TRADEVAULT is already running on http://localhost:3000
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:3000/api/health' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }"
if %ERRORLEVEL% equ 0 (
    echo TRADEVAULT is already running. Opening browser...
    start "" "http://localhost:3000"
    popd
    exit /b 0
)

REM Ensure local storage directories exist (never overwrites existing data)
if not exist "data" mkdir "data"
if not exist "storage" mkdir "storage"
if not exist "storage\screenshots" mkdir "storage\screenshots"
if not exist "storage\audio" mkdir "storage\audio"
if not exist "storage\thumbnails" mkdir "storage\thumbnails"
if not exist "backups" mkdir "backups"
if not exist "logs" mkdir "logs"

REM Install missing dependencies on first launch
if not exist "server\node_modules" (
    echo Installing server dependencies...
    call npm install --prefix "server"
    if %ERRORLEVEL% neq 0 (
        echo [ERROR] Failed to install server dependencies.
        pause
        popd
        exit /b 1
    )
)

if not exist "client\node_modules" (
    echo Installing client dependencies...
    call npm install --prefix "client"
    if %ERRORLEVEL% neq 0 (
        echo [ERROR] Failed to install client dependencies.
        pause
        popd
        exit /b 1
    )
)

REM Build frontend/backend if dist is missing
if not exist "client\dist\index.html" (
    echo Building frontend...
    call npm run build:client
    if %ERRORLEVEL% neq 0 (
        echo [ERROR] Frontend build failed.
        pause
        popd
        exit /b 1
    )
)

if not exist "server\dist\index.js" (
    echo Building backend...
    call npm run build:server
    if %ERRORLEVEL% neq 0 (
        echo [ERROR] Backend build failed.
        pause
        popd
        exit /b 1
    )
)

echo Launching TRADEVAULT server on http://localhost:3000 ...
start "TRADEVAULT Server" /min cmd /c "cd /d ""%~dp0"" && node ""%~dp0server\dist\index.js"" >> ""%~dp0logs\server.log"" 2>&1"

REM Wait up to 30 seconds for server health check
powershell -NoProfile -Command "$ready = $false; for ($i = 0; $i -lt 30; $i++) { try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:3000/api/health' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { $ready = $true; break } } catch {}; Start-Sleep -Milliseconds 500 }; if (-not $ready) { exit 1 }"
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Server did not respond in time. Check logs\server.log for details.
    pause
    popd
    exit /b 1
)

echo Opening TRADEVAULT in your default browser...
start "" "http://localhost:3000"
popd
exit /b 0
