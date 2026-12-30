"""Impacchetta la grafica della Fornace: python3 art/forge_pack.py  ->  src/forge/assets/ e src/forge/art.ts"""
import os

import numpy as np
from PIL import Image

from polar_pack import HERE, build


def recolor(im):
    """Livrea della Fornace: il blu diventa rame acceso, l'arancione acciaio chiaro."""
    a = np.asarray(im.convert("RGBA")).astype(np.float32) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    lum = 0.3 * r + 0.59 * g + 0.11 * b
    blue = np.clip((b - r) * 4.0 - 0.25, 0, 1)[..., None]
    orange = np.clip((r - b) * 3.0 - 0.7, 0, 1)[..., None]
    copper = np.clip(np.stack([lum * 2.6 + 0.08, lum * 1.42 + 0.03, lum * 0.62 + 0.01], -1), 0, 0.97)
    steel = np.clip(np.stack([lum * 1.25, lum * 1.25, lum * 1.3], -1), 0, 0.95)
    c = a[..., :3] * (1 - blue) + copper * blue
    c = c * (1 - orange) + steel * orange
    return Image.fromarray((np.dstack([c, a[..., 3]]) * 255).astype(np.uint8), "RGBA")


if __name__ == "__main__":
    build("forge_pack.py", "player_ember", recolor, "slag", 170,
          os.path.join(HERE, "out_forge"), os.path.join(HERE, "..", "src", "forge", "assets"), {"slag3": "slag0", "slag4": "slag1"})
