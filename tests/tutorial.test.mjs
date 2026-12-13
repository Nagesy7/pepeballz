import test from 'node:test'; import assert from 'node:assert';
import * as TU from '../src/tutorial.js';
import * as TC from '../src/touch.js';
import * as GD from '../src/guide.js';
import * as C from '../src/core.js';
import * as K from '../src/kibble.js';
import { readFileSync } from 'node:fs';
const mem = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } }; };

test('tutorial: five short steps covering movement, attack, special move, pickups and the menu', () => {
  assert.deepStrictEqual(TU.STEPS, ['move', 'attack', 'special', 'pickup', 'menu']);
  for (const s of TU.STEPS) for (const input of ['touch', 'keys', 'pad']) {
    const t = TU.text(s, input, { a: 'A', y: 'Y', lb: 'LB', st: 'Menu' });
    assert.ok(t.length > 10 && t.length < 160, s + ' ' + input + ' short: ' + t.length); assert.ok(!/[{}]/.test(t), 'glyph placeholders resolved: ' + t);
    assert.ok(!TU.BANNED.test(t + TU.COPY.steps[s].title), 'banned words in ' + s);
  }
  assert.match(TU.text('move', 'touch'), /joystick/i); assert.doesNotMatch(TU.text('move', 'touch'), /d-?pad/i);
  assert.match(TU.text('attack', 'keys'), /J/); assert.match(TU.text('special', 'pad', { y: 'Triangle', lb: 'L1' }), /Triangle/);
  assert.match(TU.text('menu', 'touch'), /menu button/i);
});

test('tutorial: does not repeat the power-tier guide tips', () => {
  const mine = JSON.stringify(TU.COPY).toLowerCase();
  for (const w of ['collar', 'moonstone', 'bronze', 'upgrade', 'powers menu', 'bones you earned']) assert.ok(!mine.includes(w), w);
  assert.notStrictEqual(TU.KEY, GD.KEYS.upgrades); assert.notStrictEqual(TU.KEY, GD.KEYS.skip);
});

test('tutorial: shown once (flag), story mode only, storage-blocked stays quiet', () => {
  const st = mem(); assert.ok(TU.shouldStart(st)); assert.ok(!TU.shouldStart(st, { mode: 'rush' }) && !TU.shouldStart(st, { mode: 'hunt' }) && !TU.shouldStart(st, { mode: 'tourney' }));
  TU.markDone(st); assert.ok(!TU.shouldStart(st)); assert.strictEqual(st.getItem('inu.tutorial.done'), '1');
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } }; assert.ok(!TU.shouldStart(broken)); TU.markDone(broken);
});

test('tutorial: steps finish only on the real action; Next / skip work; earlier actions are not asked twice', () => {
  const s = TU.create(); assert.strictEqual(TU.current(s), 'move');
  TU.note(s, 'move', 20); assert.strictEqual(TU.step(s, 1), null, 'not enough walking yet'); TU.note(s, 'move', 40);
  const w = TU.create(); TU.note(w, 'move', 60); assert.strictEqual(TU.step(w, 0.1), null, 'waits a moment so the card is readable'); assert.strictEqual(TU.step(w, 1), 'next');
  assert.strictEqual(TU.step(s, 1), 'next'); assert.strictEqual(TU.current(s), 'attack');
  TU.note(s, 'pickup'); TU.note(s, 'bogus'); TU.note(s, 'attack'); TU.step(s, 1); assert.strictEqual(TU.current(s), 'special');
  TU.note(s, 'special'); TU.step(s, 1); assert.strictEqual(TU.current(s), 'pickup'); assert.ok(TU.satisfied(s), 'pickup already done earlier');
  assert.strictEqual(TU.step(s, 1), 'next'); assert.strictEqual(TU.current(s), 'menu'); assert.ok(!TU.satisfied(s));
  assert.strictEqual(TU.advance(s), 'finish'); assert.ok(s.finished); assert.strictEqual(TU.current(s), null); assert.strictEqual(TU.step(s, 1), null);
  const k = TU.create(); TU.skip(k); assert.ok(k.finished && k.skipped);
});

test('touch stick: dead zone ramps from 0 (no jump), full at the rim, radial, safe on bad input', () => {
  const R = 60, dz = TC.DEADZONE;
  assert.deepStrictEqual([TC.stickVec(0, 0, R).x, TC.stickVec(0, 0, R).y], [0, 0]);
  assert.strictEqual(TC.stickVec(R * dz * 0.99, 0, R).mag, 0, 'inside the dead zone reads zero');
  const just = TC.stickVec(R * (dz + 0.02), 0, R); assert.ok(just.x > 0 && just.x < 0.05, 'smooth start ' + just.x);
  assert.ok(Math.abs(TC.stickVec(R, 0, R).x - 1) < 1e-9); const far = TC.stickVec(500, 500, R); assert.ok(Math.abs(Math.hypot(far.x, far.y) - 1) < 1e-9 && Math.hypot(far.knobX, far.knobY) <= R + 1e-9, 'clamped to the rim');
  const mid = TC.stickVec(0, -R * 0.6, R); assert.ok(mid.y < 0 && Math.abs(mid.x) < 1e-9);
  assert.deepStrictEqual(TC.stickVec(5, 5, 0), { x: 0, y: 0, mag: 0, knobX: 0, knobY: 0 });
  assert.ok(TC.DEADZONE >= 0.1 && TC.DEADZONE <= 0.25);
});

test('old saves (made before Phase 1) still load: story save, cosmetics, flags, legacy wished/orb ids', () => {
  const old = C.newPlayer(); old.level = 7; old.bones = 123; old.orbs = ['orb1', 'orb2', 'orb6']; old.flags.wished = true; old.cosmetics = { outfit: 'outfit_tux' }; old.inventory = { bone: 2, tea: 1 };
  const st = mem(); st.setItem(C.SAVE_KEY, JSON.stringify({ v: 1, t: 1760000000000, p: old }));
  const p = C.load(st); assert.ok(p); assert.strictEqual(p.level, 7); assert.strictEqual(p.bones, 123); assert.deepStrictEqual(p.orbs, ['orb1', 'orb2']); assert.ok(p.flags.pondRestored);
  assert.strictEqual(p.cosmetics.outfit, 'outfit_tux'); assert.strictEqual(p.inventory.tea, 1);
  const own = K.WISH_SHOP[0].id, root = { net: { v: 1, owned: [own, 'outfit_tux'], treasuryU: 5000, ledger: [{ item: own }] } }; // network save written by the old Wish Shop build
  const n = K.ensureNet(root); assert.deepStrictEqual(n.owned, [own, 'outfit_tux']); assert.strictEqual(n.treasuryU, 5000); assert.strictEqual(n.ledger[0].item, own); assert.ok(n.pools && n.pack, 'missing fields are filled in');
  assert.strictEqual(C.SAVE_KEY, 'pepeballz.save.v1', 'save key unchanged');
  assert.strictEqual(typeof K.buyWish, 'function'); assert.ok(Array.isArray(K.WISH_SHOP) && K.WISH_SHOP.length >= 3, 'internal ids unchanged');
});

test('player-facing text says Cosmetic Shop, never Wish Shop / Pond Shop', () => {
  const g = readFileSync(new URL('../src/game.js', import.meta.url), 'utf8'), rd = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.match(g, /title: 'Cosmetic Shop'/); assert.match(g, /label: 'Cosmetic Shop'/);
  for (const [n, src] of [['game.js', g], ['README.md', rd]]) { assert.ok(!/Wish Shop/i.test(src), n + ' Wish Shop'); assert.ok(!/Pond Shop/.test(src), n + ' Pond Shop'); }
  assert.ok(!/label: '[^']*Wish/i.test(g));
});
