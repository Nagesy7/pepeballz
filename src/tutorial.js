// First-3-minutes tutorial: five short, skippable steps shown once (localStorage flag) to a brand-new story game.
// Pure module (no DOM) so unit tests can import it. Story mode only: never Hunt, Boss Rush or Tourney.
// Power upgrades / collar looks are taught by src/guide.js later (on first level-up), so they are NOT repeated here.
export const KEY = 'inu.tutorial.done';
export const STEPS = ['move', 'attack', 'special', 'pickup', 'menu'];
export const MOVE_PX = 48; // walk this far (world px) to finish "move"

// Plain, friendly copy. No urgency / prize words, no $KIBBLE, no Dragon Ball terms.
const T = {
  move: { title: 'Move',
    touch: 'Drag the joystick (bottom left) to walk around.',
    keys: 'Move with W A S D or the arrow keys.',
    pad: 'Move with the left stick.' },
  attack: { title: 'Hit',
    touch: 'Tap A to hit. Tap three times in a row for a combo.',
    keys: 'Press J (or Z) to hit. Press three times in a row for a combo.',
    pad: 'Press {a} to hit. Press three times in a row for a combo.' },
  special: { title: 'Howl',
    touch: 'Tap B to howl, a shot that costs 14 energy. Hold C to rest and refill.',
    keys: 'Press K (or X) to howl, a shot that costs 14 energy. Hold L (or C) to rest and refill.',
    pad: 'Press {y} to howl, a shot that costs 14 energy. Hold {lb} to rest and refill.' },
  pickup: { title: 'Pick up',
    touch: 'Walk over bones and items on the ground to pick them up. There is a bone in the village\u2019s top-left corner.',
    keys: 'Walk over bones and items on the ground to pick them up. There is a bone in the village\u2019s top-left corner.',
    pad: 'Walk over bones and items on the ground to pick them up. There is a bone in the village\u2019s top-left corner.' },
  menu: { title: 'Menu',
    touch: 'Tap the menu button (top right) for items, stats, saving and sound.',
    keys: 'Press Enter (or Esc) for items, stats, saving and sound.',
    pad: 'Press {st} for items, stats, saving and sound.' },
};
export const COPY = {
  steps: T,
  next: 'Next',
  skip: 'Skip tutorial',
  skipMenu: 'Skip tutorial',
  done: 'That is the basics. Find Elder Hachi by the pond, pup!',
  skipped: 'Tutorial skipped. Have fun, pup!',
};
// Soft ban list for copy (urgency / prize / Dragon Ball terms), asserted in tests.
export const BANNED = /hurry|limited|last chance|don't miss|guarantee|profit|prize|aura|saiyan|transform|power level|kamehameha|scouter|ki blast|\$kibble/i;

export const done = (store) => { try { return !!store?.getItem(KEY); } catch { return true; } }; // storage blocked: stay quiet
export const markDone = (store) => { try { store?.setItem(KEY, '1'); } catch {} };

// Only a brand-new story game that has not finished or skipped the tutorial.
export const shouldStart = (store, { mode = 'story' } = {}) => mode === 'story' && !done(store);

// Input kinds: 'touch' | 'keys' | 'pad'. Pad glyph names come from the caller (e.g. GP.GLYPHS[kind]).
export function text(step, input = 'keys', glyphs = {}) {
  const s = T[step]; if (!s) return '';
  return (s[input] || s.keys).replace(/\{(\w+)\}/g, (_, k) => glyphs[k] || k.toUpperCase());
}

export function create() { return { i: 0, ev: { move: 0, attack: 0, special: 0, pickup: 0, menu: 0 }, since: 0, finished: false, skipped: false }; }
export const current = (s) => (s.finished ? null : STEPS[s.i]);
export function satisfied(s, step = current(s)) {
  if (!step) return false;
  return step === 'move' ? s.ev.move >= MOVE_PX : (s.ev[step] || 0) >= 1;
}
// Record a real player action. Counts toward its step even if that step is not showing yet (so it is not asked twice).
export function note(s, ev, n = 1) { if (s.finished || !(ev in s.ev)) return; s.ev[ev] += n; }
// Advance after the current step is satisfied and has been on screen for at least minShow seconds. Returns 'next' | 'finish' | null.
export function step(s, dt, minShow = 0.7) {
  if (s.finished) return null; s.since += dt;
  if (!satisfied(s) || s.since < minShow) return null;
  return advance(s);
}
export function advance(s) { // also used by the Next button
  if (s.finished) return null; s.i++; s.since = 0;
  if (s.i >= STEPS.length) { s.finished = true; return 'finish'; } return 'next';
}
export function skip(s) { s.finished = true; s.skipped = true; }
