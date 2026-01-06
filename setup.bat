@echo off
REM OnPoint Market Intelligence - Setup Script for Windows
REM This script helps you get started quickly on a new machine

setlocal enabledelayedexpansion

echo ==========================================
echo OnPoint Market Intelligence - Setup
echo ==========================================
echo.

REM Check for Node.js
where node >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo X Node.js is not installed. Please install Node.js 18+ first.
    echo   Visit: https://nodejs.org/
    exit /b 1
)

echo [OK] Node.js found
node -v

REM Check for Docker
where docker >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo X Docker is not installed. Please install Docker Desktop first.
    echo   Visit: https://docs.docker.com/desktop/install/windows-install/
    exit /b 1
)

echo [OK] Docker found

REM Check for Docker Compose
where docker-compose >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo X Docker Compose is not installed.
    echo   It should come with Docker Desktop. Please reinstall Docker Desktop.
    exit /b 1
)

echo [OK] Docker Compose found
echo.

REM Install npm dependencies
echo Installing npm dependencies...
call npm install
if %ERRORLEVEL% neq 0 (
    echo X Failed to install npm dependencies
    exit /b 1
)
echo.

REM Create .env file if it doesn't exist
if not exist .env (
    echo Creating .env file from template...
    copy .env.example .env
    echo WARNING: Please edit .env and configure your SMTP credentials
    echo          For Gmail: Use an app-specific password, not your regular password
    echo          Instructions: https://support.google.com/accounts/answer/185833
    echo.
) else (
    echo [OK] .env file already exists
)

REM Start database
echo Starting PostgreSQL database...
docker-compose up -d
if %ERRORLEVEL% neq 0 (
    echo X Failed to start database
    echo   Make sure Docker Desktop is running
    exit /b 1
)

echo.
echo Waiting for database to initialize (10 seconds)...
timeout /t 10 /nobreak >nul

REM Check if database is ready
docker exec polymarket-ai-db pg_isready -U polymarket >nul 2>nul
if %ERRORLEVEL% equ 0 (
    echo [OK] Database is ready
) else (
    echo WARNING: Database might still be initializing. Check with: npm run db:logs
)

echo.
echo ==========================================
echo Setup Complete!
echo ==========================================
echo.
echo Next steps:
echo 1. Edit .env and configure your SMTP credentials
echo 2. Run 'npm run dev' to start the application
echo 3. Check README.md for more information
echo.
echo Useful commands:
echo   npm run dev      - Start in development mode
echo   npm run build    - Build for production
echo   npm start        - Run production build
echo   npm run db:logs  - View database logs
echo   npm run db:down  - Stop database
echo.

endlocal

