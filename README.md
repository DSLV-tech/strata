# STRATA

Sparatutto arcade verticale a due quote. Si gioca aprendo `index.html` da un server statico.

| Livello | Dove sta |
| --- | --- |
| I, Shattered Archipelago | `index.html` (motore compilato e grafica) |
| II, Canyon | `canyon.js` (grafica) e `index.html` (logica) |
| III, Polar Front | sorgenti in `src/polar/`, compilati in `polar.js` |
| IV, The Forge | `forge.js` (regole e grafica compilate) |
| V, Sky Citadel | `sky.js` (regole e grafica compilate) |

## Livello III

```bash
npm install
npm run build
```

`build` controlla i tipi, genera `polar.js` e aggiorna l'hash di cache in `index.html`. Tutti i numeri di bilanciamento sono in `TUNE` (`src/polar/game.ts`), le ondate in `src/polar/level.ts`.

`npm test` fa giocare un bot su tutti i livelli e fallisce se uno non si può completare. Richiede Playwright con Chromium.

## Grafica

Serve solo per modificare gli sprite. Richiede Python con `bpy pillow numpy scipy`.

```bash
python3 art/polar_sprites.py
```

```bash
python3 art/pro_sprites.py
```

Mezzi e nuclei dei boss dei Livelli I, II, IV e V. Poi questo comando monta tutti i render negli atlanti, invecchia i pezzi senza sorgente 3D e rifa' le esplosioni:

```bash
python3 art/repaint.py
```

Infine `npm run build`, e le immagini dei boss nella pagina iniziale:

```bash
node tools/title-art.mjs
```

Terreno e atlante del Livello III da zero:

```bash
python3 art/polar_terrain.py
```

```bash
python3 art/polar_pack.py
```
