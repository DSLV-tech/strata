// Level II boss: the Guardian of the Dam. Same record as the Arconte (gens = turbines, core = radar, then reactor),
// opposite order: High first, then Low, and the world stands still in front of the dam.
import { Game, LOW, HIGH, W } from './sim.js';
export const GD = { radar: 300, turbine: 100, core: 320, y: 150, open: 4 };
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export class GuardianGame extends Game {
  get huntIn() { return 'p3'; }
  startBoss() { this.boss = { st: 'enter', t: 0, x: W / 2, y: -130, radar: GD.radar, core: GD.core, gens: [GD.turbine, GD.turbine], open: -1, side: HIGH, cd: 0, cd2: 0, cd3: 0, cd4: 0, a: 0, flash: [0, 0, 0], n: 0, lane: 200 }; }
  // 0 and 1 = turbines on the dam face, 2 = radar mast, later the reactor under it
  part(k) { const B = this.boss; return { x: B.x + (k === 2 ? 0 : k ? 84 : -84), y: B.y + (k === 2 ? 0 : 92) }; }
  exposed(k, layer) {
    const B = this.boss; if (k < 2) return B.st === 'p3' && layer === LOW && B.open === k && B.gens[k] > 0;
    return B.st === 'p1' ? layer === HIGH : B.st === 'final' && layer === B.side;
  }
  partHit(k, x, y, layer) {
    const B = this.boss, q = this.part(k); if (B.st === 'enter' || Math.hypot(q.x - x, q.y - y) > (k === 2 ? 40 : 37)) return false;
    return k < 2 ? layer === LOW && B.gens[k] > 0 : this.exposed(2, layer); // closed shutters stop the bolts
  }
  tracking() { return this.boss?.st === 'p1' || super.tracking(); }
  bars() { const B = this.boss; return [B.gens[0] / GD.turbine, B.st === 'enter' || B.st === 'p1' ? B.radar / GD.radar : B.core / GD.core, B.gens[1] / GD.turbine]; }
  get left() { const B = this.boss; return (B.radar + B.gens[0] + B.gens[1] + B.core) / (GD.radar + 2 * GD.turbine + GD.core); }

  hitBoss(k, dmg, beam) {
    const B = this.boss; if (B.st === 'dying') return;
    if (k < 2) {
      if (B.st !== 'p3' || B.gens[k] <= 0) return;
      if (B.open !== k) { if (!beam) return; dmg *= 0.3; } // only the thermal cannon leaks through the shutters
      B.gens[k] -= dmg; B.flash[k] = 0.06;
      if (B.gens[k] <= 0) { B.gens[k] = 0; const q = this.part(k); this.ev('points', q.x, q.y, this.add(5000)); this.ev('gen', q.x, q.y, k); B.t = 0; B.open = -1; if (B.gens[1 - k] <= 0) this.phase('final'); }
      return;
    }
    if (B.st === 'p1') {
      B.radar -= dmg; B.flash[2] = 0.06;
      if (B.radar <= 0) { B.radar = 0; this.ev('points', B.x, B.y, this.add(5000)); this.ev('gen', B.x, B.y, 2); this.phase('p2'); }
    } else if (B.st === 'final') {
      B.core -= dmg; B.flash[2] = 0.06;
      if (B.core <= 0) { B.core = 0; B.st = 'dying'; B.t = 0; this.surge = null; this.eb.clear(); this.add(25000); this.ev('bossDying', B.x, B.y); }
    }
  }
  phase(st) { const B = this.boss; B.st = st; B.t = 0; B.cd = 0.9; B.cd2 = 1.6; B.cd3 = 2.2; B.n = 0; if (st === 'p2') this.flood(); this.ev('phase', 0, 0, st); }
  flood() { this.surge = { t: -1 }; this.ev('alarm'); }
  fan(x, y, n, spread, v, layer) { const a = Math.atan2(this.p.y - y, this.p.x - x); for (let i = 0; i < n; i++) this.shoot(x, y, a + (i - (n - 1) / 2) * spread, v, layer); this.ev('eshot', x, y, layer); }
  missiles(n) { const B = this.boss; for (let i = 0; i < n; i++) { const s = n === 1 ? (B.n++ % 2 ? 1 : -1) : i ? 1 : -1; this.shoot(B.x + s * 131, B.y + 20, Math.PI / 2 + s * 0.35, 138, B.st === 'p1' ? HIGH : LOW, 2); } this.ev('missile', B.x, B.y); }

  stepBoss(dt) {
    const B = this.boss; B.t += dt; for (let k = 0; k < 3; k++) B.flash[k] = Math.max(0, B.flash[k] - dt);
    this.stepSurge(dt); this.top = Math.max(96, B.y + 136);
    if (B.st === 'enter') { // the dam scrolls in with the canyon, then everything stops
      this.halt = clamp(1 - (GD.y - B.y) / 70, 0, 0.86); B.y += this.v * dt; if (B.y >= GD.y) { B.y = GD.y; this.halt = 1; this.phase('p1'); } return;
    }
    if (B.st === 'dying') { B.cd -= dt; if (B.cd <= 0 || B.cd > 0.2) { B.cd = 0.14; this.ev('boom', B.x + (this.rnd() - 0.5) * 300, B.y + (this.rnd() - 0.5) * 120); } if (B.t > 2.6) { this.ev('bossDead', B.x, B.y); this.finish(true); } return; }
    B.cd -= dt; B.cd2 -= dt; B.cd3 -= dt;
    if (B.st === 'p1') { // radar up: magenta fans from the guns, missiles that follow through altitude, a little fire on Low
      if (B.cd <= 0) { B.cd = 1.15; const s = B.n++ % 2 ? 1 : -1; this.fan(B.x + s * 70, B.y + 72, 5, 0.2, 150, HIGH); }
      if (B.cd2 <= 0) { B.cd2 = 4.2; this.missiles(2); }
      if (B.cd3 <= 0) { B.cd3 = 2; this.fan(B.x, B.y + 80, 3, 0.26, 145, LOW); }
    } else if (B.st === 'p2') { // four seconds of water on Low
      if (B.cd <= 0) { B.cd = 1.3; this.ringShot(16, 122, 3); }
      if (B.t > 1 && !this.surge) this.phase('p3');
    } else if (B.st === 'p3') { // the turbines open in turn
      const [a, b] = B.gens, slot = B.t % (GD.open * 2), both = a > 0 && b > 0;
      const o = both ? (slot % GD.open > 0.7 ? Math.floor(slot / GD.open) : -1) : B.t % 4.4 > 1 ? (a > 0 ? 0 : 1) : -1;
      if (o !== B.open) { B.open = o; if (o >= 0) { const q = this.part(o); this.ev('charge', q.x, q.y, LOW); B.cd = 0.45; B.cd4 = 1.8; } }
      B.cd4 -= dt; // the spiral stops before the shutters close: that is the moment to strike
      if (o >= 0 && B.cd4 > 0 && B.cd <= 0) { B.cd = 0.3; B.a += 0.21; const q = this.part(o); for (let i = 0; i < 3; i++) this.shoot(q.x, q.y + 6, (o ? -B.a : B.a) + i * TAU / 3, 102, LOW); }
      if (B.cd2 <= 0) { B.cd2 = 2.1; this.fan(B.x, B.y + 72, 3, 0.22, 150, HIGH); }
      if (B.cd3 <= 0) { B.cd3 = 4.6; this.missiles(1); }
    } else { // final: flood on Low, then a sandstorm of fire on High. The reactor is exposed on the free altitude
      const c = B.t % 10;
      if (c < 5) { if (B.side !== HIGH || !B.n) { B.n = 1; B.side = HIGH; this.flood(); B.cd = 1.4; } if (B.cd <= 0) { B.cd = 1.4; this.ringShot(16, 124, 3); } }
      else {
        if (B.side !== LOW) { B.side = LOW; this.surge = null; B.cd = 1; B.cd2 = 1.4; B.lane = clamp(this.p.x, 90, 310); this.ev('gale'); }
        this.barrage(dt, B.y + 40); if (B.cd2 <= 0) { B.cd2 = 1.3; this.fan(B.x, B.y + 76, 3, 0.28, 150, LOW); }
      }
    }
  }
}
export const createGame = o => new (o.level.engine || (o.level.boss === 'guardian' ? GuardianGame : Game))(o);
