// Killfeed: a game's highlights drawn like the in-game killfeed (top right of the CS2 HUD).
//   plays(M, m)               the highlights of one match, as data
//   recentPlays(M, n)         highlights from the latest games, newest first
//   killfeed(list, M, link, { withMatch })   the HTML
// Only good things are listed: aces, big games, 1v3+ clutches, season bests, rank milestones.
import { esc, f, fmtDate, weaponIcon, kfIcon, plate } from './ui.js';

const n = v => (typeof v === 'number' && isFinite(v) ? v : 0);
const topWeapon = r => Object.entries(r.weapons || {}).filter(([, k]) => k > 0).sort((a, b) => b[1] - a[1])[0]?.[0] || null;

// season bests are worked out once per season
const bestCache = new Map();
function seasonBests(M, season) {
  if (bestCache.get(season)?.M === M) return bestCache.get(season);
  const rows = M.rowsFor({ season });
  const own = new Map();
  for (const r of rows) { if (r.rating == null) continue; own.set(r.player, Math.max(own.get(r.player) ?? -1, r.rating)); }
  const games = new Map(); for (const r of rows) games.set(r.player, (games.get(r.player) || 0) + 1);
  const out = { M, kills: Math.max(0, ...rows.map(r => n(r.kills))), adr: Math.max(0, ...rows.map(r => n(r.adr))), own, games };
  bestCache.set(season, out);
  return out;
}

export function plays(M, m) {
  const out = [], B = seasonBests(M, m.season);
  const add = (r, kind, badge, extra = {}) => out.push({ player: r.player, matchId: m.id, season: m.season, kind, badge, weapon: extra.weapon ?? topWeapon(r), hs: extra.hs ?? false, note: extra.note ?? '', plate: extra.plate ?? null, order: extra.order ?? 5 });
  for (const r of m.players) {
    if (n(r.k5)) add(r, 'ace', n(r.k5) > 1 ? `${n(r.k5)} aces` : 'Ace', { order: 0, hs: n(r.hsPct) >= 50 });
    for (const c of m.clutches) if (c.player === r.player && c.result === 'won' && /1v[345]/.test(c.situation)) add(r, 'clutch', `${c.situation} clutch`, { note: `round ${c.round}`, order: 1, weapon: null });
    if (n(r.kills) >= 30) add(r, 'kills', `${r.kills} kills`, { order: 2, hs: n(r.hsPct) >= 50 });
    else if (n(r.k4) >= 2) add(r, 'quads', `${n(r.k4)} quad kills`, { order: 3 });
    if (n(r.kills) && n(r.kills) === B.kills) add(r, 'skills', `Most kills of ${m.season}`, { note: `${r.kills}`, order: 2 });
    if (n(r.adr) && n(r.adr) === B.adr) add(r, 'sadr', `Highest damage of ${m.season}`, { note: `${f(r.adr, 1)} a round`, order: 2, weapon: null });
    if ((B.games.get(r.player) || 0) >= 5 && r.rating != null && r.rating >= B.own.get(r.player)) add(r, 'best', 'His best game of ' + m.season, { note: f(r.rating), order: 4, weapon: null });
    if (typeof r.pointsBefore === 'number' && typeof r.pointsChange === 'number') {
      const a = r.pointsBefore, b = a + r.pointsChange, band = Math.floor(b / 5000) * 5000;
      if (Math.floor(a / 5000) < Math.floor(b / 5000) && band >= 10000) add(r, 'rank', 'Reached', { plate: band, order: 3, weapon: null });
    }
  }
  return out.sort((a, b) => a.order - b.order);
}

export function recentPlays(M, count = 8) {
  const ms = [...M.matches].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id));
  const out = [];
  for (const m of ms) { for (const p of plays(M, m)) { out.push({ ...p, m }); if (out.length >= count) return out; } }
  return out;
}

export function killfeed(list, M, link, { withMatch = false } = {}) {
  if (!list.length) return '';
  const icon = p => p.kind === 'clutch' ? kfIcon('icon_bomb_default', 'clutch') : p.kind === 'rank' ? '' : p.weapon ? weaponIcon(p.weapon, 'kfw') : kfIcon('icon_skull_default', '');
  return `<ol class="kfeed">${list.map(p => {
    const m = p.m || M.matchById.get(p.matchId);
    return `<li><a class="kf" href="${link(withMatch ? 'match' : 'player', withMatch ? p.matchId : p.player)}">
      <b class="kfn">${esc(M.nickname(p.player))}</b>${icon(p)}${p.hs ? kfIcon('headshot', 'headshots') : ''}<span class="kfb">${esc(p.badge)}</span>${p.plate ? plate(p.plate) : ''}${p.note ? `<span class="kfx">${esc(p.note)}</span>` : ''}
    </a>${withMatch && m ? `<small class="kfm">${esc(m.map)} ${esc(m.score)} · ${esc(fmtDate(m.date, false))}</small>` : ''}</li>`;
  }).join('')}</ol>`;
}
