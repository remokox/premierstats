// Player × map grid (shown on the Maps page) and Consistency (#/spread[/<sort>], an Insights page).
// Both follow the season filter; Consistency also follows the map filter.
import { esc, f, pct, fmtDate, rt, pic } from './ui.js';
import { subnav } from './insights.js';

const section = inner => `<section class="band"><div class="wrap">${inner}</div></section>`;
const minGames = ctx => (ctx.s === 'all' ? (ctx.m ? 10 : 30) : (ctx.m ? 3 : 10));
const CELL_MIN = 5;   // fewer games on a map than this: faded, and left out of best/worst

// ---- player × map grid ----------------------------------------------------------------
export function mapGrid(ctx) {
  const { M } = ctx, sf = ctx.s === 'all' ? null : ctx.s;
  const rows = M.rowsFor({ season: sf });
  const count = new Map(); rows.forEach(r => count.set(r.map, (count.get(r.map) || 0) + 1));
  const pool = sf ? M.seasons.find(s => s.id === sf).maps.filter(m => count.has(m)) : [...count].sort((a, b) => b[1] - a[1]).map(([m]) => m);
  const byP = new Map(); for (const r of rows) { if (!byP.has(r.player)) byP.set(r.player, []); byP.get(r.player).push(r); }
  const min = ctx.s === 'all' ? 30 : 10;
  const players = [...byP].filter(([, rs]) => rs.length >= min).map(([p, rs]) => ({ p, all: M.summary(rs), per: new Map(pool.map(mp => [mp, M.summary(rs.filter(r => r.map === mp))])) }))
    .sort((a, b) => b.all.rating - a.all.rating);
  if (!players.length) return '<div class="glass empty">Nobody has enough games in this selection.</div>';
  const team = new Map(pool.map(mp => { const ms = M.matchesFor({ season: sf, map: mp }); const w = ms.filter(m => m.outcome === 'win').length, l = ms.filter(m => m.outcome === 'loss').length; return [mp, w + l ? w / (w + l) : null]; }));
  const body = players.map(({ p, all, per }) => {
    const ok = pool.filter(mp => per.get(mp).games >= CELL_MIN);
    const vals = ok.map(mp => per.get(mp).rating);
    const best = vals.length > 1 ? Math.max(...vals) : null, worst = vals.length > 1 ? Math.min(...vals) : null;
    return `<tr><td class="l"><a href="${ctx.link('player', p, { tab: null })}"><b>${esc(M.nickname(p))}</b></a></td>
      ${pool.map(mp => { const x = per.get(mp); if (!x.games) return '<td class="mute">–</td>';
        const cls = [x.games < CELL_MIN ? 'thin' : '', x.rating === best ? 'bestc' : '', x.rating === worst ? 'worstc' : ''].filter(Boolean).join(' ');
        return `<td${cls ? ` class="${cls}"` : ''}><a class="cell" href="${ctx.link('player', p, { tab: null, m: mp })}">${rt(x.rating, x.provisional)}<small>${x.games}</small></a></td>`; }).join('')}
      <td>${rt(all.rating, all.provisional)}</td><td class="hs">${best != null ? f(best - worst) : '–'}</td></tr>`;
  }).join('');
  return `<div class="glass scroll board cgrid mgridt"><table><thead><tr><th class="l">Player</th>${pool.map(mp => `<th><a href="${ctx.link('map', mp, { m: null })}">${esc(mp)}</a></th>`).join('')}<th>All</th><th class="hs" title="Best map minus worst map, maps with ${CELL_MIN}+ games">Spread</th></tr></thead>
    <tbody>${body}<tr class="tot"><td class="l mute">Team win rate</td>${pool.map(mp => `<td class="mute">${pct(team.get(mp), 0)}</td>`).join('')}<td></td><td class="hs"></td></tr></tbody></table></div>
    <p class="note">Players with ${min}+ games, by rating. The small number is games on that map; under ${CELL_MIN} games is faded and left out of the comparison. Each player's best map (${CELL_MIN}+ games) is outlined in white, his worst dashed. Spread is best minus worst. Click a cell for his stats on that map.</p>`;
}

// ---- consistency: "who you can count on" ------------------------------------------
// Plain-language version. For each player with enough games:
//   good games   share of his games rated 1.00 or more, shown as "N in 10"
//   bad games    share of his games rated under 0.80
//   best / worst his best and worst game, linked
//   label        Boom or bust: the third of players whose games swing the most (spread
//                relative to their own level); of the rest, Rock if at least half his games
//                are good, Slow and steady if not.
const LABELS = {
  boom: ['Boom or bust', 'His games swing the most: big highs, deep lows.'],
  rock: ['Rock', 'Steady, and usually good.'],
  steady: ['Slow and steady', 'Steady, rarely great.'],
};
const SORTS = [['good', 'Most good games'], ['bad', 'Fewest bad games']];
const BAD = 0.8; // a bad game: rating under 0.80

export function spread(ctx, sortKey) {
  const { M } = ctx, sf = ctx.s === 'all' ? null : ctx.s;
  const sort = SORTS.some(s => s[0] === sortKey) ? sortKey : 'good';
  const min = minGames(ctx);
  const rows = M.rowsFor({ season: sf, map: ctx.m }).filter(r => r.rating != null);
  const byP = new Map(); for (const r of rows) { if (!byP.has(r.player)) byP.set(r.player, []); byP.get(r.player).push(r); }
  const list = [...byP].filter(([, rs]) => rs.length >= min).map(([p, rs]) => {
    const v = rs.map(r => r.rating), avg = v.reduce((s, x) => s + x, 0) / v.length;
    const sd = Math.sqrt(v.reduce((s, x) => s + (x - avg) ** 2, 0) / (v.length - 1 || 1));
    const best = rs.reduce((b, r) => (r.rating > b.rating ? r : b)), worst = rs.reduce((b, r) => (r.rating < b.rating ? r : b));
    return { p, games: rs.length, good: v.filter(x => x >= 1).length / v.length, bad: v.filter(x => x < BAD).length / v.length, rel: sd / Math.max(0.1, avg), best, worst };
  });
  // the third with the biggest swings (at least one player once there are 3+)
  const byRel = [...list].sort((a, b) => b.rel - a.rel), nBoom = list.length >= 3 ? Math.ceil(list.length / 3) : 0;
  const boom = new Set(byRel.slice(0, nBoom).map(x => x.p));
  for (const x of list) x.label = boom.has(x.p) ? 'boom' : x.good >= 0.5 ? 'rock' : 'steady';
  list.sort(sort === 'bad' ? (a, b) => a.bad - b.bad || b.good - a.good : (a, b) => b.good - a.good || b.games - a.games);
  const scope = `${ctx.s === 'all' ? 'All seasons' : 'Season ' + ctx.s.slice(1)}${ctx.m ? ', ' + esc(ctx.m) : ''}`;
  const game = (r, word) => `<a href="${ctx.link('match', r.matchId)}"><small>${word}</small>${rt(r.rating)}<span>${esc(r.map)}, ${esc(fmtDate(r.date, false))}</span></a>`;
  const card = x => {
    const tens = Math.round(x.good * 10);
    return `<div class="glass cnt ${x.label}"><div class="cnth"><a href="${ctx.link('player', x.p, { tab: null })}">${pic(M, x.p)}<b>${esc(M.nickname(x.p))}</b></a><span class="clabel ${x.label}" title="${esc(LABELS[x.label][1])}">${LABELS[x.label][0]}</span></div>
      <div class="cntgood"><div class="pips10">${Array.from({ length: 10 }, (_, i) => `<i${i < tens ? ' class="on"' : ''}></i>`).join('')}</div><p><b>${tens} in 10</b> games are good ones <small class="mute">(${x.games} games)</small></p><p class="cntbad"><b>${Math.round(x.bad * x.games)}</b> bad ${Math.round(x.bad * x.games) === 1 ? 'one' : 'ones'} <small class="mute">(${Math.round(x.bad * 100)}%)</small></p></div>
      <div class="cntbw">${game(x.best, 'Best game')}${game(x.worst, 'Worst game')}</div></div>`;
  };
  return {
    title: 'Consistency', art: ctx.m || null,
    html: section(`${subnav(ctx, 'spread')}<div class="head"><h1>Who you can count on</h1><p>${scope}. How often each player has a good game (rating 1.00 or more) and a bad one (under 0.80). Players with ${min}+ games.</p></div>
      <div class="recbar"><div class="chips">${SORTS.map(([k, l]) => `<a class="chip" href="${ctx.link('spread', k === 'good' ? null : k)}"${k === sort ? ' aria-current="true"' : ''}>${l}</a>`).join('')}</div>
      <div class="clegend">${Object.entries(LABELS).map(([k, [t, d]]) => `<span><i class="clabel ${k}">${t}</i> ${esc(d)}</span>`).join('')}</div></div>`) +
      (list.length ? section(`<div class="cntgrid">${list.map(card).join('')}</div>`) : section('<div class="glass empty">Nobody has enough games in this selection.</div>')),
  };
}
