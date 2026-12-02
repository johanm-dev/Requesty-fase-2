<?php

namespace App\Models;

use App\Exceptions\DomainValidationException;

class Mesa extends BasePgModel
{
    public function getAll(): array
    {
        $sql = "SELECT m.id_mesa, m.numero_mesa, m.capacidad, m.codigo_qr, m.estado,
                       m.ocupantes_actuales, m.hora_ocupacion, m.id_cliente_actual,
                       c.nombre AS cliente_nombre, c.correo AS cliente_correo,
                       COALESCE(p.activos, 0) AS pedidos_activos
                FROM mesa m
                LEFT JOIN vw_clientes_publico c ON c.id_cliente = m.id_cliente_actual
                LEFT JOIN (
                    SELECT id_mesa, COUNT(*) AS activos
                    FROM pedido
                    WHERE estado IN ('PENDIENTE', 'EN_PREPARACION', 'LISTO', 'ENTREGADO')
                    GROUP BY id_mesa
                ) p ON p.id_mesa = m.id_mesa
                ORDER BY m.numero_mesa ASC";

        return $this->fetchAll($sql);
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
        $mesa = $this->findByNumero($numeroMesa);
        if (!$mesa) {
            throw new DomainValidationException('La mesa especificada no existe.');
        }
        $nuevaCapacidad = $capacidad !== null ? $capacidad : (int) $mesa['capacidad'];
        if ($nuevaCapacidad < 1 || $nuevaCapacidad > 12) {
            throw new DomainValidationException('La capacidad debe estar entre 1 y 12 puestos.');
        }
        if ($ocupantes < 1 || $ocupantes > $nuevaCapacidad) {
            throw new DomainValidationException("La capacidad de la mesa {$numeroMesa} es de 1 a {$nuevaCapacidad} personas.");
        }
        $estabaOcupada = strtoupper((string) ($mesa['estado'] ?? '')) === 'OCUPADA';
        $this->execute(
            "UPDATE mesa
                SET estado = 'OCUPADA',
                    capacidad = :cap,
                    ocupantes_actuales = :oc,
                    hora_ocupacion = CASE WHEN :estaba = 1 AND hora_ocupacion IS NOT NULL THEN hora_ocupacion ELSE NOW() END,
                    id_cliente_actual = :cli
              WHERE numero_mesa = :num",
            [
                ':cap' => $nuevaCapacidad,
                ':oc' => $ocupantes,
                ':estaba' => $estabaOcupada ? 1 : 0,
                ':cli' => $idCliente,
                ':num' => $numeroMesa,
            ]
        );

        return $this->fetchOne(
            'SELECT m.*, c.nombre AS cliente_nombre, c.correo AS cliente_correo
             FROM mesa m
             LEFT JOIN vw_clientes_publico c ON c.id_cliente = m.id_cliente_actual
             WHERE m.numero_mesa = :num',
            [':num' => $numeroMesa]
        ) ?? $mesa;
    }

    public function reserve(int $numeroMesa, string $fechaReservaIso, int $ocupantes, ?int $idCliente): array
    {
        $mesa = $this->findByNumero($numeroMesa);
        if (!$mesa) {
            throw new DomainValidationException('La mesa especificada no existe.');
        }
        $cap = (int) $mesa['capacidad'];
        if ($ocupantes < 1 || $ocupantes > $cap) {
            throw new DomainValidationException("La capacidad de la mesa {$numeroMesa} es de 1 a {$cap} personas.");
        }

        $this->execute(
            "UPDATE mesa
                SET estado = 'RESERVADA',
                    ocupantes_actuales = :oc,
                    hora_ocupacion = :fecha_res,
                    id_cliente_actual = :cli
              WHERE numero_mesa = :num",
            [
                ':oc' => $ocupantes,
                ':fecha_res' => $fechaReservaIso,
                ':cli' => $idCliente,
                ':num' => $numeroMesa,
            ]
        );

        return $this->fetchOne(
            'SELECT m.*, c.nombre AS cliente_nombre, c.correo AS cliente_correo
             FROM mesa m
             LEFT JOIN vw_clientes_publico c ON c.id_cliente = m.id_cliente_actual
             WHERE m.numero_mesa = :num',
            [':num' => $numeroMesa]
        ) ?? $mesa;
    }

    public function release(int $numeroMesa): array
    {
        $this->execute(
            "UPDATE mesa
                SET estado = 'DISPONIBLE',
                    ocupantes_actuales = 0,
                    hora_ocupacion = NULL,
                    id_cliente_actual = NULL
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

        return $this->execute(
            'UPDATE mesa SET estado = :estado WHERE numero_mesa = :num',
            [':estado' => $est, ':num' => $numeroMesa]
        );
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
