// Plano del restaurante y gestión de mesas conectado 100% a PostgreSQL (api/mesas, api/mesas/crear, api/mesas/horario)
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
    let agregandoReservaAdicional = false;
    let alertaOcupacionActiva = null;
    let alertaOcupacionDescartada = null;

    let horarioRestaurante = {
        apertura: "08:00",
        cierre: "18:00",
        apertura_min: 8 * 60,
        cierre_min: 18 * 60
    };

    const elemento = (id) => document.getElementById(id);

    function esc(valor) {
        return window.RequestyAPI ? window.RequestyAPI.escaparHTML(valor) : String(valor ?? "");
    }

    function getCookie(name) {
        const match = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
        return match ? decodeURIComponent(match[1]) : null;
    }

    function setCookie(name, value) {
        document.cookie = name + "=" + encodeURIComponent(value) + "; path=/; max-age=604800; SameSite=Strict";
    }

    window.setInterval(actualizarCuentaReserva, 1000);
    window.setInterval(cargarMesasServidor, 15000);

    function aplicarHorarioServidor(h) {
        if (!h || typeof h !== "object") return;
        const ap = typeof h.apertura === "string" && /^\d{2}:\d{2}$/.test(h.apertura) ? h.apertura : horarioRestaurante.apertura;
        const ci = typeof h.cierre === "string" && /^\d{2}:\d{2}$/.test(h.cierre) ? h.cierre : horarioRestaurante.cierre;
        const [ah, am] = ap.split(":").map(Number);
        const [ch, cm] = ci.split(":").map(Number);
        const rawApMin = ah * 60 + am;
        const rawCiMin = ch * 60 + cm;
        const apMin = Number.isFinite(Number(h.apertura_min)) ? Number(h.apertura_min) : Math.ceil(rawApMin / 30) * 30;
        const ciMin = Number.isFinite(Number(h.cierre_min)) ? Number(h.cierre_min) : Math.floor(rawCiMin / 30) * 30;

        horarioRestaurante = {
            apertura: ap,
            cierre: ci,
            apertura_min: apMin,
            cierre_min: ciMin >= apMin ? ciMin : apMin
        };
        actualizarEtiquetaBotonHorario();
    }

    function actualizarEtiquetaBotonHorario() {
        const lbl = elemento("lblBotonHorario");
        if (!lbl) return;
        lbl.textContent = `Horario (${formatearEtiquetaHora12(horarioRestaurante.apertura_min)} – ${formatearEtiquetaHora12(horarioRestaurante.cierre_min)})`;
    }

    function normalizarEstado(estado) {
        const valor = String(estado ?? "").trim().toLocaleLowerCase("es");
        if (["libre", "disponible"].includes(valor)) return "libre";
        if (["ocupada", "ocupado"].includes(valor)) return "ocupada";
        if (valor === "reservada") return "reservada";
        return "inactiva";
    }

    function normalizarListaReservas(mesa, numeroMesa) {
        const listaCruda = Array.isArray(mesa.reservas_activas) ? mesa.reservas_activas : [];
        const normalizadas = listaCruda
            .map((r) => {
                const fechaIso = normalizarFechaReserva(String(r.fecha_reserva || ""));
                const idRes = Number(r.id_reserva_mesa) || 0;
                if (!idRes || !fechaIso) return null;
                return {
                    id: idRes,
                    numeroMesa: Number(r.numero_mesa ?? numeroMesa),
                    fecha: fechaIso,
                    ts: Date.parse(fechaIso),
                    ocupantes: Math.max(1, Number(r.ocupantes) || 1),
                    motivo: String(r.motivo_reserva || ""),
                    clienteNombre: String(r.cliente_nombre || ""),
                    clienteCorreo: String(r.cliente_correo || ""),
                    clienteTelefono: String(r.cliente_telefono || "")
                };
            })
            .filter(Boolean)
            .sort((a, b) => a.ts - b.ts);

        if (!normalizadas.length && mesa.id_reserva_mesa && mesa.reserva_fecha) {
            const fechaFallback = normalizarFechaReserva(String(mesa.reserva_fecha));
            if (fechaFallback) {
                normalizadas.push({
                    id: Number(mesa.id_reserva_mesa),
                    numeroMesa,
                    fecha: fechaFallback,
                    ts: Date.parse(fechaFallback),
                    ocupantes: Math.max(1, Number(mesa.reserva_ocupantes) || 1),
                    motivo: String(mesa.motivo_reserva || ""),
                    clienteNombre: String(mesa.reserva_cliente_nombre || ""),
                    clienteCorreo: String(mesa.reserva_cliente_correo || ""),
                    clienteTelefono: String(mesa.reserva_cliente_telefono || "")
                });
            }
        }

        return normalizadas;
    }

    function normalizarMesaServidor(mesa, previas = []) {
        const numero = Number(mesa.numero_mesa ?? mesa.numero ?? mesa.id);
        const previa = previas.find((actual) => Number(actual.numero) === numero);
        const estado = normalizarEstado(mesa.estado);
        const tsOcupacion = mesa.hora_ocupacion ? Date.parse(mesa.hora_ocupacion) : (previa?.ocupadaDesde || 0);
        const ocupadaDesde = estado === "ocupada" && Number.isFinite(tsOcupacion) ? tsOcupacion : 0;
        const tiempoSeg = ocupadaDesde > 0 ? Math.max(0, Math.floor((Date.now() - ocupadaDesde) / 1000)) : 0;
        const conCliente = estado === "ocupada" || estado === "reservada";
        const reservas = normalizarListaReservas(mesa, numero);
        const proxima = reservas[0] || null;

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
            clienteTelefono: conCliente ? String(mesa.cliente_telefono ?? previa?.clienteTelefono ?? "") : "",
            reservas,
            fechaReserva: proxima ? proxima.fecha : "",
            reservaId: proxima ? proxima.id : null,
            reservaClienteNombre: proxima ? proxima.clienteNombre : "",
            reservaClienteCorreo: proxima ? proxima.clienteCorreo : "",
            reservaClienteTelefono: proxima ? proxima.clienteTelefono : "",
            reservaMotivo: proxima ? proxima.motivo : "",
            reservaOcupantes: proxima ? proxima.ocupantes : 0,
            motivoInactiva: String(mesa.motivo_inactiva ?? previa?.motivoInactiva ?? "")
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
            const seleccionAnterior = unidadSeleccionada?.key || null;
            const res = await window.RequestyAPI.get("api/mesas", null, { silent: true });
            if (res?.horario) aplicarHorarioServidor(res.horario);
            const lista = Array.isArray(res?.mesas) ? res.mesas : [];
            mesas = lista.map((m) => normalizarMesaServidor(m, mesas));
            reconciliarCombinaciones();
            renderizarMesas();
            actualizarStats();
            if (seleccionAnterior && elemento("modalMesa") && !elemento("modalMesa").hidden) {
                const actualizada = obtenerUnidades().find((unidad) => unidad.key === seleccionAnterior);
                if (actualizada) {
                    unidadSeleccionada = actualizada;
                    if (elemento("modalEstadoTexto")) elemento("modalEstadoTexto").textContent = etiquetaEstado(actualizada.estado);
                    if (elemento("modalMotivoInactiva")) {
                        elemento("modalMotivoInactiva").textContent = actualizada.motivoInactiva || "Motivo no registrado";
                    }
                    renderizarApartadoReservasModal(actualizada);
                    if (!editandoMesaOcupada && !agregandoReservaAdicional) {
                        actualizarCamposEstadoMesa();
                    }
                    actualizarCuentaReserva();
                }
            }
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
            try {
                const parsedHorario = JSON.parse(bootEl.dataset.horario || "null");
                if (parsedHorario) aplicarHorarioServidor(parsedHorario);
            } catch {
                // Usa horario por defecto
            }
            window.requestyPuedeCrearMesa = bootEl.dataset.puedeCrear === "1";
        }
        actualizarEtiquetaBotonHorario();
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
        elemento("btnNuevaReservaAdicional")?.addEventListener("click", activarNuevaReservaAdicional);
        elemento("btnCancelarEdicionOcupada")?.addEventListener("click", cancelarModoSecundarioModal);
        elemento("btnLiberarMesa")?.addEventListener("click", liberarMesaSeleccionada);
        elemento("btnActivarInactiva")?.addEventListener("click", habilitarMesaSeleccionada);
        elemento("selectEstadoMesa")?.addEventListener("change", actualizarCamposEstadoMesa);
        elemento("inputCapacidadMesa")?.addEventListener("input", sincronizarCapacidadEdicion);
        elemento("inputClientes")?.addEventListener("input", () => {
            limpiarErrorAsignacion();
            sincronizarControlesCantidadClientes();
        });
        elemento("btnClientesMenos")?.addEventListener("click", () => ajustarCantidadClientes(-1));
        elemento("btnClientesMas")?.addEventListener("click", () => ajustarCantidadClientes(1));
        elemento("btnAbrirCalendario")?.addEventListener("click", abrirCalendarioReserva);

        elemento("inputNombreCliente")?.addEventListener("input", () => {
            const el = elemento("inputNombreCliente");
            if (el) {
                const limpio = el.value.replace(/[^A-Za-zÁÉÍÓÚáéíóúÑñÜü\s'.-]/g, "");
                if (el.value !== limpio) el.value = limpio;
            }
            limpiarErrorAsignacion();
        });
        elemento("inputTelefonoCliente")?.addEventListener("input", () => {
            const el = elemento("inputTelefonoCliente");
            if (el) {
                const limpio = el.value.replace(/[^\d+]/g, "");
                if (el.value !== limpio) el.value = limpio;
            }
            limpiarErrorAsignacion();
        });
        elemento("inputCorreoCliente")?.addEventListener("input", limpiarErrorAsignacion);
        elemento("inputDiaReserva")?.addEventListener("change", manejarCambioDiaReserva);
        elemento("inputDiaReserva")?.addEventListener("input", manejarCambioDiaReserva);
        elemento("selectHoraReserva")?.addEventListener("change", () => {
            limpiarErrorReserva();
            evaluarBloqueoReservaUI();
        });
        elemento("selectMotivoInactiva")?.addEventListener("change", sincronizarSelectorMotivoInactiva);
        elemento("inputMotivoInactivaOtro")?.addEventListener("input", limpiarErrorInactiva);
        elemento("inputMotivoReserva")?.addEventListener("input", limpiarErrorReserva);

        elemento("listaReservasMesa")?.addEventListener("click", (e) => {
            const btnLlegada = e.target.closest("[data-llegada-reserva]");
            if (btnLlegada) {
                const idRes = Number(btnLlegada.dataset.llegadaReserva);
                if (idRes > 0) registrarLlegadaReservaIndividual(idRes);
                return;
            }
            const btnCancelar = e.target.closest("[data-cancelar-reserva]");
            if (btnCancelar) {
                const idRes = Number(btnCancelar.dataset.cancelarReserva);
                if (idRes > 0) liberarReservaIndividual(idRes);
            }
        });

        if (window.requestyPuedeCrearMesa) {
            elemento("btnAgregarMesa")?.addEventListener("click", abrirModalNuevaMesa);
            elemento("btnCerrarNuevaMesa")?.addEventListener("click", cerrarModalNuevaMesa);
            elemento("modalNuevaMesaOverlay")?.addEventListener("click", cerrarModalNuevaMesa);
            elemento("formNuevaMesa")?.addEventListener("submit", crearMesa);

            elemento("btnConfigHorario")?.addEventListener("click", abrirModalHorario);
            elemento("btnCerrarModalHorario")?.addEventListener("click", cerrarModalHorario);
            elemento("btnCancelarModalHorario")?.addEventListener("click", cerrarModalHorario);
            elemento("modalHorarioOverlay")?.addEventListener("click", cerrarModalHorario);
            elemento("inputHoraApertura")?.addEventListener("input", actualizarPreviewHorarioModal);
            elemento("inputHoraCierre")?.addEventListener("input", actualizarPreviewHorarioModal);
            elemento("formHorarioRestaurante")?.addEventListener("submit", guardarHorarioRestaurante);
        }

        document.addEventListener("keydown", (evento) => {
            if (evento.key === "Escape") {
                cerrarModalMesa();
                cerrarModalNuevaMesa();
                cerrarModalHorario();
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

        const todasReservas = miembros
            .flatMap((mesa) => Array.isArray(mesa.reservas) ? mesa.reservas : [])
            .sort((a, b) => a.ts - b.ts);
        const proximaReserva = todasReservas[0] || null;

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
            reservas: todasReservas,
            proximaReserva,
            fechaReserva: proximaReserva ? proximaReserva.fecha : "",
            reservaIds: todasReservas.map((r) => r.id),
            reservaClienteNombre: proximaReserva ? proximaReserva.clienteNombre : "",
            reservaClienteCorreo: proximaReserva ? proximaReserva.clienteCorreo : "",
            reservaClienteTelefono: proximaReserva ? proximaReserva.clienteTelefono : "",
            reservaMotivo: proximaReserva ? proximaReserva.motivo : "",
            reservaOcupantes: proximaReserva ? proximaReserva.ocupantes : 0,
            motivoInactiva: miembros.map((mesa) => mesa.motivoInactiva).find(Boolean) || "",
            clienteNombre: [...new Set(miembros.map((mesa) => mesa.clienteNombre).filter(Boolean))].join(", "),
            clienteCorreo: [...new Set(miembros.map((mesa) => mesa.clienteCorreo).filter(Boolean))].join(", "),
            clienteTelefono: [...new Set(miembros.map((mesa) => mesa.clienteTelefono).filter(Boolean))].join(", ")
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

            // Sin icono de cubiertos: únicamente "Mesa X" + estado
            const filaTop = document.createElement("div");
            filaTop.className = "mesa-card-top";
            const nombre = document.createElement("strong");
            nombre.className = "mesa-number";
            nombre.textContent = unidad.nombre;
            const estado = document.createElement("span");
            estado.className = "mesa-status";
            estado.textContent = etiquetaEstado(unidad.estado).toUpperCase();
            filaTop.append(nombre, estado);

            const escenario = crearEscenarioMesa(unidad);

            const filaBottom = document.createElement("div");
            filaBottom.className = "mesa-card-bottom";
            const capacidad = document.createElement("span");
            capacidad.className = "mesa-capacity";
            capacidad.textContent = `${unidad.capacidad} ${unidad.capacidad === 1 ? "puesto" : "puestos"}`;

            const detalleDer = document.createElement("span");
            detalleDer.className = "mesa-card-meta";
            if (unidad.estado === "ocupada") {
                detalleDer.textContent = unidad.clienteNombre
                    ? unidad.clienteNombre
                    : `${unidad.clientes || 1} cliente(s)`;
            } else if (unidad.estado === "reservada") {
                detalleDer.textContent = unidad.reservaClienteNombre || `${unidad.reservaOcupantes || 1} pers.`;
            } else if (unidad.estado === "inactiva") {
                detalleDer.classList.add("mesa-inactive-reason-text");
                detalleDer.textContent = unidad.motivoInactiva || "Inactiva";
            } else {
                detalleDer.textContent = "Libre";
            }
            filaBottom.append(capacidad, detalleDer);

            botonMesa.append(filaTop, escenario, filaBottom);

            // Vista rápida: mostrar SIEMPRE la reserva más cercana si la mesa tiene 1 o más reservas activas
            if (unidad.proximaReserva) {
                const proximaEl = document.createElement("span");
                proximaEl.className = "mesa-next-reservation";
                const extraCount = unidad.reservas.length > 1 ? ` (+${unidad.reservas.length - 1} más)` : "";
                proximaEl.textContent = `Próxima reserva: ${formatearFechaReservaCorta(unidad.proximaReserva.fecha)}${extraCount}`;
                botonMesa.appendChild(proximaEl);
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
                    x: 50 + Math.cos(angulo) * 40,
                    y: 50 + Math.sin(angulo) * 44
                });
            }
            return asientos;
        }

        const arriba = Math.ceil(capacidad / 2);
        const abajo = Math.floor(capacidad / 2);
        for (let indice = 0; indice < arriba; indice++) {
            asientos.push({ x: ((indice + 1) / (arriba + 1)) * 100, y: 8 });
        }
        for (let indice = 0; indice < abajo; indice++) {
            asientos.push({ x: ((indice + 1) / (abajo + 1)) * 100, y: 92 });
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
            window.setTimeout(() => toast.remove(), opciones.duracion || 6500);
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

    function renderizarApartadoReservasModal(unidad) {
        const box = elemento("apartadoReservasMesa");
        const lista = elemento("listaReservasMesa");
        const lbl = elemento("etiquetaReservaActual");
        if (!box || !lista) return;

        const reservas = Array.isArray(unidad?.reservas) ? unidad.reservas : [];
        if (!reservas.length) {
            box.hidden = true;
            lista.innerHTML = "";
            return;
        }

        box.hidden = false;
        if (lbl) {
            lbl.textContent = reservas.length === 1
                ? "Reserva programada (1)"
                : `Reservas programadas (${reservas.length})`;
        }

        const ahora = Date.now();
        lista.innerHTML = reservas.map((res, idx) => {
            const esMasCercana = idx === 0;
            const enVentanaLlegada = ahora >= res.ts && ahora < res.ts + 30 * 60 * 1000 && unidad.estado !== "inactiva";
            const contacto = [res.clienteNombre || "Cliente", res.clienteTelefono, res.clienteCorreo].filter(Boolean).join(" · ");

            return `<div class="mesa-reserva-item ${esMasCercana ? "is-nearest" : ""}">
                <div class="mesa-reserva-item-top">
                    <div class="mesa-reserva-item-when">
                        ${esMasCercana ? '<span class="mesa-nearest-pill">Más cercana</span>' : ""}
                        <strong>${esc(formatearFechaReserva(res.fecha))}</strong>
                    </div>
                    <span class="mesa-reserva-guests">${Number(res.ocupantes)} pers.</span>
                </div>
                <div class="mesa-reserva-item-client">${esc(contacto)}</div>
                ${res.motivo ? `<div class="mesa-reserva-item-motivo">${esc(res.motivo)}</div>` : ""}
                <div class="mesa-reserva-item-actions">
                    ${enVentanaLlegada ? `<button type="button" class="btn-reserva-mini btn-reserva-arrive" data-llegada-reserva="${Number(res.id)}">Registrar llegada</button>` : ""}
                    <button type="button" class="btn-reserva-mini btn-reserva-cancel" data-cancelar-reserva="${Number(res.id)}">Cancelar</button>
                </div>
            </div>`;
        }).join("");
    }

    function sincronizarSelectorMotivoInactiva() {
        limpiarErrorInactiva();
        const sel = elemento("selectMotivoInactiva");
        const wrapOtro = elemento("otroMotivoInactivaWrap");
        if (!sel || !wrapOtro) return;
        const esOtro = sel.value === "OTRO";
        wrapOtro.hidden = !esOtro;
        if (esOtro) {
            elemento("inputMotivoInactivaOtro")?.focus();
        }
    }

    function preseleccionarMotivoInactiva(motivoGuardado) {
        const sel = elemento("selectMotivoInactiva");
        const inputOtro = elemento("inputMotivoInactivaOtro");
        if (!sel) return;
        const texto = String(motivoGuardado || "").trim();
        if (!texto) {
            sel.value = "Limpieza";
            if (inputOtro) inputOtro.value = "";
            sincronizarSelectorMotivoInactiva();
            return;
        }
        const opcionExacta = Array.from(sel.options).find((o) => o.value !== "OTRO" && o.value.toLowerCase() === texto.toLowerCase());
        if (opcionExacta) {
            sel.value = opcionExacta.value;
            if (inputOtro) inputOtro.value = "";
        } else {
            sel.value = "OTRO";
            if (inputOtro) inputOtro.value = texto.replace(/^Otro:\s*/i, "");
        }
        sincronizarSelectorMotivoInactiva();
    }

    function abrirModalMesa(unidad) {
        unidadSeleccionada = unidad;
        editandoMesaOcupada = false;
        agregandoReservaAdicional = false;

        const cliente = [...new Set(unidad.miembros.map((m) => m.clienteNombre).filter(Boolean))].join(", ");
        const telefono = [...new Set(unidad.miembros.map((m) => m.clienteTelefono).filter(Boolean))].join(", ");
        const correo = [...new Set(unidad.miembros.map((m) => m.clienteCorreo).filter(Boolean))].join(", ");
        const datosCliente = [cliente, telefono, correo].filter(Boolean).join(" · ");

        elemento("modalTitle").textContent = unidad.nombre;
        if (elemento("modalEstadoTexto")) elemento("modalEstadoTexto").textContent = etiquetaEstado(unidad.estado);
        elemento("modalCapacidad").textContent = `${unidad.capacidad} ${unidad.capacidad === 1 ? "puesto" : "puestos"}`;
        if (elemento("modalClientes")) {
            const cantMostrar = unidad.estado === "reservada"
                ? (unidad.reservaOcupantes || unidad.clientes)
                : unidad.clientes;
            elemento("modalClientes").textContent = cantMostrar ? String(cantMostrar) : "-";
        }
        if (elemento("modalTiempo")) elemento("modalTiempo").textContent = unidad.tiempo ? formatearTiempo(unidad.tiempo) : "-";
        if (elemento("modalPedidos")) elemento("modalPedidos").textContent = String(unidad.pedidos);
        if (elemento("modalClienteAsignado")) elemento("modalClienteAsignado").textContent = datosCliente || "-";
        if (elemento("modalMotivoInactiva")) elemento("modalMotivoInactiva").textContent = unidad.motivoInactiva || "Motivo no registrado";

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
            elemento("labelCapacidadMesa").textContent = "Capacidad";
        }

        const inputClientes = elemento("inputClientes");
        inputClientes.max = String(unidad.capacidad);
        inputClientes.value = String(Math.max(1, unidad.clientes || 1));
        sincronizarControlesCantidadClientes();
        elemento("inputNombreCliente").value = unidad.clienteNombre || "";
        if (elemento("inputTelefonoCliente")) elemento("inputTelefonoCliente").value = unidad.clienteTelefono || "";
        elemento("inputCorreoCliente").value = unidad.clienteCorreo || "";
        if (elemento("inputMotivoReserva")) elemento("inputMotivoReserva").value = "";

        configurarVentanaReserva("");
        preseleccionarMotivoInactiva(unidad.motivoInactiva || "");
        renderizarApartadoReservasModal(unidad);

        actualizarCamposEstadoMesa();
        actualizarCuentaReserva();
        abrirDialogo("modalMesa", "modalOverlay");
    }

    function activarEdicionOcupada() {
        if (!unidadSeleccionada || unidadSeleccionada.estado !== "ocupada") return;
        editandoMesaOcupada = true;
        agregandoReservaAdicional = false;
        elemento("inputNombreCliente").value = unidadSeleccionada.clienteNombre || "";
        if (elemento("inputTelefonoCliente")) elemento("inputTelefonoCliente").value = unidadSeleccionada.clienteTelefono || "";
        elemento("inputCorreoCliente").value = unidadSeleccionada.clienteCorreo || "";
        actualizarCamposEstadoMesa();
        elemento("inputNombreCliente")?.focus();
    }

    function activarNuevaReservaAdicional() {
        if (!unidadSeleccionada || unidadSeleccionada.estado === "inactiva") return;
        agregandoReservaAdicional = true;
        editandoMesaOcupada = false;
        elemento("inputClientes").max = String(unidadSeleccionada.capacidad);
        elemento("inputClientes").value = "1";
        elemento("inputNombreCliente").value = "";
        if (elemento("inputTelefonoCliente")) elemento("inputTelefonoCliente").value = "";
        elemento("inputCorreoCliente").value = "";
        if (elemento("inputMotivoReserva")) elemento("inputMotivoReserva").value = "";
        configurarVentanaReserva("");
        sincronizarControlesCantidadClientes();
        actualizarCamposEstadoMesa();
    }

    function cancelarModoSecundarioModal() {
        if (!unidadSeleccionada) return;
        editandoMesaOcupada = false;
        agregandoReservaAdicional = false;
        const esUnidadSimple = unidadSeleccionada.miembros.length === 1;
        if (elemento("inputCapacidadMesa")) {
            elemento("inputCapacidadMesa").value = String(esUnidadSimple ? unidadSeleccionada.miembros[0].capacidad : unidadSeleccionada.capacidad);
        }
        if (elemento("inputClientes")) {
            elemento("inputClientes").max = String(unidadSeleccionada.capacidad);
            elemento("inputClientes").value = String(Math.max(1, unidadSeleccionada.clientes || 1));
        }
        elemento("inputNombreCliente").value = unidadSeleccionada.clienteNombre || "";
        if (elemento("inputTelefonoCliente")) elemento("inputTelefonoCliente").value = unidadSeleccionada.clienteTelefono || "";
        elemento("inputCorreoCliente").value = unidadSeleccionada.clienteCorreo || "";
        sincronizarControlesCantidadClientes();
        actualizarCamposEstadoMesa();
    }

    function sincronizarCapacidadEdicion() {
        if (!unidadSeleccionada) return;
        limpiarErrorAsignacion();
        const esUnidadSimple = unidadSeleccionada.miembros.length === 1;
        if (!esUnidadSimple) return;
        const capVal = Number(elemento("inputCapacidadMesa")?.value || unidadSeleccionada.capacidad);
        const capSegura = Number.isInteger(capVal) ? Math.min(12, Math.max(1, capVal)) : unidadSeleccionada.capacidad;
        if (elemento("inputClientes")) {
            elemento("inputClientes").max = String(capSegura);
            if (Number(elemento("inputClientes").value) > capSegura) {
                elemento("inputClientes").value = String(capSegura);
            }
        }
        sincronizarControlesCantidadClientes();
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
        agregandoReservaAdicional = false;
        actualizarEstadoScroll();
    }

    function limpiarErrorAsignacion() {
        elemento("errorClientes").hidden = true;
        elemento("errorClientes").textContent = "";
    }

    function ajustarCantidadClientes(delta) {
        const input = elemento("inputClientes");
        if (!input || input.disabled) return;
        const minimo = Number(input.min) || 1;
        const maximo = input.max ? Number(input.max) : Number.MAX_SAFE_INTEGER;
        const actual = input.value === "" ? minimo : Number(input.value);
        input.value = String(Math.max(minimo, Math.min(maximo, actual + delta)));
        input.dispatchEvent(new Event("input", { bubbles: true }));
    }

    function sincronizarControlesCantidadClientes() {
        const input = elemento("inputClientes");
        const btnMenos = elemento("btnClientesMenos");
        const btnMas = elemento("btnClientesMas");
        if (!input || !btnMenos || !btnMas) return;
        const cantidad = Number(input.value) || 1;
        const maximo = input.max ? Number(input.max) : Number.MAX_SAFE_INTEGER;
        btnMenos.disabled = input.disabled || cantidad <= (Number(input.min) || 1);
        btnMas.disabled = input.disabled || cantidad >= maximo;
    }

    function abrirCalendarioReserva() {
        const input = elemento("inputDiaReserva");
        if (!input) return;
        if (typeof input.showPicker === "function") {
            input.showPicker();
        } else {
            input.focus();
        }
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
        ["inputClientes", "inputNombreCliente", "inputTelefonoCliente", "inputCorreoCliente", "btnClientesMenos", "btnClientesMas"].forEach((id) => {
            if (elemento(id)) elemento(id).disabled = Boolean(bloqueado);
        });
        sincronizarControlesCantidadClientes();
    }

    function validarContactoClienteModal() {
        const nombre = (elemento("inputNombreCliente")?.value || "").trim();
        const telefono = (elemento("inputTelefonoCliente")?.value || "").trim().replace(/[\s\-().]+/g, "");
        const correo = (elemento("inputCorreoCliente")?.value || "").trim().toLocaleLowerCase("es");

        if (nombre.length < 2 || !/^[A-Za-zÁÉÍÓÚáéíóúÑñÜü\s'.-]{2,100}$/.test(nombre)) {
            elemento("inputNombreCliente")?.focus();
            return { valido: false, error: "El nombre del cliente es obligatorio (solo letras)." };
        }
        if (!telefono && !correo) {
            elemento("inputTelefonoCliente")?.focus();
            return { valido: false, error: "Ingresa al menos el teléfono o el correo del cliente (o ambos)." };
        }
        if (telefono && !/^\+?\d{7,15}$/.test(telefono)) {
            elemento("inputTelefonoCliente")?.focus();
            return { valido: false, error: "El teléfono debe tener entre 7 y 15 dígitos numéricos." };
        }
        if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo)) {
            elemento("inputCorreoCliente")?.focus();
            return { valido: false, error: "El correo ingresado no tiene un formato válido." };
        }
        return { valido: true, nombre, telefono, correo };
    }

    // Extiende automáticamente cualquier cuadro que quede impar en la cuadrícula para que jamás queden huecos vacíos
    function ajustarCuadrosSinEspaciosVacios() {
        const body = elemento("modalMesaBody");
        if (!body) return;
        const itemsCortos = Array.from(body.querySelectorAll(":scope > .info-item:not(.mesa-info-wide)"));
        itemsCortos.forEach((el) => el.classList.remove("mesa-info-span-full"));
        const visibles = itemsCortos.filter((el) => !el.hidden);
        if (visibles.length % 2 === 1) {
            visibles[visibles.length - 1].classList.add("mesa-info-span-full");
        }
    }

    function actualizarCamposEstadoMesa() {
        if (!unidadSeleccionada) return;
        elemento("errorClientes").hidden = true;
        elemento("errorReserva").hidden = true;
        if (elemento("errorInactiva")) elemento("errorInactiva").hidden = true;
        elemento("errorEstadoMesa").hidden = true;

        const estadoReal = unidadSeleccionada.estado;
        const tieneReservas = Array.isArray(unidadSeleccionada.reservas) && unidadSeleccionada.reservas.length > 0;
        const tieneClienteActual = Boolean(
            unidadSeleccionada.clienteNombre || unidadSeleccionada.clienteTelefono || unidadSeleccionada.clienteCorreo
        );
        const setHidden = (id, oculto) => {
            const el = elemento(id);
            if (el) el.hidden = Boolean(oculto);
        };

        setHidden("btnActivarInactiva", true);
        setHidden("btnLiberarMesa", true);
        setHidden("btnNuevaReservaAdicional", true);
        setHidden("motivoInactivaInfoGroup", estadoReal !== "inactiva");
        setHidden("apartadoReservasMesa", !tieneReservas || editandoMesaOcupada || agregandoReservaAdicional);

        // Si se pulsó "+ Nueva reserva" desde una mesa reservada u ocupada
        if (agregandoReservaAdicional) {
            setHidden("estadoSelectGroup", true);
            setHidden("estadoInfoGroup", true);
            setHidden("capacidadInfoGroup", true);
            setHidden("clientesInfoGroup", true);
            setHidden("tiempoInfoGroup", true);
            setHidden("pedidosInfoGroup", true);
            setHidden("clienteAsignadoGroup", true);
            setHidden("avisoMesaReservada", true);
            setHidden("inactivaInputGroup", true);
            setHidden("editarCapacidadWrap", true);
            setHidden("clientesInputWrap", false);
            setHidden("reservaInputGroup", false);
            setHidden("asignarInputGroup", false);

            const boton = elemento("btnAccion");
            boton.hidden = false;
            boton.textContent = "Guardar reserva";
            setHidden("btnEditarOcupada", true);
            setHidden("btnCancelarEdicionOcupada", false);
            evaluarBloqueoReservaUI();
            ajustarCuadrosSinEspaciosVacios();
            return;
        }

        // 1) MESA RESERVADA (en ventana activa): muestra información + lista de reservas + opción de agregar otra reserva
        if (estadoReal === "reservada") {
            setHidden("estadoSelectGroup", true);
            setHidden("estadoInfoGroup", false);
            setHidden("capacidadInfoGroup", false);
            setHidden("clientesInfoGroup", false);
            setHidden("tiempoInfoGroup", true);
            setHidden("pedidosInfoGroup", true);
            setHidden("clienteAsignadoGroup", true);
            setHidden("avisoMesaReservada", false);
            setHidden("reservaInputGroup", true);
            setHidden("asignarInputGroup", true);
            setHidden("editarCapacidadWrap", true);
            setHidden("clientesInputWrap", true);
            setHidden("inactivaInputGroup", true);
            setHidden("btnAccion", true);
            setHidden("btnEditarOcupada", true);
            setHidden("btnCancelarEdicionOcupada", true);
            setHidden("btnNuevaReservaAdicional", false);
            ajustarCuadrosSinEspaciosVacios();
            return;
        }

        setHidden("avisoMesaReservada", true);

        // 2) MESA OCUPADA: vista información + apartado reservas + botones Editar / + Nueva reserva / Liberar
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
                setHidden("clienteAsignadoGroup", !tieneClienteActual);
                setHidden("asignarInputGroup", true);
                setHidden("editarCapacidadWrap", true);

                setHidden("btnAccion", true);
                setHidden("btnEditarOcupada", false);
                setHidden("btnNuevaReservaAdicional", false);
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
                setHidden("editarCapacidadWrap", true);
                setHidden("clientesInputWrap", true);
                setCamposFormularioAsignacionDeshabilitados(false);
                ["inputCapacidadMesa", "inputClientes", "btnClientesMenos", "btnClientesMas"].forEach((id) => {
                    if (elemento(id)) elemento(id).disabled = true;
                });

                const boton = elemento("btnAccion");
                boton.hidden = false;
                boton.disabled = false;
                boton.textContent = "Guardar cambios";
                setHidden("btnEditarOcupada", true);
                setHidden("btnCancelarEdicionOcupada", false);
            }
            ajustarCuadrosSinEspaciosVacios();
            return;
        }

        // 3) MESA INACTIVA: muestra Estado + Capacidad en una fila completa, Motivo de inactividad extendido, y Reservas si existen
        if (estadoReal === "inactiva") {
            setHidden("estadoSelectGroup", true);
            setHidden("estadoInfoGroup", false);
            setHidden("capacidadInfoGroup", false);
            setHidden("clientesInfoGroup", true);
            setHidden("tiempoInfoGroup", true);
            setHidden("pedidosInfoGroup", true);
            setHidden("clienteAsignadoGroup", true);
            setHidden("reservaInputGroup", true);
            setHidden("asignarInputGroup", true);
            setHidden("inactivaInputGroup", true);
            setHidden("btnAccion", true);
            setHidden("btnEditarOcupada", true);
            setHidden("btnCancelarEdicionOcupada", true);
            setHidden("btnActivarInactiva", false);
            ajustarCuadrosSinEspaciosVacios();
            return;
        }

        // 4) MESA DISPONIBLE ("libre") o MIXTA
        setHidden("estadoSelectGroup", false);
        setHidden("estadoInfoGroup", true);
        setHidden("clientesInfoGroup", true);
        setHidden("tiempoInfoGroup", true);
        setHidden("pedidosInfoGroup", true);
        setHidden("clienteAsignadoGroup", true);
        setHidden("editarCapacidadWrap", true);
        setHidden("btnEditarOcupada", true);
        setHidden("btnCancelarEdicionOcupada", true);

        const estadoElegido = elemento("selectEstadoMesa").value || "ocupada";
        const esOcupada = estadoElegido === "ocupada";
        const esReservada = estadoElegido === "reservada";
        const esInactiva = estadoElegido === "inactiva";

        setHidden("capacidadInfoGroup", !esInactiva);
        setHidden("asignarInputGroup", !(esOcupada || esReservada));
        setHidden("reservaInputGroup", !esReservada);
        setHidden("inactivaInputGroup", !esInactiva);
        setHidden("clientesInputWrap", false);
        if (elemento("inputCapacidadMesa")) elemento("inputCapacidadMesa").disabled = false;

        const boton = elemento("btnAccion");
        boton.hidden = false;

        if (esOcupada) {
            setCamposFormularioAsignacionDeshabilitados(false);
            boton.disabled = false;
            boton.textContent = "Asignar mesa";
        } else if (esReservada) {
            boton.textContent = "Reservar mesa";
            evaluarBloqueoReservaUI();
        } else if (esInactiva) {
            setCamposFormularioAsignacionDeshabilitados(false);
            sincronizarSelectorMotivoInactiva();
            boton.disabled = false;
            boton.textContent = "Desactivar mesa";
        }

        ajustarCuadrosSinEspaciosVacios();
    }

    async function liberarMesaSeleccionada() {
        if (!unidadSeleccionada || unidadSeleccionada.estado === "reservada") return;
        if (!window.confirm(`¿Liberar ${unidadSeleccionada.nombre}?`)) return;
        await guardarEstadoMesa(unidadSeleccionada, "libre", {});
    }

    async function habilitarMesaSeleccionada() {
        if (!unidadSeleccionada || unidadSeleccionada.estado !== "inactiva") return;
        await guardarEstadoMesa(unidadSeleccionada, "libre", {});
    }

    async function registrarLlegadaReservaIndividual(idReserva) {
        try {
            await window.RequestyAPI.post("api/mesas/reservas/accion", {
                id_reserva_mesa: idReserva,
                accion: "LLEGADA"
            });
            cerrarModalMesa();
            await cargarMesasServidor();
            mostrarToast("Llegada registrada; la mesa fue asignada al cliente de la reserva.");
        } catch (error) {
            mostrarToast(error.message || "No se pudo registrar la llegada.", "error");
        }
    }

    async function liberarReservaIndividual(idReserva) {
        if (!window.confirm("¿Cancelar esta reserva programada?")) return;
        try {
            await window.RequestyAPI.post("api/mesas/reservas/accion", {
                id_reserva_mesa: idReserva,
                accion: "LIBERAR"
            });
            await cargarMesasServidor();
            mostrarToast("Reserva cancelada correctamente.");
        } catch (error) {
            mostrarToast(error.message || "No se pudo cancelar la reserva.", "error");
        }
    }

    function obtenerMotivoInactivaSeleccionado() {
        const sel = elemento("selectMotivoInactiva");
        if (!sel) return "";
        if (sel.value === "OTRO") {
            const otro = (elemento("inputMotivoInactivaOtro")?.value || "").trim();
            return otro.length >= 3 ? `Otro: ${otro}` : "";
        }
        return sel.value.trim();
    }

    async function accionMesa() {
        if (!unidadSeleccionada) return;

        // Nueva reserva adicional sobre mesa ya reservada u ocupada
        if (agregandoReservaAdicional) {
            const errorRes = elemento("errorReserva");
            errorRes.hidden = true;
            errorRes.textContent = "";
            elemento("errorClientes").hidden = true;

            const cantidad = Number(elemento("inputClientes").value || 1);
            if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > unidadSeleccionada.capacidad) {
                elemento("errorClientes").textContent = `Ingresa una cantidad entre 1 y ${unidadSeleccionada.capacidad}.`;
                elemento("errorClientes").hidden = false;
                return;
            }
            const contacto = validarContactoClienteModal();
            if (!contacto.valido) {
                elemento("errorClientes").textContent = contacto.error;
                elemento("errorClientes").hidden = false;
                return;
            }
            const validacion = obtenerReservaValidada();
            if (!validacion.valida) {
                errorRes.textContent = validacion.mensaje;
                errorRes.hidden = false;
                return;
            }
            const motivoReserva = (elemento("inputMotivoReserva")?.value || "").trim();
            if (motivoReserva.length < 3) {
                errorRes.textContent = "Indica el motivo de la reserva.";
                errorRes.hidden = false;
                elemento("inputMotivoReserva")?.focus();
                return;
            }

            await guardarEstadoMesa(unidadSeleccionada, "reservada", {
                fechaReserva: validacion.fechaIso,
                clientes: cantidad,
                nombre: contacto.nombre,
                telefono: contacto.telefono,
                correo: contacto.correo,
                motivoReserva
            });
            return;
        }

        if (unidadSeleccionada.estado === "reservada") return;

        if (unidadSeleccionada.estado === "ocupada" && editandoMesaOcupada) {
            const errorCli = elemento("errorClientes");
            errorCli.hidden = true;
            errorCli.textContent = "";
            const contacto = validarContactoClienteModal();
            if (!contacto.valido) {
                errorCli.textContent = contacto.error;
                errorCli.hidden = false;
                return;
            }
            try {
                await window.RequestyAPI.post("api/mesas/contacto", {
                    numeros_mesa: unidadSeleccionada.miembros.map((mesa) => mesa.numero),
                    cliente_nombre: contacto.nombre,
                    cliente_telefono: contacto.telefono,
                    cliente_correo: contacto.correo
                });
                const nombre = unidadSeleccionada.nombre;
                cerrarModalMesa();
                await cargarMesasServidor();
                mostrarToast(`${nombre}: contacto actualizado.`);
            } catch (error) {
                errorCli.textContent = error.message || "No se pudo actualizar el contacto del cliente.";
                errorCli.hidden = false;
                mostrarToast(errorCli.textContent, "error");
            }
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
        let datosContacto = { nombre: "", telefono: "", correo: "" };

        if (estado === "ocupada" || estado === "reservada") {
            if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > unidadSeleccionada.capacidad) {
                elemento("errorClientes").textContent = `Ingresa una cantidad entre 1 y ${unidadSeleccionada.capacidad}.`;
                elemento("errorClientes").hidden = false;
                return;
            }
            const contacto = validarContactoClienteModal();
            if (!contacto.valido) {
                elemento("errorClientes").textContent = contacto.error;
                elemento("errorClientes").hidden = false;
                return;
            }
            datosContacto = contacto;
        }

        if (estado === "ocupada") {
            await guardarEstadoMesa(unidadSeleccionada, estado, {
                clientes: cantidad,
                nombre: datosContacto.nombre,
                telefono: datosContacto.telefono,
                correo: datosContacto.correo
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
            const motivoReserva = (elemento("inputMotivoReserva")?.value || "").trim();
            if (motivoReserva.length < 3) {
                error.textContent = "Indica el motivo de la reserva.";
                error.hidden = false;
                elemento("inputMotivoReserva")?.focus();
                return;
            }
            await guardarEstadoMesa(unidadSeleccionada, estado, {
                fechaReserva: validacion.fechaIso,
                clientes: cantidad,
                nombre: datosContacto.nombre,
                telefono: datosContacto.telefono,
                correo: datosContacto.correo,
                motivoReserva
            });
            return;
        }

        if (estado === "inactiva") {
            const motivo = obtenerMotivoInactivaSeleccionado();
            if (motivo.length < 3) {
                error.textContent = "Especifica el motivo de inactividad (mínimo 3 caracteres).";
                error.hidden = false;
                elemento("inputMotivoInactivaOtro")?.focus();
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
            let respuestaServidor = null;

            if (numeros.length === 1) {
                const payload = {
                    numero_mesa: numeros[0],
                    estado: estadosApi[estado]
                };
                if (estado === "ocupada") {
                    payload.ocupantes = datos.clientes || 1;
                    if (datos.capacidad) payload.capacidad = datos.capacidad;
                    if (datos.nombre) payload.cliente_nombre = datos.nombre;
                    if (datos.telefono) payload.cliente_telefono = datos.telefono;
                    if (datos.correo) payload.cliente_correo = datos.correo;
                }
                if (estado === "inactiva" && datos.motivoInactiva) {
                    payload.motivo_inactiva = datos.motivoInactiva;
                }
                if (estado === "reservada" && datos.fechaReserva) {
                    payload.fecha_reserva = datos.fechaReserva;
                    payload.ocupantes = datos.clientes || 1;
                    payload.motivo_reserva = datos.motivoReserva;
                    if (datos.nombre) payload.cliente_nombre = datos.nombre;
                    if (datos.telefono) payload.cliente_telefono = datos.telefono;
                    if (datos.correo) payload.cliente_correo = datos.correo;
                }
                respuestaServidor = await window.RequestyAPI.post("api/mesas", payload);
            } else {
                const payload = {
                    numeros_mesa: numeros,
                    estado: estadosApi[estado]
                };
                if (estado === "ocupada") {
                    payload.ocupantes = datos.clientes || 1;
                    if (datos.nombre) payload.cliente_nombre = datos.nombre;
                    if (datos.telefono) payload.cliente_telefono = datos.telefono;
                    if (datos.correo) payload.cliente_correo = datos.correo;
                }
                if (estado === "reservada" && datos.fechaReserva) {
                    payload.fecha_reserva = datos.fechaReserva;
                    payload.ocupantes = datos.clientes || 1;
                    payload.motivo_reserva = datos.motivoReserva;
                    if (datos.nombre) payload.cliente_nombre = datos.nombre;
                    if (datos.telefono) payload.cliente_telefono = datos.telefono;
                    if (datos.correo) payload.cliente_correo = datos.correo;
                }
                if (estado === "inactiva" && datos.motivoInactiva) {
                    payload.motivo_inactiva = datos.motivoInactiva;
                }
                respuestaServidor = await window.RequestyAPI.post("api/mesas", payload);
            }

            const nombreUnidad = unidad.nombre;
            cerrarModalMesa();
            await cargarMesasServidor();
            window.dispatchEvent(new CustomEvent("requesty-notif-refresh"));

            if (estado === "reservada") {
                mostrarToast(`${nombreUnidad} reservada para ${formatearFechaReserva(datos.fechaReserva)}. Se notificó al administrador.`);
                return;
            }
            if (estado === "inactiva") {
                if (respuestaServidor?.alerta_reservas) {
                    mostrarToast(respuestaServidor.alerta_reservas, "alerta", { duracion: 10000 });
                } else {
                    mostrarToast(`${nombreUnidad} quedó inactiva (${datos.motivoInactiva}).`);
                }
                return;
            }
            if (estado === "ocupada") {
                mostrarToast(
                    datos.esEdicion
                        ? `${nombreUnidad} actualizada (${datos.clientes} cliente(s)).`
                        : `${nombreUnidad} asignada a ${datos.clientes} cliente(s).`
                );
            } else if (estado === "libre") {
                mostrarToast(`${nombreUnidad} quedó disponible.`);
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
        const minFecha = new Date(hoy);
        // Si hoy ya no queda margen dentro del horario de cierre configurado (con 60 min de anticipación), pasar a mañana
        if (minutosAhora + 60 >= horarioRestaurante.cierre_min) {
            minFecha.setDate(minFecha.getDate() + 1);
        }

        return {
            ahora,
            hoyYmd: formatearFechaYmdLocal(hoy),
            minYmd: formatearFechaYmdLocal(minFecha),
            maxYmd: formatearFechaYmdLocal(maxFecha),
            minutosAhora,
            minutosReserva: minutosAhora + 60,
            aperturaMin: horarioRestaurante.apertura_min,
            cierreMin: horarioRestaurante.cierre_min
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
            opt.textContent = "Horario bloqueado";
            selectHora.appendChild(opt);
            selectHora.disabled = true;
            return false;
        }

        const esHoy = diaYmd === limites.hoyYmd;
        let primeraDisponible = "";

        for (let min = limites.aperturaMin; min <= limites.cierreMin; min += 30) {
            const hh = String(Math.floor(min / 60)).padStart(2, "0");
            const mm = String(min % 60).padStart(2, "0");
            const valor = `${hh}:${mm}`;
            const requiereAnticipacion = esHoy && min <= limites.minutosReserva;
            const yaPasoHoy = esHoy && min < limites.minutosAhora;

            const opt = document.createElement("option");
            opt.value = valor;
            opt.textContent = formatearEtiquetaHora12(min)
                + (yaPasoHoy ? " (pasó)" : (requiereAnticipacion ? " (< 60 min)" : ""));
            opt.disabled = yaPasoHoy || requiereAnticipacion;
            if (!opt.disabled && !primeraDisponible) {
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
        if (!unidadSeleccionada) return;
        const esModoReserva = agregandoReservaAdicional || elemento("selectEstadoMesa")?.value === "reservada";
        if (!esModoReserva) {
            setCamposFormularioAsignacionDeshabilitados(false);
            return;
        }

        const validacion = obtenerReservaValidada();
        const boton = elemento("btnAccion");
        const errorRes = elemento("errorReserva");

        if (!validacion.valida) {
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
        const rangoLbl = `${formatearEtiquetaHora12(limites.aperturaMin)} – ${formatearEtiquetaHora12(limites.cierreMin)}`;

        if (!dia) {
            return { valida: false, mensaje: "Selecciona una fecha válida (máx. 15 días)." };
        }
        if (dia < limites.hoyYmd) {
            return { valida: false, mensaje: "Fecha bloqueada: no se permiten días pasados." };
        }
        if (dia < limites.minYmd) {
            return { valida: false, mensaje: `El horario de hoy (${rangoLbl}) ya cerró. Selecciona desde mañana.` };
        }
        if (dia > limites.maxYmd) {
            return { valida: false, mensaje: "Fecha bloqueada: máximo 15 días desde hoy." };
        }
        if (!hora || !/^\d{2}:\d{2}$/.test(hora)) {
            return { valida: false, mensaje: `Selecciona una hora dentro del horario (${rangoLbl}).` };
        }

        const [hh, mm] = hora.split(":").map(Number);
        const totalMin = hh * 60 + mm;
        if (totalMin < limites.aperturaMin || totalMin > limites.cierreMin) {
            return { valida: false, mensaje: `Horario permitido únicamente de ${rangoLbl}.` };
        }

        const [anio, mes, diaNum] = dia.split("-").map(Number);
        const fechaConstruida = new Date(anio, mes - 1, diaNum, hh, mm, 0, 0);
        if (Number.isNaN(fechaConstruida.getTime())) {
            return { valida: false, mensaje: "La fecha u hora seleccionada no es válida." };
        }
        if (dia === limites.hoyYmd && totalMin <= limites.minutosReserva) {
            return { valida: false, mensaje: "Debes reservar con más de 60 minutos de anticipación." };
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

    function formatearFechaReservaCorta(valor) {
        const fecha = new Date(valor);
        if (Number.isNaN(fecha.getTime())) return "Pendiente";
        const hora24 = fecha.getHours();
        const hora12 = hora24 % 12 || 12;
        const hora = String(hora12).padStart(2, "0");
        const minutos = String(fecha.getMinutes()).padStart(2, "0");
        const periodo = hora24 < 12 ? "AM" : "PM";
        const dia = String(fecha.getDate()).padStart(2, "0");
        const mes = String(fecha.getMonth() + 1).padStart(2, "0");
        return `${hora}:${minutos} ${periodo} · ${dia}/${mes}`;
    }

    // Modal de Horario del Restaurante (Solo Administrador)
    function abrirModalHorario() {
        if (!elemento("modalHorarioRestaurante")) return;
        const err = elemento("errorHorarioRestaurante");
        if (err) {
            err.hidden = true;
            err.textContent = "";
        }
        if (elemento("inputHoraApertura")) elemento("inputHoraApertura").value = horarioRestaurante.apertura;
        if (elemento("inputHoraCierre")) elemento("inputHoraCierre").value = horarioRestaurante.cierre;
        actualizarPreviewHorarioModal();
        abrirDialogo("modalHorarioRestaurante", "modalHorarioOverlay");
    }

    function cerrarModalHorario() {
        const modal = elemento("modalHorarioRestaurante");
        if (!modal || modal.hidden) return;
        modal.hidden = true;
        if (elemento("modalHorarioOverlay")) elemento("modalHorarioOverlay").hidden = true;
        actualizarEstadoScroll();
    }

    function actualizarPreviewHorarioModal() {
        const prev = elemento("previewHorarioReservas");
        const ap = elemento("inputHoraApertura")?.value || "";
        const ci = elemento("inputHoraCierre")?.value || "";
        if (!prev) return;
        if (!/^\d{2}:\d{2}$/.test(ap) || !/^\d{2}:\d{2}$/.test(ci)) {
            prev.textContent = "Selecciona la hora de apertura y de cierre.";
            return;
        }
        const [ah, am] = ap.split(":").map(Number);
        const [ch, cm] = ci.split(":").map(Number);
        const minAp = ah * 60 + am;
        const minCi = ch * 60 + cm;
        if (minCi - minAp < 60) {
            prev.textContent = "El cierre debe ser al menos 1 hora posterior a la apertura.";
            return;
        }
        const aproxAp = Math.ceil(minAp / 30) * 30;
        const aproxCi = Math.floor(minCi / 30) * 30;
        prev.textContent = `Reservas aproximadas habilitadas de ${formatearEtiquetaHora12(aproxAp)} a ${formatearEtiquetaHora12(aproxCi)} (cada 30 min).`;
    }

    async function guardarHorarioRestaurante(evento) {
        evento.preventDefault();
        const apertura = (elemento("inputHoraApertura")?.value || "").trim();
        const cierre = (elemento("inputHoraCierre")?.value || "").trim();
        const err = elemento("errorHorarioRestaurante");
        const btn = elemento("btnGuardarHorario");
        if (err) err.hidden = true;
        if (btn) btn.disabled = true;

        try {
            const res = await window.RequestyAPI.post("api/mesas/horario", { apertura, cierre });
            if (res?.horario) {
                aplicarHorarioServidor(res.horario);
            }
            cerrarModalHorario();
            mostrarToast(`Horario actualizado: ${formatearEtiquetaHora12(horarioRestaurante.apertura_min)} a ${formatearEtiquetaHora12(horarioRestaurante.cierre_min)}.`);
        } catch (e) {
            if (err) {
                err.textContent = e.message || "No se pudo guardar el horario.";
                err.hidden = false;
            }
        } finally {
            if (btn) btn.disabled = false;
        }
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
            || (window.requestyPuedeCrearMesa && !elemento("modalNuevaMesa")?.hidden)
            || (window.requestyPuedeCrearMesa && !elemento("modalHorarioRestaurante")?.hidden);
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

    function actualizarCuentaReserva() {
        const contador = elemento("cuentaRegresoReserva");
        const unidad = unidadSeleccionada;
        if (!contador || !unidad?.proximaReserva || editandoMesaOcupada || agregandoReservaAdicional) {
            if (contador) contador.hidden = true;
            return;
        }

        const inicio = unidad.proximaReserva.ts;
        if (!Number.isFinite(inicio)) {
            contador.hidden = true;
            return;
        }
        const ahora = Date.now();
        const finEspera = inicio + 30 * 60 * 1000;
        if (ahora < inicio) {
            contador.textContent = `Inicia en ${formatearTiempo(Math.ceil((inicio - ahora) / 1000))}`;
        } else if (ahora < finEspera) {
            contador.textContent = `Espera: ${formatearTiempo(Math.ceil((finEspera - ahora) / 1000))}`;
        } else {
            contador.textContent = "Liberando reserva vencida...";
        }
        contador.hidden = false;
    }

    window.addEventListener("requesty-data-sync", () => {
        if (!document.hidden) cargarMesasServidor();
    });
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) cargarMesasServidor();
    });

    document.addEventListener("DOMContentLoaded", iniciarMesas);
})();
