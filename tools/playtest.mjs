// Collaudo: un bot gioca partite intere (senza disegno) e ne riporta l'esito.
// Uso: npm run build, poi npm run playtest -- [partite per livello] [livello 0..4|tutti] [riflessi in s, default 0.1]   (richiede Playwright con Chromium)
import { writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";

// require e non import: trova anche un Playwright installato globalmente
const { chromium } = createRequire(import.meta.url)("playwright");

const root = new URL("../dist/", import.meta.url).pathname;
const runs = Number(process.argv[2] ?? 6);
const levels = ["tutti", undefined].includes(process.argv[3]) ? [0, 1, 2, 3, 4] : [Number(process.argv[3])];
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
    const where = {};
    const why = {};
    let cooling = false;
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
      // Livelli IV e V: le regole dicono da sole se un punto e' letale, adesso o fra `t` secondi
      if (g.danger) {
        for (const [dx, dy] of [[0, 0], [-12, 0], [12, 0], [0, -12], [0, 12]]) if (g.danger(x + dx, y + dy, layer, t)) d += dx || dy ? 60 : 240;
        for (const e of g.en.items) if (e.on && e.type === "drill" && e.st === 1 && layer === 0 && Math.hypot(e.x - x, e.y - y) < 70) d += 120;
      }
      if (g.overLava && layer === 0 && g.overLava(x, y)) d += g.heat * 0.6;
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
    /** Che cosa ha colpito: si guarda chi c'era addosso un passo prima. */
    const cause = () => {
      const p = g.p;
      const near = (o, r) => Math.hypot(o.x - p.x, o.y - p.y) < r;
      const e = g.en.items.find((q) => q.on && (q.layer === p.layer || q.layer === 2) && !["dam", "fence"].includes(q.type) && near(q, q.r + q.hl + 12));
      if (g.danger?.(p.x, p.y, p.layer)) {
        if (g.bolts?.some((b) => b.t >= 0 && Math.abs(b.x - p.x) < 20)) return "fulmine";
        if (g.memory?.t >= 0) return "ricordo " + g.memory.kind;
        if (g.pour?.t >= 0 && p.layer === 0) return "colata";
        const b = g.blasts?.find((q) => q.t >= 0 && q.layer === p.layer && near(q, 45));
        if (b) return b.kind;
        if (g.pulses?.some((q) => q.layer === p.layer && Math.abs(Math.hypot(q.x - p.x, q.y - p.y) - q.r) < 14)) return "anello";
        const h = g.en.items.find((q) => q.on && ["tank", "stack", "bridge"].includes(q.type) && (q.type !== "bridge" ? near(q, 230) : Math.abs(q.y - p.y) < 30));
        return h ? h.type : "raggi";
      }
      if (g.heat >= 55 && g.heat <= 56) return "calore";
      if (e) return "urto " + e.type;
      return p.layer === 0 && g.solidAt(p.x, p.y) ? "parete" : "proiettile";
    };
    const score = (layer, x, y) => danger(layer, x, y, 0.12) + danger(layer, x, y, 0.3) + 0.7 * danger(layer, x, y, 0.55);
    // tempi di reazione irregolari ma ripetibili: ogni seme e' una partita diversa
    let r = seed;
    const rnd = () => (r = (r * 1664525 + 1013904223) >>> 0) / 4294967296;
    let think = rnd();
    let goal = g.p;
    while (!g.over && g.time < 420) {
      if ((think -= 1 / 60) <= 0) {
        think = reflex * (0.6 + 0.8 * rnd());
        const p = g.p;
        let tx = 200;
        let want = p.layer;
        const foe = g.en.items.filter((e) => e.on && !["rock", "dam"].includes(e.type) && e.layer >= 0 && e.y > 20 && e.y < p.y - 60).sort((a, b) => b.y - a.y)[0];
        if (foe) [tx, want] = [foe.x, foe.layer === 1 ? 1 : 0];
        if (g.boss) for (const l of [0, 1]) for (let i = 0; i < g.parts; i++) if (g.exposed(i, l) && (g.parts === 3 || l === p.layer || tx === 200)) [tx, want] = [g.part(i).x, l];
        // l'aereo scotta: su a raffreddarsi, e si torna giu' solo quando e' freddo
        if (g.heat !== undefined) {
          cooling = g.heat > (cooling ? 25 : 70);
          if (cooling) want = 1;
        }
        const pack = g.pk.items.find((k) => k.on && k.y > 200);
        if (pack) tx = pack.x;
        let best = null;
        for (const layer of p.trans > 0 ? [p.layer] : [0, 1])
          for (const ax of [-1, -0.5, 0, 0.5, 1])
            for (const ay of [-0.8, 0, 0.8]) {
              const x = Math.max(24, Math.min(376, p.x + ax * 42));
              const y = Math.max(g.top, Math.min(g.H - 90, p.y + ay * 42));
              // una corrente d'aria sposta di quota anche chi non vuole
              const w = g.winds?.find((q) => q.cool <= 0.2 && q.to !== layer && Math.hypot(q.x - x, q.y - y) < 40);
              const c = (w ? score(w.to, x, y) : 0) + score(layer, x, y) + Math.abs(x - tx) * 0.12 + Math.abs(y - g.H * 0.74) * 0.1 + (layer !== p.layer ? 14 : 0) + (layer !== want ? (cooling ? 90 : 16) : 0);
              if (!best || c < best.c) best = { c, layer, x, y };
            }
        goal = best;
        if (best.layer !== p.layer) g.in.shift = true;
        if (p.charge >= 100 && (g.boss ? g.boss.st !== "enter" : foe)) g.in.cannon = true;
      }
      // va al punto scelto e si ferma li': riflessi lenti non devono voler dire sbandare
      g.in.ax = Math.max(-1, Math.min(1, (goal.x - g.p.x) / 6));
      g.in.ay = Math.max(-1, Math.min(1, (goal.y - g.p.y) / 6));
      g.in.fire = true;
      if (cheat) g.p.shield = 100;
      g.step(1 / 60);
      if (g.boss) states.add(g.boss.st);
      for (const e of g.events) {
        if (e.type === "hurt" || e.type === "dead") {
          hits++;
          const at = g.boss ? "boss " + g.boss.st : g.scene.name;
          where[at] = (where[at] ?? 0) + 1;
          const by = cause();
          why[by] = (why[by] ?? 0) + 1;
          log.push(`${g.time.toFixed(0)}s q${g.p.layer} ${g.boss?.st ?? ""}`);
        }
      }
      g.events.length = 0;
      if (![g.p.x, g.p.y, g.score].every(Number.isFinite)) throw new Error("stato non valido a " + g.time);
    }
    return { seed, win: !!g.over?.win, medal: g.over?.medal ?? "", time: Math.round(g.time), score: g.score, slips: g.slips, bossHit: g.bossHit, kills: g.kills, beams: g.beams, hits, where, why, states: [...states].join(">"), log };
  });
}

if (process.env.STRATA_JSON) process.on("exit", () => writeFileSync(process.env.STRATA_JSON, JSON.stringify(raw)));
const raw = [];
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
      console.log(`Livello ${lv + 1} ${cheat ? "scudo infinito" : "normale       "} vittorie ${out.filter((r) => r.win).length}/${runs}  durata ${avg("time")}s  punti ${avg("score")}  slip ${avg("slips")}  colpi ${avg("hits")}  medaglie ${["Asso", "Oro", "Argento", "Bronzo", ""].map((m) => `${m || "sconfitta"} ${out.filter((r) => r.medal === m).length}`).join(", ")}`);
      raw.push(...out.map(({ log, ...r }) => ({ lv, cheat, reflex, ...r })));
      if (cheat) {
        const share = (key) => {
          const sum = {};
          for (const r of out) for (const [k, n] of Object.entries(r[key])) sum[k] = (sum[k] ?? 0) + n / out.length;
          return Object.entries(sum).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n.toFixed(2)}`).join(", ");
        };
        const sorted = out.map((r) => r.score).sort((a, b) => a - b);
        console.log("  punti (10%, 40%, 60%, 80%, 95%):", [0.1, 0.4, 0.6, 0.8, 0.95].map((q) => sorted[Math.floor(q * (sorted.length - 1))]).join(", "), ` boss senza colpi: ${out.filter((r) => !r.bossHit).length}/${runs}`);
        console.log("  dove:", share("where"), "\n  causa:", share("why"));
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
