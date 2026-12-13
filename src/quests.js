// Quest log + map markers for the story (pure module, no DOM, so node tests can import it).
// Story mode only: the game never calls any of this in Hunt, Boss Rush or Tourney. Rewards are in-game only (Bones, or a free earned title);
// nothing here costs or pays $KIBBLE, nothing is random, and nothing touches prize boards or the economy beyond small one-time Bones.
import { LILIES, LILY_COUNT, normQuests, treatCount, hearts, TREAT_TOTAL } from './core.js';
import { ch2Open, allCopy as ch2Copy } from './chapter2.js';
import * as MG from './minigames.js';

export const AREA_NAMES = { village: 'Pawpaw Village', forest: 'Whisker Woods', mountain: 'Fang Peak', marsh: 'Reedwater Marsh', grotto: 'Lilyroot Grotto' };
export const AREA_ORDER = ['village', 'forest', 'mountain'];
// World map pages: Chapter 1 areas, then (once the reed gate opens) the Chapter 2 areas
export const MAP_PAGES = [{ title: 'Chapter 1', ids: ['village', 'forest', 'mountain'] }, { title: 'Chapter 2', ids: ['marsh', 'grotto'] }];
export const mapPages = (p) => (ch2Open(p) ? MAP_PAGES : MAP_PAGES.slice(0, 1));
export const pageOf = (area) => Math.max(0, MAP_PAGES.findIndex((g) => g.ids.includes(area)));
export const ensure = (p) => (p.quests = normQuests(p.quests)); // old saves have no p.quests: this adds the empty quest state without touching anything else

const hasLily = (id) => (p) => !!p.orbs?.includes(id);
const lilyName = (id) => LILIES.find((l) => l.id === id)?.name || 'lily';
// Main quest "Restore the Pond": ordered steps. Coordinates are tile units (same as world.js). A step is done when its fact is true in the
// save (so lilies a player already collected count automatically) and it then stays done (sticky, saved in p.quests.main.done).
export const MAIN = [
  { id: 'elder', short: 'Talk to Elder Hachi', label: 'Talk to Elder Hachi by the pond', area: 'village', x: 21.5, y: 8, done: (p) => !!p.flags?.metElder || (p.orbs?.length || 0) > 0 },
  { id: 'orb2', short: 'Find the Sun Lily', label: 'Find the Sun Lily in Pawpaw Village', area: 'village', x: 35, y: 26, done: hasLily('orb2') },
  { id: 'orb3', short: 'Find the Sky Lily', label: 'Find the Sky Lily in Whisker Woods', area: 'forest', x: 11, y: 27, done: hasLily('orb3') },
  { id: 'orb4', short: 'Find the Moss Lily', label: 'Find the Moss Lily, east Whisker Woods', area: 'forest', x: 44, y: 26, done: hasLily('orb4') },
  { id: 'cate', short: 'Beat Cate on Fang Peak', label: 'Beat Cate at the top of Fang Peak', area: 'mountain', x: 20, y: 7, done: (p) => !!p.flags?.cateDown && hasLily('orb5')(p),
    dyn: (p) => (p.flags?.cateDown && !hasLily('orb5')(p) ? { short: 'Take the Dusk Lily', label: 'Take the Dusk Lily Cate dropped' } : null) },
  { id: 'pond', short: 'Restore the pond', label: 'Restore the pond at the basin', area: 'village', x: 20, y: 6.2, done: (p) => !!p.flags?.pondRestored },
];
// Chapter 2 "Reedwater Marsh": only shown / tracked once Chapter 1 is finished (Cate beaten + pond restored)
const fl = (k) => (p) => !!p.flags?.[k];
export const MAIN2 = [
  { id: 'gate', short: 'Go west to Reedwater Marsh', label: 'Go through the reed gate, west road', area: 'village', x: 1.5, y: 14.5, done: fl('ch2Visited') },
  { id: 'juni', short: 'Talk to Reed Warden Juni', label: 'Talk to Reed Warden Juni in the marsh', area: 'marsh', x: 24, y: 17.5, done: fl('metJuni') },
  { id: 'grotto', short: 'Find Lilyroot Grotto', label: 'Find Lilyroot Grotto, north boardwalk', area: 'marsh', x: 21, y: 3, done: fl('grottoFound') },
  { id: 'hook', short: 'Find the Cattail Hook', label: 'Find the Cattail Hook in the first chamber', area: 'grotto', x: 14, y: 33, done: fl('hook') },
  { id: 'snap', short: 'Calm Grumblesnap', label: 'Calm Grumblesnap past the deep pools', area: 'grotto', x: 18, y: 7, done: fl('snapDown') },
  { id: 'report', short: 'Tell Juni the grotto is calm', label: 'Tell Juni the grotto is calm', area: 'marsh', x: 24, y: 17.5, done: fl('ch2Clear') },
];
export function mainSteps2(p) { const q = ensure(p); return MAIN2.map((s) => ({ id: s.id, short: s.short, label: s.label, area: s.area, x: s.x, y: s.y, done: !!q.main.done['c2_' + s.id] || !!s.done(p) })); }
export const ch2Complete = (p) => ch2Open(p) && mainSteps2(p).every((s) => s.done);
export const lilyCount = (p) => (p.orbs || []).filter((id) => LILIES.some((l) => l.id === id)).length;
const stepText = (s, p) => ({ short: s.short, label: s.label, ...(s.dyn?.(p) || {}) });
export function mainSteps(p) {
  const q = ensure(p);
  return MAIN.map((s) => { const t = stepText(s, p); return { id: s.id, short: t.short, label: t.label, area: s.area, x: s.x, y: s.y, done: !!q.main.done[s.id] || !!s.done(p) }; });
}
// Mark newly satisfied steps as done (sticky). Returns the ids that just completed.
export function sync(p) {
  const q = ensure(p), out = [];
  for (const s of MAIN) if (!q.main.done[s.id] && s.done(p)) { q.main.done[s.id] = true; out.push(s.id); }
  if (ch2Open(p)) for (const s of MAIN2) if (!q.main.done['c2_' + s.id] && s.done(p)) { q.main.done['c2_' + s.id] = true; out.push('c2_' + s.id); }
  return out;
}
const ch1Objective = (p) => mainSteps(p).find((s) => !s.done) || null;
// Current goal: the next Chapter 1 step, then (once the gate is open) the next Chapter 2 step. null = everything done.
export const mainObjective = (p) => ch1Objective(p) || (ch2Open(p) ? mainSteps2(p).find((s) => !s.done) || null : null);
export const mainComplete = (p) => !ch1Objective(p); // Chapter 1 finished

// Side quests from villagers already in the game. Rewards: small one-time Bones (and one free earned title). No random rewards.
export const SIDE = [
  { id: 'pip_bone', giver: 'pup', giverName: 'Pip', area: 'village', x: 9, y: 12, name: "Pip's Squeaky Bone", goal: 1, reward: { bones: 25 },
    item: { area: 'forest', x: 7.5, y: 7.5, name: 'the squeaky bone' },
    hint: { new: 'Talk to Pip in the village. Reward: 25 bones.', active: 'Find the squeaky bone in the sunny clearing, north-west Whisker Woods.', ready: 'Take the squeaky bone back to Pip in Pawpaw Village.', done: 'Done. Pip is thrilled.' },
    talk: {
      offer: [['Pip', 'Psst! I lost my squeaky bone out in Whisker Woods. It rolled into the sunny clearing past the first bend. Squeak, squeak, gone!'], ['Pip', 'Could you fetch it? I would go myself, but the kits look HUGE from down here.']],
      active: [['Pip', 'Squeaky bone, squeaky bone! Try the sunny clearing in the north-west of Whisker Woods.']],
      ready: [['Pip', 'SQUEAK! You found it! You are the best pup in Pawpaw Village!'], ['Pip', 'Here, I saved these bones from my allowance. Do not spend them all on jerky!']],
      done: [['Pip', 'Squeak! Squeak! Best. Day. Ever.']] } },
  { id: 'shiro_kits', giver: 'shiro', giverName: 'Scout Shiro', area: 'forest', x: 22, y: 12.5, name: 'Tidy the Woods', goal: 5, reward: { bones: 40 }, ev: 'kit', evArea: 'forest',
    mark: { area: 'forest', x: 25, y: 15 },
    hint: { new: 'Talk to Scout Shiro in Whisker Woods. Reward: 40 bones.', active: 'Bonk Catnip Kits in Whisker Woods. Shiro keeps count.', ready: 'Tell Scout Shiro the paths are clear.', done: 'Done. The woods are tidy.' },
    talk: {
      offer: [['Scout Shiro', 'Those tabby kits are getting bold. Five of them are sunbathing on the Whisker Woods paths like they own the place.'], ['Scout Shiro', 'Bonk five for me, right here in the woods, and I will make it worth your while. Firm, not cruel.']],
      active: [['Scout Shiro', 'Still some kits lounging about. Keep bonking them, right here in the woods.']],
      ready: [['Scout Shiro', 'That is five! The paths are clear and my ears can finally relax.'], ['Scout Shiro', 'Take these bones. You earned every one.']],
      done: [['Scout Shiro', 'Quiet woods, happy scout. Thank you, pup.']] } },
  { id: 'tomo_tea', giver: 'tomo', giverName: 'Old Tomo', area: 'village', x: 11, y: 24.5, name: 'A Cup for Old Tomo', goal: 1, reward: { bones: 20, cosmetic: 'daily_friend' }, consume: 'tea',
    hint: { new: 'Talk to Old Tomo in Pawpaw Village. Reward: 20 bones and the Good Neighbour title.', active: 'Get a Lily Tea (Biscuit Bram sells it; one grows in Whisker Woods) for Tomo.', ready: 'You have a Lily Tea. Take it to Old Tomo.', done: 'Done. Tomo is warm and cosy.' },
    talk: {
      offer: [['Old Tomo', 'My bones ache like a pond in a dry spell. A warm cup of Lily Tea would set me right.'], ['Old Tomo', 'Bring me one and I will be grateful. Bram sells it, and a cup grows wild up in Whisker Woods.']],
      active: [['Old Tomo', 'One Lily Tea, pup. Bram has it, or look in the woods. No rush, I am not going anywhere.']],
      ready: [['Old Tomo', 'Ahh. Warm paws, warm heart. Thank you, pup.'], ['Old Tomo', 'Folk around here will call you a good neighbour. Here is a little thanks.']],
      done: [['Old Tomo', 'That tea warmed my old bones right up.']] } },
];
export const GIVERS = SIDE.map((s) => s.giver);
export const sideDef = (id) => SIDE.find((s) => s.id === id) || null;
export const giverQuest = (npcId) => SIDE.find((s) => s.giver === npcId) || null;

export function sideProgress(p, id) {
  const d = sideDef(id); if (!d) return 0; const st = ensure(p).side[id]; if (st?.s === 'done') return d.goal;
  if (!st) return 0; if (d.consume) return Math.min(d.goal, p.inventory?.[d.consume] || 0); return Math.min(d.goal, st.n || 0);
}
// 'new' (not taken) -> 'active' -> 'ready' (turn it in) -> 'done'
export function sideStatus(p, id) {
  const d = sideDef(id); if (!d) return 'new'; const st = ensure(p).side[id];
  if (!st) return 'new'; if (st.s === 'done') return 'done';
  return sideProgress(p, id) >= d.goal ? 'ready' : 'active';
}
export function accept(p, id) { const d = sideDef(id); if (!d || sideStatus(p, id) !== 'new') return false; ensure(p).side[id] = { s: 'active', n: 0 }; return true; }
// Count an event (e.g. a Catnip Kit bonked) toward active quests. Returns the ids that gained progress.
export function note(p, ev, area) {
  const out = []; for (const d of SIDE) { const st = ensure(p).side[d.id]; if (!st || st.s !== 'active' || d.ev !== ev || (d.evArea && d.evArea !== area) || (st.n || 0) >= d.goal) continue; st.n = (st.n || 0) + 1; out.push(d.id); }
  return out;
}
// World pickups that belong to active quests (not yet collected). Used to draw and collect them; empty unless the quest is active.
export function worldItems(p, area) {
  return SIDE.filter((d) => d.item && d.item.area === area && sideStatus(p, d.id) === 'active').map((d) => ({ quest: d.id, ...d.item }));
}
export function collect(p, id) { const d = sideDef(id), st = ensure(p).side[id]; if (!d?.item || !st || st.s !== 'active' || (st.n || 0) >= d.goal) return false; st.n = d.goal; return true; }
// Turn in a ready quest: pays the one-time reward. The game applies the cosmetic (if any) to its own free-unlock list.
export function turnIn(p, id) {
  const d = sideDef(id); if (!d || sideStatus(p, id) !== 'ready') return { ok: false };
  if (d.consume) { if (!(p.inventory?.[d.consume] > 0)) return { ok: false }; p.inventory[d.consume]--; if (p.inventory[d.consume] <= 0) delete p.inventory[d.consume]; }
  p.bones = (p.bones || 0) + (d.reward.bones || 0); ensure(p).side[id] = { s: 'done', n: d.goal };
  return { ok: true, bones: d.reward.bones || 0, cosmetic: d.reward.cosmetic || null, name: d.name };
}
export const sideHint = (p, id) => sideDef(id)?.hint[sideStatus(p, id)] || '';
export function sideRow(p, id) {
  const d = sideDef(id), s = sideStatus(p, id), n = sideProgress(p, id);
  const tail = s === 'new' ? 'not started' : s === 'active' ? (d.goal > 1 ? n + '/' + d.goal : 'in progress') : s === 'ready' ? 'turn in!' : 'DONE';
  return d.name + ': ' + tail;
}

// ---- text for the quest log, the HUD tracker and the map ----
export function logLines(p) {
  const n = lilyCount(p), steps = mainSteps(p), cur = steps.find((s) => !s.done), out = [(mainComplete(p) ? 'Chapter 1 CLEAR! Restore the Pond' : 'Chapter 1: Restore the Pond') + '   Lilies ' + n + '/' + LILY_COUNT];
  if (ch2Open(p)) { const s2 = mainSteps2(p), c2 = s2.find((s) => !s.done); out.push(c2 ? 'Chapter 2: Reedwater Marsh' : 'Chapter 2 CLEAR! Reedwater Marsh'); for (const s of s2) out.push((s.done ? '[x] ' : s === c2 ? '[>] ' : '[ ] ') + s.label); }
  else for (const s of steps) out.push((s.done ? '[x] ' : s === cur ? '[>] ' : '[ ] ') + s.label);
  out.push('Treat Pieces ' + treatCount(p) + '/' + TREAT_TOTAL + ' (4 = +1 heart, hearts +' + hearts(p) + ')');
  if (MG.unlocked(p)) out.push('Pond fun: fish journal ' + MG.caughtCount(p) + '/' + MG.FISH_TOTAL + ', Pond-ball best ' + MG.best(p));
  out.push('Side quests from the village folk:');
  return out;
}
export function infoColor(line) { return line.startsWith('Treat') ? '#ff9ad8' : line.startsWith('Pond fun') ? '#7fe0ff' : line.startsWith('[x]') ? '#9effa0' : line.startsWith('[>]') ? '#ffe066' : line.startsWith('Chapter') ? '#f6e7c8' : line.startsWith('Side') ? '#8ad8ff' : null; }
export function trackerLines(p) {
  const out = [], o = mainObjective(p);
  out.push(o ? 'Quest: ' + o.short + (mainComplete(p) ? ' (Ch 2)' : ' (' + lilyCount(p) + '/' + LILY_COUNT + ')') : ch2Open(p) ? 'Chapter 2 clear! More of the trail soon' : 'Chapter 1 clear! Side quests are in the Quest Log');
  const s = SIDE.find((d) => ['ready', 'active'].includes(sideStatus(p, d.id)));
  if (s) { const st = sideStatus(p, s.id); out.push('Side: ' + s.name + (st === 'ready' ? ': turn in' : s.goal > 1 ? ' ' + sideProgress(p, s.id) + '/' + s.goal : '')); }
  return out;
}
// What the little bubble above a villager's head should show (null = nothing). '?' = new quest, '!' = ready to turn in.
export function npcMarker(p, npcId) {
  if ((npcId === 'nori' || npcId === 'pebble') && MG.unlocked(p)) return MG.ensure(p).tried[npcId === 'nori' ? 'fishing' : 'pondball'] ? null : 'new';
  const d = giverQuest(npcId); if (!d) return null; const s = sideStatus(p, d.id);
  return s === 'new' ? 'new' : s === 'ready' ? 'turnin' : null;
}
// All map markers (tile coords). kind: 'main' (current objective), 'new' (?), 'turnin' (!), 'task' (where to go for an active side quest).
export function mapMarkers(p) {
  const out = [], o = mainObjective(p);
  if (o) out.push({ kind: 'main', area: o.area, x: o.x, y: o.y, label: o.short });
  for (const d of SIDE) {
    const s = sideStatus(p, d.id);
    if (s === 'new') out.push({ kind: 'new', quest: d.id, area: d.area, x: d.x, y: d.y, label: d.name, npc: d.giver });
    else if (s === 'ready') out.push({ kind: 'turnin', quest: d.id, area: d.area, x: d.x, y: d.y, label: d.name, npc: d.giver });
    else if (s === 'active') {
      let m = d.item ? { area: d.item.area, x: d.item.x, y: d.item.y } : d.mark;
      if (d.id === 'tomo_tea') m = p.flags?.['got_f_tea'] ? { area: 'village', x: 31, y: 12 } : { area: 'forest', x: 10, y: 5 }; // the wild cup, else Biscuit Bram
      if (m) out.push({ kind: 'task', quest: d.id, area: m.area, x: m.x, y: m.y, label: d.name });
    }
  }
  if (MG.unlocked(p)) { const t = MG.ensure(p).tried; out.push({ kind: t.fishing ? 'task' : 'new', area: 'village', x: 14.5, y: 26.5, label: 'Fishing', npc: 'nori' }, { kind: t.pondball ? 'task' : 'new', area: 'village', x: 17.5, y: 21.5, label: 'Pond-ball', npc: 'pebble' }); }
  return out;
}
// Soft ban list for quest copy (urgency / gambling / prize / money / Dragon Ball terms); asserted in tests.
export const BANNED = /hurry|limited|last chance|don't miss|guarantee|profit|prize|lucky|spin to|gacha|loot ?box|random|odds|wager|bet |jackpot|\$kibble|saiyan|super saiyan|kamehameha|scouter|ki blast|power level|dragon ?ball|senzu|capsule corp/i;
export const allCopy = () => [...ch2Copy(), ...MG.copy(), ...MAIN2.flatMap((s) => [s.short, s.label]), ...SIDE.flatMap((d) => [d.name, ...Object.values(d.hint), ...Object.values(d.talk).flat().map((l) => l[1])]), ...MAIN.flatMap((s) => [s.short, s.label, s.dyn?.({ flags: { cateDown: true }, orbs: [] })?.label || s.label])];
