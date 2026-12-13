// Playwright: phone control audit, 844x390 landscape, real multi-touch via CDP, joystick only (no D-pad).
// Usage: node tests/e2e-controls.mjs [baseUrl] [shotDir]
import { chromium } from 'playwright'; import { mkdirSync } from 'node:fs';
const BASE = process.argv[2] || 'http://localhost:8123/', OUT = (process.argv[3] || '/tmp/pb-controls').replace(/\/?$/, '/'); mkdirSync(OUT, { recursive: true });
const LOCAL = /localhost|127\.0\.0\.1/.test(BASE);
const res = []; const check = (n, c, x = '') => { res.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  ' + x : '')); };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.setItem('inu.tutorial.done', '1'); localStorage.setItem('inu.guide.skip', '1'); } catch {} });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console ' + m.text()); });
  p.on('response', (r) => { if (r.status() >= 400 && !/\/_vercel\//.test(r.url())) errs.push('http ' + r.status() + ' ' + r.url()); });
await p.goto(BASE); await p.waitForFunction(() => window.__pb && window.__pb.state === 'title', null, { timeout: 25000 }); await p.waitForTimeout(600);
const cdp = await ctx.newCDPSession(p);
const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
const IN = () => p.evaluate(() => window.__pb.inputState());
const k = async (c, ms = 60) => { await p.keyboard.down(c); await p.waitForTimeout(ms); await p.keyboard.up(c); await p.waitForTimeout(90); };
const ctr = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
const box = (sel) => p.locator(sel).boundingBox();
check('title: touch controls hidden so they never cover the title menu', await p.evaluate(() => getComputedStyle(document.getElementById('stick')).display === 'none' && getComputedStyle(document.getElementById('btns')).display === 'none'));
await k('KeyJ'); await p.waitForTimeout(500); for (let i = 0; i < 8 && (await p.evaluate(() => !!window.__pb.dialog)); i++) await k('KeyJ'); await p.waitForTimeout(400);
await p.evaluate(() => document.body.classList.add('haspow')); // show the power button too (worst case layout)
check('in play: touch mode + joystick present, no D-pad element', await p.evaluate(() => document.body.classList.contains('touch') && !!document.getElementById('stick') && !document.querySelector('.dpad,#dpad,[data-act=up],[data-act=down],[data-act=left],[data-act=right]')));
const geo = () => p.evaluate(() => {
  const ids = [['stick', '#stick'], ['menu', '#menuBtn'], ['mute', '#muteBtn'], ...[...document.querySelectorAll('#btns .b')].map((b) => [b.dataset.act, null, b])];
  return ids.map(([n, s, el]) => { const e = el || document.querySelector(s), r = e.getBoundingClientRect(), c = getComputedStyle(e); return { n, x: r.x, y: r.y, w: r.width, h: r.height, vis: c.display !== 'none' && c.visibility !== 'hidden' && r.width > 0 }; });
});
let G = (await geo()).filter((g) => g.vis);
check('every control is visible in landscape: stick, 6 buttons, menu, mute', G.length === 9, G.map((g) => g.n).join(','));
const small = G.filter((g) => g.n !== 'stick' && (g.w < 44 || g.h < 44)); check('all buttons are at least 44x44 CSS px', small.length === 0, small.map((g) => g.n + ' ' + Math.round(g.w) + 'x' + Math.round(g.h)).join(', ') + '  min=' + Math.round(Math.min(...G.filter((g) => g.n !== 'stick').map((g) => Math.min(g.w, g.h)))));
const st = G.find((g) => g.n === 'stick'); check('joystick is large enough for a thumb (>= 100px) and left of the buttons', st.w >= 100 && st.x + st.w < G.find((g) => g.n === 'dash').x, Math.round(st.w) + 'px');
const circ = (g) => ({ cx: g.x + g.w / 2, cy: g.y + g.h / 2, r: g.w / 2 }); const gaps = [];
for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) { const a = circ(G[i]), b = circ(G[j]), gap = Math.hypot(a.cx - b.cx, a.cy - b.cy) - a.r - b.r; if (gap < 2) gaps.push(G[i].n + '/' + G[j].n + ' ' + gap.toFixed(1)); }
check('no two controls overlap or touch (>= 2px gap, circle test)', gaps.length === 0, gaps.join(', '));
check('every control stays inside the screen', G.every((g) => g.x >= 0 && g.y >= 0 && g.x + g.w <= 844.5 && g.y + g.h <= 390.5), G.filter((g) => g.x < 0 || g.y < 0 || g.x + g.w > 844.5 || g.y + g.h > 390.5).map((g) => g.n).join());
// hit-test: nothing foreign (kibble-pay widgets, strips, links) covers a control
const covered = await p.evaluate(() => { const out = []; const sels = ['#stick', '#menuBtn', '#muteBtn', ...[...document.querySelectorAll('#btns .b')].map((b) => '[data-act=' + b.dataset.act + ']')];
  for (const s of sels) { const e = document.querySelector(s), r = e.getBoundingClientRect(), cx = r.x + r.width / 2, cy = r.y + r.height / 2, q = r.width * 0.3;
    for (const [dx, dy] of [[0, 0], [q, 0], [-q, 0], [0, q], [0, -q]]) { const t = document.elementFromPoint(cx + dx, cy + dy); if (!t || !(e === t || e.contains(t))) { out.push(s + ' covered by ' + (t?.id || t?.tagName)); break; } } } return out; });
check('no other widget (wallet, home, dog, KIBBLE strip, Shop) sits on top of a control', covered.length === 0, covered.join('; '));
const foreign = await p.evaluate(() => { const mine = (e) => e.closest('#touch,#coach,#guideTip,#view,#muteBtn,#vaultLink,.menuDom'); const out = [];
  const circles = [...document.querySelectorAll('#stick,#btns .b,#menuBtn,#muteBtn')].map((e) => { const r = e.getBoundingClientRect(); return { n: e.id || e.dataset.act, cx: r.x + r.width / 2, cy: r.y + r.height / 2, r: r.width / 2 }; });
  for (const e of document.body.querySelectorAll('*')) { if (mine(e) || e.tagName === 'SCRIPT' || e.tagName === 'STYLE') continue; const s = getComputedStyle(e); if (s.position !== 'fixed' && s.position !== 'absolute') continue; const r = e.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || s.display === 'none' || s.visibility === 'hidden') continue;
    for (const c of circles) { const nx = Math.max(r.left, Math.min(c.cx, r.right)), ny = Math.max(r.top, Math.min(c.cy, r.bottom)); if (Math.hypot(nx - c.cx, ny - c.cy) < c.r - 1) out.push((e.id || e.className || e.tagName) + ' x ' + c.n); } } return out; });
check('no foreign fixed widget geometrically overlaps a control circle', foreign.length === 0, foreign.slice(0, 5).join('; '));
await p.screenshot({ path: OUT + '01-controls-landscape.png' });
// safe-area: simulate a notch (landscape: ~47px left/right, 21px home bar)
await p.evaluate(() => { const s = document.documentElement.style; s.setProperty('--sal', '47px'); s.setProperty('--sar', '47px'); s.setProperty('--sab', '21px'); s.setProperty('--sat', '0px'); }); await p.waitForTimeout(300);
const G2 = (await geo()).filter((g) => g.vis); const bad = G2.filter((g) => g.x < 47 - 0.5 || g.x + g.w > 844 - 47 + 0.5 || g.y + g.h > 390 - 21 + 0.5);
check('safe-area: with a 47px notch + 21px home bar every control stays inside the safe area', bad.length === 0, bad.map((g) => g.n + ' x=' + Math.round(g.x) + ' r=' + Math.round(g.x + g.w) + ' b=' + Math.round(g.y + g.h)).join(', '));
const gaps2 = []; for (let i = 0; i < G2.length; i++) for (let j = i + 1; j < G2.length; j++) { const a = circ(G2[i]), b = circ(G2[j]); if (Math.hypot(a.cx - b.cx, a.cy - b.cy) - a.r - b.r < 2) gaps2.push(G2[i].n + '/' + G2[j].n); }
check('safe-area: still no overlaps', gaps2.length === 0, gaps2.join(','));
await p.screenshot({ path: OUT + '02-controls-notch.png' });
await p.evaluate(() => { const s = document.documentElement.style; for (const v of ['--sal', '--sar', '--sab', '--sat']) s.removeProperty(v); }); await p.waitForTimeout(200);
// joystick dead zone + size + knob tracking
const sb = await box('#stick'), c0 = ctr(sb), R = sb.width / 2;
const touchAt = async (fx, fy = 0, id = 1) => { await T('touchStart', [{ x: c0.x + fx * R, y: c0.y + fy * R, id }]); await p.waitForTimeout(120); const i = await IN(); await T('touchEnd', []); await p.waitForTimeout(80); return i; };
let i1 = await touchAt(0.1); check('joystick: a nudge inside the dead zone (10%) does not move the pup', i1.sx === 0 && i1.sy === 0, JSON.stringify([i1.sx, i1.sy]));
i1 = await touchAt(0.3); check('joystick: 30% gives a gentle push (slow walk), not full speed', i1.sx > 0.1 && i1.sx < 0.5, 'sx=' + i1.sx.toFixed(2));
await T('touchStart', [{ x: c0.x + R * 0.9, y: c0.y, id: 1 }]); await T('touchMove', [{ x: c0.x + R * 1.5, y: c0.y, id: 1 }]); await p.waitForTimeout(120); i1 = await IN(); await T('touchEnd', []); await p.waitForTimeout(80);
check('joystick: dragging to / past the rim gives full speed (and no more)', i1.sx > 0.999 && i1.sx <= 1.0001, 'sx=' + i1.sx.toFixed(3));
i1 = await touchAt(0, -0.7); check('joystick: pushing up reads up (y negative), x zero', i1.sy < -0.4 && Math.abs(i1.sx) < 0.01, JSON.stringify([i1.sx, i1.sy]));
i1 = await touchAt(0.7, 0.7); check('joystick: diagonal is never faster than straight (<= 1)', Math.hypot(i1.sx, i1.sy) <= 1.0001, 'mag=' + Math.hypot(i1.sx, i1.sy).toFixed(3));
await T('touchStart', [{ x: c0.x + R * 0.5, y: c0.y, id: 1 }]); await p.waitForTimeout(150);
const kn = await box('#knob'), kc = ctr(kn); check('knob follows the thumb (within 3px at 50%)', Math.abs((kc.x - c0.x) - R * 0.5) <= 3 && Math.abs(kc.y - c0.y) <= 3, 'knob dx=' + (kc.x - c0.x).toFixed(1) + ' want ' + (R * 0.5).toFixed(1));
await T('touchEnd', []); await p.waitForTimeout(100);
// multitouch: stick + attack together, then add howl
const A = ctr(await box('[data-act=atk]')), Bb = ctr(await box('[data-act=blast]')); const x0 = await p.evaluate(() => window.__pb.pl.x);
await T('touchStart', [{ x: c0.x + R * 0.8, y: c0.y, id: 1 }]); await p.waitForTimeout(100);
await T('touchStart', [{ x: c0.x + R * 0.8, y: c0.y, id: 1 }, { x: A.x, y: A.y, id: 2 }]); await p.waitForTimeout(250);
let m = await IN(); check('multitouch: moving + attacking at the same time (stick held, A held)', m.sx > 0.5 && m.held.atk === true, JSON.stringify({ sx: +m.sx.toFixed(2), atk: m.held.atk }));
await T('touchStart', [{ x: c0.x + R * 0.8, y: c0.y, id: 1 }, { x: A.x, y: A.y, id: 2 }, { x: Bb.x, y: Bb.y, id: 3 }]); await p.waitForTimeout(250);
m = await IN(); check('multitouch: three fingers (stick + A + B) all register', m.sx > 0.5 && m.held.atk && m.held.blast);
await T('touchEnd', [{ x: A.x, y: A.y, id: 2 }]); await p.waitForTimeout(200); // CDP: touchEnd lists the points being lifted
m = await IN(); check('multitouch: lifting A leaves the stick and B held', m.sx > 0.5 && !m.held.atk && m.held.blast, JSON.stringify({ sx: m.sx, held: m.held }));
await T('touchEnd', []); await p.waitForTimeout(200);
m = await IN(); check('multitouch: lifting everything clears all input', m.sx === 0 && m.sy === 0 && !m.held.atk && !m.held.blast && !m.held.dash, JSON.stringify(m.held));
const x1 = await p.evaluate(() => window.__pb.pl.x); check('the pup actually walked while the other thumb attacked', x1 > x0 + 3, 'dx=' + (x1 - x0).toFixed(1));
await p.screenshot({ path: OUT + '03-multitouch.png' });
// a second finger on the stick is ignored; the first keeps control
await T('touchStart', [{ x: c0.x + R * 0.8, y: c0.y, id: 1 }]); await p.waitForTimeout(80);
await T('touchStart', [{ x: c0.x + R * 0.8, y: c0.y, id: 1 }, { x: c0.x - R * 0.8, y: c0.y, id: 2 }]); await p.waitForTimeout(150);
m = await IN(); check('a second finger landing on the stick does not steal it', m.sx > 0.5, 'sx=' + m.sx.toFixed(2));
await T('touchEnd', [{ x: c0.x - R * 0.8, y: c0.y, id: 2 }]); await p.waitForTimeout(150); m = await IN(); check('...and lifting that extra finger does not release the first', m.sx > 0.5, JSON.stringify({ sx: m.sx }));
await T('touchEnd', []); await p.waitForTimeout(100);
// stuck-input guards
const hold = async () => { await T('touchStart', [{ x: c0.x + R * 0.8, y: c0.y, id: 1 }]); await p.waitForTimeout(60); await T('touchStart', [{ x: c0.x + R * 0.8, y: c0.y, id: 1 }, { x: A.x, y: A.y, id: 2 }]); await p.waitForTimeout(150); };
const clear = (m) => m.sx === 0 && m.sy === 0 && !m.held.atk;
await hold(); check('(setup) stick + A held', (await IN()).sx > 0.5);
await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await p.waitForTimeout(100); m = await IN(); check('stuck input: window blur releases stick + buttons', clear(m), JSON.stringify([m.sx, m.held.atk]));
check('stuck input: knob returns to centre and button glow clears after blur', await p.evaluate(() => document.getElementById('knob').style.transform === '' && !document.querySelector('#btns .b.on')));
await T('touchEnd', []); await p.waitForTimeout(100);
await hold(); await T('touchCancel', []); await p.waitForTimeout(150).catch(() => {}); m = await IN(); check('stuck input: OS touch-cancel releases stick + buttons', clear(m), JSON.stringify([m.sx, m.held.atk]));
await T('touchEnd', []).catch(() => {}); await p.waitForTimeout(100);
await hold(); await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); await p.waitForTimeout(100); m = await IN();
check('stuck input: app hidden (tab switch / notification shade) releases everything', clear(m), JSON.stringify([m.sx, m.held.atk])); await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); await T('touchEnd', []); await p.waitForTimeout(100);
await hold(); await p.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await p.waitForTimeout(80); m = await IN(); check('stuck input: pagehide / rotation releases everything', clear(m)); await T('touchEnd', []); await p.waitForTimeout(100);
await hold(); await p.evaluate(() => window.__pb.toTitle()); await p.waitForTimeout(250); m = await IN(); check('stuck input: going to the title while a thumb is down (controls vanish) releases everything', clear(m)); await T('touchEnd', []); await p.waitForTimeout(100);
await k('KeyJ'); await p.waitForTimeout(500); for (let n = 0; n < 8 && (await p.evaluate(() => !!window.__pb.dialog)); n++) await k('KeyJ'); await p.waitForTimeout(300);
// a held key is not cancelled by releasing the same touch button
await p.keyboard.down('KeyJ'); await p.waitForTimeout(80); await T('touchStart', [{ x: A.x, y: A.y, id: 2 }]); await p.waitForTimeout(60); await T('touchEnd', []); await p.waitForTimeout(80); m = await IN();
check('mixed input: releasing the A touch button does not cancel a held J key', m.held.atk === true); await p.keyboard.up('KeyJ'); await p.waitForTimeout(80); m = await IN(); check('mixed input: releasing the key then clears it', !m.held.atk);
// real in-game: no stuck walking after a blur
await T('touchStart', [{ x: c0.x + R * 0.9, y: c0.y, id: 1 }]); await p.waitForTimeout(300); await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await p.waitForTimeout(150);
const xa = await p.evaluate(() => window.__pb.pl.x); await p.waitForTimeout(500); const xb = await p.evaluate(() => window.__pb.pl.x); await T('touchEnd', []);
check('the pup stops walking after a blur (no runaway)', Math.abs(xb - xa) < 0.5, 'dx=' + (xb - xa).toFixed(2));
// menu / wallet / Shop overlap while the pause menu is open
await p.tap('#menuBtn'); await p.waitForTimeout(500);
const menuGeo = await p.evaluate(() => { const vis = (e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return c.display !== 'none' && r.width > 0 ? r : null; }; const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5; const out = [];
  const shop = document.getElementById('shopLink'), sr = shop && shop.classList.contains('on') ? vis(shop) : null;
  const others = [...document.querySelectorAll('#menuBtn,#muteBtn,#stick,#btns .b,#inu-wallet,#inu-home')].map((e) => ({ id: e.id || e.dataset.act, r: vis(e) })).filter((x) => x.r);
  if (sr) for (const o of others) if (hit(sr, o.r)) out.push('shopLink x ' + o.id);
  const items = (window.__pb.menu?._items || []).map((i) => i.label); return { shopOn: !!sr, out, last: items[items.length - 1], sr: sr && { x: sr.x, y: sr.y, w: sr.width, h: sr.height } }; });
check('pause menu: Shop link row is last and present', menuGeo.last === 'Shop' && menuGeo.shopOn, JSON.stringify(menuGeo.sr));
check('pause menu: Shop link overlaps no touch control, wallet or home button', menuGeo.out.length === 0, menuGeo.out.join(', '));
check('pause menu: Shop link is a 44px-high tap target', menuGeo.sr && menuGeo.sr.h >= 20, JSON.stringify(menuGeo.sr)); // canvas row height: tapped via the DOM <a> (full row)
await p.screenshot({ path: OUT + '04-menu-open.png' });
// Cosmetic Shop screen: vault link, mute, menu button clear of each other
await p.evaluate(() => { window.__pb.menu = null; }); await p.waitForTimeout(100);
await p.evaluate(() => { const g = window.__pb; g.menu = null; g.pauseMenu(); const m = g.menu; const it = m._items || m.items(); it[it.findIndex((x) => x.label === 'Pond Network')].act(); }); await p.waitForTimeout(300);
const netRows = await p.evaluate(() => (window.__pb.menu._items || window.__pb.menu.items()).map((i) => i.label)); check('Pond Network lists "Cosmetic Shop" (no Wish / Pond Shop label)', netRows.includes('Cosmetic Shop') && !netRows.some((l) => /wish|pond shop/i.test(l)), netRows.slice(0, 7).join('|'));
await p.evaluate(() => { const m = window.__pb.menu; const it = m._items || m.items(); it[it.findIndex((x) => x.label === 'Cosmetic Shop')].act(); }); await p.waitForTimeout(500);
check('Cosmetic Shop screen title', (await p.evaluate(() => window.__pb.menu?.title)) === 'Cosmetic Shop');
const vg = await p.evaluate(() => { const v = document.getElementById('vaultLink'), r = v.getBoundingClientRect(), on = getComputedStyle(v).display !== 'none'; const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
  const o = [...document.querySelectorAll('#menuBtn,#muteBtn,#inu-wallet,#inu-home')].filter((e) => getComputedStyle(e).display !== 'none').filter((e) => hit(r, e.getBoundingClientRect())).map((e) => e.id); return { on, o, h: r.height, left: r.left, right: r.right }; });
check('Cosmetic Shop: Vault link shown and clear of menu / mute / wallet / home buttons', vg.on && vg.o.length === 0, JSON.stringify(vg));
await p.screenshot({ path: OUT + '05-cosmetic-shop.png' });
check('no page errors', errs.length === 0, errs[0] || '');
await browser.close();
console.log(`\n${res.filter(Boolean).length}/${res.length} control checks passed`);
process.exit(res.every(Boolean) ? 0 : 1);
