// Rigenera assets/title/1..5.webp: i boss dei cinque livelli, fotografati nel motore vero.
// Uso: npm run build, poi node tools/title-art.mjs   (richiede Playwright con Chromium)
// Con dei numeri rifa' solo quei livelli: node tools/title-art.mjs 2
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright");
const root = new URL("../dist/", import.meta.url).pathname;
const server = createServer(async (q, res) => {
  const path = (q.url ?? "/").split("?")[0];
  const file = path === "/" ? "index.html" : path.slice(1);
  try {
    res.writeHead(200, { "content-type": file.endsWith(".js") ? "text/javascript" : file.endsWith(".html") ? "text/html" : "application/octet-stream" }).end(await readFile(root + file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ok) => server.listen(0, ok));
// in software il fondale di lava non finisce in tempo: sul Mac si usa la scheda grafica
const angle = process.platform === "darwin" ? ["--use-angle=metal"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
const browser = await chromium.launch({ args: ["--use-gl=angle", ...angle] });
// centro verticale del boss, in unita' di gioco
const centers = [165, 150, 155, 150, 152];
const only = process.argv.slice(2).map(Number);
await Promise.all(
  centers.map(async (cy, lv) => {
    if (only.length && !only.includes(lv + 1)) return;
    const page = await browser.newPage({ viewport: { width: 400, height: 800 }, deviceScaleFactor: 2 });
    await page.addInitScript((l) => {
      localStorage.setItem("strata.level", String(l));
      localStorage.setItem("strata.trained", "true");
    }, lv);
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.waitForFunction(() => window.strata && !document.querySelector("#go").disabled, null, { timeout: 60000 });
    await page.addStyleTag({ content: "#hud,#menu,#edge,#count{display:none!important}" });
    await page.evaluate(() => {
      document.querySelector("#go").click();
      const g = window.strata;
      const step = g.step.bind(g);
      g.step = () => {};
      for (let n = 0; !(g.boss && g.boss.st !== "enter") && n < 24000; n++) {
        g.p.shield = 100;
        g.in.fire = n % 4 < 3;
        g.p.x = 200 + 120 * Math.sin(n / 90);
        step(1 / 60);
        g.events.length = 0;
      }
      // via nemici, proiettili, capsule e aereo: resta solo il boss
      for (const k of Object.keys(g)) if (Array.isArray(g[k]?.items)) for (const o of g[k].items) o.on = false;
      g.p.dead = true;
      window.strataR.reset();
    });
    await page.waitForTimeout(1200);
    const png = await page.screenshot({ clip: { x: 0, y: Math.max(0, cy - 135), width: 400, height: 270 } });
    const url = await page.evaluate(async (b64) => {
      const img = new Image();
      img.src = "data:image/png;base64," + b64;
      await img.decode();
      const c = document.createElement("canvas");
      [c.width, c.height] = [img.width, img.height];
      c.getContext("2d").drawImage(img, 0, 0);
      return c.toDataURL("image/webp", 0.8);
    }, png.toString("base64"));
    const out = Buffer.from(url.split(",")[1], "base64");
    await writeFile(`${root}../assets/title/${lv + 1}.webp`, out);
    console.log(`assets/title/${lv + 1}.webp ${(out.length / 1024).toFixed(0)} KB`);
  }),
);
await browser.close();
server.close();
