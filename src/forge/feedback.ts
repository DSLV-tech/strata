import type { Audio, Engine, GameEvent, Ui } from "../polar/engine";

/** Suoni propri del livello; quelli comuni restano al motore. */
export function sound(ev: GameEvent, audio: Audio): void {
  switch (ev.type) {
    case "eruption":
      for (let i = 0; i < 4; i++) audio.tone("square", i % 2 ? 392 : 523, i % 2 ? 392 : 523, 0.2, 0.09, i * 0.28);
      audio.tone("sine", 70, 38, 1.5, 0.3);
      break;
    case "eruptionHit":
      audio.hiss("lowpass", 1400, 90, 2.6, 0.7);
      audio.tone("sine", 66, 28, 2, 0.4);
      break;
    case "mark":
      if (ev.a === "geyser") audio.hiss("lowpass", 260, 1100, 0.9, 0.14);
      else audio.tone("sine", 1500, 420, 0.8, 0.035);
      break;
    case "blast":
      audio.hiss("lowpass", ev.a === "geyser" ? 2600 : 1900, 110, ev.a === "geyser" ? 0.7 : 0.35, 0.36);
      audio.tone("sine", 120, 36, 0.32, 0.24);
      break;
    case "ignite":
      for (let i = 0; i < 4; i++) audio.tone("square", 1900, 1500, 0.025, 0.045, i * 0.12);
      break;
    case "flame":
      audio.hiss("bandpass", 700, 460, 1.25, 0.34, 0, 0.7);
      break;
    case "plume":
      audio.hiss("bandpass", 480, 900, 0.8, 0.12, 0, 1.2);
      break;
    case "crack":
      audio.tone("sawtooth", 74, 128, 0.9, 0.11);
      audio.hiss("bandpass", 900, 1700, 0.9, 0.12, 0, 4);
      break;
    case "breach":
      audio.hiss("lowpass", 2400, 160, 0.55, 0.42);
      audio.tone("sine", 100, 38, 0.4, 0.3);
      break;
    case "dive":
      audio.hiss("lowpass", 900, 130, 0.6, 0.26);
      break;
    case "pour":
      for (let i = 0; i < 4; i++) audio.tone("square", 330, 330, 0.16, 0.09, i * 0.3);
      audio.tone("sawtooth", 60, 92, 1.3, 0.1);
      break;
    case "pourHit":
      audio.hiss("lowpass", 500, 1500, 1.5, 0.6);
      audio.tone("sine", 60, 34, 1.4, 0.34);
      break;
    case "hot":
      [880, 880, 1175].forEach((f, i) => audio.tone("square", f, f, 0.07, 0.06, i * 0.11));
      break;
    case "overheat":
      audio.hiss("highpass", 2600, 900, 0.8, 0.3);
      break;
    case "gap":
      [659, 988].forEach((f, i) => audio.tone("triangle", f, f, 0.16, 0.11, i * 0.07));
      break;
  }
}

const TIPS: Record<string, [text: string, sub: string]> = {
  tank: ["Flame tank", "Move aside when the barrel lights up"],
  drill: ["Drill under the crust", "It surfaces ahead of you: only then can you hit it"],
  stack: ["Smokestack: it blasts high altitude", "Fly over when it stops, or destroy it from below"],
  bridge: ["Moving bridge: climb", "Or fly through the gap for more points"],
  bomber: ["Bomber at high altitude", "Bombs fall right beneath it"],
  geyser: ["Geysers on the river", "Rings mark where the lava erupts"],
};

const seen = new WeakMap<Engine, Set<string>>();

/** Messaggi a schermo: ogni novita' si spiega una volta sola per partita. */
export function onEvent(ev: GameEvent, game: Engine, ui: Ui): void {
  const first = (key: string): boolean => {
    const set = seen.get(game) ?? new Set<string>();
    seen.set(game, set);
    return !set.has(key) && !!set.add(key);
  };
  switch (ev.type) {
    case "eruption":
      ui.msg("ERUPTION", "Bombs and ash at high altitude", true);
      break;
    case "gap":
      ui.pop(ev.x, ev.y - 50, "Gap +" + Number(ev.a).toLocaleString("en-US"), "#8dffb0");
      break;
    case "hot":
      if (first("hot")) ui.hint("Jet overheated: climb", 5, "It cools in moments at high altitude");
      else ui.pop(ev.x, ev.y - 60, "Heat rising", "#ffb03d");
      break;
    case "overheat":
      ui.pop(ev.x, ev.y - 60, "Overheated", "#ff8d76");
      break;
    case "pour":
      if (first("pour")) ui.hint("Get into the green lane", 3, "Or climb");
      break;
    case "new": {
      const kind = String(ev.a);
      const tip = TIPS[kind];
      if (tip && !game.boss && first(kind)) ui.hint(tip[0], 5, tip[1]);
      break;
    }
  }
}
