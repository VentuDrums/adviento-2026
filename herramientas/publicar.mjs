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

const normalizar = (t) => t.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
// Una palabra secreta por línea; cualquiera de ellas abre el calendario.
const palabras = readFileSync(C("clave.txt"), "utf8").split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
const dias = JSON.parse(readFileSync(C("dias.json"), "utf8"));

// Llave interna con la que se cifra todo. Se guarda en privado para no tener que recifrar si cambian las palabras.
if (!existsSync(C("llave-maestra.txt"))) writeFileSync(C("llave-maestra.txt"), Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64"));
const maestra = Buffer.from(readFileSync(C("llave-maestra.txt"), "utf8").trim(), "base64");
const clave = await crypto.subtle.importKey("raw", maestra, "AES-GCM", false, ["encrypt"]);

// Cada palabra "envuelve" la llave interna
const llaves = [];
for (const palabra of palabras) {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(normalizar(palabra)), "PBKDF2", false, ["deriveKey"]);
  const kek = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: sal, iterations: 200000, hash: "SHA-256" },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const env = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, kek, maestra);
  llaves.push({ sal: Buffer.from(sal).toString("base64"), envuelta: Buffer.concat([Buffer.from(iv), Buffer.from(env)]).toString("base64") });
}

const cifrar = (obj, ruta) => cifrarBytes(new TextEncoder().encode(JSON.stringify(obj)), ruta);
async function cifrarBytes(bytes, ruta) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, clave, bytes);
  writeFileSync(ruta, Buffer.concat([Buffer.from(iv), Buffer.from(c)]));
}

// Para no reescribir archivos que no han cambiado
const rutaCache = C(".cache.json");
const cache = existsSync(rutaCache) ? JSON.parse(readFileSync(rutaCache, "utf8")) : {};
const huellaClave = createHash("sha256").update(maestra).digest("hex");
if (cache.clave !== huellaClave) { for (const k of Object.keys(cache)) delete cache[k]; cache.clave = huellaClave; }

await cifrar({ ok: true }, D("comprobar.bin"));

const conContenido = [];
const conVideo = [];
for (const [num, dia] of Object.entries(dias)) {
  const n = Number(num);
  if (!n || n < 1 || n > 25 || num.startsWith("_")) continue;
  const fotos = dia.fotos || [];
  const todas = [...fotos, ...[].concat(dia.recuerdo_foto || [])];
  const huella = createHash("sha256").update(JSON.stringify(dia)).update(
    todas.map((f) => readFileSync(C("fotos", f))).reduce((h, b) => h.update(b), createHash("sha256")).digest("hex")).digest("hex");
  const destino = D(`dia-${String(n).padStart(2, "0")}.bin`);
  conContenido.push(n);
  // El vídeo va en su propio archivo cifrado para que la carta abra rápido
  if (dia.video) {
    const nombre = `video-${String(n).padStart(2, "0")}.bin`;
    const bytes = readFileSync(C(dia.video));
    const h = createHash("sha256").update(bytes).digest("hex");
    conVideo.push(nombre);
    if (cache[nombre] !== h || !existsSync(D(nombre))) { await cifrarBytes(bytes, D(nombre)); cache[nombre] = h; console.log(`  día ${n}: vídeo cifrado`); }
  }
  if (cache[n] === huella && existsSync(destino)) { console.log(`  día ${n}: sin cambios`); continue; }
  const reducir = (f) => execFileSync("python", ["-I", join(raiz, "herramientas", "reducir.py"), C("fotos", f)], { maxBuffer: 64e6 }).toString();
  const datos = { ...dia, fotos: fotos.map(reducir) };
  if (dia.recuerdo_foto) datos.recuerdo_foto = [].concat(dia.recuerdo_foto).map(reducir);
  await cifrar(datos, destino);
  cache[n] = huella;
  console.log(`  día ${n}: cifrado (${fotos.length} foto/s)`);
}

// Quitar días que ya no están en dias.json
for (const f of readdirSync(D())) {
  if (/^video-\d+\.bin$/.test(f) && !conVideo.includes(f)) { unlinkSync(D(f)); delete cache[f]; }
  const m = f.match(/^dia-(\d+)\.bin$/);
  if (m && !conContenido.includes(Number(m[1]))) { unlinkSync(D(f)); delete cache[Number(m[1])]; console.log(`  día ${Number(m[1])}: quitado`); }
}

conContenido.sort((a, b) => a - b);
writeFileSync(D("indice.json"), JSON.stringify({ llaves, dias: conContenido }, null, 2) + "\n");
writeFileSync(rutaCache, JSON.stringify(cache));
console.log(`Listo. Días con contenido: ${conContenido.join(", ") || "ninguno"}`);
