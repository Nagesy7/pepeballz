// Vanilla JS canvas action RPG. Original IP. Display title comes from config.js (GAME_TITLE).
import * as RN from './runs.js';
import * as C from './core.js';
import * as K from './kibble.js';
import { Audio8 } from './audio.js';
import { buildArt } from './art.js';
import { buildWorld, huntSpots, TILE } from './world.js';
import { shibaSprite } from './inu/sprite.js';
import { heroFrame, STAGES, FORM_W, FORM_H } from './forms.js';
import { drawText, measure } from './font.js';
import { GAME_TITLE, GAME_SUBTITLE, GAME_FULL_TITLE } from './config.js';
import * as DY from './daily.js';
import * as FD from './feed.js';
import * as PW from './powers.js'; import * as GP from './gamepad.js';
import * as ST from './settings.js';
import * as SH from './shop.js';
import * as GD from './guide.js';
import * as TU from './tutorial.js';
import * as TC from './touch.js';
import * as MG from './minigames.js'; import * as Q from './quests.js'; import * as CH2 from './chapter2.js';
import { createAmbient, createPerf, nightFactor } from './ambient.js';
document.title = GAME_FULL_TITLE;
{ const a = document.getElementById('vaultLink'); if (a) { a.href = K.VAULT_URL; a.innerHTML = `<b>${K.VAULT_NAME}</b> ${K.VAULT_SHORT} <u>View on Solscan ↗</u>`; a.title = K.OWNER_WALLET; } }
// Shop link + run-end nudge: real DOM <a>/<button>s laid over their canvas menu rows (the pixel font has no emoji, and taps/clicks
// need a real link). Keyboard/gamepad pick the same rows in the canvas menu, which click these elements. New tab, rel=noopener.
const $id = (i) => document.getElementById(i);
{ const sl = $id('shopLink'), ns = $id('nudgeShop'), nn = $id('nudgeNo'), nt = $id('shopNudgeText');
  if (sl) { sl.href = SH.SHOP_URL; sl.textContent = SH.COPY.shop; sl.title = SH.COPY.shopTitle; sl.addEventListener('click', () => SH.trackPaidLink('shop', 'menu')); }
  if (ns) { ns.href = SH.NUDGE_SHOP_URL; ns.textContent = SH.COPY.nudgeYes; ns.title = SH.COPY.shopTitle; ns.addEventListener('click', () => { SH.trackPaidLink('shop', 'results'); SH.markNudge(sessionStorage, 'clicked'); hideNudge(); }); }
  if (nn) { nn.textContent = SH.COPY.nudgeNo; nn.addEventListener('click', () => { SH.markNudge(sessionStorage, 'dismissed'); hideNudge(); }); }
  if (nt) nt.textContent = SH.COPY.nudge; }
function hideNudge() { const m = G.menu; if (!m?.nudge) return; m.nudge = false; const n = (typeof m.items === 'function' ? m.items() : m.items).length; m.sel = Math.min(m.sel, n - 1); }

// ---- first-run power guide (tooltips + menu badge) ----
const guideEls = () => ({ tip: $id('guideTip'), title: $id('guideTitle'), body: $id('guideBody'), ok: $id('guideOk'), skip: $id('guideSkip'), menu: $id('menuBtn') });
function syncGuideBadge() {
  const on = G.mode === 'story' && GD.badgeOn(STORE);
  guideEls().menu?.classList.toggle('guide-badge', !!on);
  return on;
}
function hideGuideTip() {
  const { tip } = guideEls(); if (!tip) return;
  tip.classList.remove('on'); tip.hidden = true; G.guide = null;
}
function showGuideTip(id) {
  if (G.mode !== 'story' || G.state !== 'play') return false; // story only; never mid prize-run
  if (G.guide?.id === id) return true;
  if (GD.seen(STORE, id)) return false;
  const tip = GD.tipFor(id), els = guideEls(); if (!els.tip) return false;
  els.title.textContent = tip.title; els.body.textContent = tip.body;
  els.ok.textContent = GD.COPY.ok; els.skip.textContent = GD.COPY.skip;
  els.tip.hidden = false; els.tip.classList.add('on'); G.guide = { id }; G.menu = null; // pause: no combat under the tip
  Audio8.sfx('select'); return true;
}
function dismissGuide(skip) {
  const id = G.guide?.id; if (!id) return;
  if (skip) GD.skipAll(STORE); else GD.markSeen(STORE, id);
  hideGuideTip(); syncGuideBadge();
}
function queueGuide(id) { // show now if safe, else wait until between actions (no menu/dialog/boss fight)
  if (G.mode !== 'story' || GD.seen(STORE, id) || G.guide) return; // never queue in Hunt/Boss Rush/Tourney
  G.guideQ = id;
}
function flushGuideQueue() {
  const id = G.guideQ; if (!id || G.tut || G.guide || G.menu || G.dialog || G.state !== 'play' || G.mode !== 'story') return;
  // avoid popping over a live boss intro / active boss fight mid-hop; banners are fine (we pause under the tip)
  if (G.boss && G.boss.st !== 'down') return;
  G.guideQ = null; showGuideTip(id);
}
function onUpgradeAvailable() {
  if (G.mode !== 'story' || !G.p) return;
  if (GD.hasAffordableUpgrade(G.p)) { GD.setBadge(STORE, true); syncGuideBadge(); }
}
function maybeGuideUpgrades(leveled) {
  if (G.mode !== 'story' || !G.p) return;
  onUpgradeAvailable();
  if (GD.shouldOfferUpgrades(STORE, G.p, { leveled: !!leveled })) queueGuide('upgrades');
}
function maybeGuideCollar(fromTier, toTier) {
  if (G.mode !== 'story') return;
  if (GD.shouldOfferCollar(STORE, fromTier, toTier)) queueGuide('collar');
}
{ const els = guideEls();
  els.ok?.addEventListener('click', (e) => { e.preventDefault(); dismissGuide(false); });
  els.skip?.addEventListener('click', (e) => { e.preventDefault(); dismissGuide(true); }); }

// ---- first-3-minutes tutorial (coach card; story mode only; once per device; skippable) ----
const coachEls = () => ({ box: $id('coach'), step: $id('coachStep'), title: $id('coachTitle'), body: $id('coachBody'), next: $id('coachNext'), skip: $id('coachSkip') });
const inputKind = () => (padOn() ? 'pad' : document.body.classList.contains('touch') ? 'touch' : 'keys');
function hideCoach() { const { box } = coachEls(); if (!box) return; box.classList.remove('on'); box.hidden = true; G.coachKey = ''; }
function startTutorial() { // called from the title menu's New Game only (never Continue, never prize runs)
  if (G.mode !== 'story' || !TU.shouldStart(STORE)) return false;
  G.tut = TU.create(); G.tutPos = null; return true;
}
function endTutorial(skipped) {
  if (!G.tut) return; TU.markDone(STORE); G.tut = null; hideCoach();
  toast(skipped ? TU.COPY.skipped : TU.COPY.done, skipped ? 2 : 4.5); if (!skipped) Audio8.sfx('level');
}
const tutNote = (ev, n = 1) => { if (G.tut && G.mode === 'story') TU.note(G.tut, ev, n); };
function syncCoach() {
  const t = G.tut, els = coachEls(); if (!els.box) return;
  const show = !!t && G.mode === 'story' && G.state === 'play' && !G.menu && !G.dialog && !G.guide && !G.fadeTo && !G.boss;
  if (!show) { if (els.box.classList.contains('on')) { els.box.classList.remove('on'); els.box.hidden = true; } return; }
  const kind = inputKind(), step = TU.current(t), key = step + '|' + kind + '|' + (PAD.kind || '');
  if (key !== G.coachKey) { G.coachKey = key; const gl = GP.GLYPHS[PAD.kind || 'generic'];
    els.step.textContent = `${t.i + 1}/${TU.STEPS.length}`; els.title.textContent = TU.COPY.steps[step].title; els.body.textContent = TU.text(step, kind, gl);
    els.next.textContent = t.i === TU.STEPS.length - 1 ? 'Done' : TU.COPY.next; els.skip.textContent = TU.COPY.skip + (kind === 'keys' ? ' (T)' : ''); }
  els.box.hidden = false; els.box.classList.add('on');
}
function updateTutorial(dt) {
  const t = G.tut; if (!t) return;
  if (G.mode !== 'story') { G.tut = null; hideCoach(); return; }
  if (G.state !== 'play' || G.menu || G.dialog || G.guide) { G.tutPos = null; return; }
  if (pressed.tut) return endTutorial(true);
  if (G.tutPos) { const d = Math.hypot(pl.x - G.tutPos.x, pl.y - G.tutPos.y); if (d > 0 && d < 40) tutNote('move', d); } G.tutPos = { x: pl.x, y: pl.y };
  const r = TU.step(t, dt); if (r === 'finish') endTutorial(false); else if (r === 'next') Audio8.sfx('select');
}
{ const els = coachEls();
  els.next?.addEventListener('click', (e) => { e.preventDefault(); if (G.tut && TU.advance(G.tut) === 'finish') endTutorial(false); else syncCoach(); });
  els.skip?.addEventListener('click', (e) => { e.preventDefault(); endTutorial(true); }); }

const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const A = buildArt(), W = buildWorld();
const DIRS = ['down', 'up', 'left', 'right'], DV = [[0, 1], [0, -1], [-1, 0], [1, 0]];
const HERO_EQ = { hoodie: { top: 'hoodie_maroon', bottom: 'jeans_ripped', feet: 'sneakers_red' } };
let VW = 400, VH = 240, SCALE = 2, DPR = 1;

// ---------------- input ----------------
const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  KeyJ: 'atk', KeyZ: 'atk', KeyK: 'blast', KeyX: 'blast', KeyL: 'charge', KeyC: 'charge', Space: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash',
  KeyQ: 'ascend', KeyV: 'ascend', Enter: 'menu', Escape: 'back', KeyM: 'mute', KeyE: 'power', KeyB: 'power', KeyR: 'swap', KeyT: 'tut', KeyP: 'quest', KeyN: 'map' };
const held = {}, pressed = {}; const stick = { x: 0, y: 0 };
const press = (a) => { if (!held[a]) pressed[a] = true; held[a] = true; Audio8.unlock(); };
const release = (a) => { held[a] = false; };
const kbHeld = {}; // keyboard-held actions, so a pad release never cancels a key that is still down (and vice versa)
addEventListener('keydown', (e) => { const a = KEYMAP[e.code]; if (a) { e.preventDefault(); kbHeld[a] = true; PAD.active = false; press(a); } });
addEventListener('keyup', (e) => { const a = KEYMAP[e.code]; if (a) { kbHeld[a] = false; if (!PAD.held[a]) release(a); } });
addEventListener('blur', () => { for (const k in held) held[k] = false; for (const k in kbHeld) kbHeld[k] = false; resetTouch(); });
const ok = () => pressed.atk || pressed.menu || pressed.dash, back = () => pressed.blast || pressed.back;
function moveVec() {
  let x = (held.right ? 1 : 0) - (held.left ? 1 : 0) + stick.x + padStick.x, y = (held.down ? 1 : 0) - (held.up ? 1 : 0) + stick.y + padStick.y;
  const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } return [x, y];
}
// menu navigation repeat from stick or keys
let navCD = 0; function nav(dt) {
  navCD -= dt; const [, y] = moveVec(); let d = 0;
  if (pressed.up) d = -1; else if (pressed.down) d = 1; else if (Math.abs(y) > 0.6 && navCD <= 0) d = Math.sign(y);
  if (d) navCD = 0.22; if (Math.abs(y) < 0.3 && !held.up && !held.down) navCD = 0; return d;
}
function navX() { const [x] = moveVec(); if (pressed.left) { navCD = 0.3; return -1; } if (pressed.right) { navCD = 0.3; return 1; } if (held.left || held.right) return 0; if (Math.abs(x) > 0.7 && navCD <= 0) { navCD = 0.25; return Math.sign(x); } return 0; }
// ---------------- gamepad (standard mapping, see src/gamepad.js) ----------------
// Polled once per frame only while a pad is connected. Pads drive the same actions as keys: same speed, same cooldowns,
// one action per physical press (no turbo / auto-fire / aim assist), so prize runs stay identical for every input.
const PAD = { idx: -1, id: '', kind: null, active: false, held: {}, ctx: null, startPrev: false, edges: GP.createEdges() }; const padStick = { x: 0, y: 0 };
const padMenuCtx = () => !!(G.menu || G.dialog || G.state !== 'play');
const padOn = () => PAD.idx >= 0 && PAD.active;
function padReleaseAll() { for (const a in PAD.held) if (!kbHeld[a]) release(a); PAD.held = {}; PAD.edges = GP.createEdges(); padStick.x = padStick.y = 0; }
function padConnect(p) { const fresh = PAD.id !== p.id || PAD.idx < 0; PAD.idx = p.index; PAD.id = p.id; PAD.kind = GP.padKind(p.id); PAD.active = true; PAD.startPrev = true;
  if (fresh) { toast(`${GP.KIND_NAME[PAD.kind]} controller connected  {a}attack {b}dodge {x}power {y}howl {st}menu`, 4.5); Audio8.sfx('select'); }
  G.pad = { kind: PAD.kind, id: PAD.id, index: PAD.idx }; }
function padDisconnect() { if (PAD.idx < 0) return; const name = GP.KIND_NAME[PAD.kind] || 'Gamepad'; padReleaseAll(); PAD.idx = -1; PAD.active = false; PAD.id = ''; G.pad = null;
  toast(`${name} controller disconnected`, 2.5); Audio8.sfx('blip'); }
function padStart() { Audio8.unlock();
  const m = G.menu; if (m && !G.dialog) { if (m.titleScreen) { pressed.menu = true; return; } // title: Start = start / confirm
    if (m.noBack) return; // end screens need a deliberate A / Cross choice
    Audio8.sfx('blip'); if (G.state === 'play') G.menu = null; else closeMenu(); return; } // in play: close all menus (resume); title sub-menus: one level back
  pressed.menu = true; } // play: pause; dialogs: advance
function pollPad() {
  if (PAD.idx < 0 || !navigator.getGamepads) return; let list; try { list = navigator.getGamepads(); } catch { return; }
  let p = list?.[PAD.idx]; if (!p || p.connected === false) { p = GP.firstPad(list); if (!p) return padDisconnect(); padConnect(p); }
  const ctx = padMenuCtx(), r = GP.readPad(p, { menu: ctx, deadzone: SET.padDeadzone ?? GP.DEFAULT_DEADZONE });
  padStick.x = r.stick[0]; padStick.y = r.stick[1]; if (r.any) { if (!PAD.active) PAD.active = true; Audio8.unlock(); }
  const { pressed: pe, released: re } = PAD.edges(r.held);
  for (const a in re) if (!kbHeld[a]) release(a);
  if (ctx === PAD.ctx) for (const a in pe) press(a); // a button still held across a menu<->play switch never fires the other context's action
  else for (const a in pe) held[a] = true;
  PAD.ctx = ctx; PAD.held = r.held;
  if (r.start && !PAD.startPrev) padStart(); PAD.startPrev = r.start;
}
addEventListener('gamepadconnected', (e) => { if (PAD.idx < 0 && e.gamepad) padConnect(e.gamepad); });
addEventListener('gamepaddisconnected', (e) => { if (e.gamepad?.index !== PAD.idx) return; const other = GP.firstPad([...(navigator.getGamepads?.() || [])].filter((q) => q && q.index !== PAD.idx));
  if (other) { padReleaseAll(); padConnect(other); } else padDisconnect(); });
// fallback scan for pads whose connect event was missed (desktop only, every 2s, stops once a pad is found)
setInterval(() => { if (PAD.idx >= 0 || document.hidden || document.body.classList.contains('touch') || !navigator.getGamepads) return; try { const p = GP.firstPad(navigator.getGamepads()); if (p) padConnect(p); } catch {} }, 2000);
addEventListener('pointerdown', () => { PAD.active = false; }, { capture: true, passive: true });

// touch: thumb stick + buttons (DOM overlay)
const touchUI = document.getElementById('touch');
let resetTouch = () => {}; // set by setupTouch: drops every held touch input (stick + buttons)
function setupTouch() {
  const base = document.getElementById('stick'), knob = document.getElementById('knob'); let sid = null; const btnHeld = new Map(); // pointerId -> button
  const upd = (e) => { const r = base.getBoundingClientRect(), R = r.width / 2, k = r.width / (base.offsetWidth || r.width); // k: CSS scale on short phones
    const v = TC.stickVec(e.clientX - (r.left + R), e.clientY - (r.top + R), R); knob.style.transform = `translate(${v.knobX / k}px,${v.knobY / k}px)`; stick.x = v.x; stick.y = v.y; };
  base.addEventListener('pointerdown', (e) => { if (sid !== null && base.hasPointerCapture?.(sid)) return; // a second finger on the stick is ignored
    sid = e.pointerId; try { base.setPointerCapture(sid); } catch {} upd(e); Audio8.unlock(); e.preventDefault(); });
  base.addEventListener('pointermove', (e) => { if (e.pointerId === sid) upd(e); });
  const end = (e) => { if (e.pointerId !== sid) return; sid = null; stick.x = stick.y = 0; knob.style.transform = ''; };
  base.addEventListener('pointerup', end); base.addEventListener('pointercancel', end); base.addEventListener('lostpointercapture', end);
  for (const b of document.querySelectorAll('[data-act]')) { const a = b.dataset.act;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch {} btnHeld.set(e.pointerId, b); b.classList.add('on'); press(a); if (navigator.vibrate) try { navigator.vibrate(a === 'atk' ? 6 : 10); } catch {} });
    const up = (e) => { if (e?.pointerId != null) btnHeld.delete(e.pointerId); if ([...btnHeld.values()].includes(b)) return; b.classList.remove('on'); if (!kbHeld[a] && !PAD.held[a]) release(a); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up); }
  // stuck-input guard: if the page loses focus / is hidden / rotates / the OS cancels the touches, no finger is down any more
  resetTouch = () => { sid = null; stick.x = stick.y = 0; knob.style.transform = ''; btnHeld.clear();
    for (const b of document.querySelectorAll('[data-act]')) { b.classList.remove('on'); const a = b.dataset.act; if (!kbHeld[a] && !PAD.held[a]) release(a); } };
  addEventListener('pagehide', resetTouch); addEventListener('orientationchange', resetTouch);
  document.addEventListener('touchcancel', (e) => { if (!e.touches || e.touches.length === 0) resetTouch(); }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) resetTouch(); });
  addEventListener('touchstart', () => document.body.classList.add('touch'), { passive: true, once: true });
  if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
  for (const ev of ['touchmove', 'gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
}
setupTouch();

// ---------------- sizing: crisp integer scale ----------------
function resize() {
  // DPR cap 3 (was 2): on 3x phones a 2x backing store was CSS-stretched 1.5x => uneven pixel columns that shimmer while scrolling.
  DPR = Math.min(3, window.devicePixelRatio || 1); const r = cv.getBoundingClientRect(); const w = Math.round(r.width * DPR), h = Math.round(r.height * DPR);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } // resetting width clears the canvas: only on a real size change
  SCALE = Math.max(1, Math.floor(Math.min(w, h) / 230)); VW = Math.ceil(w / SCALE); VH = Math.ceil(h / SCALE);
  ctx.imageSmoothingEnabled = false;
}
addEventListener('resize', resize); new ResizeObserver(resize).observe(cv);

// ---------------- game state ----------------
const G = { state: 'title', t: 0, p: null, net: {}, area: null, enemies: [], shots: [], parts: [], floats: [], cam: { x: 0, y: 0 }, shake: 0,
  dialog: null, menu: null, boss: null, fade: 0, fadeTo: null, banner: null, mode: 'story', run: null, hunt: null, wallet: null, holdU: 0, toast: null };
window.__pb = G; G.C = C; G.K = K; G.DY = DY; G.FD = FD; G.PW = PW;
const pl = { x: 0, y: 0, dir: 0, walk: 0, moving: false, atk: 0, combo: 0, comboT: 0, hitDone: false, dash: 0, dashCD: 0, inv: 0, charge: false, chargeT: 0, ascend: false, kx: 0, ky: 0, blastCD: 0, flash: 0 };
pl.stage = 0; pl.beamT = 0; Object.defineProperty(pl, 'ascend', { get: () => pl.stage > 0, set: (v) => { if (!v) pl.stage = 0; else if (!pl.stage) pl.stage = 1; } });
G.pl = pl;
const STORE = (() => { try { localStorage.setItem('_t', 1); return localStorage; } catch { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); } }; } })();
const NET_KEY = K.DEMO ? 'pepeballz.demo.net.v1' : 'pepeballz.net.v1'; // demo progress never leaks into real mode
function loadNet() { try { G.root = JSON.parse(STORE.getItem(NET_KEY)) || {}; } catch { G.root = {}; } G.net = K.ensureNet(G.root); G.net.wallet ||= {}; }
const saveNet = () => STORE.setItem(NET_KEY, JSON.stringify(G.root));
loadNet();
// settings (sound / volume / ambience / feel) persist under their own key; old saves untouched
const SET = ST.load(STORE); G.settings = SET;
// Assist mode (story only): slower foes + softer hits. Always off in Hunt, Boss Rush, Tourney (prize modes keep identical scoring); daily progress pauses while on.
const ASSIST = { slow: 0.7, dmg: 0.6 }; const assistOn = () => !!SET.assist && G.mode === 'story'; G.assistOn = assistOn; G.ASSIST = ASSIST;
G.localRuns = RN.load(STORE); const logRun = (run) => { G.localRuns = RN.add(STORE, G.localRuns, run); }; const saveSettings = () => { ST.save(STORE, SET); syncMuteBtn(); };
Audio8.setVolume(SET.volume); Audio8.setMuted(SET.muted); Audio8.setAmbience(SET.ambience);
const muteBtn = document.getElementById('muteBtn');
function syncMuteBtn() { if (!muteBtn) return; muteBtn.textContent = SET.muted ? '🔇' : '🔊'; muteBtn.setAttribute('aria-pressed', SET.muted ? 'true' : 'false'); muteBtn.title = SET.muted ? 'Sound off (M)' : 'Sound on (M)'; }
function setMuted(m) { SET.muted = !!m; Audio8.setMuted(SET.muted); saveSettings(); return SET.muted; }
G.setMuted = setMuted; syncMuteBtn();
muteBtn?.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); Audio8.unlock(); toast(setMuted(!SET.muted) ? 'Muted' : 'Sound on'); });
// daily challenge (Sydney date) + real recent-runs feed
G.daily = DY.load(STORE); const saveDaily = () => DY.save(STORE, G.daily); saveDaily();
let _dayChk = 0;
function dailyEv(ev, n = 1, key) { if (!G.daily || assistOn()) return; const r = DY.track(G.daily, ev, n, key); if (!r && G.daily.done) return; saveDaily();
  if (r) { const c = K.COSMETICS[r.cosmetic]; Audio8.sfx('level'); G.banner = { text: `Daily done: ${r.completed.name}! +${r.bones} bones`, t: 3 }; toast(`Unlocked ${c ? c.name : 'a cosmetic'} (Cosmetics menu)${G.mode === 'story' && G.p ? '' : '. Bones go to your story save.'}`, 3); claimDaily(); } }
function claimDaily() { if (G.mode !== 'story' || !G.p || !G.daily.bank || G.state === 'title') return; const b = DY.claimBank(G.daily, G.p); if (b) { saveDaily(); if (G.area) saveGame(true); } }
G.dailyEv = dailyEv;
G.feed = { status: 'loading', rows: [] }; let _feedT = -99;
function refreshFeed() { _feedT = G.t; return FD.fetchFeed().then((f) => { G.feed = f; }).catch(() => { G.feed = { status: 'error', rows: [] }; }); }
G.refreshFeed = refreshFeed;
// ambient life + FPS-governed quality
const smallScreen = () => Math.min(innerWidth, innerHeight) < 500 || matchMedia('(pointer: coarse)').matches;
G.perf = createPerf(SET.fx === 'low' ? 0 : SET.fx === 'high' ? 2 : smallScreen() ? 1 : 2); G.amb = createAmbient();
const _tq = new URLSearchParams(location.search).get('time'); G.forceNight = _tq === 'night' ? 1 : _tq === 'day' ? 0 : null;
let _nightT = -99, _night = 0; function night() { if (G.forceNight != null) return G.forceNight; if (G.t - _nightT > 10) { _nightT = G.t; const d = new Date(); _night = nightFactor(d.getHours() + d.getMinutes() / 60); } return _night; }
const fireflyBoost = () => G.daily && G.daily.id === 'fireflies' && !G.daily.done;
// abilities + power-ups (story mode only; prize runs keep the fixed build)
G.cds = {}; G.pu = {}; G.puDrops = []; G.sparks = []; G.corpses = []; G.rings = []; G.hitstop = 0; G.trail = []; G.paws = []; G.tierFx = null;
const powersOn = () => G.mode === 'story' && !!G.p;
if (K.DEMO) K.setWallet(new K.SimWallet(G.net.wallet));
else { // real mode: purchased / burned cosmetics come only from the wallet's server inventory
  G.net.owned = G.net.owned.filter((id) => !K.COSMETICS[id]?.shop && !K.COSMETICS[id]?.burn); K.setWallet(K.pendingWallet()); }
addEventListener('pepe:wallet', (e) => { if (e.detail?.address) refreshWallet().catch?.(() => {}); });
K.initKibble().then(() => { if (K.getWallet().address) refreshWallet(); }).catch(() => {});
function saveGame(quiet) { if (G.mode !== 'story') return; G.p.area = G.area.id; G.p.x = pl.x; G.p.y = pl.y; C.save(STORE, G.p); saveNet(); if (!quiet) toast('Game saved'); }
const toast = (msg, t = 2) => { G.toast = { msg, t }; };
G.toast_ = toast;
const P = () => G.p, D = () => C.derived(G.p);
const gateOpen = () => G.mode === 'story' && !!G.p && CH2.ch2Open(G.p); // Chapter 2 reed gate: story mode + Chapter 1 finished
const tileSolid = (ch) => (ch === 'G' ? !gateOpen() : A.SOLID.has(ch));
const solidAt = (x, y) => tileSolid(G.area.get(Math.floor(x / TILE), Math.floor(y / TILE)));
function collide(x, y, hw = 5, hh = 3) { return solidAt(x - hw, y - hh) || solidAt(x + hw, y - hh) || solidAt(x - hw, y + hh) || solidAt(x + hw, y + hh) || npcBlock(x, y); }
function npcBlock(x, y) { for (const n of G.area.npcs) if (Math.abs(n.x * TILE - x) < 9 && Math.abs(n.y * TILE - y) < 6) return true; return false; }
function moveBody(o, dx, dy, hw, hh) { if (!collide(o.x + dx, o.y, hw, hh)) o.x += dx; if (!collide(o.x, o.y + dy, hw, hh)) o.y += dy; }

// ---------------- enemies ----------------
const ETYPES = {
  kitten: { hp: 22, dmg: 8, xp: 7, bones: 3, speed: 42, r: 7, art: 'kitten' },
  boar: { hp: 44, dmg: 13, xp: 13, bones: 6, speed: 30, r: 9, art: 'boar' },
  golem: { hp: 70, dmg: 15, xp: 22, bones: 9, speed: 22, r: 9, art: 'golem' },
  crab: { hp: 34, dmg: 10, xp: 14, bones: 6, speed: 34, r: 8, art: 'crab' }, // Reedclaw Scuttler (Chapter 2)
  bubbler: { hp: 30, dmg: 8, xp: 15, bones: 6, speed: 24, r: 8, art: 'bubbler' }, // Bubbleclaw (Chapter 2)
};
function spawnEnemy(type, x, y) { const T = ETYPES[type]; const lvl = G.mode === 'story' ? 1 + Math.floor((P().level - 1) / 3) * 0.25 : 1;
  const e = { type, x, y, hp: Math.round(T.hp * lvl), max: Math.round(T.hp * lvl), T, vx: 0, vy: 0, kb: 0, flash: 0, cd: 1 + Math.random(), st: 'wander', t: 0, wx: 0, wy: 0, home: [x, y] };
  G.enemies.push(e); return e; }
function enterArea(id, tx, ty) {
  if (CH2.CH2_AREAS.includes(id) && !gateOpen()) { id = 'village'; tx = 20.5; ty = 18; } // Chapter 2 needs a story save that finished Chapter 1
  G.area = W[id]; pl.x = tx * TILE; pl.y = ty * TILE; G.enemies = []; G.shots = []; G.parts = []; G.boss = null;
  if (G.mode === 'story') for (const [t, x, y] of G.area.spawns) spawnEnemy(t, x * TILE, y * TILE);
  Audio8.music(G.area.music); Audio8.ambient(id, night() > 0.5); G.amb.reset(G.area); G.banner = { text: G.area.name, t: 2.2 };
  G.puDrops = []; G.sparks = []; G.corpses = []; G.rings = []; G.trail = []; G.paws = []; pl.pounce = null; G.lastLand = null;
  if (G.mode === 'story') { P().area = id; PW.ensure(P()); ensureDuskLily(); for (const [x, y] of PU_SPOTS[id] || []) if (Math.random() < 0.55) G.puDrops.push({ id: PW.pickPowerup(), x: x * TILE, y: y * TILE, t: 1e9 }); saveGame(true); }
  else G.pu = {};
  if (!CH2.CH2_AREAS.includes(id)) dailyEv('visit', 1, id); // daily challenges stay Chapter 1 only
  if (G.mode === 'story') ch2Enter(id);
  syncPowerBtn();
}
const PU_SPOTS = { village: [[8, 17], [33, 11]], forest: [[16, 14], [40, 12], [30, 26]], mountain: [[14, 30], [27, 24]], marsh: [[30, 16], [12, 21]], grotto: [[20, 23]] };
function spawnPowerup(id, x, y, t = 15) { const d = { id: id || PW.pickPowerup(), x, y, t }; G.puDrops.push(d); return d; }
G.spawnPowerup = spawnPowerup;
function newGame() { G.mode = 'story'; G.p = C.init(C.newPlayer()); PW.ensure(G.p); G.pu = {}; G.cds = {}; pl.stage = 0; Object.assign(pl, { inv: 0, dir: 0 }); enterArea('village', 20.5, 18); G.state = 'play';
  say([['Elder Hachi', 'Woof! Wake up, pup. Cate the Catnip Queen crept down from Fang Peak last night and pawed off with the pack\'s kibble stash.'], ['Elder Hachi', 'Come see me by the old pond basin, north of the square.']]); }
function continueGame() { const p = C.load(STORE); if (!p) return newGame(); TU.markDone(STORE); /* a returning player never needs the first-run tutorial */ G.mode = 'story'; G.p = p; PW.ensure(p); Q.sync(p); G.pu = {}; G.cds = {}; enterArea(p.area, p.x / TILE, p.y / TILE); G.state = 'play'; checkPowerUnlocks(); toast('Welcome back, Shiba. Woof!'); }

// ---------------- dialog (typewriter) ----------------
function say(lines, done) { window.__lastSay = lines[0][1].slice(0, 30); G.dialog = { lines, i: 0, ch: 0, done }; }
function updateDialog(dt) {
  const d = G.dialog, line = d.lines[d.i][1], prev = Math.floor(d.ch); d.ch = Math.min(line.length, d.ch + dt * 45);
  if (Math.floor(d.ch) > prev && Math.floor(d.ch) % 2 === 0) Audio8.sfx('blip');
  if (ok() || pressed.blast) { if (d.ch < line.length) d.ch = line.length; else if (++d.i >= d.lines.length) { G.dialog = null; d.done?.(); } else d.ch = 0; }
}

// ---------------- menus ----------------
function openMenu(m) { // simulated payouts / stubs are demo-only: outside ?demo=1 they explain instead of faking money
  const wrap = (it) => (it && DEMO_ONLY(it.label || '') ? { ...it, sub: 'Demo mode only (?demo=1)', act: () => toast('Demo mode only: open the game with ?demo=1') } : it);
  if (Array.isArray(m.items)) m.items = m.items.map(wrap); else if (typeof m.items === 'function') { const f = m.items; m.items = () => f().map(wrap); }
  m.sel = m.sel || 0; m.parent = G.menu; G.menu = m; Audio8.sfx('select'); }
function closeMenu() { G.menu = G.menu?.parent || null; }
function updateMenu(dt) {
  const m = G.menu, items = typeof m.items === 'function' ? m.items() : m.items; m._items = items;
  const d = nav(dt); if (d) { m.sel = (m.sel + d + items.length) % items.length; Audio8.sfx('blip'); }
  const it = items[m.sel]; const dx = navX(); if (dx && it?.lr) { it.lr(dx); Audio8.sfx('blip'); }
  if (pressed.atk || pressed.menu) { if (it && !it.disabled && it.act) { Audio8.sfx('select'); it.act(); } else Audio8.sfx('hurt'); }
  else if (back()) { if (m.noBack) return; Audio8.sfx('blip'); m.onBack ? m.onBack() : closeMenu(); }
}
function pauseMenu() {
  tutNote('menu');
  openMenu({ title: 'Menu', items: () => [
    { label: 'Items', act: itemsMenu }, { label: `Stats${P().points ? ` (+${P().points})` : ''}`, act: statsMenu },
    { label: 'Pond Network', act: networkMenu }, { label: G.mode === 'story' ? 'Save game' : 'Abandon run', act: () => { if (G.mode === 'story') { saveGame(); closeMenu(); } else { G.menu = null; endRun(false); } } },
    ...(G.mode === 'story' ? [{ label: 'Quest Log', sub: 'Main quest, side quests and the map (P)', act: questLog }] : []),
    ...(G.mode === 'story' ? [{ label: `Powers${PW.ensure(P()).eq ? ': ' + PW.ABILITIES[P().powers.eq].name : ''}${GD.badgeOn(STORE) ? ' *' : ''}`, act: powersMenu }] : []),
    { label: 'Daily & recent runs', act: dailyMenu }, { label: 'Sound & feel', act: settingsMenu }, ...(G.tut ? [{ label: TU.COPY.skipMenu, sub: 'Hides the quick-start tips', act: () => { endTutorial(true); closeMenu(); } }] : []), { label: 'Close', act: closeMenu },
    { label: 'Shop', dom: 'shopLink', sub: SH.COPY.shopTitle, act: () => $id('shopLink')?.click() } ] }); // last item (spec); opens kibbleinu.com in a new tab
}
function settingsMenu() {
  const on = (v) => (v ? 'on' : 'off'), FX = ['auto', 'low', 'high'];
  openMenu({ title: 'Sound & feel', info: () => ['Saved on this device. Music + ambience start after your first tap or key.'],
    items: () => [
      { label: `Sound: ${SET.muted ? 'muted' : 'on'}  (M)`, act: () => toast(setMuted(!SET.muted) ? 'Muted' : 'Sound on') },
      { label: `Volume: ${Math.round(SET.volume * 100)}%  <>`, lr: (d) => { SET.volume = Math.max(0, Math.min(1, Math.round((SET.volume + d * 0.1) * 10) / 10)); Audio8.setVolume(SET.volume); saveSettings(); }, act: () => { SET.volume = SET.volume >= 1 ? 0.1 : Math.round((SET.volume + 0.1) * 10) / 10; Audio8.setVolume(SET.volume); saveSettings(); } },
      { label: `Ambience: ${on(SET.ambience)}`, sub: 'Wind, birds, crickets and water under the music', act: () => { SET.ambience = !SET.ambience; Audio8.setAmbience(SET.ambience); saveSettings(); } },
      { label: `Screen shake: ${on(SET.shake)}`, act: () => { SET.shake = !SET.shake; saveSettings(); } },
      { label: `Hit-stop: ${on(SET.hitstop)}`, sub: 'Tiny pause on big hits', act: () => { SET.hitstop = !SET.hitstop; saveSettings(); } },
      { label: `Effects: ${SET.fx}  <>`, sub: 'auto lowers critters / particles when FPS drops', lr: (d) => { SET.fx = FX[(FX.indexOf(SET.fx) + d + 3) % 3]; applyFx(); saveSettings(); }, act: () => { SET.fx = FX[(FX.indexOf(SET.fx) + 1) % 3]; applyFx(); saveSettings(); } },
      { label: `Stick deadzone: ${Math.round((SET.padDeadzone ?? 0.2) * 100)}%  <>`, sub: 'Controller left stick dead zone', lr: (d) => { SET.padDeadzone = Math.max(0.05, Math.min(0.5, Math.round(((SET.padDeadzone ?? 0.2) + d * 0.05) * 100) / 100)); saveSettings(); }, act: () => { SET.padDeadzone = (SET.padDeadzone ?? 0.2) >= 0.5 ? 0.05 : Math.round(((SET.padDeadzone ?? 0.2) + 0.05) * 100) / 100; saveSettings(); } },
      { label: `Damage numbers: ${on(SET.dmgNums !== false)}`, sub: 'Numbers that pop off hits', act: () => { SET.dmgNums = SET.dmgNums === false; saveSettings(); } },
      ...(G.mode === 'story' && G.state !== 'title' ? [{ label: `Assist mode: ${on(SET.assist)}`, sub: 'Story only: slower foes, softer hits. Daily progress pauses while on. Always off in Hunt, Rush, Tourney.', act: () => { SET.assist = !SET.assist; saveSettings(); toast(SET.assist ? 'Assist on (story only)' : 'Assist off'); } }] : []),
      { label: 'Back', act: closeMenu }] });
}
function applyFx() { const q = SET.fx === 'low' ? 0 : SET.fx === 'high' ? 2 : smallScreen() ? 1 : 2; G.perf.q = G.perf.maxQ = q; }
function dailyLines() { const d = G.daily, c = DY.current(d), cos = K.COSMETICS[c.reward];
  return [`Today (${d.date}, Sydney): ${c.name}`, `${c.desc}: ${DY.progress(d)}/${c.goal}${d.done ? '  DONE!' : ''}`, `Reward: ${c.bones} bones + ${cos ? cos.name : 'cosmetic'} (free, cosmetic)`, `Streak ${d.streak || 0}   Unlocked ${d.unlocked.length}/${DY.CHALLENGES.length}`]; }
function feedRows() { return FD.feedLines(G.feed); }
function dailyMenu() { if (G.t - _feedT > 30) refreshFeed();
  openMenu({ title: 'Daily & recent runs', info: () => [...dailyLines(), 'Bones + cosmetics only. No wagers or fees, no effect on prize boards.', 'Recent runs (real, wallet-signed):', ...feedRows()], items: [{ label: 'Refresh recent runs', act: () => refreshFeed() }, { label: 'Back', act: closeMenu }] }); }
function powersMenu() { const p = P(); PW.ensure(p); GD.clearBadge(STORE); syncGuideBadge();
  openMenu({ title: 'Powers', info: () => ['Bones earned in play only. Never sold for $KIBBLE.', 'Off in prize runs: boards stay skill-only.', `Bones ${p.bones}  Lv ${p.level}  Look: ${PW.COLLARS[PW.collarTier(p)].name}`],
    items: () => [...PW.ABILITY_IDS.map((id) => { const a = PW.ABILITIES[id], own = p.powers.owned.includes(id), eq = p.powers.eq === id, st = own ? PW.abilityStats(p, id) : a;
      return { label: `${a.name}${own ? ' T' + st.tier : ''}: ${own ? (eq ? 'EQUIPPED' : 'equip') : `learn ${a.bones} bones`}`, sub: `${a.desc} Cooldown ${st.cd}s.${own ? '' : ' Or: ' + a.playUnlock + '.'}`,
        act: () => { if (own) { PW.equip(p, id); toast(`Equipped ${a.name}`); } else { const r = PW.buyAbility(p, id); if (r.ok) { Audio8.sfx('level'); toast(`Learned ${a.name}!`); collarCheck(); } else toast(r.reason); } syncPowerBtn(); saveGame(true); } }; }),
      { label: 'Upgrade moves', sub: 'Tiers 2-3: more damage, reach and faster recharge. Gated by level.', act: movesMenu },
      { label: 'Upgrade power-ups', sub: 'Longer, stronger field power-ups. Gated by level.', act: puUpMenu },
      { label: 'Combos', sub: `${PW.COMBOS.twister.name}: ${PW.COMBOS.twister.how}. ${PW.COMBOS.stunPounce.name}: ${PW.COMBOS.stunPounce.how}.`, act: () => toast(`${PW.COMBOS.twister.name}: ${PW.COMBOS.twister.how}`, 2.5) },
      { label: 'Back', act: closeMenu }] }); }
function upLabel(n) { return !n ? 'MAX' : P().level < n.level ? `Lv${n.level} needed` : `${n.bones} bones`; }
function movesMenu() { const p = P();
  openMenu({ title: 'Move Tiers', info: () => [`Bones ${p.bones}   Lv ${p.level}`, 'Tier 2 from Lv5-6, Tier 3 from Lv10-12.'],
    items: () => [...PW.ABILITY_IDS.map((id) => { const a = PW.ABILITIES[id], t = PW.tierOf(p, id), n = PW.nextTier(p, id);
      return { label: `${a.name} T${t || '-'}${n ? ' > T' + n.tier : ''}: ${t ? upLabel(n) : 'learn first'}`, disabled: !t || !n || p.level < n.level || p.bones < n.bones,
        sub: !t ? `Learn it in Powers first.` : n ? `T${n.tier} (Lv${n.level}, ${n.bones} bones): ${n.note}. x${n.dmg} damage, +${n.radius}px reach, ${n.cd}s cooldown.` : 'Fully upgraded.',
        act: () => { const r = PW.upgradeAbility(p, id); if (r.ok) { Audio8.sfx('level'); toast(`${a.name} is now Tier ${r.tier}!`); burst(pl.x, pl.y - 12, PW.COLLARS[Math.max(1, PW.collarTier(p))].trail, 16, 70); collarCheck(); saveGame(true); } else toast(r.reason); } }; }),
      { label: 'Back', act: closeMenu }] }); }
function puUpMenu() { const p = P();
  openMenu({ title: 'Power-up Upgrades', info: () => [`Bones ${p.bones}   Lv ${p.level}`],
    items: () => [...PW.POWERUP_IDS.map((id) => { const d = PW.POWERUPS[id], l = PW.puLevel(p, id), n = l < PW.PU_MAX ? PW.PU_UPGRADES[id][l] : null;
      const fx = n ? Object.entries(n).filter(([k]) => k !== 'level' && k !== 'bones').map(([k, v]) => `${k} +${v}`).join(', ') : '';
      return { label: `${d.name} L${l}: ${upLabel(n)}`, disabled: !n || p.level < n.level || p.bones < n.bones, sub: n ? `L${l + 1} (Lv${n.level}, ${n.bones} bones): ${fx} vs base.` : 'Fully upgraded.',
        act: () => { const r = PW.upgradePowerup(p, id); if (r.ok) { Audio8.sfx('level'); toast(`${d.name} upgraded to L${r.lv}!`); collarCheck(); saveGame(true); } else toast(r.reason); } }; }),
      { label: 'Back', act: closeMenu }] }); }
// Collar look: cosmetic only. Fires the paw-burst when the look steps up; prize runs only show the story look, never stats.
function lookTier() { const p = P(); if (!p) return 0; return powersOn() ? PW.collarTier(p) : (p.lookTier || 0); }
function collarCheck(fx = true) { const p = P(); if (!p || G.mode !== 'story') return; const pw = PW.ensure(p), t = PW.collarTier(p);
  if (pw.look == null || !fx) { pw.look = t; return; } if (t > pw.look) { const from = pw.look; pw.look = t; const c = PW.COLLARS[t]; G.tierFx = { t: 0, tier: t }; G.banner = { text: `${c.name}!`, t: 2.4 }; Audio8.sfx('level'); maybeGuideCollar(from, t); } else pw.look = t; }
G.lookTier = lookTier; G.collarCheck = collarCheck;
function itemsMenu() {
  openMenu({ title: 'Items', info: () => [`HP ${Math.ceil(P().hp)}/${D().maxHp}   Energy ${Math.floor(P().energy)}/${D().maxEnergy}`, `Bones ${P().bones}   Pond Lilies ${P().orbs.length}/${C.LILY_COUNT}`, ...(P().flags.hook ? ['Key item: ' + CH2.NAMES.item + ' (face a reed post across water, attack)'] : []), ...C.LILIES.filter((l) => P().orbs.includes(l.id)).map((l) => `${l.name}: ${l.buff}`)],
    items: () => { const ks = Object.keys(P().inventory); return ks.length ? ks.map((k) => ({ label: `${C.ITEMS[k].name} x${P().inventory[k]}`, sub: C.ITEMS[k].desc,
      act: () => { if (C.useItem(P(), k)) { Audio8.sfx('pickup'); burst(pl.x, pl.y - 12, '#7dff8a', 12); toast(`Used ${C.ITEMS[k].name}`); } else toast(C.ITEMS[k].passive ? 'Always active' : 'Already full'); } })) : [{ label: '(empty)' }]; } });
}
function statsMenu() {
  const names = { str: 'STR  attack power', def: 'DEF  toughness', vit: 'VIT  max HP', enr: 'ENR  max energy' };
  openMenu({ title: 'Stats', info: () => [`Level ${P().level}  XP ${P().xp}/${C.xpToNext(P().level)}`, `Points to spend: ${P().points}`, `HP ${D().maxHp}  Energy ${D().maxEnergy}  STR ${D().str}  DEF ${D().def}`],
    items: () => Object.keys(names).map((k) => ({ label: `${names[k]}: ${P().stats[k]}`, disabled: !P().points, act: () => { if (C.spendPoint(P(), k)) Audio8.sfx('level'); } })) });
}
function shopMenu() {
  openMenu({ title: "Bram's Biscuits (bones)", info: () => [`Bones: ${P().bones}`, 'Bones are free: earned by playing, never cashed out.'],
    items: () => ['bone', 'jerky', 'tea'].map((k) => ({ label: `${C.ITEMS[k].name}  ${C.ITEMS[k].price} bones`, sub: C.ITEMS[k].desc, disabled: P().bones < C.ITEMS[k].price, act: () => { if (C.buyItem(P(), k)) { Audio8.sfx('pickup'); toast('Bought ' + C.ITEMS[k].name); } } })) });
}

// ---------------- NPCs wander ----------------
function updateNPCs(dt) {
  for (const n of G.area.npcs) { n.hx ??= n.x; n.hy ??= n.y; n.tm = (n.tm ?? Math.random() * 2) - dt; n.walk ||= 0;
    const near = Math.hypot(n.x * TILE - pl.x, n.y * TILE - pl.y) < 30;
    if (G.dialog || G.menu || near || G.state !== 'play') { n.moving = false; continue; }
    if (n.tm <= 0) { n.tm = 1.2 + Math.random() * 2.5; if (Math.random() < 0.55) { n.tx = n.hx + (Math.random() - 0.5) * 3; n.ty = n.hy + (Math.random() - 0.5) * 2; } else { n.tx = null; if (Math.random() < 0.5) n.face = ['down', 'left', 'right', 'down'][(Math.random() * 4) | 0]; } }
    n.emT = (n.emT ?? 3 + Math.random() * 8) - dt; if (n.emT <= 0) { n.emT = 7 + Math.random() * 10; n.emo = { k: night() > 0.6 && Math.random() < 0.5 ? 'z' : ['note', 'heart', 'dots', 'note'][(Math.random() * 4) | 0], t: 1.8 }; } if (n.emo && (n.emo.t -= dt) <= 0) n.emo = null;
    if (n.tx == null) { n.moving = false; continue; }
    const dx = n.tx - n.x, dy = n.ty - n.y, d = Math.hypot(dx, dy); if (d < 0.05) { n.tx = null; n.moving = false; continue; }
    const sp = 1.4 * dt, nx = n.x + dx / d * sp, ny = n.y + dy / d * sp;
    const blocked = (x, y) => A.SOLID.has(G.area.get(Math.floor(x + 0.3), Math.floor(y))) || A.SOLID.has(G.area.get(Math.floor(x - 0.3), Math.floor(y))) || A.SOLID.has(G.area.get(Math.floor(x), Math.floor(y - 0.2)));
    if (blocked(nx, ny)) { n.tx = null; continue; }
    n.x = nx; n.y = ny; n.moving = true; n.walk += dt; n.face = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down'); }
}

// ---------------- NPC talk ----------------
const TALK = {
  elder: () => { const f = P().flags;
    if (CH2.ch2Open(P())) return say(CH2.TALK.elderOpen);
    if (!f.metElder) return say([['Elder Hachi', 'Woof. Our village pond has run dry since Cate came down from Fang Peak. Its five Pond Lilies blew away across the land.'], ['Elder Hachi', 'Each lily is a different colour, and each one makes whoever carries it a little stronger.'], ['Elder Hachi', 'Take this Rose Lily. Find the other four in the village, Whisker Woods and on Fang Peak, then bring them to the basin to restore the pond.']], () => { f.metElder = true; giveOrb(1); });
    if (P().orbs.length >= C.LILY_COUNT) return say([['Elder Hachi', 'All five lilies! Set them in the basin and the pond will fill again.']]);
    say([['Elder Hachi', `You carry ${P().orbs.length} of ${C.LILY_COUNT} Pond Lilies. East to the woods, north to the peak.`]]); },
  akita: () => say([['Akita Ren', 'Feel that hum in your fur? That is Unleash. Press Q or the ▲ button and let your coat glow.'], ['Akita Ren', 'You hit harder and take less, but it burns energy fast. Hold C to rest and catch your breath.']]),
  kai: () => say([['Kai', 'Tap J three times for a full combo. The third hit sends foes flying.'], ['Kai', 'K lets out a Howl Wave. Howl right after resting for a big one. Space dashes through attacks.']]),
  merchant: () => say([['Biscuit Bram', 'Fresh biscuits! Bones only. Cate\'s tabby kits drop them when you bonk them.'], ['Biscuit Bram', 'Fancy coats and auras? Rin\'s Cosmetic Shop takes $KIBBLE. Cosmetic only, every pup plays fair.']], shopMenu),
  pup: () => say([['Pip', 'Arf! When I grow up I want to Unleash too! My tail already glows a little. Probably.']]),
  rin: () => { const f = P().flags; const lines = [['Rin', 'I built a Pond Network terminal! Weekly lily hunts, a Cate boss rush, leaderboards...'], ['Rin', '$KIBBLE is live now: connect Phantom up top! Prizes go by rank, never by luck, and entry is free.']];
    if (!f.rinGift) { lines.push(['Rin', 'Here, take some Lily Tea for the road.']); return say(lines, () => { f.rinGift = true; C.addItem(P(), 'tea', 2); Audio8.sfx('pickup'); toast('Got Lily Tea x2'); networkMenu(); }); }
    say(lines, networkMenu); },
  tomo: () => say([['Old Tomo', 'When the pond was full, an old toad called Pondo kept it clean. Grumpy, warty, kind.'], ['Old Tomo', 'Fill it again and maybe he will come home.']]),
  shiro: () => say([['Scout Shiro', 'Careful. Those tabby kits wander back to Cate, and a good cuddle heals her right up.'], ['Scout Shiro', 'Thin them out before you face her. The peak is north.']]),
  juni: () => { const f = P().flags;
    if (!f.metJuni) return say(CH2.TALK.juniMeet, () => { f.metJuni = true; saveGame(true); });
    if (f.snapDown && !f.ch2Clear) return say(CH2.TALK.juniReport, () => { f.ch2Clear = true; P().bones += CH2.REWARDS.report.bones; Audio8.sfx('level'); G.banner = { text: 'CHAPTER 2 CLEAR!', t: 3.2 }; toast('+' + CH2.REWARDS.report.bones + ' bones', 2.5); saveGame(true); });
    if (f.ch2Clear) return say(CH2.TALK.juniDone);
    say(f.hook ? CH2.TALK.juniHook : CH2.TALK.juniWait); },
  nori: () => { if (G.mode !== 'story' || !G.p) return; if (!MGok()) return say(MG.TALK.locked); const t = MG.ensure(P()).tried, full = MG.caughtCount(P()) >= MG.FISH_TOTAL; say(!t.fishing ? MG.TALK.nori1 : full ? MG.TALK.noriFull : MG.TALK.nori2, () => fishMenu()); },
  pebble: () => { if (G.mode !== 'story' || !G.p) return; if (!MGok()) return say(MG.TALK.pebbleLocked); const t = MG.ensure(P()).tried; say(!t.pondball ? MG.TALK.pebble1 : MG.TALK.pebble2, () => pbMenu()); },
  aki: () => say([['Ranger Aki', P().flags.cateDown ? 'You beat her! Though... those royal pawprints head somewhere bigger.' : 'Cate is up at the summit. Watch for her pounce: she crouches first. Dash through it!']]),
};
function tryInteract() {
  const [fx, fy] = DV[pl.dir], tx = pl.x + fx * 12, ty = pl.y - 4 + fy * 12;
  for (const n of G.area.npcs) if (Math.hypot(n.x * TILE - tx, n.y * TILE - ty) < 16) { n.face = DIRS[pl.dir ^ (pl.dir < 2 ? 1 : 1)]; n.face = ['up', 'down', 'right', 'left'][pl.dir]; n.emo = null; if (!CH2.CH2_NPCS.includes(n.id)) dailyEv('talk', 1, n.id); TALK[n.id]?.(); return true; }
  if (G.area.id === 'village' && Math.abs(pl.x - 20 * TILE) < 26 && pl.y < 7.5 * TILE) { altar(); return true; }
  return false;
}
function altar() {
  const have = G.mode === 'hunt' ? G.hunt.got.length : P().orbs.length;
  if (have >= C.LILY_COUNT) return startWish();
  say([['Pond basin', `A dry stone basin with five lily-shaped hollows. ${have} of ${C.LILY_COUNT} Pond Lilies ${G.mode === 'hunt' ? '(weekly hunt lilies)' : ''} in your pack.`]]);
}
function giveOrb(n) { const L = C.lily('orb' + n); if (C.addOrb(P(), 'orb' + n)) { Audio8.sfx('orb'); G.banner = { text: `${L.name}! ${L.buff} (${P().orbs.length}/${C.LILY_COUNT})`, t: 2.5 }; burst(pl.x, pl.y - 16, A.orbs ? '#9effa0' : '#fff', 24); checkPowerUnlocks(); } }

// ---------------- quest log + map (story mode only; src/quests.js) ----------------
// Nothing here runs in Hunt / Boss Rush / Tourney: every entry point checks questOn() (story mode + a story save).
const questOn = () => G.mode === 'story' && !!G.p && !!G.area && G.state !== 'title';
let _qT = 0;
function questTick(dt) { _qT += dt; if (_qT < 0.5 || G.dialog || G.menu) return; _qT = 0; // tell the player when a quest step completes
  const done = Q.sync(P()); if (!done.length) return; const o = Q.mainObjective(P());
  toast(o ? 'Quest updated. Next: ' + o.label : 'Quest complete: the pond is restored!', 3.4); if (G.state === 'play') saveGame(true); }
function questNote(ev) { if (!questOn()) return; const p = P(), ids = ev ? Q.note(p, ev, G.area.id) : Q.SIDE.map((d) => d.id).filter((id) => Q.sideStatus(p, id) === 'ready');
  for (const id of ids) { const d = Q.sideDef(id), n = Q.sideProgress(p, id); toast(n >= d.goal ? d.name + ': done! Tell ' + d.giverName + '.' : d.name + ' ' + n + '/' + d.goal, 2.4); } }
function ensureDuskLily() { // a save made after Cate fell but before the Dusk Lily was grabbed would lose it (the drop only lived in memory)
  const p = P(); if (G.mode !== 'story' || !p || G.area.id !== 'mountain' || !p.flags.cateDown || p.orbs.includes('orb5') || G.area.pickups.some((i) => i.key === 'orb5')) return;
  G.area.pickups.push({ key: 'orb5', kind: 'orb', n: 5, x: W.mountain.boss.x, y: W.mountain.boss.y }); }
function questTalk(npcId, base) {
  if (G.mode !== 'story' || !G.p) return false; const d = Q.giverQuest(npcId); if (!d) return false; const p = P(), st = Q.sideStatus(p, d.id);
  if (st === 'done') { say(d.talk.done, base); return true; }
  if (st === 'new') { say(d.talk.offer, () => { if (Q.accept(p, d.id)) { Audio8.sfx('select'); toast('New quest: ' + d.name + '. See Menu > Quest Log (P).', 3.6); saveGame(true); } }); return true; }
  if (st === 'active') { say(d.talk.active); return true; }
  say(d.talk.ready, () => { const r = Q.turnIn(p, d.id); if (!r.ok) return; Audio8.sfx('level'); G.banner = { text: 'Quest complete: ' + r.name, t: 3 }; burst(pl.x, pl.y - 16, '#ffe066', 24, 80);
    let msg = '+' + r.bones + ' bones'; if (r.cosmetic && K.COSMETICS[r.cosmetic] && !G.daily.unlocked.includes(r.cosmetic)) { G.daily.unlocked.push(r.cosmetic); saveDaily(); msg += '. Unlocked ' + K.COSMETICS[r.cosmetic].name + ' (Cosmetics menu)'; }
    toast(msg, 3.4); saveGame(true); });
  return true;
}
for (const id of Q.GIVERS) { const base = TALK[id]; TALK[id] = () => { if (!questTalk(id, base)) base(); }; }
function questLog() {
  if (!questOn()) return; Q.sync(P());
  openMenu({ title: 'Quest Log', hideHud: true, questScreen: true, infoCol: Q.infoColor, info: () => Q.logLines(P()),
    items: () => [...Q.SIDE.map((d) => ({ label: Q.sideRow(P(), d.id), sub: Q.sideHint(P(), d.id), act: () => {} })),
      ...(MGok() ? [{ label: 'Fish journal: ' + MG.caughtCount(P()) + '/' + MG.FISH_TOTAL, sub: 'Angler Nori, by the Pawpaw Village pond', act: () => openJournal('log') }, { label: 'Pond-ball best: ' + MG.best(P()), sub: 'Coach Pebble, by the pond. Bones for Bronze, Silver, Gold', act: () => {} }] : []),
      { label: 'World map', sub: 'The three areas, you, your goal and quest markers', act: questMap }, { label: 'Back', act: closeMenu }] });
}
function questMap() { if (!questOn()) return; Q.sync(P()); G.mapPage = null; openMenu({ title: 'World Map', map: true, hideHud: true, questScreen: true, items: [{ label: 'Back', act: closeMenu, lr: (d) => { const n = Q.mapPages(P()).length; if (n > 1) G.mapPage = ((G.mapPage ?? Q.pageOf(G.area.id)) + d + n) % n; } }] }); }
// bottom of the shared kibble-pay wallet / home widgets (game px), so tall quest screens start below them
function widgetBand() { const c = cv.getBoundingClientRect(); let b = 0; for (const id of ['inu-wallet', 'inu-home', ...(document.body.classList.contains('touch') ? [] : ['muteBtn'])]) { const el = $id(id); if (!el) continue; const r = el.getBoundingClientRect();
  if (r.width && r.bottom > c.top && r.left > c.left + c.width / 2) b = Math.max(b, Math.ceil((r.bottom - c.top) * DPR / SCALE) + 2); } return b; }
// Landscape phones: the free band between the joystick and the action buttons (game px), so quest screens never sit under a control. null = no limit.
function touchSafe() { if (!document.body.classList.contains('touch') || VW <= VH) return null; const c = cv.getBoundingClientRect(), k = DPR / SCALE; let x0 = 0, x1 = c.width;
  const st = $id('stick'); if (st && getComputedStyle(st).display !== 'none') x0 = Math.max(x0, st.getBoundingClientRect().right - c.left + 6);
  for (const b of document.querySelectorAll('#btns .b')) { if (getComputedStyle(b).display === 'none') continue; const r = b.getBoundingClientRect(); if (r.width) x1 = Math.min(x1, r.left - c.left - 6); }
  return x1 > x0 + 200 ? { x0: Math.ceil(x0 * k), x1: Math.floor(x1 * k) } : null; }
const menuW = (m) => { const w = Math.min(VW - 12, 330), t = m.hideHud && touchSafe(); return t ? Math.min(w, t.x1 - t.x0) : w; };
const menuX = (m, w) => { const t = m.hideHud && touchSafe(); return t ? t.x0 + Math.floor((t.x1 - t.x0 - w) / 2) : Math.floor((VW - w) / 2); };
const QCOL = { main: '#ffe066', new: '#8ad8ff', turnin: '#9effa0', task: '#8ad8ff' };
const diamond = (cx, cy, r, col) => { for (let i = -r; i <= r; i++) { const w = r - Math.abs(i); R(cx - w, cy + i, w * 2 + 1, 1, col); } };
const GLYPH3 = { '!': ['010', '010', '010', '000', '010'], '?': ['110', '001', '010', '000', '010'] };
// One marker icon. (x,y) is the spot it marks. 'main' and 'task' are diamonds centred on it; 'new' (?) and 'turnin' (!) are small bubbles above it.
function drawQuestMark(x, y, kind, small = true) { if (!kind) return; const col = QCOL[kind], bob = small ? 0 : Math.floor(G.t * 3) % 2;
  if (kind === 'main') { const pulse = Math.floor(G.t * 2.5) % 2; diamond(x, y, 5, '#1a1420'); diamond(x, y, 4, col); diamond(x, y, 2, pulse ? '#ffffff' : '#d8a050'); }
  else if (kind === 'task') { diamond(x, y, 4, '#1a1420'); diamond(x, y, 3, col); diamond(x, y, 1, '#1a1420'); }
  else { const ch = kind === 'new' ? '?' : '!', g = GLYPH3[ch];
    if (small) { R(x - 4, y - 11, 9, 11, '#1a1420'); R(x - 3, y - 10, 7, 9, col); g.forEach((row, j) => { for (let i = 0; i < 3; i++) if (row[i] === '1') R(x - 1 + i, y - 8 + j, 1, 1, '#1a1420'); }); R(x, y - 1, 1, 1, '#1a1420'); }
    else { const yy = y - bob; R(x - 6, yy - 13, 13, 13, '#1a1420'); R(x - 5, yy - 12, 11, 11, col); text(ch, x, yy - 10, '#1a1420', 7, 'center', null); R(x - 1, yy, 3, 1, '#1a1420'); } } }
const MAPCOL = { m: '#6a5a30', Q: '#2d6a2a', G: '#b8a050', O: '#1a1420', o: '#5a6a6a', W: '#2a323c', w: '#1f5a8a', Y: '#c8c8d0', y: '#c8c8d0', '.': '#4f8f3c', ',': '#47833a', f: '#6aa04c', T: '#27582b', '=': '#c9a96a', '~': '#3b8bd4', S: '#8a7a68', '^': '#a0443a', H: '#d2ae78', D: '#6a4a30', A: '#8a7a68', F: '#8a6a40', g: '#7d8a6a', '*': '#e6eef6', M: '#5a5560', r: '#8a8490', R: '#8a8490', P: '#2f6a3a', B: '#a07a40' };
const _mapImg = {};
function mapImg(id, ts) { const k = id + '@' + ts; if (_mapImg[k]) return _mapImg[k]; const a = W[id], c = document.createElement('canvas'); c.width = a.w * ts; c.height = a.h * ts; const g = c.getContext('2d');
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) { g.fillStyle = MAPCOL[a.t[y][x]] || MAPCOL['.']; g.fillRect(x * ts, y * ts, ts, ts); } return (_mapImg[k] = c); }
function drawQuestMap() {
  const touch = document.body.classList.contains('touch'), gap = 6, pad = 8, p = P(), pages = Q.mapPages(p), pg = Math.min(pages.length - 1, G.mapPage ?? Q.pageOf(G.area.id)), ids = pages[pg].ids, topMin = Math.max(4, widgetBand());
  const lim = touchSafe(), maxW = lim ? lim.x1 - lim.x0 : touch ? 330 : VW - 4, availH = VH - 4 - topMin, sumW = ids.reduce((s, id) => s + W[id].w, 0), maxH = Math.max(...ids.map((id) => W[id].h));
  let ts = 1; for (const t of [3, 2]) if (sumW * t + gap * 2 + pad * 2 <= maxW && maxH * t + 72 <= availH) { ts = t; break; }
  const pw = sumW * ts + gap * 2 + pad * 2, ph = maxH * ts + 72, px = lim ? lim.x0 + Math.floor((lim.x1 - lim.x0 - pw) / 2) : Math.floor((VW - pw) / 2), py = Math.max(topMin, Math.floor((VH - ph) / 2)), my = py + 31;
  ctx.fillStyle = 'rgba(10,8,20,.55)'; ctx.fillRect(0, 0, VW, VH); panel(px, py, pw, ph);
  text(pages.length > 1 ? 'World map: ' + pages[pg].title : 'World map', px + 10, py + 6, '#ffe066', 9); text('Lilies ' + Q.lilyCount(p) + '/' + C.LILY_COUNT, px + pw - 10, py + 6, '#9effa0', 7, 'right');
  const o = Q.mainObjective(p); let goal = 'Goal: ' + (o ? o.short + (o.short.includes(Q.AREA_NAMES[o.area]) || o.short.includes('Fang Peak') ? '' : ' - ' + Q.AREA_NAMES[o.area]) : CH2.ch2Open(p) ? 'Chapter 2 clear!' : 'Chapter 1 clear!'); while (goal.length > 4 && measure(goal) > pw - 20) goal = goal.slice(0, -2) + '…'; text(goal, px + 10, py + 18, '#fff8e8', 7);
  const view = { x: px, y: py, w: pw, h: ph, ts, areas: {}, markers: [], player: null }; let ax = px + pad;
  for (const id of ids) { const a = W[id], cur = G.area.id === id, ay = my + 9, aw = a.w * ts, ah = a.h * ts; view.areas[id] = { x: ax, y: ay, w: aw, h: ah };
    text(Q.AREA_NAMES[id], ax, my, cur ? '#ffe066' : '#cfc6e6', 7); R(ax - 1, ay - 1, aw + 2, ah + 2, cur ? '#ffe066' : '#1a1420'); ctx.drawImage(mapImg(id, ts), ax, ay);
    for (const e of a.exits) R(ax + e.x * ts, ay + e.y * ts, Math.max(2, e.w * ts), Math.max(2, e.h * ts), '#ffe066'); // gold ticks where the areas connect
    ax += aw + gap; }
  const order = { task: 0, new: 1, turnin: 2, main: 3 };
  for (const mk of Q.mapMarkers(p).sort((u, v) => order[u.kind] - order[v.kind])) { const A0 = view.areas[mk.area]; if (!A0) continue; const npc = mk.npc && W[mk.area].npcs.find((n) => n.id === mk.npc);
    const sx = Math.round(A0.x + (npc ? npc.x : mk.x) * ts), sy = Math.round(A0.y + (npc ? npc.y : mk.y) * ts); drawQuestMark(sx, sy, mk.kind, true); view.markers.push({ kind: mk.kind, area: mk.area, sx, sy, label: mk.label, quest: mk.quest }); }
  if (view.areas[G.area.id]) { const A0 = view.areas[G.area.id], sx = Math.round(A0.x + pl.x / TILE * ts), sy = Math.round(A0.y + pl.y / TILE * ts), blink = Math.floor(G.t * 3) % 2; view.player = { area: G.area.id, sx, sy };
    R(sx - 3, sy - 3, 7, 7, '#1a1420'); R(sx - 2, sy - 2, 5, 5, blink ? '#ffffff' : '#ff9ad8'); R(sx - 1, sy - 1, 3, 3, '#e9b75c'); }
  let lx = px + pad, ly = my + 9 + maxH * ts + 5; // legend
  const leg = (kind, label) => { if (kind === 'you') { R(lx, ly, 7, 7, '#1a1420'); R(lx + 1, ly + 1, 5, 5, '#ffffff'); R(lx + 2, ly + 2, 3, 3, '#e9b75c'); lx += 11; } else { drawQuestMark(lx + 5, ly + (kind === 'new' || kind === 'turnin' ? 9 : 3), kind, true); lx += 13; } text(label, lx, ly, '#cfc6e6', 7); lx += measure(label) + 9; };
  leg('you', 'You'); leg('main', 'Goal'); leg('new', 'New'); leg('turnin', 'Turn in'); leg('task', 'Task');
  const hint = pages.length > 1 ? (padOn() ? '<> page  {b} close' : touch ? 'Stick <> page   A: close' : '<> page   Esc or N: close') : padOn() ? '{b} close' : touch ? 'Press A or the menu button to close' : 'Esc or N to close'; if (padOn()) richText(hint, px + pw / 2, py + ph - 12, '#e8e0ff', 'center'); else text(hint, px + pw / 2, py + ph - 12, '#e8e0ff', 7, 'center');
  view.page = pg; view.pages = pages.length; G.mapView = view; G.menuBox = { x: px, y: py, w: pw, h: ph, scroll: 0, maxScroll: 0, title: 'World Map' }; G._dom = { rows: [], nudge: null };
}

// ---------------- Chapter 2: Reedwater Marsh, Lilyroot Grotto, Reedclaws, Cattail Hook, Grumblesnap (story mode only) ----------------
function ch2Enter(id) { const f = P().flags;
  if (id === 'marsh' && !f.ch2Visited) { f.ch2Visited = true; toast(CH2.TALK.crabs, 4); saveGame(true); }
  if (id === 'grotto' && !f.grottoFound) { f.grottoFound = true; saveGame(true); } }
const hookFrom = () => [Math.floor(pl.x / TILE), Math.floor((pl.y - 2) / TILE)];
function hookAim() { if (G.mode !== 'story' || !G.p || !P().flags.hook || G.boss) return null; const [dx, dy] = DV[pl.dir], [tx, ty] = hookFrom();
  return CH2.hookTarget((x, y) => G.area.get(x, y), tileSolid, tx, ty, dx, dy); }
function tryHook() { if (G.mode !== 'story' || !G.p) return false; const t = hookAim();
  if (!t) { if (!P().flags.hook) { const [dx, dy] = DV[pl.dir], [tx, ty] = hookFrom(), raw = CH2.hookTarget((x, y) => G.area.get(x, y), tileSolid, tx, ty, dx, dy); if (raw && (G._noHookT || 0) < G.t) { G._noHookT = G.t + 2; toast(CH2.TALK.noHook, 2.4); } } return false; }
  const x1 = t.land.x * TILE + 8, y1 = t.land.y * TILE + 10, d = Math.hypot(x1 - pl.x, y1 - pl.y);
  pl.hook = { t: 0, cast: 0.14, dur: Math.max(0.15, d / 280), x0: pl.x, y0: pl.y, x1, y1, px: t.post.x * TILE + 8, py: t.post.y * TILE + 2 }; pl.inv = Math.max(pl.inv, 0.3 + d / 280); pl.atk = 0;
  G.lastHook = { t: G.t, from: [pl.x, pl.y], to: [x1, y1] }; Audio8.sfx('swing'); return true; }
function drawHookFx(ox, oy) {
  const h = pl.hook; if (h) { const k = Math.min(1, h.t / h.cast), sx = pl.x, sy = pl.y - 12, ex = sx + (h.px - sx) * k, ey = sy + (h.py - sy) * k; line(Math.round(sx - ox), Math.round(sy - oy), Math.round(ex - ox), Math.round(ey - oy), '#d8b878'); R(ex - ox - 2, ey - oy - 2, 4, 4, '#1a1420'); R(ex - ox - 1, ey - oy - 1, 2, 2, '#e8e8f0'); }
  else if (G.state === 'play' && !G.menu && !G.dialog) { const t = hookAim(); if (t) { const bob = Math.floor(G.t * 3) % 2, x = t.post.x * TILE + 8 - ox, y = t.post.y * TILE - 8 - oy - bob; R(x - 4, y - 5, 9, 9, '#1a1420'); R(x - 3, y - 4, 7, 7, '#ffe066'); R(x + 1, y - 3, 1, 4, '#1a1420'); R(x - 2, y, 3, 1, '#1a1420'); R(x - 2, y - 1, 1, 1, '#1a1420'); R(x, y - 3, 2, 1, '#1a1420'); } } }
// Reedclaws: a Scuttler sidles in and lifts its claw (telegraph) before it snips; a Bubbleclaw keeps its distance and puffs up (telegraph) before it spits 3 bubbles.
function updateReedclaw(e, dt, dx, dy, dist) { const T = e.T;
  const contact = (m = 1) => { if (dist < T.r + 6 && Math.abs(dy) < 12) hurtPlayer(T.dmg * m, e.x, e.y); };
  if (e.st === 'tele') { e.tt -= dt; if (e.tt <= 0) { const a = Math.atan2(dy, dx); if (e.type === 'crab') { e.st = 'snip'; e.tt = 0.18; e.vx = Math.cos(a) * 150; e.vy = Math.sin(a) * 150; }
      else { e.st = 'chase'; e.cd = 2.4; for (const o of [-0.3, 0, 0.3]) G.shots.push({ x: e.x, y: e.y - 8, vx: Math.cos(a + o) * 90, vy: Math.sin(a + o) * 90, r: 4, dmg: 9, t: 2.6, col: '#8ad8ff', bubble: true }); } } return contact(); }
  if (e.st === 'snip') { e.tt -= dt; moveBody(e, e.vx * dt, e.vy * dt, 5, 3); if (e.tt <= 0) { e.st = 'chase'; e.cd = 1.4; } return contact(1.3); }
  if (dist < 140 || e.st === 'chase') { e.st = dist > 230 ? 'wander' : 'chase';
    if (e.type === 'crab') { const side = Math.sin(e.t * 5) * 0.6; moveBody(e, (dx / dist - side * dy / dist) * T.speed * dt, (dy / dist * 0.7 + side * dx / dist) * T.speed * dt, 5, 3); if (dist < 30 && e.cd < 0) { e.st = 'tele'; e.tt = 0.45; } }
    else { const want = dist < 70 ? -1 : dist > 100 ? 1 : 0; moveBody(e, dx / dist * T.speed * want * dt, dy / dist * T.speed * want * dt, 5, 3); if (dist < 160 && e.cd < 0) { e.st = 'tele'; e.tt = 0.55; } } }
  else { if (e.cd < 0) { e.cd = 1.5 + Math.random() * 2; const a = Math.random() * 6.28; e.wx = Math.cos(a) * 16; e.wy = Math.sin(a) * 16; } moveBody(e, e.wx * dt, e.wy * dt, 5, 3); }
  contact(); }
// Grumblesnap, the grumpy grotto turtle (mid-boss). Pattern + timings in src/chapter2.js: every attack telegraphs first (tele), then acts, then recovers.
function startSnap() { const a = W.grotto.boss; G.boss = { kind: 'snap', x: a.x * TILE, y: a.y * TILE, hp: CH2.SNAP_HP, max: CH2.SNAP_HP, st: 'intro', ph: 'tele', t: 0, seq: 0, flash: 0, vx: 0, vy: 0, lock: false, ang: 1.57 };
  G.enemies.forEach((e) => (e.dead = true)); Audio8.music('snap'); Audio8.sfx('croak'); G.shake = 0.3;
  say(CH2.TALK.snapIntro, () => { if (!G.boss) return; G.boss.st = 'walk'; G.boss.ph = 'act'; G.boss.t = 0; G.banner = { text: 'GRUMBLESNAP, THE GROTTO TURTLE', t: 2 }; }); }
function updateSnap(dt) { const b = G.boss, M = CH2.SNAP_MOVES[b.st], dx = pl.x - b.x, dy = pl.y - b.y, dist = Math.hypot(dx, dy) || 1, rage = b.hp < b.max / 2;
  const next = () => { const n = CH2.snapNext(b.seq, rage); b.seq = n.seq; b.st = n.st; b.t = 0; b.ph = n.st === 'walk' ? 'act' : 'tele'; if (b.ph === 'tele') { b.ang = Math.atan2(dy, dx); G.teleLog = [...(G.teleLog || []).slice(-20), { st: b.st, ph: 'tele', t: G.t }]; } };
  const touch = (dmg) => { if (Math.hypot(dx, dy + 8) < 26) hurtPlayer(dmg, b.x, b.y); };
  if (b.st === 'walk') { moveBody(b, dx / dist * M.speed * dt, dy / dist * M.speed * dt, 18, 6); touch(M.dmg); if (b.t > M.dur) next(); return; }
  if (b.ph === 'tele') { if ((b.st === 'lunge' || b.st === 'bubbles') && b.t < M.tele * 0.6) b.ang = Math.atan2(dy, dx); if (b.st === 'spin') { b.vx = Math.cos(b.ang) * M.speed; b.vy = Math.sin(b.ang) * M.speed; }
    if (b.t >= M.tele) { b.ph = 'act'; b.t = 0; G.teleLog = [...(G.teleLog || []).slice(-20), { st: b.st, ph: 'act', t: G.t }];
      if (b.st === 'slam') { G.shake = 0.35; Audio8.sfx('hit3'); G.rings.push({ x: b.x, y: b.y, t: 0, r: M.radius, ground: true, tier: 1 }); dust(b.x, b.y, 12); if (Math.hypot(dx, dy) < M.radius + 4) hurtPlayer(M.dmg, b.x, b.y); }
      if (b.st === 'bubbles') { for (let i = 0; i < M.n; i++) { const a = b.ang + (i - (M.n - 1) / 2) * (M.spread / 2); G.shots.push({ x: b.x, y: b.y - 14, vx: Math.cos(a) * M.speed, vy: Math.sin(a) * M.speed, r: 5, dmg: M.dmg, t: 3, col: '#8ad8ff', bubble: true }); } Audio8.sfx('blast'); }
      if (b.st === 'lunge') { b.vx = Math.cos(b.ang) * M.speed; b.vy = Math.sin(b.ang) * M.speed; Audio8.sfx('croak'); } }
    return; }
  if (b.ph === 'act') { if (b.st === 'lunge') { moveBody(b, b.vx * dt, b.vy * dt, 18, 6); touch(M.dmg); }
    if (b.st === 'spin') { const x0 = b.x, y0 = b.y; moveBody(b, b.vx * dt, 0, 18, 6); if (b.x === x0) b.vx *= -1; moveBody(b, 0, b.vy * dt, 18, 6); if (b.y === y0) b.vy *= -1; touch(M.dmg); if (Math.random() < 0.3) dust(b.x, b.y, 1); }
    if (b.t >= M.act) { b.ph = 'rec'; b.t = 0; } return; }
  if (b.ph === 'rec' && b.t >= M.rec) next(); }
function drawSnapTele(ox, oy) { const b = G.boss, M = CH2.SNAP_MOVES[b.st]; if (!M || b.ph !== 'tele') return; const k = Math.min(1, b.t / M.tele), x = Math.round(b.x - ox), y = Math.round(b.y - oy);
  if (b.st === 'lunge') { const L = M.speed * M.act, c = Math.cos(b.ang), s = Math.sin(b.ang); ctx.globalAlpha = 0.25 + 0.3 * k; for (let i = 0; i < L; i += 3) R(x + c * i - 3, y + s * i - 2, 7, 4, '#ff5f6d'); ctx.globalAlpha = 1; }
  if (b.st === 'slam') { ctx.globalAlpha = 0.3 + 0.35 * Math.sin(G.t * 16) ** 2; ctx.fillStyle = '#ff5f6d'; ctx.beginPath(); ctx.ellipse(x, y, Math.max(1, M.radius * k), Math.max(1, M.radius * k * 0.4), 0, 0, 6.283); ctx.fill(); ctx.globalAlpha = 0.9; ctx.strokeStyle = '#ffd0d4'; ctx.beginPath(); ctx.ellipse(x, y, M.radius, M.radius * 0.4, 0, 0, 6.283); ctx.stroke(); ctx.globalAlpha = 1; }
  if (b.st === 'bubbles') { for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + G.t * 3, r = 18 - k * 12; R(x + Math.cos(a) * r - 1, y - 16 + Math.sin(a) * r * 0.6 - 1, 3, 3, '#bfe8ff'); } ctx.globalAlpha = 0.5; for (let i = 10; i < 90; i += 8) R(x + Math.cos(b.ang) * i, y - 14 + Math.sin(b.ang) * i, 2, 2, '#8ad8ff'); ctx.globalAlpha = 1; }
  if (b.st === 'spin') { for (let i = 0; i < 4; i++) R(x - 24 + Math.random() * 48, y - Math.random() * 6, 2, 2, '#c8b090'); }
  text('!', x, y - 66, '#ff5f6d', 14, 'center'); }
function drawSnap(b, ox, oy, shadow) { let pose = Math.floor(b.t * 3) % 2;
  if (b.ph === 'tele' && b.st === 'lunge') pose = 2; else if (b.ph === 'tele' && b.st === 'slam') pose = 3; else if (b.st === 'spin' && b.ph !== 'rec') pose = 4; else if (b.st === 'spin' && b.ph === 'rec') pose = 5;
  const fr = A.snap[pose], shake = b.ph === 'tele' && b.st !== 'intro' ? Math.round(Math.sin(G.t * 40)) : 0, x = Math.round(b.x - 36 - ox + shake), y = Math.round(b.y - 52 - oy); shadow(b.x, b.y, 26);
  ctx.drawImage(fr, x, y); if (b.flash > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6; ctx.drawImage(fr, x, y); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  if (pose === 5) for (let i = 0; i < 3; i++) { const a = G.t * 6 + i * 2.09; R(b.x - ox + Math.cos(a) * 12, y - 2 + Math.sin(a) * 3, 2, 2, '#ffe066'); } }
function snapDown() { const b = G.boss; b.st = 'down'; logRun({ kind: 'snap', level: P().level }); G.enemies.forEach((e) => (e.dead = true)); G.shots = []; burst(b.x, b.y - 16, '#7fd46c', 60, 140); G.shake = 0.5; Audio8.sfx('croak');
  const ups = C.gainXp(P(), CH2.REWARDS.snap.xp); P().bones += CH2.REWARDS.snap.bones; P().flags.snapDown = true;
  say(CH2.TALK.snapDown, () => { G.boss = null; Audio8.music(G.area.music); G.banner = { text: ups ? 'Grumblesnap calmed!  Lv ' + P().level : 'Grumblesnap calmed!', t: 3 }; toast('+' + CH2.REWARDS.snap.bones + ' bones. Tell Juni in the marsh.', 3); saveGame(true); }); }
G.CH2 = CH2; G.startSnap = startSnap; G.tryHook = tryHook; G.hookAim = hookAim; G.gateOpen = gateOpen; G.W = W; G.spawnEnemy = spawnEnemy;

// ---------------- Unleash transformation cutscene ----------------
G.craters = [];
function startTransform(stage) { G.cut = { t: 0, stage, flashed: false }; G.state = 'cut'; pl.dir = 0; pl.atk = 0; pl.dash = 0; pl.charge = false; Audio8.sfx('roar'); }
function updateCut(dt) {
  const c = G.cut; c.t += dt;
  if (!c.flashed && Math.random() < 0.35) { const a = Math.random() * 6.28; G.parts.push({ x: pl.x + Math.cos(a) * 18, y: pl.y - 6 + Math.sin(a) * 6, vx: Math.cos(a) * 20, vy: -20 - Math.random() * 25, life: 0.9, col: Math.random() < 0.5 ? '#9ad070' : '#e8f2c8', s: 1 }); } // drifting leaves

  if (!c.flashed && c.t >= 1.0) { c.flashed = true; pl.stage = c.stage; P().energy = Math.max(0, P().energy - 10); G.flash = 0.5; G.shake = 0.15;
    for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28, v = 60 + Math.random() * 140; G.parts.push({ x: pl.x, y: pl.y - 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5 - 60, g: 260, life: 0.9, col: i % 3 ? '#7a6a58' : '#bfb2a0', s: 1 + (Math.random() * 3 | 0) }); }
    burst(pl.x, pl.y - 16, STAGES[c.stage].aura, 40, 150); G.banner = { text: STAGES[c.stage].name.toUpperCase() + '!', t: 1.6 }; }
  if (c.t >= 1.75) { G.state = 'play'; G.cut = null; }
}

// ---------------- combat ----------------
function burst(x, y, col, n = 10, sp = 60) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = sp * (0.3 + Math.random()); G.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.4 + Math.random() * 0.4, col, s: 1 + (Math.random() * 2 | 0) }); } }
const float = (x, y, text, col = '#fff', big = false) => G.floats.push({ x, y, text: String(text), col, t: 0.9, big, vx: big ? (Math.random() - 0.5) * 20 : 0 });
const dust = (x, y, n = 5) => { for (let i = 0; i < n; i++) G.parts.push({ x: x + (Math.random() - 0.5) * 10, y: y - 1, vx: (Math.random() - 0.5) * 40, vy: -8 - Math.random() * 16, life: 0.3 + Math.random() * 0.2, col: Math.random() < 0.5 ? '#c8b090' : '#a08a6a', s: 2 }); };
const spark = (x, y, big, col) => { if (G.sparks.length < 16) { const a0 = Math.random() * 6.283; G.sparks.push({ x, y, t: 0, big, col, a: Math.random() * 0.8, sh: [0, 1, 2, 3, 4].map((i) => a0 + i * 1.257 + Math.random() * 0.5) }); } G.sparkCount = (G.sparkCount || 0) + 1; };
function auraColor() { const c = K.COSMETICS[P().cosmetics.aura]; return (c && (!c.forms || c.forms.includes(Math.max(1, pl.stage))) && c.color) || STAGES[Math.max(1, pl.stage)].aura; }
function boltColor() { const c = K.COSMETICS[P()?.cosmetics?.bolt]; return c?.color || '#e8ff9a'; } // holder cosmetics tint the aura only, never the fur
function beamColor() { const c = K.COSMETICS[P().cosmetics.beam]; return c?.color === 'rainbow' ? `hsl(${(G.t * 400) % 360},100%,65%)` : c?.color || '#7ff0ff'; }
function hurtPlayer(raw, fromX, fromY) {
  if (pl.inv > 0 || pl.dash > 0 || pl.pounce || G.state !== 'play') return;
  if (powersOn() && PW.shieldBlock(G.pu)) { pl.inv = 0.6; Audio8.sfx('block'); float(pl.x, pl.y - 30, 'BLOCK', '#f6e7c8'); burst(pl.x, pl.y - 12, '#f6e7c8', 8); return; }
  const dmg = assistOn() ? Math.max(1, Math.round(C.damageTaken(P(), raw, { stage: pl.stage }) * ASSIST.dmg)) : C.damageTaken(P(), raw, { stage: pl.stage }); P().hp -= dmg; pl.inv = 0.9; pl.flash = 0.2; G.shake = 0.18; G.hitstop = Math.max(G.hitstop, 0.05); Audio8.sfx('hurt');
  const a = Math.atan2(pl.y - fromY, pl.x - fromX); pl.kx = Math.cos(a) * 160; pl.ky = Math.sin(a) * 160; if (SET.dmgNums !== false) float(pl.x, pl.y - 30, dmg, '#ff6b6b'); spark(pl.x, pl.y - 14, false, '#ff6b6b');
  if (P().hp <= 0) die();
}
function die() {
  P().hp = 0; Audio8.sfx('die'); pl.ascend = false;
  if (G.mode === 'tourney') return tourneyResult(false);
  if (G.mode !== 'story') { G.run.deaths++; toast('Fainted! +1 death. Back on your paws...'); C.init(P()); pl.inv = 2; if (G.mode === 'rush') { pl.x = 20 * TILE; pl.y = 14 * TILE; } else enterArea('village', 20.5, 9); return; }
  P().deaths++; G.state = 'gameover';
  openMenu({ title: 'You fainted...', noBack: true, items: [{ label: 'Continue from last save', act: () => { G.menu = null; continueGame(); } }, { label: 'Title screen', act: () => { G.menu = null; toTitle(); } }] });
}
function hitEnemy(e, dmg, ang, kb, isBoss) { if (isBoss && e.kind === 'snap') { if (e.st === 'spin' && e.ph === 'act') { dmg = Math.max(1, Math.round(dmg * 0.3)); float(e.x, e.y - 50, 'TINK', '#c8c8d0'); } else if (e.st === 'spin' && e.ph === 'rec') dmg = Math.round(dmg * 1.5); } if (powersOn() && PW.has(G.pu, 'berry')) dmg = Math.max(1, Math.round(dmg * (G.pu.berry.dmgMult || 1)));
  const big = kb > 150; e.hp = Math.max(0, e.hp - dmg); e.flash = 0.12; e.hurt = 0.16; if (SET.dmgNums !== false) float(e.x + (Math.random() - 0.5) * 6, e.y - (isBoss ? 40 : 20), dmg, big ? '#ffb13d' : pl.ascend ? '#ffe066' : '#fff', big); burst(e.x, e.y - 8, '#fff6c0', 5);
  spark(e.x + (Math.random() - 0.5) * 4, e.y - (isBoss ? 20 : 9), big); G.hitstop = Math.max(G.hitstop, big ? 0.07 : 0.035); G.lastHit = G.t;
  if (!isBoss) { e.vx = Math.cos(ang) * kb; e.vy = Math.sin(ang) * kb; e.kb = 0.18; e.st = 'chase'; }
  G.shake = Math.max(G.shake, big ? 0.12 : 0.05);
  if (e.hp <= 0) isBoss ? bossDown() : killEnemy(e);
}
function killEnemy(e) {
  if (e.type === 'ghost') { e.dead = true; burst(e.x, e.y - 12, '#d0c0ff', 30, 100); return tourneyResult(true); }
  burst(e.x, e.y - 6, e.type === 'crab' ? '#7ad0c8' : e.type === 'bubbler' ? '#a89cf0' : e.type === 'kitten' ? '#e0a060' : e.type === 'boar' ? '#b07a52' : '#bdb8b0', 12); Audio8.sfx('hit3'); e.dead = true;
  G.corpses.push({ art: e.T.art, x: e.x, y: e.y, t: 0, dir: Math.sign(e.x - pl.x) || 1 }); G.hitstop = Math.max(G.hitstop, 0.06);
  if (e.type === 'kitten') dailyEv('kit'); else if (e.type === 'boar') dailyEv('boar');
  if (G.mode !== 'story') return;
  const bones = PW.has(G.pu, 'magnet') ? Math.round(e.T.bones * (G.pu.magnet.boneMult || PW.POWERUPS.magnet.boneMult)) : e.T.bones;
  const ups = C.gainXp(P(), e.T.xp); P().bones += bones; dailyEv('bones', bones); float(e.x, e.y - 24, `+${e.T.xp}xp  +${bones} bones`, '#9effa0');
  if (e.type === 'kitten') { P().flags.kitsDefeated = (P().flags.kitsDefeated || 0) + 1; questNote('kit'); }
  if (Math.random() < 0.12) G.drops.push({ x: e.x, y: e.y, id: 'bone', t: 12 });
  else if (Math.random() < PW.DROP_CHANCE) spawnPowerup(null, e.x, e.y);
  checkPowerUnlocks();
  if (ups) { Audio8.sfx('level'); G.banner = { text: `Level up! Lv ${P().level}  (+${ups * 3} stat points)`, t: 3 }; burst(pl.x, pl.y - 16, '#ffe066', 30, 90); maybeGuideUpgrades(true); }
  else onUpgradeAvailable();
}
G.drops = [];
function checkPowerUnlocks() { if (G.mode !== 'story' || !G.p) return; const n = PW.checkUnlocks(P());
  for (const id of n) { const a = PW.ABILITIES[id]; G.banner = { text: `New power: ${a.name}!`, t: 3 }; toast(`${a.desc} Press E or tap the power button (cooldown ${a.cd}s)`, 4); Audio8.sfx('level'); }
  if (n.length) { syncPowerBtn(); collarCheck(); onUpgradeAvailable(); } }
function syncPowerBtn() { const b = document.getElementById('powBtn'), eq = G.mode === 'story' && G.p ? PW.ensure(G.p).eq : ''; document.body.classList.toggle('haspow', !!eq);
  if (b && b.dataset.eq !== eq) { b.dataset.eq = eq; b.querySelector('small').textContent = eq ? { spin: 'spin', pounce: 'pounce', bark: 'bark' }[eq] : 'power'; } }
G.checkPowerUnlocks = checkPowerUnlocks;
function areaHit(x, y, r, dmg, kb, stun) { let any = false;
  for (const e of G.enemies) if (!e.dead && Math.hypot(e.x - x, e.y - 6 - y) < r + e.T.r) { if (stun) e.stun = stun; hitEnemy(e, dmg, Math.atan2(e.y - y, e.x - x), kb); any = true; }
  const b = G.boss; if (b && b.st !== 'intro' && b.hp > 0 && Math.hypot(b.x - x, b.y - 14 - y) < r + 20) { hitEnemy(b, dmg, 0, 0, true); any = true; }
  if (any) Audio8.sfx('hit'); return any; }
const MOVE_COL = [['#f6e7c8'], ['#f6e7c8'], ['#8ad8ff', '#f6e7c8'], ['#ff9ad8', '#8af0c8', '#c8a8ff']]; // per move tier: rings / swirl colours
function spinHit(st, dmg, radius, tier) { G.spinT = 0.4; G.spinTier = tier; Audio8.sfx('spin'); dust(pl.x, pl.y, 6 + tier * 2); areaHit(pl.x, pl.y - 6, radius, dmg, st.kb);
  if (st.deflect) G.shots = G.shots.filter((s) => s.mine || Math.hypot(s.x - pl.x, s.y - pl.y + 6) > radius + 4); }
function usePower() { if (!powersOn()) return; const p = P(), id = PW.ensure(p).eq; if (!id) return toast('No power yet: Menu > Powers (learn with Bones or by playing)');
  if (pl.pounce || pl.charge) return;
  if (G.lastLand != null && PW.canTwister(p, G.t - G.lastLand)) { // combo finisher: Pounce landing -> Tail Spin
    const st = PW.abilityStats(p, 'spin'), c = PW.COMBOS.twister; G.lastLand = null; G.lastCombo = { id: 'twister', t: G.t };
    spinHit(st, PW.abilityDamage(C.attackDamage(p, 1, { stage: pl.stage }), 'spin', st.dmg * c.dmg), st.radius + c.radius, Math.max(2, st.tier)); float(pl.x, pl.y - 36, 'PAW TWISTER!', '#ff9ad8', true); return syncPowerBtn(); }
  const a = PW.abilityStats(p, id); if (!PW.tryUse(G.cds, id, a.cd)) return toast(`${a.name} ready in ${G.cds[id].toFixed(1)}s`, 0.8);
  const dmg = PW.abilityDamage(C.attackDamage(p, 1, { stage: pl.stage }), id, a.dmg); G.lastPower = { id, t: G.t, tier: a.tier, radius: a.radius, cd: a.cd, dmg };
  if (id === 'spin') spinHit(a, dmg, a.radius, a.tier);
  else if (id === 'pounce') { const [fx, fy] = DV[pl.dir]; let dist = 0; while (dist < a.range && !collide(pl.x + fx * (dist + 4), pl.y + fy * (dist + 4))) dist += 4;
    pl.pounce = { t: 0, dur: 0.3, x0: pl.x, y0: pl.y, x1: pl.x + fx * dist, y1: pl.y + fy * dist, dmg, r: a.radius, kb: a.kb, stun: a.stun, tier: a.tier }; pl.inv = Math.max(pl.inv, 0.45); Audio8.sfx('pounce'); dust(pl.x, pl.y, 6); }
  else if (id === 'bark') { Audio8.sfx('bark'); G.rings.push({ x: pl.x, y: pl.y - 8, t: 0, r: a.radius, tier: a.tier }); float(pl.x, pl.y - 36, 'BORK!', MOVE_COL[a.tier][0], true);
    G.shots = G.shots.filter((s) => s.mine || Math.hypot(s.x - pl.x, s.y - pl.y + 8) > a.radius); areaHit(pl.x, pl.y - 6, a.radius, dmg, a.kb, a.stun); G.shake = Math.max(G.shake, 0.1);
    if (a.heal) { p.hp = Math.min(D().maxHp, p.hp + D().maxHp * a.heal); float(pl.x, pl.y - 26, '+HP', '#7dff8a'); } }
  syncPowerBtn(); }
G.usePower = usePower;
function grabPowerup(id) { const d = PW.POWERUPS[id], p = P(), act = PW.applyPowerup(G.pu, id, powersOn() ? p : null); Audio8.sfx('powerup'); burst(pl.x, pl.y - 12, d.col, 14, 80); G.lastPickup = { id, t: G.t };
  if (id === 'bloom') p.hp = Math.min(D().maxHp, p.hp + D().maxHp * act.heal); G.banner = { text: `${d.name}! ${d.desc}`, t: 1.8 }; }
G.grabPowerup = grabPowerup;
function attackHitbox() { const [fx, fy] = DV[pl.dir]; return { x: pl.x + fx * 14, y: pl.y - 8 + fy * 12, r: pl.combo === 2 ? 15 : 12 }; }
function updatePlayer(dt) {
  const p = P(), d = D(), [mx, my] = moveVec();
  pl.beamT -= dt; pl.inv = Math.max(0, pl.inv - dt); pl.flash = Math.max(0, pl.flash - dt); pl.dashCD -= dt; pl.blastCD -= dt; pl.comboT -= dt; pl.chargeT -= dt; G.spinT = Math.max(0, (G.spinT || 0) - dt);
  if (powersOn()) { PW.tickCds(G.cds, dt); for (const id of PW.tickPowerups(G.pu, dt)) { toast(`${PW.POWERUPS[id].name} wore off`, 1.2); Audio8.sfx('expire'); }
    if (PW.has(G.pu, 'bloom')) p.hp = Math.min(d.maxHp, p.hp + (G.pu.bloom.regen || PW.POWERUPS.bloom.regen) * dt);
    if (pressed.swap) { const id = PW.cycle(p); if (id) { toast(`Power: ${PW.ABILITIES[id].name}`, 1.2); syncPowerBtn(); } else toast('No powers yet: Menu > Powers'); }
    if (pressed.power) usePower(); }
  else if (pressed.power) toast('Powers are off in prize runs: same build for everyone', 1.5);
  if (pl.hook) { const h = pl.hook; h.t += dt; if (h.t > h.cast) { const k = Math.min(1, (h.t - h.cast) / h.dur); pl.x = h.x0 + (h.x1 - h.x0) * k; pl.y = h.y0 + (h.y1 - h.y0) * k; if (k >= 1) { pl.hook = null; dust(pl.x, pl.y, 6); Audio8.sfx('dash'); } } return; }
  if (G.area.id === 'village' && G.mode === 'story' && !gateOpen() && pl.x < 2.7 * TILE && pl.y > 13.6 * TILE && pl.y < 16.4 * TILE && (G._gateT || 0) < G.t) { G._gateT = G.t + 3; toast(CH2.TALK.gateShut, 2.6); }
  if (pl.pounce) { const q = pl.pounce; q.t += dt; const k = Math.min(1, q.t / q.dur); moveBody(pl, q.x0 + (q.x1 - q.x0) * k - pl.x, q.y0 + (q.y1 - q.y0) * k - pl.y, 5, 3);
    if (k >= 1) { pl.pounce = null; dust(pl.x, pl.y, 10); const r = q.r || PW.ABILITIES.pounce.radius, tier = q.tier || 1; G.rings.push({ x: pl.x, y: pl.y, t: 0, r: 22 + (tier - 1) * 6, ground: true, tier }); G.shake = Math.max(G.shake, 0.08); Audio8.sfx('hit3');
      const dazed = G.enemies.some((e) => !e.dead && e.stun > 0 && Math.hypot(e.x - pl.x, e.y - 6 - pl.y + 4) < r + e.T.r); let dmg = q.dmg;
      if (dazed) { dmg = Math.round(dmg * PW.COMBOS.stunPounce.dmg); G.lastCombo = { id: 'stunPounce', t: G.t }; float(pl.x, pl.y - 36, 'STUN POUNCE!', '#8ad8ff', true); }
      areaHit(pl.x, pl.y - 4, r, dmg, q.kb || PW.ABILITIES.pounce.kb, q.stun || 0); G.lastLand = G.t; } return; }
  // Ascend toggle + drain
  if (pressed.ascend) { const top = C.unlockedStage(p);
    if (pl.stage >= top) { if (pl.stage) { pl.stage = 0; toast('Unleash released'); Audio8.sfx('dash'); } }
    else if (p.energy >= C.ASCEND_COST) startTransform(pl.stage + 1); else toast(`Need ${C.ASCEND_COST} energy to Unleash`); }
  if (pl.stage) { p.energy -= C.ASCEND_DRAIN[pl.stage] * dt; if (Math.random() < 0.5 + pl.stage * 0.15) G.parts.push({ x: pl.x + (Math.random() - 0.5) * (14 + pl.stage * 8), y: pl.y - Math.random() * 8, vx: (Math.random() - 0.5) * 10, vy: -40 - Math.random() * 40 * pl.stage, life: 0.4 + pl.stage * 0.1, col: Math.random() < 0.3 ? '#ffffff' : auraColor(), s: Math.random() < 0.5 ? 1 : 2 }); if (p.energy <= 0) { p.energy = 0; pl.stage = 0; toast('Out of energy'); } }
  // charge
  pl.charge = held.charge && pl.atk <= 0 && pl.dash <= 0;
  if (pl.charge) { p.energy = Math.min(d.maxEnergy, p.energy + 32 * dt); pl.chargeT = 0.6; if (Math.random() < 0.7) { const a = Math.random() * 6.28; G.parts.push({ x: pl.x + Math.cos(a) * 22, y: pl.y - 12 + Math.sin(a) * 18, vx: -Math.cos(a) * 60, vy: -Math.sin(a) * 50, life: 0.35, col: auraColor(), s: 1 }); } if (Math.random() < dt * 8) Audio8.sfx('charge'); }
  // dash
  if (pressed.dash && pl.dashCD <= 0 && !pl.charge) { pl.dash = 0.18; pl.dashCD = 0.45; Audio8.sfx('dash'); dust(pl.x, pl.y, 4); if (mx || my) pl.dir = Math.abs(mx) > Math.abs(my) ? (mx < 0 ? 2 : 3) : (my < 0 ? 1 : 0); }
  // attack / talk
  if (pressed.atk && !pl.charge) { if (pl.atk <= 0 && !tryInteract() && !tryHook()) { pl.combo = pl.comboT > 0 ? (pl.combo + 1) % 3 : 0; pl.atk = pl.combo === 2 ? 0.3 : 0.2; pl.hitDone = false; pl.comboT = pl.atk + 0.35; Audio8.sfx('swing'); tutNote('attack'); } }
  if (pressed.blast && !pl.charge && pl.blastCD <= 0) { const cost = 14; if (p.energy >= cost) { p.energy -= cost; const charged = pl.chargeT > 0; pl.blastCD = 0.35; const [fx, fy] = DV[pl.dir];
      G.shots.push({ x: pl.x + fx * 10, y: pl.y - 12 + fy * 6, vx: fx * 240, vy: fy * 240, r: charged ? 7 : 4, dmg: C.attackDamage(p, 'blast', { charged, stage: pl.stage }), mine: true, t: 1.2, col: beamColor(), big: charged });
      Audio8.sfx('blast'); pl.chargeT = 0; pl.beamT = 0.28; tutNote('special'); } else toast('Not enough energy (hold C to rest)'); }
  // movement
  const zoom = powersOn() && PW.has(G.pu, 'zoomies'); let spd = 78 * [1, 1.25, 1.35, 1.45][pl.stage] * (zoom ? G.pu.zoomies.speed || PW.POWERUPS.zoomies.speed : 1);
  if (zoom && pl.moving && Math.random() < 0.35) dust(pl.x, pl.y, 1);
  if (pl.dash > 0) { pl.dash -= dt; const [fx, fy] = DV[pl.dir]; moveBody(pl, fx * 270 * dt, fy * 270 * dt, 5, 3); if (G.trail.length < 4 && (!G.trail.length || Math.hypot(G.trail[G.trail.length - 1].x - pl.x, G.trail[G.trail.length - 1].y - pl.y) > 7)) G.trail.push({ x: pl.x, y: pl.y, t: 0.2 }); }
  else if (pl.charge) pl.moving = false;
  else { const sl = pl.atk > 0 ? 0.25 : 1; pl.moving = !!(mx || my) && pl.atk <= 0;
    if (mx || my) { if (pl.atk <= 0) pl.dir = Math.abs(mx) > Math.abs(my) ? (mx < 0 ? 2 : 3) : (my < 0 ? 1 : 0); moveBody(pl, mx * spd * sl * dt, my * spd * sl * dt, 5, 3); }
    pl.walk += pl.moving ? dt * Math.hypot(mx, my) : 0; }
  if (pl.kx || pl.ky) { moveBody(pl, pl.kx * dt, pl.ky * dt, 5, 3); pl.kx *= 0.82; pl.ky *= 0.82; if (Math.abs(pl.kx) + Math.abs(pl.ky) < 5) pl.kx = pl.ky = 0; }
  if (G.boss && G.boss.lock) pl.y = Math.min(pl.y, 15.3 * TILE);
  // melee hit window
  if (pl.atk > 0) { pl.atk -= dt; const el = (pl.combo === 2 ? 0.3 : 0.2) - pl.atk;
    if (!pl.hitDone && el > 0.05) { pl.hitDone = true; const hb = attackHitbox(), dmg = C.attackDamage(p, pl.combo, { stage: pl.stage }), kb = pl.combo === 2 ? 220 : 70; let any = false;
      for (const e of G.enemies) if (!e.dead && Math.hypot(e.x - hb.x, e.y - 6 - hb.y) < hb.r + e.T.r) { hitEnemy(e, dmg, Math.atan2(e.y - pl.y, e.x - pl.x), kb); any = true; }
      const b = G.boss; if (b && b.st !== 'intro' && b.hp > 0 && Math.hypot(b.x - hb.x, b.y - 14 - hb.y) < hb.r + 20) { hitEnemy(b, dmg, 0, kb, true); any = true; }
      if (any) Audio8.sfx(pl.combo === 2 ? 'hit3' : 'hit'); } }
  // exits
  for (const ex of G.area.exits) { const tx = pl.x / TILE, ty = pl.y / TILE; if (tx >= ex.x && tx <= ex.x + ex.w && ty >= ex.y && ty <= ex.y + ex.h && !G.fadeTo) { if (G.mode === 'rush' || (ex.req === 'ch2' && !gateOpen())) continue; G.fadeTo = ex; } }
}
function updateEnemies(dt) {
  for (const e of G.enemies) { if (e.dead) continue; e.flash -= dt; e.t += dt; e.cd -= dt; if (e.type === 'ghost') { updateGhost(e, dt); continue; }
    const dx = pl.x - e.x, dy = pl.y - e.y, dist = Math.hypot(dx, dy), T = e.T;
    e.hurt = (e.hurt || 0) - dt; if (e.kb > 0) { e.kb -= dt; moveBody(e, e.vx * dt, e.vy * dt, 5, 3); continue; }
    if (e.stun > 0) { e.stun -= dt; continue; }
    if (e.type === 'crab' || e.type === 'bubbler') { updateReedclaw(e, dt, dx, dy, dist); continue; }
    if (e.type === 'boar' && e.st === 'charge') { moveBody(e, e.vx * dt, e.vy * dt, 6, 3); if ((e.t -= 0) && e.cd < 0) { e.st = 'chase'; e.cd = 2; } }
    else if (e.type === 'boar' && e.st === 'wind') { if (e.cd < 0) { e.st = 'charge'; const a = Math.atan2(dy, dx); e.vx = Math.cos(a) * 175; e.vy = Math.sin(a) * 175; e.cd = 0.6; } }
    else if (dist < 130 || e.st === 'chase') { e.st = dist > 220 ? 'wander' : 'chase';
      const sp = T.speed * (e.type === 'kitten' ? (Math.sin(e.t * 9) > 0 ? 1.5 : 0.4) : 1); moveBody(e, dx / dist * sp * dt, dy / dist * sp * dt, 5, 3);
      if (e.type === 'boar' && dist < 90 && e.cd < 0) { e.st = 'wind'; e.cd = 0.55; }
      if (e.type === 'golem' && dist < 150 && e.cd < 0) { e.cd = 2.4; const a = Math.atan2(dy, dx); G.shots.push({ x: e.x, y: e.y - 14, vx: Math.cos(a) * 105, vy: Math.sin(a) * 105, r: 4, dmg: 12, t: 2.5, col: '#8f8a84', rock: true }); } }
    else { if (e.cd < 0) { e.cd = 1.5 + Math.random() * 2; const a = Math.random() * 6.28; e.wx = Math.cos(a) * 18; e.wy = Math.sin(a) * 18; } moveBody(e, e.wx * dt, e.wy * dt, 5, 3); }
    if (dist < T.r + 6 && Math.abs(dy) < 12) hurtPlayer(T.dmg * (e.st === 'charge' ? 1.3 : 1), e.x, e.y);
  }
  G.enemies = G.enemies.filter((e) => !e.dead);
}
function updateShots(dt) {
  for (const s of G.shots) { s.x += s.vx * dt; s.y += s.vy * dt; s.t -= dt; if (s.mine && Math.random() < 0.15) G.parts.push({ x: s.x, y: s.y, vx: 0, vy: 0, life: 0.18, col: s.col, s: s.big ? 3 : 2 });
    if (solidAt(s.x, s.y + 8) && !G.area.get(Math.floor(s.x / TILE), Math.floor((s.y + 8) / TILE)).match(/[~w]/)) s.t = 0;
    if (s.mine) { for (const e of G.enemies) if (!e.dead && s.t > 0 && Math.hypot(e.x - s.x, e.y - 8 - s.y) < e.T.r + s.r) { hitEnemy(e, s.dmg, Math.atan2(s.vy, s.vx), 120); s.t = 0; Audio8.sfx('hit'); dailyEv('howl'); }
      const b = G.boss; if (b && b.hp > 0 && b.st !== 'intro' && s.t > 0 && Math.hypot(b.x - s.x, b.y - 16 - s.y) < 22 + s.r) { hitEnemy(b, s.dmg, 0, 0, true); s.t = 0; Audio8.sfx('hit'); dailyEv('howl'); } }
    else if (Math.hypot(pl.x - s.x, pl.y - 10 - s.y) < s.r + 7) { hurtPlayer(s.dmg, s.x, s.y); s.t = 0; }
    if (s.t <= 0) burst(s.x, s.y, s.col, 5); }
  G.shots = G.shots.filter((s) => s.t > 0);
}

// ---------------- Cate, the Catnip Queen ----------------
function startBoss(intro = true) {
  const a = W.mountain.boss; G.boss = { x: a.x * TILE, y: a.y * TILE, hp: 700, max: 700, st: 'intro', t: 0, cd: 1, vx: 0, vy: 0, flash: 0, lock: true, seq: 0 };
  if (G.mode === 'rush') { G.boss.hp = G.boss.max = 900; }
  Audio8.music('cate'); Audio8.sfx('meow'); G.shake = 0.4;
  const go = () => { G.boss.st = 'hop'; G.boss.t = 0; G.banner = { text: 'CATE, THE CATNIP QUEEN', t: 2 }; };
  if (intro) say([['Cate', 'Mrrrowww~! A little doggy came all the way up here? This kibble is MINE now.'], ['Cate', 'Every kit I cuddle makes me stronger. Let\'s see how well you fetch!']], go); else go();
}
function bossShootRing(n, sp) { const b = G.boss, off = Math.random(); for (let i = 0; i < n; i++) { const a = (i + off) / n * 6.283; G.shots.push({ x: b.x, y: b.y - 16, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 4, dmg: 12, t: 3, col: '#b8a0d8' }); } Audio8.sfx('blast'); }
const SNAP_TOP_Y = 5.5 * TILE;
function updateBoss(dt) {
  const b = G.boss; if (!b || b.hp <= 0) return; b.t += dt; b.flash -= dt; if (b.st === 'intro') return;
  if (b.kind === 'snap') { updateSnap(dt); if (G.boss === b && b.st !== 'down') b.y = Math.max(SNAP_TOP_Y, b.y); return; } // keep him off the top rows so the phone HUD stays clear
  if (b.st !== b._ls || b.t < (b._lt ?? 0)) { b._ls = b.st; if (b.st === 'spit' || b.st === 'pounce' || b.st === 'summon') { (G.teleLog ||= []).push({ boss: 'cate', move: b.st, t: G.t }); if (G.teleLog.length > 40) G.teleLog.shift(); } } b._lt = b.t;
  const rage = b.hp < b.max / 2, dx = pl.x - b.x, dy = pl.y - b.y, dist = Math.hypot(dx, dy) || 1, k = rage ? 1.35 : 1;
  const next = () => { const order = ['hop', 'spit', 'pounce', 'hop', 'summon', 'pounce', 'spit']; b.seq = (b.seq + 1) % order.length; b.st = order[b.seq]; b.t = 0; };
  if (b.st === 'hop') { const sp = 38 * k * (Math.sin(b.t * 7) > 0 ? 1.6 : 0.3); moveBody(b, dx / dist * sp * dt, dy / dist * sp * dt, 14, 6); if (b.t > 2.2) next(); }
  else if (b.st === 'spit') { if (b.t > 0.5 && !b.s1) { b.s1 = 1; bossShootRing(rage ? 16 : 12, 85); } if (rage && b.t > 1.1 && !b.s2) { b.s2 = 1; bossShootRing(16, 70); } if (b.t > 1.6) { b.s1 = b.s2 = 0; next(); } }
  else if (b.st === 'pounce') { if (b.t < 0.7) { b.tx = pl.x; b.ty = pl.y; } else if (b.t < 1.25) { if (!b.pv) { const a = Math.atan2(b.ty - b.y, b.tx - b.x); b.vx = Math.cos(a) * 240 * k; b.vy = Math.sin(a) * 240 * k; b.pv = 1; Audio8.sfx('meow'); } moveBody(b, b.vx * dt, b.vy * dt, 14, 6); } else { b.pv = 0; G.shake = 0.2; burst(b.x, b.y, '#ffffff', 14); next(); } }
  else if (b.st === 'summon') { if (b.t > 0.6 && !b.s1) { b.s1 = 1; for (let i = 0; i < (rage ? 3 : 2); i++) { const e = spawnEnemy('kitten', b.x + (i - 1) * 30, b.y + 20); e.st = 'chase'; burst(e.x, e.y, '#e0a060', 10); } Audio8.sfx('meow'); } if (b.t > 1.4) { b.s1 = 0; next(); } }
  // absorb nearby kittens to heal
  for (const e of G.enemies) if (!e.dead && e.type === 'kitten' && Math.hypot(e.x - b.x, e.y - b.y) < 24 && b.st !== 'summon') { e.dead = true; b.hp = Math.min(b.max, b.hp + 45); float(b.x, b.y - 48, 'PURR! +45', '#d8a050'); burst(b.x, b.y - 16, '#e0a060', 20); Audio8.sfx('meow'); }
  if (Math.hypot(dx, dy + 8) < 24) hurtPlayer(b.st === 'pounce' ? 22 : 16, b.x, b.y);
}
function bossDown() { if (G.mode === 'story') logRun({ kind: 'cate', level: P().level });
  const b = G.boss; if (b.kind === 'snap') return snapDown(); b.st = 'down'; G.enemies.forEach((e) => (e.dead = true)); G.shots = []; burst(b.x, b.y - 16, '#e0a060', 60, 140); G.shake = 0.6; Audio8.sfx('die');
  if (G.mode === 'rush') { b.lock = false; K.contribute(G.root, 'cate_defeats', 'you'); return finishRun(); }
  const ups = C.gainXp(P(), 150); P().bones += 60; dailyEv('bones', 60); P().flags.cateDown = true; K.contribute(G.root, 'cate_defeats', 'you'); saveNet();
  say([['Cate', 'Mrrp?! You... ruffled my perfect fur!'], ['Cate', 'Fine! Keep your crunchy kibble. I\'ll find a comfier throne. This isn\'t over, doggy!'], ['Shiba', 'Woof! She dropped the pack\'s kibble... and something glowing.']],
    () => { G.boss = null; Audio8.music('mountain'); if (!P().orbs.includes('orb5')) G.area.pickups.push({ key: 'orb5', kind: 'orb', n: 5, x: b.x / TILE, y: b.y / TILE }); G.banner = { text: ups ? `Cate defeated!  Lv ${P().level}` : 'Cate defeated!', t: 3 }; saveGame(true); });
}

// ---------------- pickups ----------------
function updatePickups(dt = 1 / 60) {
  const p = P(), mag = powersOn() && PW.has(G.pu, 'magnet');
  if (mag) for (const d of [...G.drops, ...G.puDrops]) { const dx = pl.x - d.x, dy = pl.y - d.y, m = Math.hypot(dx, dy); if (m < (G.pu.magnet.radius || PW.POWERUPS.magnet.radius) && m > 1) { d.x += dx / m * 150 * dt; d.y += dy / m * 150 * dt; } }
  for (const d of G.puDrops) { d.t -= dt; if (powersOn() && Math.hypot(d.x - pl.x, d.y - pl.y) < 12) { d.t = 0; grabPowerup(d.id); } }
  G.puDrops = G.puDrops.filter((d) => d.t > 0);
  for (const it of G.area.pickups) { if (G.mode !== 'story') break; if (p.flags['got_' + it.key]) continue;
    if (Math.hypot(it.x * TILE - pl.x, it.y * TILE - pl.y) < 12) { p.flags['got_' + it.key] = true;
      tutNote('pickup'); if (it.kind === 'orb') giveOrb(it.n); else if (it.kind === 'treat') gotTreat(); else if (it.kind === 'hook') { p.flags.hook = true; Audio8.sfx('level'); G.banner = { text: 'Got the ' + CH2.NAMES.item + '!', t: 3 }; toast(CH2.TALK.hookGot, 4); burst(pl.x, pl.y - 14, '#c8c8d0', 20, 70); } else { C.addItem(p, it.id); Audio8.sfx('pickup'); toast(`Found ${C.ITEMS[it.id].name}`); } saveGame(true); } }
  if (G.mode === 'story') for (const it of Q.worldItems(p, G.area.id)) if (Math.hypot(it.x * TILE - pl.x, it.y * TILE - pl.y) < 12 && Q.collect(p, it.quest)) { Audio8.sfx('pickup'); tutNote('pickup'); G.banner = { text: `Found ${it.name}!`, t: 2 }; burst(pl.x, pl.y - 12, '#8ad8ff', 14, 60); questNote(); saveGame(true); }
  for (const d of G.drops) { d.t -= dt; if (Math.hypot(d.x - pl.x, d.y - pl.y) < 12 && G.mode === 'story') { d.t = 0; tutNote('pickup'); C.addItem(p, d.id); Audio8.sfx('pickup'); toast('Bone Biscuit!'); } }
  G.drops = G.drops.filter((d) => d.t > 0);
  if (G.mode === 'hunt') for (const o of G.hunt.orbs) if (o.area === G.area.id && !G.hunt.got.includes(o.id) && Math.hypot(o.x * TILE - pl.x, o.y * TILE - pl.y) < 12) { G.hunt.got.push(o.id); K.contribute(G.root, 'hunt_orbs', 'you'); Audio8.sfx('orb'); G.banner = { text: `Hunt lily ${G.hunt.got.length}/${C.LILY_COUNT}`, t: 2 }; }
}

// ---------------- Pond restoration + Pondo the Pond Toad (no wishes, no summoning) ----------------
function startWish() {
  const golden = G.mode === 'story' && G.net.useGolden && K.goldenOrbEligible(G.holdU || 0);
  G.state = 'wish'; G.wish = { t: 0, phase: 'rise', golden }; if (golden) { const r = K.goldenSummon(G.root, G.holdU || 0); if (r.ok) { P().cosmetics.title = 'title_golden'; saveNet(); } } pl.x = 20 * TILE; pl.y = 9.5 * TILE; pl.dir = 1; pl.ascend = false; Audio8.music('wish'); Audio8.sfx('croak');
}
function updateWish(dt) {
  const w = G.wish; w.t += dt;
  if (w.phase === 'rise' && w.t > 2.4) { w.phase = 'talk'; Audio8.sfx('croak');
    if (G.mode === 'hunt') return say([['Pondo', 'Croak. Five hunt lilies, and quick about it too. Your time is logged on the Pond Network.']], () => { w.phase = 'leave'; w.t = 0; finishRun(); });
    say([['Pondo', 'Croak! Water! Real water! Who filled my pond?'], ['Pondo', 'I am Pondo. I keep this pond clean. Keep those lilies, pup: their strength is yours now.'], ['Pondo', 'Here, some Lily Tea from the shallows. Now shoo, I have algae to sort.']], () => {
      C.restorePond(P()); Audio8.sfx('level'); burst(pl.x, pl.y - 16, '#9effe0', 50, 120); toast('Pond restored! Got Lily Tea x2'); w.phase = 'leave'; w.t = 0; saveGame(true); }); }
  if (w.phase === 'leave' && w.t > 1.6) { G.state = G.state === 'wish' ? 'play' : G.state; G.wish = null; if (G.mode === 'story') { Audio8.music(G.area.music); G.banner = { text: P().flags.cateDown ? 'CHAPTER 1 CLEAR!' : 'The pond is full again!', t: 3 }; if (CH2.ch2Open(P())) { _qT = -3; toast('Chapter 2: the reed gate west of the village creaked open. Reedwater Marsh awaits!', 3.4); } } }
}

// ---------------- network modes (simulated) ----------------
const STD_BUILD = () => { const p = C.newPlayer(); p.level = 6; p.stats = { str: 11, def: 8, vit: 9, enr: 9 }; p.inventory = { bone: 3, tea: 2 }; return C.init(p); }; // fixed build so boards are fair
let storySave = null;
function startRun(mode) {
  storySave = G.p ? JSON.parse(JSON.stringify(G.p)) : null; if (G.mode === 'story' && G.p) saveGame(true);
  hideGuideTip(); G.guideQ = null; G.tut = null; hideCoach(); // prize runs: no power guide (powers are off)
  const p = STD_BUILD(); p.cosmetics = { ...(storySave?.cosmetics || G.net.cos || p.cosmetics) }; p.lookTier = storySave ? PW.collarTier(storySave) : 0; G.p = p; G.mode = mode; G.menu = null; G.state = 'play'; G.pu = {}; G.cds = {};
  G.run = { mode, t0: performance.now(), deaths: 0, week: K.weekId(Date.now()), day: K.dayId(Date.now()) };
  if (mode === 'rush') { enterArea('mountain', 20, 14); startBoss(false); }
  else { G.hunt = { orbs: K.huntOrbs(G.run.week, huntSpots(W)), got: [] }; enterArea('village', 20.5, 9); G.banner = { text: `Weekly Pond Lily Hunt #${G.run.week}`, t: 3 }; }
}
G.startRun = startRun;
function gotTreat() { const p = P(), n = C.treatCount(p), before = Math.floor((n - 1) / C.TREATS_PER_HEART), after = C.hearts(p); burst(pl.x, pl.y - 14, '#ff9ad8', 18, 70); spark(pl.x, pl.y - 16, true, '#ff9ad8');
  if (after > before) { p.hp = D().maxHp; Audio8.sfx('level'); G.banner = { text: 'HEART UP!  Max HP +' + C.HEART_HP, t: 3 }; toast('4 Treat Pieces make a whole heart. Fully healed!', 4); }
  else { Audio8.sfx('pickup'); G.banner = { text: 'Treat Piece ' + (n % C.TREATS_PER_HEART) + '/' + C.TREATS_PER_HEART, t: 2.2 }; toast('Treat Pieces: ' + n + '/' + C.TREAT_TOTAL + ' found', 3); } }
G.gotTreat = gotTreat;

// ---------------- Pond mini-games (story mode only, after Chapter 1; src/minigames.js) ----------------
// Pondside Fishing (hook timing + tension bar, one fixed fish per spot + hook tier) and Pond-ball (45s keepy-uppy). Skill only: no random rolls, no $KIBBLE, no boards.
// Controls: the stick + A (the existing touch buttons). Assist mode (story only) widens windows and slows things. Sound follows the mute setting.
const MGok = () => G.mode === 'story' && !!G.p && MG.unlocked(P());
let _band = null, _bandT = -9;
const miniBand = () => { if (!_band || G.t - _bandT > 0.5) { _bandT = G.t; _band = touchSafe() || { x0: 8, x1: VW - 8 }; } return _band; };
function fishMenu(sel = 0) { MG.ensure(P());
  openMenu({ title: MG.NAMES.fishing, hideHud: true, sel, info: () => ['Fish caught ' + MG.caughtCount(P()) + '/' + MG.FISH_TOTAL + '. Time the hook, then keep the bobber in the green.', 'First catch of each fish pays a few bones.'],
    items: () => [...MG.SPOTS.map((s, i) => ({ label: s.name + '  ' + MG.spotCaught(P(), s.id) + '/3', sub: s.desc, act: () => startFish(s.id, i) })), { label: MG.NAMES.journal, sub: 'Every fish you have met', act: () => openJournal('fish') }, { label: 'Back', act: closeMenu }] }); }
function pbMenu() { MG.ensure(P());
  openMenu({ title: MG.NAMES.pondball, hideHud: true, info: () => ['Best ' + MG.best(P()) + '. Keep the ball up for 45 seconds. Stick slides the pad. A just before it lands = POP. Pink blossoms +5.', MG.PB_MARKS.map((k) => k.name.split(' ')[0] + ' ' + k.score + (P().mini.pb.got[k.id] ? ' (got)' : '')).join('  ') + '. Bones the first time.'],
    items: () => [{ label: 'Play', act: startBall }, { label: 'Back', act: closeMenu }] }); }
function openJournal(from) { G.menu = null; G.state = 'mini'; G.mini = { kind: 'journal', from, t: 0 }; Audio8.sfx('select'); }
function startFish(spot, idx = 0) { G.menu = null; G.state = 'mini'; MG.ensure(P()).tried.fishing = true; pl.dir = 1; G.mini = { kind: 'fish', spot, idx, phase: 'cast', t: 0, assist: assistOn(), ht: 0, f: null, fish: null, res: null }; Audio8.sfx('splash'); saveGame(true); }
function startBall() { G.menu = null; G.state = 'mini'; MG.ensure(P()).tried.pondball = true; G.mini = { kind: 'ball', phase: 'ready', t: 0, assist: assistOn(), s: MG.pbNew(assistOn()), res: null, flash: 0 }; saveGame(true); }
function leaveMini() { const m = G.mini; G.mini = null; G.state = 'play'; saveGame(true); if (!m) return; if (m.kind === 'fish') fishMenu(m.idx || 0); else if (m.kind === 'ball') pbMenu(); else if (m.kind === 'journal') { if (m.from === 'fish') fishMenu(); else if (m.from === 'log') questLog(); } }
function updateMini(dt) { const m = G.mini; if (!m) { G.state = 'play'; return; } m.t += dt; const act = !!pressed.atk, quit = !!(pressed.back || pressed.menu || pressed.blast);
  if (m.kind === 'journal') { if (act || quit) { Audio8.sfx('blip'); leaveMini(); } return; }
  if (m.kind === 'fish') return updateFish(m, dt, act, quit); updateBall(m, dt, act, quit); }
function updateFish(m, dt, act, quit) {
  if (quit) { Audio8.sfx('blip'); return leaveMini(); }
  if (m.phase === 'cast' && m.t > 0.9) { m.phase = 'wait'; m.t = 0; }
  else if (m.phase === 'wait' && m.t > 1.3) { m.phase = 'hook'; m.t = 0; m.ht = 0; Audio8.sfx('bite'); }
  else if (m.phase === 'hook') { m.ht += dt; m.pos = MG.hookPos(m.ht, m.assist);
    if (act) { const tier = MG.hookTier(m.pos, m.assist); m.tier = tier; if (!tier) { m.phase = 'result'; m.t = 0; m.res = { kind: 'miss', msg: 'Too early or too late. It slipped away. Try again!' }; Audio8.sfx('hurt'); }
      else { m.fish = MG.fishAt(m.spot, tier); m.f = MG.fightStart(m.fish, m.assist); m.phase = 'reel'; m.t = 0; Audio8.sfx('splash'); } }
    else if (m.ht > MG.HOOK_TIME) { m.phase = 'result'; m.t = 0; m.res = { kind: 'miss', msg: 'The fish lost interest. Cast again when you are ready.' }; } }
  else if (m.phase === 'reel') { MG.fightStep(m.f, !!held.atk, dt); if ((m.f.t * 4 | 0) !== ((m.f.t - dt) * 4 | 0) && m.f.inZone) Audio8.sfx('blip');
    if (m.f.done === 1) { const r = MG.recordCatch(P(), m.fish.id); m.res = { kind: 'catch', ...r, tier: m.tier }; m.phase = 'result'; m.t = 0; Audio8.sfx(r.first ? 'level' : 'pickup'); saveGame(true); }
    else if (m.f.done === -1) { m.phase = 'result'; m.t = 0; m.res = { kind: 'miss', msg: m.f.t > MG.FIGHT_MAX ? 'The fish got away. Try again!' : 'The line went slack and the fish got away. Try again!' }; Audio8.sfx('hurt'); } }
  else if (m.phase === 'result' && m.t > 0.5 && act) { Audio8.sfx('select'); leaveMini(); } }
function updateBall(m, dt, act, quit) {
  if (quit) { Audio8.sfx('blip'); return leaveMini(); }
  m.flash = Math.max(0, m.flash - dt);
  if (m.phase === 'ready') { if (act && m.t > 0.3) { m.phase = 'play'; m.t = 0; Audio8.sfx('select'); } return; }
  if (m.phase === 'play') { const [mx] = moveVec(); let press = act;
    for (let r = dt; r > 1e-6 && !m.s.over; r -= 1 / 60) { MG.pbStep(m.s, Math.min(r, 1 / 60), mx, press); press = false;
      for (const e of m.s.ev) { Audio8.sfx(e === 'bounce' ? 'bounce' : e === 'pop' ? 'dash' : e === 'target' ? 'pickup' : e === 'miss' ? 'splash' : e === 'swing' ? 'blip' : 'blip'); if (e === 'pop') m.flash = 0.25; if (e === 'target') m.hitT = 0.3; } }
    m.hitT = Math.max(0, (m.hitT || 0) - dt);
    if (m.s.over) { m.res = MG.pbFinish(P(), m.s.score); m.phase = 'result'; m.t = 0; if (m.res.got.length || m.res.newBest) Audio8.sfx('level'); saveGame(true); } return; }
  if (m.phase === 'result' && m.t > 0.5 && act) { Audio8.sfx('select'); leaveMini(); } }
// --- drawing (all inside the free band between the stick and the action buttons) ---
function fishIcon(x, y, col, s = 1, flip = false, dark = false) { const d = flip ? -1 : 1, c = dark ? '#3a3450' : col, o = '#1a1420'; x = Math.round(x); y = Math.round(y);
  R(x - 6 * s, y - 3 * s, 12 * s, 7 * s, o); R(x - 5 * s, y - 2 * s, 10 * s, 5 * s, c); R(x + d * 5 * s - (d < 0 ? 3 * s : 0), y - 3 * s, 3 * s, 7 * s, o); R(x + d * 6 * s - (d < 0 ? 2 * s : 0), y - 2 * s, 2 * s, 5 * s, c);
  if (!dark) { R(x - d * 3 * s - (d < 0 ? s : 0), y - s, s, s, o); R(x - 3 * s, y - 2 * s, 6 * s, s, '#ffffff55'); R(x - s, y + 3 * s, 3 * s, s, o); } }
function drawFishScene(m, b, cx) { const bankY = VH - 40, SP = { shallows: [cx - 40, bankY - 22], pads: [cx + 30, bankY - 64], deep: [cx - 10, bankY - 106] };
  R(0, 0, VW, VH, '#2f7fb0'); for (let i = 0; i < 18; i++) { const x = (i * 57 + G.t * (4 + (i % 3) * 3)) % (VW + 20) - 10, y = 14 + (i * 31) % (VH - 60); R(x, y, 8 + i % 4 * 3, 1, '#5fa8d0'); }
  ctx.globalAlpha = 0.55; ctx.fillStyle = '#e8d8a0'; ctx.beginPath(); ctx.ellipse(SP.shallows[0], SP.shallows[1], 46, 14, 0, 0, 6.283); ctx.fill(); ctx.fillStyle = '#1d4f78'; ctx.beginPath(); ctx.ellipse(SP.deep[0], SP.deep[1], 58, 20, 0, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1;
  for (const [dx, dy] of [[-30, -6], [-8, 10], [18, -2], [40, 8], [4, -14]]) { const px = SP.pads[0] + dx, py = SP.pads[1] + dy; ctx.fillStyle = '#1a1420'; ctx.beginPath(); ctx.ellipse(px, py, 11, 5, 0, 0, 6.283); ctx.fill(); ctx.fillStyle = '#6fbf5a'; ctx.beginPath(); ctx.ellipse(px, py, 10, 4, 0, 0, 6.283); ctx.fill(); R(px - 1, py - 1, 4, 1, '#2f7fb0'); }
  R(0, bankY, VW, VH - bankY, '#4f8f3c'); R(0, bankY, VW, 3, '#6aa04c'); for (let i = 0; i < 26; i++) R((i * 41) % VW, bankY + 8 + (i * 13) % 26, 2, 2, '#47833a');
  const hx = cx - 70, hy = bankY + 18; ctx.drawImage(heroImg(), Math.round(hx - FORM_W / 2), Math.round(hy - FORM_H + 2));
  const [bx0, by0] = SP[m.spot], bob = m.phase === 'hook' ? (Math.floor(G.t * 14) % 2) * 2 : Math.round(Math.sin(G.t * 3)), bx = Math.round(bx0), by = Math.round(by0 + bob + (m.phase === 'cast' ? -Math.max(0, 20 * (1 - m.t / 0.9)) : 0));
  ctx.strokeStyle = '#f6e7c8'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(hx + 10, hy - FORM_H + 4); ctx.lineTo(bx, by); ctx.stroke(); R(hx + 8, hy - FORM_H + 3, 5, 2, '#8a5a30');
  R(bx - 3, by - 4, 6, 6, '#1a1420'); R(bx - 2, by - 3, 4, 3, '#ff5f6d'); R(bx - 2, by, 4, 2, '#fff8e8');
  if (m.phase === 'hook') { R(bx - 5, by - 22, 11, 13, '#1a1420'); R(bx - 4, by - 21, 9, 11, '#ffe066'); R(bx - 1, by - 19, 2, 5, '#1a1420'); R(bx - 1, by - 12, 2, 2, '#1a1420'); }
  return { bx, by }; }
function drawFish(m, b, cx, bw) { drawFishScene(m, b, cx); const w = Math.min(230, bw - 12), rl = m.phase === 'reel', lx = rl ? Math.round((b.x0 + b.x1 - 76) / 2) : cx, lw = rl ? Math.min(w, b.x1 - b.x0 - 84) : w; const spot = MG.SPOTS.find((s) => s.id === m.spot);
  panel(lx - lw / 2, 4, lw, 16); text((rl ? '' : MG.NAMES.fishing + ': ') + spot.name + (m.assist ? ' (Assist)' : ''), lx, 9, '#ffe066', 7, 'center');
  if (m.phase === 'cast' || m.phase === 'wait') { panel(cx - w / 2, 26, w, 16); text(m.phase === 'cast' ? 'Casting...' : 'Wait for a bite...  A: reel in only when it bites', cx, 31, '#fff8e8', 7, 'center'); }
  if (m.phase === 'hook') { const bwid = Math.min(220, bw - 28), x = Math.round(cx - bwid / 2), y = 38; panel(cx - w / 2, 24, w, 40); text('A when the marker is in the green!', cx, 28, '#fff8e8', 7, 'center');
    R(x, y, bwid, 12, '#1a1420'); const k = m.assist ? 1.45 : 1; for (const [e, col] of [[0.3, '#5cc8ff'], [0.15, '#ffe066'], [0.055, '#6fe08a']]) { const ww = Math.round(bwid * e * k * 2); R(Math.round(cx - ww / 2), y + 1, ww, 10, col); }
    const mx = Math.round(x + bwid * m.pos); R(mx - 2, y - 3, 4, 18, '#1a1420'); R(mx - 1, y - 2, 2, 16, '#ffffff'); }
  if (m.phase === 'reel') { const f = m.f, h = Math.min(140, VH - 84), y0 = 38, bx = b.x1 - 40, yy = (v) => Math.round(y0 + (1 - v) * h);
    panel(bx - 26, y0 - 14, 70, h + 24); text('LINE', bx + 8, y0 - 9, '#cfc6e6', 7, 'center');
    R(bx, y0, 16, h, '#1a1420'); R(bx + 1, y0 + 1, 14, h - 2, '#2b2440'); const zt = yy(f.c + f.hw), zb = yy(f.c - f.hw); R(bx + 1, zt, 14, zb - zt, f.inZone ? '#6fe08a' : '#3f8f5a');
    fishIcon(bx - 14, (zt + zb) / 2, m.fish.col, 1, true); const my = yy(f.m); R(bx - 2, my - 3, 20, 6, '#1a1420'); R(bx - 1, my - 2, 18, 4, f.inZone ? '#ffe066' : '#fff8e8');
    R(bx + 22, y0, 6, h, '#1a1420'); const ph = Math.round((h - 2) * f.prog); R(bx + 23, y0 + h - 1 - ph, 4, ph, f.prog > 0.66 ? '#9effa0' : f.prog > 0.33 ? '#ffe066' : '#ff8a6d');
    panel(lx - lw / 2, 24, lw, 28); text('Hold A: lift the bobber', lx, 29, '#fff8e8', 7, 'center'); text('Let go: it sinks. Stay green!', lx, 40, '#e8c8e8', 7, 'center'); }
  if (m.phase === 'result') { const r = m.res, pw = Math.min(250, bw - 10), ph = 64, x = Math.round(cx - pw / 2), y = Math.round(VH * 0.18); panel(x, y, pw, ph);
    if (r.kind === 'catch') { fishIcon(x + 24, y + 24, r.fish.col, 3, false); text(r.fish.name + '!', x + 52, y + 8, '#ffe066', 8); text(MG.SPOTS.find((s) => s.id === r.fish.spot).name + '  -  ' + MG.TIERS[r.fish.tier].need, x + 52, y + 20, '#cfc6e6', 7);
      text(r.first ? 'New in the journal!  +' + r.bones + ' bones' : 'Already in the journal  x' + P().mini.fish[r.fish.id], x + 52, y + 32, r.first ? '#9effa0' : '#fff8e8', 7); text('Journal ' + r.count + '/' + MG.FISH_TOTAL, x + 52, y + 44, '#fff8e8', 7); }
    else { const ls = wrap(r.msg, pw - 20); ls.forEach((l, i) => text(l, cx, y + 10 + i * 10, '#fff8e8', 7, 'center')); }
    if (m.t > 0.5) text('A: back to the spots', cx, y + ph - 11, '#e8e0ff', 7, 'center'); } }
function drawJournal(m, b, cx, bw) { R(0, 0, VW, VH, '#1d3a5a'); const pw = Math.min(bw - 4, 360), ph = Math.min(VH - 8, 178), x = Math.round(cx - pw / 2), y = Math.round((VH - ph) / 2), p = P(), cw = Math.floor((pw - 12) / 3); panel(x, y, pw, ph);
  text(MG.NAMES.journal + '   ' + MG.caughtCount(p) + '/' + MG.FISH_TOTAL, cx, y + 7, '#ffe066', 8, 'center');
  MG.SPOTS.forEach((s, i) => { const sx = x + 6 + i * cw; text(s.name, sx + cw / 2, y + 20, '#8ad8ff', 7, 'center');
    MG.spotFish(s.id).forEach((f, j) => { const got = p.mini.fish[f.id], fy = y + 32 + j * 40; R(sx + 1, fy - 2, cw - 2, 38, got ? '#3a3560' : '#2b2440'); fishIcon(sx + cw / 2, fy + 8, f.col, 2, false, !got);
      text(got ? f.name : '???', sx + cw / 2, fy + 19, got ? '#fff8e8' : '#8a84a0', 7, 'center'); text(got ? 'x' + got : 'Needs: ' + MG.TIERS[f.tier].need, sx + cw / 2, fy + 28, got ? '#9effa0' : '#c8b8e8', 7, 'center'); }); });
  text('A: close', cx, y + ph - 11, '#e8e0ff', 7, 'center'); }
function drawBall(m, b, cx, bw) { R(0, 0, VW, VH, '#1d3a5a'); const s = m.s, k = Math.min((bw - 16) / 200, (VH - 58) / 120), aw = Math.round(200 * k), ah = Math.round(120 * k), ax = Math.round(cx - aw / 2), ay = 26, X = (u) => Math.round(ax + u * k), Y = (v) => Math.round(ay + v * k);
  R(ax - 2, ay - 2, aw + 4, ah + 4, '#1a1420'); R(ax, ay, aw, ah, '#2f7fb0'); for (let i = 0; i < 9; i++) R(ax + (i * 37 + G.t * 6 * (1 + i % 3)) % aw, ay + 8 + (i * 29) % (ah - 12), 8, 1, '#5fa8d0');
  for (const g of s.targets) if (g.on) { const x = X(g.x), y = Y(g.y), r = Math.max(5, Math.round(7 * k)); ctx.fillStyle = '#1a1420'; ctx.beginPath(); ctx.arc(x, y, r + 1, 0, 6.283); ctx.fill(); ctx.fillStyle = '#ff9ad8'; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill(); ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.arc(x, y, r * 0.4, 0, 6.283); ctx.fill(); }
  const pw = Math.round(s.padW * k), px = X(s.pad) - (pw >> 1), py = Y(108); ctx.fillStyle = '#1a1420'; ctx.beginPath(); ctx.ellipse(px + pw / 2, py + 3, pw / 2 + 1, 5, 0, 0, 6.283); ctx.fill(); ctx.fillStyle = '#6fbf5a'; ctx.beginPath(); ctx.ellipse(px + pw / 2, py + 3, pw / 2, 4, 0, 0, 6.283); ctx.fill(); R(px + pw / 2, py - 1, 3, 3, '#2f7fb0'); R(px + 3, py, pw - 8, 1, '#9be07a');
  if (m.flash > 0) { ctx.globalAlpha = m.flash * 3; ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(px + pw / 2, py + 3, pw / 2 + 5, 8, 0, 0, 6.283); ctx.stroke(); ctx.globalAlpha = 1; }
  if (s.serve <= 0 && s.y < MG_PBH_DRAW) { const bx = X(s.x), by = Y(s.y), r = Math.max(3, Math.round(4 * k)); ctx.fillStyle = '#1a1420'; ctx.beginPath(); ctx.arc(bx, by, r + 1, 0, 6.283); ctx.fill(); ctx.fillStyle = '#fff8e8'; ctx.beginPath(); ctx.arc(bx, by, r, 0, 6.283); ctx.fill(); R(bx - 1, by - 2, 2, 2, '#8ad8ff'); }
  const pwid = Math.min(bw - 4, aw + 4); panel(cx - pwid / 2, 2, pwid, 20); text('Score ' + s.score, ax + 4, 8, '#ffe066', 8); text('Time ' + Math.ceil(s.left), cx, 8, '#fff8e8', 8, 'center'); text('Splash ' + s.misses + '/3' + (m.assist ? ' A' : ''), ax + aw - 4, 8, s.misses ? '#ff8a6d' : '#cfc6e6', 7, 'right');
  if (m.phase === 'ready') { const w = Math.min(aw - 10, 250); panel(cx - w / 2, ay + 24, w, 54); text('Stick: slide the pad', cx, ay + 30, '#fff8e8', 7, 'center'); text('A just before landing: POP (+2)', cx, ay + 41, '#fff8e8', 7, 'center'); text('Pink blossoms: +5', cx, ay + 52, '#ff9ad8', 7, 'center'); text('Press A to start', cx, ay + 65, '#ffe066', 7, 'center'); }
  if (m.phase === 'result') { const r = m.res, w = Math.min(aw - 10, 250), y = ay + 14, rows = 3 + r.got.length; panel(cx - w / 2, y, w, 30 + rows * 11); text('Time!  Score ' + r.score, cx, y + 7, '#ffe066', 9, 'center'); text(r.newBest ? 'New best!' : 'Best ' + r.best, cx, y + 20, r.newBest ? '#9effa0' : '#fff8e8', 7, 'center');
    let yy = y + 31; for (const g of r.got) { text(g.name + '  +' + g.bones + ' bones', cx, yy, '#9effa0', 7, 'center'); yy += 11; } text(s.bounces + ' bounces, ' + s.pops + ' pops, ' + s.hits + ' blossoms', cx, yy, '#cfc6e6', 7, 'center'); text('A: back', cx, yy + 11, '#e8e0ff', 7, 'center'); } }
const MG_PBH_DRAW = 125;
function drawMini() { const m = G.mini; if (!m) return; const b = miniBand(), cx = Math.round((b.x0 + b.x1) / 2), bw = b.x1 - b.x0; if (m.kind === 'fish') drawFish(m, b, cx, bw); else if (m.kind === 'ball') drawBall(m, b, cx, bw); else drawJournal(m, b, cx, bw); }
G.MG = MG; G.fishMenu = fishMenu; G.pbMenu = pbMenu; G.openJournal = openJournal; G.startFish = startFish; G.startBall = startBall; G.leaveMini = leaveMini; G.mgOk = MGok;

function finishRun() {
  const r = G.run, ms = Math.round(performance.now() - r.t0), board = r.mode, n = G.net; G.posted = '';
  K.postRun(ms, r.deaths).then((p) => { if (p) G.posted = p.ok ? `Posted score ${p.score} to the prize board` : 'Prize board: ' + p.reason; }).catch((e) => { G.posted = 'Prize board: ' + e.message; });
  const row = { id: 'you', name: n.pack.tag ? `Shiba [${n.pack.tag}]` : 'Shiba (you)', timeMs: ms, deaths: r.deaths, at: Date.now() };
  logRun({ kind: board === 'rush' ? 'rush' : 'hunt', ms, deaths: r.deaths }); const key = board === 'rush' ? 'rush' : 'huntRuns'; n[key] ||= []; n[key].push({ ...row, period: board === 'rush' ? r.day : r.week }); if (n[key].length > 40) n[key].shift();
  const ranked = K.rankRuns([...K.sampleRows(board, board === 'rush' ? r.day : r.week), ...bestMine(board)]); const mine = ranked.find((x) => x.id === 'you');
  K.addPackPoints(G.root, board === 'rush' ? 'rushClear' : 'huntFinish'); if (mine.rank <= 3) K.addPackPoints(G.root, board === 'rush' ? 'rushTop3' : 'huntTop3'); saveNet();
  setTimeout(() => { G.boss = null; const nudge = SH.nudgeAllowed(window.sessionStorage); if (nudge) SH.markNudge(window.sessionStorage, 'shown'); // cosmetics nudge: run-end only, once per session
    const base = [{ label: 'View leaderboards', act: leaderboardsMenu }, { label: 'Return to story', act: () => endRun(true) }];
    const rm = { title: board === 'rush' ? 'Boss Rush clear!' : 'Hunt complete!', noBack: true, nudge, info: () => [`Time ${fmtTime(ms)}   Deaths ${r.deaths}`, K.DEMO ? `Your rank: #${mine.rank} of ${ranked.length} (demo rivals)` : (G.posted || (K.getWallet().address ? 'Posting to the prize board…' : 'Sign in (Pond Network) to post runs to the prize board')), n.pack.tag ? `Pack [${n.pack.tag}] points: ${n.pack.points}` : 'Join a pack to earn Kibble Cup points'],
    items: () => (rm.nudge ? [...base, { label: 'Visit the shop', dom: 'nudgeShop', act: () => $id('nudgeShop')?.click() }, { label: 'Not now', dom: 'nudgeNo', act: () => $id('nudgeNo')?.click() }] : base) }; openMenu(rm); }, 600);
}
function endRun() { G.menu = null; G.mode = 'story'; G.pu = {}; G.run = null; G.hunt = null; G.boss = null; if (storySave) { G.p = storySave; enterArea(G.p.area, G.p.x / TILE, G.p.y / TILE); G.state = 'play'; } else toTitle(); }
const fmtTime = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(Math.floor(ms / 10) % 100).padStart(2, '0')}`;
function bestMine(board) { const n = G.net, list = (board === 'rush' ? n.rush : n.huntRuns) || [], per = board === 'rush' ? K.dayId(Date.now()) : K.weekId(Date.now()); const mine = list.filter((x) => x.period === per); return mine.length ? [K.rankRuns(mine)[0]] : []; }
function boardRows(board) { const per = board === 'rush' ? K.dayId(Date.now()) : K.weekId(Date.now()); return K.rankRuns([...K.sampleRows(board, per), ...bestMine(board)]); }
function cupRows() { const n = G.net; const packs = [{ tag: 'FANG', points: 140 }, { tag: 'MOCHI', points: 95 }, { tag: 'KURO', points: 60 }]; if (n.pack.tag) packs.push({ tag: n.pack.tag, points: n.pack.points, mine: true }); return K.kibbleCup(packs); }
// purchases/burns: if kibble-pay is unreachable say so; otherwise sign in (errors become toasts, never page errors)
async function ensureWallet() { if (!K.DEMO && K.mode !== 'live') { toast(K.SOON_MSG, 3); return false; } try { await K.getWallet().connect(); await refreshWallet(); return true; } catch (e) { toast(e.message, 3); return false; } }
async function refreshWallet() { const w = K.getWallet(); if (!w.address) return; G.walletBal = await w.balanceU(); G.holdU = await w.holdingsU();
  if (!w.simulated && w.inventory) { K.syncOwned(G.root, await w.inventory()); saveNet(); if (!G.shiba && K.glue) G.shiba = await K.glue.loadShiba(w.address).catch(() => null); } }
const tier = () => K.tierFor(G.holdU || 0);
const SIM = () => (K.DEMO ? 'DEMO MODE (?demo=1): fake KIBBLE, nothing real' : K.mode === 'live' ? 'LIVE $KIBBLE: you sign every payment in Phantom' : K.SOON_MSG);
const DEMO_ONLY = (lbl) => !K.DEMO && /\(sim\)|sim allies|^SIM:|^Settle|^List \$PAWS/.test(lbl);
function networkMenu() {
  refreshWallet();
  openMenu({ title: 'Pond Network', info: () => [SIM(), K.getWallet().address ? `Wallet ${K.getWallet().address.slice(0, 10)}..  ${K.fmtK(G.walletBal || 0)} KIBBLE  Tier: ${tier().name}` : (K.DEMO ? 'Wallet: not connected (demo)' : 'Wallet: not signed in. Scores need a Phantom sign-in (free).')],
    items: () => [
      { label: K.getWallet().address ? (K.DEMO ? 'Wallet: connected (DEMO)' : 'Wallet: signed in') : (K.DEMO ? 'Connect DEMO wallet' : 'Sign in with Phantom'), act: async () => { try { await K.getWallet().connect(); await refreshWallet(); toast(K.DEMO ? 'DEMO wallet connected' : 'Signed in. Runs now post to the prize board.'); } catch (e) { toast(e.message); } } },
      { label: 'Weekly Pond Lily Hunt', sub: 'Free. Same 5 lilies for everyone this week. Fastest wins.', act: () => startRun('hunt') },
      { label: 'Cate Boss Rush', sub: 'Free. Fixed build. Fastest clear wins.', act: () => startRun('rush') },
      { label: 'Leaderboards & prize pools', act: leaderboardsMenu }, { label: 'Cosmetic Shop', act: cosmeticShop }, { label: 'Cosmetics & holder tier', act: cosmeticsMenu },
      { label: 'Tournament of Paws (weekly, free)', act: tourneyMenu }, { label: 'Cate Bounty Board', act: bountyMenu }, { label: 'Seasons', act: seasonMenu }, { label: 'Burn for Legends', act: burnMenu }, { label: 'Fighter Launches (stub)', act: launchMenu },
      { label: 'Pack & Kibble Cup', act: packMenu }, { label: 'Co-op Cate Raid (event stub)', act: raidMenu }, { label: 'Export cosmetics to Inu Verse (stub)', act: exportMenu }, { label: 'Back', act: closeMenu } ] });
}
function leaderboardsMenu() {
  let tab = 0; const tabs = ['daily', 'weekly', 'monthly'], names = { daily: 'Daily: Cate Boss Rush', weekly: 'Weekly: Pond Lily Hunt', monthly: 'Monthly: Kibble Cup (packs)' };
  openMenu({ title: 'Leaderboards', info: () => { const pool = tabs[tab], n = G.net; const rows = pool === 'monthly' ? cupRows().map((r) => `#${r.rank} [${r.tag}] ${r.points} pts${r.mine ? ' <you' : ''}`) : boardRows(K.POOL_BOARDS[pool]).slice(0, 6).map((r) => `#${r.rank} ${r.name.padEnd(13)} ${fmtTime(r.timeMs)} d${r.deaths}${r.id === 'you' ? ' <' : ''}`);
      if (!K.DEMO) { const b = K.serverBoards[pool] || [], me = K.getWallet().address, P = K.serverPools?.[pool];
        return [`< ${pool.toUpperCase()}: ${GAME_TITLE} runs (wallet-signed) >`, `Live pool ${P ? K.fmtK(Number(P.accruedBaseUnits)) : '0'} KIBBLE, paid to the combined top 3 of all Inu games`, 'Free entry, skill only. Score = faster clear, fewer deaths.',
          ...(b.length ? b.slice(0, 6).map((e) => `#${e.rank} ${e.wallet.slice(0, 4)}..${e.wallet.slice(-4)}  ${e.score}${e.wallet === me ? ' <you' : ''}`) : ['No signed runs yet. Sign in and clear the Boss Rush or Hunt!'])]; }
      return [`< ${names[pool]} >   pool ${K.fmtK(n.pools[pool])} KIBBLE (demo)`, 'DEMO: rivals are simulated. Paid by rank: 50% / 30% / 20%.', ...rows]; },
    items: () => [{ label: `Board: ${tabs[tab]} (left/right)`, lr: (d) => (tab = (tab + d + 3) % 3), act: () => (tab = (tab + 1) % 3) },
      { label: 'Settle this period (sim)', sub: 'Awards the pool to the current top 3', act: async () => { const pool = tabs[tab]; const ranked = pool === 'monthly' ? cupRows().map((r) => ({ ...r, id: r.mine ? 'you' : r.tag, name: r.tag })) : boardRows(K.POOL_BOARDS[pool]);
        const out = K.awardPool(G.root, pool, ranked, pool); const mine = out.find((o) => o.id === 'you'); if (mine) G.net.wallet.balU += mine.amountU; saveNet(); await refreshWallet();
        toast(out.length ? `Paid ${out.map((o) => `#${o.rank} ${K.fmtK(o.amountU)}`).join(', ')}` : 'Pool is empty: buy a cosmetic to seed it', 3); } }, { label: 'Back', act: closeMenu }] });
}
// President's Vault (treasury) on Solscan: a real DOM <a> (#vaultLink) is shown over the canvas while these menus are open;
// the menu item also opens it (keyboard/gamepad users) and falls back to a toast with the URL if a popup is blocked.
const VAULT_MENUS = ['Cosmetic Shop', 'Fighter Launches (stub)'];
const vaultItem = () => ({ label: `${K.VAULT_NAME} on Solscan  ${K.VAULT_SHORT}`, sub: 'Opens solscan.io in a new tab (or tap the gold link at the top).', act: () => { const w = window.open(K.VAULT_URL, '_blank', 'noopener'); if (!w) toast(K.VAULT_URL, 4); } });
// Player-facing name is "Cosmetic Shop" (never "Wish"). Internal ids (buyWish, WISH_SHOP, save keys) are unchanged so saves still load.
function cosmeticShop() {
  openMenu({ title: 'Cosmetic Shop', info: () => [SIM(), 'Cosmetic only. Never changes stats. Price includes the 2%:', `1% to ${K.VAULT_NAME}, 0.25% daily / 0.5% weekly / 0.25% monthly pools.`, `${K.VAULT_NAME} ${K.VAULT_SHORT}  Balance ${K.fmtK(G.walletBal || 0)}`],
    items: () => [...K.WISH_SHOP.map((c) => { const q = K.quote(c.id), own = G.net.owned.includes(c.id); return { label: `${c.name}  ${own ? 'OWNED' : K.fmtK(q.total) + ' K'}`, sub: own ? 'Equip it in Cosmetics' : `incl. 2% (President's Vault ${K.fmtK(q.owner)}, pools ${K.fmtK(q.daily)}/${K.fmtK(q.weekly)}/${K.fmtK(q.monthly)})`, disabled: own,
      act: async () => { if (!K.getWallet().address && !(await ensureWallet())) return; const r = await K.buyWish(G.root, c.id); if (r.ok) { Audio8.sfx('orb'); toast(`Unlocked: ${c.name}${K.DEMO ? ' (demo)' : ''}`); saveNet(); await refreshWallet(); } else toast(r.reason); } }; }), vaultItem(), { label: 'Back', act: closeMenu }] });
}
function cosmeticsMenu() {
  const kinds = ['aura', 'bolt', 'beam', 'outfit', 'title'];
  const avail = (k) => ['', ...Object.keys(K.COSMETICS).filter((id) => K.COSMETICS[id].kind === k && (G.net.owned.includes(id) || G.daily?.unlocked.includes(id) || K.unlockedByTier(G.holdU || 0).includes(id)))];
  const label = (k) => { const v = P().cosmetics[k]; return v && K.COSMETICS[v] ? K.COSMETICS[v].name : k === 'aura' ? 'Gold (default)' : k === 'beam' ? 'Cyan (default)' : k === 'bolt' ? 'Fireflies (default)' : k === 'outfit' ? 'Hoodie (default)' : 'none'; };
  openMenu({ title: 'Cosmetics', info: () => [`Holder tier: ${tier().name} (holdings ${K.fmtK(G.holdU || 0)} ${K.DEMO ? 'demo ' : ''}KIBBLE)`, 'Tiers: Pup 0, Hound 1k, Alpha 10k, Shogun 100k. Cosmetic only.'],
    items: () => [...kinds.map((k) => ({ label: `${k[0].toUpperCase() + k.slice(1)}: ${label(k)}  <>`, lr: (d) => { const l = avail(k), i = Math.max(0, l.indexOf(P().cosmetics[k] || '')); P().cosmetics[k] = l[(i + d + l.length) % l.length]; G.net.cos = { ...P().cosmetics }; saveNet(); }, act: () => {} })),
      { label: `Golden Lily: ${K.goldenOrbEligible(G.holdU || 0) ? (G.net.useGolden ? 'ON' : 'off') : 'locked (Alpha+)'}`, sub: 'Cosmetic. Restore the pond with it for a golden Pondo + a unique title.', act: () => { if (!K.goldenOrbEligible(G.holdU || 0)) return toast('Alpha tier or higher'); G.net.useGolden = !G.net.useGolden; saveNet(); } },
      { label: 'SIM: raise holdings (tier preview)', act: async () => { const w = K.getWallet(); w.s.holdU = w.s.holdU >= K.toU(100000) ? 0 : w.s.holdU < K.toU(1000) ? K.toU(1000) : w.s.holdU * 10; saveNet(); await refreshWallet(); toast(`Tier: ${tier().name}`); } }, { label: 'Back', act: closeMenu }] });
}
function packMenu() {
  const TAGS = ['', 'INU', 'SHIBA', 'POND', 'HOWL', 'KAI'];
  openMenu({ title: 'Pack & Kibble Cup', info: () => [`Pack tag: ${G.net.pack.tag || '(none)'}   Pack points: ${G.net.pack.points}`, 'Points: hunt finish 50, top 3 +30, rush clear 20, top 3 +20, raid 15.', ...cupRows().map((r) => `#${r.rank} [${r.tag}] ${r.points}${r.mine ? ' <you' : ''}`)],
    items: () => [{ label: `Tag: ${G.net.pack.tag || 'none'}  <>`, lr: (d) => { const i = TAGS.indexOf(G.net.pack.tag); G.net.pack.tag = TAGS[(i + d + TAGS.length) % TAGS.length]; saveNet(); }, act: () => {} }, { label: 'Back', act: closeMenu }] });
}
function raidMenu() {
  openMenu({ title: 'Co-op Cate Raid (stub)', info: () => ['Free event. Every participant gets the same reward.', 'Networking not built yet: allies are simulated.', G.lastRaid ? `Last raid: ${G.lastRaid.won ? 'WON' : 'lost'}  ${G.lastRaid.dealt} dmg  +${G.lastRaid.rewards[0].bones} bones each` : ''],
    items: [{ label: 'Join raid with 4 sim allies', act: () => { const r = K.resolveRaid([{ id: 'you', damage: 9000 + P().level * 900 }, ...['Mochi', 'Kuro', 'Hana', 'Yuzu'].map((n, i) => ({ id: n, damage: 9000 + i * 1500 }))]); G.lastRaid = r; if (G.mode === 'story') P().bones += r.rewards[0].bones; K.addPackPoints(G.root, 'raid'); saveNet(); Audio8.sfx('level'); toast(`Raid ${r.won ? 'won' : 'over'}: everyone +${r.rewards[0].bones} bones`); } }, { label: 'Back', act: closeMenu }] });
}
function exportMenu() {
  const data = K.exportCosmetics(G.root, P());
  openMenu({ title: 'Inu Verse carry-over (stub)', info: () => ['Cosmetics only. Unsigned stub format:', ...JSON.stringify(data).match(/.{1,46}/g).slice(0, 6)],
    items: [{ label: 'Copy JSON', act: () => { navigator.clipboard?.writeText(JSON.stringify(data)).then(() => toast('Copied'), () => toast('Clipboard unavailable')); } }, { label: 'Back', act: closeMenu }] });
}

// ---------------- Tournament of Paws (weekly 1v1 vs warrior ghosts) ----------------
const GHOST_NAMES = [['Mochi', 'cream', { str: 9, def: 4, vit: 5, enr: 4 }], ['Kuro', 'dark', { str: 5, def: 9, vit: 6, enr: 3 }], ['Hana', 'red', { str: 7, def: 5, vit: 7, enr: 5 }], ['Taro', 'tan', { str: 6, def: 6, vit: 6, enr: 6 }], ['Yuzu', 'gray', { str: 10, def: 3, vit: 4, enr: 7 }], ['Goma', 'dark', { str: 4, def: 7, vit: 9, enr: 4 }], ['Sora', 'cream', { str: 8, def: 6, vit: 4, enr: 6 }]];
function myGhost() { const src = storySave || C.load(STORE) || C.newPlayer(); return K.ghostSnapshot('you', 'Shiba (you)', { ...src, coat: 'golden' }); }
function tourneyEntrants() { return K.seedBracket([myGhost(), ...GHOST_NAMES.map(([n, coat, st]) => ({ ...K.ghostSnapshot('g_' + n.toLowerCase(), n + ' (ghost)', { stats: st, cosmetics: {} }), coat }))]); }
function tourneyDecide(a, b, week) { const T = G.tour; if (a.id !== 'you' && b.id !== 'you') return K.simMatch(a, b, week); const key = a.id + '|' + b.id; if (key in T.res) return T.res[key] === a.id ? a : b; if (!T.pending) T.pending = { key, opp: a.id === 'you' ? b : a }; return a.id === 'you' ? a : b; }
function startTourney() {
  storySave = G.p ? JSON.parse(JSON.stringify(G.p)) : null; if (G.mode === 'story' && G.p) saveGame(true);
  const p = STD_BUILD(); p.cosmetics = { ...(storySave?.cosmetics || G.net.cos || p.cosmetics) }; p.lookTier = storySave ? PW.collarTier(storySave) : 0; G.p = p; G.mode = 'tourney'; G.menu = null; G.state = 'play';
  G.run = { mode: 'tourney', t0: performance.now(), deaths: 0, week: K.weekId(Date.now()) }; G.tour = { week: G.run.week, ents: tourneyEntrants(), res: {}, round: 0 }; nextTourneyMatch();
}
function nextTourneyMatch() { const T = G.tour; T.pending = null; T.out = K.runBracket(T.ents, T.week, tourneyDecide);
  if (T.pending && !T.lost) { T.round++; C.init(P()); pl.stage = 0; enterArea('mountain', 20, 13); const o = T.pending.opp; const e = spawnEnemy('kitten', 20 * TILE, 6 * TILE); Object.assign(e, { type: 'ghost', ghost: o, coat: o.coat, hp: 260, max: 260, T: { r: 8, dmg: 12, xp: 0, bones: 0, speed: 60 }, kind: 'walk', kt: 0, dir: 0 });
    Audio8.music('boss'); G.banner = { text: `${['QUARTER', 'SEMI', ''][T.round - 1] || ''}FINAL vs ${o.name}`.replace('vs', 'VS'), t: 2.5 }; return; }
  const place = T.out.placements.findIndex((x) => x.id === 'you'); T.place = place < 0 ? 4 : place; finishTourney(); }
function tourneyResult(won) { const T = G.tour; if (!T?.pending) return; T.res[T.pending.key] = won ? 'you' : T.pending.opp.id; if (!won) T.lost = true; G.enemies.forEach((e) => (e.dead = true)); G.shots = [];
  toast(won ? 'Victory!' : 'Defeated...'); setTimeout(nextTourneyMatch, 900); }
function finishTourney() { const T = G.tour, out = T.out, n = G.net; n.tourney = { week: T.week, placements: out.placements.map((p) => p.name), place: T.place }; saveNet(); logRun({ kind: 'tourney', place: T.place + 1 });
  const lbl = ['1st', '2nd', 'Top 4', 'Top 4', 'Top 8'][T.place]; Audio8.music('wish');
  openMenu({ title: 'Tournament of Paws', noBack: true, info: () => [`Your finish: ${lbl}`, ...out.rounds.map((r, i) => ['QF', 'SF', 'Final'][i] + ': ' + r.map((m) => m.w.replace('g_', '')).join(', ')), 'Ghost builds normalised to the same stat budget.'],
    items: [{ label: 'Return to story', act: () => endRun(true) }] }); }
function updateGhost(e, dt) { const dx = pl.x - e.x, dy = pl.y - e.y, d = Math.hypot(dx, dy) || 1; e.kt -= dt; e.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 2 : 3) : (dy < 0 ? 1 : 0);
  if (e.kb > 0) { e.kb -= dt; moveBody(e, e.vx * dt, e.vy * dt, 5, 3); return; } const st = e.ghost.stats, sp = 50 + st.enr * 1.5, guard = e.ghost.style === 'guard';
  if (e.kt <= 0) e.kind = 'walk';
  if (d > 20) { moveBody(e, dx / d * sp * dt, dy / d * sp * dt, 5, 3); e.moving = true; e.walk = (e.walk || 0) + dt; } else e.moving = false;
  if (d < 26 && e.cd < 0) { e.cd = guard ? 0.9 : 0.6; e.kind = Math.random() < 0.3 ? 'kick' : 'punch'; e.kt = 0.25; setTimeout(() => { if (!e.dead && Math.hypot(pl.x - e.x, pl.y - e.y) < 28) hurtPlayer(8 + st.str * 0.6, e.x, e.y); }, 120); }
  if (d > 70 && e.cd < -1.2) { e.cd = 1.4; e.kind = 'beam'; e.kt = 0.3; G.shots.push({ x: e.x, y: e.y - 12, vx: dx / d * 150, vy: dy / d * 150, r: 4, dmg: 10 + st.str * 0.4, t: 2, col: '#d0a0ff' }); Audio8.sfx('blast'); } }
function drawGhost(e, ox, oy) { const img = heroFrame(e.coat, 0, DIRS[e.dir], e.moving ? Math.floor(e.walk * 9) % 4 : 0, e.kind, { top: 'jacket_black', bottom: 'slacks_black', feet: 'sneakers_gold' });
  ctx.globalAlpha = 0.85; ctx.drawImage(img, Math.round(e.x - FORM_W / 2 - ox), Math.round(e.y - FORM_H + 2 - oy)); ctx.globalAlpha = 1; if (e.flash > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6; ctx.drawImage(img, Math.round(e.x - FORM_W / 2 - ox), Math.round(e.y - FORM_H + 2 - oy)); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  text(e.ghost.name, Math.round(e.x - ox), Math.round(e.y - FORM_H - 6 - oy), '#d0c0ff', 6, 'center'); R(e.x - 12 - ox, e.y - FORM_H - 12 - oy, 24, 3, '#1a1420'); R(e.x - 11 - ox, e.y - FORM_H - 11 - oy, Math.ceil(22 * e.hp / e.max), 1, '#d0a0ff'); }
function tourneyMenu() {
  openMenu({ title: 'Tournament of Paws', info: () => [SIM(), 'Free weekly 8-ghost bracket. You fight live; other matches use saved ghosts.', 'All builds normalised to the same stat budget. Pool split 50/25/12.5/12.5 by placement.', `Tourney pool (30% of weekly): ${K.fmtK(Math.floor(G.net.pools.weekly * 0.3))} KIBBLE`, G.net.tourney ? `Last: ${['1st', '2nd', 'Top 4', 'Top 4', 'Top 8'][G.net.tourney.place]} (week ${G.net.tourney.week})` : ''],
    items: [{ label: 'Enter this week (free)', act: startTourney }, { label: 'Settle tournament pool (sim)', act: async () => { const t = G.net.tourney; if (!t) return toast('Play this week first'); const amt = Math.floor(G.net.pools.weekly * 0.3), pl4 = t.placements.map((name, i) => ({ id: name.includes('you') ? 'you' : name, name })); const out = K.tourneyPayout(amt, pl4); G.net.pools.weekly -= out.reduce((a, o) => a + o.amountU, 0); const m = out.find((o) => o.id === 'you'); if (m) G.net.wallet.balU += m.amountU; saveNet(); await refreshWallet(); toast(out.length ? out.map((o) => `${o.name.split(' ')[0]} ${K.fmtK(o.amountU)}`).join(', ') : 'Pool empty', 3); } }, { label: 'Back', act: closeMenu }] });
}
function bountyContribs(b) { const mine = G.net.bounty?.[b.id] || {}, r = K.mulberry32(K.weekId(Date.now()) * 7 + b.goal), base = {}; ['Mochi', 'Kuro', 'Hana', 'Yuzu', 'Goma'].forEach((n) => (base['sim_' + n] = Math.floor(b.goal * (0.12 + r() * 0.07)))); return { ...base, ...mine }; }
function bountyMenu() {
  openMenu({ title: 'Cate Bounty Board', info: () => [SIM(), 'Community goals. When met, a pool share is split by contribution.', ...K.BOUNTIES.map((b) => { const c = bountyContribs(b), t = K.bountyTotal(c); return `${b.name}: ${t}/${b.goal} (you ${c.you || 0}) share ${b.shareBps / 100}% of weekly`; })],
    items: () => [...K.BOUNTIES.map((b) => ({ label: `Settle: ${b.name}`, act: async () => { const r = K.settleBounty(G.root, b, bountyContribs(b)); if (!r.ok) return toast(r.reason); const m = r.payouts.find((o) => o.id === 'you'); if (m) G.net.wallet.balU += m.amountU; saveNet(); await refreshWallet(); toast(`Paid ${r.payouts.length} contributors${m ? `, you ${K.fmtK(m.amountU)}` : ''}`, 3); } })), { label: 'Back', act: closeMenu }] });
}
function seasonMenu() { const now = Date.now(), se = K.currentSeason(now);
  openMenu({ title: 'Seasons', info: () => [SIM(), ...K.SEASONS.map((x) => { const a = K.seasonAccess(x, now, G.holdU || 0); return `${x.name}: ${a.open ? (a.early ? 'HOLDER EARLY ACCESS' : 'open') : 'closed'}`; }), 'Holders (Hound+) get a 2-day early-access weekend.'],
    items: () => [...se.set.map((id) => { const c = K.COSMETICS[id], own = G.net.owned.includes(id), q = K.feeSplit(K.toU(c.shop)); return { label: `${c.name} ${own ? 'OWNED' : K.fmtK(q.total) + ' K'}`, sub: 'Limited to ' + se.name, disabled: own, act: async () => { if (!K.getWallet().address && !(await ensureWallet())) return; const r = await K.buySeasonItem(G.root, id, now, G.holdU || 0); toast(r.ok ? 'Season item unlocked (sim)' : r.reason); saveNet(); await refreshWallet(); } }; }), { label: 'Back', act: closeMenu }] }); }
function burnMenu() {
  openMenu({ title: 'Burn for Legends', info: () => [SIM(), `${K.DEMO ? 'Your demo burns' : 'All Inu games, opt-in burns'}: ${K.fmtK(K.publicBurned(G.root))} KIBBLE`, `You burned: ${K.fmtK(G.net.burnedU || 0)}. OPTIONAL: burned KIBBLE is destroyed, nobody receives it.`],
    items: () => [...Object.entries(K.COSMETICS).filter(([, c]) => c.burn).map(([id, c]) => { const own = G.net.owned.includes(id); return { label: `${c.name}  ${own ? 'UNLOCKED' : 'burn ' + c.burn + ' K'}`, disabled: own, act: async () => { if (!K.getWallet().address && !(await ensureWallet())) return; const r = await K.burnForLegend(G.root, id); toast(r.ok ? `Burned ${K.fmtK(r.burnedU)}${K.DEMO ? ' (demo)' : ''}. Legend unlocked!` : r.reason); if (r.ok) { Audio8.sfx('ascend'); burst(pl.x, pl.y - 16, '#ff6a2a', 30, 90); } saveNet(); await refreshWallet(); } }; }), { label: 'Back', act: closeMenu }] });
}
function launchMenu() { const q = K.listingQuote();
  openMenu({ title: 'Fighter Launches (stub)', info: () => [SIM(), 'Launch Hall community tokens sponsor a warrior skin.', `Listing: ${K.LISTING_FEE} K fee to ${K.VAULT_NAME} (${K.VAULT_SHORT}) + 2% split = ${K.fmtK(q.total)} K`, ...(G.net.launches || []).slice(0, 3).map((l) => `${l.token} sponsors ${l.skin}: ${l.status}`), '$WOOF sponsors Kai Surf skin: live (sample)'],
    items: [{ label: 'List $PAWS sponsoring "Violet Fireflies"', act: async () => { if (!K.getWallet().address && !(await ensureWallet())) return; const r = await K.listFighter(G.root, { token: '$PAWS', skin: 'Violet Fireflies' }); toast(r.ok ? 'Listing submitted (stub)' : r.reason); saveNet(); await refreshWallet(); } }, vaultItem(), { label: 'Back', act: closeMenu }] }); }

// ---------------- title ----------------
function toTitle() { resetTouch(); G.tut = null; hideCoach(); G.state = 'title'; G.mode = 'story'; G.menu = null; G.dialog = null; G.pu = {}; Audio8.music('title'); Audio8.ambient('title', true); titleMenu(); syncPowerBtn(); if (G.t - _feedT > 60) refreshFeed(); }
function titleMenu() {
  G.menu = null; const has = !!C.load(STORE);
  openMenu({ title: '', titleScreen: true, noBack: true, items: () => [...(has ? [{ label: 'Continue', act: () => { G.menu = null; continueGame(); } }] : []), { label: 'New Game', act: () => { G.menu = null; newGame(); startTutorial(); } }, { label: 'Pond Network', act: () => { G.p = G.p || C.init(C.newPlayer()); networkMenu(); } }] });
}

// ---------------- main update ----------------
function update(dt) {
  if (G.freeze) return; pollPad();
  G.t += dt; if (G.toast && (G.toast.t -= dt) <= 0) G.toast = null; if (G.banner && (G.banner.t -= dt) <= 0) G.banner = null; G.shake = Math.max(0, G.shake - dt);
  if (pressed.mute) toast(setMuted(!SET.muted) ? 'Muted' : 'Sound on');
  if (G.t - _dayChk > 20) { _dayChk = G.t; if (DY.sydneyDate() !== G.daily.date) { G.daily = DY.load(STORE); saveDaily(); } claimDaily(); }
  for (const k of G.sparks) k.t += dt; G.sparks = G.sparks.filter((k) => k.t < 0.2); for (const c of G.corpses) c.t += dt; G.corpses = G.corpses.filter((c) => c.t < 0.45);
  for (const r of G.rings) r.t += dt; G.rings = G.rings.filter((r) => r.t < 0.5); for (const w of G.paws) w.t -= dt; if (G.paws.length && G.paws[0].t <= 0) G.paws = G.paws.filter((w) => w.t > 0); if (G.tierFx && (G.tierFx.t += dt) > 1.4) G.tierFx = null; if (G.state === 'play') { dropPaw(); if (G.mode === 'story' && G.p && PW.ensure(G.p).look == null) G.p.powers.look = PW.collarTier(G.p); } for (const t of G.trail) t.t -= dt; G.trail = G.trail.filter((t) => t.t > 0);
  { const cap = [110, 200, 320][G.perf.q]; if (G.parts.length > cap) G.parts.splice(0, G.parts.length - cap); }
  if (G.area && G.state !== 'title' && !document.hidden) G.amb.update(dt, { pl, cam: G.cam, VW, VH, q: G.perf.q, night: night(), boost: fireflyBoost(), onCatch });
  for (const p of G.parts) { p.x += p.vx * dt; p.y += p.vy * dt; if (p.g) p.vy += p.g * dt; p.life -= dt; } G.flash = Math.max(0, (G.flash || 0) - dt * 2.6); for (const c of G.craters) c.t += dt; G.craters = G.craters.filter((c) => c.t < 5);
  if (G.state !== 'title' && G.area) updateNPCs(dt); G.parts = G.parts.filter((p) => p.life > 0);
  for (const f of G.floats) { f.y -= (f.big ? 10 + 60 * Math.max(0, f.t - 0.5) : 22) * dt; f.x += (f.vx || 0) * dt; f.t -= dt; } G.floats = G.floats.filter((f) => f.t > 0);
  if (G.fadeTo) { G.fade += dt * 4; if (G.fade >= 1) { const ex = G.fadeTo; G.fadeTo = null; enterArea(ex.to, ex.tx, ex.ty); } return; } else if (G.fade > 0) G.fade = Math.max(0, G.fade - dt * 4);
  if (G.guide) { // soft pause: tip blocks combat input; dismiss with confirm / back / Escape
    if (pressed.atk || pressed.menu || pressed.dash || pressed.power) { dismissGuide(false); return; }
    if (pressed.blast || pressed.back) { dismissGuide(false); return; }
    return;
  }
  flushGuideQueue(); updateTutorial(dt);
  if (G.menu?.questScreen && (pressed.quest || pressed.map)) { G.menu = null; Audio8.sfx('blip'); return; } // P / N / pad stick-click closes the quest screens
  if (G.menu) return updateMenu(dt);
  if (G.dialog) return updateDialog(dt);
  if (G.state === 'wish') return updateWish(dt);
  if (G.state === 'cut') return updateCut(dt);
  if (G.state === 'mini') return updateMini(dt);
  if (G.state !== 'play') return;
  if (pressed.quest && questOn()) return questLog();
  if (pressed.map && questOn()) return questMap();
  if (pressed.menu || pressed.back) return pauseMenu();
  questTick(dt);
  P().playTime += dt;
  // hit-stop: the world slows to a crawl for a few frames on solid hits (input still read). Toggle in Sound & feel.
  const hs = G.hitstop > 0 && SET.hitstop; G.hitstop = Math.max(0, G.hitstop - dt); if (hs) dt *= 0.12;
  const edt = assistOn() ? dt * ASSIST.slow : dt; updatePlayer(dt); updateEnemies(edt); updateBoss(edt); updateShots(edt); updatePickups(dt);
  if (G.mode === 'story' && G.area.id === 'mountain' && !P().flags.cateDown && !G.boss && pl.y < 15 * TILE) startBoss(true);
  if (G.mode === 'story' && G.area.id === 'grotto' && !P().flags.snapDown && !G.boss && !pl.hook && pl.y < 15 * TILE) startSnap();
}

function onCatch(kind, x, y) { Audio8.sfx('catch'); burst(x, y, kind === 'firefly' ? '#e8ff9a' : '#ffd0f0', 6, 30); const c = DY.current(G.daily);
  dailyEv(kind); if (c.ev === kind && !G.daily.done) float(x, y - 4, `${DY.progress(G.daily)}/${c.goal}`, '#e8ff9a'); G.caught = (G.caught || 0) + 1; }
// ---------------- render ----------------
function heroImg() {
  const c = P().cosmetics, oc = K.COSMETICS[c.outfit], eq = oc?.equip || HERO_EQ.hoodie, face = G.spinT > 0 ? ['down', 'right', 'up', 'left'][Math.floor(G.t * 22) % 4] : DIRS[pl.dir];
  const kind = pl.atk > 0 ? (pl.combo === 2 ? 'kick' : 'punch') : 'walk'; // no power-up crouch or two-handed beam pose
  return heroFrame('golden', pl.stage, face, kind === 'walk' && pl.moving ? Math.floor(pl.walk * 9) % 4 : 0, kind, eq);
}
// Unleash glow: soft ripple rings on the ground at the feet + a faint coat shimmer (no flame column).
function drawAura(cx, fy, stage, col, k = 1) {
  ctx.strokeStyle = col; ctx.lineWidth = 1;
  for (let i = 0; i < stage + 1; i++) { const ph = (G.t * 0.9 + i / (stage + 1)) % 1, rx = (8 + ph * (10 + stage * 4)) * k; ctx.globalAlpha = 0.55 * (1 - ph); ctx.beginPath(); ctx.ellipse(cx, fy, rx, rx * 0.32, 0, 0, 6.283); ctx.stroke(); }
  ctx.globalAlpha = 1;
}
// fireflies drifting around the hero (holder 'bolt' cosmetics tint them)
function drawBolts(cx, fy, n, k = 1, tint) {
  const bc = tint || boltColor();
  for (let b = 0; b < n + 1; b++) { const a = G.t * (0.8 + b * 0.23) + b * 2.1, x = cx + Math.cos(a) * 14 * k, y = fy - 16 + Math.sin(a * 1.7) * 10 * k; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(G.t * 6 + b); R(x, y, 1, 1, '#ffffff'); R(x - 1, y, 3, 1, bc); R(x, y - 1, 1, 3, bc); }
  ctx.globalAlpha = 1;
}
function line(x0, y0, x1, y1, c) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0; ctx.fillStyle = c; for (let i = 0; i <= n; i++) ctx.fillRect(Math.round(x0 + (x1 - x0) * i / (n || 1)), Math.round(y0 + (y1 - y0) * i / (n || 1)), 1, 1); }
const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
function text(s, x, y, col = '#fff', size = 8, align = 'left', shadow = '#1a1420') { drawText(ctx, s, x, y, col, size >= 14 ? 2 : 1, align, shadow); }
// controller glyphs: {a} {b} {x} {y} {lb} {rb} {lt} {rt} {st} {bk} inside text draw as PS / Xbox / generic button icons
const GL_W = { a: 12, b: 12, x: 12, y: 12, lb: 18, rb: 18, lt: 18, rt: 18, st: 13, bk: 13 }, GL_RE = /(\{(?:a|b|x|y|lb|rb|lt|rt|st|bk)\})/;
const XB_COL = { a: '#5cc85c', b: '#e85050', x: '#4a90e8', y: '#e8c040' };
function glyph(k, x, y) { const kind = PAD.kind || 'generic', cx = x + 4, cy = y + 3;
  const disc = (col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx + 0.5, cy + 0.5, 4.6, 0, 6.283); ctx.fill(); };
  if (GL_W[k] === 12) {
    if (kind === 'ps') { disc('#1a1420'); ctx.strokeStyle = '#3a3450'; ctx.lineWidth = 1; ctx.stroke();
      if (k === 'a') for (let i = -2; i <= 2; i++) { R(cx + i, cy + i, 1, 1, '#7ab0ff'); R(cx + i, cy - i, 1, 1, '#7ab0ff'); }
      else if (k === 'b') { ctx.strokeStyle = '#ff6a6a'; ctx.beginPath(); ctx.arc(cx + 0.5, cy + 0.5, 2.4, 0, 6.283); ctx.stroke(); }
      else if (k === 'x') { R(cx - 2, cy - 2, 5, 1, '#ff9ad8'); R(cx - 2, cy + 2, 5, 1, '#ff9ad8'); R(cx - 2, cy - 2, 1, 5, '#ff9ad8'); R(cx + 2, cy - 2, 1, 5, '#ff9ad8'); }
      else { R(cx, cy - 2, 1, 1, '#6ae0a0'); R(cx - 1, cy - 1, 1, 2, '#6ae0a0'); R(cx + 1, cy - 1, 1, 2, '#6ae0a0'); R(cx - 2, cy + 1, 1, 1, '#6ae0a0'); R(cx + 2, cy + 1, 1, 1, '#6ae0a0'); R(cx - 2, cy + 2, 5, 1, '#6ae0a0'); } }
    else { disc(kind === 'xbox' ? XB_COL[k] : '#8a84a0'); drawText(ctx, kind === 'xbox' ? k.toUpperCase() : GP.GLYPHS.generic[k], cx + 1, cy - 3, '#1a1420', 1, 'center', null); }
    return; }
  if (k === 'st' || k === 'bk') { R(x, y - 1, 11, 9, '#1a1420'); R(x + 1, y, 9, 7, '#4a4068'); if (k === 'st') { for (const dy of [1, 3, 5]) R(x + 3, y + dy, 5, 1, '#fff8e8'); } else { R(x + 3, y + 2, 2, 2, '#fff8e8'); R(x + 6, y + 3, 2, 2, '#fff8e8'); } return; }
  const lab = GP.GLYPHS[kind][k]; R(x, y - 1, 15, 9, '#1a1420'); R(x + 1, y, 13, 7, '#4a4068'); drawText(ctx, lab, x + 8, y, '#fff8e8', 1, 'center', null); }
const richW = (s) => String(s).split(GL_RE).reduce((t, p) => t + (GL_W[p.slice(1, -1)] && p[0] === '{' ? GL_W[p.slice(1, -1)] : measure(p)), 0);
function richText(s, x, y, col = '#fff8e8', align = 'left') { if (!String(s).includes('{')) return text(s, x, y, col, 7, align);
  let cx = Math.round(align === 'center' ? x - richW(s) / 2 : align === 'right' ? x - richW(s) : x);
  for (const p of String(s).split(GL_RE)) { if (!p) continue; const k = p[0] === '{' ? p.slice(1, -1) : null; if (k && GL_W[k]) { glyph(k, cx, y); cx += GL_W[k]; } else { text(p, cx, y, col, 7); cx += measure(p); } } }
function wrap(s, maxW) { const out = []; let line = ''; for (const w of String(s).split(' ')) { const t = line ? line + ' ' + w : w; if (measure(t) > maxW && line) { out.push(line); line = w; } else line = t; } if (line) out.push(line); return out; }
function panel(x, y, w, h) { R(x, y, w, h, '#1a1420'); R(x + 1, y + 1, w - 2, h - 2, '#f6e7c8'); R(x + 2, y + 2, w - 4, h - 4, '#2b2440'); R(x + 3, y + 3, w - 6, 1, '#d8a050'); } // kibble-gold accent line
// tiny 5x5 pawprint (Inu UI accent)
function paw(x, y, col) { R(x + 1, y + 2, 3, 3, col); R(x, y, 1, 1, col); R(x + 2, y - 1, 1, 1, col); R(x + 4, y, 1, 1, col); }
// Cate telegraphs: pounce landing marker, spit wind-up ring, summon sparkles (read the fight before it hits you)
function drawTelegraphs(ox, oy) { const b = G.boss; if (!b || b.hp <= 0 || b.st === 'intro' || b.st === 'down') return; if (b.kind === 'snap') return drawSnapTele(ox, oy);
  const wind = b.st === 'pounce' ? 0.7 : b.st === 'spit' ? 0.5 : b.st === 'summon' ? 0.6 : 0;
  if (wind && b.t < wind) { const k = b.t / wind, x = Math.round(b.x - ox), y = Math.round(b.y - oy) - 74 - (Math.sin(G.t * 16) > 0 ? 1 : 0), col = b.st === 'pounce' ? '#ff5f6d' : b.st === 'spit' ? '#b8a0d8' : '#e0a060'; G.cateTeleDrawn = (G.cateTeleDrawn || 0) + 1;
    R(x - 6, y - 1, 13, 15, '#1a1420'); R(x - 5, y, 11, 13, col); R(x - 1, y + 2, 3, 6, '#fff8e8'); R(x - 1, y + 10, 3, 2, '#fff8e8');
    ctx.globalAlpha = 0.5 * (1 - k); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, Math.round(b.y - oy) + 4, 18 + k * 10, (18 + k * 10) * 0.4, 0, 0, 6.283); ctx.stroke(); ctx.globalAlpha = 1;
    text(b.st === 'pounce' ? 'POUNCE!' : b.st === 'spit' ? 'HAIRBALLS!' : 'KITTENS!', x, y - 10, col, 7, 'center'); }
  if (b.st === 'pounce' && b.t < 1.25 && b.tx != null) { const lock = b.t >= 0.7, k = Math.min(1, b.t / 0.7), x = Math.round(b.tx - ox), y = Math.round(b.ty - oy), r = lock ? 16 : 16 + (1 - k) * 26;
    ctx.globalAlpha = lock ? 0.35 : 0.45 + 0.3 * Math.sin(G.t * 18); ctx.fillStyle = '#ff5f6d'; ctx.beginPath(); ctx.ellipse(x, y, 16, 6, 0, 0, 6.283); ctx.fill();
    ctx.globalAlpha = 0.9; ctx.strokeStyle = '#ffd0d4'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.38, 0, 0, 6.283); ctx.stroke(); ctx.globalAlpha = 1; }
  if (b.st === 'spit' && b.t < 0.5) { const k = b.t / 0.5, n = 12; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + G.t * 2, r = 40 - k * 22; ctx.globalAlpha = 0.3 + k * 0.6; R(b.x - ox + Math.cos(a) * r - 1, b.y - 16 - oy + Math.sin(a) * r * 0.6 - 1, 3, 3, '#b8a0d8'); } ctx.globalAlpha = 1; }
  if (b.st === 'summon' && b.t < 0.6) for (let i = 0; i < (b.hp < b.max / 2 ? 3 : 2); i++) { const x = b.x + (i - 1) * 30 - ox, y = b.y + 20 - oy, k = b.t / 0.6; ctx.globalAlpha = 0.4 + 0.4 * Math.sin(G.t * 20 + i);
    ctx.strokeStyle = '#e0a060'; ctx.beginPath(); ctx.ellipse(Math.round(x), Math.round(y), 4 + k * 6, (4 + k * 6) * 0.4, 0, 0, 6.283); ctx.stroke(); R(x - 1 + Math.sin(G.t * 9 + i) * 4, y - 6 - k * 8, 1, 1, '#ffe066'); ctx.globalAlpha = 1; } }
function drawEmote(e, x, y) { x = Math.round(x); y = Math.round(y); const a = Math.min(1, e.t * 3); ctx.globalAlpha = a; R(x - 1, y - 9, 11, 9, '#1a1420'); R(x, y - 8, 9, 7, '#fff8e8'); R(x + 1, y - 1, 2, 2, '#fff8e8'); R(x, y, 1, 1, '#1a1420');
  if (e.k === 'note') { R(x + 5, y - 7, 1, 5, '#3a2a5a'); R(x + 3, y - 3, 3, 2, '#3a2a5a'); R(x + 6, y - 7, 2, 1, '#3a2a5a'); }
  else if (e.k === 'heart') { R(x + 2, y - 6, 2, 2, '#ff5f6d'); R(x + 5, y - 6, 2, 2, '#ff5f6d'); R(x + 2, y - 5, 5, 2, '#ff5f6d'); R(x + 3, y - 3, 3, 1, '#ff5f6d'); R(x + 4, y - 2, 1, 1, '#ff5f6d'); }
  else if (e.k === 'z') { R(x + 2, y - 7, 4, 1, '#3a5aa0'); R(x + 4, y - 6, 1, 1, '#3a5aa0'); R(x + 3, y - 5, 1, 1, '#3a5aa0'); R(x + 2, y - 4, 4, 1, '#3a5aa0'); R(x + 6, y - 8, 2, 1, '#3a5aa0'); }
  else { R(x + 1, y - 4, 1, 1, '#3a2a5a'); R(x + 4, y - 4, 1, 1, '#3a2a5a'); R(x + 7, y - 4, 1, 1, '#3a2a5a'); } ctx.globalAlpha = 1; }
// 12x12 pixel icons, drawn once into canvases (original art)
const _icons = {}; function mkIcon(key, fn) { if (_icons[key]) return _icons[key]; const c = document.createElement('canvas'); c.width = c.height = 12; const g = c.getContext('2d'); const r = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); }; fn(r); return (_icons[key] = c); }
function puIcon(id) { return mkIcon('pu_' + id, (r) => {
  if (id === 'zoomies') { r(5, 6, 5, 4, '#ffb13d'); r(4, 3, 2, 2, '#ffb13d'); r(7, 2, 2, 2, '#ffb13d'); r(10, 3, 2, 2, '#ffb13d'); r(6, 7, 3, 2, '#fff0c0'); r(0, 5, 3, 1, '#fff8e8'); r(1, 8, 3, 1, '#fff8e8'); r(0, 11, 4, 1, '#1a1420'); }
  else if (id === 'shield') { r(1, 1, 10, 10, '#3a7ab8'); r(2, 2, 8, 8, '#5aa0e0'); r(3, 5, 6, 2, '#f6e7c8'); r(2, 4, 2, 2, '#f6e7c8'); r(2, 6, 2, 2, '#f6e7c8'); r(8, 4, 2, 2, '#f6e7c8'); r(8, 6, 2, 2, '#f6e7c8'); }
  else if (id === 'magnet') { r(2, 2, 3, 7, '#d84a4a'); r(7, 2, 3, 7, '#d84a4a'); r(2, 8, 8, 3, '#d84a4a'); r(4, 8, 4, 1, '#a02a2a'); r(2, 1, 3, 2, '#e8e8f0'); r(7, 1, 3, 2, '#e8e8f0'); r(5, 4, 2, 2, '#d8a050'); }
  else if (id === 'berry') { r(5, 0, 2, 2, '#4a9a3a'); r(7, 1, 3, 1, '#6ac04a'); r(2, 3, 4, 4, '#a05ad8'); r(6, 4, 4, 4, '#8a3ac0'); r(3, 7, 4, 4, '#b878e8'); r(3, 4, 1, 1, '#f0d8ff'); r(7, 5, 1, 1, '#f0d8ff'); r(4, 8, 1, 1, '#f0d8ff'); }
  else { r(5, 1, 2, 3, '#ff8fb8'); r(1, 4, 3, 2, '#ff8fb8'); r(8, 4, 3, 2, '#ff8fb8'); r(2, 7, 3, 3, '#ff8fb8'); r(7, 7, 3, 3, '#ff8fb8'); r(4, 4, 4, 4, '#ffb8d4'); r(5, 5, 2, 2, '#ffe066'); r(5, 10, 2, 2, '#4a9a3a'); } }); }
function abIcon(id) { return mkIcon('ab_' + id, (r) => {
  if (id === 'spin') { r(2, 2, 8, 1, '#f6c08a'); r(9, 3, 1, 6, '#f6c08a'); r(3, 9, 7, 1, '#f6c08a'); r(2, 4, 1, 5, '#f6c08a'); r(4, 4, 4, 1, '#fff8e8'); r(7, 5, 1, 3, '#fff8e8'); r(5, 7, 2, 1, '#fff8e8'); r(10, 1, 2, 2, '#fff8e8'); }
  else if (id === 'pounce') { r(4, 6, 5, 4, '#f6c08a'); r(3, 3, 2, 2, '#f6c08a'); r(6, 2, 2, 2, '#f6c08a'); r(9, 3, 2, 2, '#f6c08a'); r(0, 10, 12, 1, '#c8b090'); r(0, 7, 2, 1, '#fff8e8'); r(1, 4, 1, 1, '#fff8e8'); }
  else { r(1, 4, 4, 4, '#f6c08a'); r(2, 6, 2, 1, '#7a2a2a'); r(6, 3, 1, 1, '#fff8e8'); r(7, 4, 1, 4, '#fff8e8'); r(6, 8, 1, 1, '#fff8e8'); r(9, 2, 1, 1, '#fff8e8'); r(10, 3, 1, 6, '#fff8e8'); r(9, 9, 1, 1, '#fff8e8'); } }); }
function drawWorld() {
  const a = G.area, amp = SET.shake && G.shake > 0 ? Math.min(3, G.shake * 14) : 0, sx = amp ? Math.round((Math.random() - 0.5) * 2 * amp) : 0, sy = amp ? Math.round((Math.random() - 0.5) * 2 * amp) : 0; // gentle: max 3 art px, toggleable
  // Camera follows the hero's ROUNDED position with an integer half-view, so hero-vs-camera rounding can never disagree.
  // Before: round(pl.x - VW/2) with odd VW rounded opposite to round(pl.x) every other frame => hero wobbled 1 art px (3-6 CSS px) while walking.
  const cx = Math.max(0, Math.min(a.w * TILE - VW, Math.round(pl.x) - (VW >> 1))) - sx, cy = (G.boss && G.boss.kind === 'snap' && a.id === 'grotto' ? Math.max(-56, Math.min(a.h * TILE - VH, Math.max(Math.round(pl.y) + 20 - VH, Math.min(Math.round(G.boss.y) - 96, Math.round((pl.y + G.boss.y) / 2) - 12 - (VH >> 1))))) : Math.max(0, Math.min(a.h * TILE - VH, Math.round(pl.y) - 12 - (VH >> 1)))) - sy;
  const ox = a.w * TILE < VW ? -Math.floor((VW - a.w * TILE) / 2) : cx, oy = a.h * TILE < VH ? -Math.floor((VH - a.h * TILE) / 2) : cy; G.cam = { x: ox, y: oy };
  R(0, 0, VW, VH, '#1a1420');
  const x0 = Math.max(0, Math.floor(ox / TILE)), y0 = Math.max(0, Math.floor(oy / TILE)), x1 = Math.min(a.w - 1, Math.ceil((ox + VW) / TILE)), y1 = Math.min(a.h - 1, Math.ceil((oy + VH) / TILE) + 1);
  const depth = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const ch0 = a.t[y][x], ch = ch0 === 'G' && gateOpen() ? '=' : ch0, set = A.tiles[ch] || A.tiles['.']; const v = ch === '~' || ch === 'w' ? Math.floor(G.t * 2 + x) % 2 : (x * 7 + y * 13) % set.length;
    ctx.drawImage(set[v], x * TILE - ox, y * TILE - oy); if (A.TALL[ch]) depth.push({ y: y * TILE + 15, f: () => { const img = A.tall[A.TALL[ch]]; ctx.drawImage(img, x * TILE + 8 - img.width / 2 - ox, y * TILE + 6 - img.height - oy + (ch === 'P' ? 6 : 0)); } }); }
  for (const c of G.craters) { const k = Math.min(1, c.t / 0.25), fade = Math.min(1, (5 - c.t) / 1.5); ctx.globalAlpha = 0.55 * fade; ctx.fillStyle = '#3a2a1e'; ctx.beginPath(); ctx.ellipse(Math.round(c.x - ox), Math.round(c.y - oy), c.r * k, c.r * k * 0.38, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#c8b090'; ctx.lineWidth = 1; ctx.stroke(); if (c.t < 0.6) { ctx.globalAlpha = 1 - c.t / 0.6; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(Math.round(c.x - ox), Math.round(c.y - oy), c.r * 0.5 + c.t * 120, (c.r * 0.5 + c.t * 120) * 0.38, 0, 0, 7); ctx.stroke(); } ctx.globalAlpha = 1; }
  G.amb.drawGround(ctx, R, G.cam, VW, VH, G.t, G.perf.q);
  drawTelegraphs(ox, oy);
  for (const w of G.paws) drawPaw(Math.round(w.x - ox), Math.round(w.y - oy), w.col, 0.55 * Math.min(1, w.t / 0.6));
  for (const r of G.rings) if (r.ground) { const k = r.t / 0.5; ctx.globalAlpha = 0.7 * (1 - k); ctx.strokeStyle = r.tier > 1 ? MOVE_COL[r.tier][0] : '#e8d8b8'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(Math.round(r.x - ox), Math.round(r.y - oy), 6 + k * r.r, (6 + k * r.r) * 0.38, 0, 0, 6.283); ctx.stroke(); ctx.globalAlpha = 1; }
  const shadow = (x, y, w = 7) => { ctx.fillStyle = 'rgba(20,20,30,.3)'; ctx.beginPath(); ctx.ellipse(Math.round(x - ox), Math.round(y - oy), w, 2.5, 0, 0, 7); ctx.fill(); };
  for (const n of a.npcs) depth.push({ y: n.y * TILE, f: () => { const x = n.x * TILE, y = n.y * TILE; shadow(x, y); const fr = n.moving ? Math.floor(n.walk * 7) % 4 : 0, spark = n.spark && pl.stage > 0 && Math.hypot(x - pl.x, y - pl.y) < 100;
    if (spark) { drawAura(x - ox, y - oy, 1, '#9ff0ff', 0.75); if (Math.random() < 0.3) drawBolts(x - ox, y - oy, 1, 0.8, '#7fd0ff'); }
    const img = n.human ? A.humans[n.human + (spark ? '_spark' : '')][fr] : shibaSprite(n.coat, n.face, fr, n.eq), breathe = !n.moving && Math.floor(G.t * 1.4 + n.hx * 1.7) % 3 === 0 ? 1 : 0;
    ctx.drawImage(img, Math.round(x - img.width / 2 - ox), Math.round(y - img.height + 1 - oy + breathe)); if (n.emo && !G.dialog) drawEmote(n.emo, x - ox + 7, y - img.height - 4 - oy);
    if (G.mode === 'story' && G.p && !n.emo && !(Math.hypot(x - pl.x, y - pl.y) < 30 && !G.dialog)) drawQuestMark(Math.round(x - ox), Math.round(y - img.height - 4 - oy), Q.npcMarker(P(), n.id), false);
    if (Math.hypot(x - pl.x, y - pl.y) < 30 && !G.dialog) { const bob = Math.floor(G.t * 3) % 2; R(x - ox - 1, y - 38 - oy - bob, 3, 5, '#ffe066'); R(x - ox - 1, y - 32 - oy - bob, 3, 2, '#ffe066'); } } });
  if (G.mode === 'story') for (const it of a.pickups) if (!P().flags['got_' + it.key]) depth.push({ y: it.y * TILE, f: () => { const bob = Math.round(Math.sin(G.t * 4) * 2), x = it.x * TILE - ox, y = it.y * TILE - oy; shadow(it.x * TILE, it.y * TILE, 5);
    if (it.kind === 'orb') { ctx.globalAlpha = 0.35 + Math.sin(G.t * 5) * 0.15; R(x - 9, y - 18 + bob, 18, 18, '#b6ffb0'); ctx.globalAlpha = 1; ctx.drawImage(A.orbs[it.n - 1], Math.round(x - 7), Math.round(y - 16 + bob)); } else if (it.kind === 'treat') { ctx.globalAlpha = 0.3 + Math.sin(G.t * 4) * 0.15; R(x - 8, y - 16 + bob, 16, 14, '#ff9ad8'); ctx.globalAlpha = 1; ctx.drawImage(A.treat, Math.round(x - 6), Math.round(y - 15 + bob)); if (Math.sin(G.t * 3) > 0.7) R(x + 4, y - 17 + bob, 1, 1, '#ffffff'); } else ctx.drawImage(A.chest, Math.round(x - 8), Math.round(y - 13)); } });
  if (G.mode === 'hunt') for (const o of G.hunt.orbs) if (o.area === a.id && !G.hunt.got.includes(o.id)) depth.push({ y: o.y * TILE, f: () => { const bob = Math.round(Math.sin(G.t * 4) * 2), x = o.x * TILE - ox, y = o.y * TILE - oy; ctx.globalAlpha = 0.5; R(x - 9, y - 18 + bob, 18, 18, `hsl(${(G.t * 200 + o.n * 50) % 360},100%,70%)`); ctx.globalAlpha = 1; ctx.drawImage(A.orbs[o.n - 1], Math.round(x - 7), Math.round(y - 16 + bob)); } });
  if (G.mode === 'story' && G.p) for (const it of Q.worldItems(P(), a.id)) depth.push({ y: it.y * TILE, f: () => { const bob = Math.round(Math.sin(G.t * 4) * 2), x = Math.round(it.x * TILE - ox), y = Math.round(it.y * TILE - oy); shadow(it.x * TILE, it.y * TILE, 5);
    ctx.globalAlpha = 0.3 + Math.sin(G.t * 5) * 0.12; R(x - 8, y - 16 + bob, 16, 16, '#8ad8ff'); ctx.globalAlpha = 1; ctx.drawImage(A.bone, x - 6, y - 14 + bob); if (Math.floor(G.t * 2 + it.x) % 3 === 0) R(x + 5, y - 17 + bob, 1, 1, '#ffffff'); } });
  for (const d of G.puDrops) depth.push({ y: d.y, f: () => { const bob = Math.round(Math.sin(G.t * 4 + d.x) * 2), x = Math.round(d.x - ox), y = Math.round(d.y - oy); if (d.t < 4 && Math.floor(G.t * 8) % 2) return; shadow(d.x, d.y, 5);
    ctx.globalAlpha = 0.3 + 0.15 * Math.sin(G.t * 6); ctx.fillStyle = PW.POWERUPS[d.id].col; ctx.beginPath(); ctx.arc(x, y - 10 + bob, 8, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1; ctx.drawImage(puIcon(d.id), x - 6, y - 16 + bob);
    if (Math.floor(G.t * 2 + d.x) % 4 === 0) R(x + 4, y - 17 + bob, 1, 1, '#ffffff'); } });
  for (const c of G.corpses) if (A[c.art]?.[0]) depth.push({ y: c.y, f: () => { const img = A[c.art][0], k = c.t / 0.45, h = Math.max(1, Math.round(img.height * (1 - k * 0.55))), w = Math.round(img.width * (1 + k * 0.25)), x = Math.round(c.x - w / 2 - ox + c.dir * k * 6), y = Math.round(c.y - h + 2 - oy - Math.sin(k * Math.PI) * 6);
    ctx.globalAlpha = 1 - k; ctx.drawImage(img, x, y, w, h); if (k < 0.35) { ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(img, x, y, w, h); ctx.globalCompositeOperation = 'source-over'; } ctx.globalAlpha = 1; } });
  for (const d of G.drops) depth.push({ y: d.y, f: () => ctx.drawImage(A.bone, Math.round(d.x - 6 - ox), Math.round(d.y - 8 - oy)) });
  for (const e of G.enemies) if (e.type === 'ghost') depth.push({ y: e.y, f: () => drawGhost(e, ox, oy) }); else depth.push({ y: e.y, f: () => { const fr = A[e.T.art][Math.floor(e.t * 6) % 2], wind = e.st === 'wind'; shadow(e.x, e.y, e.T.r);
    const sq = e.hurt > 0 ? e.hurt / 0.16 : 0, ew = Math.round(fr.width * (1 + 0.18 * sq)), eh = Math.round(fr.height * (1 - 0.16 * sq)), ex = Math.round(e.x - ew / 2 - ox + (wind ? Math.round(Math.random() * 2 - 1) : 0)), ey = Math.round(e.y - eh + 2 - oy);
    ctx.drawImage(fr, ex, ey, ew, eh);
    if (e.flash > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.7; ctx.drawImage(fr, ex, ey, ew, eh); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    if (e.st === 'tele') { text('!', e.x - ox, e.y - fr.height - 12 - oy, '#ff5f6d', 8, 'center'); if (e.type === 'bubbler') { ctx.globalAlpha = 0.7; R(e.x - ox - 3, e.y - 6 - oy, 6, 5, '#bfe8ff'); ctx.globalAlpha = 1; } }
    if (e.stun > 0) for (let i = 0; i < 3; i++) { const a = G.t * 6 + i * 2.09; R(e.x - ox + Math.cos(a) * 6, e.y - fr.height - 2 - oy + Math.sin(a) * 2, 2, 1, '#ffe066'); }
    if (e.hp < e.max) { R(e.x - 8 - ox, e.y - fr.height - 3 - oy, 16, 3, '#1a1420'); R(e.x - 7 - ox, e.y - fr.height - 2 - oy, Math.ceil(14 * e.hp / e.max), 1, '#ff5f6d'); } } });
  const b = G.boss; if (b && b.kind === 'snap' && b.st !== 'down') depth.push({ y: b.y, f: () => drawSnap(b, ox, oy, shadow) }); else if (b && b.st !== 'down') depth.push({ y: b.y, f: () => { const crouch = b.st === 'pounce' && b.t < 0.7, rage = b.hp < b.max / 2; const fr = A.cate[(rage ? 2 : 0) + (crouch ? 1 : Math.floor(b.t * 5) % 2)]; shadow(b.x, b.y, 20);
    ctx.drawImage(fr, Math.round(b.x - 32 - ox), Math.round(b.y - 56 - oy)); if (b.flash > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6; ctx.drawImage(fr, Math.round(b.x - 32 - ox), Math.round(b.y - 56 - oy)); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    if (crouch) text('!', b.x - ox, b.y - 70 - oy, '#ff5f6d', 14, 'center'); } });
  depth.push({ y: pl.y, f: drawHero });
  depth.sort((p, q) => p.y - q.y).forEach((d) => d.f());
  drawHookFx(ox, oy);
  for (const s of G.shots) { const x = Math.round(s.x - ox), y = Math.round(s.y - oy); if (s.mine) { const a = Math.atan2(s.vy, s.vx); ctx.strokeStyle = s.col; ctx.lineWidth = 1; for (let k = 0; k < 3; k++) { ctx.globalAlpha = 1 - k * 0.3; ctx.beginPath(); ctx.arc(x - Math.cos(a) * k * 4, y - Math.sin(a) * k * 4, s.r + 2 - k, a - 0.9, a + 0.9); ctx.stroke(); } ctx.globalAlpha = 1; } else if (s.rock) { R(x - 3, y - 3, 6, 6, '#38342f'); R(x - 2, y - 2, 4, 4, '#a39e96'); } else if (s.bubble) { ctx.globalAlpha = 0.85; R(x - 4, y - 3, 8, 6, '#3a6a9a'); R(x - 3, y - 4, 6, 8, '#3a6a9a'); R(x - 3, y - 2, 6, 4, '#bfe8ff'); R(x - 2, y - 3, 4, 6, '#bfe8ff'); R(x - 2, y - 2, 2, 2, '#ffffff'); ctx.globalAlpha = 1; } else { R(x - 4, y - 3, 8, 6, '#7a1f4f'); R(x - 3, y - 4, 6, 8, '#7a1f4f'); R(x - 3, y - 2, 6, 4, s.col); R(x - 2, y - 2, 2, 2, '#fff'); } }
  for (const p of G.parts) { ctx.globalAlpha = Math.min(1, p.life * 3); R(p.x - ox, p.y - oy, p.s, p.s, p.col); } ctx.globalAlpha = 1;
  for (const k of G.sparks) { const q = k.t / 0.2, L = Math.round((k.big ? 8 : 5) * (0.5 + q)), x = Math.round(k.x - ox), y = Math.round(k.y - oy); ctx.globalAlpha = 1 - q;
    R(x - L, y, L * 2 + 1, 1, '#fff6c0'); R(x, y - L, 1, L * 2 + 1, '#fff6c0'); const dL = L >> 1; for (let i = 1; i <= dL; i++) { R(x - i, y - i, 1, 1, '#ffb13d'); R(x + i, y - i, 1, 1, '#ffb13d'); R(x - i, y + i, 1, 1, '#ffb13d'); R(x + i, y + i, 1, 1, '#ffb13d'); } if (q < 0.4) R(x - 1, y - 1, 3, 3, '#ffffff'); if (k.sh) for (const an of k.sh) { const d = (k.big ? 14 : 9) * q + 3; R(Math.round(x + Math.cos(an) * d), Math.round(y + Math.sin(an) * d * 0.8), k.big ? 2 : 1, k.big ? 2 : 1, k.col || '#ffe066'); } }
  ctx.globalAlpha = 1;
  for (const r of G.rings) if (!r.ground) { const k = r.t / 0.5, cols = MOVE_COL[r.tier || 1], n = 2 + (r.tier || 1); ctx.lineWidth = 1; for (let i = 0; i < n; i++) { const kk = Math.max(0, k - i * 0.1); if (!kk) continue; ctx.strokeStyle = cols[i % cols.length]; ctx.globalAlpha = 0.8 * (1 - kk); ctx.beginPath(); ctx.ellipse(Math.round(r.x - ox), Math.round(r.y - oy), 8 + kk * r.r, (8 + kk * r.r) * 0.6, 0, 0, 6.283); ctx.stroke(); } ctx.globalAlpha = 1; }
  { const nf = night(), outdoor = a.id === 'village' || a.id === 'forest' || a.id === 'marsh', tint = Math.max(a.dark ? 0.22 : 0, nf * 0.42, fireflyBoost() && outdoor ? 0.12 : 0); if (tint > 0.01) { ctx.globalAlpha = tint; ctx.fillStyle = '#140c3a'; ctx.fillRect(0, 0, VW, VH); ctx.globalAlpha = 1; } }
  G.amb.drawAir(ctx, R, G.cam, VW, VH, G.t, night());
  for (const f of G.floats) text(f.text, Math.round(f.x - ox), Math.round(f.y - oy), f.col, f.big && f.t > 0.7 ? 14 : 8, 'center');
  if (G.state === 'wish') drawWish(ox, oy);
  if (pl.stage >= 3) { ctx.globalAlpha = 0.07 + 0.06 * Math.sin(G.t * 6); ctx.fillStyle = '#ffb320'; ctx.fillRect(0, 0, VW, VH); ctx.globalAlpha = 1; } // Primal screen pulse
  if (G.state === 'cut' && !G.cut.flashed) { ctx.globalAlpha = Math.min(0.35, G.cut.t * 0.35); ctx.fillStyle = '#100818'; ctx.fillRect(0, 0, VW, VH); ctx.globalAlpha = 1; }
  if (G.flash > 0) { ctx.globalAlpha = Math.min(1, G.flash); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, VW, VH); ctx.globalAlpha = 1; }
}
// Collar look: recolour the base coat palette + paint a collar band on the outfit's top row. Cached per frame canvas, so it costs nothing per tick.
const COAT0 = { e9b75c: 'base', bf8a36: 'dark', fcf0d4: 'light', f4c79a: 'ear' }, _look = new WeakMap();
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function lookImg(src, tier) { if (!tier) return src; let m = _look.get(src); if (!m) _look.set(src, m = []); if (m[tier]) return m[tier];
  const L = PW.COLLARS[tier], c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const g = c.getContext('2d'); g.drawImage(src, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), px = d.data, W = c.width, kind = new Array(W * c.height);
  for (let i = 0; i < W * c.height; i++) { const o = i * 4; if (px[o + 3] < 10) { kind[i] = 0; continue; } const hex = [px[o], px[o + 1], px[o + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
    const k = COAT0[hex]; if (k) { const [r, gg, b] = hexRgb(L.coat[k]); px[o] = r; px[o + 1] = gg; px[o + 2] = b; kind[i] = 1; } else kind[i] = hex === '1a1420' ? 2 : 3; }
  let top = -1; for (let y = 18; y < c.height && top < 0; y++) { let n = 0, all = 0; for (let x = 0; x < W; x++) { const k = kind[y * W + x]; if (k === 3) n++; if (k) all++; } if (n >= 5 && n / all >= 0.4) top = y; } // outfit's top row (skips the muzzle)
  if (top >= 0) { const [cr, cg, cb] = hexRgb(L.collar), [sr, sg, sb] = hexRgb(L.shade), xs = [];
    for (const [y, col] of [[top, [cr, cg, cb]], [top + 1, [sr, sg, sb]]]) for (let x = 0; x < W; x++) { const i = y * W + x; if (kind[i] === 3) { const o = i * 4; px[o] = col[0]; px[o + 1] = col[1]; px[o + 2] = col[2]; if (y === top) xs.push(x); } }
    if (xs.length) { const gx = xs[Math.floor(xs.length / 2)], [gr, gg, gb] = hexRgb(L.gem), o = ((top + 1) * W + gx) * 4; px[o] = gr; px[o + 1] = gg; px[o + 2] = gb; c.gemAt = [gx, top + 1]; } }
  g.putImageData(d, 0, 0); m[tier] = c; return c; }
// paw-print trail in the collar colour (ground layer) + the one-shot paw-burst sparkle on a look step-up
function dropPaw() { const t = lookTier(); if (!t || !pl.moving || pl.pounce) return; const last = G.paws[G.paws.length - 1];
  if (last && Math.hypot(last.x - pl.x, last.y - pl.y) < 9) return; G.pawSide = -(G.pawSide || 1); const [fx, fy] = DV[pl.dir];
  G.paws.push({ x: pl.x + (fy ? G.pawSide * 3 : 0), y: pl.y + (fx ? G.pawSide * 2 : 0), t: 1.2, col: PW.COLLARS[t].trail }); if (G.paws.length > 16) G.paws.shift(); }
function drawPaw(x, y, col, a) { ctx.globalAlpha = a; R(x - 1, y, 3, 2, col); R(x - 2, y - 2, 1, 1, col); R(x, y - 3, 1, 1, col); R(x + 2, y - 2, 1, 1, col); ctx.globalAlpha = 1; }
function drawTierFx(fx0, fy0) { const f = G.tierFx, c = PW.COLLARS[f.tier], k = Math.min(1, f.t / 1.4);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, r = 6 + k * 30; drawPaw(Math.round(fx0 + Math.cos(a) * r), Math.round(fy0 + Math.sin(a) * r * 0.4), i % 2 ? c.trail : c.collar, 1 - k); }
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + f.t * 2, r = 10 + i % 3 * 4, sx = Math.round(fx0 + Math.cos(a) * r), sy = Math.round(fy0 - 14 + Math.sin(a) * 9 - k * 6), tw = (Math.floor(f.t * 12) + i) % 3;
    ctx.globalAlpha = 1 - k * 0.8; R(sx, sy, 1, 1, '#ffffff'); if (tw) { R(sx - 1, sy, 3, 1, c.gem); R(sx, sy - 1, 1, 3, c.gem); } } ctx.globalAlpha = 1; }
function drawHero() {
  const { x: ox, y: oy } = G.cam, img = heroImg(), [fx, fy] = DV[pl.dir], lunge = pl.atk > 0 ? 2 : 0;
  const shakeX = G.state === 'cut' && !G.cut.flashed ? Math.round(Math.random() * 2 - 1) : 0;
  const lift = pl.pounce ? Math.round(Math.sin(Math.min(1, pl.pounce.t / pl.pounce.dur) * Math.PI) * 12) : 0;
  const rx = Math.round(pl.x), ry = Math.round(pl.y), x = rx - Math.round(FORM_W / 2) - ox + fx * lunge + shakeX, y = ry - FORM_H + 2 - oy + fy * lunge - lift, feetX = rx - ox, feetY = ry - oy;
  window.__camDbg = { x: -ox * SCALE / DPR, y: -oy * SCALE / DPR, px: x * SCALE / DPR, py: y * SCALE / DPR }; // jitter probe (CSS px)
  ctx.fillStyle = 'rgba(20,20,30,.3)'; ctx.beginPath(); ctx.ellipse(feetX, feetY, 7, 2.5, 0, 0, 7); ctx.fill();
  const cut = G.state === 'cut' ? G.cut : null, st = cut ? (cut.flashed ? cut.stage : Math.max(1, cut.stage - 1)) : pl.stage;
  if (st > 0 || pl.charge) drawAura(feetX, feetY, Math.max(1, st), auraColor(), cut && !cut.flashed ? 0.6 + cut.t * 0.6 : pl.charge && !st ? 0.7 : 1);
  for (const t of G.trail) { ctx.globalAlpha = 0.35 * t.t / 0.2; ctx.drawImage(lookImg(img, lookTier()), Math.round(t.x) - Math.round(FORM_W / 2) - ox, Math.round(t.y) - FORM_H + 2 - oy); } ctx.globalAlpha = 1;
  if (G.spinT > 0) { const k = 1 - G.spinT / 0.4, tr = G.spinTier || 1, n = 10 + tr * 4, cols = tr === 1 ? ['#f6c08a'] : MOVE_COL[tr]; for (let arm = 0; arm < (tr >= 3 ? 2 : 1); arm++) for (let i = 0; i < n; i++) { const a = -G.t * 26 + i * 0.32 + arm * 3.14, r = 11 + tr * 2 + k * (8 + tr * 3); ctx.globalAlpha = (1 - i / n) * (1 - k * 0.6); R(feetX + Math.cos(a) * r, feetY - 6 + Math.sin(a) * r * 0.45, tr >= 2 ? 3 : 2, tr >= 3 ? 2 : 1, i < 4 ? '#fff8e8' : cols[(i >> 2) % cols.length]); } ctx.globalAlpha = 1; }
  const lt = lookTier(), limg = lookImg(img, lt); if (pl.inv > 0 && !pl.pounce && Math.floor(G.t * 20) % 2) ctx.globalAlpha = 0.4; ctx.drawImage(limg, x, y); ctx.globalAlpha = 1; if (lt >= 4 && Math.floor(G.t * 2) % 3 === 0) { const gp = limg.gemAt; if (gp) R(x + gp[0], y + gp[1] - 1, 1, 1, '#ffffff'); }
  if (G.tierFx) drawTierFx(feetX, feetY);
  if (G.pu.shield) { const n = G.pu.shield.hits || 0; for (let i = 0; i < n; i++) { const a = G.t * 3 + i / n * 6.283, bx = feetX + Math.cos(a) * 13, by = feetY - 12 + Math.sin(a) * 6; R(bx - 2, by, 5, 1, '#f6e7c8'); R(bx - 3, by - 1, 2, 3, '#f6e7c8'); R(bx + 2, by - 1, 2, 3, '#f6e7c8'); } }
  if (G.pu.bloom && Math.random() < 0.3) G.parts.push({ x: pl.x + (Math.random() - 0.5) * 14, y: pl.y - 4 - Math.random() * 14, vx: 0, vy: -16, life: 0.5, col: '#ff8fb8', s: 1 });
  if (st >= 2 || (cut && !cut.flashed && cut.t > 0.4)) drawBolts(feetX, feetY, st >= 3 ? 4 : 2, st >= 3 ? 1.4 : 1);
  if (pl.beamT > 0) { const hx = feetX + fx * 12, hy = feetY - 14 + fy * 8, r = 3 + Math.round(Math.sin(G.t * 40)); ctx.fillStyle = beamColor(); ctx.fillRect(hx - r, hy - r, r * 2, r * 2); ctx.fillStyle = '#fff'; ctx.fillRect(hx - 1, hy - 1, 2, 2); }
  if (pl.atk > 0) { // smooth crescent swipe trail (alternates direction per combo hit; the 3rd hit is a wide sweep)
    const dur = pl.combo === 2 ? 0.3 : 0.2, el = Math.min(1, 1 - pl.atk / dur), base = Math.atan2(fy, fx), sw = pl.combo === 1 ? -1 : 1, span = pl.combo === 2 ? 3.4 : 2.2, r = pl.combo === 2 ? 16 : 12;
    const cxh = feetX + fx * 3, cyh = feetY - 10 + fy * 2, head = base - sw * span / 2 + sw * span * Math.min(1, el * 1.6), tail = head - sw * Math.min(1.3, span * el);
    ctx.strokeStyle = st ? '#fff3a8' : '#ffffff'; for (let k = 0; k < 2; k++) { ctx.globalAlpha = (1 - el * 0.7) * (k ? 0.45 : 0.95); ctx.lineWidth = k ? 1 : 2; ctx.beginPath(); ctx.ellipse(cxh, cyh, r - k * 3, (r - k * 3) * 0.72, 0, Math.min(head, tail), Math.max(head, tail)); ctx.stroke(); } ctx.globalAlpha = 1; }
  const t = P().cosmetics.title && K.COSMETICS[P().cosmetics.title]; if (t) text(t.name, feetX, y - 2, '#ffe066', 6, 'center');
}
let _gt = null; function goldToad() { if (_gt) return _gt; _gt = A.toad.map((src) => { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const g = c.getContext('2d'); g.drawImage(src, 0, 0); const d = g.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) { const [r, gg, b] = [d.data[i], d.data[i + 1], d.data[i + 2]]; if (r > b + 30 && gg > b + 20) { const l = (r + gg) / 510; d.data[i] = Math.min(255, 255 * (0.6 + l * 0.6)); d.data[i + 1] = Math.min(255, 210 * (0.45 + l * 0.7)); d.data[i + 2] = 50 * l; } } g.putImageData(d, 0, 0); return c; }); return _gt; }
// Pond restoration: the dry basin fills with water, the 5 lilies settle on it, and Pondo hops in from the side.
function drawWish(ox, oy) {
  const w = G.wish, fill = w.phase === 'rise' ? Math.min(1, w.t / 1.6) : 1, fade = w.phase === 'leave' ? Math.max(0, 1 - w.t / 1.6) : 1;
  const bx = 20 * TILE - ox, by = 5.6 * TILE - oy;
  ctx.globalAlpha = 0.85 * fade; ctx.fillStyle = '#3b8bd4'; ctx.beginPath(); ctx.ellipse(bx, by, 64 * fill, 24 * fill, 0, 0, 6.283); ctx.fill();
  ctx.strokeStyle = '#9fd8ff'; for (let i = 0; i < 3; i++) { const ph = (G.t * 0.5 + i / 3) % 1; ctx.globalAlpha = 0.6 * (1 - ph) * fade * fill; ctx.beginPath(); ctx.ellipse(bx, by, 64 * fill * ph, 24 * fill * ph, 0, 0, 6.283); ctx.stroke(); }
  ctx.globalAlpha = fade; const N = C.LILY_COUNT; for (let i = 0; i < N; i++) { const a = i / N * 6.283 + G.t * 0.2, r = 46 * fill; ctx.drawImage(A.orbs[i], Math.round(bx - 7 + Math.cos(a) * r), Math.round(by - 9 + Math.sin(a) * r * 0.36)); }
  const hop = w.phase === 'rise' ? Math.max(0, (w.t - 1.4) / 1.0) : 1; if (hop <= 0) { ctx.globalAlpha = 1; return; }
  const img = (w.golden ? goldToad() : A.toad)[Math.floor(G.t * 0.7) % 4 === 0 ? 1 : 0], k = Math.min(1, hop), tx = bx + 150 * (1 - k) - 60, ty = by - 72 - Math.abs(Math.sin(k * Math.PI * 2)) * 18 * (1 - k);
  ctx.drawImage(img, Math.round(tx), Math.round(ty)); ctx.globalAlpha = 1;
}
let _rxT = -1, _rx = 0;
function hudRightInset() { // keep orbs/bones/timer clear of DOM overlays in the top-right (menu button, shared kibble-pay wallet / home widgets)
  if (VW <= VH) return 0;
  if (G.t - _rxT > 1 || _rxT < 0) { _rxT = G.t; const cr = cv.getBoundingClientRect(); let left = cr.right;
    for (const id of ['menuBtn', 'inu-wallet', 'inu-home']) { const el = document.getElementById(id); if (!el || !el.offsetParent && getComputedStyle(el).position !== 'fixed') continue; const r = el.getBoundingClientRect();
      if (r.width && r.top < cr.top + 44 && r.left > cr.left + cr.width / 2) left = Math.min(left, r.left); }
    _rx = Math.max(0, Math.ceil((cr.right - left + 4) * DPR / SCALE)); }
  return _rx;
}
function drawHUD() {
  G.hudFrames = (G.hudFrames || 0) + 1; // test hook: proves the HUD is not drawn while a quest screen is open
  const p = P(), d = D(), bx = 6, by = 6, rx = hudRightInset();
  panel(bx, by, 118, 34); text(`Lv ${p.level}`, bx + 6, by + 5, '#ffe066', 8); paw(bx + 106, by + 5, '#d8a050');
  const bar = (y, v, max, c1, c2, label) => { R(bx + 32, y, 80, 7, '#1a1420'); R(bx + 33, y + 1, Math.max(0, Math.round(78 * Math.min(1, v / max))), 5, c1); R(bx + 33, y + 1, Math.max(0, Math.round(78 * Math.min(1, v / max))), 1, c2); text(label, bx + 6, y - 1, '#fff', 7); };
  bar(by + 15, p.hp, d.maxHp, '#ff5f6d', '#ffb0b8', 'HP'); bar(by + 24, p.energy, d.maxEnergy, pl.ascend ? '#ffe066' : '#5cc8ff', '#ffffff', pl.stage ? 'A' + pl.stage : 'EN');
  R(bx + 33, by + 12, Math.round(78 * p.xp / C.xpToNext(p.level)), 1, '#9effa0');
  if (G.mode === 'hunt') { for (let i = 0; i < C.LILY_COUNT; i++) { ctx.globalAlpha = i < G.hunt.got.length ? 1 : 0.25; ctx.drawImage(A.orbs[i], VW - 80 - rx + i * 14, 8); } ctx.globalAlpha = 1; }
  else if (G.mode === 'story') { for (let i = 0; i < C.LILY_COUNT; i++) { ctx.globalAlpha = p.orbs.includes('orb' + (i + 1)) ? 1 : 0.22; ctx.drawImage(A.orbs[i], VW - 80 - rx + i * 14, 8); } ctx.globalAlpha = 1; text(`${p.bones} bones`, VW - 8 - rx, 24, '#fff4e0', 7, 'right'); ctx.drawImage(A.bone, Math.round(VW - 8 - rx - measure(`${p.bones} bones`) - 15), 23); }
  if (G.mode === 'story') { const dd = G.daily, c = DY.current(dd), pr = DY.progress(dd);
    text(dd.done ? `Daily ${c.name}: done!` : `Daily ${c.name} ${pr}/${c.goal}`, bx + 2, by + 37, dd.done ? '#9effa0' : '#f6e7c8', 7);
    let px = bx; for (const id of Object.keys(G.pu)) { const u = G.pu[id]; R(px, by + 47, 16, 20, '#1a1420'); ctx.drawImage(puIcon(id), px + 2, by + 48); R(px + 1, by + 62, 14, 3, '#2b2440'); R(px + 1, by + 62, Math.max(1, Math.ceil(14 * u.t / u.max)), 3, PW.POWERUPS[id].col);
      if (u.hits) text('' + u.hits, px + 14, by + 46, '#fff', 7, 'right'); px += 18; }
    const eq = PW.ensure(p).eq; if (eq) { const x0 = bx + 121, cd = G.cds[eq] || 0; panel(x0, by, 22, 22); ctx.drawImage(abIcon(eq), x0 + 5, by + 6);
      if (cd > 0) { ctx.globalAlpha = 0.65; R(x0 + 3, by + 3, 16, Math.ceil(16 * Math.min(1, cd / PW.abilityStats(P(), eq).cd)), '#000000'); ctx.globalAlpha = 1; text('' + Math.ceil(cd), x0 + 11, by + 8, '#fff', 7, 'center'); }
      else if (padOn()) glyph('x', x0 + 11, by + 14); else if (!document.body.classList.contains('touch')) text('E', x0 + 19, by + 15, '#ffe066', 7, 'right'); } }
  if (G.mode === 'story' && !G.banner) { const ty = by + 47 + (Object.keys(G.pu).length ? 22 : 0); Q.trackerLines(p).forEach((l, i) => { let t = l; while (t.length > 4 && measure(t) > VW - bx - 8) t = t.slice(0, -2) + '…'; text(t, bx + 2, ty + i * 10, i ? '#8ad8ff' : '#ffe066', 7); }); }
  if (G.run) text(`${G.mode === 'rush' ? 'BOSS RUSH' : G.mode === 'tourney' ? 'TOURNEY' : 'HUNT'}  ${fmtTime(performance.now() - G.run.t0)}  deaths ${G.run.deaths}`, VW - 8 - rx, G.mode === 'hunt' ? 24 : 8, '#ffe066', 8, 'right');
  const b = G.boss; if (b && b.st !== 'intro' && b.st !== 'down') { const w = Math.min(220, VW - 40), x = (VW - w) / 2, y = VH - 18; R(x - 1, y - 1, w + 2, 9, '#1a1420'); R(x, y, Math.round(w * b.hp / b.max), 7, '#d8a050'); R(x, y, Math.round(w * b.hp / b.max), 2, '#f6e0b0'); text(b.kind === 'snap' ? 'GRUMBLESNAP' : 'CATE', x, y - 10, '#f6e0b0', 8); }
}
function drawDialog() {
  const d = G.dialog, [name, line] = d.lines[d.i], w = Math.min(VW - 12, 360), h = 56, x = Math.floor((VW - w) / 2), y = VH - h - 6;
  panel(x, y, w, h); if (name) { panel(x + 6, y - 12, Math.min(140, name.length * 6 + 14), 15); text(name, x + 13, y - 8, '#ffe066', 8); }
  wrap(line.slice(0, Math.floor(d.ch)), w - 20, 8).slice(0, 4).forEach((l, i) => text(l, x + 10, y + 9 + i * 11, '#fff8e8', 8));
  if (d.ch >= line.length && Math.floor(G.t * 3) % 2) R(x + w - 12, y + h - 10, 5, 3, '#ffe066');
  if (padOn()) richText('{a} next', x + w - 18, y + h - 11, '#cfc6e6', 'right');
}
// height (game px) of the gold Vault link band at the top of the screen, 0 when it is hidden
function vaultBand() { const a = document.getElementById('vaultLink'); if (!a || getComputedStyle(a).display === 'none') return 0; const r = a.getBoundingClientRect(), c = cv.getBoundingClientRect(); return Math.ceil((r.bottom - c.top) * DPR / SCALE) + 2; }
function menuScrollBy(dy) { const m = G.menu; if (!m || !m.maxScroll) return false; m.scroll = Math.max(0, Math.min(m.maxScroll, (m.scroll || 0) + dy)); return true; }
G.menuScrollBy = menuScrollBy;
function drawMenu() {
  const m = G.menu, items = m._items || (typeof m.items === 'function' ? m.items() : m.items); const bw = menuW(m), info = m.info ? m.info().filter(Boolean).flatMap((l) => wrap(l, bw - 20)) : [];
  if (m.map) return drawQuestMap(m);
  if (m.titleScreen) { const w = 130, x = Math.floor((VW - w) / 2), y = Math.min(VH - 60, G.titleMenuY || Math.floor(VH * 0.62)); items.forEach((it, i) => { const sel = i === m.sel; text((sel ? '> ' : '  ') + it.label, x + 10, y + i * 13, sel ? '#ffe066' : '#fff', 9); }); if (padOn()) richText('{a} select  {st} start', VW / 2, y + items.length * 13 + 1, '#e8e0ff', 'center'); return; }
  const nh = m.nudge ? 6 + 10 * (G.nudgeLines || 3) : 0; // room for the DOM nudge copy (#shopNudge), between the info lines and the buttons
  const w = bw, lineH = 12, x = menuX(m, w);
  const subLines = items[m.sel]?.sub ? wrap(items[m.sel].sub, w - 20, 7).slice(0, 2) : [];
  const subH = subLines.length ? 7 + subLines.length * 9 : 6; // the wrapped sub (e.g. the shop's "incl. 2%" line) must fit inside the box
  const contentH = 22 + info.length * 10 + nh + items.length * lineH + subH;
  // Shop screens: keep clear of the gold Vault link at the top and the bottom edge; scroll the contents if they still do not fit.
  const shop = m.title === 'Cosmetic Shop', topMin = shop ? 4 + vaultBand() : m.hideHud ? 4 + widgetBand() : 4, botMax = VH - (shop ? 4 : 0);
  const h = Math.min(contentH, botMax - topMin), y = Math.max(topMin, Math.min(Math.floor((VH - h) / 2), botMax - h));
  const maxScroll = Math.max(0, contentH - h); m.maxScroll = maxScroll;
  if (maxScroll) { // keep the selected row (and its sub) in view when the selection moves
    if (m.scrollSel !== m.sel) { m.scrollSel = m.sel; const iy0 = 22 + info.length * 10 + nh, top = iy0 + m.sel * lineH - 2, bot = iy0 + items.length * lineH + subH;
      let sc = m.scroll || 0; if (top < sc) sc = top; if (bot > sc + h && m.sel === items.length - 1) sc = bot - h; else if (top + lineH + 2 > sc + h) sc = top + lineH + 2 - h; m.scroll = sc; }
    m.scroll = Math.max(0, Math.min(maxScroll, m.scroll || 0));
  } else m.scroll = 0;
  const scroll = m.scroll || 0; G.menuBox = { x, y, w, h, scroll, maxScroll, contentH, title: m.title };
  G.menuBox.subLines = subLines.length; G.menuBox.subBottom = y - scroll + 22 + info.length * 10 + nh + items.length * lineH + 3 + subLines.length * 9; // game px: bottom of the last sub line
  ctx.fillStyle = 'rgba(10,8,20,.55)'; ctx.fillRect(0, 0, VW, VH); panel(x, y, w, h);
  if (maxScroll) { ctx.save(); ctx.beginPath(); ctx.rect(x + 2, y + 2, w - 4, h - 4); ctx.clip(); }
  ctx.save(); ctx.translate(0, -scroll);
  text(m.title, x + 10, y + 7, '#ffe066', 9);
  if (G.shiba && /Pond Network|clear!|complete!/.test(m.title)) { G.shibaC ||= G.shiba.canvas(1); const c = G.shibaC; ctx.drawImage(c, x + w - c.width - 6, y + 4); text(G.shiba.profile.name, x + w - 6 - c.width / 2, y + 8 + c.height, '#ffe066', 6, 'center'); } // your Inu Verse Shiba (shared profile)
  info.forEach((l, i) => text(l, x + 10, y + 20 + i * 10, /^(DEMO|KIBBLE launching|LIVE)/.test(l) ? '#ff9ac8' : (m.infoCol && m.infoCol(l)) || '#cfc6e6', 7));
  const dom = G._dom = { rows: [], nudge: nh ? { gx: x + 10, gy: y + 20 + info.length * 10 + 2, gw: w - 20, gh: nh - 4 } : null };
  if (nh) { R(x + 8, y + 20 + info.length * 10, w - 16, nh - 2, '#2b2440'); R(x + 8, y + 20 + info.length * 10, 2, nh - 2, '#f6c94c'); }
  const iy = y + 22 + info.length * 10 + nh; items.forEach((it, i) => { const sel = i === m.sel; if (sel) R(x + 5, iy + i * lineH - 2, w - 10, lineH, '#4a4068');
    if (it.dom) { text(sel ? '>' : ' ', x + 10, iy + i * lineH, '#ffe066', 8); dom.rows.push({ id: it.dom, gx: x + 10 + measure('  '), gy: iy + i * lineH - 2, gh: lineH, sel }); return; } // label drawn by the DOM element
    text((sel ? '> ' : '  ') + it.label, x + 10, iy + i * lineH, it.disabled ? '#8a84a0' : sel ? '#ffe066' : '#fff8e8', 8); });
  subLines.forEach((l, i) => text(l, x + 10, iy + items.length * lineH + 3 + i * 9, '#9effa0', 7));
  ctx.restore(); if (maxScroll) { ctx.restore(); // scroll indicators
    if (scroll > 0) text('^', x + w - 8, y + 3, '#ffe066', 7, 'center'); if (scroll < maxScroll) text('v', x + w - 8, y + h - 9, '#ffe066', 7, 'center'); }
  if (padOn()) richText(`{a} select${items.some((q) => q.lr) ? '  stick/D-pad <> adjust' : ''}${m.noBack ? '' : '  {b} back'}${G.state === 'play' && !m.noBack ? '  {st} close' : ''}`, x + w / 2, Math.min(VH - 9, y + h + 3), '#e8e0ff', 'center');
}
const stars = Array.from({ length: 70 }, (_, i) => [(i * 97) % 997 / 997, (i * 61) % 613 / 613, i % 3]);
function drawTitleCards() { const d = G.daily, c = DY.current(d), cos = K.COSMETICS[c.reward], w = Math.min(150, VW - 8), x = 4, y = 4, h = 70, f = G.feed;
  const kind = cos?.kind === 'title' ? 'title' : cos?.kind === 'outfit' ? 'outfit' : 'look', pr = DY.progress(d);
  panel(x, y, w, h); paw(x + 6, y + 6, '#d8a050'); text('Daily: ' + c.name, x + 14, y + 5, '#ffe066', 7); text(c.desc, x + 6, y + 15, '#fff8e8', 7);
  R(x + 6, y + 25, w - 44, 5, '#1a1420'); R(x + 7, y + 26, Math.round((w - 46) * pr / c.goal), 3, d.done ? '#9effa0' : '#ffb13d'); text(d.done ? 'done' : `${pr}/${c.goal}`, x + w - 6, y + 24, d.done ? '#9effa0' : '#fff8e8', 7, 'right');
  text(`+${c.bones} bones + new ${kind}`, x + 6, y + 34, '#9effa0', 7); R(x + 4, y + 44, w - 8, 1, '#4a4068');
  const rows = RN.lines(G.localRuns), i = rows.length ? Math.floor(G.t / 3) % rows.length : 0; G.titleRuns = rows; // this device only: no network, wallets or prizes
  text('Recent runs (local)', x + 6, y + 47, '#cfc6e6', 7); if (rows.length) text(`${i + 1}/${rows.length}`, x + w - 6, y + 47, '#8a84a0', 7, 'right');
  text(rows.length ? rows[i] : 'No runs yet. Beat a boss or try Boss Rush!', x + 6, y + 57, rows.length ? '#fff8e8' : '#e8c8e8', 7); }
function drawTitle() {
  const g = ctx.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, '#1c1440'); g.addColorStop(0.6, '#6a2c70'); g.addColorStop(1, '#f08a5d'); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  for (const [sx, sy, s] of stars) if ((G.t * 2 + sx * 10) % 3 > 0.4) R(sx * VW, sy * VH * 0.6, s ? 1 : 2, s ? 1 : 2, '#fff8e8');
  ctx.fillStyle = '#3a1f4a'; ctx.beginPath(); ctx.moveTo(0, VH); for (let x = 0; x <= VW; x += 8) ctx.lineTo(x, VH * 0.72 - Math.abs(Math.sin(x / 47)) * 40 - (x > VW * 0.4 && x < VW * 0.6 ? 30 - Math.abs(x - VW / 2) / 3 : 0)); ctx.lineTo(VW, VH); ctx.fill();
  for (let i = 0; i < 10; i++) { const fx = (i * 0.1 + 0.05 + Math.sin(G.t * 0.3 + i * 1.7) * 0.04) * VW, fy = VH * (0.66 + Math.sin(G.t * 0.6 + i * 2.3) * 0.1), on = 0.5 + 0.5 * Math.sin(G.t * 3 + i * 1.3); ctx.globalAlpha = 0.3 * on; R(fx - 1, fy - 1, 3, 3, '#e8ff9a'); ctx.globalAlpha = 0.5 + 0.5 * on; R(fx, fy, 1, 1, '#fffbd0'); } ctx.globalAlpha = 1;
  const toad = A.toad[Math.floor(G.t) % 5 === 0 ? 1 : 0]; ctx.globalAlpha = 0.9; ctx.drawImage(toad, Math.round(VW / 2 - 60), Math.round(VH * 0.06 - 14 + Math.sin(G.t * 1.5) * 3)); ctx.globalAlpha = 1;
  const ty = Math.round(VH * 0.06 + 70); const sz = Math.min(34, Math.floor(VW / 8));
  const ls = Math.max(2, Math.min(5, Math.floor(VW / 60))); drawText(ctx, GAME_TITLE.toUpperCase(), VW / 2, ty, '#ffe066', ls, 'center', '#1a1420', true);
  drawText(ctx, GAME_SUBTITLE.toUpperCase(), VW / 2, ty + 9 * ls + 2, '#e0a060', Math.max(1, ls - 2), 'center', '#1a1420', true); void sz; { const tgY = ty + 9 * ls + 9 * Math.max(1, ls - 2) + 6; text('AN INU PACK ADVENTURE  -  $KIBBLE COSMETICS', VW / 2, tgY, '#f6c94c', 7, 'center'); paw(VW / 2 - measure('AN INU PACK ADVENTURE  -  $KIBBLE COSMETICS') / 2 - 10, tgY, '#f6c94c'); paw(VW / 2 + measure('AN INU PACK ADVENTURE  -  $KIBBLE COSMETICS') / 2 + 4, tgY, '#f6c94c'); G.titleMenuY = tgY + 14; }
  for (let i = 0; i < 9; i++) { const px2 = Math.round(VW * 0.24 + i * VW * 0.055), py2 = Math.round(VH * 0.8 + (i % 2 ? 3 : -3)); if ((G.t * 3 - i) % 12 > 0) paw(px2, py2, 'rgba(26,20,32,.45)'); } // pawprint trail
  const hero = heroFrame('golden', Math.floor(G.t / 2.5) % 4, 'right', Math.floor(G.t * 8) % 4, 'walk', HERO_EQ.hoodie); { const st = Math.floor(G.t / 2.5) % 4; if (st) drawAura(Math.round(VW * 0.18) + 16, Math.round(VH * 0.8), st, STAGES[st].aura); ctx.drawImage(hero, Math.round(VW * 0.18), Math.round(VH * 0.8) - FORM_H + 2); if (st >= 2) drawBolts(Math.round(VW * 0.18) + 16, Math.round(VH * 0.8), 2); }
  const cate = A.cate[Math.floor(G.t * 4) % 2]; ctx.drawImage(cate, Math.round(VW * 0.82) - 32, Math.round(VH * 0.8) - 56);
  if (Math.floor(G.t * 2) % 2) text(document.body.classList.contains('touch') ? 'Tap to start' : 'Press J / tap to start', VW / 2, VH - 14, '#fff8e8', 7, 'center');
  text('Original game. Pond Network features are simulated in demo mode.', VW / 2, VH - 24, '#e8c8e8', 6, 'center', null);
  if (G.menu?.title !== 'Cosmetic Shop') drawTitleCards(); // shop open: hide the daily / recent-runs panel (it overlapped the shop box on phones)
}
function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false; ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  if (G.state === 'title') drawTitle(); else if (G.state === 'mini') drawMini(); else { drawWorld(); if (G.menu?.title !== 'Cosmetic Shop' && !G.menu?.hideHud) drawHUD(); }
  if (G.banner) { const a = Math.min(1, G.banner.t * 2); ctx.globalAlpha = a; const w = Math.min(VW - 20, G.banner.text.length * 7 + 30); panel((VW - w) / 2, VH * 0.2, w, 20); text(G.banner.text, VW / 2, VH * 0.2 + 6, '#ffe066', 9, 'center'); ctx.globalAlpha = 1; }
  if (G.dialog) drawDialog();
  if (G.menu) drawMenu(); else G._dom = null;
  syncMenuDom();
  { const tip = guideEls().tip; if (tip) { const on = !!G.guide; tip.classList.toggle('on', on); tip.hidden = !on; } syncGuideBadge(); syncCoach(); document.body.classList.toggle('questOn', questOn() && G.state === 'play' && !G.menu && !G.dialog && !G.guide && !G.fadeTo && !G.boss); }
  if (G.toast) { const ls = wrap(G.toast.msg, VW - 40).slice(0, 4), w = Math.min(VW - 20, Math.max(...ls.map((l) => richW(l))) + 20), h = 8 + ls.length * 10, y = VH - h - 10; // long wallet errors wrap instead of running off-screen
    panel((VW - w) / 2, y, w, h); ls.forEach((l, i) => richText(l, VW / 2, y + 4 + i * 10, '#fff8e8', 'center')); }
  else if (padOn() && G.state === 'play' && !G.menu && !G.dialog) richText(powersOn() && G.p && PW.ensure(G.p).eq ? '{a} attack {b} dodge {y} howl {x} power {rb} swap {st} menu' : '{a} attack {b} dodge {y} howl {lb} rest {st} menu', 4, VH - 20, '#e8e0ff');
  if (G.fade > 0) { ctx.fillStyle = `rgba(10,8,20,${G.fade})`; ctx.fillRect(0, 0, VW, VH); }
}
const MENU_DOM = ['shopLink', 'nudgeShop', 'nudgeNo', 'shopNudge'];
function syncMenuDom() { // place the DOM link rows / nudge copy exactly over their canvas menu rows; hide them when no menu wants them
  const d = G._dom, on = new Set(), cr = d ? cv.getBoundingClientRect() : null, k = SCALE / DPR, px = (v) => Math.round(v * 10) / 10 + 'px';
  if (d) { for (const r of d.rows) { const el = $id(r.id); if (!el) continue; on.add(r.id); const st = el.style;
      st.left = px(cr.left + r.gx * k); st.top = px(cr.top + r.gy * k); st.height = st.lineHeight = px(r.gh * k); st.fontSize = px(8 * k); el.classList.toggle('sel', r.sel); }
    const n = d.nudge, box = $id('shopNudge'); if (n && box) { on.add('shopNudge'); const st = box.style; st.left = px(cr.left + n.gx * k); st.top = px(cr.top + n.gy * k); st.width = px(n.gw * k); st.fontSize = px(7 * k); st.lineHeight = px(10 * k);
      const lines = Math.max(2, Math.min(6, Math.ceil(box.scrollHeight / (10 * k) - 0.05))); if (box.classList.contains('on') && lines !== G.nudgeLines) G.nudgeLines = lines; } }
  for (const id of MENU_DOM) $id(id)?.classList.toggle('on', on.has(id));
}
G.SH = SH; G.finishRun = finishRun; G.endRun = endRun;
// ---------------- loop ----------------
let last = performance.now();
function frame(now) { if (document.hidden) { last = now; return requestAnimationFrame(frame); } const raw = (now - last) / 1000, dt = Math.max(0, Math.min(0.05, raw)); last = now; G.perf.sample(raw); G.fps = G.perf.fps; try { update(dt); render(); } catch (e) { console.error(e); window.__pbErr = String(e.stack || e); } for (const k in pressed) pressed[k] = false; requestAnimationFrame(frame); }
resize(); toTitle(); requestAnimationFrame(frame);
cv.addEventListener('pointerdown', (e) => { Audio8.unlock(); if (G.state === 'title' && G.menu?.titleScreen) {
  const r = cv.getBoundingClientRect(), gy = (e.clientY - r.top) * DPR / SCALE, y0 = Math.min(VH - 60, G.titleMenuY || Math.floor(VH * 0.62)), m = G.menu, n = (m._items || (typeof m.items === 'function' ? m.items() : m.items)).length, i = Math.floor((gy - y0 + 3) / 13);
  if (i >= 0 && i < n) m.sel = i; press('atk'); setTimeout(() => release('atk'), 50); } });
document.addEventListener('visibilitychange', () => { last = performance.now(); });
// scroll a too-tall menu (Cosmetic Shop on small screens): drag with touch / mouse, mouse wheel. Selection keys / pad still move the selection, which scrolls it into view.
{ let drag = null;
  const gy = (e) => { const r = cv.getBoundingClientRect(); return (e.clientY - r.top) * DPR / SCALE; };
  cv.addEventListener('pointerdown', (e) => { if (G.menu?.maxScroll) drag = { id: e.pointerId, y: gy(e) }; });
  cv.addEventListener('pointermove', (e) => { if (!drag || e.pointerId !== drag.id) return; const y = gy(e); if (G.menu?.maxScroll) { menuScrollBy(drag.y - y); drag.y = y; } else drag = null; });
  for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, (e) => { if (drag && e.pointerId === drag.id) drag = null; });
  cv.addEventListener('wheel', (e) => { if (G.menu?.maxScroll) { e.preventDefault(); menuScrollBy(e.deltaY / 4); } }, { passive: false });
}
const powBtn = document.getElementById('powBtn');
setInterval(() => { if (powBtn) { const eq = G.mode === 'story' && G.p ? G.p.powers?.eq : ''; powBtn.style.setProperty('--cd', eq && G.cds[eq] ? Math.min(1, G.cds[eq] / PW.abilityStats(G.p, eq).cd).toFixed(3) : '0'); } document.body.classList.toggle('title', G.state === 'title'); document.body.classList.toggle('vault', !!G.menu && VAULT_MENUS.includes(G.menu.title)); }, 150);
G.inputState = () => ({ sx: stick.x, sy: stick.y, held: { ...held }, kbHeld: { ...kbHeld } }); G.TU = TU; G.TC = TC; G.startTutorial = startTutorial; G.endTutorial = endTutorial; G.resetTouch = () => resetTouch(); G.GD = GD; G.showGuideTip = showGuideTip; G.dismissGuide = dismissGuide; G.queueGuide = queueGuide; G.syncGuideBadge = syncGuideBadge; G.maybeGuideUpgrades = maybeGuideUpgrades; G.onUpgradeAvailable = onUpgradeAvailable;
G.Q = Q; G.questLog = questLog; G.questMap = questMap; G.questTick = questTick; G.questNote = questNote; G.questOn = questOn; G.PAD = PAD; G.GP = GP; G.die = die; G.spawnEnemyAt = spawnEnemy; G.newGame = newGame; G.toTitle = toTitle; G.pauseMenu = pauseMenu; G.dailyMenu = dailyMenu; G.powersMenu = powersMenu; G.movesMenu = movesMenu; G.puUpMenu = puUpMenu; G.lookImg = lookImg; G.D = D;
G.enterArea = enterArea; G.stepCut = updateCut; G.startTourney = startTourney; G.tourneyResult = tourneyResult; G.startTransform = startTransform; G.STAGES = STAGES; G.heroFrame = heroFrame; G.startBoss = startBoss; G.saveGame = saveGame; G.giveOrb = giveOrb; G.LILY_COUNT = C.LILY_COUNT; G.GAME_TITLE = GAME_TITLE;
G.settingsMenu = settingsMenu; G.hurtPlayer = hurtPlayer; G.hitEnemy = hitEnemy; G.logRun = logRun; G.Audio8 = Audio8;
// 🏠 Back to Inu Verse hooks (kibble-pay mountHome): confirm mid-match, save first.
globalThis.__inuHome = { busy: () => G.state !== 'title' ? 'Go back to Inu Verse? Your story is saved first.' : false, save: () => { try { saveGame(true); } catch {} } };
