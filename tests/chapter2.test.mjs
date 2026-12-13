import test from 'node:test';
import assert from 'node:assert';
import * as C from '../src/core.js';
import * as Q from '../src/quests.js';
import * as CH2 from '../src/chapter2.js';
import { buildWorld, huntSpots } from '../src/world.js';
import { readFileSync } from 'node:fs';
const SOLID = new Set(readFileSync(new URL('../src/art.js', import.meta.url), 'utf8').match(/export const SOLID = new Set\(\[([^\]]*)\]/)[1].match(/'(.)'/g).map((s) => s[1]));
const W = buildWorld();
const done1 = () => { const p = C.newPlayer(); p.flags = { metElder: true, cateDown: true, pondRestored: true }; p.orbs = ['orb1', 'orb2', 'orb3', 'orb4', 'orb5']; return p; };
test('weekly hunt spots are unchanged by Chapter 2 (same count + hash as before)', () => {
  const h = huntSpots(W); let s = 0; for (const o of h) s = (s * 31 + Math.round(o.x * 2) * 7 + Math.round(o.y * 2) * 13 + o.area.length) % 1000000007;
  assert.strictEqual(h.length, 214); assert.strictEqual(s, 329193165); assert.ok(h.every((o) => !CH2.CH2_AREAS.includes(o.area)));
});
test('Chapter 2 only opens after Chapter 1 (Cate beaten + pond restored)', () => {
  const p = C.newPlayer(); assert.ok(!CH2.ch2Open(p)); p.flags.cateDown = true; assert.ok(!CH2.ch2Open(p)); p.flags.pondRestored = true; assert.ok(CH2.ch2Open(p));
  const q = C.newPlayer(); assert.ok(!Q.mainSteps2 || Q.mapPages(q).length === 1); assert.ok(!Q.mapMarkers(q).some((m) => CH2.CH2_AREAS.includes(m.area)));
});
test('old-save migration: finished Chapter 1 continues into Chapter 2; unfinished saves cannot sit in Chapter 2 areas', () => {
  const old = JSON.stringify({ v: 1, t: 1, p: { level: 9, stats: { str: 9, def: 6, vit: 8, enr: 7 }, orbs: ['orb1', 'orb2', 'orb3', 'orb4', 'orb5', 'orb6'], flags: { metElder: true, cateDown: true, wished: true }, area: 'village', x: 100, y: 100 } });
  const p = C.deserialize(old); assert.ok(CH2.ch2Open(p)); Q.sync(p); assert.strictEqual(Q.mainObjective(p).id, 'gate'); assert.match(Q.trackerLines(p)[0], /Reedwater Marsh/);
  const bad = C.deserialize(JSON.stringify({ v: 1, t: 1, p: { stats: { str: 5, def: 4, vit: 5, enr: 5 }, orbs: ['orb1'], flags: {}, area: 'grotto', x: 50, y: 50 } }));
  assert.strictEqual(bad.area, 'village'); assert.ok(!Q.mapPages(bad)[1]);
  const ok = C.deserialize(JSON.stringify({ v: 1, t: 1, p: { ...done1(), area: 'marsh', x: 300, y: 240 } })); assert.strictEqual(ok.area, 'marsh');
});
test('Chapter 2 main quest flow + sticky steps + log/map', () => {
  const p = done1(); Q.sync(p); const order = ['gate', 'juni', 'grotto', 'hook', 'snap', 'report'], flags = ['ch2Visited', 'metJuni', 'grottoFound', 'hook', 'snapDown', 'ch2Clear'];
  order.forEach((id, i) => { assert.strictEqual(Q.mainObjective(p).id, id); assert.ok(Q.mapMarkers(p).some((m) => m.kind === 'main')); p.flags[flags[i]] = true; Q.sync(p); });
  assert.strictEqual(Q.mainObjective(p), null); assert.ok(Q.ch2Complete(p)); assert.match(Q.logLines(p)[1], /Chapter 2 CLEAR/); assert.match(Q.trackerLines(p)[0], /Chapter 2 clear/);
  assert.match(Q.logLines(p)[0], /Chapter 1 CLEAR/); assert.strictEqual(Q.mapPages(p).length, 2); assert.deepStrictEqual(Q.mapPages(p)[1].ids, ['marsh', 'grotto']);
  const r = C.deserialize(C.serialize(p)); assert.ok(r.flags.ch2Clear && r.quests.main.done.c2_snap);
});
test('world: reed gate, exits and the grotto route need the Cattail Hook', () => {
  const v = W.village; assert.strictEqual(v.get(1, 14), 'G'); assert.ok(v.exits.some((e) => e.to === 'marsh' && e.req === 'ch2'));
  for (const id of CH2.CH2_AREAS) { const a = W[id]; for (const [, x, y] of a.spawns) assert.ok(!SOLID.has(a.get(Math.floor(x), Math.floor(y))), id + ' spawn ' + x + ',' + y);
    for (const it of a.pickups) assert.ok(!SOLID.has(a.get(Math.floor(it.x), Math.floor(it.y)))); for (const n of a.npcs) assert.ok(!SOLID.has(a.get(Math.floor(n.x), Math.floor(n.y)))); }
  const g = W.grotto, solid = (c) => SOLID.has(c), reach = (hook) => { const seen = new Set(['18,36']), q = [[18, 36]];
    while (q.length) { const [x, y] = q.shift(); const nb = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
      if (hook) for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const t = CH2.hookTarget((a, b) => g.get(a, b), solid, x, y, dx, dy); if (t) nb.push([t.land.x, t.land.y]); }
      for (const [nx, ny] of nb) { const k = nx + ',' + ny; if (seen.has(k) || solid(g.get(nx, ny))) continue; seen.add(k); q.push([nx, ny]); } } return seen; };
  assert.ok(!reach(false).has('18,7'), 'arena unreachable without the hook'); assert.ok(reach(true).has('18,7'), 'arena reachable with the hook');
  assert.ok(reach(false).has('14,33'), 'hook chest is reachable from the entrance');
});
test('Cattail Hook target rules', () => {
  const rows = ['.~~~y', '..~~y', 'y~~~.']; const get = (x, y) => rows[y]?.[x] ?? 'M', solid = (c) => SOLID.has(c);
  assert.strictEqual(CH2.hookTarget(get, solid, 0, 0, 1, 0), null); // post directly after water, no dry landing tile
  const rows2 = ['..~~.y']; const g2 = (x, y) => rows2[y]?.[x] ?? 'M'; assert.deepStrictEqual(CH2.hookTarget(g2, solid, 0, 0, 1, 0), { post: { x: 5, y: 0 }, land: { x: 4, y: 0 } });
  const rows3 = ['....y']; assert.strictEqual(CH2.hookTarget((x, y) => rows3[y]?.[x] ?? 'M', solid, 0, 0, 1, 0), null); // no water crossed: just walk
});
test('Grumblesnap telegraphs every attack (>= 0.5s) and the pattern is fixed (no randomness)', () => {
  for (const [id, m] of Object.entries(CH2.SNAP_MOVES)) if (id !== 'walk') { assert.ok(m.tele >= 0.5, id); assert.ok(m.rec >= 0.4, id); }
  let s = { seq: 0 }; const seen = []; for (let i = 0; i < 12; i++) { s = CH2.snapNext(s.seq, false); seen.push(s.st); } assert.deepStrictEqual(seen.slice(0, 6), [...CH2.SNAP_ORDER.slice(1), CH2.SNAP_ORDER[0]]);
  assert.ok(CH2.SNAP_RAGE_ORDER.includes('spin'));
});
test('Chapter 2 copy: original names, no banned / trademarked terms, no $KIBBLE', () => {
  for (const t of [...CH2.allCopy(), ...Q.allCopy()]) assert.ok(!Q.BANNED.test(t), t);
  assert.ok(!/dragon|saiyan|namek|kame|goku|vegeta|buu/i.test(readFileSync(new URL('../src/chapter2.js', import.meta.url), 'utf8')));
});
