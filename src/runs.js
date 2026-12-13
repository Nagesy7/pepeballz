// Local recent runs (this device only): no network, no wallets, no prizes. Shown on the title screen.
export const RUNS_KEY = 'pepeballz.localruns.v1';
export const MAX = 8;
export function load(storage) { try { const a = JSON.parse(storage.getItem(RUNS_KEY) || '[]'); return Array.isArray(a) ? a.filter((r) => r && typeof r.kind === 'string' && Number.isFinite(r.at)).slice(-MAX) : []; } catch { return []; } }
export function add(storage, list, run) { const out = [...list, { ...run, at: run.at || Date.now() }].slice(-MAX); try { storage.setItem(RUNS_KEY, JSON.stringify(out)); } catch {} return out; }
const fmt = (ms) => Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0') + '.' + Math.floor((ms % 1000) / 100);
export const ago = (at, now = Date.now()) => { const m = Math.max(0, Math.round((now - at) / 60000)); return m < 1 ? 'now' : m < 60 ? m + 'm' : m < 1440 ? Math.round(m / 60) + 'h' : Math.round(m / 1440) + 'd'; };
export const NAMES = { rush: 'Boss Rush', hunt: 'Lily Hunt', tourney: 'Tourney', cate: 'Beat Cate', snap: 'Grumblesnap' };
export function line(r, now = Date.now()) {
  const n = NAMES[r.kind] || r.kind;
  if (r.kind === 'rush' || r.kind === 'hunt') return n + ' ' + fmt(r.ms || 0) + (r.deaths ? ' ' + r.deaths + 'x' : '') + '  ' + ago(r.at, now);
  if (r.kind === 'tourney') return n + ' #' + (r.place || '?') + '  ' + ago(r.at, now);
  return n + ' Lv ' + (r.level || 1) + '  ' + ago(r.at, now);
}
export const lines = (list, now = Date.now()) => [...list].reverse().map((r) => line(r, now));
