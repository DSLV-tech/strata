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
  tank: ["Carro lanciafiamme", "Spostati di lato quando la canna si accende"],
  drill: ["Trivella sotto la crosta", "Emerge davanti a te: solo allora puoi colpirla"],
  stack: ["Ciminiera: soffia in alta quota", "Passale sopra quando si spegne, o abbattila da sotto"],
  bridge: ["Ponte mobile: sali in quota", "Oppure passa nel varco: vale di più"],
  bomber: ["Bombardiere in alta quota", "Le bombe cadono sotto la sua pancia"],
  geyser: ["Geyser sul fiume", "Gli anelli segnano dove la lava esplode"],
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
      ui.msg("ERUZIONE", "Bombe e cenere in alta quota", true);
      break;
    case "gap":
      ui.pop(ev.x, ev.y - 50, "Varco +" + Number(ev.a).toLocaleString("en-US"), "#8dffb0");
      break;
    case "hot":
      if (first("hot")) ui.hint("Aereo surriscaldato: sali in quota", 5, "In alta quota si raffredda in un attimo");
      else ui.pop(ev.x, ev.y - 60, "Calore alto", "#ffb03d");
      break;
    case "overheat":
      ui.pop(ev.x, ev.y - 60, "Surriscaldato", "#ff8d76");
      break;
    case "pour":
      if (first("pour")) ui.hint("Entra nella corsia verde", 3, "Oppure sali in quota");
      break;
    case "new": {
      const kind = String(ev.a);
      const tip = TIPS[kind];
      if (tip && !game.boss && first(kind)) ui.hint(tip[0], 5, tip[1]);
      break;
    }
  }
}
