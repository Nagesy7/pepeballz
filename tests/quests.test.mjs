import test from 'node:test'; import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import * as Q from '../src/quests.js';
import * as C from '../src/core.js';
import * as K from '../src/kibble.js';
import * as GP from '../src/gamepad.js';
import { buildWorld } from '../src/world.js';

// An old save, exactly as a pre-quest-log build wrote it (no "quests" field): Elder met, 3 lilies collected, Cate not beaten yet.
const OLD_SAVE = JSON.stringify({ v: 1, t: 1700000000000, p: { level: 7, xp: 12, points: 2, stats: { str: 9, def: 6, vit: 8, enr: 7 }, hp: 90, energy: 80,
  inventory: { bone: 2, tea: 1 }, bones: 133, orbs: ['orb1', 'orb2', 'orb3', 'orb6'], wishes: 0, deaths: 1, playTime: 900, area: 'forest', x: 300, y: 240,
  flags: { metElder: true, got_orb2: true, got_orb3: true, kitsDefeated: 14 }, cosmetics: { owned: [], aura: 'gold', beam: 'cyan', outfit: 'hoodie', title: '' } } });

test('old save (no quests field) loads, and lilies already collected count toward the main quest', () => {
  const p = C.deserialize(OLD_SAVE); assert.ok(p, 'old save still loads');
  assert.deepStrictEqual(p.quests, { v: 1, main: { done: {} }, side: {} }, 'empty quest state is added');
  assert.strictEqual(Q.lilyCount(p), 3, 'legacy orb6 dropped, 3 real lilies');
  const done = Q.sync(p); assert.deepStrictEqual(done, ['elder', 'orb2', 'orb3']);
  assert.deepStrictEqual(Q.mainSteps(p).map((s) => s.done), [true, true, true, false, false, false]);
  assert.strictEqual(Q.mainObjective(p).id, 'orb4', 'next goal is the Moss Lily');
  assert.strictEqual(p.bones, 133); assert.strictEqual(p.level, 7); assert.strictEqual(p.area, 'forest'); assert.strictEqual(p.flags.kitsDefeated, 14);
  assert.deepStrictEqual(Q.sync(p), [], 'sync is idempotent');
  const back = C.deserialize(C.serialize(p)); assert.deepStrictEqual(back.quests.main.done, { elder: true, orb2: true, orb3: true }, 'quest progress is saved into the same save');
});
test('old save with everything done reads as chapter clear; corrupt quests data is repaired, never thrown on', () => {
  const p = C.deserialize(JSON.stringify({ v: 1, p: { stats: { str: 5, def: 4, vit: 5, enr: 5 }, orbs: ['orb1', 'orb2', 'orb3', 'orb4', 'orb5'], flags: { metElder: true, cateDown: true, pondRestored: true } } }));
  Q.sync(p); assert.ok(Q.mainComplete(p)); assert.strictEqual(Q.mainObjective(p).id, 'gate'); /* Chapter 2 opens */ assert.match(Q.logLines(p)[0], /CLEAR/);
  for (const bad of [null, 5, 'x', [], { main: 3, side: 'no' }, { main: { done: 7 } }]) { const q = C.normQuests(bad); assert.ok(q.main.done && q.side && q.v === 1); }
  const p2 = C.deserialize(JSON.stringify({ v: 1, p: { stats: { str: 5, def: 4, vit: 5, enr: 5 }, quests: { side: 'broken' } } })); assert.deepStrictEqual(p2.quests.side, {});
});
test('main quest steps: lilies, Cate fight, Dusk Lily drop, then restore the pond', () => {
  const p = C.newPlayer(); assert.strictEqual(Q.mainObjective(p).id, 'elder');
  assert.strictEqual(Q.lilyCount(p), 0); p.flags.metElder = true; C.addOrb(p, 'orb1'); Q.sync(p); assert.strictEqual(Q.mainObjective(p).id, 'orb2');
  for (const id of ['orb2', 'orb3', 'orb4']) { C.addOrb(p, id); Q.sync(p); }
  assert.strictEqual(Q.mainObjective(p).id, 'cate'); assert.match(Q.mainObjective(p).label, /Cate/);
  p.flags.cateDown = true; const o = Q.mainObjective(p); assert.strictEqual(o.id, 'cate'); assert.match(o.label, /Dusk Lily/, 'after Cate falls the step is to take her Dusk Lily');
  C.addOrb(p, 'orb5'); Q.sync(p); assert.strictEqual(Q.mainObjective(p).id, 'pond');
  assert.ok(C.restorePond(p)); Q.sync(p); assert.ok(Q.mainComplete(p));
  assert.match(Q.trackerLines(p)[0], /Reedwater Marsh/); // Chapter 2 is next
});
test('quest coordinates match the real world (NPCs, lily pickups, walkable item spots, exits)', () => {
  const W = buildWorld(); const solid = new Set(JSON.parse(readFileSync(new URL('../src/art.js', import.meta.url), 'utf8').match(/SOLID = new Set\((\[[^\]]*\])\)/)[1].replace(/'/g, '"')));
  const walk = (a, x, y) => !solid.has(W[a].get(Math.floor(x), Math.floor(y)));
  for (const s of Q.MAIN) { assert.ok(W[s.area], s.id); assert.ok(s.x > 0 && s.y > 0 && s.x < W[s.area].w && s.y < W[s.area].h, s.id + ' inside its area'); }
  for (const [id, area, key] of [['orb2', 'village', 'orb2'], ['orb3', 'forest', 'orb3'], ['orb4', 'forest', 'orb4']]) { const st = Q.MAIN.find((s) => s.id === id), pk = W[area].pickups.find((i) => i.key === key); assert.ok(pk, key); assert.strictEqual(st.area, area); assert.deepStrictEqual([st.x, st.y], [pk.x, pk.y], id); }
  const elder = W.village.npcs.find((n) => n.id === 'elder'); assert.deepStrictEqual([Q.MAIN[0].x, Q.MAIN[0].y], [elder.x, elder.y]);
  assert.deepStrictEqual([Q.MAIN[4].x, Q.MAIN[4].y], [W.mountain.boss.x, W.mountain.boss.y]);
  for (const d of Q.SIDE) { const n = W[d.area].npcs.find((q) => q.id === d.giver); assert.ok(n, d.giver + ' is an existing villager'); assert.deepStrictEqual([d.x, d.y], [n.x, n.y], d.id + ' giver position');
    if (d.item) assert.ok(walk(d.item.area, d.item.x, d.item.y), d.id + ' item is on a walkable tile'); }
  for (const m of Q.mapMarkers(C.newPlayer())) assert.ok(W[m.area] && m.x >= 0 && m.y >= 0 && m.x <= W[m.area].w && m.y <= W[m.area].h, m.kind);
});
test('side quests: accept, progress, turn in once, rewards are small fixed Bones (+ one existing free title)', () => {
  const p = C.newPlayer(); p.bones = 10; assert.strictEqual(Q.SIDE.length, 3);
  for (const d of Q.SIDE) assert.strictEqual(Q.sideStatus(p, d.id), 'new');
  assert.ok(Q.accept(p, 'shiro_kits')); assert.ok(!Q.accept(p, 'shiro_kits'), 'cannot accept twice');
  for (let i = 0; i < 4; i++) assert.deepStrictEqual(Q.note(p, 'kit', 'forest'), ['shiro_kits']); assert.strictEqual(Q.sideStatus(p, 'shiro_kits'), 'active');
  assert.deepStrictEqual(Q.note(p, 'kit', 'village'), [], 'kits outside Whisker Woods do not count'); assert.deepStrictEqual(Q.note(p, 'boar', 'forest'), []);
  Q.note(p, 'kit', 'forest'); assert.strictEqual(Q.sideStatus(p, 'shiro_kits'), 'ready'); assert.deepStrictEqual(Q.note(p, 'kit', 'forest'), [], 'no progress past the goal');
  const r = Q.turnIn(p, 'shiro_kits'); assert.deepStrictEqual([r.ok, r.bones, r.cosmetic], [true, 40, null]); assert.strictEqual(p.bones, 50);
  assert.ok(!Q.turnIn(p, 'shiro_kits').ok, 'one reward only'); assert.strictEqual(p.bones, 50); assert.strictEqual(Q.sideStatus(p, 'shiro_kits'), 'done');
  // Pip: fetch an item in the woods
  assert.deepStrictEqual(Q.worldItems(p, 'forest'), [], 'no quest item until the quest is taken'); Q.accept(p, 'pip_bone');
  assert.strictEqual(Q.worldItems(p, 'village').length, 0); const it = Q.worldItems(p, 'forest'); assert.strictEqual(it.length, 1); assert.strictEqual(it[0].quest, 'pip_bone');
  assert.ok(!Q.turnIn(p, 'pip_bone').ok, 'cannot turn in before finding it'); assert.ok(Q.collect(p, 'pip_bone')); assert.ok(!Q.collect(p, 'pip_bone')); assert.strictEqual(Q.worldItems(p, 'forest').length, 0);
  assert.strictEqual(Q.sideStatus(p, 'pip_bone'), 'ready'); assert.strictEqual(Q.turnIn(p, 'pip_bone').bones, 25);
  // Tomo: one Lily Tea from the pack
  p.inventory = {}; Q.accept(p, 'tomo_tea'); assert.strictEqual(Q.sideStatus(p, 'tomo_tea'), 'active'); p.inventory.tea = 2; assert.strictEqual(Q.sideStatus(p, 'tomo_tea'), 'ready');
  const t = Q.turnIn(p, 'tomo_tea'); assert.deepStrictEqual([t.ok, t.bones, t.cosmetic], [true, 20, 'daily_friend']); assert.strictEqual(p.inventory.tea, 1);
  const total = Q.SIDE.reduce((s, d) => s + d.reward.bones, 0); assert.strictEqual(total, 85, 'all three side quests together pay 85 bones, once');
  for (const d of Q.SIDE) { assert.ok(Number.isInteger(d.reward.bones) && d.reward.bones > 0 && d.reward.bones <= 50); if (d.reward.cosmetic) assert.ok(K.COSMETICS[d.reward.cosmetic]?.daily && !K.COSMETICS[d.reward.cosmetic].shop && !K.COSMETICS[d.reward.cosmetic].burn, 'free earned cosmetic only'); }
});
test('side quest save state round-trips and survives old-save migration', () => {
  const p = C.deserialize(OLD_SAVE); Q.accept(p, 'pip_bone'); Q.accept(p, 'shiro_kits'); Q.note(p, 'kit', 'forest'); Q.sync(p);
  const b = C.deserialize(C.serialize(p)); assert.strictEqual(Q.sideStatus(b, 'pip_bone'), 'active'); assert.strictEqual(Q.sideProgress(b, 'shiro_kits'), 1); assert.strictEqual(Q.sideStatus(b, 'tomo_tea'), 'new');
});
test('quest copy: original, no urgency / gambling / money / banned terms, short enough for the pixel panels', () => {
  for (const t of Q.allCopy()) { assert.ok(t.length > 3); assert.doesNotMatch(t, Q.BANNED, t); }
  for (const d of Q.SIDE) { assert.ok(d.name.length <= 26, d.name); for (const h of Object.values(d.hint)) assert.ok(h.length <= 92, h); for (const [n, line] of Object.values(d.talk).flat()) assert.ok(n && line.length <= 150, line); }
  for (const s of Q.MAIN) assert.ok(s.label.length <= 44 && s.short.length <= 28, s.label);
  const src = readFileSync(new URL('../src/quests.js', import.meta.url), 'utf8'); assert.ok(!/Math\.random|\$KIBBLE|wallet|gacha/i.test(src.split('\n').filter((l) => !/^\/\/|^export const BANNED/.test(l)).join('\n')), 'no randomness, no wallet, no $KIBBLE in the logic');
  assert.ok(!/dragon|saiyan|goku|vegeta|kamehameha/i.test(JSON.stringify(Q.allCopy())));
});
test('map markers: main goal, ? for new quests, ! when ready, task spots while active', () => {
  const p = C.newPlayer(); let m = Q.mapMarkers(p); assert.deepStrictEqual(m.map((x) => x.kind).sort(), ['main', 'new', 'new', 'new']);
  assert.strictEqual(Q.npcMarker(p, 'pup'), 'new'); assert.strictEqual(Q.npcMarker(p, 'elder'), null); assert.strictEqual(Q.npcMarker(p, 'merchant'), null);
  Q.accept(p, 'pip_bone'); m = Q.mapMarkers(p); assert.ok(m.find((x) => x.kind === 'task' && x.area === 'forest' && x.quest === 'pip_bone')); assert.strictEqual(Q.npcMarker(p, 'pup'), null);
  Q.collect(p, 'pip_bone'); assert.strictEqual(Q.npcMarker(p, 'pup'), 'turnin'); assert.ok(Q.mapMarkers(p).find((x) => x.kind === 'turnin' && x.npc === 'pup'));
  Q.accept(p, 'tomo_tea'); p.inventory = {}; assert.deepStrictEqual(Q.mapMarkers(p).find((x) => x.quest === 'tomo_tea'), { kind: 'task', quest: 'tomo_tea', area: 'forest', x: 10, y: 5, label: 'A Cup for Old Tomo' });
  p.flags.got_f_tea = true; assert.strictEqual(Q.mapMarkers(p).find((x) => x.quest === 'tomo_tea').area, 'village');
  assert.ok(Q.trackerLines(p).length <= 2 && Q.trackerLines(p).every((l) => l.length <= 44), 'tracker fits the HUD');
});
test('gamepad: quest log + map on the stick clicks, nothing else remapped', () => {
  assert.strictEqual(GP.PLAY_MAP[GP.BTN.R3], 'quest'); assert.strictEqual(GP.PLAY_MAP[GP.BTN.L3], 'map');
  assert.strictEqual(GP.PLAY_MAP[GP.BTN.A], 'atk'); assert.strictEqual(GP.PLAY_MAP[GP.BTN.BACK], 'mute'); assert.strictEqual(GP.MENU_MAP[GP.BTN.B], 'back');
  assert.strictEqual(GP.readPad({ buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 11 })), axes: [0, 0] }).held.quest, true);
});
