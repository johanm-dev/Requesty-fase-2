<?php

namespace App\Services;

use App\Exceptions\DomainValidationException;
use Throwable;

class HorarioRestauranteService
{
    public const DEFAULT_APERTURA = '08:00';
    public const DEFAULT_CIERRE = '18:00';

    /**
     * @return array{apertura: string, cierre: string, apertura_aprox: string, cierre_aprox: string, apertura_min: int, cierre_min: int}
     */
    public static function obtener(): array
    {
        $apertura = self::DEFAULT_APERTURA;
        $cierre = self::DEFAULT_CIERRE;

        try {
            $pdo = PgEncryptionContext::getPdo();
            $stmt = $pdo->query(
                "SELECT clave, valor FROM configuracion_restaurante WHERE clave IN ('hora_apertura', 'hora_cierre')"
            );
            $rows = $stmt ? $stmt->fetchAll() : [];
            foreach ($rows as $row) {
                if (($row['clave'] ?? '') === 'hora_apertura' && self::esHoraValida((string) $row['valor'])) {
                    $apertura = (string) $row['valor'];
                }
                if (($row['clave'] ?? '') === 'hora_cierre' && self::esHoraValida((string) $row['valor'])) {
                    $cierre = (string) $row['valor'];
                }
            }
        } catch (Throwable) {
            $file = storage_path('app/horario_restaurante.json');
            if (is_file($file)) {
                $decoded = json_decode((string) @file_get_contents($file), true);
                if (is_array($decoded)) {
                    if (!empty($decoded['apertura']) && self::esHoraValida((string) $decoded['apertura'])) {
                        $apertura = (string) $decoded['apertura'];
                    }
                    if (!empty($decoded['cierre']) && self::esHoraValida((string) $decoded['cierre'])) {
                        $cierre = (string) $decoded['cierre'];
                    }
                }
            }
        }

        return self::construirPayload($apertura, $cierre);
    }

    /**
     * @return array{apertura: string, cierre: string, apertura_aprox: string, cierre_aprox: string, apertura_min: int, cierre_min: int}
     */
    public static function guardar(string $aperturaRaw, string $cierreRaw, ?int $idUsuario = null): array
    {
        $apertura = trim($aperturaRaw);
        $cierre = trim($cierreRaw);

        if (!self::esHoraValida($apertura) || !self::esHoraValida($cierre)) {
            throw new DomainValidationException('Formato de hora inválido. Usa HH:MM (24h).');
        }

        $minApertura = self::aMinutos($apertura);
        $minCierre = self::aMinutos($cierre);

        if ($minCierre - $minApertura < 60) {
            throw new DomainValidationException('La hora de cierre debe ser al menos 1 hora posterior a la hora de apertura.');
        }

        $aproxInicio = (int) (ceil($minApertura / 30) * 30);
        $aproxFin = (int) (floor($minCierre / 30) * 30);
        if ($aproxInicio > $aproxFin) {
            throw new DomainValidationException('El rango horario es demasiado corto para generar turnos de reserva.');
        }

        $guardadoEnBd = false;
        try {
            $pdo = PgEncryptionContext::getPdo();
            $sql = 'INSERT INTO configuracion_restaurante (clave, valor, actualizado_por, actualizado_en)
                    VALUES (:clave, :valor, :usuario, NOW())
                    ON CONFLICT (clave)
                    DO UPDATE SET valor = EXCLUDED.valor, actualizado_por = EXCLUDED.actualizado_por, actualizado_en = NOW()';
            $stmt = $pdo->prepare($sql);
            $stmt->execute([':clave' => 'hora_apertura', ':valor' => $apertura, ':usuario' => $idUsuario]);
            $stmt->execute([':clave' => 'hora_cierre', ':valor' => $cierre, ':usuario' => $idUsuario]);
            $guardadoEnBd = true;
        } catch (Throwable) {
            $guardadoEnBd = false;
        }

        $file = storage_path('app/horario_restaurante.json');
        @file_put_contents($file, json_encode(['apertura' => $apertura, 'cierre' => $cierre], JSON_PRETTY_PRINT));

        return self::construirPayload($apertura, $cierre);
    }

    public static function esHoraValida(string $hora): bool
    {
        if (preg_match('/^(\d{2}):(\d{2})$/', trim($hora), $m) !== 1) {
            return false;
        }
        $h = (int) $m[1];
        $min = (int) $m[2];

        return $h >= 0 && $h <= 23 && $min >= 0 && $min <= 59;
    }

    public static function aMinutos(string $hora): int
    {
        [$h, $m] = array_map('intval', explode(':', trim($hora)));

        return ($h * 60) + $m;
    }

    public static function formatearMinutos(int $minutos): string
    {
        $minutos = max(0, min(23 * 60 + 59, $minutos));
        $h = intdiv($minutos, 60);
        $m = $minutos % 60;

        return sprintf('%02d:%02d', $h, $m);
    }

    public static function formatear12h(int $minutos): string
    {
        $h24 = intdiv($minutos, 60);
        $m = $minutos % 60;
        $h12 = $h24 % 12 ?: 12;
        $ampm = $h24 < 12 ? 'AM' : 'PM';

        return sprintf('%02d:%02d %s', $h12, $m, $ampm);
    }

    /**
     * @return array{apertura: string, cierre: string, apertura_aprox: string, cierre_aprox: string, apertura_min: int, cierre_min: int}
     */
    private static function construirPayload(string $apertura, string $cierre): array
    {
        $minAp = self::aMinutos($apertura);
        $minCi = self::aMinutos($cierre);
        if ($minCi <= $minAp) {
            $minAp = 8 * 60;
            $minCi = 18 * 60;
            $apertura = self::DEFAULT_APERTURA;
            $cierre = self::DEFAULT_CIERRE;
        }

        // Aproximar el rango de reservas a bloques de 30 minutos dentro del horario de atención
        $aproxAp = (int) (ceil($minAp / 30) * 30);
        $aproxCi = (int) (floor($minCi / 30) * 30);
        if ($aproxAp > $aproxCi) {
            $aproxAp = $minAp;
            $aproxCi = $minCi;
        }

        return [
            'apertura' => $apertura,
            'cierre' => $cierre,
            'apertura_aprox' => self::formatearMinutos($aproxAp),
            'cierre_aprox' => self::formatearMinutos($aproxCi),
            'apertura_min' => $aproxAp,
            'cierre_min' => $aproxCi,
        ];
    }
}
