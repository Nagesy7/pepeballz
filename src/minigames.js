// Pond mini-games (story mode only, unlocked after Chapter 1): Pondside Fishing + Pond-ball. Pure module (no DOM) so node tests can import it.
// Both are skill games: the fish you hook is set by how well you time the hook, the catch is set by how well you hold the tension bar, and
// Pond-ball is a keepy-uppy with a timer. Nothing is random (no loot rolls, odds, entry fees, shared boards or prizes): rewards are small one-time Bones.
export const unlocked = (p) => !!(p?.flags?.cateDown && p?.flags?.pondRestored);
export const NAMES = { fishNpc: 'Angler Nori', ballNpc: 'Coach Pebble', fishing: 'Pondside Fishing', pondball: 'Pond-ball', journal: 'Fish journal' };
const POP = 'Good hook', GREAT = 'Great hook', PERFECT = 'Perfect hook';
export const TIERS = [null, { n: 1, need: POP, bones: 5 }, { n: 2, need: GREAT, bones: 10 }, { n: 3, need: PERFECT, bones: 20 }];
export const SPOTS = [
  { id: 'shallows', name: 'Shallows', desc: 'Calm water by the south bank.', icon: '#e8d8a0', ph: 0.4 },
  { id: 'pads', name: 'Lily Pads', desc: 'Fish dart under the floating pads.', icon: '#7fd46c', ph: 1.7 },
  { id: 'deep', name: 'Deep Water', desc: 'The dark middle. Strong pulls.', icon: '#3a4a8a', ph: 2.9 },
];
// Each fish is tied to a spot and a hook tier (skill threshold). hw = half height of the green zone, amp/w1/w2 = how far / fast the fish pulls, need = seconds in the zone to land it.
export const FISH = [
  { id: 'pebble_minnow', name: 'Pebble Minnow', spot: 'shallows', tier: 1, col: '#c8c8d0', hw: 0.20, amp: 0.22, w1: 0.9, w2: 1.4, need: 3.0, note: 'Small and shy. Loves the sandy bottom.' },
  { id: 'reed_darter', name: 'Reed Darter', spot: 'shallows', tier: 2, col: '#9ec86a', hw: 0.17, amp: 0.27, w1: 1.1, w2: 1.8, need: 3.4, note: 'Zips between the reeds.' },
  { id: 'sunbeam_perch', name: 'Sunbeam Perch', spot: 'shallows', tier: 3, col: '#ffd24a', hw: 0.145, amp: 0.31, w1: 1.3, w2: 2.1, need: 3.8, note: 'Glows gold when the sun is on the water.' },
  { id: 'padfin_guppy', name: 'Padfin Guppy', spot: 'pads', tier: 1, col: '#7fd46c', hw: 0.185, amp: 0.25, w1: 1.0, w2: 1.6, need: 3.2, note: 'Hides under the lily pads.' },
  { id: 'dewdrop_carp', name: 'Dewdrop Carp', spot: 'pads', tier: 2, col: '#f08a5d', hw: 0.155, amp: 0.29, w1: 1.2, w2: 2.0, need: 3.6, note: 'Round, calm and a little proud.' },
  { id: 'mossback_tench', name: 'Mossback Tench', spot: 'pads', tier: 3, col: '#5a8a4a', hw: 0.13, amp: 0.32, w1: 1.4, w2: 2.3, need: 4.0, note: 'Moss grows on its back. It never hurries.' },
  { id: 'gloomfin_chub', name: 'Gloomfin Chub', spot: 'deep', tier: 1, col: '#7a86c0', hw: 0.17, amp: 0.27, w1: 1.1, w2: 1.8, need: 3.4, note: 'Dark fins, friendly face.' },
  { id: 'moonlit_pike', name: 'Moonlit Pike', spot: 'deep', tier: 2, col: '#cfd8ff', hw: 0.14, amp: 0.31, w1: 1.3, w2: 2.2, need: 3.8, note: 'Silver in the lamplight.' },
  { id: 'old_whiskerfish', name: 'Old Whiskerfish', spot: 'deep', tier: 3, col: '#a07a50', hw: 0.12, amp: 0.34, w1: 1.5, w2: 2.5, need: 4.2, note: 'The old whiskered grandparent of the pond.' },
];
export const FISH_TOTAL = FISH.length;
export const fishDef = (id) => FISH.find((f) => f.id === id) || null;
export const fishAt = (spot, tier) => FISH.find((f) => f.spot === spot && f.tier === tier) || null;
export const spotFish = (spot) => FISH.filter((f) => f.spot === spot);

// ---- save shape (old saves have none: normMini adds it and keeps what is valid) ----
export const PB_MARKS = [{ id: 'bronze', name: 'Bronze Lily', score: 15, bones: 10 }, { id: 'silver', name: 'Silver Lily', score: 45, bones: 20 }, { id: 'gold', name: 'Gold Lily', score: 100, bones: 30 }];
export function normMini(m) {
  const o = m && typeof m === 'object' && !Array.isArray(m) ? m : {}, out = { v: 1, fish: {}, tried: {}, pb: { best: 0, got: {} } };
  if (o.fish && typeof o.fish === 'object') for (const f of FISH) { const n = Math.floor(Number(o.fish[f.id])); if (n >= 1) out.fish[f.id] = Math.min(9999, n); }
  if (o.tried && typeof o.tried === 'object') { if (o.tried.fishing === true) out.tried.fishing = true; if (o.tried.pondball === true) out.tried.pondball = true; }
  const b = Math.floor(Number(o.pb?.best)); out.pb.best = b > 0 ? Math.min(9999, b) : 0;
  if (o.pb?.got && typeof o.pb.got === 'object') for (const k of PB_MARKS) if (o.pb.got[k.id] === true) out.pb.got[k.id] = true;
  return out;
}
export const ensure = (p) => (p.mini = normMini(p.mini));
export const caughtCount = (p) => Object.keys(ensure(p).fish).length;
export const spotCaught = (p, spot) => spotFish(spot).filter((f) => ensure(p).fish[f.id]).length;
export const best = (p) => ensure(p).pb.best;
export function recordCatch(p, id) { const f = fishDef(id); if (!f) return { ok: false }; const m = ensure(p), first = !m.fish[id]; m.fish[id] = Math.min(9999, (m.fish[id] || 0) + 1); m.tried.fishing = true;
  const bones = first ? TIERS[f.tier].bones : 0; p.bones = (p.bones || 0) + bones; return { ok: true, first, bones, fish: f, count: caughtCount(p) }; }
export function pbFinish(p, score) { const m = ensure(p); m.tried.pondball = true; const prev = m.pb.best, newBest = score > prev; if (newBest) m.pb.best = Math.min(9999, score);
  const got = []; for (const k of PB_MARKS) if (score >= k.score && !m.pb.got[k.id]) { m.pb.got[k.id] = true; p.bones = (p.bones || 0) + k.bones; got.push({ ...k }); }
  return { score, best: m.pb.best, newBest, got, bones: got.reduce((s, k) => s + k.bones, 0) }; }

// ---- fishing: step 1, the hook (timing). A marker sweeps a bar; press A near the middle. ----
export const HOOK_SPEED = 0.85, HOOK_SPEED_ASSIST = 0.62; // sweeps per second
export const hookPos = (t, assist) => { const u = (t * (assist ? HOOK_SPEED_ASSIST : HOOK_SPEED)) % 2; return u < 1 ? u : 2 - u; };
export const HOOK_WIN = { 3: 0.055, 2: 0.15, 1: 0.3 }; // distance from the middle (0.5) that earns each tier
export const hookTier = (pos, assist) => { const e = Math.abs(pos - 0.5), k = assist ? 1.45 : 1; return e <= HOOK_WIN[3] * k ? 3 : e <= HOOK_WIN[2] * k ? 2 : e <= HOOK_WIN[1] * k ? 1 : 0; };
export const HOOK_TIME = 6; // seconds before the fish loses interest (free retry)
// ---- fishing: step 2, the reel (tension). Hold A to lift the marker, release to let it sink. Keep it inside the green zone. ----
export function fightStart(fish, assist) { const i = FISH.indexOf(fish), a = assist ? 1 : 0; return { t: 0, m: 0.5, mv: 0, prog: 0.3, hw: fish.hw * (a ? 1.4 : 1), amp: fish.amp * (a ? 0.75 : 1), w1: fish.w1 * (a ? 0.8 : 1), w2: fish.w2 * (a ? 0.8 : 1), ph: 0.7 + i * 1.3, need: fish.need * (a ? 0.85 : 1), drain: a ? 0.07 : 0.11, done: 0, c: 0.5, inZone: false }; }
export const zoneCentre = (s) => Math.max(s.hw, Math.min(1 - s.hw, 0.5 + s.amp * (0.65 * Math.sin(s.w1 * s.t + s.ph) + 0.35 * Math.sin(s.w2 * s.t + s.ph * 2.3))));
export const FIGHT_MAX = 40;
export function fightStep(s, holding, dt) { // done: 0 running, 1 landed, -1 the line snapped / time up
  if (s.done) return s; s.t += dt; s.mv += (holding ? 2.9 : -2.1) * dt; s.mv = Math.max(-1.1, Math.min(1.1, s.mv)); s.m += s.mv * dt;
  if (s.m < 0) { s.m = 0; s.mv = Math.max(0, -s.mv * 0.25); } if (s.m > 1) { s.m = 1; s.mv = Math.min(0, -s.mv * 0.25); }
  s.c = zoneCentre(s); s.inZone = Math.abs(s.m - s.c) <= s.hw; s.prog += (s.inZone ? 1 / s.need : -s.drain) * dt;
  if (s.prog >= 1) { s.prog = 1; s.done = 1; } else if (s.prog <= 0 || s.t > FIGHT_MAX) { s.prog = Math.max(0, s.prog); s.done = -1; } return s; }

// ---- Pond-ball: keepy-uppy on a lily pad. 45 seconds, 3 misses, aim with the stick, A just before the ball lands = POP. ----
export const PBW = 200, PBH = 120, PB_TIME = 45, PB_PADY = 108, PB_R = 4;
const TARGETS = [[40, 66], [100, 58], [160, 66], [70, 62], [130, 60], [100, 70], [30, 60], [170, 60]];
export function pbNew(assist) { const a = !!assist; return { assist: a, t: 0, left: PB_TIME, x: 100, y: 40, vx: 14, vy: 0, pad: 100, padW: a ? 42 : 30, g: a ? 132 : 150, score: 0, combo: 0, misses: 0, bounces: 0, pops: 0, hits: 0, serve: 0, popT: 0, popCool: 0, over: false, ev: [], tIdx: 3,
  targets: [0, 1, 2].map((i) => ({ x: TARGETS[i][0], y: TARGETS[i][1], on: true, back: 0 })) }; }
export function pbStep(s, dt, move, press) {
  if (s.over) return s; s.ev.length = 0; s.t += dt; s.left = Math.max(0, PB_TIME - s.t); s.popCool = Math.max(0, s.popCool - dt); s.popT = Math.max(0, s.popT - dt);
  if (press && s.popCool <= 0) { s.popT = 0.16; s.popCool = 0.5; s.ev.push('swing'); }
  s.pad = Math.max(s.padW / 2, Math.min(PBW - s.padW / 2, s.pad + move * 125 * dt));
  for (const g of s.targets) if (!g.on && (g.back -= dt) <= 0) { const q = TARGETS[s.tIdx++ % TARGETS.length]; g.x = q[0]; g.y = q[1]; g.on = true; }
  if (s.serve > 0) { s.serve -= dt; if (s.serve <= 0) { s.x = s.pad; s.y = 36; s.vx = 0; s.vy = 0; } else return s; }
  s.vy += s.g * dt; s.x += s.vx * dt; s.y += s.vy * dt;
  if (s.x < PB_R) { s.x = PB_R; s.vx = Math.abs(s.vx); } if (s.x > PBW - PB_R) { s.x = PBW - PB_R; s.vx = -Math.abs(s.vx); } if (s.y < PB_R) { s.y = PB_R; s.vy = Math.abs(s.vy); }
  if (s.vy > 0 && s.y + PB_R >= PB_PADY && s.y + PB_R <= PB_PADY + 9 && Math.abs(s.x - s.pad) <= s.padW / 2 + PB_R) {
    const pop = s.popT > 0, base = 92 + Math.min(26, s.combo * 1.3); s.vy = -base * (pop ? 1.38 : 1); s.y = PB_PADY - PB_R; s.vx = Math.max(-95, Math.min(95, (s.x - s.pad) / (s.padW / 2) * 62 + s.vx * 0.5 + (s.bounces % 3 - 1) * 26)); // a steady, fixed sway: the ball drifts, so the pad has to keep moving
    s.bounces++; s.combo++; s.score += 1 + Math.min(2, Math.floor(s.combo / 10)); s.ev.push('bounce'); if (pop) { s.pops++; s.score += 2; s.popT = 0; s.ev.push('pop'); } }
  for (const g of s.targets) if (g.on && Math.hypot(s.x - g.x, s.y - g.y) < PB_R + 7) { g.on = false; g.back = 2.2; s.hits++; s.score += 5; s.vy = Math.abs(s.vy) * 0.5 + 25; s.ev.push('target'); }
  if (s.y > PBH + 14) { s.misses++; s.combo = 0; s.ev.push('miss'); s.serve = 0.7; s.y = -50; if (s.misses >= 3) { s.over = true; s.ev.push('end'); } }
  if (s.left <= 0 && !s.over) { s.over = true; s.ev.push('end'); }
  return s; }

export const TALK = {
  locked: [['Angler Nori', 'The pond is still dry, pup. Restore it first, then come back. The fish will be waiting.']],
  nori1: [['Angler Nori', 'Look at that water! Best fishing in Pawpaw Village, and you brought it back.'], ['Angler Nori', 'Time the hook, then hold the line steady in the green. Steady paws catch bigger fish. No tricks, only practice.'], ['Angler Nori', 'Every fish you meet gets written in the journal. First time I see a new one, I pay a few bones.']],
  nori2: [['Angler Nori', 'Back at the pond! Shallows are easy. Lily pads are tricky. The deep water is for patient paws.']],
  noriFull: [['Angler Nori', 'Every fish in the journal! You are the finest angler Pawpaw has ever seen. Fish for fun any time.']],
  pebbleLocked: [['Coach Pebble', 'Pond-ball opens once the pond is restored. Soon, pup!']],
  pebble1: [['Coach Pebble', 'Hey there! Pond-ball is the finest game on the water. Keep the ball bouncing on your lily pad.'], ['Coach Pebble', 'Stick to slide. Press A just before the ball lands for a POP. Bump the pink blossoms for bonus points!']],
  pebble2: [['Coach Pebble', 'Forty-five seconds, three splashes. Ready to bounce?']],
};
export const copy = () => [...Object.values(NAMES), ...FISH.flatMap((f) => [f.name, f.note]), ...SPOTS.flatMap((s) => [s.name, s.desc]), ...PB_MARKS.map((k) => k.name), ...Object.values(TALK).flat().map((l) => l[1])];
