"""Ghiacciai e iceberg del Livello III: campi d'altezza illuminati in numpy.

Uso: python3 art/polar_terrain.py   (richiede numpy, scipy, pillow)
Produce 4 tessere 864x1728 (400x800 unita' di gioco) con la maschera di collisione, e 5 iceberg.
"""
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")
W, H = 864, 1728
SUN = np.array([-0.55, -0.62, 0.62])  # la stessa direzione degli shader di gioco
SUN = SUN / np.linalg.norm(SUN)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(rng, shape, cell, ax=1.0, ay=1.0):
    """Rumore morbido a valori: griglia casuale interpolata con spline cubica."""
    h, w = shape
    gy, gx = int(h / (cell * ay)) + 5, int(w / (cell * ax)) + 5
    g = rng.random((gy, gx))
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    return ndimage.map_coordinates(g, [y / (cell * ay) + 1.5, x / (cell * ax) + 1.5], order=3, mode="reflect") * 2 - 1


def fbm(rng, shape, cell, octaves=5, gain=0.5, ridge=False, **k):
    out, amp, tot = np.zeros(shape), 1.0, 0.0
    for _ in range(octaves):
        n = noise(rng, shape, cell, **k)
        out += amp * (1 - 2 * np.abs(n) if ridge else n)
        tot += amp
        amp *= gain
        cell /= 2
    return out / tot


def shade(h, scale=1.0):
    """Luce diretta con ombre portate, piu' occlusione stimata dalla differenza con l'intorno."""
    gy, gx = np.gradient(h)
    n = np.dstack([-gx * scale, -gy * scale, np.ones_like(h)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    dif = np.clip(n @ SUN, 0, 1)
    step = SUN[:2] / np.linalg.norm(SUN[:2])
    rise = SUN[2] / np.linalg.norm(SUN[:2])
    lit = np.ones_like(h)
    for i in range(1, 60):
        d = i * 2.4
        s = ndimage.shift(h, (-step[1] * d, -step[0] * d), order=1, mode="nearest")
        lit = np.minimum(lit, np.clip(1 - (s - h - d * rise) / 7.0, 0, 1))
    ao = np.clip(1 - (ndimage.gaussian_filter(h, 16) - h) / 60, 0.45, 1.12)
    return dif, lit, ao


def cells(rng, shape, size):
    """Celle di Voronoi: valore casuale per cella e distanza dal bordo. Da' ai fronti il taglio netto del ghiaccio."""
    h, w = shape
    gy, gx = int(h / size) + 3, int(w / size) + 3
    pts = np.stack(np.meshgrid(np.arange(gy), np.arange(gx), indexing="ij"), -1).reshape(-1, 2) - 1.0
    pts = (pts + rng.random(pts.shape)) * size
    y, x = np.mgrid[0:h, 0:w]
    d, i = cKDTree(pts).query(np.stack([y, x], -1).reshape(-1, 2), k=2)
    return rng.random(len(pts))[i[:, 0]].reshape(shape) * 2 - 1, (d[:, 1] - d[:, 0]).reshape(shape)


def ice(rng, land, plateau, rock=True):
    """Colora il ghiacciaio: terrazze innevate, pareti turchesi, crepacci blu, creste di roccia."""
    shape = land.shape
    drift = fbm(rng, shape, 230, 4)
    fine = fbm(rng, shape, 30, 4, 0.6)
    tier = land + 34 * drift + 10 * fine
    step = smooth(0, 15, land) * 0.55 + smooth(66, 84, tier) * 0.45 + smooth(150, 172, tier) * 0.4
    # seracchi: il primo gradino si rompe in blocchi
    val, edge = cells(rng, shape, 46)
    front = smooth(2, 16, land) * smooth(96, 26, land + 60 * drift) * smooth(-0.22, 0.25, fbm(rng, shape, 130, 3))
    crack = smooth(4.0, 0.5, edge) * front * 0.8
    # crepacci sottili, paralleli al fronte
    crev = smooth(0.018, 0.003, np.abs(fbm(rng, shape, 120, 3, 0.5, ax=0.8, ay=1.5))) * smooth(0.2, 0.5, fbm(rng, shape, 110, 2)) * smooth(40, 80, land)
    h = step * plateau * (1 + 0.15 * drift) + smooth(0, 10, land) * (fine * 3.2 + val * 9 * front) - crack * 9 - crev * 11
    # nunatak: roccia scura che buca la calotta
    peak = np.zeros(shape)
    if rock:
        ridge = fbm(rng, shape, 175, 6, 0.55, ridge=True, ax=0.7, ay=1.25)
        peak = smooth(0.20, 0.62, ridge) * smooth(92, 190, tier)
        h += peak * (34 + 62 * ridge)
    dif, lit, ao = shade(h, 0.72)
    gy, gx = np.gradient(ndimage.gaussian_filter(h, 1.0))
    slope = np.hypot(gx, gy)
    steep = smooth(0.7, 2.2, slope) * (1 - peak)
    snow = np.array([0.50, 0.605, 0.70])
    blue = np.array([0.105, 0.40, 0.53]) * (1 + 0.35 * fine[..., None])
    deep = np.array([0.03, 0.20, 0.32])
    stone = np.array([0.150, 0.158, 0.185]) * (1 + 0.5 * fine[..., None])
    mix = lambda p, q, t: p * (1 - t[..., None]) + q * t[..., None]
    c = snow * (1 + 0.09 * drift[..., None])
    c = mix(c, blue, steep * 0.85)
    c = mix(c, stone, smooth(0.18, 0.45, peak) * smooth(0.45, 1.2, slope))
    c = mix(c, deep, np.clip(crack * 0.75 + crev * 0.9, 0, 0.9))
    light = (0.34 + 0.12 * ao)[..., None] * np.array([0.62, 0.84, 1.10]) + (0.95 * dif * lit)[..., None] * np.array([1.08, 0.98, 0.90])
    return c * light * np.clip(ao, 0.55, 1.1)[..., None], h


def compose(rgb, land, reach):
    """Ghiaccio opaco, zoccolo sommerso turchese e bordo di schiuma verso l'acqua."""
    a = smooth(-1.2, 1.2, land)
    under = np.exp(-np.clip(-land, 0, None) / reach) * smooth(-reach * 3.2, 0, land) * 0.66
    foam = np.exp(-((land + 5) / 3.4) ** 2) * 0.55
    base = np.array([0.055, 0.36, 0.44]) * (1 - foam[..., None]) + np.array([0.62, 0.78, 0.84]) * foam[..., None]
    ua = np.clip(under + foam * 0.7, 0, 0.9) * (1 - a)
    out = a + ua
    c = (rgb * a[..., None] + base * ua[..., None]) / np.maximum(out, 1e-4)[..., None]
    return np.dstack([c.clip(0, 1), out])


def save(px, name, size=None, out=OUT):
    im = Image.fromarray((px.clip(0, 1) * 255).astype(np.uint8), "RGBA")
    if size:
        im = im.resize(size, Image.LANCZOS)
    im.save(os.path.join(out, name + ".png"))


def coast(seed, left, right, skin=ice, shore=compose):
    """Tessera autonoma: le due sponde si assottigliano agli estremi, come nell'Arcipelago.

    left/right: (y 0..1, sporgenza in unita' di gioco) dei promontori.
    """
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    k = W / 400
    ys = np.arange(H) / H

    def bank(caps):
        p = np.full(H, -95.0)
        for cy, reach, half in caps:
            t = np.clip(np.abs(ys - cy) / half, 0, 1)
            p = np.maximum(p, (reach + 95) * (1 - t ** 2.6) - 95)
        return ndimage.gaussian_filter1d(p, 16) * k

    warp = fbm(rng, (H, W), 300, 4, 0.55) * 90
    l = np.take(bank(left), np.clip(y + warp, 0, H - 1).astype(int)) - x
    r = np.take(bank(right), np.clip(y - warp, 0, H - 1).astype(int)) - (W - 1 - x)
    big, _ = cells(rng, (H, W), 96)
    small, _ = cells(rng, (H, W), 38)
    land = np.maximum(l, r) + fbm(rng, (H, W), 200, 5, 0.6) * 74 + big * 17 + small * 7
    # lastroni staccati lungo il fronte del ghiacciaio
    land = np.maximum(land, np.minimum(big * 40 - 22 + small * 6, land + 52))
    fade = smooth(0, 90, np.minimum(y, H - 1 - y))
    land = land - (1 - fade) * 260
    # distanza dalla riva in px, positiva sulla terra
    m = land > 0
    sd = ndimage.distance_transform_edt(m) - ndimage.distance_transform_edt(~m)
    rgb, _ = skin(rng, sd, 64)
    return shore(rgb, sd, 26), sd


def mask(sd):
    c = W / 40
    rows = []
    for j in range(80):
        row = ""
        for i in range(40):
            cell = sd[int(j * c):int((j + 1) * c), int(i * c):int((i + 1) * c)]
            row += "1" if (cell > 0).mean() > 0.55 else "0"
        rows.append(row)
    return rows


def berg(seed, skin=ice, shore=compose):
    rng = np.random.default_rng(seed)
    n = 460
    y, x = np.mgrid[0:n, 0:n].astype(np.float32) - n / 2
    a = np.arctan2(y, x)
    sides = rng.integers(6, 9)
    ang = np.sort(rng.uniform(0, 2 * np.pi, sides))
    r = np.full((n, n), 1e9)
    for t in ang:
        r = np.minimum(r, rng.uniform(118, 168) - (x * np.cos(t) + y * np.sin(t)))
    big, _ = cells(rng, (n, n), 60)
    land = np.minimum(r, 186 - np.hypot(x, y)) + fbm(rng, (n, n), 110, 4) * 26 + big * 9
    land = np.minimum(land, 214 - np.maximum(np.abs(x), np.abs(y)))
    m = land > 0
    sd = ndimage.distance_transform_edt(m) - ndimage.distance_transform_edt(~m)
    rgb, _ = skin(rng, sd * 1.5, 66 + 26 * np.cos(a - ang[0]), False)
    return shore(rgb, sd, 15)


COASTS = [
    (11, [(0.30, 92, 0.24), (0.78, 58, 0.17)], [(0.16, 50, 0.13), (0.60, 98, 0.24)]),
    (12, [(0.18, 66, 0.15), (0.62, 104, 0.25)], [(0.34, 88, 0.24), (0.84, 62, 0.13)]),
    (13, [(0.24, 118, 0.22), (0.70, 84, 0.27)], [(0.28, 74, 0.25), (0.72, 126, 0.24)]),
    (14, [(0.32, 80, 0.28), (0.76, 124, 0.20)], [(0.26, 128, 0.22), (0.72, 78, 0.25)]),
]


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    pick = {int(v) for v in sys.argv[1:]} or set(range(5))
    for i, c in enumerate(COASTS):
        if i not in pick:
            continue
        px, sd = coast(*c)
        save(px, "coast%d" % i)
        with open(os.path.join(OUT, "mask%d.json" % i), "w") as f:
            json.dump(mask(sd), f)
        print("ok coast", i, "varco minimo", min(row.count("0") for row in mask(sd)) * 10)
    if 4 in pick:
        for i in range(5):
            save(berg(40 + i), "berg%d" % i, (230, 230))
        print("ok berg")
