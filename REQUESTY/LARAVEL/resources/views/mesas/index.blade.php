@include('layouts.header', ['extraCss' => ['css/mesas.css'], 'extraHeadScripts' => []])
<div class="container">
    @include('layouts.sidebar')

    <div class="main-content">
        @include('layouts.topbar')

        <main class="content mesas-page">
            <header class="page-header">
                <h1 class="page-title">Mesas</h1>
            </header>

            <section class="mesas-controls" aria-label="Resumen de ocupación">
                <div class="mesas-stats">
                    <article class="stat-card stat-card-disponibles">
                        <span class="stat-label">Disponibles</span>
                        <strong class="stat-value" id="mesasDisponibles">0</strong>
                    </article>
                    <article class="stat-card stat-card-ocupadas">
                        <span class="stat-label">Ocupadas</span>
                        <strong class="stat-value" id="mesasOcupadas">0</strong>
                    </article>
                    <article class="stat-card stat-card-inactivas">
                        <span class="stat-label">Inactivas</span>
                        <strong class="stat-value" id="mesasInactivas">0</strong>
                    </article>
                </div>

                <div class="mesas-toolbar-row">
                    <p class="mesas-ocupacion-nota" style="margin:0;">
                        <span>Ocupación de restaurante:</span>
                        <strong id="tasaOcupacion">0%</strong>
                    </p>

                    <div class="mesas-filters" role="group" aria-label="Filtrar mesas">
                        <button class="filter-btn active" type="button" data-filter="all" aria-pressed="true">Todas</button>
                        <button class="filter-btn" type="button" data-filter="libres" aria-pressed="false">Disponibles</button>
                        <button class="filter-btn" type="button" data-filter="ocupadas" aria-pressed="false">Ocupadas</button>
                        <button class="filter-btn" type="button" data-filter="inactivas" aria-pressed="false">Inactivas</button>
                    </div>
                </div>
            </section>

            <section class="mesas-plan" aria-labelledby="mesasPlanTitulo">
                <div class="mesas-plan-toolbar">
                    <div>
                        <h2 id="mesasPlanTitulo">Plano del restaurante</h2>
                        <p>La forma y los puestos de cada mesa se ajustan a su capacidad.</p>
                    </div>
                    <div class="mesas-plan-actions">
                        @if (!empty($puedeCrearMesas))
                            <button class="mesas-action-btn" type="button" id="btnConfigHorario">
                                <i class="fa-regular fa-clock" aria-hidden="true"></i>
                                <span id="lblBotonHorario">Horario</span>
                            </button>
                            <button class="mesas-action-btn" type="button" id="btnAgregarMesa">Agregar</button>
                        @endif
                        <button class="mesas-action-btn" type="button" id="btnModoCombinar" aria-pressed="false">Combinar</button>
                    </div>
                </div>
                <p class="mesas-selection-hint" id="mesasSelectionHint" aria-live="polite" hidden>
                    Selecciona dos o más mesas disponibles.
                </p>
                <div class="mesas-selection-confirmation" id="mesasSelectionConfirmation" aria-live="polite" hidden>
                    <p>¿Confirmas combinar estas mesas? <strong id="mesasSelectionSummary"></strong></p>
                    <div class="mesas-plan-actions">
                        <button class="mesas-action-btn mesas-action-primary" type="button" id="btnAceptarCombinacion">Confirmar</button>
                        <button class="mesas-action-btn mesas-action-secondary" type="button" id="btnRechazarCombinacion">Rechazar</button>
                    </div>
                </div>
                <div class="mesas-grid" id="mesasGrid" aria-label="Plano de mesas"></div>
            </section>
        </main>
    </div>
</div>

<div class="modal-overlay" id="modalOverlay" hidden></div>
<section class="modal" id="modalMesa" role="dialog" aria-modal="true" aria-labelledby="modalTitle" hidden>
    <div class="mesa-modal-content">
        <header class="modal-header">
            <div class="mesa-modal-heading">
                <span>Gestión de mesa</span>
                <h2 id="modalTitle">Mesa</h2>
            </div>
            <button class="modal-close" type="button" id="btnCerrarModalMesa" aria-label="Cerrar">&times;</button>
        </header>
        <div class="modal-body" id="modalMesaBody">
            <div class="info-item mesa-info-wide mesa-field-box" id="estadoSelectGroup">
                <label for="selectEstadoMesa" class="info-label">Estado</label>
                <select id="selectEstadoMesa">
                    <option value="ocupada" selected>Ocupada</option>
                    <option value="reservada">Reservada</option>
                    <option value="inactiva">Inactiva</option>
                </select>
            </div>
            <div class="info-item" id="estadoInfoGroup" hidden>
                <span class="info-label">Estado</span>
                <strong class="info-value" id="modalEstadoTexto">-</strong>
            </div>
            <div class="info-item" id="capacidadInfoGroup">
                <span class="info-label">Capacidad</span>
                <strong class="info-value" id="modalCapacidad">0 puestos</strong>
            </div>
            <div class="info-item" id="clientesInfoGroup">
                <span class="info-label">Clientes</span>
                <strong class="info-value" id="modalClientes">-</strong>
            </div>
            <div class="info-item" id="tiempoInfoGroup">
                <span class="info-label">Tiempo</span>
                <strong class="info-value" id="modalTiempo">-</strong>
            </div>
            <div class="info-item" id="pedidosInfoGroup">
                <span class="info-label">Pedidos</span>
                <strong class="info-value" id="modalPedidos">0</strong>
            </div>
            <div class="info-item mesa-info-wide mesa-inactive-reason" id="motivoInactivaInfoGroup" hidden>
                <span class="info-label">Motivo de inactividad</span>
                <strong class="info-value" id="modalMotivoInactiva">-</strong>
            </div>
            <div class="info-item mesa-info-wide" id="clienteAsignadoGroup" hidden>
                <span class="info-label">Cliente actual</span>
                <strong class="info-value" id="modalClienteAsignado">-</strong>
            </div>
            <div class="info-item mesa-info-wide mesa-reservas-box" id="apartadoReservasMesa" hidden>
                <div class="mesa-reservas-head">
                    <span class="info-label" id="etiquetaReservaActual">Reservas de la mesa</span>
                    <strong class="mesa-reserva-cuenta" id="cuentaRegresoReserva" hidden></strong>
                </div>
                <div class="mesa-reservas-lista" id="listaReservasMesa"></div>
            </div>
            <p class="mesa-reserva-aviso mesa-info-wide" id="avisoMesaReservada" hidden>
                Mesa reservada actualmente en ventana de espera.
            </p>
            <div class="info-item mesa-info-wide mesa-asignacion" id="reservaInputGroup" hidden>
                <div class="mesa-reserva-campos">
                    <div class="mesa-field-unit">
                        <label for="inputDiaReserva" class="info-label">Fecha</label>
                        <div class="mesa-date-field">
                            <input type="date" id="inputDiaReserva">
                            <button class="mesa-calendar-btn" type="button" id="btnAbrirCalendario" aria-label="Abrir calendario">
                                <i class="fa-solid fa-calendar-days" aria-hidden="true"></i>
                            </button>
                        </div>
                    </div>
                    <div class="mesa-field-unit">
                        <label for="selectHoraReserva" class="info-label">Hora</label>
                        <select id="selectHoraReserva"></select>
                    </div>
                    <div class="mesa-field-unit mesa-reserva-motivo-field">
                        <label for="inputMotivoReserva" class="info-label">Motivo de la reserva *</label>
                        <input type="text" id="inputMotivoReserva" maxlength="500" placeholder="Ej. Cumpleaños, reunión familiar, cena..." required>
                    </div>
                </div>
                <span class="form-error" id="errorReserva" role="alert" hidden></span>
            </div>
            <div class="info-item mesa-info-wide mesa-asignacion" id="asignarInputGroup">
                <div class="mesa-form-grid">
                    <div class="mesa-field-unit" id="editarCapacidadWrap" hidden>
                        <label for="inputCapacidadMesa" class="info-label" id="labelCapacidadMesa">Capacidad</label>
                        <input type="number" id="inputCapacidadMesa" min="1" max="12" value="4">
                    </div>
                    <div class="mesa-field-unit" id="clientesInputWrap">
                        <label for="inputClientes" class="info-label" id="labelInputClientes">Clientes *</label>
                        <div class="mesa-client-stepper">
                            <button class="mesa-stepper-btn" type="button" id="btnClientesMenos" aria-label="Disminuir clientes">
                                <i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
                            </button>
                            <input type="number" id="inputClientes" min="1" step="1" value="1" required>
                            <button class="mesa-stepper-btn" type="button" id="btnClientesMas" aria-label="Aumentar clientes">
                                <i class="fa-solid fa-chevron-up" aria-hidden="true"></i>
                            </button>
                        </div>
                    </div>
                    <div class="mesa-field-unit" id="nombreClienteWrap">
                        <label for="inputNombreCliente" class="info-label">Nombre *</label>
                        <input type="text" id="inputNombreCliente" maxlength="100" autocomplete="name" placeholder="Nombre del cliente" required>
                    </div>
                    <div class="mesa-field-unit">
                        <label for="inputTelefonoCliente" class="info-label">Teléfono</label>
                        <input type="tel" id="inputTelefonoCliente" inputmode="tel" maxlength="16" autocomplete="tel" placeholder="Ej. 3001234567">
                    </div>
                    <div class="mesa-field-unit">
                        <label for="inputCorreoCliente" class="info-label">Correo</label>
                        <input type="email" id="inputCorreoCliente" maxlength="150" autocomplete="email" placeholder="cliente@correo.com">
                    </div>
                </div>
                <span class="form-error" id="errorClientes" role="alert" hidden></span>
            </div>
            <div class="info-item mesa-info-wide mesa-asignacion" id="inactivaInputGroup" hidden>
                <div class="mesa-form-grid">
                    <div class="mesa-field-unit mesa-info-wide">
                        <label for="selectMotivoInactiva" class="info-label">Motivo de inactividad *</label>
                        <select id="selectMotivoInactiva">
                            <option value="Limpieza">Limpieza</option>
                            <option value="Dañada">Dañada</option>
                            <option value="Mantenimiento">Mantenimiento</option>
                            <option value="Desinfección">Desinfección</option>
                            <option value="Zona cerrada">Zona cerrada</option>
                            <option value="Falta de personal">Falta de personal</option>
                            <option value="Evento privado">Evento privado</option>
                            <option value="OTRO">Otro</option>
                        </select>
                    </div>
                    <div class="mesa-field-unit mesa-info-wide" id="otroMotivoInactivaWrap" hidden>
                        <label for="inputMotivoInactivaOtro" class="info-label">Especifica el motivo *</label>
                        <input type="text" id="inputMotivoInactivaOtro" maxlength="260" placeholder="Escribe el motivo de inactividad...">
                    </div>
                </div>
                <span class="form-error" id="errorInactiva" role="alert" hidden></span>
            </div>
            <span class="form-error mesa-info-wide" id="errorEstadoMesa" role="alert" hidden></span>
        </div>
        <footer class="modal-actions">
            <button class="btn-primary" type="button" id="btnAccion">Asignar mesa</button>
            <button class="btn-primary" type="button" id="btnEditarOcupada" hidden>Editar</button>
            <button class="btn-secondary" type="button" id="btnNuevaReservaAdicional" hidden>+ Nueva reserva</button>
            <button class="btn-secondary" type="button" id="btnCancelarEdicionOcupada" hidden>Cancelar</button>
            <button class="btn-primary" type="button" id="btnActivarInactiva" hidden>Habilitar mesa</button>
            <button class="btn-secondary" type="button" id="btnLiberarMesa" hidden>Liberar mesa</button>
            <button class="btn-secondary" type="button" id="btnCancelarModalMesa">Cerrar</button>
        </footer>
    </div>
</section>

@if (!empty($puedeCrearMesas))
    <div class="modal-overlay" id="modalNuevaMesaOverlay" hidden></div>
    <section class="modal modal-nueva-mesa" id="modalNuevaMesa" role="dialog" aria-modal="true" aria-labelledby="modalNuevaMesaTitulo" hidden>
        <form id="formNuevaMesa" novalidate>
            <header class="modal-header">
                <div class="mesa-modal-heading">
                    <span>Solo administrador</span>
                    <h2 id="modalNuevaMesaTitulo">Agregar mesa</h2>
                </div>
                <button class="modal-close" type="button" id="btnCerrarNuevaMesa" aria-label="Cerrar">&times;</button>
            </header>
            <div class="modal-body">
                <label for="capacidadNuevaMesa" class="info-label">Cantidad de puestos (1–12)</label>
                <input type="number" id="capacidadNuevaMesa" min="1" max="12" value="4" required>
                <span class="form-error" id="errorNuevaMesa" role="alert" hidden></span>
            </div>
            <footer class="modal-actions">
                <button class="btn-primary" type="submit" id="btnGuardarNuevaMesa">Guardar mesa</button>
                <button class="btn-secondary" type="button" id="btnCancelarNuevaMesa">Cancelar</button>
            </footer>
        </form>
    </section>

    <div class="modal-overlay" id="modalHorarioOverlay" hidden></div>
    <section class="modal modal-horario-restaurante" id="modalHorarioRestaurante" role="dialog" aria-modal="true" aria-labelledby="modalHorarioTitulo" hidden>
        <form id="formHorarioRestaurante" novalidate>
            <header class="modal-header">
                <div class="mesa-modal-heading">
                    <span>Solo administrador</span>
                    <h2 id="modalHorarioTitulo">Horario del restaurante</h2>
                </div>
                <button class="modal-close" type="button" id="btnCerrarModalHorario" aria-label="Cerrar">&times;</button>
            </header>
            <div class="modal-body modal-horario-body">
                <div class="mesa-field-unit">
                    <label for="inputHoraApertura" class="info-label">Apertura *</label>
                    <input type="time" id="inputHoraApertura" value="{{ $horarioRestaurante['apertura'] ?? '08:00' }}" required>
                </div>
                <div class="mesa-field-unit">
                    <label for="inputHoraCierre" class="info-label">Cierre *</label>
                    <input type="time" id="inputHoraCierre" value="{{ $horarioRestaurante['cierre'] ?? '18:00' }}" required>
                </div>
                <p class="mesa-horario-preview mesa-info-wide" id="previewHorarioReservas">
                    Turnos aproximados de reserva cada 30 min dentro del horario configurado.
                </p>
                <span class="form-error mesa-info-wide" id="errorHorarioRestaurante" role="alert" hidden></span>
            </div>
            <footer class="modal-actions">
                <button class="btn-primary" type="submit" id="btnGuardarHorario">Guardar horario</button>
                <button class="btn-secondary" type="button" id="btnCancelarModalHorario">Cancelar</button>
            </footer>
        </form>
    </section>
@endif

<ul class="toast-list" id="toastList" aria-label="Notificaciones" aria-live="polite"></ul>

<div id="mesasBootData" hidden
     data-mesas="{{ json_encode(array_values($mesas ?? []), JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT) }}"
     data-horario="{{ json_encode($horarioRestaurante ?? ['apertura' => '08:00', 'cierre' => '18:00', 'apertura_min' => 480, 'cierre_min' => 1080], JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT) }}"
     data-puede-crear="{{ !empty($puedeCrearMesas) ? '1' : '0' }}"></div>
<script src="{{ asset('js/auth.js') }}?v=14"></script>
<script src="{{ asset('js/mesas.js') }}?v=14"></script>
</body>
</html>
