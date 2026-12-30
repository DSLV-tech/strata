"""Sprite prerenderizzati del Livello IV (Fornace), con gli attrezzi del Fronte Polare.

Uso: Blender --background --python art/forge_sprites.py -- [nome ...]   (servono pillow e scipy)
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import numpy as np  # noqa: E402

from polar_sprites import ball, both, box, cyl, hazard, mat, prism, render, ring, text  # noqa: E402

OUT = os.path.join(HERE, "out_forge")

SOOT = (0.035, 0.030, 0.032)
IRON = (0.115, 0.100, 0.098)
RUST = (0.300, 0.105, 0.045)
STEEL = (0.330, 0.310, 0.300)
COPPER = (0.62, 0.24, 0.07)
AMBER = (1.0, 0.42, 0.05)
MELT = (1.0, 0.30, 0.02)
WHITE_HOT = (1.0, 0.80, 0.42)
PURPLE = (0.70, 0.22, 1.0)


def mirrored(half):
    return half + [(-x, y) for x, y in half[-2:0:-1]]


def crucible_hull():
    """Fonderia del boss: pianta larga, vasca al centro, due basamenti per le ciminiere, tubi e carroponte."""
    hull, deck, dark = mat(IRON, panels=0.34), mat(STEEL, panels=0.27), mat(SOOT, panels=0.2)
    rust, copper = mat(RUST, metal=0.1, panels=0.4), mat(COPPER, rough=0.3, metal=0.8)
    half = [(0, -1.96), (0.95, -1.90), (1.22, -1.45), (1.95, -1.45), (2.25, -1.72), (3.35, -1.72), (3.95, -1.20), (4.30, -0.30),
            (4.30, 0.75), (3.90, 1.25), (3.30, 1.40), (2.30, 1.40), (1.90, 1.75), (0.95, 1.90), (0, 1.90)]
    prism(mirrored(half), 0, 0.42, hull, 0.08, 0.03)

    def side(s):
        m = lambda pts: [(s * x, y) for x, y in pts]
        # basamento della ciminiera
        cyl(s * 2.70, 0.10, 1.12, 0.36, 0.62, dark, 0.05, 12)
        hazard(s * 2.70, 0.10, 0.90, 1.03, 0.60, 18)
        for a in (0.55, 2.59, 3.70, 5.73):
            box(s * 2.70 + 1.16 * math.cos(a), 0.10 + 1.16 * math.sin(a), 0.36, 0.24, 0.4, 0.80, deck, 0.03, a)
        # capannoni con lucernari accesi
        prism(m([(3.72, -0.98), (4.12, -0.28), (4.12, 0.55), (3.86, 0.62), (3.86, -0.2), (3.55, -0.80)]), 0.36, 0.74, rust, 0.04, 0.06)
        for k in range(3):
            box(s * (2.42 + k * 0.36), -1.42, 0.27, 0.42, 0.36, 0.70, rust if k % 2 else deck, 0.03)
            box(s * (2.42 + k * 0.36), -1.42, 0.10, 0.28, 0.68, 0.73, mat(AMBER, 1.5), 0.01)
        for k in range(4):
            box(s * (1.42 + k * 0.17), 1.42, 0.09, 0.42, 0.36, 0.62, dark, 0.02)
        # tubi di rame dalla ciminiera alla vasca
        for k, y in enumerate((0.42, 0.62, 0.82)):
            box(s * 1.52, y, 0.72, 0.11, 0.55, 0.70, copper, 0.05)
            cyl(s * 1.52, y, 0.085, 0.55, 0.76, dark, 0.02)
        prism(m([(1.10, -1.34), (1.80, -1.30), (1.74, -0.86), (1.16, -0.72)]), 0.36, 0.68, deck, 0.05, 0.08)
        box(s * 1.45, -1.08, 0.40, 0.08, 0.66, 0.73, mat(AMBER, 1.5), 0.01)
        # canali di colata verso il basso, incandescenti
        box(s * 0.62, -1.50, 0.30, 0.80, 0.36, 0.56, dark, 0.03, s * 0.12)
        box(s * 0.62, -1.50, 0.15, 0.78, 0.54, 0.585, mat(MELT, 1.5), 0.01, s * 0.12)
        for x, y in ((3.98, -0.72), (4.20, 0.68), (2.28, -1.62), (0.90, 1.74)):
            ball(s * x, y, 0.46, 0.055, mat((0.9, 0.05, 0.03), 1.6))

    both(side)
    # vasca del crogiolo
    cyl(0, -0.20, 1.16, 0.36, 0.78, dark, 0.06, 16)
    ring(0, -0.20, 1.10, 0.07, 0.80, mat(STEEL, rough=0.3))
    hazard(0, -0.20, 0.92, 1.04, 0.775, 18)
    # binari e testata del carroponte
    for y in (1.12, 1.62):
        box(0, y, 2.2, 0.10, 0.6, 0.86, deck, 0.02)
    box(0.0, 1.37, 0.62, 0.62, 0.7, 1.05, rust, 0.05)
    box(0.0, 1.37, 0.34, 0.10, 1.03, 1.10, mat(AMBER, 1.5), 0.01)
    text("FONDERIA 4", 0, -1.70, 0.43, 0.17, mat(STEEL, 0.6, metal=0))


def chimney(dead=False):
    dark, rust = mat(SOOT, panels=0.16), mat(RUST, metal=0.1, panels=0.2)
    cyl(0, 0, 0.90, 0, 0.24, dark, 0.04, 16)
    if dead:
        rng = np.random.default_rng(4)
        for _ in range(30):
            a, r = rng.uniform(0, math.tau), rng.uniform(0, 0.66)
            box(r * math.cos(a), r * math.sin(a), rng.uniform(0.1, 0.34), rng.uniform(0.06, 0.18), 0.2, rng.uniform(0.3, 0.6), mat(SOOT if rng.random() < 0.5 else RUST), 0.015, rng.uniform(0, 3))
        for _ in range(7):
            a, r = rng.uniform(0, math.tau), rng.uniform(0.1, 0.5)
            ball(r * math.cos(a), r * math.sin(a), 0.4, 0.04, mat(MELT, 1.6))
        return
    for i in range(8):
        a = i / 8 * math.tau
        box(0.74 * math.cos(a), 0.74 * math.sin(a), 0.30, 0.13, 0.2, 0.60, mat(STEEL), 0.03, a)
    cyl(0, 0, 0.66, 0.2, 0.95, rust, 0.05)
    ring(0, 0, 0.60, 0.085, 0.98, mat(STEEL, rough=0.3))
    cyl(0, 0, 0.50, 0.9, 0.985, mat(SOOT), 0.0)
    ring(0, 0, 0.42, 0.04, 1.0, mat(PURPLE, 1.6))
    ball(0, 0, 0.94, 0.30, mat((0.88, 0.50, 1.0), 1.2), 0.3)


def melt(open_=True):
    cyl(0, 0, 0.90, 0, 0.24, mat(SOOT, panels=0.17), 0.04)
    if not open_:
        # coperchio a spicchi: la lega si vede solo nelle fessure
        cyl(0, 0, 0.80, 0.2, 0.26, mat(MELT, 1.5), 0)
        for i in range(8):
            a = i / 8 * math.tau
            p = [(0.20 * math.cos(a + 0.1), 0.20 * math.sin(a + 0.1)), (0.78 * math.cos(a + 0.05), 0.78 * math.sin(a + 0.05)), (0.78 * math.cos(a + 0.70), 0.78 * math.sin(a + 0.70)), (0.20 * math.cos(a + 0.62), 0.20 * math.sin(a + 0.62))]
            prism(p, 0.24, 0.48, mat(STEEL if i % 2 else RUST, panels=0.3), 0.03, 0.04)
        cyl(0, 0, 0.21, 0.24, 0.56, mat(SOOT), 0.03, 8)
        ring(0, 0, 0.13, 0.03, 0.57, mat(AMBER, 1.6))
        return
    ring(0, 0, 0.80, 0.09, 0.32, mat(STEEL, rough=0.3))
    for r, z, c, g in ((0.72, 0.28, (0.55, 0.06, 0.005), 0.9), (0.55, 0.30, MELT, 1.2), (0.38, 0.32, AMBER, 1.5)):
        cyl(0, 0, r, 0.2, z, mat(c, g, metal=0), 0)
    for i in range(3):
        a = i / 3 * math.tau
        box(0.48 * math.cos(a), 0.48 * math.sin(a), 0.52, 0.09, 0.3, 0.48, mat(SOOT), 0.02, a)
    ball(0, 0, 0.42, 0.25, mat(WHITE_HOT, 1.6), 0.6)


def tank():
    """Carro lanciafiamme: la torretta e' un pezzo a parte."""
    hull, dark = mat(RUST, metal=0.15, panels=0.17), mat(SOOT)
    for s in (-1, 1):
        box(s * 0.47, 0, 0.24, 1.72, 0, 0.30, dark, 0.05)
        for k in range(11):
            box(s * 0.47, -0.76 + k * 0.152, 0.25, 0.05, 0.28, 0.33, mat(IRON), 0.01)
        box(s * 0.30, 0.66, 0.16, 0.24, 0.3, 0.50, mat(STEEL), 0.03)
        ball(s * 0.27, -0.80, 0.34, 0.05, mat(AMBER, 1.6))
    prism([(-0.36, -0.86), (0.36, -0.86), (0.40, -0.5), (0.40, 0.82), (-0.40, 0.82), (-0.40, -0.5)], 0.1, 0.44, hull, 0.05, 0.06)
    for y in (0.50, 0.62, 0.74):
        box(0, y, 0.36, 0.05, 0.42, 0.48, dark, 0.01)
    hazard(0, 0, 0.27, 0.35, 0.42, 9)


def tank_gun():
    """Torretta con la canna verso il basso dello sprite."""
    copper = mat(COPPER, rough=0.3, metal=0.8)
    cyl(0, 0, 0.27, 0, 0.30, mat(STEEL, panels=0.12), 0.05, 10)
    for s in (-1, 1):
        box(s * 0.17, 0.27, 0.17, 0.36, 0.05, 0.32, copper, 0.07)
    box(0, -0.42, 0.13, 0.46, 0.1, 0.26, mat(SOOT), 0.03)
    box(0, -0.66, 0.20, 0.13, 0.08, 0.30, copper, 0.03)
    ball(0, -0.72, 0.2, 0.07, mat(WHITE_HOT, 1.5))
    ball(0, 0, 0.30, 0.09, mat(AMBER, 1.4), 0.5)


def drill():
    """Testa della trivella vista di punta: tre giri di denti attorno al cono."""
    cyl(0, 0, 0.80, 0, 0.18, mat(SOOT, panels=0.2), 0.04, 24)
    for k, (r, n, z, c) in enumerate(((0.70, 12, 0.30, STEEL), (0.50, 9, 0.52, COPPER), (0.30, 6, 0.74, STEEL))):
        cyl(0, 0, r, 0.1, z, mat(IRON if k % 2 else RUST, panels=0.15), 0.04, 32, 0.12)
        for i in range(n):
            a = i / n * math.tau + k * 0.3
            p = [(q * math.cos(a + d), q * math.sin(a + d)) for q, d in ((r * 0.72, -0.14), (r + 0.10, 0.06), (r + 0.04, 0.24), (r * 0.72, 0.16))]
            prism(p, z - 0.16, z + 0.10, mat(c, rough=0.25, metal=0.8), 0.02, 0.1)
    ball(0, 0, 0.80, 0.14, mat(WHITE_HOT, 1.4))


def bomber():
    """Ala volante corazzata: naso verso il basso, due motori, stiva aperta sotto la pancia."""
    hull, dark = mat(IRON, panels=0.22), mat(SOOT, panels=0.15)
    rust = mat(RUST, metal=0.1, panels=0.25)
    half = [(0, -1.16), (0.20, -1.04), (0.36, -0.62), (0.95, -0.34), (1.52, 0.18), (1.52, 0.50), (0.86, 0.46), (0.50, 0.70), (0.38, 1.06), (0, 0.92)]
    prism(mirrored(half), 0, 0.30, hull, 0.09, 0.05)
    prism([(-0.22, -0.92), (0.22, -0.92), (0.30, 0.2), (0.18, 0.78), (-0.18, 0.78), (-0.30, 0.2)], 0.26, 0.54, rust, 0.06, 0.1)
    prism([(0, -0.92), (0.11, -0.80), (0.12, -0.56), (0, -0.48), (-0.12, -0.56), (-0.11, -0.80)], 0.5, 0.60, mat((0.30, 0.10, 0.45), 0.5, rough=0.12), 0.03, 0.1)

    def side(s):
        box(s * 0.70, 0.12, 0.34, 0.74, 0.15, 0.50, dark, 0.09)
        cyl(s * 0.70, -0.06, 0.13, 0.4, 0.55, mat(STEEL, rough=0.3), 0.02)
        ball(s * 0.70, 0.50, 0.32, 0.12, mat(PURPLE, 1.4), 0.6)
        prism([(s * 1.02, -0.18), (s * 1.42, 0.18), (s * 1.42, 0.30), (s * 1.02, 0.02)], 0.28, 0.36, mat(AMBER, metal=0), 0.01)
        prism([(s * 0.30, 0.74), (s * 0.62, 1.06), (s * 0.62, 1.20), (s * 0.28, 1.04)], 0.2, 0.5, rust, 0.02)
        ball(s * 1.50, 0.34, 0.24, 0.05, mat((0.9, 0.05, 0.03), 1.6))

    both(side)
    hazard(0, 0.10, 0.12, 0.20, 0.53, 6)


def hauler():
    """Aeromobile da carico: scafo tozzo con due casse in vista, naso verso il basso."""
    hull, rust = mat(STEEL, panels=0.2), mat(RUST, metal=0.1, panels=0.2)
    half = [(0, -1.42), (0.22, -1.34), (0.40, -1.02), (0.44, 0.92), (0.30, 1.34), (0, 1.42)]
    prism(mirrored(half), 0, 0.36, hull, 0.09, 0.06)
    for y, c in ((-0.40, (0.75, 0.30, 0.04)), (0.34, (0.05, 0.30, 0.52))):
        box(0, y, 0.52, 0.60, 0.3, 0.58, mat(c, metal=0, panels=0.15), 0.03)
        box(0, y, 0.54, 0.06, 0.3, 0.61, mat(SOOT), 0.01)
    box(0, -1.08, 0.36, 0.14, 0.34, 0.46, mat((0.10, 0.22, 0.30), 0.3, rough=0.1), 0.03)

    def side(s):
        for y in (-0.72, 0.78):
            box(s * 0.56, y, 0.22, 0.13, 0.08, 0.24, rust, 0.03)
            cyl(s * 0.68, y, 0.21, 0.05, 0.30, mat(SOOT), 0.03, 20)
            cyl(s * 0.68, y, 0.13, 0.28, 0.32, mat((0.3, 0.75, 1.0), 1.1), 0.0, 20)

    both(side)


def stack():
    cyl(0, 0, 0.80, 0, 0.16, mat(IRON, panels=0.2), 0.05, 8)
    for i in range(4):
        a = (i + 0.5) / 4 * math.tau
        box(0.62 * math.cos(a), 0.62 * math.sin(a), 0.44, 0.16, 0.05, 0.40, mat(STEEL), 0.03, a)
    cyl(0, 0, 0.50, 0.1, 1.0, mat(RUST, metal=0.1, panels=0.18), 0.04, 32, 0.06)
    ring(0, 0, 0.44, 0.075, 1.0, mat(STEEL, rough=0.3))
    cyl(0, 0, 0.36, 0.9, 1.01, mat(SOOT), 0)
    cyl(0, 0, 0.26, 0.9, 1.02, mat((0.55, 0.07, 0.01), 1.0), 0)


def bridge():
    """Mezza campata: l'estremita' con la testata e' a sinistra, il resto prosegue nella parete."""
    deck, dark = mat(STEEL, panels=0.24), mat(SOOT, panels=0.2)
    box(0.2, 0, 5.5, 0.62, 0, 0.26, dark, 0.03)
    for y in (-0.40, 0.40):
        box(0.2, y, 5.5, 0.12, 0.1, 0.52, deck, 0.03)
    for i in range(11):
        x = -2.2 + i * 0.5
        box(x, 0, 0.07, 0.74, 0.24, 0.40, mat(RUST, metal=0.1), 0.01, 0.55 if i % 2 else -0.55)
    box(0.4, 0, 4.9, 0.13, 0.36, 0.52, mat(COPPER, rough=0.3, metal=0.8), 0.05)
    box(-2.52, 0, 0.42, 1.08, 0, 0.66, mat(RUST, metal=0.1, panels=0.2), 0.05)
    for k in range(5):
        box(-2.52, -0.40 + k * 0.2, 0.44, 0.09, 0.62, 0.68, mat((0.85, 0.50, 0.02) if k % 2 else SOOT, metal=0), 0)


SPRITES = {
    "cru_hull": (crucible_hull, 900, 420),
    "cru_stack": (chimney, 188, 188),
    "cru_stack_dead": (lambda: chimney(True), 188, 188),
    "cru_core": (melt, 188, 188),
    "cru_pot": (lambda: melt(False), 188, 188),
    "tank": (tank, 130, 186),
    "tank_gun": (tank_gun, 80, 170),
    "drill": (drill, 170, 170),
    "bomber": (bomber, 316, 250),
    "hauler": (hauler, 186, 296),
    "stack": (stack, 170, 170),
    "bridge": (bridge, 560, 116),
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for n in (sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []) or SPRITES:
        render(n, SPRITES, OUT)
        print("ok", n)
