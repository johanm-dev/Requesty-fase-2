@echo off
title Requesty - Servidor Laravel + PostgreSQL
cd /d "%~dp0REQUESTY\LARAVEL"
if not exist ".env" (
    copy /Y ".env.example" ".env" >nul
)
set PHP_CLI_SERVER_WORKERS=6
echo Iniciando Requesty en http://127.0.0.1:8000 ...
start "" "http://127.0.0.1:8000/login"
if exist "C:\xampp\php\php.exe" (
    C:\xampp\php\php.exe artisan serve --host=127.0.0.1 --port=8000
) else (
    php artisan serve --host=127.0.0.1 --port=8000
)
pause
