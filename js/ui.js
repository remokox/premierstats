// Shared building blocks. Every function returns an HTML string; anything that
// comes from the data goes through esc().
import { summary } from './data.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const f = (v, d = 2) => (v == null || !isFinite(v) ? '–' : Number(v).toFixed(d));
export const pct = (v, d = 1) => (v == null || !isFinite(v) ? '–' : (v * 100).toFixed(d) + '%');
export const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : '');
export const fmtDate = (s, long = true) => new Date(s + 'T12:00:00').toLocaleDateString('en-GB',
  long ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short', year: 'numeric' });

// ---- assets --------------------------------------------------------------------
export const ASSETS = { photos: {}, img: 'img/' };
const MAP_IMG = { 'Ancient': 'ancient', 'Anubis': 'anubis', 'Cache': 'cache', 'Dust II': 'dust2', 'Inferno': 'inferno',
  'Mirage': 'mirage', 'Nuke': 'nuke', 'Overpass': 'overpass', 'Train': 'train' };
export const MAP_NAMES = Object.keys(MAP_IMG);
// official map emblems (img/maps/), like the in-game map picker; Vertigo has an emblem but no art
const MAP_EMB = { ...MAP_IMG, 'Vertigo': 'vertigo' };
export const mapEmblem = (map, cls = 'memb') => (MAP_EMB[map] ? `<img class="${cls}" src="${ASSETS.img}maps/${MAP_EMB[map]}.png" alt="" loading="lazy">` : '');
export const mapImg = map => (MAP_IMG[map] ? `${ASSETS.img}${MAP_IMG[map]}.jpg` : null);
const photoUrl = p => (ASSETS.photos[p] ? `${ASSETS.img}${ASSETS.photos[p]}.jpg` : null);

// A picture that falls back: Steam avatar -> photo -> initial (see the error
// listener in app.js, which walks data-fb).
export function pic(M, player, cls = 'ph', { avatar = true } = {}) {
  const urls = [avatar && M.players.get(player)?.avatar, photoUrl(player)].filter(Boolean);
  const initial = esc((M.players.get(player)?.short || player).slice(0, 1).toUpperCase());
  if (!urls.length) return `<span class="${cls}">${initial}</span>`;
  return `<img class="${cls}" src="${esc(urls[0])}" data-fb="${esc(urls.slice(1).join('|'))}" data-initial="${initial}" alt="" loading="lazy">`;
}

// ---- small pieces -------------------------------------------------------------------
const band = v => (v == null ? ['rgba(255,255,255,.14)', '#c9d3dd'] : v >= 30000 ? ['#e8c33a', '#1d1600'] : v >= 25000 ? ['#C0202C', '#fff']
  : v >= 20000 ? ['#B83DBA', '#fff'] : v >= 15000 ? ['#8E44AD', '#fff'] : v >= 10000 ? ['#4B8FD6', '#fff'] : v >= 5000 ? ['#A0D2E8', '#0b1622'] : ['#8b97a3', '#0e131a']);
export const plate = v => {
  const n = typeof v === 'number' && v > 0 ? Math.round(v) : null, [bg, fg] = band(n);
  return `<span class="plate" style="background:${bg};color:${fg}">${n == null ? '–' : `${Math.floor(n / 1000)},<small>${String(n % 1000).padStart(3, '0')}</small>`}</span>`;
};
// rating with a coloured edge. The "estimated round swing" underline is a nerd-corner detail:
// rt() never shows it, rtx() (used only on the nerd pages) does.
const rtBase = (r, est) => (r == null ? '–' : `<span class="rt${est ? ' est' : ''}" style="border-color:${r >= 1.05 ? 'var(--win)' : r <= 0.95 ? 'var(--loss)' : 'rgba(255,255,255,.35)'}">${f(r)}</span>`);
export const rt = r => rtBase(r, false);
export const rtx = (r, est) => rtBase(r, est);
export const plural = (k, one, many = one + 's') => `${k} ${k === 1 ? one : many}`;

// ---- weapons (in-game killfeed icons) ----------------------------------------------------
const WICON = { 'AK-47': 'ak47', 'M4A1-S': 'm4a1_silencer', 'AWP': 'awp', 'Desert Eagle': 'deagle', 'M4A4': 'm4a1', 'Glock-18': 'glock', 'USP-S': 'usp_silencer',
  'MAC-10': 'mac10', 'MP9': 'mp9', 'Galil AR': 'galilar', 'Five-SeveN': 'fiveseven', 'Dual Berettas': 'elite', 'FAMAS': 'famas', 'Tec-9': 'tec9', 'SSG 08': 'ssg08',
  'PP-Bizon': 'bizon', 'P250': 'p250', 'HE grenade': 'hegrenade', 'R8 Revolver': 'revolver', 'XM1014': 'xm1014', 'P90': 'p90', 'SG 553': 'sg556', 'knife': 'knife', 'AUG': 'aug',
  'P2000': 'hkp2000', 'Molotov/Incendiary': 'inferno', 'CZ75-Auto': 'cz75a', 'MAG-7': 'mag7', 'Nova': 'nova', 'Sawed-Off': 'sawedoff', 'M249': 'm249', 'SCAR-20': 'scar20',
  'G3SG1': 'g3sg1', 'UMP-45': 'ump45', 'Negev': 'negev', 'MP7': 'mp7', 'MP5-SD': 'mp5sd', 'Zeus x27': 'taser' };
export const weaponIcon = (w, cls = 'wi') => (WICON[w] ? `<img class="${cls}" src="img/weapons/${WICON[w]}.svg" alt="${esc(w)}" title="${esc(w)}" loading="lazy">` : '');
export const kfIcon = (name, title = '') => `<img class="kfi" src="img/kf/${name}.svg" alt="${esc(title)}" title="${esc(title)}">`;

// ---- skin rarity: used only for award titles (graded in data/awards.json, titleRarity) ---------
export const RARITY = {
  gold: ['Exceedingly rare', '#e4ae39'], covert: ['Covert', '#eb4b4b'], classified: ['Classified', '#d32ce6'],
  restricted: ['Restricted', '#8847ff'], milspec: ['Mil-Spec', '#4b69ff'], industrial: ['Industrial', '#5e98d9'], consumer: ['Consumer', '#b0c3d9'],
};
export const rarityColor = k => RARITY[k]?.[1] || RARITY.milspec[1];
export const rarityName = k => RARITY[k]?.[0] || RARITY.milspec[0];

// ---- last games as W/L squares --------------------------------------------------------------
export const form = list => `<span class="form" aria-label="Last ${list.length} results">${list.map(r => {
  const o = r.outcome, cls = o === 'win' ? 'w' : o === 'loss' ? 'l' : 't';
  return `<i class="${cls}" title="${esc(fmtDate(r.date, false))}, ${esc(r.map)} ${esc(r.match?.score ?? r.score ?? '')}: ${o === 'win' ? 'win' : o === 'loss' ? 'loss' : 'tie'}"></i>`;
}).join('')}</span>`;
export const tag = o => `<span class="tag ${o === 'win' ? 'w' : o === 'loss' ? 'l' : 'x'}">${o === 'win' ? 'Win' : o === 'loss' ? 'Loss' : 'Tie'}</span>`;
// current nickname in bold; underneath, the nickname used then if it differs, else the short name
export const who = (M, player, season, href) => {
  const now = M.nickname(player), then = season ? M.nickname(player, season) : now, short = M.players.get(player)?.short || player;
  const sub = then !== now ? `as ${then}` : short;
  return `<div class="pl">${pic(M, player)}<div class="nm"><b>${href ? `<a href="${href}">${esc(now)}</a>` : esc(now)}</b><small>${esc(sub)}</small></div></div>`;
};
export const spark = v => {
  if (v.length < 2) return '';
  const W = 110, H = 30, lo = 0.4, hi = 1.8, x = i => 2 + i * (W - 4) / (v.length - 1), y = r => H - 3 - (Math.min(hi, Math.max(lo, r)) - lo) / (hi - lo) * (H - 6);
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" aria-label="last ${v.length} ratings"><line x1="0" x2="${W}" y1="${y(1)}" y2="${y(1)}" stroke="rgba(255,255,255,.3)" stroke-dasharray="2 3"/><polyline fill="none" stroke="#f2f5f8" stroke-width="2" points="${v.map((r, i) => `${x(i).toFixed(1)},${y(r).toFixed(1)}`).join(' ')}"/></svg>`;
};
export const dv = r => {
  const d = Math.max(-0.5, Math.min(0.5, r - 1)), w = Math.abs(d) * 100;
  return `<span class="dv"><i style="left:${d >= 0 ? 50 : 50 - w}%;width:${w}%;background:${d >= 0 ? 'var(--win)' : 'var(--loss)'}"></i></span>`;
};
export const tiles = list => `<div class="tiles">${list.map(([k, v]) => `<div class="tile"><small>${esc(k)}</small><b>${v}</b></div>`).join('')}</div>`;

// ---- match screen -------------------------------------------------------------------
export function matchScreen(M, m, link) {
  const ranked = [...m.players].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  return matchHeader(m, link, matchSides(m)) + matchBoard(M, m, link, ranked) + '<p class="note">Only our five are recorded.</p>';
}

export function matchSides(m) {
  const pips = (w, p) => `<div class="pips">${Array.from({ length: p || 0 }, (_, i) => `<i class="${i < w ? 'on' : ''}"></i>`).join('')}</div>`;
  return m.ctPlayed != null
    ? `<div class="side ct"><b>CT</b>${pips(m.ctWon, m.ctPlayed)}<span>${m.ctWon}/${m.ctPlayed}</span></div><div class="side t"><b>T</b>${pips(m.tWon, m.tPlayed)}<span>${m.tWon}/${m.tPlayed}</span></div>`
    : '';
}

export function matchHeader(m, link, sidesHtml) {
  const [us, them] = String(m.score).split(':');
  return `<div class="end">
    <div><p class="res ${m.outcome === 'win' ? 'w' : m.outcome === 'loss' ? 'l' : 'x'}">${m.outcome === 'win' ? 'Victory' : m.outcome === 'loss' ? 'Defeat' : 'Draw'}</p>
      <div class="meta">${mapEmblem(m.map, 'memb')}<a href="${link('map', m.map)}" style="text-decoration:none">${esc(m.map)}</a> <span>${esc(fmtDate(m.date))}, ${esc(m.season)} match #${m.id}</span></div></div>
    <div class="sc num"><span>${esc(us)}</span><i>:</i><span class="mute">${esc(them)}</span></div>
    <div class="sides">${sidesHtml}<div class="opp">Lobby average ${plate(m.avgRank)}</div></div>
  </div>`;
}

// The side we finished the game on: MR12, so the first half is 12 rounds and the second half is
// the shorter one. Unknown (null) after overtime or a 12-12 split ending on round 24.
export function finalSide(m) {
  const c = m.ctPlayed, t = m.tPlayed;
  if (c == null || t == null || c > 12 || t > 12) return null;
  if (!c) return 't'; if (!t) return 'ct';
  return c < 12 && t === 12 ? 'ct' : t < 12 && c === 12 ? 't' : null;
}

// the scoreboard, laid out like the CS2 end-of-match screen: a team bar with the score, the rank
// plate in front of the name, then K A D, HS%, damage, and the rest
export function matchBoard(M, m, link, ranked) {
  const side = finalSide(m), [us, them] = String(m.score).split(':');
  const sign = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}`;
  return `<div class="glass scroll board sb${side ? ' ' + side : ''}"><table><thead>
  <tr class="sbteam"><th colspan="10"><div><span class="sbside">${side ? `Our five · finished on ${side.toUpperCase()}` : 'Our five'}</span><span class="sbscore num ${m.outcome === 'win' ? 'g' : m.outcome === 'loss' ? 'r' : ''}">${esc(us)}<i>:</i>${esc(them)}</span></div></th></tr>
  <tr><th class="l">Player</th><th>K</th><th class="hs">A</th><th>D</th><th class="hs">HS%</th><th>ADR</th><th class="hs">+/−</th><th class="hs">KAST</th><th class="hs">FK</th><th>Rating</th></tr></thead><tbody>
  ${ranked.map(r => {
    const pm = r.kills - r.deaths, chg = r.pointsChange;
    return `<tr><td class="l"><div class="sbwho"><span class="sbrank hs">${plate(r.pointsBefore)}${typeof chg === 'number' ? `<span class="d ${chg >= 0 ? 'up' : 'dn'}">${chg >= 0 ? '▲' : '▼'}${Math.abs(chg)}</span>` : ''}</span>${who(M, r.player, m.season, link('player', r.player))}</div></td>
    <td>${r.kills}</td><td class="hs">${r.assists}</td><td>${r.deaths}</td><td class="hs">${f(r.hsPct, 0)}%</td><td>${f(r.adr, 1)}</td>
    <td class="hs" style="color:${pm >= 0 ? 'var(--win)' : 'var(--loss)'}">${sign(pm)}</td><td class="hs">${f(r.kast, 0)}%</td><td class="hs">${r.fk ?? 0}–${r.fd ?? 0}</td><td>${rt(r.rating)}</td></tr>`;
  }).join('')}</tbody></table></div>`;
}

// ---- map cards ----------------------------------------------------------------------
export function mapCards(M, matches, maps, link) {
  const rows = maps.map(map => {
    const ms = matches.filter(m => m.map === map);
    const w = ms.filter(m => m.outcome === 'win').length, l = ms.filter(m => m.outcome === 'loss').length;
    const sum = (k) => ms.reduce((s, m) => s + (m[k] || 0), 0);
    return { map, games: ms.length, wr: w + l ? w / (w + l) : null,
      ct: sum('ctPlayed') ? sum('ctWon') / sum('ctPlayed') : null, t: sum('tPlayed') ? sum('tWon') / sum('tPlayed') : null };
  }).filter(x => x.games).sort((a, b) => (b.wr ?? -1) - (a.wr ?? -1) || b.games - a.games);
  if (!rows.length) return '<div class="empty glass">No games in this selection.</div>';
  const cs = (cls, l, v) => `<div class="cs ${cls}"><b>${l}</b><div class="bar"><i style="width:${(v || 0) * 100}%"></i></div><em>${pct(v, 0)}</em></div>`;
  return `<div class="cards">${rows.map((x, i) => {
    const img = mapImg(x.map);
    return `<a class="card${i === 0 && rows.length > 2 ? ' big' : ''}" href="${link('map', x.map)}" style="${img ? `background-image:url(${img})` : ''}">${i === 0 && rows.length > 2 ? '<span class="best">Best map</span>' : ''}${mapEmblem(x.map, 'cemb')}<div class="cin"><div class="cn"><b>${esc(x.map)}</b><span class="${x.wr >= 0.5 ? 'g' : 'r'}">${pct(x.wr, 0)}</span></div><div class="cg">${x.games} game${x.games === 1 ? '' : 's'}</div>${cs('ct', 'CT', x.ct)}${cs('t', 'T', x.t)}</div></a>`;
  }).join('')}</div>`;
}

// ---- leaderboard --------------------------------------------------------------------
export function leaderboard(M, rows, { season, minGames, link }) {
  const by = new Map();
  for (const r of rows) { if (!by.has(r.player)) by.set(r.player, []); by.get(r.player).push(r); }
  const list = [...by].map(([p, rs]) => {
    rs.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.matchId - b.matchId));
    const s = summary(rs), pts = rs.map(r => r.pointsBefore).filter(v => typeof v === 'number' && v > 0);
    return { p, s, peak: pts.length ? Math.max(...pts) : null, last: rs.slice(-10) };
  }).filter(x => x.s.games >= minGames).sort((a, b) => b.s.rating - a.s.rating);
  if (!list.length) return '<div class="empty glass">Nobody has enough games in this selection.</div>';
  return `<div class="glass scroll board"><table><thead><tr><th class="l">#</th><th class="l">Player</th><th class="hs hw2">Peak</th><th>Games</th><th class="hs">Win</th><th class="hp">K/D</th><th class="hs">ADR</th><th class="hs">KAST</th><th>Rating</th><th class="hs hw">vs 1.00</th><th class="hs" title="Oldest on the left">Last 10</th></tr></thead><tbody>
  ${list.map((x, i) => `<tr data-href="${link('player', x.p)}"><td class="pos l">${i + 1}</td><td class="l">${who(M, x.p, season === 'all' ? null : season, link('player', x.p))}</td><td class="hs hw2">${plate(x.peak)}</td><td>${x.s.games}</td><td class="hs">${pct(x.s.winRate, 0)}</td><td class="hp">${f(x.s.kd)}</td><td class="hs">${f(x.s.adr, 1)}</td><td class="hs">${pct(x.s.kast, 0)}</td><td>${rt(x.s.rating, x.s.provisional)}</td><td class="hs hw">${dv(x.s.rating)}</td><td class="hs">${form(x.last)}</td></tr>`).join('')}
  </tbody></table></div>`;
}

// ---- match list ---------------------------------------------------------------------
export function matchRows(M, matches, link) {
  return matches.map(m => {
    const best = [...m.players].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))[0];
    const [a, b] = String(m.score).split(':');
    return `<tr data-href="${link('match', m.id)}"><td class="l"><a href="${link('match', m.id)}">${esc(fmtDate(m.date, false))}</a><span class="mute hs" style="font-size:15px">${m.gameOfDay > 1 ? `&nbsp;game ${m.gameOfDay}` : ''}</span></td>
    <td class="l">${esc(m.map)}</td><td><span style="color:${m.outcome === 'win' ? 'var(--win)' : m.outcome === 'loss' ? 'var(--loss)' : 'var(--mute)'}">${esc(a)}</span><span class="mute">:${esc(b)}</span></td>
    <td class="hs">${tag(m.outcome)}</td><td class="hs">${plate(m.avgRank)}</td>
    <td class="l hs">${best ? `${esc(M.nickname(best.player, m.season))} <span class="mute">${f(best.rating)}</span>` : ''}</td></tr>`;
  }).join('');
}
export const matchTable = (inner, id = '') => `<div class="glass scroll board"><table><thead><tr><th class="l">Date</th><th class="l">Map</th><th>Score</th><th class="hs">Result</th><th class="hs">Lobby</th><th class="l hs">Best player</th></tr></thead><tbody${id ? ` id="${id}"` : ''}>${inner}</tbody></table></div>`;
