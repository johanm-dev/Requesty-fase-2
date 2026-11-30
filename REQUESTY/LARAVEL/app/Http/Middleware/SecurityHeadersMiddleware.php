<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class SecurityHeadersMiddleware
{
    public function handle(Request $request, Closure $next): Response
    {
        $method = strtoupper($request->getMethod());
        if (in_array($method, ['TRACE', 'TRACK'], true)) {
            return $this->withSecurityHeaders($request, response('Method Not Allowed', 405), null);
        }

        $rawUri = (string) ($request->server('REQUEST_URI') ?? $request->getRequestUri());
        $decodedUri = rawurldecode($rawUri);
        $pathOnly = '/' . ltrim($request->path(), '/');
        if ($pathOnly === '/build/manifest.json' || preg_match('#^/(js|css|assets/js|assets/css)(/|$)#', $pathOnly) === 1) {
            return $this->withSecurityHeaders($request, response('<h1>404 Not Found</h1>', 404), null);
        }
        if (str_contains($decodedUri, '..') || str_contains($decodedUri, "\0") || preg_match('/(<script|javascript:|vbscript:)/i', $decodedUri) === 1) {
            $resp = ($request->is('api/*') || $request->expectsJson())
                ? response()->json(['success' => false, 'code' => 'BAD_REQUEST', 'message' => 'URL o parametros no permitidos.'], 400)
                : response('<h1>Error 400</h1><p>Solicitud o URL no permitida.</p>', 400);

            return $this->withSecurityHeaders($request, $resp, null);
        }

        $origin = (string) $request->headers->get('Origin', '');
        $allowed = (array) config('requesty.cors_allowed_origins', []);
        $corsAllowed = $origin !== '' && in_array($origin, $allowed, true);

        if ($origin !== '' && !$corsAllowed && $method === 'OPTIONS') {
            return $this->withSecurityHeaders($request, response()->json([
                'success' => false,
                'message' => 'Origen CORS no permitido',
            ], 403), null);
        }

        if ($method === 'OPTIONS') {
            return $this->withSecurityHeaders($request, response('', 204), $corsAllowed ? $origin : null);
        }

        $response = $next($request);

        return $this->withSecurityHeaders($request, $response, $corsAllowed ? $origin : null);
    }

    private function withSecurityHeaders(Request $request, Response $response, ?string $allowedOrigin): Response
    {
        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('X-Frame-Options', 'DENY');

        $isHttps = $request->isSecure()
            || strtolower((string) $request->headers->get('X-Forwarded-Proto', '')) === 'https';
        if ($isHttps) {
            $response->headers->set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        }

        $response->headers->set(
            'Content-Security-Policy',
            "default-src 'self'; script-src 'self' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; font-src 'self' https://cdnjs.cloudflare.com; img-src 'self' data:; connect-src 'self' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
        );
        $response->headers->set('Referrer-Policy', 'no-referrer');
        $response->headers->set('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
        $response->headers->set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0, private');
        $response->headers->set('Pragma', 'no-cache');
        $response->headers->set('Expires', '0');

        $path = '/' . ltrim($request->path(), '/');
        $hasQuery = !empty($request->query());
        $isPublicClean = in_array($path, ['/', '/inicio', '/login', '/registro'], true) && !$hasQuery;
        $response->headers->set(
            'X-Robots-Tag',
            $isPublicClean ? 'index, follow' : 'noindex, nofollow, noarchive, nosnippet'
        );
        if ($hasQuery && !$request->is('api/*')) {
            $response->headers->set('Link', '<' . $request->url() . '>; rel="canonical"');
        }

        if ($allowedOrigin !== null) {
            $response->headers->set('Access-Control-Allow-Origin', $allowedOrigin);
            $response->headers->set('Vary', 'Origin');
            $response->headers->set('Access-Control-Allow-Credentials', 'true');
            $response->headers->set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
            $response->headers->set('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Requested-With, X-CSRF-Token');
        }

        return $response;
    }
}
