import { coastMasks, sprites } from "./art";
import coast0 from "./assets/coast0.webp";
import coast1 from "./assets/coast1.webp";
import coast2 from "./assets/coast2.webp";
import coast3 from "./assets/coast3.webp";
import strip from "./assets/strip.webp";
import type { EngineApi, LevelPack } from "./engine";
import { onEvent, sound } from "./feedback";
import { createEngine, TUNE } from "./game";
import { acts, BOSS_AT, bossCopy, song, waves } from "./level";
import { createTheme } from "./view";

declare global {
  interface Window {
    STRATA_POLAR?: (api: EngineApi) => LevelPack;
  }
}

const unpackMask = (hex: string): string[] =>
  Array.from({ length: 80 }, (_, row) => parseInt(hex.slice(row * 10, row * 10 + 10), 16).toString(2).padStart(40, "0"));

window.STRATA_POLAR = (api) => {
  Object.assign(api.hp, TUNE.hp);
  Object.assign(api.score, { sub: TUNE.score.sub, fence: TUNE.score.fence, mine: TUNE.score.mine });
  for (const [type, [r, half]] of Object.entries(TUNE.shape)) api.shape[type] = [r, half];
  const { theme, setup } = createTheme(api);
  api.themes.polar = theme;
  api.bosses.leviathan = bossCopy;
  api.songs.polar = song;
  // le tessere del pacchetto stanno agli indici 4..7
  const masks: string[][] = [[], [], [], [], ...coastMasks.map(unpackMask)];
  return {
    strip,
    map: sprites,
    land: [coast0, coast1, coast2, coast3],
    setup,
    level: {
      name: "Fronte Polare",
      theme: "polar",
      boss: "leviathan",
      bossAt: BOSS_AT,
      medal: { Argento: 27e4, Oro: 35e4 },
      acts,
      waves,
      masks,
      engine: createEngine(api.Engine),
      on: onEvent,
      sound,
    },
  };
};
