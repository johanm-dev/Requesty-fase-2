// Gestión y Toma de Pedidos POS en 2 Pasos (1. Mesa/Cliente -> 2. Menú con Imágenes estilo POS + Cuadros de Pedidos Desplegables)
// Conectado 100% a PostgreSQL (api/pedidos, api/mesas, api/productos, api/inventario, api/notificaciones) - Cero localStorage/sessionStorage
(function () {
    const ordersTbody = document.getElementById("ordersTbody");
    const ordersCardsGrid = document.getElementById("ordersCardsGrid");
    const searchInput = document.getElementById("searchInput");
    const filterBtns = document.querySelectorAll(".tab-btn");
    const btnNewOrder = document.getElementById("btnNewOrder");
    const orderModal = document.getElementById("orderModal");
    const btnCloseModal = document.getElementById("btnCloseModal");
    const btnCancelModal = document.getElementById("btnCancelModal");
    const orderForm = document.getElementById("orderForm");
    const modalTitle = document.getElementById("modalTitle");
    const editOrderId = document.getElementById("editOrderId");
    const orderIdInput = document.getElementById("orderIdInput");
    const destinationInput = document.getElementById("destinationInput");
    const tableInput = document.getElementById("tableInput");
    const visualTablesPicker = document.getElementById("visualTablesPicker");
    const tableGroup = document.getElementById("tableGroup");
    const addressGroup = document.getElementById("addressGroup");
    const channelSelect = document.getElementById("channelSelect");
    const channelCardsGrid = document.getElementById("channelCardsGrid");
    const statusSelect = document.getElementById("statusSelect");
    const productSelect = document.getElementById("productSelect");
    const orderCartItems = document.getElementById("orderCartItems");
    const customerEmailInput = document.getElementById("customerEmailInput");
    const customerPhoneInput = document.getElementById("customerPhoneInput");
    const customerNameInput = document.getElementById("customerNameInput");

    const orderStep1 = document.getElementById("orderStep1");
    const orderStep2 = document.getElementById("orderStep2");
    const stepIndicator1 = document.getElementById("stepIndicator1");
    const stepIndicator2 = document.getElementById("stepIndicator2");
    const btnContinueToMenu = document.getElementById("btnContinueToMenu");
    const btnBackToStep1 = document.getElementById("btnBackToStep1");
    const btnBackStep1Footer = document.getElementById("btnBackStep1Footer");
    const step1ErrorMsg = document.getElementById("step1ErrorMsg");

    const menuCatalogGrid = document.getElementById("menuCatalogGrid");
    const menuCatalogCategories = document.getElementById("menuCatalogCategories");
    const menuCategorySelect = document.getElementById("menuCategorySelect");
    const menuCatalogSearch = document.getElementById("menuCatalogSearch");
    const ordersStatusStats = document.getElementById("ordersStatusStats");
    const activeCountAllBadge = document.getElementById("activeCountAllBadge");

    if (!ordersTbody && !ordersCardsGrid) return;

    let ordersData = [];
    let mesasCache = [];
    let productosCache = [];
    let inventarioCache = [];
    let draftItems = [];
    let activeFilter = "all";
    let activeStatusFilter = "all";
    let searchQuery = "";
    let currentWizardStep = 1;
    let menuCategoryFilter = "Todas";
    let menuSearchQuery = "";
    const expandedOrderIds = new Set();

    const imagenesFallback = [
        "img/tarjeta/bandeja-paisa.jpg",
        "img/tarjeta/caldo-de-costilla.jpg",
        "img/tarjeta/huevos-pericos.jpg",
        "img/tarjeta/jugo-de-mora.jpg"
    ];

    const terminosDefinidos = [
        { valor: "", etiqueta: "Estándar / No aplica" },
        { valor: "Azul (Sellado)", etiqueta: "Azul (Sellado)" },
        { valor: "Poco cocido (1/4)", etiqueta: "Poco cocido (1/4)" },
        { valor: "Término medio (1/2)", etiqueta: "Término medio (1/2)" },
        { valor: "Tres cuartos (3/4)", etiqueta: "Tres cuartos (3/4)" },
        { valor: "Bien cocido", etiqueta: "Bien cocido" },
        { valor: "En agua", etiqueta: "Base en agua" },
        { valor: "En leche", etiqueta: "Base en leche" },
        { valor: "Al clima", etiqueta: "Al clima" },
        { valor: "Frío / Con hielo", etiqueta: "Frío / Con hielo" }
    ];

    function esc(v) {
        return window.RequestyAPI.escaparHTML(v);
    }

    function formatCurrency(amount) {
        return "$" + Number(amount || 0).toLocaleString("es-CO");
    }

    function obtenerImagenProducto(producto, index = 0) {
        const v = String(producto?.imagen || "").trim();
        if (
            /^img\/tarjeta\/[a-z0-9-]+\.(?:jpg|jpeg|png|webp)$/i.test(v) ||
            /^https?:\/\/.+/i.test(v) ||
            /^data:image\/(?:webp|png|jpeg);base64,/i.test(v)
        ) {
            return v;
        }
        const texto = `${producto?.nombre || ""} ${producto?.categoria || ""}`.toLocaleLowerCase("es");
        if (texto.includes("caldo") || texto.includes("sopa") || texto.includes("costilla")) {
            return "img/tarjeta/caldo-de-costilla.jpg";
        }
        if (texto.includes("jugo") || texto.includes("mora") || texto.includes("bebida") || texto.includes("limonada")) {
            return "img/tarjeta/jugo-de-mora.jpg";
        }
        if (texto.includes("huevo") || texto.includes("perico") || texto.includes("desayuno")) {
            return "img/tarjeta/huevos-pericos.jpg";
        }
        if (texto.includes("bandeja") || texto.includes("paisa") || texto.includes("almuerzo")) {
            return "img/tarjeta/bandeja-paisa.jpg";
        }
        const idNum = Number(producto?.id_producto || index || 0);
        return imagenesFallback[Math.abs(idNum) % imagenesFallback.length];
    }

    function obtenerIngredientesBaseProducto(prod) {
        const lista = [];
        if (Array.isArray(prod?.receta)) {
            prod.receta.forEach((r) => {
                if (r?.nombre && !lista.includes(r.nombre)) lista.push(String(r.nombre));
            });
        }
        if (Array.isArray(prod?.ingredientes)) {
            prod.ingredientes.forEach((ing) => {
                if (ing && !lista.includes(ing)) lista.push(String(ing));
            });
        }
        return lista;
    }

    function calcularPrecioExtraIngrediente(ing) {
        const costoBase = Number(ing?.costo || 0);
        if (costoBase >= 500) {
            return Math.ceil(costoBase / 500) * 500;
        }
        if (costoBase > 0) {
            return Math.max(1500, Math.ceil((costoBase * 50) / 500) * 500);
        }
        return 2500;
    }

    // Construye el catálogo único de extras permitidos exclusivamente desde el inventario del restaurante
    function obtenerExtrasDeInventarioDisponibles() {
        const mapa = new Map();

        inventarioCache.forEach((ing) => {
            if (!ing?.nombre) return;
            const activo = String(ing.estado || "ACTIVO").toUpperCase() === "ACTIVO" && Number(ing.stock_actual ?? 1) > 0;
            mapa.set(ing.nombre.toLocaleLowerCase("es"), {
                id_ingrediente: Number(ing.id_ingrediente),
                nombre: String(ing.nombre),
                unidad_medida: ing.unidad_medida || "unidad",
                stock_actual: Number(ing.stock_actual ?? 0),
                disponible: activo,
                costo_extra: calcularPrecioExtraIngrediente(ing)
            });
        });

        productosCache.forEach((p) => {
            (p.receta || []).forEach((r) => {
                if (!r?.nombre) return;
                const key = r.nombre.toLocaleLowerCase("es");
                if (!mapa.has(key)) {
                    const activo = String(r.estado || "ACTIVO").toUpperCase() === "ACTIVO" && Number(r.stock_actual ?? 1) > 0;
                    mapa.set(key, {
                        id_ingrediente: Number(r.id_ingrediente),
                        nombre: String(r.nombre),
                        unidad_medida: r.unidad_medida || "unidad",
                        stock_actual: Number(r.stock_actual ?? 0),
                        disponible: activo,
                        costo_extra: 2500
                    });
                }
            });
        });

        return [...mapa.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    }

    function renderizarChipsExtrasFiltrados(idx, filtroTexto = "") {
        const todosInventario = obtenerExtrasDeInventarioDisponibles();
        const q = String(filtroTexto || "").trim().toLocaleLowerCase("es");
        const filtrados = q
            ? todosInventario.filter((ext) => ext.nombre.toLocaleLowerCase("es").includes(q))
            : todosInventario;

        if (!filtrados.length) {
            return `<span class="pos-no-extras-match">No hay ingredientes en el inventario que coincidan con "${esc(filtroTexto)}".</span>`;
        }

        return filtrados.map((ext) => {
            const disp = ext.disponible !== false;
            return `<button type="button" class="btn-quick-extra ${disp ? "" : "is-out"}" data-quick-extra-add="${idx}" data-extra-nombre="${esc(ext.nombre)}" data-extra-costo="${Number(ext.costo_extra)}" data-extra-id="${Number(ext.id_ingrediente)}" ${disp ? "" : "disabled"}>
                <i class="fa-solid fa-plus"></i> ${esc(ext.nombre)} <span>+${formatCurrency(ext.costo_extra)}</span>
            </button>`;
        }).join("");
    }

    function detectarCanal(order) {
        if (order.numero_mesa || order.id_mesa) return "Mesa";
        const obs = String(order.observaciones || "").toLowerCase();
        if (obs.includes("domicilio")) return "Domicilio";
        return "Para Llevar";
    }

    function etiquetaEstado(st) {
        const map = {
            PENDIENTE: "En cola",
            EN_PREPARACION: "En preparación",
            LISTO: "Listo para entregar",
            ENTREGADO: "Entregado",
            PAGADO: "Pagado",
            CANCELADO: "Cancelado"
        };
        return map[String(st || "").toUpperCase()] || st;
    }

    function claseEstado(st) {
        const map = {
            PENDIENTE: "status-nuevo",
            EN_PREPARACION: "status-preparando",
            LISTO: "status-listo",
            ENTREGADO: "status-entregado",
            PAGADO: "status-entregado",
            CANCELADO: "status-cancelado"
        };
        return map[String(st || "").toUpperCase()] || "status-nuevo";
    }

    function iconCanal(canal) {
        if (canal === "Mesa") return "fa-utensils";
        if (canal === "Domicilio") return "fa-motorcycle";
        return "fa-bag-shopping";
    }

    function formatOrderItems(items = []) {
        return items.map((i) => {
            const nombre = i.producto_nombre || i.nombre || "Producto";
            const detalles = [];
            if (i.termino_coccion) detalles.push(i.termino_coccion);
            if (Array.isArray(i.ingredientes_excluidos) && i.ingredientes_excluidos.length) {
                detalles.push(`Sin ${i.ingredientes_excluidos.join(", ")}`);
            }
            if (Array.isArray(i.extras) && i.extras.length) {
                detalles.push(i.extras.map((e) => `+${e.nombre} x${Number(e.cantidad || 1)}`).join(", "));
            }
            const sufijo = detalles.length ? ` (${detalles.join(" · ")})` : "";
            return `${nombre} × ${i.cantidad}${sufijo}`;
        }).join(", ") || "—";
    }

    function prioridadEstadoPedido(st) {
        const orden = {
            LISTO: 1,
            EN_PREPARACION: 2,
            PENDIENTE: 3,
            ENTREGADO: 4
        };
        return orden[String(st || "").toUpperCase()] || 5;
    }

    function actualizarContadoresActivos(activosBase) {
        const conteo = {
            LISTO: 0,
            EN_PREPARACION: 0,
            PENDIENTE: 0,
            ENTREGADO: 0
        };
        activosBase.forEach((o) => {
            const st = String(o.estado || "PENDIENTE").toUpperCase();
            if (Object.prototype.hasOwnProperty.call(conteo, st)) {
                conteo[st] += 1;
            }
        });

        const totalActivos = activosBase.length;
        if (activeCountAllBadge) {
            activeCountAllBadge.textContent = `${totalActivos} ${totalActivos === 1 ? "activo" : "activos"}`;
        }
        const elListo = document.getElementById("countStatusListo");
        const elPrep = document.getElementById("countStatusPreparando");
        const elPend = document.getElementById("countStatusPendiente");
        const elEnt = document.getElementById("countStatusEntregado");
        if (elListo) elListo.textContent = String(conteo.LISTO);
        if (elPrep) elPrep.textContent = String(conteo.EN_PREPARACION);
        if (elPend) elPend.textContent = String(conteo.PENDIENTE);
        if (elEnt) elEnt.textContent = String(conteo.ENTREGADO);

        ordersStatusStats?.querySelectorAll("[data-status-filter]").forEach((btn) => {
            const isSelected = activeStatusFilter === btn.dataset.statusFilter;
            btn.classList.toggle("active", isSelected);
            btn.setAttribute("aria-pressed", isSelected ? "true" : "false");
        });
    }

    function renderOrders() {
        const activosBase = ordersData.filter((order) => {
            const st = String(order.estado || "").toUpperCase();
            return st !== "PAGADO" && st !== "CANCELADO";
        });

        actualizarContadoresActivos(activosBase);

        const filtered = activosBase
            .filter((order) => {
                const st = String(order.estado || "PENDIENTE").toUpperCase();
                const canal = detectarCanal(order);
                const destino = order.numero_mesa ? `Mesa ${order.numero_mesa}` : (order.observaciones || "Mostrador");
                const searchable = `#${order.id_pedido} ${destino} ${order.cliente_nombre || ""} ${formatOrderItems(order.items)}`.toLocaleLowerCase("es");
                const matchCanal = activeFilter === "all" || canal === activeFilter;
                const matchEstado = activeStatusFilter === "all" || st === activeStatusFilter;
                return matchCanal && matchEstado && searchable.includes(searchQuery.toLocaleLowerCase("es"));
            })
            .sort((a, b) => {
                const prioDiff = prioridadEstadoPedido(a.estado) - prioridadEstadoPedido(b.estado);
                if (prioDiff !== 0) return prioDiff;
                return Number(b.id_pedido) - Number(a.id_pedido);
            });

        if (!filtered.length) {
            if (ordersCardsGrid) {
                ordersCardsGrid.innerHTML = '<div class="orders-empty-box">No hay pedidos activos que coincidan con el filtro seleccionado.</div>';
            }
            if (ordersTbody) {
                ordersTbody.innerHTML = '<tr><td colspan="8" class="orders-empty">No se encontraron pedidos.</td></tr>';
            }
            return;
        }

        const sesion = window.RequestyAPI.leerSesion();
        const rol = String(sesion?.rol || "").toUpperCase();
        const puedeEntregar = ["MESERO", "ADMIN"].includes(rol);

        if (ordersCardsGrid) {
            ordersCardsGrid.innerHTML = filtered.map((order) => {
                const idPed = Number(order.id_pedido);
                const isExpanded = expandedOrderIds.has(String(idPed));
                const canal = detectarCanal(order);
                const st = String(order.estado || "PENDIENTE").toUpperCase();
                const stClass = claseEstado(st);
                const tituloDestino = order.numero_mesa
                    ? `Mesa ${order.numero_mesa}`
                    : (canal === "Domicilio" ? "Domicilio" : "Para Llevar");
                const mesaRef = order.id_mesa
                    ? mesasCache.find((m) => Number(m.id_mesa) === Number(order.id_mesa))
                    : null;
                const nombreClienteReal = String(order.cliente_nombre || mesaRef?.cliente_nombre || "").trim();
                const subCliente = nombreClienteReal || "Cliente sin nombre";
                const fechaObj = order.fecha_hora ? new Date(order.fecha_hora) : null;
                const hora = (fechaObj && !Number.isNaN(fechaObj.getTime()))
                    ? fechaObj.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" })
                    : "Reciente";
                const itemsArr = Array.isArray(order.items) ? order.items : [];
                const totalUnidades = itemsArr.reduce((acc, it) => acc + Number(it.cantidad || 1), 0);

                const previewPlatos = itemsArr.slice(0, 2).map((it) => {
                    const nom = it.producto_nombre || it.nombre || "Producto";
                    return `${Number(it.cantidad || 1)}× ${nom}`;
                });
                const restantes = itemsArr.length - previewPlatos.length;
                const resumenPlatosTexto = previewPlatos.length
                    ? `${previewPlatos.join(" · ")}${restantes > 0 ? ` (+${restantes} más)` : ""}`
                    : "Sin productos registrados";

                const editable = st === "PENDIENTE";
                const cancelable = !["PAGADO", "CANCELADO"].includes(st);
                const btnEntregarRapido = (puedeEntregar && st === "LISTO")
                    ? `<button class="order-box-quick-deliver" type="button" data-order-deliver="${idPed}" title="Marcar pedido como entregado"><i class="fa-solid fa-check"></i> Entregar</button>`
                    : "";
                const btnEntregar = (puedeEntregar && st === "LISTO")
                    ? `<button class="order-box-action deliver" type="button" data-order-deliver="${idPed}"><i class="fa-solid fa-check"></i> Marcar entregado</button>`
                    : "";

                const itemsDetalleHtml = itemsArr.map((it) => {
                    const nombre = it.producto_nombre || it.nombre || "Producto";
                    const mods = [];
                    if (it.termino_coccion) mods.push(`Término: ${it.termino_coccion}`);
                    if (Array.isArray(it.ingredientes_excluidos) && it.ingredientes_excluidos.length) {
                        mods.push(`Sin ${it.ingredientes_excluidos.join(", ")}`);
                    }
                    if (Array.isArray(it.extras) && it.extras.length) {
                        mods.push(it.extras.map((e) => `+${e.nombre} ×${Number(e.cantidad || 1)}`).join(", "));
                    }
                    if (it.observaciones) mods.push(`Indicación: ${it.observaciones}`);
                    return `<li class="order-box-item-line">
                        <div class="order-box-item-head">
                            <span><strong>${Number(it.cantidad)}×</strong> ${esc(nombre)}</span>
                            <strong>${formatCurrency(Number(it.precio_unitario || 0) * Number(it.cantidad || 1))}</strong>
                        </div>
                        ${mods.length ? `<small class="order-box-item-mods">${esc(mods.join(" · "))}</small>` : ""}
                    </li>`;
                }).join("");

                return `<article class="order-box-card ${isExpanded ? "expanded" : ""} ${stClass}" data-order-card="${idPed}">
                    <div class="order-box-summary" data-toggle-order="${idPed}" role="button" tabindex="0" aria-expanded="${isExpanded}">
                        <div class="order-box-top">
                            <div class="order-box-id-group">
                                <span class="order-box-id">#${idPed}</span>
                                <span class="order-box-time"><i class="fa-regular fa-clock"></i> ${esc(hora)}</span>
                            </div>
                            <span class="badge-status ${stClass}">${esc(etiquetaEstado(st))}</span>
                        </div>

                        <div class="order-box-mid">
                            <div class="order-box-dest-row">
                                <strong class="order-box-dest">
                                    <span class="order-box-channel-icon"><i class="fa-solid ${iconCanal(canal)}"></i></span>
                                    <span>${esc(tituloDestino)}</span>
                                </strong>
                                <span class="order-box-channel-tag">${esc(canal)}</span>
                            </div>
                            <div class="order-box-client-row">
                                <i class="fa-regular fa-user"></i>
                                <span class="order-box-client">${esc(subCliente)}</span>
                            </div>
                            <p class="order-box-preview">${esc(resumenPlatosTexto)}</p>
                        </div>

                        <div class="order-box-bottom">
                            <div class="order-box-total-wrap">
                                <span class="order-box-total-lbl">Total</span>
                                <strong class="order-box-total">${formatCurrency(order.total)}</strong>
                            </div>
                            <div class="order-box-bottom-right">
                                ${btnEntregarRapido}
                                <span class="order-box-expand-lbl">
                                    ${totalUnidades} ${totalUnidades === 1 ? "ítem" : "ítems"}
                                    <i class="fa-solid fa-chevron-${isExpanded ? "up" : "down"}"></i>
                                </span>
                            </div>
                        </div>
                    </div>

                    ${isExpanded ? `<div class="order-box-details">
                        ${order.observaciones && canal === "Domicilio" ? `<p class="order-box-address"><i class="fa-solid fa-location-dot"></i> ${esc(order.observaciones)}</p>` : ""}
                        <ul class="order-box-items-list">
                            ${itemsDetalleHtml || "<li>Sin productos</li>"}
                        </ul>
                        <div class="order-box-actions">
                            ${btnEntregar}
                            ${editable ? `<button class="order-box-action edit" type="button" data-order-edit="${idPed}"><i class="fa-regular fa-pen-to-square"></i> Editar</button>` : ""}
                            ${cancelable ? `<button class="order-box-action delete" type="button" data-order-delete="${idPed}"><i class="fa-regular fa-trash-can"></i> Cancelar</button>` : ""}
                        </div>
                    </div>` : ""}
                </article>`;
            }).join("");
        }
    }

    function actualizarResumenContextoPaso2() {
        const canal = channelSelect?.value || "Mesa";
        const summaryCustomerText = document.getElementById("summaryCustomerText");
        const summaryEmailPill = document.getElementById("summaryEmailPill");
        const summaryEmailText = document.getElementById("summaryEmailText");
        const summaryChannelPill = document.getElementById("summaryChannelPill");

        if (summaryChannelPill) {
            if (canal === "Mesa") {
                const mesaObj = mesasCache.find((m) => String(m.id_mesa) === String(tableInput.value));
                const numMesa = mesaObj ? mesaObj.numero_mesa : (tableInput.value || "—");
                summaryChannelPill.innerHTML = `<i class="fa-solid fa-chair"></i> <strong id="summaryTableText">Mesa ${esc(numMesa)}</strong>`;
            } else if (canal === "Domicilio") {
                const dir = destinationInput?.value.trim() || "Domicilio";
                summaryChannelPill.innerHTML = `<i class="fa-solid fa-motorcycle"></i> <strong id="summaryTableText">${esc(dir)}</strong>`;
            } else {
                summaryChannelPill.innerHTML = `<i class="fa-solid fa-bag-shopping"></i> <strong id="summaryTableText">Para Llevar</strong>`;
            }
        }

        if (summaryCustomerText) {
            summaryCustomerText.textContent = customerNameInput?.value.trim() || "Cliente";
        }
        const correo = customerEmailInput?.value.trim() || "";
        const telefono = customerPhoneInput?.value.trim() || "";
        const contactoResumen = [telefono, correo].filter(Boolean).join(" · ");
        if (summaryEmailPill && summaryEmailText) {
            summaryEmailPill.hidden = !contactoResumen;
            summaryEmailText.textContent = contactoResumen;
        }
    }

    const regexSoloLetras = /^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s'.-]{2,100}$/;
    const regexCorreoValido = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;
    const regexTelefonoValido = /^\+?\d{7,15}$/;

    customerNameInput?.addEventListener("input", () => {
        const limpio = customerNameInput.value.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s'.-]/g, "");
        if (customerNameInput.value !== limpio) {
            customerNameInput.value = limpio;
        }
    });

    customerPhoneInput?.addEventListener("input", () => {
        const limpio = customerPhoneInput.value.replace(/[^\d+]/g, "");
        if (customerPhoneInput.value !== limpio) {
            customerPhoneInput.value = limpio;
        }
    });

    function validarCuestionarioPaso1() {
        if (step1ErrorMsg) step1ErrorMsg.textContent = "";
        const canal = channelSelect?.value || "Mesa";

        if (canal === "Mesa" && !tableInput?.value) {
            if (step1ErrorMsg) step1ErrorMsg.textContent = "Selecciona una mesa para continuar.";
            tableInput?.focus();
            return false;
        }

        if (canal === "Domicilio" && !destinationInput?.value.trim()) {
            if (step1ErrorMsg) step1ErrorMsg.textContent = "Ingresa la dirección de entrega.";
            destinationInput?.focus();
            return false;
        }

        if (!customerNameInput?.value.trim()) {
            const opt = tableInput?.selectedOptions?.[0];
            if (opt?.dataset?.clienteNombre) {
                customerNameInput.value = opt.dataset.clienteNombre.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s'.-]/g, "");
            }
        }

        const nombreVal = (customerNameInput?.value || "").trim();
        if (!nombreVal || !regexSoloLetras.test(nombreVal)) {
            if (step1ErrorMsg) step1ErrorMsg.textContent = "El nombre del cliente es obligatorio (solo letras).";
            customerNameInput?.focus();
            return false;
        }

        const telVal = (customerPhoneInput?.value || "").trim().replace(/[\s\-().]+/g, "");
        const correoVal = (customerEmailInput?.value || "").trim();

        if (!telVal && !correoVal) {
            if (step1ErrorMsg) step1ErrorMsg.textContent = "Ingresa al menos el teléfono o el correo del cliente (o ambos).";
            customerPhoneInput?.focus();
            return false;
        }
        if (telVal && !regexTelefonoValido.test(telVal)) {
            if (step1ErrorMsg) step1ErrorMsg.textContent = "El teléfono debe contener entre 7 y 15 dígitos numéricos.";
            customerPhoneInput?.focus();
            return false;
        }
        if (correoVal && !regexCorreoValido.test(correoVal)) {
            if (step1ErrorMsg) step1ErrorMsg.textContent = "Ingresa un correo electrónico con formato válido.";
            customerEmailInput?.focus();
            return false;
        }

        return true;
    }

    function irAPaso(paso) {
        if (paso === 2 && !validarCuestionarioPaso1()) {
            return false;
        }
        currentWizardStep = paso;
        if (orderStep1) orderStep1.hidden = paso !== 1;
        if (orderStep2) orderStep2.hidden = paso !== 2;
        if (stepIndicator1) {
            stepIndicator1.classList.toggle("active", paso === 1);
            stepIndicator1.classList.toggle("completed", paso > 1);
        }
        if (stepIndicator2) {
            stepIndicator2.classList.toggle("active", paso === 2);
        }
        if (paso === 2) {
            actualizarResumenContextoPaso2();
            renderizarCatalogoMenuPedido();
            renderDraftItems();
        }
        return true;
    }

    function renderizarTarjetasMesas() {
        if (!visualTablesPicker) return;
        const rol = String(window.RequestyAPI.leerSesion()?.rol || "").toUpperCase();
        const esMesero = rol === "MESERO";
        const lista = mesasCache.filter((m) => !esMesero || m.estado === "OCUPADA");

        if (!lista.length) {
            visualTablesPicker.innerHTML = `<p class="empty-tables-notice">Sin mesas ${esMesero ? "ocupadas" : ""} disponibles.</p>`;
            return;
        }

        visualTablesPicker.innerHTML = lista.map((m) => {
            const selected = String(tableInput.value) === String(m.id_mesa);
            const ocupada = String(m.estado).toUpperCase() === "OCUPADA";
            const clienteLbl = m.cliente_nombre ? esc(m.cliente_nombre) : (ocupada ? "Ocupada" : `Cap. ${Number(m.capacidad || 4)}`);
            return `<button type="button" class="visual-table-card ${selected ? "selected" : ""} ${ocupada ? "is-occupied" : "is-free"}" data-pick-table="${Number(m.id_mesa)}">
                <div class="vtable-top">
                    <span class="vtable-num">Mesa ${Number(m.numero_mesa)}</span>
                    <span class="vtable-dot"></span>
                </div>
                <small class="vtable-meta">${clienteLbl}</small>
            </button>`;
        }).join("");
    }

    function cargarMesasSelect(idMesaPre = "") {
        const rol = String(window.RequestyAPI.leerSesion()?.rol || "").toUpperCase();
        const esMesero = rol === "MESERO";
        const lista = mesasCache.filter((m) => !esMesero || m.estado === "OCUPADA");
        tableInput.innerHTML = `<option value="">${esMesero ? "Mesa ocupada..." : "Seleccionar mesa..."}</option>` +
            lista.map((m) => `<option value="${Number(m.id_mesa)}" data-numero-mesa="${Number(m.numero_mesa)}" data-cliente-nombre="${esc(m.cliente_nombre || "")}" data-cliente-correo="${esc(m.cliente_correo || "")}" data-cliente-telefono="${esc(m.cliente_telefono || "")}">Mesa ${Number(m.numero_mesa)} · ${esc(m.estado)}${m.cliente_nombre ? ` · ${esc(m.cliente_nombre)}` : ""}</option>`).join("");
        if (idMesaPre) {
            tableInput.value = String(idMesaPre);
        } else if (lista.length === 1 && !tableInput.value) {
            tableInput.value = String(lista[0].id_mesa);
        }
        sincronizarClienteDesdeMesaSeleccionada(false);
        renderizarTarjetasMesas();
    }

    function sincronizarClienteDesdeMesaSeleccionada(sobrescribir = true) {
        const opt = tableInput?.selectedOptions?.[0];
        if (!opt || !opt.value) return;
        const nombreMesa = opt.dataset.clienteNombre || "";
        const correoMesa = opt.dataset.clienteCorreo || "";
        const telMesa = opt.dataset.clienteTelefono || "";
        if (nombreMesa && (sobrescribir || !customerNameInput.value.trim())) {
            customerNameInput.value = nombreMesa;
        }
        if (customerPhoneInput && telMesa && (sobrescribir || !customerPhoneInput.value.trim())) {
            customerPhoneInput.value = telMesa;
        }
        if (correoMesa && (sobrescribir || !customerEmailInput.value.trim())) {
            customerEmailInput.value = correoMesa;
        }
    }

    function cargarProductosSelect() {
        if (!productSelect) return;
        productSelect.innerHTML = '<option value="">Producto...</option>' +
            productosCache.map((p) => {
                const ok = Boolean(p.disponible_stock);
                return `<option value="${Number(p.id_producto)}" ${ok ? "" : "disabled"}>${esc(p.nombre)} · ${formatCurrency(p.precio)}</option>`;
            }).join("");
    }

    function renderizarCategoriasMenuPedido() {
        const categorias = [...new Set(productosCache.map((p) => p.categoria).filter(Boolean))];
        const todas = ["Todas", ...categorias];
        if (!todas.includes(menuCategoryFilter)) menuCategoryFilter = "Todas";

        if (menuCategorySelect) {
            menuCategorySelect.innerHTML = todas.map((cat) =>
                `<option value="${esc(cat)}" ${cat === menuCategoryFilter ? "selected" : ""}>${cat === "Todas" ? "Categoría: Todas" : esc(cat)}</option>`
            ).join("");
        }

        if (menuCatalogCategories) {
            menuCatalogCategories.innerHTML = todas.map((cat) => {
                const activa = cat === menuCategoryFilter;
                return `<button type="button" class="menu-cat-pill ${activa ? "active" : ""}" data-menu-cat="${esc(cat)}">${esc(cat)}</button>`;
            }).join("");
        }
    }

    function renderizarCatalogoMenuPedido() {
        if (!menuCatalogGrid) return;
        renderizarCategoriasMenuPedido();

        const visibles = productosCache.filter((p) => {
            const catOk = menuCategoryFilter === "Todas" || p.categoria === menuCategoryFilter;
            const ingList = obtenerIngredientesBaseProducto(p).join(" ");
            const texto = `${p.nombre || ""} ${p.categoria || ""} ${p.id_producto || ""} ${ingList}`.toLocaleLowerCase("es");
            return catOk && texto.includes(menuSearchQuery.toLocaleLowerCase("es"));
        });

        if (!visibles.length) {
            menuCatalogGrid.innerHTML = `<div class="pos-catalog-empty">Sin productos encontrados</div>`;
            return;
        }

        menuCatalogGrid.innerHTML = visibles.map((prod, idx) => {
            const disponible = Boolean(prod.disponible_stock);
            const imgUrl = obtenerImagenProducto(prod, idx);
            const enCarritoItem = draftItems.find((i) => Number(i.id_producto) === Number(prod.id_producto));

            return `<article class="pos-product-row ${disponible ? "" : "is-disabled"} ${enCarritoItem ? "in-cart" : ""}" data-menu-add="${Number(prod.id_producto)}" role="button" tabindex="0">
                <div class="pos-product-thumb-wrap">
                    <span class="pos-thumb-corner"><i class="fa-solid fa-table-cells-large"></i></span>
                    <img src="${esc(imgUrl)}" alt="${esc(prod.nombre)}" class="pos-product-thumb" loading="lazy">
                </div>
                <div class="pos-product-meta">
                    <strong class="pos-product-name">${esc(prod.nombre)}</strong>
                    <span class="pos-product-price">${formatCurrency(prod.precio)}</span>
                    <span class="pos-product-stock ${disponible ? "" : "out"}">${disponible ? "En stock" : "Sin stock"}</span>
                    <span class="pos-product-id">ID: ${Number(prod.id_producto)}</span>
                </div>
                <div class="pos-product-right">
                    ${enCarritoItem ? `<span class="pos-in-cart-pill">${Number(enCarritoItem.cantidad)}</span>` : `<span class="pos-add-icon"><i class="fa-solid fa-plus"></i></span>`}
                </div>
            </article>`;
        }).join("");
    }

    function agregarProductoAlBorrador(idProducto, cantidad = 1) {
        const prod = productosCache.find((p) => Number(p.id_producto) === Number(idProducto));
        if (!prod || !prod.disponible_stock) return;

        const existente = draftItems.find((i) => Number(i.id_producto) === Number(idProducto));
        if (existente) {
            existente.cantidad = Math.min(99, Number(existente.cantidad || 1) + Number(cantidad || 1));
        } else {
            const baseIng = obtenerIngredientesBaseProducto(prod);
            draftItems.push({
                id_producto: Number(prod.id_producto),
                nombre: prod.nombre,
                precio: Number(prod.precio),
                imagen: obtenerImagenProducto(prod),
                cantidad: Math.max(1, Math.min(99, Number(cantidad) || 1)),
                receta: Array.isArray(prod.receta) ? prod.receta : [],
                ingredientes_base: baseIng,
                termino_coccion: "",
                observaciones: "",
                ingredientes_excluidos: [],
                extras: [],
                extraFilter: "",
                optionsOpen: false
            });
        }
        renderizarCatalogoMenuPedido();
        renderDraftItems();
    }

    function subtotalExtrasItem(item) {
        return (item.extras || []).reduce((s, e) => s + Number(e.costo_extra ?? e.precio ?? 0) * Number(e.cantidad || 1), 0);
    }

    function totalItem(item) {
        return (Number(item.precio || 0) + subtotalExtrasItem(item)) * Number(item.cantidad || 1);
    }

    function renderDraftItems() {
        const emptyEl = document.getElementById("emptyOrderCart");
        const countBadge = document.getElementById("cartCountBadge");
        const subtotalBaseEl = document.getElementById("orderSubtotalBase");
        const subtotalExtrasEl = document.getElementById("orderSubtotalExtras");
        const totalEl = document.getElementById("orderTotal");

        const totalUnidades = draftItems.reduce((acc, it) => acc + Number(it.cantidad || 1), 0);
        if (countBadge) {
            countBadge.textContent = `${totalUnidades} ${totalUnidades === 1 ? "ítem" : "ítems"}`;
        }

        if (emptyEl) emptyEl.hidden = draftItems.length > 0;

        if (!draftItems.length) {
            orderCartItems.innerHTML = "";
            if (subtotalBaseEl) subtotalBaseEl.textContent = formatCurrency(0);
            if (subtotalExtrasEl) subtotalExtrasEl.textContent = formatCurrency(0);
            if (totalEl) totalEl.textContent = formatCurrency(0);
            return;
        }

        orderCartItems.innerHTML = draftItems.map((item, idx) => {
            const prod = productosCache.find((p) => Number(p.id_producto) === Number(item.id_producto));
            const imgUrl = item.imagen || obtenerImagenProducto(prod, idx);

            const baseIngs = Array.isArray(item.ingredientes_base) && item.ingredientes_base.length
                ? [...item.ingredientes_base]
                : obtenerIngredientesBaseProducto(prod);

            const excluidosActivos = item.ingredientes_excluidos || [];
            const extrasActivos = item.extras || [];
            const terminoActual = String(item.termino_coccion || "");

            const opcionesTerminoHtml = [
                ...terminosDefinidos.map((t) => `<option value="${esc(t.valor)}" ${t.valor === terminoActual ? "selected" : ""}>${esc(t.etiqueta)}</option>`),
                ...(terminoActual && !terminosDefinidos.some((t) => t.valor === terminoActual)
                    ? [`<option value="${esc(terminoActual)}" selected>${esc(terminoActual)}</option>`]
                    : [])
            ].join("");

            const resumenSublinea = [
                ...excluidosActivos.map((ex) => `Sin ${ex}`),
                ...extrasActivos.map((ext) => `+${ext.nombre} ×${Number(ext.cantidad || 1)}`),
                ...(terminoActual ? [terminoActual] : []),
                ...(item.observaciones ? [item.observaciones] : [])
            ].join(", ");

            return `<article class="pos-cart-item ${item.optionsOpen ? "is-open" : ""}" id="cart-item-row-${idx}">
                <div class="pos-cart-row">
                    <img src="${esc(imgUrl)}" alt="${esc(item.nombre)}" class="pos-cart-thumb" data-item-opts="${idx}">
                    <div class="pos-cart-info" data-item-opts="${idx}">
                        <strong class="pos-cart-name">${esc(item.nombre)}</strong>
                        ${resumenSublinea ? `<span class="pos-cart-mods">${esc(resumenSublinea)}</span>` : ""}
                        <span class="pos-cart-unit-price">
                            ${formatCurrency(item.precio)}
                            <i class="fa-regular fa-pen-to-square"></i>
                        </span>
                    </div>
                    <strong class="pos-cart-line-total" data-line-total="${idx}">${formatCurrency(totalItem(item))}</strong>
                    <div class="pos-cart-qty-controls">
                        <button type="button" class="pos-qty-btn" data-item-step-minus="${idx}" aria-label="Menos">&minus;</button>
                        <input type="number" min="1" max="99" value="${Number(item.cantidad)}" data-item-qty="${idx}" class="pos-qty-val" aria-label="Cantidad">
                        <button type="button" class="pos-qty-btn" data-item-step-plus="${idx}" aria-label="Más">&#43;</button>
                    </div>
                    <button type="button" class="pos-cart-chevron ${item.optionsOpen ? "open" : ""}" data-item-opts="${idx}" title="Ajustar detalles del plato">
                        <i class="fa-solid fa-chevron-${item.optionsOpen ? "down" : "right"}"></i>
                    </button>
                </div>

                ${item.optionsOpen ? `<div class="pos-item-drawer">
                    <!-- 1. Remover ingredientes (Únicamente casillas de la receta del plato) -->
                    <div class="pos-drawer-group">
                        <div class="pos-drawer-title">
                            <span><i class="fa-solid fa-circle-minus"></i> Remover ingredientes</span>
                            <button type="button" class="pos-remove-line-btn" data-item-del="${idx}">
                                <i class="fa-regular fa-trash-can"></i> Quitar plato
                            </button>
                        </div>
                        <div class="remove-ingredients-chips">
                            ${baseIngs.length ? baseIngs.map((ingName) => {
                                const checked = excluidosActivos.includes(ingName);
                                return `<label class="remove-chip-label ${checked ? "is-removed" : ""}">
                                    <input type="checkbox" data-item-exclude="${idx}" value="${esc(ingName)}" ${checked ? "checked" : ""}>
                                    <span>Sin ${esc(ingName)}</span>
                                </label>`;
                            }).join("") : '<span class="pos-no-extras-match">Este plato no tiene ingredientes base removibles.</span>'}
                        </div>
                    </div>

                    <!-- 2. Agregar extras (Solo productos del inventario con buscador en tiempo real como filtro) -->
                    <div class="pos-drawer-group">
                        <div class="pos-drawer-title">
                            <span><i class="fa-solid fa-circle-plus"></i> Agregar extras (Inventario disponible)</span>
                        </div>
                        <div class="pos-extra-filter-box">
                            <i class="fa-solid fa-magnifying-glass"></i>
                            <input type="search" class="pos-extra-filter-input" data-extra-filter="${idx}" value="${esc(item.extraFilter || "")}" placeholder="Escribe para filtrar y seleccionar un extra del inventario...">
                        </div>
                        <div class="quick-extras-chips" data-extra-chips-container="${idx}">
                            ${renderizarChipsExtrasFiltrados(idx, item.extraFilter || "")}
                        </div>
                        ${extrasActivos.length ? `<ul class="active-extras-list">
                            ${extrasActivos.map((ext, eIdx) => {
                                const unitCost = Number(ext.costo_extra ?? ext.precio ?? 0);
                                const cant = Number(ext.cantidad || 1);
                                return `<li class="active-extra-item">
                                    <span><strong>${esc(ext.nombre)}</strong> × ${cant} (${formatCurrency(unitCost)} c/u)</span>
                                    <div class="active-extra-right">
                                        <strong>+${formatCurrency(unitCost * cant)}</strong>
                                        <button type="button" class="btn-del-extra" data-extra-remove="${idx}" data-extra-index="${eIdx}" title="Quitar extra">&times;</button>
                                    </div>
                                </li>`;
                            }).join("")}
                        </ul>` : ""}
                    </div>

                    <!-- 3. Términos definidos e Indicaciones adicionales (Nota de cocina) -->
                    <div class="pos-drawer-group pos-drawer-notes">
                        <label class="pos-drawer-field">
                            <span>Término definido</span>
                            <select data-item-termino="${idx}" class="pos-select-termino">
                                ${opcionesTerminoHtml}
                            </select>
                        </label>
                        <label class="pos-drawer-field">
                            <span>Indicaciones adicionales (Nota de cocina)</span>
                            <input type="text" data-item-obs="${idx}" value="${esc(item.observaciones || "")}" placeholder="Indicaciones adicionales para cocina...">
                        </label>
                    </div>
                </div>` : ""}
            </article>`;
        }).join("");

        recalcularTotalesBorrador();
    }

    function recalcularTotalesBorrador() {
        const subtotalBase = draftItems.reduce((sum, i) => sum + Number(i.precio || 0) * Number(i.cantidad || 1), 0);
        const subtotalExtras = draftItems.reduce((sum, i) => sum + subtotalExtrasItem(i) * Number(i.cantidad || 1), 0);
        const total = subtotalBase + subtotalExtras;

        const subtotalBaseEl = document.getElementById("orderSubtotalBase");
        const subtotalExtrasEl = document.getElementById("orderSubtotalExtras");
        const totalEl = document.getElementById("orderTotal");

        if (subtotalBaseEl) subtotalBaseEl.textContent = formatCurrency(subtotalBase);
        if (subtotalExtrasEl) subtotalExtrasEl.textContent = formatCurrency(subtotalExtras);
        if (totalEl) totalEl.textContent = formatCurrency(total);
    }

    function actualizarDestino() {
        const canal = channelSelect.value;
        tableGroup.hidden = canal !== "Mesa";
        addressGroup.hidden = canal !== "Domicilio";
        tableInput.required = canal === "Mesa";
        if (channelCardsGrid) {
            channelCardsGrid.querySelectorAll("[data-channel-card]").forEach((btn) => {
                btn.classList.toggle("active", btn.dataset.channelCard === canal);
            });
        }
    }

    function abrirNuevoPedido(preselectProdId = null, preselectQty = 1) {
        orderForm.reset();
        editOrderId.value = "";
        modalTitle.textContent = "Nuevo Pedido";
        orderIdInput.value = "AUTO";
        statusSelect.value = "PENDIENTE";
        statusSelect.disabled = true;
        channelSelect.value = "Mesa";
        customerNameInput.value = "";
        customerEmailInput.value = "";
        destinationInput.value = "";
        actualizarDestino();
        cargarMesasSelect();
        cargarProductosSelect();
        draftItems = [];

        if (preselectProdId) {
            const prod = productosCache.find((p) => Number(p.id_producto) === Number(preselectProdId) && p.disponible_stock);
            if (prod) {
                draftItems.push({
                    id_producto: Number(prod.id_producto),
                    nombre: prod.nombre,
                    precio: Number(prod.precio),
                    imagen: obtenerImagenProducto(prod),
                    cantidad: Math.max(1, Math.min(99, Number(preselectQty) || 1)),
                    receta: prod.receta || [],
                    ingredientes_base: obtenerIngredientesBaseProducto(prod),
                    termino_coccion: "",
                    observaciones: "",
                    ingredientes_excluidos: [],
                    extras: [],
                    extraFilter: "",
                    optionsOpen: true
                });
            }
        }
        renderDraftItems();
        renderizarCatalogoMenuPedido();
        document.getElementById("orderCartMessage").textContent = "";
        if (step1ErrorMsg) step1ErrorMsg.textContent = "";
        irAPaso(1);
        orderModal.classList.add("active");
    }

    function editarPedido(idPedido) {
        const order = ordersData.find((o) => Number(o.id_pedido) === Number(idPedido));
        if (!order) return;
        orderForm.reset();
        editOrderId.value = String(order.id_pedido);
        modalTitle.textContent = `Pedido #${order.id_pedido}`;
        orderIdInput.value = `#${order.id_pedido}`;
        statusSelect.value = order.estado;
        statusSelect.disabled = false;
        const canal = detectarCanal(order);
        channelSelect.value = canal;
        actualizarDestino();
        cargarMesasSelect(order.id_mesa || "");
        cargarProductosSelect();
        customerNameInput.value = (order.cliente_nombre || "Cliente").replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s'.-]/g, "").trim() || "Cliente";
        if (customerPhoneInput) customerPhoneInput.value = order.cliente_telefono || "";
        customerEmailInput.value = order.cliente_correo || "";
        destinationInput.value = String(order.observaciones || "").replace(/^Domicilio:\s*/i, "");

        draftItems = (order.items || []).map((it, idx) => {
            const prod = productosCache.find((p) => Number(p.id_producto) === Number(it.id_producto));
            return {
                id_producto: Number(it.id_producto),
                nombre: it.producto_nombre || prod?.nombre || "Producto",
                precio: Number(it.precio_unitario || prod?.precio || 0),
                imagen: obtenerImagenProducto(prod, idx),
                cantidad: Number(it.cantidad || 1),
                receta: prod?.receta || [],
                ingredientes_base: obtenerIngredientesBaseProducto(prod),
                termino_coccion: it.termino_coccion || "",
                observaciones: it.observaciones || "",
                ingredientes_excluidos: Array.isArray(it.ingredientes_excluidos) ? [...it.ingredientes_excluidos] : [],
                extras: Array.isArray(it.extras) ? it.extras.map((e) => ({ ...e })) : [],
                extraFilter: "",
                optionsOpen: false
            };
        });
        renderDraftItems();
        renderizarCatalogoMenuPedido();
        irAPaso(2);
        orderModal.classList.add("active");
        orderModal.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function cerrarModalPedido() {
        abrirNuevoPedido();
    }

    async function guardarPedido(evento) {
        evento.preventDefault();
        const msgEl = document.getElementById("orderCartMessage");
        msgEl.textContent = "";

        if (currentWizardStep === 1) {
            irAPaso(2);
            return;
        }

        if (!validarCuestionarioPaso1()) {
            irAPaso(1);
            return;
        }

        if (!draftItems.length) {
            msgEl.textContent = "Selecciona al menos un producto del menú.";
            return;
        }

        const canal = channelSelect.value;
        const idMesa = canal === "Mesa" && tableInput.value ? Number(tableInput.value) : null;
        if (canal === "Mesa" && !idMesa) {
            msgEl.textContent = "Selecciona una mesa.";
            irAPaso(1);
            return;
        }
        const obs = canal === "Domicilio"
            ? `Domicilio: ${destinationInput.value.trim()}`
            : (canal === "Para Llevar" ? "Para Llevar" : (destinationInput.value.trim() || null));

        const itemsPayload = draftItems.map((it) => ({
            id_producto: Number(it.id_producto),
            cantidad: Number(it.cantidad),
            termino_coccion: it.termino_coccion || null,
            observaciones: it.observaciones || null,
            ingredientes_excluidos: it.ingredientes_excluidos || [],
            extras: (it.extras || []).map((e) => ({
                id_ingrediente: e.id_ingrediente || null,
                nombre: e.nombre,
                cantidad: Number(e.cantidad || 1),
                costo_extra: Number(e.costo_extra ?? e.precio ?? 0)
            }))
        }));

        try {
            if (editOrderId.value) {
                const idPed = Number(editOrderId.value);
                await window.RequestyAPI.put("api/pedidos", {
                    id_pedido: idPed,
                    id_mesa: idMesa,
                    cliente_nombre: customerNameInput.value.trim(),
                    cliente_telefono: customerPhoneInput?.value.trim().replace(/[\s\-().]+/g, "") || null,
                    cliente_correo: customerEmailInput.value.trim().toLowerCase() || null,
                    observaciones: obs,
                    items: itemsPayload
                });
                const orig = ordersData.find((o) => Number(o.id_pedido) === idPed);
                if (orig && statusSelect.value !== orig.estado && statusSelect.value !== "PENDIENTE") {
                    await window.RequestyAPI.post("api/pedidos", { id_pedido: idPed, estado: statusSelect.value });
                }
                document.getElementById("pedido-notificacion").textContent = `Pedido #${idPed} actualizado.`;
            } else {
                const resCreated = await window.RequestyAPI.post("api/pedidos", {
                    id_mesa: idMesa,
                    cliente_nombre: customerNameInput.value.trim() || null,
                    cliente_telefono: customerPhoneInput?.value.trim().replace(/[\s\-().]+/g, "") || null,
                    cliente_correo: customerEmailInput.value.trim().toLowerCase() || null,
                    observaciones: obs,
                    items: itemsPayload
                });
                const nuevoId = resCreated?.pedido?.id_pedido || "";
                document.getElementById("pedido-notificacion").textContent = `Pedido ${nuevoId ? `#${nuevoId}` : ""} registrado.`;
            }
            abrirNuevoPedido();
            await cargarTodo(false);
        } catch (err) {
            msgEl.textContent = err.message || "No se pudo guardar el pedido.";
        }
    }

    async function entregarPedido(idPedido) {
        try {
            await window.RequestyAPI.post("api/pedidos", { id_pedido: Number(idPedido), estado: "ENTREGADO" });
            document.getElementById("pedido-notificacion").textContent = `Pedido #${idPedido} entregado.`;
            await cargarTodo(false);
        } catch (err) {
            document.getElementById("pedido-notificacion").textContent = err.message || "No se pudo entregar el pedido.";
        }
    }

    async function cancelarPedido(idPedido) {
        if (!window.confirm(`¿Cancelar el pedido #${idPedido}?`)) return;
        try {
            await window.RequestyAPI.del("api/pedidos", null, { id: idPedido });
            document.getElementById("pedido-notificacion").textContent = `Pedido #${idPedido} cancelado.`;
            await cargarTodo(false);
        } catch (err) {
            document.getElementById("pedido-notificacion").textContent = err.message || "No se pudo cancelar el pedido.";
        }
    }

    async function verNotificaciones() {
        const notifEl = document.getElementById("pedido-notificacion");
        try {
            const res = await window.RequestyAPI.get("api/notificaciones", { no_leidas: 1 });
            const lista = res?.notificaciones || [];
            if (!lista.length) {
                notifEl.textContent = "Sin notificaciones nuevas.";
                return;
            }
            notifEl.textContent = lista.map((n) => `• ${n.mensaje}`).slice(0, 3).join(" | ");
            await window.RequestyAPI.put("api/notificaciones", { todas: true });
        } catch {
            notifEl.textContent = "Sin notificaciones pendientes.";
        }
    }

    let initializedWizard = false;
    let syncingPedidos = false;

    function aplicarDatosCargados(pedidosList, mesasList, productosList, inventarioList, allowResetWizard = true) {
        ordersData = Array.isArray(pedidosList) ? pedidosList : [];
        mesasCache = Array.isArray(mesasList) ? mesasList : [];
        if (Array.isArray(productosList) && productosList.length) {
            productosCache = productosList;
        }
        if (Array.isArray(inventarioList) && inventarioList.length) {
            inventarioCache = inventarioList;
        }
        renderOrders();

        const urlParams = new URLSearchParams(window.location.search);
        const agregarId = urlParams.get("agregar");
        const agregarQty = urlParams.get("cantidad") || 1;
        if (agregarId) {
            initializedWizard = true;
            abrirNuevoPedido(Number(agregarId), Number(agregarQty));
            window.history.replaceState(null, "", "/pedidos");
        } else if (!initializedWizard && allowResetWizard) {
            initializedWizard = true;
            abrirNuevoPedido();
        } else {
            const prevTable = tableInput.value;
            cargarMesasSelect(prevTable);
            cargarProductosSelect();
            if (currentWizardStep === 2) {
                renderizarCatalogoMenuPedido();
            }
        }
    }

    async function cargarTodo(allowResetWizard = true) {
        if (allowResetWizard && !initializedWizard) {
            const boot = window.RequestyAPI?.leerBootPayload?.();
            if (boot && Array.isArray(boot.pedidos) && Array.isArray(boot.mesas) && Array.isArray(boot.productos)) {
                aplicarDatosCargados(boot.pedidos, boot.mesas, boot.productos, boot.ingredientes || [], true);
                return;
            }
        }
        if (syncingPedidos) return;
        syncingPedidos = true;
        try {
            const needCatalog = allowResetWizard || !productosCache.length;
            const [resPed, resMesas, resProd, resInv] = await Promise.all([
                window.RequestyAPI.get("api/pedidos", null, { silent: !allowResetWizard }),
                window.RequestyAPI.get("api/mesas", null, { silent: !allowResetWizard }),
                needCatalog ? window.RequestyAPI.get("api/productos", null, { silent: !allowResetWizard }) : Promise.resolve({ productos: productosCache }),
                needCatalog ? window.RequestyAPI.get("api/inventario", null, { silent: true }).catch(() => ({ ingredientes: inventarioCache })) : Promise.resolve({ ingredientes: inventarioCache })
            ]);
            aplicarDatosCargados(
                resPed?.pedidos,
                resMesas?.mesas,
                needCatalog ? resProd?.productos : productosCache,
                needCatalog ? resInv?.ingredientes : inventarioCache,
                allowResetWizard
            );
        } catch (err) {
            if (allowResetWizard) {
                document.getElementById("pedido-notificacion").textContent = err.message || "Error al consultar pedidos.";
            }
        } finally {
            syncingPedidos = false;
        }
    }

    // Listeners Paso 1 y Navegación
    btnNewOrder?.addEventListener("click", () => {
        abrirNuevoPedido();
        orderModal?.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    btnCloseModal?.addEventListener("click", cerrarModalPedido);
    btnCancelModal?.addEventListener("click", cerrarModalPedido);
    orderForm?.addEventListener("submit", guardarPedido);

    btnContinueToMenu?.addEventListener("click", () => irAPaso(2));
    btnBackToStep1?.addEventListener("click", () => irAPaso(1));
    btnBackStep1Footer?.addEventListener("click", () => irAPaso(1));
    stepIndicator1?.addEventListener("click", () => irAPaso(1));
    stepIndicator2?.addEventListener("click", () => irAPaso(2));

    channelCardsGrid?.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-channel-card]");
        if (!btn) return;
        channelSelect.value = btn.dataset.channelCard;
        actualizarDestino();
    });

    channelSelect?.addEventListener("change", actualizarDestino);

    visualTablesPicker?.addEventListener("click", (e) => {
        const card = e.target.closest("[data-pick-table]");
        if (!card) return;
        tableInput.value = String(card.dataset.pickTable);
        sincronizarClienteDesdeMesaSeleccionada(true);
        renderizarTarjetasMesas();
    });

    tableInput?.addEventListener("change", () => {
        sincronizarClienteDesdeMesaSeleccionada(true);
        renderizarTarjetasMesas();
    });

    // Listeners Catálogo POS Izquierdo
    menuCatalogCategories?.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-menu-cat]");
        if (!btn) return;
        menuCategoryFilter = btn.dataset.menuCat || "Todas";
        renderizarCatalogoMenuPedido();
    });

    menuCategorySelect?.addEventListener("change", () => {
        menuCategoryFilter = menuCategorySelect.value || "Todas";
        renderizarCatalogoMenuPedido();
    });

    menuCatalogSearch?.addEventListener("input", () => {
        menuSearchQuery = menuCatalogSearch.value.trim();
        renderizarCatalogoMenuPedido();
    });

    menuCatalogGrid?.addEventListener("click", (e) => {
        const row = e.target.closest("[data-menu-add]");
        if (row && !row.classList.contains("is-disabled")) {
            agregarProductoAlBorrador(Number(row.dataset.menuAdd), 1);
        }
    });

    // Listeners Panel Derecho POS (Carrito, Extras de Inventario y Casillas de Remover)
    orderCartItems.addEventListener("click", (e) => {
        const del = e.target.closest("[data-item-del]");
        if (del) {
            draftItems.splice(Number(del.dataset.itemDel), 1);
            renderizarCatalogoMenuPedido();
            renderDraftItems();
            return;
        }

        const opts = e.target.closest("[data-item-opts]");
        if (opts) {
            const idx = Number(opts.dataset.itemOpts);
            if (draftItems[idx]) {
                draftItems[idx].optionsOpen = !draftItems[idx].optionsOpen;
                renderDraftItems();
            }
            return;
        }

        const stepMinus = e.target.closest("[data-item-step-minus]");
        if (stepMinus) {
            const idx = Number(stepMinus.dataset.itemStepMinus);
            if (draftItems[idx]) {
                if (draftItems[idx].cantidad > 1) {
                    draftItems[idx].cantidad -= 1;
                } else {
                    draftItems.splice(idx, 1);
                }
                renderizarCatalogoMenuPedido();
                renderDraftItems();
            }
            return;
        }

        const stepPlus = e.target.closest("[data-item-step-plus]");
        if (stepPlus) {
            const idx = Number(stepPlus.dataset.itemStepPlus);
            if (draftItems[idx] && draftItems[idx].cantidad < 99) {
                draftItems[idx].cantidad += 1;
                renderizarCatalogoMenuPedido();
                renderDraftItems();
            }
            return;
        }

        // Selección de extra del inventario filtrado
        const btnQuickExtra = e.target.closest("[data-quick-extra-add]");
        if (btnQuickExtra) {
            const idx = Number(btnQuickExtra.dataset.quickExtraAdd);
            const nombre = btnQuickExtra.dataset.extraNombre;
            const costo = Number(btnQuickExtra.dataset.extraCosto || 0);
            const idIng = btnQuickExtra.dataset.extraId ? Number(btnQuickExtra.dataset.extraId) : null;
            if (draftItems[idx] && nombre) {
                const existente = draftItems[idx].extras.find((ex) => ex.nombre.toLowerCase() === nombre.toLowerCase());
                if (existente) {
                    existente.cantidad = Number(existente.cantidad || 1) + 1;
                } else {
                    draftItems[idx].extras.push({
                        id_ingrediente: idIng,
                        nombre,
                        cantidad: 1,
                        costo_extra: costo
                    });
                }
                renderDraftItems();
            }
            return;
        }

        const btnDelExtra = e.target.closest("[data-extra-remove]");
        if (btnDelExtra) {
            const idx = Number(btnDelExtra.dataset.extraRemove);
            const eIdx = Number(btnDelExtra.dataset.extraIndex);
            if (draftItems[idx] && Array.isArray(draftItems[idx].extras)) {
                draftItems[idx].extras.splice(eIdx, 1);
                renderDraftItems();
            }
        }
    });

    orderCartItems.addEventListener("input", (e) => {
        const t = e.target;
        if (t.matches("[data-item-qty]")) {
            const idx = Number(t.dataset.itemQty);
            if (draftItems[idx]) {
                draftItems[idx].cantidad = Math.max(1, Math.min(99, Number(t.value) || 1));
                const lineTotalEl = orderCartItems.querySelector(`[data-line-total="${idx}"]`);
                if (lineTotalEl) lineTotalEl.textContent = formatCurrency(totalItem(draftItems[idx]));
                recalcularTotalesBorrador();
                renderizarCatalogoMenuPedido();
            }
            return;
        }
        // Filtro en vivo para seleccionar extras del inventario sin perder foco del input
        if (t.matches("[data-extra-filter]")) {
            const idx = Number(t.dataset.extraFilter);
            if (draftItems[idx]) {
                draftItems[idx].extraFilter = t.value;
                const container = orderCartItems.querySelector(`[data-extra-chips-container="${idx}"]`);
                if (container) {
                    container.innerHTML = renderizarChipsExtrasFiltrados(idx, t.value);
                }
            }
            return;
        }
        if (t.matches("[data-item-obs]")) {
            const idx = Number(t.dataset.itemObs);
            if (draftItems[idx]) draftItems[idx].observaciones = t.value;
        }
    });

    orderCartItems.addEventListener("change", (e) => {
        const t = e.target;
        if (t.matches("[data-item-exclude]")) {
            const idx = Number(t.dataset.itemExclude);
            const item = draftItems[idx];
            if (!item) return;
            const set = new Set(item.ingredientes_excluidos || []);
            if (t.checked) set.add(t.value);
            else set.delete(t.value);
            item.ingredientes_excluidos = [...set];
            renderDraftItems();
            return;
        }
        if (t.matches("[data-item-termino]")) {
            const idx = Number(t.dataset.itemTermino);
            if (draftItems[idx]) {
                draftItems[idx].termino_coccion = t.value;
                renderDraftItems();
            }
        }
    });

    filterBtns.forEach((btn) => btn.addEventListener("click", () => {
        filterBtns.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        activeFilter = btn.dataset.filter || "all";
        if (activeFilter === "all") {
            activeStatusFilter = "all";
        }
        renderOrders();
    }));

    ordersStatusStats?.addEventListener("click", (e) => {
        const statBtn = e.target.closest("[data-status-filter]");
        if (!statBtn) return;
        const targetSt = statBtn.dataset.statusFilter || "all";
        activeStatusFilter = activeStatusFilter === targetSt ? "all" : targetSt;
        renderOrders();
    });

    searchInput?.addEventListener("input", () => {
        searchQuery = searchInput.value;
        renderOrders();
    });

    ordersCardsGrid?.addEventListener("click", (e) => {
        const deliverBtn = e.target.closest("[data-order-deliver]");
        if (deliverBtn) {
            e.stopPropagation();
            return entregarPedido(deliverBtn.dataset.orderDeliver);
        }
        const editBtn = e.target.closest("[data-order-edit]");
        if (editBtn) {
            e.stopPropagation();
            return editarPedido(editBtn.dataset.orderEdit);
        }
        const delBtn = e.target.closest("[data-order-delete]");
        if (delBtn) {
            e.stopPropagation();
            return cancelarPedido(delBtn.dataset.orderDelete);
        }
        const toggleEl = e.target.closest("[data-toggle-order]");
        if (toggleEl) {
            const idStr = String(toggleEl.dataset.toggleOrder);
            if (expandedOrderIds.has(idStr)) {
                expandedOrderIds.delete(idStr);
            } else {
                expandedOrderIds.add(idStr);
            }
            renderOrders();
        }
    });

    document.getElementById("btnNotifications")?.addEventListener("click", verNotificaciones);

    window.addEventListener("requesty-data-sync", (ev) => {
        const mod = String(ev?.detail?.modulo || "");
        const recargarCat = mod.includes("productos") || mod.includes("inventario");
        if (!document.hidden) {
            if (recargarCat) {
                productosCache = [];
            }
            cargarTodo(false);
        }
    });

    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) cargarTodo(false);
    });

    if (window.RequestyAPI.leerSesion()) {
        cargarTodo(true);
    } else {
        window.addEventListener("requesty-sesion-lista", () => cargarTodo(true), { once: true });
    }
    window.setInterval(() => {
        if (!document.hidden) cargarTodo(false);
    }, 8000);
})();
