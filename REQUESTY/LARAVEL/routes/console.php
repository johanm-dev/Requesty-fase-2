<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;
use App\Models\ReservaMesa;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::call(static fn () => (new ReservaMesa())->cancelarNoAsistencias())
    ->everyMinute()
    ->name('reservas:no-asistencias')
    ->withoutOverlapping();
