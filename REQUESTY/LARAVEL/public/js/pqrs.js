// Módulo PQRS conectado 100% a PostgreSQL (api/pqrs, api/clientes, api/pedidos)
(function () {
    const form = document.getElementById("form-pqrs");
    const selectCliente = document.getElementById("id_cliente");
    const inputNombreCliente = document.getElementById("cliente_nombre");
    const selectPedido = document.getElementById("id_pedido");
    const mensaje = document.getElementById("pqrs-mensaje");
    const listaContenedor = document.getElementById("lista-pqrs-propios");

    if (!form) return;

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
                if (inputNombreCliente) inputNombreCliente.value = String(sesion?.nombre || "");
            } else {
                const clientes = Array.isArray(boot?.clientes)
                    ? boot.clientes
                    : ((await window.RequestyAPI.get("api/clientes", null, { silent: true }))?.clientes || []);
                if (selectCliente) {
                    selectCliente.innerHTML = '<option value="" disabled selected>Selecciona un cliente</option>' +
                        clientes.map((c) => `<option value="${Number(c.id_cliente)}">${window.RequestyAPI.escaparHTML(c.nombre)}${c.correo ? ` (${window.RequestyAPI.escaparHTML(c.correo)})` : ""}</option>`).join("");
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
        const nombreCliente = inputNombreCliente?.value.trim() || "";
        const idCliente = rol === "CLIENTE" ? null : Number(selectCliente?.value || 0);
        const idPedidoRaw = selectPedido?.value || "";

        const clienteValido = rol === "CLIENTE" ? nombreCliente.length >= 2 : Boolean(idCliente);
        if (!tipo || descripcion.length < 5 || !clienteValido) {
            const mensajeError = rol === "CLIENTE"
                ? "Completa tu nombre, tipo y descripción (mínimo 5 caracteres)."
                : "Completa tipo, cliente y descripción (mínimo 5 caracteres).";
            mostrarMensaje(mensajeError, true);
            return;
        }

        const payload = {
            tipo,
            descripcion,
            ...(rol === "CLIENTE" ? { cliente_nombre: nombreCliente } : {}),
            ...(idCliente ? { id_cliente: idCliente } : {}),
            ...(idPedidoRaw ? { id_pedido: Number(idPedidoRaw) } : {})
        };

        try {
            await window.RequestyAPI.post("api/pqrs", payload);
            form.reset();
            if (inputNombreCliente) inputNombreCliente.value = nombreCliente;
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
