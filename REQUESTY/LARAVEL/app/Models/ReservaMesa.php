<?php

namespace App\Models;

use App\Exceptions\DomainConflictException;
use App\Exceptions\DomainValidationException;
use DateTimeImmutable;
use DateTimeZone;

class ReservaMesa extends BasePgModel
{
    public function crear(
        array $numerosMesa,
        string $fechaReserva,
        int $ocupantes,
        int $idCliente,
        string $motivo,
        int $idUsuario
    ): array {
        $numerosMesa = array_values(array_unique(array_map('intval', $numerosMesa)));
        sort($numerosMesa);
        $motivo = trim($motivo);
        $tz = new DateTimeZone('America/Bogota');
        $inicio = new DateTimeImmutable($fechaReserva, $tz);
        $ahora = new DateTimeImmutable('now', $tz);

        if ($numerosMesa === [] || min($numerosMesa) < 1) {
            throw new DomainValidationException('Selecciona al menos una mesa valida.');
        }
        if (mb_strlen($motivo) < 3) {
            throw new DomainValidationException('Indica el motivo de la reserva.');
        }
        if ($inicio <= $ahora->modify('+60 minutes')) {
            throw new DomainValidationException('La reserva debe realizarse con mas de 60 minutos de anticipacion.');
        }

        return $this->transaction(function () use ($numerosMesa, $inicio, $ocupantes, $idCliente, $motivo, $idUsuario): array {
            $mesas = [];
            $capacidadTotal = 0;
            foreach ($numerosMesa as $numero) {
                $mesa = $this->fetchOne(
                    'SELECT * FROM mesa WHERE numero_mesa = :numero FOR UPDATE',
                    [':numero' => $numero]
                );
                if (!$mesa) {
                    throw new DomainValidationException("La mesa #{$numero} no existe.");
                }
                if ($mesa['estado'] === 'INACTIVA') {
                    throw new DomainConflictException("La mesa #{$numero} esta inactiva y no puede reservarse.");
                }
                $this->validarCruce((int) $mesa['id_mesa'], $inicio, $numero);
                $mesas[] = $mesa;
                $capacidadTotal += (int) $mesa['capacidad'];
            }

            if ($ocupantes < count($mesas) || $ocupantes > $capacidadTotal) {
                throw new DomainValidationException(
                    "La cantidad de clientes debe ser entre " . count($mesas) . " y {$capacidadTotal} para las mesas seleccionadas."
                );
            }

            $reservas = [];
            $restantes = $ocupantes;
            foreach ($mesas as $mesa) {
                $ocupantesMesa = min((int) $mesa['capacidad'], $restantes);
                $restantes -= $ocupantesMesa;
                $reserva = $this->fetchOne(
                    "INSERT INTO reserva_mesa (
                        id_mesa, id_cliente, id_usuario, fecha_reserva, ocupantes, motivo_reserva
                     ) VALUES (
                        :mesa, :cliente, :usuario, :fecha, :ocupantes, :motivo
                     )
                     RETURNING id_reserva_mesa, id_mesa, id_cliente, fecha_reserva, ocupantes, motivo_reserva, estado",
                    [
                        ':mesa' => (int) $mesa['id_mesa'],
                        ':cliente' => $idCliente,
                        ':usuario' => $idUsuario,
                        ':fecha' => $inicio->format(DateTimeImmutable::ATOM),
                        ':ocupantes' => $ocupantesMesa,
                        ':motivo' => $motivo,
                    ]
                );
                if (!$reserva) {
                    throw new DomainValidationException('No se pudo guardar la reserva.');
                }
                $this->registrarHistorial(
                    $idCliente,
                    (int) $reserva['id_reserva_mesa'],
                    $idUsuario,
                    'RESERVA_CREADA',
                    "Reserva en mesa #{$mesa['numero_mesa']} para " . $inicio->format('d/m/Y H:i') . ": {$motivo}"
                );
                $reservas[] = $reserva;
            }

            return $reservas;
        });
    }

    public function cancelarNoAsistencias(): int
    {
        return $this->transaction(function (): int {
            $reservas = $this->fetchAll(
                "SELECT r.id_reserva_mesa, r.id_mesa, r.id_cliente, r.fecha_reserva,
                        m.numero_mesa, m.estado AS estado_mesa, m.id_cliente_actual
                   FROM reserva_mesa r
                   JOIN mesa m ON m.id_mesa = r.id_mesa
                  WHERE r.estado = 'RESERVADA'
                    AND r.fecha_reserva <= NOW() - INTERVAL '30 minutes'
                  ORDER BY r.fecha_reserva
                  FOR UPDATE OF r, m SKIP LOCKED"
            );
            foreach ($reservas as $reserva) {
                $this->execute(
                    "UPDATE reserva_mesa
                        SET estado = 'NO_ASISTIO',
                            motivo_cierre = 'El cliente no llego dentro de los 30 minutos de espera',
                            fecha_cierre = NOW()
                      WHERE id_reserva_mesa = :id AND estado = 'RESERVADA'",
                    [':id' => (int) $reserva['id_reserva_mesa']]
                );
                $this->registrarHistorial(
                    (int) $reserva['id_cliente'],
                    (int) $reserva['id_reserva_mesa'],
                    null,
                    'RESERVA_NO_ASISTIO',
                    "No asistio a la reserva de la mesa #{$reserva['numero_mesa']} del " .
                        (new DateTimeImmutable((string) $reserva['fecha_reserva']))->setTimezone(new DateTimeZone('America/Bogota'))->format('d/m/Y H:i')
                );
                if (
                    $reserva['estado_mesa'] === 'RESERVADA'
                    && (int) ($reserva['id_cliente_actual'] ?? 0) === (int) $reserva['id_cliente']
                ) {
                    $this->execute(
                        "UPDATE mesa
                            SET estado = 'DISPONIBLE',
                                ocupantes_actuales = 0,
                                hora_ocupacion = NULL,
                                id_cliente_actual = NULL
                          WHERE id_mesa = :mesa",
                        [':mesa' => (int) $reserva['id_mesa']]
                    );
                }
            }

            return count($reservas);
        });
    }

    public function confirmarLlegada(int $idReserva, int $idUsuario): array
    {
        return $this->transaction(function () use ($idReserva, $idUsuario): array {
            $reserva = $this->fetchOne(
                'SELECT r.*, m.numero_mesa, m.capacidad, m.estado AS estado_mesa, m.id_cliente_actual
                   FROM reserva_mesa r
                   JOIN mesa m ON m.id_mesa = r.id_mesa
                  WHERE r.id_reserva_mesa = :id
                  FOR UPDATE OF r, m',
                [':id' => $idReserva]
            );
            if (!$reserva || $reserva['estado'] !== 'RESERVADA') {
                throw new DomainConflictException('La reserva ya no esta activa.');
            }
            $ahora = new DateTimeImmutable('now', new DateTimeZone('America/Bogota'));
            $inicio = new DateTimeImmutable((string) $reserva['fecha_reserva']);
            if ($ahora < $inicio) {
                throw new DomainConflictException('La llegada se puede registrar desde la hora de la reserva.');
            }
            if ($ahora >= $inicio->modify('+30 minutes')) {
                throw new DomainConflictException('El tiempo de espera termino y la reserva se marco como inasistencia.');
            }
            if ($reserva['estado_mesa'] === 'INACTIVA') {
                throw new DomainConflictException('La mesa esta inactiva y no puede asignarse.');
            }
            if (
                $reserva['estado_mesa'] === 'OCUPADA'
                && (int) ($reserva['id_cliente_actual'] ?? 0) !== (int) $reserva['id_cliente']
            ) {
                throw new DomainConflictException('La mesa sigue ocupada por otro cliente.');
            }

            if ($reserva['estado_mesa'] !== 'OCUPADA') {
                $this->execute(
                    "UPDATE mesa
                        SET estado = 'OCUPADA',
                            ocupantes_actuales = :ocupantes,
                            hora_ocupacion = NOW(),
                            id_cliente_actual = :cliente,
                            motivo_inactiva = NULL
                      WHERE id_mesa = :mesa",
                    [
                        ':ocupantes' => min((int) $reserva['ocupantes'], (int) $reserva['capacidad']),
                        ':cliente' => (int) $reserva['id_cliente'],
                        ':mesa' => (int) $reserva['id_mesa'],
                    ]
                );
            }
            $this->execute(
                "UPDATE reserva_mesa
                    SET estado = 'ATENDIDA', fecha_cierre = NOW()
                  WHERE id_reserva_mesa = :id",
                [':id' => $idReserva]
            );
            $this->registrarHistorial(
                (int) $reserva['id_cliente'],
                $idReserva,
                $idUsuario,
                'RESERVA_ATENDIDA',
                "Llegada registrada para la reserva de la mesa #{$reserva['numero_mesa']}"
            );

            return $reserva;
        });
    }

    public function confirmarLlegadas(array $idsReserva, int $idUsuario): array
    {
        $idsReserva = $this->normalizarIdsReserva($idsReserva);

        return $this->transaction(function () use ($idsReserva, $idUsuario): array {
            $resultado = [];
            foreach ($idsReserva as $idReserva) {
                $resultado[] = $this->confirmarLlegada($idReserva, $idUsuario);
            }

            return $resultado;
        });
    }

    public function liberar(int $idReserva, int $idUsuario): array
    {
        return $this->transaction(function () use ($idReserva, $idUsuario): array {
            $reserva = $this->fetchOne(
                'SELECT r.*, m.numero_mesa, m.estado AS estado_mesa, m.id_cliente_actual
                   FROM reserva_mesa r
                   JOIN mesa m ON m.id_mesa = r.id_mesa
                  WHERE r.id_reserva_mesa = :id
                  FOR UPDATE OF r, m',
                [':id' => $idReserva]
            );
            if (!$reserva || $reserva['estado'] !== 'RESERVADA') {
                throw new DomainConflictException('La reserva ya no esta activa.');
            }

            $this->execute(
                "UPDATE reserva_mesa
                    SET estado = 'CANCELADA',
                        motivo_cierre = 'Reserva liberada desde Gestion de mesas',
                        fecha_cierre = NOW()
                  WHERE id_reserva_mesa = :id",
                [':id' => $idReserva]
            );
            $this->registrarHistorial(
                (int) $reserva['id_cliente'],
                $idReserva,
                $idUsuario,
                'RESERVA_CANCELADA',
                "Reserva de la mesa #{$reserva['numero_mesa']} cancelada desde Gestion de mesas"
            );
            if (
                $reserva['estado_mesa'] === 'RESERVADA'
                && (int) ($reserva['id_cliente_actual'] ?? 0) === (int) $reserva['id_cliente']
            ) {
                $this->execute(
                    "UPDATE mesa
                        SET estado = 'DISPONIBLE',
                            ocupantes_actuales = 0,
                            hora_ocupacion = NULL,
                            id_cliente_actual = NULL
                      WHERE id_mesa = :mesa",
                    [':mesa' => (int) $reserva['id_mesa']]
                );
            }

            return $reserva;
        });
    }

    public function liberarVarias(array $idsReserva, int $idUsuario): array
    {
        $idsReserva = $this->normalizarIdsReserva($idsReserva);

        return $this->transaction(function () use ($idsReserva, $idUsuario): array {
            $resultado = [];
            foreach ($idsReserva as $idReserva) {
                $resultado[] = $this->liberar($idReserva, $idUsuario);
            }

            return $resultado;
        });
    }

    public function historialCliente(int $idCliente): array
    {
        return $this->fetchAll(
            'SELECT h.id_historial_cliente, h.id_reserva_mesa, h.tipo, h.descripcion, h.fecha_hora,
                    r.fecha_reserva, r.motivo_reserva, m.numero_mesa
               FROM historial_cliente h
               LEFT JOIN reserva_mesa r ON r.id_reserva_mesa = h.id_reserva_mesa
               LEFT JOIN mesa m ON m.id_mesa = r.id_mesa
              WHERE h.id_cliente = :cliente
              ORDER BY h.fecha_hora DESC
              LIMIT 100',
            [':cliente' => $idCliente]
        );
    }

    private function validarCruce(int $idMesa, DateTimeImmutable $inicio, int $numeroMesa): void
    {
        $conflicto = $this->fetchOne(
            "SELECT id_reserva_mesa
               FROM reserva_mesa
              WHERE id_mesa = :mesa
                AND estado = 'RESERVADA'
                AND ABS(EXTRACT(EPOCH FROM (fecha_reserva - CAST(:inicio AS TIMESTAMPTZ)))) < 5400
              LIMIT 1",
            [':mesa' => $idMesa, ':inicio' => $inicio->format(DateTimeImmutable::ATOM)]
        );
        if ($conflicto) {
            throw new DomainConflictException("La mesa #{$numeroMesa} ya tiene una reserva dentro de ese horario.");
        }
    }

    private function registrarHistorial(
        int $idCliente,
        ?int $idReserva,
        ?int $idUsuario,
        string $tipo,
        string $descripcion
    ): void {
        $this->execute(
            'INSERT INTO historial_cliente (id_cliente, id_reserva_mesa, id_usuario, tipo, descripcion)
             VALUES (:cliente, :reserva, :usuario, :tipo, :descripcion)',
            [
                ':cliente' => $idCliente,
                ':reserva' => $idReserva,
                ':usuario' => $idUsuario,
                ':tipo' => $tipo,
                ':descripcion' => mb_substr($descripcion, 0, 500),
            ]
        );
    }

    private function normalizarIdsReserva(array $idsReserva): array
    {
        if ($idsReserva === []) {
            throw new DomainValidationException('Selecciona al menos una reserva valida.');
        }
        foreach ($idsReserva as $idReserva) {
            if (!is_int($idReserva) && filter_var($idReserva, FILTER_VALIDATE_INT) === false) {
                throw new DomainValidationException('Selecciona al menos una reserva valida.');
            }
        }
        $idsReserva = array_values(array_unique(array_map('intval', $idsReserva)));
        sort($idsReserva);
        if ($idsReserva[0] < 1) {
            throw new DomainValidationException('Selecciona al menos una reserva valida.');
        }

        return $idsReserva;
    }
}
