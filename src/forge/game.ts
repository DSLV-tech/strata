import type { BossBase, Enemy, Engine, EngineCtor, Layer, Wave } from "../polar/engine";

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** Tutti i numeri del livello in un posto solo. */
export const TUNE = {
  hp: { tank: 45, drill: 52, bomber: 78, stack: 60, hauler: 40 },
  score: { tank: 1500, drill: 1700, bomber: 1800, stack: 900, hauler: 1000, gap: 2500 },
  shape: { tank: [19, 10], drill: [25, 0], bomber: [30, 0], stack: [21, 0], hauler: [26, 0], bridge: [1, 0] },
  /** Calore al secondo; a 100 l'aereo perde scudo e riparte da `after`. */
  heat: { lava: 17, crust: 6, cool: 38, ash: 15, core: 1.25, after: 55, alert: 72, charge: 4 },
  geyser: { warn: 1.15, hold: 0.45, r: 35 },
  meteor: { warn: 1.1, hold: 0.35, r: 38 },
  drop: { warn: 1, hold: 0.35, r: 34 },
  stack: { on: 1.3, off: 1.9, warn: 0.5, r: 42 },
  tank: { aim: 0.7, fire: 1.2, rest: 1.7, reach: 200 },
  drill: { deep: 1.5, crack: 0.95, up: 2.5, visits: 3 },
  bridge: { half: 46, swing: 62, thick: 13 },
  eruption: { warn: 1.4, hold: 6.5, every: 0.42 },
  pour: { warn: 1.3, hold: 1.6, lane: 48, angry: 66 },
  boss: { y: 150, stack: 125, pot: 210, core: 380, rage: 0.4 },
} as const;

export type BlastKind = "geyser" | "meteor" | "drop";

/** Esplosione annunciata: t < 0 e' il preavviso, poi la zona e' letale alla sua quota fino a `hold`. */
export interface Blast {
  kind: BlastKind;
  layer: Layer;
  x: number;
  y: number;
  t: number;
  hit: boolean;
}

/** Pericolo a tutto schermo: t < 0 e' il preavviso. */
export interface Timed {
  t: number;
  hold: number;
}

/** Colata del Crogiolo: resta libera solo la corsia centrata su `lane`. */
export interface Pour extends Timed {
  lane: number;
  half: number;
}

export type CrucibleState = "enter" | "p1" | "p2" | "p3" | "dying";

export interface Crucible extends BossBase {
  st: CrucibleState;
  pot: number;
  cd2: number;
  cd3: number;
  lane: number;
  /** Quanto la lava ha invaso l'arena, 0..1. */
  flood: number;
}

export const enum Drill {
  Deep,
  Crack,
  Up,
}

export const enum Tank {
  Drive,
  Aim,
  Fire,
}

export interface ForgeEngine extends Engine {
  heat: number;
  blasts: Blast[];
  ash: Timed | null;
  pour: Pour | null;
  boss: Crucible | null;
}

export const isForge = (g: Engine): g is ForgeEngine => "blasts" in g;

/** Fiume di lava: la stessa formula e' nello shader del terreno. `q` = y nel mondo (y a schermo meno la strada fatta). */
export const river = (q: number): { x: number; half: number } => ({
  x: 200 + 45 * Math.sin(q * 0.0061 + 1) + 15 * Math.sin(q * 0.0163),
  half: 42 + 10 * Math.sin(q * 0.0093 + 2),
});

export const plumeOn = (e: Enemy, ahead = 0): boolean => (e.hold + ahead) % (TUNE.stack.on + TUNE.stack.off) < TUNE.stack.on;

export function createEngine(Base: EngineCtor): EngineCtor {
  return class extends Base implements ForgeEngine {
    heat = 0;
    blasts: Blast[] = [];
    ash: Timed | null = null;
    pour: Pour | null = null;
    declare boss: Crucible | null;

    /** Fase in cui chi resta sempre in alto viene braccato dagli intercettori. */
    override get huntIn(): string {
      return "p3";
    }

    // ------------------------------------------------------------------ calore

    overLava(x: number, y: number): boolean {
      const r = river(y - this.dist);
      return Math.abs(x - r.x) < r.half + 260 * (this.boss?.flood ?? 0);
    }

    private stepHeat(dt: number): void {
      const p = this.p;
      const H = TUNE.heat;
      if (p.trans > 0 || p.beam > 0 || this.over) return;
      const was = this.heat;
      if (p.layer === 1) {
        this.heat = Math.max(0, was - (this.ash && this.ash.t >= 0 ? H.ash : H.cool) * dt);
        return;
      }
      const lava = this.overLava(p.x, p.y);
      this.heat = Math.min(100, was + (lava ? H.lava : H.crust) * (this.boss?.st === "p3" ? H.core : 1) * dt);
      if (lava) this.charge(H.charge * dt);
      if (was < H.alert && this.heat >= H.alert) this.ev("hot", p.x, p.y);
      if (this.heat >= 100 && this.hurt()) {
        this.heat = H.after;
        this.ev("overheat", p.x, p.y);
      }
    }

    // ---------------------------------------------------------------- pericoli

    private blast(kind: BlastKind, x: number, y: number, delay = 0): void {
      this.blasts.push({ kind, layer: kind === "meteor" ? 1 : 0, x: clamp(x, 26, 374), y, t: -TUNE[kind].warn - delay, hit: false });
      this.ev("mark", x, y, kind);
    }

    private geysers(): void {
      [0.44, 0.6, 0.76].forEach((k, i) => {
        const y = this.H * k;
        this.blast("geyser", river(y - this.dist).x + (this.rnd() - 0.5) * 50, y, i * 0.45);
      });
    }

    private startEruption(hold: number = TUNE.eruption.hold): void {
      if (this.ash) return;
      this.ash = { t: -TUNE.eruption.warn, hold };
      this.ev("eruption");
    }

    private startPour(half: number): void {
      const x = this.p.x;
      const lane = clamp(x + (x < 200 ? 1 : -1) * (60 + this.rnd() * 60), 70, 330);
      this.pour = { t: -TUNE.pour.warn, hold: TUNE.pour.hold, lane, half };
      this.ev("pour", lane, 0);
    }

    private rain = 0;

    private stepHazards(dt: number): void {
      const a = this.ash;
      if (a) {
        if (a.t < 0 && a.t + dt >= 0) this.ev("eruptionHit");
        a.t += dt;
        this.rain -= dt;
        if (a.t >= 0 && this.rain <= 0 && a.t < a.hold - TUNE.meteor.warn) {
          this.rain = TUNE.eruption.every;
          const near = this.rnd() < 0.4;
          const p = this.p;
          this.blast("meteor", near ? p.x + (this.rnd() - 0.5) * 60 : 30 + this.rnd() * 340, near ? p.y : this.top + 60 + this.rnd() * (this.H - this.top - 160));
        }
        if (a.t >= a.hold) this.ash = null;
      }
      for (const b of this.blasts) {
        b.t += dt;
        if (b.kind === "geyser") b.y += this.v * dt;
        if (b.hit || b.t < 0) continue;
        b.hit = true;
        this.ev("blast", b.x, b.y, b.kind);
        if (b.kind === "geyser") for (let i = 0; i < 4; i++) this.shoot(b.x, b.y, ((i + 0.5) / 4) * TAU, 84, 0);
      }
      this.blasts = this.blasts.filter((b) => b.t < TUNE[b.kind].hold);
      const s = this.pour;
      if (s) {
        if (s.t < 0 && s.t + dt >= 0) this.ev("pourHit");
        s.t += dt;
        if (s.t >= s.hold) this.pour = null;
      }
    }

    private flame(e: Enemy, x: number, y: number): boolean {
      const dx = x - e.x;
      const dy = y - e.y;
      const u = dx * Math.cos(e.ang) + dy * Math.sin(e.ang);
      return u > 10 && u < TUNE.tank.reach && Math.abs(dy * Math.cos(e.ang) - dx * Math.sin(e.ang)) < 7 + u * 0.13;
    }

    /** Vero se il punto e' (o sara' entro `ahead` secondi) letale per l'ambiente: nemici e colpi sono a parte. */
    danger(x: number, y: number, layer: number, ahead = 0): boolean {
      for (const b of this.blasts) if (b.layer === layer && b.t + ahead >= 0 && Math.hypot(b.x - x, b.y - y) < TUNE[b.kind].r) return true;
      for (const e of this.en.items) {
        if (!e.on) continue;
        if (layer === 1) {
          if (e.type === "stack" && (plumeOn(e) || plumeOn(e, ahead)) && Math.hypot(e.x - x, e.y - y) < TUNE.stack.r) return true;
        } else if (e.type === "tank") {
          if ((e.st === Tank.Fire || (e.st === Tank.Aim && e.hold < ahead)) && this.flame(e, x, y)) return true;
        } else if (e.type === "bridge") {
          if (y > e.y - TUNE.bridge.thick && y < e.y + this.v * ahead + TUNE.bridge.thick && Math.abs(x - e.x) > TUNE.bridge.half - 7) return true;
        }
      }
      const s = this.pour;
      return !!s && layer === 0 && s.t + ahead >= 0 && Math.abs(x - s.lane) > s.half;
    }

    override collide(dt: number): void {
      super.collide(dt);
      const p = this.p;
      if (p.trans > 0 || p.inv > 0 || this.over) return;
      if (this.danger(p.x, p.y, p.layer)) this.hurt();
    }

    override finish(win: boolean): void {
      this.ash = this.pour = null;
      this.blasts = [];
      super.finish(win);
    }

    // ------------------------------------------------------------------ nemici

    override make(w: Wave): Enemy | null {
      if (w.type === "eruption") {
        this.startEruption();
        return null;
      }
      if (w.type === "geyser") {
        this.geysers();
        this.ev("new", 0, 0, w.type);
        return null;
      }
      const e = super.make(w);
      if (!e) return e;
      switch (w.type) {
        case "tank":
          e.k = w.x < 200 ? -1 : 1;
          e.ang = Math.PI / 2;
          e.hold = 1.2;
          break;
        case "stack":
          e.hold = TUNE.stack.on;
          break;
        case "bridge":
          // layer -1: non e' un bersaglio, la campata si gestisce in danger()
          e.layer = -1;
          break;
        case "drill":
          e.layer = -1;
          e.y = this.H * 0.3;
          e.cd = TUNE.drill.deep;
          break;
        case "bomber":
        case "hauler":
          e.layer = 1;
          e.z = 1;
          if (w.type === "hauler") e.y = this.H * 0.27;
          break;
      }
      this.ev("new", e.x, e.y, w.type);
      return e;
    }

    override enemies(dt: number): void {
      super.enemies(dt);
      for (const e of this.en.items) {
        if (!e.on) continue;
        switch (e.type) {
          case "tank":
            this.stepTank(e, dt);
            break;
          case "drill":
            this.stepDrill(e, dt);
            break;
          case "bomber":
            this.stepBomber(e, dt);
            break;
          case "stack":
            this.stepStack(e, dt);
            break;
          case "bridge":
            this.stepBridge(e, dt);
            break;
          case "hauler":
            e.x += 40 * dt;
            if (e.x > 490) e.on = false;
            break;
        }
      }
      this.stepHazards(dt);
      this.stepHeat(dt);
    }

    /** Segue la riva: guida contro lo scorrimento, poi si lascia superare. */
    private stepTank(e: Enemy, dt: number): void {
      const T = TUNE.tank;
      e.y += (e.t > 13 || e.y < 90 ? this.v : 14) * dt;
      const r = river(e.y - this.dist);
      const x = clamp(r.x + e.k * (r.half + 30), 62, 338);
      e.x = e.t < 0.05 ? x : e.x + clamp(x - e.x, -70 * dt, 70 * dt);
      if (e.y < 30 || e.y > this.H * 0.7) return;
      e.hold -= dt;
      const turn = (rate: number): void => {
        const d = ((((this.aim(e) - e.ang + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
        e.ang += clamp(d, -rate * dt, rate * dt);
      };
      e.tele = e.st === Tank.Aim ? 1 : 0;
      if (e.st === Tank.Drive) {
        turn(2.4);
        if (e.hold <= 0 && e.y < this.p.y - 60) {
          e.st = Tank.Aim;
          e.hold = T.aim;
          this.ev("ignite", e.x, e.y);
        }
      } else if (e.st === Tank.Aim) {
        turn(1.1);
        if (e.hold <= 0) {
          e.st = Tank.Fire;
          e.hold = T.fire;
          this.ev("flame", e.x, e.y);
        }
      } else {
        turn(0.32);
        if (e.hold <= 0) {
          e.st = Tank.Drive;
          e.hold = T.rest;
          const a = this.aim(e);
          for (const o of [-0.24, 0, 0.24]) this.shoot(e.x, e.y, a + o, 135, 0);
          this.ev("eshot", e.x, e.y, 0);
        }
      }
    }

    private stepDrill(e: Enemy, dt: number): void {
      const T = TUNE.drill;
      const p = this.p;
      e.z = 0;
      e.cd -= dt;
      if (e.st === Drill.Deep) {
        e.x += clamp(p.x - e.x, -130 * dt, 130 * dt);
        e.y += clamp(clamp(p.y - 120, this.H * 0.28, this.H * 0.68) - e.y, -120 * dt, 120 * dt);
        if (e.cd > 0) return;
        if (e.shots >= T.visits) {
          e.on = false;
          return;
        }
        e.st = Drill.Crack;
        e.cd = T.crack;
        this.ev("crack", e.x, e.y);
      } else if (e.st === Drill.Crack) {
        if (e.cd > 0) return;
        e.st = Drill.Up;
        e.layer = 0;
        e.cd = T.up;
        for (let i = 0; i < 8; i++) this.shoot(e.x, e.y, ((i + 0.5) / 8) * TAU, 96, 0);
        this.ev("breach", e.x, e.y);
      } else {
        e.y += this.v * 0.35 * dt;
        e.tele = e.cd < 1.3 && e.cd > 1 ? 1 : 0;
        if (e.k !== 99 && e.cd < 1) {
          e.k = 99;
          const a = this.aim(e);
          for (const o of [-0.3, 0, 0.3]) this.shoot(e.x, e.y, a + o, 135, 0);
          this.ev("eshot", e.x, e.y, 0);
        }
        if (e.cd <= 0) {
          e.st = Drill.Deep;
          e.layer = -1;
          e.tele = 0;
          e.k = 0;
          e.shots++;
          e.cd = T.deep;
          this.ev("dive", e.x, e.y);
        }
      }
    }

    private stepBomber(e: Enemy, dt: number): void {
      const p = this.p;
      if (e.t > 17) {
        e.y -= 120 * dt;
        if (e.y < -60) e.on = false;
        return;
      }
      e.y += (this.H * 0.18 - e.y) * Math.min(1, dt * 1.3);
      e.x = clamp(e.x + clamp(p.x - e.x, -58 * dt, 58 * dt), 60, 340);
      if (e.t < 1.5) return;
      e.cd -= dt;
      e.tele = e.cd < 0.35 ? 1 : 0;
      if (e.cd > 0) return;
      e.cd = 2.3;
      if (e.shots++ % 2) {
        const a = this.aim(e);
        for (const o of [-0.4, -0.2, 0, 0.2, 0.4]) this.shoot(e.x, e.y + 24, a + o, 150, 1);
        this.ev("eshot", e.x, e.y, 1);
      } else {
        // una fila di bombe sotto la pancia, dall'alto verso il giocatore
        for (let i = 0; i < 4; i++) this.blast("drop", e.x, e.y + 130 + i * 92, i * 0.16);
      }
    }

    private stepStack(e: Enemy, dt: number): void {
      const { on, off, warn } = TUNE.stack;
      e.y += this.v * dt;
      const was = plumeOn(e);
      e.hold = (e.hold + dt) % (on + off);
      e.tele = !plumeOn(e) && plumeOn(e, warn) ? 1 : 0;
      if (plumeOn(e) && !was && e.y > 0 && e.y < this.H) this.ev("plume", e.x, e.y);
    }

    private stepBridge(e: Enemy, dt: number): void {
      const p = this.p;
      e.z = 0;
      e.y += this.v * dt;
      e.x = clamp(e.tx + Math.sin(e.t * 0.62 + e.k) * TUNE.bridge.swing, 90, 310);
      if (e.st === 0 && e.y > p.y) {
        e.st = 1;
        if (p.layer === 0 && p.trans <= 0 && p.inv <= 0 && Math.abs(p.x - e.x) < TUNE.bridge.half) this.ev("gap", p.x, p.y, this.add(TUNE.score.gap));
      }
    }

    override hitEnemy(e: Enemy, dmg: number): void {
      if (e.layer < 0 || !e.on) return;
      super.hitEnemy(e, dmg);
      if (e.on || e.type !== "hauler") return;
      for (const [kind, o] of [["core", -18], ["shield", 18]] as const) {
        const k = this.pk.get();
        if (k) Object.assign(k, { kind, x: clamp(e.x + o, 30, 370), y: e.y, t: 0, turn: 0 });
      }
    }

    // -------------------------------------------------------------------- boss

    override startBoss(): void {
      const { stack, core, pot } = TUNE.boss;
      this.boss = { st: "enter", t: 0, x: 200, y: -90, core, pot, gens: [stack, stack], flash: [0, 0, 0], cd: 0, cd2: 0, cd3: 0, n: 0, lane: 200, flood: 0 };
    }

    /** 0 e 1 = ciminiere in alta quota, 2 = crogiolo in bassa. */
    override part(i: number): { x: number; y: number } {
      const b = this.boss;
      return { x: (b?.x ?? 0) + (i === 2 ? 0 : i ? 105 : -105), y: (b?.y ?? 0) + (i === 2 ? 22 : -4) };
    }

    override exposed(i: number, layer: number): boolean {
      const b = this.boss;
      if (!b) return false;
      return i < 2 ? b.st === "p1" && layer === 1 && (b.gens[i] ?? 0) > 0 : (b.st === "p2" || b.st === "p3") && layer === 0;
    }

    override partHit(i: number, x: number, y: number, layer: number): boolean {
      if (!this.exposed(i, layer)) return false;
      const q = this.part(i);
      return Math.hypot(q.x - x, q.y - y) < 40;
    }

    override bars(): [number, number, number] {
      const b = this.boss;
      const { stack, core, pot } = TUNE.boss;
      if (!b) return [0, 0, 0];
      return [b.gens[0] / stack, b.st === "p1" || b.st === "p2" ? b.pot / pot : b.core / core, b.gens[1] / stack];
    }

    override get left(): number {
      const b = this.boss;
      const { stack, core, pot } = TUNE.boss;
      return b ? (b.gens[0] + b.gens[1] + b.pot + b.core) / (2 * stack + core + pot) : 1;
    }

    override hitBoss(i: number, dmg: number, _beam: boolean): void {
      const b = this.boss;
      if (!b) return;
      if (i < 2) {
        const g = i as 0 | 1;
        if (b.st !== "p1" || b.gens[g] <= 0) return;
        b.gens[g] = Math.max(0, b.gens[g] - dmg);
        b.flash[g] = 0.06;
        if (b.gens[g] <= 0) this.broken(g, b.gens[0] + b.gens[1] <= 0 ? "p2" : null);
        return;
      }
      if (b.st === "p2") {
        b.pot = Math.max(0, b.pot - dmg);
        b.flash[2] = 0.06;
        if (b.pot <= 0) this.broken(2, "p3");
      } else if (b.st === "p3") {
        b.core = Math.max(0, b.core - dmg);
        b.flash[2] = 0.06;
        if (b.core > 0) return;
        Object.assign(b, { st: "dying", t: 0, cd: 0 });
        this.pour = this.ash = null;
        this.blasts = [];
        this.eb.clear();
        this.add(25000);
        this.ev("bossDying", b.x, b.y);
      }
    }

    private broken(i: number, next: CrucibleState | null): void {
      const q = this.part(i);
      this.ev("points", q.x, q.y, this.add(5000));
      this.ev("gen", q.x, q.y, i);
      if (next) this.phase(next);
    }

    private phase(st: CrucibleState): void {
      const b = this.boss;
      if (!b) return;
      Object.assign(b, { st, t: 0, n: 0, cd: 1.1, cd2: 1.6, cd3: st === "p3" ? 3.4 : 2.2, lane: 200 });
      this.pour = null;
      this.ev("phase", 0, 0, st);
    }

    private fan(x: number, y: number, n: number, gap: number, speed: number, layer: Layer): void {
      const a = this.aim({ x, y });
      for (let i = 0; i < n; i++) this.shoot(x, y, a + (i - (n - 1) / 2) * gap, speed, layer);
      this.ev("eshot", x, y, layer);
    }

    /** Corona di colpi con un varco di tre posti rivolto verso il giocatore. */
    private crown(n: number, speed: number): void {
      const q = this.part(2);
      const a = this.aim(q) + (this.rnd() - 0.5) * 0.7;
      for (let i = 3; i < n; i++) this.shoot(q.x, q.y, a + ((i - 1) * TAU) / n, speed, 0);
      this.ev("eshot", q.x, q.y, 0);
    }

    override stepBoss(dt: number): void {
      const b = this.boss;
      if (!b) return;
      const { y, core, rage } = TUNE.boss;
      const p = this.p;
      b.t += dt;
      b.cd -= dt;
      b.cd2 -= dt;
      b.cd3 -= dt;
      b.flash = [Math.max(0, b.flash[0] - dt), Math.max(0, b.flash[1] - dt), Math.max(0, b.flash[2] - dt)];
      this.top = Math.max(96, b.y + 112);
      switch (b.st) {
        case "enter": // la fonderia arriva con il terreno, poi tutto si ferma
          this.halt = clamp(1 - (y - b.y) / 70, 0, 0.86);
          b.y += this.v * dt;
          if (b.y >= y) {
            b.y = y;
            this.halt = 1;
            this.phase("p1");
          }
          break;
        case "p1":
          if (b.cd <= 0) {
            b.cd = 1.25;
            let i = b.n++ % 2;
            if ((b.gens[i] ?? 0) <= 0) i = 1 - i;
            const q = this.part(i);
            this.fan(q.x, q.y + 24, 5, 0.22, 150, 1);
          }
          if (b.cd2 <= 0) {
            b.cd2 = 2.2;
            this.fan(b.x, b.y + 74, 3, 0.26, 140, 0);
          }
          if (b.cd3 <= 0) {
            b.cd3 = 3.4;
            this.blast("meteor", p.x, p.y);
            this.blast("meteor", p.x + (p.x < 200 ? 90 : -90), p.y - 40, 0.2);
          }
          break;
        case "p2":
          if (b.cd3 <= 0) {
            b.cd3 = 5.1;
            b.cd = 3.5;
            this.startPour(TUNE.pour.lane);
          }
          if (b.cd <= 0) {
            b.cd = 1.15;
            this.crown(14, 112);
          }
          if (b.cd2 <= 0) {
            // l'alta quota e' presidiata da un muro con un corridoio che ondeggia
            b.cd2 = 0.66;
            b.lane = clamp(b.lane + (this.rnd() - 0.5) * 46, 90, 310);
            for (let x = 14; x < 400; x += 34) if (Math.abs(x - b.lane) > 50) this.shoot(x, b.y + 42, Math.PI / 2, 155, 1);
            this.ev("eshot", b.x, b.y, 1);
          }
          break;
        case "p3": {
          const angry = b.core < core * rage;
          b.flood = Math.min(1, b.flood + dt / 2);
          if (b.cd <= 0) {
            b.cd = angry ? 1.15 : 1.35;
            this.crown(angry ? 17 : 15, angry ? 122 : 112);
          }
          if (b.cd2 <= 0) {
            b.cd2 = 1.7;
            this.fan(b.x + (b.n++ % 2 ? 70 : -70), b.y + 60, 3, 0.24, 150, 1);
          }
          if (b.cd3 <= 0) {
            if (angry && !this.pour) {
              b.cd3 = 4.6;
              this.startPour(TUNE.pour.angry);
            } else {
              b.cd3 = 2.3;
              this.blast("geyser", p.x, p.y);
            }
          }
          break;
        }
        case "dying":
          if (b.cd <= 0) {
            b.cd = 0.14;
            this.ev("boom", b.x + (this.rnd() - 0.5) * 300, b.y + (this.rnd() - 0.5) * 120);
          }
          if (b.t > 2.6) {
            this.ev("bossDead", b.x, b.y);
            this.finish(true);
          }
          break;
      }
    }
  };
}

