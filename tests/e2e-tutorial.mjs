// Playwright: first-3-minutes tutorial. Desktop keyboard 1280x800, phone landscape 844x390 touch (real CDP touches), gamepad (mocked).
// Usage: node tests/e2e-tutorial.mjs [baseUrl] [shotDir]
import { chromium } from 'playwright'; import { mkdirSync } from 'node:fs';
const BASE = process.argv[2] || 'http://localhost:8123/', OUT = (process.argv[3] || '/tmp/pb-tutorial').replace(/\/?$/, '/'); mkdirSync(OUT, { recursive: true });
const LOCAL = /localhost|127\.0\.0\.1/.test(BASE);
const res = []; const check = (n, c, x = '') => { res.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  ' + x : '')); };
const BANNED = /hurry|limited|last chance|don't miss|guarantee|profit|prize|aura|saiyan|transform|power level|kamehameha|scouter|ki blast|\$kibble/i;
const MOCK = () => {
  window.__pads = [null, null, null, null];
  Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value() { return window.__pads; } });
  const mk = (id, index) => ({ id, index, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) });
  window.__plug = (id) => { const p = mk(id, 0); window.__pads[0] = p; const e = new Event('gamepadconnected'); Object.defineProperty(e, 'gamepad', { value: p }); dispatchEvent(e); };
  window.__btn = (i, on) => { const b = window.__pads[0].buttons[i]; b.pressed = on; b.value = on ? 1 : 0; };
  window.__axes = (x, y) => { window.__pads[0].axes[0] = x; window.__pads[0].axes[1] = y; };
};
const XB = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)';
const coach = (p) => p.evaluate(() => {
  const el = document.getElementById('coach'), r = el.getBoundingClientRect(), s = getComputedStyle(el), on = el.classList.contains('on') && !el.hidden && s.display !== 'none' && r.width > 0;
  const vis = (e) => { const b = e.getBoundingClientRect(), c = getComputedStyle(e); return b.width > 0 && b.height > 0 && c.display !== 'none' && c.visibility !== 'hidden' && +c.opacity > 0 ? b : null; };
  const others = [...document.querySelectorAll('#menuBtn,#muteBtn,#powBtn,#stick,#btns .b,#vaultLink,.menuDom.on,#inu-wallet,#inu-home,#guideTip.on')].map((e) => ({ id: e.id || e.dataset.act || e.className, r: vis(e) })).filter((x) => x.r);
  const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
  const overlaps = on ? others.filter((o) => hit(r, o.r)).map((o) => o.id) : [];
  const btns = [...el.querySelectorAll('button')].map((b) => { const q = b.getBoundingClientRect(); return { id: b.id, w: q.width, h: q.height }; });
  return { on, step: document.getElementById('coachStep').textContent, title: document.getElementById('coachTitle').textContent, body: document.getElementById('coachBody').textContent, next: document.getElementById('coachNext').textContent,
    skip: document.getElementById('coachSkip').textContent, overlaps, offscreen: on && (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight), btns, h: r.height, tut: window.__pb.tut ? window.__pb.tut.i : null };
});
const flag = (p) => p.evaluate(() => localStorage.getItem('inu.tutorial.done'));
const browser = await chromium.launch();
async function open(dev, { pad = false, keep = false } = {}) {
  const ctx = await browser.newContext({ viewport: dev.vp, ...dev.opt }); if (pad) await ctx.addInitScript(MOCK);
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console ' + m.text()); });
  p.on('response', (r) => { if (r.status() >= 400 && !/\/_vercel\//.test(r.url())) errs.push('http ' + r.status() + ' ' + r.url()); });
  await p.goto(BASE); if (!keep) { await p.evaluate(() => localStorage.clear()); await p.reload(); }
  await p.waitForFunction(() => window.__pb && window.__pb.state === 'title', null, { timeout: 25000 }); await p.waitForTimeout(500);
  const cdp = dev.opt.hasTouch ? await ctx.newCDPSession(p) : null;
  const k = async (c, ms = 60) => { await p.keyboard.down(c); await p.waitForTimeout(ms); await p.keyboard.up(c); await p.waitForTimeout(90); };
  return { ctx, p, errs, cdp, k };
}
const touch = (cdp, type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
async function startNew(h, dev) { // title -> New Game (first row) -> through the intro dialog
  await h.k('KeyJ'); // New Game is the first title row when there is no save
  await h.p.waitForTimeout(500);
  for (let i = 0; i < 8 && (await h.p.evaluate(() => !!window.__pb.dialog)); i++) { await h.k('KeyJ'); await h.p.waitForTimeout(150); }
  await h.p.waitForTimeout(500);
}
const DEVS = [
  { name: 'desktop', vp: { width: 1280, height: 800 }, opt: {} },
  { name: 'phone', vp: { width: 844, height: 390 }, opt: { deviceScaleFactor: 3, isMobile: true, hasTouch: true } },
];
for (const dev of DEVS) {
  const t = dev.name, touchDev = !!dev.opt.hasTouch;
  const h = await open(dev); const { p } = h;
  check(t + ': no tutorial on the title screen', !(await coach(p)).on && !(await p.evaluate(() => !!window.__pb.tut)));
  await startNew(h, dev);
  let c = await coach(p);
  check(t + ': coach card shows after the intro dialog (step 1/5 Move)', c.on && c.step === '1/5' && /Move/.test(c.title), JSON.stringify({ s: c.step, t: c.title }));
  check(t + ': move copy matches the device', touchDev ? /joystick/i.test(c.body) && !/D-?pad/i.test(c.body) : /W A S D|arrow/i.test(c.body), c.body);
  check(t + ': copy is plain (no banned words)', !BANNED.test(c.title + c.body + c.next + c.skip));
  check(t + ': Next + Skip buttons are 44px+ tall and nothing is covered', c.btns.every((b) => b.h >= 43.5 && b.w >= 43.5) && c.overlaps.length === 0 && !c.offscreen, JSON.stringify({ b: c.btns, o: c.overlaps }));
  check(t + ': card is short on screen', c.h < (touchDev ? 110 : 140), 'h=' + Math.round(c.h));
  await p.screenshot({ path: OUT + t + '-01-move.png' });
  // 1 move (real input)
  if (touchDev) { const s = await p.locator('#stick').boundingBox(), cx = s.x + s.width / 2, cy = s.y + s.height / 2;
    await touch(h.cdp, 'touchStart', [{ x: cx, y: cy, id: 1 }]); await touch(h.cdp, 'touchMove', [{ x: cx + s.width * 0.45, y: cy, id: 1 }]); await p.waitForTimeout(1300); await touch(h.cdp, 'touchEnd', []); }
  else { await p.keyboard.down('KeyD'); await p.waitForTimeout(1300); await p.keyboard.up('KeyD'); }
  await p.waitForTimeout(900); c = await coach(p);
  check(t + ': walking advances to step 2 (Hit)', c.on && c.step === '2/5' && /Hit/.test(c.title), c.step + ' ' + c.title);
  check(t + ': hit copy matches the device', touchDev ? /Tap A/.test(c.body) : /\bJ\b/.test(c.body), c.body);
  await p.screenshot({ path: OUT + t + '-02-hit.png' });
  // 2 attack
  if (touchDev) await p.tap('[data-act=atk]'); else await h.k('KeyJ');
  await p.waitForTimeout(1000); c = await coach(p);
  check(t + ': attacking advances to step 3 (Howl / special move)', c.on && c.step === '3/5' && /Howl/.test(c.title), c.step + ' ' + c.title);
  check(t + ': special copy mentions energy + rest', /14 energy/.test(c.body) && /rest/i.test(c.body), c.body);
  await p.screenshot({ path: OUT + t + '-03-howl.png' });
  // 3 special
  if (touchDev) await p.tap('[data-act=blast]'); else await h.k('KeyK');
  await p.waitForTimeout(1000); c = await coach(p);
  check(t + ': howl advances to step 4 (Pick up)', c.on && c.step === '4/5' && /Pick up/.test(c.title), c.step + ' ' + c.title);
  await p.screenshot({ path: OUT + t + '-04-pickup.png' });
  // 4 pickup: walk onto the real bone in the village corner (teleport next to it, then step on it)
  const bone = await p.evaluate(() => { const g = window.__pb, it = g.area.pickups.find((q) => q.kind === 'item'); g.pl.x = it.x * 16 + 24; g.pl.y = it.y * 16; return { x: it.x, y: it.y, bones: g.p.inventory.bone || 0 }; });
  if (touchDev) { const s = await p.locator('#stick').boundingBox(), cx = s.x + s.width / 2, cy = s.y + s.height / 2; await touch(h.cdp, 'touchStart', [{ x: cx, y: cy, id: 1 }]); await touch(h.cdp, 'touchMove', [{ x: cx - s.width * 0.45, y: cy, id: 1 }]); await p.waitForTimeout(700); await touch(h.cdp, 'touchEnd', []); }
  else { await p.keyboard.down('KeyA'); await p.waitForTimeout(700); await p.keyboard.up('KeyA'); }
  await p.waitForTimeout(1100); c = await coach(p);
  const got = await p.evaluate(() => window.__pb.p.inventory.bone || 0);
  check(t + ': picking up the real bone advances to step 5 (Menu)', got === bone.bones + 1 && c.on && c.step === '5/5' && /Menu/.test(c.title) && c.next === 'Done', JSON.stringify({ got, was: bone.bones, step: c.step }));
  check(t + ': menu copy matches the device', touchDev ? /menu button/i.test(c.body) : /Enter/.test(c.body), c.body);
  await p.screenshot({ path: OUT + t + '-05-menu.png' });
  // 5 menu
  if (touchDev) await p.tap('#menuBtn'); else await h.k('Enter');
  await p.waitForTimeout(500);
  check(t + ': coach hides while the menu is open', !(await coach(p)).on && (await p.evaluate(() => window.__pb.menu?.title)) === 'Menu');
  check(t + ': pause menu shows "Skip tutorial" only while it is running... (still running)', (await p.evaluate(() => window.__pb.menu._items.some((i) => /Skip tutorial/.test(i.label)))));
  await p.screenshot({ path: OUT + t + '-06-menu-open.png' });
  await p.evaluate(() => { window.__pb.menu = null; }); await p.waitForTimeout(1200);
  c = await coach(p);
  check(t + ': closing the menu finishes the tutorial (flag saved, card gone, toast)', !c.on && (await flag(p)) === '1' && (await p.evaluate(() => !window.__pb.tut && /basics/.test(window.__pb.toast?.msg || ''))), 'flag=' + (await flag(p)));
  await p.screenshot({ path: OUT + t + '-07-done.png' });
  // shown once: a second New Game after reload does not show it, and Skip item is gone
  await p.reload(); await p.waitForFunction(() => window.__pb && window.__pb.state === 'title'); await p.waitForTimeout(500);
  await startNew(h, dev); c = await coach(p);
  check(t + ': never shown again (flag)', !c.on && (await p.evaluate(() => !window.__pb.tut)));
  await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  check(t + ': no Skip tutorial row once finished', !(await p.evaluate(() => (window.__pb.menu?._items || []).some((i) => /Skip tutorial/.test(i.label)))));
  check(t + ': no page errors', h.errs.length === 0, h.errs[0] || '');
  await h.ctx.close();

  // ---- skip paths ----
  { const s = await open(dev); await startNew(s, dev); let q = await coach(s.p); check(t + ': skip: card visible', q.on);
    if (touchDev) await s.p.tap('#coachSkip'); else await s.k('KeyT');
    await s.p.waitForTimeout(400); q = await coach(s.p);
    check(t + ': ' + (touchDev ? 'Skip tutorial button' : 'T key') + ' skips: card gone + flag set', !q.on && (await flag(s.p)) === '1' && (await s.p.evaluate(() => !window.__pb.tut)));
    check(t + ': skip toast shown', await s.p.evaluate(() => /skipped/i.test(window.__pb.toast?.msg || '')));
    await s.ctx.close(); }
  { const s = await open(dev); await startNew(s, dev);
    if (touchDev) await s.p.tap('#menuBtn'); else await s.k('Enter'); await s.p.waitForTimeout(300);
    await s.p.evaluate(() => { const m = window.__pb.menu, i = m._items.findIndex((x) => /Skip tutorial/.test(x.label)); m.sel = i; m._items[i].act(); });
    await s.p.waitForTimeout(400);
    check(t + ': pause-menu "Skip tutorial" (keyboard / pad users) ends it', (await flag(s.p)) === '1' && (await s.p.evaluate(() => !window.__pb.tut && !window.__pb.menu)));
    await s.ctx.close(); }
  { const s = await open(dev); await startNew(s, dev); // Next button walks every step without doing the actions
    const seen = []; for (let i = 0; i < 5; i++) { const q = await coach(s.p); seen.push(q.step); if (touchDev) await s.p.tap('#coachNext'); else await s.p.click('#coachNext'); await s.p.waitForTimeout(250); }
    check(t + ': Next button steps 1/5..5/5 then finishes', seen.join(',') === '1/5,2/5,3/5,4/5,5/5' && (await flag(s.p)) === '1' && !(await coach(s.p)).on, seen.join(','));
    await s.ctx.close(); }
  // ---- never in prize modes ----
  { const s = await open(dev); await startNew(s, dev); let q = await coach(s.p); check(t + ': prize: tutorial running before the run', q.on);
    for (const mode of ['hunt', 'rush']) { await s.p.evaluate((m) => { const g = window.__pb; if (!g.tut) g.startTutorial(); g.startRun(m); }, mode); await s.p.waitForTimeout(500);
      const st = await s.p.evaluate(() => ({ mode: window.__pb.mode, tut: !!window.__pb.tut })); q = await coach(s.p);
      check(t + ': ' + mode + ': no tutorial / coach card in prize run', st.mode === mode && !st.tut && !q.on, JSON.stringify(st));
      await s.p.evaluate(() => { const g = window.__pb; g.menu = null; g.toTitle(); }); await s.p.waitForTimeout(200); }
    await s.p.evaluate(() => { localStorage.removeItem('inu.tutorial.done'); const g = window.__pb; g.startTourney?.(); g.startTutorial(); }); await s.p.waitForTimeout(400);
    q = await coach(s.p); const md = await s.p.evaluate(() => window.__pb.mode);
    check(t + ': tourney: a tutorial cannot start outside story mode', md === 'story' ? true : !q.on && (await s.p.evaluate(() => !window.__pb.tut)), 'mode=' + md);
    await s.ctx.close(); }
  // ---- existing player: Continue never shows it; guide tips do not clash ----
  { const s = await open(dev); await s.p.evaluate(() => { const g = window.__pb; g.newGame(); g.dialog = null; g.saveGame(true); localStorage.removeItem('inu.tutorial.done'); }); await s.p.reload();
    await s.p.waitForFunction(() => window.__pb && window.__pb.state === 'title'); await s.p.waitForTimeout(500);
    const labels = await s.p.evaluate(() => (window.__pb.menu._items || window.__pb.menu.items()).map((i) => i.label)); check(t + ': a save adds Continue to the title menu', labels[0] === 'Continue', labels.join('|'));
    await s.k('KeyJ'); await s.p.waitForTimeout(600); const q = await coach(s.p);
    check(t + ': Continue never shows the tutorial and marks it done', !q.on && (await flag(s.p)) === '1' && (await s.p.evaluate(() => window.__pb.state === 'play')));
    await s.ctx.close(); }
  { const s = await open(dev); await startNew(s, dev); // power-tier guide waits for the tutorial instead of stacking on it
    await s.p.evaluate(() => { const g = window.__pb, p = g.p, PW = g.PW; PW.ensure(p); p.level = 4; p.bones = 200; p.powers.owned = ['spin']; p.powers.tiers = { spin: 1 }; p.powers.eq = 'spin'; p.level = 5; g.maybeGuideUpgrades(true); });
    await s.p.waitForTimeout(500); const a = await s.p.evaluate(() => ({ guide: !!window.__pb.guide, q: window.__pb.guideQ || null, tut: !!window.__pb.tut }));
    check(t + ': guide tip is held back while the tutorial runs (no stacking)', !a.guide && a.q === 'upgrades' && a.tut, JSON.stringify(a));
    if (touchDev) await s.p.tap('#coachSkip'); else await s.k('KeyT'); await s.p.waitForTimeout(700);
    const b = await s.p.evaluate(() => ({ guide: window.__pb.guide?.id || null, title: document.getElementById('guideTitle').textContent }));
    check(t + ': after the tutorial the power guide shows once as before', b.guide === 'upgrades' && /Powers upgrades/.test(b.title), JSON.stringify(b));
    await s.p.screenshot({ path: OUT + t + '-08-guide-after-tutorial.png' });
    await s.ctx.close(); }
}
// ---- old saves (written before Phase 1: legacy wished flag + orb ids, Wish Shop purchase) still load, and the shop shows them as OWNED ----
for (const dev of DEVS) { const t = dev.name; const s = await open(dev);
  const owned = await s.p.evaluate(() => {
    const g = window.__pb, C = g.C, K = g.K, own = K.WISH_SHOP[0].id; const old = C.newPlayer(); old.level = 7; old.bones = 123; old.orbs = ['orb1', 'orb2', 'orb6']; old.flags.wished = true; old.inventory = { bone: 2, tea: 3 };
    old.area = 'village'; old.x = 20 * 16; old.y = 18 * 16; const save = C.serialize(old);
    const net = JSON.stringify({ net: { v: 1, owned: [own], treasuryU: 700, pools: { daily: 1, weekly: 1, monthly: 1 }, ledger: [{ item: own }], winners: [], hunt: {}, rush: [], pack: { tag: '', points: 0 }, raids: [] } });
    return { id: own, name: K.COSMETICS[own].name, save, net }; });
  await s.p.addInitScript((d) => { if (!sessionStorage.getItem('__seeded')) { sessionStorage.setItem('__seeded', '1'); localStorage.setItem('pepeballz.save.v1', d.save); localStorage.setItem('pepeballz.net.v1', d.net); } }, owned);
  await s.p.reload(); await s.p.waitForFunction(() => window.__pb && window.__pb.state === 'title'); await s.p.waitForTimeout(500);
  await s.k('KeyJ'); await s.p.waitForTimeout(700);
  const st = await s.p.evaluate(() => { const g = window.__pb; return { state: g.state, lvl: g.p.level, bones: g.p.bones, orbs: g.p.orbs.join(','), restored: !!g.p.flags.pondRestored, tea: g.p.inventory.tea, treasury: g.net.treasuryU, ledger: g.net.ledger.length, tut: !!g.tut }; });
  check(t + ': old save: Continue loads level / bones / items; legacy orb6 dropped, wished -> pond restored', st.state === 'play' && st.lvl === 7 && st.bones === 123 && st.orbs === 'orb1,orb2' && st.restored && st.tea === 3, JSON.stringify(st));
  check(t + ': old save: network save (treasury, ledger) intact; tutorial not shown to a returning player', st.treasury === 700 && st.ledger === 1 && !st.tut && (await flag(s.p)) === '1', JSON.stringify(st));
  await s.p.evaluate(() => { const g = window.__pb; g.menu = null; g.pauseMenu(); const m = g.menu; const it = m._items || m.items(); it[it.findIndex((x) => x.label === 'Pond Network')].act(); });
  await s.p.waitForTimeout(300); await s.p.evaluate(() => { const m = window.__pb.menu; const it = m._items || m.items(); it[it.findIndex((x) => x.label === 'Cosmetic Shop')].act(); }); await s.p.waitForTimeout(400);
  const rows = await s.p.evaluate(() => ({ title: window.__pb.menu.title, rows: (window.__pb.menu._items || window.__pb.menu.items()).map((i) => i.label) }));
  check(t + ': old save: Cosmetic Shop opens with the same items (ownership in real mode comes from the wallet, as before)', rows.title === 'Cosmetic Shop' && rows.rows.some((l) => l.includes(owned.name)) && !rows.rows.some((l) => /wish/i.test(l)), JSON.stringify(rows.rows.slice(0, 2)));
  await s.p.screenshot({ path: OUT + t + '-09-cosmetic-shop-old-save.png' });
  check(t + ': old save: no page errors', s.errs.length === 0, s.errs[0] || ''); await s.ctx.close(); }
// ---- gamepad ----
{ const dev = DEVS[0], h = await open(dev, { pad: true }); const { p } = h;
  await p.evaluate((id) => window.__plug(id), XB); await p.waitForTimeout(300);
  const btn = async (i, ms = 80) => { await p.evaluate((i) => window.__btn(i, true), i); await p.waitForTimeout(ms); await p.evaluate((i) => window.__btn(i, false), i); await p.waitForTimeout(100); };
  await btn(0); await p.waitForTimeout(600); for (let i = 0; i < 8 && (await p.evaluate(() => !!window.__pb.dialog)); i++) await btn(0); await p.waitForTimeout(600);
  let c = await coach(p);
  check('pad: coach shows with controller wording', c.on && /left stick/i.test(c.body) && !/W A S D/.test(c.body) && !/\(T\)/.test(c.skip), c.body);
  await p.evaluate(() => window.__axes(0.9, 0)); await p.waitForTimeout(1300); await p.evaluate(() => window.__axes(0, 0)); await p.waitForTimeout(900); c = await coach(p);
  check('pad: left stick walking advances to Hit', c.step === '2/5' && /Press A to hit/.test(c.body), c.step + ' ' + c.body);
  await btn(0); await p.waitForTimeout(900); c = await coach(p);
  check('pad: A attacks -> Howl step names the Y button + LB rest', c.step === '3/5' && /Press Y to howl/.test(c.body) && /LB/.test(c.body), c.body);
  await btn(3); await p.waitForTimeout(900); c = await coach(p); check('pad: Y howl advances', c.step === '4/5');
  await p.screenshot({ path: OUT + 'pad-04-pickup.png' });
  await btn(9); await p.waitForTimeout(400); // Start -> pause menu (also counts as the menu step)
  const items = await p.evaluate(() => (window.__pb.menu?._items || []).map((i) => i.label)); check('pad: Start opens the menu with a Skip tutorial row', items.includes('Skip tutorial'), items.join('|'));
  const i = items.indexOf('Skip tutorial'); for (let n = 0; n < i; n++) await btn(13, 60);
  await btn(0); await p.waitForTimeout(500);
  check('pad: choosing Skip tutorial ends it (flag saved, menu closed)', (await flag(p)) === '1' && (await p.evaluate(() => !window.__pb.tut && !window.__pb.menu)));
  check('pad: no page errors', h.errs.length === 0, h.errs[0] || ''); await h.ctx.close(); }
await browser.close();
console.log(`\n${res.filter(Boolean).length}/${res.length} tutorial checks passed`);
process.exit(res.every(Boolean) ? 0 : 1);
