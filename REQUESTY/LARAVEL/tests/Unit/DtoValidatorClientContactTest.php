<?php

namespace Tests\Unit;

use App\Exceptions\DomainValidationException;
use App\Services\DtoValidator;
use PHPUnit\Framework\TestCase;

class DtoValidatorClientContactTest extends TestCase
{
    public function test_client_name_is_required(): void
    {
        $this->expectException(DomainValidationException::class);
        DtoValidator::validateClientContact([
            'correo' => 'cliente@example.com',
        ], 'nombre', 'correo', 'telefono');
    }

    public function test_at_least_one_contact_is_required(): void
    {
        $this->expectException(DomainValidationException::class);
        DtoValidator::validateClientContact([
            'nombre' => 'Ana Pérez',
        ], 'nombre', 'correo', 'telefono');
    }

    public function test_phone_email_or_both_are_accepted(): void
    {
        $porTelefono = DtoValidator::validateClientContact([
            'nombre' => 'Ana Pérez',
            'telefono' => '+57 300 123 4567',
        ], 'nombre', 'correo', 'telefono');
        $this->assertSame('+573001234567', $porTelefono['telefono']);
        $this->assertNull($porTelefono['correo']);

        $porCorreo = DtoValidator::validateClientContact([
            'nombre' => 'Ana Pérez',
            'correo' => 'ANA@example.com',
        ], 'nombre', 'correo', 'telefono');
        $this->assertSame('ana@example.com', $porCorreo['correo']);
        $this->assertNull($porCorreo['telefono']);

        $ambos = DtoValidator::validateClientContact([
            'nombre' => 'Ana Pérez',
            'correo' => 'ana@example.com',
            'telefono' => '3001234567',
        ], 'nombre', 'correo', 'telefono');
        $this->assertSame('ana@example.com', $ambos['correo']);
        $this->assertSame('3001234567', $ambos['telefono']);
    }
}
