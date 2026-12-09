<?php

namespace App\Models;

class Cliente extends BasePgModel
{
    public function getAll(int $limit = 100, int $offset = 0): array
    {
        $limit = max(1, min($limit, 200));
        $offset = max(0, $offset);
        $sql = 'SELECT id_cliente, tipo_documento, documento_hash, nombre, telefono, correo, fecha_registro, activo
                FROM vw_clientes_publico
                ORDER BY id_cliente DESC
                LIMIT :limit OFFSET :offset';

        return $this->fetchAll($sql, [':limit' => $limit, ':offset' => $offset]);
    }

    public function findById(int $id): ?array
    {
        $sql = 'SELECT id_cliente, tipo_documento, documento_hash, nombre, telefono, correo, fecha_registro, activo
                FROM vw_clientes_publico
                WHERE id_cliente = :id
                LIMIT 1';

        return $this->fetchOne($sql, [':id' => $id]);
    }

    public function findByDocument(string $documento): ?array
    {
        $sql = 'SELECT id_cliente, tipo_documento, documento, nombre, telefono, correo, activo
                FROM fn_buscar_cliente_por_documento(:doc)
                LIMIT 1';

        return $this->fetchOne($sql, [':doc' => $documento]);
    }

    public function findByEmail(string $correo): ?array
    {
        $sql = 'SELECT id_cliente, tipo_documento, documento_hash, nombre, telefono, correo, fecha_registro, activo
                FROM vw_clientes_publico
                WHERE lower(correo) = lower(trim(:correo))
                LIMIT 1';

        return $this->fetchOne($sql, [':correo' => $correo]);
    }

    public function findByPhone(string $telefono): ?array
    {
        $telNorm = preg_replace('/[\s\-().]+/', '', trim($telefono)) ?? '';
        if ($telNorm === '') {
            return null;
        }
        $sql = "SELECT id_cliente, tipo_documento, documento_hash, nombre, telefono, correo, fecha_registro, activo
                FROM vw_clientes_publico
                WHERE regexp_replace(COALESCE(telefono, ''), '[\s\-().]+', '', 'g') = :tel
                ORDER BY id_cliente DESC
                LIMIT 1";

        return $this->fetchOne($sql, [':tel' => $telNorm]);
    }

    public function findOrCreateByContact(string $nombre, ?string $correo = null, ?string $telefono = null): array
    {
        $nombreNorm = trim($nombre);
        $correoNorm = ($correo !== null && trim($correo) !== '') ? strtolower(trim($correo)) : null;
        $telNorm = ($telefono !== null && trim($telefono) !== '')
            ? (preg_replace('/[\s\-().]+/', '', trim($telefono)) ?: null)
            : null;

        if ($correoNorm === null && $telNorm === null) {
            throw new \App\Exceptions\DomainValidationException('El cliente requiere al menos correo electrónico o teléfono.');
        }

        $existente = null;
        if ($correoNorm !== null) {
            $existente = $this->findByEmail($correoNorm);
        }
        if (!$existente && $telNorm !== null) {
            $porTel = $this->findByPhone($telNorm);
            if ($porTel) {
                $correoExistente = !empty($porTel['correo']) ? strtolower(trim((string) $porTel['correo'])) : null;
                if ($correoNorm === null || $correoExistente === null || $correoExistente === $correoNorm) {
                    $existente = $porTel;
                }
            }
        }

        if ($existente) {
            $idCli = (int) $existente['id_cliente'];
            $nuevoNombre = ($nombreNorm !== '') ? $nombreNorm : (string) $existente['nombre'];
            $nuevoTel = $telNorm ?? ($existente['telefono'] ?? null);
            $nuevoCorreo = $existente['correo'] ?? null;

            if ($correoNorm !== null && strtolower((string) ($existente['correo'] ?? '')) !== $correoNorm) {
                $otroConCorreo = $this->findByEmail($correoNorm);
                if (!$otroConCorreo || (int) $otroConCorreo['id_cliente'] === $idCli) {
                    $nuevoCorreo = $correoNorm;
                }
            }

            if (
                $nuevoNombre !== (string) ($existente['nombre'] ?? '')
                || $nuevoTel !== ($existente['telefono'] ?? null)
                || $nuevoCorreo !== ($existente['correo'] ?? null)
            ) {
                $this->execute(
                    'UPDATE cliente SET nombre = :n, telefono = :t, correo = :c WHERE id_cliente = :id',
                    [
                        ':n' => $nuevoNombre,
                        ':t' => $nuevoTel,
                        ':c' => $nuevoCorreo,
                        ':id' => $idCli,
                    ]
                );
            }

            return $this->findById($idCli) ?? [
                'id_cliente' => $idCli,
                'nombre' => $nuevoNombre,
                'telefono' => $nuevoTel,
                'correo' => $nuevoCorreo,
            ];
        }

        $nombreFinal = $nombreNorm !== ''
            ? $nombreNorm
            : ($correoNorm !== null ? explode('@', $correoNorm)[0] : 'Cliente');

        $id = $this->create([
            'tipo_documento' => 'CC',
            'nombre' => $nombreFinal,
            'telefono' => $telNorm,
            'correo' => $correoNorm,
        ]);

        return $this->findById($id) ?? [
            'id_cliente' => $id,
            'nombre' => $nombreFinal,
            'telefono' => $telNorm,
            'correo' => $correoNorm,
        ];
    }

    public function findOrCreateByEmail(string $nombre, string $correo, ?string $telefono = null): array
    {
        return $this->findOrCreateByContact($nombre, $correo, $telefono);
    }

    public function create(array $data): int
    {
        $hasDoc = !empty($data['documento']);
        if ($hasDoc) {
            $sql = 'INSERT INTO cliente (
                        tipo_documento, documento_cifrado, documento_hash, nombre, telefono, correo
                    ) VALUES (
                        :tipo_doc, fn_cifrar_documento(:doc_enc), fn_hash_documento(:doc_hash),
                        :nombre, :telefono, :correo
                    )
                    RETURNING id_cliente';
            $params = [
                ':tipo_doc' => $data['tipo_documento'] ?? 'CC',
                ':doc_enc' => $data['documento'],
                ':doc_hash' => $data['documento'],
                ':nombre' => $data['nombre'],
                ':telefono' => $data['telefono'] ?? null,
                ':correo' => $data['correo'] ?? null,
            ];
        } else {
            $sql = 'INSERT INTO cliente (
                        tipo_documento, documento_cifrado, documento_hash, nombre, telefono, correo
                    ) VALUES (
                        :tipo_doc, NULL, NULL, :nombre, :telefono, :correo
                    )
                    RETURNING id_cliente';
            $params = [
                ':tipo_doc' => $data['tipo_documento'] ?? 'CC',
                ':nombre' => $data['nombre'],
                ':telefono' => $data['telefono'] ?? null,
                ':correo' => $data['correo'] ?? null,
            ];
        }

        $row = $this->fetchOne($sql, $params);

        return (int) ($row['id_cliente'] ?? 0);
    }
}
