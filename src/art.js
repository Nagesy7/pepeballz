// Procedural pixel art (tiles, Cate, Pondo the toad, enemies, lilies, humans) in the Inu Verse palette: dark ink outlines, warm shading.
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return [c, g]; };
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const px = (g, x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); };
const INK = '#1a1420';
export function blob(g, cx, cy, rx, ry, fill, shade, hi, outline) {
  const inside = (x, y) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;
  for (let y = Math.floor(cy - ry) - 1; y <= cy + ry + 1; y++) for (let x = Math.floor(cx - rx) - 1; x <= cx + rx + 1; x++) {
    if (!inside(x, y)) continue;
    const edge = !inside(x + 1, y) || !inside(x - 1, y) || !inside(x, y + 1) || !inside(x, y - 1);
    const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
    let c = fill; if (shade && nx * 0.5 + ny > 0.45) c = shade; if (hi && nx * 0.7 + ny < -0.75 && nx * nx + ny * ny < 0.75) c = hi;
    px(g, x, y, edge && outline ? outline : c);
  }
}
const T = 16; export const tiles = {};
function tile(key, n, fn) { tiles[key] = []; for (let v = 0; v < n; v++) { const [c, g] = mk(T, T); seed = 7 + v * 131 + key.charCodeAt(0) * 17; fn(g, v); tiles[key].push(c); } }
function speck(g, base, cols, n) { g.fillStyle = base; g.fillRect(0, 0, T, T); for (let i = 0; i < n; i++) px(g, rnd() * T | 0, rnd() * T | 0, cols[rnd() * cols.length | 0]); }
const grass = (g) => { speck(g, '#6cbf4a', ['#5aa83e', '#7fcf57', '#5aa83e'], 22); for (let i = 0; i < 3; i++) { const x = rnd() * 13 | 0, y = 2 + rnd() * 12 | 0; px(g, x, y, '#4e9636'); px(g, x + 1, y - 1, '#4e9636'); px(g, x + 2, y, '#4e9636'); } };
tile('.', 4, grass);
tile(',', 2, (g) => { grass(g); for (let i = 0; i < 6; i++) px(g, rnd() * T | 0, rnd() * T | 0, '#9ee06e'); });
tile('f', 3, (g, v) => { grass(g); const cs = [['#fff4f0', '#f6c94c'], ['#ff8fb5', '#fff'], ['#ffe066', '#e07a2e']][v]; for (let i = 0; i < 4; i++) { const x = 2 + rnd() * 11 | 0, y = 2 + rnd() * 11 | 0; for (const [a, b] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) px(g, x + a, y + b, cs[0]); px(g, x, y, cs[1]); } });
tile('=', 3, (g) => speck(g, '#dcb878', ['#c9a062', '#e8cc94', '#b98d52'], 26));
tile('~', 2, (g, v) => { g.fillStyle = '#3b8bd4'; g.fillRect(0, 0, T, T); g.fillStyle = '#2f73b8'; g.fillRect(0, 12, T, 4); for (let i = 0; i < 3; i++) { const x = (i * 6 + v * 3) % 13, y = 3 + i * 4; g.fillStyle = '#7cc2f2'; g.fillRect(x, y, 4, 1); g.fillRect(x + 1, y - 1, 2, 1); } });
tile('B', 1, (g) => { for (let y = 0; y < T; y += 4) { g.fillStyle = '#b07a42'; g.fillRect(0, y, T, 3); g.fillStyle = '#d29a5a'; g.fillRect(0, y, T, 1); g.fillStyle = '#6e4524'; g.fillRect(0, y + 3, T, 1); } });
tile('T', 2, (g) => { grass(g); g.fillStyle = '#6e4524'; g.fillRect(6, 4, 4, 11); g.fillStyle = '#8f5d32'; g.fillRect(6, 4, 2, 11); g.fillStyle = '#3f2814'; g.fillRect(5, 15, 6, 1); });
tile('P', 1, (g) => { speck(g, '#b2a594', ['#9d907e', '#c4b8a8'], 20); g.fillStyle = '#5a3a20'; g.fillRect(6, 6, 4, 9); });
tile('R', 2, (g) => { grass(g); blob(g, 8, 9, 6.5, 5.5, '#9aa3ad', '#6f7781', '#c9d0d6', '#3e434a'); });
tile('r', 2, (g) => { speck(g, '#b2a594', ['#9d907e', '#c4b8a8'], 20); blob(g, 8, 9, 6.5, 5.5, '#8f8a84', '#625d58', '#bdb8b0', '#38342f'); });
tile('S', 2, (g) => { g.fillStyle = '#b8b2a8'; g.fillRect(0, 0, T, T); g.fillStyle = '#8c857a'; g.fillRect(0, 7, T, 1); g.fillRect(0, 15, T, 1); g.fillRect(7, 0, 1, 7); g.fillRect(3, 8, 1, 7); g.fillRect(12, 8, 1, 7); g.fillStyle = '#d0cbc2'; g.fillRect(0, 0, 7, 1); g.fillRect(8, 0, 8, 1); g.fillRect(4, 8, 8, 1); });
tile('g', 3, (g) => speck(g, '#b2a594', ['#9d907e', '#c4b8a8', '#8a7e6e'], 30));
tile('*', 3, (g) => speck(g, '#eef4fa', ['#d6e2ee', '#ffffff', '#c8d6e6'], 18));
tile('M', 2, (g, v) => { g.fillStyle = '#8a6a4a'; g.fillRect(0, 0, T, T); for (let x = 0; x < T; x += 4) { g.fillStyle = '#6e5236'; g.fillRect(x + (v * 2) % 4, 0, 1, T); } g.fillStyle = '#a88660'; g.fillRect(0, 0, T, 2); g.fillStyle = '#4e3824'; g.fillRect(0, 14, T, 2); for (let i = 0; i < 6; i++) px(g, rnd() * T | 0, 3 + rnd() * 10 | 0, '#b8956c'); });
tile('^', 1, (g) => { g.fillStyle = '#c44a3a'; g.fillRect(0, 0, T, T); for (let y = 0; y < T; y += 4) { g.fillStyle = '#9a3328'; g.fillRect(0, y + 3, T, 1); g.fillStyle = '#e06a52'; g.fillRect(0, y, T, 1); for (let x = (y / 4 % 2) * 4; x < T; x += 8) { g.fillStyle = '#9a3328'; g.fillRect(x, y, 1, 4); } } });
tile('H', 2, (g, v) => { g.fillStyle = '#f2e2c0'; g.fillRect(0, 0, T, T); g.fillStyle = '#8f5d32'; g.fillRect(0, 0, T, 2); g.fillRect(0, 14, T, 2); g.fillRect(0, 0, 2, T); if (v) { g.fillStyle = '#5a3a20'; g.fillRect(4, 4, 8, 7); g.fillStyle = '#8ed0f0'; g.fillRect(5, 5, 6, 5); g.fillStyle = '#d6f0ff'; g.fillRect(5, 5, 2, 2); g.fillStyle = '#5a3a20'; g.fillRect(8, 5, 1, 5); } });
tile('D', 1, (g) => { g.fillStyle = '#f2e2c0'; g.fillRect(0, 0, T, T); g.fillStyle = '#5a3a20'; g.fillRect(3, 2, 10, 14); g.fillStyle = '#8f5d32'; g.fillRect(4, 3, 8, 13); g.fillStyle = '#f6c94c'; g.fillRect(10, 9, 1, 2); });
tile('F', 1, (g) => { grass(g); g.fillStyle = '#8f5d32'; g.fillRect(0, 6, T, 2); g.fillRect(0, 11, T, 2); g.fillStyle = '#6e4524'; g.fillRect(2, 4, 3, 11); g.fillRect(11, 4, 3, 11); g.fillStyle = '#b07a42'; g.fillRect(2, 4, 1, 11); g.fillRect(11, 4, 1, 11); });
tile('A', 1, (g) => { g.fillStyle = '#b8b2a8'; g.fillRect(0, 0, T, T); g.fillStyle = '#6f6a62'; g.fillRect(1, 5, 14, 11); g.fillStyle = '#d0cbc2'; g.fillRect(1, 5, 14, 2); g.fillStyle = '#8c857a'; g.fillRect(2, 7, 12, 8); blob(g, 8, 5, 4.5, 3.5, '#4fc25a', '#2f8a3c', '#a6f0a0', '#1d4a22'); px(g, 6, 4, INK); px(g, 10, 4, INK); });

// ---- Chapter 2 tiles: marsh mud, cattails, reed gate, cave mouth, grotto floor / wall / deep pool, reed hook posts ----
tile('m', 2, (g) => { speck(g, '#7a6a3a', ['#6a5a30', '#8a7a48', '#5e4e28'], 28); g.fillStyle = '#5e7a8a'; g.fillRect(3 + (rnd() * 6 | 0), 9, 4, 1); });
tile('Q', 2, (g, v) => { grass(g); for (let i = 0; i < 4; i++) { const x = 1 + i * 4 + v; g.fillStyle = '#2d6a2a'; g.fillRect(x, 4 + (i % 2) * 2, 1, 12); g.fillStyle = '#4e9636'; g.fillRect(x + 1, 7, 1, 8); g.fillStyle = '#5a3a20'; g.fillRect(x - 1, 2 + (i % 2) * 2, 3, 5); g.fillStyle = '#8f5d32'; g.fillRect(x - 1, 2 + (i % 2) * 2, 1, 4); } });
tile('G', 1, (g) => { speck(g, '#dcb878', ['#c9a062', '#e8cc94'], 20); g.fillStyle = '#3f2814'; g.fillRect(0, 0, 4, 16); g.fillRect(12, 0, 4, 16); g.fillStyle = '#8f5d32'; g.fillRect(1, 0, 2, 16); g.fillRect(13, 0, 2, 16);
  for (let y = 3; y < 14; y += 3) { g.fillStyle = '#b8a050'; g.fillRect(3, y, 10, 2); g.fillStyle = '#8a7a30'; g.fillRect(3, y + 1, 10, 1); } g.fillStyle = '#f6c94c'; g.fillRect(7, 7, 2, 2); });
tile('O', 1, (g) => { g.fillStyle = '#8a6a4a'; g.fillRect(0, 0, T, T); g.fillStyle = '#4e3824'; g.fillRect(1, 2, 14, 14); g.fillStyle = '#1a1420'; g.fillRect(2, 4, 12, 12); g.fillStyle = '#2a2236'; g.fillRect(4, 6, 8, 10); });
tile('o', 3, (g) => { speck(g, '#5a6a6a', ['#4e5e5e', '#687878', '#4a5858'], 24); for (let i = 0; i < 3; i++) px(g, rnd() * T | 0, rnd() * T | 0, '#4f8f3c'); });
tile('W', 2, (g, v) => { g.fillStyle = '#3e4a56'; g.fillRect(0, 0, T, T); for (let x = 0; x < T; x += 4) { g.fillStyle = '#323c46'; g.fillRect(x + (v * 2) % 4, 0, 1, T); } g.fillStyle = '#5a6a78'; g.fillRect(0, 0, T, 2); g.fillStyle = '#262e36'; g.fillRect(0, 14, T, 2); for (let i = 0; i < 3; i++) { const x = rnd() * 14 | 0; g.fillStyle = '#3f7a3a'; g.fillRect(x, 2, 2, 2 + (rnd() * 5 | 0)); } });
tile('w', 2, (g, v) => { g.fillStyle = '#1f5a8a'; g.fillRect(0, 0, T, T); g.fillStyle = '#184a74'; g.fillRect(0, 11, T, 5); for (let i = 0; i < 3; i++) { const x = (i * 6 + v * 3) % 13, y = 3 + i * 4; g.fillStyle = '#4a90c8'; g.fillRect(x, y, 4, 1); } });
const post = (g) => { g.fillStyle = '#3f2814'; g.fillRect(5, 3, 6, 13); g.fillStyle = '#8f5d32'; g.fillRect(6, 3, 3, 13); g.fillStyle = '#b8a050'; g.fillRect(5, 8, 6, 2); g.fillStyle = '#1a1420'; g.fillRect(4, 0, 8, 4); g.fillStyle = '#c8c8d0'; g.fillRect(5, 1, 6, 2); g.fillStyle = '#ffffff'; g.fillRect(5, 1, 2, 1); };
tile('Y', 1, (g) => { speck(g, '#5a6a6a', ['#4e5e5e', '#687878'], 20); post(g); });
tile('y', 1, (g) => { grass(g); post(g); });
export const SOLID = new Set(['T', 'P', 'R', 'r', '^', 'H', 'D', 'M', 'A', '~', 'F', 'Q', 'G', 'W', 'w', 'Y', 'y']);
export const TALL = { T: 'canopy', P: 'pine' };
const [canopy, cg] = mk(26, 24); seed = 99; blob(cg, 13, 11, 12, 10.5, '#3f9a3a', '#2d7430', '#6cc456', '#1c4a20'); for (let i = 0; i < 16; i++) px(cg, 5 + rnd() * 16 | 0, 4 + rnd() * 12 | 0, rnd() < .5 ? '#5ab64a' : '#2d7430');
const [pine, pg] = mk(24, 28); for (let i = 0; i < 4; i++) blob(pg, 12, 5 + i * 5, 4 + i * 2.6, 4, i % 2 ? '#2f7a52' : '#36885c', '#215a3c', '#e8f2f8', '#123824');
export const tall = { canopy, pine };
// Cate, the Catnip Queen: original upright grey tabby queen (stripes, cream bib, gold crown, plum cape, curled tail). Same 64x58 cell.
function cate(sq, angry) {
  const [c, g] = mk(64, 58); const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); }, O = '#2a2430';
  const cy = 40 + sq * 2, bw = 17 + sq * 2, bh = 15 - sq * 2;
  for (let y = 18; y < 54; y++) { const w = Math.round(10 + (y - 18) * 0.6); R(32 - w, y, w * 2, 1, y % 3 ? '#6a2a5a' : '#5a204c'); } // cape
  for (let i = 0; i < 12; i++) blob(g, 54 - Math.sin(i / 3) * 3, 52 - i * 2.2, 2.4, 2.4, i % 3 ? '#9aa0aa' : '#5a5f6a', null, null, i > 9 ? O : null); // curled tail
  blob(g, 32, cy, bw, bh, '#9aa0aa', '#767b86', '#c4c8d0', O); blob(g, 32, cy + 2, bw * 0.45, bh * 0.75, '#f2e8d8', '#ddd0bc', null, null); // body + bib
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) R(32 + s * (bw - 4) - (s > 0 ? 3 : 0), cy - 6 + k * 5, 4, 1, '#5a5f6a'); // flank stripes
  for (const s of [-1, 1]) blob(g, 32 + s * 8, cy + bh - 1, 4, 2.5, '#c4c8d0', null, null, O); // front paws
  const hy = cy - bh - 6; blob(g, 32, hy, 12, 10, '#9aa0aa', '#767b86', '#c4c8d0', O); // head
  for (const s of [-1, 1]) for (let y = 0; y < 7; y++) for (let x = 0; x <= 6 - y; x++) px(g, Math.round(32 + s * 8 + x - (6 - y) / 2), hy - 8 - y, x === 0 || x === 6 - y ? O : (x > 1 && x < 5 - y ? '#e8b0b8' : '#9aa0aa'));
  for (let k = 0; k < 3; k++) R(28 + k * 3, hy - 9, 2, 3, '#5a5f6a'); // forehead "M" stripes
  for (const s of [-1, 1]) { const ex = 32 + s * 5; R(ex - 2, hy - 1, 5, 3, angry ? '#ffcf3a' : '#9ae06a'); R(ex, hy - 1, 1, 3, O); if (angry) R(ex - 3, hy - 3, 6, 1, O); }
  R(31, hy + 3, 3, 2, '#e88a9a'); R(30, hy + 5, 1, 1, O); R(34, hy + 5, 1, 1, O); R(31, hy + 6, 3, 1, O); // nose + small mouth
  for (const s of [-1, 1]) for (let k = 0; k < 2; k++) R(32 + s * 9 - (s > 0 ? 0 : 5), hy + 3 + k * 2, 6, 1, '#e8e8f0'); // whiskers
  R(25, hy - 16, 15, 3, '#f6c94c'); for (const x of [25, 30, 35, 39]) R(x, hy - 19, 1, 3, '#f6c94c'); R(31, hy - 15, 2, 1, '#ff5f6d'); // crown
  return c;
}
// Catnip Kits: Cate's tabby kittens (ginger/grey stripes, green eyes)
function kitten(f) { const [c, g] = mk(20, 18); const s = f ? 1 : 0, O = '#3a2418';
  for (const d of [-1, 1]) { g.fillStyle = O; g.fillRect(10 + d * 5 - 1, 3 + s, 3, 1); g.fillStyle = '#e09040'; g.fillRect(10 + d * 5 - 1, 4 + s, 3, 3); }
  blob(g, 10, 11 + s, 8 + s, 6 - s, '#e09040', '#b06a28', '#f4c088', O); g.fillStyle = '#b06a28'; for (let k = 0; k < 3; k++) g.fillRect(4 + k * 5, 7 + s, 2, 3);
  g.fillStyle = '#7ad04a'; g.fillRect(6, 9 + s, 2, 3); g.fillRect(12, 9 + s, 2, 3); g.fillStyle = O; g.fillRect(7, 9 + s, 1, 3); g.fillRect(13, 9 + s, 1, 3); g.fillStyle = '#f2e0c8'; g.fillRect(8, 13 + s, 4, 2); px(g, 9, 13 + s, '#e88a9a'); return c; }
function boar(f) { const [c, g] = mk(26, 21); blob(g, 13, 12, 11, 7, '#8a5a3a', '#5e3a22', '#b07a52', '#2e1a0e');
  for (let i = 0; i < 6; i++) { g.fillStyle = '#3f7a2e'; g.fillRect(5 + i * 3, 3 + (i % 2), 2, 4); px(g, 5 + i * 3, 2 + (i % 2), '#9ee06e'); }
  g.fillStyle = '#2e1a0e'; g.fillRect(6 + f, 18, 3, 3); g.fillRect(17 - f, 18, 3, 3); g.fillStyle = '#d88a7a'; g.fillRect(9, 13, 8, 4); px(g, 11, 14, '#5e3a22'); px(g, 14, 14, '#5e3a22');
  g.fillStyle = '#fff4e0'; g.fillRect(7, 13, 2, 3); g.fillRect(17, 13, 2, 3); g.fillStyle = INK; g.fillRect(9, 10, 2, 2); g.fillRect(15, 10, 2, 2); return c; }
function golem(f) { const [c, g] = mk(26, 29); blob(g, 5, 17 + f, 4, 5, '#8f8a84', '#625d58', '#bdb8b0', '#38342f'); blob(g, 21, 17 - f, 4, 5, '#8f8a84', '#625d58', '#bdb8b0', '#38342f');
  blob(g, 13, 16, 8, 9, '#a39e96', '#6f6a64', '#cfcac2', '#38342f'); blob(g, 13, 7, 6, 5, '#a39e96', '#6f6a64', '#cfcac2', '#38342f');
  g.fillStyle = '#6ff0ff'; g.fillRect(10, 6, 2, 2); g.fillRect(15, 6, 2, 2); g.fillStyle = '#4fc25a'; g.fillRect(11, 14, 4, 4); px(g, 11, 14, '#a6f0a0');
  g.fillStyle = '#38342f'; g.fillRect(8 - f, 25, 4, 3); g.fillRect(14 + f, 25, 4, 3); return c; }
export const ORBCOL = ['#ff6b8a', '#ffc83d', '#5cc8ff', '#6ee07a', '#b07bff']; // matches core LILIES colours
// Pondo the Pond Toad: original squat, warty, brown-olive toad. Small hooded eyes with gold irises and horizontal slit
// pupils, heavy brow ridges, a thin straight mouth (no lips), cream throat, lily-pad cap with a pink bud.
function toad(blink) { const [c, g] = mk(120, 90);
  const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  for (const s of [-1, 1]) blob(g, 60 + s * 44, 76, 13, 8, '#7a6a30', '#5a4a1e', '#9a8a48', '#2a2210'); // splayed hind legs
  blob(g, 60, 58, 46, 26, '#8c7c38', '#6a5a26', '#a89a54', '#2a2210'); // wide flat body
  blob(g, 60, 70, 30, 12, '#e8dcae', '#d4c690', null, null); // cream throat
  for (const [x, y, r] of [[30, 50, 3], [42, 44, 2.5], [80, 46, 3], [92, 54, 2.5], [52, 40, 2], [70, 40, 2], [24, 60, 2], [98, 62, 2]]) blob(g, x, y, r, r, '#a88a3a', '#6a5420', '#c8aa60', null); // warts
  for (const s of [-1, 1]) { const ex = 60 + s * 26; blob(g, ex, 36, 9, 7, '#8c7c38', '#6a5a26', '#a89a54', '#2a2210'); // low eye mounds
    blob(g, ex, 37, 6, 4.5, '#d8a830', '#b08420', '#f0d070', '#2a2210');
    if (blink) R(ex - 6, 36, 12, 2, '#5a4a1e'); else { R(ex - 4, 36, 9, 2, '#1a1008'); px(g, ex - 3, 35, '#fff6d0'); }
    R(ex - 9, 30, 18, 2, '#5a4a1e'); } // brow ridge
  R(30, 58, 60, 1, '#2a2210'); px(g, 29, 57, '#2a2210'); px(g, 90, 57, '#2a2210'); // thin straight mouth
  for (const s of [-1, 1]) { R(60 + s * 6 - 1, 47, 2, 1, '#2a2210'); } // nostrils
  for (const s of [-1, 1]) { blob(g, 60 + s * 22, 82, 7, 4, '#9a8a48', '#6a5a26', null, '#2a2210'); for (let k = -1; k <= 1; k++) R(60 + s * 22 + k * 4, 85, 2, 2, '#9a8a48'); } // front feet
  blob(g, 60, 20, 22, 6, '#4fa04a', '#357a34', '#7fd46c', '#173a18'); R(60, 14, 1, 7, '#173a18'); // lily-pad cap
  blob(g, 66, 13, 4, 4, '#ff8fb5', '#e06090', '#ffd0e0', '#5a1a30'); return c; }
// Pond Lily n: a water-lily blossom on a pad, one petal colour per lily (no glowing ball, no star count)
function orb(n) { const [c, g] = mk(14, 14); const col = ORBCOL[n - 1];
  blob(g, 7, 10, 6, 3, '#3f8a3a', '#2a6a2a', '#6ec85a', '#123a16'); g.clearRect(7, 9, 1, 3);
  for (const [x, y] of [[4, 6], [10, 6], [7, 3], [5, 3], [9, 3]]) blob(g, x, y, 2.2, 2.2, col, null, '#ffffff', '#123a16');
  blob(g, 7, 6, 1.6, 1.6, '#fff27a', null, null, null); return c; }
const [bone, bg] = mk(12, 8); bg.fillStyle = '#5a3a20'; bg.fillRect(0, 0, 12, 8); bg.clearRect(4, 0, 4, 1); bg.clearRect(4, 7, 4, 1); bg.fillStyle = '#fff4e0'; bg.fillRect(1, 1, 3, 6); bg.fillRect(8, 1, 3, 6); bg.fillRect(3, 2, 6, 4); bg.fillStyle = '#d8c8a8'; bg.fillRect(3, 5, 6, 1);
const [chest, chg] = mk(16, 14); chg.fillStyle = '#3f2814'; chg.fillRect(0, 2, 16, 12); chg.fillStyle = '#b07a42'; chg.fillRect(1, 3, 14, 10); chg.fillStyle = '#d29a5a'; chg.fillRect(1, 3, 14, 3); chg.fillStyle = '#f6c94c'; chg.fillRect(0, 6, 16, 2); chg.fillRect(7, 5, 2, 4);
// human ally, front-facing, matched to the 24x32 Inu sprite cell
function human(skin, hair, shirt, pants, long, step = 0, eye = INK) { const [c, g] = mk(24, 32); const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const l = step ? -1 : 0, r = step ? 0 : 0, l2 = step === 2 ? -1 : 0; // step 1: left leg lifted, step 2: right leg lifted
  R(7, 27 + (step === 1 ? -1 : 0), 4, 4, INK); R(13, 27 + (step === 2 ? -1 : 0), 4, 4, INK); R(7, 21, 10, 6, pants); R(7, 26 + (step === 1 ? -1 : 0), 4, 1, pants); R(13, 26 + (step === 2 ? -1 : 0), 4, 1, pants); R(11, 22, 1, 5, '#00000040');
  const al = step === 2 ? -1 : 0, ar = step === 1 ? -1 : 0;
  R(6, 14, 12, 8, shirt); R(4, 15 + al, 2, 6, shirt); R(18, 15 + ar, 2, 6, shirt); R(4, 21 + al, 2, 2, skin); R(18, 21 + ar, 2, 2, skin);
  blob(g, 12, 8, 6.5, 6.5, skin, '#e0a87a', null, INK); R(9, 8, 2, 2, eye); R(13, 8, 2, 2, eye); R(11, 11, 2, 1, '#8a4a3a'); R(7, 10, 1, 1, '#f0a0a0'); R(16, 10, 1, 1, '#f0a0a0');
  blob(g, 12, 4, 7, 3.5, hair, null, null, INK); R(5, 4, 2, long ? 12 : 4, hair); R(17, 4, 2, long ? 12 : 4, hair);
  if (eye !== INK) { R(9, 8, 1, 1, '#ffffff'); R(13, 8, 1, 1, '#ffffff'); for (const [x, h] of [[6, 3], [9, 4], [12, 5], [15, 4], [18, 3]]) R(x, 1 - h + 2, 2, h, hair); }
  return c; }
const H = { rin: ['#f4c8a0', '#3a2a6a', '#e0603a', '#2e4a7a', 1], tomo: ['#d8a070', '#e8e8e8', '#4a7a4a', '#6a5a3a', 0], aki: ['#e8b48a', '#6a3a1a', '#3a6a8a', '#3a3a3a', 0] };
// 'Focus' power-up for human allies: eyes glow, hair keeps its natural colour (no glowing/spiked hair)
const SPARK = { rin: '#3a2a6a', aki: '#6a3a1a' };
function humans() { const o = {}; for (const k in H) { o[k] = [0, 1, 0, 2].map((st) => human(...H[k], st)); if (SPARK[k]) o[k + '_spark'] = [0, 1, 0, 2].map((st) => human(H[k][0], SPARK[k], H[k][2], H[k][3], H[k][4], st, '#5ff0ff')); } return o; }

// Reedclaws (Chapter 2 enemy family): Reedclaw Scuttler (teal shell, coral claws) and Bubbleclaw (violet shell, blows bubbles)
function crab(f, col, shade, hi, claw, bub) { const [c, g] = mk(22, 17); const O = '#2a1418', R = (x, y, w, h, cc) => { g.fillStyle = cc; g.fillRect(x, y, w, h); };
  for (let i = 0; i < 3; i++) { const yy = 10 + i * 2 + ((i + f) % 2); R(1 + i, yy, 4, 1, O); R(17 - i, yy, 4, 1, O); }
  blob(g, 11, 11, 8, 5, col, shade, hi, O);
  for (const s of [-1, 1]) { R(11 + s * 3, 3, 1, 4, O); R(11 + s * 3 - 1, 1, 3, 3, '#fff4e0'); px(g, 11 + s * 3, 2, O); }
  const cy = f ? 5 : 6; blob(g, 3, cy, 3, 2.5, claw, shade, null, O); blob(g, 19, cy, 3, 2.5, claw, shade, null, O); R(1, cy - 1, 2, 1, O); R(19, cy - 1, 2, 1, O);
  R(9, 13, 4, 1, O); if (bub) { blob(g, 11, 15, 2, 2, '#bfe8ff', null, '#ffffff', '#3a6a9a'); } return c; }
// Grumblesnap: grumpy old mire turtle, mossy shell with a lily pad. poses: 0/1 idle, 2 crouch (lunge wind-up), 3 rear (slam wind-up), 4 shell (spin), 5 dizzy
function snapper(pose) { const [c, g] = mk(72, 54); const O = '#1e2a16', R = (x, y, w, h, cc) => { g.fillStyle = cc; g.fillRect(x, y, w, h); };
  const tuck = pose === 4, sy = pose === 3 ? 22 : 27;
  if (!tuck) for (const [lx, ly] of [[14, 45], [58, 45], [21, 48], [51, 48]]) blob(g, lx, ly - (pose === 3 && ly === 45 ? 6 : 0), 5, 4, '#6a7a3a', '#4e5e2a', '#8a9a52', O);
  blob(g, 36, sy, 26, 17, '#3f6a3a', '#2d5030', '#5a8a4a', O);
  for (const [x, y] of [[26, sy - 4], [36, sy - 8], [46, sy - 4], [30, sy + 5], [42, sy + 5]]) blob(g, x, y, 4.5, 3.5, '#4f7a3e', '#3a6034', null, '#2a4a26');
  blob(g, 30, sy - 13, 8, 3, '#4fa04a', '#357a34', '#7fd46c', '#173a18'); blob(g, 33, sy - 16, 2.5, 2.5, '#ff8fb5', '#e06090', '#ffd0e0', '#5a1a30');
  R(12, sy + 12, 48, 3, '#c8b078'); R(12, sy + 15, 48, 1, O);
  if (!tuck) { const hx = 36, hy = pose === 2 ? sy + 17 : pose === 3 ? sy - 2 : sy + 13 + (pose === 1 ? 1 : 0);
    blob(g, hx, hy, 11, 8, '#7a8a42', '#5a6a2e', '#9aaa5a', O); R(hx - 4, hy + 3, 9, 3, '#d8b048'); R(hx - 3, hy + 6, 7, 1, O);
    for (const s of [-1, 1]) { const ex = hx + s * 6; if (pose === 5) { R(ex - 2, hy - 3, 4, 1, '#fff4c0'); R(ex - 2, hy - 1, 4, 1, '#fff4c0'); R(ex - 1, hy - 2, 2, 1, O); }
      else { R(ex - 2, hy - 3, 4, 3, pose === 2 || pose === 3 ? '#ff5f6d' : '#fff4c0'); R(ex, hy - 3, 1, 3, O); R(ex - 3, hy - 5 + (s > 0 ? 0 : 0), 6, 1, O); } } }
  else { R(31, sy + 9, 3, 2, '#ff5f6d'); R(38, sy + 9, 3, 2, '#ff5f6d'); }
  return c; }
export function buildArt() {
  // Treat Piece: heart-shaped biscuit (tan crust, pink jam centre)
  const [treat, tg] = mk(12, 11); blob(tg, 3.5, 3.5, 3.2, 3.2, '#e8b870', '#c08a48', '#fff0c8', '#4a2a14'); blob(tg, 8.5, 3.5, 3.2, 3.2, '#e8b870', '#c08a48', '#fff0c8', '#4a2a14');
  for (let y = 4; y < 11; y++) { const w = Math.max(0, 6 - (y - 4)); tg.fillStyle = '#4a2a14'; tg.fillRect(6 - w - 1, y, w * 2 + 2, 1); tg.fillStyle = '#e8b870'; tg.fillRect(6 - w, y, w * 2, 1); } tg.fillStyle = '#ff7aa8'; tg.fillRect(4, 4, 4, 2); tg.fillRect(5, 6, 2, 1);

  return { tiles, SOLID, TALL, tall, cate: [cate(0, 0), cate(1, 0), cate(0, 1), cate(-1, 1)], kitten: [kitten(0), kitten(1)], boar: [boar(0), boar(1)], golem: [golem(0), golem(1)], crab: [0, 1].map((f) => crab(f, '#3fa0a0', '#2a7878', '#7ad0c8', '#ff7a5a')), bubbler: [0, 1].map((f) => crab(f, '#7a6ad0', '#544aa0', '#a89cf0', '#8ad8ff', 1)), snap: [0, 1, 2, 3, 4, 5].map(snapper),
    toad: [toad(0), toad(1)], treat, orbs: [1, 2, 3, 4, 5].map(orb), bone, chest, humans: humans() };
}
