/**
 * Contratto con il motore compilato dentro index.html.
 * Il motore espone solo cio' che serve a un pacchetto di livello; i nomi dei membri sono quelli reali del bundle.
 */

export type Layer = 0 | 1;
export type SpriteRect = [x: number, y: number, w: number, h: number];
export type Rgb = [r: number, g: number, b: number];
export type WeaponDrop = "fan" | "pierce" | "seek" | "core" | "shield";

export interface GameEvent {
  type: string;
  x: number;
  y: number;
  a: number | string;
  b: number | string;
}

export interface Player {
  x: number;
  y: number;
  layer: Layer;
  /** Quota interpolata, 0 bassa e 1 alta. */
  z: number;
  /** Secondi rimanenti del cambio quota: finche' e' positivo il caccia e' intangibile. */
  trans: number;
  /** Attesa prima del prossimo cambio quota. */
  cd: number;
  /** Richiesta di cambio quota ancora valida, in secondi. */
  want: number;
  inv: number;
  shield: number;
  charge: number;
  beam: number;
  dead: boolean;
}

export interface Enemy {
  on: boolean;
  type: string;
  x: number;
  y: number;
  /** -1 = sommerso, non bersagliabile da nessuna quota. */
  layer: number;
  hp: number;
  max: number;
  r: number;
  hl: number;
  ang: number;
  t: number;
  z: number;
  flash: number;
  tele: number;
  cd: number;
  shots: number;
  st: number;
  vx: number;
  s: number;
  k: number;
  hold: number;
  tx: number;
  drop: string;
}

export interface Bullet {
  on: boolean;
  x: number;
  y: number;
  layer: number;
}

export interface Wave {
  t: number;
  type: string;
  x: number;
  s?: number;
  layer?: Layer;
  drop?: WeaponDrop;
}

export interface Act {
  t: number;
  name: string;
  land: number[];
  gap: number;
  cloud: number;
  storm?: number;
  calm?: boolean;
  boss?: boolean;
}

export interface Level {
  name: string;
  theme: string;
  boss: string;
  bossAt: number;
  medal: { Argento: number; Oro: number };
  acts: Act[];
  waves: Wave[];
  masks: string[][];
  engine: EngineCtor;
  on(ev: GameEvent, game: Engine, ui: Ui): void;
  sound(ev: GameEvent, audio: Audio): void;
}

export interface BossBase {
  st: string;
  t: number;
  x: number;
  y: number;
  core: number;
  gens: [number, number];
  flash: [number, number, number, ...number[]];
  cd: number;
  n: number;
}

export interface EngineOptions {
  level: Level;
  masks?: string[][];
  H?: number;
  seed?: number;
}

export interface Engine {
  level: Level;
  H: number;
  p: Player;
  en: { items: Enemy[] };
  eb: { items: Bullet[]; clear(): void };
  /** Colpi del giocatore. */
  pb: { items: Bullet[] };
  /** Capsule raccoglibili. */
  pk: { get(): object | null };
  boss: BossBase | null;
  /** Strada percorsa, in unita'. */
  dist: number;
  /** 1 = il mondo e' fermo. */
  halt: number;
  over: { win: boolean; t: number } | null;
  /** Limite superiore del volo del giocatore. */
  top: number;
  time: number;
  /** Velocita' di scorrimento corrente, unita' al secondo. */
  v: number;
  readonly huntIn: string;
  /** Quanti bersagli ha il boss. */
  readonly parts: number;
  readonly left: number;
  rnd(): number;
  ev(type: string, x?: number, y?: number, a?: number | string, b?: number | string): void;
  add(points: number): number;
  solidAt(x: number, y: number): boolean;
  hurt(): boolean;
  /** Carica il Cannone Termico di `v` punti su 100. */
  charge(v: number): void;
  finish(win: boolean): void;
  make(w: Wave): Enemy | null;
  shoot(x: number, y: number, angle: number, speed: number, layer: number, home?: 0 | 1 | 2): void;
  aim(from: { x: number; y: number }): number;
  enemies(dt: number): void;
  hitEnemy(e: Enemy, dmg: number): void;
  collide(dt: number): void;
  /** Punto di un nemico a cui mirano i colpi inseguitori. */
  target(e: Enemy, b: Bullet): { x: number; y: number };
  near(e: Enemy, x: number, y: number, r: number): boolean;
  startBoss(): void;
  stepBoss(dt: number): void;
  hitBoss(part: number, dmg: number, beam: boolean): void;
  exposed(part: number, layer: number): boolean;
  part(i: number): { x: number; y: number };
  partHit(i: number, x: number, y: number, layer: number): boolean;
  bars(): [number, number, number];
}

export type EngineCtor = new (o: EngineOptions) => Engine;

export interface Ui {
  msg(title: string, sub?: string, warn?: boolean): void;
  hint(text: string, seconds?: number, sub?: string): void;
  pop(x: number, y: number, text: string, color: string): void;
}

export interface Audio {
  tone(wave: OscillatorType, from: number, to: number, dur: number, gain: number, delay?: number): void;
  hiss(filter: BiquadFilterType, from: number, to: number, dur: number, gain: number, delay?: number, q?: number): void;
}

/** Brano procedurale: [livello, boss]. */
export interface Song {
  bpm: [number, number];
  bass: [number[], number[]];
  arp: number[];
}

export interface Program {
  p: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null>;
}

export interface Texture {
  t: WebGLTexture;
}

export interface Renderer {
  gl: WebGL2RenderingContext;
  H: number;
  cam: [number, number, number, number];
  vao: WebGLVertexArrayObject;
  vao2: WebGLVertexArrayObject;
  spr: Program;
  waves: Texture;
  atlas: Texture;
  cur: Texture | null;
  storm: number;
  prog(vertex: string, fragment: string): Program;
  flush(): void;
  tex(t: Texture): void;
  style(r?: number, g?: number, b?: number, additive?: number, saturation?: number, flash?: number): void;
  /** Sprite centrato; senza h conserva le proporzioni. */
  s(name: string, x: number, y: number, w: number, rot?: number, alpha?: number, h?: number): void;
  /** Tinta per un oggetto a quota `at` visto dalla quota `from`; restituisce l'opacita'. */
  see(at: number, from: number, flash?: number): number;
  shadow(name: string, x: number, y: number, w: number, rot: number, high: number, h?: number): void;
  tele(x: number, y: number, time: number, r: number, g: number, b: number): void;
  spark(x: number, y: number, n: number, speed: number, life: number, size: number, r: number, g: number, b: number, kind?: string): void;
  boom(x: number, y: number, size: number, z?: number): void;
  ring(x: number, y: number, r0: number, r1: number, life: number, r: number, g: number, b: number, name?: string): void;
  shake(amount: number): void;
}

export interface Theme {
  tint: Rgb;
  mist: Rgb;
  cloud: Rgb;
  gust: Rgb;
  shade: Rgb;
  foam: Rgb;
  player: string;
  rock: string;
  prog?: Program;
  /** Alone attorno agli scogli: fondale e risacca. */
  wash?: [Rgb, Rgb];
  /** Aria tremolante in bassa quota, 0..1. */
  haze?: number;
  /** Valori propri dello shader del terreno, impostati prima di disegnarlo. */
  floor?(gl: WebGL2RenderingContext, g: Engine): void;
  low(r: Renderer, g: Engine, time: number, z: number): void;
  high(r: Renderer, g: Engine, time: number, z: number): void;
  over(r: Renderer, g: Engine, time: number, z: number): void;
  on(r: Renderer, ev: GameEvent, g: Engine): void;
}

export interface BossCopy {
  name: string;
  win: string;
  left: string;
  tip: string;
  alarm: [string, string];
  [phase: string]: string | [string, string];
}

/** Tabelle vive del motore: un pacchetto le estende, non le sostituisce. */
export interface EngineApi {
  Engine: EngineCtor;
  hp: Record<string, number>;
  score: Record<string, number>;
  /** Capsula di collisione: raggio e semilunghezza. */
  shape: Record<string, [r: number, half: number]>;
  themes: Record<string, Theme>;
  bosses: Record<string, BossCopy>;
  songs: Record<string, Song>;
  /** Vertex shader a tutto schermo: fornisce `w` (mondo) e `v` (0..1). */
  screenVs: string;
}

export interface LevelPack {
  strip: string;
  map: Record<string, SpriteRect>;
  land: string[];
  level: Level;
  setup(r: Renderer): void;
}
