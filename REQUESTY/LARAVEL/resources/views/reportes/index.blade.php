@include('layouts.header', ['extraCss' => ['css/reportes.css', 'css/cuentas.css'], 'extraHeadScripts' => ['https://cdnjs.cloudflare.com/ajax/libs/Chart.js/3.9.1/chart.min.js']])
<div class="container">
    @include('layouts.sidebar')

    <div class="main-content">
        @include('layouts.topbar')

        <div class="content">

            <!-- ========== VISTA 1: REPORTES ========== -->
            <div id="vista-reportes">
                <div class="page-header reportes-header-top">
                    <div>
                        <p class="eyebrow">PANEL DE ADMINISTRACIÓN</p>
                        <h1 class="page-title">Reportes y Gestión</h1>
                    </div>
                </div>

                <div class="reportes-toolbar-grid">
                    <div class="filters-section reportes-date-bar">
                        <div class="filters-date-group">
                            <label class="filter-label" for="startDate"><i class="fa-regular fa-calendar-days" aria-hidden="true"></i> Rango de fechas</label>
                            <input type="date" id="startDate" class="date-input">
                            <span class="date-sep">a</span>
                            <input type="date" id="endDate" class="date-input">
                        </div>
                        <div class="filters-export-group">
                            <button type="button" class="generate-btn" id="btn-generar-reporte"><i class="fa-solid fa-file-circle-plus" aria-hidden="true"></i> Generar y guardar reporte</button>
                            <button type="button" class="menu-btn" id="btn-exportar-csv"><i class="fa-solid fa-file-csv" aria-hidden="true"></i> Exportar CSV</button>
                        </div>
                    </div>

                    <nav class="admin-modules-bar" aria-label="Módulos de administración">
                        <button class="pqrs-btn" id="btn-ver-pqrs" type="button"><i class="fa-solid fa-comments" aria-hidden="true"></i> Ver PQRS</button>
                        <button class="menu-btn" id="btn-administrar-menu" type="button" data-admin-only hidden><i class="fa-solid fa-utensils" aria-hidden="true"></i> Administrar menú</button>
                        <button class="menu-btn" id="btn-administrar-inventario" type="button" data-admin-only hidden><i class="fa-solid fa-boxes-stacked" aria-hidden="true"></i> Gestionar inventario</button>
                        <button class="menu-btn" id="btn-ver-cuentas" type="button" data-admin-only hidden><i class="fa-solid fa-users-gear" aria-hidden="true"></i> Cuentas del personal</button>
                        <button class="menu-btn" id="btn-ver-asistencia" type="button" data-admin-only hidden><i class="fa-solid fa-clipboard-user" aria-hidden="true"></i> Asistencia y Auditoría</button>
                    </nav>
                </div>
                <p id="mensaje-reportes-top" class="mensaje-menu" aria-live="polite"></p>

                <div class="kpi-container">
                    <div class="kpi-card">
                        <div class="kpi-label">Ventas</div>
                        <div class="kpi-value" id="kpiVentas">$0</div>
                        <div class="kpi-change">Ventas facturadas en el periodo</div>
                    </div>

                    <div class="kpi-card">
                        <div class="kpi-label">Pedidos</div>
                        <div class="kpi-value" id="kpiPedidos">0</div>
                        <div class="kpi-change">Pedidos cobrados en el periodo</div>
                    </div>

                    <div class="kpi-card">
                        <div class="kpi-label">Productos más vendidos</div>
                        <div id="productos-mas-vendidos" class="kpi-list"><div class="kpi-list-item">Sin ventas registradas</div></div>
                    </div>

                    <div class="kpi-card">
                        <div class="kpi-label">Horas pico</div>
                        <div id="horas-pico-lista" class="kpi-list"><div class="kpi-list-item">Sin ventas registradas</div></div>
                    </div>
                </div>

                <div class="chart-section">
                    <div class="chart-header">
                        <h2 class="chart-title">Gráfica de ventas</h2>
                        <select class="chart-range-select" id="chartRange">
                            <option value="7">Últimos 7 días</option>
                            <option value="14">Últimos 14 días</option>
                            <option value="30">Últimos 30 días</option>
                        </select>
                    </div>
                    <div class="chart-container">
                        <canvas id="salesChart"></canvas>
                    </div>
                </div>
                <section class="chart-section ventas-pedidos" aria-labelledby="titulo-ventas-pedidos">
                    <div class="chart-header">
                        <h2 id="titulo-ventas-pedidos" class="chart-title">Ventas por pedido y facturas</h2>
                        <span class="reporte-count-pill" id="reporte-facturas-count">0 facturas</span>
                    </div>
                    <div class="tabla-inventario-scroll">
                        <table class="tabla-inventario tabla-facturas-reporte">
                            <thead>
                                <tr>
                                    <th>No. Factura</th>
                                    <th>Pedido</th>
                                    <th>Cliente</th>
                                    <th>Mesa</th>
                                    <th>Mesero</th>
                                    <th>Método de pago</th>
                                    <th>Estado DIAN</th>
                                    <th>Fecha</th>
                                    <th>Total</th>
                                </tr>
                            </thead>
                            <tbody id="reporte-facturas"></tbody>
                        </table>
                    </div>
                </section>
            </div>

            <!-- ========== VISTA 2: ADMINISTRAR MENÚ ========== -->
            <div id="vista-menu" class="catalogo oculto">
                <div class="page-header encabezado-menu">
                    <div>
                        <p class="eyebrow">ADMINISTRACIÓN</p>
                        <h1 class="page-title">Administrar menú</h1>
                    </div>
                    <div class="acciones-encabezado-menu">
                        <button type="button" id="btn-volver-reportes" class="boton-secundario"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Volver a reportes</button>
                    </div>
                </div>

                <section>
                    <h2>Administrar catálogo</h2>
                    <form id="formulario-producto" class="panel">
                        <div class="formulario">
                            <div class="campo"><label for="nombre">Nombre del plato</label><input id="nombre" required placeholder="Ej. Pasta carbonara"></div>
                            <div class="campo"><label for="precio">Precio</label><input id="precio" type="number" min="0" step="1" placeholder="15000"></div>
                            <div class="campo"><label for="categoria">Categoría</label><select id="categoria" required></select></div>
                            <div class="campo campo-imagen"><label for="imagen-producto">Enlace o ruta de imagen</label><input id="imagen-producto" type="text" placeholder="https://sitio.com/imagen.jpg o img/tarjeta/plato.jpg" autocomplete="off"><small>Usa el enlace al archivo JPG, PNG o WebP, o la ruta local en img/tarjeta/.</small></div>
                            <div id="previsualizacion-imagen" class="previsualizacion-imagen" hidden>
                                <img id="vista-previa-imagen" alt="Vista previa de la imagen del plato" hidden>
                                <p id="estado-imagen" aria-live="polite"></p>
                            </div>
                            <label class="campo-opcion-imagen"><input id="imagen-activa" type="checkbox" checked> Mostrar imagen en el menú</label>
                            <div class="campo campo-ingredientes"><label for="ingredientes">Ingredientes (separados por coma)</label><textarea id="ingredientes" required placeholder="Pasta, salsa, queso parmesano"></textarea></div>
                            <div class="campo campo-ingredientes"><label for="receta">Cantidad por plato de cada ingrediente</label><textarea id="receta" required placeholder="Pasta: 150, salsa: 50"></textarea><small>Registra cada cantidad por porción en gramos, mililitros o unidades. El stock del inventario debe usar la misma unidad.</small></div>
                            <div class="acciones-formulario"><button type="submit" id="guardar-producto"><i class="fa-solid fa-plus" aria-hidden="true"></i> Agregar producto</button><button type="button" id="cancelar-edicion" class="boton-secundario oculto"><i class="fa-solid fa-xmark" aria-hidden="true"></i> Cancelar edición</button></div>
                        </div>
                        <p id="mensaje-menu" class="mensaje-menu" aria-live="polite"></p>
                        <p id="mensaje-menu-stock" class="mensaje-menu" aria-live="polite"></p>
                    </form>
                </section>

                <section>
                    <h2>Menú</h2>
                    <div class="herramientas-menu">
                        <label class="busqueda" for="buscar-producto">
                            <span>Buscar producto</span>
                            <input id="buscar-producto" type="search" placeholder="Busca por nombre o ingrediente...">
                        </label>
                        <p id="contador-productos" class="contador-productos"></p>
                    </div>
                    <div id="filtros" class="filtros" aria-label="Filtrar por categoría"></div>
                    <div id="catalogo"></div>
                </section>

            </div>

            <!-- ========== VISTA 3: INVENTARIO ========== -->
            <section id="vista-inventario" class="oculto">
                <div class="page-header encabezado-menu">
                    <h1 class="page-title">Control de existencias e insumos</h1>
                    <button type="button" id="btn-volver-inventario" class="boton-secundario"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Volver a reportes</button>
                </div>
                <p class="descripcion-inventario">Los movimientos del Kardex son inmutables (entradas, salidas, mermas y ajustes). Los sólidos se registran en gramos (g), los líquidos en litros (L) y las piezas en unidades.</p>
                <form id="formulario-inventario" class="panel formulario-inventario">
                    <div class="campo"><label for="nombre-insumo">Nombre del insumo</label><input id="nombre-insumo" required maxlength="100" placeholder="Ej. Arroz"></div>
                    <div class="campo"><label for="unidad-insumo">Unidad de medida</label><select id="unidad-insumo" required><option value="g">Gramos (g)</option><option value="L">Litros (L)</option><option value="unidad">Unidad</option><option value="kg">Kilogramos (kg)</option><option value="ml">Mililitros (ml)</option></select></div>
                    <div class="campo"><label for="stock-insumo">Cantidad disponible / movimiento</label><input id="stock-insumo" type="number" min="0" step="0.001" required value="100"></div>
                    <div class="campo"><label for="minimo-insumo">Nivel mínimo</label><input id="minimo-insumo" type="number" min="0" step="0.001" required value="20"></div>
                    <div class="acciones-formulario">
                        <button type="submit" id="guardar-insumo"><i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> Registrar insumo</button>
                        <button type="button" id="cancelar-edicion-insumo" class="boton-secundario" hidden><i class="fa-solid fa-xmark" aria-hidden="true"></i> Cancelar</button>
                    </div>
                </form>
                <p id="mensaje-inventario" class="mensaje-menu" aria-live="polite"></p>
                <section class="tabla-inventario-seccion" aria-labelledby="titulo-tabla-inventario">
                    <h2 id="titulo-tabla-inventario">Inventario actual</h2>
                    <div class="tabla-inventario-scroll">
                        <table class="tabla-inventario">
                            <thead><tr><th>Insumo</th><th>Stock</th><th>Nivel mínimo</th><th>Estado</th><th>Consumo por porción</th><th>Platos relacionados</th><th>Acciones</th></tr></thead>
                            <tbody id="tabla-inventario"></tbody>
                        </table>
                    </div>
                    <h3 style="margin-top:20px;">Últimos movimientos Kardex</h3>
                    <div class="tabla-inventario-scroll">
                        <table class="tabla-inventario">
                            <thead><tr><th>Fecha</th><th>Insumo</th><th>Movimiento</th><th>Cantidad</th><th>Motivo</th><th>Usuario</th></tr></thead>
                            <tbody id="tabla-kardex"></tbody>
                        </table>
                    </div>
                </section>
            </section>

            <!-- ========== VISTA 4: REGISTRO DE PQRS ========== -->
            <div id="vista-pqrs" class="pqrs-section oculto">
                <div class="page-header list-header">
                    <h1 class="page-title">PQRS registrados</h1>
                    <button type="button" id="btn-volver-reportes-pqrs" class="boton-secundario"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Volver a reportes</button>
                </div>

                <section class="card list-card">
                    <div class="list-header">
                        <div class="filters">
                            <input type="text" id="buscar" placeholder="Buscar por cliente o descripción...">

                            <select id="filtro-tipo">
                                <option value="">Todos los tipos</option>
                                <option value="PETICION">Petición</option>
                                <option value="QUEJA">Queja</option>
                                <option value="RECLAMO">Reclamo</option>
                                <option value="SUGERENCIA">Sugerencia</option>
                            </select>

                            <select id="filtro-estado">
                                <option value="">Todos los estados</option>
                                <option value="ABIERTA">Abierta</option>
                                <option value="EN_PROCESO">En proceso</option>
                                <option value="RESUELTA">Resuelta</option>
                                <option value="CERRADA">Cerrada</option>
                            </select>
                        </div>
                    </div>

                    <div class="table-wrapper">
                        <table class="pqrs-table">
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Tipo</th>
                                    <th>Cliente</th>
                                    <th>Pedido</th>
                                    <th>Descripción</th>
                                    <th>Fecha</th>
                                    <th>Estado</th>
                                    <th></th>
                                </tr>
                            </thead>
                            <tbody id="tabla-pqrs">
                                <!-- Filas dinámicas -->
                            </tbody>
                        </table>

                        <p id="mensaje-vacio" class="mensaje-vacio" style="display:none;">
                            No hay PQRS que coincidan con los filtros.
                        </p>
                    </div>
                </section>
            </div>

            <!-- ========== VISTA 5: CUENTAS DEL PERSONAL ========== -->
            <section id="vista-cuentas" class="oculto cuentas-content">
                <header class="page-header cuentas-header">
                    <div>
                        <p class="eyebrow">ADMINISTRACIÓN</p>
                        <h1 class="page-title">Cuentas del personal</h1>
                    </div>
                    <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
                        <button class="boton-secundario" id="btn-volver-cuentas-top" type="button"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Volver a reportes</button>
                        <button class="btn-primary" id="nuevaCuenta" type="button"><i class="fa-solid fa-user-plus" aria-hidden="true"></i> Nueva cuenta</button>
                    </div>
                </header>

                <section class="resumen-cuentas" aria-label="Resumen de cuentas">
                    <div><span>Total de cuentas</span><strong id="totalCuentas">0</strong></div>
                    <div><span>Activas</span><strong id="cuentasActivas">0</strong></div>
                    <div><span>Inactivas</span><strong id="cuentasInactivas">0</strong></div>
                </section>

                <section class="tabla-seccion" aria-labelledby="tituloTabla">
                    <div class="tabla-header">
                        <h2 id="tituloTabla">Personal</h2>
                        <label class="busqueda-cuentas"><span>Buscar</span><input id="buscarCuenta" type="search" placeholder="Nombre, documento o correo"></label>
                    </div>
                    <div class="tabla-scroll">
                        <table>
                            <thead><tr><th>Nombre</th><th>Documento</th><th>Correo</th><th>Rol</th><th>Estado</th><th>Permisos</th><th>Acciones</th></tr></thead>
                            <tbody id="listaCuentas"></tbody>
                        </table>
                        <p id="sinCuentas" class="sin-cuentas" hidden>No hay cuentas que coincidan con la búsqueda.</p>
                    </div>
                </section>
            </section>

            <!-- ========== VISTA 6: ASISTENCIA Y AUDITORÍA ========== -->
            <section id="vista-asistencia" class="oculto cuentas-content">
                <div class="page-header encabezado-menu">
                    <div>
                        <p class="eyebrow">ADMINISTRACIÓN</p>
                        <h1 class="page-title">Control de Asistencia y Auditoría</h1>
                    </div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap;">
                        <button type="button" id="btn-marcar-entrada" class="btn-primary"><i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> Marcar entrada</button>
                        <button type="button" id="btn-volver-asistencia" class="boton-secundario"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Volver a reportes</button>
                    </div>
                </div>
                <p id="mensaje-asistencia" class="mensaje-menu" aria-live="polite"></p>
                <div class="chart-section ventas-pedidos" style="margin-bottom:18px;">
                    <h2>Turnos de Asistencia</h2>
                    <div class="tabla-inventario-scroll">
                        <table class="tabla-inventario">
                            <thead><tr><th>Empleado</th><th>Rol</th><th>Fecha</th><th>Entrada</th><th>Salida</th><th>Horas</th><th>Extra</th><th>Acción</th></tr></thead>
                            <tbody id="tabla-asistencia"></tbody>
                        </table>
                    </div>
                </div>
                <div class="chart-section ventas-pedidos">
                    <h2>Bitácora Inmutable de Actividad</h2>
                    <div class="tabla-inventario-scroll">
                        <table class="tabla-inventario">
                            <thead><tr><th>Fecha</th><th>Usuario</th><th>Módulo</th><th>Acción</th><th>IP</th></tr></thead>
                            <tbody id="tabla-actividad"></tbody>
                        </table>
                    </div>
                </div>
            </section>

        </div>
    </div>
</div>

<!-- MODAL: ver / actualizar estado PQRS -->
<div id="modal-detalle" class="modal-overlay">
    <div class="modal-box">
        <div class="modal-header">
            <h3>Detalle del PQRS <span id="modal-id"></span></h3>
            <button type="button" id="modal-cerrar" class="modal-close">&times;</button>
        </div>

        <div class="modal-body">
            <p><strong>Tipo:</strong> <span id="modal-tipo"></span></p>
            <p><strong>Cliente:</strong> <span id="modal-cliente"></span></p>
            <p><strong>Pedido:</strong> <span id="modal-pedido"></span></p>
            <p><strong>Fecha:</strong> <span id="modal-fecha"></span></p>
            <p><strong>Descripción:</strong></p>
            <p id="modal-descripcion" class="modal-descripcion"></p>

            <div class="form-group">
                <label for="modal-estado">Actualizar estado</label>
                <select id="modal-estado">
                    <option value="ABIERTA">Abierta</option>
                    <option value="EN_PROCESO">En proceso</option>
                    <option value="RESUELTA">Resuelta</option>
                    <option value="CERRADA">Cerrada</option>
                </select>
            </div>
        </div>

        <div class="modal-footer">
            <button type="button" id="modal-guardar" class="btn btn-primary"><i class="fa-solid fa-check" aria-hidden="true"></i> Guardar cambios</button>
        </div>
    </div>
</div>

<!-- MODAL CUENTA PERSONAL -->
<dialog id="modalCuenta" class="modal-cuenta">
    <form id="formCuenta" method="dialog">
        <header class="modal-header">
            <div><p class="eyebrow">PERSONAL</p><h2 id="tituloModal">Nueva cuenta</h2></div>
            <button class="btn-cerrar" id="cerrarModal" type="button" aria-label="Cerrar">×</button>
        </header>
        <input id="idCuenta" type="hidden">
        <div class="campos-cuenta">
            <label>Nombre<input id="nombreCuenta" name="nombre" required maxlength="100" autocomplete="given-name"></label>
            <label>Apellido<input id="apellidoCuenta" name="apellido" required maxlength="100" autocomplete="family-name"></label>
            <label id="campoDocumentoWrap">Documento<input id="documentoCuenta" name="documento" maxlength="30" placeholder="Ej. 1005005005"></label>
            <label>Correo electrónico<input id="correoCuenta" name="correo" type="email" required maxlength="150" autocomplete="email"></label>
            <label>Teléfono<input id="telefonoCuenta" name="telefono" type="tel" maxlength="20" autocomplete="tel"></label>
            <label id="etiquetaContrasena">Contraseña<input id="contrasenaCuenta" name="contrasena" type="password" minlength="8" autocomplete="new-password"></label>
            <label>Rol<select id="rolCuenta" name="rol" required>
                <option value="ADMIN">Administrador</option>
                <option value="CAJERO">Cajero</option>
                <option value="MESERO">Mesero</option>
                <option value="COCINA">Cocina</option>
                <option value="CLIENTE">Cliente</option>
            </select></label>
        </div>
        <fieldset class="permisos-cuenta">
            <legend>Permisos asignados por rol en servidor</legend>
            <p>Los permisos efectivos se aplican automáticamente por el rol seleccionado en la base de datos.</p>
            <div id="listaPermisos" class="lista-permisos"></div>
        </fieldset>
        <p id="mensajeCuenta" class="mensaje-cuenta" aria-live="polite"></p>
        <footer class="modal-acciones">
            <button class="btn-secundario" id="cancelarCuenta" type="button"><i class="fa-solid fa-xmark" aria-hidden="true"></i> Cancelar</button>
            <button class="btn-primary" type="submit"><i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> Guardar cuenta</button>
        </footer>
    </form>
</dialog>

<script src="{{ asset('js/auth.js') }}?v=12"></script>
<script src="{{ asset('js/inventario.js') }}?v=12"></script>
<script src="{{ asset('js/reportes.js') }}?v=12"></script>
<script src="{{ asset('js/cuentas.js') }}?v=12"></script>
</body>
</html>
