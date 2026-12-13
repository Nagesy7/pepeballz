// Playwright: quest log + map + side quests (story mode only). Desktop 1280x800 (keyboard, gamepad) and phone landscape 844x390 (touch).
// Usage: node tests/e2e-questlog.mjs [baseUrl] [shotDir]
import { chromium } from 'playwright'; import { mkdirSync } from 'node:fs';
const BASE = process.argv[2] || 'http://localhost:8123/', OUT = (process.argv[3] || '/tmp/pb-questlog').replace(/\/?$/, '/'); mkdirSync(OUT, { recursive: true });
const LOCAL = /localhost|127\.0\.0\.1/.test(BASE);
const res = []; const check = (n, c, x = '') => { res.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  ' + x : '')); };
const SAVE_KEY = 'pepeballz.save.v1';
const OLD_SAVE = JSON.stringify({ v: 1, t: 1700000000000, p: { level: 7, xp: 12, points: 2, stats: { str: 9, def: 6, vit: 8, enr: 7 }, hp: 90, energy: 80, inventory: { bone: 2, tea: 1 }, bones: 133, orbs: ['orb1', 'orb2', 'orb3'], wishes: 0, deaths: 1, playTime: 900,
  area: 'forest', x: 300, y: 240, flags: { metElder: true, got_orb2: true, got_orb3: true, kitsDefeated: 14 }, cosmetics: { owned: [], aura: 'gold', beam: 'cyan', outfit: 'hoodie', title: '' } } });
const MOCK = () => { // standard-mapping gamepad mock (same shape as tests/e2e-gamepad.mjs)
  window.__pads = [null, null, null, null];
  Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value() { return window.__pads; } });
  const mk = (id, index) => ({ id, index, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) });
  window.__plug = (id, index = 0) => { const p = mk(id, index); window.__pads[index] = p; const e = new Event('gamepadconnected'); Object.defineProperty(e, 'gamepad', { value: p }); dispatchEvent(e); };
  window.__btn = (i, on, index = 0) => { const b = window.__pads[index].buttons[i]; b.pressed = on; b.value = on ? 1 : 0; };
};
const watch = (page, errs) => { page.on('pageerror', (e) => errs.push('pageerror ' + e.message)); page.on('response', (r) => { if (r.status() >= 400 && !/\/_vercel\//.test(r.url())) errs.push('http ' + r.status() + ' ' + r.url()); }); };
const DEVS = [
  { t: 'desktop', vp: { width: 1280, height: 800 }, opt: {}, touch: false },
  { t: 'phone-landscape', vp: { width: 844, height: 390 }, opt: { deviceScaleFactor: 3, isMobile: true, hasTouch: true }, touch: true },
];
const browser = await chromium.launch();
for (const dev of DEVS) {
  const t = dev.t, ctx = await browser.newContext({ viewport: dev.vp, ...dev.opt }); await ctx.addInitScript(MOCK); const p = await ctx.newPage(); const errs = []; watch(p, errs);
  const E = (f, a) => p.evaluate(f, a);
  const key = async (k, ms = 70) => { await p.keyboard.down(k); await p.waitForTimeout(ms); await p.keyboard.up(k); await p.waitForTimeout(90); };
  const padBtn = async (i, ms = 90) => { await E((i) => window.__btn(i, true), i); await p.waitForTimeout(ms); await E((i) => window.__btn(i, false), i); await p.waitForTimeout(110); };
  const menuTitle = () => E(() => window.__pb.menu?.title ?? null);
  const boot = async (save) => { await p.goto(BASE); await p.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem('inu.tutorial.done', '1'); if (s) localStorage.setItem(k, s); }, [SAVE_KEY, save || null]); await p.reload();
    await p.waitForFunction(() => window.__pb && window.__pb.state === 'title', null, { timeout: 25000 }); await p.waitForTimeout(900); };
  const newGame = async () => { await E(() => { const g = window.__pb; g.menu = null; g.newGame(); g.dialog = null; g.enemies.length = 0; }); await p.waitForTimeout(500); };
  const sq = () => E(() => { const g = window.__pb, q = g.Q; return { main: q.mainSteps(g.p).map((s) => s.id + ':' + (s.done ? 1 : 0)).join(','), side: Object.fromEntries(q.SIDE.map((d) => [d.id, q.sideStatus(g.p, d.id)])), bones: g.p.bones, lilies: q.lilyCount(g.p), tea: g.p.inventory.tea || 0 }; });
  const talk = async (id, area) => { // stand under the villager, face up, press hit; then advance the dialogue; returns every line shown
    await E(([id, area]) => { const g = window.__pb; if (g.area.id !== area) { g.enterArea(area, 20, 20); g.enemies.length = 0; } const n = g.area.npcs.find((q) => q.id === id); g.pl.x = n.x * 16; g.pl.y = n.y * 16 + 16; g.pl.dir = 1; g.pl.atk = 0; g.p.hp = 999; }, [id, area]); await p.waitForTimeout(150);
    await key('KeyJ'); const lines = []; for (let i = 0; i < 16; i++) { const d = await E(() => { const g = window.__pb; return g.dialog ? g.dialog.lines[g.dialog.i][1] : null; }); if (d === null) break; if (!lines.includes(d)) lines.push(d); await key('KeyJ', 60); }
    await p.waitForTimeout(250); return lines; };
  const goto = async (area, tx, ty) => { await E(([a, x, y]) => { const g = window.__pb; g.enterArea(a, x, y); g.enemies.length = 0; g.p.hp = 999; }, [area, tx, ty]); await p.waitForTimeout(500); };
  const boxCss = () => E(() => { const g = window.__pb, c = document.getElementById('game'), b = g.menuBox, r = c.getBoundingClientRect(), scale = Math.max(1, Math.floor(Math.min(c.width, c.height) / 230)), f = scale / (c.width / r.width);
    return { left: r.left + b.x * f, top: r.top + b.y * f, right: r.left + (b.x + b.w) * f, bottom: r.top + (b.y + b.h) * f }; });
  const controls = () => E(() => [...document.querySelectorAll('#stick, #btns .b, #menuBtn, #muteBtn, #questBtn, #inu-wallet, #inu-home, #vaultLink, .menuDom.on')].map((el) => ({ id: el.id || el.dataset.act || el.className, cs: getComputedStyle(el), r: el.getBoundingClientRect() }))
    .filter((x) => x.r.width > 0 && x.r.height > 0 && x.cs.display !== 'none' && x.cs.visibility !== 'hidden').map((x) => ({ id: x.id, l: x.r.left, t: x.r.top, r: x.r.right, b: x.r.bottom })));
  const noOverlap = async (name, box) => { const cs = await controls(), hit = cs.filter((c) => box.left < c.r - 0.5 && c.l < box.right - 0.5 && box.top < c.b - 0.5 && c.t < box.bottom - 0.5).map((c) => c.id);
    check(t + ': ' + name + ' is on screen', box.left >= 0 && box.top >= 0 && box.right <= dev.vp.width + 0.5 && box.bottom <= dev.vp.height + 0.5, JSON.stringify(box, (k, v) => (typeof v === 'number' ? Math.round(v) : v)));
    check(t + ': ' + name + ' does not overlap the joystick, buttons, menu, wallet, mute or Shop controls', hit.length === 0, hit.join(',')); };

  // ---------- 1. fresh story game: menu entry, tracker, HUD ----------
  await boot(); await newGame();
  check(t + ': story save has quest state', await E(() => { const q = window.__pb.p.quests; return q?.v === 1 && !!q.main && !!q.side; }));
  await E(() => window.__pb.pauseMenu()); await p.waitForTimeout(250);
  const labels = await E(() => (window.__pb.menu._items || window.__pb.menu.items()).map((i) => i.label));
  check(t + ': #menuBtn menu has Quest Log, and Shop is still last', labels.includes('Quest Log') && labels[labels.length - 1] === 'Shop', labels.join(' | '));
  await E(() => { const m = window.__pb.menu, it = (m._items || m.items()).find((x) => x.label === 'Quest Log'); it.act(); }); await p.waitForTimeout(300);
  check(t + ': Quest Log opens from the menu', (await menuTitle()) === 'Quest Log');
  await key('Escape'); check(t + ': Esc goes back to the menu, then closes it', (await menuTitle()) === 'Menu'); await key('Escape'); check(t + ': (closed)', (await menuTitle()) === null);
  await p.screenshot({ path: OUT + t + '-01-play-hud-tracker.png' });
  const tr = await E(() => window.__pb.Q.trackerLines(window.__pb.p)); check(t + ': HUD tracker shows the main objective', /^Quest: Talk to Elder Hachi \(0\/5\)$/.test(tr[0]), tr.join(' / '));
  if (dev.touch) { const qb = await p.locator('#questBtn').boundingBox(); check(t + ': quest button visible in story play and >= 44px', qb && qb.width >= 44 && qb.height >= 44, JSON.stringify(qb && { w: qb.width, h: qb.height }));
    const cs = await controls(), me = cs.find((c) => c.id === 'questBtn'), hit = cs.filter((c) => c !== me && me.l < c.r && c.l < me.r && me.t < c.b && c.t < me.b).map((c) => c.id); check(t + ': quest button overlaps no other control', hit.length === 0, hit.join(','));
    check(t + ': menu button is still >= 44px', (await p.locator('#menuBtn').boundingBox()).width >= 44); }
  else check(t + ': quest button is hidden on desktop (keyboard P / menu instead)', await E(() => getComputedStyle(document.getElementById('questBtn')).display === 'none'));

  // ---------- 2. quest log via key, HUD hidden, layout ----------
  const hf0 = await E(() => window.__pb.hudFrames); await p.waitForTimeout(200); check(t + ': HUD is drawn while playing', (await E(() => window.__pb.hudFrames)) > hf0);
  await key('KeyP'); check(t + ': P opens the Quest Log', (await menuTitle()) === 'Quest Log'); await p.waitForTimeout(250);
  const hf1 = await E(() => window.__pb.hudFrames); await p.waitForTimeout(400); check(t + ': HUD is hidden while the quest log is open', (await E(() => window.__pb.hudFrames)) === hf1);
  check(t + ': quest button hides while a panel is open', await E(() => !document.body.classList.contains('questOn')));
  const lg = await E(() => window.__pb.Q.logLines(window.__pb.p)); check(t + ': log shows 6 main steps with lilies x/5 and the Cate fight', lg.length === 9 && lg.some((l) => /^Treat Pieces 0\/8/.test(l)) && /Lilies 0\/5/.test(lg[0]) && lg.some((l) => /Beat Cate/.test(l)) && lg.filter((l) => /^\[[ x>]\]/.test(l)).length === 6, lg.join(' | '));
  const rows = await E(() => (window.__pb.menu._items || window.__pb.menu.items()).map((i) => i.label)); check(t + ': log lists 3 side quests, World map and Back', rows.length === 5 && /Squeaky/.test(rows[0]) && /Tidy/.test(rows[1]) && /Tomo/.test(rows[2]), rows.join(' | '));
  await noOverlap('Quest Log box', await boxCss()); const mb = await E(() => ({ sub: window.__pb.menuBox.subBottom, bot: window.__pb.menuBox.y + window.__pb.menuBox.h, max: window.__pb.menuBox.maxScroll })); check(t + ': log text fits the box (or scrolls)', mb.max > 0 || mb.sub <= mb.bot - 2, JSON.stringify(mb));
  await p.screenshot({ path: OUT + t + '-02-quest-log.png' }); await key('KeyP'); check(t + ': P closes it again', (await menuTitle()) === null);
  const hf2 = await E(() => window.__pb.hudFrames); await p.waitForTimeout(250); check(t + ': HUD comes back after closing', (await E(() => window.__pb.hudFrames)) > hf2);

  // ---------- 3. map ----------
  await key('KeyN'); check(t + ': N opens the World Map', (await menuTitle()) === 'World Map'); await p.waitForTimeout(300);
  const mv = await E(() => { const v = window.__pb.mapView; return { areas: Object.keys(v.areas), kinds: v.markers.map((m) => m.kind).sort(), player: v.player, rects: v.areas, panel: { x: v.x, y: v.y, w: v.w, h: v.h }, ts: v.ts }; });
  check(t + ': map shows the three areas', mv.areas.join() === 'village,forest,mountain', 'tile scale x' + mv.ts);
  check(t + ': map has the objective marker and 3 side-quest markers', mv.kinds.join() === 'main,new,new,new', mv.kinds.join());
  const pa = mv.rects[mv.player.area]; check(t + ': player marker sits inside the current area', mv.player.area === 'village' && mv.player.sx >= pa.x && mv.player.sx <= pa.x + pa.w && mv.player.sy >= pa.y && mv.player.sy <= pa.y + pa.h);
  check(t + ': all areas fit inside the map panel', Object.values(mv.rects).every((r) => r.x >= mv.panel.x && r.x + r.w <= mv.panel.x + mv.panel.w && r.y >= mv.panel.y && r.y + r.h <= mv.panel.y + mv.panel.h));
  const hf3 = await E(() => window.__pb.hudFrames); await p.waitForTimeout(300); check(t + ': HUD hidden while the map is open', (await E(() => window.__pb.hudFrames)) === hf3);
  await noOverlap('World Map panel', await boxCss()); await p.screenshot({ path: OUT + t + '-03-map-with-markers.png' });
  await key('KeyN'); check(t + ': N closes the map', (await menuTitle()) === null);
  // keyboard path: P, arrow down x3, Enter -> map; Esc -> back to the log; Esc -> play
  await key('KeyP'); for (let i = 0; i < 3; i++) await key('ArrowDown'); await key('Enter'); check(t + ': keyboard: Enter on "World map" opens the map', (await menuTitle()) === 'World Map');
  await key('Escape'); check(t + ': Esc returns to the Quest Log', (await menuTitle()) === 'Quest Log'); await key('Escape'); check(t + ': Esc returns to play', (await menuTitle()) === null);

  // ---------- 4. gamepad (R3 = quest log, L3 = map) ----------
  await E(() => window.__plug('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)')); await p.waitForTimeout(400);
  await padBtn(11); check(t + ': gamepad R3 opens the Quest Log', (await menuTitle()) === 'Quest Log'); await padBtn(13); await padBtn(13); await padBtn(13); await padBtn(0);
  check(t + ': gamepad: D-pad + A open the map from the log', (await menuTitle()) === 'World Map'); await padBtn(1); check(t + ': gamepad B goes back to the log', (await menuTitle()) === 'Quest Log'); await padBtn(1); check(t + ': gamepad B closes the log', (await menuTitle()) === null);
  await padBtn(10); check(t + ': gamepad L3 opens the map', (await menuTitle()) === 'World Map'); await padBtn(10); check(t + ': gamepad L3 closes it', (await menuTitle()) === null);

  // ---------- 5. touch: quest button + A button + menu button ----------
  if (dev.touch) { const qb = await p.locator('#questBtn').boundingBox(); await p.touchscreen.tap(qb.x + qb.width / 2, qb.y + qb.height / 2); await p.waitForTimeout(350);
    check(t + ': tapping the quest button opens the Quest Log', (await menuTitle()) === 'Quest Log'); check(t + ': quest button is hidden while the log is open', await E(() => getComputedStyle(document.getElementById('questBtn')).display === 'none'));
    await E(() => { window.__pb.menu.sel = 3; }); const ab = await p.locator('[data-act=atk]').boundingBox(); await p.touchscreen.tap(ab.x + ab.width / 2, ab.y + ab.height / 2); await p.waitForTimeout(350);
    check(t + ': tapping A on "World map" opens the map', (await menuTitle()) === 'World Map'); const mb2 = await p.locator('#menuBtn').boundingBox(); await p.touchscreen.tap(mb2.x + mb2.width / 2, mb2.y + mb2.height / 2); await p.waitForTimeout(350);
    check(t + ': menu button closes the map (back to the log)', (await menuTitle()) === 'Quest Log'); await E(() => { window.__pb.menu.sel = 4; }); await p.touchscreen.tap(ab.x + ab.width / 2, ab.y + ab.height / 2); await p.waitForTimeout(350);
    check(t + ': Back closes the log and the quest button returns', (await menuTitle()) === null && await E(() => getComputedStyle(document.getElementById('questBtn')).display !== 'none')); }

  // ---------- 6. side quests with real interaction ----------
  await goto('village', 20.5, 18); let s0 = await sq(); const b0 = s0.bones;
  const pipOffer = await talk('pup', 'village'); await p.screenshot({ path: OUT + t + '-04-sidequest-dialogue.png' }).catch(() => {});
  check(t + ': Pip offers "Squeaky Bone" in original dialogue', pipOffer.length === 2 && /squeaky bone/i.test(pipOffer[0]), pipOffer[0]?.slice(0, 50));
  let s1 = await sq(); check(t + ': talking to Pip starts the quest', s1.side.pip_bone === 'active');
  const wm = await E(() => window.__pb.Q.mapMarkers(window.__pb.p).find((m) => m.quest === 'pip_bone')); check(t + ': map now marks the squeaky bone spot in Whisker Woods', wm?.kind === 'task' && wm.area === 'forest');
  const talkAgain = await talk('pup', 'village'); check(t + ': Pip repeats a hint while it is active', talkAgain.length === 1 && /Squeaky bone/.test(talkAgain[0]));
  await goto('forest', 7.5, 9.5); await E(() => { const g = window.__pb; g.pl.x = 7.5 * 16; g.pl.y = 7.5 * 16; }); await p.waitForTimeout(500);
  check(t + ': walking onto the bone picks it up (ready to turn in)', (await sq()).side.pip_bone === 'ready'); await p.screenshot({ path: OUT + t + '-05-forest-after-pickup.png' }).catch(() => {});
  const pipDone = await talk('pup', 'village'); s1 = await sq(); check(t + ': turning in to Pip pays 25 bones once', s1.side.pip_bone === 'done' && s1.bones === b0 + 25 && /SQUEAK/.test(pipDone[0]), 'bones ' + s1.bones);
  const pipAfter = await talk('pup', 'village'); s1 = await sq(); check(t + ': Pip then goes back to his old chatter, no second reward', /Best\. Day\. Ever/.test(pipAfter[0]) && /When I grow up/.test(pipAfter.join(' ')) && s1.bones === b0 + 25);
  const tomoOffer = await talk('tomo', 'village'); s1 = await sq(); check(t + ': Old Tomo asks for Lily Tea; the tea in the pack makes it ready', tomoOffer.length === 2 && s1.side.tomo_tea === 'ready' && s1.tea === 1, tomoOffer[0]?.slice(0, 40));
  const tomoDone = await talk('tomo', 'village'); s1 = await sq(); const cosm = await E(() => window.__pb.daily.unlocked.includes('daily_friend'));
  check(t + ': turning in the tea pays 20 bones, uses the tea, unlocks the free Good Neighbour title', s1.side.tomo_tea === 'done' && s1.bones === b0 + 45 && s1.tea === 0 && cosm, 'bones ' + s1.bones);
  await talk('shiro', 'forest'); s1 = await sq(); const bShiro0 = s1.bones; check(t + ': Scout Shiro starts "Tidy the Woods"', s1.side.shiro_kits === 'active');
  const killKit = async () => { for (let k = 0; k < 8; k++) { const dead = await E(() => { const g = window.__pb; g.pl.dir = 3; g.pl.atk = 0; const e = g.spawnEnemyAt('kitten', g.pl.x + 12, g.pl.y); e.hp = 1; e.cd = 99; window.__lastKit = e; return false; }); await key('KeyJ', 60); await p.waitForTimeout(220); if (await E(() => window.__lastKit.dead)) return true; } return false; };
  await goto('village', 20.5, 18); const vk = await killKit(); check(t + ': a kit bonked in the village does not count toward Tidy the Woods', vk && (await E(() => window.__pb.Q.sideProgress(window.__pb.p, 'shiro_kits'))) === 0);
  await goto('forest', 14, 15); let kills = 0; for (let i = 0; i < 5; i++) if (await killKit()) kills++; await E(() => { window.__pb.enemies.length = 0; });
  check(t + ': five real kit kills in Whisker Woods complete the task', kills === 5 && (await sq()).side.shiro_kits === 'ready', kills + ' kills');
  await p.screenshot({ path: OUT + t + '-06-kits-done.png' }).catch(() => {});
  const bShiro1 = (await sq()).bones, shiroDone = await talk('shiro', 'forest'); s1 = await sq(); check(t + ': Shiro pays 40 bones once', s1.side.shiro_kits === 'done' && s1.bones === bShiro1 + 40 && /five/i.test(shiroDone[0]), 'bones ' + bShiro1 + ' -> ' + s1.bones);
  check(t + ': log rows show DONE for all three', (await E(() => window.__pb.Q.SIDE.map((d) => window.__pb.Q.sideRow(window.__pb.p, d.id)))).every((r) => /DONE$/.test(r)));

  // ---------- 7. main quest progress, Dusk Lily safety ----------
  await goto('village', 20.5, 18); await E(() => { const g = window.__pb; g.p.flags.metElder = true; g.giveOrb(1); g.giveOrb(2); }); await p.waitForTimeout(1300);
  s1 = await sq(); check(t + ': collecting lilies updates the main quest (2/5, next: Sky Lily)', s1.lilies === 2 && /orb2:1/.test(s1.main) && /Next: Find the Sky Lily/.test(await E(() => window.__pb.toast?.msg || '')), s1.main);
  const mk = await E(() => window.__pb.Q.mapMarkers(window.__pb.p).find((m) => m.kind === 'main')); check(t + ': the goal marker moved to Whisker Woods', mk.area === 'forest' && mk.x === 11 && mk.y === 27);
  await key('KeyN'); await p.waitForTimeout(300); await p.screenshot({ path: OUT + t + '-07-map-goal-moved.png' }); await key('KeyN');
  await E(() => { const g = window.__pb; g.giveOrb(3); g.giveOrb(4); g.p.flags.cateDown = true; }); await goto('mountain', 20, 38); await p.waitForTimeout(300);
  check(t + ': Dusk Lily is restored on Fang Peak after Cate (save/reload safe)', await E(() => window.__pb.area.pickups.some((i) => i.key === 'orb5')));
  await goto('village', 20.5, 18);

  // ---------- 8. save + reload + Continue keeps quest progress ----------
  const before = await sq(); await E(() => window.__pb.saveGame(true)); await boot(await E(() => localStorage.getItem('pepeballz.save.v1')));
  await E(() => { const m = window.__pb.menu, it = (m._items || m.items()).find((x) => x.label === 'Continue'); it.act(); }); await p.waitForTimeout(700);
  const after = await sq(); check(t + ': Continue keeps main + side quest progress', after.main === before.main && JSON.stringify(after.side) === JSON.stringify(before.side) && after.bones === before.bones, after.main);

  // ---------- 9. OLD save migration ----------
  await boot(OLD_SAVE); await E(() => { const m = window.__pb.menu, it = (m._items || m.items()).find((x) => x.label === 'Continue'); it.act(); }); await p.waitForTimeout(800);
  const old = await sq(); check(t + ': old save: loads, 3 lilies already collected count (Elder, Sun, Sky done)', old.lilies === 3 && old.main === 'elder:1,orb2:1,orb3:1,orb4:0,cate:0,pond:0' && old.bones === 133, old.main);
  check(t + ': old save: HUD tracker points at the Moss Lily', (await E(() => window.__pb.Q.trackerLines(window.__pb.p)))[0] === 'Quest: Find the Moss Lily (3/5)');
  await key('KeyP'); await p.waitForTimeout(300); await p.screenshot({ path: OUT + t + '-08-old-save-quest-log.png' }); await key('KeyP');
  check(t + ': old save: no page errors', errs.length === 0, errs[0] || '');

  // ---------- 10. prize modes unchanged ----------
  await boot(); await newGame(); await E(() => { const g = window.__pb; g.p.flags.metElder = true; g.Q.accept(g.p, 'shiro_kits'); g.saveGame(true); });
  await p.waitForTimeout(800); const stripT = (s) => { const { quests, bones, orbs, inventory, flags, level, xp, stats } = JSON.parse(s).p; return JSON.stringify({ quests, bones, orbs, inventory, flags, level, xp, stats }); }; // (playTime / time stamp legitimately tick)
  const saved0 = await E(() => localStorage.getItem('pepeballz.save.v1')), before2 = await E(() => JSON.stringify(window.__pb.p.quests));
  for (const mode of ['rush', 'hunt', 'tourney']) {
    await E((m) => { const g = window.__pb; g.dialog = null; g.menu = null; if (m === 'tourney') g.startTourney(); else g.startRun(m); }, mode); await p.waitForTimeout(700);
    check(t + ': ' + mode + ': mode is active and quests are off', await E((m) => window.__pb.mode === m && !window.__pb.questOn(), mode));
    await key('KeyP'); await key('KeyN'); check(t + ': ' + mode + ': P and N do nothing', (await menuTitle()) === null);
    await E(() => window.__pb.pauseMenu()); const ml = await E(() => (window.__pb.menu._items || window.__pb.menu.items()).map((i) => i.label)); check(t + ': ' + mode + ': pause menu has no Quest Log', !ml.includes('Quest Log'), ml.join('|')); await E(() => { window.__pb.menu = null; });
    check(t + ': ' + mode + ': no quest button, no tracker state', await E(() => !document.body.classList.contains('questOn')) && (!dev.touch || await E(() => getComputedStyle(document.getElementById('questBtn')).display === 'none')));
    if (mode === 'hunt') { const lines = await talk('pup', 'village'); check(t + ': hunt: Pip does not offer a quest (his old line only)', lines.length === 1 && /When I grow up/.test(lines[0]), lines[0]?.slice(0, 30)); }
    if (mode !== 'tourney') { await E(() => { const g = window.__pb; g.enterArea('forest', 20, 12); g.enemies.length = 0; }); await killKit(); }
    check(t + ': ' + mode + ': the run build has fresh, empty quest state', await E(() => JSON.stringify(window.__pb.p.quests) === '{"v":1,"main":{"done":{}},"side":{}}'));
    check(t + ': ' + mode + ': the saved story game is unchanged by the run', stripT(await E(() => localStorage.getItem('pepeballz.save.v1'))) === stripT(saved0));
    await E(() => { window.__pb.endRun(); }); await p.waitForTimeout(500);
    check(t + ': ' + mode + ': back in the story, quests are exactly as before and on again', await E((b) => { const g = window.__pb; return g.mode === 'story' && g.questOn() && JSON.stringify(g.p.quests) === b; }, before2));
  }
  await E(() => { const m = window.__pb.menu; });
  await boot(saved0); await E(() => { const m = window.__pb.menu, it = (m._items || m.items()).find((x) => x.label === 'Continue'); it.act(); }); await p.waitForTimeout(600);
  check(t + ': after the prize runs the story quest state is exactly as before', (await E(() => JSON.stringify(window.__pb.p.quests))) === before2);
  check(t + ': no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
  check(t + ': no game loop errors', !(await E(() => window.__pbErr)));
  await ctx.close();
}
await browser.close();
console.log('\n' + res.filter(Boolean).length + '/' + res.length + ' quest log checks passed');
process.exit(res.every(Boolean) ? 0 : 1);
