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

    <script src="{{ asset('js/theme.js') }}?v=3"></script>
    <link rel="icon" type="image/png" href="{{ asset('img/logo.png') }}">

    <!-- Fuentes e Iconos -->
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">

    <!-- Estilos Base del Sistema -->
    <link rel="stylesheet" href="{{ asset('css/base.css') }}?v=3">

    @if (!empty($extraCss))
        @foreach ((array) $extraCss as $css)
            <link rel="stylesheet" href="{{ asset($css) }}?v=3">
        @endforeach
    @endif

    <link rel="stylesheet" href="{{ asset('css/theme.css') }}?v=3">

    @if (!empty($extraHeadScripts))
        @foreach ((array) $extraHeadScripts as $scriptUrl)
            <script src="{{ $scriptUrl }}"></script>
        @endforeach
    @endif
</head>
<body data-page="{{ $currentPage ?? '' }}">
