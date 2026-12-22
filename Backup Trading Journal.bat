@echo off
setlocal
pushd "%~dp0"

echo ==================================================
echo   TRADEVAULT - Creating Local ZIP Backup
echo ==================================================
echo.

where node >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Node.js is not installed.
    pause
    popd
    exit /b 1
)

if not exist "server\dist\cli-backup.js" (
    echo Building server...
    call npm run build:server
)

node "server\dist\cli-backup.js"
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Backup failed.
    pause
    popd
    exit /b 1
)

echo.
echo Backup saved inside the "backups" folder.
pause
popd
exit /b 0
