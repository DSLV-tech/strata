import { sprites } from "./art";
import type { Enemy, EngineApi, GameEvent, Program, Renderer, Theme } from "./engine";
import type { Leviathan, PolarEngine, Vent } from "./game";
import { fenceLive, isPolar, SubState, TUNE } from "./game";
import { AURORA_FS, ICE_FS } from "./shaders";

const W = 400;
/** Lo scafo misura 350 unita' ogni 900 pixel: le chele sporgono oltre. */
const HULL = sprites.lev_hull[2] / 900;
const MINT = [0.35, 1, 0.75] as const;
const VIOLET = [0.8, 0.4, 1] as const;

/** Scarica elettrica a linea spezzata, ridisegnata a ogni fotogramma. */
function bolt(r: Renderer, x0: number, y0: number, x1: number, y1: number, jag: number, power: number, color: readonly [number, number, number]): void {
  const n = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 17));
  const nx = -(y1 - y0);
  const ny = x1 - x0;
  const len = Math.hypot(nx, ny) || 1;
  let px = x0;
  let py = y0;
  for (let i = 1; i <= n; i++) {
    const k = i / n;
    const j = i === n ? 0 : (Math.random() - 0.5) * 2 * jag;
    const x = x0 + (x1 - x0) * k + (nx / len) * j;
    const y = y0 + (y1 - y0) * k + (ny / len) * j;
    const seg = Math.hypot(x - px, y - py);
    const rot = Math.atan2(y - py, x - px) - Math.PI / 2;
    const cx = (x + px) / 2;
    const cy = (y + py) / 2;
    r.style(...color, 1);
    r.s("glow", cx, cy, 20, rot, 0.55 * power, seg * 2.1);
    r.style(0.92, 0.97, 1, 0.8);
    r.s("white", cx, cy, 2.1, rot, power, seg + 1.5);
    px = x;
    py = y;
  }
}

/** Crepe che si aprono a stella: stesso segnale per sottomarini, bocche di ghiaccio e Leviatano. */
function cracks(r: Renderer, x: number, y: number, size: number, k: number, seed: number, hot: boolean): void {
  const arms = 9;
  for (let i = 0; i < arms; i++) {
    let a = (i / arms) * Math.PI * 2 + Math.sin(seed * 12.9 + i * 78.2) * 0.35;
    let px = x;
    let py = y;
    const reach = size * k * (0.7 + 0.3 * Math.sin(seed * 3.1 + i * 5.7));
    for (let j = 0; j < 3; j++) {
      a += Math.sin(seed * 7.7 + i * 3.3 + j * 9.1) * 0.55;
      const l = reach / 3;
      const cx = px + (Math.cos(a) * l) / 2;
      const cy = py + (Math.sin(a) * l) / 2;
      r.style(0.01, 0.05, 0.09);
      r.s("white", cx, cy, 4.6 - j * 1.2, a - Math.PI / 2, 0.85, l + 1);
      r.style(hot ? 1 : 0.35, hot ? 0.45 : 0.95, hot ? 0.12 : 1, 1);
      r.s("glow", cx, cy, 9 - j * 2, a - Math.PI / 2, 0.75 * k, l * 1.5);
      px += Math.cos(a) * l;
      py += Math.sin(a) * l;
    }
  }
}

function vent(r: Renderer, v: Vent, time: number): void {
  const { warn, hold, r: rad } = TUNE.vent;
  if (v.t < 0) {
    const k = 1 + v.t / warn;
    cracks(r, v.x, v.y, rad * 1.15, Math.min(1, k * 1.6), v.x, true);
    r.style(1, 0.5, 0.15, 1);
    r.s("glow", v.x, v.y, rad * 2.6, 0, 0.16 + 0.34 * k);
    r.s("ring", v.x, v.y, rad * 2.35 * (1.5 - 0.5 * k), 0, 0.35 + 0.5 * k);
    return;
  }
  const k = v.t / hold;
  r.style(0.75, 0.95, 1, 0.75);
  r.s("smoke", v.x, v.y, rad * (1.7 + k * 1.1), time * 3 + v.x, 1 - k);
  r.s("star", v.x, v.y, rad * 3.2, v.x, 1 - k);
}

function submarine(r: Renderer, e: Enemy, time: number, z: number): void {
  if (e.st === SubState.Up) {
    const age = TUNE.sub.up - e.cd;
    r.style();
    r.s("foam", e.x, e.y, 104 + Math.sin(time * 2) * 3, time * 0.06, 0.7 * (1 - 0.4 * z), 150);
    r.shadow("sub", e.x, e.y, 42, 0, 0);
    const flash = e.flash > 0 ? 0.6 : Math.max(0, 0.7 - age * 2);
    r.s("sub", e.x, e.y, 42 * (0.9 + 0.1 * Math.min(1, age * 5)), 0, r.see(0, z, flash));
    if (e.tele) r.tele(e.x, e.y + 44, time, 1, 1, 1);
    return;
  }
  // sotto il ghiaccio resta una sagoma scura con la scia di luce della torretta
  const fade = e.shots >= TUNE.sub.visits ? Math.max(0, 1 - (e.y - r.H * 0.25) / 260) : Math.min(1, e.t);
  r.style(0, 0.03, 0.06);
  r.s("sub", e.x, e.y, 38, 0, 0.62 * fade);
  r.style(0.2, 0.9, 1, 1);
  r.s("glow", e.x, e.y + 8, 40 + Math.sin(time * 8) * 6, 0, 0.45 * fade);
  if (e.st === SubState.Crack) cracks(r, e.x, e.y, 66, Math.min(1, 1.2 - e.cd / TUNE.sub.crack), e.tx, false);
}

function fence(r: Renderer, e: Enemy, time: number, z: number): void {
  const live = fenceLive(e);
  const dim = 1 - 0.55 * z;
  if (live) {
    for (let i = 0; i < 2; i++) bolt(r, e.x - e.tx, e.y, e.x + e.tx, e.y, 9, dim * (i ? 0.6 : 1), [0.3, 0.75, 1]);
  } else if (e.tele) {
    r.style(0.35, 0.8, 1, 1);
    r.s("glow", e.x, e.y, 10, Math.PI / 2, (0.35 + 0.35 * Math.sin(time * 50)) * dim, e.tx * 2.6);
  } else {
    // varco aperto: guida verde, lo stesso codice colore delle chiuse
    r.style(0.25, 1, 0.45, 1);
    r.s("glow", e.x, e.y, 7, Math.PI / 2, 0.4 * dim, e.tx * 2.2);
  }
  for (const s of [-1, 1]) {
    const x = e.x + s * e.tx;
    r.style(0, 0.03, 0.05);
    r.s("blob", x + 6, e.y + 8, 82, 0, 0.5);
    r.s("pylon", x, e.y, 54, 0, r.see(0, z, e.flash > 0 ? 0.6 : 0));
    r.style(...(live ? ([0.35, 0.75, 1] as const) : ([0.25, 1, 0.45] as const)), 1);
    r.s("glow", x, e.y, live ? 74 + Math.random() * 16 : 40, 0, (live ? 0.9 : 0.5) * dim);
  }
}

function mine(r: Renderer, e: Enemy, time: number, z: number): void {
  const pulse = e.tele ? 0.5 + 0.5 * Math.sin(time * 40) : 0;
  const a = r.see(1, z, e.flash > 0 ? 0.6 : pulse * 0.5);
  r.s("mine", e.x, e.y, 50, time * 0.7 + e.k, a);
  r.style(1, 0.25, 0.85, 1);
  r.s("glow", e.x, e.y, 46 + 40 * pulse + Math.sin(time * 5 + e.k) * 5, 0, 0.6 * a);
  if (e.tele) r.s("ring", e.x, e.y, TUNE.mine.range * 2 * (0.5 + 0.5 * (1 - e.hold / TUNE.mine.fuse)), 0, 0.8 * a);
}

function hull(r: Renderer, b: Leviathan, time: number, z: number, won: boolean): void {
  if (won) return;
  const up = 1 - b.depth;
  if (up <= 0.01) return;
  const { x, y } = b;
  const dying = b.st === "dying" ? Math.max(0.45, 1 - b.t / 5) : 1;
  const size = 330 + 20 * up;
  const part = (dx: number): number => x + (dx * size) / 350;
  const py = y + TUNE.boss.partY;
  r.style(0.01, 0.02, 0.04);
  r.s("lev_hull", x + 12, y + 18, size * HULL, 0, 0.42 * up);
  r.style(dying, dying, dying, 0, 1, b.st === "enter" ? 0.6 * b.depth : 0);
  r.s("lev_hull", x, y, size * HULL, 0, up);
  r.style(0.1, 0.8, 1, 1);
  for (const s of [-1, 1]) r.s("glow", part(s * 52), y - 7, 46 + Math.sin(time * 7 + s) * 6, 0, 0.6 * up);

  for (const i of [0, 1] as const) {
    const px = part(i ? 105 : -105);
    const alive = b.gens[i] > 0;
    const hot = alive && b.st === "p1";
    const dim = 1 - (1 - z) * 0.35;
    r.style(dim, dim, dim, 0, dim, b.flash[i] > 0 ? 0.55 : 0);
    r.s(alive ? "lev_coil" : "lev_coil_dead", px, py, 72, alive ? time * (i ? -0.8 : 0.8) : 0, up);
    if (hot) {
      r.style(...VIOLET, 1);
      r.s("glow", px, py, 104 + Math.sin(time * 10 + i) * 12, 0, 0.75 * dim);
      r.s("ring", px, py, 92 + Math.sin(time * 6) * 4, 0, 0.8 * dim);
      if (Math.random() < 0.35) {
        const a = Math.random() * 6.28;
        bolt(r, px, py, px + Math.cos(a) * 40, py + Math.sin(a) * 40, 6, 0.8, VIOLET);
      }
    } else if (!alive && up > 0.9 && Math.random() < 0.1) r.spark(px, py, 1, 14, 1.2, 38, 0.25, 0.25, 0.28, "smoke");
  }

  const open = b.st === "p3" && b.flip <= 0;
  const color = b.side === 1 ? VIOLET : ([1, 0.55, 0.15] as const);
  r.style(dying, dying, dying, 0, 1, b.flash[2] > 0 ? 0.5 : 0);
  r.s(open || b.st === "dying" ? "lev_core" : "lev_core_shut", x, py, 70, open ? time * 0.6 : 0, up);
  if (open) {
    r.style(...color, 1);
    r.s("glow", x, py, 150 + Math.sin(time * 11) * 14, 0, 0.36);
    // l'anello si stringe quando il nucleo sta per cambiare quota
    r.s("ring", x, py, 104 + 60 * (1 - b.stay / TUNE.boss.stay), 0, 0.9);
  } else if (b.st === "p3") {
    const next = b.side === 1 ? ([1, 0.55, 0.15] as const) : VIOLET;
    r.style(...next, 1);
    r.s("ring", x, py, 190 - 110 * (b.flip / TUNE.boss.flip), 0, 0.5 + 0.5 * Math.sin(time * 40));
  }
}

function drawAurora(r: Renderer, prog: Program, power: number, amp: number, time: number): void {
  const gl = r.gl;
  r.flush();
  gl.useProgram(prog.p);
  gl.uniform4fv(prog.u.cam ?? null, r.cam);
  gl.uniform1f(prog.u.H ?? null, r.H);
  gl.uniform1f(prog.u.time ?? null, time % 1000);
  gl.uniform1f(prog.u.storm ?? null, power);
  gl.uniform1f(prog.u.amp ?? null, amp);
  gl.bindTexture(gl.TEXTURE_2D, r.waves.t);
  gl.bindVertexArray(r.vao2);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.useProgram(r.spr.p);
  gl.bindVertexArray(r.vao);
  r.cur = null;
  r.tex(r.atlas);
}

function snow(r: Renderer, time: number, z: number): void {
  const gust = r.storm;
  r.style(0.8, 0.92, 1, 0.5);
  for (let i = 0; i < 54; i++) {
    const near = (i % 4) / 3;
    const x = ((i * 97.3 - time * (26 + 190 * gust) * (0.6 + near) + 9e4) % (W + 60)) - 30;
    const y = ((i * 211.7 + time * (150 + 170 * near + 160 * gust)) % (r.H + 60)) - 30;
    r.s("glow", x, y, 3 + 3.4 * near, 0.25 + 0.6 * gust, (0.3 + 0.35 * near) * (0.5 + 0.5 * z), (3 + 3.4 * near) * (1 + 3.2 * gust));
  }
}

function strikes(r: Renderer, g: PolarEngine): void {
  // fulmini verticali ai lati del caccia: l'alta quota e' tutta pericolosa, ma il centro resta leggibile
  for (let i = 0; i < 2; i++) {
    if (Math.random() > 0.55) continue;
    const x = Math.random() * W;
    bolt(r, x, -20, x + (Math.random() - 0.5) * 160, r.H + 20, 20, 0.35 + 0.65 * g.p.z, i ? MINT : VIOLET);
  }
}

export function createTheme(api: EngineApi): { theme: Theme; setup(r: Renderer): void } {
  let aurora: Program | null = null;
  const theme: Theme = {
    tint: [0.88, 0.95, 1],
    mist: [0.42, 0.56, 0.74],
    cloud: [0.74, 0.86, 1],
    gust: [0.5, 0.62, 0.82],
    shade: [0, 0.02, 0.06],
    foam: [0.75, 0.93, 1],
    player: "player_ice",
    rock: "berg",
    low(r, g, time, z) {
      if (!isPolar(g)) return;
      const b = g.boss;
      if (b && b.depth > 0.02 && !g.over?.win) {
        r.style(0, 0.02, 0.05);
        r.s("lev_hull", b.x, b.y, 316 * HULL, 0, 0.62 * b.depth);
        r.style(0.1, 0.8, 1, 1);
        for (const s of [-1, 1]) r.s("glow", b.x + s * 48, b.y - 6, 70, 0, 0.35 * b.depth);
        if (b.st === "enter") cracks(r, b.x, b.y, 190, Math.min(1, b.t / 1.9), 4, false);
      }
      for (const v of g.vents) vent(r, v, time);
      for (const e of g.en.items) {
        if (!e.on) continue;
        if (e.type === "sub") submarine(r, e, time, z);
        else if (e.type === "fence") fence(r, e, time, z);
        else if (e.type === "mine") r.shadow("mine", e.x, e.y, 48, time * 0.7 + e.k, 1);
      }
    },
    high(r, g, time, z) {
      if (!isPolar(g)) return;
      if (g.boss) hull(r, g.boss, time, z, !!g.over?.win);
      for (const e of g.en.items) if (e.on && e.type === "mine") mine(r, e, time, z);
    },
    over(r, g, time, z) {
      const a = isPolar(g) ? g.aurora : null;
      const power = !a ? 0 : a.t < 0 ? 0.3 * (1 + a.t / TUNE.aurora.warn) * (0.7 + 0.3 * Math.sin(time * 22)) : Math.min(1, (a.hold - a.t) * 3);
      // in bassa quota, a cielo quieto, il velo non si vede: niente passata a tutto schermo
      const amp = (0.15 + 0.05 * r.storm) * z;
      if (aurora && power + amp > 0.01) drawAurora(r, aurora, power * (0.55 + 0.45 * z), amp, time);
      if (a && a.t >= 0 && isPolar(g)) strikes(r, g);
      snow(r, time, z);
    },
    on(r: Renderer, ev: GameEvent) {
      const { x, y } = ev;
      switch (ev.type) {
        case "breach": {
          const big = ev.a === 1;
          r.ring(x, y, big ? 60 : 20, big ? 250 : 84, big ? 1.1 : 0.8, 0.75, 0.93, 1, "foam");
          r.ring(x, y, 14, big ? 300 : 96, 0.45, 0.7, 0.95, 1);
          for (let i = 0; i < (big ? 9 : 3); i++) r.spark(x + (Math.random() - 0.5) * (big ? 280 : 40), y + (Math.random() - 0.5) * (big ? 120 : 70), 4, 150, 0.8, 8, 0.6, 0.76, 0.88, "chip");
          r.spark(x, y, big ? 14 : 6, big ? 150 : 60, 1, 54, 0.7, 0.85, 0.95, "smoke");
          r.shake(big ? 0.9 : 0.3);
          break;
        }
        case "dive":
          r.ring(x, y, 80, 20, 0.7, 0.75, 0.93, 1, "foam");
          break;
        case "erupt":
          r.ring(x, y, 12, 74, 0.5, 0.75, 0.95, 1);
          r.spark(x, y, 9, 210, 0.7, 8, 0.6, 0.78, 0.9, "chip");
          r.spark(x, y, 8, 120, 0.4, 9, 0.6, 0.9, 1);
          r.shake(0.3);
          break;
        case "crack":
          r.spark(x, y, 5, 90, 0.5, 5, 0.6, 0.78, 0.9, "chip");
          break;
        case "blast":
          r.boom(x, y, 96);
          r.spark(x, y, 12, 220, 0.45, 8, 0.4, 0.8, 1);
          break;
        case "auroraHit":
          r.shake(0.45);
          break;
        case "gap":
          r.ring(x, y, 20, 110, 0.5, 0.5, 1, 0.6);
          break;
      }
    },
  };
  return {
    theme,
    setup(r) {
      theme.prog = r.prog(api.screenVs, ICE_FS);
      aurora = r.prog(api.screenVs, AURORA_FS);
    },
  };
}
