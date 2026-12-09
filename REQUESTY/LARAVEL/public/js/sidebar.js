/**
 * Requesty - Modal de Confirmación de Cerrar Sesión, Ola Fluida del Nav y Transición con Luciérnagas (Cero WebStorage)
 */
(function () {
    "use strict";

    var COOKIE_SIDEBAR = "rq_sidebar_collapsed";
    var COOKIE_TRANSITION = "rq_module_transition";

    function getCookie(name) {
        var match = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
        return match ? decodeURIComponent(match[1]) : null;
    }

    function setCookie(name, value, maxAgeSec) {
        var age = typeof maxAgeSec === "number" ? maxAgeSec : 31536000;
        document.cookie = name + "=" + encodeURIComponent(value) + "; path=/; max-age=" + age + "; SameSite=Strict";
    }

    function clearCookie(name) {
        document.cookie = name + "=; path=/; max-age=0; SameSite=Strict";
    }

    (function applySavedSidebarState() {
        if (getCookie(COOKIE_SIDEBAR) === "0") {
            document.documentElement.classList.add("nav-expanded");
            document.documentElement.classList.remove("sidebar-collapsed");
        } else {
            document.documentElement.classList.add("sidebar-collapsed");
        }
    })();

    function initNavWave() {
        const navMenu = document.getElementById("topNavMenu");
        const wavePill = document.getElementById("navWavePill");
        if (!navMenu || !wavePill) return;

        const navBtns = navMenu.querySelectorAll(".nav-btn");
        let pointerButton = null;
        let pendingPointerButton = null;
        let pointerChangeTimer = 0;
        let currentTop = null;
        let currentHeight = null;
        let lastFrameTime = 0;
        let waveFrame = 0;
        const transitioningLabels = new Set();
        const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const pointerSettleDelay = 60;

        function getActiveButton() {
            return navMenu.querySelector(".nav-btn.active") || navBtns[0];
        }

        function getWaveTarget() {
            const target = pointerButton
                || navMenu.querySelector(".nav-btn:focus-visible")
                || getActiveButton();
            return target && navMenu.contains(target) ? target : getActiveButton();
        }

        function getWavePosition(targetBtn) {
            if (!targetBtn) return null;
            const menuRect = navMenu.getBoundingClientRect();
            const btnRect = targetBtn.getBoundingClientRect();
            return {
                top: btnRect.top - menuRect.top,
                height: btnRect.height
            };
        }

        function renderWave(top, height) {
            currentTop = top;
            currentHeight = height;
            wavePill.style.height = height + "px";
            wavePill.style.transform = "translate3d(0, " + top + "px, 0)";
            wavePill.style.opacity = "1";
        }

        function syncWaveCurrent(target, position) {
            const aligned = currentTop !== null
                && currentHeight !== null
                && Math.abs(position.top - currentTop) < 2
                && Math.abs(position.height - currentHeight) < 2;
            navBtns.forEach(function (btn) {
                btn.classList.toggle("is-wave-current", aligned && btn === target);
            });
        }

        function animateWave(timestamp) {
            waveFrame = 0;
            const target = getWaveTarget();
            const position = getWavePosition(target);
            if (!position) {
                wavePill.style.opacity = "0";
                return;
            }

            if (currentTop === null || currentHeight === null || reduceMotion) {
                renderWave(position.top, position.height);
            } else {
                const elapsed = lastFrameTime ? Math.min(timestamp - lastFrameTime, 32) : 16;
                const progress = 1 - Math.exp(-elapsed / 20);
                const top = currentTop + (position.top - currentTop) * progress;
                const height = currentHeight + (position.height - currentHeight) * progress;
                renderWave(top, height);
            }
            syncWaveCurrent(target, position);
            lastFrameTime = timestamp;

            const settled = Math.abs(position.top - currentTop) < 0.25
                && Math.abs(position.height - currentHeight) < 0.25;
            if (!settled || transitioningLabels.size > 0) {
                waveFrame = window.requestAnimationFrame(animateWave);
            } else {
                renderWave(position.top, position.height);
                syncWaveCurrent(target, position);
                lastFrameTime = 0;
            }
        }

        function startWaveAnimation() {
            if (!waveFrame) waveFrame = window.requestAnimationFrame(animateWave);
        }

        window.requestAnimationFrame(function () {
            const initialPosition = getWavePosition(getWaveTarget());
            if (initialPosition) renderWave(initialPosition.top, initialPosition.height);
            window.requestAnimationFrame(function () {
                startWaveAnimation();
            });
        });

        navBtns.forEach(function (btn) {
            btn.addEventListener("focus", startWaveAnimation);
            btn.addEventListener("blur", startWaveAnimation);
        });

        document.addEventListener("pointermove", function (event) {
            if (event.pointerType === "touch") return;

            const targetBtn = navMenu.contains(event.target)
                ? event.target.closest(".nav-btn")
                : null;
            if (targetBtn === pointerButton) {
                if (pointerChangeTimer) {
                    window.clearTimeout(pointerChangeTimer);
                    pointerChangeTimer = 0;
                    pendingPointerButton = null;
                }
                return;
            }
            if (targetBtn === pendingPointerButton && pointerChangeTimer) return;

            pendingPointerButton = targetBtn;
            if (pointerChangeTimer) window.clearTimeout(pointerChangeTimer);
            pointerChangeTimer = window.setTimeout(function () {
                pointerChangeTimer = 0;
                pointerButton = pendingPointerButton;
                pendingPointerButton = null;
                navBtns.forEach(function (btn) {
                    btn.classList.toggle("is-expanded", btn === pointerButton);
                });
                startWaveAnimation();
            }, pointerSettleDelay);
        }, { passive: true });

        navMenu.addEventListener("transitionrun", function (event) {
            if (event.target.matches(".nav-text") && event.propertyName === "max-width") {
                transitioningLabels.add(event.target);
                startWaveAnimation();
            }
        });

        function finishLabelTransition(event) {
            if (event.target.matches(".nav-text") && event.propertyName === "max-width") {
                transitioningLabels.delete(event.target);
                startWaveAnimation();
            }
        }
        navMenu.addEventListener("transitionend", finishLabelTransition);
        navMenu.addEventListener("transitioncancel", finishLabelTransition);

        window.addEventListener("blur", function () {
            if (pointerChangeTimer) window.clearTimeout(pointerChangeTimer);
            pointerChangeTimer = 0;
            pendingPointerButton = null;
            pointerButton = null;
            navBtns.forEach(function (btn) {
                btn.classList.remove("is-expanded");
            });
            startWaveAnimation();
        });

        window.addEventListener("resize", function () {
            startWaveAnimation();
        });
    }

    function initLogoutModal() {
        const logoutBtn = document.getElementById("btnTopbarLogout") || document.getElementById("btnSidebarLogout");
        const logoutModal = document.getElementById("modalLogoutConfirm");
        const cancelLogoutBtn = document.getElementById("btnCancelLogout");
        const confirmLogoutBtn = document.getElementById("btnConfirmLogout");

        function abrirModalLogout() {
            if (!logoutModal) return;
            logoutModal.style.display = "flex";
            logoutModal.setAttribute("aria-hidden", "false");
            void logoutModal.offsetWidth;
            logoutModal.classList.add("show", "active");
            document.body.style.overflow = "hidden";
            if (cancelLogoutBtn) cancelLogoutBtn.focus();
        }

        function cerrarModalLogout() {
            if (!logoutModal) return;
            logoutModal.classList.remove("show", "active");
            setTimeout(function () {
                logoutModal.style.display = "none";
                logoutModal.setAttribute("aria-hidden", "true");
                document.body.style.overflow = "";
            }, 200);
        }

        if (logoutBtn) {
            logoutBtn.addEventListener("click", function (e) {
                e.preventDefault();
                abrirModalLogout();
            });
        }

        document.querySelectorAll('[data-action="logout"], .btn-cerrar-sesion-js, #btnTopbarLogout, #btnSidebarLogout').forEach(function (btn) {
            btn.addEventListener("click", function (e) {
                e.preventDefault();
                abrirModalLogout();
            });
        });

        if (cancelLogoutBtn) {
            cancelLogoutBtn.addEventListener("click", function (e) {
                e.preventDefault();
                cerrarModalLogout();
            });
        }

        if (confirmLogoutBtn) {
            confirmLogoutBtn.addEventListener("click", function (e) {
                const form = confirmLogoutBtn.closest("form");
                if (form) {
                    return;
                }
                e.preventDefault();
                window.location.href = confirmLogoutBtn.getAttribute("href") || "/logout";
            });
        }

        if (logoutModal) {
            logoutModal.addEventListener("click", function (e) {
                if (e.target === logoutModal) {
                    cerrarModalLogout();
                }
            });
        }

        document.addEventListener("keydown", function (e) {
            if (e.key === "Escape" && logoutModal && (logoutModal.classList.contains("show") || logoutModal.classList.contains("active"))) {
                cerrarModalLogout();
            }
        });
    }

    function initNavToggle() {
        const toggle = document.getElementById("btnNavToggle");
        if (!toggle) return;

        const root = document.documentElement;

        function setExpanded(expanded, persist) {
            root.classList.toggle("nav-expanded", expanded);
            root.classList.toggle("sidebar-collapsed", !expanded);
            toggle.setAttribute("aria-expanded", expanded ? "true" : "false");
            toggle.setAttribute("aria-label", expanded ? "Ocultar menú" : "Expandir menú");
            toggle.title = expanded ? "Ocultar menú" : "Expandir menú";
            const txt = toggle.querySelector(".nav-toggle-text");
            if (txt) txt.textContent = expanded ? "Ocultar menú" : "Expandir menú";

            if (persist) {
                setCookie(COOKIE_SIDEBAR, expanded ? "0" : "1", 31536000);
            }
        }

        setExpanded(root.classList.contains("nav-expanded"), false);
        toggle.addEventListener("click", function () {
            setExpanded(!root.classList.contains("nav-expanded"), true);
        });
    }

    function initModuleTransition() {
        clearCookie(COOKIE_TRANSITION);
        const loader = document.getElementById("rqModuleLoader");
        const loaderText = document.getElementById("rqModuleLoaderText");

        function mostrarPanda(mensaje) {
            if (!loader) return;
            if (loaderText && mensaje) loaderText.textContent = mensaje;
            loader.style.display = "flex";
            loader.classList.add("active");
            loader.setAttribute("aria-hidden", "false");
        }

        function ocultarPanda() {
            if (!loader) return;
            loader.classList.remove("instant", "active");
            loader.setAttribute("aria-hidden", "true");
        }

        // Desactivar por completo la animación al cambiar de módulo
        window.mostrarTransicionModulo = function () {};
        window.mostrarPandaLoader = mostrarPanda;
        window.ocultarPandaLoader = ocultarPanda;

        // Asegurar que al cargar o volver con el botón atrás el loader esté oculto
        ocultarPanda();
        window.addEventListener("pageshow", function () {
            clearCookie(COOKIE_TRANSITION);
            if (navigator.onLine !== false) {
                ocultarPanda();
            }
        });

        // Mostrar panda cuando se cae la conexión o el sistema no responde
        window.addEventListener("offline", function () {
            mostrarPanda("Sin conexión con el sistema. Reintentando...");
        });
        window.addEventListener("online", function () {
            ocultarPanda();
        });
    }

    function initAdminNotifications() {
        const wrap = document.getElementById("adminNotifWrap");
        const btn = document.getElementById("btnAdminNotif");
        const badge = document.getElementById("badgeAdminNotif");
        const panel = document.getElementById("panelAdminNotif");
        const list = document.getElementById("listaAdminNotif");
        const btnClear = document.getElementById("btnMarcarNotifLeidas");
        if (!wrap || !btn || !panel || !list) return;

        let ultimoMaxId = 0;
        let cargaInicialHecha = false;

        function escHtml(v) {
            return String(v ?? "")
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;");
        }

        async function consultarNotificaciones() {
            if (!window.RequestyAPI || document.hidden) return;
            try {
                const res = await window.RequestyAPI.get("api/notificaciones", { no_leidas: 1 }, { silent: true });
                const items = Array.isArray(res?.notificaciones) ? res.notificaciones : [];
                const count = items.length;
                if (badge) {
                    badge.textContent = count > 99 ? "99+" : String(count);
                    badge.hidden = count === 0;
                }
                btn.classList.toggle("has-unread", count > 0);

                if (!count) {
                    list.innerHTML = '<li class="admin-notif-empty">Sin avisos pendientes.</li>';
                } else {
                    list.innerHTML = items.slice(0, 15).map(function (n) {
                        const tipo = String(n.tipo || "").toUpperCase();
                        const esAlerta = tipo.includes("ALERTA") || tipo.includes("INACTIVA");
                        const fechaStr = n.fecha ? new Date(n.fecha).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" }) : "";
                        return '<li class="admin-notif-item ' + (esAlerta ? "is-alert" : "is-info") + '">'
                            + '<span class="admin-notif-msg">' + escHtml(n.mensaje) + '</span>'
                            + (fechaStr ? '<small class="admin-notif-time">' + escHtml(fechaStr) + '</small>' : '')
                            + '</li>';
                    }).join("");
                }

                const maxActual = items.reduce(function (m, n) {
                    return Math.max(m, Number(n.id_notificacion || 0));
                }, 0);
                if (cargaInicialHecha && maxActual > ultimoMaxId) {
                    btn.classList.add("notif-pulse");
                    setTimeout(function () { btn.classList.remove("notif-pulse"); }, 1800);
                }
                if (maxActual > ultimoMaxId) ultimoMaxId = maxActual;
                cargaInicialHecha = true;
            } catch {
                // Silencioso en segundo plano
            }
        }

        btn.addEventListener("click", function (e) {
            e.stopPropagation();
            const abrir = panel.hidden;
            panel.hidden = !abrir;
            btn.setAttribute("aria-expanded", String(abrir));
            if (abrir) consultarNotificaciones();
        });

        btnClear?.addEventListener("click", async function (e) {
            e.stopPropagation();
            if (!window.RequestyAPI) return;
            try {
                await window.RequestyAPI.put("api/notificaciones", { todas: true });
                if (badge) badge.hidden = true;
                btn.classList.remove("has-unread");
                list.innerHTML = '<li class="admin-notif-empty">Sin avisos pendientes.</li>';
            } catch {
                // Ignorar error
            }
        });

        document.addEventListener("click", function (e) {
            if (!panel.hidden && !wrap.contains(e.target)) {
                panel.hidden = true;
                btn.setAttribute("aria-expanded", "false");
            }
        });

        window.addEventListener("requesty-notif-refresh", consultarNotificaciones);
        setTimeout(consultarNotificaciones, 250);
        setInterval(consultarNotificaciones, 15000);
    }

    function initAll() {
        initNavWave();
        initNavToggle();
        initLogoutModal();
        initModuleTransition();
        initAdminNotifications();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initAll);
    } else {
        initAll();
    }
})();
