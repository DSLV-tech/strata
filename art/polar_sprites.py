"""Sprite prerenderizzati del Livello III (Fronte Polare).

Uso: python3 art/polar_sprites.py [nome ...]   (richiede `pip install bpy pillow scipy`)
Vista ortografica dall'alto, sole in alto a sinistra: stessa luce degli altri livelli.
Scala: 100 px = 1 unita' Blender. L'asse Y punta in alto nello sprite.
"""
import math
import os
import sys

import bpy
import numpy as np
from PIL import Image
from scipy import ndimage

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")
PX = 100

NAVY = (0.030, 0.050, 0.085)
STEEL = (0.10, 0.155, 0.22)
PLATE = (0.20, 0.29, 0.37)
SNOW = (0.46, 0.56, 0.63)
RED = (0.62, 0.035, 0.03)
YELLOW = (0.85, 0.52, 0.02)
CYAN = (0.03, 0.62, 0.95)
VIOLET = (0.62, 0.20, 1.0)
MINT = (0.15, 1.0, 0.62)

_mats: dict = {}


def mat(color, glow=0.0, rough=0.45, metal=0.25, panels=0.0):
    """Metallo verniciato e vissuto: macchie, sporco negli incavi, spigoli consumati, giunti appena incisi.
    Con `glow` diventa una lente: centro acceso e bordo saturo, mai un disco piatto."""
    key = (color, glow, rough, metal, panels)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new("m%d" % len(_mats))
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    new, link = nt.nodes.new, nt.links.new

    def math_(op, x, y):
        n = new("ShaderNodeMath")
        n.operation = op
        n.use_clamp = True
        for i, v in enumerate((x, y)):
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                link(v, n.inputs[i])
        return n.outputs[0]

    def blend(kind, fac, x, y):
        n = new("ShaderNodeMixRGB")
        n.blend_type = kind
        for i, v in enumerate((fac, x, y)):
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            elif isinstance(v, tuple):
                n.inputs[i].default_value = (*v[:3], 1)
            else:
                link(v, n.inputs[i])
        return n.outputs[0]

    def ramp(v, lo, hi):
        n = new("ShaderNodeMapRange")
        n.clamp = True
        link(v, n.inputs[0])
        n.inputs[1].default_value, n.inputs[2].default_value = lo, hi
        return n.outputs[0]

    geo = new("ShaderNodeNewGeometry")
    if glow:
        # faccia rivolta alla camera = cuore caldo; di taglio = bordo scuro
        sep = new("ShaderNodeSeparateXYZ")
        link(geo.outputs["Normal"], sep.inputs[0])
        k = ramp(sep.outputs[2], 0.35, 1.0)
        hot = tuple(c * 0.55 + 0.45 for c in color)
        col = blend("MIX", math_("POWER", k, 5.0), tuple(c * 0.45 for c in color), hot)
        b.inputs["Base Color"].default_value = (*(c * 0.3 for c in color), 1)
        b.inputs["Roughness"].default_value = 0.12
        link(col, b.inputs["Emission Color"])
        b.inputs["Emission Strength"].default_value = min(glow, 1.0) * 0.85
        _mats[key] = m
        return m

    def noise(scale, detail, stretch=(1, 1, 1)):
        mp = new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = stretch
        link(geo.outputs["Position"], mp.inputs["Vector"])
        n = new("ShaderNodeTexNoise")
        link(mp.outputs["Vector"], n.inputs["Vector"])
        n.inputs["Scale"].default_value, n.inputs["Detail"].default_value = scale, detail
        return next(o for o in n.outputs if o.name in ("Fac", "Factor"))

    c = color
    if panels:
        obj = new("ShaderNodeTexCoord")
        mp = new("ShaderNodeMapping")
        mp.inputs["Location"].default_value = (0.17, 0.09, 0)
        br = new("ShaderNodeTexBrick")
        br.offset, br.squash, br.squash_frequency = 0.5, 0.7, 2
        for name, v in (("Scale", 1), ("Brick Width", panels * 3.1), ("Row Height", panels * 1.9), ("Mortar Size", 0.006), ("Mortar Smooth", 0.4)):
            br.inputs[name].default_value = v
        br.inputs["Color1"].default_value = (1.08, 1.08, 1.08, 1)
        br.inputs["Color2"].default_value = (0.86, 0.87, 0.90, 1)
        br.inputs["Mortar"].default_value = (0.5, 0.5, 0.53, 1)
        link(obj.outputs["Object"], mp.inputs["Vector"])
        link(mp.outputs["Vector"], br.inputs["Vector"])
        c = blend("MULTIPLY", 1.0, c, br.outputs["Color"])
    # macchie larghe e colature lungo il senso di marcia
    c = blend("MULTIPLY", ramp(noise(2.2, 6), 0.42, 0.72), c, (0.66, 0.65, 0.66))
    c = blend("MULTIPLY", ramp(noise(5.0, 5, (1.6, 0.22, 1)), 0.52, 0.72), c, (0.60, 0.57, 0.54))
    ao = new("ShaderNodeAmbientOcclusion")
    ao.samples, ao.inputs["Distance"].default_value = 8, 0.16
    c = blend("MULTIPLY", ramp(ao.outputs["AO"], 0.92, 0.35), c, (0.24, 0.22, 0.22))
    # spigoli: dove la normale smussata si stacca da quella vera la vernice e' saltata
    bv = new("ShaderNodeBevel")
    bv.samples, bv.inputs["Radius"].default_value = 6, 0.035
    dot = new("ShaderNodeVectorMath")
    dot.operation = "DOT_PRODUCT"
    link(bv.outputs[0], dot.inputs[0])
    link(geo.outputs["Normal"], dot.inputs[1])
    worn = math_("MULTIPLY", ramp(dot.outputs["Value"], 0.995, 0.90), ramp(noise(9.0, 6), 0.40, 0.58))
    lum = sum(color) / 3
    c = blend("MIX", math_("MULTIPLY", worn, 0.8), c, tuple(min(1, x * 0.6 + lum * 0.5 + 0.16) for x in color))
    link(c, b.inputs["Base Color"])
    r = new("ShaderNodeMapRange")
    link(noise(7.0, 5), r.inputs[0])
    r.inputs[3].default_value, r.inputs[4].default_value = max(0.08, rough - 0.16), min(1, rough + 0.24)
    link(r.outputs[0], b.inputs["Roughness"])
    b.inputs["Metallic"].default_value = metal
    bump = new("ShaderNodeBump")
    bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = 0.10, 0.02
    link(noise(16.0, 4), bump.inputs["Height"])
    link(bump.outputs[0], b.inputs["Normal"])
    _mats[key] = m
    return m


def finish(o, m, bevel):
    o.data.materials.append(m)
    if bevel:
        b = o.modifiers.new("b", "BEVEL")
        b.width = bevel
        b.segments = 3
        b.limit_method = "ANGLE"
        b.angle_limit = math.radians(28)
    return o


def prism(pts, z0, z1, m, bevel=0.04, inset=0.0):
    """Poligono estruso; inset restringe la faccia superiore."""
    n = len(pts)
    cx, cy = sum(p[0] for p in pts) / n, sum(p[1] for p in pts) / n
    top = [(cx + (x - cx) * (1 - inset), cy + (y - cy) * (1 - inset)) for x, y in pts]
    v = [(x, y, z0) for x, y in pts] + [(x, y, z1) for x, y in top]
    area = sum(pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1] for i in range(n))
    f = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    if area < 0:
        f = [t[::-1] for t in f]
    me = bpy.data.meshes.new("p")
    me.from_pydata(v, [], f)
    o = bpy.data.objects.new("p", me)
    bpy.context.collection.objects.link(o)
    return finish(o, m, bevel)


def box(x, y, w, h, z0, z1, m, bevel=0.03, rot=0.0, inset=0.0):
    c, s = math.cos(rot), math.sin(rot)
    q = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    return prism([(x + a * c - b * s, y + a * s + b * c) for a, b in q], z0, z1, m, bevel, inset)


def cyl(x, y, r, z0, z1, m, bevel=0.03, n=48, inset=0.0):
    return prism([(x + r * math.cos(i / n * math.tau), y + r * math.sin(i / n * math.tau)) for i in range(n)], z0, z1, m, bevel, inset)


def ball(x, y, z, r, m, flat=1.0):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=(x, y, z), segments=48, ring_count=24)
    o = bpy.context.object
    o.scale.z = flat
    bpy.ops.object.shade_smooth()
    return finish(o, m, 0)


def ring(x, y, r, t, z, m):
    bpy.ops.mesh.primitive_torus_add(location=(x, y, z), major_radius=r, minor_radius=t, major_segments=72, minor_segments=14)
    bpy.ops.object.shade_smooth()
    return finish(bpy.context.object, m, 0)


def hazard(x, y, r0, r1, z, n=16):
    """Anello giallo e nero: e' il segno che tutti i nemici usano per i punti sensibili."""
    for i in range(n * 2):
        a0, a1 = i / (2 * n) * math.tau, (i + 1) / (2 * n) * math.tau
        pts = [(x + r * math.cos(a), y + r * math.sin(a)) for r, a in ((r0, a0), (r1, a0), (r1, a1), (r0, a1))]
        prism(pts, z, z + 0.05, mat(YELLOW if i % 2 else (0.015, 0.02, 0.03), metal=0), 0)


def both(fn):
    for s in (-1, 1):
        fn(s)


def text(s, x, y, z, size, m):
    c = bpy.data.curves.new("t", "FONT")
    c.body, c.size, c.align_x, c.align_y, c.extrude = s, size, "CENTER", "CENTER", 0.006
    o = bpy.data.objects.new("t", c)
    o.location = (x, y, z)
    bpy.context.collection.objects.link(o)
    c.materials.append(m)


# ------------------------------------------------------------------ modelli

def leviathan():
    hull = mat(STEEL, panels=0.34)
    deck = mat(PLATE, panels=0.27)
    dark = mat(NAVY, panels=0.2)
    white = mat(SNOW, metal=0.05, panels=0.42)
    red = mat(RED, metal=0.05)
    half = [(0, -1.98), (0.42, -1.80), (0.95, -1.18), (1.75, -0.98), (2.35, -1.36), (3.10, -1.42), (3.85, -1.02), (4.28, -0.15),
            (4.20, 0.62), (3.62, 1.12), (2.70, 1.32), (1.75, 1.10), (1.18, 1.50), (0.55, 1.92), (0, 1.98)]
    outline = half + [(-x, y) for x, y in half[-2:0:-1]]
    prism(outline, 0, 0.42, hull, 0.12, 0.05)

    def side(s):
        m = lambda pts: [(s * x, y) for x, y in pts]
        # corazza bianca d'attacco, pinna caudale, coste dello scafo
        prism(m([(0.98, -1.06), (1.75, -0.86), (1.62, -0.30), (0.98, -0.42)]), 0.36, 0.66, white, 0.05, 0.08)
        prism(m([(3.72, -0.92), (4.16, -0.12), (4.08, 0.50), (3.80, 0.42), (3.78, -0.2), (3.50, -0.78)]), 0.36, 0.68, white, 0.04, 0.05)
        prism(m([(0.98, 0.50), (1.66, 0.42), (1.72, 0.98), (1.12, 1.30)]), 0.36, 0.62, deck, 0.05, 0.08)
        prism(m([(0.62, 1.10), (0.98, 1.36), (0.60, 1.74), (0.34, 1.70)]), 0.36, 0.74, dark, 0.04, 0.1)
        for i in range(5):
            box(s * (1.18 + i * 0.12), 0.80, 0.055, 0.42, 0.6, 0.72, mat(NAVY), 0.015)
        # alloggiamento della bobina
        cyl(s * 2.72, -0.05, 1.02, 0.36, 0.60, dark, 0.05)
        ring(s * 2.72, -0.05, 0.99, 0.055, 0.62, mat(SNOW, rough=0.3))
        hazard(s * 2.72, -0.05, 0.80, 0.93, 0.585, 18)
        for a in (0.6, 2.54, 3.75, 5.67):
            box(s * 2.72 + 1.06 * math.cos(a), -0.05 + 1.06 * math.sin(a), 0.34, 0.22, 0.4, 0.78, deck, 0.03, a)
        # tubi lanciasiluri a prua
        for k in (2.42, 2.72, 3.02):
            box(s * k, -1.38, 0.17, 0.52, 0.30, 0.52, mat(NAVY), 0.05)
            cyl(s * k, -1.66, 0.075, 0.30, 0.54, red, 0.02)
        # rostri rompighiaccio
        prism(m([(0.44, -1.78), (0.90, -1.20), (0.62, -1.06), (0.30, -1.50)]), 0.36, 0.80, white, 0.03, 0.12)
        prism(m([(1.22, -1.04), (1.50, -1.42), (1.62, -0.98)]), 0.2, 0.5, red, 0.02, 0.1)
        box(s * 1.98, 0.98, 0.52, 0.12, 0.36, 0.52, red, 0.02, -s * 0.12)
        for x, y in ((1.86, 0.30), (1.80, -0.12), (1.86, -0.52)):
            ball(s * x, y, 0.5, 0.055, mat(CYAN, 1.6))
        for x, y in ((3.55, 0.98), (4.12, -0.42), (0.55, 1.80)):
            ball(s * x, y, 0.46, 0.06, mat(RED, 1.6))
        # riflettore
        cyl(s * 1.34, 0.18, 0.21, 0.4, 0.78, dark)
        ball(s * 1.34, 0.18, 0.76, 0.155, mat(CYAN, 1.5), 0.5)

    both(side)
    # dorso e pozzo del nucleo
    prism([(-0.88, -0.9), (0, -1.5), (0.88, -0.9), (0.98, 0.5), (0.6, 1.06), (-0.6, 1.06), (-0.98, 0.5)], 0.38, 0.70, deck, 0.08, 0.06)
    cyl(0, -0.10, 0.86, 0.6, 0.80, dark, 0.05)
    ring(0, -0.10, 0.83, 0.05, 0.82, mat(SNOW, rough=0.3))
    hazard(0, -0.10, 0.66, 0.78, 0.79, 16)
    # torre
    prism([(-0.34, 0.98), (0.34, 0.98), (0.24, 1.74), (-0.24, 1.74)], 0.6, 1.15, white, 0.07, 0.14)
    box(0, 1.10, 0.40, 0.07, 1.1, 1.19, mat(CYAN, 1.5), 0.02)
    cyl(0.05, 1.48, 0.07, 1.1, 1.5, dark, 0.02)
    text("LV-09", 0, -1.28, 0.71, 0.26, mat(SNOW, 0.6, metal=0))


def coil(dead=False):
    dark = mat(NAVY, panels=0.16)
    cyl(0, 0, 0.90, 0, 0.22, dark, 0.04, 12)
    if dead:
        rng = np.random.default_rng(9)
        for _ in range(26):
            a, r = rng.uniform(0, math.tau), rng.uniform(0, 0.62)
            box(r * math.cos(a), r * math.sin(a), rng.uniform(0.08, 0.3), rng.uniform(0.05, 0.16), 0.2, rng.uniform(0.3, 0.6), mat(NAVY if rng.random() < 0.6 else STEEL), 0.015, rng.uniform(0, 3))
        for _ in range(7):
            a, r = rng.uniform(0, math.tau), rng.uniform(0.1, 0.5)
            ball(r * math.cos(a), r * math.sin(a), 0.4, 0.035, mat(VIOLET, 1.8))
        return
    for i in range(6):
        a = i / 6 * math.tau
        box(0.66 * math.cos(a), 0.66 * math.sin(a), 0.42, 0.18, 0.2, 0.46, mat(SNOW, metal=0.05), 0.04, a)
    for r, z in ((0.56, 0.36), (0.44, 0.48), (0.32, 0.6)):
        ring(0, 0, r, 0.062, z, mat((0.55, 0.20, 0.05), rough=0.25, metal=0.9))
        ring(0, 0, r - 0.06, 0.022, z + 0.02, mat(VIOLET, 1.6))
    ball(0, 0, 0.72, 0.21, mat((0.80, 0.55, 1.0), 1.3))


def core(open_=True):
    dark = mat(NAVY, panels=0.17)
    cyl(0, 0, 0.90, 0, 0.2, dark, 0.04)
    if not open_:
        # iride a sei petali serrata dal ghiaccio
        for i in range(6):
            a = i / 6 * math.tau
            p = [(0.13 * math.cos(a), 0.13 * math.sin(a)), (0.74 * math.cos(a - 0.08), 0.74 * math.sin(a - 0.08)), (0.74 * math.cos(a + 0.9), 0.74 * math.sin(a + 0.9)), (0.13 * math.cos(a + 1.0), 0.13 * math.sin(a + 1.0))]
            prism(p, 0.18, 0.42 + 0.03 * (i % 2), mat(SNOW, metal=0.05, panels=0.3), 0.03, 0.03)
        ring(0, 0, 0.15, 0.03, 0.45, mat(CYAN, 1.5))
        return
    for i in range(8):
        a = i / 8 * math.tau
        p = [(r * math.cos(a + d), r * math.sin(a + d)) for r, d in ((0.52, -0.1), (0.88, -0.17), (0.88, 0.17), (0.52, 0.1))]
        prism(p, 0.18, 0.52, mat(PLATE), 0.03, 0.08)
    ring(0, 0, 0.60, 0.05, 0.34, mat(MINT, 1.0))
    ring(0, 0, 0.45, 0.03, 0.40, mat(SNOW, rough=0.25))
    # cristallo sfaccettato
    for k, (r, z) in enumerate(((0.40, 0.55), (0.29, 0.75), (0.16, 0.9))):
        cyl(0, 0, r, 0.25, z, mat(((0.10, 0.62, 0.62), (0.30, 0.95, 0.85), (0.85, 1.0, 0.98))[k], (0.5, 0.8, 1.4)[k], rough=0.15), 0.03, 6, 0.12)


def submarine():
    hull, white, dark = mat(STEEL, panels=0.17), mat(SNOW, metal=0.05, panels=0.24), mat(NAVY)
    pts = [(0, -1.60), (0.18, -1.52), (0.33, -1.26), (0.39, -0.85), (0.39, 0.55), (0.31, 1.05), (0.14, 1.48), (0, 1.58)]
    prism(pts + [(-x, y) for x, y in pts[-2:0:-1]], 0, 0.42, hull, 0.15, 0.10)
    pts = [(0, -1.44), (0.13, -1.34), (0.21, -1.10), (0.21, -0.72), (0, -0.62)]
    prism(pts + [(-x, y) for x, y in pts[-2:0:-1]], 0.36, 0.53, white, 0.04, 0.08)
    both(lambda s: prism([(s * 0.12, 1.18), (s * 0.55, 1.36), (s * 0.55, 1.54), (s * 0.12, 1.42)], 0.1, 0.3, mat(RED, metal=0.05), 0.03))
    both(lambda s: prism([(s * 0.36, -0.55), (s * 0.60, -0.42), (s * 0.60, -0.24), (s * 0.36, -0.22)], 0.1, 0.28, mat(RED, metal=0.05), 0.03))
    prism([(-0.15, -0.36), (0.15, -0.36), (0.18, 0.12), (0.09, 0.40), (-0.09, 0.40), (-0.18, 0.12)], 0.38, 0.92, white, 0.05, 0.1)
    box(0, -0.30, 0.18, 0.05, 0.85, 0.95, mat(CYAN, 1.6), 0.01)
    cyl(0, 0.08, 0.05, 0.85, 1.1, dark, 0.01)
    for y in (0.58, 0.80, 1.02):
        both(lambda s: cyl(s * 0.12, y, 0.075, 0.36, 0.46, mat(YELLOW, metal=0), 0.015))
    cyl(0, -0.92, 0.10, 0.5, 0.58, mat(RED, 1.2, metal=0), 0.02)


def heli():
    """Versione artica dell'elicottero: il rotore lo disegna il gioco."""
    hull, white, dark = mat(STEEL, panels=0.13), mat(SNOW, metal=0.05, panels=0.2), mat(NAVY)
    pts = [(0, -1.02), (0.12, -0.96), (0.22, -0.72), (0.27, -0.30), (0.25, 0.16), (0.10, 0.52), (0.055, 1.18), (0, 1.22)]
    prism(pts + [(-x, y) for x, y in pts[-2:0:-1]], 0, 0.36, white, 0.08, 0.10)
    prism([(-0.17, -0.30), (0.17, -0.30), (0.15, 0.30), (-0.15, 0.30)], 0.3, 0.58, hull, 0.06, 0.12)
    prism([(0, -0.96), (0.11, -0.82), (0.13, -0.50), (0, -0.42), (-0.13, -0.50), (-0.11, -0.82)], 0.3, 0.46, mat((0.02, 0.22, 0.32), 0.25, rough=0.12), 0.05, 0.12)
    cyl(0, 0.0, 0.10, 0.55, 0.72, dark, 0.02)

    def side(s):
        prism([(s * 0.22, -0.16), (s * 0.66, -0.06), (s * 0.66, 0.14), (s * 0.22, 0.14)], 0.12, 0.26, hull, 0.03)
        box(s * 0.60, 0.02, 0.13, 0.42, 0.06, 0.34, mat(RED, metal=0.05), 0.04)
        box(s * 0.40, -0.02, 0.10, 0.36, 0.04, 0.24, dark, 0.03)
        prism([(s * 0.03, 1.06), (s * 0.32, 1.12), (s * 0.32, 1.24), (s * 0.03, 1.22)], 0.12, 0.24, mat(RED, metal=0.05), 0.02)
        box(s * 0.05, -1.10, 0.05, 0.32, 0.05, 0.16, dark, 0.015)
        ball(s * 0.66, 0.24, 0.2, 0.035, mat(CYAN, 1.6))

    both(side)
    box(0.05, 1.12, 0.05, 0.30, 0.2, 0.55, mat(RED, metal=0.05), 0.02)


def pylon():
    cyl(0, 0, 0.80, 0, 0.18, mat(PLATE, panels=0.2), 0.05, 8)
    hazard(0, 0, 0.55, 0.69, 0.17, 12)
    for i in range(4):
        a = (i + 0.5) / 4 * math.tau
        box(0.66 * math.cos(a), 0.66 * math.sin(a), 0.44, 0.20, 0.05, 0.36, mat(SNOW, metal=0.05), 0.04, a)
    for r, z in ((0.44, 0.34), (0.34, 0.5), (0.24, 0.66)):
        ring(0, 0, r, 0.07, z, mat((0.55, 0.20, 0.05), rough=0.25, metal=0.9))
    ball(0, 0, 0.8, 0.19, mat((0.35, 0.70, 1.0), 1.4))


def mine():
    for i in range(8):
        a = i / 8 * math.tau
        p = [(r * math.cos(a + d), r * math.sin(a + d)) for r, d in ((0.42, -0.17), (0.80, 0), (0.42, 0.17))]
        prism(p, 0.24, 0.42, mat(RED if i % 2 else SNOW, metal=0.05), 0.02)
    ball(0, 0, 0.3, 0.53, mat(STEEL, panels=0.17), 0.8)
    ring(0, 0, 0.40, 0.045, 0.62, mat(SNOW, rough=0.3))
    cyl(0, 0, 0.26, 0.5, 0.76, mat(NAVY), 0.03)
    ball(0, 0, 0.76, 0.17, mat((1.0, 0.12, 0.70), 1.4), 0.6)


def loft(sections, m, x=0.0, squash=1.0, n=28):
    """Fusoliera curva: sezioni ellittiche (y, mezza larghezza, quota, mezza altezza) dalla prua alla coda."""
    v, f = [], []
    for y, w, z, h in sections:
        for i in range(n):
            a = i / n * math.tau
            c, k = math.cos(a), math.sin(a)
            e = squash
            v.append((x + w * math.copysign(abs(c) ** e, c), y, z + h * math.copysign(abs(k) ** e, k)))
    for j in range(len(sections) - 1):
        for i in range(n):
            q = (j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i)
            f.append(q[::-1])
    f += [tuple(range(n)), tuple(range((len(sections) - 1) * n, len(sections) * n))[::-1]]
    me = bpy.data.meshes.new("l")
    me.from_pydata(v, [], f)
    me.update()
    for p in me.polygons:
        p.use_smooth = len(p.vertices) == 4
    o = bpy.data.objects.new("l", me)
    bpy.context.collection.objects.link(o)
    sub = o.modifiers.new("s", "SUBSURF")
    sub.levels = sub.render_levels = 2
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    o.select_set(False)
    return finish(o, m, 0)


SPRITES = {
    "lev_hull": (leviathan, 900, 420),
    "lev_coil": (coil, 192, 192),
    "lev_coil_dead": (lambda: coil(True), 192, 192),
    "lev_core": (core, 192, 192),
    "lev_core_shut": (lambda: core(False), 192, 192),
    "sub": (submarine, 132, 332),
    "heli": (heli, 148, 276),
    "pylon": (pylon, 176, 176),
    "mine": (mine, 176, 176),
}


def render(name, sprites=None, out=OUT):
    fn, w, h = (sprites or SPRITES)[name]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()
    sc = bpy.context.scene
    fn()
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = max(w, h) / PX
    cam.location = (0, 0, 10)
    sc.collection.objects.link(cam)
    sc.camera = cam
    for rot, energy, color, angle in (((0.75, 0, 0.72), 3.3, (1, 0.96, 0.92), 0.05), ((-0.9, 0, 0.9), 0.9, (0.55, 0.75, 1), 0.6)):
        l = bpy.data.objects.new("l", bpy.data.lights.new("l", "SUN"))
        l.data.energy, l.data.color, l.data.angle = energy, color, angle
        l.rotation_euler = (-rot[0], 0, rot[2])
        sc.collection.objects.link(l)
    world = bpy.data.worlds.new("w")
    sc.world = world
    world.use_nodes = True
    bg = next((n for n in world.node_tree.nodes if n.type == "BACKGROUND"), None)
    if bg:
        bg.inputs[0].default_value = (0.50, 0.62, 0.80, 1)
        bg.inputs[1].default_value = 0.6
    r = sc.render
    r.engine = "CYCLES"
    sc.cycles.samples = 40
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 4
    r.film_transparent = True
    sc.view_settings.view_transform = "Standard"
    r.resolution_x, r.resolution_y, r.resolution_percentage = w * 2, h * 2, 100
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGBA"
    raw = os.path.join(out, "_" + name + ".png")
    r.filepath = raw
    bpy.ops.render.render(write_still=True)
    ink(raw, os.path.join(out, name + ".png"), (w, h))
    os.remove(raw)


def ink(src, dst, size):
    """Contorno scuro sottile (1,5 px) che stacca il mezzo dal fondo, poi riduzione a dimensione finale."""
    a = np.asarray(Image.open(src).convert("RGBA")).astype(np.float32) / 255
    al = a[..., 3]
    d = ndimage.distance_transform_edt(al < 0.5)
    line = np.clip(3.2 - d, 0, 1)
    out_a = np.maximum(al, line)
    rgb = a[..., :3] * al[..., None] + np.array([0.02, 0.035, 0.055]) * (1 - al[..., None])
    im = Image.fromarray((np.dstack([rgb, out_a]).clip(0, 1) * 255).astype(np.uint8), "RGBA")
    im.resize(size, Image.LANCZOS).save(dst)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for n in sys.argv[1:] or SPRITES:
        render(n)
        print("ok", n)
