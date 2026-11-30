<?php

namespace App\Http\Middleware;

use App\Exceptions\ForbiddenException;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RequestyWebAuth
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->session()->get('usuario');
        if (!is_array($user) || empty($user['id'])) {
            return redirect('/login');
        }

        $userRole = strtoupper(trim((string) ($user['rol'] ?? '')));

        if (!empty($roles)) {
            $normalized = array_map(static fn (string $r) => strtoupper(trim($r)), $roles);
            if (!in_array($userRole, $normalized, true)) {
                throw new ForbiddenException('Tu rol no tiene autorizacion para este modulo.');
            }
        }

        $routeName = (string) ($request->route()?->getName() ?? '');
        $modulo = in_array($routeName, ['cuentas', 'inventario'], true) ? 'reportes' : $routeName;
        if ($modulo !== '') {
            $permisos = (array) config('requesty.permisos_por_rol.' . strtolower($userRole), []);
            if (!in_array($modulo, $permisos, true)) {
                throw new ForbiddenException('Tu rol no tiene autorizacion para este modulo.');
            }
        }

        $request->attributes->set('requesty_user', $user);

        return $next($request);
    }
}
