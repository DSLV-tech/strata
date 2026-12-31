"""Fondali ridipinti con Gemini: monta concept/<serie><N>_gemini.png nelle tessere del gioco.

Uso (pillow numpy scipy), con in <originali> le tessere uscite dal rendering di quel livello:
  python3 art/gemini_land.py <originali> isola     Livello I       assets/land0-3.webp
  python3 art/gemini_land.py <originali> canyon    Canyon          assets/land4-7.webp
  python3 art/gemini_land.py <originali> costa     Polar Front     src/polar/assets/coast0-3.webp
  python3 art/gemini_land.py <originali> basalto   Forge           src/forge/assets/coast0-3.webp
  python3 art/gemini_land.py <originali> cantiere  Sky Citadel     src/sky/assets/coast0-3.webp
I disegni sono la tessera originale su mare (o sabbia) piatto, con 54 px specchiati per lato (972x1728, formato 9:16).
La trasparenza resta quella originale: le coste coincidono con le maschere del gioco e le collisioni non cambiano.
"""
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
PAD, W, H = 54, 864, 1728
SEAM = 40  # pixel di raccordo tra due tessere del canyon
# tessere, cartella, nome, pixel di bordo originale, sfumatura. Sulle spiagge del Livello I Gemini sposta un po' la costa,
# nel canyon il bordo e' sabbia su sabbia, il ghiaccio e' ricalcato quasi al pixel
SETS = {
    "isola": (range(4), "assets", "land", 24, 16),
    "canyon": (range(4, 8), "assets", "land", 1, 6),
    "costa": (range(4), "src/polar/assets", "coast", 5, 8),
    "basalto": (range(4), "src/forge/assets", "coast", 7, 8),
    "cantiere": (range(4), "src/sky/assets", "coast", 5, 6),
}
ICE = (0.68, 0.77, 0.87)  # il ghiaccio dipinto e' quasi bianco: sopra non si vedrebbero ne' i colpi ne' il caccia
kind = sys.argv[2]
tiles, folder, stem, edge, soft = SETS[kind]
made = {}

for n in tiles:
    old = np.asarray(Image.open(os.path.join(sys.argv[1], f"{stem}{n}.webp")).convert("RGBA")).astype(np.float32)
    new = Image.open(os.path.join(HERE, "meshy", "concept", f"{kind}{n}_gemini.png")).convert("RGB")
    new = np.asarray(new.resize((W + 2 * PAD, H), Image.LANCZOS)).astype(np.float32)[:, PAD:-PAD]
    if kind == "costa":
        new *= ICE
    a = old[..., 3:] / 255
    inner = ndimage.distance_transform_edt(np.pad(a[..., 0] > 0.97, ((0, 0), (99, 99)), "edge"))[:, 99:-99, None]
    k = np.clip((inner - edge) / soft, 0, 1)
    k = k * k * (3 - 2 * k)
    if kind == "canyon":  # anche i sassi della sfumatura prendono la tinta del nuovo dipinto
        near = (inner[..., 0] > 2) & (inner[..., 0] < 40)
        old[..., :3] *= new[near].mean(0) / old[near][:, :3].mean(0)
    rgb = old[..., :3] * (1 - k) + new * k
    made[n] = np.dstack([rgb, old[..., 3]])

if kind == "canyon":  # qui le tessere si toccano: vicino alla giuntura convergono tutte sulla stessa riga
    seam = np.mean([t[y] for t in made.values() for y in (0, -1)], 0)
    fade = (1 - np.arange(SEAM) / SEAM)[:, None, None] ** 2
    for t in made.values():
        t[:SEAM] += (seam - t[0]) * fade
        t[-SEAM:] += (seam - t[-1]) * fade[::-1]

for n, t in made.items():
    out = Image.fromarray(t.clip(0, 255).astype(np.uint8), "RGBA")
    out.save(os.path.join(HERE, "..", folder, f"{stem}{n}.webp"), "WEBP", quality=86, method=4)
    print("ok", n, flush=True)
