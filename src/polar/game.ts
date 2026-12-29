import type { BossBase, Bullet, Enemy, Engine, EngineCtor, Layer, Wave } from "./engine";

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** Tutti i numeri del livello in un posto solo. */
export const TUNE = {
  hp: { sub: 70, fence: 48, mine: 9 },
  score: { sub: 1600, fence: 1300, mine: 400, gap: 2500 },
  shape: { sub: [17, 34], fence: [20, 0], mine: [16, 0] },
  aurora: { warn: 1.4, hold: 2.6 },
  fence: { on: 1.5, off: 1.5, warn: 0.45, half: 9 },
  sub: { crack: 0.95, up: 5.2, down: 1.7, visits: 3 },
  mine: { range: 78, fuse: 0.55, shards: 8 },
  vent: { warn: 1.05, hold: 0.4, r: 44 },
  boss: { y: 165, coil: 135, core: 500, dive: 7, stay: 3.2, flip: 0.75, rage: 0.38, partY: 6 },
} as const;

/** Scarica d'aurora: t < 0 e' il preavviso, poi l'alta quota e' letale fino a `hold`. */
export interface Aurora {
  t: number;
  hold: number;
}

/** Crepa nel ghiaccio che esplode in bassa quota. */
export interface Vent {
  x: number;
  y: number;
  t: number;
  hit: boolean;
}

export type LeviathanState = "enter" | "p1" | "p2" | "p3" | "dying";

export interface Leviathan extends BossBase {
  st: LeviathanState;
  /** 0 in superficie, 1 del tutto sotto il ghiaccio. */
  depth: number;
  /** Quota in cui il nucleo e' colpibile. */
  side: Layer;
  /** Quanto a lungo il giocatore e' rimasto alla quota del nucleo. */
  stay: number;
  /** > 0 mentre il nucleo e' chiuso e cambia quota. */
  flip: number;
  cd2: number;
  cd3: number;
  lane: number;
}

export const enum SubState {
  Deep,
  Crack,
  Up,
}

export interface PolarEngine extends Engine {
  aurora: Aurora | null;
  vents: Vent[];
  boss: Leviathan | null;
}

export const isPolar = (g: Engine): g is PolarEngine => "vents" in g;
export const fenceLive = (e: Enemy): boolean => e.hold < TUNE.fence.on;

export function createEngine(Base: EngineCtor): EngineCtor {
  return class extends Base implements PolarEngine {
    aurora: Aurora | null = null;
    vents: Vent[] = [];
    declare boss: Leviathan | null;

    /** Fase in cui chi resta sempre in alto viene braccato dagli intercettori. */
    override get huntIn(): string {
      return "p2";
    }

    // ---------------------------------------------------------------- pericoli

    startAurora(hold: number = TUNE.aurora.hold): void {
      if (this.aurora) return;
      this.aurora = { t: -TUNE.aurora.warn, hold };
      this.ev("aurora");
    }

    private stepHazards(dt: number): void {
      const a = this.aurora;
      if (a) {
        if (a.t < 0 && a.t + dt >= 0) this.ev("auroraHit");
        a.t += dt;
        if (a.t >= a.hold) this.aurora = null;
      }
      for (const v of this.vents) {
        v.t += dt;
        if (this.boss?.st !== "p2") v.y += this.v * dt * 0.25;
        if (!v.hit && v.t >= 0) {
          v.hit = true;
          this.ev("erupt", v.x, v.y);
          for (let i = 0; i < 8; i++) this.shoot(v.x, v.y, ((i + 0.5) / 8) * TAU, 92, 0);
        }
      }
      this.vents = this.vents.filter((v) => v.t < TUNE.vent.hold);
    }

    private crack(x: number, y: number): void {
      this.vents.push({ x: clamp(x, 40, 360), y: clamp(y, this.top, this.H - 70), t: -TUNE.vent.warn, hit: false });
      this.ev("crack", x, y);
    }

    override finish(win: boolean): void {
      this.aurora = null;
      this.vents = [];
      super.finish(win);
    }

    override collide(dt: number): void {
      super.collide(dt);
      const p = this.p;
      if (p.beam > 0) {
        // il raggio cade fra i due piloni: conta anche se ne tocca uno solo
        for (const e of this.en.items) {
          if (e.on && e.type === "fence" && e.y < p.y && Math.abs(e.x - p.x) >= 44 && Math.abs(Math.abs(e.x - p.x) - e.tx) < 40) this.hitEnemy(e, 110 * dt);
        }
      }
      if (p.trans > 0 || p.inv > 0 || this.over) return;
      if (p.layer === 1) {
        if (this.aurora && this.aurora.t >= 0) this.hurt();
        return;
      }
      for (const v of this.vents) {
        if (v.t >= 0 && Math.hypot(v.x - p.x, v.y - p.y) < TUNE.vent.r) {
          this.hurt();
          return;
        }
      }
    }

    // ----------------------------------------------------------------- nemici

    override make(w: Wave): Enemy | null {
      if (w.type === "aurora") {
        this.startAurora();
        return null;
      }
      const e = super.make(w);
      if (!e) return e;
      switch (w.type) {
        case "fence":
          // per le barriere `s` e' la semiampiezza del varco, non una scala
          e.tx = w.s ?? 74;
          e.s = 1;
          e.r = TUNE.shape.fence[0];
          e.hold = TUNE.fence.on * 0.5;
          break;
        case "sub":
          e.layer = -1;
          e.y = this.H * 0.25;
          e.cd = 0.9;
          break;
        case "mine":
          e.z = 1;
          break;
      }
      this.ev("new", e.x, e.y, w.type);
      return e;
    }

    override enemies(dt: number): void {
      super.enemies(dt);
      for (const e of this.en.items) {
        if (!e.on) continue;
        if (e.type === "sub") this.stepSub(e, dt);
        else if (e.type === "fence") this.stepFence(e, dt);
        else if (e.type === "mine") this.stepMine(e, dt);
      }
      this.stepHazards(dt);
    }

    private stepFence(e: Enemy, dt: number): void {
      const { on, off, warn, half } = TUNE.fence;
      e.y += this.v * dt;
      const was = fenceLive(e);
      e.hold = (e.hold + dt) % (on + off);
      const live = fenceLive(e);
      e.tele = !live && e.hold > on + off - warn ? 1 : 0;
      if (live && !was && e.y > 0 && e.y < this.H) this.ev("arc", e.x, e.y);
      const p = this.p;
      if (e.st === 0 && e.y > p.y) {
        e.st = 1;
        if (p.layer === 0 && p.trans <= 0 && p.inv <= 0 && Math.abs(p.x - e.x) < e.tx) this.ev("gap", p.x, p.y, this.add(TUNE.score.gap));
      }
      if (live) {
        for (const b of this.pb.items) {
          if (!b.on || b.layer !== 0 || Math.abs(b.y - e.y) > half || Math.abs(b.x - e.x) > e.tx - e.r) continue;
          b.on = false;
          this.ev("spark", b.x, b.y);
        }
      }
      if (live && p.layer === 0 && p.trans <= 0 && Math.abs(p.y - e.y) < half + 6 && Math.abs(p.x - e.x) < e.tx) this.hurt();
    }

    private stepSub(e: Enemy, dt: number): void {
      e.z = 0;
      e.cd -= dt;
      const T = TUNE.sub;
      if (e.st === SubState.Deep) {
        const y = this.H * 0.25;
        e.y += (y - e.y) * Math.min(1, dt * 1.6);
        e.x += clamp(e.tx - e.x, -95 * dt, 95 * dt);
        if (e.shots >= T.visits) {
          e.y += 160 * dt - (y - e.y) * Math.min(1, dt * 1.6);
          if (e.t > 40) e.on = false;
        } else if (e.cd <= 0 && Math.abs(e.tx - e.x) < 4) {
          e.st = SubState.Crack;
          e.cd = T.crack;
          this.ev("crack", e.x, e.y);
        }
      } else if (e.st === SubState.Crack) {
        if (e.cd <= 0) {
          e.st = SubState.Up;
          e.layer = 0;
          e.cd = T.up;
          e.hold = 0.55;
          e.k = 0;
          this.ev("breach", e.x, e.y);
        }
      } else {
        e.y += 5 * dt;
        e.hold -= dt;
        e.tele = e.hold < 0.3 ? 1 : 0;
        if (e.hold <= 0 && e.cd > 0.6) {
          e.hold = 1.15;
          const a = this.aim({ x: e.x, y: e.y + 40 });
          if (e.k++ % 3 === 2) {
            for (const s of [-1, 1]) this.shoot(e.x + s * 14, e.y + 30, Math.PI / 2 - s * 0.6, 118, 0, 1);
            this.ev("missile", e.x, e.y);
          } else {
            for (let i = -2; i <= 2; i++) this.shoot(e.x, e.y + 42, a + i * 0.23, 152, 0);
            this.ev("eshot", e.x, e.y + 42, 0);
          }
        }
        if (e.cd <= 0) {
          e.st = SubState.Deep;
          e.layer = -1;
          e.tele = 0;
          e.shots++;
          e.cd = T.down;
          e.tx = e.shots >= T.visits ? e.x : clamp(400 - e.x + (this.rnd() - 0.5) * 60, 120, 280);
          this.ev("dive", e.x, e.y);
        }
      }
    }

    private stepMine(e: Enemy, dt: number): void {
      e.y += 48 * dt;
      e.x = clamp(e.tx + Math.sin(e.t * 0.9 + e.k) * 16, 24, 376);
      const p = this.p;
      if (e.st === 0) {
        if (p.layer === 1 && Math.hypot(p.x - e.x, p.y - e.y) < TUNE.mine.range) {
          e.st = 1;
          e.hold = TUNE.mine.fuse;
          this.ev("lock", e.x, e.y);
        }
        return;
      }
      e.tele = 1;
      e.hold -= dt;
      if (e.hold <= 0) {
        e.on = false;
        this.burst(e);
        this.ev("pop", e.x, e.y);
      }
    }

    private burst(e: Enemy): void {
      const n = TUNE.mine.shards;
      for (let i = 0; i < n; i++) this.shoot(e.x, e.y, ((i + 0.5) / n) * TAU, 96, 1);
    }

    override hitEnemy(e: Enemy, dmg: number): void {
      super.hitEnemy(e, dmg);
      if (e.on) return;
      if (e.type === "mine" && this.p.beam <= 0) this.burst(e);
      else if (e.type === "fence") for (const s of [-1, 1]) this.ev("blast", e.x + s * e.tx, e.y);
    }

    override near(e: Enemy, x: number, y: number, r: number): boolean {
      if (e.type !== "fence") return super.near(e, x, y, r);
      const dx = Math.abs(x - e.x);
      // si danneggiano solo i piloni: l'arco ferma i colpi e il caccia in stepFence
      return Math.hypot(dx - e.tx, y - e.y) < e.r + r;
    }

    override target(e: Enemy, b: Bullet): { x: number; y: number } {
      return e.type === "fence" ? { x: e.x + (b.x < e.x ? -e.tx : e.tx), y: e.y } : e;
    }

    // ------------------------------------------------------------------- boss

    override startBoss(): void {
      const { coil, core, y } = TUNE.boss;
      this.boss = {
        st: "enter", t: 0, x: 200, y, core, gens: [coil, coil], flash: [0, 0, 0], cd: 0, cd2: 0, cd3: 0, n: 0,
        depth: 1, side: 1, stay: 0, flip: 0, lane: 200,
      };
    }

    override part(i: number): { x: number; y: number } {
      const b = this.boss;
      const y = (b?.y ?? 0) + TUNE.boss.partY;
      return { x: (b?.x ?? 0) + (i === 2 ? 0 : i ? 105 : -105), y };
    }

    override exposed(i: number, layer: number): boolean {
      const b = this.boss;
      if (!b) return false;
      return i < 2 ? b.st === "p1" && layer === 1 && (b.gens[i] ?? 0) > 0 : b.st === "p3" && b.flip <= 0 && layer === b.side;
    }

    override partHit(i: number, x: number, y: number, layer: number): boolean {
      if (!this.exposed(i, layer)) return false;
      const q = this.part(i);
      return Math.hypot(q.x - x, q.y - y) < 39;
    }

    override bars(): [number, number, number] {
      const b = this.boss;
      const { coil, core } = TUNE.boss;
      return b ? [b.gens[0] / coil, b.core / core, b.gens[1] / coil] : [0, 0, 0];
    }

    override get left(): number {
      const b = this.boss;
      const { coil, core } = TUNE.boss;
      return b ? (b.gens[0] + b.gens[1] + b.core) / (2 * coil + core) : 1;
    }

    override hitBoss(i: number, dmg: number, beam: boolean): void {
      const b = this.boss;
      if (!b) return;
      if (i < 2) {
        const g = i as 0 | 1;
        if (b.st !== "p1" || b.gens[g] <= 0) return;
        b.gens[g] = Math.max(0, b.gens[g] - dmg);
        b.flash[g] = 0.06;
        if (b.gens[g] > 0) return;
        const q = this.part(g);
        this.ev("points", q.x, q.y, this.add(5000));
        this.ev("gen", q.x, q.y, g);
        if (b.gens[0] + b.gens[1] <= 0) this.phase("p2");
        return;
      }
      if (b.st !== "p3") return;
      // il Cannone raggiunge il nucleo anche chiuso, ma la corazza ne assorbe gran parte
      b.core -= beam && b.flip > 0 ? dmg * 0.3 : dmg;
      b.flash[2] = 0.06;
      if (b.core > 0) return;
      b.core = 0;
      b.st = "dying";
      b.t = 0;
      b.cd = 0;
      this.aurora = null;
      this.vents = [];
      this.eb.clear();
      this.add(25000);
      this.ev("bossDying", b.x, b.y);
    }

    private phase(st: LeviathanState): void {
      const b = this.boss;
      if (!b) return;
      Object.assign(b, { st, t: 0, n: 0, cd: 1, cd2: 2.2, cd3: st === "p2" ? 2.6 : 5.5, stay: 0, flip: 0 });
      if (st === "p2") this.ev("dive", b.x, b.y);
      this.ev("phase", 0, 0, st);
    }

    private fan(x: number, y: number, n: number, gap: number, speed: number, layer: Layer): void {
      const a = this.aim({ x, y });
      for (let i = 0; i < n; i++) this.shoot(x, y, a + (i - (n - 1) / 2) * gap, speed, layer);
      this.ev("eshot", x, y, layer);
    }

    /** Corona di colpi con un varco di `hole` posti rivolto verso il giocatore. */
    private crown(n: number, hole: number, speed: number, layer: Layer): void {
      const q = this.part(2);
      const a = this.aim(q) + (this.rnd() - 0.5) * 0.7;
      for (let i = hole; i < n; i++) this.shoot(q.x, q.y, a + ((i - (hole - 1) / 2) * TAU) / n, speed, layer);
      this.ev("eshot", q.x, q.y, layer);
    }

    /** Muro di colpi con un corridoio che ondeggia. */
    private wall(b: Leviathan, layer: Layer): void {
      b.lane = clamp(b.lane + (this.rnd() - 0.5) * 46, 90, 310);
      for (let x = 14; x < 400; x += 34) if (Math.abs(x - b.lane) > 50) this.shoot(x, b.y + 42, Math.PI / 2, 158, layer);
      this.ev("eshot", b.x, b.y, layer);
    }

    override stepBoss(dt: number): void {
      const b = this.boss;
      if (!b) return;
      b.t += dt;
      b.cd -= dt;
      b.cd2 -= dt;
      b.cd3 -= dt;
      b.flash = [Math.max(0, b.flash[0] - dt), Math.max(0, b.flash[1] - dt), Math.max(0, b.flash[2] - dt)];
      const under = b.st === "p2";
      b.depth = clamp(b.depth + (under ? dt / 1.1 : b.st === "enter" && b.t < 1.3 ? 0 : -dt / 1.1), 0, 1);
      this.top += ((under ? 190 : b.y + 112) - this.top) * Math.min(1, dt * 3);
      switch (b.st) {
        case "enter":
          if (b.cd <= 0 && b.t < 1.9) {
            b.cd = 0.3;
            this.ev("crack", b.x + (this.rnd() - 0.5) * 260, b.y + (this.rnd() - 0.5) * 90);
          }
          if (b.n === 0 && b.t > 1.9) {
            b.n = 1;
            this.ev("breach", b.x, b.y, 1);
          }
          if (b.t > 3) this.phase("p1");
          break;
        case "p1":
          this.stepCoils(b);
          break;
        case "p2":
          this.stepDive(b, dt);
          break;
        case "p3":
          this.stepCore(b, dt);
          break;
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

    private stepCoils(b: Leviathan): void {
      b.x = 200 + Math.sin(b.t * 0.5) * 12;
      if (b.cd <= 0) {
        b.cd = 1.05;
        let i = b.n++ % 2;
        if ((b.gens[i] ?? 0) <= 0) i = 1 - i;
        const q = this.part(i);
        this.fan(q.x, q.y + 20, 5, 0.2, 165, 1);
      }
      if (b.cd2 <= 0) {
        b.cd2 = 1.8;
        this.fan(b.x, b.y + 74, 3, 0.26, 140, 0);
        if (b.n % 4 < 2) {
          for (const s of [-1, 1]) this.shoot(b.x + s * 106, b.y + 62, Math.PI / 2 + s * 0.4, 112, 0, 1);
          this.ev("missile", b.x, b.y);
        }
      }
      if (b.cd3 <= 0) {
        b.cd3 = 9.5;
        this.startAurora(2.1);
      }
    }

    private stepDive(b: Leviathan, dt: number): void {
      const p = this.p;
      const busy = b.t < TUNE.boss.dive - 1.6;
      if (b.cd <= 0 && busy) {
        // una crepa sotto il giocatore, una dove sta scappando
        b.cd = 1;
        this.crack(p.x, p.y);
        if (b.n++ % 2) this.crack(p.x + (p.x < 200 ? 96 : -96), p.y + (this.rnd() - 0.5) * 120);
      }
      if (b.cd2 <= 0 && busy) {
        b.cd2 = 2.3;
        this.make({ t: 0, type: "mine", x: 60 + this.rnd() * 280, layer: 1 });
      }
      if (b.cd3 <= 0) {
        b.cd3 = 99;
        this.startAurora(1.6);
      }
      // la sagoma insegue il giocatore da sotto, poi torna al suo posto per riemergere
      b.x += clamp((busy ? p.x : 200) - b.x, -150 * dt, 150 * dt);
      if (b.t >= TUNE.boss.dive) {
        b.x = 200;
        this.ev("breach", b.x, b.y, 1);
        this.phase("p3");
      }
    }

    private stepCore(b: Leviathan, dt: number): void {
      const { stay, flip, core, rage } = TUNE.boss;
      const angry = b.core < core * rage;
      b.x += (200 - b.x) * Math.min(1, dt * 2);
      if (b.flip > 0) {
        b.flip -= dt;
        if (b.flip <= 0) {
          b.side = b.side === 1 ? 0 : 1;
          b.cd = 0.7;
          b.lane = clamp(this.p.x, 100, 300);
          if (angry && b.side === 0) this.startAurora(1.8);
        }
        return;
      }
      if (this.p.layer === b.side) b.stay += dt;
      if (b.stay >= stay) {
        b.stay = 0;
        b.flip = flip;
        this.ev("charge", b.x, b.y, 1 - b.side);
        return;
      }
      if (b.cd <= 0) {
        b.cd = angry ? 1.05 : 1.3;
        this.crown(angry ? 18 : 15, 3, angry ? 126 : 114, b.side);
      }
      // la quota opposta e' presidiata, ma si libera poco prima che il nucleo ci si sposti
      if (b.cd2 <= 0 && b.stay < stay - 1.3) {
        b.cd2 = 0.62;
        this.wall(b, b.side === 1 ? 0 : 1);
      }
      if (angry && b.side === 1 && b.cd3 <= 0) {
        b.cd3 = 2.4;
        this.crack(this.p.x, this.p.y);
      }
    }
  };
}
