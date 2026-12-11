// One function per page. Each gets ctx and returns { title, art, html, after? }.
//   ctx.M      the model (data.js)
//   ctx.s      season id ('S1'..) or 'all'
//   ctx.m      map name or null
//   ctx.link(page, arg, {s, m})  builds a link that keeps the filters
import { mapGrid } from './spread.js';
import { summary } from './data.js';
import { esc, f, pct, cap, fmtDate, plate, rt, tag, who, pic, tiles, form, mapEmblem, matchScreen, mapCards, leaderboard, matchRows, matchTable } from './ui.js';
import { recentPlays, plays as matchPlays, killfeed } from './killfeed.js';

const seasonName = s => (s === 'all' ? 'all seasons' : `season ${s.slice(1)}`);
const filterName = ctx => `${seasonName(ctx.s)}${ctx.m ? `, ${ctx.m}` : ''}`;
const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id);
const minGames = ctx => (ctx.s === 'all' ? (ctx.m ? 10 : 30) : (ctx.m ? 3 : 10));
const section = (inner) => `<section class="band"><div class="wrap">${inner}</div></section>`;

// ---- overview -----------------------------------------------------------------------
export function overview(ctx) {
  const { M } = ctx, sf = ctx.s === 'all' ? null : ctx.s;
  const ms = M.matchesFor({ season: sf, map: ctx.m }).sort(byDate);
  const last = ms[ms.length - 1];
  const rows = M.rowsFor({ season: sf, map: ctx.m });
  const pool = ctx.s === 'all' ? [...new Set(M.matches.map(m => m.map))] : (M.seasons.find(x => x.id === ctx.s)?.maps || []);
  const sm = M.matchesFor({ season: sf });
  const plays = recentPlays(M, 8);
  const hot = formCards(ctx), memory = onThisDay(ctx);
  return {
    title: 'Overview', art: last?.map,
    html: (last ? section(`<div class="head"><h2>Latest game</h2><a class="btn" href="${ctx.link('match', last.id)}">Open match</a></div>${matchScreen(M, last, ctx.link)}`)
      : section('<div class="empty glass">No games in this selection.</div>')) +
      (hot ? section(`<div class="head"><h2>Who's hot</h2><p>Form over each player's last 10 games in ${esc(seasonName(ctx.s))}, against his rating for the whole selection. Players who played in the last three weeks of it, with 10+ games.</p></div>${hot}`) : '') +
      (plays.length ? section(`<div class="head"><h2>Recent plays</h2><p>Aces, big clutches, season bests and rank-ups from the latest games.</p></div>${killfeed(plays, M, ctx.link, { withMatch: true })}`) : '') +
      section(`<div class="head"><h2>Leaderboard, ${esc(filterName(ctx))}</h2><p>Players with ${minGames(ctx)}+ games, by rating. 1.00 is an average game.</p></div>${leaderboard(M, rows, { season: ctx.s, minGames: minGames(ctx), link: ctx.link })}`) +
      (memory || '') +
      section(`<div class="head"><h2>Maps, ${esc(seasonName(ctx.s))}</h2><p>Game win rate (ties excluded) and rounds won on each side.</p></div>${mapCards(M, sm, pool.length ? pool : [...new Set(sm.map(m => m.map))], ctx.link)}`),
  };
}

// ---- who's hot: form over the last 10 games ----------------------------------------------------
function formCards(ctx) {
  const { M } = ctx, sf = ctx.s === 'all' ? null : ctx.s;
  const rows = M.rowsFor({ season: sf }).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.matchId - b.matchId));
  if (!rows.length) return '';
  const lastDate = new Date(rows[rows.length - 1].date + 'T12:00:00'), cutoff = new Date(lastDate - 21 * 864e5).toISOString().slice(0, 10);
  const by = new Map(); for (const r of rows) { if (!by.has(r.player)) by.set(r.player, []); by.get(r.player).push(r); }
  const list = [...by].filter(([, rs]) => rs.length >= 10 && rs[rs.length - 1].date >= cutoff).map(([p, rs]) => {
    const last = rs.slice(-10), now = M.summary(last).rating, all = M.summary(rs).rating;
    return { p, last, now, d: now - all };
  }).sort((a, b) => b.now - a.now);
  if (list.length < 2) return '';
  const shown = list.length > 6 ? [...list.slice(0, 3), ...list.slice(-3)] : list;
  const card = (x, i) => {
    const tag = i === 0 ? '<span class="hottag hot">Hottest</span>' : x === list[list.length - 1] ? '<span class="hottag cold">Coldest</span>' : '';
    return `<a class="glass hotc" href="${ctx.link('player', x.p, { tab: null })}">${pic(M, x.p)}<span class="hotn"><b>${esc(M.nickname(x.p))}</b>${form(x.last)}</span><span class="hotr"><b>${f(x.now)}</b><small class="${x.d >= 0.005 ? 'g' : x.d <= -0.005 ? 'r' : 'mute'}">${x.d >= 0 ? '▲' : '▼'} ${Math.abs(x.d).toFixed(2)}</small></span>${tag}</a>`;
  };
  return `<div class="hotgrid">${shown.map(card).join('')}</div>`;
}

// ---- on this day: a game from the same date in an earlier year (or within 3 days of it) ---------
function onThisDay(ctx) {
  const { M } = ctx, now = new Date(), y = now.getFullYear();
  const md = d => { const [, mm, dd] = d.split('-').map(Number); return [mm, dd]; };
  const gap = d => { const [mm, dd] = md(d), a = new Date(2000, mm - 1, dd), b = new Date(2000, now.getMonth(), now.getDate()); return Math.round(Math.abs(a - b) / 864e5); };
  const old = M.matches.filter(m => Number(m.date.slice(0, 4)) < y).map(m => ({ m, g: gap(m.date) })).filter(x => x.g <= 3);
  if (!old.length) return '';
  old.sort((a, b) => a.g - b.g || (a.m.date < b.m.date ? 1 : -1));
  const date = old[0].m.date, evening = M.matches.filter(m => m.date === date).sort((a, b) => (a.gameOfDay || 0) - (b.gameOfDay || 0) || a.id - b.id);
  const pick = [...evening].sort((a, b) => matchPlays(M, b).length - matchPlays(M, a).length || (a.outcome === 'win' ? -1 : 1))[0];
  const years = y - Number(date.slice(0, 4)), when = old[0].g === 0 ? `On this day, ${years === 1 ? 'a year' : years + ' years'} ago` : `This week, ${years === 1 ? 'a year' : years + ' years'} ago`;
  const pl = matchPlays(M, pick), best = [...pick.players].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))[0];
  const [us, them] = String(pick.score).split(':');
  return section(`<div class="head"><h2>${when}</h2><p>${esc(fmtDate(date))}: ${evening.length === 1 ? 'one game' : `${evening.length} games that evening`}.</p></div>
    <div class="otd glass"><a class="otdm" href="${ctx.link('match', pick.id)}">${mapEmblem(pick.map, 'otdemb')}<span><small>${esc(pick.map)} · ${esc(pick.season)}</small><b class="num"><span class="${pick.outcome === 'win' ? 'g' : pick.outcome === 'loss' ? 'r' : ''}">${esc(us)}</span><i>:</i>${esc(them)}</b><em>${pick.outcome === 'win' ? 'Victory' : pick.outcome === 'loss' ? 'Defeat' : 'Draw'}</em></span></a>
    <div class="otdk">${pl.length ? killfeed(pl, M, ctx.link) : best ? `<p class="mute">Best player: <a href="${ctx.link('player', best.player)}">${esc(M.nickname(best.player))}</a>, ${f(best.rating)}.</p>` : ''}<a class="btn" href="${ctx.link('match', pick.id)}">Open match</a></div></div>`);
}

// ---- players ------------------------------------------------------------------------
export function players(ctx) {
  const { M } = ctx;
  const rows = M.rowsFor({ season: ctx.s === 'all' ? null : ctx.s, map: ctx.m });
  return { title: 'Players',
    html: section(`<div class="head"><h1>Players</h1><p>Everyone who played in ${esc(filterName(ctx))}, by rating.</p></div>${leaderboard(M, rows, { season: ctx.s, minGames: 1, link: ctx.link })}<p class="note">Ratings over a handful of games swing a lot; the overview only ranks players with ${minGames(ctx)}+ games.</p>`) };
}

// ---- matches ------------------------------------------------------------------------
let shown = 50;
export function matches(ctx) {
  const { M } = ctx;
  const ms = M.matchesFor({ season: ctx.s === 'all' ? null : ctx.s, map: ctx.m }).sort(byDate).reverse();
  const w = ms.filter(m => m.outcome === 'win').length, l = ms.filter(m => m.outcome === 'loss').length;
  shown = 50;
  const page = () => matchRows(M, ms.slice(0, shown), ctx.link);
  return { title: 'Matches', art: ms[0]?.map,
    html: section(`<div class="head"><h1>Matches</h1><p>${ms.length} games in ${esc(filterName(ctx))}: ${w} won, ${l} lost${ms.length - w - l ? `, ${ms.length - w - l} tied` : ''}. Newest first.</p></div>
      ${ms.length ? matchTable(page(), 'mrows') : '<div class="empty glass">No games in this selection.</div>'}
      ${ms.length > shown ? '<div class="more"><button class="btn" id="moreBtn">Show 50 more</button></div>' : ''}`),
    after() {
      const b = document.getElementById('moreBtn');
      if (b) b.addEventListener('click', () => { shown += 50; document.getElementById('mrows').innerHTML = page(); if (shown >= ms.length) b.remove(); });
    } };
}

// ---- match --------------------------------------------------------------------------
export function match(ctx, id) {
  const { M } = ctx, m = M.matchById.get(Number(id));
  if (!m) return notFound(ctx, `There's no match #${id}.`);
  const sameDay = M.matches.filter(x => x.date === m.date).sort(byDate);
  const prev = M.matchById.get(m.id - 1), next = M.matchById.get(m.id + 1);
  const nav = `<div style="display:flex;gap:8px;flex-wrap:wrap">${prev ? `<a class="btn" href="${ctx.link('match', prev.id)}">Previous game</a>` : ''}${next ? `<a class="btn" href="${ctx.link('match', next.id)}">Next game</a>` : ''}</div>`;
  return { title: `${m.map} ${m.score}`, art: m.map,
    html: section(`${matchScreen(M, m, ctx.link)}<div style="margin-top:16px">${nav}</div>`) +
      (sameDay.length > 1 ? section(`<div class="head"><h2>That evening</h2><p>${sameDay.length} games on ${esc(fmtDate(m.date))}.</p></div>${matchTable(matchRows(M, sameDay, ctx.link))}`) : '') };
}

// ---- maps ---------------------------------------------------------------------------
export function maps(ctx) {
  const { M } = ctx, sf = ctx.s === 'all' ? null : ctx.s;
  const ms = M.matchesFor({ season: sf });
  return { title: 'Maps', art: ctx.m,
    html: section(`<div class="head"><h1>Maps</h1><p>Every map played in ${esc(seasonName(ctx.s))}. Game win rate (ties excluded) and rounds won on each side.</p></div>${mapCards(M, ms, [...new Set(ms.map(m => m.map))], ctx.link)}`) +
      section(`<div class="head"><h2>Players on each map</h2><p>Rating per map, ${esc(seasonName(ctx.s))}.</p></div>${mapGrid(ctx)}`) };
}

export function map(ctx, name) {
  const { M } = ctx, sf = ctx.s === 'all' ? null : ctx.s;
  if (!M.matches.some(m => m.map === name)) return notFound(ctx, `There's no map "${name}".`);
  const ms = M.matchesFor({ season: sf, map: name }).sort(byDate).reverse();
  const w = ms.filter(m => m.outcome === 'win').length, l = ms.filter(m => m.outcome === 'loss').length;
  const sum = k => ms.reduce((s, m) => s + (m[k] || 0), 0);
  const pistols = ms.flatMap(m => [m.pistolCt, m.pistolT]).filter(x => x === 'win' || x === 'loss');
  const local = { ...ctx, m: name };
  return { title: name, art: name,
    html: section(`<div class="head"><div class="maphead">${mapEmblem(name, 'membbig')}<h1>${esc(name)}</h1></div><p>${esc(cap(seasonName(ctx.s)))}</p></div>
      ${ms.length ? halftime(ms, w, l) : '<div class="empty glass">No games on this map in this season.</div>'}`) +
      (ms.length ? section(`<div class="head"><h2>Players on ${esc(name)}</h2><p>Players with ${minGames(local)}+ games here, by rating.</p></div>${leaderboard(M, M.rowsFor({ season: sf, map: name }), { season: ctx.s, minGames: minGames(local), link: ctx.link })}`) +
        section(`<div class="head"><h2>Recent games on ${esc(name)}</h2></div>${matchTable(matchRows(M, ms.slice(0, 10), ctx.link))}`) : '') };
}
// the map's record laid out like the in-game half-time screen: CT half on the left, T half on the right
function halftime(ms, w, l) {
  const sum = k => ms.reduce((s, m) => s + (m[k] || 0), 0);
  const side = (cls, name, won, played, pis) => {
    const p = played ? won / played : null, pw = pis.filter(x => x === 'win').length;
    return `<div class="ht ${cls}"><div class="hth"><b>${name}</b><small>${name === 'CT' ? 'Counter-Terrorists' : 'Terrorists'}</small></div>
      <div class="htbig num">${pct(p, 0)}</div><div class="htsub">of rounds won <span class="mute">(${won} of ${played})</span></div>
      <div class="htpis"><span>Pistol round</span><b>${pis.length ? `${pw} of ${pis.length}` : '–'}</b></div></div>`;
  };
  const t = ms.length - w - l;
  return `<div class="htboard glass">${side('ct', 'CT', sum('ctWon'), sum('ctPlayed'), ms.map(m => m.pistolCt).filter(x => x === 'win' || x === 'loss'))}
    <div class="htmid"><small>Games</small><b class="num">${ms.length}</b><div class="htrec"><span class="g">${w}</span><i>:</i><span class="r">${l}</span></div><small>${t ? `${t} tied · ` : ''}${pct(w + l ? w / (w + l) : null, 0)} won</small><div class="htlob"><small>Average lobby</small>${plate(avg(ms.map(m => m.avgRank)))}</div></div>
    ${side('t', 'T', sum('tWon'), sum('tPlayed'), ms.map(m => m.pistolT).filter(x => x === 'win' || x === 'loss'))}</div>`;
}
const avg = a => { const v = a.filter(x => typeof x === 'number' && x > 0); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };

// ---- not built yet --------------------------------------------------------------------
export const career = ctx => stub(ctx, 'Career', 'Career and all-time pages come in step 9: every player season by season, all-time leaderboards and head-to-head.');
const stub = (ctx, t, txt) => ({ title: t, html: section(`<div class="head"><h1>${t}</h1></div><div class="glass empty">${esc(txt)}</div>`) });
export const notFound = (ctx, txt) => ({ title: 'Not found', html: section(`<div class="glass empty">${esc(txt)} <a href="${ctx.link('overview', null)}">Back to the overview</a></div>`) });
