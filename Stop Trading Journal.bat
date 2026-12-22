@echo off
setlocal
pushd "%~dp0"

echo Stopping TRADEVAULT server...

if not exist "logs\server.pid" (
    echo TRADEVAULT server PID file not found. Server may not be running.
    pause
    popd
    exit /b 0
)

set /p TV_PID=<"logs\server.pid"
if "%TV_PID%"=="" (
    echo PID file is empty.
    del /f /q "logs\server.pid" >nul 2>&1
    popd
    exit /b 0
)

taskkill /PID %TV_PID% /F /T >nul 2>&1
if %ERRORLEVEL% equ 0 (
    echo TRADEVAULT server ^(PID %TV_PID%^) stopped successfully.
) else (
    echo Process %TV_PID% was already stopped.
)

del /f /q "logs\server.pid" >nul 2>&1
popd
exit /b 0
