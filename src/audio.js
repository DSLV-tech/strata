// Everything is synthesised: no audio files to load.
export const SONGS = {}; // a level pack adds its own: { bpm: [level, boss], bass: [level, boss], arp }
export class Sound {
  constructor() { this.on = true; this.music = true; }
  start() {
    if (this.c) { this.c.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const c = this.c = new AC();
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; this.master = c.createGain(); this.master.gain.value = this.on ? 0.8 : 0; this.master.connect(comp); comp.connect(c.destination);
    this.sfx = this.gain(0.9, this.master); this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 9000; this.lp.connect(this.master); this.mus = this.gain(0.34, this.lp);
    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n;
    const w = this.wind = c.createBufferSource(); w.buffer = n; w.loop = true; this.windF = c.createBiquadFilter(); this.windF.type = 'lowpass'; this.windF.frequency.value = 700; this.windG = this.gain(0, this.lp); w.connect(this.windF); this.windF.connect(this.windG); w.start();
    const e = c.createOscillator(); e.type = 'sawtooth'; e.frequency.value = 58; const ef = c.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 180; this.engG = this.gain(0, this.lp); e.connect(ef); ef.connect(this.engG); e.start(); this.step = 0; this.next = c.currentTime + 0.1;
  }
  gain(v, to) { const g = this.c.createGain(); g.gain.value = v; g.connect(to); return g; }
  mute(on) { this.on = on; if (this.c) this.master.gain.setTargetAtTime(on ? 0.8 : 0, this.c.currentTime, 0.03); }
  suspend() { this.c?.suspend(); } resume() { this.c?.resume(); }
  tone(type, f0, f1, dur, vol, at = 0, out = this.sfx) { const c = this.c, t = c.currentTime + at, o = c.createOscillator(), g = this.gain(0, out); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); o.start(t); o.stop(t + dur + 0.02); }
  hiss(ft, f0, f1, dur, vol, at = 0, q = 0.8, out = this.sfx) { const c = this.c, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = this.gain(0, out); s.buffer = this.noise; f.type = ft; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); s.start(t, Math.random()); s.stop(t + dur + 0.02); }
  altitude(z, live) { if (!this.c) return; const t = this.c.currentTime; this.windG.gain.setTargetAtTime(live ? 0.10 - 0.055 * z : 0, t, 0.1); this.windF.frequency.setTargetAtTime(950 - 560 * z, t, 0.08); this.engG.gain.setTargetAtTime(live ? 0.16 - 0.09 * z : 0, t, 0.1); if (t > (this.dip || 0)) this.lp.frequency.setTargetAtTime(9000 - 6300 * z, t, 0.08); }
  play(e, G) {
    if (!this.c || !this.on) return; const c = this.c, t = c.currentTime; G.level.sound?.(e, this);
    switch (e.type) {
      case 'shot': if (e.b === 'pierce') { this.tone('sawtooth', e.a ? 900 : 720, 180, 0.09, 0.03); break; } this.k = !this.k; if (this.k) this.tone('square', e.a ? 1250 : 980, 420, 0.05, 0.022); break;
      case 'eshot': if (t - (this.le || 0) > 0.09) { this.le = t; this.tone('triangle', e.a ? 760 : 420, e.a ? 300 : 190, 0.10, 0.09); } break;
      case 'spark': break;
      case 'shift': if (e.a) { this.hiss('highpass', 350, 4200, 0.30, 0.34); this.tone('sine', 260, 640, 0.20, 0.10); } else { this.hiss('lowpass', 4200, 220, 0.28, 0.55); this.tone('sine', 520, 130, 0.22, 0.15); } break;
      case 'slip': { const r = 2 ** (Math.min(e.a - 1, 7) / 12 * 2); if (e.a === 1) { [523, 784, 988, 1319].forEach((f, i) => this.tone('triangle', f, f, 0.55 - i * 0.05, 0.10, i * 0.012)); this.dip = t + 0.22; this.lp.frequency.cancelScheduledValues(t); this.lp.frequency.setTargetAtTime(320, t, 0.015); this.wind.playbackRate.setValueAtTime(0.45, t); this.wind.playbackRate.linearRampToValueAtTime(1, t + 0.35); } else this.tone('triangle', 1319 * r, 1319 * r, 0.18, 0.08); break; }
      case 'kill': case 'gen': case 'boom': case 'dead': case 'bossDead': { const b = e.type === 'kill' ? 1 : e.type === 'boom' ? 0.7 : 1.7; this.hiss('lowpass', 2600, 90, 0.42 * b, 0.42 * Math.min(1.3, b)); this.tone('sine', 150, 34, 0.40 * b, 0.42); break; }
      case 'pop': this.hiss('lowpass', 1800, 200, 0.18, 0.22); break;
      case 'hurt': this.hiss('bandpass', 1500, 200, 0.3, 0.6); this.tone('sawtooth', 300, 60, 0.34, 0.28); break;
      case 'lock': this.tone('square', 1480, 1480, 0.06, 0.05); this.tone('square', 1480, 1480, 0.06, 0.05, 0.13); break;
      case 'charge': this.tone('sawtooth', e.a ? 260 : 780, e.a ? 780 : 260, 0.5, 0.055); break;
      case 'drone': this.tone('square', 330, 110, 0.16, 0.07); break;
      case 'missile': this.hiss('bandpass', 500, 1700, 0.35, 0.2); break;
      case 'alarm': for (let i = 0; i < 4; i++) this.tone('square', i % 2 ? 660 : 880, i % 2 ? 660 : 880, 0.22, 0.10, i * 0.25); break;
      case 'surge': this.hiss('lowpass', 300, 1500, 1.6, 0.6); this.tone('sawtooth', 48, 70, 3.6, 0.16); break;
      case 'laserCharge': this.tone('sine', 180, 1400, 0.8, 0.08); break;
      case 'laser': this.tone('sawtooth', 110, 92, 2.1, 0.10); this.hiss('bandpass', 2600, 1900, 2.1, 0.09, 0, 3); break;
      case 'gate': [659, 988].forEach((f, i) => this.tone('triangle', f, f, 0.16, 0.11, i * 0.07)); break;
      case 'lost': this.tone('square', 900, 420, 0.12, 0.05); break;
      case 'gale': this.hiss('bandpass', 380, 1100, 2.2, 0.5, 0, 1.6); break;
      case 'ready': [659, 880, 1319].forEach((f, i) => this.tone('square', f, f, 0.13, 0.055, i * 0.08)); break;
      case 'pickup': [784, 1047, 1568].forEach((f, i) => this.tone('triangle', f, f, 0.18, 0.12, i * 0.06)); break;
      case 'beam': this.tone('sawtooth', 41, 55, 3, 0.30); this.tone('sawtooth', 82.8, 110, 3, 0.16); this.tone('sine', 220, 330, 3, 0.07); this.hiss('bandpass', 900, 2400, 3, 0.16); break;
      case 'win': [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone('triangle', f, f, 0.9, 0.13, 0.2 + i * 0.13)); break;
      case 'lose': [440, 370, 311, 220].forEach((f, i) => this.tone('triangle', f, f, 0.6, 0.12, 0.3 + i * 0.2)); break;
    }
  }
  tick(act, scene, theme, live) { // 16th-note sequencer, scheduled 0.12 s ahead
    if (!this.c || !live) { if (this.c) this.next = this.c.currentTime + 0.05; return; }
    const c = this.c, boss = !!scene.boss, dry = theme === 'canyon', song = SONGS[theme], len = 60 / (song ? song.bpm[+boss] : boss ? 138 : dry ? 118 : 126) / 4; if (this.next < c.currentTime) this.next = c.currentTime;
    while (this.next < c.currentTime + 0.12) {
      const s = this.step++, i = s % 16, bar = Math.floor(s / 16) % 4, at = this.next - c.currentTime, root = (song ? song.bass[+boss] : dry ? (boss ? [49, 51.91, 49, 46.25] : [49, 49, 51.91, 43.65]) : boss ? [55, 55, 58.27, 51.91] : [55, 43.65, 65.41, 49])[bar], calm = !!scene.calm;
      if (!calm && i % 4 === 0) this.tone('sine', 130, 40, 0.16, 0.55, at, this.mus); if (!calm && i % 8 === 4) this.hiss('bandpass', 1900, 900, 0.13, 0.32, at, 0.7, this.mus); if (i % 2 && act !== 0 && !calm) this.hiss('highpass', 7000, 8000, 0.035, 0.12, at, 0.7, this.mus);
      if ([0, 3, 6, 8, 11, 14].includes(i) || boss && i % 2 === 0) this.tone('sawtooth', root * (i === 14 ? 2 : 1), root, 0.13, 0.26, at, this.mus);
      const arp = (song ? song.arp : dry ? [1, 1.0595, 1.335, 1.5, 2, 1.5, 1.26, 1.0595] : [1, 1.5, 2, 2.4, 3, 2.4, 2, 1.5])[(s >> (act ? 0 : 1)) % 8]; if (act || i % 2 === 0) this.tone('triangle', root * 4 * arp, root * 4 * arp, 0.14, calm ? 0.10 : 0.13, at, this.mus);
      if (i === 0) for (const k of [2, 2.4, 3]) this.tone('sawtooth', root * k, root * k, len * 15, 0.05, at, this.mus); this.next += len;
    }
  }
}
