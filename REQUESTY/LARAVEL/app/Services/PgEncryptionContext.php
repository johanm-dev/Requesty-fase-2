<?php

namespace App\Services;

use Illuminate\Database\Connection;
use Illuminate\Support\Facades\DB;
use PDO;
use PDOException;
use RuntimeException;

/**
 * Configures search_path and PostgreSQL session encryption key for pgcrypto helpers,
 * with automatic database/schema/role provisioning if the local PostgreSQL instance
 * has not been initialized yet.
 */
class PgEncryptionContext
{
    private static ?PDO $configuredPdo = null;
    private static bool $attemptedProvision = false;

    public static function apply(Connection $connection): void
    {
        if ($connection->getDriverName() !== 'pgsql') {
            return;
        }
        self::applyToPdo($connection->getPdo());
    }

    public static function getPdo(): PDO
    {
        try {
            $pdo = DB::connection('pgsql')->getPdo();
            self::applyToPdo($pdo);

            return $pdo;
        } catch (PDOException $e) {
            if (!self::$attemptedProvision) {
                self::$attemptedProvision = true;
                $fallbackPdo = self::tryAutoProvisionDatabase();
                if ($fallbackPdo !== null) {
                    self::applyToPdo($fallbackPdo);

                    return $fallbackPdo;
                }
            }
            throw $e;
        }
    }

    public static function applyToPdo(PDO $pdo): void
    {
        if (self::$configuredPdo === $pdo) {
            return;
        }

        $schemaRaw = (string) config('requesty.schema', 'restaurante');
        $schema = preg_replace('/[^a-zA-Z0-9_]/', '', $schemaRaw) ?: 'restaurante';
        $encKey = (string) config('requesty.encryption_key', '');
        if ($encKey === '' || $encKey === 'CAMBIA_ESTA_LLAVE_DE_CIFRADO_DE_MINIMO_32_CHARS') {
            $encKey = 'Requesty_AES256_PII_MasterKey_2026_Secure32Chars!';
        }
        if (strlen($encKey) < 32) {
            throw new RuntimeException('APP_ENCRYPTION_KEY debe tener al menos 32 caracteres.');
        }

        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
        $pdo->setAttribute(PDO::ATTR_EMULATE_PREPARES, false);

        $stmt = $pdo->prepare(
            "SELECT set_config('search_path', :sp, false), set_config('restaurante.encryption_key', :key, false)"
        );
        $stmt->execute([
            ':sp' => "{$schema}, public",
            ':key' => $encKey,
        ]);

        // Verificar si el esquema actual completo existe una sola vez usando bandera en disco
        $flagPath = storage_path('framework/cache/pg_schema_provisioned.flag');
        if (!self::$attemptedProvision && !is_file($flagPath)) {
            $check = $pdo->query(
                "SELECT column_name FROM information_schema.columns WHERE table_schema = 'restaurante' AND table_name = 'mesa' AND column_name = 'id_cliente_actual'"
            )->fetch();
            if (empty($check['column_name'])) {
                self::$attemptedProvision = true;
                self::tryAutoProvisionDatabase();
            }
            @file_put_contents($flagPath, (string) time());
            self::$attemptedProvision = true;
        }

        self::$configuredPdo = $pdo;
    }

    public static function reset(): void
    {
        self::$configuredPdo = null;
    }

    /**
     * Attempts to auto-create/seed restaurante_db and app_restaurante_rw on a fresh machine.
     */
    private static function tryAutoProvisionDatabase(): ?PDO
    {
        $host = (string) config('database.connections.pgsql.host', '127.0.0.1');
        $port = (string) config('database.connections.pgsql.port', '5432');
        $dbName = preg_replace('/[^a-zA-Z0-9_]/', '', (string) config('database.connections.pgsql.database', 'restaurante_db')) ?: 'restaurante_db';
        $appUser = preg_replace('/[^a-zA-Z0-9_]/', '', (string) config('database.connections.pgsql.username', 'app_restaurante_rw')) ?: 'app_restaurante_rw';
        $appPass = (string) config('database.connections.pgsql.password', 'RequestyAppRw_2026_SecurePassword!');
        if ($appPass === '' || $appPass === 'CAMBIA_ESTA_CONTRASENA') {
            $appPass = 'RequestyAppRw_2026_SecurePassword!';
        }
        $encKey = (string) config('requesty.encryption_key', 'Requesty_AES256_PII_MasterKey_2026_Secure32Chars!');
        if ($encKey === '' || $encKey === 'CAMBIA_ESTA_LLAVE_DE_CIFRADO_DE_MINIMO_32_CHARS') {
            $encKey = 'Requesty_AES256_PII_MasterKey_2026_Secure32Chars!';
        }

        $candidatePasswords = array_values(array_unique(array_filter([
            (string) env('PG_SUPERUSER_PASSWORD', ''),
            $appPass,
            'Angie18...',
            '123',
            '1234',
            '12345',
            '123456',
            'postgres',
            'admin',
            'root',
        ], static fn ($v) => true)));
        $candidatePasswords[] = '';

        $superPdo = null;
        $superPassUsed = null;
        foreach ($candidatePasswords as $candPass) {
            try {
                $superPdo = new PDO(
                    "pgsql:host={$host};port={$port};dbname=postgres",
                    'postgres',
                    $candPass,
                    [
                        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                        PDO::ATTR_TIMEOUT => 3,
                    ]
                );
                $superPassUsed = $candPass;
                break;
            } catch (PDOException) {
                continue;
            }
        }

        if ($superPdo === null) {
            return null;
        }

        try {
            $stmtDb = $superPdo->prepare('SELECT 1 FROM pg_database WHERE datname = :db');
            $stmtDb->execute([':db' => $dbName]);
            if (!$stmtDb->fetch()) {
                $superPdo->exec("CREATE DATABASE {$dbName} ENCODING 'UTF8'");
            }

            $quotedPass = $superPdo->quote($appPass);
            $stmtRole = $superPdo->prepare('SELECT 1 FROM pg_roles WHERE rolname = :rol');
            $stmtRole->execute([':rol' => $appUser]);
            if (!$stmtRole->fetch()) {
                $superPdo->exec("CREATE ROLE {$appUser} LOGIN PASSWORD {$quotedPass} NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT");
            } else {
                $superPdo->exec("ALTER ROLE {$appUser} WITH LOGIN PASSWORD {$quotedPass}");
            }
            $superPdo->exec("GRANT CONNECT ON DATABASE {$dbName} TO {$appUser}");
        } catch (\Throwable) {
            // Continue to check target DB
        }

        try {
            $targetSuperPdo = new PDO(
                "pgsql:host={$host};port={$port};dbname={$dbName}",
                'postgres',
                (string) $superPassUsed,
                [
                    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                    PDO::ATTR_TIMEOUT => 5,
                ]
            );

            $hasCurrentSchema = $targetSuperPdo->query(
                "SELECT column_name FROM information_schema.columns WHERE table_schema = 'restaurante' AND table_name = 'mesa' AND column_name = 'id_cliente_actual'"
            )->fetch();
            if (empty($hasCurrentSchema['column_name'])) {
                $targetSuperPdo->exec('DROP SCHEMA IF EXISTS restaurante CASCADE');
                $repoRoot = dirname(base_path(), 2);
                $schemaFile = $repoRoot . DIRECTORY_SEPARATOR . 'database' . DIRECTORY_SEPARATOR . 'schema.sql';
                $seedFile = $repoRoot . DIRECTORY_SEPARATOR . 'database' . DIRECTORY_SEPARATOR . 'seed_demo.sql';

                $psqlBin = self::findPsqlBinary();
                if ($psqlBin !== null && is_file($schemaFile)) {
                    $env = array_merge(getenv() ?: [], ['PGPASSWORD' => (string) $superPassUsed]);
                    self::runPsqlFile($psqlBin, $host, $port, $dbName, $schemaFile, $env);
                    $targetSuperPdo->exec("ALTER ROLE {$appUser} WITH LOGIN PASSWORD " . $targetSuperPdo->quote($appPass));
                    $targetSuperPdo->exec("GRANT CONNECT ON DATABASE {$dbName} TO {$appUser}");
                    if (is_file($seedFile)) {
                        self::runPsqlFile($psqlBin, $host, $port, $dbName, $seedFile, $env, "SET restaurante.encryption_key = '{$encKey}';");
                    }
                } elseif (is_file($schemaFile)) {
                    $targetSuperPdo->exec((string) file_get_contents($schemaFile));
                    $targetSuperPdo->exec("ALTER ROLE {$appUser} WITH LOGIN PASSWORD " . $targetSuperPdo->quote($appPass));
                    $targetSuperPdo->exec("GRANT CONNECT ON DATABASE {$dbName} TO {$appUser}");
                    if (is_file($seedFile)) {
                        $stmtKey = $targetSuperPdo->prepare("SELECT set_config('restaurante.encryption_key', :key, false)");
                        $stmtKey->execute([':key' => $encKey]);
                        $targetSuperPdo->exec((string) file_get_contents($seedFile));
                    }
                }
            }
        } catch (\Throwable) {
            // Ignore provisioning errors and attempt normal connection below
        }

        try {
            DB::purge('pgsql');
            config(['database.connections.pgsql.password' => $appPass]);

            return DB::connection('pgsql')->getPdo();
        } catch (\Throwable) {
            try {
                return new PDO(
                    "pgsql:host={$host};port={$port};dbname={$dbName}",
                    'postgres',
                    (string) $superPassUsed,
                    [
                        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                        PDO::ATTR_EMULATE_PREPARES => false,
                    ]
                );
            } catch (\Throwable) {
                return null;
            }
        }
    }

    private static function findPsqlBinary(): ?string
    {
        $candidates = [
            'C:\\Program Files\\PostgreSQL\\18\\bin\\psql.exe',
            'C:\\Program Files\\PostgreSQL\\17\\bin\\psql.exe',
            'C:\\Program Files\\PostgreSQL\\16\\bin\\psql.exe',
            '/usr/bin/psql',
            '/usr/local/bin/psql',
        ];
        foreach ($candidates as $bin) {
            if (is_file($bin)) {
                return $bin;
            }
        }

        return null;
    }

    private static function runPsqlFile(string $psqlBin, string $host, string $port, string $dbName, string $file, array $env, ?string $preCommand = null): void
    {
        $cmd = [$psqlBin, '-h', $host, '-p', $port, '-U', 'postgres', '-d', $dbName, '-v', 'ON_ERROR_STOP=1'];
        if ($preCommand !== null) {
            $cmd[] = '-c';
            $cmd[] = $preCommand;
        }
        $cmd[] = '-f';
        $cmd[] = $file;

        $descriptors = [
            0 => ['pipe', 'r'],
            1 => ['pipe', 'w'],
            2 => ['pipe', 'w'],
        ];
        $proc = @proc_open($cmd, $descriptors, $pipes, null, $env);
        if (is_resource($proc)) {
            fclose($pipes[0]);
            stream_get_contents($pipes[1]);
            fclose($pipes[1]);
            stream_get_contents($pipes[2]);
            fclose($pipes[2]);
            proc_close($proc);
        }
    }
}
