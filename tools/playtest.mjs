// Collaudo: un bot gioca partite intere (senza disegno) e ne riporta l'esito.
// Uso: npm test -- [partite per livello] [livello 0..2|tutti] [riflessi in s, default 0.1]   (richiede Playwright con Chromium)
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";

// require e non import: trova anche un Playwright installato globalmente
const { chromium } = createRequire(import.meta.url)("playwright");

const root = new URL("..", import.meta.url).pathname;
const runs = Number(process.argv[2] ?? 6);
const levels = ["tutti", undefined].includes(process.argv[3]) ? [0, 1, 2] : [Number(process.argv[3])];
const reflex = Number(process.argv[4] ?? 0.1);
const mime = { html: "text/html", js: "text/javascript" };
const server = createServer(async (q, res) => {
  const path = (q.url ?? "/").split("?")[0];
  const file = path === "/" ? "index.html" : path.slice(1);
  try {
    res.writeHead(200, { "content-type": mime[file.split(".").pop()] ?? "application/octet-stream" }).end(await readFile(root + file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ok) => server.listen(0, ok));

/** Gira nella pagina. Il bot decide una volta ogni `reflex` secondi: piu' e' alto, meno e' bravo. */
function play({ seeds, cheat, reflex }) {
  const proto = window.strata;
  return seeds.map((seed) => {
    const g = new proto.constructor({ level: proto.level, masks: proto.masks, H: 780, seed });
    const log = [];
    const states = new Set();
    let hits = 0;
    const danger = (layer, x, y, t) => {
      let d = 0;
      for (const b of g.eb.items) {
        if (!b.on || b.layer !== layer) continue;
        const q = Math.hypot(b.x + b.vx * t - x, b.y + b.vy * t - y);
        if (q < 34) d += (34 - q) * 3;
      }
      for (const e of g.en.items) {
        if (!e.on || (e.layer !== layer && e.layer !== 2)) continue;
        if (e.type === "dam") {
          if (Math.abs(e.y + g.v * t - y) < 34 && Math.abs(x - e.x) > 36) d += 160;
        } else if (e.type === "fence") {
          const cycle = (e.hold + t) % 3;
          if (Math.abs(e.y + g.v * t - y) < 30 && Math.abs(x - e.x) < e.tx + 24 && (cycle < 1.5 || Math.abs(x - e.x) > e.tx - 26)) d += 160;
        } else {
          const q = Math.hypot(e.x - x, e.y + (g.v ?? 60) * t * 0.6 - y) - e.r;
          if (q < 40) d += (40 - q) * 3;
        }
      }
      if (layer === 0) {
        for (const dx of [-14, 0, 14]) if (g.solidAt(x + dx, y - g.v * t)) d += 90;
        if (g.surge && g.surge.t + t > -0.15) d += 300;
        for (const v of g.vents ?? []) if (v.t + t > -0.1 && Math.hypot(v.x - x, v.y - y) < 58) d += 140;
      } else {
        if (g.aurora && g.aurora.t + t > -0.15) d += 300;
        const l = g.boss?.laser;
        if (l && l.t + t > 0.6) for (const s of [-1, 1]) if (Math.abs(x - g.boss.x - s * l.w) < 30) d += 120;
      }
      return d;
    };
    const score = (layer, x, y) => danger(layer, x, y, 0.12) + danger(layer, x, y, 0.3) + 0.7 * danger(layer, x, y, 0.55);
    // tempi di reazione irregolari ma ripetibili: ogni seme e' una partita diversa
    let r = seed;
    const rnd = () => (r = (r * 1664525 + 1013904223) >>> 0) / 4294967296;
    let think = rnd();
    while (!g.over && g.time < 420) {
      if ((think -= 1 / 60) <= 0) {
        think = reflex * (0.6 + 0.8 * rnd());
        const p = g.p;
        let tx = 200;
        let want = p.layer;
        const foe = g.en.items.filter((e) => e.on && !["rock", "dam"].includes(e.type) && e.layer >= 0 && e.y > 20 && e.y < p.y - 60).sort((a, b) => b.y - a.y)[0];
        if (foe) [tx, want] = [foe.x, foe.layer === 1 ? 1 : 0];
        if (g.boss) for (const l of [0, 1]) for (let i = 0; i < 3; i++) if (g.exposed(i, l)) [tx, want] = [g.part(i).x, l];
        const pack = g.pk.items.find((k) => k.on && k.y > 200);
        if (pack) tx = pack.x;
        let best = null;
        for (const layer of p.trans > 0 ? [p.layer] : [0, 1])
          for (const ax of [-1, -0.5, 0, 0.5, 1])
            for (const ay of [-0.8, 0, 0.8]) {
              const x = Math.max(24, Math.min(376, p.x + ax * 42));
              const y = Math.max(g.top, Math.min(g.H - 90, p.y + ay * 42));
              const c = score(layer, x, y) + Math.abs(x - tx) * 0.12 + Math.abs(y - g.H * 0.74) * 0.1 + (layer !== p.layer ? 14 : 0) + (layer !== want ? 16 : 0);
              if (!best || c < best.c) best = { c, layer, ax, ay };
            }
        g.in.ax = best.ax;
        g.in.ay = best.ay;
        if (best.layer !== p.layer) g.in.shift = true;
        if (p.charge >= 100 && (g.boss ? g.boss.st !== "enter" : foe)) g.in.cannon = true;
      }
      g.in.fire = true;
      if (cheat) g.p.shield = 100;
      g.step(1 / 60);
      if (g.boss) states.add(g.boss.st);
      for (const e of g.events) {
        if (e.type === "hurt" || e.type === "dead") {
          hits++;
          log.push(`${g.time.toFixed(0)}s q${g.p.layer} ${g.boss?.st ?? ""}`);
        }
      }
      g.events.length = 0;
      if (![g.p.x, g.p.y, g.score].every(Number.isFinite)) throw new Error("stato non valido a " + g.time);
    }
    return { seed, win: !!g.over?.win, medal: g.over?.medal ?? "", time: Math.round(g.time), score: g.score, slips: g.slips, kills: g.kills, beams: g.beams, hits, states: [...states].join(">"), log };
  });
}

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
let failed = false;
await Promise.all(
  levels.map(async (lv) => {
    const page = await browser.newPage({ viewport: { width: 200, height: 390 } });
    page.on("pageerror", (e) => {
      failed = true;
      console.error("errore di pagina:", e.message);
    });
    await page.addInitScript((l) => localStorage.setItem("strata.level", String(l)), lv);
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.waitForFunction(() => window.strata && !document.querySelector("#go").disabled, null, { timeout: 30000 });
    // ferma il ciclo di disegno: serve solo la simulazione
    await page.evaluate(() => (window.requestAnimationFrame = () => 0));
    const seeds = Array.from({ length: runs }, (_, i) => 1000 + i * 77);
    for (const cheat of [false, true]) {
      const out = await page.evaluate(play, { seeds, cheat, reflex });
      const avg = (k) => Math.round(out.reduce((s, r) => s + r[k], 0) / out.length);
      console.log(`Livello ${lv + 1} ${cheat ? "scudo infinito" : "normale       "} vittorie ${out.filter((r) => r.win).length}/${runs}  durata ${avg("time")}s  punti ${avg("score")}  slip ${avg("slips")}  colpi ${avg("hits")}  medaglie ${out.map((r) => r.medal || "-").join(",")}`);
      if (cheat) {
        if (out.some((r) => !r.win)) {
          failed = true;
          console.error(`Livello ${lv + 1}: partita non completabile`, out.find((r) => !r.win));
        }
        console.log("  fasi:", out[0].states, "\n  colpi:", out.slice(0, 2).map((r) => r.log.join(" | ")).join("\n         "));
      }
    }
    await page.close();
  }),
);
await browser.close();
server.close();
process.exit(failed ? 1 : 0);
