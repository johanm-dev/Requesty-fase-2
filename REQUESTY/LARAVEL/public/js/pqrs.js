// Módulo PQRS conectado 100% a PostgreSQL (api/pqrs, api/clientes, api/pedidos)
(function () {
    const form = document.getElementById("form-pqrs");
    const selectCliente = document.getElementById("id_cliente");
    const wrapDatosCliente = document.getElementById("pqrs-datos-cliente-wrap");
    const inputNombreCliente = document.getElementById("cliente_nombre");
    const inputTelCliente = document.getElementById("cliente_telefono");
    const inputCorreoCliente = document.getElementById("cliente_correo");
    const selectPedido = document.getElementById("id_pedido");
    const mensaje = document.getElementById("pqrs-mensaje");
    const listaContenedor = document.getElementById("lista-pqrs-propios");

    if (!form) return;

    inputNombreCliente?.addEventListener("input", () => {
        const limpio = inputNombreCliente.value.replace(/[^A-Za-zÁÉÍÓÚáéíóúÑñÜü\s'.-]/g, "");
        if (inputNombreCliente.value !== limpio) inputNombreCliente.value = limpio;
    });
    inputTelCliente?.addEventListener("input", () => {
        const limpio = inputTelCliente.value.replace(/[^\d+]/g, "");
        if (inputTelCliente.value !== limpio) inputTelCliente.value = limpio;
    });
    selectCliente?.addEventListener("change", () => {
        if (wrapDatosCliente) {
            wrapDatosCliente.hidden = selectCliente.value !== "__nuevo__";
        }
    });

    function mostrarMensaje(texto, esError = false) {
        if (!mensaje) return;
        mensaje.textContent = texto;
        mensaje.style.color = esError ? "#b91c1c" : "#15803d";
    }

    let inicializadoBootPqrs = false;

    async function cargarDatos() {
        try {
            const sesion = window.RequestyAPI.leerSesion() || await window.RequestyAPI.cargarSesion();
            const rol = String(sesion?.rol || "").toUpperCase();
            const boot = !inicializadoBootPqrs ? window.RequestyAPI?.leerBootPayload?.() : null;
            inicializadoBootPqrs = true;

            if (rol === "CLIENTE") {
                if (wrapDatosCliente) wrapDatosCliente.hidden = false;
                if (inputNombreCliente) inputNombreCliente.value = String(sesion?.nombre || "");
                if (inputCorreoCliente && !inputCorreoCliente.value) inputCorreoCliente.value = String(sesion?.correo || "");
            } else {
                const clientes = Array.isArray(boot?.clientes)
                    ? boot.clientes
                    : ((await window.RequestyAPI.get("api/clientes", null, { silent: true }))?.clientes || []);
                if (selectCliente) {
                    selectCliente.innerHTML = '<option value="" disabled selected>Selecciona un cliente</option>' +
                        '<option value="__nuevo__">+ Registrar datos del cliente</option>' +
                        clientes.map((c) => {
                            const contacto = [c.telefono, c.correo].filter(Boolean).map((v) => window.RequestyAPI.escaparHTML(v)).join(" · ");
                            return `<option value="${Number(c.id_cliente)}">${window.RequestyAPI.escaparHTML(c.nombre)}${contacto ? ` (${contacto})` : ""}</option>`;
                        }).join("");
                }
            }

            try {
                const pedidos = Array.isArray(boot?.pedidos)
                    ? boot.pedidos
                    : ((await window.RequestyAPI.get("api/pedidos", null, { silent: true }))?.pedidos || []);
                if (selectPedido) {
                    selectPedido.innerHTML = '<option value="">Ninguno</option>' +
                        pedidos.map((p) => `<option value="${Number(p.id_pedido)}">Pedido #${Number(p.id_pedido)} · $${Number(p.total || 0).toLocaleString("es-CO")} (${window.RequestyAPI.escaparHTML(p.estado)})</option>`).join("");
                }
            } catch {
                // Opcional si el usuario aún no tiene pedidos
            }

            await cargarListaPqrs(Array.isArray(boot?.pqrs) ? boot.pqrs : null);
        } catch (err) {
            mostrarMensaje(err.message || "No se pudieron cargar los datos de PQRS.", true);
        }
    }

    async function cargarListaPqrs(listaPrecargada = null) {
        if (!listaContenedor) return;
        try {
            const lista = Array.isArray(listaPrecargada)
                ? listaPrecargada
                : ((await window.RequestyAPI.get("api/pqrs", null, { silent: true }))?.pqrs || []);
            if (!lista.length) {
                listaContenedor.innerHTML = "<p>Todavía no hay solicitudes PQRS registradas.</p>";
                return;
            }
            listaContenedor.innerHTML = lista.map((item) => `
                <article style="padding:12px 14px; border:1.5px solid var(--color-highlight); background:var(--color-bg-primary); color:var(--color-sidebar); border-radius:10px; margin-bottom:10px;">
                    <div style="display:flex; justify-content:space-between; gap:8px; align-items:center;">
                        <strong>#${Number(item.id_pqrs)} · ${window.RequestyAPI.escaparHTML(item.tipo)}</strong>
                        <span style="padding:3px 10px; border-radius:999px; background:var(--color-highlight); color:var(--color-sidebar); font-size:12px; font-weight:700;">${window.RequestyAPI.escaparHTML(item.estado)}</span>
                    </div>
                    <p style="margin:6px 0; color:var(--color-sidebar);">${window.RequestyAPI.escaparHTML(item.descripcion)}</p>
                    <small style="color:var(--color-accent-dark);">${window.RequestyAPI.escaparHTML(item.cliente_nombre || "Cliente")} · ${new Date(item.fecha).toLocaleString("es-CO")}</small>
                </article>
            `).join("");
        } catch (err) {
            listaContenedor.textContent = err.message || "No se pudo consultar el historial de PQRS.";
        }
    }

    form.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        mostrarMensaje("");

        const sesion = window.RequestyAPI.leerSesion();
        const rol = String(sesion?.rol || "").toUpperCase();
        const tipo = document.getElementById("tipo")?.value || "";
        const descripcion = document.getElementById("descripcion")?.value.trim() || "";
        const valorSelector = selectCliente?.value || "";
        const usaDatosManual = rol === "CLIENTE" || valorSelector === "__nuevo__";
        const nombreCliente = inputNombreCliente?.value.trim() || "";
        const telCliente = (inputTelCliente?.value || "").trim().replace(/[\s\-().]+/g, "");
        const correoCliente = (inputCorreoCliente?.value || "").trim().toLowerCase();
        const idCliente = usaDatosManual ? null : Number(valorSelector || 0);
        const idPedidoRaw = selectPedido?.value || "";

        if (!tipo || descripcion.length < 5) {
            mostrarMensaje("Selecciona el tipo y escribe una descripción (mínimo 5 caracteres).", true);
            return;
        }

        if (usaDatosManual) {
            if (nombreCliente.length < 2 || !/^[A-Za-zÁÉÍÓÚáéíóúÑñÜü\s'.-]{2,100}$/.test(nombreCliente)) {
                mostrarMensaje("El nombre del cliente es obligatorio (solo letras).", true);
                inputNombreCliente?.focus();
                return;
            }
            if (!telCliente && !correoCliente) {
                mostrarMensaje("Ingresa al menos el teléfono o el correo del cliente (o ambos).", true);
                inputTelCliente?.focus();
                return;
            }
            if (telCliente && !/^\+?\d{7,15}$/.test(telCliente)) {
                mostrarMensaje("El teléfono debe contener entre 7 y 15 dígitos numéricos.", true);
                inputTelCliente?.focus();
                return;
            }
            if (correoCliente && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correoCliente)) {
                mostrarMensaje("El correo ingresado no tiene un formato válido.", true);
                inputCorreoCliente?.focus();
                return;
            }
        } else if (!idCliente) {
            mostrarMensaje("Selecciona un cliente o registra sus datos.", true);
            return;
        }

        const payload = {
            tipo,
            descripcion,
            ...(usaDatosManual ? {
                cliente_nombre: nombreCliente,
                ...(telCliente ? { cliente_telefono: telCliente } : {}),
                ...(correoCliente ? { cliente_correo: correoCliente } : {})
            } : {}),
            ...(idCliente ? { id_cliente: idCliente } : {}),
            ...(idPedidoRaw ? { id_pedido: Number(idPedidoRaw) } : {})
        };

        try {
            await window.RequestyAPI.post("api/pqrs", payload);
            form.reset();
            if (rol === "CLIENTE") {
                if (inputNombreCliente) inputNombreCliente.value = nombreCliente;
                if (inputTelCliente) inputTelCliente.value = telCliente;
                if (inputCorreoCliente) inputCorreoCliente.value = correoCliente;
            } else if (wrapDatosCliente) {
                wrapDatosCliente.hidden = true;
            }
            mostrarMensaje("PQRS registrado correctamente en PostgreSQL.");
            await cargarListaPqrs();
        } catch (err) {
            mostrarMensaje(err.message || "No se pudo registrar el PQRS.", true);
        }
    });

    if (window.RequestyAPI.leerSesion()) {
        cargarDatos();
    } else {
        window.addEventListener("requesty-sesion-lista", cargarDatos, { once: true });
    }
})();
