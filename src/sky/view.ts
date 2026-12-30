import type { Enemy, EngineApi, GameEvent, Layer, Renderer, Rgb, Theme } from "../polar/engine";
import type { Bolt, Crown, Memory, Pulse, SkyEngine, Wind } from "./game";
import { bridgeLayer, floodFront, isSky, rayLayer, TUNE } from "./game";
import { SKY_FS } from "./shaders";

const W = 400;
const TAU = Math.PI * 2;
/** Stesso codice in tutto il gioco: arancio = pericolo in bassa quota, viola = in alta. */
const HAZARD: readonly [Rgb, Rgb] = [[1, 0.5, 0.12], [0.8, 0.35, 1]];
const CYAN: Rgb = [0.3, 0.9, 1];
const LIME: Rgb = [0.65, 1, 0.35];
const GREEN: Rgb = [0.25, 1, 0.45];

const dimmed = (layer: number, z: number): number => 1 - 0.62 * Math.abs(layer - z);

/** Raggio di energia fra due punti: alone colorato e anima chiara. */
function ray(r: Renderer, x: number, y: number, angle: number, long: number, thick: number, c: Rgb, a: number): void {
  const q = angle - Math.PI / 2;
  r.style(0.02, 0.01, 0.05);
  r.s("white", x, y, thick * 2.1, q, 0.35 * a, long);
  r.style(...c, 1);
  r.s("glow", x, y, thick * 4.6, q, 0.75 * a, long * 1.25);
  r.s("white", x, y, thick, q, 0.75 * a, long);
  r.style(1, 1, 1, 0.8);
  r.s("white", x, y, thick * 0.34, q, 0.9 * a, long);
}

function wind(r: Renderer, w: Wind, time: number): void {
  const up = w.to === 1;
  const a = Math.min(1, Math.max(0, w.life) * 2) * (w.cool > 0 ? 0.35 : 1);
  const R = TUNE.wind.r;
  r.style(0.01, 0.03, 0.07);
  r.s("blob", w.x, w.y, R * 2.7, 0, 0.45 * a);
  r.style(...(up ? CYAN : LIME), 1);
  r.s("glow", w.x, w.y, R * 2.5, 0, 0.32 * a);
  r.s("ring", w.x, w.y, R * 2.25, 0, 0.55 * a);
  // vortice: si allarga salendo, si stringe scendendo
  for (let i = 0; i < 12; i++) {
    const f = (time * 0.9 + i / 12) % 1;
    const k = up ? f : 1 - f;
    const q = i * 2.4 + time * 2.6;
    const d = R * (0.2 + 0.75 * k);
    r.s("white", w.x + Math.cos(q) * d, w.y + Math.sin(q) * d, 1.8, q, 0.75 * a * Math.sin(f * Math.PI), 12);
  }
  // frecce verso la quota di arrivo
  const s = up ? -1 : 1;
  for (const i of [0, 1]) {
    const f = (time * 1.1 + i * 0.5) % 1;
    const y = w.y + s * (f - 0.5) * 24;
    for (const k of [-1, 1]) r.s("white", w.x + k * 6, y - s * 2, 3.4, k * s * 0.9, a * Math.sin(f * Math.PI), 17);
  }
}

function pulse(r: Renderer, p: Pulse, z: number): void {
  const a = dimmed(p.layer, z) * Math.min(1, (TUNE.pulse.reach - p.r) / 60);
  const n = Math.max(14, Math.ceil(p.r * 0.34));
  const step = ((TAU * p.r) / n) * 1.12;
  const c = HAZARD[p.layer];
  for (const [thick, k, own] of [[17, 0.4, false], [TUNE.pulse.half * 1.5, 0.95, false], [2.4, 0.95, true]] as const) {
    if (own) r.style(1, 1, 1, 0.8);
    else r.style(...c, 1);
    for (let i = 0; i < n; i++) {
      const q = (i / n) * TAU;
      const x = p.x + Math.cos(q) * p.r;
      const y = p.y + Math.sin(q) * p.r;
      if (x > -30 && x < W + 30 && y > -30 && y < r.H + 30) r.s("white", x, y, thick, q, k * a, step);
    }
  }
}

function bolt(r: Renderer, b: Bolt, time: number): void {
  const B = TUNE.bolt;
  if (b.t < 0) {
    const k = 1 + b.t / B.warn;
    r.style(0.45, 0.75, 1, 1);
    r.s("white", b.x, r.H / 2, B.half * 2, 0, 0.08 + 0.16 * k, r.H * 1.1);
    for (const s of [-1, 1]) r.s("white", b.x + s * B.half * (2.2 - 1.2 * k), r.H / 2, 1.6, 0, 0.35 + 0.5 * k * (0.7 + 0.3 * Math.sin(time * 40)), r.H * 1.1);
    return;
  }
  const a = 1 - b.t / B.hold;
  r.style(0.4, 0.7, 1, 1);
  r.s("glow", b.x, r.H / 2, B.half * 6, 0, 0.8 * a, r.H * 1.7);
  let x = b.x;
  const n = 15;
  for (let i = 0; i < n; i++) {
    const nx = b.x + Math.sin(i * 7.3 + b.x + Math.floor(time * 24) * 2.1) * B.half * 0.8;
    const y0 = (i / n) * r.H;
    const h = r.H / n;
    const q = -Math.atan2(nx - x, h);
    r.style(0.6, 0.85, 1, 1);
    r.s("white", (x + nx) / 2, y0 + h / 2, 14, q, 0.75 * a, h * 1.14);
    r.style(1, 1, 1, 0.8);
    r.s("white", (x + nx) / 2, y0 + h / 2, 5, q, a, h * 1.14);
    x = nx;
  }
}

function bridgeBeam(r: Renderer, e: Enemy, layer: Layer, time: number, z: number): void {
  const live = bridgeLayer(e) === layer;
  const next = bridgeLayer(e, TUNE.bridge.warn) === layer;
  if (!live && !next) return;
  const c = HAZARD[layer];
  const a = dimmed(layer, z);
  if (live) ray(r, W / 2, e.y, 0, W, TUNE.bridge.half * (1.5 + 0.12 * Math.sin(time * 46)), c, a * (next ? 1 : 0.6 + 0.4 * Math.sin(time * 40)));
  else {
    // si sta per accendere qui: riga tratteggiata
    r.style(...c, 1);
    for (let i = 0; i < 14; i++) r.s("white", 14 + i * 28.6, e.y, 2.4, Math.PI / 2, a * (0.55 + 0.4 * Math.sin(time * 40)), 16);
  }
}

function fill(r: Renderer, c: Rgb, y0: number, y1: number, a: number, x0 = -20, x1 = W + 20): void {
  if (x1 <= x0 || y1 <= y0) return;
  r.style(...c, 0.35);
  r.s("white", (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, 0, a, y1 - y0);
}

const MEMORY_COLOR: Record<Memory["kind"], Rgb> = { wave: [1, 0.32, 0.05], aurora: [0.55, 0.2, 0.95], flood: [0.1, 0.42, 0.72], pour: [0.95, 0.3, 0.04] };

/** Ricordi dei boss precedenti: preavviso a lampi lenti, poi la quota si riempie. */
function memory(r: Renderer, g: SkyEngine, m: Memory, time: number, z: number): void {
  const c = MEMORY_COLOR[m.kind];
  const a = dimmed(m.kind === "aurora" ? 1 : 0, z);
  const lane = m.kind === "pour" ? TUNE.memory.lane : 0;
  const spans: readonly (readonly [number, number])[] = lane ? [[-20, m.lane - lane], [m.lane + lane, W + 20]] : [[-20, W + 20]];
  const warn = m.t < 0;
  const bottom = m.kind === "flood" && !warn ? floodFront(g, m.t) : r.H + 20;
  const k = warn ? 0.12 + 0.07 * Math.sin(time * 14) : 0.5 * Math.min(1, m.t * 6, (m.hold - m.t) * 5);
  for (const [x0, x1] of spans) fill(r, c, -20, bottom, k * a, x0, x1);
  if (!warn) {
    r.style(...c, 0.75);
    for (let i = 0; i < 26; i++) {
      const x = ((i * 73 + (m.kind === "aurora" ? time * 60 : 0)) % 460) - 30;
      const y = ((i * 131 + time * (m.kind === "aurora" ? 40 : 300)) % (r.H + 200)) - 100;
      if (y > bottom - 40 || (lane && Math.abs(x - m.lane) < lane + 45)) continue;
      r.s("smoke", x, y, m.kind === "aurora" ? 90 : 120, i + time * 0.5, 0.42 * a * Math.min(1, (m.hold - m.t) * 4), m.kind === "aurora" ? 260 : 120);
    }
    if (m.kind === "flood" && bottom < r.H) {
      r.style(0.85, 0.95, 1, 0.5);
      for (let i = 0; i < 14; i++) r.s("smoke", i * 32 - 8, bottom - 6 + Math.sin(i * 2.3 + time * 9) * 12, 70, i + time * 3, 0.6 * a);
    }
  }
  if (!lane) return;
  r.style(...GREEN, 1);
  for (const s of [-1, 1]) {
    r.s("glow", m.lane + s * lane, r.H / 2, 12, 0, 0.75, r.H * 1.7);
    r.s("white", m.lane + s * lane, r.H / 2, 1.8, 0, 0.8, r.H * 1.1);
  }
}

function rays(r: Renderer, b: Crown, layer: Layer, time: number, z: number): void {
  if (b.rays <= 0) return;
  const { n, half } = TUNE.ray;
  const from = TUNE.boss.ring;
  const long = 760;
  for (let i = 0; i < n; i++) {
    if (rayLayer(i) !== layer) continue;
    const q = b.a + (i / n) * TAU;
    const c = Math.cos(q);
    const s = Math.sin(q);
    const x = b.x + c * (from + long / 2);
    const y = b.y + s * (from + long / 2);
    const a = dimmed(layer, z);
    if (b.rays >= 1) ray(r, x, y, q, long, half * 1.5, HAZARD[layer], a);
    else {
      r.style(...HAZARD[layer], 1);
      r.s("white", x, y, 2, q - Math.PI / 2, a * (0.25 + 0.5 * b.rays) * (0.75 + 0.25 * Math.sin(time * 40)), long);
    }
  }
}

/** Tutti i pericoli ambientali di una quota. */
function hazards(r: Renderer, g: SkyEngine, layer: Layer, time: number, z: number): void {
  for (const e of g.en.items) if (e.on && e.type === "bridge") bridgeBeam(r, e, layer, time, z);
  if (g.boss && !g.over) rays(r, g.boss, layer, time, z);
  for (const p of g.pulses) if (p.layer === layer) pulse(r, p, z);
  const m = g.memory;
  if (m && (m.kind === "aurora" ? 1 : 0) === layer) memory(r, g, m, time, z);
}

function emitters(r: Renderer, e: Enemy, z: number): void {
  for (const s of [-1, 1]) {
    const x = s < 0 ? 14 : W - 14;
    r.style(0.01, 0.02, 0.05);
    r.s("emitter", x + 5, e.y + 9, s * 46, 0, 0.5);
    r.style(1, 1, 1, 0, 1 - 0.2 * z);
    r.s("emitter", x, e.y, s * 46, 0, 1);
    r.style(...HAZARD[bridgeLayer(e)], 1);
    r.s("glow", x - s * 9, e.y, 44, 0, 0.8);
  }
}

function craft(r: Renderer, e: Enemy, name: string, w: number, z: number, rot = 0, h = 0): number {
  const a = r.see(e.layer, z, e.flash > 0 ? 0.6 : 0);
  r.s(name, e.x, e.y, w, rot, a, h);
  return a;
}

function lowCraft(r: Renderer, g: SkyEngine, e: Enemy, time: number, z: number): void {
  if (e.type === "barge") {
    r.shadow("barge", e.x, e.y, 82, 0, 0);
    r.style(...CYAN, 1);
    for (const [x, y] of [[-32, -27], [32, -27], [-32, 18], [32, 18]] as const) r.s("glow", e.x + x, e.y + y, 30 + Math.sin(time * 13 + x + y) * 4, 0, 0.6 * dimmed(0, z));
    craft(r, e, "barge", 82, z);
    if (e.tele) r.tele(e.x, e.y + 44, time, 1, 0.8, 0.5);
  } else if (e.type === "tower") {
    r.shadow("tower", e.x, e.y, 66, 0, 0);
    const a = craft(r, e, "tower", 66, z);
    const k = Math.min(1, e.hold / TUNE.pulse.every);
    const next = HAZARD[e.shots % 2 ? 1 : 0];
    r.style(...next, 1);
    r.s("glow", e.x, e.y, 34 + 50 * k, 0, (0.3 + 0.6 * k) * a);
    if (e.tele) r.s("ring", e.x, e.y, 120 - 60 * ((k * TUNE.pulse.every - TUNE.pulse.every + TUNE.pulse.warn) / TUNE.pulse.warn), 0, 0.9);
  } else if (e.type === "twin" && e.layer === 0) twin(r, e, time, z);
  if (e.layer === 0 && g.en.items.some((o) => o.on && o.type === "shielder" && Math.hypot(o.x - e.x, o.y - e.y) < TUNE.shield.r)) {
    r.style(...CYAN, 1);
    r.s("ring", e.x, e.y, 98, 0, (0.55 + 0.2 * Math.sin(time * 8)) * dimmed(0, z));
  }
}

function twin(r: Renderer, e: Enemy, time: number, z: number): void {
  const a = dimmed(e.layer, z);
  const s = e.layer === 1 ? 1 : 0.86;
  r.style(...(e.st ? ([1, 0.2, 0.1] as const) : HAZARD[e.layer === 1 ? 1 : 0]), 1);
  r.s("glow", e.x, e.y, (e.st ? 118 : 96) * s, 0, (e.st ? 0.7 : 0.45) * a);
  for (const o of [-9, 9]) r.s("flame", e.x + o * s, e.y - 40 * s, 9, 0, a, 30 + Math.sin(time * 50 + o) * 5 + (e.st ? 14 : 0));
  craft(r, e, "twin", 74 * s, z);
  if (e.tele) r.tele(e.x, e.y + 32 * s, time, ...HAZARD[e.layer === 1 ? 1 : 0]);
}

function shielder(r: Renderer, e: Enemy, time: number, z: number): void {
  const R = TUNE.shield.r;
  const a = dimmed(1, z);
  r.style(...CYAN, 1);
  r.s("ring", e.x, e.y, R * 2.25, 0, (0.35 + 0.12 * Math.sin(time * 5)) * Math.max(a, 0.6));
  r.s("glow", e.x, e.y, R * 2.1, 0, 0.14 * a);
  craft(r, e, "shielder", 62, z, time * 0.8);
  if (e.tele) r.tele(e.x, e.y, time, ...HAZARD[1]);
}

function crown(r: Renderer, b: Crown, g: SkyEngine, time: number, z: number): void {
  const d = b.st === "dying" ? Math.max(0.35, 1 - b.t / 5) : 1;
  const size = 280;
  r.style(0.01, 0.02, 0.05);
  r.s("cor_ring", b.x + 12, b.y + 20, size, b.a, 0.5);
  r.style(d, d, d);
  r.s("cor_ring", b.x, b.y, size, b.a);
  for (const i of [0, 1, 3, 4]) {
    const q = g.part(i);
    const layer = i < 2 ? 0 : 1;
    const alive = (i < 2 ? b.gens[i as 0 | 1] : b.high[(i - 3) as 0 | 1]) > 0;
    const k = d * (1 - 0.35 * Math.abs(layer - z));
    r.style(k, k, k, 0, 1, (b.flash[i] ?? 0) > 0 ? 0.55 : 0);
    r.s(alive ? (layer ? "cor_gen_high" : "cor_gen_low") : "cor_gen_dead", q.x, q.y, 58);
    if (alive) {
      r.style(...HAZARD[layer], 1);
      r.s("glow", q.x, q.y, 74 + Math.sin(time * 8 + i) * 8, 0, 0.55 * k);
      if (b.st === "p1") r.s("ring", q.x, q.y, 80 + Math.sin(time * 6) * 5, 0, 0.9 * dimmed(layer, z));
    } else if (Math.random() < 0.1) r.spark(q.x, q.y, 1, 14, 1.2, 34, 0.22, 0.25, 0.3, "smoke");
  }
  const open = b.st === "p3" || b.st === "p4" || b.st === "dying";
  const hit = b.st === "p2" || b.st === "p3" || b.st === "p4";
  r.style(d, d, d, 0, 1, b.flash[2] > 0 ? 0.5 : 0);
  r.s(open ? "cor_core" : "cor_core_shut", b.x, b.y, 92, open ? -time * 0.6 : -b.a);
  if (!hit) return;
  // si illumina solo quando dalla tua quota puoi colpirlo
  const live = g.exposed(2, g.p.layer) ? 1 : 0.25;
  r.style(...CYAN, 1);
  r.s("glow", b.x, b.y, 140 + Math.sin(time * 9) * 12, 0, 0.6 * live);
  r.s("ring", b.x, b.y, 112 + Math.sin(time * 6) * 5, 0, 0.9 * live);
}

/** Vento e pioggia: filamenti leggeri, fitti nella tempesta. */
function streaks(r: Renderer, time: number, z: number, storm: number): void {
  const n = Math.round(14 + 34 * storm);
  r.style(0.6, 0.78, 1, 0.7);
  for (let i = 0; i < n; i++) {
    const x = ((i * 97.3 + time * (20 + 60 * storm)) % (W + 40)) - 20;
    const y = ((i * 211.7 + time * (420 + (i % 5) * 80)) % (r.H + 120)) - 60;
    r.s("glow", x, y, 2, 0.08 * storm, (0.10 + 0.24 * storm) * (0.6 + 0.4 * z), 46);
  }
}

export function createTheme(api: EngineApi): { theme: Theme; setup(r: Renderer): void } {
  const theme: Theme = {
    tint: [0.93, 0.97, 1],
    mist: [0.10, 0.15, 0.26],
    cloud: [0.36, 0.44, 0.60],
    gust: [0.15, 0.18, 0.29],
    shade: [0, 0.01, 0.04],
    foam: [0.4, 0.8, 1],
    wash: [[0.02, 0.05, 0.10], [0.3, 0.7, 1]],
    haze: 0,
    player: "player_pearl",
    rock: "isle",
    low(r, g, time, z) {
      if (!isSky(g)) return;
      for (const w of g.winds) wind(r, w, time);
      for (const e of g.en.items) {
        if (!e.on) continue;
        if (e.type === "bridge") emitters(r, e, z);
        else if (e.layer === 1 && (e.type === "twin" || e.type === "shielder" || e.type === "tender")) r.shadow(e.type, e.x, e.y, 70, 0, 1);
        else lowCraft(r, g, e, time, z);
      }
      if (g.p.layer !== 0) hazards(r, g, 0, time, z);
    },
    high(r, g, time, z) {
      if (!isSky(g)) return;
      if (g.boss && !g.over?.win) crown(r, g.boss, g, time, z);
      for (const e of g.en.items) {
        if (!e.on || e.layer !== 1) continue;
        if (e.type === "twin") twin(r, e, time, z);
        else if (e.type === "shielder") shielder(r, e, time, z);
        else if (e.type === "tender") craft(r, e, "tender", 62, z, -Math.PI / 2);
      }
      if (g.p.layer !== 1) hazards(r, g, 1, time, z);
    },
    over(r, g, time, z) {
      if (isSky(g)) {
        // i pericoli della quota in cui voli stanno sopra a tutto: nulla li deve nascondere
        hazards(r, g, g.p.layer, time, z);
        for (const b of g.bolts) bolt(r, b, time);
      }
      streaks(r, time, z, r.storm);
    },
    on(r: Renderer, ev: GameEvent) {
      const { x, y } = ev;
      switch (ev.type) {
        case "wind":
          r.ring(x, y, ev.a ? 20 : 90, ev.a ? 90 : 20, 0.45, ...(ev.a ? CYAN : LIME));
          r.spark(x, y, 12, 170, 0.5, 7, ...(ev.a ? CYAN : LIME));
          break;
        case "bolt":
          for (let i = 0; i < 5; i++) r.spark(x, (r.H * (i + 0.5)) / 5, 4, 190, 0.35, 8, 0.6, 0.85, 1);
          r.shake(0.22);
          break;
        case "block":
          r.spark(x, y, 2, 120, 0.2, 7, ...CYAN);
          break;
        case "pulse":
          r.ring(x, y, 60, 14, 0.25, ...HAZARD[ev.a ? 1 : 0]);
          break;
        case "rays":
          r.shake(0.4);
          break;
        case "memoryHit":
          r.shake(0.6);
          break;
        case "rage":
          r.ring(x, y, 16, 90, 0.5, 1, 0.3, 0.15);
          break;
      }
    },
  };
  return {
    theme,
    setup(r) {
      theme.prog = r.prog(api.screenVs, SKY_FS);
    },
  };
}
