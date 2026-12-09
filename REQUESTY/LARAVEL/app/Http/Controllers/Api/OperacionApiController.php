<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\DomainValidationException;
use App\Exceptions\ForbiddenException;
use App\Http\Controllers\Controller;
use App\Models\Cliente;
use App\Models\Mesa;
use App\Models\Pedido;
use App\Models\ReservaMesa;
use App\Services\ActivityLogger;
use App\Services\DtoValidator;
use App\Services\FileRateLimiter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OperacionApiController extends Controller
{
    public function mesas(Request $request): JsonResponse
    {
        return (new MesasApiController())->mesas($request);
    }

    private function mesasLegacy(Request $request): JsonResponse
    {
        $user = $request->attributes->get('requesty_user');
        $mesaModel = new Mesa();
        $method = strtoupper($request->getMethod());

        if ($method === 'POST' || $method === 'PUT') {
            if (!in_array($user['rol'], ['ADMIN', 'CAJERO', 'MESERO'], true)) {
                throw new ForbiddenException('Acceso denegado: privilegios insuficientes.');
            }
            FileRateLimiter::check($request, 'api_write:' . (int) $user['id'], 60, 60);
            $input = DtoValidator::parseJsonInput($request, [
                'numero_mesa', 'numeros_mesa', 'estado', 'capacidad', 'ocupantes', 'id_cliente', 'cliente_nombre', 'cliente_correo', 'cliente_telefono', 'motivo_inactiva', 'fecha_reserva', 'motivo_reserva',
            ]);
            $estado = DtoValidator::requireEnum($input, 'estado', ['DISPONIBLE', 'OCUPADA', 'RESERVADA', 'INACTIVA']);
            $motivoInactiva = DtoValidator::optionalString($input, 'motivo_inactiva', 300);

            if (!empty($input['numeros_mesa']) && is_array($input['numeros_mesa'])) {
                $numeros = array_values(array_unique(array_map('intval', $input['numeros_mesa'])));
                foreach ($numeros as $nChk) {
                    $mChk = $mesaModel->findByNumero((int) $nChk);
                    if ($mChk && strtoupper((string) ($mChk['estado'] ?? '')) === 'RESERVADA') {
                        throw new \App\Exceptions\DomainConflictException("La mesa #{$nChk} está reservada y no se puede modificar.");
                    }
                }
                if ($estado === 'OCUPADA') {
                    $idCliente = DtoValidator::optionalInt($input, 'id_cliente');
                    if ($idCliente === null) {
                        $contacto = DtoValidator::validateClientContact($input, 'cliente_nombre', 'cliente_correo', 'cliente_telefono');
                        $cli = (new Cliente())->findOrCreateByContact($contacto['nombre'], $contacto['correo'], $contacto['telefono']);
                        $idCliente = (int) $cli['id_cliente'];
                    }
                    $ocupantesRestantes = DtoValidator::optionalInt($input, 'ocupantes', 1, 200) ?? count($numeros);
                    $capacidadCada = DtoValidator::optionalInt($input, 'capacidad', 1, 12);
                    foreach ($numeros as $idx => $nAsig) {
                        $mActual = $mesaModel->findByNumero((int) $nAsig);
                        $capMesa = $capacidadCada !== null ? $capacidadCada : (int) ($mActual['capacidad'] ?? 4);
                        $ocMesa = ($idx === count($numeros) - 1)
                            ? max(1, min($capMesa, $ocupantesRestantes))
                            : max(1, min($capMesa, max(1, $ocupantesRestantes - (count($numeros) - 1 - $idx))));
                        $ocupantesRestantes = max(1, $ocupantesRestantes - $ocMesa);
                        $mesaModel->assign((int) $nAsig, $ocMesa, $idCliente, $capacidadCada);
                    }
                    ActivityLogger::record((int) $user['id'], 'Mesas #' . implode(',', $numeros) . ' ocupadas', 'MESAS', $request);

                    return response()->json(['success' => true]);
                }
                if ($estado === 'RESERVADA') {
                    $fechaRaw = DtoValidator::requireString($input, 'fecha_reserva', 10, 40);
                    $tz = new \DateTimeZone('America/Bogota');
                    try {
                        $dtReserva = (new \DateTimeImmutable($fechaRaw))->setTimezone($tz);
                    } catch (\Throwable) {
                        throw new DomainValidationException('Formato de fecha y hora de reserva inválido.');
                    }
                    $ahora = new \DateTimeImmutable('now', $tz);
                    $inicioHoy = $ahora->setTime(0, 0, 0);
                    $finMax = $inicioHoy->modify('+15 days')->setTime(23, 59, 59);
                    if ($dtReserva < $inicioHoy || $dtReserva > $finMax) {
                        throw new DomainValidationException('La reserva solo puede realizarse desde hoy y hasta máximo 15 días.');
                    }
                    if ($dtReserva->format('Y-m-d') === $ahora->format('Y-m-d') && $dtReserva < $ahora->modify('-1 minute')) {
                        throw new DomainValidationException('No puedes seleccionar una hora que ya pasó en el día de hoy.');
                    }
                    $minutosDia = ((int) $dtReserva->format('G') * 60) + (int) $dtReserva->format('i');
                    if ($minutosDia < (8 * 60) || $minutosDia > (18 * 60)) {
                        throw new DomainValidationException('El horario permitido de reserva es únicamente de 8:00 AM a 6:00 PM.');
                    }
                    $idCliente = DtoValidator::optionalInt($input, 'id_cliente');
                    if ($idCliente === null) {
                        $contacto = DtoValidator::validateClientContact($input, 'cliente_nombre', 'cliente_correo', 'cliente_telefono');
                        $cli = (new Cliente())->findOrCreateByContact($contacto['nombre'], $contacto['correo'], $contacto['telefono']);
                        $idCliente = (int) $cli['id_cliente'];
                    }
                    $ocupantes = DtoValidator::optionalInt($input, 'ocupantes', 1, 200) ?? count($numeros);
                    $motivo = DtoValidator::requireString($input, 'motivo_reserva', 3, 500);
                    (new ReservaMesa())->crear(
                        $numeros,
                        $dtReserva->format(\DateTimeInterface::ATOM),
                        $ocupantes,
                        $idCliente,
                        $motivo,
                        (int) $user['id']
                    );
                    ActivityLogger::record((int) $user['id'], 'Mesas #' . implode(',', $numeros) . ' reservadas para ' . $dtReserva->format('Y-m-d H:i'), 'MESAS', $request);

                    return response()->json(['success' => true]);
                }
                if ($estado === 'DISPONIBLE') {
                    foreach ($numeros as $nRel) {
                        $mesaModel->release((int) $nRel);
                    }
                    ActivityLogger::record((int) $user['id'], 'Mesas #' . implode(',', $numeros) . ' liberadas', 'MESAS', $request);

                    return response()->json(['success' => true]);
                }
                $mesaModel->updateStatuses($numeros, $estado);
                $extraLog = ($estado === 'INACTIVA' && $motivoInactiva) ? " ({$motivoInactiva})" : '';
                ActivityLogger::record((int) $user['id'], 'Mesas #' . implode(',', $numeros) . " cambiadas a {$estado}{$extraLog}", 'MESAS', $request);

                return response()->json(['success' => true]);
            }

            $num = DtoValidator::requireInt($input, 'numero_mesa');
            $mesaExistente = $mesaModel->findByNumero($num);
            if ($mesaExistente && strtoupper((string) ($mesaExistente['estado'] ?? '')) === 'RESERVADA') {
                throw new \App\Exceptions\DomainConflictException("La mesa #{$num} está reservada y no se puede modificar.");
            }

            if ($estado === 'DISPONIBLE') {
                $mesa = $mesaModel->release($num);
                ActivityLogger::record((int) $user['id'], "Mesa #{$num} liberada", 'MESAS', $request);

                return response()->json(['success' => true, 'mesa' => $mesa]);
            }

            if ($estado === 'OCUPADA') {
                $idCliente = DtoValidator::optionalInt($input, 'id_cliente');
                $tieneDatosClientePayload = !empty($input['cliente_nombre']) || !empty($input['cliente_correo']) || !empty($input['cliente_telefono']);
                if ($idCliente === null && ($tieneDatosClientePayload || empty($mesaExistente['id_cliente_actual']))) {
                    $contacto = DtoValidator::validateClientContact($input, 'cliente_nombre', 'cliente_correo', 'cliente_telefono');
                    $cli = (new Cliente())->findOrCreateByContact($contacto['nombre'], $contacto['correo'], $contacto['telefono']);
                    $idCliente = (int) $cli['id_cliente'];
                } elseif ($idCliente === null && !empty($mesaExistente['id_cliente_actual'])) {
                    $idCliente = (int) $mesaExistente['id_cliente_actual'];
                }
                $capacidadNueva = DtoValidator::optionalInt($input, 'capacidad', 1, 12);
                $ocupantes = DtoValidator::optionalInt($input, 'ocupantes', 1, 50) ?? 1;
                $mesa = $mesaModel->assign($num, $ocupantes, $idCliente, $capacidadNueva);
                ActivityLogger::record((int) $user['id'], "Mesa #{$num} ocupada ({$ocupantes} ocupante(s), cap. {$mesa['capacidad']})", 'MESAS', $request);

                return response()->json(['success' => true, 'mesa' => $mesa]);
            }

            if ($estado === 'RESERVADA') {
                $fechaRaw = DtoValidator::requireString($input, 'fecha_reserva', 10, 40);
                $tz = new \DateTimeZone('America/Bogota');
                try {
                    $dtReserva = (new \DateTimeImmutable($fechaRaw))->setTimezone($tz);
                } catch (\Throwable) {
                    throw new DomainValidationException('Formato de fecha y hora de reserva inválido.');
                }
                $ahora = new \DateTimeImmutable('now', $tz);
                $inicioHoy = $ahora->setTime(0, 0, 0);
                $finMax = $inicioHoy->modify('+15 days')->setTime(23, 59, 59);

                if ($dtReserva < $inicioHoy || $dtReserva > $finMax) {
                    throw new DomainValidationException('La reserva solo puede realizarse desde hoy y hasta máximo 15 días.');
                }
                if ($dtReserva->format('Y-m-d') === $ahora->format('Y-m-d') && $dtReserva < $ahora->modify('-1 minute')) {
                    throw new DomainValidationException('No puedes seleccionar una hora que ya pasó en el día de hoy.');
                }

                $minutosDia = ((int) $dtReserva->format('G') * 60) + (int) $dtReserva->format('i');
                if ($minutosDia < (8 * 60) || $minutosDia > (18 * 60)) {
                    throw new DomainValidationException('El horario permitido de reserva es únicamente de 8:00 AM a 6:00 PM.');
                }

                $idCliente = DtoValidator::optionalInt($input, 'id_cliente');
                if ($idCliente === null) {
                    $contacto = DtoValidator::validateClientContact($input, 'cliente_nombre', 'cliente_correo', 'cliente_telefono');
                    $cli = (new Cliente())->findOrCreateByContact($contacto['nombre'], $contacto['correo'], $contacto['telefono']);
                    $idCliente = (int) $cli['id_cliente'];
                }
                $ocupantes = DtoValidator::optionalInt($input, 'ocupantes', 1, 50) ?? 1;
                $motivo = DtoValidator::requireString($input, 'motivo_reserva', 3, 500);
                $reservas = (new ReservaMesa())->crear(
                    [$num],
                    $dtReserva->format(\DateTimeInterface::ATOM),
                    $ocupantes,
                    $idCliente,
                    $motivo,
                    (int) $user['id']
                );
                ActivityLogger::record((int) $user['id'], "Mesa #{$num} reservada para " . $dtReserva->format('Y-m-d H:i'), 'MESAS', $request);

                return response()->json(['success' => true, 'reservas' => $reservas]);
            }

            if ($estado === 'INACTIVA' && ($motivoInactiva === null || mb_strlen(trim($motivoInactiva)) < 3)) {
                throw new DomainValidationException('Debes ingresar una justificacion para marcar la mesa como inactiva.');
            }

            $mesaModel->updateStatus($num, $estado);
            $extraLog = ($estado === 'INACTIVA' && $motivoInactiva) ? " ({$motivoInactiva})" : '';
            ActivityLogger::record((int) $user['id'], "Mesa #{$num} cambiada a {$estado}{$extraLog}", 'MESAS', $request);

            return response()->json(['success' => true]);
        }

        $mesas = $mesaModel->getAll();
        if ($user['rol'] === 'CLIENTE') {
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
        }

        return response()->json(['success' => true, 'mesas' => $mesas]);
    }

    public function crearMesa(Request $request): JsonResponse
    {
        $user = $request->attributes->get('requesty_user');
        if ($user['rol'] !== 'ADMIN') {
            throw new ForbiddenException('Solo un administrador puede agregar mesas.');
        }
        FileRateLimiter::check($request, 'api_write:' . (int) $user['id'], 60, 60);
        $input = DtoValidator::parseJsonInput($request, ['capacidad']);
        $capacidad = DtoValidator::requireInt($input, 'capacidad', 1, 12);
        $mesa = (new Mesa())->createMesa($capacidad);
        ActivityLogger::record((int) $user['id'], 'Creacion de mesa #' . (int) $mesa['numero_mesa'], 'MESAS', $request);

        return response()->json(['success' => true, 'mesa' => $mesa], 201);
    }

    public function pedidos(Request $request): JsonResponse
    {
        $user = $request->attributes->get('requesty_user');
        $pedidoModel = new Pedido();
        $method = strtoupper($request->getMethod());

        if ($method === 'POST') {
            FileRateLimiter::check($request, 'api_write:' . (int) $user['id'], 60, 60);
            $decoded = json_decode((string) $request->getContent(), true);
            if (!is_array($decoded)) {
                throw new DomainValidationException('Payload JSON malformado.', 400);
            }

            if (array_key_exists('id_pedido', $decoded)) {
                if (!in_array($user['rol'], ['ADMIN', 'CAJERO', 'MESERO', 'COCINA'], true)) {
                    throw new ForbiddenException('Acceso denegado: privilegios insuficientes.');
                }
                $input = DtoValidator::parseJsonInput($request, ['id_pedido', 'estado']);
                $idPedido = DtoValidator::requireInt($input, 'id_pedido');
                $estado = DtoValidator::requireEnum($input, 'estado', ['EN_PREPARACION', 'LISTO', 'ENTREGADO', 'PAGADO', 'CANCELADO']);

                $pedido = $pedidoModel->getById($idPedido);
                if (!$pedido) {
                    throw new DomainValidationException('Pedido no encontrado.');
                }
                if ($user['rol'] === 'COCINA' && !in_array($estado, ['EN_PREPARACION', 'LISTO'], true)) {
                    throw new ForbiddenException('Cocina solo puede iniciar preparacion o marcar listo.');
                }
                if ($user['rol'] === 'MESERO' && (int) $pedido['id_mesero'] !== (int) $user['id']) {
                    throw new ForbiddenException('No puede modificar pedidos asignados a otro mesero.');
                }
                if ($user['rol'] === 'MESERO' && $estado === 'PAGADO') {
                    throw new ForbiddenException('Solo CAJERO o ADMIN pueden marcar un pedido como PAGADO.');
                }

                $updated = $pedidoModel->updateStatus($idPedido, $estado, (int) $user['id']);
                ActivityLogger::record((int) $user['id'], "Pedido #{$idPedido} -> {$estado}", 'PEDIDOS', $request);

                return response()->json(['success' => true, 'pedido' => $updated]);
            }

            if (!in_array($user['rol'], ['ADMIN', 'CAJERO', 'MESERO'], true)) {
                throw new ForbiddenException('Acceso denegado: privilegios insuficientes.');
            }
            $input = DtoValidator::parseJsonInput($request, [
                'id_cliente', 'id_mesa', 'numero_mesa', 'observaciones', 'items',
                'cliente_nombre', 'cliente_correo', 'cliente_telefono',
            ]);
            if (empty($input['items']) || !is_array($input['items'])) {
                throw new DomainValidationException('El pedido debe incluir al menos un item.');
            }

            $idCliente = DtoValidator::optionalInt($input, 'id_cliente');
            if ($idCliente === null) {
                $contacto = DtoValidator::validateClientContact($input, 'cliente_nombre', 'cliente_correo', 'cliente_telefono');
                $cli = (new Cliente())->findOrCreateByContact($contacto['nombre'], $contacto['correo'], $contacto['telefono']);
                $idCliente = (int) $cli['id_cliente'];
            }

            $idMesa = DtoValidator::optionalInt($input, 'id_mesa');
            if ($idMesa === null && !empty($input['numero_mesa'])) {
                $m = (new Mesa())->findByNumero(DtoValidator::requireInt($input, 'numero_mesa'));
                if (!$m) {
                    throw new DomainValidationException('Numero de mesa no existe.');
                }
                $idMesa = (int) $m['id_mesa'];
            }

            $created = $pedidoModel->createWithItems(
                (int) $user['id'],
                $idCliente,
                $idMesa,
                $input['items'],
                DtoValidator::optionalString($input, 'observaciones', 500)
            );
            if ($idMesa !== null) {
                $pdo = \App\Services\PgEncryptionContext::getPdo();
                $stmtMesa = $pdo->prepare(
                    "UPDATE mesa
                        SET estado = 'OCUPADA',
                            ocupantes_actuales = CASE WHEN ocupantes_actuales < 1 THEN 1 ELSE ocupantes_actuales END,
                            hora_ocupacion = COALESCE(hora_ocupacion, NOW()),
                            id_cliente_actual = COALESCE(:cli, id_cliente_actual)
                      WHERE id_mesa = :mesa"
                );
                $stmtMesa->execute([':cli' => $idCliente, ':mesa' => $idMesa]);
            }
            ActivityLogger::record((int) $user['id'], "Creacion pedido #{$created['id_pedido']}", 'PEDIDOS', $request);

            return response()->json(['success' => true, 'pedido' => $created], 201);
        }

        if ($method === 'PUT' || $method === 'PATCH') {
            if (!in_array($user['rol'], ['ADMIN', 'CAJERO', 'MESERO'], true)) {
                throw new ForbiddenException('Acceso denegado: privilegios insuficientes.');
            }
            $input = DtoValidator::parseJsonInput($request, [
                'id_pedido', 'items', 'observaciones', 'id_mesa', 'id_cliente',
                'cliente_nombre', 'cliente_correo', 'cliente_telefono',
            ]);
            $idPedido = DtoValidator::requireInt($input, 'id_pedido');
            $pedido = $pedidoModel->getById($idPedido);
            if (!$pedido) {
                throw new DomainValidationException('Pedido no encontrado.');
            }
            if ($user['rol'] === 'MESERO' && (int) $pedido['id_mesero'] !== (int) $user['id']) {
                throw new ForbiddenException('No puede editar pedidos asignados a otro mesero.');
            }
            if (empty($input['items']) || !is_array($input['items'])) {
                throw new DomainValidationException('El pedido debe incluir al menos un item.');
            }
            $idCliente = DtoValidator::optionalInt($input, 'id_cliente');
            $tieneContactoCliente = array_key_exists('cliente_nombre', $input)
                || array_key_exists('cliente_correo', $input)
                || array_key_exists('cliente_telefono', $input);
            if ($tieneContactoCliente) {
                $contacto = DtoValidator::validateClientContact($input, 'cliente_nombre', 'cliente_correo', 'cliente_telefono');
                $cliente = (new Cliente())->findOrCreateByContact($contacto['nombre'], $contacto['correo'], $contacto['telefono']);
                $idCliente = (int) $cliente['id_cliente'];
            }
            $updated = $pedidoModel->updateItems(
                $idPedido,
                $input['items'],
                DtoValidator::optionalString($input, 'observaciones', 500),
                DtoValidator::optionalInt($input, 'id_mesa'),
                $idCliente
            );
            ActivityLogger::record((int) $user['id'], "Edicion items pedido #{$idPedido}", 'PEDIDOS', $request);

            return response()->json(['success' => true, 'pedido' => $updated]);
        }

        if ($method === 'DELETE') {
            if (!in_array($user['rol'], ['ADMIN', 'CAJERO', 'MESERO'], true)) {
                throw new ForbiddenException('Acceso denegado: privilegios insuficientes.');
            }
            $idParam = filter_var($request->query('id'), FILTER_VALIDATE_INT);
            $idPedido = $idParam !== false && (int) $idParam > 0
                ? (int) $idParam
                : DtoValidator::requireInt(DtoValidator::parseJsonInput($request, ['id_pedido']), 'id_pedido');
            $pedido = $pedidoModel->getById($idPedido);
            if (!$pedido) {
                throw new DomainValidationException('Pedido no encontrado.');
            }
            if ($user['rol'] === 'MESERO' && (int) $pedido['id_mesero'] !== (int) $user['id']) {
                throw new ForbiddenException('No puede cancelar pedidos de otro mesero.');
            }
            $updated = $pedidoModel->updateStatus($idPedido, 'CANCELADO', (int) $user['id']);
            ActivityLogger::record((int) $user['id'], "Cancelacion logica pedido #{$idPedido}", 'PEDIDOS', $request);

            return response()->json(['success' => true, 'pedido' => $updated]);
        }

        if (!empty($request->query('id'))) {
            $id = filter_var($request->query('id'), FILTER_VALIDATE_INT);
            if ($id === false || (int) $id <= 0) {
                throw new DomainValidationException('Identificador de pedido invalido.');
            }
            $pedido = $pedidoModel->getById((int) $id);
            if (!$pedido) {
                throw new DomainValidationException('Pedido no encontrado.');
            }
            if ($user['rol'] === 'MESERO' && (int) $pedido['id_mesero'] !== (int) $user['id']) {
                throw new ForbiddenException('Acceso denegado: pedido pertenece a otro mesero.');
            }
            if ($user['rol'] === 'CLIENTE') {
                $cli = (new Cliente())->findByEmail((string) $user['correo']);
                if (!$cli || (int) $pedido['id_cliente'] !== (int) $cli['id_cliente']) {
                    throw new ForbiddenException('Acceso denegado: pedido pertenece a otro cliente.');
                }
            }

            return response()->json(['success' => true, 'pedido' => $pedido]);
        }

        [$limit, $offset] = DtoValidator::extractPagination($request);
        if ($user['rol'] === 'CLIENTE') {
            $cli = (new Cliente())->findByEmail((string) $user['correo']);
            $list = $cli ? $pedidoModel->getAll(null, (int) $cli['id_cliente'], $limit, $offset) : [];

            return response()->json([
                'success' => true,
                'pedidos' => $list,
                'pagination' => ['limit' => $limit, 'offset' => $offset],
            ]);
        }

        $filterMesero = ($user['rol'] === 'MESERO') ? (int) $user['id'] : null;

        return response()->json([
            'success' => true,
            'pedidos' => $pedidoModel->getAll($filterMesero, null, $limit, $offset),
            'pagination' => ['limit' => $limit, 'offset' => $offset],
        ]);
    }

    public function pedidoDescuento(Request $request): JsonResponse
    {
        $user = $request->attributes->get('requesty_user');
        $pedidoModel = new Pedido();
        $method = strtoupper($request->getMethod());
        $input = DtoValidator::parseJsonInput($request, ['id_pedido', 'id_descuento']);
        $idPedido = DtoValidator::requireInt($input, 'id_pedido');
        $idDesc = DtoValidator::requireInt($input, 'id_descuento');

        if ($method === 'DELETE') {
            $ped = $pedidoModel->removeDiscount($idPedido, $idDesc);
            ActivityLogger::record((int) $user['id'], "Remocion descuento #{$idDesc} en pedido #{$idPedido}", 'DESCUENTOS', $request);

            return response()->json(['success' => true, 'pedido' => $ped]);
        }

        $ped = $pedidoModel->applyDiscount($idPedido, $idDesc, (int) $user['id']);
        ActivityLogger::record((int) $user['id'], "Aplicacion descuento #{$idDesc} en pedido #{$idPedido}", 'DESCUENTOS', $request);

        return response()->json(['success' => true, 'pedido' => $ped]);
    }
}
