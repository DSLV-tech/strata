# STRATA

Sparatutto arcade verticale a due quote. Si gioca aprendo `index.html` da un server statico.

| Livello | Dove sta |
| --- | --- |
| I, Arcipelago Spezzato | `index.html` (motore compilato e grafica) |
| II, Canyon | `canyon.js` (grafica) e `index.html` (logica) |
| III, Fronte Polare | sorgenti in `src/polar/`, compilati in `polar.js` |
| IV, Fornace | `forge.js` (regole e grafica compilate) |
| V, Cittadella del Cielo | `sky.js` (regole e grafica compilate) |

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
python3 art/polar_terrain.py
```

```bash
python3 art/polar_pack.py
```
