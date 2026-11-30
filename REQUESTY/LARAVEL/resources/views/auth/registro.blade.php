<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <meta name="app-base" content="{{ rtrim(url('/'), '/') }}">
    <meta name="description" content="Crea tu cuenta de cliente en Requesty para consultar el menú digital, pedidos y solicitudes PQRS.">
    <meta name="robots" content="{{ empty(request()->query()) ? 'index, follow' : 'noindex, nofollow, noarchive' }}">
    <link rel="canonical" href="{{ url()->current() }}">
    <title>{{ $pageTitle ?? 'Registro - Requesty' }}</title>
    <script src="{{ asset('js/theme.js') }}?v=2"></script>
    <link rel="icon" type="image/png" href="{{ asset('img/logo.png') }}">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="{{ asset('css/registro.css') }}?v=2">
    <link rel="stylesheet" href="{{ asset('css/theme.css') }}?v=2">
</head>
<body>
  <div class="luciernagas-fondo" aria-hidden="true">
    <canvas id="luciernagasCanvas"></canvas>
    <span class="luciernaga"></span>
    <span class="luciernaga"></span>
    <span class="luciernaga"></span>
    <span class="luciernaga"></span>
    <span class="luciernaga"></span>
    <span class="luciernaga"></span>
    <span class="luciernaga"></span>
    <span class="luciernaga"></span>
    <span class="luciernaga"></span>
    <span class="luciernaga"></span>
    <span class="luciernaga"></span>
    <span class="luciernaga"></span>
    <span class="luciernaga"></span>
    <span class="luciernaga"></span>
    <span class="luciernaga"></span>
    <span class="luciernaga"></span>
    <span class="luciernaga"></span>
    <span class="luciernaga"></span>
  </div>

  <header class="registro-theme-header">
     <h1 class="logo">Requesty</h1>
     <div style="display: inline-flex; align-items: center; gap: 10px;">
         <a href="{{ url('/inicio') }}" class="btn-about-us" title="Conocer más sobre Requesty">
             <i class="fa-solid fa-circle-info" aria-hidden="true"></i>
             <span>Sobre Nosotros...</span>
         </a>
         <button type="button" class="btn-theme-toggle auth-theme-toggle" data-theme-toggle
                 title="Cambiar a modo oscuro" aria-label="Cambiar a modo oscuro" aria-pressed="false">
             <i class="fa-solid fa-moon theme-toggle-icon" aria-hidden="true"></i>
         </button>
     </div>
  </header>

  <main id="contenido">

    <section id="registro" class="seccion-formulario">
      <h2>Registrar Cuenta Nueva</h2>
      <p class="seccion-intro">Completa los datos requeridos. Los campos marcados con * son obligatorios.</p>

      <form id="formAprendiz" method="POST" action="{{ url('/registro') }}" novalidate>
        @csrf
        <div class="campo">
          <label for="nombre">Nombre completo *</label>
          <input type="text" id="nombre" name="nombre" maxlength="100" autocomplete="name" placeholder="Ej: Juan Perez Gonzales" required>
        </div>

        <div class="campo">
          <label for="documento">Documento *</label>
          <input type="text" id="documento" name="documento" inputmode="numeric" pattern="\d{6,15}" maxlength="15" autocomplete="off" placeholder="Ej: 1098765432" required>
        </div>

        <div class="campo">
          <label for="correo">Correo electrónico *</label>
          <input type="email" id="correo" name="correo" maxlength="150" autocomplete="email" placeholder="Ej: nombre@gmail.com" required>
        </div>

        <div class="campo">
          <label for="telefono">Teléfono *</label>
          <input type="tel" id="telefono" name="telefono" inputmode="numeric" pattern="\d{7,15}" maxlength="15" autocomplete="tel" placeholder="Ej: 3001234567" required>
        </div>

        <div class="campo">
          <label for="contrasena">Contraseña *</label>
          <div class="password-wrap">
            <input type="password" id="contrasena" name="contrasena" minlength="8" maxlength="128" autocomplete="new-password" placeholder="Mín. 8 chars (A-Z, a-z, 0-9 y símbolo)" required>
            <button type="button" class="toggle-pass-btn" data-toggle-pass="contrasena" aria-label="Mostrar u ocultar contraseña"><i class="fa-regular fa-eye" aria-hidden="true"></i></button>
          </div>
          <div class="password-strength" id="passwordStrengthWrap" aria-live="polite">
            <div class="password-strength-track"><span id="passwordStrengthBar"></span></div>
            <small id="passwordStrengthText"></small>
          </div>
        </div>

        <div class="campo">
          <label for="confirmar_contrasena">Confirmar contraseña *</label>
          <div class="password-wrap">
            <input type="password" id="confirmar_contrasena" name="confirmar_contrasena" maxlength="128" autocomplete="new-password" placeholder="Repite tu contraseña" required>
            <button type="button" class="toggle-pass-btn" data-toggle-pass="confirmar_contrasena" aria-label="Mostrar u ocultar confirmación"><i class="fa-regular fa-eye" aria-hidden="true"></i></button>
          </div>
        </div>

        <div class="fila-botones-grandes">
          <button type="button" id="btnBorrarTodo" class="boton btn-secundario">Borrar</button>
          <button type="submit" class="boton btn-primario">Guardar y continuar</button>
        </div>

        <p id="formularioMensaje" class="formulario-mensaje" aria-live="polite">
            {{ $error ?? ($success ?? '') }}
        </p>
      </form>
      <p class="enlace-login">¿Ya tienes cuenta? <a href="{{ url('/login') }}">Inicia sesión</a></p>
    </section>
  </main>

  <footer>
  </footer>

  <div id="rqModuleLoader" class="rq-module-loader" aria-hidden="true" style="display:none;">
      <div class="rq-module-loader-card">
          <img src="{{ asset('img/mascota2.gif') }}" alt="Cargando..." class="rq-module-loader-gif">
          <p id="rqModuleLoaderText" class="rq-module-loader-text">Cargando...</p>
      </div>
  </div>

  <script src="{{ asset('js/auth.js') }}?v=2"></script>
  <script src="{{ asset('js/registro.js') }}?v=2"></script>
</body>
</html>
