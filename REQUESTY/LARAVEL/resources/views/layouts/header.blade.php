<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <meta name="app-base" content="{{ rtrim(url('/'), '/') }}">
    <meta name="robots" content="noindex, nofollow, noarchive">
    <link rel="canonical" href="{{ url()->current() }}">
    <title>{{ $pageTitle ?? 'Requesty' }}</title>

    <script src="{{ asset('js/theme.js') }}?v=14"></script>
    <link rel="icon" type="image/png" href="{{ asset('img/logo.png') }}">

    <!-- Fuentes e Iconos -->
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">

    <!-- Estilos Base del Sistema -->
    <link rel="stylesheet" href="{{ asset('css/base.css') }}?v=14">

    @if (!empty($extraCss))
        @foreach ((array) $extraCss as $css)
            <link rel="stylesheet" href="{{ asset($css) }}?v=14">
        @endforeach
    @endif

    <link rel="stylesheet" href="{{ asset('css/theme.css') }}?v=14">

    @if (!empty($extraHeadScripts))
        @foreach ((array) $extraHeadScripts as $scriptUrl)
            <script src="{{ $scriptUrl }}"></script>
        @endforeach
    @endif
</head>
@php
    $bootSessionUser = $user ?? session('usuario');
    $bootSessionRol = strtoupper((string) ($bootSessionUser['rol'] ?? ''));
    $bootSessionPerms = $bootSessionRol !== '' ? (config("requesty.permisos_por_rol.{$bootSessionRol}") ?? []) : [];
    $bootSessionPayload = !empty($bootSessionUser) ? [
        'id' => (int) ($bootSessionUser['id'] ?? $bootSessionUser['id_usuario'] ?? 0),
        'nombre' => (string) ($bootSessionUser['nombre'] ?? ''),
        'correo' => (string) ($bootSessionUser['correo'] ?? ''),
        'rol' => $bootSessionRol,
        'permisos' => array_values($bootSessionPerms),
    ] : null;
@endphp
<body data-page="{{ $currentPage ?? '' }}"
      @if ($bootSessionPayload) data-session="{{ json_encode($bootSessionPayload, JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT) }}" @endif>
@if (!empty($bootData))
    <div id="rqBootPayload" hidden data-payload="{{ json_encode($bootData, JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT) }}"></div>
@endif
