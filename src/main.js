import { W, T, LOW, HIGH, SLIPS, Game, HP, SCORE, BODY } from './sim.js';
import { createGame } from './guardian.js';
import { Renderer, THEME, SEA_V } from './render.js';
import { Sound, SONGS } from './audio.js';
import level1 from './level1.json';
import level2 from './level2.json';
import masks from './masks.json';
import logoUrl from '../assets/logo.webp';
import wordUrl from '../assets/wordmark.webp';

const $ = id => document.getElementById(id), stage = $('stage'), hud = $('hud'), menu = $('menu');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('strata.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('strata.' + k, JSON.stringify(v)); } catch { /* private mode */ } } };
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const opt = { sound: true, auto: true, dbl: false, left: false, shake: !calm, flash: !calm, fx: true, ...store.get('opt', {}) };
const snd = new Sound(); let R, G, state = 'load', H = 800, acc = 0, last = 0, hintT = 0, shownHints = 0, train = null, count = 0;
// each level keeps its own record; Level I uses the keys of the first release
const LEVELS = [{ ...level1, no: 'I', best: 'best', medalKey: 'medal' }, { ...level2, no: 'II', best: 'best2', medalKey: 'medal2' },
  { name: 'Fronte Polare', theme: 'polar', no: 'III', best: 'best3', medalKey: 'medal3' }, { name: 'Fornace', theme: 'forge', no: 'IV', best: 'best4', medalKey: 'medal4' },
  { name: 'Cittadella del Cielo', theme: 'sky', no: 'V', best: 'best5', medalKey: 'medal5' }]; // the rest of these levels comes with their packs
const BOSS = {
  arconte: { name: "L'ARCONTE BIFASE", win: "L'Arconte è caduto", left: "L'Arconte aveva ancora il", tip: 'Tieni il Cannone per il nucleo del boss.', alarm: ['ONDA TERMICA', 'Sali in quota!'], p1: ['DISTRUGGI I GENERATORI', 'Bassa quota'], enrage: ['NUCLEO CRITICO', 'Cambia quota a ogni ondata'] },
  guardian: { name: 'IL GUARDIANO DELLA DIGA', win: 'Il Guardiano è caduto', left: 'Il Guardiano aveva ancora il', tip: 'Finché il radar è attivo, i missili ti seguono in ogni quota.', alarm: ['LA DIGA CEDE', 'Sali in quota!'], p1: ['DISTRUGGI IL RADAR', 'Alta quota'], p3: ['COLPISCI LE TURBINE', 'Bassa quota, si aprono a turno'], final: ['REATTORE SCOPERTO', 'Colpiscilo dalla quota libera'] },
};
const EDGE = { canyon: '#3fc4dc', polar: '#9a5cff', forge: '#ff5a14', sky: '#6fb4ff' }; // screen edge colour during a level's area hazard
// what the ship runs into on Low, level by level
const SOLID = { sea: ['Isola urtata', 'isole e scogli'], canyon: ['Parete urtata', 'le pareti'], polar: ['Ghiaccio urtato', 'i ghiacci'], forge: ['Roccia urtata', 'le rocce'], sky: ['Piattaforma urtata', 'le piattaforme'] };
let level = LEVELS[0], best = 0, medal = '';
const records = () => { best = store.get(level.best, 0); medal = store.get(level.medalKey, ''); };
$('logo').src = logoUrl; $('word').src = wordUrl;

function fit() {
  const w = document.documentElement.clientWidth, h = document.documentElement.clientHeight; if (state === 'load' || state === 'title') H = Math.max(600, Math.min(870, Math.round(h / w * W)));
  const k = Math.min(w / W, h / H); stage.style.width = W * k + 'px'; stage.style.height = H * k + 'px'; stage.style.setProperty('--u', k + 'px'); R?.resize(W * k, H * k, H);
}
addEventListener('resize', fit);

// ---------- input ----------
const keys = new Set(), touch = { id: null, x: 0, y: 0, tap: 0, tx: 0, ty: 0 };
let pad = {};
const setTouch = on => stage.classList.toggle('touchy', on); setTouch(matchMedia('(pointer:coarse)').matches);
const shift = () => { if (state === 'play') G.in.shift = true; }, heat = () => { if (state !== 'play') return; if (G.p.charge < 100 || G.p.beam > 0) { const b = $('bheat'); b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); if (!train && G.p.beam <= 0) hint('Cannone al ' + Math.round(G.p.charge) + '%', 1.6, 'Ogni colpo assorbito dà +12%'); } else G.in.cannon = true; };
addEventListener('keydown', e => {
  if (e.target.closest?.('input,summary') || e.metaKey || e.ctrlKey) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && state === 'play') e.preventDefault();
  if (e.repeat) return; keys.add(e.code);
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyK' || (e.code === 'Space' && opt.auto)) shift();
  if (e.code === 'KeyE' || e.code === 'KeyL') heat();
  if (e.code === 'KeyP' || e.code === 'Escape') state === 'play' ? pause() : state === 'pause' && resume();
});
addEventListener('keyup', e => keys.delete(e.code));
const cv = $('cv');
cv.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch') setTouch(true); if (state !== 'play') return;
  if (e.button === 2 || touch.id !== null) { shift(); return; } // second finger anywhere, or right click
  try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
  const now = performance.now(); if (opt.dbl && now - touch.tap < 280 && Math.hypot(e.clientX - touch.tx, e.clientY - touch.ty) < 40) { shift(); touch.tap = 0; } else touch.tap = now;
  Object.assign(touch, { id: e.pointerId, x: e.clientX, y: e.clientY, tx: e.clientX, ty: e.clientY });
});
cv.addEventListener('pointermove', e => { if (e.pointerId !== touch.id || state !== 'play') return; const k = W / stage.clientWidth * 1.1; G.in.dx += (e.clientX - touch.x) * k; G.in.dy += (e.clientY - touch.y) * k; touch.x = e.clientX; touch.y = e.clientY; });
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { if (e.pointerId === touch.id) touch.id = null; });
$('bshift').addEventListener('pointerdown', e => { e.preventDefault(); shift(); }); $('bheat').addEventListener('pointerdown', e => { e.preventDefault(); heat(); });
stage.addEventListener('contextmenu', e => e.preventDefault());
// iOS ignores user-scalable=no, so page zoom is refused here too
for (const n of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(n, e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1 || state === 'play') e.preventDefault(); }, { passive: false });
for (const el of [cv, $('bshift'), $('bheat')]) for (const n of ['touchstart', 'touchend']) el.addEventListener(n, e => { if (state === 'play') e.preventDefault(); }, { passive: false });
function readInput(dt) {
  const i = G.in, k = (...c) => c.some(x => keys.has(x)) ? 1 : 0; i.ax = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'); i.ay = k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp'); let fire = k('Space', 'KeyJ');
  const g = [...(navigator.getGamepads?.() || [])].find(Boolean);
  if (g) { const b = n => !!g.buttons[n]?.pressed, dz = v => Math.abs(v) < 0.18 ? 0 : v; i.ax += dz(g.axes[0]) + b(15) - b(14); i.ay += dz(g.axes[1]) + b(13) - b(12); if ((b(4) || b(5)) && !pad.s) shift(); if (b(1) && !pad.h) heat(); if (b(9) && !pad.p) pause(); fire |= b(0); pad = { s: b(4) || b(5), h: b(1), p: b(9) }; }
  // keep the ship clear of the thumb (about 60 px above it)
  if (touch.id !== null && stage.classList.contains('touchy')) { const r = stage.getBoundingClientRect(), q = W / r.width, fx = (touch.x - r.left) * q, fy = (touch.y - r.top) * q; if (Math.abs(fx - G.p.x) < 46 && G.p.y > fy - 60 && G.p.y < fy + 40) i.dy -= 260 * dt; }
  i.fire = opt.auto || !!fire;
}

// ---------- flow ----------
const num = n => n.toLocaleString('en-US'), COLOR = { Bronzo: '#e39a62', Argento: '#d6e2ea', Oro: '#ffcf4d', Asso: '#7fe9ff' }, RANK = ['', 'Bronzo', 'Argento', 'Oro', 'Asso'];
const views = [...document.querySelectorAll('.v')]; let home = 'title';
function view(v) { views.forEach(e => e.classList.toggle('on', e.dataset.v === v)); menu.classList.toggle('title', v === 'title'); menu.scrollTop = 0; if (v !== 'help' && v !== 'opt') home = v; if (v === 'help') help(); document.querySelector('.v.on .big, .v.on .mid')?.focus({ preventScroll: true, focusVisible: false }); }
function show(mode) { state = mode; menu.hidden = mode === 'play'; hud.hidden = mode === 'title' || mode === 'over'; if (mode !== 'play') view(mode); }
function newGame(lv = level) { state = 'title'; fit(); G = createGame({ level: lv, masks: lv.masks || masks, H, seed: Date.now() >>> 0 }); R.tint(lv.theme); R.reset(); acc = 0; hintT = 0; count = 0; $('count').hidden = true; train = null; window.strata = G; window.strataR = R; for (const k in seen) delete seen[k]; for (const id of ['hint', 'msg', 'slip']) $(id).className = ''; $('bskip').hidden = true; stage.classList.remove('focus-shift', 'focus-heat', 'firing'); }
const marks = () => { for (const p of [$('prog'), $('reach').firstElementChild]) { p.querySelectorAll('i').forEach(i => i.remove()); for (const a of level.acts.slice(1, -1)) { const i = document.createElement('i'); i.style.left = a.t / level.bossAt * 100 + '%'; p.append(i); } } };
// art (and from Level III on also rules) of a level, fetched the first time it is chosen; packs share the same free rows of the atlas
const packApi = () => ({ Engine: Game, hp: HP, score: SCORE, shape: BODY, themes: THEME, bosses: BOSS, songs: SONGS, screenVs: SEA_V });
const PACKS = {
  canyon: { url: CANYON_URL, label: 'il Canyon', open: () => window.STRATA_CANYON },
  polar: { url: POLAR_URL, label: 'il Fronte Polare', open: () => window.STRATA_POLAR(packApi()) },
  forge: { url: FORGE_URL, label: 'la Fornace', open: () => window.STRATA_FORGE(packApi()) },
  sky: { url: SKY_URL, label: 'la Cittadella', open: () => window.STRATA_SKY(packApi()) },
}, fetched = {};
const fetchPack = k => fetched[k] ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = PACKS[k].url; s.onload = ok; s.onerror = () => { s.remove(); no(new Error(s.src)); }; document.head.append(s); }).then(PACKS[k].open).catch(e => { delete fetched[k]; throw e; });
async function choose(i) {
  const want = LEVELS[i]; if (want === level && G || $('go').disabled && G) return; let msg = '';
  const src = PACKS[want.theme];
  if (src && R.packName !== want.theme) {
    $('go').disabled = true; $('go').textContent = `Carico ${src.label}…`;
    try { const pk = await fetchPack(want.theme); await R.loadPack(pk); R.packName = want.theme; Object.assign(want, pk.level); }
    catch (e) { console.error(e); msg = 'Il livello non si è caricato: controlla la connessione e riprova.'; }
    $('go').disabled = false;
  }
  if (!msg) { level = want; store.set('level', i); } records(); marks(); $('bossn').textContent = BOSS[level.boss].name; title(); if (msg) $('best').textContent = msg;
}
document.querySelectorAll('[name=lv]').forEach((r, i) => { r.onchange = () => choose(i); });
function title() { newGame(); snd.suspend(); $('lvn').textContent = level.name; document.querySelectorAll('[name=lv]').forEach((r, i) => { r.checked = LEVELS[i] === level; }); $('best').textContent = best ? 'Record ' + num(best) + (medal ? ', medaglia ' + medal : '') : ''; $('go').textContent = 'Decolla'; $('trainn').textContent = store.get('trained', false) ? 'Ripassa Slipstream e Cannone' : 'Prova Slipstream e Cannone Termico'; show('title'); }
function play() { newGame(); shownHints = store.get('trained', false) ? 2 : 0; snd.start(); show('play'); say(level.name, 'Livello ' + level.no); }
function pause() { if (state !== 'play') return; keys.clear(); touch.id = null; count = 0; $('count').hidden = true; show('pause'); snd.suspend(); }
function resume() { show('play'); snd.resume(); count = 1.8; } // short countdown so the thumb can settle
function restart() { train ? training() : play(); }
function over() {
  const o = G.over, rec = G.score > best; if (rec) { best = G.score; store.set(level.best, best); } if (o.win && RANK.indexOf(o.medal) > RANK.indexOf(medal)) { medal = o.medal; store.set(level.medalKey, medal); }
  show('over'); const tx = BOSS[level.boss], bossLeft = G.boss ? G.left : 1, touchy = stage.classList.contains('touchy');
  $('medal').hidden = !o.win; $('medal').className = 'in'; $('reach').hidden = o.win; document.querySelector('.v[data-v=over]').style.setProperty('--mc', COLOR[o.medal] || '#b9d3df');
  $('endt').textContent = o.win ? tx.win : 'Abbattuto'; $('ends').textContent = o.win ? 'Medaglia ' + o.medal : G.boss ? `${tx.left} ${Math.max(1, Math.round(bossLeft * 100))}% di energia` : level.acts[G.act].name + ', ' + Math.floor(G.time / level.bossAt * 100) + '% del percorso';
  $('reach').querySelector('u').style.transform = `scaleX(${Math.min(1, G.time / level.bossAt)})`; $('rec').textContent = rec ? 'Nuovo record' : best ? 'Record ' + num(best) : '';
  const rows = [['Slipstream riusciti', G.slips], ['Nemici abbattuti', G.kills], ['Cannone Termico usato', G.beams + (G.beams === 1 ? ' volta' : ' volte')]]; if (G.boss) rows.push(['Colpi subiti dal boss', G.bossHit ? 'Sì' : 'Nessuno']);
  $('stats').replaceChildren(...rows.flatMap(([a, b]) => { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = a; d.textContent = b; return [t, d]; }));
  $('tip').textContent = !G.beams ? (G.p.charge >= 100 ? 'Il Cannone era carico: ' + (touchy ? 'tocca il pulsante arancione col fulmine.' : 'premi E.') : 'Assorbi 9 colpi cambiando quota per caricare il Cannone Termico.') : !o.win ? (G.slips < 4 ? "Quando l'anello si accende, cambia quota." : tx.tip) : o.medal === 'Asso' ? '' : G.slips < SLIPS ? `Per la medaglia Asso servono ${SLIPS} Slipstream e nessun colpo dal boss.` : G.bossHit ? 'Per la medaglia Asso il boss non deve colpirti.' : '';
  const next = LEVELS[LEVELS.indexOf(level) + 1]; $('next').hidden = !o.win; $('next').textContent = next ? 'Livello ' + next.no : 'Gran finale'; $('again').className = o.win ? 'mid' : 'big';
  const t0 = performance.now(), end = G.score, el = $('total'); (function tick(t) { const k = calm ? 1 : Math.min(1, Math.max(0, (t - t0) / 900)); el.textContent = num(Math.round(end * (1 - (1 - k) ** 3))); if (k < 1 && state === 'over') requestAnimationFrame(tick); })(t0);
}
const HELP = {
  touch: [['<circle cx="25" cy="30" r="9" fill="#7fe9ff"/><path d="M25 4l6 8H19zM4 30l8-6v12zM46 30l-8-6v12z" fill="#dff6ff"/>', 'Trascina', "L'aereo segue il dito e spara da solo."], ['<circle cx="25" cy="25" r="21" fill="#0a2a3a" stroke="#7fe9ff" stroke-width="3"/><path d="M25 11 38 26h-8v11H20V26h-8z" fill="#7fe9ff"/>', 'SHIFT', 'Cambia quota. Va bene anche un secondo dito in qualsiasi punto.'], ['<circle cx="25" cy="25" r="17" fill="none" stroke="#ffe07a" stroke-width="5"/><path d="M25 0c4 5 4 10 0 15-4-5-4-10 0-15z" fill="#ff8a2a"/>', 'Slipstream', "Quando l'anello si accende, cambia quota: assorbi il colpo e carichi il Cannone del 12%."], ['<circle cx="25" cy="25" r="22" fill="#ffb03d"/><path d="M28 9 15 28h8l-3 13 14-19h-8z" fill="#06161f"/>', 'Cannone Termico', 'Al 100% tocca il fulmine: 3 secondi di raggio che colpisce entrambe le quote.'], ['<circle cx="25" cy="25" r="20" fill="none" stroke="#c4f45c" stroke-width="3"/><path d="M25 38V12M21 38 11 17M29 38 39 17" stroke="#c4f45c" stroke-width="5" fill="none"/>', 'Armi', "Abbatti i nemici con l'alone colorato: l'arma nella capsula cambia finché non ti avvicini. La stessa arma sale fino al livello 3, un colpo subito la abbassa."]],
  keys: [['WASD', 'Volo', 'Anche con le frecce o trascinando il mouse.'], ['Spazio', 'Cambio quota', 'Anche Maiusc, K o tasto destro del mouse.'], ['Anello', 'Slipstream', "Quando l'anello si accende, cambia quota: assorbi il colpo e carichi il Cannone del 12%."], ['E', 'Cannone Termico', 'Al 100%: 3 secondi di raggio che colpisce entrambe le quote. Anche L.'], ['Alone', 'Armi', "I nemici con l'alone colorato lasciano una capsula: l'arma cambia finché non ti avvicini. La stessa sale fino al livello 3, un colpo subito la abbassa."], ['P', 'Pausa', 'Anche Esc. Con il fuoco automatico spento, Spazio e J sparano.']] };
function help() { const t = stage.classList.contains('touchy'); $('help').innerHTML = HELP[t ? 'touch' : 'keys'].map(([k, a, b]) => `<li>${t ? `<svg viewBox="0 0 50 50">${k}</svg>` : `<b>${k}</b>`}<div><b>${a}</b><p>${b}</p></div></li>`).join(''); }
// after the last boss: the medals of the whole campaign and the sum of the records
function finale() {
  const all = LEVELS.map(l => ({ ...l, medal: store.get(l.medalKey, ''), score: store.get(l.best, 0) }));
  $('camp').replaceChildren(...all.map(l => { const li = document.createElement('li'), svg = $('medal').firstElementChild.cloneNode(true), t = document.createElement('div'), n = document.createElement('b'), s = document.createElement('small'), v = document.createElement('span'); li.style.setProperty('--mc', COLOR[l.medal] || '#35515f'); n.textContent = l.name; s.textContent = l.medal ? 'Medaglia ' + l.medal : 'Boss da battere'; v.textContent = num(l.score); t.append(n, s); li.append(svg, t, v); return li; }));
  const won = all.filter(l => l.medal).length; $('sum').textContent = num(all.reduce((a, l) => a + l.score, 0)); $('campt').textContent = won === LEVELS.length ? 'Il cielo è libero' : 'La Corona è caduta'; $('camps').textContent = won === LEVELS.length ? 'Hai battuto tutti i boss' : `Boss battuti: ${won} di ${LEVELS.length}`;
  view('finale');
}
async function nextLevel() { const i = LEVELS.indexOf(level) + 1; if (!LEVELS[i]) { finale(); return; } $('next').textContent = 'Carico…'; await choose(i); if (level === LEVELS[i]) play(); }
const DO = { resume, next: nextLevel, restart, title, train: () => training(), back: () => view(home) };
menu.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.do) DO[b.dataset.do](); else if (b.dataset.vTo) view(b.dataset.vTo); });
$('go').onclick = play; $('bpause').onclick = pause; $('bskip').onclick = play;
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }); addEventListener('blur', () => { keys.clear(); });
for (const k in opt) { const c = $('o-' + k); if (!c) continue; c.checked = opt[k]; c.onchange = () => { opt[k] = c.checked; store.set('opt', opt); apply(); }; }
function apply() { snd.mute(opt.sound); stage.classList.toggle('left', opt.left); if (R) { R.shakeOn = +opt.shake; R.flashOn = +opt.flash; R.fxOn = +opt.fx; } }

// ---------- training: four short steps, no damage kept, no score saved ----------
const DRILL = { training: true, name: 'Addestramento', acts: [{ t: 0, name: 'Addestramento', land: [0, 1], gap: 420 }], waves: [] };
function training() { newGame(DRILL); train = { step: 0, t: 0, moved: 0, n: 0, x: G.p.x, y: G.p.y, layer: G.p.layer, done: 0 }; snd.start(); show('play'); $('bskip').hidden = false; }
function drill(dt) {
  const p = G.p, t = train, touchy = stage.classList.contains('touchy'); t.t += dt; p.shield = 100; if (t.step < 3) p.charge = Math.min(p.charge, 88);
  const ask = (a, b) => hint(a, 0.2, b), next = () => { t.done = 1.1; t.t = 0; hint('Bene!', 1.1, '', true); stage.classList.remove('focus-shift', 'focus-heat'); snd.play({ type: 'pickup' }, G); };
  if (t.done > 0) { hintT = 1; if ((t.done -= dt) <= 0) { hintT = 0; t.step++; t.n = 0; t.t = 0; G.eb.clear(); } return; }
  if (t.step === 0) { t.moved += Math.hypot(p.x - t.x, p.y - t.y); t.x = p.x; t.y = p.y; ask(touchy ? "Trascina il dito: l'aereo ti segue" : 'Vola con WASD o le frecce', 'Spara da solo'); if (t.moved > 220) next(); }
  else if (t.step === 1) { stage.classList.add('focus-shift'); if (p.layer !== t.layer) { t.layer = p.layer; t.n++; } ask(p.layer === LOW ? (touchy ? 'Tocca SHIFT per salire' : 'Premi Spazio per salire') : (touchy ? 'Tocca SHIFT per scendere' : 'Premi Spazio per scendere'), p.layer === LOW ? 'In bassa quota la combo cresce' : 'In alta quota la combo si ferma'); if (t.n >= 2) next(); }
  else if (t.step === 2) {
    if (!t.on) { t.on = true; t.base = G.slips; } stage.classList.toggle('focus-shift', p.window);
    if ((t.n -= dt) <= 0) { t.n = 2.2; for (const o of [-16, 0, 16]) G.shoot(p.x + o, p.y - 230, Math.PI / 2, 120, p.layer); }
    ask(touchy ? "Quando l'anello si accende, tocca SHIFT" : "Quando l'anello si accende, premi Spazio", `Assorbi i colpi: ${Math.min(2, G.slips - t.base)} di 2`); if (G.slips - t.base >= 2) next();
  } else if (t.step === 3) {
    if (!t.set) { t.set = true; p.charge = 100; for (const [type, x, l] of [['corvette', p.x < 200 ? 250 : 150, LOW], ['corvette', p.x < 200 ? 150 : 250, LOW], ['drone', 200, HIGH]]) { const e = G.make({ type, x, layer: l }); if (e) { e.y = -20; e.hp = 60; } } R.on({ type: 'ready' }, G); snd.play({ type: 'ready' }, G); }
    if (p.beam <= 0 && G.beams === 0) { p.charge = 100; stage.classList.add('focus-heat'); ask(touchy ? 'Cannone carico: tocca il fulmine' : 'Cannone carico: premi E', 'Colpisce le due quote insieme e cancella i colpi'); } else { stage.classList.remove('focus-heat'); hint('Muoviti: il raggio ti segue', 0.2); }
    if (G.beams > 0 && p.beam <= 0) { t.step = 4; t.t = 0; store.set('trained', true); G.eb.clear(); hint('Sei pronto', 2, 'Si parte per il Livello ' + level.no, true); }
  } else if (t.t > 2) play();
}

// ---------- HUD ----------
const ARMS = { fan: 'Ventaglio', pierce: 'Perforante', seek: 'Inseguitore' }, TINT = { fan: '#c4f45c', pierce: '#a9ccff', seek: '#6df5cb' };
const seen = {}, put = (id, v) => { if (seen[id] !== v) { seen[id] = v; $(id).textContent = v; } }, fill = (el, v) => { v = Math.round(Math.max(0, Math.min(1, v)) * 200) / 200; if (el._v !== v) { el._v = v; el.style.transform = `scaleX(${v})`; } }, cls = (n, on) => { if (seen['.' + n] !== on) { seen['.' + n] = on; stage.classList.toggle(n, on); } };
const heatU = $('heatbar').firstElementChild, shU = $('shbar').firstElementChild, slU = $('slbar').firstElementChild, prU = $('prog').firstElementChild, pips = [...$('pips').children];
const pops = Array.from({ length: 6 }, () => $('pops').appendChild(document.createElement('span'))); let popN = 0;
const again = (el, c) => { el.className = ''; void el.offsetWidth; el.className = c; };
function pop(x, y, t, c) { const e = pops[popN++ % 6], k = stage.clientWidth / W; e.textContent = t; e.style.cssText = `left:${Math.max(34, Math.min(366, x)) * k}px;top:${Math.max(118, y) * k}px;color:${c}`; again(e, 'go'); }
function say(t, sub = '', warn = false) { const m = $('msg'); m.textContent = t; if (sub) { const s = document.createElement('small'); s.textContent = sub; m.append(s); } again(m, warn ? 'show warn' : 'show'); }
function hint(t, s = 4, sub = '', ok = false) { const key = t + sub; if (seen.hint !== key) { seen.hint = key; $('hint').textContent = t; if (sub) { const e = document.createElement('small'); e.textContent = sub; $('hint').append(e); } } $('hint').className = ok ? 'show ok' : 'show'; hintT = s; }
function drawHud(dt) {
  const p = G.p, B = G.boss, low = p.layer === LOW, touchy = stage.classList.contains('touchy'), ready = p.charge >= 100 && p.beam <= 0, pc = Math.floor(p.charge);
  put('score', num(G.score)); put('combo', 'x' + G.mult.toFixed(1)); const tr = low && G.mult < 5 ? 't-up' : !low && p.highT > 3 && G.mult > 1 ? 't-dn' : 't-eq'; if (seen.tr !== tr) { seen.tr = tr; $('trend').setAttribute('class', tr); }
  cls('now', p.window); cls('low', low); cls('high', !low); cls('ready', ready); cls('firing', p.beam > 0);
  put('heat', pc + '%'); fill(heatU, p.charge / 100); put('heatst', p.beam > 0 ? 'FIRING' : ready ? (touchy ? 'READY' : 'READY, PRESS E') : 'CHARGING'); put('heatn', p.beam > 0 ? p.beam.toFixed(1) : ready ? 'FUOCO' : pc + '%'); if (seen.ch !== pc) { seen.ch = pc; $('bheat').style.setProperty('--ch', pc); }
  put('shield', Math.round(p.shield) + '%'); fill(shU, p.shield / 100); cls('hurt', p.shield < 1); const n = Math.ceil(p.shield / 34); if (seen.n !== n) { seen.n = n; pips.forEach((s, i) => s.classList.toggle('off', i >= n)); }
  if (seen.arm !== p.weapon) { seen.arm = p.weapon; $('arm').hidden = p.weapon === 'base'; $('arm').style.color = TINT[p.weapon] || ''; $('armn').textContent = ARMS[p.weapon] || ''; $('armi').setAttribute('href', '#i-' + p.weapon); }
  if (seen.alv !== p.lv) { seen.alv = p.lv; $('arm').dataset.lv = p.lv; }
  put('slipst', G.slipT > 0 ? 'SLIPSTREAM x1.5' : p.trans > 0 || p.cd > 0 ? 'SLIPSTREAM' : 'SLIPSTREAM READY'); fill(slU, G.slipT > 0 ? G.slipT / T.slipBonus : 0);
  const bossOn = !!B && B.st !== 'enter'; if (seen.b !== bossOn) { seen.b = bossOn; $('boss').hidden = !bossOn; } const pr = !bossOn && !train; if (seen.pr !== pr) { seen.pr = pr; $('prog').hidden = !pr; } if (pr) fill(prU, G.time / level.bossAt); if (bossOn) G.bars().forEach((v, i) => fill($(['g0', 'g2', 'g1'][i]), v));
  const S = G.surge || G.aurora || G.ash || G.memory || G.storm, e = $('edge'), w = S ? (S.t < 0 ? 0.55 + 0.35 * Math.sin(S.t * 14) : 0.5) : Math.min(0.8, R.red || 0); if (S || R.red > 0 || e._on) { e.style.setProperty('--c', S ? (EDGE[level.theme] || '#ff5a14') : '#d8102e'); e.style.opacity = w; e._on = w > 0; }
  if (hintT > 0 && (hintT -= dt) <= 0) { $('hint').className = ''; seen.hint = ''; }
  if (train) return;
  // the first full charge stays on screen until it is used
  if (ready && !G.beams && G.surge === null) { if (hintT <= 0.2) hint(touchy ? 'Cannone carico: tocca il fulmine' : 'Cannone carico: premi E', 0.2); stage.classList.add('focus-heat'); } else if (stage.classList.contains('focus-heat')) stage.classList.remove('focus-heat');
  if (shownHints === 0 && G.time > 2.4 && hintT <= 0) { shownHints = 1; hint(touchy ? 'Trascina per volare' : 'WASD o frecce per volare', 3); }
  if (shownHints === 1 && G.time > 6.2 && hintT <= 0) { shownHints = 2; hint(touchy ? 'Anello acceso: tocca SHIFT' : opt.auto ? 'Anello acceso: premi Spazio' : 'Anello acceso: premi Maiusc', 6); }
}
function events() {
  for (const e of G.events) {
    R.on(e, G); snd.play(e, G); level.on?.(e, G, { msg: say, hint, pop });
    if (e.type === 'act') say(level.acts[e.a].name); else if (e.type === 'alarm') say(...BOSS[level.boss].alarm, true); else if (e.type === 'gale') say('TEMPESTA', 'Scendi in bassa quota!', true);
    else if (e.type === 'missile' && level.boss === 'guardian' && !G.boss && !G.told) { G.told = 1; hint('Missili guidati: cambia quota', 5, 'Perdono l\'aggancio, oppure li assorbi'); }
    else if (e.type === 'radar') { if (!G.radars) hint('Radar in alta quota: abbattilo', 5, 'Finché è attivo i missili ti seguono ovunque'); G.radars = 1; }
    else if (e.type === 'dam') { if (!G.dams) hint('Diga in arrivo: sali in quota', 5, 'Oppure passa dalla chiusa al centro: vale di più'); G.dams = 1; } else if (e.type === 'gate') pop(e.x, e.y - 50, 'Chiusa +' + num(e.a), '#8dffb0'); else if (e.type === 'lost') pop(e.x, e.y, 'Aggancio perso', '#b9fff0');
    else if (e.type === 'points') pop(e.x, e.y, '+' + num(e.a), '#fff'); else if (e.type === 'pickup') pop(G.p.x, G.p.y - 60, ARMS[e.a] ? (!e.b ? 'Cannone +10%' : ARMS[e.a] + (e.b > 1 ? ' livello ' + e.b : '')) : e.a === 'core' ? 'Cannone +35%' : 'Scudo +15%', e.a === 'core' || (ARMS[e.a] && !e.b) ? '#ffc65a' : TINT[e.a] || '#9feaff');
    else if (e.type === 'disarm') pop(e.x, e.y - 60, e.a === 'base' ? 'Arma persa' : 'Arma livello ' + e.b, '#ff8d76');
    else if (e.type === 'phase' && BOSS[level.boss][e.a]) { if (e.a === 'p1' && level.boss === 'arconte' && G.boss.core < T.coreHp) say('GENERATORI RIATTIVATI', 'Bassa quota'); else say(...BOSS[level.boss][e.a], e.a === 'enrage' || e.a === 'final'); }
    else if (e.type === 'crash') { const [what, all] = SOLID[level.theme] || SOLID.sea; pop(e.x, e.y - 76, what, '#ff8d76'); if (!G.crashed) hint(what, 5, `In bassa quota evita ${all}, oppure sali`); G.crashed = 1; }
    else if (e.type === 'slip') { const s = $('slip'), k = stage.clientWidth / W; s.textContent = 'SLIPSTREAM' + (e.a > 1 ? ' x' + e.a : '') + ' +' + e.a * T.slipCharge + '%'; s.style.left = Math.min(G.p.x + 44, 256) * k + 'px'; s.style.top = (G.p.y - 40) * k + 'px'; if (e.a === 1) { again(s, 'show'); if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(14); } }
  }
  G.events.length = 0;
}

// ---------- loop: fixed 120 Hz simulation ----------
const STEP = 1 / 120;
function frame(ts) {
  requestAnimationFrame(frame); const dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts; if (state === 'load') return;
  let sim = 0;
  if (state === 'play' && count > 0) { count -= dt; const n = Math.ceil(count / 0.6); $('count').hidden = count <= 0; put('count', String(Math.max(1, n))); R.draw(G, 0, 0); return; }
  if (state === 'play' || state === 'over') { readInput(dt); acc += dt; while (acc >= STEP) { G.step(STEP); acc -= STEP; sim += STEP; } events(); if (G.hs > 0) sim *= T.hitstopScale; if (state === 'play') { if (train) drill(dt); drawHud(dt); if (G.over && G.over.t > 1.5) over(); } }
  else if (state === 'title') { G.scrollWorld(dt); G.p.dead = true; sim = dt; }
  snd.altitude(G.p.z, state === 'play' && !G.over); snd.tick(G.act, G.scene, G.level.theme, state === 'play' && !G.over);
  R.draw(G, state === 'pause' ? 0 : dt, sim);
}
(async () => {
  fit(); view('title');
  try { R = new Renderer(cv); await R.load(); } catch (e) { $('go').hidden = true; document.querySelector('[data-do=train]').hidden = true; $('best').textContent = 'Questo dispositivo non supporta WebGL 2, necessario per il gioco.'; console.error(e); return; }
  $('go').disabled = false; apply(); await choose(LEVELS[store.get('level', 0)] ? store.get('level', 0) : 0); requestAnimationFrame(frame);
})();
