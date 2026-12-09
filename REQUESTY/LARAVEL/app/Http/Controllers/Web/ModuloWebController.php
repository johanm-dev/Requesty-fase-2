<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Caja;
use App\Models\Cliente;
use App\Models\Inventario;
use App\Models\Mesa;
use App\Models\Pedido;
use App\Models\Pqrs;
use App\Models\Producto;
use App\Models\Reporte;
use App\Models\ReservaMesa;
use App\Models\Usuario;
use App\Services\PgEncryptionContext;
use Illuminate\Http\Request;

class ModuloWebController extends Controller
{
    public function pedidos(Request $request)
    {
        $user = $request->attributes->get('requesty_user');
        $filterMesero = (strtoupper((string) ($user['rol'] ?? '')) === 'MESERO') ? (int) $user['id'] : null;

        $pedidos = (new Pedido())->getAll($filterMesero);
        $mesas = (new Mesa())->getAll();
        $productos = (new Producto())->getAll();
        $ingredientes = (new Inventario())->getIngredientes();

        return view('pedidos.index', [
            'pageTitle' => 'Gestion de Pedidos - Requesty',
            'currentPage' => 'pedidos',
            'pedidos' => $pedidos,
            'user' => $user,
            'bootData' => [
                'pedidos' => $pedidos,
                'mesas' => $mesas,
                'productos' => $productos,
                'ingredientes' => $ingredientes,
            ],
        ]);
    }

    public function cocina(Request $request)
    {
        $pedidos = (new Pedido())->getAll();

        return view('cocina.index', [
            'pageTitle' => 'Cocina - Requesty',
            'currentPage' => 'cocina',
            'pedidos' => $pedidos,
            'user' => $request->attributes->get('requesty_user'),
            'bootData' => [
                'pedidos' => $pedidos,
            ],
        ]);
    }

    public function menu(Request $request)
    {
        $user = $request->attributes->get('requesty_user');
        $rol = strtoupper((string) ($user['rol'] ?? ''));
        $productoModel = new Producto();
        $productos = $productoModel->getAll();
        $categorias = $productoModel->getCategorias();
        $mesas = (new Mesa())->getAll();
        $pedidosCliente = [];

        if ($rol === 'CLIENTE') {
            $correo = strtolower(trim((string) ($user['correo'] ?? '')));
            $cli = (new Cliente())->findByEmail($correo);
            $idCli = $cli ? (int) $cli['id_cliente'] : 0;
            $mesas = array_values(array_filter(
                $mesas,
                static fn ($m) => $m['estado'] === 'OCUPADA' && (
                    ($idCli > 0 && (int) ($m['id_cliente_actual'] ?? 0) === $idCli)
                    || strtolower(trim((string) ($m['cliente_correo'] ?? ''))) === $correo
                )
            ));
            $pedidosCliente = $cli ? (new Pedido())->getAll(null, $idCli) : [];
        }

        return view('menu.index', [
            'pageTitle' => 'Menu - Requesty',
            'currentPage' => 'menu',
            'productos' => $productos,
            'categorias' => $categorias,
            'user' => $user,
            'bootData' => [
                'productos' => $productos,
                'categorias' => $categorias,
                'mesas' => $mesas,
                'pedidos' => $pedidosCliente,
            ],
        ]);
    }

    public function caja(Request $request)
    {
        $user = $request->attributes->get('requesty_user');
        $rol = strtoupper((string) ($user['rol'] ?? ''));

        if ($rol === 'CLIENTE') {
            $cli = (new Cliente())->findByEmail((string) ($user['correo'] ?? ''));
            $pedidos = $cli ? (new Pedido())->getAll(null, (int) $cli['id_cliente']) : [];

            return view('caja.index', [
                'pageTitle' => 'Caja y Facturacion - Requesty',
                'currentPage' => 'caja',
                'facturas' => [],
                'user' => $user,
                'bootData' => [
                    'pedidos' => $pedidos,
                ],
            ]);
        }

        $cajaModel = new Caja();
        $cajas = $cajaModel->getResumen();
        $pedidos = (new Pedido())->getAll();
        $mesas = (new Mesa())->getAll();
        $facturas = $cajaModel->getFacturas();
        $pdo = PgEncryptionContext::getPdo();
        $descuentos = $pdo->query('SELECT * FROM descuento ORDER BY id_descuento DESC')->fetchAll();

        return view('caja.index', [
            'pageTitle' => 'Caja y Facturacion - Requesty',
            'currentPage' => 'caja',
            'facturas' => $facturas,
            'user' => $user,
            'bootData' => [
                'cajas' => $cajas,
                'pedidos' => $pedidos,
                'mesas' => $mesas,
                'facturas' => $facturas,
                'descuentos' => $descuentos,
            ],
        ]);
    }

    public function mesas(Request $request)
    {
        $user = $request->attributes->get('requesty_user');
        $rol = strtoupper((string) ($user['rol'] ?? ''));
        (new ReservaMesa())->cancelarNoAsistencias();
        $mesas = (new Mesa())->getAll();
        $horario = \App\Services\HorarioRestauranteService::obtener();

        return view('mesas.index', [
            'pageTitle' => 'Gestion de Mesas - Requesty',
            'currentPage' => 'mesas',
            'mesas' => $mesas,
            'horarioRestaurante' => $horario,
            'puedeCrearMesas' => in_array($rol, ['ADMIN', 'ADMINISTRADOR'], true),
            'user' => $user,
            'bootData' => [
                'mesas' => $mesas,
                'horario' => $horario,
            ],
        ]);
    }

    public function reportes(Request $request)
    {
        $user = $request->attributes->get('requesty_user');
        $hoy = date('Y-m-d');
        $hace7 = date('Y-m-d', strtotime('-7 days'));
        $reporteInicial = (new Reporte())->generarResumen($hace7, $hoy, (int) ($user['id'] ?? 1), null);
        $usuarios = (new Usuario())->getAll();
        $prodModel = new Producto();
        $invModel = new Inventario();

        return view('reportes.index', [
            'pageTitle' => 'Reportes y Administracion - Requesty',
            'currentPage' => 'reportes',
            'usuarios' => $usuarios,
            'facturas' => $reporteInicial['facturas'] ?? [],
            'user' => $user,
            'bootData' => [
                'reporte' => $reporteInicial,
                'usuarios' => $usuarios,
                'productos' => $prodModel->getAll(false),
                'categorias' => $prodModel->getCategorias(false),
                'ingredientes' => $invModel->getIngredientes(),
                'movimientos' => $invModel->getMovimientos(),
                'pqrs' => (new Pqrs())->getAll(),
            ],
        ]);
    }

    public function cuentas()
    {
        return redirect(url('/reportes') . '#cuentas');
    }

    public function inventario()
    {
        return redirect(url('/reportes') . '#inventario');
    }

    public function pqrs(Request $request)
    {
        $user = $request->attributes->get('requesty_user');
        $rol = strtoupper((string) ($user['rol'] ?? ''));
        $filterCliente = null;
        if ($rol === 'CLIENTE') {
            $cli = (new Cliente())->findByEmail((string) ($user['correo'] ?? ''));
            $filterCliente = $cli ? (int) $cli['id_cliente'] : -1;
            $pedidos = $cli ? (new Pedido())->getAll(null, (int) $cli['id_cliente']) : [];
            $clientes = [];
        } else {
            $pedidos = (new Pedido())->getAll(($rol === 'MESERO') ? (int) $user['id'] : null);
            $clientes = (new Cliente())->getAll();
        }
        $pqrs = (new Pqrs())->getAll($filterCliente);

        return view('pqrs.index', [
            'pageTitle' => 'PQRS - Requesty',
            'currentPage' => 'pqrs',
            'pqrs' => $pqrs,
            'user' => $user,
            'bootData' => [
                'pqrs' => $pqrs,
                'pedidos' => $pedidos,
                'clientes' => $clientes,
            ],
        ]);
    }
}
