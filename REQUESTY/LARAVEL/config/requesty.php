<?php

return [
    'schema' => env('DB_SCHEMA', 'restaurante'),
    'encryption_key' => env('APP_ENCRYPTION_KEY') ?: 'Requesty_AES256_PII_MasterKey_2026_Secure32Chars!',
    'jwt_secret' => env('JWT_SECRET') ?: 'Requesty_JWT_HS256_SigningSecret_2026_Secure32Chars!',
    'jwt_ttl' => (int) env('JWT_EXPIRATION_SECONDS', 900),
    'cors_allowed_origins' => array_values(array_filter(array_map(
        'trim',
        explode(',', (string) env('CORS_ALLOWED_ORIGINS', ''))
    ))),

    'roles' => [
        'ADMIN' => 'Administrador',
        'CAJERO' => 'Cajero',
        'MESERO' => 'Mesero',
        'COCINA' => 'Cocina',
        'CLIENTE' => 'Cliente',
    ],

    'permisos_por_rol' => [
        'admin' => ['inicio', 'menu', 'mesas', 'pedidos', 'cocina', 'caja', 'pqrs', 'reportes'],
        'administrador' => ['inicio', 'menu', 'mesas', 'pedidos', 'cocina', 'caja', 'pqrs', 'reportes'],
        'cajero' => ['inicio', 'menu', 'mesas', 'pedidos', 'caja'],
        'mesero' => ['inicio', 'menu', 'mesas', 'pedidos'],
        'cocina' => ['inicio', 'menu', 'pedidos', 'cocina'],
        'cliente' => ['inicio', 'menu', 'pqrs', 'caja'],
    ],

    'pagina_inicial_por_rol' => [
        'admin' => 'mesas',
        'administrador' => 'mesas',
        'cajero' => 'caja',
        'mesero' => 'mesas',
        'cocina' => 'cocina',
        'cliente' => 'menu',
    ],
];
