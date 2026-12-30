// Bundles code, art and styles into one page, dist/index.html, plus one file for each later level (canyon.js, polar.js, forge.js, sky.js)
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, cpSync } from 'node:fs';
const pack = (f, define) => build({ entryPoints: [f], define, bundle: true, minify: true, write: false, format: 'iife', target: 'es2021', loader: { '.webp': 'dataurl' } }).then(r => r.outputFiles[0].text);
const packs = { canyon: await pack('src/canyon.js'), polar: await pack('src/polar/index.ts'), forge: await pack('src/forge/index.ts'), sky: await pack('src/sky/index.ts') }, define = {}; // one file per level, fetched when it is chosen
for (const [k, code] of Object.entries(packs)) define[k.toUpperCase() + '_URL'] = JSON.stringify(k + '.js?v=' + createHash('sha1').update(code).digest('hex').slice(0, 8)); // the hash keeps caches from pairing old art with new code
const js = (await pack('src/main.js', define)).replaceAll('</script', '<\\/script'), font = w => readFileSync(`node_modules/@fontsource/saira-condensed/files/saira-condensed-latin-${w}-normal.woff2`).toString('base64');
const css = [600, 800].map(w => `@font-face{font-family:Saira;font-weight:${w};src:url(data:font/woff2;base64,${font(w)}) format("woff2")}`).join('') + readFileSync('src/style.css', 'utf8');
mkdirSync('dist', { recursive: true });
const html = readFileSync('src/index.html', 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
writeFileSync('dist/index.html', html); for (const [k, code] of Object.entries(packs)) writeFileSync(`dist/${k}.js`, code); copyFileSync('assets/share.jpg', 'dist/share.jpg'); cpSync('assets/title', 'dist/title', { recursive: true });
console.log(Object.entries({ 'index.html': html, ...packs }).map(([k, c]) => k + ' ' + (c.length / 1e6).toFixed(2) + ' MB').join(', '));
