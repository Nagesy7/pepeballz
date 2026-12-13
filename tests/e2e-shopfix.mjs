// Playwright: Cosmetic Shop box fits the screen and does not overlap the daily / recent-runs HUD panel.
// Usage: node tests/e2e-shopfix.mjs [baseUrl] [shotDir]
import { chromium } from 'playwright'; import { mkdirSync } from 'node:fs';
const BASE = process.argv[2] || 'http://localhost:8123/', OUT = (process.argv[3] || '/tmp/pb-shopfix').replace(/\/?$/, '/'); mkdirSync(OUT, { recursive: true });
const res = []; const check = (n, c, x = '') => { res.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  ' + x : '')); };
const browser = await chromium.launch();
const SIZES = [[844, 390, true], [667, 375, true], [932, 430, true], [1280, 800, false]];
const act = (p, lbl) => p.evaluate((lbl) => { const m = window.__pb.menu; const it = m._items || m.items(); it[it.findIndex((x) => x.label === lbl || x.label.startsWith(lbl))].act(); }, lbl);
// menu box in CSS px
const boxCss = (p) => p.evaluate(() => { const g = window.__pb, c = document.getElementById('game'), b = g.menuBox; const k = c.clientWidth / (c.width / (c.width / c.height > 0 ? 1 : 1)); const s = c.width / c.clientWidth; // backing px per css px
  const scale = Math.max(1, Math.floor(Math.min(c.width, c.height) / 230)); const f = scale / s; const r = c.getBoundingClientRect();
  return { left: r.left + b.x * f, top: r.top + b.y * f, right: r.left + (b.x + b.w) * f, bottom: r.top + (b.y + b.h) * f, scroll: b.scroll, maxScroll: b.maxScroll, contentH: b.contentH, h: b.h }; });
for (const [w, h, mob] of SIZES) for (const from of ['title', 'play']) {
  const tag = `${w}x${h} ${from}`;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, ...(mob ? { deviceScaleFactor: 3, isMobile: true, hasTouch: true } : {}) });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE); await p.evaluate(() => { localStorage.clear(); localStorage.setItem('inu.tutorial.done', '1'); }); await p.reload();
  await p.waitForFunction(() => window.__pb && window.__pb.state === 'title', null, { timeout: 25000 }); await p.waitForTimeout(1000);
  if (from === 'play') { await p.evaluate(() => { const g = window.__pb; g.newGame(); g.dialog = null; g.pauseMenu(); }); await p.waitForTimeout(300); }
  await act(p, 'Pond Network'); await p.waitForTimeout(300); await act(p, 'Cosmetic Shop'); await p.waitForTimeout(700);
  check(tag + ': Cosmetic Shop open', (await p.evaluate(() => window.__pb.menu?.title)) === 'Cosmetic Shop');
  const b = await boxCss(p);
  check(tag + ': shop box fully on screen', b.left >= 0 && b.top >= 0 && b.right <= w + 0.5 && b.bottom <= h + 0.5, JSON.stringify({ l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom) }));
  const vault = await p.locator('#vaultLink').boundingBox();
  check(tag + ': shop box is below the gold Vault link (no overlap)', !vault || b.top >= vault.y + vault.height - 1, vault ? 'vault bottom ' + Math.round(vault.y + vault.height) + ', box top ' + Math.round(b.top) : 'no vault link');
  // HUD panels hidden while the shop is open. Title: the daily / recent-runs panel sits top-left (game 4..154 x 4..74).
  // Play: the LV/HP panel sits top-left. Compare that corner while the shop is open with the same corner after closing it.
  const corner = { x: 0, y: 0, width: Math.round(w * 0.17), height: Math.round(h * 0.3) };
  const openCorner = await p.screenshot({ clip: corner });
  const sub = await p.evaluate(() => { const b = window.__pb.menuBox; return { subLines: b.subLines, subBottom: b.subBottom, boxBottom: b.y + b.h, scroll: b.scroll, maxScroll: b.maxScroll }; });
  check(tag + ': bottom "incl. 2%" line is fully inside the shop box', sub.subLines >= 1 && sub.subBottom <= sub.boxBottom - 2, JSON.stringify(sub));
  await act(p, 'Back'); await p.waitForTimeout(500);
  check(tag + ': Back closes the shop to Pond Network', (await p.evaluate(() => window.__pb.menu?.title)) === 'Pond Network');
  await p.screenshot({ path: OUT + `${w}x${h}-${from}-after-close.png` });
  const closedCorner = await p.screenshot({ clip: corner });
  const diff = await p.evaluate(async ([a, b]) => { const load = async (d) => { const img = new Image(); img.src = 'data:image/png;base64,' + d; await img.decode(); const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
    const A = await load(a), B = await load(b); let n = 0; for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 60) n++; return n / (A.length / 4); }, [openCorner.toString('base64'), closedCorner.toString('base64')]);
  check(tag + ': HUD panel is hidden while the shop is open and restored after closing (corner pixels differ)', diff > 0.03, 'changed fraction ' + diff.toFixed(3));
  check(tag + ': no page errors', errs.length === 0, errs[0] || '');
  await ctx.close();
}
// scroll fallback: very short landscape (e.g. 844x300 with browser chrome) -> contents scroll; touch drag, wheel and selection keys all scroll.
for (const [w, h] of [[844, 300]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); await p.goto(BASE); await p.waitForFunction(() => window.__pb && window.__pb.state === 'title'); await p.waitForTimeout(800);
  await act(p, 'Pond Network'); await p.waitForTimeout(200); await act(p, 'Cosmetic Shop'); await p.waitForTimeout(600);
  const b0 = await p.evaluate(() => window.__pb.menuBox); console.log('scroll probe', w + 'x' + h, JSON.stringify(b0));
  await ctx.close();
}
await browser.close();
console.log(`\n${res.filter(Boolean).length}/${res.length} shop-fix checks passed`);
process.exit(res.every(Boolean) ? 0 : 1);
