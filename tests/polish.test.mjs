import test from 'node:test';
import assert from 'node:assert';
import * as C from '../src/core.js';
import * as Q from '../src/quests.js';
import * as RN from '../src/runs.js';
import * as ST from '../src/settings.js';
import { buildWorld } from '../src/world.js';
import { readFileSync } from 'node:fs';
const SOLID = new Set(readFileSync(new URL('../src/art.js', import.meta.url), 'utf8').match(/export const SOLID = new Set\(\[([^\]]*)\]/)[1].match(/'(.)'/g).map((s) => s[1]));
const W = buildWorld();
const treats = () => Object.values(W).flatMap((a) => (a.pickups || []).filter((p) => p.kind === 'treat').map((p) => ({ ...p, area: a.id })));
const mem = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); }, m }; };

test('Treat Pieces: 8 unique pieces across Chapter 1 and Chapter 2 areas', () => {
  const t = treats(); assert.equal(t.length, C.TREAT_TOTAL); assert.equal(new Set(t.map((x) => x.key)).size, t.length);
  for (const id of ['village', 'forest', 'mountain']) assert.ok(t.some((x) => x.area === id), 'ch1 ' + id);
  for (const id of ['marsh', 'grotto']) assert.ok(t.some((x) => x.area === id), 'ch2 ' + id);
});
test('Treat Pieces sit on walkable tiles reachable from each area entrance (hook may cross water in Chapter 2)', () => {
  const start = { village: [37, 15], forest: [2.5, 15], mountain: [20, 41.5], marsh: [40.5, 15], grotto: [18, 36.5] };
  for (const t of treats()) { const a = W[t.area], [sx, sy] = start[t.area].map(Math.floor), hook = t.area === 'marsh' || t.area === 'grotto';
    const ok = (x, y) => x >= 0 && y >= 0 && x < a.w && y < a.h && (!SOLID.has(a.t[y][x]) || (hook && 'w~WYy'.includes(a.t[y][x])));
    assert.ok(!SOLID.has(a.t[Math.floor(t.y)][Math.floor(t.x)]), t.key + ' on solid tile');
    const seen = new Set([sx + ',' + sy]), q = [[sx, sy]]; while (q.length) { const [x, y] = q.shift(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (x + dx) + ',' + (y + dy); if (!seen.has(k) && ok(x + dx, y + dy)) { seen.add(k); q.push([x + dx, y + dy]); } } }
    assert.ok(seen.has(Math.floor(t.x) + ',' + Math.floor(t.y)), t.key + ' unreachable'); }
});
test('every 4 Treat Pieces = +1 heart (+20 max HP)', () => {
  const p = C.newPlayer(), base = C.derived(p).maxHp; const keys = treats().map((t) => 'got_' + t.key);
  keys.slice(0, 3).forEach((k) => (p.flags[k] = true)); assert.equal(C.hearts(p), 0); assert.equal(C.derived(p).maxHp, base);
  p.flags[keys[3]] = true; assert.equal(C.hearts(p), 1); assert.equal(C.derived(p).maxHp, base + 20);
  keys.forEach((k) => (p.flags[k] = true)); assert.equal(C.hearts(p), 2); assert.equal(C.derived(p).maxHp, base + 40);
});
test('old saves migrate: no Treat flags -> 0 pieces, same max HP; pieces survive save/load', () => {
  const old = C.newPlayer(); old.flags = null; const m = C.deserialize(JSON.stringify({ v: 1, p: old })); assert.equal(C.treatCount(m), 0); assert.equal(C.derived(m).maxHp, C.derived(C.newPlayer()).maxHp);
  const p = C.newPlayer(); ['got_treat_v1', 'got_treat_f1', 'got_treat_r1', 'got_treat_g1'].forEach((k) => (p.flags[k] = true)); const back = C.deserialize(C.serialize(p)); assert.equal(C.treatCount(back), 4); assert.equal(C.hearts(back), 1);
});
test('Quest Log shows a Treat Piece counter', () => {
  const p = C.newPlayer(); p.flags = { metElder: true, got_treat_v1: true }; const l = Q.logLines(p).find((x) => x.startsWith('Treat Pieces'));
  assert.ok(l && l.includes('1/8') && l.includes('hearts +0'), l);
});
test('settings: Assist defaults off, damage numbers default on, old settings get defaults', () => {
  const s = mem(); const d = ST.load(s); assert.equal(d.assist, false); assert.equal(d.dmgNums, true);
  s.setItem('pepeballz.settings.v1', JSON.stringify({ muted: true })); const o = ST.load(s); assert.equal(o.muted, true); assert.equal(o.assist, false); assert.equal(o.dmgNums, true);
});
test('local recent runs: stored on device only, capped, newest first, no wallets', () => {
  const s = mem(); let l = RN.load(s); assert.deepEqual(l, []);
  for (let i = 0; i < 10; i++) l = RN.add(s, l, { kind: 'rush', ms: 60000 + i * 1000, deaths: 0, at: 1000 + i });
  assert.equal(l.length, RN.MAX); assert.equal(RN.load(s).length, RN.MAX);
  l = RN.add(s, l, { kind: 'snap', level: 9, at: Date.now() }); const lines = RN.lines(l); assert.ok(lines[0].startsWith('Grumblesnap Lv 9'));
  assert.ok(lines.every((x) => !/\.\./.test(x)), 'no short wallets'); assert.ok(!readFileSync(new URL('../src/runs.js', import.meta.url), 'utf8').match(/fetch\(|http/));
  s.setItem(RN.RUNS_KEY, '{broken'); assert.deepEqual(RN.load(s), []);
});
