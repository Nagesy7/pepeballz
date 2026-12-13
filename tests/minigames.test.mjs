import test from 'node:test';
import assert from 'node:assert';
import * as C from '../src/core.js';
import * as Q from '../src/quests.js';
import * as M from '../src/minigames.js';
import { buildWorld } from '../src/world.js';
import { readFileSync } from 'node:fs';
const W = buildWorld();
const SOLID = new Set(readFileSync(new URL('../src/art.js', import.meta.url), 'utf8').match(/export const SOLID = new Set\(\[([^\]]*)\]/)[1].match(/'(.)'/g).map((s) => s[1]));
const done = () => { const p = C.newPlayer(); p.flags = { metElder: true, cateDown: true, pondRestored: true }; return p; };
test('fishing: 9 fish, 3 spots x 3 hook tiers, each fish tied to one spot + tier', () => {
  assert.equal(M.FISH.length, 9); assert.equal(new Set(M.FISH.map((f) => f.id)).size, 9);
  for (const s of M.SPOTS) assert.deepEqual(M.spotFish(s.id).map((f) => f.tier), [1, 2, 3]);
  for (const f of M.FISH) assert.equal(M.fishAt(f.spot, f.tier), f);
});
test('hook tier is set by timing alone (no randomness): perfect > great > good > miss, Assist widens', () => {
  assert.equal(M.hookTier(0.5, false), 3); assert.equal(M.hookTier(0.5 - 0.1, false), 2); assert.equal(M.hookTier(0.5 + 0.25, false), 1); assert.equal(M.hookTier(0.02, false), 0);
  assert.equal(M.hookTier(0.5 - 0.07, false), 2); assert.equal(M.hookTier(0.5 - 0.07, true), 3);
  assert.equal(M.hookTier(0.12, true), 1); assert.equal(M.hookTier(0.12, false), 0);
  const src = readFileSync(new URL('../src/minigames.js', import.meta.url), 'utf8'); assert.ok(!/Math\.random|crypto/.test(src), 'no random calls');
});
test('reel fight is deterministic and needs skill: a steady-hand bot lands every fish, idle or hold-forever loses', () => {
  for (const assist of [false, true]) for (const f of M.FISH) {
    const run = (hold) => { const s = M.fightStart(f, assist); for (let i = 0; i < 3000 && !s.done; i++) M.fightStep(s, hold(s), 1 / 60); return s; };
    const bot = run((s) => s.m + s.mv * 0.22 < s.c), a = run((s) => s.m + s.mv * 0.22 < s.c);
    assert.equal(bot.done, 1, f.id); assert.equal(bot.t, a.t, 'same inputs, same result');
    assert.equal(run(() => false).done, -1, f.id + ' idle'); assert.equal(run(() => true).done, -1, f.id + ' hold'); }
  assert.ok(M.fightStart(M.FISH[8], false).hw < M.fightStart(M.FISH[0], false).hw, 'rarer fish have a tighter zone');
});
test('first catch pays small one-time bones (5/10/20); repeats pay nothing; journal counts', () => {
  const p = done(); let b = p.bones; let r = M.recordCatch(p, 'pebble_minnow'); assert.ok(r.first && r.bones === 5 && p.bones === b + 5);
  r = M.recordCatch(p, 'pebble_minnow'); assert.ok(!r.first && r.bones === 0 && p.bones === b + 5 && p.mini.fish.pebble_minnow === 2);
  M.recordCatch(p, 'old_whiskerfish'); assert.equal(p.bones, b + 25); assert.equal(M.caughtCount(p), 2); assert.ok(!M.recordCatch(p, 'bogus').ok);
  const all = done(); b = all.bones; for (const f of M.FISH) M.recordCatch(all, f.id); assert.equal(all.bones - b, 105);
});
test('Pond-ball: deterministic, scores bounces/pops/blossoms, ends on timer or 3 misses; Assist is gentler', () => {
  const play = (assist, pop) => { const s = M.pbNew(assist); for (let i = 0; i < 4000 && !s.over; i++) { const e = s.x - s.pad; M.pbStep(s, 1 / 60, Math.abs(e) < 2 ? 0 : Math.sign(e), pop && s.vy > 0 && s.y > M.PB_PADY - 20 && s.y < M.PB_PADY - 8); } return s; };
  const a = play(false, true), b = play(false, true); assert.equal(a.score, b.score); assert.ok(a.over && a.pops > 5 && a.score > play(false, false).score);
  const idle = M.pbNew(false); for (let i = 0; i < 4000 && !idle.over; i++) M.pbStep(idle, 1 / 60, 0, false); assert.ok(idle.over && idle.score < M.PB_MARKS[1].score, 'standing still never reaches Silver');
  assert.ok(M.pbNew(true).padW > M.pbNew(false).padW && M.pbNew(true).g < M.pbNew(false).g);
});
test('Pond-ball lilies: Bronze/Silver/Gold bones once each; best is kept locally in the save', () => {
  const p = done(), b = p.bones; let r = M.pbFinish(p, 20); assert.deepEqual(r.got.map((x) => x.id), ['bronze']); assert.ok(r.newBest && r.best === 20);
  r = M.pbFinish(p, 110); assert.deepEqual(r.got.map((x) => x.id), ['silver', 'gold']); assert.equal(p.bones - b, 60);
  r = M.pbFinish(p, 90); assert.ok(!r.newBest && r.got.length === 0 && r.bones === 0 && M.best(p) === 110);
});
test('old saves migrate: no mini data -> empty journal; junk is cleaned; data survives save/load', () => {
  const old = C.newPlayer(); delete old.mini; const m = C.deserialize(JSON.stringify({ v: 1, p: old })); assert.deepEqual(m.mini, M.normMini()); assert.equal(m.mini.pb.best, 0);
  const junk = M.normMini({ fish: { pebble_minnow: 3, nope: 9, reed_darter: -2 }, tried: { fishing: 1 }, pb: { best: 'x', got: { bronze: true, zzz: true } } }); assert.deepEqual(junk.fish, { pebble_minnow: 3 }); assert.deepEqual(junk.tried, {}); assert.equal(junk.pb.best, 0); assert.deepEqual(junk.pb.got, { bronze: true });
  const p = C.newPlayer(); M.recordCatch(p, 'dewdrop_carp'); M.pbFinish(p, 33); const back = C.deserialize(C.serialize(p)); assert.equal(back.mini.fish.dewdrop_carp, 1); assert.equal(back.mini.pb.best, 33);
});
test('locked until Chapter 1 is done; Quest Log, markers and NPC bubbles appear after', () => {
  const fresh = C.newPlayer(); assert.ok(!M.unlocked(fresh)); assert.ok(!Q.logLines(fresh).some((l) => /^Pond fun/.test(l))); assert.ok(!Q.mapMarkers(fresh).some((m) => m.npc === 'nori')); assert.equal(Q.npcMarker(fresh, 'nori'), null);
  const p = done(); assert.ok(M.unlocked(p)); assert.ok(Q.logLines(p).some((l) => /^Pond fun: fish journal 0\/9, Pond-ball best 0/.test(l)));
  assert.equal(Q.npcMarker(p, 'nori'), 'new'); M.recordCatch(p, 'padfin_guppy'); assert.equal(Q.npcMarker(p, 'nori'), null); assert.equal(Q.npcMarker(p, 'pebble'), 'new');
  const mk = Q.mapMarkers(p).filter((m) => m.npc === 'nori' || m.npc === 'pebble'); assert.deepEqual(mk.map((m) => m.label + ':' + m.kind), ['Fishing:task', 'Pond-ball:new']);
});
test('NPCs stand by the village pond on walkable ground; copy is original and clean', () => {
  const v = W.village; for (const id of ['nori', 'pebble']) { const n = v.npcs.find((x) => x.id === id); assert.ok(n && !SOLID.has(v.t[Math.floor(n.y)][Math.floor(n.x)]), id); assert.ok(Math.hypot(n.x - 14, n.y - 24) < 6, id + ' near the pond'); }
  for (const t of [...M.copy(), ...Q.allCopy()]) assert.ok(!Q.BANNED.test(t), t);
  assert.ok(!/kibble|prize|wallet|fee|leaderboard|wager|bet\b/i.test(readFileSync(new URL('../src/minigames.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '')));
});
