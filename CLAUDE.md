# Calendario de Adviento para Sandra (2026)

Web estática en GitHub Pages. Carlos manda el contenido de cada día y Claude lo añade.

- `contenido/` es PRIVADO (en .gitignore, nunca se sube): `clave.txt` (palabra secreta), `dias.json`, `fotos/`.
- Para añadir/editar un día: copiar fotos a `contenido/fotos/`, añadir la entrada en `contenido/dias.json`
  (claves "1".."25": titulo, mensaje, recuerdo, recuerdo_foto (foto opcional dentro del recuerdo, o lista de varias), cancion, cancion_texto, fotos[], firma), luego
  `node herramientas/publicar.mjs` (cifra todo en `datos/`), commit y push a main.
- Palabras secretas: una por línea en `contenido/clave.txt` (ahora dos, ambas válidas). Envuelven una llave interna (`contenido/llave-maestra.txt`, no perderla: sin ella hay que recifrar todo). Tras cambiarlas, ejecutar publicar.
- Vídeo: campos `video` (mp4 mudo dentro de contenido/), `video_cancion` (enlace de YouTube con ?t=) y `video_texto`. Va en datos/video-NN.bin y se sincroniza con el reproductor de YouTube. El del 25 se genera con contenido/video25/generar.py (HyperFrames) y se reduce a contenido/video-25.mp4.
- Vale "rasca y gana": campo `vale: { por, letra }`; se rasca con el dedo, sale confeti y se recuerda como descubierto. Debajo sale un resguardo "Canjear vale" (dos toques): se corta y queda un sello CANJEADO con la fecha (localStorage adviento-canjeado-N, solo en ese móvil).
- Si un día no tiene fotos, la canción va arriba como protagonista. Con YouTube y un minuto de inicio (`cancion_inicio`: "0:45", o `?t=45` en el enlace) suena sola al abrir desde ese punto; Spotify no permite elegir el inicio.
- Las casillas se abren según la fecha en hora de España. Probar en local con `?hoy=2026-12-05`, o en la web con `?ensayo=2026-12-05` (modo ensayo: pide siempre la clave y no recuerda casillas abiertas).
- Si la casilla del día no tiene contenido, sale un mensaje de espera.
