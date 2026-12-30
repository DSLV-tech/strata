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

`npm test` fa giocare un bot su tutti e cinque i livelli e fallisce se uno non si può completare. Richiede Playwright con Chromium.

Per bilanciare: `node tools/playtest.mjs 40 4 0.3` gioca 40 partite al Livello V con riflessi di 0,3 s e riporta vittorie, punteggi, atti e cause dei colpi. Il bot non cerca gli Slipstream e non sostituisce i giocatori veri: serve a confrontare i livelli tra loro.

Medaglie: Bronze per il boss abbattuto, Silver e Gold a punteggio (`medal` in ogni livello, con le chiavi interne italiane usate nei salvataggi), Ace per un punteggio da Gold con 8 Slipstream e nessun colpo subito dal boss. Le soglie sono tarate sui punteggi delle vittorie del bot con riflessi tra 0,2 e 0,4 s: Gold premia all'incirca il 20-30% migliore.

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
