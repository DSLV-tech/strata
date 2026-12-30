import type { Act, BossCopy, Song, Wave } from "../polar/engine";

/** Le tessere del pacchetto occupano gli indici 4..7, come negli altri livelli dopo il primo. */
const DOCKS = [4, 5];
const YARD = [6, 7];

export const BOSS_AT = 120;

export const acts: Act[] = [
  { t: 0, name: "Sea of Clouds", land: DOCKS, gap: 260, cloud: 0.55, storm: 0 },
  { t: 30, name: "Light Bridges", land: DOCKS, gap: 200, cloud: 0.4, storm: 0.1 },
  { t: 60, name: "Hanging Shipyards", land: YARD, gap: 30, cloud: 0.35, storm: 0.15 },
  { t: 85, name: "Storm", land: DOCKS, gap: 700, cloud: 0.8, storm: 1 },
  { t: 111, name: "Breather", land: [], gap: 0, cloud: 0.45, storm: 0.15, calm: true },
  { t: BOSS_AT, name: "The Crown", land: [], gap: 0, cloud: 0.3, storm: 0.3, boss: true },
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
  { t: 69.5, type: "shielder", x: 200 },
  { t: 75.5, type: "tower", x: 200 },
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
  name: "THE CROWN",
  win: "The Crown has fallen",
  left: "The Crown still had",
  tip: "Dodge horizontal beams and rings by switching altitude, lightning only by moving.",
  alarm: ["STORM", "Lightning strikes every altitude"],
  p1: ["SHUT DOWN THE GENERATORS", "Orange at low altitude, purple at high"],
  p2: ["ROTATING BEAMS", "Switch altitude when they reach you"],
  p3: ["THE CROWN REMEMBERS", "The attacks of earlier bosses return"],
  p4: ["CORE EXPOSED", "It can be hit from any altitude"],
};

export const song: Song = {
  bpm: [128, 150],
  bass: [
    [36.71, 58.27, 43.65, 65.41],
    [36.71, 34.65, 43.65, 55],
  ],
  arp: [1, 1.4983, 2, 2.3784, 2.9966, 2.3784, 2, 1.4983],
};
