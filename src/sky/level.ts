import type { Act, BossCopy, Song, Wave } from "../polar/engine";

/** Le tessere del pacchetto occupano gli indici 4..7, come negli altri livelli dopo il primo. */
const DOCKS = [4, 5];
const YARD = [6, 7];

export const BOSS_AT = 120;

export const acts: Act[] = [
  { t: 0, name: "Mare di nuvole", land: DOCKS, gap: 260, cloud: 0.55, storm: 0 },
  { t: 30, name: "Ponti di luce", land: DOCKS, gap: 200, cloud: 0.4, storm: 0.1 },
  { t: 60, name: "Cantieri sospesi", land: YARD, gap: 30, cloud: 0.35, storm: 0.15 },
  { t: 85, name: "Tempesta", land: DOCKS, gap: 700, cloud: 0.8, storm: 1 },
  { t: 111, name: "Respiro", land: [], gap: 0, cloud: 0.45, storm: 0.15, calm: true },
  { t: BOSS_AT, name: "La Corona", land: [], gap: 0, cloud: 0.3, storm: 0.3, boss: true },
];

/** "wind" e' una corrente (`layer` = quota di arrivo), "storm" avvia i fulmini, "twin" crea la coppia. */
export const waves: Wave[] = [
  { t: 3, type: "wind", x: 200, layer: 1 },
  { t: 5, type: "barge", x: 200 },
  { t: 10, type: "drone", x: 250, layer: 1, drop: "fan" },
  { t: 12, type: "wind", x: 150, layer: 0 },
  { t: 15, type: "twin", x: 120 },
  { t: 21, type: "wind", x: 250, layer: 1 },
  { t: 23, type: "turret", x: 200, drop: "seek" },
  { t: 27, type: "interceptor", x: 200 },

  { t: 31, type: "bridge", x: 200 },
  { t: 35, type: "barge", x: 230, drop: "pierce" },
  { t: 36.5, type: "shielder", x: 200 },
  { t: 42, type: "bridge", x: 200 },
  { t: 44, type: "wind", x: 200, layer: 1 },
  { t: 47, type: "twin", x: 260 },
  { t: 51, type: "bridge", x: 200 },
  { t: 55, type: "interceptor", x: 130 },
  { t: 58, type: "interceptor", x: 280 },

  { t: 60, type: "tower", x: 200, drop: "fan" },
  { t: 65, type: "wind", x: 200, layer: 1 },
  { t: 67, type: "barge", x: 200 },
  { t: 68, type: "shielder", x: 200 },
  { t: 74, type: "tower", x: 200 },
  { t: 78, type: "interceptor", x: 200 },
  { t: 81, type: "bridge", x: 200 },
  { t: 83, type: "drone", x: 200, layer: 1, drop: "seek" },

  { t: 88, type: "wind", x: 120, layer: 1 },
  { t: 90, type: "storm", x: 0 },
  { t: 92, type: "twin", x: 130 },
  { t: 96, type: "wind", x: 270, layer: 0 },
  { t: 99, type: "tower", x: 200, drop: "pierce" },
  { t: 101, type: "storm", x: 0 },
  { t: 103, type: "barge", x: 170 },
  { t: 106, type: "interceptor", x: 260 },
  { t: 112, type: "tender", x: -90, drop: "fan" },
];

export const bossCopy: BossCopy = {
  name: "LA CORONA",
  win: "La Corona è caduta",
  left: "La Corona aveva ancora il",
  tip: "I raggi orizzontali e gli anelli si evitano cambiando quota, i fulmini solo spostandosi.",
  alarm: ["TEMPESTA", "I fulmini colpiscono ogni quota"],
  p1: ["SPEGNI I GENERATORI", "Arancio in bassa quota, viola in alta"],
  p2: ["RAGGI ROTANTI", "Cambia quota quando ti raggiungono"],
  p3: ["LA CORONA RICORDA", "Tornano gli attacchi dei boss precedenti"],
  p4: ["NUCLEO SCOPERTO", "Si colpisce da ogni quota"],
};

export const song: Song = {
  bpm: [128, 150],
  bass: [
    [36.71, 58.27, 43.65, 65.41],
    [36.71, 34.65, 43.65, 55],
  ],
  arp: [1, 1.4983, 2, 2.3784, 2.9966, 2.3784, 2, 1.4983],
};
