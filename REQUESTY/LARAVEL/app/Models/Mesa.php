<?php

namespace App\Models;

use App\Exceptions\DomainConflictException;
use App\Exceptions\DomainValidationException;

class Mesa extends BasePgModel
{
    public function getAll(): array
    {
        $sql = "SELECT m.id_mesa, m.numero_mesa, m.capacidad, m.codigo_qr,
                       CASE
                           WHEN m.estado = 'DISPONIBLE'
                                AND r.id_reserva_mesa IS NOT NULL
                                AND NOW() >= r.fecha_reserva - INTERVAL '60 minutes'
                                AND NOW() < r.fecha_reserva + INTERVAL '30 minutes'
                           THEN 'RESERVADA'::estado_mesa
                           ELSE m.estado
                       END AS estado,
                       m.ocupantes_actuales, m.hora_ocupacion, m.id_cliente_actual, m.motivo_inactiva,
                       c.nombre AS cliente_nombre, c.correo AS cliente_correo, c.telefono AS cliente_telefono,
                       r.id_reserva_mesa, r.fecha_reserva AS reserva_fecha, r.motivo_reserva,
                       r.ocupantes AS reserva_ocupantes,
                       rc.nombre AS reserva_cliente_nombre,
                       rc.correo AS reserva_cliente_correo,
                       rc.telefono AS reserva_cliente_telefono,
                       COALESCE(rl.reservas_json, '[]'::json) AS reservas_json,
                       COALESCE(p.activos, 0) AS pedidos_activos
                FROM mesa m
                LEFT JOIN vw_clientes_publico c ON c.id_cliente = m.id_cliente_actual
                LEFT JOIN LATERAL (
                    SELECT rm.id_reserva_mesa, rm.id_cliente, rm.fecha_reserva, rm.motivo_reserva, rm.ocupantes
                    FROM reserva_mesa rm
                    WHERE rm.id_mesa = m.id_mesa
                      AND rm.estado = 'RESERVADA'
                      AND rm.fecha_reserva > NOW() - INTERVAL '30 minutes'
                    ORDER BY rm.fecha_reserva ASC
                    LIMIT 1
                ) r ON TRUE
                LEFT JOIN vw_clientes_publico rc ON rc.id_cliente = r.id_cliente
                LEFT JOIN LATERAL (
                    SELECT json_agg(
                               json_build_object(
                                   'id_reserva_mesa', rm2.id_reserva_mesa,
                                   'id_mesa', rm2.id_mesa,
                                   'numero_mesa', m.numero_mesa,
                                   'fecha_reserva', rm2.fecha_reserva,
                                   'ocupantes', rm2.ocupantes,
                                   'motivo_reserva', rm2.motivo_reserva,
                                   'cliente_nombre', c2.nombre,
                                   'cliente_correo', c2.correo,
                                   'cliente_telefono', c2.telefono
                               )
                               ORDER BY rm2.fecha_reserva ASC
                           ) AS reservas_json
                    FROM reserva_mesa rm2
                    LEFT JOIN vw_clientes_publico c2 ON c2.id_cliente = rm2.id_cliente
                    WHERE rm2.id_mesa = m.id_mesa
                      AND rm2.estado = 'RESERVADA'
                      AND rm2.fecha_reserva > NOW() - INTERVAL '30 minutes'
                ) rl ON TRUE
                LEFT JOIN (
                    SELECT id_mesa, COUNT(*) AS activos
                    FROM pedido
                    WHERE estado IN ('PENDIENTE', 'EN_PREPARACION', 'LISTO', 'ENTREGADO')
                    GROUP BY id_mesa
                ) p ON p.id_mesa = m.id_mesa
                ORDER BY m.numero_mesa ASC";

        $rows = $this->fetchAll($sql);
        foreach ($rows as &$row) {
            $rawJson = $row['reservas_json'] ?? '[]';
            $decoded = is_string($rawJson) ? json_decode($rawJson, true) : $rawJson;
            $row['reservas_activas'] = is_array($decoded) ? $decoded : [];
            unset($row['reservas_json']);
        }
        unset($row);

        return $rows;
    }

    public function findByNumero(int $numeroMesa): ?array
    {
        return $this->fetchOne(
            'SELECT * FROM mesa WHERE numero_mesa = :num LIMIT 1',
            [':num' => $numeroMesa]
        );
    }

    public function assign(int $numeroMesa, int $ocupantes, ?int $idCliente, ?int $capacidad = null): array
    {
        return $this->transaction(function () use ($numeroMesa, $ocupantes, $idCliente, $capacidad): array {
            $mesa = $this->fetchOne('SELECT * FROM mesa WHERE numero_mesa = :num FOR UPDATE', [':num' => $numeroMesa]);
            if (!$mesa) {
                throw new DomainValidationException('La mesa especificada no existe.');
            }
            $this->validarDisponibleParaAsignacion($mesa, $numeroMesa);
            $nuevaCapacidad = $capacidad !== null ? $capacidad : (int) $mesa['capacidad'];
            if ($nuevaCapacidad < 1 || $nuevaCapacidad > 12) {
                throw new DomainValidationException('La capacidad debe estar entre 1 y 12 puestos.');
            }
            if ($ocupantes < 1 || $ocupantes > $nuevaCapacidad) {
                throw new DomainValidationException("La capacidad de la mesa {$numeroMesa} es de 1 a {$nuevaCapacidad} personas.");
            }
            $this->execute(
                "UPDATE mesa
                    SET estado = 'OCUPADA',
                        capacidad = :cap,
                        ocupantes_actuales = :oc,
                        hora_ocupacion = NOW(),
                        id_cliente_actual = :cli,
                        motivo_inactiva = NULL
                  WHERE numero_mesa = :num",
                [':cap' => $nuevaCapacidad, ':oc' => $ocupantes, ':cli' => $idCliente, ':num' => $numeroMesa]
            );

            return $this->fetchOne(
                'SELECT m.*, c.nombre AS cliente_nombre, c.correo AS cliente_correo, c.telefono AS cliente_telefono
                   FROM mesa m
                   LEFT JOIN vw_clientes_publico c ON c.id_cliente = m.id_cliente_actual
                  WHERE m.numero_mesa = :num',
                [':num' => $numeroMesa]
            ) ?? $mesa;
        });
    }

    public function assignMany(array $numerosMesa, int $ocupantes, ?int $idCliente): array
    {
        $numerosMesa = array_values(array_unique(array_map('intval', $numerosMesa)));
        sort($numerosMesa);

        return $this->transaction(function () use ($numerosMesa, $ocupantes, $idCliente): array {
            $mesas = [];
            $capacidadTotal = 0;
            foreach ($numerosMesa as $numero) {
                $mesa = $this->fetchOne('SELECT * FROM mesa WHERE numero_mesa = :num FOR UPDATE', [':num' => $numero]);
                if (!$mesa) {
                    throw new DomainValidationException("La mesa #{$numero} no existe.");
                }
                $this->validarDisponibleParaAsignacion($mesa, $numero);
                $mesas[] = $mesa;
                $capacidadTotal += (int) $mesa['capacidad'];
            }
            if ($ocupantes < count($mesas) || $ocupantes > $capacidadTotal) {
                throw new DomainValidationException(
                    'La cantidad de clientes debe ser entre ' . count($mesas) . " y {$capacidadTotal} para las mesas seleccionadas."
                );
            }

            $actualizadas = [];
            $restantes = $ocupantes;
            foreach ($mesas as $mesa) {
                $asignados = min((int) $mesa['capacidad'], $restantes);
                $restantes -= $asignados;
                $this->execute(
                    "UPDATE mesa
                        SET estado = 'OCUPADA',
                            ocupantes_actuales = :ocupantes,
                            hora_ocupacion = NOW(),
                            id_cliente_actual = :cliente,
                            motivo_inactiva = NULL
                      WHERE id_mesa = :id",
                    [':ocupantes' => $asignados, ':cliente' => $idCliente, ':id' => (int) $mesa['id_mesa']]
                );
                $actualizadas[] = (int) $mesa['numero_mesa'];
            }

            $resultado = [];
            foreach ($actualizadas as $numero) {
                $resultado[] = $this->fetchOne(
                    'SELECT m.*, c.nombre AS cliente_nombre, c.correo AS cliente_correo, c.telefono AS cliente_telefono
                       FROM mesa m
                       LEFT JOIN vw_clientes_publico c ON c.id_cliente = m.id_cliente_actual
                      WHERE m.numero_mesa = :num',
                    [':num' => $numero]
                );
            }

            return $resultado;
        });
    }

    public function release(int $numeroMesa): array
    {
        $this->execute(
            "UPDATE mesa
                SET estado = 'DISPONIBLE',
                    ocupantes_actuales = 0,
                    hora_ocupacion = NULL,
                    id_cliente_actual = NULL,
                    motivo_inactiva = NULL
              WHERE numero_mesa = :num",
            [':num' => $numeroMesa]
        );

        return $this->findByNumero($numeroMesa) ?? ['numero_mesa' => $numeroMesa, 'estado' => 'DISPONIBLE'];
    }

    public function updateStatus(int $numeroMesa, string $estado): bool
    {
        $est = strtoupper(trim($estado));
        if ($est === 'DISPONIBLE') {
            $this->release($numeroMesa);

            return true;
        }

        if ($est === 'INACTIVA') {
            throw new DomainValidationException('Debes especificar el motivo de inactividad.');
        }

        throw new DomainValidationException('Este cambio de estado requiere la accion especifica de mesa.');
    }

    /**
     * Inactiva la mesa y devuelve las reservas activas próximas que queden afectadas para alertar al administrador.
     */
    public function desactivar(int $numeroMesa, string $motivo): array
    {
        return $this->transaction(function () use ($numeroMesa, $motivo): array {
            $mesa = $this->fetchOne('SELECT * FROM mesa WHERE numero_mesa = :num FOR UPDATE', [':num' => $numeroMesa]);
            if (!$mesa) {
                throw new DomainValidationException('La mesa especificada no existe.');
            }
            if ($mesa['estado'] === 'OCUPADA') {
                throw new DomainConflictException('Libera primero a los clientes actuales antes de inactivar esta mesa.');
            }

            $reservasAfectadas = $this->fetchAll(
                "SELECT r.id_reserva_mesa, r.fecha_reserva, r.ocupantes, r.motivo_reserva,
                        c.nombre AS cliente_nombre, c.telefono AS cliente_telefono, c.correo AS cliente_correo
                   FROM reserva_mesa r
                   LEFT JOIN vw_clientes_publico c ON c.id_cliente = r.id_cliente
                  WHERE r.id_mesa = :id
                    AND r.estado = 'RESERVADA'
                    AND r.fecha_reserva > NOW() - INTERVAL '30 minutes'
                  ORDER BY r.fecha_reserva ASC",
                [':id' => (int) $mesa['id_mesa']]
            );

            $this->execute(
                "UPDATE mesa
                    SET estado = 'INACTIVA',
                        ocupantes_actuales = 0,
                        hora_ocupacion = NULL,
                        id_cliente_actual = NULL,
                        motivo_inactiva = :motivo
                  WHERE numero_mesa = :num",
                [':motivo' => trim($motivo), ':num' => $numeroMesa]
            );

            return $reservasAfectadas;
        });
    }

    public function habilitar(int $numeroMesa): bool
    {
        return $this->transaction(function () use ($numeroMesa): bool {
            $mesa = $this->fetchOne('SELECT estado FROM mesa WHERE numero_mesa = :num FOR UPDATE', [':num' => $numeroMesa]);
            if (!$mesa) {
                throw new DomainValidationException('La mesa especificada no existe.');
            }
            if ($mesa['estado'] !== 'INACTIVA') {
                throw new DomainConflictException('Solo se puede habilitar una mesa que esta inactiva.');
            }

            return $this->execute(
                "UPDATE mesa SET estado = 'DISPONIBLE', motivo_inactiva = NULL WHERE numero_mesa = :num",
                [':num' => $numeroMesa]
            );
        });
    }

    public function actualizarCliente(int $numeroMesa, int $idCliente): array
    {
        $actualizadas = $this->actualizarClientes([$numeroMesa], $idCliente);

        return $actualizadas[0];
    }

    public function actualizarClientes(array $numerosMesa, int $idCliente): array
    {
        $numerosMesa = array_values(array_unique(array_map('intval', $numerosMesa)));
        sort($numerosMesa);
        if ($numerosMesa === [] || $numerosMesa[0] < 1) {
            throw new DomainValidationException('Selecciona al menos una mesa valida.');
        }

        return $this->transaction(function () use ($numerosMesa, $idCliente): array {
            foreach ($numerosMesa as $numero) {
                $mesa = $this->fetchOne(
                    'SELECT estado FROM mesa WHERE numero_mesa = :num FOR UPDATE',
                    [':num' => $numero]
                );
                if (!$mesa || $mesa['estado'] !== 'OCUPADA') {
                    throw new DomainConflictException("Solo se puede editar el contacto de mesas ocupadas (#{$numero}).");
                }
            }
            foreach ($numerosMesa as $numero) {
                $this->execute(
                    'UPDATE mesa SET id_cliente_actual = :cliente WHERE numero_mesa = :num',
                    [':cliente' => $idCliente, ':num' => $numero]
                );
            }

            $resultado = [];
            foreach ($numerosMesa as $numero) {
                $resultado[] = $this->fetchOne(
                    'SELECT m.*, c.nombre AS cliente_nombre, c.correo AS cliente_correo, c.telefono AS cliente_telefono
                       FROM mesa m
                       LEFT JOIN vw_clientes_publico c ON c.id_cliente = m.id_cliente_actual
                      WHERE m.numero_mesa = :num',
                    [':num' => $numero]
                );
            }

            return $resultado;
        });
    }

    private function validarDisponibleParaAsignacion(array $mesa, int $numeroMesa): void
    {
        if ($mesa['estado'] === 'INACTIVA') {
            throw new DomainConflictException("La mesa #{$numeroMesa} esta inactiva.");
        }
        if ($mesa['estado'] === 'OCUPADA') {
            throw new DomainConflictException("La mesa #{$numeroMesa} ya esta ocupada; edita solo el contacto.");
        }
        if ($mesa['estado'] === 'RESERVADA') {
            throw new DomainConflictException("La mesa #{$numeroMesa} esta reservada y bloqueada.");
        }

        $reserva = $this->fetchOne(
            "SELECT fecha_reserva
               FROM reserva_mesa
              WHERE id_mesa = :mesa
                AND estado = 'RESERVADA'
                AND NOW() >= fecha_reserva - INTERVAL '60 minutes'
                AND NOW() < fecha_reserva + INTERVAL '30 minutes'
              LIMIT 1",
            [':mesa' => (int) $mesa['id_mesa']]
        );
        if ($reserva) {
            throw new DomainConflictException(
                "La mesa #{$numeroMesa} esta bloqueada por una reserva desde 60 minutos antes de su hora."
            );
        }
    }

    public function updateStatuses(array $numerosMesa, string $estado): bool
    {
        $nuevoEstado = strtoupper(trim($estado));
        if (!in_array($nuevoEstado, ['DISPONIBLE', 'OCUPADA', 'RESERVADA', 'INACTIVA'], true)) {
            throw new DomainValidationException('El estado de mesa no es valido.');
        }

        $numerosMesa = array_values(array_unique(array_map('intval', $numerosMesa)));
        if ($numerosMesa === [] || min($numerosMesa) < 1) {
            throw new DomainValidationException('Selecciona al menos una mesa valida.');
        }

        return $this->transaction(function () use ($numerosMesa, $nuevoEstado): bool {
            foreach ($numerosMesa as $num) {
                $this->updateStatus((int) $num, $nuevoEstado);
            }

            return true;
        });
    }

    public function createMesa(int $capacidad): array
    {
        if ($capacidad < 1 || $capacidad > 12) {
            throw new DomainValidationException('La capacidad debe estar entre 1 y 12 puestos.');
        }

        return $this->transaction(function () use ($capacidad): array {
            $siguiente = $this->fetchOne('SELECT COALESCE(MAX(numero_mesa), 0) + 1 AS numero_mesa FROM mesa');
            $numeroMesa = (int) ($siguiente['numero_mesa'] ?? 1);
            $codigoQr = sprintf('QR-MESA-%03d', $numeroMesa);
            $mesa = $this->fetchOne(
                "INSERT INTO mesa (numero_mesa, capacidad, codigo_qr, estado)
                 VALUES (:numero, :capacidad, :qr, 'DISPONIBLE')
                 RETURNING id_mesa, numero_mesa, capacidad, codigo_qr, estado",
                [':numero' => $numeroMesa, ':capacidad' => $capacidad, ':qr' => $codigoQr]
            );
            if ($mesa === null) {
                throw new DomainValidationException('No se pudo recuperar la mesa creada.');
            }

            return $mesa;
        });
    }
}
