"""Impacchetta la grafica della Cittadella: python3 art/sky_pack.py  ->  src/sky/assets/ e src/sky/art.ts"""
import os

import numpy as np
from PIL import Image

from polar_pack import HERE, build


def recolor(im):
    """Livrea della Cittadella: il blu diventa bianco perla, l'arancione azzurro elettrico."""
    a = np.asarray(im.convert("RGBA")).astype(np.float32) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    lum = 0.3 * r + 0.59 * g + 0.11 * b
    blue = np.clip((b - r) * 4.0 - 0.25, 0, 1)[..., None]
    orange = np.clip((r - b) * 3.0 - 0.7, 0, 1)[..., None]
    pearl = np.clip(np.stack([lum * 1.95 + 0.10, lum * 2.0 + 0.12, lum * 2.0 + 0.16], -1), 0, 0.97)
    azure = np.clip(np.stack([lum * 0.25, lum * 1.15, lum * 2.1], -1), 0, 1)
    c = a[..., :3] * (1 - blue) + pearl * blue
    c = c * (1 - orange) + azure * orange
    return Image.fromarray((np.dstack([c, a[..., 3]]) * 255).astype(np.uint8), "RGBA")


if __name__ == "__main__":
    build("sky_pack.py", "player_pearl", recolor, "isle", 170,
          os.path.join(HERE, "out_sky"), os.path.join(HERE, "..", "src", "sky", "assets"), {"isle3": "isle0", "isle4": "isle1"})
