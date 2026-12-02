// Plano del restaurante y gestión de mesas conectado 100% a PostgreSQL (api/mesas, api/mesas/crear)
(function () {
    const COOKIE_COMBINACIONES = "rq_mesas_combinadas";
    const estadosValidos = new Set(["libre", "ocupada", "reservada", "inactiva"]);

    let mesas = [];
    let combinaciones = [];
    let filtroActual = "all";
    let modoCombinacion = false;
    let mesasSeleccionadas = new Set();
    let unidadSeleccionada = null;
    let editandoMesaOcupada = false;
    let alertaOcupacionActiva = null;
    let alertaOcupacionDescartada = null;

    const elemento = (id) => document.getElementById(id);

    function getCookie(name) {
        const match = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
        return match ? decodeURIComponent(match[1]) : null;
    }

    function setCookie(name, value) {
        document.cookie = name + "=" + encodeURIComponent(value) + "; path=/; max-age=604800; SameSite=Strict";
    }

    function normalizarEstado(estado) {
        const valor = String(estado ?? "").trim().toLocaleLowerCase("es");
        if (["libre", "disponible"].includes(valor)) return "libre";
        if (["ocupada", "ocupado"].includes(valor)) return "ocupada";
        if (valor === "reservada") return "reservada";
        return "inactiva";
    }

    function normalizarMesaServidor(mesa, previas = []) {
        const numero = Number(mesa.numero_mesa ?? mesa.numero ?? mesa.id);
        const previa = previas.find((actual) => Number(actual.numero) === numero);
        const estado = normalizarEstado(mesa.estado);
        const tsOcupacion = mesa.hora_ocupacion ? Date.parse(mesa.hora_ocupacion) : (previa?.ocupadaDesde || 0);
        const ocupadaDesde = estado === "ocupada" && Number.isFinite(tsOcupacion) ? tsOcupacion : 0;
        const tiempoSeg = ocupadaDesde > 0 ? Math.max(0, Math.floor((Date.now() - ocupadaDesde) / 1000)) : 0;
        const conCliente = estado === "ocupada" || estado === "reservada";
        const fechaResServidor = estado === "reservada" && mesa.hora_ocupacion
            ? normalizarFechaReserva(String(mesa.hora_ocupacion))
            : "";

        return {
            id: Number(mesa.id_mesa ?? mesa.id ?? numero),
            numero,
            capacidad: Math.max(1, Number(mesa.capacidad) || 4),
            estado,
            clientes: conCliente ? Math.max(0, Number(mesa.ocupantes_actuales ?? previa?.clientes) || 0) : 0,
            pedidos: Math.max(0, Number(mesa.pedidos_activos ?? previa?.pedidos) || 0),
            tiempo: tiempoSeg,
            ocupadaDesde,
            clienteNombre: conCliente ? String(mesa.cliente_nombre ?? previa?.clienteNombre ?? "") : "",
            clienteCorreo: conCliente ? String(mesa.cliente_correo ?? previa?.clienteCorreo ?? "") : "",
            fechaReserva: estado === "reservada" ? (fechaResServidor || normalizarFechaReserva(previa?.fechaReserva || "")) : "",
            motivoInactiva: estado === "inactiva" ? String(mesa.motivo_inactiva ?? previa?.motivoInactiva ?? "") : ""
        };
    }

    function leerCombinaciones() {
        try {
            const raw = getCookie(COOKIE_COMBINACIONES);
            if (!raw) return [];
            const guardadas = JSON.parse(raw);
            if (!Array.isArray(guardadas)) return [];
            return guardadas
                .filter((grupo) => Array.isArray(grupo))
                .map((grupo) => [...new Set(grupo.map(Number).filter(Number.isInteger))])
                .filter((grupo) => grupo.length > 1);
        } catch {
            return [];
        }
    }

    function guardarCombinaciones() {
        try {
            setCookie(COOKIE_COMBINACIONES, JSON.stringify(combinaciones));
            return true;
        } catch {
            return false;
        }
    }

    function reconciliarCombinaciones() {
        const numerosExistentes = new Set(mesas.map((mesa) => mesa.numero));
        combinaciones = combinaciones
            .map((grupo) => grupo.filter((numero) => numerosExistentes.has(numero)))
            .filter((grupo) => grupo.length > 1);
    }

    async function cargarMesasServidor() {
        try {
            const res = await window.RequestyAPI.get("api/mesas");
            const lista = Array.isArray(res?.mesas) ? res.mesas : [];
            mesas = lista.map((m) => normalizarMesaServidor(m, mesas));
            reconciliarCombinaciones();
            renderizarMesas();
            actualizarStats();
        } catch (err) {
            mostrarToast(err.message || "No se pudieron cargar las mesas del servidor.", "error");
        }
    }

    function iniciarMesas() {
        const bootEl = elemento("mesasBootData");
        if (bootEl) {
            try {
                const parsed = JSON.parse(bootEl.dataset.mesas || "[]");
                if (Array.isArray(parsed)) window.requestyMesasIniciales = parsed;
            } catch {
                window.requestyMesasIniciales = [];
            }
            window.requestyPuedeCrearMesa = bootEl.dataset.puedeCrear === "1";
        }
        const iniciales = Array.isArray(window.requestyMesasIniciales) ? window.requestyMesasIniciales : [];
        mesas = iniciales.map((m) => normalizarMesaServidor(m, []));
        combinaciones = leerCombinaciones();
        reconciliarCombinaciones();
        agregarEventos();
        renderizarMesas();
        actualizarStats();
        if (!mesas.length) {
            cargarMesasServidor();
        }
    }

    function agregarEventos() {
        document.querySelectorAll(".filter-btn").forEach((boton) => {
            boton.addEventListener("click", () => {
                filtroActual = boton.dataset.filter || "all";
                document.querySelectorAll(".filter-btn").forEach((actual) => {
                    const activo = actual === boton;
                    actual.classList.toggle("active", activo);
                    actual.setAttribute("aria-pressed", String(activo));
                });
                renderizarMesas();
            });
        });

        elemento("btnModoCombinar")?.addEventListener("click", activarModoCombinacion);
        elemento("btnAceptarCombinacion")?.addEventListener("click", combinarMesasSeleccionadas);
        elemento("btnRechazarCombinacion")?.addEventListener("click", rechazarCombinacion);
        elemento("btnCancelarNuevaMesa")?.addEventListener("click", cerrarModalNuevaMesa);
        elemento("btnCerrarModalMesa")?.addEventListener("click", cerrarModalMesa);
        elemento("btnCancelarModalMesa")?.addEventListener("click", cerrarModalMesa);
        elemento("modalOverlay")?.addEventListener("click", cerrarModalMesa);
        elemento("btnAccion")?.addEventListener("click", accionMesa);
        elemento("btnEditarOcupada")?.addEventListener("click", activarEdicionOcupada);
        elemento("btnCancelarEdicionOcupada")?.addEventListener("click", cancelarEdicionOcupada);
        elemento("btnLiberarMesa")?.addEventListener("click", liberarMesaSeleccionada);
        elemento("selectEstadoMesa")?.addEventListener("change", actualizarCamposEstadoMesa);
        elemento("inputCapacidadMesa")?.addEventListener("input", sincronizarCapacidadEdicion);
        elemento("inputClientes")?.addEventListener("input", limpiarErrorAsignacion);
        elemento("inputCorreoCliente")?.addEventListener("input", limpiarErrorAsignacion);
        elemento("inputDiaReserva")?.addEventListener("change", manejarCambioDiaReserva);
        elemento("inputDiaReserva")?.addEventListener("input", manejarCambioDiaReserva);
        elemento("selectHoraReserva")?.addEventListener("change", () => {
            limpiarErrorReserva();
            evaluarBloqueoReservaUI();
        });
        elemento("inputMotivoInactiva")?.addEventListener("input", limpiarErrorInactiva);

        if (window.requestyPuedeCrearMesa && elemento("btnAgregarMesa")) {
            elemento("btnAgregarMesa").addEventListener("click", abrirModalNuevaMesa);
            elemento("btnCerrarNuevaMesa")?.addEventListener("click", cerrarModalNuevaMesa);
            elemento("modalNuevaMesaOverlay")?.addEventListener("click", cerrarModalNuevaMesa);
            elemento("formNuevaMesa")?.addEventListener("submit", crearMesa);
        }

        document.addEventListener("keydown", (evento) => {
            if (evento.key === "Escape") {
                cerrarModalMesa();
                cerrarModalNuevaMesa();
                if (modoCombinacion) rechazarCombinacion();
            }
        });
    }

    function obtenerUnidades() {
        const porNumero = new Map(mesas.map((mesa) => [mesa.numero, mesa]));
        const usadas = new Set();
        const unidades = [];

        combinaciones.forEach((grupo) => {
            const miembros = grupo.map((numero) => porNumero.get(numero)).filter(Boolean);
            if (miembros.length < 2) return;
            miembros.forEach((mesa) => usadas.add(mesa.numero));
            unidades.push(crearUnidad(miembros));
        });

        mesas.forEach((mesa) => {
            if (!usadas.has(mesa.numero)) unidades.push(crearUnidad([mesa]));
        });

        return unidades.sort((a, b) => a.miembros[0].numero - b.miembros[0].numero);
    }

    function crearUnidad(miembros) {
        const numeros = miembros.map((mesa) => mesa.numero).sort((a, b) => a - b);
        const estados = new Set(miembros.map((mesa) => mesa.estado));
        const estado = estados.size === 1 ? miembros[0].estado : "mixta";
        const etiqueta = numeros.length > 1 ? numeros.join(" + ") : String(numeros[0]);
        const inicioOcupacion = Math.min(...miembros.map((mesa) => mesa.ocupadaDesde || Infinity));
        const tiempoTranscurrido = Number.isFinite(inicioOcupacion)
            ? Math.floor((Date.now() - inicioOcupacion) / 1000)
            : 0;
        const fechaReserva = miembros.map((mesa) => mesa.fechaReserva).find(Boolean) || "";
        return {
            key: numeros.join("-"),
            etiqueta,
            nombre: numeros.length > 1 ? `Mesas ${etiqueta}` : `Mesa ${etiqueta}`,
            miembros,
            capacidad: miembros.reduce((total, mesa) => total + mesa.capacidad, 0),
            estado,
            clientes: miembros.reduce((total, mesa) => total + mesa.clientes, 0),
            pedidos: miembros.reduce((total, mesa) => total + mesa.pedidos, 0),
            tiempo: Math.max(tiempoTranscurrido, ...miembros.map((mesa) => mesa.tiempo)),
            ocupadaDesde: inicioOcupacion,
            fechaReserva,
            motivoInactiva: miembros.map((mesa) => mesa.motivoInactiva).find(Boolean) || "",
            clienteNombre: [...new Set(miembros.map((mesa) => mesa.clienteNombre).filter(Boolean))].join(", "),
            clienteCorreo: [...new Set(miembros.map((mesa) => mesa.clienteCorreo).filter(Boolean))].join(", ")
        };
    }

    function obtenerUnidadesFiltradas() {
        const unidades = obtenerUnidades();
        if (filtroActual === "libres") return unidades.filter((u) => u.estado === "libre");
        if (filtroActual === "ocupadas") return unidades.filter((u) => u.estado === "ocupada");
        if (filtroActual === "inactivas") return unidades.filter((u) => u.estado === "inactiva");
        return unidades;
    }

    function renderizarMesas() {
        const grid = elemento("mesasGrid");
        if (!grid) return;
        grid.replaceChildren();
        grid.classList.toggle("modo-combinacion", modoCombinacion);

        obtenerUnidadesFiltradas().forEach((unidad) => {
            const tarjeta = document.createElement("article");
            tarjeta.className = `mesa-card ${estadosValidos.has(unidad.estado) ? unidad.estado : "inactiva"}`;
            if (unidad.estado === "mixta") tarjeta.classList.add("mesa-mixta");
            if (mesasSeleccionadas.has(unidad.key)) tarjeta.classList.add("seleccionada");

            const botonMesa = document.createElement("button");
            botonMesa.type = "button";
            botonMesa.className = "mesa-card-main";
            botonMesa.setAttribute("aria-pressed", String(mesasSeleccionadas.has(unidad.key)));
            botonMesa.setAttribute("aria-label", `${unidad.nombre}, ${unidad.capacidad} puestos, ${etiquetaEstado(unidad.estado)}`);
            botonMesa.addEventListener("click", () => {
                if (modoCombinacion) {
                    alternarSeleccion(unidad);
                } else {
                    abrirModalMesa(unidad);
                }
            });

            const escenario = crearEscenarioMesa(unidad);
            const nombre = document.createElement("strong");
            nombre.className = "mesa-number";
            nombre.textContent = unidad.nombre;
            const capacidad = document.createElement("span");
            capacidad.className = "mesa-capacity";
            capacidad.textContent = `${unidad.capacidad} ${unidad.capacidad === 1 ? "puesto" : "puestos"}`;
            const estado = document.createElement("span");
            estado.className = "mesa-status";
            estado.textContent = etiquetaEstado(unidad.estado);

            botonMesa.append(escenario, nombre, capacidad, estado);
            if (unidad.estado === "reservada") {
                const fechaReserva = document.createElement("span");
                fechaReserva.className = "mesa-reservation-date";
                fechaReserva.textContent = unidad.fechaReserva
                    ? `Reserva: ${formatearFechaReserva(unidad.fechaReserva)}`
                    : "Fecha pendiente";
                botonMesa.appendChild(fechaReserva);
            }
            tarjeta.appendChild(botonMesa);

            if (unidad.miembros.length > 1) {
                const separar = document.createElement("button");
                separar.type = "button";
                separar.className = "mesa-separar";
                separar.textContent = "Separar";
                separar.setAttribute("aria-label", "Separar mesas combinadas");
                separar.addEventListener("click", () => separarUnidad(unidad));
                tarjeta.appendChild(separar);
            }
            grid.appendChild(tarjeta);
        });

        actualizarControlesCombinacion();
    }

    function crearEscenarioMesa(unidad) {
        const escenario = document.createElement("div");
        const capacidadClase = Math.min(12, Math.max(1, unidad.capacidad));
        const forma = unidad.capacidad <= 4 ? "circular" : "rectangular";
        escenario.className = `mesa-table-stage capacidad-${capacidadClase} forma-${forma}`;
        escenario.setAttribute("aria-hidden", "true");

        obtenerPosicionesSillas(unidad.capacidad).forEach((posicion) => {
            const silla = document.createElement("i");
            silla.className = "fa-solid fa-chair mesa-seat";
            silla.style.setProperty("--seat-x", `${posicion.x}%`);
            silla.style.setProperty("--seat-y", `${posicion.y}%`);
            escenario.appendChild(silla);
        });

        const superficie = document.createElement("div");
        superficie.className = "mesa-table-surface";
        superficie.textContent = unidad.etiqueta;
        escenario.appendChild(superficie);
        return escenario;
    }

    function obtenerPosicionesSillas(capacidad) {
        const asientos = [];
        if (capacidad <= 4) {
            for (let indice = 0; indice < capacidad; indice++) {
                const angulo = (-Math.PI / 2) + (2 * Math.PI * indice / capacidad);
                asientos.push({
                    x: 50 + Math.cos(angulo) * 34,
                    y: 50 + Math.sin(angulo) * 38
                });
            }
            return asientos;
        }

        const arriba = Math.ceil(capacidad / 2);
        const abajo = Math.floor(capacidad / 2);
        for (let indice = 0; indice < arriba; indice++) {
            asientos.push({ x: ((indice + 1) / (arriba + 1)) * 100, y: 12 });
        }
        for (let indice = 0; indice < abajo; indice++) {
            asientos.push({ x: ((indice + 1) / (abajo + 1)) * 100, y: 88 });
        }
        return asientos;
    }

    function etiquetaEstado(estado) {
        if (estado === "libre") return "Disponible";
        if (estado === "ocupada") return "Ocupada";
        if (estado === "reservada") return "Reservada";
        if (estado === "mixta") return "Estado mixto";
        return "Inactiva";
    }

    function actualizarStats() {
        const activas = mesas.filter((mesa) => mesa.estado !== "inactiva");
        const disponibles = activas.filter((mesa) => mesa.estado === "libre").length;
        const ocupadas = activas.filter((mesa) => mesa.estado === "ocupada").length;
        const inactivas = mesas.filter((mesa) => mesa.estado === "inactiva").length;
        const porcentaje = activas.length ? Math.round((ocupadas / activas.length) * 100) : 0;

        if (elemento("mesasDisponibles")) elemento("mesasDisponibles").textContent = String(disponibles);
        if (elemento("mesasOcupadas")) elemento("mesasOcupadas").textContent = String(ocupadas);
        if (elemento("mesasInactivas")) elemento("mesasInactivas").textContent = String(inactivas);
        if (elemento("tasaOcupacion")) elemento("tasaOcupacion").textContent = `${porcentaje}%`;
        evaluarAlertaOcupacion(ocupadas, activas.length, porcentaje);
    }

    function evaluarAlertaOcupacion(ocupadas, total, porcentaje) {
        if (!total || porcentaje <= 80) {
            if (alertaOcupacionActiva) alertaOcupacionActiva.remove();
            alertaOcupacionActiva = null;
            alertaOcupacionDescartada = null;
            return;
        }
        if (alertaOcupacionDescartada === ocupadas && !alertaOcupacionActiva) return;

        const lleno = porcentaje === 100;
        const mensaje = lleno ? "El restaurante está lleno." : "La ocupación del restaurante superó el 80%.";
        if (alertaOcupacionActiva?.isConnected) {
            alertaOcupacionActiva.querySelector(".toast-message").textContent = mensaje;
            alertaOcupacionActiva.classList.toggle("toast-lleno", lleno);
            alertaOcupacionActiva.classList.toggle("toast-alerta", !lleno);
            return;
        }
        alertaOcupacionActiva = mostrarToast(mensaje, lleno ? "lleno" : "alerta", { alerta: true, persistente: true });
    }

    function mostrarToast(mensaje, tipo = "success", opciones = {}) {
        const lista = elemento("toastList");
        if (!lista) return null;

        const toast = document.createElement("li");
        toast.className = `toast toast-${tipo}`;
        if (opciones.alerta) toast.dataset.alerta = "ocupacion";

        const texto = document.createElement("span");
        texto.className = "toast-message";
        texto.textContent = mensaje;
        const cerrar = document.createElement("button");
        cerrar.type = "button";
        cerrar.className = "toast-close";
        cerrar.setAttribute("aria-label", "Cerrar notificación");
        cerrar.textContent = "×";
        cerrar.addEventListener("click", () => {
            if (toast === alertaOcupacionActiva) {
                alertaOcupacionDescartada = mesas.filter((mesa) => mesa.estado === "ocupada").length;
                alertaOcupacionActiva = null;
            }
            toast.remove();
        });

        toast.append(texto, cerrar);
        lista.appendChild(toast);
        if (!opciones.persistente) {
            window.setTimeout(() => toast.remove(), 6000);
        }
        return toast;
    }

    function activarModoCombinacion() {
        if (modoCombinacion) return;
        modoCombinacion = true;
        mesasSeleccionadas.clear();
        elemento("btnModoCombinar")?.setAttribute("aria-pressed", "true");
        if (elemento("btnModoCombinar")) elemento("btnModoCombinar").hidden = true;
        if (elemento("mesasSelectionHint")) elemento("mesasSelectionHint").hidden = false;
        renderizarMesas();
    }

    function alternarSeleccion(unidad) {
        if (unidad.estado !== "libre") {
            mostrarToast("Solo se pueden combinar mesas disponibles.", "error");
            return;
        }
        if (mesasSeleccionadas.has(unidad.key)) {
            mesasSeleccionadas.delete(unidad.key);
        } else {
            mesasSeleccionadas.add(unidad.key);
        }
        renderizarMesas();
    }

    function actualizarControlesCombinacion() {
        const unidades = obtenerUnidades().filter((unidad) => mesasSeleccionadas.has(unidad.key));
        const cantidad = unidades.length;
        if (elemento("mesasSelectionHint")) {
            elemento("mesasSelectionHint").hidden = !modoCombinacion;
            elemento("mesasSelectionHint").textContent = cantidad < 2
                ? `Selecciona dos o más mesas disponibles. ${cantidad} seleccionada(s).`
                : "Revisa las mesas seleccionadas y confirma o rechaza la combinación.";
        }
        if (elemento("mesasSelectionSummary")) {
            elemento("mesasSelectionSummary").textContent = unidades.map((unidad) => unidad.nombre).join(", ");
        }
        if (elemento("mesasSelectionConfirmation")) {
            elemento("mesasSelectionConfirmation").hidden = !modoCombinacion || cantidad < 2;
        }
    }

    function combinarMesasSeleccionadas() {
        const unidades = obtenerUnidades().filter((u) => mesasSeleccionadas.has(u.key));
        if (unidades.length < 2 || unidades.some((u) => u.estado !== "libre")) {
            mostrarToast("Selecciona al menos dos mesas disponibles.", "error");
            return;
        }
        const numeros = [...new Set(unidades.flatMap((u) => u.miembros.map((m) => m.numero)))].sort((a, b) => a - b);
        const conjunto = new Set(numeros);
        combinaciones = combinaciones.filter((g) => !g.some((n) => conjunto.has(n)));
        combinaciones.push(numeros);
        guardarCombinaciones();

        salirModoCombinacion();
        renderizarMesas();
        mostrarToast(`Mesas ${numeros.join(" + ")} combinadas (${unidades.reduce((t, u) => t + u.capacidad, 0)} puestos).`);
    }

    function rechazarCombinacion() {
        salirModoCombinacion();
        renderizarMesas();
    }

    function salirModoCombinacion() {
        modoCombinacion = false;
        mesasSeleccionadas.clear();
        if (elemento("btnModoCombinar")) {
            elemento("btnModoCombinar").hidden = false;
            elemento("btnModoCombinar").setAttribute("aria-pressed", "false");
        }
        if (elemento("mesasSelectionHint")) elemento("mesasSelectionHint").hidden = true;
        if (elemento("mesasSelectionConfirmation")) elemento("mesasSelectionConfirmation").hidden = true;
    }

    function separarUnidad(unidad) {
        const numeros = new Set(unidad.miembros.map((m) => m.numero));
        combinaciones = combinaciones.filter((g) => !g.every((n) => numeros.has(n)));
        guardarCombinaciones();
        renderizarMesas();
        mostrarToast("Las mesas volvieron a estar separadas.");
    }

    function abrirModalMesa(unidad) {
        unidadSeleccionada = unidad;
        editandoMesaOcupada = false;
        const cliente = [...new Set(unidad.miembros.map((m) => m.clienteNombre).filter(Boolean))].join(", ");
        const correo = [...new Set(unidad.miembros.map((m) => m.clienteCorreo).filter(Boolean))].join(", ");
        const datosCliente = [cliente, correo].filter(Boolean).join(" · ");

        elemento("modalTitle").textContent = unidad.nombre;
        if (elemento("modalEstadoTexto")) elemento("modalEstadoTexto").textContent = etiquetaEstado(unidad.estado);
        elemento("modalCapacidad").textContent = `${unidad.capacidad} ${unidad.capacidad === 1 ? "puesto" : "puestos"}`;
        if (elemento("modalClientes")) elemento("modalClientes").textContent = unidad.clientes ? String(unidad.clientes) : "-";
        if (elemento("modalTiempo")) elemento("modalTiempo").textContent = unidad.tiempo ? formatearTiempo(unidad.tiempo) : "-";
        if (elemento("modalPedidos")) elemento("modalPedidos").textContent = String(unidad.pedidos);
        if (elemento("modalClienteAsignado")) elemento("modalClienteAsignado").textContent = datosCliente || "-";

        elemento("errorClientes").hidden = true;
        elemento("errorReserva").hidden = true;
        if (elemento("errorInactiva")) elemento("errorInactiva").hidden = true;
        elemento("errorEstadoMesa").hidden = true;

        elemento("modalMesa").classList.toggle("mesa-modal-ocupada", unidad.estado === "ocupada");
        elemento("modalMesa").classList.toggle("mesa-modal-libre", unidad.estado === "libre");
        elemento("modalMesa").classList.toggle("mesa-modal-reservada", unidad.estado === "reservada");

        const selectEstado = elemento("selectEstadoMesa");
        selectEstado.value = unidad.estado === "inactiva" ? "inactiva" : "ocupada";

        const esUnidadSimple = unidad.miembros.length === 1;
        const inputCap = elemento("inputCapacidadMesa");
        if (inputCap) {
            inputCap.value = String(esUnidadSimple ? unidad.miembros[0].capacidad : unidad.capacidad);
            inputCap.disabled = !esUnidadSimple;
        }
        if (elemento("labelCapacidadMesa")) {
            elemento("labelCapacidadMesa").textContent = esUnidadSimple
                ? "Capacidad de puestos (1–12)"
                : "Capacidad combinada (separa la mesa para editar puestos individuales)";
        }

        const inputClientes = elemento("inputClientes");
        inputClientes.max = String(unidad.capacidad);
        inputClientes.value = String(Math.max(1, unidad.clientes || 1));
        actualizarEtiquetaMaxClientes(unidad.capacidad);
        elemento("inputNombreCliente").value = unidad.clienteNombre || "";
        elemento("inputCorreoCliente").value = unidad.clienteCorreo || "";

        configurarVentanaReserva(unidad.fechaReserva || "");

        if (elemento("inputMotivoInactiva")) {
            elemento("inputMotivoInactiva").value = unidad.motivoInactiva || "";
        }
        if (elemento("fechaReservaActual")) {
            elemento("fechaReservaActual").textContent = unidad.fechaReserva
                ? formatearFechaReserva(unidad.fechaReserva)
                : "Fecha registrada";
        }

        actualizarCamposEstadoMesa();
        abrirDialogo("modalMesa", "modalOverlay");
    }

    function actualizarEtiquetaMaxClientes(capacidadMax) {
        const lbl = elemento("labelInputClientes");
        if (lbl) {
            lbl.textContent = `Número de clientes (máx. ${capacidadMax})`;
        }
    }

    function activarEdicionOcupada() {
        if (!unidadSeleccionada || unidadSeleccionada.estado !== "ocupada") return;
        editandoMesaOcupada = true;
        sincronizarCapacidadEdicion();
        actualizarCamposEstadoMesa();
        elemento("inputClientes")?.focus();
    }

    function cancelarEdicionOcupada() {
        if (!unidadSeleccionada) return;
        editandoMesaOcupada = false;
        const esUnidadSimple = unidadSeleccionada.miembros.length === 1;
        if (elemento("inputCapacidadMesa")) {
            elemento("inputCapacidadMesa").value = String(esUnidadSimple ? unidadSeleccionada.miembros[0].capacidad : unidadSeleccionada.capacidad);
        }
        if (elemento("inputClientes")) {
            elemento("inputClientes").max = String(unidadSeleccionada.capacidad);
            elemento("inputClientes").value = String(Math.max(1, unidadSeleccionada.clientes || 1));
        }
        actualizarEtiquetaMaxClientes(unidadSeleccionada.capacidad);
        actualizarCamposEstadoMesa();
    }

    function sincronizarCapacidadEdicion() {
        if (!unidadSeleccionada) return;
        limpiarErrorAsignacion();
        const esUnidadSimple = unidadSeleccionada.miembros.length === 1;
        if (!esUnidadSimple) {
            actualizarEtiquetaMaxClientes(unidadSeleccionada.capacidad);
            return;
        }
        const capVal = Number(elemento("inputCapacidadMesa")?.value || unidadSeleccionada.capacidad);
        const capSegura = Number.isInteger(capVal) ? Math.min(12, Math.max(1, capVal)) : unidadSeleccionada.capacidad;
        if (elemento("inputClientes")) {
            elemento("inputClientes").max = String(capSegura);
            if (Number(elemento("inputClientes").value) > capSegura) {
                elemento("inputClientes").value = String(capSegura);
            }
        }
        actualizarEtiquetaMaxClientes(capSegura);
    }

    function abrirDialogo(modalId, overlayId) {
        const modal = elemento(modalId);
        const overlay = elemento(overlayId);
        if (modal) modal.hidden = false;
        if (overlay) overlay.hidden = false;
        document.body.classList.add("modal-abierto");
    }

    function cerrarModalMesa() {
        if (!elemento("modalMesa") || elemento("modalMesa").hidden) return;
        elemento("modalMesa").hidden = true;
        elemento("modalOverlay").hidden = true;
        unidadSeleccionada = null;
        editandoMesaOcupada = false;
        actualizarEstadoScroll();
    }

    function limpiarErrorAsignacion() {
        elemento("errorClientes").hidden = true;
        elemento("errorClientes").textContent = "";
    }

    function limpiarErrorReserva() {
        elemento("errorReserva").hidden = true;
        elemento("errorReserva").textContent = "";
    }

    function limpiarErrorInactiva() {
        if (!elemento("errorInactiva")) return;
        elemento("errorInactiva").hidden = true;
        elemento("errorInactiva").textContent = "";
    }

    function setCamposFormularioAsignacionDeshabilitados(bloqueado) {
        ["inputClientes", "inputNombreCliente", "inputCorreoCliente"].forEach((id) => {
            if (elemento(id)) elemento(id).disabled = Boolean(bloqueado);
        });
    }

    function actualizarCamposEstadoMesa() {
        if (!unidadSeleccionada) return;
        elemento("errorClientes").hidden = true;
        elemento("errorReserva").hidden = true;
        if (elemento("errorInactiva")) elemento("errorInactiva").hidden = true;
        elemento("errorEstadoMesa").hidden = true;

        const estadoReal = unidadSeleccionada.estado;
        const tieneClienteAsignado = Boolean(unidadSeleccionada.clienteNombre || unidadSeleccionada.clienteCorreo);
        const setHidden = (id, oculto) => {
            const el = elemento(id);
            if (el) el.hidden = Boolean(oculto);
        };

        // 1) MESA RESERVADA: estrictamente solo lectura, no se puede modificar nada
        if (estadoReal === "reservada") {
            setHidden("estadoSelectGroup", true);
            setHidden("estadoInfoGroup", false);
            setHidden("capacidadInfoGroup", false);
            setHidden("clientesInfoGroup", false);
            setHidden("tiempoInfoGroup", true);
            setHidden("pedidosInfoGroup", true);
            setHidden("clienteAsignadoGroup", !tieneClienteAsignado);
            setHidden("fechaReservaActualGroup", false);
            setHidden("avisoMesaReservada", false);
            setHidden("reservaInputGroup", true);
            setHidden("asignarInputGroup", true);
            setHidden("editarCapacidadWrap", true);
            setHidden("inactivaInputGroup", true);
            setHidden("btnAccion", true);
            setHidden("btnEditarOcupada", true);
            setHidden("btnCancelarEdicionOcupada", true);
            setHidden("btnLiberarMesa", true);
            return;
        }

        setHidden("avisoMesaReservada", true);
        setHidden("fechaReservaActualGroup", true);

        // 2) MESA YA OCUPADA: vista solo información + botón para editar capacidad y clientes
        if (estadoReal === "ocupada") {
            setHidden("estadoSelectGroup", true);
            setHidden("reservaInputGroup", true);
            setHidden("inactivaInputGroup", true);

            if (!editandoMesaOcupada) {
                setHidden("estadoInfoGroup", false);
                setHidden("capacidadInfoGroup", false);
                setHidden("clientesInfoGroup", false);
                setHidden("tiempoInfoGroup", false);
                setHidden("pedidosInfoGroup", false);
                setHidden("clienteAsignadoGroup", !tieneClienteAsignado);
                setHidden("asignarInputGroup", true);
                setHidden("editarCapacidadWrap", true);

                setHidden("btnAccion", true);
                setHidden("btnEditarOcupada", false);
                setHidden("btnCancelarEdicionOcupada", true);
                setHidden("btnLiberarMesa", false);
            } else {
                setHidden("estadoInfoGroup", true);
                setHidden("capacidadInfoGroup", true);
                setHidden("clientesInfoGroup", true);
                setHidden("tiempoInfoGroup", true);
                setHidden("pedidosInfoGroup", true);
                setHidden("clienteAsignadoGroup", true);
                setHidden("asignarInputGroup", false);
                setHidden("editarCapacidadWrap", false);
                setCamposFormularioAsignacionDeshabilitados(false);

                const boton = elemento("btnAccion");
                boton.hidden = false;
                boton.disabled = false;
                boton.textContent = "Guardar cambios";
                setHidden("btnEditarOcupada", true);
                setHidden("btnCancelarEdicionOcupada", false);
                setHidden("btnLiberarMesa", true);
            }
            return;
        }

        // 3) MESA DISPONIBLE ("libre") o INACTIVA ("inactiva") o MIXTA:
        // Ocultar siempre los recuadros redundantes con "-" antes de ocupar la mesa
        setHidden("estadoSelectGroup", false);
        setHidden("estadoInfoGroup", true);
        setHidden("clientesInfoGroup", true);
        setHidden("tiempoInfoGroup", true);
        setHidden("pedidosInfoGroup", true);
        setHidden("clienteAsignadoGroup", true);
        setHidden("editarCapacidadWrap", true);
        setHidden("btnEditarOcupada", true);
        setHidden("btnCancelarEdicionOcupada", true);
        setHidden("btnLiberarMesa", estadoReal === "libre");

        const estadoElegido = elemento("selectEstadoMesa").value || "ocupada";
        const esOcupada = estadoElegido === "ocupada";
        const esReservada = estadoElegido === "reservada";
        const esInactiva = estadoElegido === "inactiva";

        // En Ocupada o Reservada desde mesa disponible: solo formulario (sin cuadros redundantes)
        // En Inactiva: mantiene Capacidad y reemplaza el resto por justificación
        setHidden("capacidadInfoGroup", !esInactiva);
        setHidden("asignarInputGroup", !(esOcupada || esReservada));
        setHidden("reservaInputGroup", !esReservada);
        setHidden("inactivaInputGroup", !esInactiva);

        const boton = elemento("btnAccion");
        boton.hidden = false;

        if (esOcupada) {
            setCamposFormularioAsignacionDeshabilitados(false);
            actualizarEtiquetaMaxClientes(unidadSeleccionada.capacidad);
            boton.disabled = false;
            boton.textContent = "Asignar mesa";
        } else if (esReservada) {
            actualizarEtiquetaMaxClientes(unidadSeleccionada.capacidad);
            boton.textContent = "Reservar mesa";
            evaluarBloqueoReservaUI();
        } else if (esInactiva) {
            setCamposFormularioAsignacionDeshabilitados(false);
            boton.disabled = false;
            boton.textContent = "Desactivar mesa";
        }
    }

    async function liberarMesaSeleccionada() {
        if (!unidadSeleccionada || unidadSeleccionada.estado === "reservada") return;
        await guardarEstadoMesa(unidadSeleccionada, "libre", {});
    }

    async function accionMesa() {
        if (!unidadSeleccionada || unidadSeleccionada.estado === "reservada") return;

        // Modo edición de mesa ya ocupada (capacidad + clientes)
        if (unidadSeleccionada.estado === "ocupada" && editandoMesaOcupada) {
            const errorCli = elemento("errorClientes");
            errorCli.hidden = true;
            errorCli.textContent = "";

            const esUnidadSimple = unidadSeleccionada.miembros.length === 1;
            const nuevaCapacidad = esUnidadSimple
                ? Number(elemento("inputCapacidadMesa")?.value || unidadSeleccionada.capacidad)
                : unidadSeleccionada.capacidad;

            if (esUnidadSimple && (!Number.isInteger(nuevaCapacidad) || nuevaCapacidad < 1 || nuevaCapacidad > 12)) {
                errorCli.textContent = "La capacidad debe estar entre 1 y 12 puestos.";
                errorCli.hidden = false;
                return;
            }

            const cantidad = Number(elemento("inputClientes").value || 1);
            const nombre = elemento("inputNombreCliente").value.trim();
            const correo = elemento("inputCorreoCliente").value.trim().toLocaleLowerCase("es");

            if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > nuevaCapacidad) {
                errorCli.textContent = `Ingresa una cantidad de clientes entre 1 y ${nuevaCapacidad}.`;
                errorCli.hidden = false;
                return;
            }
            if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
                errorCli.textContent = "El correo ingresado no tiene un formato válido.";
                errorCli.hidden = false;
                return;
            }

            await guardarEstadoMesa(unidadSeleccionada, "ocupada", {
                capacidad: esUnidadSimple ? nuevaCapacidad : null,
                clientes: cantidad,
                nombre,
                correo,
                esEdicion: true
            });
            return;
        }

        const estado = elemento("selectEstadoMesa").value;
        const error = estado === "ocupada"
            ? elemento("errorClientes")
            : estado === "reservada"
                ? elemento("errorReserva")
                : estado === "inactiva"
                    ? (elemento("errorInactiva") || elemento("errorEstadoMesa"))
                    : elemento("errorEstadoMesa");
        error.hidden = true;
        error.textContent = "";

        const cantidad = Number(elemento("inputClientes").value || 1);
        const nombre = elemento("inputNombreCliente").value.trim();
        const correo = elemento("inputCorreoCliente").value.trim().toLocaleLowerCase("es");

        if (estado === "ocupada" || estado === "reservada") {
            if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > unidadSeleccionada.capacidad) {
                elemento("errorClientes").textContent = `Ingresa una cantidad entre 1 y ${unidadSeleccionada.capacidad}.`;
                elemento("errorClientes").hidden = false;
                return;
            }
            if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
                elemento("errorClientes").textContent = "El correo ingresado no tiene un formato válido.";
                elemento("errorClientes").hidden = false;
                return;
            }
        }

        if (estado === "ocupada") {
            await guardarEstadoMesa(unidadSeleccionada, estado, {
                clientes: cantidad,
                nombre,
                correo
            });
            return;
        }

        if (estado === "reservada") {
            const validacion = obtenerReservaValidada();
            if (!validacion.valida) {
                error.textContent = validacion.mensaje;
                error.hidden = false;
                return;
            }
            await guardarEstadoMesa(unidadSeleccionada, estado, {
                fechaReserva: validacion.fechaIso,
                clientes: cantidad,
                nombre,
                correo
            });
            return;
        }

        if (estado === "inactiva") {
            const motivo = (elemento("inputMotivoInactiva")?.value || "").trim();
            if (motivo.length < 3) {
                error.textContent = "Debes escribir una justificación de por qué la mesa queda inactiva.";
                error.hidden = false;
                elemento("inputMotivoInactiva")?.focus();
                return;
            }
            await guardarEstadoMesa(unidadSeleccionada, estado, { motivoInactiva: motivo });
            return;
        }
    }

    async function guardarEstadoMesa(unidad, estado, datos = {}) {
        const estadosApi = {
            libre: "DISPONIBLE",
            ocupada: "OCUPADA",
            reservada: "RESERVADA",
            inactiva: "INACTIVA"
        };
        const boton = elemento("btnAccion");
        if (boton) boton.disabled = true;
        try {
            const numeros = unidad.miembros.map((m) => m.numero);
            if (numeros.length === 1) {
                const payload = {
                    numero_mesa: numeros[0],
                    estado: estadosApi[estado]
                };
                if (estado === "ocupada") {
                    payload.ocupantes = datos.clientes || 1;
                    if (datos.capacidad) payload.capacidad = datos.capacidad;
                    if (datos.nombre) payload.cliente_nombre = datos.nombre;
                    if (datos.correo) payload.cliente_correo = datos.correo;
                }
                if (estado === "inactiva" && datos.motivoInactiva) {
                    payload.motivo_inactiva = datos.motivoInactiva;
                }
                if (estado === "reservada" && datos.fechaReserva) {
                    payload.fecha_reserva = datos.fechaReserva;
                    payload.ocupantes = datos.clientes || 1;
                    if (datos.nombre) payload.cliente_nombre = datos.nombre;
                    if (datos.correo) payload.cliente_correo = datos.correo;
                }
                await window.RequestyAPI.post("api/mesas", payload);
            } else {
                const payload = {
                    numeros_mesa: numeros,
                    estado: estadosApi[estado]
                };
                if (estado === "ocupada") {
                    payload.ocupantes = datos.clientes || 1;
                    if (datos.nombre) payload.cliente_nombre = datos.nombre;
                    if (datos.correo) payload.cliente_correo = datos.correo;
                }
                if (estado === "reservada" && datos.fechaReserva) {
                    payload.fecha_reserva = datos.fechaReserva;
                    payload.ocupantes = datos.clientes || 1;
                    if (datos.nombre) payload.cliente_nombre = datos.nombre;
                    if (datos.correo) payload.cliente_correo = datos.correo;
                }
                if (estado === "inactiva" && datos.motivoInactiva) {
                    payload.motivo_inactiva = datos.motivoInactiva;
                }
                await window.RequestyAPI.post("api/mesas", payload);
            }

            let clientesRestantes = datos.clientes || 0;
            const ahora = Date.now();
            unidad.miembros.forEach((mesa) => {
                mesa.estado = estado;
                if (estado === "ocupada") {
                    if (datos.capacidad && unidad.miembros.length === 1) {
                        mesa.capacidad = datos.capacidad;
                    }
                    mesa.clientes = Math.min(mesa.capacidad, clientesRestantes);
                    clientesRestantes -= mesa.clientes;
                    mesa.ocupadaDesde = mesa.ocupadaDesde || ahora;
                    mesa.clienteNombre = datos.nombre || "";
                    mesa.clienteCorreo = datos.correo || "";
                    mesa.fechaReserva = "";
                    mesa.motivoInactiva = "";
                    return;
                }
                mesa.clientes = estado === "reservada" ? Math.min(mesa.capacidad, clientesRestantes) : 0;
                if (estado === "reservada") clientesRestantes -= mesa.clientes;
                mesa.pedidos = 0;
                mesa.tiempo = 0;
                mesa.ocupadaDesde = 0;
                mesa.clienteNombre = estado === "reservada" ? (datos.nombre || "") : "";
                mesa.clienteCorreo = estado === "reservada" ? (datos.correo || "") : "";
                mesa.fechaReserva = estado === "reservada" ? datos.fechaReserva : "";
                mesa.motivoInactiva = estado === "inactiva" ? (datos.motivoInactiva || "") : "";
            });

            cerrarModalMesa();
            renderizarMesas();
            actualizarStats();
            if (estado === "ocupada") {
                mostrarToast(
                    datos.esEdicion
                        ? `${unidad.nombre} actualizada (${datos.clientes} cliente(s)).`
                        : `${unidad.nombre} asignada a ${datos.clientes} cliente(s).`
                );
            } else if (estado === "reservada") {
                mostrarToast(`${unidad.nombre} reservada para ${formatearFechaReserva(datos.fechaReserva)}.`);
            } else if (estado === "libre") {
                mostrarToast(`${unidad.nombre} quedó disponible.`);
            } else {
                mostrarToast(`${unidad.nombre} quedó inactiva: ${datos.motivoInactiva}`);
            }
        } catch (errorServidor) {
            const error = estado === "ocupada"
                ? elemento("errorClientes")
                : estado === "reservada"
                    ? elemento("errorReserva")
                    : estado === "inactiva"
                        ? (elemento("errorInactiva") || elemento("errorEstadoMesa"))
                        : elemento("errorEstadoMesa");
            error.textContent = errorServidor.message || "No se pudo actualizar el estado de la mesa.";
            error.hidden = false;
            mostrarToast(error.textContent, "error");
        } finally {
            if (boton) boton.disabled = false;
        }
    }

    function normalizarFechaReserva(valor) {
        if (typeof valor !== "string" || !valor.trim()) return "";
        const fecha = new Date(valor);
        return Number.isNaN(fecha.getTime()) ? "" : fecha.toISOString();
    }

    function formatearFechaYmdLocal(fecha) {
        const pad = (valor) => String(valor).padStart(2, "0");
        return `${fecha.getFullYear()}-${pad(fecha.getMonth() + 1)}-${pad(fecha.getDate())}`;
    }

    function obtenerLimitesReserva() {
        const ahora = new Date();
        const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate(), 0, 0, 0, 0);
        const maxFecha = new Date(hoy);
        maxFecha.setDate(maxFecha.getDate() + 15);

        const minutosAhora = ahora.getHours() * 60 + ahora.getMinutes();
        // Si hoy ya pasaron las 6:00 PM (18:00), hoy queda bloqueado y el primer día seleccionable es mañana
        const minFecha = new Date(hoy);
        if (minutosAhora > 18 * 60) {
            minFecha.setDate(minFecha.getDate() + 1);
        }

        return {
            ahora,
            hoyYmd: formatearFechaYmdLocal(hoy),
            minYmd: formatearFechaYmdLocal(minFecha),
            maxYmd: formatearFechaYmdLocal(maxFecha),
            minutosAhora
        };
    }

    function formatearEtiquetaHora12(minutosTotales) {
        const h24 = Math.floor(minutosTotales / 60);
        const min = minutosTotales % 60;
        const h12 = h24 % 12 || 12;
        const periodo = h24 < 12 ? "AM" : "PM";
        return `${String(h12).padStart(2, "0")}:${String(min).padStart(2, "0")} ${periodo}`;
    }

    function poblarOpcionesHoraReserva(diaYmd, horaPreferida = "") {
        const selectHora = elemento("selectHoraReserva");
        if (!selectHora) return false;
        const limites = obtenerLimitesReserva();
        selectHora.replaceChildren();

        const fueraDeRangoFecha = !diaYmd || diaYmd < limites.minYmd || diaYmd > limites.maxYmd;
        if (fueraDeRangoFecha) {
            const opt = document.createElement("option");
            opt.value = "";
            opt.textContent = "Horario bloqueado (fecha fuera de rango)";
            selectHora.appendChild(opt);
            selectHora.disabled = true;
            return false;
        }

        const esHoy = diaYmd === limites.hoyYmd;
        let primeraDisponible = "";

        // Horario estrictamente de 8:00 AM (480 min) a 6:00 PM (1080 min) del mismo día
        for (let min = 8 * 60; min <= 18 * 60; min += 30) {
            const hh = String(Math.floor(min / 60)).padStart(2, "0");
            const mm = String(min % 60).padStart(2, "0");
            const valor = `${hh}:${mm}`;
            const yaPasoHoy = esHoy && min < limites.minutosAhora;

            const opt = document.createElement("option");
            opt.value = valor;
            opt.textContent = formatearEtiquetaHora12(min) + (yaPasoHoy ? " (ya pasó)" : "");
            opt.disabled = yaPasoHoy;
            if (!yaPasoHoy && !primeraDisponible) {
                primeraDisponible = valor;
            }
            selectHora.appendChild(opt);
        }

        if (!primeraDisponible) {
            selectHora.disabled = true;
            return false;
        }

        selectHora.disabled = false;
        if (horaPreferida && Array.from(selectHora.options).some((o) => o.value === horaPreferida && !o.disabled)) {
            selectHora.value = horaPreferida;
        } else {
            selectHora.value = primeraDisponible;
        }
        return true;
    }

    function configurarVentanaReserva(fechaIsoPrevia = "") {
        const inputDia = elemento("inputDiaReserva");
        if (!inputDia) return;
        const limites = obtenerLimitesReserva();
        inputDia.min = limites.minYmd;
        inputDia.max = limites.maxYmd;

        let diaInicial = limites.minYmd;
        let horaInicial = "";
        if (fechaIsoPrevia) {
            const dPrev = new Date(fechaIsoPrevia);
            if (!Number.isNaN(dPrev.getTime())) {
                const ymdPrev = formatearFechaYmdLocal(dPrev);
                if (ymdPrev >= limites.minYmd && ymdPrev <= limites.maxYmd) {
                    diaInicial = ymdPrev;
                    horaInicial = `${String(dPrev.getHours()).padStart(2, "0")}:${String(dPrev.getMinutes()).padStart(2, "0")}`;
                }
            }
        }
        inputDia.value = diaInicial;
        poblarOpcionesHoraReserva(diaInicial, horaInicial);
    }

    function manejarCambioDiaReserva() {
        limpiarErrorReserva();
        const dia = elemento("inputDiaReserva")?.value || "";
        const horaActual = elemento("selectHoraReserva")?.value || "";
        poblarOpcionesHoraReserva(dia, horaActual);
        evaluarBloqueoReservaUI();
    }

    function evaluarBloqueoReservaUI() {
        if (!unidadSeleccionada || unidadSeleccionada.estado !== "libre" && unidadSeleccionada.estado !== "inactiva" && unidadSeleccionada.estado !== "mixta") {
            return;
        }
        if (elemento("selectEstadoMesa")?.value !== "reservada") {
            setCamposFormularioAsignacionDeshabilitados(false);
            return;
        }

        const validacion = obtenerReservaValidada();
        const boton = elemento("btnAccion");
        const errorRes = elemento("errorReserva");

        if (!validacion.valida) {
            // Bloquear formulario y botón si la fecha ya pasó, supera los 15 días o está fuera de 8:00 AM - 6:00 PM
            setCamposFormularioAsignacionDeshabilitados(true);
            if (boton) boton.disabled = true;
            if (errorRes) {
                errorRes.textContent = validacion.mensaje;
                errorRes.hidden = false;
            }
        } else {
            setCamposFormularioAsignacionDeshabilitados(false);
            if (boton) boton.disabled = false;
            if (errorRes) {
                errorRes.hidden = true;
                errorRes.textContent = "";
            }
        }
    }

    function obtenerReservaValidada() {
        const dia = (elemento("inputDiaReserva")?.value || "").trim();
        const hora = (elemento("selectHoraReserva")?.value || "").trim();
        const limites = obtenerLimitesReserva();

        if (!dia) {
            return {
                valida: false,
                mensaje: "Selecciona una fecha válida (desde hoy hasta máximo 15 días)."
            };
        }
        if (dia < limites.hoyYmd) {
            return {
                valida: false,
                mensaje: "Fecha bloqueada: no se pueden realizar reservas en días pasados."
            };
        }
        if (dia < limites.minYmd) {
            return {
                valida: false,
                mensaje: "El horario de hoy (8:00 AM – 6:00 PM) ya cerró. Selecciona desde mañana hasta máximo 15 días."
            };
        }
        if (dia > limites.maxYmd) {
            return {
                valida: false,
                mensaje: "Fecha bloqueada: solo se permiten reservas con un máximo de 15 días desde el día actual."
            };
        }
        if (!hora || !/^\d{2}:\d{2}$/.test(hora)) {
            return {
                valida: false,
                mensaje: "Selecciona una hora permitida entre 8:00 AM y 6:00 PM."
            };
        }

        const [hh, mm] = hora.split(":").map(Number);
        const totalMin = hh * 60 + mm;
        if (totalMin < 8 * 60 || totalMin > 18 * 60) {
            return {
                valida: false,
                mensaje: "Horario bloqueado: solo se permiten reservas entre las 8:00 AM y las 6:00 PM del mismo día."
            };
        }

        const [anio, mes, diaNum] = dia.split("-").map(Number);
        const fechaConstruida = new Date(anio, mes - 1, diaNum, hh, mm, 0, 0);
        if (Number.isNaN(fechaConstruida.getTime())) {
            return {
                valida: false,
                mensaje: "La fecha u hora seleccionada no es válida."
            };
        }
        if (dia === limites.hoyYmd && totalMin < limites.minutosAhora) {
            return {
                valida: false,
                mensaje: "Esa hora ya pasó en el día de hoy. Elige un horario disponible entre 8:00 AM y 6:00 PM."
            };
        }

        return {
            valida: true,
            fechaIso: fechaConstruida.toISOString(),
            mensaje: ""
        };
    }

    function formatearFechaReserva(valor) {
        const fecha = new Date(valor);
        if (Number.isNaN(fecha.getTime())) return "Fecha pendiente";
        const hora24 = fecha.getHours();
        const hora12 = hora24 % 12 || 12;
        const hora = String(hora12).padStart(2, "0");
        const minutos = String(fecha.getMinutes()).padStart(2, "0");
        const periodo = hora24 < 12 ? "AM" : "PM";
        const dia = String(fecha.getDate()).padStart(2, "0");
        const mes = String(fecha.getMonth() + 1).padStart(2, "0");
        const anio = fecha.getFullYear();
        return `${hora}:${minutos} ${periodo} · ${dia}/${mes}/${anio}`;
    }

    function abrirModalNuevaMesa() {
        if (!elemento("modalNuevaMesa")) return;
        elemento("errorNuevaMesa").hidden = true;
        elemento("errorNuevaMesa").textContent = "";
        elemento("capacidadNuevaMesa").value = "4";
        abrirDialogo("modalNuevaMesa", "modalNuevaMesaOverlay");
        elemento("capacidadNuevaMesa").focus();
    }

    function cerrarModalNuevaMesa() {
        if (!window.requestyPuedeCrearMesa || !elemento("modalNuevaMesa") || elemento("modalNuevaMesa").hidden) return;
        elemento("modalNuevaMesa").hidden = true;
        elemento("modalNuevaMesaOverlay").hidden = true;
        actualizarEstadoScroll();
    }

    function actualizarEstadoScroll() {
        const hayModalAbierto = !elemento("modalMesa")?.hidden
            || (window.requestyPuedeCrearMesa && !elemento("modalNuevaMesa")?.hidden);
        if (!hayModalAbierto) document.body.classList.remove("modal-abierto");
    }

    async function crearMesa(evento) {
        evento.preventDefault();
        const input = elemento("capacidadNuevaMesa");
        const capacidad = Number(input.value);
        const error = elemento("errorNuevaMesa");
        if (!Number.isInteger(capacidad) || capacidad < 1 || capacidad > 12) {
            error.textContent = "La capacidad debe estar entre 1 y 12 puestos.";
            error.hidden = false;
            return;
        }

        const boton = elemento("btnGuardarNuevaMesa");
        boton.disabled = true;
        error.hidden = true;
        try {
            const resultado = await window.RequestyAPI.post("api/mesas/crear", { capacidad });
            if (!resultado?.mesa) {
                throw new Error("El servidor no devolvió la mesa creada.");
            }
            const nuevaMesa = normalizarMesaServidor(resultado.mesa, []);
            mesas.push(nuevaMesa);
            mesas.sort((a, b) => a.numero - b.numero);
            cerrarModalNuevaMesa();
            renderizarMesas();
            actualizarStats();
            mostrarToast(`Mesa ${nuevaMesa.numero} agregada.`);
        } catch (errorServidor) {
            error.textContent = errorServidor.message || "No se pudo guardar la nueva mesa.";
            error.hidden = false;
            mostrarToast(error.textContent, "error");
        } finally {
            boton.disabled = false;
        }
    }

    function formatearTiempo(segundos) {
        const minutos = Math.floor(segundos / 60);
        const restantes = segundos % 60;
        return `${minutos}:${String(restantes).padStart(2, "0")}`;
    }

    window.addEventListener("requesty-data-sync", () => {
        if (!document.hidden) cargarMesasServidor();
    });
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) cargarMesasServidor();
    });

    document.addEventListener("DOMContentLoaded", iniciarMesas);
})();
