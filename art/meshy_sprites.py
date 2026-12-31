"""Mezzi generati con Meshy: renderizza i GLB dall'alto e li monta negli atlanti al posto degli sprite attuali.

Uso (Blender 4.5, con BLENDER_USER_RESOURCES su una cartella temporanea):
  blender -b --python art/meshy_sprites.py -- interceptor heli tank      boss_hull   (i pezzi di FLAT sono ritagli, niente Blender)
  python3 art/meshy_sprites.py                 (pillow numpy scipy) contorno, atlanti
Poi `npm run build`. Va lanciato dopo repaint.py, che riparte dagli atlanti originali.
Stessa inquadratura e stesso sole di polar_sprites.py, ma meno forte: le texture hanno gia' luce dipinta. La sagoma e' adattata al riquadro
dello sprite che sostituisce, cosi' misure e collisioni nel gioco non cambiano.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
RAW = os.path.join(HERE, "out_meshy")
TOP = 2048 - 614
# pixel verso l'alto: porta il mozzo dell'elicottero sotto il rotore disegnato dal gioco
LIFT = {"heli": 16}
FILES = {"boss_hull": "boss"}  # GLB con un nome diverso dallo sprite
SAME = {"heli_polar": "heli"}  # lo stesso sprite montato anche in un altro atlante
HUB = {"drone": (0.03, 0)}  # sprite che girano: scarto del mozzo dal centro, in frazioni della larghezza e dell'altezza
STRETCH = {"cargo"}  # riempie il riquadro anche in lunghezza, cosi' copre tutta la zona colpibile
STANDING = {"boss_hull", "drone"}  # modelli in piedi, col fronte verso -Y: vanno coricati

# nome -> (atlante, coordinate, scarto verticale, rotazione attorno a Z in gradi: prua verso il basso)
SPRITES = {
    "interceptor": ("assets/atlas.webp", "assets/atlas.json", 0, 90),
    "boss_hull": ("assets/atlas.webp", "assets/atlas.json", 0, 0),
    "drone": ("assets/atlas.webp", "assets/atlas.json", 0, 0),
    "corvette": ("assets/atlas.webp", "assets/atlas.json", 0, 90),
    "cargo": ("assets/atlas.webp", "assets/atlas.json", 0, 90),
    "heli": ("assets/canyon.webp", "assets/canyon.json", TOP, 90),
    "tank": ("src/forge/assets/strip.webp", "src/forge/art.ts", TOP, 90),
    "tank_gun": ("src/forge/assets/strip.webp", "src/forge/art.ts", TOP, None),  # disegno piatto, vedi FLAT
    "turret_base": ("assets/atlas.webp", "assets/atlas.json", 0, None),
    "turret_head": ("assets/atlas.webp", "assets/atlas.json", 0, None),
    "boss_gen": ("assets/atlas.webp", "assets/atlas.json", 0, None),
    "boss_gen_dead": ("assets/atlas.webp", "assets/atlas.json", 0, None),
    "boss_core": ("assets/atlas.webp", "assets/atlas.json", 0, None),
    "boss_core_open": ("assets/atlas.webp", "assets/atlas.json", 0, None),
}

# pezzi senza modello 3D, ritagliati dai disegni: file, riquadro (frazioni del disegno), altezza del perno nel riquadro (None = centro del pezzo),
# larghezza nello sprite in pixel (se manca, riempie lo sprite)
FLAT = {
    "tank_gun": ("torretta_gemini.png", (0, 0, 1, 1), 0.4865),
    "boss_gen": ("boss_pezzi_gemini.png", (0, 0, 0.5, 0.5), None),
    "boss_gen_dead": ("boss_pezzi_gemini.png", (0.5, 0, 1, 0.5), None),
    "boss_core": ("boss_pezzi_gemini.png", (0, 0.5, 0.5, 1), None),
    "boss_core_open": ("boss_pezzi_gemini.png", (0.5, 0.5, 1, 1), None),
    "turret_base": ("torre_pezzi_gemini.png", (0, 0, 0.5, 1), None, 160),
    "turret_head": ("torre_pezzi_gemini.png", (0.5, 0, 1, 1), 0.5377, 103),  # stessa scala della base
}
CANYON = ("assets/canyon.webp", "assets/canyon.json", TOP, None)
for n, piece in {
    "guard_hull": ("guardiano_gemini.png", (0, 0, 1, 1), 0.5093, 720),  # il perno e' la sede tonda del radar
    "truck": ("camion_gemini.png", (0, 0, 1, 1), None),
    "dam": ("diga_gemini.png", (0, 0, 1, 1), None),
}.items():
    SPRITES[n], FLAT[n] = CANYON, piece
for i, n in enumerate("radar_base battery radar_dish turbine turbine_open reactor".split()):
    c, r = i % 3, i // 3
    # la parabola gira attorno al braccio, non al centro del disegno
    SPRITES[n], FLAT[n] = CANYON, ("canyon_pezzi_gemini.png", (c / 3, r / 2, (c + 1) / 3, (r + 1) / 2), 0.5 if n == "radar_dish" else None)
POLAR = ("src/polar/assets/strip.webp", "src/polar/art.ts", TOP, None)
SPRITES["heli_polar"] = POLAR
for n, piece in {
    "lev_hull": ("leviatano_gemini.png", (0, 0, 1, 1), 0.48, 940),  # le tre sedi coincidono con part() di game.ts
    "sub": ("sottomarino_gemini.png", (0, 0, 1, 1), None),
}.items():
    SPRITES[n], FLAT[n] = POLAR, piece
for i, n in enumerate("lev_coil lev_coil_dead lev_core_shut lev_core mine pylon".split()):
    c, r = i % 3, i // 3
    SPRITES[n], FLAT[n] = POLAR, ("polar_pezzi_gemini.png", (c / 3, r / 2, (c + 1) / 3, (r + 1) / 2), None)
FORGE = ("src/forge/assets/strip.webp", "src/forge/art.ts", TOP, None)
for n, piece in {
    "cru_hull": ("fonderia_gemini.png", (0, 0, 1, 1), 0.5446, 864),  # le sedi coincidono con part() di game.ts, vedi SAG
    "bomber": ("bombardiere_gemini.png", (0, 0, 1, 1), None),
    "hauler": ("aerocargo_gemini.png", (0, 0, 1, 1), None),
    "bridge": ("ponte_gemini.png", (0, 0, 1, 1), None),
}.items():
    SPRITES[n], FLAT[n] = FORGE, piece
for i, n in enumerate("cru_stack cru_stack_dead cru_pot cru_core drill stack".split()):
    c, r = i % 3, i // 3
    SPRITES[n], FLAT[n] = FORGE, ("forge_pezzi_gemini.png", (c / 3, r / 2, (c + 1) / 3, (r + 1) / 2), None)
for i in range(3):
    SPRITES[f"slag{i}"], FLAT[f"slag{i}"] = FORGE, ("scorie_gemini.png", (i / 3, 0, (i + 1) / 3, 1), None)
SKY = ("src/sky/assets/strip.webp", "src/sky/art.ts", TOP, None)
for n, piece in {
    "cor_ring": ("corona_gemini.png", (0, 0, 1, 1), 0.5, 541),  # le sedi dei generatori coincidono con part() di game.ts
    "barge": ("navi_cielo_gemini.png", (0, 0, 0.5, 1), None),
    "tender": ("navi_cielo_gemini.png", (0.5, 0, 1, 1), None),
}.items():
    SPRITES[n], FLAT[n] = SKY, piece
for i, n in enumerate("cor_gen_low cor_gen_high cor_gen_dead cor_core_shut cor_core tower".split()):
    c, r = i % 3, i // 3
    SPRITES[n], FLAT[n] = SKY, ("corona_pezzi_gemini.png", (c / 3, r / 2, (c + 1) / 3, (r + 1) / 2), None)
for i, n in enumerate("shielder twin emitter".split()):
    # lo scudiere gira attorno alla sfera, non al centro del riquadro
    SPRITES[n], FLAT[n] = SKY, ("nemici_cielo_gemini.png", (i / 3, 0, (i + 1) / 3, 1), *((0.4976, 172) if n == "shielder" else (None,)))
for i in range(3):  # isle3 e isle4 usano gli stessi riquadri
    SPRITES[f"isle{i}"], FLAT[f"isle{i}"] = SKY, ("piattaforme_gemini.png", (i / 3, 0, (i + 1) / 3, 1), None)
for i in range(5):
    c, r = i % 3, i // 3
    SPRITES[f"berg{i}"] = POLAR
    FLAT[f"berg{i}"] = ("iceberg_gemini.png", (c / 3, r / 2, (c + 1) / 3, (r + 1) / 2), None)
    SPRITES[f"rock{i}"] = ("assets/atlas.webp", "assets/atlas.json", 0, None)
    FLAT[f"rock{i}"] = ("scogli_gemini.png", (c / 3, r / 2, (c + 1) / 3, (r + 1) / 2), None)
# fascia centrale da abbassare: colonne dove scende del tutto e dove si ferma (distanza dal centro), pixel del disegno.
# Nel gioco il crogiolo sta 26 unita' sotto le ciminiere, nel disegno 12
SAG = {"cru_hull": (250, 500, 69)}
QUARTER = {"cor_ring": (0.4995, 0.5012)}  # gira: il quarto in basso a sinistra si ripete identico attorno a questo centro
ICE = (0.74, 0.83, 0.92)  # ghiaccio meno bianco, come in gemini_land.py: i colpi devono restare leggibili
FLAT_TINT = (0.89, 0.93, 1.1)  # porta i colori dei disegni a quelli dei modelli renderizzati


def box_of(name):
    _, where, off, _ = SPRITES[name]
    name = SAME.get(name, name)
    code = open(os.path.join(ROOT, where)).read()
    if where.endswith(".json"):
        x, y, w, h = json.loads(code)[name]
    else:
        x, y, w, h = map(int, re.search(r"^\s*%s: \[(.+?)\]" % name, code, re.M)[1].split(","))
    return x, y - off, w, h


def render(name):
    import bpy
    from math import radians
    from mathutils import Matrix, Vector

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, "meshy", FILES.get(name, name) + ".glb"))
    sc = bpy.context.scene
    meshes = [o for o in sc.objects if o.type == "MESH"]
    turn = Matrix.Rotation(radians(SPRITES[name][3]), 4, "Z")
    if name in STANDING:
        turn = turn @ Matrix.Rotation(radians(-90), 4, "X")
    for o in meshes:
        world = turn @ o.matrix_world
        o.parent = None
        o.matrix_world = world
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
    lo = Vector(min(p[i] for p in pts) for i in range(3))
    hi = Vector(max(p[i] for p in pts) for i in range(3))
    size, mid = hi - lo, (lo + hi) / 2
    print("MISURE", name, tuple(round(v, 3) for v in size))
    _, _, w, h = box_of(name)
    pad = 3
    dx, dy = HUB.get(name, (0, 0))
    mid += Vector((dx * size.x, dy * size.y, 0))
    k = min((w - 2 * pad) / size.x / (1 + 2 * abs(dx)), (h - 2 * pad) / size.y / (1 + 2 * abs(dy))) / 100
    ky = (h - 2 * pad) / size.y / 100 if name in STRETCH else k
    fit = Matrix.Diagonal((k, ky, k, 1)) @ Matrix.Translation(-mid)
    for o in meshes:
        o.matrix_world = fit @ o.matrix_world

    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    cam.data.type, cam.data.ortho_scale, cam.location = "ORTHO", max(w, h) / 100, (0, 0, 10)
    sc.collection.objects.link(cam)
    sc.camera = cam
    for rot, energy, color, angle in (((0.75, 0, 0.72), 2.4, (1, 0.96, 0.92), 0.05), ((-0.9, 0, 0.9), 0.9, (0.55, 0.75, 1), 0.6)):
        l = bpy.data.objects.new("l", bpy.data.lights.new("l", "SUN"))
        l.data.energy, l.data.color, l.data.angle = energy, color, angle
        l.rotation_euler = (-rot[0], 0, rot[2])
        sc.collection.objects.link(l)
    sc.world = bpy.data.worlds.new("w")
    sc.world.use_nodes = True
    bg = next(n for n in sc.world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value, bg.inputs[1].default_value = (0.50, 0.62, 0.80, 1), 0.6
    r = sc.render
    r.engine = "CYCLES"
    sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.max_bounces = 40, True, 4
    r.film_transparent = True
    sc.view_settings.view_transform = "Standard"
    r.resolution_x, r.resolution_y, r.resolution_percentage = w * 2, h * 2, 100
    r.image_settings.file_format, r.image_settings.color_mode = "PNG", "RGBA"
    r.filepath = os.path.join(RAW, name + "_raw.png")
    bpy.ops.render.render(write_still=True)


def cut(name):
    """Ritaglia un pezzo di FLAT dal fondo bianco e lo mette col perno al centro dello sprite."""
    import numpy as np
    from PIL import Image
    from scipy import ndimage

    file, box, pivot, *wide = FLAT[name]
    im = Image.open(os.path.join(HERE, "meshy", "concept", file)).convert("RGB")
    im = im.crop([round(f * im.size[i % 2]) for i, f in enumerate(box)])
    a = np.asarray(im).astype(np.float32)
    if name in SAG:
        near, far, drop = SAG[name]
        k = np.clip((far - abs(np.arange(im.width) - im.width / 2)) / (far - near), 0, 1)
        rows = np.arange(im.height)[:, None] - drop * k * k * (3 - 2 * k)
        cols = np.broadcast_to(np.arange(im.width), rows.shape)
        a = np.dstack([ndimage.map_coordinates(a[..., i], (rows, cols), order=1, cval=255) for i in range(3)])
    if name in QUARTER:
        cx, cy = (round(f * s) for f, s in zip(QUARTER[name], im.size))
        m = min(cx, cy, im.width - cx, im.height - cy)
        q = np.zeros((2 * m, 2 * m, 3), np.float32)
        q[m:, :m] = a[cy : cy + m, cx - m : cx]
        a = sum(np.rot90(q, i) for i in range(4))
        im = im.crop((0, 0, 2 * m, 2 * m))
    lab, _ = ndimage.label(a.min(2) > 225)
    edge = np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]]
    solid = ~np.isin(lab, edge[edge > 0])
    lab, n = ndimage.label(solid)
    solid = lab == 1 + np.argmax(ndimage.sum(solid, lab, range(1, n + 1)))
    if name in ("radar_base", "lev_hull", "cru_hull", "cor_ring"):  # il bianco del foglio si vede anche tra le pale dei rotori, dietro le chele e le corna, nei tralicci
        lab, n = ndimage.label(a.min(2) > 235)
        solid &= ~np.isin(lab, 1 + np.flatnonzero(ndimage.sum(lab > 0, lab, range(1, n + 1)) > (60 if name in QUARTER else 400)))
    solid = ndimage.binary_erosion(solid, iterations=2)
    if name.startswith("berg"):
        a *= ICE
    elif not name.startswith(("rock", "slag", "isle")):
        a *= FLAT_TINT
    ys, xs = np.nonzero(solid)
    mid = (ys.min() + ys.max()) / 2 if pivot is None else pivot * im.height
    _, _, w, h = box_of(name)
    k = (2 * wide[0] if wide else 2 * w - 10) / (xs.max() - xs.min() + 1)
    if pivot is None:
        k = min(k, (2 * h - 10) / (ys.max() - ys.min() + 1))
    piece = Image.fromarray(np.dstack([a.clip(0, 255), solid * 255]).astype(np.uint8), "RGBA")
    piece = piece.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    out = Image.new("RGBA", (2 * w, 2 * h))
    out.paste(piece, (round(w - (xs.min() + xs.max()) / 2 * k), round(h - mid * k)))
    out.save(os.path.join(RAW, name + "_raw.png"))


def ink(name, size):
    """Lo stesso contorno di polar_sprites.ink."""
    import numpy as np
    from PIL import Image
    from scipy import ndimage

    a = np.asarray(Image.open(os.path.join(RAW, name + "_raw.png")).convert("RGBA")).astype(np.float32) / 255
    al = a[..., 3]
    line = np.clip(3.2 - ndimage.distance_transform_edt(al < 0.5), 0, 1)
    rgb = a[..., :3] * al[..., None] + np.array([0.02, 0.035, 0.055]) * (1 - al[..., None])
    im = Image.fromarray((np.dstack([rgb, np.maximum(al, line)]).clip(0, 1) * 255).astype(np.uint8), "RGBA")
    return im.resize(size, Image.LANCZOS)


def mount(names):
    from PIL import Image, ImageChops

    sheets = {}  # ogni atlante si comprime una volta sola
    for name in names:
        file = os.path.join(ROOT, SPRITES[name][0])
        x, y, w, h = box_of(name)
        if name in FLAT:
            cut(name)
        source = SAME.get(name, name)
        im = ink(source, (w, h))
        if source in LIFT:
            im = ImageChops.offset(im, 0, -LIFT[source])
        im.save(os.path.join(RAW, name + ".png"))
        if file not in sheets:
            sheets[file] = Image.open(file).convert("RGBA")
        sheets[file].paste(im, (x, y))
        print("ok", name, (w, h), flush=True)
    for file, sheet in sheets.items():
        sheet.save(file, "WEBP", quality=90, method=4)


if __name__ == "__main__":
    os.makedirs(RAW, exist_ok=True)
    if "bpy" in sys.modules:
        for n in sys.argv[sys.argv.index("--") + 1 :]:
            render(n)
    else:
        mount(sys.argv[1:] or SPRITES)
