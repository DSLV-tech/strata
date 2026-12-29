import type { Act, BossCopy, Song, Wave } from "./engine";

/** Le tessere di costa occupano gli indici 4..7, gli stessi del Canyon: i due pacchetti si alternano. */
const WIDE = [4, 5];
const GORGE = [6, 7];

export const BOSS_AT = 120;

export const acts: Act[] = [
  { t: 0, name: "Banchisa", land: WIDE, gap: 160, cloud: 0.35, storm: 0.15 },
  { t: 30, name: "Campo Tesla", land: WIDE, gap: 330, cloud: 0.3, storm: 0.25 },
  { t: 60, name: "Gola del Ghiacciaio", land: GORGE, gap: -40, cloud: 0.3, storm: 0.3 },
  { t: 88, name: "Tempesta d'aurora", land: WIDE, gap: 700, cloud: 0.8, storm: 1 },
  { t: 111, name: "Respiro", land: [], gap: 0, cloud: 0.4, storm: 0.2, calm: true },
  { t: BOSS_AT, name: "Il Leviatano", land: [], gap: 0, cloud: 0.35, storm: 0.5, boss: true },
];

/** "aurora" non e' un nemico: avvia una scarica che rende letale l'alta quota. */
export const waves: Wave[] = [
  { t: 4, type: "corvette", x: 210 },
  { t: 8, type: "rock", x: 150, s: 0.8 },
  { t: 11, type: "sub", x: 215, drop: "fan" },
  { t: 17, type: "interceptor", x: 200 },
  { t: 20, type: "mine", x: 130, layer: 1 },
  { t: 21, type: "mine", x: 275, layer: 1 },
  { t: 24, type: "heli", x: 210, drop: "seek" },
  { t: 28, type: "aurora", x: 0 },

  { t: 33, type: "fence", x: 200, s: 78 },
  { t: 36, type: "interceptor", x: 280 },
  { t: 38, type: "corvette", x: 160 },
  { t: 41, type: "drone", x: 240, layer: 1 },
  { t: 44, type: "fence", x: 160, s: 70 },
  { t: 45.4, type: "fence", x: 245, s: 70 },
  { t: 47, type: "interceptor", x: 130 },
  { t: 49, type: "sub", x: 170, drop: "pierce" },
  { t: 51.5, type: "drone", x: 260, layer: 1 },
  { t: 54, type: "interceptor", x: 120 },
  { t: 54.6, type: "interceptor", x: 290 },
  { t: 57, type: "aurora", x: 0 },

  { t: 62, type: "turret", x: 200, drop: "fan" },
  { t: 65, type: "fence", x: 200, s: 72 },
  { t: 68, type: "mine", x: 160, layer: 1 },
  { t: 68.6, type: "mine", x: 245, layer: 1 },
  { t: 71, type: "sub", x: 200 },
  { t: 74, type: "turret", x: 150 },
  { t: 77, type: "interceptor", x: 200 },
  { t: 77.7, type: "interceptor", x: 140 },
  { t: 79, type: "fence", x: 200, s: 66 },
  { t: 82, type: "heli", x: 200, drop: "seek" },

  { t: 85, type: "corvette", x: 200 },
  { t: 89.5, type: "aurora", x: 0 },
  { t: 91, type: "sub", x: 130 },
  { t: 94, type: "drone", x: 260, layer: 1, drop: "pierce" },
  { t: 97, type: "aurora", x: 0 },
  { t: 99, type: "corvette", x: 260 },
  { t: 100.5, type: "interceptor", x: 120 },
  { t: 101.1, type: "interceptor", x: 300 },
  { t: 102, type: "mine", x: 110, layer: 1 },
  { t: 102.5, type: "mine", x: 200, layer: 1 },
  { t: 103, type: "mine", x: 290, layer: 1 },
  { t: 105, type: "aurora", x: 0 },
  { t: 112, type: "cargo", x: -90, drop: "fan" },
];

export const bossCopy: BossCopy = {
  name: "IL LEVIATANO",
  win: "Il Leviatano è affondato",
  left: "Il Leviatano aveva ancora il",
  tip: "Il nucleo fugge dalla tua quota: preparati a cambiarla appena si chiude.",
  alarm: ["SCARICA D'AURORA", "Scendi in bassa quota!"],
  p1: ["DISTRUGGI LE BOBINE", "Alta quota"],
  p2: ["IMMERSIONE", "Le crepe segnano dove colpirà"],
  p3: ["NUCLEO SCOPERTO", "Cambia quota per inseguirlo"],
};

export const song: Song = {
  bpm: [122, 140],
  bass: [
    [46.25, 36.71, 41.2, 34.65],
    [46.25, 48.99, 46.25, 34.65],
  ],
  arp: [1, 1.2, 1.5, 1.7818, 2.2449, 1.7818, 1.5, 1.2],
};
