// Registro público conectado a PostgreSQL (AuthWebController::registro)
(function () {
    const formulario = document.getElementById("formAprendiz");
    const mensaje = document.getElementById("formularioMensaje");
    const campoNombre = document.getElementById("nombre");
    const campoDocumento = document.getElementById("documento");
    const campoCorreo = document.getElementById("correo");
    const campoTelefono = document.getElementById("telefono");
    const campoContrasena = document.getElementById("contrasena");
    const campoConfirmarContrasena = document.getElementById("confirmar_contrasena");
    const btnSubmit = formulario?.querySelector('button[type="submit"]');
    const strengthBar = document.getElementById("passwordStrengthBar");
    const strengthText = document.getElementById("passwordStrengthText");

    if (!formulario) return;

    function mostrarMensaje(texto, tipo) {
        if (!mensaje) return;
        mensaje.textContent = texto;
        mensaje.classList.remove("exito", "error");
        if (tipo === "exito" || tipo === "error") {
            mensaje.classList.add(tipo);
        }
    }

    function actualizarFortaleza(pass) {
        if (!strengthBar || !strengthText) return;
        let score = 0;
        if (pass.length >= 8) score++;
        if (/[A-Z]/.test(pass)) score++;
        if (/[a-z]/.test(pass)) score++;
        if (/[0-9]/.test(pass)) score++;
        if (/[^A-Za-z0-9]/.test(pass)) score++;

        const pct = Math.min(100, score * 20);
        const colors = ["#e5e7eb", "#dc2626", "#f59e0b", "#eab308", "#16a34a", "#15803d"];
        const labels = ["", "Muy débil", "Débil", "Aceptable", "Fuerte", "Muy fuerte"];
        strengthBar.style.width = pass ? `${pct}%` : "0%";
        strengthBar.style.backgroundColor = colors[score] || "#e5e7eb";
        strengthText.textContent = pass ? `Fortaleza: ${labels[score]}` : "";
    }

    campoContrasena?.addEventListener("input", () => actualizarFortaleza(campoContrasena.value));

    campoNombre?.addEventListener("input", () => {
        const limpio = campoNombre.value.replace(/[^A-Za-zÁÉÍÓÚáéíóúÑñÜü\s'.-]/g, "");
        if (campoNombre.value !== limpio) {
            campoNombre.value = limpio;
        }
    });

    function borrarFormulario() {
        formulario.reset();
        actualizarFortaleza("");
        mostrarMensaje("", "");
    }

    let enviando = false;

    async function enviarRegistro(evento) {
        evento.preventDefault();
        if (enviando) return;

        const nombre = campoNombre?.value.trim() || "";
        const documento = campoDocumento?.value.trim() || "";
        const correo = campoCorreo?.value.trim().toLowerCase() || "";
        const telefono = campoTelefono?.value.trim() || "";
        const contrasena = campoContrasena?.value || "";
        const confirmar = campoConfirmarContrasena?.value || "";

        if (!nombre || !documento || !correo || !telefono || !contrasena || !confirmar) {
            mostrarMensaje("Por favor completa todos los campos obligatorios.", "error");
            return;
        }
        if (!/^[A-Za-zÁÉÍÓÚáéíóúÑñÜü\s'.-]{3,100}$/.test(nombre)) {
            mostrarMensaje("El nombre solo debe contener letras y espacios (3 a 100 caracteres).", "error");
            return;
        }
        if (!/^\d{6,15}$/.test(documento)) {
            mostrarMensaje("El documento debe contener solo dígitos (6 a 15).", "error");
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo)) {
            mostrarMensaje("Ingresa un correo electrónico válido.", "error");
            return;
        }
        if (!/^\d{7,15}$/.test(telefono)) {
            mostrarMensaje("El teléfono debe contener solo dígitos (7 a 15).", "error");
            return;
        }
        if (
            contrasena.length < 8
            || !/[A-Z]/.test(contrasena)
            || !/[a-z]/.test(contrasena)
            || !/[0-9]/.test(contrasena)
            || !/[^A-Za-z0-9]/.test(contrasena)
        ) {
            mostrarMensaje("La contraseña debe tener mín. 8 caracteres, mayúscula, minúscula, número y símbolo.", "error");
            return;
        }
        if (contrasena !== confirmar) {
            mostrarMensaje("Las contraseñas no coinciden.", "error");
            return;
        }

        const formData = new FormData(formulario);
        enviando = true;
        if (btnSubmit) btnSubmit.disabled = true;

        try {
            const resp = await fetch(formulario.getAttribute("action") || "/registro", {
                method: "POST",
                body: formData,
                headers: {
                    "X-Requested-With": "XMLHttpRequest",
                    "Accept": "application/json"
                },
                credentials: "same-origin"
            });
            const data = await resp.json();
            if (!resp.ok || !data?.success) {
                mostrarMensaje(data?.message || "No fue posible registrar la cuenta.", "error");
                return;
            }
            mostrarMensaje(data.message || "Registro guardado correctamente.", "exito");
            setTimeout(() => {
                window.location.href = data.redirectUrl || "/login";
            }, 900);
        } catch {
            mostrarMensaje("Error de conexión al registrar la cuenta.", "error");
        } finally {
            enviando = false;
            if (btnSubmit) btnSubmit.disabled = false;
        }
    }

    document.getElementById("btnBorrarTodo")?.addEventListener("click", borrarFormulario);
    formulario.addEventListener("submit", enviarRegistro);
})();
