// Chapter 2 (Reedwater Marsh, Lilyroot Grotto, Cattail Hook, Reedclaws, Grumblesnap) end-to-end checks. Usage: node tests/e2e-chapter2.mjs [baseUrl] [shotDir]
import { chromium } from 'playwright';
const BASE = process.argv[2] || 'http://127.0.0.1:8721/', OUT = (process.argv[3] || '/tmp/pb-ch2') + '/';
import { mkdirSync } from 'node:fs'; mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0; const check = (n, ok, info = '') => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (info ? '  ' + info : '')); };
const CH1_DONE = JSON.stringify({ v: 1, t: 1700000000000, p: { level: 10, xp: 0, points: 0, stats: { str: 12, def: 9, vit: 10, enr: 9 }, hp: 200, energy: 150, inventory: { bone: 3, tea: 2 }, bones: 120, orbs: ['orb1', 'orb2', 'orb3', 'orb4', 'orb5'], wishes: 1, deaths: 0, playTime: 900, area: 'village', x: 20 * 16, y: 18 * 16, flags: { metElder: true, cateDown: true, pondRestored: true, got_orb2: true }, cosmetics: { owned: [], aura: 'gold', beam: 'cyan', outfit: 'hoodie', title: '' } } });
const CH1_OPEN_IN_MARSH = JSON.stringify({ v: 1, t: 1700000000000, p: { level: 3, xp: 0, points: 0, stats: { str: 6, def: 5, vit: 6, enr: 5 }, hp: 90, energy: 80, inventory: {}, bones: 5, orbs: ['orb1'], flags: { metElder: true }, area: 'marsh', x: 300, y: 240, cosmetics: {} } });
const b = await chromium.launch();
for (const [t, vp, opt] of [['desktop', { width: 1280, height: 800 }, {}], ['phone-landscape', { width: 844, height: 390 }, { deviceScaleFactor: 3, isMobile: true, hasTouch: true }]]) {
  const ctx = await b.newContext({ viewport: vp, ...opt }); const p = await ctx.newPage(); const E = (f, a) => p.evaluate(f, a); const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/_vercel|favicon/.test(m.text() + (m.location()?.url || ''))) errs.push('console ' + m.text()); });
  const key = async (k, ms = 70) => { await p.keyboard.down(k); await p.waitForTimeout(ms); await p.keyboard.up(k); await p.waitForTimeout(80); };
  const boot = async (save) => { await p.goto(BASE); await E((s) => { localStorage.clear(); localStorage.setItem('inu.tutorial.done', '1'); if (s) localStorage.setItem('pepeballz.save.v1', s); }, save); await p.reload(); await p.waitForFunction(() => window.__pb && window.__pb.state === 'title'); await p.waitForTimeout(500); };
  const cont = async () => { await E(() => { const m = window.__pb.menu, it = (m._items || m.items()).find((x) => x.label === 'Continue'); it.act(); }); await p.waitForTimeout(600); await E(() => { window.__pb.dialog = null; }); };
  const talk = async () => { for (let i = 0; i < 14; i++) { await key('KeyJ', 50); if (!(await E(() => !!window.__pb.dialog))) break; } };
  const st = () => E(() => { const g = window.__pb; return { area: g.area.id, x: g.pl.x / 16, y: g.pl.y / 16, f: g.p.flags, bones: g.p.bones, obj: g.Q.mainObjective(g.p)?.id || null, boss: g.boss ? { kind: g.boss.kind, st: g.boss.st, ph: g.boss.ph, hp: g.boss.hp } : null }; });
  const tp = (x, y, dir) => E(([x, y, dir]) => { const g = window.__pb; g.pl.x = x * 16; g.pl.y = y * 16; g.pl.dir = dir; g.pl.kx = g.pl.ky = 0; }, [x, y, dir]);

  // 1. a save that has NOT finished Chapter 1 cannot reach Chapter 2 (even one tampered into the marsh)
  await boot(CH1_OPEN_IN_MARSH); await cont(); let s = await st();
  check(t + ': unfinished Chapter 1 save sitting in the marsh is moved back to the village', s.area === 'village', s.area);
  check(t + ': gate closed: no Chapter 2 objective', s.obj !== 'gate' && !(await E(() => window.__pb.gateOpen())));
  await tp(3, 15, 2); await p.keyboard.down('ArrowLeft'); await p.waitForTimeout(1300); await p.keyboard.up('ArrowLeft'); s = await st();
  check(t + ': walking into the shut reed gate stays in the village', s.area === 'village' && s.x >= 2, s.x.toFixed(2));
  check(t + ': shut gate explains why', /reed gate is stuck shut/i.test(await E(() => window.__pb.toast?.msg || '')));

  // 2. an old finished Chapter 1 save (no quest data) continues cleanly into Chapter 2
  await boot(CH1_DONE); await cont(); s = await st();
  check(t + ': old Chapter 1 save: gate open + next goal is the reed gate', s.obj === 'gate' && (await E(() => window.__pb.gateOpen())), s.obj);
  check(t + ': tracker shows the Chapter 2 step', /Reedwater Marsh/.test((await E(() => window.__pb.Q.trackerLines(window.__pb.p)))[0]));
  await tp(3, 15, 2); await p.keyboard.down('ArrowLeft'); await p.waitForTimeout(1500); await p.keyboard.up('ArrowLeft'); await p.waitForTimeout(700); s = await st();
  check(t + ': walking west through the open gate reaches Reedwater Marsh', s.area === 'marsh' && s.f.ch2Visited, s.area);
  await p.waitForTimeout(1600);
  const foes = await E(() => window.__pb.enemies.map((e) => e.type));
  check(t + ': new enemy family spawns in the marsh (Reedclaw Scuttler + Bubbleclaw)', foes.includes('crab') && foes.includes('bubbler'), foes.join(','));
  // Juni
  await E(() => { const g = window.__pb, n = g.area.npcs.find((q) => q.id === 'juni'); g.enemies.length = 0; g.pl.x = n.x * 16; g.pl.y = n.y * 16 + 16; g.pl.dir = 1; }); await p.waitForTimeout(150);
  await key('KeyJ'); await p.waitForTimeout(1200); await p.screenshot({ path: OUT + t + '-01-marsh-juni.png' }); await talk(); s = await st();
  check(t + ': talking to Reed Warden Juni advances the quest', s.f.metJuni && s.obj === 'grotto', s.obj);
  // walk into the grotto mouth
  await tp(20.9, 5, 1); await p.keyboard.down('ArrowUp'); await p.waitForTimeout(900); await p.keyboard.up('ArrowUp'); await p.waitForTimeout(700); s = await st();
  check(t + ': the north boardwalk leads into Lilyroot Grotto', s.area === 'grotto' && s.f.grottoFound, s.area);
  await E(() => { window.__pb.enemies.length = 0; });
  // no hook yet: a reed post across the pool does nothing
  await tp(18.5, 30.6, 1); await key('KeyJ'); await p.waitForTimeout(500); s = await st();
  check(t + ': without the Cattail Hook you cannot cross the deep pool', s.y > 29.5 && /need something to hook/i.test(await E(() => window.__pb.toast?.msg || '')), s.y.toFixed(2));
  // grab the hook from the chest (real walk onto it)
  await tp(16, 33.2, 2); await p.keyboard.down('ArrowLeft'); await p.waitForTimeout(600); await p.keyboard.up('ArrowLeft'); await p.waitForTimeout(300); s = await st();
  check(t + ': Cattail Hook picked up', !!s.f.hook && s.obj === 'snap', s.obj);
  await p.waitForTimeout(400);
  // use the hook: real input (keyboard on desktop, the touch A button on phones)
  await tp(18.5, 30.6, 1); await p.waitForTimeout(150);
  check(t + ': hook prompt: a reed post is targeted', !!(await E(() => window.__pb.hookAim())));
  if (t === 'phone-landscape') { const bb = await p.locator('#btns [data-act="atk"]').boundingBox(); await p.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); } else await key('KeyJ', 50);
  await p.waitForTimeout(260); await p.screenshot({ path: OUT + t + '-02-cattail-hook-in-use.png' }); await p.waitForTimeout(700); s = await st();
  check(t + ': the Cattail Hook zips you across the first pool', s.y < 27.2 && s.y > 25.5, s.y.toFixed(2));
  // crab chamber: fight a Reedclaw with real attacks
  await E(() => { const g = window.__pb; g.enemies.length = 0; const e = g.spawnEnemy('crab', g.pl.x + 28, g.pl.y - 6); e.cd = 9; e.st = 'tele'; e.tt = 9; const f = g.spawnEnemy('bubbler', g.pl.x - 40, g.pl.y - 20); f.cd = 9; f.st = 'tele'; f.tt = 9; g.pl.dir = 3; }); await p.waitForTimeout(150);
  await p.screenshot({ path: OUT + t + '-03-reedclaw-fight.png' });
  await E(() => { const g = window.__pb; g.enemies.length = 0; const e = g.spawnEnemy('crab', g.pl.x, g.pl.y - 18); e.cd = 9; g.pl.dir = 1; });
  let n0 = await E(() => window.__pb.enemies.length); for (let i = 0; i < 24 && (await E(() => window.__pb.enemies.length)) >= n0 && n0 > 0; i++) { await E(() => { const g = window.__pb, e = g.enemies[0]; if (e) { e.x = g.pl.x; e.y = g.pl.y - 16; e.cd = 9; e.st = 'chase'; } g.p.hp = 999; }); await key('KeyJ', 40); await p.waitForTimeout(120); }
  check(t + ': a Reedclaw Scuttler can be beaten with real attacks', n0 > 0 && (await E(() => window.__pb.enemies.length)) < n0);
  // Bubbleclaw telegraph: puff (tele) comes before its bubbles
  const tel = await E(async () => { const g = window.__pb; g.enemies.length = 0; const e = { type: 'bubbler', x: g.pl.x + 70, y: g.pl.y, hp: 30, max: 30, T: { hp: 30, dmg: 8, xp: 15, bones: 6, speed: 0, r: 8, art: 'bubbler' }, vx: 0, vy: 0, kb: 0, flash: 0, cd: -1, st: 'chase', t: 0, wx: 0, wy: 0, home: [0, 0] }; g.enemies.push(e); g.shots = [];
    let sawTele = false, shotBeforeTele = false; for (let i = 0; i < 80; i++) { await new Promise((r) => setTimeout(r, 20)); if (e.st === 'tele') sawTele = true; if (g.shots.some((s) => s.bubble) && !sawTele) shotBeforeTele = true; if (g.shots.some((s) => s.bubble)) break; } g.p.hp = 999; return { sawTele, shotBeforeTele, shots: g.shots.filter((s) => s.bubble).length }; });
  check(t + ': Bubbleclaw puffs up (telegraph) before spitting bubbles', tel.sawTele && !tel.shotBeforeTele && tel.shots >= 3, JSON.stringify(tel));
  await E(() => { window.__pb.enemies.length = 0; window.__pb.shots = []; });
  // second pool -> arena -> Grumblesnap
  await tp(18.5, 18.6, 1); await key('KeyJ', 50); await p.waitForTimeout(1100); s = await st();
  check(t + ': hook across the second pool into the arena starts the mid-boss', s.boss?.kind === 'snap', JSON.stringify(s.boss));
  await talk(); await p.waitForTimeout(200);
  // telegraphs: every attack shows a 'tele' phase before its 'act' phase
  await E(() => { window.__pb.teleLog = []; }); const t0 = Date.now(); while (Date.now() - t0 < 9000) { await E(() => { window.__pb.p.hp = 999; }); await p.waitForTimeout(250); const b2 = await E(() => window.__pb.boss && { st: window.__pb.boss.st, ph: window.__pb.boss.ph }); if (b2?.ph === 'tele' && b2.st !== 'walk' && !(await E(() => window.__pb._ch2shot))) { await p.screenshot({ path: OUT + t + '-04-grumblesnap-telegraph.png' }); await E(() => { window.__pb._ch2shot = 1; }); } }
  const log = await E(() => window.__pb.teleLog || []);
  const acts = log.filter((l) => l.ph === 'act'), okTele = acts.length > 0 && acts.every((a) => log.some((l) => l.ph === 'tele' && l.st === a.st && a.t - l.t >= 0.5 && a.t - l.t < 1.2));
  check(t + ': Grumblesnap telegraphs every attack (>= 0.5s warning)', okTele, log.map((l) => l.st + ':' + l.ph).join(' '));
  const b0 = await st(); await E(() => { const g = window.__pb; g.boss.hp = 3; g.boss.st = 'walk'; g.boss.ph = 'act'; g.boss.t = 0; g.pl.x = g.boss.x; g.pl.y = g.boss.y + 20; g.pl.dir = 1; g.p.hp = 999; g.shots = []; });
  for (let i = 0; i < 10 && (await E(() => window.__pb.boss && window.__pb.boss.hp > 0)); i++) { await E(() => { const g = window.__pb; if (g.boss) { g.pl.x = g.boss.x; g.pl.y = g.boss.y + 20; g.boss.t = 0; } }); await key('KeyJ', 40); await p.waitForTimeout(120); }
  await p.waitForTimeout(300); await talk(); await p.waitForTimeout(300); s = await st();
  check(t + ': Grumblesnap calmed: flag + bones reward', s.f.snapDown && !s.boss && s.bones >= b0.bones + 80 && s.obj === 'report', s.bones + ' ' + s.obj);
  await p.waitForTimeout(3200);
  await key('KeyN'); await p.waitForTimeout(400); let mv = await E(() => ({ areas: Object.keys(window.__pb.mapView.areas), kinds: window.__pb.mapView.markers.map((m) => m.kind), page: window.__pb.mapView.page, pages: window.__pb.mapView.pages }));
  check(t + ': world map opens on the Chapter 2 page (marsh + grotto + goal marker)', mv.pages === 2 && mv.areas.join() === 'marsh,grotto' && mv.kinds.includes('main'), JSON.stringify(mv));
  await p.screenshot({ path: OUT + t + '-06-world-map-chapter2.png' });
  await key('ArrowRight'); await p.waitForTimeout(300); mv = await E(() => ({ areas: Object.keys(window.__pb.mapView.areas) }));
  check(t + ': map page switches to Chapter 1', mv.areas.join() === 'village,forest,mountain', mv.areas.join()); await key('KeyN');
  const box = await E(() => window.__pb.menuBox); check(t + ': map panel fits on screen', !box || (box.y >= 0), JSON.stringify(box));
  // report to Juni
  await E(() => { const g = window.__pb; g.enterArea('marsh', 24, 19); g.enemies.length = 0; const n = g.area.npcs.find((q) => q.id === 'juni'); n.x = n.hx = 24; n.y = n.hy = 17.5; g.pl.x = 24 * 16; g.pl.y = 18.5 * 16; g.pl.dir = 1; }); await p.waitForTimeout(400);
  await key('KeyJ'); await talk(); s = await st();
  check(t + ': reporting to Juni clears Chapter 2', s.f.ch2Clear && s.obj === null && /Chapter 2 clear/.test((await E(() => window.__pb.Q.trackerLines(window.__pb.p)))[0]));
  // quest log + map
  await p.waitForTimeout(3200); await key('KeyP'); await p.waitForTimeout(400); const ll = await E(() => window.__pb.Q.logLines(window.__pb.p));
  check(t + ': quest log shows the Chapter 2 section', ll.some((l) => /Chapter 2/.test(l)) && ll.some((l) => /Grumblesnap/.test(l)), ll[1]);
  await p.screenshot({ path: OUT + t + '-05-quest-log-chapter2.png' }); await key('KeyP');
  // save + continue keeps Chapter 2
  await E(() => window.__pb.saveGame(true)); await p.reload(); await p.waitForFunction(() => window.__pb && window.__pb.state === 'title'); await p.waitForTimeout(400); await cont(); s = await st();
  check(t + ': save + Continue keeps Chapter 2 progress', s.area === 'marsh' && s.f.hook && s.f.snapDown && s.f.ch2Clear);
  // prize modes stay Chapter 1 + unchanged
  const pm = await E(() => { const g = window.__pb, out = {}; g.startRun('hunt'); out.hunt = { area: g.area.id, gate: g.gateOpen(), ch2: Object.keys(g.p.flags).filter((k) => ['hook', 'snapDown', 'ch2Visited'].includes(k)).length, spots: g.hunt.orbs.every((o) => ['village', 'forest', 'mountain'].includes(o.area)) };
    g.endRun(); g.startRun('rush'); out.rush = { kind: g.boss?.kind || 'cate', area: g.area.id }; g.endRun(); out.back = { area: g.area.id, hook: !!g.p.flags.hook }; return out; });
  check(t + ': Hunt: gate shut, no Chapter 2 state, hunt lilies only in Chapter 1 areas', pm.hunt.area === 'village' && !pm.hunt.gate && pm.hunt.ch2 === 0 && pm.hunt.spots, JSON.stringify(pm.hunt));
  check(t + ': Boss Rush is still Cate; story restored after', pm.rush.kind === 'cate' && pm.back.hook && pm.back.area === 'marsh', JSON.stringify(pm));
  check(t + ': no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await ctx.close();
}
await b.close();
console.log('pass=' + pass + ' fail=' + fail); process.exit(fail ? 1 : 0);
