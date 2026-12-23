"use strict";

const AÑO = 2026;
const ULTIMO_DIA = 25;
// Orden "desordenado" de los días 1–24, como en un calendario de verdad (el 25 va siempre en el centro).
const ORDEN = [7, 18, 3, 12, 22, 1, 15, 9, 20, 5, 13, 24, 2, 17, 10, 21, 6, 14, 19, 4, 11, 23, 8, 16];
const MESES_DIA = (d) => `${d} de diciembre`;
const PAPELES = ["papel-rojo", "papel-verde", "papel-oro", "papel-tartan", "papel-baston"];

// Mosaico de regalos. Cada letra es un regalo (si se repite, ocupa varias celdas); X es el 25.
const MAPAS = {
  grande: [ // 6 columnas
    "aabcdw",
    "efbghi",
    "ejXXki",
    "lmXXkn",
    "loppqr",
    "sxtuqv",
  ],
  pequeño: [ // 4 columnas (móvil)
    "aabc",
    "debf",
    "dggh",
    "ijkh",
    "iXXl",
    "mXXl",
    "mnoo",
    "pqrs",
    "ptru",
    "vywu",
  ],
};
const anchoGrande = matchMedia("(min-width: 600px)");
anchoGrande.addEventListener("change", () => { if (!$("#calendario").hidden) mostrarCalendario(); });

// Convierte un mapa en piezas con posición, tamaño, día y papel.
function colocar(mapa) {
  const filas = mapa.length, cols = mapa[0].length;
  const piezas = new Map();
  mapa.forEach((fila, f) => [...fila].forEach((letra, c) => {
    const p = piezas.get(letra);
    if (!p) piezas.set(letra, { letra, f, c, f2: f, c2: c });
    else { p.f2 = Math.max(p.f2, f); p.c2 = Math.max(p.c2, c); }
  }));
  const lista = [...piezas.values()];
  let i = 0;
  for (const p of lista) {
    p.ancho = p.c2 - p.c + 1; p.alto = p.f2 - p.f + 1;
    p.dia = p.letra === "X" ? ULTIMO_DIA : ORDEN[i++];
  }
  // Distancia entre dos regalos, contando huecos entre sus bordes (0 = se tocan, también en diagonal)
  const dist = (a, b) => Math.max(Math.max(a.f, b.f) - Math.min(a.f2, b.f2) - 1, Math.max(a.c, b.c) - Math.min(a.c2, b.c2) - 1, 0);
  // Elige papeles: nunca igual que un vecino (ni en diagonal) y, si se puede, tampoco cerca.
  const navidad = lista.find((p) => p.letra === "X");
  navidad.papel = "papel-rojo";
  const usados = Object.fromEntries(PAPELES.map((x) => [x, 0]));
  usados["papel-rojo"]++;
  for (const p of lista) {
    if (p.papel) continue;
    const otros = lista.filter((o) => o.papel && o !== p);
    const puntos = (papel) => otros.reduce((s, o) => s + (o.papel !== papel ? 0 : dist(p, o) === 0 ? 1000 : dist(p, o) === 1 ? 10 : 0), 0) + usados[papel];
    p.papel = PAPELES.reduce((mejor, x) => (puntos(x) < puntos(mejor) ? x : mejor));
    usados[p.papel]++;
  }
  return { piezas: lista, cols, filas };
}
const ACEBO = `<svg viewBox="0 0 64 28" aria-hidden="true"><use href="#i-acebo"/></svg>`;

const $ = (s) => document.querySelector(s);
// Modo ensayo de Carlos: ?ensayo=2026-12-01 hace como si fuera ese día, pide siempre la palabra
// secreta y no recuerda las casillas abiertas, para ver la experiencia desde cero cada vez.
const ENSAYO = (() => { const v = new URLSearchParams(location.search).get("ensayo"); return /^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : null; })();
let clave = null;      // CryptoKey derivada de la palabra secreta
let indice = null;     // { llaves: [{sal, envuelta}], dias: [números con contenido] }

/* ---------------- Fecha (hora de España) ---------------- */
function hoyEnEspaña() {
  // Para probar: ?hoy=2026-12-05 en local, o ?ensayo=2026-12-05 en la web
  const local = ["localhost", "127.0.0.1", ""].includes(location.hostname);
  const forzado = ENSAYO || (local && new URLSearchParams(location.search).get("hoy"));
  if (forzado) { const [a, m, d] = forzado.split("-").map(Number); return { a, m, d }; }
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(new Date());
  const v = (t) => Number(p.find((x) => x.type === t).value);
  return { a: v("year"), m: v("month"), d: v("day") };
}
function diaAbrible(n) {
  const h = hoyEnEspaña();
  if (h.a > AÑO) return true;
  if (h.a < AÑO || h.m < 12) return false;
  return h.d >= n;
}
function diaDeHoy() {
  const h = hoyEnEspaña();
  return h.a === AÑO && h.m === 12 && h.d <= ULTIMO_DIA ? h.d : null;
}

/* ---------------- Cifrado ---------------- */
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
function normalizar(t) {
  return t.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
}
// Prueba la palabra con cada llave guardada; si una encaja, saca la llave interna del calendario.
async function abrirConPalabra(texto) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(normalizar(texto)), "PBKDF2", false, ["deriveKey"]);
  for (const { sal, envuelta } of indice.llaves) {
    const kek = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: b64(sal), iterations: 200000, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    const e = b64(envuelta);
    try {
      const raw = await crypto.subtle.decrypt({ name: "AES-GCM", iv: e.slice(0, 12) }, kek, e.slice(12));
      return crypto.subtle.importKey("raw", raw, "AES-GCM", true, ["decrypt"]);
    } catch { /* no es esta, probamos la siguiente */ }
  }
  throw new Error("palabra-incorrecta");
}
async function descifrar(ruta) {
  return JSON.parse(new TextDecoder().decode(await descifrarBytes(ruta)));
}
async function descifrarBytes(ruta) {
  const r = await fetch(ruta, { cache: "no-store" });
  if (!r.ok) throw new Error("sin-archivo");
  const bytes = new Uint8Array(await r.arrayBuffer());
  return crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, clave, bytes.slice(12));
}
async function guardarClave() {
  if (ENSAYO) return;
  const raw = await crypto.subtle.exportKey("raw", clave);
  localStorage.setItem("adviento-llave", btoa(String.fromCharCode(...new Uint8Array(raw))));
}
async function recuperarClave() {
  const g = !ENSAYO && localStorage.getItem("adviento-llave");
  if (!g) return null;
  return crypto.subtle.importKey("raw", b64(g), "AES-GCM", true, ["decrypt"]);
}

/* ---------------- Casillas abiertas (recordadas en el móvil) ---------------- */
const abiertas = new Set(ENSAYO ? [] : JSON.parse(localStorage.getItem("adviento-abiertas") || "[]"));
const marcarAbierta = (n) => { abiertas.add(n); if (!ENSAYO) localStorage.setItem("adviento-abiertas", JSON.stringify([...abiertas])); };

/* ---------------- Pantallas ---------------- */
async function arrancar() {
  indice = await (await fetch("datos/indice.json", { cache: "no-store" })).json();
  clave = await recuperarClave();
  if (clave) {
    try { await descifrar("datos/comprobar.bin"); return mostrarCalendario(); }
    catch { clave = null; localStorage.removeItem("adviento-llave"); }
  }
  $("#llave").hidden = false;
  $("#clave").focus();
}

$("#form-llave").addEventListener("submit", async (e) => {
  e.preventDefault();
  const boton = e.target.querySelector("button");
  boton.disabled = true; $("#error-llave").textContent = "";
  try {
    clave = await abrirConPalabra($("#clave").value);
    await descifrar("datos/comprobar.bin");
    await guardarClave();
    $("#llave").hidden = true;
    mostrarCalendario();
  } catch {
    clave = null;
    $("#error-llave").textContent = "Mmm… esa no es. Prueba otra vez ♡";
    const t = $(".tarjeta"); t.classList.remove("temblor"); void t.offsetWidth; t.classList.add("temblor");
  } finally { boton.disabled = false; }
});

function mostrarCalendario() {
  $("#calendario").hidden = false;
  if (ENSAYO && !$(".aviso-ensayo")) {
    const [, m, d] = ENSAYO.split("-").map(Number);
    document.body.insertAdjacentHTML("beforeend", `<div class="aviso-ensayo" role="note">Modo ensayo · ${d} de ${m === 12 ? "diciembre" : "mes " + m} · recarga para empezar de cero</div>`);
  }
  const hoy = diaDeHoy();
  const h = hoyEnEspaña();
  const estado = $("#estado");
  if (h.a === AÑO && h.m < 12) estado.textContent = "La primera casilla se abre el 1 de diciembre. Ya queda poco…";
  else if (hoy) estado.textContent = abiertas.has(hoy) ? "Ya has abierto la de hoy. Mañana, otra ✨" : `Hoy es ${MESES_DIA(hoy)}. Tu casilla te está esperando.`;
  else estado.textContent = "Puedes volver a abrir todas las casillas cuando quieras.";

  const rejilla = $("#rejilla");
  rejilla.innerHTML = "";
  const { piezas, cols, filas } = colocar(MAPAS[anchoGrande.matches ? "grande" : "pequeño"]);
  rejilla.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  rejilla.style.gridTemplateRows = `repeat(${filas}, 1fr)`;
  rejilla.style.aspectRatio = `${cols} / ${filas}`;
  for (const pieza of piezas) {
    const n = pieza.dia;
    const b = document.createElement("button");
    b.style.gridArea = `${pieza.f + 1} / ${pieza.c + 1} / span ${pieza.alto} / span ${pieza.ancho}`;
    b.classList.add(pieza.ancho > pieza.alto ? "ancho" : pieza.alto > pieza.ancho ? "alto" : "cuadrado");
    b.classList.add("casilla");
    b.dataset.dia = n;
    const puede = diaAbrible(n);
    if (n === ULTIMO_DIA) b.classList.add("navidad");
    if (!puede) b.classList.add("cerrada");
    if (n === hoy && !abiertas.has(n)) b.classList.add("hoy");
    if (puede && abiertas.has(n)) b.classList.add("abierta");
    b.setAttribute("aria-label", puede ? `Abrir el ${MESES_DIA(n)}${n === hoy ? " (hoy)" : ""}` : `${MESES_DIA(n)}, todavía cerrada`);
    const papel = pieza.papel;
    b.innerHTML = `
      <span class="hueco" aria-hidden="true">${n === ULTIMO_DIA ? "🎄" : "✨"}</span>
      <span class="puerta ${papel}" aria-hidden="true">
        <span class="cinta-v"></span><span class="cinta-h"></span>
        <svg class="lazo" viewBox="0 0 100 60"><use href="#i-lazo"/></svg>
        <span class="etiqueta">${n === ULTIMO_DIA ? `25<small>Navidad</small>` : n}</span>
        ${puede ? "" : `<span class="candado"><svg><use href="#i-candado"/></svg></span>`}
      </span>
      ${n === hoy && !abiertas.has(n) ? `<span class="insignia-hoy" aria-hidden="true">Hoy</span>` : ""}`;
    b.addEventListener("click", () => abrirCasilla(n, b));
    rejilla.appendChild(b);
  }
}

async function abrirCasilla(n, boton) {
  if (!diaAbrible(n)) {
    boton.animate([{ transform: "rotate(0)" }, { transform: "rotate(-3deg)" }, { transform: "rotate(3deg)" }, { transform: "rotate(0)" }], { duration: 350 });
    return;
  }
  const yaAbierta = boton.classList.contains("abierta");
  boton.classList.add("abierta");
  boton.classList.remove("hoy");
  const tiene = indice.dias.includes(n);
  if (tiene) marcarAbierta(n);
  // Deja que se vea la puerta abriéndose antes de mostrar la carta
  const espera = yaAbierta ? 0 : 750;
  const contenido = tiene ? descifrar(`datos/dia-${String(n).padStart(2, "0")}.bin`).catch(() => null) : Promise.resolve(null);
  const [datos] = await Promise.all([contenido, new Promise((r) => setTimeout(r, espera))]);
  pintarCarta(n, datos);
  if (!tiene) { boton.classList.remove("abierta"); }
}

/* ---------------- Carta ---------------- */
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const parrafos = (t) => esc(t).split(/\n\s*\n/).map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`).join("");

// Convierte "1:23", "83", "1m23s" o "83s" en segundos
function aSegundos(t) {
  if (t == null || t === "") return 0;
  const s = String(t).trim();
  if (/^\d+:\d{1,2}$/.test(s)) { const [m, x] = s.split(":").map(Number); return m * 60 + x; }
  const m = s.match(/^(?:(\d+)m)?(?:(\d+)s?)?$/);
  return m ? Number(m[1] || 0) * 60 + Number(m[2] || 0) : 0;
}

// inicio: segundo en el que empieza (solo YouTube). Si hay inicio, suena sola al abrir la carta.
function insertarMusica(url, grande = false, inicio = 0) {
  const sp = url.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist|episode)\/([A-Za-z0-9]+)/);
  if (sp) return `<iframe src="https://open.spotify.com/embed/${sp[1]}/${sp[2]}?theme=0" height="${sp[1] === "track" && !grande ? 152 : 352}" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>`;
  const yt = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/))([\w-]{11})/);
  if (yt) {
    // También vale un enlace de YouTube copiado con "Empezar en…" (?t=83)
    const desde = inicio || aSegundos(new URL(url, location.href).searchParams.get("t"));
    const params = new URLSearchParams({ rel: "0", playsinline: "1", ...(desde ? { start: desde, autoplay: "1" } : {}) });
    return `<iframe src="https://www.youtube-nocookie.com/embed/${yt[1]}?${params}" style="aspect-ratio:16/9;height:auto" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
  }
  return "";
}

let observador = null;
function pintarCarta(n, d) {
  const cuerpo = $("#carta-cuerpo");
  if (!d) {
    cuerpo.innerHTML = `
      <div class="espera">
        <svg class="grande" aria-hidden="true"><use href="#i-regalo"/></svg>
        <p class="fecha">${MESES_DIA(n)}</p>
        <h2 id="carta-titulo">Tu sorpresa de hoy se está envolviendo…</h2>
        <p>Vuelve en un ratito ✨</p>
      </div>`;
  } else {
    // Sin fotos, la canción pasa a ser lo principal y va arriba, en grande
    const principal = !(d.fotos || []).length && d.cancion;
    const musica = d.cancion ? `<div class="musica${principal ? " principal" : ""}"><p class="etiqueta-musica">♫ ${esc(d.cancion_texto || "Nuestra canción de hoy")}</p>${insertarMusica(d.cancion, principal, aSegundos(d.cancion_inicio))}</div>` : "";
    const fotos = (d.fotos || []).map((f) => `<figure><img src="${f}" alt=""></figure>`).join("");
    cuerpo.innerHTML = `
      <p class="fecha">${ACEBO}${MESES_DIA(n)}</p>
      <h2 id="carta-titulo">${esc(d.titulo || (n === ULTIMO_DIA ? "¡Feliz Navidad!" : "Para ti"))}</h2>
      ${principal ? musica : ""}
      ${fotos ? `<div class="fotos ${d.fotos.length > 1 ? "varias" : ""}">${fotos}</div>` : ""}
      ${d.mensaje ? `<div class="mensaje">${parrafos(d.mensaje)}</div>` : ""}
      ${d.vale ? pintarVale(n, d.vale) : ""}
      ${d.video ? `<div class="pelicula"><p class="etiqueta-musica">♫ ${esc(d.video_texto || "Nuestro vídeo")}</p><button type="button" class="pelicula-boton"><span aria-hidden="true">▶</span> Ver nuestro vídeo</button></div>` : ""}
      ${d.recuerdo || d.recuerdo_foto ? `<div class="recuerdo"><b>Un recuerdo</b>${d.recuerdo ? parrafos(d.recuerdo) : ""}${[].concat(d.recuerdo_foto || []).map((f) => `<figure class="recuerdo-foto"><img src="${f}" alt=""></figure>`).join("")}</div>` : ""}
      ${principal ? "" : musica}
      ${d.firma !== "" ? `<p class="firma"><span>${esc(d.firma || "Carlos ♡")}</span></p>` : ""}`;
  }
  // Cada pieza (los párrafos del mensaje, uno a uno) aparece por turnos cuando llega a la pantalla:
  // las que se ven al abrir salen tras desplegarse la carta; las de más abajo, al deslizar hasta ellas.
  const piezas = [...cuerpo.children].flatMap((el) => el.classList.contains("mensaje") ? [...el.children] : [el]);
  const dlg = $("#carta");
  observador?.disconnect();
  let primeraTanda = true;
  observador = new IntersectionObserver((entradas) => {
    let turno = 0;
    for (const e of entradas.filter((x) => x.isIntersecting).sort((a, b) => piezas.indexOf(a.target) - piezas.indexOf(b.target))) {
      e.target.style.setProperty("--i", turno++);
      e.target.style.setProperty("--base", primeraTanda ? "450ms" : "80ms");
      e.target.classList.add("visible");
      observador.unobserve(e.target);
    }
    primeraTanda = false;
  }, { root: dlg, threshold: 0.15 });
  piezas.forEach((el) => { el.classList.add("entra"); observador.observe(el); });
  dlg.showModal();
  dlg.scrollTop = 0;
  $("#cerrar").focus();
  const vale = cuerpo.querySelector(".vale");
  if (vale) { requestAnimationFrame(() => iniciarRasca(vale)); iniciarCanje(vale); }
  soltarPelicula();
  if (d?.video) iniciarPelicula(n, d);
}

/* ---------------- Vídeo con la canción de fondo ---------------- */
// El vídeo es mudo y la canción suena en el reproductor de YouTube de debajo:
// el vídeo arranca y se para cuando lo hace la canción.
let soltarPelicula = () => {};
function iniciarPelicula(n, d) {
  const caja = $("#carta-cuerpo .pelicula");
  const boton = caja.querySelector("button");
  const carga = descifrarBytes(`datos/video-${String(n).padStart(2, "0")}.bin`);
  carga.catch(() => {});
  let cerrado = false, url = "", alMensaje = null, aviso = 0, pulso = 0;
  soltarPelicula = () => {
    cerrado = true; clearTimeout(aviso); clearInterval(pulso);
    if (alMensaje) removeEventListener("message", alMensaje);
    if (url) URL.revokeObjectURL(url);
    soltarPelicula = () => {};
  };
  boton.addEventListener("click", async () => {
    boton.disabled = true; boton.textContent = "Preparando el vídeo…";
    let bytes;
    try { bytes = await carga.catch(() => descifrarBytes(`datos/video-${String(n).padStart(2, "0")}.bin`)); }
    catch { if (!cerrado) { boton.disabled = false; boton.textContent = "No ha cargado. Toca para reintentar"; } return; }
    if (cerrado) return;
    url = URL.createObjectURL(new Blob([bytes], { type: "video/mp4" }));
    const yt = d.video_cancion.match(/(?:youtu\.be\/|[?&]v=)([\w-]{11})/)[1];
    const inicio = aSegundos(new URL(d.video_cancion).searchParams.get("t"));
    const origen = "https://www.youtube-nocookie.com";
    const params = new URLSearchParams({ rel: "0", playsinline: "1", autoplay: "1", enablejsapi: "1", start: inicio, origin: location.origin });
    boton.remove();
    caja.insertAdjacentHTML("beforeend", `
      <video muted playsinline preload="auto" src="${url}"></video>
      <p class="pelicula-aviso" hidden>Dale al play de la canción, aquí debajo, y empezará el vídeo ♡</p>
      <iframe src="${origen}/embed/${yt}?${params}" title="Canción del vídeo" allow="autoplay; encrypted-media; picture-in-picture"></iframe>`);
    const video = caja.querySelector("video"), marco = caja.querySelector("iframe"), nota = caja.querySelector(".pelicula-aviso");
    const orden = (o) => marco.contentWindow?.postMessage(JSON.stringify(o), origen);
    const mandar = (func) => orden({ event: "command", func, args: [] });
    video.muted = true;
    // YouTube solo avisa de su estado después de recibir "listening"
    pulso = setInterval(() => orden({ event: "listening", id: 1, channel: "widget" }), 500);
    let estado = null;
    alMensaje = (e) => {
      if (e.origin !== origen || e.source !== marco.contentWindow) return;
      let m; try { m = JSON.parse(e.data); } catch { return; }
      clearInterval(pulso);
      const nuevo = m.event === "onStateChange" ? m.info : m.info?.playerState;
      if (nuevo == null || nuevo === estado) return;
      estado = nuevo;
      if (estado === 1) { clearTimeout(aviso); nota.hidden = true; if (!video.ended) video.play().catch(() => {}); }
      else if (estado === 2 || estado === 3) video.pause();
    };
    addEventListener("message", alMensaje);
    aviso = setTimeout(() => { nota.hidden = false; }, 4000);
    // Tocar el vídeo: pausa, sigue o (si ha acabado) lo repite
    video.addEventListener("click", () => {
      if (video.ended) { video.currentTime = 0; orden({ event: "command", func: "seekTo", args: [inicio, true] }); mandar("playVideo"); video.play().catch(() => {}); }
      else if (video.paused) { mandar("playVideo"); video.play().catch(() => {}); }
      else { mandar("pauseVideo"); video.pause(); }
    });
    video.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

/* ---------------- Vale con "rasca y gana" ---------------- */
const claveRascado = (n) => `adviento-rascado-${n}`;
function pintarVale(n, v) {
  const rascado = !ENSAYO && localStorage.getItem(claveRascado(n));
  const canjeado = !ENSAYO && localStorage.getItem(claveCanjeado(n));
  return `
    <div class="vale${rascado ? " descubierto" : ""}" data-dia="${n}">
      <div class="vale-papel">
        <p class="vale-etiqueta">Vale por</p>
        <p class="vale-por">${esc(v.por)}</p>
        ${v.letra ? `<p class="vale-letra">${esc(v.letra)}</p>` : ""}
        <span class="vale-sello" aria-hidden="true">♡</span>
        ${canjeado ? sello(canjeado) : ""}
      </div>
      ${rascado ? "" : `<canvas class="vale-rasca" aria-hidden="true"></canvas>`}
    </div>
    ${canjeado ? "" : `<button type="button" class="vale-resguardo"><span class="tijeras" aria-hidden="true">✂</span> <span class="resguardo-texto">Canjear vale</span></button>`}
    ${rascado ? "" : `<button type="button" class="vale-sin-rascar">¿No puedes rascar? Toca aquí para descubrirlo</button>`}`;
}

/* ---------------- Canjear: el resguardo se corta y queda el sello ---------------- */
const claveCanjeado = (n) => `adviento-canjeado-${n}`;
const fechaBonita = (iso) => new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "long" });
const sello = (iso) => `<span class="vale-canjeado"><b>Canjeado</b><small>${esc(fechaBonita(iso))}</small></span>`;

function iniciarCanje(vale) {
  const boton = vale.parentElement.querySelector(".vale-resguardo");
  if (!boton) return;
  const texto = boton.querySelector(".resguardo-texto");
  let armado = null;
  boton.addEventListener("click", () => {
    if (!armado) {
      // Primer toque: pide confirmación, por si ha sido sin querer
      texto.textContent = "¿Seguro? Toca otra vez para canjearlo";
      boton.classList.add("armado");
      armado = setTimeout(() => { armado = null; texto.textContent = "Canjear vale"; boton.classList.remove("armado"); }, 4000);
      return;
    }
    clearTimeout(armado);
    const iso = new Date().toISOString();
    if (!ENSAYO) localStorage.setItem(claveCanjeado(vale.dataset.dia), iso);
    boton.disabled = true;
    boton.classList.add("cortado");
    setTimeout(() => {
      // Pasar el foco al vale para que la carta no salte arriba al quitar el botón
      vale.tabIndex = -1; vale.focus({ preventScroll: true });
      boton.remove();
      vale.querySelector(".vale-papel").insertAdjacentHTML("beforeend", sello(iso));
      vale.classList.add("recien-canjeado");
      confeti(vale);
    }, 650);
  });
}

function iniciarRasca(vale) {
  const lienzo = vale.querySelector(".vale-rasca");
  if (!lienzo) return;
  const n = vale.dataset.dia;
  const ppp = devicePixelRatio || 1;
  const ancho = vale.offsetWidth, alto = vale.offsetHeight;
  lienzo.width = ancho * ppp; lienzo.height = alto * ppp;
  const x = lienzo.getContext("2d", { willReadFrequently: true });
  x.scale(ppp, ppp);

  // Capa dorada con brillos y el texto "Rasca aquí"
  const g = x.createLinearGradient(0, 0, ancho, alto);
  g.addColorStop(0, "#b8862a"); g.addColorStop(.3, "#f6dc8c"); g.addColorStop(.55, "#d8a93b"); g.addColorStop(.8, "#f3d27a"); g.addColorStop(1, "#a77a1c");
  x.fillStyle = g; x.fillRect(0, 0, ancho, alto);
  x.fillStyle = "rgba(255,255,255,.55)";
  for (let i = 0; i < 70; i++) { x.beginPath(); x.arc(Math.random() * ancho, Math.random() * alto, Math.random() * 1.8 + .4, 0, Math.PI * 2); x.fill(); }
  x.strokeStyle = "rgba(90,55,10,.10)"; x.lineWidth = 5;
  for (let i = -alto; i < ancho; i += 14) { x.beginPath(); x.moveTo(i, alto); x.lineTo(i + alto * .6, 0); x.stroke(); }
  x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#5a3a0a";
  x.font = `700 ${Math.min(34, ancho / 9)}px Caveat, cursive`;
  x.fillText("✨ Rasca aquí ✨", ancho / 2, alto / 2 - 8);
  x.font = `600 ${Math.min(15, ancho / 22)}px Fraunces, Georgia, serif`;
  x.fillText("con el dedo", ancho / 2, alto / 2 + 22);

  // Rascar: cada trazo borra la capa
  x.globalCompositeOperation = "destination-out";
  x.strokeStyle = x.fillStyle = "#000"; // opaco: cada pasada borra del todo
  x.lineCap = "round"; x.lineJoin = "round"; x.lineWidth = 44;
  let rascando = false, ultimo = null, trazos = 0, terminado = false;
  const punto = (e) => { const r = lienzo.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const rascar = (p) => {
    x.beginPath();
    if (ultimo) { x.moveTo(ultimo.x, ultimo.y); x.lineTo(p.x, p.y); x.stroke(); }
    else { x.arc(p.x, p.y, 22, 0, Math.PI * 2); x.fill(); }
    ultimo = p;
    if (++trazos % 8 === 0 && porcentajeRascado() > .5) descubrir();
  };
  const porcentajeRascado = () => {
    const datos = x.getImageData(0, 0, lienzo.width, lienzo.height).data;
    let vacios = 0, total = 0;
    for (let i = 3; i < datos.length; i += 4 * 16) { total++; if (datos[i] === 0) vacios++; }
    return vacios / total;
  };
  const descubrir = () => {
    if (terminado) return; terminado = true;
    if (!ENSAYO) localStorage.setItem(claveRascado(n), "1");
    getSelection()?.removeAllRanges();
    lienzo.classList.add("fuera");
    vale.classList.add("descubierto");
    vale.parentElement.querySelector(".vale-sin-rascar")?.remove();
    confeti(vale);
    setTimeout(() => lienzo.remove(), 800);
  };
  lienzo.addEventListener("pointerdown", (e) => { e.preventDefault(); rascando = true; ultimo = null; lienzo.setPointerCapture(e.pointerId); rascar(punto(e)); });
  lienzo.addEventListener("pointermove", (e) => { if (rascando) rascar(punto(e)); });
  const parar = () => { rascando = false; ultimo = null; };
  lienzo.addEventListener("pointerup", parar);
  lienzo.addEventListener("pointercancel", parar);
  vale.parentElement.querySelector(".vale-sin-rascar")?.addEventListener("click", descubrir);
}

function confeti(desde) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const r = desde.getBoundingClientRect();
  const colores = ["#b3141f", "#d8323b", "#1f6b3f", "#2f8a52", "#d8a93b", "#f6dc8c"];
  const capa = document.createElement("div");
  capa.className = "confeti";
  for (let i = 0; i < 70; i++) {
    const p = document.createElement("i");
    const ang = Math.random() * Math.PI * 2, dist = 90 + Math.random() * 180;
    p.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;background:${colores[i % colores.length]};` +
      `--dx:${Math.cos(ang) * dist}px;--dy:${Math.sin(ang) * dist - 80}px;--giro:${Math.random() * 720 - 360}deg;animation-delay:${Math.random() * 120}ms`;
    capa.appendChild(p);
  }
  $("#carta").appendChild(capa);
  setTimeout(() => capa.remove(), 2200);
}

/* ---------------- Guirnalda de luces ---------------- */
function pintarGuirnaldas() {
  for (const svg of document.querySelectorAll("[data-guirnalda]")) {
    const ancho = Math.max(320, innerWidth), paso = 46, colores = ["b-rojo", "b-verde", "b-oro"];
    let cable = `M0 6`, bombillas = "";
    for (let x = 0, i = 0; x <= ancho + paso; x += paso, i++) {
      cable += ` Q${x + paso / 2} 30 ${x + paso} 6`;
      const bx = x + paso / 2, by = 18;
      bombillas += `<rect class="casquillo" x="${bx - 3}" y="${by - 2}" width="6" height="6" rx="1"/>
        <ellipse class="bombilla ${colores[i % 3]}" style="animation-delay:${-(i * 0.37) % 2.8}s" cx="${bx}" cy="${by + 12}" rx="6" ry="9"/>`;
    }
    svg.setAttribute("viewBox", `0 0 ${ancho} 56`);
    svg.setAttribute("preserveAspectRatio", "xMidYMin slice");
    svg.innerHTML = `<path class="cable" d="${cable}"/>${bombillas}`;
  }
}
pintarGuirnaldas();
addEventListener("resize", pintarGuirnaldas);
$("#cerrar").addEventListener("click", () => $("#carta").close());
$("#carta").addEventListener("close", () => { soltarPelicula(); $("#carta-cuerpo").innerHTML = ""; mostrarCalendario(); });
$("#carta").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

/* ---------------- Nieve ---------------- */
(function nieve() {
  const c = $("#nieve"), x = c.getContext("2d");
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let copos = [], w, h;
  const tam = () => {
    w = c.width = innerWidth * devicePixelRatio; h = c.height = innerHeight * devicePixelRatio;
    copos = Array.from({ length: Math.min(90, Math.round(innerWidth / 12)) }, () => ({
      x: Math.random() * w, y: Math.random() * h, r: (Math.random() * 2 + .8) * devicePixelRatio,
      v: (Math.random() * .5 + .3) * devicePixelRatio, o: Math.random() * Math.PI * 2 }));
  };
  tam(); addEventListener("resize", tam);
  (function paso() {
    x.clearRect(0, 0, w, h); x.fillStyle = "rgba(255,248,235,.75)";
    for (const p of copos) {
      p.y += p.v; p.o += .01; p.x += Math.sin(p.o) * .4;
      if (p.y > h) { p.y = -5; p.x = Math.random() * w; }
      x.beginPath(); x.arc(p.x, p.y, p.r, 0, Math.PI * 2); x.fill();
    }
    requestAnimationFrame(paso);
  })();
})();

arrancar().catch((e) => { console.error(e); document.body.insertAdjacentHTML("beforeend", "<p style='position:relative;z-index:2;text-align:center'>Algo no ha cargado. Recarga la página ♡</p>"); });
