# Requesty — Sistema Integral de Gestión de Restaurantes (Laravel + PostgreSQL 17+)

Sistema web full-stack y API REST construido con **Laravel (PHP 8.2+)** y **PostgreSQL 17/18** (esquema `restaurante`, 25 tablas base, 5 vistas, triggers transaccionales, `pgcrypto` AES-256 + Blind Index HMAC-SHA256 y rol de mínimo privilegio `app_restaurante_rw`).

---

## 1. Estructura del Repositorio

- `database/schema.sql`: Esquema completo PostgreSQL (`restaurante`, 25 tablas, 5 vistas, funciones `fn_*`, triggers, Bcrypt, AES-256 `pgcrypto` y rol `app_restaurante_rw`).
- `database/seed_demo.sql`: Semilla certificada (roles, cuentas demo, mesas, menú, recetas, inventario, caja, factura y notificaciones).
- `database/qa_suite.sql`: Suite de certificación SQL sobre las 25 tablas.
- `REQUESTY/LARAVEL/`: Aplicación principal en **Laravel** conectada directamente a PostgreSQL (`app/`, `config/`, `public/`, `resources/views/`, `routes/`, `tests/`).
- `iniciar-sistema.bat`: Lanzador automático para Windows (sin necesidad de XAMPP Apache).

---

## 2. Puesta en Marcha Local (En cualquier computador)

### Opción Rápida (Automática en Windows)
Haz doble clic en `iniciar-sistema.bat` en la raíz del proyecto.
- Si falta `.env`, lo copia automáticamente desde `.env.example` con las llaves y contraseñas ya configuradas.
- Si `restaurante_db` o el rol `app_restaurante_rw` aún no existen en PostgreSQL local, el sistema los aprovisiona e inserta la semilla `seed_demo.sql` automáticamente al primer inicio de sesión.

### Opción Manual (Terminal / Linux / macOS / Windows)
```bash
# 1. Crear e inicializar la base de datos en PostgreSQL 17/18
psql -h 127.0.0.1 -U postgres -d postgres -c "CREATE DATABASE restaurante_db ENCODING 'UTF8';"
psql -h 127.0.0.1 -U postgres -d restaurante_db -v ON_ERROR_STOP=1 -f database/schema.sql
psql -h 127.0.0.1 -U postgres -d restaurante_db -c "GRANT CONNECT ON DATABASE restaurante_db TO app_restaurante_rw;"
psql -h 127.0.0.1 -U postgres -d restaurante_db -v ON_ERROR_STOP=1 -c "SET restaurante.encryption_key = 'Requesty_AES256_PII_MasterKey_2026_Secure32Chars!';" -f database/seed_demo.sql

# 2. Configurar variables de entorno en Laravel
cd REQUESTY/LARAVEL
cp .env.example .env

# 3. Levantar el servidor Laravel conectado a PostgreSQL
php artisan serve --host=127.0.0.1 --port=8000
```

Abre `http://127.0.0.1:8000/login` en el navegador.

---

## 3. Cuentas Demo (`database/seed_demo.sql`)

| Rol | Correo | Contraseña |
| :--- | :--- | :--- |
| `ADMIN` | `admin@restaurante.local` | `AdminRest2026*` |
| `CAJERO` | `cajero@restaurante.local` | `CajeroRest2026*` |
| `MESERO` | `mesero@restaurante.local` | `MeseroRest2026*` |
| `COCINA` | `cocina@restaurante.local` | `CocinaRest2026*` |
| `CLIENTE` | `ana.lopez@correo.com` | `ClienteRest2026*` |
