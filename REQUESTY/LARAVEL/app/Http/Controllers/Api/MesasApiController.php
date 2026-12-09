<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\DomainConflictException;
use App\Exceptions\DomainValidationException;
use App\Exceptions\ForbiddenException;
use App\Http\Controllers\Controller;
use App\Models\Cliente;
use App\Models\Mesa;
use App\Models\Notificacion;
use App\Models\ReservaMesa;
use App\Services\ActivityLogger;
use App\Services\DtoValidator;
use App\Services\FileRateLimiter;
use App\Services\HorarioRestauranteService;
use DateTimeImmutable;
use DateTimeZone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MesasApiController extends Controller
{
    public function mesas(Request $request): JsonResponse
    {
        $user = $request->attributes->get('requesty_user');
        $method = strtoupper($request->getMethod());
        $mesaModel = new Mesa();

        if ($method === 'GET') {
            (new ReservaMesa())->cancelarNoAsistencias();
            $mesas = $mesaModel->getAll();
            if ($user['rol'] === 'CLIENTE') {
                $correo = strtolower(trim((string) ($user['correo'] ?? '')));
                $cliente = (new Cliente())->findByEmail($correo);
                $idCliente = $cliente ? (int) $cliente['id_cliente'] : 0;
                $mesas = array_values(array_filter(
                    $mesas,
                    static fn ($mesa) => $mesa['estado'] === 'OCUPADA' && (
                        ($idCliente > 0 && (int) ($mesa['id_cliente_actual'] ?? 0) === $idCliente)
                        || strtolower(trim((string) ($mesa['cliente_correo'] ?? ''))) === $correo
                    )
                ));
            }

            return response()->json([
                'success' => true,
                'mesas' => $mesas,
                'horario' => HorarioRestauranteService::obtener(),
            ]);
        }

        $this->validarPersonal($user);
        FileRateLimiter::check($request, 'api_write:' . (int) $user['id'], 60, 60);
        $input = DtoValidator::parseJsonInput($request, [
            'numero_mesa', 'numeros_mesa', 'estado', 'capacidad', 'ocupantes', 'id_cliente',
            'cliente_nombre', 'cliente_correo', 'cliente_telefono', 'motivo_inactiva',
            'fecha_reserva', 'motivo_reserva',
        ]);
        $estado = DtoValidator::requireEnum($input, 'estado', ['DISPONIBLE', 'OCUPADA', 'RESERVADA', 'INACTIVA']);
        $numeros = $this->numerosMesa($input);

        if ($estado === 'DISPONIBLE') {
            foreach ($numeros as $numero) {
                $mesa = $mesaModel->findByNumero($numero);
                if (!$mesa) {
                    throw new DomainValidationException("La mesa #{$numero} no existe.");
                }
                if ($mesa['estado'] === 'INACTIVA') {
                    $mesaModel->habilitar($numero);
                } elseif ($mesa['estado'] === 'RESERVADA') {
                    throw new DomainConflictException('Libera la reserva desde su accion especifica.');
                } else {
                    $mesaModel->release($numero);
                }
            }
            ActivityLogger::record((int) $user['id'], 'Mesas #' . implode(',', $numeros) . ' liberadas o habilitadas', 'MESAS', $request);

            return response()->json(['success' => true]);
        }

        if ($estado === 'INACTIVA') {
            $motivo = DtoValidator::requireString($input, 'motivo_inactiva', 3, 300);
            $alertasPorMesa = [];
            $tz = new DateTimeZone('America/Bogota');
            foreach ($numeros as $numero) {
                $afectadas = $mesaModel->desactivar($numero, $motivo);
                if (!empty($afectadas)) {
                    $proxima = $afectadas[0];
                    $fechaFmt = (new DateTimeImmutable((string) $proxima['fecha_reserva']))
                        ->setTimezone($tz)
                        ->format('d/m/Y h:i A');
                    $cliNom = trim((string) ($proxima['cliente_nombre'] ?? 'Cliente'));
                    $cant = count($afectadas);
                    $msgAdmin = "ALERTA: La Mesa #{$numero} quedó INACTIVA ({$motivo}) antes de {$cant} reserva(s) programada(s). Próxima: {$fechaFmt} ({$cliNom}).";
                    (new Notificacion())->notificarAdmins($msgAdmin, 'ALERTA_MESA_INACTIVA');
                    $alertasPorMesa[] = $msgAdmin;
                }
            }
            ActivityLogger::record(
                (int) $user['id'],
                'Mesas #' . implode(',', $numeros) . " inactivadas ({$motivo})",
                'MESAS',
                $request
            );

            return response()->json([
                'success' => true,
                'alerta_reservas' => !empty($alertasPorMesa) ? implode(' | ', $alertasPorMesa) : null,
            ]);
        }

        $idCliente = DtoValidator::optionalInt($input, 'id_cliente');
        $clienteNombreLog = '';
        if ($idCliente === null) {
            $contacto = DtoValidator::validateClientContact($input, 'cliente_nombre', 'cliente_correo', 'cliente_telefono');
            $cliente = (new Cliente())->findOrCreateByContact($contacto['nombre'], $contacto['correo'], $contacto['telefono']);
            $idCliente = (int) $cliente['id_cliente'];
            $clienteNombreLog = (string) ($cliente['nombre'] ?? $contacto['nombre']);
        } else {
            $cliInfo = (new Cliente())->findById($idCliente);
            $clienteNombreLog = (string) ($cliInfo['nombre'] ?? 'Cliente');
        }
        $ocupantes = DtoValidator::optionalInt($input, 'ocupantes', 1, 200) ?? count($numeros);

        if ($estado === 'OCUPADA') {
            if (count($numeros) === 1) {
                $capacidad = DtoValidator::optionalInt($input, 'capacidad', 1, 12);
                $mesa = $mesaModel->assign($numeros[0], $ocupantes, $idCliente, $capacidad);
                ActivityLogger::record(
                    (int) $user['id'],
                    "Mesa #{$numeros[0]} ocupada ({$ocupantes} cliente(s))",
                    'MESAS',
                    $request
                );

                return response()->json(['success' => true, 'mesa' => $mesa]);
            }
            $mesas = $mesaModel->assignMany($numeros, $ocupantes, $idCliente);
            ActivityLogger::record((int) $user['id'], 'Mesas #' . implode(',', $numeros) . ' ocupadas', 'MESAS', $request);

            return response()->json(['success' => true, 'mesas' => $mesas]);
        }

        $fechaReserva = $this->fechaReserva(DtoValidator::requireString($input, 'fecha_reserva', 10, 40));
        $motivoReserva = DtoValidator::requireString($input, 'motivo_reserva', 3, 500);
        $reservas = (new ReservaMesa())->crear(
            $numeros,
            $fechaReserva->format(DateTimeImmutable::ATOM),
            $ocupantes,
            $idCliente,
            $motivoReserva,
            (int) $user['id']
        );
        $etiquetaMesas = count($numeros) > 1 ? 'Mesas #' . implode(', #', $numeros) : "Mesa #{$numeros[0]}";
        (new Notificacion())->notificarAdmins(
            "Nueva reserva en {$etiquetaMesas} para el " . $fechaReserva->format('d/m/Y h:i A')
            . " — Cliente: {$clienteNombreLog} ({$ocupantes} pers.) · Motivo: {$motivoReserva}",
            'RESERVA_MESA'
        );
        ActivityLogger::record(
            (int) $user['id'],
            'Mesas #' . implode(',', $numeros) . ' reservadas para ' . $fechaReserva->format('Y-m-d H:i'),
            'MESAS',
            $request
        );

        return response()->json(['success' => true, 'reservas' => $reservas]);
    }

    public function actualizarHorario(Request $request): JsonResponse
    {
        $user = $request->attributes->get('requesty_user');
        if (strtoupper((string) ($user['rol'] ?? '')) !== 'ADMIN') {
            throw new ForbiddenException('Solo el administrador puede modificar el horario del restaurante.');
        }
        FileRateLimiter::check($request, 'api_write:' . (int) $user['id'], 60, 60);
        $input = DtoValidator::parseJsonInput($request, ['apertura', 'cierre']);
        $apertura = DtoValidator::requireString($input, 'apertura', 4, 5);
        $cierre = DtoValidator::requireString($input, 'cierre', 4, 5);
        $horario = HorarioRestauranteService::guardar($apertura, $cierre, (int) $user['id']);
        ActivityLogger::record(
            (int) $user['id'],
            "Horario de restaurante actualizado: {$horario['apertura']} a {$horario['cierre']}",
            'MESAS',
            $request
        );

        return response()->json(['success' => true, 'horario' => $horario]);
    }

    public function actualizarContacto(Request $request): JsonResponse
    {
        $user = $request->attributes->get('requesty_user');
        $this->validarPersonal($user);
        FileRateLimiter::check($request, 'api_write:' . (int) $user['id'], 60, 60);
        $input = DtoValidator::parseJsonInput($request, [
            'numero_mesa', 'numeros_mesa', 'cliente_nombre', 'cliente_correo', 'cliente_telefono',
        ]);
        $numeros = $this->numerosMesa($input);
        $contacto = DtoValidator::validateClientContact($input, 'cliente_nombre', 'cliente_correo', 'cliente_telefono');
        $cliente = (new Cliente())->findOrCreateByContact($contacto['nombre'], $contacto['correo'], $contacto['telefono']);
        $mesas = (new Mesa())->actualizarClientes($numeros, (int) $cliente['id_cliente']);
        ActivityLogger::record(
            (int) $user['id'],
            'Contacto actualizado en mesas #' . implode(',', $numeros),
            'MESAS',
            $request
        );

        return response()->json(['success' => true, 'mesas' => $mesas]);
    }

    public function accionReserva(Request $request): JsonResponse
    {
        $user = $request->attributes->get('requesty_user');
        $this->validarPersonal($user);
        FileRateLimiter::check($request, 'api_write:' . (int) $user['id'], 60, 60);
        $input = DtoValidator::parseJsonInput($request, ['id_reserva_mesa', 'id_reservas_mesa', 'accion']);
        if (isset($input['id_reservas_mesa'])) {
            if (!is_array($input['id_reservas_mesa']) || $input['id_reservas_mesa'] === []) {
                throw new DomainValidationException('Selecciona al menos una reserva valida.');
            }
            $idsReserva = [];
            foreach ($input['id_reservas_mesa'] as $idReserva) {
                $validado = filter_var($idReserva, FILTER_VALIDATE_INT);
                if ($validado === false || $validado < 1) {
                    throw new DomainValidationException('Selecciona al menos una reserva valida.');
                }
                $idsReserva[] = (int) $validado;
            }
            $idsReserva = array_values(array_unique($idsReserva));
        } else {
            $idsReserva = [DtoValidator::requireInt($input, 'id_reserva_mesa')];
        }
        $accion = DtoValidator::requireEnum($input, 'accion', ['LLEGADA', 'LIBERAR']);
        $reservas = new ReservaMesa();
        $reservas->cancelarNoAsistencias();
        if ($accion === 'LLEGADA') {
            $resultado = $reservas->confirmarLlegadas($idsReserva, (int) $user['id']);
            ActivityLogger::record(
                (int) $user['id'],
                'Llegada registrada en reservas #' . implode(',', $idsReserva),
                'MESAS',
                $request
            );
        } else {
            $resultado = $reservas->liberarVarias($idsReserva, (int) $user['id']);
            ActivityLogger::record(
                (int) $user['id'],
                'Reservas #' . implode(',', $idsReserva) . ' liberadas',
                'MESAS',
                $request
            );
        }

        return response()->json(['success' => true, 'reservas' => $resultado]);
    }

    private function validarPersonal(array $user): void
    {
        if (!in_array($user['rol'] ?? '', ['ADMIN', 'CAJERO', 'MESERO'], true)) {
            throw new ForbiddenException('Acceso denegado: privilegios insuficientes.');
        }
    }

    private function numerosMesa(array $input): array
    {
        if (isset($input['numeros_mesa'])) {
            if (!is_array($input['numeros_mesa']) || $input['numeros_mesa'] === []) {
                throw new DomainValidationException('Selecciona al menos una mesa valida.');
            }
            $numeros = [];
            foreach ($input['numeros_mesa'] as $numero) {
                $validado = filter_var($numero, FILTER_VALIDATE_INT);
                if ($validado === false || $validado < 1) {
                    throw new DomainValidationException('Selecciona al menos una mesa valida.');
                }
                $numeros[] = (int) $validado;
            }

            return array_values(array_unique($numeros));
        }

        return [DtoValidator::requireInt($input, 'numero_mesa')];
    }

    private function fechaReserva(string $fechaRaw): DateTimeImmutable
    {
        $tz = new DateTimeZone('America/Bogota');
        try {
            $fecha = (new DateTimeImmutable($fechaRaw))->setTimezone($tz);
        } catch (\Throwable) {
            throw new DomainValidationException('Formato de fecha y hora de reserva invalido.');
        }
        $ahora = new DateTimeImmutable('now', $tz);
        $inicioHoy = $ahora->setTime(0, 0, 0);
        $finMaximo = $inicioHoy->modify('+15 days')->setTime(23, 59, 59);
        if ($fecha < $inicioHoy || $fecha > $finMaximo) {
            throw new DomainValidationException('La reserva solo puede realizarse desde hoy y hasta maximo 15 dias.');
        }
        if ($fecha <= $ahora->modify('+60 minutes')) {
            throw new DomainValidationException('La reserva requiere mas de 60 minutos de anticipacion.');
        }
        $horario = HorarioRestauranteService::obtener();
        $minutosDia = ((int) $fecha->format('G') * 60) + (int) $fecha->format('i');
        if ($minutosDia < $horario['apertura_min'] || $minutosDia > $horario['cierre_min']) {
            $apLbl = HorarioRestauranteService::formatear12h($horario['apertura_min']);
            $ciLbl = HorarioRestauranteService::formatear12h($horario['cierre_min']);
            throw new DomainValidationException("El horario permitido de reserva es de {$apLbl} a {$ciLbl}.");
        }

        return $fecha;
    }
}
