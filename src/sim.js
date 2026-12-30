// STRATA rules. Pure 2D logic, no DOM: everything lives at (x, y) with a `layer`.
export const LOW = 0, HIGH = 1, BOTH = 2;
export const W = 400;
export const T = {               // tuning straight from the GDD unless noted
  trans: 0.20, cooldown: 0.10, graze: 26, hitstop: 0.065, hitstopScale: 0.1,
  slipCharge: 12, slipScore: 500, slipBonus: 3, beam: 3, beamDps: 110, beamHalf: 24,
  hit: 34, invuln: 1.2, scaleLow: 0.72, speed: 250, scroll: 62,
  fireEvery: 0.1, shotDmg: 1.5,  // 2 bolts x 10/s = 30 dps: a 45 HP corvette lasts 1.5 s
  coreHp: 620, genHp: 105,
};
export const SLIPS = 8; // Slipstreams needed for the Asso medal, on top of an Oro score and no hits from the boss; the score thresholds live in each level
// Weapons found on carriers. Focused damage stays near the standard 30 dps (about 36 at level 3): they change how you fight.
// lv: damage per bolt and [side offset, angle] of each bolt. The same weapon again adds a level, a hit removes one.
export const WEAPONS = {
  base: { every: T.fireEvery, v: 720, lv: [{ dmg: T.shotDmg, shots: [[-10, 0], [10, 0]] }] },
  fan: { every: 0.1, v: 720, lv: [
    { dmg: 1.15, shots: [[-7, 0], [7, 0], [-13, -0.2], [13, 0.2]] },
    { dmg: 1.25, shots: [[-7, 0], [7, 0], [-12, -0.16], [12, 0.16], [-15, -0.34], [15, 0.34]] },
    { dmg: 1.4, shots: [[-7, 0], [7, 0], [-11, -0.13], [11, 0.13], [-14, -0.28], [14, 0.28], [-17, -0.45], [17, 0.45]] }] },
  pierce: { every: 0.2, v: 900, lv: [{ dmg: 5.5, shots: [[0, 0]] }, { dmg: 6.4, shots: [[0, 0]] }, { dmg: 3.6, shots: [[-9, 0], [9, 0]] }] },
  seek: { every: 0.1, v: 620, lv: [
    { dmg: 1.2, shots: [[-13, -0.25], [13, 0.25]] },
    { dmg: 0.95, shots: [[0, 0], [-13, -0.3], [13, 0.3]] },
    { dmg: 0.88, shots: [[-8, -0.12], [8, 0.12], [-15, -0.4], [15, 0.4]] }] },
};
const FOUND = ['fan', 'pierce', 'seek'], CYCLE = 1.6; // a capsule shows each weapon in turn, and holds still once the ship is close
export const touches = (a, b) => a === b || a === BOTH || b === BOTH;
export const HP = { corvette: 45, interceptor: 30, drone: 75, turret: 60, cargo: 40, heli: 50, battery: 70, radar: 85, truck: 30 };
export const SCORE = { corvette: 1000, interceptor: 800, drone: 1500, turret: 1200, cargo: 600, heli: 1100, battery: 1500, radar: 2000, truck: 500, gate: 2500, missile: 150, gen: 5000, core: 25000 };
export const BODY = { corvette: [13, 38], interceptor: [15, 8], drone: [21, 0], turret: [22, 0], cargo: [20, 72], rock: [30, 0], heli: [15, 14], battery: [22, 0], radar: [21, 0], truck: [12, 24], dam: [0, 0] }; // radius, half length
export const LAND_H = 800, GATE = 44; // GATE: half width of the open sluice in a dam
const INERT = { rock: 1, dam: 1 }; // cannot be shot
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const TAU = Math.PI * 2;

class Pool {
  constructor(n, make) { this.items = Array.from({ length: n }, () => ({ on: false, ...make() })); }
  get() { for (const i of this.items) if (!i.on) { i.on = true; return i; } return null; }
  clear() { for (const i of this.items) i.on = false; }
}

export class Game {
  constructor({ level, masks = [], H = 800, seed = 1 }) {
    this.level = level; this.masks = masks; this.H = H; this.seed = seed;
    this.eb = new Pool(200, () => ({ x: 0, y: 0, vx: 0, vy: 0, r: 4, layer: 0, home: 0, life: 0, hp: 0, lag: 0 }));
    this.pb = new Pool(140, () => ({ x: 0, y: 0, vx: 0, vy: 0, layer: 0, w: 'base', lv: 1, dmg: 0, hit: [] }));
    this.en = new Pool(32, () => ({ type: '', x: 0, y: 0, layer: 0, hp: 0, max: 0, r: 0, hl: 0, ang: 0, t: 0, z: 0, flash: 0, tele: 0, cd: 0, shots: 0, st: 0, vx: 0, s: 1, k: 0, hold: 0, tx: 0, drop: '' }));
    this.pk = new Pool(6, () => ({ x: 0, y: 0, kind: '', t: 0, turn: 0 }));
    this.land = []; this.landN = 0; this.events = [];
    this.in = { dx: 0, dy: 0, ax: 0, ay: 0, fire: true, shift: false, cannon: false };
    this.p = { x: W / 2, y: H * 0.74, layer: LOW, z: 0, zFrom: 0, trans: 0, cd: 0, want: 0, inv: 0, window: false, shield: 100, charge: 0, beam: 0, fire: 0, absorbed: 0, dead: false, highT: 0, bank: 0, weapon: 'base', lv: 1 };
    this.time = 0; this.dist = 0; this.wave = 0; this.act = 0; this.hs = 0; this.score = 0; this.mult = 1; this.slipT = 0; this.slips = 0;
    this.kills = 0; this.beams = 0; this.bossHit = false; this.boss = null; this.surge = null; this.over = null;
    this.top = 96; this.halt = 0; // highest point the ship may reach; 1 = the world stands still
  }
  get scene() { return this.level.acts[this.act]; }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  ev(type, x = 0, y = 0, a = 0, b = 0) { this.events.push({ type, x, y, a, b }); }
  add(base) { const v = Math.round(base * this.mult * (this.slipT > 0 ? 1.5 : 1)); this.score += v; return v; }

  step(real) {
    let dt = real;
    if (this.hs > 0) { this.hs -= real; dt = real * T.hitstopScale; }
    if (this.over) { this.over.t += real; if (this.over.win) this.scrollWorld(dt); this.moveBullets(dt); return; }
    this.time += dt;
    this.player(dt, real);
    this.scrollWorld(dt);
    this.spawn();
    this.enemies(dt);
    if (this.boss) this.stepBoss(dt);
    this.moveBullets(dt);
    this.collide(dt);
  }

  // ---------- player ----------
  player(dt, real) {
    const p = this.p, i = this.in, sp = T.speed * (p.layer === LOW ? 1.1 : 1), k = p.layer === LOW ? 1.1 : 1;
    const n = Math.hypot(i.ax, i.ay), q = n > 1 ? 1 / n : 1, ox = p.x;
    p.x = clamp(p.x + i.ax * q * sp * dt + i.dx * k, 20, W - 20);
    p.y = clamp(p.y + i.ay * q * sp * dt + i.dy * k, this.top, this.H - 84);
    i.dx = i.dy = 0;
    p.bank += (clamp((p.x - ox) / Math.max(real, 1e-4) / 260, -1, 1) - p.bank) * Math.min(1, real * 12);
    p.inv = Math.max(0, p.inv - dt); this.slipT = Math.max(0, this.slipT - dt);

    if (i.shift) { p.want = 0.18; i.shift = false; }
    p.want -= real;
    if (p.trans > 0) {
      p.trans -= dt;
      const t = clamp(1 - p.trans / T.trans, 0, 1), e = t >= 1 ? 1 : 1 - 2 ** (-9 * t);
      p.z = p.zFrom + (p.layer - p.zFrom) * e;
      if (p.trans <= 0) { p.trans = 0; p.z = p.layer; p.cd = T.cooldown; if (p.absorbed >= 3) { p.shield = Math.min(100, p.shield + 2); } }
    } else {
      p.cd = Math.max(0, p.cd - dt);
      if (p.want > 0 && p.cd <= 0) {
        p.want = 0; p.zFrom = p.z; p.layer = p.layer === LOW ? HIGH : LOW; p.trans = T.trans; p.absorbed = 0; p.highT = 0;
        this.ev('shift', p.x, p.y, p.layer);
      }
    }
    if (p.layer === LOW) this.mult = Math.min(5, this.mult + 0.1 * dt);
    else { p.highT += dt; if (p.highT > 3) this.mult = Math.max(1, this.mult - 0.05 * dt); }

    if (i.cannon) { i.cannon = false; if (p.charge >= 100 && p.beam <= 0) { p.beam = T.beam; this.beams++; this.ev('beam', p.x, p.y); } }
    if (p.beam > 0) { p.beam = Math.max(0, p.beam - dt); p.charge = 100 * p.beam / T.beam; if (!p.beam) this.ev('beamEnd'); }
    else if (i.fire) {
      p.fire -= dt;
      const w = WEAPONS[p.weapon], L = w.lv[p.lv - 1];
      while (p.fire <= 0) {
        p.fire += w.every; const s = T.scaleLow + (1 - T.scaleLow) * p.z;
        for (const [o, a] of L.shots) { const b = this.pb.get(); if (b) { b.x = p.x + o * s; b.y = p.y - 26 * s; b.vx = Math.sin(a) * w.v; b.vy = -Math.cos(a) * w.v; b.layer = p.layer; b.w = p.weapon; b.lv = p.lv; b.dmg = L.dmg; b.hit.length = 0; } }
        this.ev('shot', p.x, p.y, p.layer, p.weapon);
      }
    } else p.fire = Math.max(0, p.fire - dt);
  }
  charge(v) { if (this.p.beam > 0) return; const was = this.p.charge; this.p.charge = Math.min(100, was + v); if (was < 100 && this.p.charge >= 100) this.ev('ready'); }
  hurt() {
    const p = this.p;
    if (p.trans > 0 || p.inv > 0 || this.over) return false;
    if (this.boss) this.bossHit = true;
    this.mult = Math.max(1, this.mult / 2);
    if (p.shield <= 0) { p.dead = true; this.ev('dead', p.x, p.y, p.layer); this.finish(false); return true; }
    p.shield = Math.max(0, p.shield - T.hit); if (p.shield < 1) p.shield = 0;
    if (p.weapon !== 'base') { if (p.lv > 1) p.lv--; else p.weapon = 'base'; this.ev('disarm', p.x, p.y, p.weapon, p.lv); }
    p.inv = T.invuln; this.ev('hurt', p.x, p.y, p.layer); return true;
  }
  finish(win) {
    this.surge = null; this.p.beam = 0;
    const s = this.score;
    this.over = { win, t: 0, medal: !win ? null : s >= this.level.medal?.Oro ? (this.slips >= SLIPS && !this.bossHit ? 'Asso' : 'Oro') : s >= this.level.medal?.Argento ? 'Argento' : 'Bronzo' };
    this.ev(win ? 'win' : 'lose');
  }

  // ---------- world ----------
  scrollWorld(dt) {
    const v = T.scroll * (this.p.beam > 0 ? 1.7 : 1) * (1 - this.halt); this.v = v; this.dist += v * dt;
    const L = this.level.acts;
    while (this.act < L.length - 1 && this.time >= L[this.act + 1].t) { this.act++; this.ev('act', 0, 0, this.act); }
    for (const l of this.land) l.y += v * dt;
    if (this.land.length && this.land[0].y > this.H) this.land.shift();
    const a = L[this.act]; if (!this.landN && this.level.theme === 'canyon') for (const k of [1, 2]) this.land.push({ tile: a.land[this.landN++ % a.land.length], y: this.H - k * LAND_H }); // the gorge is already around the ship
    const last = this.land[this.land.length - 1];
    if (a.land.length && (!last || last.y > a.gap)) this.land.push({ tile: a.land[this.landN++ % a.land.length], y: (last ? Math.min(last.y - a.gap, 0) : 0) - LAND_H });
    for (const k of this.pk.items) if (k.on) {
      k.t += dt; k.y += 34 * dt; if (k.y > this.H + 30) k.on = false;
      const p = this.p, dx = p.x - k.x, dy = p.y - k.y, d = Math.hypot(dx, dy), arm = !!WEAPONS[k.kind];
      if (arm && d > 90 && (k.turn += dt) >= CYCLE) { k.turn = 0; k.kind = FOUND[(FOUND.indexOf(k.kind) + 1) % 3]; }
      if (d < (arm && p.weapon !== 'base' ? 45 : 90)) { /* already armed: a new weapon is a choice, not a magnet */ k.x += dx / d * 170 * dt; k.y += dy / d * 170 * dt; }
      if (d < 30) { k.on = false; let up = 0; if (k.kind === 'core') this.charge(35); else if (k.kind === 'shield') this.p.shield = Math.min(100, this.p.shield + 15); else if (k.kind !== p.weapon) { p.weapon = k.kind; up = p.lv = 1; } else if (p.lv < 3) up = ++p.lv; else this.charge(10); this.ev('pickup', k.x, k.y, k.kind, up); }
    }
  }
  solidAt(x, y) {
    for (const l of this.land) {
      const m = this.masks[l.tile]; if (!m) continue;
      const r = Math.floor((y - l.y) / 10), c = Math.floor(x / 10);
      if (r >= 0 && r < 80 && m[r][c] === '1') return true;
    }
    return false;
  }
  // land or a rock that would hit a ship at (x, y) on Low
  blocked(x, y) { return this.solidAt(x, y) || this.en.items.some(e => e.on && e.type === 'rock' && Math.hypot(e.x - x, e.y - y) < e.r + 6); }
  spawn() { const w = this.level.waves; while (this.wave < w.length && this.time >= w[this.wave].t) this.make(w[this.wave++]);
    if (this.level.training) return;
    if (!this.boss && this.time >= this.level.bossAt) this.startBoss();
    // a pilot hiding in the clouds gets hunted (not during the breather)
    const p = this.p;
    if (p.layer === HIGH && p.highT > 7 && !this.scene.calm && (!this.boss || this.boss.st === this.huntIn) && !this.en.items.some(e => e.on && e.layer === HIGH)) { p.highT = 3.01; this.make({ type: 'interceptor', x: p.x < 200 ? 320 : 80 }); }
  }
  make(w) {
    const e = this.en.get(); if (!e) return null; const b = BODY[w.type], s = w.s || 1;
    Object.assign(e, { type: w.type, x: w.x, y: -70, layer: w.layer ?? (w.type === 'interceptor' || w.type === 'radar' ? HIGH : LOW), hp: HP[w.type] || Infinity, max: HP[w.type] || 0, r: b[0] * s, hl: b[1], ang: 0, t: 0, flash: 0, tele: 0, cd: 1.6, shots: 0, st: 0, vx: 0, s, k: Math.floor(this.rnd() * 5), hold: 0, tx: w.x, drop: w.drop || '' });
    e.z = e.layer;
    if (w.type === 'cargo') { e.y = this.H * 0.12; e.ang = -Math.PI / 2 - 0.45; } // bow right and a little up, against the current
    if (w.type === 'interceptor') { e.y = -40; }
    if (w.type === 'radar') this.ev('radar');
    return e;
  }
  shoot(x, y, a, v, layer, home = 0) {
    const b = this.eb.get(); if (!b) return;
    b.x = x; b.y = y; b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v; b.layer = layer; b.home = home; b.lag = 0; b.r = home ? 6 : 4; b.life = home ? 6 : 14; b.hp = 6;
  }
  aim(e) { return Math.atan2(this.p.y - e.y, this.p.x - e.x); }

  enemies(dt) {
    const p = this.p, H = this.H;
    for (const e of this.en.items) if (e.on) {
      e.t += dt; e.flash = Math.max(0, e.flash - dt); e.z += (e.layer - e.z) * Math.min(1, dt * 14);
      switch (e.type) {
        case 'rock': e.y += this.v * dt; break;
        case 'turret': {
          e.y += this.v * dt; const want = this.aim(e) - Math.PI / 2; let d = ((want - e.ang + Math.PI) % TAU + TAU) % TAU - Math.PI; e.ang += clamp(d, -1.3 * dt, 1.3 * dt);
          e.cd -= dt; e.tele = e.cd < 0.3 && e.shots === 0 ? 1 : 0;
          if (e.y > 40 && e.y < H * 0.62 && e.cd <= 0) { const a = e.ang + Math.PI / 2; this.shoot(e.x + Math.cos(a) * 24, e.y + Math.sin(a) * 24, a, 150, LOW); this.ev('eshot', e.x, e.y, LOW); if (++e.shots >= 2) { e.shots = 0; e.cd = 2.2 - 0.18; } else e.cd = 0.18; }
          else if (e.cd < 0) e.cd = 0; break;
        }
        case 'corvette': {
          if (e.t > 15) { e.vx += (e.x < 200 ? -1 : 1) * 30 * dt; e.x += e.vx * dt; e.y += 14 * dt; }
          else e.y += (e.y < H * 0.24 ? 60 : 5) * dt;
          for (const o of this.en.items) if (o.on && (o.type === 'rock' || o.type === 'turret') && Math.abs(o.x - e.x) < 62 && o.y < e.y + 90 && o.y > e.y - 230) e.x += (e.x < o.x ? -1 : 1) * 34 * dt; // steer around rocks
          e.cd -= dt; e.tele = e.cd < 0.3 ? 1 : 0;
          if (e.cd <= 0 && e.y > 40) { e.cd = 1.7; const a = this.aim({ x: e.x, y: e.y + 30 }); for (const o of [-0.27, 0, 0.27]) this.shoot(e.x, e.y + 32, a + o, 130, LOW); this.ev('eshot', e.x, e.y + 30, LOW); } break;
        }
        case 'interceptor':
          if (e.st === 0) { e.y += 230 * dt * clamp((150 - e.y) / 60, 0.15, 1); if (e.t > 0.85) { e.st = 1; e.hold = 0.4; this.ev('lock', e.x, e.y); } }
          else if (e.st === 1) { e.hold -= dt; e.tele = 1; if (e.hold > 0.1) e.x += clamp(p.x - e.x, -620 * dt, 620 * dt); if (e.hold <= 0) { e.st = 2; e.tele = 0; e.vx = 120; e.shots = 0; e.cd = 0.02; } }
          else { e.vx = Math.min(390, e.vx + 900 * dt); e.y += e.vx * dt; e.cd -= dt; if (e.shots < 2 && e.cd <= 0) { e.shots++; e.cd = 0.16; this.shoot(e.x, e.y + 26, Math.PI / 2, 440, HIGH); this.ev('eshot', e.x, e.y + 26, HIGH); } } break;
        case 'drone': {
          const ty = H * 0.24; e.y += (ty - e.y) * Math.min(1, dt * 1.6); e.x = clamp(e.tx + Math.sin(e.t * 0.7) * 55, 40, 360);
          e.hold += dt; e.tele = e.hold > 3 ? (e.hold - 3) / 0.5 : 0;
          if (e.hold > 3 && !e.st) { e.st = 1; this.ev('charge', e.x, e.y, 1 - e.layer); }
          if (e.hold >= 3.5) { e.hold = 0; e.st = 0; e.layer = 1 - e.layer; const a = this.aim(e); for (let i = 0; i < 6; i++) this.shoot(e.x, e.y, a + i * TAU / 6, 82, e.layer); this.ev('drone', e.x, e.y, e.layer); }
          break;
        }
        case 'heli': { // strafes across the gorge, bursts of three aimed shots
          if (e.t > 16) { e.vx += (e.x < 200 ? -1 : 1) * 70 * dt; e.x += e.vx * dt; e.y -= 20 * dt; }
          else { e.y += (H * 0.2 - e.y) * Math.min(1, dt * 1.3); e.x = clamp(e.tx + Math.sin(e.t * 0.9) * 62, 70, 330); }
          e.cd -= dt; e.tele = e.cd < 0.35 && !e.shots ? 1 : 0;
          if (e.cd <= 0 && e.y > 40) { if (!e.shots) e.ang = this.aim(e); this.shoot(e.x, e.y + 26, e.ang, 205, LOW); this.ev('eshot', e.x, e.y + 26, LOW); if (++e.shots >= 3) { e.shots = 0; e.cd = 1.9; } else e.cd = 0.13; } break;
        }
        case 'battery': // two guided missiles from the ledge
          e.y += this.v * dt; e.cd -= dt; e.tele = e.cd < 0.5 && !e.shots && e.y > 20 ? 1 : 0;
          if (e.cd <= 0) { if (e.y > 40 && e.y < H * 0.58) { const s = e.shots ? 1 : -1; this.shoot(e.x + s * 10, e.y + 20, Math.PI / 2 + s * -0.55, 150, LOW, 2); this.ev('missile', e.x, e.y); if (++e.shots >= 2) { e.shots = 0; e.cd = 3.2; } else e.cd = 0.35; } else e.cd = 0; } break;
        case 'radar': // unarmed: while it lives, missiles follow through a change of altitude
          e.x = clamp(e.tx + Math.sin(e.t * 0.5) * 70, 50, 350); e.y += ((e.t > 24 ? -120 : H * 0.17) - e.y) * Math.min(1, dt * 1.4); if (e.t > 27) e.on = false; break;
        case 'truck': e.y += (this.v + 26) * dt; break;
        case 'dam': e.y += this.v * dt;
          if (!e.st && e.y > 0) { e.st = 1; this.ev('dam', e.x, e.y); }
          if (e.st === 1 && e.y > p.y) { e.st = 2; if (p.layer === LOW && p.trans <= 0 && p.inv <= 0 && Math.abs(p.x - e.x) < GATE) { this.ev('gate', p.x, p.y, this.add(SCORE.gate)); } } break;
        case 'cargo': e.x -= Math.sin(e.ang) * 60 * dt; e.y += (this.v + Math.cos(e.ang) * 60) * dt; if (e.x > W + 100) e.on = false; break; // sails its own course while the sea carries it down
      }
      if (e.y > H + 90 || ((e.type === 'corvette' || e.type === 'heli') && (e.x < -40 || e.x > W + 40))) e.on = false;
    }
  }
  hitEnemy(e, dmg) {
    if (INERT[e.type] || e.y < 10) return;
    e.hp -= dmg; e.flash = 0.06;
    if (e.hp <= 0) { e.on = false; this.kills++; this.ev('points', e.x, e.y, this.add(SCORE[e.type])); this.ev('kill', e.x, e.y, e.type, e.layer);
      const loot = e.type === 'cargo' ? [['core', -18], ['shield', 18]] : []; if (e.drop) loot.push([e.drop, 0]);
      for (const [k, o] of loot) { const q = this.pk.get(); if (q) { q.kind = k; q.x = clamp(e.x + o, 30, 370); q.y = e.y; q.t = q.turn = 0; } } }
  }
  target(e) { return e; } // the point of an enemy that homing shots fly to
  steer(b, dt) { // towards the nearest target ahead on the same layer
    let best = 1e9, tx = 0, ty = 0; const see = (x, y) => { const d = Math.hypot(x - b.x, y - b.y); if (y < b.y && y > 10 && d < best) { best = d; tx = x; ty = y; } };
    for (const e of this.en.items) if (e.on && !INERT[e.type] && touches(b.layer, e.layer)) { const q = this.target(e, b); see(q.x, q.y); }
    const B = this.boss; if (B) for (let k = 0; k < this.parts; k++) if (this.exposed(k, b.layer)) { const q = this.part(k); see(q.x, q.y); }
    const v = WEAPONS.seek.v, a = Math.atan2(b.vy, b.vx), want = best < 1e9 ? Math.atan2(ty - b.y, tx - b.x) : -Math.PI / 2, n = a + clamp(((want - a + Math.PI) % TAU + TAU) % TAU - Math.PI, -5 * dt, 5 * dt);
    b.vx = Math.cos(n) * v; b.vy = Math.sin(n) * v;
  }
  moveBullets(dt) {
    const H = this.H, p = this.p, radar = this.tracking();
    for (const b of this.pb.items) if (b.on) {
      if (b.w === 'seek') this.steer(b, dt);
      b.x += b.vx * dt; b.y += b.vy * dt; if (b.y < -20 || b.y > H + 20 || b.x < -20 || b.x > W + 20) b.on = false;
    }
    for (const b of this.eb.items) if (b.on) {
      if (b.home === 2 && b.layer !== p.layer) { // the target changed altitude: follow it with a radar, lose it without
        if (!radar) { b.home = 3; this.ev('lost', b.x, b.y); } else if ((b.lag += dt) > 0.5) { b.lag = 0; b.layer = p.layer; }
      }
      if (b.home && b.home < 3) { const v = Math.hypot(b.vx, b.vy), a = Math.atan2(b.vy, b.vx); let d = Math.atan2(p.y - b.y, p.x - b.x) - a; d = ((d + Math.PI) % TAU + TAU) % TAU - Math.PI; const n = a + clamp(d, -1.1 * dt, 1.1 * dt); b.vx = Math.cos(n) * v; b.vy = Math.sin(n) * v; }
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.home && b.life <= 0) this.ev('pop', b.x, b.y);
      if (b.life <= 0 || b.x < -30 || b.x > W + 30 || b.y < -40 || b.y > H + 30) b.on = false;
    }
  }

  // ---------- collisions ----------
  collide(dt) {
    const p = this.p, B = this.boss;
    // Slipstream: any bullet inside the graze box while changing altitude, whatever its layer
    if (p.trans > 0) for (const b of this.eb.items) if (b.on && Math.hypot(b.x - p.x, b.y - p.y) < T.graze + b.r) {
      b.on = false; if (p.absorbed++ === 0) { this.hs = T.hitstop; this.slips++; }
      this.add(T.slipScore); this.slipT = T.slipBonus; this.charge(T.slipCharge); this.ev('slip', b.x, b.y, p.absorbed, b.layer);
    }
    for (const b of this.pb.items) if (b.on) {
      const dmg = b.dmg, through = b.w === 'pierce'; // a piercing bolt goes on, hitting each target once
      for (const e of this.en.items) if (e.on && !INERT[e.type] && touches(b.layer, e.layer) && !b.hit.includes(e) && this.near(e, b.x, b.y, through ? 8 : 5)) { if (through) b.hit.push(e); else b.on = false; this.hitEnemy(e, dmg); this.ev('spark', b.x, b.y); if (!b.on) break; }
      if (!b.on) continue;
      for (const m of this.eb.items) if (m.on && m.home && m.layer === b.layer && !b.hit.includes(m) && Math.hypot(m.x - b.x, m.y - b.y) < 13) { if (through) b.hit.push(m); else b.on = false; m.hp -= dmg; if (m.hp <= 0) { m.on = false; this.add(SCORE.missile); this.ev('pop', m.x, m.y); } break; }
      if (b.on && B) for (let k = 0; k < this.parts; k++) if (this.partHit(k, b.x, b.y, b.layer)) { b.on = false; this.hitBoss(k, dmg, false); this.ev('spark', b.x, b.y); break; }
    }
    if (p.beam > 0) {
      for (const b of this.eb.items) if (b.on && b.y < p.y && Math.abs(b.x - p.x) < T.beamHalf + 4) { b.on = false; this.ev('spark', b.x, b.y); }
      for (const e of this.en.items) if (e.on && e.y < p.y && Math.abs(e.x - p.x) < T.beamHalf + (e.type === 'cargo' ? e.hl : e.r)) this.hitEnemy(e, T.beamDps * dt);
      if (B && B.st !== 'enter') for (let k = 0; k < this.parts; k++) { const q = this.part(k); if (Math.abs(q.x - p.x) < T.beamHalf + 26) this.hitBoss(k, T.beamDps * dt, true); }
    }
    // cue: pressing now would absorb something (a bullet reaches the graze box within one transition)
    p.window = false;
    if (p.trans <= 0 && p.cd <= 0) for (const b of this.eb.items) if (b.on) {
      const dx = b.x - p.x, dy = b.y - p.y, v2 = b.vx * b.vx + b.vy * b.vy, t = v2 ? clamp(-(dx * b.vx + dy * b.vy) / v2, 0, T.trans) : 0;
      if (Math.hypot(dx + b.vx * t, dy + b.vy * t) < T.graze + b.r) { p.window = true; break; }
    }
    if (p.trans > 0 || p.inv > 0 || this.over) return;
    const r = p.layer === LOW ? 6 : 7;
    for (const b of this.eb.items) if (b.on && touches(b.layer, p.layer) && Math.hypot(b.x - p.x, b.y - p.y) < r + b.r - 1) { b.on = false; if (b.home) this.ev('pop', b.x, b.y); this.hurt(); return; }
    for (const e of this.en.items) if (e.on && touches(e.layer, p.layer) && this.near(e, p.x, p.y, r)) { if (e.type === 'interceptor') this.hitEnemy(e, 99); if (this.hurt() && e.type === 'rock') this.ev('crash', p.x, p.y); return; }
    if (p.layer === LOW && this.solidAt(p.x, p.y)) { if (this.hurt()) { this.ev('crash', p.x, p.y); p.x += p.x < W / 2 ? 16 : -16; } return; }
    if (this.surge && this.surge.t >= 0 && p.layer === LOW) { this.hurt(); return; }
    if (B?.laser && B.laser.t > 0.8 && p.layer === HIGH && p.y > B.y) for (const s of [-1, 1]) if (Math.abs(p.x - (B.x + s * B.laser.w)) < 11 + r) { this.hurt(); return; }
  }
  near(e, x, y, r) { // capsule along the hull
    if (e.type === 'dam') return Math.abs(y - e.y) < 15 + r && Math.abs(x - e.x) > GATE - r;
    const dx = x - e.x, dy = y - e.y, s = Math.sin(e.type === 'cargo' ? e.ang : 0), c = Math.cos(e.type === 'cargo' ? e.ang : 0);
    const u = clamp(-dx * s + dy * c, -e.hl, e.hl); return Math.hypot(dx + u * s, dy - u * c) < e.r + r;
  }

  // ---------- boss: 0 = left generator, 1 = right generator, 2 = core ----------
  startBoss() { this.boss = { st: 'enter', t: 0, x: W / 2, y: -140, core: T.coreHp, open: 0, gens: [T.genHp, T.genHp], cd: 0, a: 0, laser: null, flash: [0, 0, 0], n: 0, cycle: 0, lane: 200 }; }
  get huntIn() { return 'p1'; }
  get parts() { return 3; } // targets of the boss
  tracking() { return this.en.items.some(e => e.on && e.type === 'radar'); }
  exposed(k, layer) { const B = this.boss; return k < 2 ? B.st === 'p1' && layer === LOW && B.gens[k] > 0 : !!B.open && layer === HIGH; }
  get left() { return this.boss.core / T.coreHp; }
  bars() { const B = this.boss; return [B.gens[0] / T.genHp, B.core / T.coreHp, B.gens[1] / T.genHp]; }
  part(k) { const B = this.boss; return { x: B.x + (k === 2 ? 0 : k ? 108 : -108), y: B.y + (k === 2 ? 7 : 2) }; }
  partHit(k, x, y, layer) { if (this.boss.st === 'enter' || layer !== (k === 2 ? HIGH : LOW) || (k < 2 && this.boss.gens[k] <= 0)) return false; const q = this.part(k); return Math.hypot(q.x - x, q.y - y) < 38; }
  hitBoss(k, dmg, beam) {
    const B = this.boss; if (B.st === 'dying') return;
    if (k === 2) {
      if (!B.open) { if (!beam) return; dmg *= 0.3; } // only the thermal cannon leaks through the sealed core
      B.core -= dmg; B.flash[2] = 0.06;
      if (B.core <= 0) { B.core = 0; B.st = 'dying'; B.t = 0; B.laser = null; this.surge = null; this.eb.clear(); this.add(SCORE.core); this.ev('bossDying', B.x, B.y); }
      return;
    }
    if (B.gens[k] <= 0 || B.st !== 'p1') return;
    B.gens[k] -= dmg; B.flash[k] = 0.06;
    if (B.gens[k] <= 0) { B.gens[k] = 0; const q = this.part(k); this.ev('points', q.x, q.y, this.add(SCORE.gen)); this.ev('gen', q.x, q.y, k); if (B.gens[1 - k] <= 0) this.phase('p2'); }
  }
  phase(st) { const B = this.boss; B.st = st; B.t = 0; B.cd = 0.8; B.n = 0; B.laser = null; if (st === 'p2') { this.surge = { t: -1 }; this.ev('alarm'); } this.ev('phase', 0, 0, st); }
  ringShot(n, v, gap) { const q = this.part(2), a = this.aim(q) + (this.rnd() - 0.5) * 0.7; for (let i = 0; i < n; i++) if (i >= gap) this.shoot(q.x, q.y, a + (i - (gap - 1) / 2) * TAU / n, v, HIGH); this.ev('eshot', q.x, q.y, HIGH); }
  stepSurge(dt) { const s = this.surge; if (!s) return; if (s.t < 0 && s.t + dt >= 0) this.ev('surge'); s.t += dt; if (s.t >= 4) this.surge = null; }
  barrage(dt, y) { // dense fire on High with one open lane that drifts to the middle
    const B = this.boss; B.cd -= dt; B.lane = 200 + (B.lane - 200) * (1 - 0.12 * dt); if (B.cd > 0) return false;
    B.cd = 0.42; for (let x = 14; x < W; x += 31) if (Math.abs(x - B.lane) > 48) this.shoot(x, y, Math.PI / 2, 165, HIGH); this.ev('eshot', B.x, B.y, HIGH); return true;
  }
  stepBoss(dt) {
    const B = this.boss, p = this.p; B.t += dt; for (let k = 0; k < 3; k++) B.flash[k] = Math.max(0, B.flash[k] - dt);
    const wantOpen = B.st === 'enrage' || B.st === 'dying' || (B.st === 'p2' && B.t > 1); B.open = wantOpen ? 1 : 0;
    this.stepSurge(dt);
    if (B.st === 'enter') { B.y += (178 - B.y) * Math.min(1, dt * 1.5); if (B.t > 3) { B.y = 178; this.phase('p1'); } return; }
    if (B.st === 'dying') { B.cd -= dt; if (B.cd <= 0 || B.cd > 0.2) { B.cd = 0.14; this.ev('boom', B.x + (this.rnd() - 0.5) * 300, B.y + (this.rnd() - 0.5) * 120); } if (B.t > 2.6) { this.ev('bossDead', B.x, B.y); this.finish(true); } return; }
    if (B.st === 'p1') {
      B.x = 200 + Math.sin(B.t * 0.5) * 14; const spiral = B.t % 9 < 5; B.cd -= dt;
      if (B.cd <= 0) {
        if (spiral) { B.cd = 0.24; B.a += 0.2; for (let k = 0; k < 2; k++) if (B.gens[k] > 0) { const q = this.part(k); for (let i = 0; i < 3; i++) this.shoot(q.x, q.y, (k ? -B.a : B.a) + i * TAU / 3, 88, LOW); } }
        else { B.cd = 1.05; B.n++; let k = B.n % 2; if (B.gens[k] <= 0) k = 1 - k; const q = this.part(k); this.shoot(q.x, q.y + 20, Math.PI / 2 + (k ? -0.7 : 0.7), 105, LOW, 1); this.ev('missile', q.x, q.y); }
      }
      return;
    }
    B.x += (200 - B.x) * Math.min(1, dt * 2);
    if (B.core < T.coreHp * 0.3 && B.st !== 'enrage') { this.surge = null; this.phase('enrage'); return; }
    if (B.st === 'p2') {
      const c = (B.t - 1) % 6; // 3 s of rings, 3 s of closing lasers
      if (B.t > 1 && c < 3) { B.laser = null; B.cd -= dt; if (B.cd <= 0) { B.cd = 1.1; this.ringShot(16, 112, 3); } }
      else if (B.t > 1) { if (!B.laser) { B.laser = { t: 0, w: 150 }; this.ev('laserCharge'); } const L = B.laser; if (L.t < 0.8 && L.t + dt >= 0.8) this.ev('laser'); L.t += dt; if (L.t > 0.8) L.w = 150 - 98 * clamp((L.t - 0.8) / 1.6, 0, 1); }
      if (B.t >= 11) { B.gens = [T.genHp * 0.6, T.genHp * 0.6]; this.phase('p1'); this.ev('rearm'); }
      return;
    }
    // enrage: 5 s surge on Low, then 5 s of dense fire on High with an open lane
    const c = B.t % 10;
    if (c < 5) { if (B.n !== 1) { B.n = 1; this.surge = { t: -1 }; this.ev('alarm'); B.cd = 1.4; } B.cd -= dt; if (B.cd <= 0) { B.cd = 1.5; this.ringShot(14, 105, 3); } }
    else { if (B.n !== 2) { B.n = 2; this.surge = null; B.cd = 0.9; B.lane = clamp(p.x, 90, 310); this.ev('charge', B.x, B.y, HIGH); }
      if (this.barrage(dt, B.y + 30) && (++B.cycle) % 4 === 0) this.shoot(B.x, B.y + 40, this.aim(B), 110, LOW); }
  }
}
