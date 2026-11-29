// Gestión y Toma de Pedidos en 2 Pasos (1. Cuestionario Mesa/Cliente -> 2. Menú con Imágenes, Extras y Cosas para Remover)
// Conectado 100% a PostgreSQL (api/pedidos, api/mesas, api/productos, api/notificaciones) - Cero localStorage/sessionStorage
(function () {
    const ordersTbody = document.getElementById("ordersTbody");
    const searchInput = document.getElementById("searchInput");
    const filterBtns = document.querySelectorAll(".tab-btn");
    const btnNewOrder = document.getElementById("btnNewOrder");
    const btnScrollToHistory = document.getElementById("btnScrollToHistory");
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
    const menuCatalogSearch = document.getElementById("menuCatalogSearch");

    if (!ordersTbody) return;

    let ordersData = [];
    let mesasCache = [];
    let productosCache = [];
    let draftItems = [];
    let activeFilter = "all";
    let searchQuery = "";
    let currentWizardStep = 1;
    let menuCategoryFilter = "Todas";
    let menuSearchQuery = "";

    const imagenesFallback = [
        "img/tarjeta/bandeja-paisa.jpg",
        "img/tarjeta/caldo-de-costilla.jpg",
        "img/tarjeta/huevos-pericos.jpg",
        "img/tarjeta/jugo-de-mora.jpg"
    ];

    const extrasSugeridosBase = [
        { nombre: "Queso cheddar", costo_extra: 3000 },
        { nombre: "Huevo extra", costo_extra: 2500 },
        { nombre: "Tocineta", costo_extra: 4000 },
        { nombre: "Aguacate", costo_extra: 3500 },
        { nombre: "Carne de res", costo_extra: 6000 },
        { nombre: "Cebolla caramelizada", costo_extra: 2000 }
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
        if (!lista.length && prod?.descripcion) {
            String(prod.descripcion)
                .split(/[, y]+/i)
                .map((s) => s.trim())
                .filter((s) => s.length >= 3 && s.length <= 40)
                .forEach((s) => {
                    if (!lista.includes(s)) lista.push(s);
                });
        }
        return lista;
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
            LISTO: "Listo para servir",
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

    function renderOrders() {
        const filtered = ordersData.filter((order) => {
            const canal = detectarCanal(order);
            const destino = order.numero_mesa ? `Mesa ${order.numero_mesa}` : (order.observaciones || "Mostrador");
            const searchable = `#${order.id_pedido} ${destino} ${order.cliente_nombre || ""} ${formatOrderItems(order.items)}`.toLocaleLowerCase("es");
            return (activeFilter === "all" || canal === activeFilter) && searchable.includes(searchQuery.toLocaleLowerCase("es"));
        });

        if (!filtered.length) {
            ordersTbody.innerHTML = '<tr><td colspan="8" class="orders-empty">No se encontraron pedidos registrados.</td></tr>';
            return;
        }

        const sesion = window.RequestyAPI.leerSesion();
        const rol = String(sesion?.rol || "").toUpperCase();
        const puedeEntregar = ["MESERO", "ADMIN"].includes(rol);

        ordersTbody.innerHTML = filtered.map((order) => {
            const canal = detectarCanal(order);
            const st = String(order.estado || "PENDIENTE").toUpperCase();
            const destino = order.numero_mesa
                ? `Mesa ${order.numero_mesa}${order.cliente_nombre ? ` · ${order.cliente_nombre}` : ""}`
                : `${order.observaciones || "Para Llevar"}${order.cliente_nombre ? ` · ${order.cliente_nombre}` : ""}`;
            const hora = new Date(order.fecha_hora).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" });
            const btnEntregar = (puedeEntregar && st === "LISTO")
                ? `<button class="action-btn deliver" type="button" data-order-deliver="${Number(order.id_pedido)}" title="Entregar pedido">Entregar</button>`
                : "";
            const editable = st === "PENDIENTE";
            const cancelable = !["PAGADO", "CANCELADO"].includes(st);
            return `<tr>
                <td class="id-col">#${Number(order.id_pedido)}</td>
                <td>${esc(destino)}</td>
                <td><span class="badge-channel"><i class="fa-solid ${iconCanal(canal)}"></i> ${esc(canal)}</span></td>
                <td>${esc(hora)}</td>
                <td class="order-items-summary">${esc(formatOrderItems(order.items))}</td>
                <td class="price-col">${formatCurrency(order.total)}</td>
                <td><span class="badge-status ${claseEstado(st)}">${esc(etiquetaEstado(st))}</span></td>
                <td class="text-right">
                    ${btnEntregar}
                    ${editable ? `<button class="action-btn edit" type="button" data-order-edit="${Number(order.id_pedido)}" title="Editar pedido"><i class="fa-regular fa-pen-to-square"></i></button>` : ""}
                    ${cancelable ? `<button class="action-btn delete" type="button" data-order-delete="${Number(order.id_pedido)}" title="Cancelar pedido"><i class="fa-regular fa-trash-can"></i></button>` : ""}
                </td>
            </tr>`;
        }).join("");
    }

    function actualizarResumenContextoPaso2() {
        const canal = channelSelect?.value || "Mesa";
        const summaryTableText = document.getElementById("summaryTableText");
        const summaryCustomerText = document.getElementById("summaryCustomerText");
        const summaryEmailPill = document.getElementById("summaryEmailPill");
        const summaryEmailText = document.getElementById("summaryEmailText");
        const summaryChannelPill = document.getElementById("summaryChannelPill");

        if (summaryTableText) {
            if (canal === "Mesa") {
                const mesaObj = mesasCache.find((m) => String(m.id_mesa) === String(tableInput.value));
                const numMesa = mesaObj ? mesaObj.numero_mesa : (tableInput.value || "—");
                summaryTableText.textContent = `Mesa ${numMesa}`;
                if (summaryChannelPill) {
                    summaryChannelPill.innerHTML = `<i class="fa-solid fa-chair"></i> <strong id="summaryTableText">Mesa ${esc(numMesa)}</strong>`;
                }
            } else if (canal === "Domicilio") {
                const dir = destinationInput?.value.trim() || "Domicilio";
                if (summaryChannelPill) {
                    summaryChannelPill.innerHTML = `<i class="fa-solid fa-motorcycle"></i> <strong id="summaryTableText">Domicilio: ${esc(dir)}</strong>`;
                }
            } else {
                if (summaryChannelPill) {
                    summaryChannelPill.innerHTML = `<i class="fa-solid fa-bag-shopping"></i> <strong id="summaryTableText">Para Llevar</strong>`;
                }
            }
        }

        if (summaryCustomerText) {
            summaryCustomerText.textContent = customerNameInput?.value.trim() || "Cliente en sala";
        }
        const correo = customerEmailInput?.value.trim() || "";
        if (summaryEmailPill && summaryEmailText) {
            summaryEmailPill.hidden = !correo;
            summaryEmailText.textContent = correo;
        }
    }

    function validarCuestionarioPaso1() {
        if (step1ErrorMsg) step1ErrorMsg.textContent = "";
        const canal = channelSelect?.value || "Mesa";

        if (canal === "Mesa" && !tableInput?.value) {
            if (step1ErrorMsg) step1ErrorMsg.textContent = "Por favor selecciona una mesa en el cuestionario antes de continuar al menú.";
            tableInput?.focus();
            return false;
        }

        if (canal === "Domicilio" && !destinationInput?.value.trim()) {
            if (step1ErrorMsg) step1ErrorMsg.textContent = "Por favor ingresa la dirección de entrega del domicilio antes de continuar.";
            destinationInput?.focus();
            return false;
        }

        if (!customerNameInput?.value.trim()) {
            const opt = tableInput?.selectedOptions?.[0];
            if (opt?.dataset?.clienteNombre) {
                customerNameInput.value = opt.dataset.clienteNombre;
            }
        }

        if (!customerNameInput?.value.trim()) {
            if (step1ErrorMsg) step1ErrorMsg.textContent = "Por favor escribe el nombre del cliente para continuar al menú.";
            customerNameInput?.focus();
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
            visualTablesPicker.innerHTML = `<p class="empty-tables-notice">No hay mesas ${esMesero ? "ocupadas" : "registradas"} disponibles.</p>`;
            return;
        }

        visualTablesPicker.innerHTML = lista.map((m) => {
            const selected = String(tableInput.value) === String(m.id_mesa);
            const ocupada = String(m.estado).toUpperCase() === "OCUPADA";
            const clienteLbl = m.cliente_nombre ? esc(m.cliente_nombre) : (ocupada ? "Ocupada" : "Disponible");
            return `<button type="button" class="visual-table-card ${selected ? "selected" : ""} ${ocupada ? "is-occupied" : "is-free"}" data-pick-table="${Number(m.id_mesa)}">
                <div class="vtable-top">
                    <span class="vtable-num"><i class="fa-solid fa-chair"></i> Mesa ${Number(m.numero_mesa)}</span>
                    <span class="vtable-dot"></span>
                </div>
                <small class="vtable-meta">${clienteLbl} · Cap. ${Number(m.capacidad || 4)}</small>
            </button>`;
        }).join("");
    }

    function cargarMesasSelect(idMesaPre = "") {
        const rol = String(window.RequestyAPI.leerSesion()?.rol || "").toUpperCase();
        const esMesero = rol === "MESERO";
        const lista = mesasCache.filter((m) => !esMesero || m.estado === "OCUPADA");
        tableInput.innerHTML = `<option value="">${esMesero ? "Selecciona mesa ocupada..." : "Selecciona una mesa..."}</option>` +
            lista.map((m) => `<option value="${Number(m.id_mesa)}" data-numero-mesa="${Number(m.numero_mesa)}" data-cliente-nombre="${esc(m.cliente_nombre || "")}" data-cliente-correo="${esc(m.cliente_correo || "")}">Mesa ${Number(m.numero_mesa)} · ${esc(m.estado)}${m.cliente_nombre ? ` · ${esc(m.cliente_nombre)}` : ""}</option>`).join("");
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
        if (nombreMesa && (sobrescribir || !customerNameInput.value.trim())) {
            customerNameInput.value = nombreMesa;
        }
        if (correoMesa && (sobrescribir || !customerEmailInput.value.trim())) {
            customerEmailInput.value = correoMesa;
        }
    }

    function cargarProductosSelect() {
        if (!productSelect) return;
        productSelect.innerHTML = '<option value="">Selecciona un producto...</option>' +
            productosCache.map((p) => {
                const ok = Boolean(p.disponible_stock);
                return `<option value="${Number(p.id_producto)}" ${ok ? "" : "disabled"}>${esc(p.nombre)} · ${formatCurrency(p.precio)}${ok ? "" : " (Sin stock)"}</option>`;
            }).join("");
        const btnAdd = document.getElementById("btnAddProduct");
        if (btnAdd) btnAdd.disabled = !productSelect.value;
    }

    function renderizarCategoriasMenuPedido() {
        if (!menuCatalogCategories) return;
        const categorias = [...new Set(productosCache.map((p) => p.categoria).filter(Boolean))];
        const todas = ["Todas", ...categorias];
        if (!todas.includes(menuCategoryFilter)) menuCategoryFilter = "Todas";

        menuCatalogCategories.innerHTML = todas.map((cat) => {
            const activa = cat === menuCategoryFilter;
            return `<button type="button" class="menu-cat-pill ${activa ? "active" : ""}" data-menu-cat="${esc(cat)}">
                ${esc(cat)}
            </button>`;
        }).join("");
    }

    function renderizarCatalogoMenuPedido() {
        if (!menuCatalogGrid) return;
        renderizarCategoriasMenuPedido();

        const visibles = productosCache.filter((p) => {
            const catOk = menuCategoryFilter === "Todas" || p.categoria === menuCategoryFilter;
            const ingList = obtenerIngredientesBaseProducto(p).join(" ");
            const texto = `${p.nombre || ""} ${p.categoria || ""} ${p.descripcion || ""} ${ingList}`.toLocaleLowerCase("es");
            return catOk && texto.includes(menuSearchQuery.toLocaleLowerCase("es"));
        });

        if (!visibles.length) {
            menuCatalogGrid.innerHTML = `<div class="menu-catalog-empty">
                <i class="fa-solid fa-magnifying-glass"></i>
                <p>No se encontraron platos con ese filtro.</p>
            </div>`;
            return;
        }

        menuCatalogGrid.innerHTML = visibles.map((prod, idx) => {
            const disponible = Boolean(prod.disponible_stock);
            const imgUrl = obtenerImagenProducto(prod, idx);
            const ingredientes = obtenerIngredientesBaseProducto(prod);
            const enCarritoIdx = draftItems.findIndex((i) => Number(i.id_producto) === Number(prod.id_producto));
            const enCarritoItem = enCarritoIdx >= 0 ? draftItems[enCarritoIdx] : null;
            const agotados = Array.isArray(prod.ingredientes_agotados) ? prod.ingredientes_agotados : [];

            return `<article class="menu-order-card ${disponible ? "" : "is-out-of-stock"} ${enCarritoItem ? "in-order" : ""}">
                <div class="menu-order-card-media">
                    <img src="${esc(imgUrl)}" alt="${esc(prod.nombre)}" class="menu-order-card-img" loading="lazy">
                    <span class="menu-order-cat-badge">${esc(prod.categoria || "Especialidad")}</span>
                    ${enCarritoItem ? `<span class="menu-order-qty-badge"><i class="fa-solid fa-check"></i> ${Number(enCarritoItem.cantidad)} en pedido</span>` : ""}
                </div>
                <div class="menu-order-card-body">
                    <div class="menu-order-card-title-row">
                        <h4>${esc(prod.nombre)}</h4>
                        <strong class="menu-order-card-price">${formatCurrency(prod.precio)}</strong>
                    </div>
                    <p class="menu-order-card-ing">
                        <strong>Ingredientes:</strong> ${esc(ingredientes.length ? ingredientes.join(", ") : (prod.descripcion || "Receta de la casa"))}
                    </p>
                    ${!disponible ? `<p class="menu-order-stock-alert"><i class="fa-solid fa-circle-exclamation"></i> Sin stock${agotados.length ? `: ${esc(agotados.join(", "))}` : ""}</p>` : ""}
                    <div class="menu-order-card-actions">
                        <button type="button" class="btn-add-from-menu ${disponible ? "" : "disabled"}" data-menu-add="${Number(prod.id_producto)}" ${disponible ? "" : "disabled"}>
                            <i class="fa-solid fa-plus"></i> ${enCarritoItem ? "Agregar otra unidad" : "Agregar al pedido"}
                        </button>
                        ${enCarritoItem ? `<button type="button" class="btn-focus-customize" data-menu-customize="${enCarritoIdx}" title="Ajustar extras y cosas por remover">
                            <i class="fa-solid fa-sliders"></i> Personalizar
                        </button>` : ""}
                    </div>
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
            existente.optionsOpen = true;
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
                optionsOpen: true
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

    function obtenerOpcionesExtrasParaItem(item) {
        const mapa = new Map();
        (item.receta || []).forEach((r) => {
            if (r?.nombre) {
                mapa.set(r.nombre.toLowerCase(), {
                    id_ingrediente: r.id_ingrediente || null,
                    nombre: r.nombre,
                    costo_extra: 3000
                });
            }
        });
        extrasSugeridosBase.forEach((eb) => {
            if (!mapa.has(eb.nombre.toLowerCase())) {
                mapa.set(eb.nombre.toLowerCase(), {
                    id_ingrediente: null,
                    nombre: eb.nombre,
                    costo_extra: eb.costo_extra
                });
            }
        });
        return [...mapa.values()];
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
            (item.ingredientes_excluidos || []).forEach((ex) => {
                if (ex && !baseIngs.includes(ex)) baseIngs.push(ex);
            });

            const extrasSugeridos = obtenerOpcionesExtrasParaItem(item);
            const excluidosActivos = item.ingredientes_excluidos || [];
            const extrasActivos = item.extras || [];

            const badgesResumen = [
                ...excluidosActivos.map((ex) => `<span class="adj-chip adj-remove"><i class="fa-solid fa-minus"></i> Sin ${esc(ex)}</span>`),
                ...extrasActivos.map((ext) => `<span class="adj-chip adj-extra"><i class="fa-solid fa-plus"></i> ${esc(ext.nombre)} ×${Number(ext.cantidad || 1)} (${formatCurrency(Number(ext.costo_extra ?? ext.precio ?? 0) * Number(ext.cantidad || 1))})</span>`),
                ...(item.termino_coccion ? [`<span class="adj-chip adj-note"><i class="fa-solid fa-fire-burner"></i> ${esc(item.termino_coccion)}</span>`] : []),
                ...(item.observaciones ? [`<span class="adj-chip adj-note"><i class="fa-regular fa-comment-dots"></i> ${esc(item.observaciones)}</span>`] : [])
            ].join("");

            return `<article class="cart-item-card" id="cart-item-row-${idx}">
                <div class="cart-item-main">
                    <img src="${esc(imgUrl)}" alt="${esc(item.nombre)}" class="cart-item-thumb">
                    <div class="cart-item-info">
                        <div class="cart-item-title-row">
                            <h4>${esc(item.nombre)}</h4>
                            <button type="button" class="cart-item-remove-btn" data-item-del="${idx}" title="Quitar producto del pedido">
                                <i class="fa-regular fa-trash-can"></i>
                            </button>
                        </div>
                        <span class="cart-item-unit-price">${formatCurrency(item.precio)} c/u</span>
                        ${badgesResumen ? `<div class="cart-item-adjustments-summary">${badgesResumen}</div>` : ""}
                        <div class="cart-item-controls-row">
                            <div class="qty-stepper">
                                <button type="button" class="qty-step-btn" data-item-step-minus="${idx}" aria-label="Disminuir">-</button>
                                <input type="number" min="1" max="99" value="${Number(item.cantidad)}" data-item-qty="${idx}" aria-label="Cantidad">
                                <button type="button" class="qty-step-btn" data-item-step-plus="${idx}" aria-label="Aumentar">+</button>
                            </div>
                            <button type="button" class="btn-toggle-details ${item.optionsOpen ? "open" : ""}" data-item-opts="${idx}">
                                <i class="fa-solid fa-sliders"></i>
                                <span>${item.optionsOpen ? "Ocultar detalles" : "Ajustar detalles"}</span>
                            </button>
                            <strong class="cart-item-line-total" data-line-total="${idx}">${formatCurrency(totalItem(item))}</strong>
                        </div>
                    </div>
                </div>

                ${item.optionsOpen ? `<div class="cart-item-details-drawer">
                    <!-- 1. COSAS PARA REMOVER (QUITAR INGREDIENTES) -->
                    <div class="detail-box detail-box-remove">
                        <div class="detail-box-header">
                            <strong><i class="fa-solid fa-circle-minus"></i> Cosas para remover (Quitar del plato)</strong>
                            <small>Marca lo que el cliente NO desea</small>
                        </div>
                        <div class="remove-ingredients-chips">
                            ${baseIngs.length ? baseIngs.map((ingName) => {
                                const checked = excluidosActivos.includes(ingName);
                                return `<label class="remove-chip-label ${checked ? "is-removed" : ""}">
                                    <input type="checkbox" data-item-exclude="${idx}" value="${esc(ingName)}" ${checked ? "checked" : ""}>
                                    <span>Sin ${esc(ingName)}</span>
                                </label>`;
                            }).join("") : '<span class="muted-hint">Escribe abajo cualquier ingrediente que desees remover.</span>'}
                        </div>
                        <div class="custom-remove-inline">
                            <input type="text" maxlength="60" data-custom-remove-input="${idx}" placeholder="Quitar otro ingrediente (ej. Cebolla, Salsa, Sal...)">
                            <button type="button" class="btn-inline-remove" data-custom-remove-add="${idx}">
                                <i class="fa-solid fa-minus"></i> Remover
                            </button>
                        </div>
                    </div>

                    <!-- 2. COSAS EXTRA (ADICIONALES / PORCIONES EXTRA) -->
                    <div class="detail-box detail-box-extra">
                        <div class="detail-box-header">
                            <strong><i class="fa-solid fa-circle-plus"></i> Cosas extra (Agregar adicionales)</strong>
                            <small>Toca un extra rápido o agrega uno personalizado</small>
                        </div>
                        <div class="quick-extras-chips">
                            ${extrasSugeridos.map((ext) => `<button type="button" class="btn-quick-extra" data-quick-extra-add="${idx}" data-extra-nombre="${esc(ext.nombre)}" data-extra-costo="${Number(ext.costo_extra)}" data-extra-id="${ext.id_ingrediente || ""}">
                                <i class="fa-solid fa-plus"></i> ${esc(ext.nombre)} <span>+${formatCurrency(ext.costo_extra)}</span>
                            </button>`).join("")}
                        </div>

                        <div class="custom-extra-grid">
                            <input type="text" maxlength="60" data-extra-custom-name="${idx}" placeholder="Otro extra (ej. Queso extra)">
                            <input type="number" min="1" max="20" value="1" data-extra-custom-qty="${idx}" title="Cantidad" aria-label="Cantidad extra">
                            <input type="number" min="0" step="500" value="3000" data-extra-custom-price="${idx}" title="Precio unitario" aria-label="Precio extra">
                            <button type="button" class="btn-inline-extra" data-extra-custom-add="${idx}">
                                <i class="fa-solid fa-plus"></i> Agregar
                            </button>
                        </div>

                        ${extrasActivos.length ? `<ul class="active-extras-list">
                            ${extrasActivos.map((ext, eIdx) => {
                                const unitCost = Number(ext.costo_extra ?? ext.precio ?? 0);
                                const cant = Number(ext.cantidad || 1);
                                return `<li class="active-extra-item">
                                    <span><i class="fa-solid fa-check"></i> <strong>${esc(ext.nombre)}</strong> × ${cant} (${formatCurrency(unitCost)} c/u)</span>
                                    <div class="active-extra-right">
                                        <strong>+${formatCurrency(unitCost * cant)}</strong>
                                        <button type="button" class="btn-del-extra" data-extra-remove="${idx}" data-extra-index="${eIdx}" title="Quitar extra">&times;</button>
                                    </div>
                                </li>`;
                            }).join("")}
                        </ul>` : ""}
                    </div>

                    <!-- 3. TÉRMINO / PREPARACIÓN Y NOTAS DE COCINA -->
                    <div class="detail-box detail-box-notes">
                        <div class="form-row">
                            <div class="form-group">
                                <label>Término / Preparación</label>
                                <input type="text" data-item-termino="${idx}" value="${esc(item.termino_coccion || "")}" placeholder="Ej. Término medio, 3/4, En leche...">
                            </div>
                            <div class="form-group">
                                <label>Notas especiales para cocina</label>
                                <input type="text" data-item-obs="${idx}" value="${esc(item.observaciones || "")}" placeholder="Ej. Salsa aparte, bien caliente...">
                            </div>
                        </div>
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
        orderIdInput.value = "Automático (PostgreSQL)";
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
                    optionsOpen: true
                });
            }
        }
        renderDraftItems();
        renderizarCatalogoMenuPedido();
        document.getElementById("orderCartMessage").textContent = "";
        if (step1ErrorMsg) {
            step1ErrorMsg.textContent = preselectProdId
                ? "Plato preseleccionado listo. Completa primero la mesa y los datos del cliente para pasar al menú y ajustar detalles."
                : "";
        }
        irAPaso(1);
        orderModal.classList.add("active");
    }

    function editarPedido(idPedido) {
        const order = ordersData.find((o) => Number(o.id_pedido) === Number(idPedido));
        if (!order) return;
        orderForm.reset();
        editOrderId.value = String(order.id_pedido);
        modalTitle.textContent = `Editar Pedido #${order.id_pedido}`;
        orderIdInput.value = `#${order.id_pedido}`;
        statusSelect.value = order.estado;
        statusSelect.disabled = false;
        const canal = detectarCanal(order);
        channelSelect.value = canal;
        actualizarDestino();
        cargarMesasSelect(order.id_mesa || "");
        cargarProductosSelect();
        customerNameInput.value = order.cliente_nombre || "Cliente en mesa";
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
                optionsOpen: true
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
            msgEl.textContent = "Selecciona al menos un producto del menú con imágenes antes de confirmar el pedido.";
            return;
        }

        const canal = channelSelect.value;
        const idMesa = canal === "Mesa" && tableInput.value ? Number(tableInput.value) : null;
        if (canal === "Mesa" && !idMesa) {
            msgEl.textContent = "Selecciona una mesa para el pedido.";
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
                    observaciones: obs,
                    items: itemsPayload
                });
                const orig = ordersData.find((o) => Number(o.id_pedido) === idPed);
                if (orig && statusSelect.value !== orig.estado && statusSelect.value !== "PENDIENTE") {
                    await window.RequestyAPI.post("api/pedidos", { id_pedido: idPed, estado: statusSelect.value });
                }
                document.getElementById("pedido-notificacion").textContent = `Pedido #${idPed} actualizado correctamente.`;
            } else {
                const resCreated = await window.RequestyAPI.post("api/pedidos", {
                    id_mesa: idMesa,
                    cliente_nombre: customerNameInput.value.trim() || null,
                    cliente_correo: customerEmailInput.value.trim().toLowerCase() || null,
                    observaciones: obs,
                    items: itemsPayload
                });
                const nuevoId = resCreated?.pedido?.id_pedido || "";
                document.getElementById("pedido-notificacion").textContent = `Pedido ${nuevoId ? `#${nuevoId}` : ""} registrado y enviado a cocina.`;
            }
            abrirNuevoPedido();
            await cargarTodo(false);
            document.getElementById("ordersHistorySection")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        } catch (err) {
            msgEl.textContent = err.message || "No se pudo guardar el pedido.";
        }
    }

    async function entregarPedido(idPedido) {
        try {
            await window.RequestyAPI.post("api/pedidos", { id_pedido: Number(idPedido), estado: "ENTREGADO" });
            document.getElementById("pedido-notificacion").textContent = `Pedido #${idPedido} entregado al cliente.`;
            await cargarTodo(false);
        } catch (err) {
            document.getElementById("pedido-notificacion").textContent = err.message || "No se pudo entregar el pedido.";
        }
    }

    async function cancelarPedido(idPedido) {
        if (!window.confirm(`¿Cancelar lógicamente el pedido #${idPedido}?`)) return;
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
                notifEl.textContent = "Sin notificaciones nuevas pendientes.";
                return;
            }
            notifEl.textContent = lista.map((n) => `• ${n.mensaje}`).slice(0, 3).join(" | ");
            await window.RequestyAPI.put("api/notificaciones", { todas: true });
        } catch {
            notifEl.textContent = "Los cambios de estado de tus pedidos aparecerán aquí.";
        }
    }

    let initializedWizard = false;
    async function cargarTodo(allowResetWizard = true) {
        try {
            const [resPed, resMesas, resProd] = await Promise.all([
                window.RequestyAPI.get("api/pedidos"),
                window.RequestyAPI.get("api/mesas"),
                window.RequestyAPI.get("api/productos")
            ]);
            ordersData = Array.isArray(resPed?.pedidos) ? resPed.pedidos : [];
            mesasCache = Array.isArray(resMesas?.mesas) ? resMesas.mesas : [];
            productosCache = Array.isArray(resProd?.productos) ? resProd.productos : [];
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
        } catch (err) {
            document.getElementById("pedido-notificacion").textContent = err.message || "Error al consultar pedidos.";
        }
    }

    // Listeners Paso 1 y Navegación del Wizard
    btnNewOrder?.addEventListener("click", () => {
        abrirNuevoPedido();
        orderModal?.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    btnScrollToHistory?.addEventListener("click", () => {
        document.getElementById("ordersHistorySection")?.scrollIntoView({ behavior: "smooth", block: "start" });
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

    // Listeners Catálogo Visual del Menú en Paso 2
    menuCatalogCategories?.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-menu-cat]");
        if (!btn) return;
        menuCategoryFilter = btn.dataset.menuCat || "Todas";
        renderizarCatalogoMenuPedido();
    });

    menuCatalogSearch?.addEventListener("input", () => {
        menuSearchQuery = menuCatalogSearch.value.trim();
        renderizarCatalogoMenuPedido();
    });

    menuCatalogGrid?.addEventListener("click", (e) => {
        const btnAdd = e.target.closest("[data-menu-add]");
        if (btnAdd) {
            agregarProductoAlBorrador(Number(btnAdd.dataset.menuAdd), 1);
            return;
        }
        const btnCust = e.target.closest("[data-menu-customize]");
        if (btnCust) {
            const idx = Number(btnCust.dataset.menuCustomize);
            if (draftItems[idx]) {
                draftItems[idx].optionsOpen = true;
                renderDraftItems();
                document.getElementById(`cart-item-row-${idx}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }
        }
    });

    // Selector auxiliar compatible
    productSelect?.addEventListener("change", () => {
        const btnAdd = document.getElementById("btnAddProduct");
        if (btnAdd) btnAdd.disabled = !productSelect.value;
    });

    document.getElementById("btnAddProduct")?.addEventListener("click", () => {
        const idProd = Number(productSelect.value);
        if (!idProd) return;
        agregarProductoAlBorrador(idProd, 1);
        productSelect.value = "";
    });

    // Listeners Carrito y Personalización (Extras y Cosas para Remover)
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
            if (draftItems[idx] && draftItems[idx].cantidad > 1) {
                draftItems[idx].cantidad -= 1;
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

        // Agregar cosa personalizada para remover
        const btnCustomRemove = e.target.closest("[data-custom-remove-add]");
        if (btnCustomRemove) {
            const idx = Number(btnCustomRemove.dataset.customRemoveAdd);
            const input = orderCartItems.querySelector(`[data-custom-remove-input="${idx}"]`);
            const val = String(input?.value || "").trim().replace(/^sin\s+/i, "");
            if (val && draftItems[idx]) {
                if (!draftItems[idx].ingredientes_excluidos.includes(val)) {
                    draftItems[idx].ingredientes_excluidos.push(val);
                }
                if (!draftItems[idx].ingredientes_base.includes(val)) {
                    draftItems[idx].ingredientes_base.push(val);
                }
                input.value = "";
                renderDraftItems();
            }
            return;
        }

        // Agregar extra sugerido con 1 clic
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

        // Agregar extra personalizado
        const btnCustomExtra = e.target.closest("[data-extra-custom-add]");
        if (btnCustomExtra) {
            const idx = Number(btnCustomExtra.dataset.extraCustomAdd);
            const nameInput = orderCartItems.querySelector(`[data-extra-custom-name="${idx}"]`);
            const qtyInput = orderCartItems.querySelector(`[data-extra-custom-qty="${idx}"]`);
            const priceInput = orderCartItems.querySelector(`[data-extra-custom-price="${idx}"]`);
            const nombre = String(nameInput?.value || "").trim();
            const cantidad = Math.max(1, Math.min(20, Number(qtyInput?.value) || 1));
            const costoExtra = Math.max(0, Number(priceInput?.value) || 0);
            if (!nombre) {
                document.getElementById("orderCartMessage").textContent = "Escribe el nombre del adicional o extra antes de agregarlo.";
                nameInput?.focus();
                return;
            }
            if (draftItems[idx]) {
                const existente = draftItems[idx].extras.find((ex) => ex.nombre.toLowerCase() === nombre.toLowerCase());
                if (existente) {
                    existente.cantidad = Number(existente.cantidad || 1) + cantidad;
                    existente.costo_extra = costoExtra;
                } else {
                    draftItems[idx].extras.push({
                        id_ingrediente: null,
                        nombre,
                        cantidad,
                        costo_extra: costoExtra
                    });
                }
                document.getElementById("orderCartMessage").textContent = "";
                renderDraftItems();
            }
            return;
        }

        // Quitar un extra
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
        }
        if (t.matches("[data-item-termino]")) {
            const idx = Number(t.dataset.itemTermino);
            if (draftItems[idx]) draftItems[idx].termino_coccion = t.value;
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
        }
    });

    filterBtns.forEach((btn) => btn.addEventListener("click", () => {
        filterBtns.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        activeFilter = btn.dataset.filter || "all";
        renderOrders();
    }));

    searchInput?.addEventListener("input", () => {
        searchQuery = searchInput.value;
        renderOrders();
    });

    ordersTbody.addEventListener("click", (e) => {
        const deliverBtn = e.target.closest("[data-order-deliver]");
        if (deliverBtn) return entregarPedido(deliverBtn.dataset.orderDeliver);
        const editBtn = e.target.closest("[data-order-edit]");
        if (editBtn) return editarPedido(editBtn.dataset.orderEdit);
        const delBtn = e.target.closest("[data-order-delete]");
        if (delBtn) return cancelarPedido(delBtn.dataset.orderDelete);
    });

    document.getElementById("btnNotifications")?.addEventListener("click", verNotificaciones);

    if (window.RequestyAPI.leerSesion()) {
        cargarTodo(true);
    } else {
        window.addEventListener("requesty-sesion-lista", () => cargarTodo(true), { once: true });
    }
    window.setInterval(() => cargarTodo(false), 12000);
})();
