@include('layouts.header', ['extraCss' => ['css/caja.css'], 'extraHeadScripts' => []])
<div class="container">
    @include('layouts.sidebar')

    <div class="main-content">
        @include('layouts.topbar')

        <main class="content caja-page">
            <header class="caja-page-header">
                <div class="caja-page-heading">
                    <div>
                        <h1 class="page-title caja-page-title" id="caja-page-title">Caja y Facturación</h1>
                        <p class="caja-page-subtitle" id="caja-page-subtitle">Selecciona una mesa, revisa el pedido y registra el cobro de forma clara y ordenada.</p>
                    </div>
                </div>

                <nav class="caja-tabs" id="caja-tabs-nav" role="tablist" aria-label="Secciones de caja y facturación">
                    <button type="button" class="caja-tab active" data-tab="ventas" role="tab" aria-selected="true" aria-controls="ventas">
                        <i class="fa-solid fa-cart-shopping" aria-hidden="true"></i>
                        <span>Ventas y cobro</span>
                    </button>
                    <button type="button" class="caja-tab" data-tab="facturas" role="tab" aria-selected="false" aria-controls="facturas">
                        <i class="fa-solid fa-file-invoice" aria-hidden="true"></i>
                        <span>Historial y facturas</span>
                    </button>
                    <button type="button" class="caja-tab" data-tab="cierre" role="tab" aria-selected="false" aria-controls="cierre">
                        <i class="fa-solid fa-cash-register" aria-hidden="true"></i>
                        <span>Turno y cierre de caja</span>
                    </button>
                </nav>
            </header>

            <section id="vista-caja-cliente" class="caja-cliente-view" hidden aria-labelledby="titulo-caja-cliente">
                <div class="caja-card">
                    <div class="caja-card-head">
                        <div>
                            <span class="caja-step">Pago presencial</span>
                            <h2 id="titulo-caja-cliente">Pedidos entregados pendientes de pago</h2>
                            <p>Acércate a caja y presenta el número del pedido para realizar el pago.</p>
                        </div>
                    </div>
                    <div id="pedidos-cliente-caja" class="caja-cliente-list" aria-live="polite"></div>
                    <a class="caja-btn caja-btn-secondary" href="{{ url('/menu') }}">Volver al menú</a>
                </div>
            </section>

            <!-- ========== SECCIÓN 1: VENTAS Y COBRO ========== -->
            <div id="ventas" class="caja-panel" role="tabpanel" aria-labelledby="caja-page-title">
                <div class="caja-stats">
                    <article class="caja-stat caja-stat-gold">
                        <span class="caja-stat-label">Mesas por cobrar</span>
                        <strong class="caja-stat-value" id="stat-mesas-pendientes">0</strong>
                    </article>
                    <article class="caja-stat caja-stat-red">
                        <span class="caja-stat-label">Pedidos pendientes</span>
                        <strong class="caja-stat-value" id="stat-pedidos-pendientes">0</strong>
                    </article>
                    <article class="caja-stat caja-stat-green">
                        <span class="caja-stat-label">Total por cobrar</span>
                        <strong class="caja-stat-value" id="stat-total-pendiente">$0</strong>
                    </article>
                </div>

                <section class="caja-card" aria-labelledby="titulo-seleccion-mesa">
                    <div class="caja-card-head">
                        <div>
                            <span class="caja-step">Paso 1</span>
                            <h2 id="titulo-seleccion-mesa">Selecciona la mesa</h2>
                            <p>Elige la mesa que tiene pedidos entregados pendientes de pago.</p>
                        </div>
                        <span class="caja-count-pill" id="mesas-count">0 mesas</span>
                    </div>
                    <div id="mesas-cobro-grid" class="caja-mesas-grid" aria-live="polite"></div>
                    <p id="mesas-cobro-empty" class="caja-empty-note" hidden>
                        No hay mesas con pedidos entregados pendientes de cobro en este momento.
                    </p>
                </section>

                <div id="venta-vacia" class="caja-empty-state">
                    <span class="caja-empty-icon"><i class="fa-solid fa-hand-pointer" aria-hidden="true"></i></span>
                    <h3>Selecciona una mesa para comenzar</h3>
                    <p>Al elegir una mesa se cargarán automáticamente los platillos, los precios y el resumen del pedido.</p>
                </div>

                <div id="venta-detalle" class="caja-ventas-grid" hidden>
                    <section class="caja-card caja-pedido-card" aria-labelledby="titulo-pedido-mesa">
                        <div class="caja-card-head">
                            <div>
                                <span class="caja-step">Paso 2</span>
                                <h2 id="titulo-pedido-mesa">Cliente y pedido de la mesa</h2>
                                <p>Los datos del cliente se completan automáticamente si ya fueron registrados.</p>
                            </div>
                        </div>

                        <div class="caja-form-grid caja-client-grid">
                            <div class="caja-field">
                                <label for="client-name">Nombre *</label>
                                <input type="text" id="client-name" maxlength="100" autocomplete="name" placeholder="Nombre del cliente" required>
                            </div>
                            <div class="caja-field">
                                <label for="client-phone">Teléfono</label>
                                <input type="tel" id="client-phone" inputmode="tel" maxlength="16" autocomplete="tel" placeholder="Ej. 3001234567">
                            </div>
                            <div class="caja-field">
                                <label for="client-email">Correo</label>
                                <input type="email" id="client-email" maxlength="150" autocomplete="email" placeholder="cliente@correo.com">
                            </div>
                        </div>
                        <p class="caja-hint" id="cliente-auto-hint" hidden>
                            <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
                            Datos cargados automáticamente. Puedes ajustarlos si hace falta.
                        </p>

                        <div class="caja-field caja-field-order">
                            <label for="order-select">Pedido de la mesa</label>
                            <select id="order-select" disabled>
                                <option value="">Selecciona primero una mesa</option>
                            </select>
                        </div>

                        <div id="pedido-resumen" class="caja-receipt">
                            <p class="caja-empty-note">Selecciona una mesa para ver los platillos del pedido.</p>
                        </div>
                    </section>

                    <section class="caja-card caja-totales-card" aria-labelledby="titulo-totales">
                        <div class="caja-card-head">
                            <div>
                                <span class="caja-step">Paso 3</span>
                                <h2 id="titulo-totales">Totales y pago</h2>
                            </div>
                        </div>

                        <div class="caja-totales-list">
                            <div class="caja-total-line">
                                <span>Subtotal</span>
                                <strong id="txt-subtotal">$0</strong>
                            </div>
                            <div class="caja-total-line">
                                <span>Descuento aplicado</span>
                                <strong id="txt-descuento">$0</strong>
                            </div>
                            <div class="caja-total-line">
                                <span>Impuestos registrados</span>
                                <strong id="txt-iva">$0</strong>
                            </div>
                            <div class="caja-total-line">
                                <span>Propina</span>
                                <strong id="txt-propina">$0</strong>
                            </div>
                            <div class="caja-total-line caja-total-final">
                                <span>Total a pagar</span>
                                <strong id="txt-total">$0</strong>
                            </div>
                        </div>

                        <div id="mensaje-venta" class="caja-message" aria-live="polite"></div>

                        <div class="caja-field">
                            <label for="discount-select">Descuento autorizado (opcional)</label>
                            <div class="caja-inline">
                                <select id="discount-select">
                                    <option value="">Sin descuento</option>
                                </select>
                                <button type="button" id="btn-aplicar-descuento" class="caja-btn caja-btn-secondary">Aplicar</button>
                            </div>
                        </div>

                        <div class="caja-form-grid">
                            <div class="caja-field">
                                <label for="propina">Propina</label>
                                <input type="number" id="propina" value="0" min="0" step="1000" placeholder="0">
                            </div>
                            <div class="caja-field">
                                <label for="payment-method">Método de cobro</label>
                                <select id="payment-method">
                                    <option value="EFECTIVO">Efectivo</option>
                                    <option value="TARJETA_CREDITO">Tarjeta crédito</option>
                                    <option value="TARJETA_DEBITO">Tarjeta débito</option>
                                    <option value="TRANSFERENCIA">Transferencia PSE</option>
                                    <option value="NEQUI">Nequi</option>
                                    <option value="DAVIPLATA">Daviplata</option>
                                </select>
                            </div>
                        </div>

                        <button type="button" id="btn-procesar-cobro" class="caja-btn caja-btn-primary caja-btn-block" disabled>
                            <i class="fa-solid fa-file-invoice-dollar" aria-hidden="true"></i>
                            Generar factura y registrar pago
                        </button>
                    </section>
                </div>
            </div>

            <!-- ========== SECCIÓN 2: HISTORIAL Y FACTURAS ========== -->
            <div id="facturas" class="caja-panel" role="tabpanel" hidden>
                <div class="caja-stats">
                    <article class="caja-stat caja-stat-gold">
                        <span class="caja-stat-label">Facturas registradas</span>
                        <strong class="caja-stat-value" id="stat-facturas-total">0</strong>
                    </article>
                    <article class="caja-stat caja-stat-green">
                        <span class="caja-stat-label">Aceptadas DIAN</span>
                        <strong class="caja-stat-value" id="stat-facturas-aceptadas">0</strong>
                    </article>
                    <article class="caja-stat caja-stat-red">
                        <span class="caja-stat-label">Anuladas</span>
                        <strong class="caja-stat-value" id="stat-facturas-anuladas">0</strong>
                    </article>
                    <article class="caja-stat">
                        <span class="caja-stat-label">Total facturado</span>
                        <strong class="caja-stat-value" id="stat-facturado">$0</strong>
                    </article>
                </div>

                <section class="caja-card" aria-labelledby="titulo-historial-facturas">
                    <div class="caja-card-head">
                        <div>
                            <span class="caja-step">Facturación electrónica</span>
                            <h2 id="titulo-historial-facturas">Historial y estado de validación</h2>
                            <p>Consulta las facturas emitidas, su estado DIAN y anula las que ya no sean válidas.</p>
                        </div>
                    </div>
                    <div class="caja-table-wrap">
                        <table class="caja-table">
                            <thead>
                                <tr>
                                    <th>No. factura</th>
                                    <th>Pedido</th>
                                    <th>Cliente</th>
                                    <th>Mesa</th>
                                    <th>Total</th>
                                    <th>Método</th>
                                    <th>Estado</th>
                                    <th>Detalle</th>
                                </tr>
                            </thead>
                            <tbody id="facturas-historial"></tbody>
                        </table>
                    </div>
                </section>
            </div>

            <!-- ========== SECCIÓN 3: TURNO Y CIERRE DE CAJA ========== -->
            <div id="cierre" class="caja-panel" role="tabpanel" hidden>
                <div class="caja-cierre-grid">
                    <section class="caja-card" aria-labelledby="titulo-estado-caja">
                        <div class="caja-card-head">
                            <div>
                                <span class="caja-step">Turno de caja</span>
                                <h2 id="titulo-estado-caja">Estado del turno</h2>
                                <p>Controla la apertura y el resumen del efectivo del turno actual.</p>
                            </div>
                            <span class="caja-badge caja-badge-neutral" id="cierre-estado-badge">Sin turno</span>
                        </div>

                        <p id="estado-turno-caja" class="caja-status-text" aria-live="polite"></p>

                        <div id="panel-abrir-caja" class="caja-open-box" hidden>
                            <div class="caja-field">
                                <label for="monto-apertura">Monto base de apertura</label>
                                <input type="number" id="monto-apertura" value="100000" min="0" step="1000">
                            </div>
                            <button type="button" id="btn-abrir-caja" class="caja-btn caja-btn-primary">
                                <i class="fa-solid fa-lock-open" aria-hidden="true"></i>
                                Abrir turno de caja
                            </button>
                        </div>

                        <div id="panel-cerrar-caja" class="caja-cierre-stats" hidden>
                            <div class="caja-cierre-stat">
                                <span>Monto apertura</span>
                                <strong id="cierre-apertura-sistema">$0</strong>
                            </div>
                            <div class="caja-cierre-stat">
                                <span>Efectivo esperado</span>
                                <strong id="cierre-efectivo-sistema">$0</strong>
                            </div>
                            <div class="caja-cierre-stat">
                                <span>Pagos electrónicos</span>
                                <strong id="cierre-electronico-sistema">$0</strong>
                            </div>
                        </div>
                    </section>

                    <section class="caja-card" aria-labelledby="titulo-arqueo">
                        <div class="caja-card-head">
                            <div>
                                <span class="caja-step">Arqueo</span>
                                <h2 id="titulo-arqueo">Cierre de caja</h2>
                                <p>Ingresa el efectivo contado para confirmar el cierre del turno.</p>
                            </div>
                        </div>

                        <div class="caja-field">
                            <label for="efectivo-manual">Efectivo real contado en caja</label>
                            <input type="number" id="efectivo-manual" placeholder="0" min="0" step="100" disabled>
                        </div>

                        <button type="button" id="btn-confirmar-cierre" class="caja-btn caja-btn-primary caja-btn-block" disabled>
                            <i class="fa-solid fa-clipboard-check" aria-hidden="true"></i>
                            Confirmar cierre
                        </button>

                        <div class="resultado-cierre" id="resultado-cierre-box">
                            Debe ejecutar el cierre para ver el resultado.
                        </div>
                    </section>
                </div>
            </div>
        </main>
    </div>
</div>

<script src="{{ asset('js/auth.js') }}?v=12"></script>
<script src="{{ asset('js/caja.js') }}?v=12"></script>
</body>
</html>
