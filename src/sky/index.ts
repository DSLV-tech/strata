import type { EngineApi, LevelPack } from "../polar/engine";
import { coastMasks, sprites } from "./art";
import coast0 from "./assets/coast0.webp";
import coast1 from "./assets/coast1.webp";
import coast2 from "./assets/coast2.webp";
import coast3 from "./assets/coast3.webp";
import strip from "./assets/strip.webp";
import { onEvent, sound } from "./feedback";
import { createEngine, TUNE } from "./game";
import { acts, BOSS_AT, bossCopy, song, waves } from "./level";
import { createTheme } from "./view";

declare global {
  interface Window {
    STRATA_SKY?: (api: EngineApi) => LevelPack;
  }
}

const unpackMask = (hex: string): string[] =>
  Array.from({ length: 80 }, (_, row) => parseInt(hex.slice(row * 10, row * 10 + 10), 16).toString(2).padStart(40, "0"));

window.STRATA_SKY = (api) => {
  Object.assign(api.hp, TUNE.hp);
  Object.assign(api.score, TUNE.score);
  for (const [type, [r, half]] of Object.entries(TUNE.shape)) api.shape[type] = [r, half];
  const { theme, setup } = createTheme(api);
  api.themes.sky = theme;
  api.bosses.crown = bossCopy;
  api.songs.sky = song;
  // le tessere del pacchetto stanno agli indici 4..7
  const masks: string[][] = [[], [], [], [], ...coastMasks.map(unpackMask)];
  return {
    strip,
    map: sprites,
    land: [coast0, coast1, coast2, coast3],
    setup,
    level: {
      name: "Cittadella del Cielo",
      theme: "sky",
      boss: "crown",
      bossAt: BOSS_AT,
      medal: { Argento: 26e4, Oro: 34e4 },
      acts,
      waves,
      masks,
      engine: createEngine(api.Engine),
      on: onEvent,
      sound,
    },
  };
};
