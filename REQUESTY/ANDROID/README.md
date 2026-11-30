# Requesty Mobile (Android Studio)

Proyecto Android oficial para ejecutar **Requesty** como aplicación móvil manteniendo intactas todas las funcionalidades, validaciones, autenticación, sesiones, tokens CSRF/JWT y controles de seguridad del backend Laravel.

## Decisión de Arquitectura

Se adoptó una arquitectura **híbrida nativa con contenedor `WebView` endurecido (`com.requesty.app`)** sobre el frontend 100% responsive de Laravel:

- **Cero duplicación de lógica de negocio:** Toda la lógica POS, cocina, caja, mesas, inventario, reportes y roles permanece en Laravel + PostgreSQL sin riesgo de desincronización.
- **Seguridad preservada al 100%:**
  - `network_security_config.xml` principal (`main` / `release`) bloquea todo tráfico HTTP sin cifrar (`cleartextTrafficPermitted="false"`).
  - Solo el build variant `debug` (`src/debug/res/xml/network_security_config.xml`) habilita tráfico local hacia `10.0.2.2`, `127.0.0.1` y `localhost` para pruebas con el emulador.
  - `WebView` bloquea acceso a archivos locales (`allowFileAccess=false`, `allowContentAccess=false`), deshabilita contenido mixto (`MIXED_CONTENT_NEVER_ALLOW`), restringe cookies de terceros y valida el origen exacto (`host` y `port`) en `shouldOverrideUrlLoading`.
  - `onReceivedSslError` cancela cualquier certificado inválido (`handler.cancel()`) y muestra alerta segura.
  - Permisos mínimos en `AndroidManifest.xml`: únicamente `INTERNET` y `ACCESS_NETWORK_STATE`.

## Cómo Abrir y Ejecutar en Android Studio

1. Inicia el backend Laravel localmente accesible para el emulador:
   ```powershell
   cd REQUESTY\LARAVEL
   php artisan serve --host=0.0.0.0 --port=8099
   ```
2. Abre la carpeta `REQUESTY/ANDROID` en **Android Studio**.
3. Para apuntar a otro host/puerto en desarrollo o producción sin tocar código fuente, configura las propiedades en `gradle.properties` o por línea de comandos:
   - Debug (emulador): `-Prequesty.debugBaseUrl=http://10.0.2.2:8099/`
   - Release (producción HTTPS): `-Prequesty.releaseBaseUrl=https://tu-dominio.com/`
4. Selecciona un emulador (ej. `Medium_Phone_API_37.0`) o dispositivo físico y ejecuta **Run (`app`)**.
