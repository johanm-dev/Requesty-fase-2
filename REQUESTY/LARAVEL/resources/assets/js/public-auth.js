(function () {
"use strict";
function meta(name) {
return document.querySelector(`meta[name="${name}"]`)?.getAttribute("content") || "";
}
const formLogin = document.getElementById("formLogin");
if (formLogin) {
formLogin.addEventListener("submit", async (evento) => {
evento.preventDefault();
const correo = document.getElementById("usuario")?.value.trim().toLowerCase() || "";
const contrasena = document.getElementById("contraseña")?.value || "";
const mensaje = document.getElementById("loginMensaje");
if (!correo || !contrasena) {
if (mensaje) mensaje.textContent = "Por favor ingresa tu correo y contraseña.";
return;
}
try {
const csrf = meta("csrf-token") || document.querySelector('input[name="_token"]')?.value || "";
const base = meta("app-base").replace(/\/$/, "");
const resp = await fetch(base ? `${base}/login` : "/login", {
method: "POST",
credentials: "same-origin",
headers: {
"Accept": "application/json",
"Content-Type": "application/json",
"X-Requested-With": "XMLHttpRequest",
...(csrf ? { "X-CSRF-Token": csrf } : {})
},
body: JSON.stringify({ correo, contrasena })
});
const data = await resp.json().catch(() => ({}));
if (!resp.ok || data.success === false) {
throw new Error(data.message || "Correo o contraseña incorrectos.");
}
window.location.href = data.redirectUrl || "/";
} catch (err) {
if (mensaje) mensaje.textContent = err.message || "Correo o contraseña incorrectos.";
}
});
}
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
const soltar = () => setTimeout(() => boton.classList.remove("btn-hundido"), 110);
boton.addEventListener("pointerup", soltar);
boton.addEventListener("pointerleave", soltar);
boton.addEventListener("pointercancel", soltar);
});
const canvas = document.getElementById("luciernagasCanvas");
if (canvas) {
const ctx = canvas.getContext("2d");
if (ctx) {
let ancho = (canvas.width = window.innerWidth);
let alto = (canvas.height = window.innerHeight);
window.addEventListener("resize", () => {
ancho = canvas.width = window.innerWidth;
alto = canvas.height = window.innerHeight;
});
const luciernagas = Array.from({ length: 34 }, () => ({
x: Math.random() * ancho,
y: Math.random() * alto,
radio: 2.2 + Math.random() * 3.4,
angulo: Math.random() * Math.PI * 2,
velocidad: 0.35 + Math.random() * 0.65,
giro: (Math.random() - 0.5) * 0.025,
faseBrillo: Math.random() * Math.PI * 2,
velBrillo: 0.02 + Math.random() * 0.035
}));
function animar() {
if (document.hidden) return;
ctx.clearRect(0, 0, ancho, alto);
for (const l of luciernagas) {
l.angulo += l.giro + (Math.random() - 0.5) * 0.015;
l.x += Math.cos(l.angulo) * l.velocidad;
l.y += Math.sin(l.angulo) * l.velocidad - 0.15;
l.faseBrillo += l.velBrillo;
if (l.x < -30) l.x = ancho + 30;
if (l.x > ancho + 30) l.x = -30;
if (l.y < -30) l.y = alto + 30;
if (l.y > alto + 30) l.y = -30;
const pulso = 0.25 + ((Math.sin(l.faseBrillo) + 1) / 2) * 0.75;
const haloRadio = l.radio * 5.2;
const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, haloRadio);
g.addColorStop(0, `rgba(255, 250, 215, ${0.95 * pulso})`);
g.addColorStop(0.3, `rgba(245, 185, 66, ${0.75 * pulso})`);
g.addColorStop(0.65, `rgba(201, 155, 69, ${0.32 * pulso})`);
g.addColorStop(1, "rgba(201, 155, 69, 0)");
ctx.beginPath();
ctx.fillStyle = g;
ctx.arc(l.x, l.y, haloRadio, 0, Math.PI * 2);
ctx.fill();
ctx.beginPath();
ctx.fillStyle = `rgba(255, 252, 230, ${Math.min(1, pulso + 0.15)})`;
ctx.arc(l.x, l.y, l.radio * 0.65, 0, Math.PI * 2);
ctx.fill();
}
requestAnimationFrame(animar);
}
document.addEventListener("visibilitychange", () => {
if (!document.hidden) requestAnimationFrame(animar);
});
requestAnimationFrame(animar);
}
}
})();