# Reduce una foto para la web y la imprime como data URL.
# Fotos normales -> JPEG. GIF animados -> WebP animado (mucho mas ligero, sigue en bucle).
# Uso: python -I reducir.py ruta
import sys, io, base64
from PIL import Image, ImageOps, ImageSequence

img = Image.open(sys.argv[1])
buf = io.BytesIO()
if getattr(img, "is_animated", False):
    fotogramas, tiempos = [], []
    for f in ImageSequence.Iterator(img):
        f = f.convert("RGB")
        f.thumbnail((900, 900))
        fotogramas.append(f)
        tiempos.append(f.info.get("duration") or img.info.get("duration") or 80)
    fotogramas[0].save(buf, "WEBP", save_all=True, append_images=fotogramas[1:],
                       duration=tiempos, loop=0, quality=78, method=6)
    tipo = "image/webp"
else:
    img = ImageOps.exif_transpose(img).convert("RGB")
    img.thumbnail((1400, 1400))
    img.save(buf, "JPEG", quality=82, optimize=True, progressive=True)
    tipo = "image/jpeg"
sys.stdout.write(f"data:{tipo};base64," + base64.b64encode(buf.getvalue()).decode())
