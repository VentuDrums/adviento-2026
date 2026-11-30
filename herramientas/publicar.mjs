// Cifra el contenido privado (carpeta contenido/, que NO se sube) y genera datos/ para la web.
// Uso: node herramientas/publicar.mjs
import { readFileSync, writeFileSync, existsSync, readdirSync, unlinkSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { webcrypto as crypto, createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const C = (...p) => join(raiz, "contenido", ...p);
const D = (...p) => join(raiz, "datos", ...p);

const normalizar = (t) => t.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ");
const palabra = readFileSync(C("clave.txt"), "utf8");
const dias = JSON.parse(readFileSync(C("dias.json"), "utf8"));

const indicePrevio = existsSync(D("indice.json")) ? JSON.parse(readFileSync(D("indice.json"), "utf8")) : {};
const sal = indicePrevio.sal || Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64");

const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(normalizar(palabra)), "PBKDF2", false, ["deriveKey"]);
const clave = await crypto.subtle.deriveKey(
  { name: "PBKDF2", salt: Buffer.from(sal, "base64"), iterations: 200000, hash: "SHA-256" },
  base, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);

async function cifrar(obj, ruta) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, clave, new TextEncoder().encode(JSON.stringify(obj)));
  writeFileSync(ruta, Buffer.concat([Buffer.from(iv), Buffer.from(c)]));
}

// Para no reescribir archivos que no han cambiado
const rutaCache = C(".cache.json");
const cache = existsSync(rutaCache) ? JSON.parse(readFileSync(rutaCache, "utf8")) : {};
const huellaClave = createHash("sha256").update(sal + normalizar(palabra)).digest("hex");
if (cache.clave !== huellaClave) { for (const k of Object.keys(cache)) delete cache[k]; cache.clave = huellaClave; }

await cifrar({ ok: true }, D("comprobar.bin"));

const conContenido = [];
for (const [num, dia] of Object.entries(dias)) {
  const n = Number(num);
  if (!n || n < 1 || n > 25 || num.startsWith("_")) continue;
  const fotos = dia.fotos || [];
  const huella = createHash("sha256").update(JSON.stringify(dia)).update(
    fotos.map((f) => readFileSync(C("fotos", f))).reduce((h, b) => h.update(b), createHash("sha256")).digest("hex")).digest("hex");
  const destino = D(`dia-${String(n).padStart(2, "0")}.bin`);
  conContenido.push(n);
  if (cache[n] === huella && existsSync(destino)) { console.log(`  día ${n}: sin cambios`); continue; }
  const datos = { ...dia, fotos: fotos.map((f) =>
    "data:image/jpeg;base64," + execFileSync("python", ["-I", join(raiz, "herramientas", "reducir.py"), C("fotos", f)], { maxBuffer: 64e6 }).toString()) };
  await cifrar(datos, destino);
  cache[n] = huella;
  console.log(`  día ${n}: cifrado (${fotos.length} foto/s)`);
}

// Quitar días que ya no están en dias.json
for (const f of readdirSync(D())) {
  const m = f.match(/^dia-(\d+)\.bin$/);
  if (m && !conContenido.includes(Number(m[1]))) { unlinkSync(D(f)); delete cache[Number(m[1])]; console.log(`  día ${Number(m[1])}: quitado`); }
}

conContenido.sort((a, b) => a - b);
writeFileSync(D("indice.json"), JSON.stringify({ sal, dias: conContenido }, null, 2) + "\n");
writeFileSync(rutaCache, JSON.stringify(cache));
console.log(`Listo. Días con contenido: ${conContenido.join(", ") || "ninguno"}`);
