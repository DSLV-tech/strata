import type { Enemy, Engine, EngineApi, GameEvent, Program, Renderer, Theme } from "../polar/engine";
import type { Blast, Crucible, ForgeEngine, Pour } from "./game";
import { Drill, isForge, plumeOn, Tank, TUNE } from "./game";
import { ASH_FS, LAVA_FS, POUR_FS } from "./shaders";

const W = 400;
/** Scafo del boss: larghezza in unita' e scarto verso il basso, perche' la testa sporge oltre il centro. */
const HULL = 374;
const HULL_Y = 12;
const PURPLE = [0.8, 0.35, 1] as const;
const GREEN = [0.25, 1, 0.45] as const;

const ember = (r: Renderer, x: number, y: number, n: number, speed: number, size = 8): void => r.spark(x, y, n, speed, 0.7, size, 1, 0.5, 0.12);

/** Bersaglio a terra o in quota: l'anello si chiude sul punto e nel momento dell'impatto. */
function mark(r: Renderer, b: Blast, time: number, z: number): void {
  const { warn, r: rad } = TUNE[b.kind];
  const k = 1 + b.t / warn;
  if (k < 0) return;
  const dim = 1 - 0.55 * Math.abs(b.layer - z);
  const c = b.layer === 1 ? PURPLE : ([1, 0.72, 0.2] as const);
  r.style(0.02, 0, 0);
  r.s("blob", b.x, b.y, rad * 2.5, 0, 0.42 * dim * k);
  r.style(...c, 1);
  r.s("ring", b.x, b.y, rad * 2.25, 0, (0.35 + 0.35 * k) * dim);
  r.s("ring", b.x, b.y, rad * 2.25 * (1.9 - 0.9 * k), 0, (0.3 + 0.6 * k) * dim);
  r.s("glow", b.x, b.y, rad * (1.1 + 1.2 * k), 0, (0.18 + 0.4 * k * (0.7 + 0.3 * Math.sin(time * 34))) * dim);
  if (b.kind === "geyser") return;
  // la bomba arriva dall'alto a sinistra e si rimpicciolisce avvicinandosi al punto
  const f = (1 - k) * (b.kind === "meteor" ? 420 : 170);
  const x = b.x - f * 0.42;
  const y = b.y - f;
  const size = b.kind === "meteor" ? 34 + 26 * (1 - k) : 15 + 10 * (1 - k);
  const a = Math.min(1, k * 5) * dim;
  r.style(1, 0.5, 0.12, 1);
  r.s("glow", x - size * 0.4, y - size, size * 1.7, -0.4, 0.75 * a, size * 4.4);
  r.style(1, 0.62, 0.42);
  r.s("slag0", x, y, size, time * 5 + b.x, a);
  r.style(1, 0.7, 0.25, 1);
  r.s("glow", x, y, size * 1.5, 0, 0.6 * a);
}

function burst(r: Renderer, b: Blast, time: number, z: number): void {
  const { hold, r: rad } = TUNE[b.kind];
  const k = b.t / hold;
  const a = (1 - k * k) * (1 - 0.55 * Math.abs(b.layer - z));
  if (b.kind === "geyser") {
    // colonna di lava vista dall'alto: getto al centro e corona di spruzzi
    r.style(1, 0.36, 0.05, 0.75);
    for (let i = 0; i < 7; i++) {
      const q = (i / 7) * 6.283 + b.x;
      const d = rad * (0.25 + 0.55 * Math.sqrt(k));
      r.s("smoke", b.x + Math.cos(q) * d, b.y + Math.sin(q) * d, rad * 1.15, q + time * 2, 0.8 * a);
    }
    r.style(1, 0.75, 0.3, 0.9);
    r.s("smoke", b.x, b.y, rad * (1.2 + 0.25 * Math.sin(time * 40)), time * 4, a);
  }
  r.style(1, 0.6, 0.2, 1);
  r.s("glow", b.x, b.y, rad * 3, 0, 0.55 * a);
  r.s("ring", b.x, b.y, rad * 2.25, 0, 0.8 * a);
}

function tank(r: Renderer, e: Enemy, time: number, z: number): void {
  const a = r.see(0, z, e.flash > 0 ? 0.6 : 0);
  r.shadow("tank", e.x, e.y, 46, 0, 0);
  r.see(0, z, e.flash > 0 ? 0.6 : 0);
  r.s("tank", e.x, e.y, 46, 0, a);
  const c = Math.cos(e.ang);
  const s = Math.sin(e.ang);
  if (e.st === Tank.Fire) {
    const n = 11;
    const start = Math.min(1, (TUNE.tank.fire - e.hold) * 5) * Math.min(1, e.hold * 6);
    for (let i = 0; i < n; i++) {
      const u = (((i / n + time * 1.9) % 1) * TUNE.tank.reach + 24) * start;
      const k = u / TUNE.tank.reach;
      const w = 16 + 44 * k;
      r.style(1, 0.62 - 0.3 * k, 0.22 - 0.18 * k, 0.8);
      r.s("smoke", e.x + c * u + Math.sin(time * 31 + i * 9) * 4 * k, e.y + s * u, w * 1.35, time * 6 + i * 2, a * (1 - 0.65 * k));
    }
    r.style(1, 0.85, 0.5, 1);
    r.s("glow", e.x + c * 52, e.y + s * 52, 26, e.ang - Math.PI / 2, a, 110);
  } else if (e.st === Tank.Aim) {
    // il cono che sta per bruciare
    const k = 1 - e.hold / TUNE.tank.aim;
    r.style(1, 0.7, 0.2, 1);
    for (const o of [-0.13, 0.13]) r.s("white", e.x + Math.cos(e.ang + o) * 112, e.y + Math.sin(e.ang + o) * 112, 1.6, e.ang + o - Math.PI / 2, (0.25 + 0.5 * k) * a, 176);
    r.tele(e.x + c * 32, e.y + s * 32, time, 1, 0.8, 0.35);
  }
  r.see(0, z, e.flash > 0 ? 0.6 : 0);
  r.s("tank_gun", e.x, e.y, 28, e.ang - Math.PI / 2, a);
}

function drill(r: Renderer, e: Enemy, time: number, z: number): void {
  const dim = 1 - 0.55 * z;
  if (e.st === Drill.Up) {
    const a = r.see(0, z, e.flash > 0 ? 0.6 : 0);
    const grow = Math.min(1, (TUNE.drill.up - e.cd) * 6) * Math.min(1, e.cd * 5);
    r.style(0.04, 0.01, 0);
    r.s("blob", e.x + 5, e.y + 7, 96 * grow, 0, 0.75 * a);
    r.style(1, 0.4, 0.08, 1);
    r.s("glow", e.x, e.y, 104 * grow, 0, 0.5 * a);
    r.see(0, z, e.flash > 0 ? 0.6 : 0);
    r.s("drill", e.x, e.y, 62 * (0.6 + 0.4 * grow), time * 9, a);
    if (e.tele) r.tele(e.x, e.y, time, 1, 1, 1);
    return;
  }
  // sotto la crosta: un rigonfiamento incandescente che ti segue
  const k = e.st === Drill.Crack ? 1 - e.cd / TUNE.drill.crack : 0;
  const fade = Math.min(1, e.t * 2) * (e.shots >= TUNE.drill.visits ? Math.max(0, e.cd / TUNE.drill.deep) : 1) * dim;
  r.style(1, 0.42, 0.06, 1);
  r.s("glow", e.x, e.y, 70 + 40 * k + Math.sin(time * 17) * 6, 0, (0.4 + 0.5 * k) * fade);
  r.style(0.10, 0.06, 0.05);
  for (let i = 0; i < 6; i++) {
    const q = (i / 6) * 6.283 + time * (1.5 + 5 * k);
    r.s("white", e.x + Math.cos(q) * (15 + 10 * k), e.y + Math.sin(q) * (15 + 10 * k), 8, q * 2, fade, 7);
  }
  if (e.st === Drill.Crack) {
    r.style(1, 0.75, 0.25, 1);
    r.s("ring", e.x, e.y, 66 * (1.8 - 0.8 * k), 0, 0.4 + 0.6 * k);
    if (Math.random() < 0.4) r.spark(e.x, e.y, 1, 90, 0.5, 6, 0.16, 0.10, 0.09, "chip");
  }
}

function bridge(r: Renderer, e: Enemy, z: number): void {
  const w = 280;
  const a = 1 - 0.45 * z;
  for (const s of [-1, 1]) {
    const x = e.x + s * (TUNE.bridge.half + w / 2);
    r.style(0.02, 0.01, 0.01);
    r.s("bridge", x + 9, e.y + 15, s * w, 0, 0.5 * a, 58);
    r.style(1, 0.94, 0.88, 0, 1 - 0.4 * z);
    r.s("bridge", x, e.y, s * w, 0, a, 58);
    // varco aperto: verde, lo stesso codice della chiusa e delle barriere
    r.style(...GREEN, 1);
    r.s("glow", e.x + s * TUNE.bridge.half, e.y, 30, 0, 0.75 * a, 58);
  }
}

function stackBase(r: Renderer, e: Enemy, z: number): void {
  r.style(0.02, 0.01, 0.01);
  r.s("blob", e.x + 7, e.y + 9, 88, 0, 0.55);
  const a = r.see(0, z, e.flash > 0 ? 0.6 : 0);
  r.s("stack", e.x, e.y, 60, 0, Math.max(a, 0.75));
}

function plume(r: Renderer, e: Enemy, time: number, z: number): void {
  const { on, r: rad } = TUNE.stack;
  const a = 0.45 + 0.55 * z;
  if (plumeOn(e)) {
    const k = Math.min(1, e.hold * 5) * Math.min(1, (on - e.hold) * 5);
    r.style(0.95, 0.32, 0.10, 0.55);
    for (let i = 0; i < 6; i++) {
      const q = i * 1.05 + time * 1.6;
      r.s("smoke", e.x + Math.cos(q) * rad * 0.48, e.y + Math.sin(q) * rad * 0.48, rad * 1.45, q * 2, 0.75 * a * k);
    }
    r.style(1, 0.78, 0.4, 1);
    r.s("glow", e.x, e.y, rad * 1.9, 0, 0.7 * a * k);
    r.style(...PURPLE, 1);
    r.s("ring", e.x, e.y, rad * 2.25, 0, 0.8 * a * k);
  } else if (e.tele) {
    r.style(...PURPLE, 1);
    r.s("ring", e.x, e.y, rad * 2.25, 0, (0.45 + 0.4 * Math.sin(time * 40)) * a);
    r.s("glow", e.x, e.y, 60, 0, 0.6 * a);
  } else if (Math.random() < 0.12) r.spark(e.x, e.y, 1, 16, 1.4, 34, 0.2, 0.17, 0.17, "smoke");
}

function bomber(r: Renderer, e: Enemy, time: number, z: number): void {
  const a = r.see(1, z, e.flash > 0 ? 0.6 : 0);
  r.style(1, 0.7, 0.35, 1);
  for (const s of [-22, 22]) r.s("flame", e.x + s, e.y - 34, 13, 0, a, 34 + Math.sin(time * 50 + s) * 5);
  r.see(1, z, e.flash > 0 ? 0.6 : 0);
  r.s("bomber", e.x, e.y, 100, 0, a);
  if (!e.tele) return;
  if (e.shots % 2) r.tele(e.x, e.y + 26, time, ...PURPLE);
  else r.tele(e.x, e.y + 26, time, 1, 0.7, 0.2);
}

function drawPass(r: Renderer, prog: Program, set: (gl: WebGL2RenderingContext) => void, time: number): void {
  const gl = r.gl;
  r.flush();
  gl.useProgram(prog.p);
  gl.uniform4fv(prog.u.cam ?? null, r.cam);
  gl.uniform1f(prog.u.H ?? null, r.H);
  gl.uniform1f(prog.u.time ?? null, time % 1000);
  set(gl);
  gl.bindTexture(gl.TEXTURE_2D, r.waves.t);
  gl.bindVertexArray(r.vao2);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.useProgram(r.spr.p);
  gl.bindVertexArray(r.vao);
  r.cur = null;
  r.tex(r.atlas);
}

function drawPour(r: Renderer, prog: Program, s: Pour, b: Crucible, time: number, z: number): void {
  const mid = (b.y + 70 + r.H) / 2;
  const long = r.H - b.y - 70;
  if (s.t < 0) {
    const k = 1 + s.t / TUNE.pour.warn;
    r.style(1, 0.3, 0.05, 0.6);
    for (const [x0, x1] of [[-20, s.lane - s.half], [s.lane + s.half, W + 20]] as const) if (x1 > x0) r.s("white", (x0 + x1) / 2, mid, x1 - x0, 0, 0.10 + 0.14 * k + 0.06 * Math.sin(time * 20), long);
  } else {
    const run = Math.min(1, s.t / 0.22);
    drawPass(r, prog, (gl) => {
      gl.uniform3f(prog.u.beam ?? null, s.lane, s.half, Math.min(1, (s.hold - s.t) * 4) * (1 - 0.45 * z));
      gl.uniform2f(prog.u.jets ?? null, b.y + 62, b.y + 62 + (r.H + 120 - b.y) * run);
    }, time);
  }
  r.style(...GREEN, 1);
  for (const o of [-1, 1]) {
    r.s("glow", s.lane + o * s.half, mid, 12, 0, 0.75, long * 1.4);
    r.s("white", s.lane + o * s.half, mid, 1.6, 0, 0.7, long);
  }
}

function boss(r: Renderer, b: Crucible, time: number, z: number): void {
  const d = b.st === "dying" ? Math.max(0.4, 1 - b.t / 5) : 1;
  const dim = d * (1 - 0.25 * z);
  r.style(0.02, 0.01, 0.01);
  r.s("cru_hull", b.x + 10, b.y + HULL_Y + 16, HULL, 0, 0.55);
  r.style(dim, dim, dim);
  r.s("cru_hull", b.x, b.y + HULL_Y, HULL);
  // occhi e fauci del toro pulsano con la pressione
  r.style(1, 0.45, 0.08, 1);
  for (const s of [-1, 1]) r.s("glow", b.x + s * 13, b.y + 78, 24, 0, (0.4 + 0.2 * Math.sin(time * 5)) * d);
  r.s("glow", b.x, b.y + 102, 46, 0, (0.4 + 0.25 * Math.sin(time * 5 + 1)) * d, 34);
  const q = { x: b.x, y: b.y + 22 };
  const open = b.st === "p3" || b.st === "dying";
  const hit = b.st === "p2" || b.st === "p3";
  r.style(dim, dim, dim, 0, 1, b.flash[2] > 0 ? 0.5 : 0);
  r.s(open ? "cru_core" : "cru_pot", q.x, q.y, 76, open ? time * 0.7 : 0);
  if (!hit) return;
  const live = 1 - 0.55 * z;
  r.style(1, 0.55, 0.15, 1);
  r.s("glow", q.x, q.y, 128 + Math.sin(time * 9) * 12, 0, (open ? 0.6 : 0.42) * live);
  r.s("ring", q.x, q.y, 104 + Math.sin(time * 6) * 5, 0, 0.85 * live);
}

/** Le ciminiere arrivano in alta quota: si disegnano sopra le nuvole, con la base sfalsata. */
function chimneys(r: Renderer, b: Crucible, time: number, z: number): void {
  const d = b.st === "dying" ? Math.max(0.4, 1 - b.t / 5) : 1;
  for (const i of [0, 1] as const) {
    const x = b.x + (i ? 105 : -105);
    const y = b.y - 4;
    const alive = b.gens[i] > 0;
    const k = d * (1 - (1 - z) * 0.3);
    r.style(k, k, k, 0, 1, b.flash[i] > 0 ? 0.55 : 0);
    r.s(alive ? "cru_stack" : "cru_stack_dead", x, y, 82);
    if (alive) {
      r.style(...PURPLE, 1);
      r.s("glow", x, y, 86 + Math.sin(time * 8 + i) * 10, 0, 0.55 * k);
      if (b.st === "p1") r.s("ring", x, y, 106 + Math.sin(time * 6) * 5, 0, 0.85 * k);
      if (Math.random() < 0.10) r.spark(x, y, 1, 18, 1.6, 50, 0.22, 0.18, 0.2, "smoke");
    } else if (Math.random() < 0.14) r.spark(x, y, 1, 14, 1.3, 40, 0.2, 0.18, 0.18, "smoke");
  }
}

/** Scia di brace e cenere: leggera sempre, fitta durante l'eruzione. */
function embers(r: Renderer, time: number, z: number, ash: number): void {
  const n = Math.round(20 + 26 * ash);
  for (let i = 0; i < n; i++) {
    const near = (i % 4) / 3;
    const x = ((i * 97.3 + Math.sin(time * 0.8 + i) * 26 + time * (14 + 70 * ash) * (0.5 + near)) % (W + 40)) - 20;
    const y = ((i * 211.7 + time * (90 + 120 * near + 180 * ash)) % (r.H + 40)) - 20;
    if (i % 3) r.style(0.42, 0.36, 0.35);
    else r.style(1, 0.45, 0.1, 1);
    const s = 2.4 + 2.6 * near;
    r.s(i % 3 ? "white" : "glow", x, y, i % 3 ? s * 0.55 : s * 1.6, time * 2 + i, (0.25 + 0.3 * near) * (0.6 + 0.4 * z) * (0.6 + 0.4 * Math.sin(time * 6 + i)));
  }
}

/** Calore: arco sotto l'aereo, da spento a pieno. Compare solo quando serve. */
function heatArc(r: Renderer, g: ForgeEngine, time: number): void {
  const p = g.p;
  const k = g.heat / 100;
  if (k < 0.12 || p.dead) return;
  const show = Math.min(1, (k - 0.12) * 5);
  const alert = g.heat >= TUNE.heat.alert;
  const blink = alert ? 0.7 + 0.3 * Math.sin(time * 22) : 1;
  const n = 18;
  for (let i = 0; i < n; i++) {
    const q = Math.PI * (0.86 - (0.72 * i) / (n - 1));
    const x = p.x + Math.cos(q) * 56;
    const y = p.y + Math.sin(q) * 56;
    const on = (i + 0.5) / n < k;
    r.style(0.03, 0.01, 0.01);
    r.s("white", x, y, 7, q, 0.6 * show, 8);
    if (on) r.style(1, 0.86 - 0.72 * (i / n), 0.22 - 0.16 * (i / n));
    else r.style(0.42, 0.36, 0.34);
    r.s("white", x, y, 4.6, q, (on ? blink : 0.55) * show, 5.4);
  }
  if (!alert) return;
  // bordo dello schermo arroventato
  const a = ((g.heat - TUNE.heat.alert) / (100 - TUNE.heat.alert)) * blink;
  r.style(1, 0.22, 0.04, 1);
  for (const x of [0, W]) r.s("glow", x, r.H / 2, 110, 0, 0.55 * a, r.H * 1.5);
}

const near = (g: Engine): number => (isForge(g) && g.ash ? (g.ash.t < 0 ? 0.35 * (1 + g.ash.t / TUNE.eruption.warn) : Math.min(1, g.ash.t * 1.5 + 0.35, (g.ash.hold - g.ash.t) * 1.2)) : 0);

export function createTheme(api: EngineApi): { theme: Theme; setup(r: Renderer): void } {
  let ash: Program | null = null;
  let pour: Program | null = null;
  let flood: WebGLUniformLocation | null = null;
  const theme: Theme = {
    tint: [1, 0.92, 0.86],
    mist: [0.30, 0.215, 0.20],
    cloud: [0.36, 0.28, 0.27],
    gust: [0.24, 0.165, 0.15],
    shade: [0.03, 0.01, 0.01],
    foam: [1, 0.5, 0.15],
    wash: [[0.10, 0.03, 0.02], [1, 0.42, 0.08]],
    haze: 0.34,
    player: "player_ember",
    rock: "slag",
    floor(gl, g) {
      gl.uniform1f(flood, isForge(g) ? (g.boss?.flood ?? 0) : 0);
    },
    low(r, g, time, z) {
      if (!isForge(g)) return;
      for (const e of g.en.items) {
        if (!e.on) continue;
        if (e.type === "drill") drill(r, e, time, z);
        else if (e.type === "stack") stackBase(r, e, z);
        else if (e.type === "tank") tank(r, e, time, z);
        else if (e.type === "bomber" || e.type === "hauler") r.shadow(e.type, e.x, e.y, 90, 0, 1);
      }
      // la colata esce da sotto lo scafo
      if (g.pour && g.boss && pour) drawPour(r, pour, g.pour, g.boss, time, z);
      if (g.boss && !g.over?.win) boss(r, g.boss, time, z);
      for (const e of g.en.items) if (e.on && e.type === "bridge") bridge(r, e, z);
      for (const b of g.blasts) if (b.layer === 0) (b.t < 0 ? mark : burst)(r, b, time, z);
    },
    high(r, g, time, z) {
      if (!isForge(g)) return;
      if (g.boss && !g.over?.win) chimneys(r, g.boss, time, z);
      for (const e of g.en.items) {
        if (!e.on) continue;
        if (e.type === "stack") plume(r, e, time, z);
        else if (e.type === "bomber") bomber(r, e, time, z);
        else if (e.type === "hauler") {
          const a = r.see(1, z, e.flash > 0 ? 0.6 : 0);
          r.s("hauler", e.x, e.y, 62, -Math.PI / 2, a);
        }
      }
      for (const b of g.blasts) if (b.layer === 1) (b.t < 0 ? mark : burst)(r, b, time, z);
    },
    over(r, g, time, z) {
      const k = near(g);
      const prog = ash;
      if (prog && k > 0.01) drawPass(r, prog, (gl) => gl.uniform1f(prog.u.amp ?? null, k * (0.3 + 0.7 * z)), time);
      embers(r, time, z, k);
      if (isForge(g)) heatArc(r, g, time);
    },
    on(r: Renderer, ev: GameEvent, g: Engine) {
      const { x, y } = ev;
      switch (ev.type) {
        case "blast":
          if (ev.a === "geyser") {
            ember(r, x, y, 12, 230, 10);
            r.spark(x, y, 5, 180, 0.8, 8, 0.14, 0.08, 0.07, "chip");
            r.shake(0.22);
          } else {
            r.boom(x, y, ev.a === "meteor" ? 104 : 78, ev.a === "meteor" ? 1 : 0);
            ember(r, x, y, 7, 200);
            r.shake(ev.a === "meteor" ? 0.16 : 0.12);
          }
          break;
        case "breach":
          r.ring(x, y, 16, 84, 0.6, 1, 0.55, 0.15);
          r.spark(x, y, 9, 220, 0.8, 9, 0.16, 0.10, 0.09, "chip");
          ember(r, x, y, 12, 210, 9);
          r.shake(0.32);
          break;
        case "dive":
          r.ring(x, y, 66, 14, 0.5, 1, 0.5, 0.12);
          break;
        case "eruptionHit":
          r.shake(0.8);
          break;
        case "pourHit":
          r.shake(0.6);
          break;
        case "overheat":
          ember(r, x, y, 14, 160, 9);
          r.spark(x, y, 5, 50, 1, 44, 0.5, 0.42, 0.4, "smoke");
          break;
        case "gap":
          r.ring(g.p.x, g.p.y, 20, 110, 0.5, 0.5, 1, 0.6);
          break;
      }
    },
  };
  return {
    theme,
    setup(r) {
      const floor = (theme.prog = r.prog(api.screenVs, LAVA_FS));
      flood = r.gl.getUniformLocation(floor.p, "flood");
      ash = r.prog(api.screenVs, ASH_FS);
      pour = r.prog(api.screenVs, POUR_FS);
    },
  };
}
