# Calendario de Adviento para Sandra (2026)

Web estática en GitHub Pages. Carlos manda el contenido de cada día y Claude lo añade.

- `contenido/` es PRIVADO (en .gitignore, nunca se sube): `clave.txt` (palabra secreta), `dias.json`, `fotos/`.
- Para añadir/editar un día: copiar fotos a `contenido/fotos/`, añadir la entrada en `contenido/dias.json`
  (claves "1".."25": titulo, mensaje, recuerdo, cancion, cancion_texto, fotos[], firma), luego
  `node herramientas/publicar.mjs` (cifra todo en `datos/`), commit y push a main.
- Cambiar la palabra secreta: editar `contenido/clave.txt` y volver a ejecutar publicar (recifra todo).
  Al cambiarla, Sandra tendrá que escribirla de nuevo.
- Las casillas se abren según la fecha en hora de España. Probar en local con `?hoy=2026-12-05` (solo funciona en localhost).
- Si la casilla del día no tiene contenido, sale un mensaje de espera.
