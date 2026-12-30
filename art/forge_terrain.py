"""Pareti di basalto e scogli di scorie del Livello IV (Fornace), con gli stessi campi d'altezza del Fronte Polare.

Uso: python3 art/forge_terrain.py   (richiede numpy, scipy, pillow)
Produce 4 tessere 864x1728 con la maschera di collisione, e 3 scogli.
"""
import json
import os
import sys

import numpy as np

from polar_terrain import berg, cells, coast, fbm, mask, save, shade, smooth
from scipy import ndimage

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out_forge")


def basalt(rng, land, plateau, rock=True):
    """Terrazze di colonne basaltiche, cenere sui ripiani, vene di lava nelle fratture."""
    shape = land.shape
    drift = fbm(rng, shape, 230, 4)
    fine = fbm(rng, shape, 26, 4, 0.6)
    tier = land + 40 * drift + 12 * fine
    step = smooth(0, 13, land) * 0.5 + smooth(52, 68, tier) * 0.5 + smooth(120, 140, tier) * 0.45 + smooth(190, 210, tier) * 0.4
    col, edge = cells(rng, shape, 21)  # colonne
    slab, wide = cells(rng, shape, 92)  # placche
    h = step * plateau * (1 + 0.2 * drift) + smooth(0, 10, land) * (fine * 4 + col * 6.5 + slab * 6) - smooth(2.2, 0.3, edge) * 4
    vein = smooth(0.10, 0.45, fbm(rng, shape, 150, 3)) * smooth(26, 60, land) if rock else np.zeros(shape)
    crack = smooth(5.5, 0.8, wide) * vein
    h -= crack * 12
    dif, lit, ao = shade(h, 0.8)
    gy, gx = np.gradient(ndimage.gaussian_filter(h, 1.0))
    flat = 1 - smooth(0.5, 1.7, np.hypot(gx, gy))
    stone = np.array([0.215, 0.180, 0.172]) * (1 + 0.45 * fine + 0.30 * col)[..., None]
    ashen = np.array([0.330, 0.290, 0.275]) * (1 + 0.12 * drift)[..., None]
    k = (flat * smooth(-0.15, 0.45, drift + 0.4 * fine) * smooth(14, 40, land))[..., None]
    c = stone * (1 - k) + ashen * k
    light = (0.30 + 0.12 * ao)[..., None] * np.array([1.0, 0.80, 0.74]) + (1.05 * dif * lit)[..., None] * np.array([1.16, 0.94, 0.80])
    c = c * light * np.clip(ao, 0.5, 1.1)[..., None]
    # la lava in basso illumina il piede delle pareti
    c += np.array([0.42, 0.095, 0.012]) * (np.exp(-np.clip(land, 0, None) / 15) * (0.55 + 0.45 * fine))[..., None]
    hot = smooth(0.35, 1.0, crack)[..., None]
    c = c * (1 - hot) + np.array([0.86, 0.27, 0.035]) * hot
    c += np.array([0.26, 0.05, 0.004]) * (smooth(20, 4, wide) * vein * 0.75)[..., None]
    return c, h


def scorch(rgb, land, reach):
    """Bordo opaco, crosta scura sommersa e orlo incandescente dove la roccia tocca la lava."""
    a = smooth(-1.2, 1.2, land)
    glow = np.exp(-(((land + 3) / 3.6) ** 2))
    under = np.exp(-np.clip(-land, 0, None) / reach) * smooth(-reach * 2.6, 0, land) * 0.72
    base = np.array([0.075, 0.032, 0.026]) * (1 - glow[..., None]) + np.array([0.90, 0.30, 0.05]) * glow[..., None]
    ua = np.clip(under + glow * 0.5, 0, 0.9) * (1 - a)
    out = a + ua
    c = (rgb * a[..., None] + base * ua[..., None]) / np.maximum(out, 1e-4)[..., None]
    return np.dstack([c.clip(0, 1), out])


COASTS = [
    (31, [(0.28, 56, 0.24), (0.76, 40, 0.17)], [(0.18, 34, 0.13), (0.60, 58, 0.24)]),
    (32, [(0.18, 42, 0.15), (0.64, 60, 0.25)], [(0.34, 54, 0.24), (0.84, 40, 0.13)]),
    (33, [(0.24, 112, 0.22), (0.70, 82, 0.27)], [(0.28, 78, 0.25), (0.74, 116, 0.24)]),
    (34, [(0.32, 80, 0.28), (0.76, 116, 0.20)], [(0.26, 118, 0.22), (0.72, 80, 0.25)]),
]


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    pick = {int(v) for v in sys.argv[1:]} or set(range(5))
    for i, c in enumerate(COASTS):
        if i not in pick:
            continue
        px, sd = coast(*c, basalt, scorch)
        save(px, "coast%d" % i, out=OUT)
        m = mask(sd)
        with open(os.path.join(OUT, "mask%d.json" % i), "w") as f:
            json.dump(m, f)
        print("ok coast", i, "varco minimo", min(row.count("0") for row in m) * 10)
    if 4 in pick:
        for i in range(3):
            save(berg(60 + i, basalt, scorch), "slag%d" % i, (230, 230), OUT)
        print("ok slag")
