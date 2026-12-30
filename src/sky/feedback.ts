import type { Audio, Engine, GameEvent, Ui } from "../polar/engine";
import type { MemoryKind } from "./game";

/** Suoni propri del livello; quelli comuni restano al motore. */
export function sound(ev: GameEvent, audio: Audio): void {
  switch (ev.type) {
    case "wind":
      audio.hiss("bandpass", ev.a ? 500 : 1900, ev.a ? 2100 : 460, 0.5, 0.26, 0, 1.4);
      audio.tone("sine", ev.a ? 330 : 660, ev.a ? 660 : 330, 0.28, 0.08);
      break;
    case "storm":
      for (let i = 0; i < 4; i++) audio.tone("square", i % 2 ? 440 : 587, i % 2 ? 440 : 587, 0.2, 0.08, i * 0.28);
      audio.hiss("lowpass", 180, 700, 1.6, 0.3);
      break;
    case "mark":
      audio.hiss("highpass", 3000, 7000, 0.8, 0.035);
      break;
    case "bolt":
      audio.hiss("highpass", 5200, 900, 0.16, 0.34);
      audio.hiss("lowpass", 900, 60, 1.1, 0.42, 0.04);
      break;
    case "flip":
      audio.tone("triangle", ev.a ? 520 : 390, ev.a ? 780 : 260, 0.16, 0.07);
      break;
    case "pulse":
      audio.tone("sine", 900, 180, 0.5, 0.14);
      break;
    case "rays":
      audio.tone("sawtooth", 90, 180, 0.7, 0.14);
      audio.hiss("bandpass", 1200, 2600, 0.6, 0.14, 0, 3);
      break;
    case "memory":
      for (let i = 0; i < 3; i++) audio.tone("square", 294, 294, 0.14, 0.09, i * 0.32);
      audio.tone("sine", 110, 220, 1.2, 0.12);
      break;
    case "memoryHit":
      audio.hiss("lowpass", 1500, 120, 1.7, 0.5);
      audio.tone("sine", 64, 32, 1.4, 0.32);
      break;
    case "rage":
      audio.tone("sawtooth", 300, 900, 0.3, 0.09);
      break;
    case "block":
      audio.tone("sine", 1500, 1250, 0.05, 0.03);
      break;
  }
}

const TIPS: Record<string, [text: string, sub: string]> = {
  wind: ["Corrente: attraversala", "Azzurra ti porta in alto, verde in basso"],
  twin: ["Caccia gemelli, uno per quota", "Se ne abbatti uno, l'altro accelera"],
  bridge: ["Ponte di luce", "Arancio blocca la bassa quota, viola l'alta"],
  shielder: ["Scudiere in alta quota", "Finché vive protegge chi sta sotto la cupola"],
  tower: ["Torre a impulsi", "Cambia quota quando l'anello ti raggiunge"],
};

const MEMORY: Record<MemoryKind, [title: string, sub: string]> = {
  wave: ["ONDA TERMICA", "Sali in quota"],
  aurora: ["AURORA", "Scendi in bassa quota"],
  flood: ["PIENA", "Sali in quota"],
  pour: ["COLATA", "Resta nella corsia verde"],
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
    case "storm":
      ui.msg("TEMPESTA", "I fulmini colpiscono ogni quota: spostati", true);
      break;
    case "memory":
      ui.msg(...MEMORY[ev.a as MemoryKind], true);
      break;
    case "rage":
      ui.pop(ev.x, ev.y - 40, "Gemello infuriato", "#ff8d76");
      break;
    case "block":
      if (first("block")) ui.hint("Bersaglio protetto", 4, "Sali e abbatti lo scudiere, oppure usa il Cannone");
      break;
    case "new": {
      const kind = String(ev.a);
      const tip = TIPS[kind];
      if (tip && !game.boss && first(kind)) ui.hint(tip[0], 5, tip[1]);
      break;
    }
  }
}
