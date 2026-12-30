# STRATA

Sparatutto arcade verticale a due quote. Questo ramo (`sorgenti`) contiene i sorgenti di tutto il gioco.

## Prima di modificare

- Modifica i sorgenti in `src/`, `assets/` e `art/`. `index.html`, `canyon.js`, `polar.js`, `forge.js`, `sky.js` e `share.jpg` nella radice sono il risultato compilato che il sito pubblica da `main`: non ritoccarli a mano.
- I sorgenti corrispondono a `main` al commit `863c382` (29 dicembre 2026). **La PR 2 (`claude/quirky-allen-56wej3`) non è ancora riportata qui**: pagina iniziale, testi in inglese, grafica rifatta, medaglie e bot sono in parte solo nei file compilati di quel ramo. Riportale nei sorgenti prima di ricompilare e pubblicare, altrimenti vanno perse.

## Dove sta cosa

| Livello | Regole e ondate | Grafica |
| --- | --- | --- |
| I, Arcipelago Spezzato | `src/sim.js`, `src/level1.json` | `assets/` |
| II, Canyon | `src/guardian.js`, `src/level2.json` | `src/canyon.js` |
| III, Fronte Polare | `src/polar/` (numeri in `TUNE`, ondate in `level.ts`) | `src/polar/assets/` |
| IV, Fornace | `src/forge/` (stessa struttura; usa i tipi di `src/polar/engine.ts`) | `src/forge/assets/` |
| V, Cittadella del Cielo | `src/sky/` (stessa struttura) | `src/sky/assets/` |

- `src/render.js`, `src/audio.js`, `src/main.js`: WebGL, suono, comandi e HUD.
- `art/`: modelli Blender e script che generano la grafica (`polar_*.py` per il Livello III, `forge_*.py` per il IV, `sky_*.py` per il V). Se lanci Blender senza interfaccia, imposta `BLENDER_USER_RESOURCES` su una cartella temporanea: con `--factory-startup` cancella le librerie degli add-on installati.

## Comandi

- `npm install`, poi `npm run build`: controlla i tipi e rigenera `dist/` (`index.html`, `canyon.js`, `polar.js`, `forge.js`, `sky.js`).
- `npm test`: verifica le regole dei cinque livelli.
- `npm run playtest`: un bot gioca nel browser la versione compilata nella radice. Richiede Playwright con Chromium.
- `cp -R dist/. .`: dopo la build, aggiorna i file compilati nella radice. Il sito cambia solo quando arrivano su `main`.
