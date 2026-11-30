@echo off
title Requesty - Servidor Laravel + PostgreSQL
cd /d "%~dp0REQUESTY\LARAVEL"
echo Iniciando Requesty en http://127.0.0.1:8000 ...
start "" "http://127.0.0.1:8000/login"
C:\xampp\php\php.exe artisan serve --host=127.0.0.1 --port=8000
pause
