"""Ridipinge gli atlanti: monta i render nuovi di art/out, invecchia i pezzi senza sorgente 3D e rifa' le esplosioni.

Uso: python3 art/repaint.py   (dopo polar_sprites.py e pro_sprites.py), poi `npm run build`
Parte sempre dagli atlanti originali nel commit BASE, quindi si puo' rilanciare senza accumulare passate.
"""
import base64
import hashlib
import io
import os
import re
import subprocess

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
BASE = "863c382"
TOP = 2048 - 614

# file -> (indice dell'atlante fra le immagini, scarto verticale, pezzi da ridipingere)
SHEETS = {
    "index.html": (0, 0, "boss_hull turret_base turret_head corvette missile"),
    "canyon.js": (0, TOP, "guard_hull heli truck radar_base battery radar_dish turbine turbine_open dam"),
    "forge.js": (4, TOP, "bridge cru_hull drill"),
    "sky.js": (4, TOP, "cor_ring emitter"),
}
DATA = re.compile(r"data:image/webp;base64,([A-Za-z0-9+/=]+)")


def noise(shape, cell, seed):
    """Rumore morbido 0..1 a piu' ottave; `cell` = dimensione delle macchie (y, x)."""
    rng = np.random.default_rng(seed)
    out, amp = np.zeros(shape), 1.0
    for k in range(4):
        cy, cx = max(1.2, cell[0] / 2**k), max(1.2, cell[1] / 2**k)
        g = rng.random((int(shape[0] / cy) + 4, int(shape[1] / cx) + 4))
        yy, xx = np.mgrid[0 : shape[0], 0 : shape[1]]
        out += amp * nd.map_coordinates(g, [yy / cy + 1, xx / cx + 1], order=3, mode="nearest")
        amp *= 0.55
    out -= out.min()
    return out / out.max()


def step(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lenses(rgb, al):
    """Le luci rotonde a tinta piatta diventano lenti: cuore caldo, bordo saturo. Il resto non si tocca.

    Restituisce la maschera dei punti accesi, da tenere puliti."""
    hi, lo = rgb.max(-1), rgb.min(-1)
    flat = nd.maximum_filter(hi, 3) - nd.minimum_filter(hi, 3) < 0.05
    lit = (al > 0.9) & flat & (((hi > 0.93) & (hi - lo > 0.22)) | (lo > 0.93))
    lab, _ = nd.label(lit)
    keep = np.zeros(al.shape, bool)
    for i, sl in enumerate(nd.find_objects(lab), 1):
        m = lab[sl] == i
        h, w = m.shape
        c = np.median(rgb[sl][m], 0)
        cold = c[2] > 0.6
        if m.sum() < 20:
            continue
        if cold:
            keep[sl] |= m
        if not (0.8 < w / h < 1.25 and m.sum() > 0.70 * w * h and min(w, h) > 9):
            continue
        cy, cx, r = sl[0].start + (h - 1) / 2, sl[1].start + (w - 1) / 2, (w + h) / 4 + 2
        yy, xx = np.mgrid[0 : al.shape[0], 0 : al.shape[1]]
        t = np.clip(1 - np.hypot(yy - cy, xx - cx) / r, 0, 1)[..., None]
        if c.min() > 0.9:
            c = np.array([0.70, 0.88, 1.0])
        rim = c * (0.40 if cold else np.array([0.72, 0.36, 0.20]))
        k = step(t, 0.0, 0.55)
        col = rim * (1 - k) + c * k
        col = col + (1 - col) * (0.85 * step(t, 0.35, 1.0))
        edge = np.clip(t * r / 1.2, 0, 1)
        rgb[:] = rgb * (1 - edge) + col * edge
        keep |= edge[..., 0] > 0
    return nd.binary_dilation(keep, iterations=1)


def weather(im, seed, rim=True):
    a = np.asarray(im.convert("RGBA")).astype(np.float64) / 255
    P = 8
    a = np.pad(a, ((P, P), (P, P), (0, 0)), mode="edge")
    rgb, al = a[..., :3].copy(), a[..., 3].copy()
    sh = al.shape
    glow = lenses(rgb, al)
    lum = rgb @ [0.3, 0.59, 0.11]
    # la griglia dei pannelli tagliava i pezzi come carta millimetrata: i giunti restano, ma appena incisi
    closed = np.dstack([nd.grey_closing(rgb[..., k], (4, 4)) for k in range(3)])
    thin = step(closed @ [0.3, 0.59, 0.11] - lum, 0.02, 0.09) * (al > 0.95) * ~glow
    inner = nd.minimum_filter(al, 7) > 0.95
    rgb += (closed - rgb) * (0.62 * thin * inner)[..., None]
    lum = rgb @ [0.3, 0.59, 0.11]
    paint = ~glow
    # sporco: macchie larghe, colature lungo il moto, fuliggine negli incavi
    grime = 0.30 * step(noise(sh, (70, 70), seed), 0.45, 0.8) + 0.30 * step(noise(sh, (90, 9), seed + 1), 0.52, 0.8)
    around = nd.gaussian_filter(lum * al, 7) / np.maximum(nd.gaussian_filter(al, 7), 0.05)
    grime += 0.42 * step(lum - around, 0.0, 0.22) * step(around, 0.40, 0.12)
    tint = 1 - (grime * paint)[..., None] * np.array([0.80, 0.90, 1.0])
    rgb *= tint
    # rilievo: piu' stacco fra i piani, poi spigoli consumati a tratti
    soft = np.dstack([nd.gaussian_filter(rgb[..., k] * al, 5) / np.maximum(nd.gaussian_filter(al, 5), 0.05) for k in range(3)])
    rgb += (rgb - soft) * (0.22 * paint * inner)[..., None]
    fine = lum - nd.gaussian_filter(lum, 1.6)
    worn = step(fine, 0.025, 0.09) * step(noise(sh, (14, 14), seed + 2), 0.42, 0.62) * paint * inner
    rgb += (np.array([0.80, 0.82, 0.84]) - rgb) * (0.34 * worn)[..., None]
    rgb += ((noise(sh, (3, 3), seed + 3) - 0.5) * 0.05 * paint)[..., None]
    # bordo nero piu' sottile
    d = nd.distance_transform_edt(al > 0.5)
    black = (d < 1.6) & (rgb.max(-1) < 0.22) & rim
    al = np.where(black, al * np.clip(d - 0.5, 0, 1) * 0.9, al)
    out = np.dstack([np.clip(rgb, 0, 1), al])[P:-P, P:-P]
    return Image.fromarray((out * 255 + 0.5).astype(np.uint8), "RGBA")


def explosion(n=24, size=176):
    """Palla di fuoco a sbuffi: lampo, fiamma che si apre, fumo illuminato dall'alto a sinistra."""
    S = size * 2
    yy, xx = np.mgrid[0:S, 0:S] / (S / 2) - 1
    rng = np.random.default_rng(12)
    puffs = [(rng.uniform(0, 6.283), rng.uniform(0.15, 1) ** 0.6, rng.uniform(0.26, 0.42), rng.uniform(-0.10, 0.10)) for _ in range(20)]
    nz = [noise((S, S), (c, c), 40 + i) - 0.5 for i, c in enumerate((80, 34))]
    frames = []
    for f in range(n):
        t = (f + 1) / n
        grow = 1 - (1 - min(1, t * 1.25)) ** 3
        reach, height, heat = 0.46 * grow, np.full((S, S), -1.0), np.zeros((S, S))
        # gli sbuffi ruotano piano: la forma cambia da un fotogramma all'altro
        warp = 0.13 * nd.shift(nz[0], (f * 1.6, 0), mode="nearest", order=1) + 0.11 * nd.shift(nz[1], (f * 2.4, f), mode="nearest", order=1)
        for a, r, s, late in [(0, 0, 0.44, 0.05)] + puffs:
            px, py = math_cos(a + t * 0.25) * r * reach, math_sin(a + t * 0.25) * r * reach
            rad = s * (0.42 + 0.62 * grow)
            q = 1 - np.hypot(xx - px, yy - py) / rad + warp * 2.6
            z = np.sqrt(np.clip(q, 0, None)) * rad
            up = z > height
            height = np.where(up & (q > 0), z, height)
            heat = np.maximum(heat, np.clip(q, 0, 1) * (1 + late * 4))
        cover = step(height, 0.02, 0.16)
        hz = nd.gaussian_filter(np.maximum(height, 0), 2.0)
        gy, gx = np.gradient(hz * S / 2)
        nrm = 1 / np.sqrt(1 + gx**2 + gy**2)
        light = np.clip((0.55 * gx + 0.60 * gy + 0.6) * nrm, 0, 1)
        T = np.clip(heat * 1.15 + 0.52 - 1.45 * t + nz[1] * 0.55 * min(1, t * 3), 0, 1.35)
        smoke = (np.array([0.15, 0.125, 0.115]) + np.array([0.33, 0.29, 0.26]) * light[..., None]) * (0.8 + 0.5 * t)
        stops = np.array([0, 0.18, 0.42, 0.70, 1.0, 1.35])
        fire = np.dstack([np.interp(T, stops, c) for c in ((0.12, 0.42, 0.90, 1.0, 1.0, 1.0), (0.05, 0.08, 0.30, 0.62, 0.90, 1.0), (0.04, 0.02, 0.03, 0.10, 0.48, 0.92))])
        fire *= 0.78 + 0.34 * light[..., None]
        k = step(T, 0.05, 0.38)[..., None]
        rgb = np.clip(smoke * (1 - k) + fire * k, 0, 1)
        fade = 1 - step(t, 0.50, 1.02)
        # il fumo si buca mentre svanisce
        al = cover * np.clip(fade * 1.35 - (nz[1] + 0.5) * (1 - fade) * 0.7, 0, 1)
        im = Image.fromarray((np.dstack([rgb, al]) * 255).astype(np.uint8), "RGBA")
        frames.append(im.resize((size, size), Image.BOX))
    return frames


math_cos, math_sin = np.cos, np.sin


def relabel(im):
    """La scritta dipinta sullo scafo del Crogiolo era in italiano."""
    a = np.asarray(im).astype(np.float64).copy()
    y0, y1, x0, x1 = 370, 394, 396, 508
    top, bot = a[y0 - 1, x0:x1, :3], a[y1, x0:x1, :3]
    k = np.linspace(0, 1, y1 - y0)[:, None, None]
    a[y0:y1, x0:x1, :3] = nd.gaussian_filter(top[None] * (1 - k) + bot[None] * k, (0, 4, 0))
    out = Image.fromarray(a.astype(np.uint8), "RGBA")
    ImageDraw.Draw(out).text((452, 382), "FOUNDRY 4", font=ImageFont.load_default(18), fill=(214, 216, 220, 235), anchor="mm")
    return out


def rects(code):
    return {k: tuple(map(int, v.split(","))) for k, v in re.findall(r"[{,]\s*(\w+):\s*\[(\d+,\s*\d+,\s*\d+,\s*\d+)\]", code)}


def put(sheet, im, box):
    x, y, w, h = box
    assert im.size == (w, h), (im.size, box)
    sheet.paste(im, (x, y))


def webp(im, quality=90):
    b = io.BytesIO()
    im.save(b, "WEBP", quality=quality, method=6)
    return b.getvalue()


def original(path):
    return subprocess.run(["git", "show", f"{BASE}:{path}"], cwd=ROOT, capture_output=True, check=True).stdout


def main():
    done = {f[:-4]: Image.open(os.path.join(HERE, "out", f)).convert("RGBA") for f in os.listdir(os.path.join(HERE, "out")) if f.endswith(".png") and not f.startswith("_")}
    boom = explosion()
    vers = {}
    for file, (idx, off, old) in SHEETS.items():
        old = old.split()
        code = original(file).decode()
        at = list(DATA.finditer(code))[idx]
        sheet = Image.open(io.BytesIO(base64.b64decode(at[1]))).convert("RGBA")
        used = []
        for name, (x, y, w, h) in rects(DATA.sub("", code)).items():
            box = (x, y - off, w, h)
            if name in old:
                im = sheet.crop((x, y - off, x + w, y - off + h))
                im = relabel(im) if name == "cru_hull" else im
                put(sheet, weather(im, sum(map(ord, name))), box)
            elif re.fullmatch(r"ex\d\d", name):
                put(sheet, boom[int(name[2:])], box)
            elif name in done and not (file == "canyon.js" and name == "heli"):
                put(sheet, done[name], box)
            else:
                continue
            used.append(name)
        # nel file di oggi si sostituisce solo l'immagine
        path = os.path.join(ROOT, file)
        now = open(path, encoding="utf8").read()
        cur = list(DATA.finditer(now))[idx]
        if file == "sky.js":
            # le piattaforme della Cittadella: stessa vernice vissuta, sagome (e collisioni) intatte
            for i in range(4):
                im = Image.open(io.BytesIO(base64.b64decode(list(DATA.finditer(code))[i][1]))).convert("RGBA")
                aged = weather(im, 70 + i, rim=False)
                hit = list(DATA.finditer(now))[i]
                now = now[: hit.start(1)] + base64.b64encode(webp(aged, 82)).decode() + now[hit.end(1) :]
            cur = list(DATA.finditer(now))[idx]
        raw = webp(sheet)
        now = now[: cur.start(1)] + base64.b64encode(raw).decode() + now[cur.end(1) :]
        open(path, "w", encoding="utf8").write(now)
        vers[file] = hashlib.sha256(now.encode()).hexdigest()[:8]
        print(file, len(raw) // 1024, "KB", " ".join(used))
    strip = Image.open(io.BytesIO(original("src/polar/assets/strip.webp"))).convert("RGBA")
    for name, (x, y, w, h) in rects(original("src/polar/art.ts").decode()).items():
        if name in done:
            put(strip, done[name], (x, y - TOP, w, h))
    open(os.path.join(ROOT, "src/polar/assets/strip.webp"), "wb").write(webp(strip))
    path = os.path.join(ROOT, "index.html")
    html = open(path, encoding="utf8").read()
    for file, v in vers.items():
        if file != "index.html":
            html = re.sub(re.escape(file) + r"\?v=\w+", f"{file}?v={v}", html)
    open(path, "w", encoding="utf8").write(html)


if __name__ == "__main__":
    main()
