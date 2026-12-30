"""Impacchetta gli sprite in art/out nella striscia 2048x614 che il gioco copia in fondo all'atlante.

Uso: python3 art/polar_pack.py  ->  src/polar/assets/{strip,coast0..3}.webp e src/polar/art.ts
"""
import json
import os

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT, DST = os.path.join(HERE, "out"), os.path.join(HERE, "..", "src", "polar", "assets")
STRIP = (2048, 614)
TOP = 2048 - STRIP[1]
PAD = 2


def recolor(im):
    """Livrea artica del caccia: il blu diventa bianco ghiaccio, l'arancione rosso segnale."""
    a = np.asarray(im.convert("RGBA")).astype(np.float32) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    lum = 0.3 * r + 0.59 * g + 0.11 * b
    blue = np.clip((b - r) * 4.0 - 0.25, 0, 1)[..., None]
    orange = np.clip((r - b) * 3.0 - 0.7, 0, 1)[..., None]
    white = np.clip(np.stack([lum * 1.75 + 0.05, lum * 1.86 + 0.07, lum * 1.95 + 0.10], -1), 0, 0.93)
    red = np.clip(np.stack([lum * 1.45, lum * 0.22, lum * 0.24], -1), 0, 1)
    c = a[..., :3] * (1 - blue) + white * blue
    c = c * (1 - orange) + red * orange
    return Image.fromarray((np.dstack([c, a[..., 3]]) * 255).astype(np.uint8), "RGBA")


def pack(items):
    """Riempimento a rettangoli liberi (best short side): basta per una quindicina di sprite."""
    free, pos = [(0, 0, *STRIP)], {}
    for name, im in sorted(items.items(), key=lambda t: -t[1].height * t[1].width):
        w, h = im.width + PAD * 2, im.height + PAD * 2
        fits = [(min(fw - w, fh - h), fy, fx) for fx, fy, fw, fh in free if fw >= w and fh >= h]
        if not fits:
            raise SystemExit("non ci sta: " + name)
        _, y, x = min(fits)
        pos[name] = (x + PAD, y + PAD, im.width, im.height)
        nxt = []
        for fx, fy, fw, fh in free:
            if x >= fx + fw or x + w <= fx or y >= fy + fh or y + h <= fy:
                nxt.append((fx, fy, fw, fh))
                continue
            nxt += [q for q in ((fx, fy, x - fx, fh), (x + w, fy, fx + fw - x - w, fh), (fx, fy, fw, y - fy), (fx, y + h, fw, fy + fh - y - h)) if q[2] > 0 and q[3] > 0]
        free = [q for i, q in enumerate(nxt) if not any(i != j and p[0] <= q[0] and p[1] <= q[1] and p[0] + p[2] >= q[0] + q[2] and p[1] + p[3] >= q[1] + q[3] and (p != q or j < i) for j, p in enumerate(nxt))]
    return pos


def crop_rock(im, size):
    """Ritaglio sulla parte emersa: il raggio di collisione e' tarato sul bordo visibile."""
    solid = Image.fromarray((np.asarray(im)[..., 3] > 200).astype(np.uint8) * 255).getbbox()
    cx, cy, half = (solid[0] + solid[2]) / 2, (solid[1] + solid[3]) / 2, max(solid[2] - solid[0], solid[3] - solid[1]) / 2 + 9
    return im.crop(tuple(round(v) for v in (cx - half, cy - half, cx + half, cy + half))).resize((size, size), Image.LANCZOS)


def build(script, player, paint, rock, rock_size, out=OUT, dst=DST, alias=None):
    os.makedirs(dst, exist_ok=True)
    skip = ("coast", "_")
    items = {f[:-4]: Image.open(os.path.join(out, f)).convert("RGBA") for f in sorted(os.listdir(out)) if f.endswith(".png") and not f.startswith(skip)}
    for k in [k for k in items if k.startswith(rock)]:
        items[k] = crop_rock(items[k], rock_size)
    items[player] = paint(Image.open(os.path.join(HERE, "player_base.png")))
    pos = pack(items)
    strip = Image.new("RGBA", STRIP)
    for name, (x, y, _, _) in pos.items():
        strip.paste(items[name], (x, y))
    strip.save(os.path.join(dst, "strip.webp"), quality=90, method=6)
    masks = []
    for i in range(4):
        Image.open(os.path.join(out, "coast%d.png" % i)).save(os.path.join(dst, "coast%d.webp" % i), quality=80, method=6)
        masks.append(json.load(open(os.path.join(out, "mask%d.json" % i))))
    for name, src in (alias or {}).items():
        pos[name] = pos[src]
    rects = ",\n".join('  %s: [%d, %d, %d, %d]' % (n, x, y + TOP, w, h) for n, (x, y, w, h) in sorted(pos.items()))
    # le righe della maschera sono binarie: in esadecimale occupano un quarto
    rows = ",\n".join('  "%s"' % "".join("%010x" % int(r, 2) for r in m) for m in masks)
    engine = "./engine" if "polar" in script else "../polar/engine"
    with open(os.path.join(dst, "..", "art.ts"), "w") as f:
        f.write('// Generato da art/%s: non modificare a mano.\nimport type { SpriteRect } from "%s";\n\n'
                "export const sprites = {\n%s,\n} satisfies Record<string, SpriteRect>;\n\n"
                "/** 80 righe da 40 celle (10 unita' l'una), 10 cifre esadecimali per riga. */\nexport const coastMasks: readonly string[] = [\n%s,\n];\n" % (script, engine, rects, rows))
    print({n: p for n, p in pos.items()})
    print({f: os.path.getsize(os.path.join(dst, f)) // 1024 for f in os.listdir(dst)})


if __name__ == "__main__":
    build("polar_pack.py", "player_ice", recolor, "berg", 186)
