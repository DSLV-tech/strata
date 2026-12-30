import type { BossBase, Enemy, Engine, EngineCtor, Layer, Wave } from "../polar/engine";

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** Tutti i numeri del livello in un posto solo. */
export const TUNE = {
  hp: { barge: 66, twin: 36, shielder: 40, tower: 60, tender: 40 },
  score: { barge: 1500, twin: 1300, shielder: 1600, tower: 1700, tender: 1000 },
  shape: { barge: [22, 14], twin: [18, 0], shielder: [20, 0], tower: [23, 0], tender: [26, 0], bridge: [1, 0] },
  wind: { r: 34, cool: 1.1 },
  /** Ponte di luce: resta acceso `on` secondi per quota, con il cambio annunciato. */
  bridge: { on: 1.5, warn: 0.5, half: 9 },
  pulse: { every: 3.7, warn: 0.6, speed: 135, reach: 470, half: 6 },
  shield: { r: 92 },
  bolt: { warn: 1.2, hold: 0.28, half: 15 },
  storm: { warn: 1.4, hold: 6, every: 1.1 },
  memory: { warn: 1.3, hold: 1.8, every: 4.1, lane: 52 },
  ray: { n: 4, spin: 0.46, warn: 1.4, half: 8 },
  boss: { y: 152, ring: 96, gen: 58, seal: 190, core: 440, keep: 0.55, rage: 0.22 },
} as const;

/** Corrente: porta alla quota `to` chi la attraversa. `life` serve solo nell'arena del boss. */
export interface Wind {
  x: number;
  y: number;
  vx: number;
  to: Layer;
  cool: number;
  life: number;
}

/** Anello che si allarga a una sola quota. */
export interface Pulse {
  x: number;
  y: number;
  r: number;
  layer: Layer;
}

/** Fulmine verticale: colpisce entrambe le quote. t < 0 e' il preavviso. */
export interface Bolt {
  x: number;
  t: number;
  hit: boolean;
}

export type MemoryKind = "wave" | "aurora" | "flood" | "pour";

export interface Memory {
  kind: MemoryKind;
  t: number;
  hold: number;
  lane: number;
}

export type CrownState = "enter" | "p1" | "p2" | "p3" | "p4" | "dying";

export interface Crown extends BossBase {
  st: CrownState;
  /** Generatori d'alta quota; quelli bassi sono in `gens`. */
  high: [number, number];
  seal: number;
  /** Rotazione dell'anello e dei raggi. */
  a: number;
  spin: number;
  rays: number;
  cd2: number;
  cd3: number;
}

export interface SkyEngine extends Engine {
  winds: Wind[];
  pulses: Pulse[];
  bolts: Bolt[];
  storm: { t: number; hold: number } | null;
  memory: Memory | null;
  boss: Crown | null;
}

export const isSky = (g: Engine): g is SkyEngine => "winds" in g;
export const bridgeLayer = (e: Enemy, ahead = 0): Layer => (Math.floor((e.hold + ahead) / TUNE.bridge.on) % 2 ? 1 : 0);
export const floodFront = (g: Engine, t: number): number => g.top - 20 + (g.H + 120 - g.top) * Math.min(1, Math.max(0, t) / 0.9);
/** Quota che resta libera durante un ricordo. */
export const safeLayer = (k: MemoryKind): Layer => (k === "wave" || k === "flood" ? 1 : 0);

const MEMORIES: readonly MemoryKind[] = ["wave", "aurora", "flood", "pour"];
/** Un raggio nasce sul bordo dell'anello e arriva oltre lo schermo. */
export const rayLayer = (i: number): Layer => (i % 2 ? 1 : 0);

export function createEngine(Base: EngineCtor): EngineCtor {
  return class extends Base implements SkyEngine {
    winds: Wind[] = [];
    pulses: Pulse[] = [];
    bolts: Bolt[] = [];
    storm: { t: number; hold: number } | null = null;
    memory: Memory | null = null;
    declare boss: Crown | null;

    /** L'alta quota serve in ogni fase: qui nessuno viene braccato per averla scelta. */
    override get huntIn(): string {
      return "";
    }

    override get parts(): number {
      return 5;
    }

    // ----------------------------------------------------------------- correnti

    /** 0 = nessuna, 1 = la corrente ha chiesto il cambio, 2 = cambio in corso. */
    private ride = 0;

    private stepWinds(dt: number): void {
      const p = this.p;
      if (this.ride === 1 && p.trans > 0) this.ride = 2;
      else if (this.ride === 2 && p.trans <= 0) {
        this.ride = 0;
        p.cd = 0;
      }
      for (const w of this.winds) {
        w.cool -= dt;
        w.life -= dt;
        if (!this.boss) w.y += this.v * dt;
        w.x += w.vx * dt;
        if ((w.x < 60 && w.vx < 0) || (w.x > 340 && w.vx > 0)) w.vx = -w.vx;
        if (w.cool > 0 || p.trans > 0 || this.over || p.layer === w.to || Math.hypot(p.x - w.x, p.y - w.y) > TUNE.wind.r) continue;
        // una corrente non butta mai il giocatore dentro una parete o un pericolo gia' annunciato
        if (this.danger(p.x, p.y, w.to, 0.35) || (w.to === 0 && this.solidAt(p.x, p.y))) continue;
        w.cool = TUNE.wind.cool;
        p.cd = 0;
        p.want = 0.18;
        this.ride = 1;
        this.ev("wind", p.x, p.y, w.to);
      }
      this.winds = this.winds.filter((w) => w.y < this.H + 80 && w.life > 0);
    }

    private wind(x: number, y: number, to: Layer, vx = 0, life = 99): void {
      this.winds.push({ x, y, vx, to, cool: 0.4, life });
    }

    // ----------------------------------------------------------------- pericoli

    private strike(x: number): void {
      this.bolts.push({ x: clamp(x, 24, 376), t: -TUNE.bolt.warn, hit: false });
      this.ev("mark", x, 0);
    }

    private next = 0;
    private aimed = false;

    private stepHazards(dt: number): void {
      const s = this.storm;
      if (s) {
        if (s.t < 0 && s.t + dt >= 0) {
          this.ev("stormHit");
          for (const w of this.winds) w.vx = w.x < 200 ? 45 : -45;
        }
        s.t += dt;
        this.next -= dt;
        if (s.t >= 0 && this.next <= 0 && s.t < s.hold - TUNE.bolt.warn) {
          this.next = TUNE.storm.every;
          this.aimed = !this.aimed;
          this.strike(this.aimed ? this.p.x : 30 + this.rnd() * 340);
        }
        if (s.t >= s.hold) this.storm = null;
      }
      for (const b of this.bolts) {
        b.t += dt;
        if (b.hit || b.t < 0) continue;
        b.hit = true;
        this.ev("bolt", b.x, 0);
      }
      this.bolts = this.bolts.filter((b) => b.t < TUNE.bolt.hold);
      for (const q of this.pulses) {
        q.r += TUNE.pulse.speed * dt;
        if (!this.boss) q.y += this.v * dt;
      }
      this.pulses = this.pulses.filter((q) => q.r < TUNE.pulse.reach);
      const m = this.memory;
      if (m) {
        if (m.t < 0 && m.t + dt >= 0) this.ev("memoryHit", 0, 0, m.kind);
        m.t += dt;
        if (m.t >= m.hold) this.memory = null;
      }
    }

    private pulse(x: number, y: number, layer: Layer): void {
      this.pulses.push({ x, y, r: 12, layer });
      this.ev("pulse", x, y, layer);
    }

    private rayHits(b: Crown, x: number, y: number, layer: number, ahead: number): boolean {
      if (b.rays < 1) return false;
      const dx = x - b.x;
      const dy = y - b.y;
      for (let i = 0; i < TUNE.ray.n; i++) {
        if (rayLayer(i) !== layer) continue;
        const a = b.a + b.spin * ahead + (i / TUNE.ray.n) * TAU;
        const c = Math.cos(a);
        const s = Math.sin(a);
        if (dx * c + dy * s > TUNE.boss.ring && Math.abs(dy * c - dx * s) < TUNE.ray.half + 4) return true;
      }
      return false;
    }

    /** Vero se il punto e' (o sara' entro `ahead` secondi) letale per l'ambiente: nemici e colpi sono a parte. */
    danger(x: number, y: number, layer: number, ahead = 0): boolean {
      for (const b of this.bolts) if (b.t + ahead >= 0 && Math.abs(b.x - x) < TUNE.bolt.half) return true;
      for (const q of this.pulses) {
        if (q.layer !== layer) continue;
        const d = Math.hypot(q.x - x, q.y - y);
        if (d > q.r - TUNE.pulse.half && d < q.r + TUNE.pulse.half + TUNE.pulse.speed * ahead) return true;
      }
      for (const e of this.en.items) {
        if (!e.on || e.type !== "bridge") continue;
        if (y < e.y - TUNE.bridge.half || y > e.y + TUNE.bridge.half + this.v * ahead) continue;
        if (bridgeLayer(e) === layer || bridgeLayer(e, ahead) === layer) return true;
      }
      const m = this.memory;
      if (m && m.t + ahead >= 0 && layer !== (m.kind === "pour" ? 1 : safeLayer(m.kind))) {
        if (m.kind === "flood") {
          if (y < floodFront(this, m.t + ahead)) return true;
        } else if (m.kind !== "pour" || Math.abs(x - m.lane) > TUNE.memory.lane) return true;
      }
      const b = this.boss;
      return !!b && (this.rayHits(b, x, y, layer, 0) || (ahead > 0 && this.rayHits(b, x, y, layer, ahead)));
    }

    override collide(dt: number): void {
      super.collide(dt);
      const p = this.p;
      if (p.trans > 0 || p.inv > 0 || this.over) return;
      if (this.danger(p.x, p.y, p.layer)) this.hurt();
    }

    private calm(): void {
      this.storm = this.memory = null;
      this.winds = [];
      this.pulses = [];
      this.bolts = [];
    }

    override finish(win: boolean): void {
      this.calm();
      super.finish(win);
    }

    // ------------------------------------------------------------------ nemici

    private pairs = 0;

    override make(w: Wave): Enemy | null {
      if (w.type === "storm") {
        this.storm = { t: -TUNE.storm.warn, hold: TUNE.storm.hold };
        this.ev("storm");
        return null;
      }
      if (w.type === "wind") {
        this.wind(w.x, -60, w.layer ?? 1);
        this.ev("new", w.x, 0, "wind");
        return null;
      }
      const e = super.make(w);
      if (!e) return e;
      switch (w.type) {
        case "bridge":
          // layer -1: non e' un bersaglio, si gestisce in danger()
          e.layer = -1;
          break;
        case "twin": {
          e.layer = e.z = 1;
          e.hold = ++this.pairs;
          e.k = 1;
          const o = super.make({ ...w, x: 400 - w.x, drop: undefined });
          if (o) Object.assign(o, { hold: e.hold, k: -1 });
          break;
        }
        case "shielder":
        case "tender":
          e.layer = e.z = 1;
          if (w.type === "tender") e.y = this.H * 0.27;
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
          case "barge":
            this.stepBarge(e, dt);
            break;
          case "twin":
            this.stepTwin(e, dt);
            break;
          case "shielder":
            this.stepShielder(e, dt);
            break;
          case "tower":
            this.stepTower(e, dt);
            break;
          case "bridge":
            e.z = 0;
            e.y += this.v * dt;
            if (bridgeLayer(e) !== bridgeLayer(e, dt) && e.y > 0 && e.y < this.H) this.ev("flip", 200, e.y, bridgeLayer(e, dt));
            e.hold += dt;
            e.tele = bridgeLayer(e) !== bridgeLayer(e, TUNE.bridge.warn) ? 1 : 0;
            break;
          case "tender":
            e.x += 40 * dt;
            if (e.x > 490) e.on = false;
            break;
        }
      }
      this.stepHazards(dt);
      this.stepWinds(dt);
    }

    private fan(x: number, y: number, n: number, gap: number, speed: number, layer: Layer): void {
      const a = this.aim({ x, y });
      for (let i = 0; i < n; i++) this.shoot(x, y, a + (i - (n - 1) / 2) * gap, speed, layer);
      this.ev("eshot", x, y, layer);
    }

    private stepBarge(e: Enemy, dt: number): void {
      if (e.t > 15) e.y += this.v * dt;
      else {
        e.y += (this.H * 0.24 - e.y) * Math.min(1, dt * 0.9);
        e.x = clamp(e.tx + Math.sin(e.t * 0.55) * 34, 60, 340);
      }
      e.cd -= dt;
      e.tele = e.cd < 0.35 ? 1 : 0;
      if (e.cd > 0 || e.y > this.H * 0.6) return;
      e.cd = 2;
      this.fan(e.x, e.y + 34, 3, 0.27, 130, 0);
    }

    private alone(e: Enemy): boolean {
      return !this.en.items.some((o) => o.on && o !== e && o.type === "twin" && o.hold === e.hold);
    }

    private stepTwin(e: Enemy, dt: number): void {
      if (e.t > 17) {
        e.y -= 170 * dt;
        if (e.y < -60) e.on = false;
        return;
      }
      if (e.st === 0 && e.t > 0.5 && this.alone(e)) {
        e.st = 1;
        this.ev("rage", e.x, e.y, e.layer);
      }
      const y = this.H * (e.layer === 1 ? 0.18 : 0.29);
      e.y += (y - e.y) * Math.min(1, dt * 1.6);
      e.vx += dt * (e.st ? 1.9 : 1.05);
      const x = 200 + e.k * Math.sin(e.vx + 0.9) * 118;
      e.x += clamp(x - e.x, -260 * dt, 260 * dt);
      if (e.t < 1.2) return;
      e.cd -= dt;
      e.tele = e.cd < 0.25 ? 1 : 0;
      if (e.cd > 0) return;
      e.cd = e.st ? 1.3 : 2;
      this.fan(e.x, e.y + 22, e.st ? 3 : 2, 0.16, e.st ? 175 : 150, e.layer as Layer);
    }

    private stepShielder(e: Enemy, dt: number): void {
      if (e.t > 19) {
        e.y -= 150 * dt;
        if (e.y < -60) e.on = false;
        return;
      }
      let best: Enemy | null = null;
      for (const o of this.en.items) if (o.on && o.layer === 0 && o.type !== "rock" && o.y > -20 && o.y < this.H * 0.55 && (!best || o.y > best.y)) best = o;
      const x = best ? best.x : 200 + Math.sin(e.t) * 70;
      const y = best ? best.y - 8 : this.H * 0.22;
      e.x += clamp(x - e.x, -120 * dt, 120 * dt);
      e.y += clamp(y - e.y, -130 * dt, 130 * dt);
      e.cd -= dt;
      e.tele = e.cd < 0.3 ? 1 : 0;
      if (e.cd > 0 || e.y < 30) return;
      e.cd = 3;
      this.fan(e.x, e.y + 20, 2, 0.3, 135, 1);
    }

    private stepTower(e: Enemy, dt: number): void {
      e.y += this.v * dt;
      e.hold += dt;
      const P = TUNE.pulse;
      e.tele = e.hold > P.every - P.warn && e.y > 0 ? 1 : 0;
      if (e.hold < P.every || e.y < 20) return;
      e.hold = 0;
      if (e.y > this.H * 0.62) return;
      this.pulse(e.x, e.y, e.shots++ % 2 ? 1 : 0);
    }

    /** Lo scudiere che protegge questo nemico, se c'e'. */
    guard(e: Enemy): Enemy | undefined {
      if (e.type === "shielder" || e.layer !== 0) return undefined;
      return this.en.items.find((o) => o.on && o.type === "shielder" && Math.hypot(o.x - e.x, o.y - e.y) < TUNE.shield.r);
    }

    override hitEnemy(e: Enemy, dmg: number): void {
      if (e.layer < 0 || !e.on) return;
      if (this.p.beam <= 0 && this.guard(e)) {
        this.ev("block", e.x, e.y + 20);
        return;
      }
      super.hitEnemy(e, dmg);
      if (e.on || e.type !== "tender") return;
      for (const [kind, o] of [["core", -18], ["shield", 18]] as const) {
        const k = this.pk.get();
        if (k) Object.assign(k, { kind, x: clamp(e.x + o, 30, 370), y: e.y, t: 0, turn: 0 });
      }
    }

    // -------------------------------------------------------------------- boss

    override startBoss(): void {
      const { gen, seal, core } = TUNE.boss;
      this.boss = {
        st: "enter", t: 0, x: 200, y: -150, core, seal, gens: [gen, gen], high: [gen, gen], flash: [0, 0, 0, 0, 0],
        a: 0.5, spin: 0.35, rays: 0, cd: 0, cd2: 0, cd3: 0, n: 0,
      };
    }

    private gen(i: number): number {
      const b = this.boss;
      return !b || i === 2 ? 0 : ((i < 2 ? b.gens[i] : b.high[i - 3]) ?? 0);
    }

    override part(i: number): { x: number; y: number } {
      const b = this.boss;
      if (!b) return { x: 0, y: 0 };
      if (i === 2) return { x: b.x, y: b.y };
      const a = b.a + (i < 2 ? i * Math.PI : (i - 3) * Math.PI + Math.PI / 2);
      return { x: b.x + Math.cos(a) * TUNE.boss.ring, y: b.y + Math.sin(a) * TUNE.boss.ring };
    }

    override exposed(i: number, layer: number): boolean {
      const b = this.boss;
      if (!b) return false;
      if (i !== 2) return b.st === "p1" && this.gen(i) > 0 && layer === (i < 2 ? 0 : 1);
      if (b.st === "p3") return !this.memory || layer === safeLayer(this.memory.kind);
      return b.st === "p2" || b.st === "p4";
    }

    override partHit(i: number, x: number, y: number, layer: number): boolean {
      if (!this.exposed(i, layer)) return false;
      const q = this.part(i);
      return Math.hypot(q.x - x, q.y - y) < (i === 2 ? 40 : 30);
    }

    override bars(): [number, number, number] {
      const b = this.boss;
      const { gen, seal, core } = TUNE.boss;
      if (!b) return [0, 0, 0];
      return [(b.gens[0] + b.gens[1]) / (2 * gen), b.st === "p1" || b.st === "p2" ? b.seal / seal : b.core / core, (b.high[0] + b.high[1]) / (2 * gen)];
    }

    override get left(): number {
      const b = this.boss;
      const { gen, seal, core } = TUNE.boss;
      return b ? (b.gens[0] + b.gens[1] + b.high[0] + b.high[1] + b.seal + b.core) / (4 * gen + seal + core) : 1;
    }

    override hitBoss(i: number, dmg: number, _beam: boolean): void {
      const b = this.boss;
      if (!b) return;
      if (i !== 2) {
        if (b.st !== "p1" || this.gen(i) <= 0) return;
        const set = i < 2 ? b.gens : b.high;
        const k = (i < 2 ? i : i - 3) as 0 | 1;
        set[k] = Math.max(0, set[k] - dmg);
        b.flash[i] = 0.06;
        if (set[k] <= 0) this.broken(i, b.gens[0] + b.gens[1] + b.high[0] + b.high[1] <= 0 ? "p2" : null);
        return;
      }
      if (b.st === "p2") {
        b.seal = Math.max(0, b.seal - dmg);
        b.flash[2] = 0.06;
        if (b.seal <= 0) this.broken(2, "p3");
      } else if (b.st === "p3") {
        // i ricordi vanno visti tutti: fino all'ultimo il nucleo non scende sotto la soglia
        b.core = Math.max(TUNE.boss.core * TUNE.boss.keep, b.core - dmg);
        b.flash[2] = 0.06;
      } else if (b.st === "p4") {
        b.core = Math.max(0, b.core - dmg);
        b.flash[2] = 0.06;
        if (b.core > 0) return;
        Object.assign(b, { st: "dying", t: 0, cd: 0, rays: 0 });
        this.calm();
        this.eb.clear();
        this.add(30000);
        this.ev("bossDying", b.x, b.y);
      }
    }

    private broken(i: number, next: CrownState | null): void {
      const q = this.part(i);
      this.ev("points", q.x, q.y, this.add(i === 2 ? 5000 : 3000));
      this.ev("gen", q.x, q.y, i);
      if (next) this.phase(next);
    }

    private phase(st: CrownState): void {
      const b = this.boss;
      if (!b) return;
      Object.assign(b, { st, t: 0, n: 0, cd: 1.2, cd2: st === "p4" ? 0.4 : 2, cd3: 2.6, rays: 0, spin: st === "p2" ? TUNE.ray.spin : 0.35 });
      this.memory = null;
      this.pulses = [];
      this.ev("phase", 0, 0, st);
    }

    /** Corona di colpi con un varco di tre posti rivolto verso il giocatore. */
    private crown(n: number, speed: number, layer: Layer): void {
      const q = this.part(2);
      const a = this.aim(q) + (this.rnd() - 0.5) * 0.7;
      for (let i = 3; i < n; i++) this.shoot(q.x, q.y, a + ((i - 1) * TAU) / n, speed, layer);
      this.ev("eshot", q.x, q.y, layer);
    }

    override stepBoss(dt: number): void {
      const b = this.boss;
      if (!b) return;
      const p = this.p;
      const B = TUNE.boss;
      b.t += dt;
      b.cd -= dt;
      b.cd2 -= dt;
      b.cd3 -= dt;
      b.a += b.spin * dt;
      for (let i = 0; i < 5; i++) b.flash[i] = Math.max(0, (b.flash[i] ?? 0) - dt);
      this.top += (Math.max(96, b.y + 126) - this.top) * Math.min(1, dt * 4);
      switch (b.st) {
        case "enter":
          b.y += (B.y - b.y) * Math.min(1, dt * 1.5);
          if (b.t > 3.2) {
            b.y = B.y;
            this.phase("p1");
          }
          break;
        case "p1":
          if (b.cd <= 0) {
            b.cd = 0.82;
            const live = [0, 3, 1, 4].filter((i) => this.gen(i) > 0);
            const i = live[b.n++ % live.length] ?? 0;
            const q = this.part(i);
            this.fan(q.x, q.y, 3, 0.24, 145, i < 2 ? 0 : 1);
          }
          if (b.cd3 <= 0) {
            b.cd3 = 4.4;
            this.pulse(b.x, b.y, p.layer);
          }
          break;
        case "p2":
          this.stepRays(b, dt);
          if (b.cd <= 0 && b.t > TUNE.ray.warn) {
            b.cd = 1.7;
            this.fan(b.x, b.y + 30, 3, 0.3, 145, p.layer);
          }
          break;
        case "p3":
          this.stepMemories(b);
          break;
        case "p4":
          this.stepCore(b, dt);
          break;
        case "dying":
          if (b.cd <= 0) {
            b.cd = 0.12;
            this.ev("boom", b.x + (this.rnd() - 0.5) * 230, b.y + (this.rnd() - 0.5) * 210);
          }
          if (b.t > 3.2) {
            this.ev("bossDead", b.x, b.y);
            this.finish(true);
          }
          break;
      }
    }

    /** `rays` sale da 0 a 1 durante il preavviso; a 1 i raggi bruciano. */
    private stepRays(b: Crown, dt: number): void {
      const was = b.rays;
      b.rays = Math.min(1, b.rays + dt / TUNE.ray.warn);
      if (was < 1 && b.rays >= 1) this.ev("rays", b.x, b.y);
    }

    private stepMemories(b: Crown): void {
      const M = TUNE.memory;
      const p = this.p;
      if (b.cd2 <= 0) {
        const kind = MEMORIES[b.n++];
        if (!kind) {
          this.phase("p4");
          return;
        }
        b.cd2 = M.every;
        b.cd = 1.5;
        const lane = clamp(p.x + (p.x < 200 ? 1 : -1) * (50 + this.rnd() * 60), 70, 330);
        this.memory = { kind, t: -M.warn, hold: M.hold, lane };
        this.ev("memory", lane, 0, kind);
      }
      if (b.cd <= 0 && this.memory) {
        b.cd = 1.5;
        this.crown(13, 112, safeLayer(this.memory.kind));
      }
    }

    private stepCore(b: Crown, dt: number): void {
      const angry = b.core < TUNE.boss.core * TUNE.boss.rage;
      const p = this.p;
      if (b.cd2 <= 0) {
        // due correnti opposte attraversano l'arena
        b.cd2 = 6;
        const y = this.top + (this.H - 84 - this.top) * (0.45 + this.rnd() * 0.45);
        this.wind(70, y, 1, 46, 6.4);
        this.wind(330, y - 70, 0, -46, 6.4);
      }
      if (b.cd <= 0) {
        b.cd = angry ? 1.1 : 1.25;
        this.crown(angry ? 16 : 14, 116, b.n++ % 3 === 2 ? (p.layer === 1 ? 0 : 1) : p.layer);
      }
      if (b.cd3 <= 0) {
        b.cd3 = 2.9;
        this.strike(p.x);
        if (angry) this.strike(p.x + (p.x < 200 ? 110 : -110));
      }
      if (angry) {
        if (b.rays === 0) b.spin = TUNE.ray.spin * 0.85;
        this.stepRays(b, dt);
      }
    }
  };
}
