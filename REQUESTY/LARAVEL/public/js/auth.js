(function () {
    const permisosPorRol = {
        administrador: ["menu", "mesas", "pedidos", "cocina", "caja", "pqrs", "reportes"],
        admin: ["menu", "mesas", "pedidos", "cocina", "caja", "pqrs", "reportes"],
        cajero: ["menu", "mesas", "pedidos", "caja"],
        mesero: ["menu", "mesas", "pedidos"],
        cocina: ["menu", "pedidos", "cocina"],
        cliente: ["menu", "pqrs", "caja"]
    };

    const paginaPorEnlace = {
        "/menu": "menu",
        "/mesas": "mesas",
        "/pedidos": "pedidos",
        "/cocina": "cocina",
        "/caja": "caja",
        "/pqrs": "pqrs",
        "/reportes": "reportes"
    };

    const paginaInicialPorRol = {
        administrador: "/mesas",
        admin: "/mesas",
        cajero: "/caja",
        mesero: "/mesas",
        cocina: "/cocina",
        cliente: "/menu"
    };

    const loginUrl = "/login";
    let sesionMemoria = null;
    let csrfTokenActual = "";

    function metaContent(name) {
        return document.querySelector(`meta[name="${name}"]`)?.getAttribute("content") || "";
    }

    function obtenerCsrfToken() {
        return csrfTokenActual || metaContent("csrf-token") || document.querySelector('input[name="_token"]')?.value || document.querySelector('input[name="_csrf"]')?.value || "";
    }

    function buildApiUrl(route, params) {
        const cleanRoute = String(route || "").replace(/^\/+/, "");
        const base = metaContent("app-base").replace(/\/$/, "");
        const prefix = base ? `${base}/${cleanRoute}` : `/${cleanRoute}`;
        if (!params || typeof params !== "object") return prefix;
        const qs = new URLSearchParams();
        Object.entries(params).forEach(([k, v]) => {
            if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
        });
        const tail = qs.toString();
        return tail ? `${prefix}?${tail}` : prefix;
    }

    let networkErrorVisible = false;

    async function apiRequest(route, options = {}) {
        const method = String(options.method || "GET").toUpperCase();
        const url = buildApiUrl(route, options.params);
        const headers = {
            "Accept": "application/json",
            "X-Requested-With": "XMLHttpRequest",
            ...(options.headers || {})
        };
        if (method !== "GET" && method !== "HEAD") {
            const csrf = obtenerCsrfToken();
            if (csrf) headers["X-CSRF-Token"] = csrf;
        }
        let body = options.body;
        if (body !== undefined && body !== null && !(body instanceof FormData) && typeof body !== "string") {
            headers["Content-Type"] = "application/json";
            body = JSON.stringify(body);
        }

        let resp;
        try {
            resp = await fetch(url, {
                method,
                headers,
                body,
                credentials: "same-origin"
            });
            if (networkErrorVisible && typeof window.ocultarPandaLoader === "function") {
                networkErrorVisible = false;
                window.ocultarPandaLoader();
            }
        } catch (networkErr) {
            if (!options.silent && navigator.onLine === false && typeof window.mostrarPandaLoader === "function") {
                networkErrorVisible = true;
                window.mostrarPandaLoader("Sin conexión con el sistema. Reintentando...");
            }
            throw networkErr;
        }

        let data = null;
        try {
            data = await resp.json();
        } catch {
            data = null;
        }
        if (resp.status === 401 && route !== "api/login" && route !== "api/sesion") {
            window.location.replace(loginUrl);
        }
        if (!resp.ok || (data && data.success === false)) {
            const err = new Error(data?.message || `Error HTTP ${resp.status}`);
            err.status = resp.status;
            err.payload = data;
            throw err;
        }
        if (data?.csrf_token) csrfTokenActual = data.csrf_token;
        return data;
    }

    function claveRol(rol) {
        return String(rol || "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    }

    function leerSesion() {
        if (!sesionMemoria && document.body?.dataset?.session) {
            try {
                const parsed = JSON.parse(document.body.dataset.session);
                if (parsed && parsed.rol) {
                    sesionMemoria = {
                        id: Number(parsed.id || 0),
                        nombre: String(parsed.nombre || ""),
                        correo: String(parsed.correo || ""),
                        rol: String(parsed.rol || ""),
                        permisos: Array.isArray(parsed.permisos) ? parsed.permisos : []
                    };
                }
            } catch {}
        }
        return sesionMemoria;
    }

    function leerBootPayload() {
        const el = document.getElementById("rqBootPayload");
        if (!el || !el.dataset.payload) return null;
        try {
            return JSON.parse(el.dataset.payload);
        } catch {
            return null;
        }
    }

    async function cargarSesionServidor(forzarRed = false) {
        const local = leerSesion();
        if (local && !forzarRed) {
            window.dispatchEvent(new CustomEvent("requesty-sesion-lista", { detail: local }));
            return local;
        }
        try {
            const data = await apiRequest("api/sesion", { silent: true });
            if (data?.autenticado && data.usuario) {
                sesionMemoria = {
                    id: Number(data.usuario.id || data.usuario.id_usuario || 0),
                    nombre: String(data.usuario.nombre || ""),
                    correo: String(data.usuario.correo || ""),
                    rol: String(data.usuario.rol || ""),
                    permisos: Array.isArray(data.permisos) ? data.permisos : []
                };
                if (data.csrf_token) csrfTokenActual = data.csrf_token;
                window.dispatchEvent(new CustomEvent("requesty-sesion-lista", { detail: sesionMemoria }));
                return sesionMemoria;
            }
        } catch (err) {
            if (err.status === 401) {
                sesionMemoria = null;
            }
        }
        return sesionMemoria;
    }

    function paginaInicialUsuario(usuario) {
        const rol = claveRol(usuario?.rol);
        return paginaInicialPorRol[rol] || "/mesas";
    }

    function aplicarPermisosEnInterfaz(usuario, pagina) {
        if (!usuario) return;
        const rol = claveRol(usuario.rol);
        const esAdministrador = rol === "admin" || rol === "administrador";
        const paginasPermitidas = esAdministrador
            ? permisosPorRol.administrador
            : (Array.isArray(usuario.permisos) && usuario.permisos.length ? usuario.permisos : permisosPorRol[rol] || []);

        const puedeAbrirPagina = esAdministrador
            || (pagina === "caja" && rol === "cliente")
            || paginasPermitidas.includes(pagina);

        if (pagina && !puedeAbrirPagina) {
            window.location.replace(paginaInicialUsuario(usuario));
            return;
        }

        const perfil = document.querySelector(".profile-info");
        if (perfil) {
            const nombreH4 = perfil.querySelector("h4");
            const rolP = perfil.querySelector("p");
            if (nombreH4 && usuario.nombre) nombreH4.textContent = usuario.nombre;
            if (rolP && usuario.rol) rolP.textContent = usuario.rol;
        }

        const avatar = document.querySelector(".profile-avatar");
        if (avatar && usuario.nombre) {
            avatar.textContent = usuario.nombre.split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
        }

        document.querySelectorAll(".sidebar-menu .sidebar-item, .top-nav-menu .nav-btn").forEach((enlace) => {
            const href = enlace.getAttribute("href") || "";
            if (href.includes("login") || href.includes("logout") || href.includes("inicio") || href === "#") return;
            let destino = paginaPorEnlace[href] || null;
            if (!destino) {
                try {
                    const seg = new URL(href, window.location.origin).pathname.replace(/^\/+/, "").split("/")[0];
                    destino = seg || null;
                } catch {
                    destino = null;
                }
            }
            if (!destino) return;
            if (!paginasPermitidas.includes(destino)) enlace.remove();
        });

        document.querySelectorAll("[data-admin-only]").forEach((el) => {
            if (esAdministrador) el.hidden = false;
            else el.remove();
        });
    }

    async function protegerPagina(pagina) {
        const sesion = await cargarSesionServidor();
        if (!sesion) {
            window.location.replace(loginUrl);
            return null;
        }
        aplicarPermisosEnInterfaz(sesion, pagina);
        return sesion;
    }

    function escaparHTML(valor) {
        return String(valor ?? "").replace(/[&<>"']/g, (c) => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        })[c]);
    }

    let broadcastChannel = null;
    try {
        if (typeof BroadcastChannel === "function") {
            broadcastChannel = new BroadcastChannel("requesty_realtime_sync");
            broadcastChannel.addEventListener("message", (ev) => {
                const payload = ev?.data || {};
                window.dispatchEvent(new CustomEvent("requesty-data-sync", { detail: payload }));
            });
        }
    } catch {
        broadcastChannel = null;
    }

    function notificarCambioSistema(modulo = "all") {
        const detail = { modulo, ts: Date.now() };
        try {
            if (broadcastChannel) broadcastChannel.postMessage(detail);
        } catch {}
        window.dispatchEvent(new CustomEvent("requesty-data-sync", { detail }));
    }

    window.RequestyAPI = Object.freeze({
        get: (route, params, opts) => apiRequest(route, { method: "GET", params, ...(opts || {}) }),
        post: async (route, body, params) => {
            const res = await apiRequest(route, { method: "POST", body, params });
            notificarCambioSistema(route);
            return res;
        },
        put: async (route, body, params) => {
            const res = await apiRequest(route, { method: "PUT", body, params });
            notificarCambioSistema(route);
            return res;
        },
        del: async (route, body, params) => {
            const res = await apiRequest(route, { method: "DELETE", body, params });
            notificarCambioSistema(route);
            return res;
        },
        cargarSesion: cargarSesionServidor,
        leerSesion,
        leerBootPayload,
        escaparHTML,
        obtenerCsrfToken,
        buildApiUrl,
        notificarCambioSistema
    });

    window.claveRol = claveRol;
    window.leerSesion = leerSesion;
    window.protegerPagina = protegerPagina;

    const formLogin = document.getElementById("formLogin");
    if (formLogin) {
        formLogin.addEventListener("submit", async (evento) => {
            evento.preventDefault();
            const correoInput = document.getElementById("usuario");
            const passInput = document.getElementById("contraseña");
            const mensaje = document.getElementById("loginMensaje");
            const correo = correoInput?.value.trim().toLowerCase() || "";
            const contrasena = passInput?.value || "";
            if (!correo || !contrasena) {
                if (mensaje) mensaje.textContent = "Por favor ingresa tu correo y contraseña.";
                return;
            }
            try {
                const res = await apiRequest("api/login", {
                    method: "POST",
                    body: { correo, contrasena }
                });
                window.location.href = res.redirectUrl || paginaInicialUsuario(res.usuario);
            } catch (err) {
                if (mensaje) mensaje.textContent = err.message || "Correo o contraseña incorrectos.";
            }
        });
    }

    const paginaActual = document.body?.dataset?.page;
    if (paginaActual) {
        protegerPagina(paginaActual);
        window.addEventListener("pageshow", (event) => {
            if (event.persisted) {
                window.location.reload();
            }
        });
    }

    // Mostrar u ocultar contraseña en login y registro
    document.querySelectorAll("[data-toggle-pass]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const targetId = btn.getAttribute("data-toggle-pass");
            const input = targetId ? document.getElementById(targetId) : null;
            if (!input) return;
            const show = input.type === "password";
            input.type = show ? "text" : "password";
            const icon = btn.querySelector("i");
            if (icon) {
                icon.className = show ? "fa-regular fa-eye-slash" : "fa-regular fa-eye";
            }
        });
    });

    // Efecto táctil ("hundirse") y onda al hacer clic en los botones del login y registro
    document.querySelectorAll("#registro .boton, .seccion-formulario .boton, .boton, .btn-primario, .btn-secundario").forEach((boton) => {
        boton.addEventListener("pointerdown", (e) => {
            boton.classList.add("btn-hundido");

            const rect = boton.getBoundingClientRect();
            const tamano = Math.max(rect.width, rect.height);
            const onda = document.createElement("span");
            onda.className = "onda-click";
            onda.style.width = `${tamano}px`;
            onda.style.height = `${tamano}px`;
            onda.style.left = `${e.clientX - rect.left - tamano / 2}px`;
            onda.style.top = `${e.clientY - rect.top - tamano / 2}px`;
            boton.appendChild(onda);
            onda.addEventListener("animationend", () => onda.remove());
        });

        const soltarBoton = () => {
            setTimeout(() => boton.classList.remove("btn-hundido"), 110);
        };

        boton.addEventListener("pointerup", soltarBoton);
        boton.addEventListener("pointerleave", soltarBoton);
        boton.addEventListener("pointercancel", soltarBoton);
    });

    // Control global del loader del panda (solo para carga o caída del sistema)
    if (typeof window.mostrarPandaLoader !== "function") {
        window.mostrarPandaLoader = function (mensaje) {
            const loader = document.getElementById("rqModuleLoader");
            const loaderText = document.getElementById("rqModuleLoaderText");
            if (!loader) return;
            if (loaderText && mensaje) loaderText.textContent = mensaje;
            loader.style.display = "flex";
            loader.classList.add("active");
            loader.setAttribute("aria-hidden", "false");
        };
        window.ocultarPandaLoader = function () {
            const loader = document.getElementById("rqModuleLoader");
            if (!loader) return;
            loader.classList.remove("instant", "active");
            loader.setAttribute("aria-hidden", "true");
        };
        window.addEventListener("offline", () => {
            window.mostrarPandaLoader("Sin conexión con el sistema. Reintentando...");
        });
        window.addEventListener("online", () => {
            window.ocultarPandaLoader();
        });
    }
})();
