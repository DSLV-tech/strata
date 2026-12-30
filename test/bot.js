// A mediocre but honest pilot: sees only what a player sees, reacts with a delay.
import { LOW, HIGH, T } from '../src/sim.js';
export function pilot(G, react = 0.12, seed = 1) {
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let cool = 0, tx = 200, hot = false;
  return dt => {
    const p = G.p, B = G.boss; cool -= dt; if (cool > 0) return; cool = react * (0.6 + rnd() * 0.8);
    let want = LOW, aimed = null; const hs = G.en.items.filter(e => e.on && e.type !== 'rock' && e.type !== 'dam' && e.layer >= 0 && e.y < p.y - 40);
    const guard = hs.map(e => G.guard?.(e)).find(Boolean); if (guard) hs.splice(0, hs.length, guard);
    if (G.surge) want = HIGH; else if (B && G.level.boss !== 'arconte') { for (const l of [LOW, HIGH]) for (let k = 0; k < G.parts; k++) if (G.exposed(k, l)) { want = l; aimed = G.part(k); } } else if (B) want = B.open ? (B.st === 'enrage' && B.t % 10 > 5 ? LOW : HIGH) : LOW; else if (hs.length) want = hs.sort((a, b) => b.y - a.y)[0].layer;
    const bad = (x, y, l, t) => !!G.danger?.(x, y, l, t);
    if (G.heat !== undefined) { if (G.heat > 74) hot = true; else if (G.heat < 28) hot = false; if (hot) want = HIGH; }
    if (bad(p.x, p.y, want, 0.45) && !bad(p.x, p.y, 1 - want, 0.45)) want = 1 - want;
    const dam = G.en.items.find(e => e.on && e.type === 'dam' && e.y > p.y - 95 && e.y < p.y + 40); if (dam && Math.abs(p.x - dam.x) > 34) want = HIGH;
    const threat = G.eb.items.some(b => b.on && b.layer === p.layer && Math.hypot(b.x + b.vx * .1 - p.x, b.y + b.vy * .1 - p.y) < 30);
    const burn = bad(p.x, p.y, p.layer, 0.25) && !bad(p.x, p.y, 1 - p.layer, 0.25);
    const o = 1 - p.layer, blind = bad(p.x, p.y, o, 0.3) || o === LOW && G.solidAt(p.x, p.y);
    if (p.trans <= 0 && p.cd <= 0 && (burn || (threat && !blind && !(G.surge && p.layer === HIGH)) || (p.layer !== want && !blind && !(want === LOW && G.surge)))) G.in.shift = true;
    const tg = hs.find(e => e.layer === want); tx = aimed ? aimed.x : B ? (want === LOW ? (B.gens[0] > 0 ? B.x - 108 : B.x + 108) : B.x) : tg ? tg.x : 200;
    const wob = (rnd() - .5) * 26; let bestS = 1e9, bx = 0, by = 0; const ty = G.H * 0.78;
    for (const ax of [-1, 0, 1]) for (const ay of [-1, 0, 1]) { let s = 0; for (const t of [.12, .3, .5]) { const x = p.x + ax * 260 * t, y = p.y + ay * 260 * t; if (x < 22 || x > 378) s += 40; s += Math.abs(x - tx - wob) * .16 + Math.abs(y - ty) * .05;
      for (const b of G.eb.items) if (b.on && b.layer === want) { const d = Math.hypot(b.x + b.vx * t - x, b.y + b.vy * t - y); if (d < 34) s += (34 - d) * 3; }
      for (const e of G.en.items) if (e.on && e.type !== 'dam' && e.layer === want) { const d = Math.hypot(e.x - x, e.y + (e.type === 'interceptor' ? 380 : e.type === 'rock' || e.type === 'turret' || e.type === 'battery' ? 62 : 0) * t - y); if (d < 62) s += (62 - d) * 3; } if (bad(x, y, want, t + 0.2)) s += 60; if (want === LOW && G.solidAt(x, y - 20)) s += 80; if (B?.laser && want === HIGH) for (const k of [-1, 1]) if (Math.abs(x - B.x - k * B.laser.w) < 30) s += 60; }
      if (s < bestS) { bestS = s; bx = ax; by = ay; } }
    G.in.ax = bx; G.in.ay = by; if (p.charge >= 100 && (B ? B.open || p.y : hs.length) && Math.abs(p.x - tx) < 40) G.in.cannon = true;
  };
}
export function run(G, bot, max = 330) { let t = 0; const seen = {}; while (!G.over && t < max) { bot?.(1 / 120); G.step(1 / 120); t += 1 / 120; for (const e of G.events) seen[e.type] = (seen[e.type] || 0) + 1; G.events.length = 0; } return { t, seen }; }
