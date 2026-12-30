import type { Act, BossCopy, Song, Wave } from "../polar/engine";

/** Le tessere del pacchetto occupano gli indici 4..7, come negli altri livelli dopo il primo. */
const BANKS = [4, 5];
const GORGE = [6, 7];

export const BOSS_AT = 120;

export const acts: Act[] = [
  { t: 0, name: "Colata", land: BANKS, gap: 180, cloud: 0.3, storm: 0.1 },
  { t: 30, name: "Acciaieria", land: BANKS, gap: 320, cloud: 0.35, storm: 0.2 },
  { t: 60, name: "Bocche di fuoco", land: GORGE, gap: -40, cloud: 0.3, storm: 0.25 },
  { t: 85, name: "Eruzione", land: BANKS, gap: 600, cloud: 0.7, storm: 1 },
  { t: 111, name: "Respiro", land: [], gap: 0, cloud: 0.35, storm: 0.2, calm: true },
  { t: BOSS_AT, name: "Il Crogiolo", land: [], gap: 0, cloud: 0.25, storm: 0.3, boss: true },
];

/** "eruption" e "geyser" non sono nemici: avviano un pericolo dell'ambiente. Per i carri `x` sceglie solo la riva. */
export const waves: Wave[] = [
  { t: 4, type: "tank", x: 100 },
  { t: 8, type: "rock", x: 240, s: 0.8 },
  { t: 11, type: "drone", x: 230, layer: 1, drop: "fan" },
  { t: 15, type: "interceptor", x: 200 },
  { t: 17, type: "tank", x: 300 },
  { t: 21, type: "drill", x: 200, drop: "seek" },
  { t: 27, type: "interceptor", x: 120 },
  { t: 27.6, type: "interceptor", x: 290 },

  { t: 31, type: "stack", x: 130 },
  { t: 32.5, type: "stack", x: 275 },
  { t: 36, type: "bridge", x: 200 },
  { t: 39, type: "tank", x: 100, drop: "pierce" },
  { t: 43, type: "stack", x: 200 },
  { t: 45, type: "interceptor", x: 260 },
  { t: 47, type: "bridge", x: 170 },
  { t: 49, type: "bomber", x: 200 },
  { t: 53, type: "stack", x: 115 },
  { t: 53.5, type: "stack", x: 285 },
  { t: 56, type: "bridge", x: 230 },

  { t: 61, type: "geyser", x: 0 },
  { t: 64, type: "turret", x: 200, drop: "fan" },
  { t: 67, type: "geyser", x: 0 },
  { t: 69, type: "drill", x: 200 },
  { t: 73.5, type: "geyser", x: 0 },
  { t: 76, type: "interceptor", x: 200 },
  { t: 76.7, type: "interceptor", x: 140 },
  { t: 79, type: "turret", x: 170 },
  { t: 82, type: "geyser", x: 0 },
  { t: 84, type: "drone", x: 200, layer: 1, drop: "seek" },

  { t: 88, type: "tank", x: 300 },
  { t: 93, type: "eruption", x: 0 },
  { t: 94, type: "bomber", x: 200, drop: "pierce" },
  { t: 102, type: "eruption", x: 0 },
  { t: 104, type: "drill", x: 200 },
  { t: 106, type: "interceptor", x: 120 },
  { t: 106.6, type: "interceptor", x: 290 },
  { t: 112, type: "hauler", x: -90, drop: "fan" },
];

export const bossCopy: BossCopy = {
  name: "IL CROGIOLO",
  win: "Il Crogiolo è spento",
  left: "Il Crogiolo aveva ancora il",
  tip: "Quando il calore sale, un attimo in alta quota raffredda l'aereo.",
  alarm: ["ERUZIONE", "Attento alle bombe in alta quota"],
  p1: ["DISTRUGGI LE CIMINIERE", "Alta quota"],
  p2: ["COLATA IN ARRIVO", "In bassa quota resta libera una sola corsia"],
  p3: ["NUCLEO FUSO", "La lava sale: colpisci in bassa, raffreddati in alta"],
};

export const song: Song = {
  bpm: [116, 144],
  bass: [
    [41.2, 41.2, 43.65, 36.71],
    [41.2, 43.65, 41.2, 38.89],
  ],
  arp: [1, 1.0595, 1.4983, 1.0595, 2, 1.7818, 1.4983, 1.2599],
};
