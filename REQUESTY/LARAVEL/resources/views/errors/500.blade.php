<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="robots" content="noindex, nofollow, noarchive">
    <title>Error {{ $status ?? 500 }} - Sistema no disponible | Requesty</title>
    <script src="{{ asset('js/theme.js') }}?v=14"></script>
    <link rel="icon" type="image/png" href="{{ asset('img/logo.png') }}">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="{{ asset('css/base.css') }}">
    <link rel="stylesheet" href="{{ asset('css/theme.css') }}">
    <style>
        .error-container {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            min-height: 100vh;
            text-align: center;
            padding: 24px;
            background: var(--palette-light);
        }
        .error-panda-gif {
            width: clamp(150px, 20vw, 220px);
            height: auto;
            object-fit: contain;
            margin-bottom: 12px;
            filter: drop-shadow(0 10px 24px rgba(21, 21, 21, 0.16));
        }
        .error-code {
            font-size: 56px;
            font-weight: 800;
            color: var(--palette-red);
            margin: 0;
            line-height: 1.1;
        }
        .error-title {
            font-size: 24px;
            font-weight: 700;
            color: var(--palette-ink);
            margin: 12px 0 8px;
        }
        .error-desc {
            color: var(--palette-muted);
            max-width: 480px;
            margin-bottom: 24px;
            line-height: 1.6;
        }
        .error-btn {
            background: var(--palette-red);
            color: #FFFFFF !important;
            padding: 12px 28px;
            border-radius: 8px;
            text-decoration: none;
            font-weight: 600;
            transition: background 0.2s;
        }
        .error-btn:hover {
            background: var(--color-primary-dark);
        }
    </style>
</head>
<body>
    <div class="error-container">
        <button type="button" class="btn-theme-toggle error-theme-toggle" data-theme-toggle aria-label="Cambiar a modo oscuro" title="Cambiar a modo oscuro" aria-pressed="false">
            <i class="fa-solid fa-moon theme-toggle-icon" aria-hidden="true"></i>
        </button>
        <img src="{{ asset('img/mascota2.gif') }}" alt="Sistema cargando o no disponible" class="error-panda-gif">
        <h1 class="error-code">Error {{ $status ?? 500 }}</h1>
        <h2 class="error-title">Sistema temporalmente no disponible</h2>
        <p class="error-desc">{{ $message ?? 'No fue posible completar la operacion en este momento.' }}</p>
        <a href="{{ url('/login') }}" class="error-btn">Reintentar / Volver al inicio</a>
    </div>
</body>
</html>
