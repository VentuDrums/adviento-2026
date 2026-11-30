# Reduce una foto para la web y la imprime en base64 (JPEG). Uso: python -I reducir.py ruta
import sys, io, base64
from PIL import Image, ImageOps

img = ImageOps.exif_transpose(Image.open(sys.argv[1])).convert("RGB")
img.thumbnail((1400, 1400))
buf = io.BytesIO()
img.save(buf, "JPEG", quality=82, optimize=True, progressive=True)
sys.stdout.write(base64.b64encode(buf.getvalue()).decode())
