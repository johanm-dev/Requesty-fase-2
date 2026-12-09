// Módulo de Caja, Pagos, Propinas, Apertura/Cierre y Facturación DIAN conectado a PostgreSQL.
// Flujo principal: seleccionar mesa -> cargar pedido -> completar cliente -> cobrar.
(function () {
    let cajasCache = [];
    let cajaAbierta = null;
    let mesasCache = [];
    let pedidosCache = [];
    let facturasCache = [];
    let descuentosCache = [];
    let mesaSeleccionada = null;
    let pedidoSeleccionado = null;
    let pedidosMesa = [];
    let modoClienteCaja = false;

    const $ = (id) => document.getElementById(id);

    function esc(valor) {
        return window.RequestyAPI.escaparHTML(valor);
    }

    function formatearDinero(valor) {
        return `$${Number(valor || 0).toLocaleString("es-CO")}`;
    }

    function formatearFecha(valor) {
        if (!valor) return "—";
        const fecha = new Date(valor);
        return Number.isNaN(fecha.getTime()) ? String(valor) : fecha.toLocaleString("es-CO");
    }

    function setText(id, texto) {
        const el = $(id);
        if (el) el.textContent = texto;
    }

    function mostrarMensaje(texto, tipo = "success") {
        const el = $("mensaje-venta");
        if (!el) return;
        el.textContent = texto || "";
        el.className = `caja-message ${tipo === "error" ? "error" : "success"}`.trim();
    }

    function claseEstado(estado) {
        const valor = String(estado || "").trim().toLowerCase();
        return ["aceptada", "anulada", "rechazada", "pendiente", "entregado", "cancelado"].includes(valor)
            ? `caja-badge-${valor}`
            : "caja-badge-neutral";
    }

    function pedidosPendientesCobro() {
        return pedidosCache.filter((p) => p.estado === "ENTREGADO" && Number(p.saldo_pendiente ?? p.total ?? 0) > 0);
    }

    function clavePedido(pedido) {
        return pedido.id_mesa ? `mesa-${Number(pedido.id_mesa)}` : "mostrador";
    }

    function gruposCobro() {
        const grupos = new Map();

        pedidosPendientesCobro().forEach((pedido) => {
            const key = clavePedido(pedido);
            if (!grupos.has(key)) {
                const mesa = pedido.id_mesa
                    ? mesasCache.find((m) => Number(m.id_mesa) === Number(pedido.id_mesa))
                    : null;

                grupos.set(key, {
                    key,
                    id_mesa: pedido.id_mesa ? Number(pedido.id_mesa) : null,
                    numero_mesa: mesa?.numero_mesa ?? pedido.numero_mesa ?? null,
                    cliente_nombre: pedido.cliente_nombre || mesa?.cliente_nombre || "",
                    cliente_telefono: pedido.cliente_telefono || mesa?.cliente_telefono || "",
                    cliente_correo: pedido.cliente_correo || mesa?.cliente_correo || "",
                    pedidos: [],
                    total: 0
                });
            }

            const grupo = grupos.get(key);
            grupo.pedidos.push(pedido);
            grupo.total += Number(pedido.saldo_pendiente ?? pedido.total ?? 0);

            if (!grupo.cliente_nombre) grupo.cliente_nombre = pedido.cliente_nombre || "";
            if (!grupo.cliente_telefono) grupo.cliente_telefono = pedido.cliente_telefono || "";
            if (!grupo.cliente_correo) grupo.cliente_correo = pedido.cliente_correo || "";
        });

        return Array.from(grupos.values()).sort((a, b) => {
            if (a.id_mesa === null) return 1;
            if (b.id_mesa === null) return -1;
            return Number(a.numero_mesa || 0) - Number(b.numero_mesa || 0);
        });
    }

    function actualizarTotales(pedido) {
        const sub = Number(pedido?.subtotal || 0);
        const desc = Number(pedido?.descuento_total || 0);
        const imp = Number(pedido?.impuesto_total || 0);
        const totalBase = Number(pedido?.total || 0);
        const propina = Math.max(0, Number($("propina")?.value || 0));

        setText("txt-subtotal", formatearDinero(sub));
        setText("txt-descuento", desc > 0 ? `-${formatearDinero(desc)}` : "$0");
        setText("txt-iva", formatearDinero(imp));
        setText("txt-propina", formatearDinero(propina));
        setText("txt-total", formatearDinero(totalBase + propina));
    }

    function actualizarBotonCobro() {
        const btn = $("btn-procesar-cobro");
        if (btn) btn.disabled = !pedidoSeleccionado || !cajaAbierta;
    }

    function actualizarMesaActivaUI() {
        document.querySelectorAll("#mesas-cobro-grid [data-mesa-key]").forEach((card) => {
            const activa = mesaSeleccionada && card.dataset.mesaKey === mesaSeleccionada.key;
            card.classList.toggle("is-active", Boolean(activa));
            card.setAttribute("aria-pressed", activa ? "true" : "false");
        });
    }

    function detallePersonalizacion(item) {
        const partes = [];

        if (item.termino_coccion) partes.push(`Término: ${esc(item.termino_coccion)}`);

        const excluidos = Array.isArray(item.ingredientes_excluidos) ? item.ingredientes_excluidos : [];
        if (excluidos.length) partes.push(`Sin ${excluidos.map((n) => esc(n)).join(", ")}`);

        const extras = Array.isArray(item.extras) ? item.extras : [];
        if (extras.length) {
            partes.push(`Extras: ${extras.map((e) => `${esc(e.nombre)} x${Number(e.cantidad || 1)}`).join(", ")}`);
        }

        if (item.observaciones) partes.push(`Nota: ${esc(item.observaciones)}`);

        return partes.length ? `<span class="caja-item-note">${partes.join(" · ")}</span>` : "";
    }

    function renderizarResumenPedido() {
        const contenedor = $("pedido-resumen");
        if (!contenedor) return;

        if (!pedidoSeleccionado) {
            contenedor.innerHTML = '<p class="caja-empty-note">Selecciona una mesa para ver los platillos del pedido.</p>';
            return;
        }

        const pedido = pedidoSeleccionado;
        const items = Array.isArray(pedido.items) ? pedido.items : [];
        const estado = String(pedido.estado || "").toUpperCase();

        const filas = items.length
            ? items.map((item) => `
                <tr>
                    <td>${esc(item.producto_nombre || "Producto")}${detallePersonalizacion(item)}</td>
                    <td>${Number(item.cantidad || 0)}</td>
                    <td>${formatearDinero(item.precio_unitario)}</td>
                    <td>${formatearDinero(item.subtotal)}</td>
                </tr>`).join("")
            : '<tr><td colspan="4" class="caja-table-empty">El pedido no tiene platillos registrados.</td></tr>';

        const mesaTexto = pedido.numero_mesa ? `Mesa ${esc(pedido.numero_mesa)}` : "Mostrador";

        contenedor.innerHTML = `
            <div class="caja-receipt-head">
                <div>
                    <span class="caja-receipt-label">Pedido</span>
                    <strong>#${Number(pedido.id_pedido)}</strong>
                </div>
                <div>
                    <span class="caja-receipt-label">Mesa</span>
                    <strong>${mesaTexto}</strong>
                </div>
                <div>
                    <span class="caja-receipt-label">Estado</span>
                    <span class="caja-badge ${claseEstado(estado)}">${esc(estado || "SIN ESTADO")}</span>
                </div>
            </div>
            <div class="caja-table-wrap">
                <table class="caja-table">
                    <thead>
                        <tr><th>Producto</th><th>Cant.</th><th>Precio</th><th>Subtotal</th></tr>
                    </thead>
                    <tbody>${filas}</tbody>
                </table>
            </div>`;
    }

    function renderizarSelectPedidos() {
        const select = $("order-select");
        if (!select) return;

        if (!pedidosMesa.length) {
            select.innerHTML = '<option value="">No hay pedidos pendientes en esta mesa</option>';
            select.disabled = true;
            return;
        }

        select.innerHTML = pedidosMesa.map((pedido) => `
            <option value="${Number(pedido.id_pedido)}">
                Pedido #${Number(pedido.id_pedido)} · ${formatearDinero(pedido.saldo_pendiente ?? pedido.total)} · ${esc(pedido.estado)}
            </option>`).join("");
        select.disabled = pedidosMesa.length <= 1;

        const seleccionado = pedidoSeleccionado && pedidosMesa.some((p) => Number(p.id_pedido) === Number(pedidoSeleccionado.id_pedido))
            ? Number(pedidoSeleccionado.id_pedido)
            : Number(pedidosMesa[0].id_pedido);
        select.value = String(seleccionado);
    }

    function seleccionarPedido(idPedido) {
        pedidoSeleccionado = pedidosMesa.find((p) => Number(p.id_pedido) === Number(idPedido)) || null;

        if (!pedidoSeleccionado) {
            renderizarResumenPedido();
            actualizarTotales(null);
            actualizarBotonCobro();
            return;
        }

        const nombre = pedidoSeleccionado.cliente_nombre || mesaSeleccionada?.cliente_nombre || "";
        const telefono = pedidoSeleccionado.cliente_telefono || mesaSeleccionada?.cliente_telefono || "";
        const correo = pedidoSeleccionado.cliente_correo || mesaSeleccionada?.cliente_correo || "";

        const inputNombre = $("client-name");
        const inputTelefono = $("client-phone");
        const inputCorreo = $("client-email");
        if (inputNombre) inputNombre.value = nombre;
        if (inputTelefono) inputTelefono.value = telefono;
        if (inputCorreo) inputCorreo.value = correo;

        const hint = $("cliente-auto-hint");
        if (hint) hint.hidden = !(nombre || telefono || correo);

        renderizarResumenPedido();
        actualizarTotales(pedidoSeleccionado);
        actualizarBotonCobro();
    }

    function seleccionarMesa(key, opciones = {}) {
        const grupo = gruposCobro().find((g) => g.key === key);
        if (!grupo) {
            limpiarSeleccionMesa();
            return;
        }

        mesaSeleccionada = {
            key: grupo.key,
            id_mesa: grupo.id_mesa,
            numero_mesa: grupo.numero_mesa,
            cliente_nombre: grupo.cliente_nombre,
            cliente_telefono: grupo.cliente_telefono,
            cliente_correo: grupo.cliente_correo
        };

        pedidosMesa = grupo.pedidos
            .slice()
            .sort((a, b) => Number(b.id_pedido) - Number(a.id_pedido));

        renderizarSelectPedidos();

        const pedidoPrevio = opciones.pedidoId ?? pedidoSeleccionado?.id_pedido;
        const objetivo = pedidosMesa.find((p) => Number(p.id_pedido) === Number(pedidoPrevio)) || pedidosMesa[0];
        seleccionarPedido(objetivo ? objetivo.id_pedido : null);

        actualizarMesaActivaUI();

        const detalle = $("venta-detalle");
        const vacio = $("venta-vacia");
        if (detalle) detalle.hidden = false;
        if (vacio) vacio.hidden = true;

        if (opciones.scroll !== false && window.innerWidth < 1024 && detalle) {
            detalle.scrollIntoView({ behavior: "smooth", block: "start" });
        }
    }

    function limpiarSeleccionMesa() {
        mesaSeleccionada = null;
        pedidoSeleccionado = null;
        pedidosMesa = [];

        const select = $("order-select");
        if (select) {
            select.innerHTML = '<option value="">Selecciona primero una mesa</option>';
            select.disabled = true;
        }

        const inputNombre = $("client-name");
        const inputTelefono = $("client-phone");
        const inputCorreo = $("client-email");
        if (inputNombre) inputNombre.value = "";
        if (inputTelefono) inputTelefono.value = "";
        if (inputCorreo) inputCorreo.value = "";

        const hint = $("cliente-auto-hint");
        if (hint) hint.hidden = true;

        const detalle = $("venta-detalle");
        const vacio = $("venta-vacia");
        if (detalle) detalle.hidden = true;
        if (vacio) vacio.hidden = false;

        renderizarResumenPedido();
        actualizarTotales(null);
        actualizarMesaActivaUI();
        actualizarBotonCobro();
    }

    function renderizarMesasCobro() {
        const grid = $("mesas-cobro-grid");
        if (!grid) return;

        const grupos = gruposCobro();
        const vacio = $("mesas-cobro-empty");
        const contador = $("mesas-count");

        if (vacio) vacio.hidden = grupos.length > 0;
        if (contador) contador.textContent = `${grupos.length} ${grupos.length === 1 ? "mesa" : "mesas"}`;

        grid.innerHTML = grupos.map((grupo) => {
            const activa = mesaSeleccionada && mesaSeleccionada.key === grupo.key;
            const titulo = grupo.id_mesa ? `Mesa ${esc(grupo.numero_mesa ?? grupo.id_mesa)}` : "Mostrador";
            const cliente = grupo.cliente_nombre || "Cliente sin registrar";
            const meta = `${grupo.pedidos.length} ${grupo.pedidos.length === 1 ? "pedido por cobrar" : "pedidos por cobrar"}`;

            return `
                <button type="button"
                        class="caja-mesa-card${activa ? " is-active" : ""}"
                        data-mesa-key="${esc(grupo.key)}"
                        aria-pressed="${activa ? "true" : "false"}">
                    <span class="caja-mesa-numero">${titulo}</span>
                    <span class="caja-mesa-cliente">${esc(cliente)}</span>
                    <span class="caja-mesa-meta">${esc(meta)}</span>
                    <strong class="caja-mesa-total">${formatearDinero(grupo.total)}</strong>
                </button>`;
        }).join("");

        actualizarMesaActivaUI();
        actualizarEstadisticas(grupos);
    }

    function actualizarEstadisticas(grupos = gruposCobro()) {
        const pendientes = pedidosPendientesCobro();
        const totalPendiente = pendientes.reduce(
            (total, pedido) => total + Number(pedido.saldo_pendiente ?? pedido.total ?? 0),
            0
        );

        setText("stat-mesas-pendientes", String(grupos.length));
        setText("stat-pedidos-pendientes", String(pendientes.length));
        setText("stat-total-pendiente", formatearDinero(totalPendiente));

        const aceptadas = facturasCache.filter((f) => String(f.estado_dian || "").toUpperCase() === "ACEPTADA").length;
        const anuladas = facturasCache.filter((f) => String(f.estado_dian || "").toUpperCase() === "ANULADA").length;
        const totalFacturado = facturasCache
            .filter((f) => String(f.estado_dian || "").toUpperCase() !== "ANULADA")
            .reduce((total, f) => total + Number(f.total || 0), 0);

        setText("stat-facturas-total", String(facturasCache.length));
        setText("stat-facturas-aceptadas", String(aceptadas));
        setText("stat-facturas-anuladas", String(anuladas));
        setText("stat-facturado", formatearDinero(totalFacturado));
    }

    function renderizarDescuentos() {
        const select = $("discount-select");
        if (!select) return;

        select.innerHTML = '<option value="">Sin descuento</option>' +
            descuentosCache.map((d) => `
                <option value="${Number(d.id_descuento)}">
                    ${esc(d.nombre)} (${Number(d.porcentaje)}%)
                </option>`).join("");
    }

    function renderizarFacturas() {
        const tbody = $("facturas-historial");
        if (!tbody) return;

        tbody.innerHTML = facturasCache.length
            ? facturasCache.map((factura) => {
                const estado = String(factura.estado_dian || "SIN ESTADO").toUpperCase();
                const anularBtn = estado === "ACEPTADA"
                    ? `<button type="button" class="caja-btn caja-btn-secondary caja-btn-small" data-anular-factura="${Number(factura.id_factura)}">Anular</button>`
                    : "";

                return `
                    <tr>
                        <td><strong>${esc(factura.numero_factura)}</strong></td>
                        <td>#${Number(factura.id_pedido)}</td>
                        <td>
                            ${esc(factura.cliente_nombre || "Mostrador")}
                            ${(factura.cliente_telefono || factura.cliente_correo) ? `<br><small>${esc([factura.cliente_telefono, factura.cliente_correo].filter(Boolean).join(" · "))}</small>` : ""}
                        </td>
                        <td>${esc(factura.numero_mesa ? `Mesa ${factura.numero_mesa}` : "Mostrador")}</td>
                        <td>${formatearDinero(factura.total)}</td>
                        <td>${esc(factura.metodo_pago || "—")}</td>
                        <td><span class="caja-badge ${claseEstado(estado)}">${esc(estado)}</span></td>
                        <td>
                            <details>
                                <summary>Ver factura</summary>
                                <p><strong>Mesero:</strong> ${esc(factura.mesero_nombre || "N/D")}</p>
                                <p><strong>Fecha:</strong> ${esc(formatearFecha(factura.fecha))}</p>
                                <p><strong>Subtotal:</strong> ${formatearDinero(factura.subtotal)}</p>
                                <p><strong>Descuento:</strong> ${formatearDinero(factura.descuento_total)}</p>
                                <p><strong>Impuesto:</strong> ${formatearDinero(factura.impuesto_total)}</p>
                                <p><strong>Propina:</strong> ${formatearDinero(factura.propina_total)}</p>
                                ${factura.cufe ? `<p><strong>CUFE:</strong> <code>${esc(factura.cufe)}</code></p>` : ""}
                                ${anularBtn}
                            </details>
                        </td>
                    </tr>`;
            }).join("")
            : '<tr><td colspan="8" class="caja-table-empty">Todavía no hay facturas registradas.</td></tr>';
    }

    function actualizarPanelTurnoCaja() {
        const estadoEl = $("estado-turno-caja");
        const panelAbrir = $("panel-abrir-caja");
        const panelCerrar = $("panel-cerrar-caja");
        const badge = $("cierre-estado-badge");
        const btnCerrar = $("btn-confirmar-cierre");
        const efectivoManual = $("efectivo-manual");

        if (!cajaAbierta) {
            if (estadoEl) estadoEl.textContent = "No tienes una caja ABIERTA actualmente. Abre un turno para comenzar a cobrar.";
            if (panelAbrir) panelAbrir.hidden = false;
            if (panelCerrar) panelCerrar.hidden = true;
            if (btnCerrar) btnCerrar.disabled = true;
            if (efectivoManual) efectivoManual.disabled = true;
            if (badge) {
                badge.textContent = "Sin turno";
                badge.className = "caja-badge caja-badge-neutral";
            }
            actualizarBotonCobro();
            return;
        }

        if (estadoEl) estadoEl.textContent = `Caja #${cajaAbierta.id_caja} abierta desde ${formatearFecha(cajaAbierta.fecha_apertura)}.`;
        if (panelAbrir) panelAbrir.hidden = true;
        if (panelCerrar) panelCerrar.hidden = false;
        if (btnCerrar) btnCerrar.disabled = false;
        if (efectivoManual) efectivoManual.disabled = false;

        if (badge) {
            badge.textContent = `Caja #${cajaAbierta.id_caja} · ABIERTA`;
            badge.className = "caja-badge caja-badge-abierta";
        }

        const digitales = Number(cajaAbierta.total_ventas_digitales || 0) + Number(cajaAbierta.total_propinas_digitales || 0);
        setText("cierre-apertura-sistema", formatearDinero(cajaAbierta.monto_apertura));
        setText("cierre-efectivo-sistema", formatearDinero(cajaAbierta.efectivo_esperado));
        setText("cierre-electronico-sistema", formatearDinero(digitales));
        actualizarBotonCobro();
    }

    let inicializadoBootCaja = false;

    function aplicarDatosCaja(cajasList, pedidosList, mesasList, facturasList, descuentosList, keyPrevia, pedidoPrevio, opciones = {}) {
        cajasCache = Array.isArray(cajasList) ? cajasList : [];
        cajaAbierta = cajasCache.find((c) => c.estado === "ABIERTA") || null;
        pedidosCache = Array.isArray(pedidosList) ? pedidosList : [];
        mesasCache = Array.isArray(mesasList) ? mesasList : [];
        facturasCache = Array.isArray(facturasList) ? facturasList : [];
        descuentosCache = (descuentosList || []).filter((d) => d.activo !== false);

        renderizarDescuentos();
        renderizarFacturas();
        actualizarEstadisticas();
        actualizarPanelTurnoCaja();
        renderizarMesasCobro();

        if (keyPrevia) {
            const grupo = gruposCobro().find((g) => g.key === keyPrevia);
            if (grupo) {
                seleccionarMesa(grupo.key, { pedidoId: pedidoPrevio, scroll: false });
            } else {
                limpiarSeleccionMesa();
                if (opciones.avisarMesaPerdida !== false) {
                    mostrarMensaje("La mesa seleccionada ya no tiene pedidos pendientes de cobro.");
                }
            }
        }
    }

    async function cargarDatos(opciones = {}) {
        const sesion = window.RequestyAPI.leerSesion() || await window.RequestyAPI.cargarSesion();
        const rol = String(sesion?.rol || "").toUpperCase();
        modoClienteCaja = rol === "CLIENTE";

        if (modoClienteCaja) {
            if ($("caja-page-title")) $("caja-page-title").textContent = "Pago presencial en caja";
            if ($("caja-page-subtitle")) {
                $("caja-page-subtitle").textContent = "Consulta tus pedidos entregados y acércate a caja para realizar el pago.";
            }
            if ($("caja-tabs-nav")) $("caja-tabs-nav").hidden = true;
            if ($("vista-caja-cliente")) $("vista-caja-cliente").hidden = false;
            ["ventas", "facturas", "cierre"].forEach((id) => {
                const panel = $(id);
                if (panel) panel.hidden = true;
            });
            await renderizarPedidosClienteCaja(!inicializadoBootCaja);
            inicializadoBootCaja = true;
            return;
        }

        const keyPrevia = mesaSeleccionada?.key ?? null;
        const pedidoPrevio = pedidoSeleccionado?.id_pedido ?? null;

        if (!inicializadoBootCaja && opciones.forzarRed !== true) {
            const boot = window.RequestyAPI?.leerBootPayload?.();
            if (boot && Array.isArray(boot.cajas) && Array.isArray(boot.pedidos)) {
                inicializadoBootCaja = true;
                aplicarDatosCaja(boot.cajas, boot.pedidos, boot.mesas, boot.facturas, boot.descuentos, keyPrevia, pedidoPrevio, opciones);
                return;
            }
        }
        inicializadoBootCaja = true;

        try {
            const [resCaja, resPed, resMesas, resFac, resDesc] = await Promise.all([
                window.RequestyAPI.get("api/caja", null, { silent: true }),
                window.RequestyAPI.get("api/pedidos", null, { silent: true }),
                window.RequestyAPI.get("api/mesas", null, { silent: true }),
                window.RequestyAPI.get("api/facturas", null, { silent: true }),
                window.RequestyAPI.get("api/descuentos", null, { silent: true })
            ]);
            aplicarDatosCaja(resCaja?.cajas, resPed?.pedidos, resMesas?.mesas, resFac?.facturas, resDesc?.descuentos, keyPrevia, pedidoPrevio, opciones);
        } catch (err) {
            mostrarMensaje(err.message || "Error al cargar los datos de caja.", "error");
        }
    }

    async function aplicarDescuento() {
        if (!pedidoSeleccionado) {
            mostrarMensaje("Selecciona una mesa y un pedido primero.", "error");
            return;
        }

        const idDesc = Number($("discount-select")?.value || 0);
        if (!idDesc) {
            mostrarMensaje("Selecciona un descuento autorizado.", "error");
            return;
        }

        try {
            const res = await window.RequestyAPI.post("api/pedidos/descuento", {
                id_pedido: Number(pedidoSeleccionado.id_pedido),
                id_descuento: idDesc
            });

            const actualizado = res.pedido;
            pedidosMesa = pedidosMesa.map((p) => (
                Number(p.id_pedido) === Number(actualizado.id_pedido) ? actualizado : p
            ));
            seleccionarPedido(actualizado.id_pedido);
            mostrarMensaje("Descuento aplicado y totales recalculados.");
            await cargarDatos();
        } catch (err) {
            mostrarMensaje(err.message || "No se pudo aplicar el descuento.", "error");
        }
    }

    async function procesarCobro() {
        if (modoClienteCaja) return;

        if (!pedidoSeleccionado) {
            mostrarMensaje("Selecciona una mesa y un pedido antes de cobrar.", "error");
            return;
        }

        if (!cajaAbierta) {
            mostrarMensaje("Debes abrir un turno de caja en la pestaña Turno y cierre antes de cobrar.", "error");
            return;
        }

        const nombreCliente = ($("client-name")?.value || "").trim();
        const telefonoCliente = ($("client-phone")?.value || "").trim().replace(/[\s\-().]+/g, "");
        const correoCliente = ($("client-email")?.value || "").trim().toLowerCase();

        if (nombreCliente.length < 2 || !/^[A-Za-zÁÉÍÓÚáéíóúÑñÜü\s'.-]{2,100}$/.test(nombreCliente)) {
            mostrarMensaje("El nombre del cliente es obligatorio (solo letras).", "error");
            $("client-name")?.focus();
            return;
        }
        if (!telefonoCliente && !correoCliente) {
            mostrarMensaje("Ingresa al menos el teléfono o el correo del cliente (o ambos).", "error");
            $("client-phone")?.focus();
            return;
        }
        if (telefonoCliente && !/^\+?\d{7,15}$/.test(telefonoCliente)) {
            mostrarMensaje("El teléfono debe contener entre 7 y 15 dígitos numéricos.", "error");
            $("client-phone")?.focus();
            return;
        }
        if (correoCliente && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correoCliente)) {
            mostrarMensaje("El correo del cliente no tiene un formato válido.", "error");
            $("client-email")?.focus();
            return;
        }

        const propina = Math.max(0, Number($("propina")?.value || 0));
        const metodo = $("payment-method")?.value || "EFECTIVO";
        const saldo = Number(pedidoSeleccionado.saldo_pendiente ?? pedidoSeleccionado.total);

        try {
            await window.RequestyAPI.post("api/pagos", {
                id_pedido: Number(pedidoSeleccionado.id_pedido),
                id_caja: Number(cajaAbierta.id_caja),
                metodo_pago: metodo,
                valor: saldo,
                estado: "COMPLETADO",
                referencia: `POS-${Date.now()}`,
                propina,
                distribuir_mesero: propina > 0,
                cliente_nombre: nombreCliente,
                ...(telefonoCliente ? { cliente_telefono: telefonoCliente } : {}),
                ...(correoCliente ? { cliente_correo: correoCliente } : {})
            });

            await window.RequestyAPI.post("api/pedidos", {
                id_pedido: Number(pedidoSeleccionado.id_pedido),
                estado: "PAGADO"
            });

            const numFac = `FE-${Date.now().toString().slice(-6)}`;
            const cufe = `CUFE-${pedidoSeleccionado.id_pedido}-${Date.now()}`;
            await window.RequestyAPI.post("api/facturas", {
                id_pedido: Number(pedidoSeleccionado.id_pedido),
                numero_factura: numFac,
                xml: `<Invoice><ID>${numFac}</ID><Pedido>${Number(pedidoSeleccionado.id_pedido)}</Pedido></Invoice>`,
                aceptar: true,
                cufe
            });

            mostrarMensaje(`Pago, propina y factura ${numFac} registrados correctamente.`);
            if ($("propina")) $("propina").value = "0";
            pedidoSeleccionado = null;
            await cargarDatos({ avisarMesaPerdida: false });
        } catch (err) {
            mostrarMensaje(err.message || "No se pudo completar el cobro.", "error");
        }
    }

    async function abrirTurnoCaja() {
        const monto = Number($("monto-apertura")?.value || 0);
        try {
            await window.RequestyAPI.post("api/caja/abrir", {
                monto_apertura: monto,
                observaciones: "Apertura desde panel web"
            });
            await cargarDatos();
            setText("resultado-cierre-box", "Turno de caja abierto correctamente.");
        } catch (err) {
            setText("resultado-cierre-box", err.message || "No se pudo abrir la caja.");
        }
    }

    async function cerrarTurnoCaja() {
        if (!cajaAbierta) return;

        const raw = $("efectivo-manual")?.value;
        const efectivo = Number(raw);
        if (raw === "" || !Number.isFinite(efectivo) || efectivo < 0) {
            setText("resultado-cierre-box", "Ingresa el monto de efectivo contado válido.");
            return;
        }

        try {
            const res = await window.RequestyAPI.post("api/caja/cerrar", {
                id_caja: Number(cajaAbierta.id_caja),
                efectivo_contado: efectivo,
                observaciones: "Arqueo desde panel web"
            });

            const closed = res.caja;
            const dif = Number(closed.diferencia || 0);
            const txtDif = dif === 0
                ? "Cuadrada exacto"
                : dif < 0
                    ? `Faltante ${formatearDinero(Math.abs(dif))}`
                    : `Sobrante ${formatearDinero(dif)}`;

            const resultado = $("resultado-cierre-box");
            if (resultado) {
                resultado.innerHTML = `
                    <h4>Cierre confirmado (#${Number(closed.id_caja)})</h4>
                    <p>Efectivo esperado: ${formatearDinero(closed.efectivo_esperado)}</p>
                    <p>Efectivo contado: ${formatearDinero(closed.efectivo_contado)}</p>
                    <p><strong>Resultado: ${esc(txtDif)}</strong></p>`;
            }

            await cargarDatos();
        } catch (err) {
            setText("resultado-cierre-box", err.message || "No se pudo cerrar la caja.");
        }
    }

    async function renderizarPedidosClienteCaja(usarBoot = false) {
        const contenedor = $("pedidos-cliente-caja");
        if (!contenedor) return;

        try {
            let listaPedidos = null;
            if (usarBoot) {
                const boot = window.RequestyAPI?.leerBootPayload?.();
                if (boot && Array.isArray(boot.pedidos)) {
                    listaPedidos = boot.pedidos;
                }
            }
            if (!listaPedidos) {
                const res = await window.RequestyAPI.get("api/pedidos", null, { silent: true });
                listaPedidos = res?.pedidos || [];
            }
            const pendientes = listaPedidos.filter(
                (p) => p.estado === "ENTREGADO" && Number(p.saldo_pendiente || p.total || 0) > 0
            );

            if (!pendientes.length) {
                contenedor.innerHTML = '<p class="caja-empty-note">No tienes pedidos entregados pendientes de pago.</p>';
                return;
            }

            contenedor.innerHTML = pendientes.map((pedido) => `
                <article class="caja-cliente-card">
                    <h4>Pedido #${Number(pedido.id_pedido)} · ${pedido.numero_mesa ? `Mesa ${esc(pedido.numero_mesa)}` : "Mostrador"}</h4>
                    <p>Total pendiente: <strong>${formatearDinero(pedido.saldo_pendiente || pedido.total)}</strong></p>
                    <p>Estado: Entregado · pendiente de pago presencial en caja</p>
                </article>`).join("");
        } catch (err) {
            contenedor.innerHTML = `<p class="caja-empty-note">${esc(err.message || "No se pudo consultar tus pedidos.")}</p>`;
        }
    }

    function activarPestana(tabId) {
        document.querySelectorAll("#caja-tabs-nav button[data-tab]").forEach((boton) => {
            const activo = boton.dataset.tab === tabId;
            boton.classList.toggle("active", activo);
            boton.setAttribute("aria-selected", activo ? "true" : "false");
        });

        ["ventas", "facturas", "cierre"].forEach((id) => {
            const panel = $(id);
            if (!panel) return;
            const activo = id === tabId;
            panel.hidden = !activo;
            panel.classList.toggle("active", activo);
        });

        if (tabId === "facturas") renderizarFacturas();
        if (tabId === "cierre") actualizarPanelTurnoCaja();
    }

    $("caja-tabs-nav")?.addEventListener("click", (event) => {
        const boton = event.target.closest("button[data-tab]");
        if (!boton || modoClienteCaja) return;
        activarPestana(boton.dataset.tab);
    });

    $("mesas-cobro-grid")?.addEventListener("click", (event) => {
        const tarjeta = event.target.closest("[data-mesa-key]");
        if (!tarjeta) return;
        seleccionarMesa(tarjeta.dataset.mesaKey);
    });

    $("order-select")?.addEventListener("change", (event) => seleccionarPedido(event.target.value));
    $("propina")?.addEventListener("input", () => actualizarTotales(pedidoSeleccionado));
    $("btn-aplicar-descuento")?.addEventListener("click", aplicarDescuento);
    $("btn-procesar-cobro")?.addEventListener("click", procesarCobro);
    $("btn-abrir-caja")?.addEventListener("click", abrirTurnoCaja);
    $("btn-confirmar-cierre")?.addEventListener("click", cerrarTurnoCaja);

    $("facturas-historial")?.addEventListener("click", async (event) => {
        const boton = event.target.closest("button[data-anular-factura]");
        if (!boton) return;
        if (!window.confirm("¿Anular esta factura DIAN?")) return;

        try {
            await window.RequestyAPI.post("api/facturas/anular", {
                id_factura: Number(boton.dataset.anularFactura)
            });
            await cargarDatos();
        } catch (err) {
            mostrarMensaje(err.message || "No se pudo anular la factura.", "error");
        }
    });

    window.addEventListener("requesty-data-sync", () => {
        if (!document.hidden) cargarDatos({ avisarMesaPerdida: false });
    });
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) cargarDatos({ avisarMesaPerdida: false });
    });

    if (window.RequestyAPI.leerSesion()) {
        cargarDatos();
    } else {
        window.addEventListener("requesty-sesion-lista", cargarDatos, { once: true });
    }
    window.setInterval(() => {
        if (!document.hidden) cargarDatos({ avisarMesaPerdida: false });
    }, 10000);
})();
