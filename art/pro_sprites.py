"""Mezzi rifatti per i Livelli I, IV e V: stessa sagoma e stessa misura di prima, modelli e materiali nuovi.

Uso: python3 art/pro_sprites.py [nome ...]   (stessi requisiti di polar_sprites.py)
Prua verso il basso, come tutti i nemici. Dopo il render: python3 art/repaint.py
"""
import math
import sys

import numpy as np

from polar_sprites import CYAN, NAVY, ball, both, box, cyl, hazard, loft, mat, prism, render, ring, text, OUT

import os

WHITE = (0.50, 0.53, 0.56)
GREY = (0.17, 0.19, 0.22)
DARK = (0.035, 0.040, 0.050)
RED = (0.50, 0.035, 0.025)
ORANGE = (0.72, 0.20, 0.02)
RUST = (0.23, 0.085, 0.040)
GOLD = (0.62, 0.36, 0.07)
PEARL = (0.46, 0.52, 0.62)
SLATE = (0.13, 0.17, 0.25)
GLASS = (0.015, 0.05, 0.075)
HOT = (1.0, 0.32, 0.03)
VIOLET = (0.62, 0.20, 1.0)
LAMP = (1.0, 0.62, 0.10)


def glass(c=GLASS):
    return mat(c, rough=0.10, metal=0.0)


def mirror(pts, s):
    return [(s * x, y) for x, y in pts]


def fan(x, y, r, tint=CYAN, blades=7, hub=GREY):
    """Ventola intubata: condotto, pale svergolate, ogiva."""
    cyl(x, y, r, 0.05, 0.16, mat(DARK), 0.02)
    ring(x, y, r, r * 0.16, 0.26, mat(GREY, rough=0.35))
    ring(x, y, r * 0.80, r * 0.035, 0.30, mat(tint, 1.0))
    for i in range(blades):
        a = i / blades * math.tau
        p = [(q * math.cos(a + d), q * math.sin(a + d)) for q, d in ((r * 0.2, -0.25), (r * 0.76, 0.05), (r * 0.76, 0.40), (r * 0.2, 0.45))]
        prism([(x + u, y + v) for u, v in p], 0.18, 0.22 + 0.02 * (i % 2), mat((0.24, 0.26, 0.29), rough=0.3, metal=0.7), 0.008)
    ball(x, y, 0.24, r * 0.24, mat(hub, rough=0.3), 0.8)


def nozzle(x, y, r, tint):
    """Ugello di scarico visto da sopra, verso la coda."""
    loft([(y - 0.20, r * 0.92, 0.2, r * 0.8), (y, r, 0.2, r * 0.85), (y + 0.14, r * 0.82, 0.2, r * 0.7)], mat(DARK, metal=0.8, rough=0.3), x)
    ball(x, y + 0.14, 0.2, r * 0.62, mat(tint, 1.0))


def interceptor():
    white, red, grey = mat(WHITE, panels=0.13), mat(RED, metal=0.05, panels=0.16), mat(GREY, panels=0.12)

    def side(s):
        wing = [(0.14, -0.34), (0.40, -0.20), (1.10, 0.62), (1.13, 0.84), (0.98, 0.86), (0.20, 0.62)]
        prism(mirror(wing, s), 0.10, 0.20, white, 0.03, 0.02)
        prism(mirror([(0.56, 0.02), (0.72, 0.21), (0.72, 0.79), (0.56, 0.735)], s), 0.17, 0.215, red, 0.008)
        prism(mirror([(1.00, 0.50), (1.10, 0.62), (1.13, 0.84), (1.00, 0.85)], s), 0.12, 0.23, mat(ORANGE), 0.015)
        prism(mirror([(0.24, 0.63), (0.52, 0.72), (0.52, 0.78), (0.24, 0.69)], s), 0.12, 0.18, grey, 0.01)
        # presa d'aria e gondola motore
        loft([(-0.40, 0.09, 0.22, 0.10), (-0.34, 0.125, 0.23, 0.13), (0.20, 0.14, 0.25, 0.15), (0.80, 0.115, 0.24, 0.13)], grey, s * 0.20, 0.7)
        box(s * 0.20, -0.41, 0.17, 0.05, 0.12, 0.33, mat(DARK), 0.015)
        nozzle(s * 0.17, 0.98, 0.105, CYAN)
        # derive e canard
        prism(mirror([(0.30, 0.62), (0.40, 0.70), (0.58, 1.10), (0.44, 1.12), (0.30, 0.95)], s), 0.2, 0.42, white, 0.02, 0.2)
        prism(mirror([(0.10, -0.62), (0.38, -0.44), (0.38, -0.33), (0.10, -0.42)], s), 0.16, 0.22, mat(ORANGE), 0.012)
        box(s * 0.80, 0.30, 0.055, 0.46, 0.02, 0.12, mat(WHITE), 0.02)
        box(s * 0.80, 0.06, 0.045, 0.12, 0.02, 0.12, mat(RED), 0.02)
        ball(s * 1.12, 0.74, 0.2, 0.025, mat((1, 0.1, 0.05), 1.0))

    both(side)
    loft([(-1.17, 0.012, 0.2, 0.012), (-1.02, 0.05, 0.21, 0.05), (-0.78, 0.095, 0.23, 0.10), (-0.40, 0.14, 0.26, 0.16), (0.10, 0.135, 0.27, 0.18), (0.70, 0.085, 0.27, 0.14), (1.02, 0.03, 0.26, 0.05)], white)
    loft([(-1.175, 0.010, 0.2, 0.010), (-1.02, 0.053, 0.21, 0.053), (-0.90, 0.078, 0.22, 0.078)], mat(DARK))
    loft([(-0.80, 0.02, 0.32, 0.02), (-0.66, 0.068, 0.34, 0.09), (-0.46, 0.078, 0.38, 0.11), (-0.22, 0.03, 0.40, 0.05)], glass((0.30, 0.13, 0.01)))
    box(0, -0.54, 0.16, 0.018, 0.40, 0.475, mat(GREY), 0.004)
    box(0, 0.30, 0.05, 0.5, 0.40, 0.46, grey, 0.015)


def drone():
    body = [(0.40 * math.cos(math.pi / 6 + i * math.pi / 3), 0.40 * math.sin(math.pi / 6 + i * math.pi / 3)) for i in range(6)]
    for i in range(6):
        a = math.pi / 2 + i * math.pi / 3
        c, s = math.cos(a), math.sin(a)
        box(0.55 * c, 0.55 * s, 0.42, 0.075, 0.12, 0.22, mat(DARK, metal=0.6), 0.02, a)
        box(0.46 * c, 0.46 * s, 0.20, 0.15, 0.14, 0.27, mat(GREY), 0.02, a)
        if i % 2:
            fan(0.80 * c, 0.80 * s, 0.155, CYAN, 5)
        else:
            p = [(0.66, -0.095), (0.99, 0), (0.66, 0.095)]
            prism([(u * c - v * s, u * s + v * c) for u, v in p], 0.10, 0.24, mat(WHITE, rough=0.3), 0.015, 0.1)
    prism(body, 0.05, 0.34, mat(WHITE, panels=0.14), 0.05, 0.08)
    cyl(0, 0, 0.345, 0.3, 0.37, mat(DARK), 0.02)
    hazard(0, 0, 0.265, 0.33, 0.345, 12)
    ring(0, 0, 0.23, 0.035, 0.40, mat(GREY, rough=0.25, metal=0.8))
    ball(0, 0, 0.36, 0.19, mat((0.75, 0.90, 1.0), 1.0), 0.7)


def airlifter(hull, trim, tint):
    """Cargo a quattro ventole: container imbragati nella stiva aperta."""
    h, t, dark = mat(hull, panels=0.15), mat(trim, panels=0.2), mat(DARK, metal=0.5)
    for y in (0.75, -0.75):
        both(lambda s: box(s * 0.50, y, 0.36, 0.13, 0.12, 0.26, h, 0.03))
        both(lambda s: box(s * 0.46, y + 0.0, 0.30, 0.05, 0.24, 0.30, t, 0.01))
        both(lambda s: fan(s * 0.69, y, 0.195, tint))
    loft([(-1.38, 0.10, 0.20, 0.08), (-1.27, 0.26, 0.23, 0.17), (-1.0, 0.38, 0.26, 0.24), (0, 0.41, 0.26, 0.25), (0.95, 0.37, 0.26, 0.24), (1.30, 0.20, 0.25, 0.16), (1.39, 0.09, 0.24, 0.07)], h, 0, 0.6)
    # stiva
    box(0, 0.10, 0.60, 1.56, 0.40, 0.515, dark, 0.03)
    both(lambda s: box(s * 0.315, 0.10, 0.05, 1.62, 0.40, 0.60, h, 0.015))
    for y, c in ((0.64, (0.03, 0.17, 0.33)), (0.28, (0.03, 0.17, 0.33)), (-0.08, ORANGE), (-0.44, (0.42, 0.20, 0.03))):
        box(0, y, 0.52, 0.32, 0.5, 0.70, mat(c, metal=0.1), 0.015)
        for k in range(-3, 4):
            box(k * 0.072, y, 0.022, 0.29, 0.69, 0.715, mat(tuple(v * 0.75 for v in c)), 0.004)
    for y in (0.46, -0.26):
        box(0, y, 0.64, 0.035, 0.5, 0.735, dark, 0.008)
    # cabina a prua, coda con luci
    loft([(-1.24, 0.12, 0.38, 0.03), (-1.14, 0.22, 0.42, 0.07), (-0.98, 0.24, 0.46, 0.08), (-0.86, 0.15, 0.48, 0.04)], glass(), 0, 0.7)
    box(0, -1.05, 0.03, 0.34, 0.48, 0.555, h, 0.005)
    prism([(-0.05, 0.95), (0.05, 0.95), (0.03, 1.36), (-0.03, 1.36)], 0.4, 0.75, t, 0.015)
    both(lambda s: ball(s * 0.22, -1.24, 0.32, 0.035, mat(LAMP, 1.0)))
    both(lambda s: ball(s * 0.30, 1.12, 0.42, 0.03, mat((1, 0.1, 0.05), 1.0)))


def bomber():
    hull, cop, dark = mat((0.105, 0.105, 0.12), panels=0.17), mat(RUST, metal=0.4, panels=0.15), mat(DARK, metal=0.5)

    def side(s):
        prism(mirror([(0, -0.88), (0.24, -0.60), (0.62, -0.18), (1.48, 0.24), (1.55, 0.40), (1.48, 0.50), (0.80, 0.52), (0.30, 0.74), (0, 0.70)], s), 0.06, 0.20, hull, 0.05, 0.03)
        prism(mirror([(0.98, 0.04), (1.40, 0.245), (1.36, 0.32), (0.94, 0.14)], s), 0.18, 0.225, mat(ORANGE, metal=0.05), 0.01)
        prism(mirror([(0.92, 0.36), (1.42, 0.38), (1.42, 0.47), (0.92, 0.47)], s), 0.17, 0.215, cop, 0.01)
        loft([(-0.24, 0.11, 0.22, 0.10), (-0.16, 0.155, 0.25, 0.16), (0.20, 0.165, 0.26, 0.18), (0.50, 0.12, 0.25, 0.14)], cop, s * 0.70, 0.7)
        box(s * 0.70, -0.23, 0.21, 0.05, 0.15, 0.36, dark, 0.02)
        for k in range(4):
            box(s * 0.70, 0.0 + k * 0.07, 0.17, 0.022, 0.40, 0.46, dark, 0.005)
        nozzle(s * 0.70, 0.58, 0.115, VIOLET)
        prism(mirror([(0.16, 0.60), (0.36, 0.64), (0.62, 1.18), (0.40, 1.20), (0.16, 0.88)], s), 0.18, 0.40, cop, 0.025, 0.1)
        ball(s * 1.52, 0.38, 0.17, 0.035, mat((1, 0.1, 0.05), 1.0))

    both(side)
    loft([(-1.17, 0.06, 0.2, 0.05), (-1.02, 0.15, 0.22, 0.12), (-0.60, 0.21, 0.27, 0.19), (0.10, 0.23, 0.29, 0.21), (0.60, 0.17, 0.28, 0.16), (0.86, 0.07, 0.26, 0.07)], hull, 0, 0.75)
    # vano bombe
    cyl(0, 0.12, 0.215, 0.42, 0.52, dark, 0.02)
    hazard(0, 0.12, 0.135, 0.195, 0.50, 10)
    ball(0, 0.12, 0.49, 0.085, mat(HOT, 1.0), 0.6)
    loft([(-1.05, 0.03, 0.33, 0.02), (-0.92, 0.095, 0.37, 0.07), (-0.70, 0.11, 0.42, 0.08), (-0.52, 0.04, 0.45, 0.03)], glass((0.09, 0.02, 0.16)))
    box(0, -0.78, 0.22, 0.02, 0.44, 0.515, dark, 0.004)
    box(0, 0.52, 0.06, 0.30, 0.42, 0.50, cop, 0.015)


def twin():
    hull, gold = mat(PEARL, panels=0.12), mat(GOLD, metal=0.8, rough=0.3)

    def side(s):
        prism(mirror([(0.06, -0.12), (0.42, -0.02), (0.93, 0.34), (0.95, 0.62), (0.87, 0.62), (0.56, 0.34), (0.08, 0.34)], s), 0.10, 0.20, mat(SLATE, panels=0.12), 0.03)
        prism(mirror([(0.20, -0.055), (0.42, -0.01), (0.92, 0.345), (0.90, 0.40), (0.40, 0.08), (0.20, 0.03)], s), 0.18, 0.225, hull, 0.01)
        prism(mirror([(0.60, 0.26), (0.72, 0.34), (0.72, 0.42), (0.60, 0.34)], s), 0.18, 0.23, gold, 0.008)
        box(s * 0.92, 0.50, 0.045, 0.52, 0.10, 0.25, gold, 0.015)
        loft([(-0.22, 0.07, 0.24, 0.07), (-0.12, 0.10, 0.26, 0.11), (0.40, 0.105, 0.27, 0.12), (0.66, 0.085, 0.26, 0.09)], mat(SLATE), s * 0.23, 0.7)
        box(s * 0.23, -0.21, 0.13, 0.04, 0.18, 0.33, mat(DARK), 0.01)
        nozzle(s * 0.23, 0.74, 0.085, CYAN)

    both(lambda s: side(-s))
    loft([(-0.88, 0.02, 0.22, 0.02), (-0.72, 0.085, 0.24, 0.08), (-0.35, 0.15, 0.28, 0.17), (0.15, 0.15, 0.30, 0.18), (0.55, 0.09, 0.30, 0.13), (0.84, 0.03, 0.30, 0.05)], hull)
    loft([(-0.68, 0.02, 0.32, 0.02), (-0.52, 0.075, 0.37, 0.08), (-0.30, 0.08, 0.41, 0.09), (-0.08, 0.03, 0.45, 0.04)], glass((0.01, 0.10, 0.20)))
    box(0, 0.42, 0.035, 0.44, 0.42, 0.56, gold, 0.01)


def tank():
    hull, plate, dark = mat(RUST, metal=0.3, panels=0.14), mat((0.15, 0.13, 0.13), panels=0.13), mat(DARK, metal=0.6)

    def side(s):
        box(s * 0.505, 0, 0.20, 1.72, 0, 0.26, dark, 0.05)
        for k in range(21):
            box(s * 0.505, -0.80 + k * 0.08, 0.205, 0.045, 0.2, 0.29, mat((0.12, 0.115, 0.11), metal=0.7, rough=0.35), 0.008)
        box(s * 0.40, 0.02, 0.07, 1.60, 0.24, 0.36, plate, 0.015)
        for y in (-0.55, 0.62):
            box(s * 0.44, y, 0.14, 0.30, 0.3, 0.42, hull, 0.02)
        ball(s * 0.27, -0.83, 0.28, 0.04, mat(LAMP, 1.0))
        cyl(s * 0.24, 0.72, 0.075, 0.36, 0.50, dark, 0.015)
        ball(s * 0.24, 0.72, 0.49, 0.045, mat(HOT, 1.0), 0.5)

    both(side)
    prism([(-0.40, -0.66), (-0.30, -0.87), (0.30, -0.87), (0.40, -0.66), (0.40, 0.84), (-0.40, 0.84)], 0.1, 0.40, hull, 0.05, 0.04)
    for k in range(6):
        box(0, 0.50 + k * 0.055, 0.30, 0.026, 0.38, 0.44, dark, 0.005)
    cyl(0, 0.0, 0.37, 0.36, 0.45, dark, 0.02)
    hazard(0, 0.0, 0.29, 0.355, 0.43, 14)
    box(0, -0.62, 0.46, 0.10, 0.38, 0.43, plate, 0.015)


def tank_gun():
    st, cop, dark = mat((0.20, 0.19, 0.19), panels=0.12), mat(RUST, metal=0.4), mat(DARK, metal=0.7, rough=0.3)
    both(lambda s: loft([(0.18, 0.06, 0.25, 0.07), (0.30, 0.085, 0.27, 0.09), (0.62, 0.085, 0.27, 0.09), (0.74, 0.05, 0.26, 0.05)], cop, s * 0.14))
    both(lambda s: box(s * 0.14, 0.46, 0.18, 0.035, 0.2, 0.38, dark, 0.008))
    prism([(-0.24, -0.10), (-0.13, -0.26), (0.13, -0.26), (0.24, -0.10), (0.24, 0.16), (0.13, 0.26), (-0.13, 0.26), (-0.24, 0.16)], 0.1, 0.42, st, 0.04, 0.10)
    cyl(0, 0.03, 0.10, 0.4, 0.48, dark, 0.015)
    ball(0, 0.03, 0.47, 0.07, mat(LAMP, 1.0), 0.6)
    loft([(-0.66, 0.06, 0.28, 0.06), (-0.60, 0.065, 0.28, 0.065), (-0.24, 0.055, 0.28, 0.055)], dark)
    for y in (-0.34, -0.42, -0.50):
        box(0, y, 0.15, 0.025, 0.2, 0.36, cop, 0.006)
    cyl(0, -0.70, 0.085, 0.18, 0.38, cop, 0.02)
    ball(0, -0.76, 0.28, 0.05, mat(HOT, 1.0))


def isle(seed):
    """Piattaforma sospesa: cantiere, serbatoi, pista d'atterraggio. Niente macerie messe a caso."""
    rng = np.random.default_rng(seed)
    n = 9
    rad = [0.735 * (0.93 + 0.07 * rng.random()) for _ in range(n)]
    pts = [(r * math.cos(i / n * math.tau + seed), r * math.sin(i / n * math.tau + seed)) for i, r in enumerate(rad)]
    prism(pts, 0, 0.20, mat(SLATE, panels=0.16), 0.05, 0.02)
    prism([(x * 0.86, y * 0.86) for x, y in pts], 0.18, 0.27, mat((0.25, 0.29, 0.36), panels=0.19), 0.02)
    for i, (x, y) in enumerate(pts):
        q = pts[(i + 1) % n]
        a = math.atan2(q[1] - y, q[0] - x)
        mx, my, l = (x + q[0]) / 2 * 0.93, (y + q[1]) / 2 * 0.93, math.hypot(q[0] - x, q[1] - y)
        box(mx, my, l * 0.82, 0.022, 0.2, 0.33, mat(GOLD if i % 3 == 0 else (0.35, 0.38, 0.42), metal=0.6), 0.006, a)
        if i % 3 == 0:
            ball(x * 0.95, y * 0.95, 0.26, 0.032, mat(CYAN, 1.0))
    t = seed * 1.3
    at = lambda r, a: (r * math.cos(t + a), r * math.sin(t + a))
    x, y = at(0.30, 0)
    cyl(x, y, 0.27, 0.26, 0.31, mat(DARK), 0.01)
    ring(x, y, 0.235, 0.012, 0.315, mat(GOLD))
    for d in (-0.075, 0.075):
        box(x + d, y, 0.032, 0.21, 0.30, 0.318, mat(WHITE), 0.003)
    box(x, y, 0.13, 0.032, 0.30, 0.318, mat(WHITE), 0.003)
    for k in range(3):
        x, y = at(0.42, 1.9 + k * 0.52)
        cyl(x, y, 0.095, 0.26, 0.42, mat(PEARL), 0.03)
        cyl(x, y, 0.03, 0.4, 0.46, mat(DARK), 0.006)
    x, y = at(0.36, 4.1)
    box(x, y, 0.38, 0.24, 0.26, 0.48, mat(PEARL, panels=0.14), 0.02, t)
    box(x, y, 0.20, 0.12, 0.46, 0.54, mat(DARK), 0.012, t)
    x, y = at(0.52, 5.2)
    box(x, y, 0.16, 0.11, 0.26, 0.38, mat((0.42, 0.20, 0.03)), 0.01, t + 0.6)
    x, y = at(0.13, 2.7)
    box(x, y, 0.36, 0.028, 0.27, 0.32, mat(GREY), 0.006, t + 0.8)


def shielder():
    dark, hull, gold = mat(DARK, metal=0.6), mat(PEARL, panels=0.14), mat(GOLD, metal=0.8, rough=0.3)
    for i in range(3):
        a = math.pi / 2 + i * math.tau / 3
        c, s = math.cos(a), math.sin(a)
        turn = lambda p: [(u * c - v * s, u * s + v * c) for u, v in p]
        prism(turn([(0.20, -0.16), (0.52, -0.38), (0.80, -0.30), (0.86, -0.12), (0.86, 0.12), (0.80, 0.30), (0.52, 0.38), (0.20, 0.16)]), 0.08, 0.30, hull, 0.05, 0.05)
        prism(turn([(0.46, -0.24), (0.72, -0.22), (0.76, 0), (0.72, 0.22), (0.46, 0.24)]), 0.27, 0.34, mat(SLATE, panels=0.1), 0.02)
        box(0.665 * c, 0.665 * s, 0.045, 0.30, 0.33, 0.375, mat(CYAN, 1.0), 0.02, a)
        for k in (0.50, 0.56):
            box(k * c, k * s, 0.02, 0.34, 0.33, 0.36, dark, 0.004, a)
        b = a + math.pi / 3
        box(0.46 * math.cos(b), 0.46 * math.sin(b), 0.34, 0.09, 0.1, 0.24, dark, 0.02, b)
        ball(0.63 * math.cos(b), 0.63 * math.sin(b), 0.2, 0.045, mat(CYAN, 1.0))
    cyl(0, 0, 0.33, 0.1, 0.42, dark, 0.03)
    ring(0, 0, 0.30, 0.05, 0.44, gold)
    ring(0, 0, 0.215, 0.022, 0.47, mat(CYAN, 1.0))
    ball(0, 0, 0.43, 0.17, mat((0.70, 0.92, 1.0), 1.0), 0.7)


def barge():
    hull, white, gold, dark = mat(SLATE, panels=0.15), mat(PEARL, panels=0.15), mat(GOLD, metal=0.8, rough=0.3), mat(DARK, metal=0.6)
    for y in (0.62, -0.42):
        both(lambda s: box(s * 0.60, y, 0.22, 0.12, 0.1, 0.24, dark, 0.02))
        both(lambda s: fan(s * 0.755, y, 0.165, CYAN))
    loft([(-1.13, 0.18, 0.18, 0.10), (-1.02, 0.36, 0.20, 0.16), (-0.72, 0.52, 0.22, 0.20), (0.80, 0.54, 0.22, 0.20), (1.08, 0.40, 0.21, 0.16), (1.18, 0.22, 0.2, 0.10)], hull, 0, 0.45)
    prism([(-0.27, -0.74), (0.27, -0.74), (0.30, 0.12), (0.20, 0.26), (-0.20, 0.26), (-0.30, 0.12)], 0.36, 0.62, white, 0.05, 0.10)
    loft([(-0.76, 0.17, 0.5, 0.05), (-0.66, 0.20, 0.56, 0.08), (-0.52, 0.18, 0.60, 0.05)], glass((0.01, 0.10, 0.20)), 0, 0.6)
    for k in range(5):
        box(0, -0.30 + k * 0.08, 0.30, 0.03, 0.60, 0.66, dark, 0.006)
    cyl(0, 0.62, 0.29, 0.36, 0.48, dark, 0.02)
    ring(0, 0.62, 0.25, 0.04, 0.50, gold)
    ball(0, 0.62, 0.48, 0.15, mat(LAMP, 1.0), 0.6)
    both(lambda s: box(s * 0.40, 0.72, 0.07, 0.44, 0.38, 0.50, gold, 0.015))
    both(lambda s: box(s * 0.40, -0.20, 0.05, 0.80, 0.38, 0.45, white, 0.01))
    both(lambda s: loft([(-1.22, 0.05, 0.2, 0.05), (-0.90, 0.055, 0.22, 0.055)], dark, s * 0.16))
    both(lambda s: ball(s * 0.38, -0.92, 0.32, 0.035, mat((1, 0.1, 0.05), 1.0)))


def tower():
    dark, white, gold = mat(DARK, metal=0.5), mat(PEARL, panels=0.14), mat(GOLD, metal=0.8, rough=0.3)
    oct_ = [(0.84 * math.cos(math.pi / 8 + i * math.pi / 4), 0.84 * math.sin(math.pi / 8 + i * math.pi / 4)) for i in range(8)]
    prism(oct_, 0, 0.18, mat(SLATE, panels=0.17), 0.05, 0.03)
    for i in range(8):
        a = i * math.pi / 4
        box(0.67 * math.cos(a), 0.67 * math.sin(a), 0.28, 0.13 if i % 2 else 0.19, 0.12, 0.36, white if i % 2 else gold, 0.03, a)
    cyl(0, 0, 0.55, 0.14, 0.32, dark, 0.03)
    for r, z in ((0.50, 0.34), (0.38, 0.44), (0.27, 0.54)):
        ring(0, 0, r, 0.055, z, mat((0.34, 0.38, 0.45), metal=0.8, rough=0.28))
        ring(0, 0, r - 0.062, 0.018, z + 0.02, mat(CYAN, 1.0))
    ball(0, 0, 0.56, 0.18, mat((0.55, 0.90, 1.0), 1.0))


def stack():
    dark, st = mat(DARK, metal=0.5), mat((0.19, 0.18, 0.185), panels=0.15)
    oct_ = [(0.80 * math.cos(math.pi / 8 + i * math.pi / 4), 0.80 * math.sin(math.pi / 8 + i * math.pi / 4)) for i in range(8)]
    prism(oct_, 0, 0.18, mat((0.10, 0.095, 0.10), panels=0.16), 0.05, 0.03)
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        box(0.58 * math.cos(a), 0.58 * math.sin(a), 0.48, 0.13, 0.12, 0.42, st, 0.03, a)
        b = i * math.pi / 2
        box(0.60 * math.cos(b), 0.60 * math.sin(b), 0.14, 0.26, 0.14, 0.26, mat(RUST, metal=0.4), 0.02, b)
    cyl(0, 0, 0.46, 0.14, 0.50, st, 0.05, 48, 0.08)
    ring(0, 0, 0.37, 0.06, 0.58, mat((0.24, 0.22, 0.21), metal=0.8, rough=0.35))
    cyl(0, 0, 0.32, 0.48, 0.52, dark, 0)
    ball(0, 0, 0.44, 0.27, mat(HOT, 1.0), 0.5)
    for i in range(3):
        box(0, 0, 0.62, 0.028, 0.60, 0.63, dark, 0.006, i * math.pi / 3)


def socket(base, claw, n, lens, tint, sides=12, r=0.90, rings=(0.60,), claw_r=0.70, start=0.0, metal=GREY):
    """Punto debole dei boss: basamento, ganasce, anelli accesi e lente al centro."""
    cyl(0, 0, r, 0, 0.20, mat(base, panels=0.16), 0.04, sides)
    cyl(0, 0, r * 0.80, 0.18, 0.25, mat(DARK, metal=0.5), 0.02)
    for i in range(n):
        a = start + i / n * math.tau
        w = 0.62 / n + 0.02
        p = [(q * math.cos(a + d), q * math.sin(a + d)) for q, d in ((r * 0.55, -w), (r * 0.97, -w * 0.9), (r * 0.97, w * 0.9), (r * 0.55, w))]
        prism(p, 0.18, 0.46, mat(claw, metal=0.3), 0.035, 0.05)
        box(r * claw_r * math.cos(a), r * claw_r * math.sin(a), 0.16, 0.05, 0.44, 0.49, mat(DARK), 0.01, a)
    for q in rings:
        ring(0, 0, r * q, 0.045, 0.33, mat(tint, 1.0))
        ring(0, 0, r * q - 0.085, 0.032, 0.36, mat(metal, metal=0.8, rough=0.3))
    ball(0, 0, 0.36, lens, mat(tint, 1.0), 0.8)


def iris(petal, base, tint, n=6, hub=GREY, alt=None):
    """Nucleo chiuso: petali corazzati attorno a uno spioncino."""
    cyl(0, 0, 0.90, 0, 0.2, mat(base, panels=0.17), 0.04)
    ring(0, 0, 0.83, 0.035, 0.22, mat(hub, metal=0.8, rough=0.3))
    w = math.tau / n
    for i in range(n):
        a = i * w
        p = [(q * math.cos(a + d), q * math.sin(a + d)) for q, d in ((0.17, 0.10), (0.75, 0.03), (0.77, w * 0.5), (0.75, w - 0.09), (0.17, w - 0.2))]
        prism(p, 0.18, 0.40 + 0.04 * (i % 2), mat(alt if alt and i % 2 else petal, metal=0.3, panels=0.24), 0.03, 0.03)
        b = a + w * 0.48
        box(0.58 * math.cos(b), 0.58 * math.sin(b), 0.05, 0.20, 0.42, 0.465, mat(DARK), 0.01, b)
    ring(0, 0, 0.17, 0.045, 0.46, mat(hub, metal=0.8, rough=0.3))
    ball(0, 0, 0.42, 0.13, mat(tint, 1.0), 0.6)


def wreck(base, bits, tint):
    """Punto debole distrutto: cratere annerito, lamiere e braci."""
    rng = np.random.default_rng(4)
    cyl(0, 0, 0.90, 0, 0.18, mat(base, panels=0.16), 0.04, 12)
    ring(0, 0, 0.66, 0.07, 0.18, mat((0.07, 0.07, 0.075), metal=0.6))
    cyl(0, 0, 0.60, 0.16, 0.20, mat((0.012, 0.012, 0.014)), 0)
    for _ in range(34):
        a, q = rng.uniform(0, math.tau), rng.uniform(0.05, 0.62)
        box(q * math.cos(a), q * math.sin(a), rng.uniform(0.08, 0.34), rng.uniform(0.03, 0.12), 0.18, rng.uniform(0.24, 0.5), mat(bits if rng.random() < 0.45 else DARK, metal=0.5), 0.01, rng.uniform(0, 3))
    for _ in range(9):
        a, q = rng.uniform(0, math.tau), rng.uniform(0.1, 0.5)
        ball(q * math.cos(a), q * math.sin(a), 0.36, 0.03, mat(tint, 1.0))


def small(fn):
    """I generatori della Corona stanno in un riquadro da 120 px: stesso modello, scala 0,6."""
    import bpy

    def build():
        fn()
        for o in bpy.context.scene.objects:
            o.scale = tuple(v * 0.6 for v in o.scale)
            o.location = tuple(v * 0.6 for v in o.location)

    return build


def melt():
    """Crogiolo aperto: metallo fuso sotto tre travi."""
    cyl(0, 0, 0.90, 0, 0.24, mat((0.10, 0.095, 0.10), panels=0.16), 0.04)
    ring(0, 0, 0.78, 0.10, 0.28, mat((0.26, 0.24, 0.23), metal=0.7, rough=0.35))
    cyl(0, 0, 0.70, 0.18, 0.22, mat((0.9, 0.10, 0.01), 1.0), 0)
    ball(0, 0, 0.16, 0.62, mat((1.0, 0.36, 0.03), 1.0), 0.35)
    ball(0, 0, 0.30, 0.30, mat((1.0, 0.72, 0.22), 1.0), 0.6)
    for i in range(3):
        a = 0.2 + i * math.tau / 3
        box(0.52 * math.cos(a), 0.52 * math.sin(a), 0.52, 0.10, 0.40, 0.52, mat(DARK, metal=0.6), 0.02, a)
        box(0.80 * math.cos(a), 0.80 * math.sin(a), 0.14, 0.24, 0.2, 0.54, mat(RUST, metal=0.4), 0.03, a)


YOLK = (1.0, 0.50, 0.04)
MAGENTA = (0.85, 0.16, 1.0)
AZURE = (0.05, 0.50, 1.0)
SPRITES = {
    "boss_gen": (lambda: socket(SLATE, WHITE, 4, 0.27, YOLK, start=math.pi / 4), 192, 192),
    "boss_gen_dead": (lambda: wreck(SLATE, (0.30, 0.34, 0.40), HOT), 192, 192),
    "boss_core": (lambda: iris(PEARL, SLATE, MAGENTA), 192, 192),
    "boss_core_open": (lambda: socket(SLATE, PEARL, 6, 0.36, MAGENTA, 48, rings=(0.68,)), 192, 192),
    "reactor": (lambda: socket((0.09, 0.07, 0.05), (0.40, 0.33, 0.25), 8, 0.34, YOLK, 48, rings=(0.66,)), 192, 192),
    "cru_core": (lambda: iris((0.30, 0.29, 0.29), (0.05, 0.05, 0.055), YOLK, 8, GOLD, RUST), 188, 188),
    "cru_pot": (melt, 188, 188),
    "cru_stack": (lambda: socket((0.07, 0.07, 0.075), (0.30, 0.29, 0.30), 6, 0.30, VIOLET, rings=(0.62, 0.50)), 188, 188),
    "cru_stack_dead": (lambda: wreck((0.07, 0.07, 0.075), RUST, HOT), 188, 188),
    "cor_core": (lambda: socket(SLATE, PEARL, 8, 0.36, AZURE, 48, rings=(0.68,), metal=GOLD), 188, 188),
    "cor_core_shut": (lambda: iris(PEARL, SLATE, (0.5, 0.8, 1.0), 6, GOLD), 188, 188),
    "cor_gen_low": (small(lambda: socket(SLATE, PEARL, 4, 0.42, YOLK, 8, rings=(), start=math.pi / 4)), 120, 120),
    "cor_gen_high": (small(lambda: socket(SLATE, PEARL, 4, 0.42, MAGENTA, 8, rings=(), start=math.pi / 4)), 120, 120),
    "cor_gen_dead": (small(lambda: wreck(SLATE, PEARL, HOT)), 120, 120),
    "interceptor": (interceptor, 238, 242),
    "drone": (drone, 200, 215),
    "hauler": (lambda: airlifter((0.24, 0.23, 0.23), RUST, HOT), 186, 296),
    "tender": (lambda: airlifter((0.36, 0.41, 0.49), GOLD, CYAN), 186, 296),
    "bomber": (bomber, 316, 250),
    "twin": (twin, 198, 190),
    "tank": (tank, 130, 186),
    "tank_gun": (tank_gun, 80, 170),
    "isle0": (lambda: isle(1), 170, 170),
    "isle1": (lambda: isle(2), 170, 170),
    "isle2": (lambda: isle(3), 170, 170),
    "shielder": (shielder, 184, 184),
    "barge": (barge, 190, 246),
    "tower": (tower, 180, 180),
    "stack": (stack, 170, 170),
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for n in sys.argv[1:] or SPRITES:
        render(n, SPRITES)
        print("ok", n)
