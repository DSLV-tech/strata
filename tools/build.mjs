// Compila src/polar in polar.js e aggiorna l'hash di cache in index.html.
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { build } from "esbuild";

const root = new URL("..", import.meta.url).pathname;
const out = await build({
  entryPoints: [root + "src/polar/index.ts"],
  bundle: true,
  minify: true,
  format: "iife",
  target: "es2022",
  charset: "utf8",
  loader: { ".webp": "dataurl" },
  write: false,
});
const code = out.outputFiles[0].contents;
await writeFile(root + "polar.js", code);

const hash = createHash("sha256").update(code).digest("hex").slice(0, 8);
const html = await readFile(root + "index.html", "utf8");
const next = html.replace(/polar\.js\?v=[0-9a-z]+/, "polar.js?v=" + hash);
if (!next.includes("polar.js?v=" + hash)) throw new Error("index.html non carica polar.js");
if (next !== html) await writeFile(root + "index.html", next);
console.log(`polar.js ${(code.length / 1024).toFixed(0)} KB, v=${hash}`);
