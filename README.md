# STRATA

Sparatutto arcade verticale a due quote. Questo ramo (`sorgenti`) contiene i sorgenti di tutto il gioco.

## Prima di modificare

- Modifica i sorgenti in `src/`, `assets/` e `art/`. `index.html`, `canyon.js`, `polar.js`, `forge.js`, `sky.js` `share.jpg` e `title/` nella radice sono il risultato compilato che il sito pubblica da `main`: non ritoccarli a mano.
- I sorgenti comprendono la PR 2 (`claude/quirky-allen-56wej3`, commit `feddb7d`): pagina iniziale, testi in inglese, grafica rifatta, medaglie e bot. `main` è fermo a prima di quella PR.
- I testi del gioco sono in inglese. Le medaglie nel codice e nei salvataggi restano `Bronzo`, `Argento`, `Oro`, `Asso`: cambiarle cancellerebbe i progressi dei giocatori.

## Dove sta cosa

| Livello | Regole e ondate | Grafica |
| --- | --- | --- |
| I, Shattered Archipelago | `src/sim.js`, `src/level1.json` | `assets/` |
| II, Canyon | `src/guardian.js`, `src/level2.json` | `src/canyon.js` |
| III, Polar Front | `src/polar/` (numeri in `TUNE`, ondate in `level.ts`) | `src/polar/assets/` |
| IV, The Forge | `src/forge/` (stessa struttura; usa i tipi di `src/polar/engine.ts`) | `src/forge/assets/` |
| V, Sky Citadel | `src/sky/` (stessa struttura) | `src/sky/assets/` |

- `src/render.js`, `src/audio.js`, `src/main.js`: WebGL, suono, comandi e HUD.
- `art/`: modelli Blender e script che generano la grafica (`polar_*.py` per il Livello III, `forge_*.py` per il IV, `sky_*.py` per il V). Se lanci Blender senza interfaccia, imposta `BLENDER_USER_RESOURCES` su una cartella temporanea: con `--factory-startup` cancella le librerie degli add-on installati.
- `assets/title/`: i boss mostrati nella pagina iniziale. Si rigenerano con `npm run build` e poi `node tools/title-art.mjs` (Playwright con Chromium).
- Gli atlanti attuali escono da `art/polar_sprites.py`, `art/pro_sprites.py` e infine `art/repaint.py` (Python con `bpy pillow numpy scipy`, in un clone git). I programmi `pack.py` e `*_pack.py` rifanno gli atlanti da zero e cancellano quella passata.
- Caccia, drone, corvetta, cargo e boss del Livello I, elicottero del Canyon e carro della Fornace vengono da modelli Meshy (`art/meshy/*.glb`): dopo `repaint.py` rilancia `art/meshy_sprites.py`, che li renderizza e li rimonta negli atlanti.
- Lo stesso script ritaglia i pezzi che sono solo disegni Gemini (`art/meshy/concept/*_gemini.png`, elencati in `FLAT`): torretta del carro, generatori e nucleo del boss, torretta costiera e scogli del Livello I e, nel Canyon, il Guardiano con turbine e reattore, la diga, il radar, la batteria e il camion; nel Polar Front il Leviatano con bobine e nucleo, il sottomarino, la mina, il pilone e gli iceberg. L'elicottero del Polar Front è lo stesso del Canyon (`heli_polar`). Nella Forgia: il Crogiolo con ciminiere e nucleo, bombardiere, cargo, trivella, sfiato, ponte e scorie. Nella Sky Citadel: la Corona con generatori e nucleo, chiatta, rifornitore, caccia gemello, scudiere, torre, emettitori dei ponti di luce e piattaforme.
- I fondali del Livello I (`assets/land0-3.webp`), del Canyon (`land4-7.webp`), del Polar Front (`src/polar/assets/coast0-3.webp`), della Forgia (`src/forge/assets/coast0-3.webp`) e della Sky Citadel (`src/sky/assets/coast0-3.webp`) sono ridipinti con Gemini (`isola*_gemini.png`, `canyon*_gemini.png`, `costa*_gemini.png`, `basalto*_gemini.png`, `cantiere*_gemini.png`): `art/gemini_land.py` li monta conservando la trasparenza originale, quindi le collisioni non cambiano.
- I disegni e i modelli originali (`art/meshy/`, centinaia di MB) non sono nel repository: servono solo per rimontare gli atlanti. Il gioco si compila senza.

## Comandi

- `npm install`, poi `npm run build`: controlla i tipi e rigenera `dist/` (`index.html`, `canyon.js`, `polar.js`, `forge.js`, `sky.js`, `title/`).
- `npm test`: verifica le regole dei cinque livelli.
- `npm run playtest`: dopo la build, un bot gioca tutti e cinque i livelli nel browser e fallisce se uno non si può completare. Per bilanciare: `npm run playtest -- 40 4 0.3` gioca 40 partite al Livello V con riflessi di 0,3 s. Richiede Playwright con Chromium.
- `cp -R dist/. .`: dopo la build, aggiorna i file compilati nella radice. Il sito cambia solo quando arrivano su `main`.
