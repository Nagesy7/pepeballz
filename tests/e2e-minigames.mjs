// Pond mini-games (Pondside Fishing + Pond-ball) end-to-end checks. Usage: node tests/e2e-minigames.mjs [baseUrl] [shotDir]
import { chromium } from 'playwright';
const BASE = process.argv[2] || 'http://127.0.0.1:8721/', OUT = (process.argv[3] || '/tmp/pb-mg') + '/';
import { mkdirSync } from 'node:fs'; mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0; const check = (n, ok, info = '') => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (info ? '  ' + info : '')); };
const DONE = (extra = {}) => JSON.stringify({ v: 1, t: 1700000000000, p: { level: 10, xp: 0, points: 0, stats: { str: 12, def: 9, vit: 10, enr: 9 }, hp: 200, energy: 150, inventory: { bone: 3 }, bones: 100, orbs: ['orb1', 'orb2', 'orb3', 'orb4', 'orb5'], wishes: 1, deaths: 0, playTime: 900, area: 'village', x: 16 * 16, y: 20 * 16, flags: { metElder: true, cateDown: true, pondRestored: true }, cosmetics: {}, ...extra } });
const b = await chromium.launch();
for (const [t, vp, opt] of [['desktop', { width: 1280, height: 800 }, {}], ['phone-landscape', { width: 844, height: 390 }, { deviceScaleFactor: 3, isMobile: true, hasTouch: true }]]) {
  if (process.argv[4] && process.argv[4] !== t) continue; const ph = t !== 'desktop'; const ctx = await b.newContext({ viewport: vp, ...opt }); const p = await ctx.newPage(); const E = (f, a) => p.evaluate(f, a); const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/_vercel|favicon/.test(m.text() + (m.location()?.url || ''))) errs.push('console ' + m.text()); });
  const shot = async (n) => { if (ph) await p.screenshot({ path: OUT + n }); };
  const boot = async (save) => { await p.goto(BASE); await E((s) => { localStorage.clear(); localStorage.setItem('inu.tutorial.done', '1'); if (s) localStorage.setItem('pepeballz.save.v1', s); }, save); await p.reload(); await p.waitForFunction(() => window.__pb && window.__pb.state === 'title'); await p.waitForTimeout(400); };
  const cont = async () => { await E(() => { const m = window.__pb.menu, it = (m._items || m.items()).find((x) => x.label === 'Continue'); it.act(); }); await p.waitForTimeout(700); await E(() => { window.__pb.dialog = null; window.__pb.cut = null; }); };
  const key = async (k, ms = 60) => { await p.keyboard.down(k); await p.waitForTimeout(ms); await p.keyboard.up(k); await p.waitForTimeout(60); };
  const tp = (x, y, dir) => E(([x, y, dir]) => { const g = window.__pb; for (const n of g.W.village.npcs) if (n.id === 'nori' || n.id === 'pebble') { n.x = n.hx = n.id === 'nori' ? 14.5 : 17.5; n.y = n.hy = n.id === 'nori' ? 26.5 : 21.5; n.tm = 1e9; n.moving = false; } g.pl.x = x * 16; g.pl.y = y * 16; g.pl.dir = dir; g.pl.kx = g.pl.ky = 0; }, [x, y, dir]);
  const st = () => E(() => { const g = window.__pb, m = g.mini; return { state: g.state, kind: m?.kind, phase: m?.phase, bones: g.p.bones, caught: g.MG.caughtCount(g.p), menu: g.menu?.title || null, dlg: !!g.dialog, last: window.__lastSay || '' }; });
  const talkTo = async () => { for (let i = 0; i < 14; i++) { if (!(await E(() => !!window.__pb.dialog))) { if (i) break; } await key('KeyJ', 50); await p.waitForTimeout(350); if (await E(() => !!window.__pb.menu)) break; } await p.waitForTimeout(250); };
  const talk = async () => { await key('KeyJ', 50); for (let i = 0; i < 12; i++) { await p.waitForTimeout(250); if (!(await E(() => !!window.__pb.dialog))) break; await key('KeyJ', 50); await key('KeyJ', 50); } await p.waitForTimeout(250); };
  // in-page bot that drives the real keyboard path: holds J (A) to keep the bobber in the green
  const installBot = () => E(() => { const g = window.__pb; let down = false; const k = (d) => { window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: 'KeyJ' })); down = d; };
    window.__bot = setInterval(() => { const m = g.mini; if (!m || m.phase !== 'reel') { if (down) k(false); return; } const f = m.f, want = f.m + f.mv * 0.22 < f.c; if (want !== down) k(want); }, 10); });
  const stopBot = () => E(() => { clearInterval(window.__bot); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ' })); });
  const setHook = (pos) => E((pos) => { const m = window.__pb.mini; m.ht = pos / 0.85 + (Math.floor(m.ht / 2.353) * 2.353); }, pos);
  const fishOnce = async (spot, pos, wait = 14000) => { await E(([s]) => window.__pb.startFish(s), [spot]); await p.waitForFunction(() => window.__pb.mini?.phase === 'hook', null, { timeout: 8000 });
    await E((pos) => { const m = window.__pb.mini; m.ht = pos / 0.85; }, pos); await p.keyboard.down('KeyJ'); await p.waitForTimeout(40); await p.keyboard.up('KeyJ');
    const tier = await E(() => window.__pb.mini.tier); if (tier) { await installBot(); await p.waitForFunction(() => window.__pb.mini?.phase === 'result', null, { timeout: wait }); await stopBot(); } else await p.waitForFunction(() => window.__pb.mini?.phase === 'result', null, { timeout: 3000 });
    return E(() => ({ res: window.__pb.mini.res, tier: window.__pb.mini.tier })); };
  const back = async () => { await p.waitForTimeout(600); await key('KeyJ', 50); await p.waitForTimeout(200); };

  // 1. locked until Chapter 1 is done; old save migrates
  await boot(null); await E(() => { const g = window.__pb; g.menu = null; g.newGame(); g.dialog = null; }); await p.waitForTimeout(300);
  let s = await E(() => { const g = window.__pb; return { ok: g.mgOk(), marks: g.Q.mapMarkers(g.p).filter((m) => m.npc === 'nori' || m.npc === 'pebble').length, line: g.Q.logLines(g.p).some((l) => /^Pond fun/.test(l)), mini: g.p.mini }; });
  check(t + ': fresh story save: pond mini-games locked, no markers, no log line', !s.ok && s.marks === 0 && !s.line && s.mini && Object.keys(s.mini.fish).length === 0, JSON.stringify(s));
  await tp(14.5, 25.2, 0); await talk(); s = await st(); check(t + ': Angler Nori says come back later while locked', s.menu === null);
  const OLD = JSON.parse(DONE()); delete OLD.p.mini; await boot(JSON.stringify(OLD)); await cont();
  s = await E(() => { const g = window.__pb; return { mini: g.p.mini, ok: g.mgOk() }; });
  check(t + ': old Chapter-1 save (no mini data) migrates to an empty journal and unlocks', s.ok && s.mini.v === 1 && Object.keys(s.mini.fish).length === 0 && s.mini.pb.best === 0);

  // 2. entry points: villagers at the pond, map markers, quest log
  s = await E(() => { const g = window.__pb, n = g.W.village.npcs; const mk = g.Q.mapMarkers(g.p).filter((m) => m.npc === 'nori' || m.npc === 'pebble'); return { nori: !!n.find((x) => x.id === 'nori'), pebble: !!n.find((x) => x.id === 'pebble'), mk: mk.map((m) => m.label + ':' + m.kind), line: g.Q.logLines(g.p).find((l) => /^Pond fun/.test(l)), mark: g.Q.npcMarker(g.p, 'nori') }; });
  check(t + ': Nori + Pebble stand by the pond; "?" markers; map entries; Quest Log line', s.nori && s.pebble && s.mk.length === 2 && s.mk.every((m) => /:new$/.test(m)) && s.mark === 'new' && /0\/9/.test(s.line), JSON.stringify(s));
  await E(() => window.__pb.questMap()); await p.waitForTimeout(250); const mv = await E(() => window.__pb.mapView?.markers.map((m) => m.label) || []); check(t + ': World Map shows Fishing + Pond-ball', mv.includes('Fishing') && mv.includes('Pond-ball'), mv.join(','));
  await E(() => { const g = window.__pb; g.menu = null; g.questLog(); }); await p.waitForTimeout(250); const qi = await E(() => (window.__pb.menu._items || window.__pb.menu.items()).map((x) => x.label)); check(t + ': Quest Log lists the fish journal + Pond-ball best', qi.some((x) => /^Fish journal: 0\/9/.test(x)) && qi.some((x) => /^Pond-ball best: 0/.test(x)), qi.join('|'));
  await E(() => { window.__pb.menu = null; }); await tp(14.5, 25.4, 0); await E(() => { const g = window.__pb; g.banner = null; g.toast = null; }); await p.waitForTimeout(300); await shot('01-fishing-entry.png'); await key('KeyJ', 50); await p.waitForTimeout(1500); await shot('01c-fishing-dialog.png');
  await talkTo(); s = await st(); check(t + ': talking to Nori opens the Pondside Fishing spot menu', s.menu === 'Pondside Fishing', JSON.stringify(s)); await shot('01b-fishing-menu.png');
  await E(() => { window.__pb.menu = null; });

  // 3. fishing: skill decides the fish (hook tier -> fish), nothing random
  const base = (await st()).bones; let r = await fishOnce('shallows', 0.5);
  check(t + ': perfect hook + steady reel at the Shallows lands Sunbeam Perch (tier 3), +20 bones first time', r.tier === 3 && r.res.kind === 'catch' && r.res.fish.id === 'sunbeam_perch' && r.res.first && r.res.bones === 20, JSON.stringify(r.res).slice(0, 120));
  await shot('02b-fish-result.png'); await back(); s = await st(); check(t + ': bones paid once, back at the spot menu', s.bones === base + 20 && s.menu === 'Pondside Fishing', JSON.stringify(s)); await E(() => { window.__pb.menu = null; });
  r = await fishOnce('shallows', 0.5); s = await st(); check(t + ': same fish again pays no bones (first catch only)', r.res.kind === 'catch' && !r.res.first && s.bones === base + 20); await back(); await E(() => { window.__pb.menu = null; });
  r = await fishOnce('shallows', 0.5 - 0.1); check(t + ': great hook (tier 2) -> Reed Darter', r.tier === 2 && r.res.fish.id === 'reed_darter' && r.res.bones === 10); await back(); await E(() => { window.__pb.menu = null; });
  r = await fishOnce('shallows', 0.5 - 0.22); check(t + ': good hook (tier 1) -> Pebble Minnow', r.tier === 1 && r.res.fish.id === 'pebble_minnow' && r.res.bones === 5); await back(); await E(() => { window.__pb.menu = null; });
  r = await fishOnce('shallows', 0.05); check(t + ': a mistimed hook gets nothing and costs nothing', r.tier === 0 && r.res.kind === 'miss' && (await st()).caught === 3); await back(); await E(() => { window.__pb.menu = null; });
  // idle reel fails
  await E(() => window.__pb.startFish('pads')); await p.waitForFunction(() => window.__pb.mini?.phase === 'hook', null, { timeout: 8000 }); await E(() => { window.__pb.mini.ht = 0.5 / 0.85; }); await key('KeyJ', 40);
  await p.waitForFunction(() => window.__pb.mini?.phase === 'result', null, { timeout: 15000 }); check(t + ': never holding the line loses the fish (no free catches)', (await E(() => window.__pb.mini.res.kind)) === 'miss'); await back(); await E(() => { window.__pb.menu = null; });
  // mid-catch screenshot
  await E(() => window.__pb.startFish('pads')); await p.waitForFunction(() => window.__pb.mini?.phase === 'hook', null, { timeout: 8000 }); await E(() => { window.__pb.mini.ht = 0.5 / 0.85; }); await key('KeyJ', 40); await installBot(); await p.waitForFunction(() => window.__pb.mini?.phase === 'reel' && window.__pb.mini.f.t > 0.9, null, { timeout: 8000 });
  await shot('02-fishing-bar.png'); const ui = await E(() => { const g = window.__pb, c = document.getElementById('game').getBoundingClientRect(), st = document.getElementById('stick'), btns = [...document.querySelectorAll('#btns .b')].filter((x) => getComputedStyle(x).display !== 'none'); const k = (innerWidth <= innerHeight) ? 1 : 1; return { x0: g.mini && 0, st: st && getComputedStyle(st).display !== 'none' ? st.getBoundingClientRect().right : 0, bl: Math.min(...btns.map((x) => x.getBoundingClientRect().left), 1e9) }; });
  await p.waitForFunction(() => window.__pb.mini?.phase === 'result', null, { timeout: 15000 }); await stopBot(); await back(); await E(() => { window.__pb.menu = null; });
  // every fish, every spot (plays all nine) -> journal full
  for (const [spot, pos] of [['shallows', 0.5], ['pads', 0.5], ['pads', 0.4], ['pads', 0.28], ['deep', 0.5], ['deep', 0.4], ['deep', 0.28]]) { r = await fishOnce(spot, pos); await back(); await E(() => { window.__pb.menu = null; }); }
  s = await E(() => { const g = window.__pb; return { n: g.MG.caughtCount(g.p), names: g.MG.FISH.map((f) => !!g.p.mini.fish[f.id]).every(Boolean), bones: g.p.bones, ls: JSON.parse(localStorage.getItem('pepeballz.save.v1')).p.mini }; });
  check(t + ': all 9 fish caught: journal 9/9, 105 bones total, saved', s.n === 9 && s.names && s.bones === 100 + 105 && Object.keys(s.ls.fish).length === 9, JSON.stringify(s.bones));
  await E(() => window.__pb.openJournal('fish')); await p.waitForTimeout(300); await shot('03-fish-journal.png'); await key('KeyJ', 50); await p.waitForTimeout(300); s = await st(); check(t + ': journal closes back to the spot menu', s.menu === 'Pondside Fishing' && s.state === 'play'); await E(() => { window.__pb.menu = null; });
  // assist + mute
  await E(() => { const g = window.__pb; g.settings.assist = true; g.startFish('deep'); }); const fa = await E(() => ({ a: window.__pb.mini.assist })); await p.waitForFunction(() => window.__pb.mini?.phase === 'hook', null, { timeout: 8000 });
  await E(() => { window.__pb.mini.ht = 0.5 / 0.85 - 0.12 / 0.85 * 0.62 / 0.85 * 0; }); const hk = await E(() => ({ w: window.__pb.MG.hookTier(0.5 - 0.07, true), n: window.__pb.MG.hookTier(0.5 - 0.07, false) }));
  const fd = await E(() => { const g = window.__pb, f = g.MG.FISH[8]; return [g.MG.fightStart(f, true).hw / f.hw, g.MG.fightStart(f, false).hw / f.hw]; });
  check(t + ': Assist widens the hook window and the green zone', fa.a && hk.w === 3 && hk.n === 2 && fd[0] > 1.3 && fd[1] === 1, JSON.stringify([hk, fd]));
  await E(() => { const g = window.__pb; g.settings.assist = false; g.leaveMini(); g.menu = null; g.setMuted(true); g.startFish('deep'); }); await p.waitForTimeout(200); check(t + ': fishing runs with sound muted', await E(() => window.__pb.Audio8.muted && window.__pb.mini.kind === 'fish')); await E(() => { const g = window.__pb; g.leaveMini(); g.menu = null; g.setMuted(false); });

  // 4. Pond-ball
  await tp(17.5, 22.6, 1); await p.waitForTimeout(250); await shot('04-pondball-entry.png'); await talkTo(); s = await st(); check(t + ': Coach Pebble opens the Pond-ball menu', s.menu === 'Pond-ball', JSON.stringify(s)); await E(() => { window.__pb.menu = null; });
  await E(() => window.__pb.startBall()); await p.waitForTimeout(500); await shot('05-pondball-ready.png'); await key('KeyJ', 60);
  await E(() => { const g = window.__pb; let dir = 0; const k = (code, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code })); window.__pbBot = setInterval(() => { const m = g.mini; if (!m || m.phase !== 'play') return; const s = m.s, e = s.x - s.pad, want = Math.abs(e) < 2 ? 0 : Math.sign(e); if (want !== dir) { if (dir) k(dir < 0 ? 'ArrowLeft' : 'ArrowRight', false); if (want) k(want < 0 ? 'ArrowLeft' : 'ArrowRight', true); dir = want; } }, 8); });
  await p.waitForTimeout(6500); s = await E(() => { const m = window.__pb.mini; return { phase: m.phase, score: m.s.score, bounces: m.s.bounces, left: m.s.left }; });
  check(t + ': Pond-ball plays: pad follows the stick/keys, bounces score points, timer runs', s.phase === 'play' && s.bounces >= 3 && s.score >= 3 && s.left < 40, JSON.stringify(s)); await shot('05b-pondball-game.png');
  await E(() => { const m = window.__pb.mini; m.s.score = 50; m.s.t = 44.9; }); await p.waitForFunction(() => window.__pb.mini?.phase === 'result', null, { timeout: 6000 }); await E(() => { clearInterval(window.__pbBot); for (const c of ['ArrowLeft', 'ArrowRight']) window.dispatchEvent(new KeyboardEvent('keyup', { code: c })); }); await p.waitForTimeout(700); await shot('06-pondball-result.png');
  s = await E(() => { const g = window.__pb, r = g.mini.res; return { r, best: g.MG.best(g.p), bones: g.p.bones }; }); check(t + ': result: new best + Bronze + Silver lily bones (10 + 20), once', s.r.newBest && s.r.got.map((x) => x.id).join() === 'bronze,silver' && s.r.bones === 30 && s.best >= 50, JSON.stringify(s.r.got.map((x) => x.id)));
  await key('KeyJ', 50); await p.waitForTimeout(250); await E(() => { window.__pb.menu = null; });
  await E(() => { const g = window.__pb; g.startBall(); const m = g.mini; m.phase = 'play'; m.s.score = 50; m.s.t = 44.95; }); await p.waitForFunction(() => window.__pb.mini?.phase === 'result', null, { timeout: 6000 }); s = await E(() => window.__pb.mini.res);
  check(t + ': same milestones pay nothing the second time; best is local only', s.got.length === 0 && s.bones === 0 && !s.newBest); await E(() => { window.__pb.leaveMini(); window.__pb.menu = null; });
  await p.reload(); await p.waitForFunction(() => window.__pb && window.__pb.state === 'title'); await cont(); check(t + ': best score + journal survive a reload (local save)', await E(() => window.__pb.MG.best(window.__pb.p) >= 50 && window.__pb.MG.caughtCount(window.__pb.p) === 9));
  // assist + prize modes
  await E(() => { const g = window.__pb; g.settings.assist = true; g.startBall(); }); check(t + ': Pond-ball respects Assist (wider pad, softer gravity)', await E(() => { const s = window.__pb.mini.s; return s.assist && s.padW > 30 && s.g < 150; })); await E(() => { const g = window.__pb; g.settings.assist = false; g.leaveMini(); g.menu = null; });
  await E(() => window.__pb.startRun('rush')); await p.waitForTimeout(400); check(t + ': not available in Boss Rush (story only)', await E(() => !window.__pb.mgOk() && window.__pb.mode === 'rush'));
  check(t + ': no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await ctx.close();
}
await b.close(); console.log('exit ' + (fail ? 1 : 0) + ' pass=' + pass + ' fail=' + fail); process.exit(fail ? 1 : 0);
