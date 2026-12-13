// Chapter 2: Reedwater Marsh + Lilyroot Grotto (pure rules, no DOM, so node tests can import it). Story mode only.
export const CH2_AREAS = ['marsh', 'grotto'];
export const CH2_NPCS = ['juni'];
// Chapter 2 opens only after Chapter 1 is finished: Cate beaten AND the pond restored.
export const ch2Open = (p) => !!(p && p.flags && p.flags.cateDown && p.flags.pondRestored);
export const NAMES = { region: 'Reedwater Marsh', dungeon: 'Lilyroot Grotto', item: 'Cattail Hook', family: 'Reedclaws', crab: 'Reedclaw Scuttler', bubbler: 'Bubbleclaw', boss: 'Grumblesnap', warden: 'Reed Warden Juni' };
export const WATER = '~w', POSTS = 'Yy';
// Cattail Hook: face a reed post across water and press attack. get(x,y) returns the tile char, solid(ch) says if it blocks.
// Returns { post, land } (tile coords) or null. Needs at least one water tile between you and the post, and a dry tile to land on.
export function hookTarget(get, solid, tx, ty, dx, dy, range = 8) {
  let crossed = 0;
  for (let k = 1; k <= range; k++) { const x = tx + dx * k, y = ty + dy * k, c = get(x, y);
    if (WATER.includes(c)) { crossed++; continue; }
    if (POSTS.includes(c)) { if (!crossed || k < 2) return null; const lx = x - dx, ly = y - dy, lc = get(lx, ly); if (WATER.includes(lc) || solid(lc)) return null; return { post: { x, y }, land: { x: lx, y: ly } }; }
    if (solid(c)) return null; }
  return null;
}
// Grumblesnap (mid-boss): every attack has a telegraph (tele, seconds) before it can hurt you, then a recovery window.
export const SNAP_HP = 560;
export const SNAP_MOVES = {
  walk: { dur: 1.4, speed: 26, dmg: 12 },
  lunge: { tele: 0.8, act: 0.45, rec: 0.6, speed: 230, dmg: 20 },
  slam: { tele: 0.9, act: 0.25, rec: 0.6, radius: 52, dmg: 18 },
  bubbles: { tele: 0.7, act: 0.2, rec: 0.5, n: 5, spread: 0.55, speed: 95, dmg: 10 },
  spin: { tele: 0.8, act: 2.2, rec: 1.6, speed: 150, dmg: 16 }, // rec = dizzy: takes extra damage
};
export const SNAP_ORDER = ['walk', 'lunge', 'walk', 'bubbles', 'walk', 'slam'];
export const SNAP_RAGE_ORDER = ['walk', 'lunge', 'bubbles', 'spin', 'walk', 'slam', 'lunge'];
export const snapNext = (seq, rage) => { const o = rage ? SNAP_RAGE_ORDER : SNAP_ORDER; const i = (seq + 1) % o.length; return { seq: i, st: o[i] }; };
export const REWARDS = { snap: { bones: 80, xp: 120 }, report: { bones: 50 } };
// Save guard (used by core.migrate): a save that has not finished Chapter 1 can never sit in a Chapter 2 area.
export function guardSave(p) { if (CH2_AREAS.includes(p.area) && !ch2Open(p)) { p.area = 'village'; p.x = 20 * 16 + 8; p.y = 18 * 16; } return p; }
export const TALK = {
  elderOpen: [['Elder Hachi', 'Did you hear that creak? The old reed gate west of the village has swung open!'], ['Elder Hachi', 'Cate\'s pawprints lead that way, into Reedwater Marsh. Follow the road west when you are ready.']],
  gateShut: 'The reed gate is stuck shut. Finish Chapter 1 and restore the pond first.',
  juniMeet: [['Reed Warden Juni', 'Oh! A pup from Pawpaw? I am Juni. I keep watch over Reedwater Marsh.'], ['Reed Warden Juni', 'Cate splashed through here in a royal huff and woke Grumblesnap, the old turtle who naps in Lilyroot Grotto.'], ['Reed Warden Juni', 'Now the pools churn and the Reedclaw crabs snip at everything. The grotto is up the boardwalk, to the north.'], ['Reed Warden Juni', 'Deep water inside. Old wardens left a Cattail Hook in the first chamber. Face a reed post across the water and press attack to zip over.']],
  juniWait: [['Reed Warden Juni', 'Lilyroot Grotto is north, up the boardwalk. Mind the raised claws: a Reedclaw always lifts its pincer before it snips.']],
  juniHook: [['Reed Warden Juni', 'You found the Cattail Hook! Face a reed post across the water and press attack to zip over. Grumblesnap waits past the second pool.']],
  juniReport: [['Reed Warden Juni', 'The pools are calm! You settled Grumblesnap?'], ['Reed Warden Juni', 'He only wanted his nap back. Thank you, pup. Here are some bones, with the wardens\' thanks.'], ['Reed Warden Juni', 'Cate\'s royal pawprints lead on past the marsh toward the misty hills. That trail is for another day.']],
  juniDone: [['Reed Warden Juni', 'Reedwater Marsh is peaceful again. Come splash about any time.']],
  snapIntro: [['Grumblesnap', 'GRRRMMM... Who stomps in my grotto? First a shouting cat, now a yapping pup!'], ['Grumblesnap', 'Watch my shell, pup. When I crouch, rear up or puff, you had better move!']],
  snapDown: [['Grumblesnap', 'Hrrmm... all right, all right. You are tougher than you look.'], ['Grumblesnap', 'That royal cat kicked my pool and stole my nap. I will sleep now. Quietly.'], ['Shiba', 'Woof! The grotto is calm. Time to tell Juni.']],
  hookGot: 'Cattail Hook! Face a reed post across water, then press attack to zip over.',
  noHook: 'A sturdy reed post across the water. You need something to hook it with.',
  crabs: 'Reedclaw crabs! A Scuttler lifts its claw before it snips; a Bubbleclaw puffs up before it spits.',
};
export const allCopy = () => [...Object.values(NAMES), ...Object.values(TALK).flatMap((v) => (Array.isArray(v) ? v.map((l) => l[1]) : [v]))];
