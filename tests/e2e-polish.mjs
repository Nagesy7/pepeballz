// Polish batch (Treat Pieces, Cate telegraphs, Assist, boss themes, sparks + damage numbers, local recent runs, Grumblesnap camera). Usage: node tests/e2e-polish.mjs [baseUrl] [shotDir]
import { chromium } from 'playwright';
const BASE = process.argv[2] || 'http://127.0.0.1:8721/', OUT = (process.argv[3] || '/tmp/pb-polish') + '/';
import { mkdirSync } from 'node:fs'; mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0; const check = (n, ok, info = '') => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (info ? '  ' + info : '')); };
const CH2 = JSON.stringify({ v: 1, t: 1700000000000, p: { level: 12, xp: 0, points: 0, stats: { str: 14, def: 10, vit: 12, enr: 10 }, hp: 250, energy: 150, inventory: {}, bones: 50, orbs: ['orb1', 'orb2', 'orb3', 'orb4', 'orb5'], wishes: 1, deaths: 0, playTime: 900, area: 'grotto', x: 18 * 16, y: 36 * 16, flags: { metElder: true, cateDown: true, pondRestored: true, hook: true }, cosmetics: {} } });
const RUNS = JSON.stringify([{ kind: 'rush', ms: 83400, deaths: 1, at: Date.now() - 3600e3 }, { kind: 'cate', level: 8, at: Date.now() - 120e3 }]);
const b = await chromium.launch();
for (const [t, vp, opt] of [['desktop', { width: 1280, height: 800 }, {}], ['phone-landscape', { width: 844, height: 390 }, { deviceScaleFactor: 3, isMobile: true, hasTouch: true }]]) {
  const ph = t !== 'desktop', S = (n) => ph ? OUT + n : null;
  const ctx = await b.newContext({ viewport: vp, ...opt }); const p = await ctx.newPage(); const E = (f, a) => p.evaluate(f, a); const errs = []; const reqs = [];
  p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/_vercel|favicon/.test(m.text() + (m.location()?.url || ''))) errs.push('console ' + m.text()); });
  p.on('request', (r) => reqs.push(r.url()));
  const shot = async (n) => { if (ph) await p.screenshot({ path: OUT + n }); };
  const boot = async (save, runs) => { await p.goto(BASE); await E(([s, r]) => { localStorage.clear(); localStorage.setItem('inu.tutorial.done', '1'); if (s) localStorage.setItem('pepeballz.save.v1', s); if (r) localStorage.setItem('pepeballz.localruns.v1', r); }, [save, runs]); await p.reload(); await p.waitForFunction(() => window.__pb && window.__pb.state === 'title'); await p.waitForTimeout(500); };
  const story = async () => { await E(() => { const g = window.__pb; g.menu = null; g.newGame(); g.dialog = null; g.p.flags.metElder = true; g.p.level = 8; g.cut = null; }); await p.waitForTimeout(400); await E(() => { window.__pb.dialog = null; window.__pb.cut = null; }); };
  const tp = (x, y) => E(([x, y]) => { const g = window.__pb; g.pl.x = x * 16; g.pl.y = y * 16; g.pl.kx = g.pl.ky = 0; }, [x, y]);

  // 1. title: local recent runs, no network feed requests from the title
  await boot(null, RUNS); const n0 = reqs.length; await p.waitForTimeout(3200);
  let tr = await E(() => window.__pb.titleRuns || []);
  check(t + ': title recent runs are the local device runs (newest first)', tr.length === 2 && /^Beat Cate Lv 8/.test(tr[0]) && /^Boss Rush 1:23\.4 1x/.test(tr[1]), JSON.stringify(tr));
  const feedReq = reqs.slice(n0).filter((u) => /feed|leaderboard|board/i.test(u) && !/_vercel/.test(u));
  check(t + ': title makes no feed/leaderboard network requests', feedReq.length === 0, feedReq.join(' '));
  check(t + ': title runs show no wallets', tr.every((x) => !/\.\./.test(x)));
  await shot('01-title-recent-runs.png');
  await boot(null, null); tr = await E(() => window.__pb.titleRuns || []); check(t + ': empty device -> friendly empty state', tr.length === 0);

  // 2. Treat Pieces: pickup, counter, heart upgrade, saved
  await story(); const base = await E(() => window.__pb.D().maxHp);
  await tp(36, 3.4); await p.waitForTimeout(500); let s = await E(() => { const g = window.__pb; return { f: !!g.p.flags.got_treat_v1, banner: g.banner?.text || '', n: g.C.treatCount(g.p) }; });
  check(t + ': Treat Piece pickup collected + banner', s.f && s.n === 1 && /Treat Piece 1\/4/.test(s.banner), s.banner);
  await shot('02-treat-pickup.png');
  await E(() => { const g = window.__pb; g.p.flags.got_treat_f1 = true; g.p.flags.got_treat_m1 = true; g.p.hp = 20; }); await tp(3, 27.4); await p.waitForTimeout(500);
  s = await E(() => { const g = window.__pb; return { h: g.C.hearts(g.p), max: g.D().maxHp, hp: g.p.hp, banner: g.banner?.text || '', saved: JSON.parse(localStorage.getItem('pepeballz.save.v1')).p.flags }; });
  check(t + ': 4th piece -> HEART UP, +20 max HP, full heal', s.h === 1 && s.max === base + 20 && s.hp === s.max && /HEART UP/.test(s.banner), s.banner + ' ' + s.max);
  check(t + ': Treat Pieces saved', s.saved.got_treat_v1 && s.saved.got_treat_v2);
  await shot('03-heart-upgrade.png');
  const ll = await E(() => window.__pb.Q.logLines(window.__pb.p).find((x) => x.startsWith('Treat')));
  check(t + ': Quest Log counter', /4\/8/.test(ll) && /hearts \+1/.test(ll), ll);
  await E(() => window.__pb.questLog()); await p.waitForTimeout(300); await shot('04-questlog-treats.png'); await E(() => { window.__pb.menu = null; });

  // 3. Assist toggle: story only, softer hits, slower foes, daily paused; forced off in prize modes
  await E(() => { const g = window.__pb; g.pauseMenu(); const it = (g.menu._items || g.menu.items()).find((x) => /Sound/.test(x.label)); it.act(); });
  let lab = await E(() => (window.__pb.menu._items || window.__pb.menu.items()).map((x) => x.label));
  check(t + ': settings has Assist (off) + Damage numbers (on)', lab.includes('Assist mode: off') && lab.includes('Damage numbers: on'), lab.join('|'));
  await E(() => { const g = window.__pb, it = (g.menu._items || g.menu.items()).find((x) => /Assist/.test(x.label)); it.act(); }); await p.waitForTimeout(250);
  s = await E(() => ({ set: window.__pb.settings.assist, on: window.__pb.assistOn(), ls: JSON.parse(localStorage.getItem('pepeballz.settings.v1')).assist }));
  check(t + ': Assist toggles on + persists', s.set && s.on && s.ls);
  check(t + ': Assist row drawn in the menu (not a hidden DOM row)', await E(() => (window.__pb.menu._items || window.__pb.menu.items()).some((x) => x.label === 'Assist mode: on' && !x.dom)));
  await shot('05-assist-toggle.png'); await E(() => { window.__pb.menu = null; });
  const hit = () => E(() => { const g = window.__pb; g.pl.inv = 0; g.pl.dash = 0; g.pl.pounce = null; g.p.hp = 300; g.hurtPlayer(40, g.pl.x + 10, g.pl.y); return 300 - g.p.hp; });
  const dOn = await hit(); await E(() => { window.__pb.settings.assist = false; }); const dOff = await hit(); await E(() => { window.__pb.settings.assist = true; });
  check(t + ': Assist softens hits in story', dOn < dOff && dOn >= 1, dOn + ' vs ' + dOff);
  const dp = await E(() => { const g = window.__pb, a = JSON.stringify(g.daily); g.dailyEv('bones', 5); g.dailyEv('kill', 1); return a === JSON.stringify(g.daily); });
  check(t + ': daily progress paused while Assist on', dp);
  await E(() => { window.__pb.startRun('rush'); }); await p.waitForTimeout(500);
  s = await E(() => { const g = window.__pb; g.settingsMenu(); const l = (g.menu._items || g.menu.items()).map((x) => x.label); g.menu = null; return { mode: g.mode, on: g.assistOn(), l, h: g.C.hearts(g.p) }; });
  check(t + ': Boss Rush uses the standard build (story hearts do not carry in)', s.h === 0, 'hearts ' + s.h);
  check(t + ': Boss Rush: Assist forced off + not offered', s.mode === 'rush' && !s.on && !s.l.some((x) => /Assist/.test(x)), s.mode);
  const rh = await hit(); await E(() => { window.__pb.settings.assist = false; }); const rh2 = await hit();
  check(t + ': Boss Rush damage identical with Assist setting on/off', rh === rh2, rh + ' / ' + rh2);
  await E(() => { const g = window.__pb; g.boss = null; g.endRun(); g.settings.assist = false; }); await p.waitForTimeout(400);

  // 4. Cate: telegraphs + theme + sparks + damage numbers
  await E(() => { const g = window.__pb; g.menu = null; g.dialog = null; g.enterArea('mountain', 20, 12); g.startBoss(false); g.dialog = null; g.p.hp = 9999; g.teleLog = []; g.pl.x = g.boss.x; g.pl.y = g.boss.y + 80; }); await p.waitForTimeout(300);
  check(t + ': Cate has her own theme', (await E(() => window.__pb.Audio8.track)) === 'cate');
  let got = false; for (let i = 0; i < 120 && !got; i++) { await p.waitForTimeout(100); got = await E(() => { const b = window.__pb.boss, w = { pounce: 0.7, spit: 0.5, summon: 0.6 }[b?.st]; window.__pb.p.hp = 9999; return !!w && b.t < w - 0.15 && (window.__pb.teleLog || []).some((x) => x.boss === 'cate' && x.move === b.st); }); }
  const tl = await E(() => ({ log: (window.__pb.teleLog || []).filter((x) => x.boss === 'cate').map((x) => x.move), drawn: window.__pb.cateTeleDrawn || 0, st: window.__pb.boss.st }));
  check(t + ': Cate wind-up telegraphed ("!" + ring drawn, move logged)', got && tl.log.length > 0 && tl.drawn > 0, tl.st + ' ' + tl.log.join(',') + ' drawn ' + tl.drawn + ' got ' + got);
  await E(() => { const g = window.__pb; g.pl.x = g.boss.x + 70; g.pl.y = g.boss.y + 50; }); await shot('06-cate-telegraph.png');
  s = await E(() => { const g = window.__pb, b = g.boss, n0 = g.floats.length, sc = g.sparkCount || 0, hp = b.hp; g.hitEnemy(b, 17, 0, 200, true); return { num: g.floats.slice(n0).some((f) => f.text === '17'), sp: (g.sparkCount || 0) > sc, dmg: hp - b.hp }; });
  check(t + ': hits make sparks + damage numbers', s.num && s.sp && s.dmg === 17, JSON.stringify(s));
  await p.waitForTimeout(90); await shot('07-sparks-damage-numbers.png');
  s = await E(() => { const g = window.__pb, b = g.boss; g.settings.dmgNums = false; const n0 = g.floats.length; g.hitEnemy(b, 13, 0, 100, true); const r = !g.floats.slice(n0).some((f) => f.text === '13'); g.settings.dmgNums = true; return r; });
  check(t + ': damage numbers toggle hides numbers', s);
  check(t + ': mute respected (theme silent when muted)', await E(() => { const g = window.__pb; g.setMuted(true); const m = g.Audio8.muted; g.setMuted(false); return m === true; }));

  // 5. Grumblesnap: theme + boss clear of the top HUD
  await boot(CH2, null); await E(() => { const g = window.__pb, it = (g.menu._items || g.menu.items()).find((x) => x.label === 'Continue'); it.act(); }); await p.waitForTimeout(700);
  await E(() => { const g = window.__pb; g.dialog = null; g.enterArea('grotto', 18.5, 13); g.startSnap(); g.dialog = null; g.boss.st = 'walk'; g.boss.ph = 'act'; g.boss.t = 0; g.p.hp = 9999; }); await p.waitForTimeout(300);
  check(t + ': Grumblesnap has his own theme', (await E(() => window.__pb.Audio8.track)) === 'snap');
  let worst = 999; for (const [by, py] of [[3, 9.5], [7, 12], [5.5, 4], [9, 13.5]]) { await E(([by, py]) => { const g = window.__pb; g.boss.y = by * 16; g.boss.x = 18 * 16; g.pl.x = 18 * 16; g.pl.y = py * 16; g.boss.t = 0; g.boss.st = 'walk'; g.boss.ph = 'act'; g.p.hp = 9999; }, [by, py]); await p.waitForTimeout(120);
    const r = await E(() => { const g = window.__pb; return { top: g.boss.y - 52 - g.cam.y, pl: g.pl.y - g.cam.y }; }); worst = Math.min(worst, r.top);
    check(t + ': boss row ' + by + (by < 5.5 ? ' (kept to row 5.5+)' : '') + ' / hero row ' + py + ': boss below HUD + hero on screen', r.top >= 42 && r.pl > 0, 'top ' + r.top.toFixed(1) + ' hero ' + r.pl.toFixed(1)); }
  await E(() => { const g = window.__pb; g.boss.y = 6 * 16; g.pl.y = 11 * 16; g.banner = null; }); await p.waitForTimeout(200); await shot('08-grumblesnap-arena.png');
  check(t + ': no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await ctx.close();
}
await b.close(); console.log('exit ' + (fail ? 1 : 0) + ' pass=' + pass + ' fail=' + fail); process.exit(fail ? 1 : 0);
