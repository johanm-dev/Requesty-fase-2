<?php

namespace App\Services;

use App\Exceptions\DomainValidationException;
use Illuminate\Http\Request;

class DtoValidator
{
    public static function parseJsonInput(Request $request, array $allowedFields): array
    {
        $raw = $request->getContent();
        $data = null;

        if ($raw !== '' && trim($raw) !== '') {
            if (strlen($raw) > 1048576) {
                throw new DomainValidationException('El payload JSON excede el limite maximo permitido (1 MB).', 413);
            }
            $decoded = json_decode($raw, true);
            if (!is_array($decoded) || json_last_error() !== JSON_ERROR_NONE) {
                throw new DomainValidationException('Payload JSON malformado.', 400);
            }
            $data = $decoded;
        } elseif (!empty($request->request->all())) {
            $data = $request->request->all();
        } else {
            throw new DomainValidationException('El cuerpo de la solicitud no puede estar vacio.', 400);
        }

        $unknown = array_diff(array_keys($data), $allowedFields);
        if (!empty($unknown)) {
            throw new DomainValidationException('Campos no permitidos en la solicitud (Mass Assignment bloqueado).', 422);
        }

        return $data;
    }

    public static function requireString(array $data, string $field, int $minLen = 1, int $maxLen = 255): string
    {
        if (!isset($data[$field]) || !is_string($data[$field])) {
            throw new DomainValidationException("Campo obligatorio invalido: {$field}.");
        }
        $val = trim($data[$field]);
        $len = mb_strlen($val, 'UTF-8');
        if ($len < $minLen || $len > $maxLen) {
            throw new DomainValidationException("Longitud invalida para {$field}.");
        }

        return $val;
    }

    public static function optionalString(array $data, string $field, int $maxLen = 1000): ?string
    {
        if (!array_key_exists($field, $data) || $data[$field] === null) {
            return null;
        }
        if (!is_string($data[$field])) {
            throw new DomainValidationException("Tipo invalido para {$field}.");
        }
        $val = trim($data[$field]);
        if (mb_strlen($val, 'UTF-8') > $maxLen) {
            throw new DomainValidationException("Longitud excedida para {$field}.");
        }

        return $val === '' ? null : $val;
    }

    public static function requireEmail(array $data, string $field = 'correo'): string
    {
        $email = strtolower(self::requireString($data, $field, 5, 150));
        if (filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            throw new DomainValidationException('Formato de correo invalido.');
        }

        return $email;
    }

    public static function optionalEmail(array $data, string $field = 'correo'): ?string
    {
        $raw = self::optionalString($data, $field, 150);
        if ($raw === null) {
            return null;
        }
        $email = strtolower($raw);
        if (filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            throw new DomainValidationException('Formato de correo electrónico inválido.');
        }

        return $email;
    }

    public static function optionalPhone(array $data, string $field = 'telefono'): ?string
    {
        $raw = self::optionalString($data, $field, 25);
        if ($raw === null) {
            return null;
        }
        $clean = preg_replace('/[\s\-().]+/', '', $raw) ?? '';
        if (preg_match('/^\+?\d{7,15}$/', $clean) !== 1) {
            throw new DomainValidationException('El teléfono debe contener entre 7 y 15 dígitos numéricos.');
        }

        return $clean;
    }

    /**
     * Valida la regla general del sistema para clientes:
     * Nombre obligatorio + al menos Correo o Teléfono obligatorio (o ambos).
     *
     * @return array{nombre: string, correo: ?string, telefono: ?string}
     */
    public static function validateClientContact(
        array $data,
        string $nameField = 'cliente_nombre',
        string $emailField = 'cliente_correo',
        string $phoneField = 'cliente_telefono'
    ): array {
        $nombre = self::optionalString($data, $nameField, 100);
        if ($nombre === null || mb_strlen($nombre, 'UTF-8') < 2) {
            throw new DomainValidationException('El nombre del cliente es obligatorio (mínimo 2 caracteres).');
        }
        if (preg_match("/^[\p{L}\s'.-]+$/u", $nombre) !== 1) {
            throw new DomainValidationException('El nombre del cliente solo debe contener letras y espacios.');
        }

        $correo = self::optionalEmail($data, $emailField);
        $telefono = self::optionalPhone($data, $phoneField);

        if ($correo === null && $telefono === null) {
            throw new DomainValidationException('Debes ingresar al menos el correo o el teléfono del cliente (o ambos).');
        }

        return [
            'nombre' => $nombre,
            'correo' => $correo,
            'telefono' => $telefono,
        ];
    }

    public static function requireInt(array $data, string $field, int $min = 1, int $max = PHP_INT_MAX): int
    {
        if (!isset($data[$field]) || filter_var($data[$field], FILTER_VALIDATE_INT) === false) {
            throw new DomainValidationException("Entero obligatorio invalido: {$field}.");
        }
        $val = (int) $data[$field];
        if ($val < $min || $val > $max) {
            throw new DomainValidationException("Valor fuera de rango para {$field}.");
        }

        return $val;
    }

    public static function optionalInt(array $data, string $field, int $min = 1, int $max = PHP_INT_MAX): ?int
    {
        if (!array_key_exists($field, $data) || $data[$field] === null || $data[$field] === '') {
            return null;
        }

        return self::requireInt($data, $field, $min, $max);
    }

    public static function requirePositiveAmount(array $data, string $field, bool $allowZero = false): float
    {
        if (!isset($data[$field]) || !is_numeric($data[$field])) {
            throw new DomainValidationException("Monto numerico invalido: {$field}.");
        }
        $val = round((float) $data[$field], 2);
        if (($allowZero && $val < 0) || (!$allowZero && $val <= 0)) {
            throw new DomainValidationException("El monto de {$field} esta fuera del rango permitido.");
        }

        return $val;
    }

    public static function requireEnum(array $data, string $field, array $allowedValues): string
    {
        $val = strtoupper(self::requireString($data, $field, 1, 50));
        if (!in_array($val, $allowedValues, true)) {
            throw new DomainValidationException("Valor no permitido para {$field}.");
        }

        return $val;
    }

    public static function validatePasswordStrength(string $password): ?string
    {
        $len = mb_strlen($password, 'UTF-8');
        if ($len < 8 || $len > 128) {
            return 'La contrasena debe tener entre 8 y 128 caracteres.';
        }
        if (
            !preg_match('/[A-Z]/', $password)
            || !preg_match('/[a-z]/', $password)
            || !preg_match('/[0-9]/', $password)
            || !preg_match('/[^A-Za-z0-9]/', $password)
        ) {
            return 'La contrasena debe incluir mayuscula, minuscula, numero y caracter especial.';
        }

        return null;
    }

    public static function requireStrongPassword(array $data, string $field = 'contrasena'): string
    {
        if (!isset($data[$field]) || !is_string($data[$field])) {
            throw new DomainValidationException("Campo obligatorio invalido: {$field}.");
        }
        $pass = $data[$field];
        $err = self::validatePasswordStrength($pass);
        if ($err !== null) {
            throw new DomainValidationException($err);
        }

        return $pass;
    }

    /**
     * @return array{0:int, 1:int}
     */
    public static function extractPagination(Request $request, int $defaultLimit = 100, int $maxLimit = 200): array
    {
        $limit = $defaultLimit;
        $rawLimit = $request->query('limit');
        if ($rawLimit !== null && $rawLimit !== '') {
            $val = filter_var($rawLimit, FILTER_VALIDATE_INT);
            if ($val === false || (int) $val < 1) {
                throw new DomainValidationException('Parametro limit invalido.', 400);
            }
            $limit = min((int) $val, $maxLimit);
        }

        $offset = 0;
        $rawOffset = $request->query('offset');
        if ($rawOffset !== null && $rawOffset !== '') {
            $val = filter_var($rawOffset, FILTER_VALIDATE_INT);
            if ($val === false || (int) $val < 0) {
                throw new DomainValidationException('Parametro offset invalido.', 400);
            }
            $offset = (int) $val;
        }

        return [$limit, $offset];
    }

    public static function requireDate(array $data, string $field): string
    {
        $val = self::requireString($data, $field, 10, 10);
        if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $val, $m) || !checkdate((int) $m[2], (int) $m[3], (int) $m[1])) {
            throw new DomainValidationException("Formato de fecha invalido para {$field} (YYYY-MM-DD).");
        }

        return $val;
    }

    public static function validateSafeImageUrl(?string $url): ?string
    {
        if ($url === null) {
            return null;
        }
        $trimmed = trim($url);
        if ($trimmed === '') {
            return null;
        }
        if (preg_match('/[\x00-\x1F\x7F<>"\']/', $trimmed) === 1 || preg_match('/^(javascript|data|vbscript):/i', $trimmed) === 1) {
            throw new DomainValidationException('URL de imagen no permitida.');
        }
        if (str_starts_with($trimmed, 'https://')) {
            if (filter_var($trimmed, FILTER_VALIDATE_URL) === false) {
                throw new DomainValidationException('URL HTTPS de imagen invalida.');
            }

            return $trimmed;
        }
        if (preg_match('#^/?(img|assets|storage)/[a-zA-Z0-9/_\-.]+$#', $trimmed) === 1 && !str_contains($trimmed, '..')) {
            return $trimmed;
        }

        throw new DomainValidationException('Ruta de imagen no permitida; use ruta interna (/img/...) o HTTPS valido.');
    }
}
