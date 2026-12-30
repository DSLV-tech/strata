"""Grafica del Livello V (Cittadella del Cielo): sprite e quattro tessere di piattaforme, con gli attrezzi del Fronte Polare.

Uso: BLENDER_USER_RESOURCES=/cartella/temporanea Blender --background --factory-startup --python art/sky_sprites.py -- [nome ...]   (servono pillow e scipy)
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402

from forge_sprites import hauler  # noqa: E402
from polar_sprites import ball, both, box, cyl, mat, prism, render, ring, text  # noqa: E402

OUT = os.path.join(HERE, "out_sky")
W, H = 864, 1728
U = W / 400 / 100  # unita' Blender per unita' di gioco

NIGHT = (0.030, 0.045, 0.085)
SLATE = (0.095, 0.130, 0.195)
STEEL = (0.225, 0.275, 0.350)
PEARL = (0.520, 0.570, 0.640)
GOLD = (0.80, 0.46, 0.10)
CYAN = (0.05, 0.62, 1.0)
ICE = (0.65, 0.92, 1.0)
AMBER = (1.0, 0.42, 0.05)
PURPLE = (0.70, 0.22, 1.0)


def mirrored(half):
    return half + [(-x, y) for x, y in half[-2:0:-1]]


def ngon(x, y, r, n, turn=0.0):
    return [(x + r * math.cos(turn + i / n * math.tau), y + r * math.sin(turn + i / n * math.tau)) for i in range(n)]


def arc(r0, r1, a0, a1, z0, z1, m, bevel=0.03, n=14):
    p = [(r1 * math.cos(a0 + (a1 - a0) * i / n), r1 * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]
    q = [(r0 * math.cos(a0 + (a1 - a0) * i / n), r0 * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n, -1, -1)]
    # a spicchi: il poligono intero e' concavo e lo smusso lo rovinerebbe
    for i in range(n):
        prism([p[i], p[i + 1], q[n - i - 1], q[n - i]], z0, z1, m, 0)


def crown_ring():
    """Anello del boss: due corone di piastre, otto punte dorate, raggi sottili verso il mozzo."""
    dark, deck, pearl = mat(NIGHT, panels=0.2), mat(SLATE, panels=0.27), mat(PEARL, metal=0.1, panels=0.3)
    gold = mat(GOLD, rough=0.28, metal=0.85)
    for i in range(16):
        a = i / 16 * math.tau
        arc(1.62, 2.34, a + 0.012, a + math.tau / 16 - 0.012, 0, 0.42, deck if i % 2 else dark, n=5)
        arc(2.12, 2.30, a + 0.03, a + math.tau / 16 - 0.03, 0.40, 0.58, pearl, n=5)
    ring(0, 0, 1.68, 0.075, 0.44, mat(PEARL, rough=0.3))
    ring(0, 0, 1.97, 0.035, 0.44, mat(CYAN, 1.5))
    for i in range(8):
        a = (i + 0.5) / 8 * math.tau
        c, s = math.cos(a), math.sin(a)
        pts = [(2.20, -0.20), (2.42, -0.13), (2.76, 0), (2.42, 0.13), (2.20, 0.20)]
        prism([(x * c - y * s, x * s + y * c) for x, y in pts], 0.1, 0.66, gold, 0.03, 0.12)
        ball(2.36 * c, 2.36 * s, 0.68, 0.06, mat(ICE, 1.4))
    for i in range(4):
        a = i / 4 * math.tau + math.pi / 4
        box(1.22 * math.cos(a), 1.22 * math.sin(a), 0.98, 0.20, 0.05, 0.30, dark, 0.03, a)
        box(1.22 * math.cos(a), 1.22 * math.sin(a), 0.94, 0.05, 0.28, 0.34, mat(CYAN, 1.4), 0, a)
    # alloggiamenti dei quattro generatori
    for i in range(4):
        a = i / 4 * math.tau
        cyl(1.92 * math.cos(a), 1.92 * math.sin(a), 0.60, 0.3, 0.56, dark, 0.04, 8)
        ring(1.92 * math.cos(a), 1.92 * math.sin(a), 0.54, 0.05, 0.57, gold)
    cyl(0, 0, 0.94, 0, 0.40, deck, 0.05, 16)
    ring(0, 0, 0.88, 0.06, 0.42, gold)


def core(open_=True):
    cyl(0, 0, 0.90, 0, 0.2, mat(NIGHT, panels=0.17), 0.04)
    gold = mat(GOLD, rough=0.28, metal=0.85)
    if not open_:
        for i in range(6):
            a = i / 6 * math.tau
            p = [(0.12 * math.cos(a), 0.12 * math.sin(a)), (0.80 * math.cos(a - 0.05), 0.80 * math.sin(a - 0.05)), (0.80 * math.cos(a + 0.9), 0.80 * math.sin(a + 0.9)), (0.12 * math.cos(a + 1.0), 0.12 * math.sin(a + 1.0))]
            prism(p, 0.18, 0.46 + 0.03 * (i % 2), mat(PEARL if i % 2 else STEEL, metal=0.1, panels=0.3), 0.03, 0.03)
        ring(0, 0, 0.20, 0.05, 0.50, gold)
        ball(0, 0, 0.46, 0.13, mat(ICE, 1.4))
        return
    for i in range(12):
        a = i / 12 * math.tau
        box(0.74 * math.cos(a), 0.74 * math.sin(a), 0.26, 0.10, 0.18, 0.50, gold if i % 3 == 0 else mat(PEARL), 0.02, a)
    ring(0, 0, 0.58, 0.05, 0.36, mat(CYAN, 1.5))
    for r, z, c, g in ((0.48, 0.5, (0.04, 0.30, 0.75), 0.6), (0.34, 0.72, (0.20, 0.66, 1.0), 0.9), (0.18, 0.88, (0.85, 0.97, 1.0), 1.4)):
        prism(ngon(0, 0, r, 8, 0.39), 0.2, z, mat(c, g, rough=0.15), 0.03, 0.12)


def generator(color, dead=False):
    prism(ngon(0, 0, 0.56, 8, 0.39), 0, 0.2, mat(NIGHT, panels=0.14), 0.03)
    if dead:
        rng = np.random.default_rng(3)
        for _ in range(16):
            a, r = rng.uniform(0, math.tau), rng.uniform(0, 0.36)
            box(r * math.cos(a), r * math.sin(a), rng.uniform(0.07, 0.24), rng.uniform(0.05, 0.12), 0.18, rng.uniform(0.25, 0.5), mat(NIGHT if rng.random() < 0.5 else STEEL), 0.01, rng.uniform(0, 3))
        return
    for i in range(4):
        a = (i + 0.5) / 4 * math.tau
        box(0.42 * math.cos(a), 0.42 * math.sin(a), 0.24, 0.16, 0.15, 0.44, mat(PEARL), 0.03, a)
    ring(0, 0, 0.32, 0.06, 0.36, mat(STEEL, rough=0.3))
    ball(0, 0, 0.36, 0.25, mat(color, 1.3), 0.8)


def barge():
    """Chiatta cannoniera sospesa su quattro repulsori, naso verso il basso."""
    hull, dark, pearl = mat(STEEL, panels=0.2), mat(NIGHT, panels=0.15), mat(PEARL, metal=0.1, panels=0.22)
    prism(mirrored([(0, -1.18), (0.34, -1.06), (0.56, -0.62), (0.56, 0.80), (0.36, 1.14), (0, 1.14)]), 0, 0.34, hull, 0.08, 0.05)
    prism(mirrored([(0, -0.86), (0.26, -0.72), (0.30, 0.10), (0, 0.24)]), 0.3, 0.52, pearl, 0.05, 0.08)

    def side(s):
        for y in (-0.42, 0.62):
            box(s * 0.62, y, 0.22, 0.16, 0.06, 0.24, dark, 0.03)
            cyl(s * 0.74, y, 0.17, 0, 0.26, dark, 0.03, 20)
            cyl(s * 0.74, y, 0.10, 0.24, 0.28, mat(CYAN, 1.4), 0, 20)
        box(s * 0.16, -1.10, 0.10, 0.52, 0.14, 0.32, dark, 0.02)
        box(s * 0.38, 0.84, 0.10, 0.30, 0.3, 0.40, mat(GOLD, rough=0.3, metal=0.8), 0.02)

    both(side)
    cyl(0, 0.52, 0.27, 0.3, 0.58, dark, 0.04, 12)
    ring(0, 0.52, 0.22, 0.035, 0.6, mat(GOLD, rough=0.3, metal=0.8))
    ball(0, 0.52, 0.56, 0.12, mat(AMBER, 1.4), 0.6)
    box(0, -0.70, 0.26, 0.07, 0.5, 0.56, mat(CYAN, 1.4), 0.01)


def twin():
    """Caccia gemello: ali a freccia inversa, naso verso il basso. La luce della quota la mette il gioco."""
    pearl, dark = mat(PEARL, metal=0.1, panels=0.2), mat(NIGHT, panels=0.14)
    prism(mirrored([(0, -0.92), (0.10, -0.78), (0.17, -0.30), (0.20, 0.44), (0.12, 0.76), (0, 0.80)]), 0.1, 0.40, pearl, 0.06, 0.12)
    prism([(0, -0.62), (0.07, -0.50), (0.08, -0.22), (0, -0.14), (-0.08, -0.22), (-0.07, -0.50)], 0.38, 0.48, mat((0.03, 0.20, 0.42), 0.4, rough=0.12), 0.02, 0.1)

    def side(s):
        prism([(s * 0.14, 0.42), (s * 0.16, -0.02), (s * 0.90, -0.50), (s * 0.94, -0.30), (s * 0.66, 0.24)], 0.12, 0.24, mat(STEEL, panels=0.2), 0.02)
        prism([(s * 0.60, -0.20), (s * 0.90, -0.42), (s * 0.92, -0.32), (s * 0.68, -0.08)], 0.23, 0.27, mat(GOLD, metal=0.6, rough=0.3), 0)
        box(s * 0.24, 0.50, 0.15, 0.48, 0.12, 0.38, dark, 0.04)
        ball(s * 0.24, 0.75, 0.25, 0.075, mat(CYAN, 1.4))
        box(s * 0.90, -0.52, 0.05, 0.30, 0.14, 0.24, dark, 0.01)

    both(side)


def shielder():
    """Scudiere: tre petali che proiettano la cupola attorno a un occhio dorato."""
    dark, pearl = mat(NIGHT, panels=0.16), mat(PEARL, metal=0.1, panels=0.24)
    for i in range(3):
        a = i / 3 * math.tau + math.pi / 2
        c, s = math.cos(a), math.sin(a)
        pts = [(0.24, -0.20), (0.62, -0.42), (0.84, -0.20), (0.84, 0.20), (0.62, 0.42), (0.24, 0.20)]
        prism([(x * c - y * s, x * s + y * c) for x, y in pts], 0.1, 0.34, pearl, 0.04, 0.08)
        box(0.66 * c, 0.66 * s, 0.08, 0.46, 0.32, 0.40, mat(CYAN, 1.5), 0.01, a)
        b = a + math.pi / 3
        box(0.40 * math.cos(b), 0.40 * math.sin(b), 0.44, 0.09, 0.1, 0.26, dark, 0.02, b)
    cyl(0, 0, 0.36, 0.1, 0.50, dark, 0.05, 24)
    ring(0, 0, 0.29, 0.045, 0.52, mat(GOLD, rough=0.28, metal=0.85))
    ball(0, 0, 0.48, 0.18, mat(ICE, 1.3), 0.7)


def tower():
    """Torre a impulsi: base ottagonale, tre bobine, punta luminosa."""
    prism(ngon(0, 0, 0.84, 8, 0.39), 0, 0.22, mat(SLATE, panels=0.2), 0.05)
    for i in range(8):
        a = i / 8 * math.tau
        box(0.66 * math.cos(a), 0.66 * math.sin(a), 0.20, 0.13, 0.2, 0.34, mat(PEARL if i % 2 else GOLD, metal=0.3), 0.02, a)
    for r, z in ((0.50, 0.36), (0.38, 0.54), (0.26, 0.72)):
        cyl(0, 0, r, 0.2, z - 0.05, mat(NIGHT), 0.02, 32)
        ring(0, 0, r, 0.055, z, mat(PEARL, rough=0.25, metal=0.6))
        ring(0, 0, r - 0.055, 0.018, z + 0.03, mat(CYAN, 1.5))
    ball(0, 0, 0.84, 0.16, mat(ICE, 1.4))


def emitter():
    """Testata di un ponte di luce: il raggio parte dal lato sinistro."""
    prism([(-0.34, -0.40), (0.52, -0.62), (0.52, 0.62), (-0.34, 0.40)], 0, 0.34, mat(SLATE, panels=0.17), 0.05, 0.06)
    for s in (-1, 1):
        box(-0.16, s * 0.30, 0.62, 0.15, 0.2, 0.52, mat(PEARL, metal=0.1), 0.04)
    cyl(-0.10, 0, 0.17, 0.2, 0.46, mat(GOLD, rough=0.28, metal=0.85), 0.03, 20)
    ball(-0.10, 0, 0.44, 0.12, mat(ICE, 1.5))


def isle(seed):
    """Relitto di piattaforma alla deriva: fa da scoglio e da base alle torrette."""
    rng = np.random.default_rng(seed)
    n = int(rng.integers(7, 10))
    pts = [(rng.uniform(0.80, 1.0) * math.cos(i / n * math.tau), rng.uniform(0.80, 1.0) * math.sin(i / n * math.tau)) for i in range(n)]
    prism(pts, 0, 0.34, mat(SLATE, panels=0.24), 0.06, 0.05)
    prism([(x * 0.72, y * 0.72) for x, y in pts], 0.3, 0.46, mat(STEEL, panels=0.2), 0.04, 0.05)
    for _ in range(6):
        a, r = rng.uniform(0, math.tau), rng.uniform(0.1, 0.55)
        box(r * math.cos(a), r * math.sin(a), rng.uniform(0.12, 0.34), rng.uniform(0.08, 0.2), 0.4, rng.uniform(0.5, 0.64), mat(NIGHT if rng.random() < 0.5 else PEARL), 0.02, rng.uniform(0, 3))
    for _ in range(4):
        a = rng.uniform(0, math.tau)
        ball(0.80 * math.cos(a), 0.80 * math.sin(a), 0.36, 0.04, mat(CYAN, 1.5))


# ------------------------------------------------------------------ piattaforme

def platform(rng, side, cy, half, reach):
    """Una piattaforma attaccata al bordo dello schermo. Misure in unita' di gioco, `side` = -1 sinistra, 1 destra."""
    r, h = reach * U, half * U
    y0 = (400 - cy) * U
    edge = 200 * U
    at = lambda u, v: (side * (edge - u), y0 + v)  # u = distanza dal bordo dello schermo
    out = -0.5
    cut = min(r, h) * 0.42
    shape = lambda g: [at(out, -h + g), at(r - cut - g, -h + g), at(r - g, -h + cut + g), at(r - g, h - cut - g), at(r - cut - g, h - g), at(out, h - g)]
    slate, steel = mat(SLATE, panels=0.36), mat(STEEL, panels=0.42)
    pearl, dark = mat(PEARL, metal=0.1, panels=0.34), mat(NIGHT, panels=0.25)
    gold = mat(GOLD, rough=0.28, metal=0.85)
    prism(shape(0), 0, 0.5, slate, 0.07, 0)
    prism(shape(0.16), 0.46, 0.62, steel, 0.04, 0)
    prism(shape(0.42), 0.6, 0.70, dark, 0.03, 0)
    # profilo luminoso lungo il bordo verso il vuoto
    x, _ = at(r - 0.08, 0)
    box(x, y0, 0.05, 2 * (h - cut) * 0.92, 0.5, 0.55, mat(CYAN, 1.5), 0)
    for v in (-1, 1):
        x, y = at(r - cut / 2 - 0.02, v * (h - cut / 2 - 0.02))
        ball(x, y, 0.56, 0.075, mat(AMBER if rng.random() < 0.4 else CYAN, 1.5))
    # repulsori sotto il bordo
    n = max(2, int(h / 0.9))
    for i in range(n):
        x, y = at(r + 0.02, (i + 0.5) / n * 2 * (h - cut) - (h - cut))
        box(x, y, 0.26, 0.42, 0.05, 0.44, dark, 0.05)
        x, y = at(r + 0.12, (i + 0.5) / n * 2 * (h - cut) - (h - cut))
        box(x, y, 0.07, 0.26, 0.1, 0.46, mat(CYAN, 1.3), 0.01)
    # edifici in griglia sul ponte
    gy = int(h * 2 / 0.95)
    gx = max(1, int((r - 0.5) / 0.9))
    for j in range(gy):
        for i in range(gx):
            u = 0.35 + (i + 0.5) * (r - 0.75) / gx
            v = -h + (j + 0.5) * 2 * h / gy
            if u > r - cut * 0.9 and abs(v) > h - cut * 1.1 or abs(v) > h - 0.45:
                continue
            x, y = at(u, v)
            k = rng.random()
            if k < 0.17:  # piazzola
                prism(ngon(x, y, 0.40, 12), 0.68, 0.76, steel, 0.02)
                ring(x, y, 0.31, 0.02, 0.77, mat(ICE, 1.0))
                box(x, y, 0.30, 0.07, 0.76, 0.78, mat(PEARL, metal=0), 0, 0.0)
            elif k < 0.32:  # cupola
                cyl(x, y, 0.36, 0.68, 0.84, slate, 0.03, 24)
                ball(x, y, 0.82, 0.28, mat((0.06, 0.24, 0.42), 0.25, rough=0.12), 0.7)
                ring(x, y, 0.30, 0.035, 0.85, gold)
            elif k < 0.62:  # torre
                w, d, z = rng.uniform(0.40, 0.66), rng.uniform(0.40, 0.66), rng.uniform(1.0, 1.7)
                box(x, y, w, d, 0.66, z, pearl if rng.random() < 0.55 else steel, 0.05, 0, 0.12)
                box(x, y, w * 0.45, d * 0.45, z - 0.02, z + 0.14, dark, 0.03)
                box(x, y - d * 0.36, w * 0.6, 0.05, z - 0.02, z + 0.02, mat(CYAN if rng.random() < 0.7 else AMBER, 1.4), 0)
            elif k < 0.82:  # serbatoi
                for s in (-1, 1):
                    cyl(x + s * 0.17, y, 0.15, 0.66, 1.0, pearl, 0.05, 20)
                box(x, y, 0.62, 0.07, 0.8, 0.92, gold, 0.02)
            else:  # condotti
                for s in (-1, 0, 1):
                    box(x, y + s * 0.16, 0.74, 0.08, 0.66, 0.82, dark if s else gold, 0.03)


DOCKS = {
    "coast0": (71, [(-1, 230, 112, 56), (-1, 610, 86, 40), (1, 420, 126, 60)]),
    "coast1": (72, [(1, 190, 92, 42), (-1, 380, 132, 60), (1, 640, 104, 56)]),
    "coast2": (73, [(-1, 200, 128, 112), (1, 290, 110, 78), (1, 590, 138, 116), (-1, 640, 92, 74)]),
    "coast3": (74, [(1, 180, 116, 114), (-1, 330, 120, 82), (-1, 650, 104, 112), (1, 560, 112, 76)]),
}


def tile(name):
    seed, plan = DOCKS[name]
    rng = np.random.default_rng(seed)
    for p in plan:
        platform(rng, *p)


def mask(name):
    a = np.asarray(Image.open(os.path.join(OUT, name + ".png")))[..., 3] > 127
    c = W / 40
    rows = ["".join("1" if a[int(j * c):int((j + 1) * c), int(i * c):int((i + 1) * c)].mean() > 0.55 else "0" for i in range(40)) for j in range(80)]
    with open(os.path.join(OUT, "mask%s.json" % name[-1]), "w") as f:
        json.dump(rows, f)
    print("varco minimo", name, min(r.count("0") for r in rows) * 10)


SPRITES = {
    "cor_ring": (crown_ring, 560, 560),
    "cor_core": (core, 188, 188),
    "cor_core_shut": (lambda: core(False), 188, 188),
    "cor_gen_low": (lambda: generator(AMBER), 120, 120),
    "cor_gen_high": (lambda: generator(PURPLE), 120, 120),
    "cor_gen_dead": (lambda: generator(AMBER, True), 120, 120),
    "barge": (barge, 190, 246),
    "twin": (twin, 198, 190),
    "shielder": (shielder, 184, 184),
    "tower": (tower, 180, 180),
    "emitter": (emitter, 116, 134),
    "tender": (hauler, 186, 296),
    "isle0": (lambda: isle(1), 230, 230),
    "isle1": (lambda: isle(2), 230, 230),
    "isle2": (lambda: isle(3), 230, 230),
    **{k: (lambda k=k: tile(k), W, H) for k in DOCKS},
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for n in (sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []) or SPRITES:
        render(n, SPRITES, OUT)
        if n in DOCKS:
            mask(n)
        print("ok", n)
