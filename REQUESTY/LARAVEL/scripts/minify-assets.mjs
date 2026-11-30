import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = path.resolve(process.cwd());
const srcRoot = path.join(root, "resources/assets");
const buildDir = path.join(root, "public/build");

function readSrc(rel) {
    return fs.readFileSync(path.join(srcRoot, rel), "utf8");
}

function minifyCss(css) {
    let out = "";
    let i = 0;
    const n = css.length;
    while (i < n) {
        const ch = css[i];
        if (ch === "/" && css[i + 1] === "*") {
            i += 2;
            while (i < n && !(css[i] === "*" && css[i + 1] === "/")) i++;
            i += 2;
            continue;
        }
        if (ch === "'" || ch === '"') {
            const q = ch;
            out += ch;
            i++;
            while (i < n) {
                const c = css[i];
                out += c;
                if (c === "\\" && i + 1 < n) {
                    out += css[++i];
                } else if (c === q) {
                    i++;
                    break;
                }
                i++;
            }
            continue;
        }
        if (/\s/.test(ch)) {
            while (i < n && /\s/.test(css[i])) i++;
            const prev = out[out.length - 1] || "";
            const next = css[i] || "";
            if (prev && next && !"{}:;,>+~(".includes(prev) && !"{}:;,>+~)".includes(next)) {
                out += " ";
            }
            continue;
        }
        out += ch;
        i++;
    }
    return out.replace(/;}/g, "}").trim();
}

function obfuscateAsciiString(str, quote) {
    if (str.length < 3 || str.includes("\\") || str.includes("\n") || str.includes("\r")) {
        return quote + str + quote;
    }
    let hex = "";
    for (let i = 0; i < str.length; i++) {
        const code = str.charCodeAt(i);
        if (code >= 0x20 && code <= 0x7e) {
            hex += "\\x" + code.toString(16).padStart(2, "0");
        } else {
            hex += str[i];
        }
    }
    return quote + hex + quote;
}

function obfuscateJs(code) {
    let out = "";
    let i = 0;
    const n = code.length;
    let prevNonWs = "";
    const canPrecedeRegex = (ch) => ch === "" || "(=,[!&|?:;{}~^+-*%<>".includes(ch);

    function readTemplate() {
        let res = "`";
        i++;
        while (i < n) {
            const c = code[i];
            if (c === "\\" && i + 1 < n) {
                res += c + code[i + 1];
                i += 2;
            } else if (c === "$" && code[i + 1] === "{") {
                res += "${";
                i += 2;
                let depth = 1;
                res += scanBlock(() => depth === 0, (ch) => {
                    if (ch === "{") depth++;
                    else if (ch === "}") depth--;
                    return depth === 0;
                });
                res += "}";
            } else if (c === "`") {
                res += "`";
                i++;
                break;
            } else {
                res += c;
                i++;
            }
        }
        return res;
    }

    function scanBlock(isDone, onBrace) {
        let buf = "";
        while (i < n) {
            const ch = code[i];
            const next = code[i + 1] || "";

            if (onBrace && (ch === "{" || ch === "}")) {
                if (onBrace(ch)) {
                    i++;
                    break;
                }
            }

            if (ch === "/" && next === "/") {
                i += 2;
                while (i < n && code[i] !== "\n" && code[i] !== "\r") i++;
                continue;
            }
            if (ch === "/" && next === "*") {
                i += 2;
                while (i < n && !(code[i] === "*" && code[i + 1] === "/")) i++;
                i += 2;
                continue;
            }
            if (ch === "'" || ch === '"') {
                const q = ch;
                let content = "";
                let hasEscape = false;
                i++;
                while (i < n) {
                    const c = code[i];
                    if (c === "\\" && i + 1 < n) {
                        hasEscape = true;
                        content += c + code[++i];
                    } else if (c === q) {
                        i++;
                        break;
                    } else {
                        content += c;
                    }
                    i++;
                }
                buf += hasEscape ? (q + content + q) : obfuscateAsciiString(content, q);
                prevNonWs = q;
                continue;
            }
            if (ch === "`") {
                buf += readTemplate();
                prevNonWs = "`";
                continue;
            }
            if (ch === "/" && canPrecedeRegex(prevNonWs)) {
                buf += ch;
                i++;
                let inClass = false;
                while (i < n) {
                    const c = code[i];
                    buf += c;
                    if (c === "\\" && i + 1 < n) {
                        buf += code[++i];
                    } else if (c === "[") {
                        inClass = true;
                    } else if (c === "]") {
                        inClass = false;
                    } else if (c === "/" && !inClass) {
                        i++;
                        while (i < n && /[a-z]/i.test(code[i])) buf += code[i++];
                        break;
                    }
                    i++;
                }
                prevNonWs = "/";
                continue;
            }
            if (ch === "\r") {
                i++;
                continue;
            }
            buf += ch;
            if (!/\s/.test(ch)) prevNonWs = ch;
            i++;
        }
        return buf;
    }

    out = scanBlock(() => i >= n, null);

    return out
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
        .join("\n");
}

const bundles = {
    "core.js": { type: "js", files: ["js/theme.js"] },
    "inicio.css": { type: "css", files: ["landing/styles.css"] },
    "inicio.js": { type: "js", files: ["landing/app.js"] },
    "login.css": { type: "css", files: ["css/login.css", "css/theme.css"] },
    "login.js": { type: "js", files: ["js/public-auth.js"] },
    "registro.css": { type: "css", files: ["css/registro.css", "css/theme.css"] },
    "registro.js": { type: "js", files: ["js/public-auth.js", "js/registro.js"] },
    "err404.css": { type: "css", files: ["css/base.css", "css/theme.css"] },
    "menu.css": { type: "css", files: ["css/base.css", "css/menu.css", "css/theme.css"] },
    "menu.js": { type: "js", files: ["js/sidebar.js", "js/auth.js", "js/inventario.js", "js/catalogo-cliente.js"] },
    "mesas.css": { type: "css", files: ["css/base.css", "css/mesas.css", "css/theme.css"] },
    "mesas.js": { type: "js", files: ["js/sidebar.js", "js/auth.js", "js/mesas.js"] },
    "pedidos.css": { type: "css", files: ["css/base.css", "css/pedidos.css", "css/theme.css"] },
    "pedidos.js": { type: "js", files: ["js/sidebar.js", "js/auth.js", "js/inventario.js", "js/pedidos.js"] },
    "cocina.css": { type: "css", files: ["css/base.css", "css/cocina.css", "css/theme.css"] },
    "cocina.js": { type: "js", files: ["js/sidebar.js", "js/auth.js", "js/inventario.js", "js/cocina.js"] },
    "caja.css": { type: "css", files: ["css/base.css", "css/caja.css", "css/theme.css"] },
    "caja.js": { type: "js", files: ["js/sidebar.js", "js/auth.js", "js/caja.js"] },
    "pqrs.css": { type: "css", files: ["css/base.css", "css/Pqrs.css", "css/theme.css"] },
    "pqrs.js": { type: "js", files: ["js/sidebar.js", "js/auth.js", "js/pqrs.js"] },
    "reportes.css": { type: "css", files: ["css/base.css", "css/reportes.css", "css/cuentas.css", "css/theme.css"] },
    "reportes.js": { type: "js", files: ["js/sidebar.js", "js/auth.js", "js/inventario.js", "js/reportes.js", "js/cuentas.js"] },
};

fs.rmSync(buildDir, { recursive: true, force: true });
fs.mkdirSync(buildDir, { recursive: true });

const manifest = {};
for (const [entry, cfg] of Object.entries(bundles)) {
    const combined = cfg.files.map((f) => readSrc(f)).join(cfg.type === "js" ? "\n;" : "\n");
    const content = cfg.type === "css" ? minifyCss(combined) : obfuscateJs(combined);
    const hash = crypto.createHash("sha256").update(entry + ":" + content).digest("hex").slice(0, 12);
    const outName = `b${hash}.${cfg.type}`;
    const outPath = path.join(buildDir, outName);
    fs.writeFileSync(outPath, content, "utf8");
    if (cfg.type === "js") {
        execFileSync("node", ["-c", outPath], { stdio: "inherit" });
    }
    manifest[entry] = `build/${outName}`;
}

const manifestPath = path.join(root, "bootstrap/cache/asset-manifest.json");
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf8");
console.log(`BUNDLE_OBFUSCATE_OK: bundles=${Object.keys(manifest).length} dir=public/build`);
