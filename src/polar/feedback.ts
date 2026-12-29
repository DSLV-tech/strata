import type { Audio, Engine, GameEvent, Ui } from "./engine";

/** Suoni propri del livello; quelli comuni restano al motore. */
export function sound(ev: GameEvent, audio: Audio): void {
  switch (ev.type) {
    case "aurora":
      for (let i = 0; i < 4; i++) audio.tone("square", i % 2 ? 990 : 740, i % 2 ? 990 : 740, 0.2, 0.08, i * 0.28);
      audio.tone("sine", 220, 1320, 1.4, 0.07);
      break;
    case "auroraHit":
      audio.hiss("bandpass", 2400, 700, 2.4, 0.4, 0, 1.4);
      audio.tone("sawtooth", 74, 58, 2.4, 0.16);
      break;
    case "arc":
      audio.tone("sawtooth", 120, 96, 0.5, 0.05);
      audio.hiss("bandpass", 3200, 2200, 0.45, 0.1, 0, 3);
      break;
    case "crack":
      audio.hiss("highpass", 1800, 5200, 0.16, 0.22);
      audio.tone("triangle", 190, 70, 0.22, 0.16);
      break;
    case "erupt":
      audio.hiss("lowpass", 3400, 240, 0.4, 0.42);
      break;
    case "breach":
      audio.hiss("lowpass", 2400, 160, ev.a === 1 ? 1.5 : 0.6, ev.a === 1 ? 0.7 : 0.4);
      audio.tone("sine", 92, 36, ev.a === 1 ? 1.2 : 0.4, 0.34);
      break;
    case "dive":
      audio.hiss("lowpass", 900, 130, 0.8, 0.3);
      audio.tone("sine", 160, 48, 0.8, 0.14);
      break;
    case "gap":
      [659, 988].forEach((f, i) => audio.tone("triangle", f, f, 0.16, 0.11, i * 0.07));
      break;
  }
}

const TIPS: Record<string, [text: string, sub: string]> = {
  sub: ["Ombra sotto il ghiaccio", "Il sottomarino è vulnerabile solo quando emerge"],
  fence: ["Barriera Tesla: sali in quota", "Oppure passa in basso quando l'arco si spegne"],
  mine: ["Mine in alta quota", "Colpiscile da lontano: esplodono in schegge"],
};

const seen = new WeakMap<Engine, Set<string>>();

/** Messaggi a schermo: ogni novita' si spiega una volta sola per partita. */
export function onEvent(ev: GameEvent, game: Engine, ui: Ui): void {
  switch (ev.type) {
    case "aurora":
      ui.msg("SCARICA D'AURORA", "Scendi in bassa quota!", true);
      break;
    case "gap":
      ui.pop(ev.x, ev.y - 50, "Varco +" + Number(ev.a).toLocaleString("en-US"), "#8dffb0");
      break;
    case "new": {
      const kind = String(ev.a);
      const tip = TIPS[kind];
      if (!tip || game.boss) break;
      const set = seen.get(game) ?? new Set<string>();
      seen.set(game, set);
      if (set.has(kind)) break;
      set.add(kind);
      ui.hint(tip[0], 5, tip[1]);
      break;
    }
  }
}
