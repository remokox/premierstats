// Records: best and worst single games for one stat.
//   #/records[/<stat>[/<player>]]   follows the season and map filters
// Same 13 stats and rules as the old Records page:
//   deaths: fewer is better; entry K/D = opening kills / max(opening deaths, 1),
//   games with no opening duel skipped, ties broken by fewer (best) / more (worst)
//   opening deaths. (The round swing record moved out with the rest of the nerd stats.)
import { esc, f, fmtDate, rt, who } from './ui.js';
import { sniperKills } from './stats.js';
import { subnav } from './insights.js';

const n = v => (typeof v === 'number' && isFinite(v) ? v : 0);
export const STATS = [
  ['rating', 'Rating', r => r.rating, v => f(v)],
  ['kills', 'Kills', r => n(r.kills), v => v],
  ['deaths', 'Deaths', r => n(r.deaths), v => v, true],
  ['kd', 'K/D', r => (r.deaths ? r.kills / r.deaths : n(r.kills)), v => f(v)],
  ['adr', 'ADR', r => n(r.adr), v => f(v, 1)],
  ['ef', 'Enemies flashed', r => n(r.enemiesFlashed), v => v],
  ['ud', 'Utility damage', r => n(r.utilityDamage), v => v],
  ['entry', 'Entry K/D', r => (n(r.fk) || n(r.fd) ? n(r.fk) / Math.max(n(r.fd), 1) : null), (v, r) => `${n(r.fk)} – ${n(r.fd)}`],
  ['clutches', 'Clutches won', r => n(r.c1v1) + n(r.c1v2) + n(r.c1v3) + n(r.c1v4) + n(r.c1v5), v => v],
  ['aces', 'Aces', r => n(r.k5), v => v],
  ['multikills', 'Multikill rounds', r => n(r.k2) + n(r.k3) + n(r.k4) + n(r.k5), v => v],
  ['sniper', 'Sniper kills', r => sniperKills(r), v => v],
];
const SHOWN = new Set(['rating', 'kills', 'deaths', 'adr']);   // already a column
// count stats: the worst value is always 0 with hundreds of ties, so only best games are shown
const BEST_ONLY = new Set(['clutches', 'aces', 'multikills', 'sniper']);

const section = inner => `<section class="band"><div class="wrap">${inner}</div></section>`;

export function records(ctx, statKey, playerKey) {
  const { M } = ctx, sf = ctx.s === 'all' ? null : ctx.s;
  const st = STATS.find(s => s[0] === statKey) || STATS[0];
  const [key, label, get, fmt, lowerBetter] = st;
  const player = playerKey && M.players.has(playerKey) ? playerKey : null;
  const all = M.rowsFor({ season: sf, map: ctx.m, player });
  const rows = all.map(r => ({ r, v: get(r) })).filter(x => x.v != null);
  const dir = lowerBetter ? 1 : -1;
  const tie = (a, b, worst) => (key === 'entry' ? (worst ? n(b.r.fd) - n(a.r.fd) : n(a.r.fd) - n(b.r.fd)) : 0);
  const best = [...rows].sort((a, b) => dir * (a.v - b.v) || tie(a, b, false) || (a.r.date < b.r.date ? -1 : 1));
  const worst = [...rows].sort((a, b) => -dir * (a.v - b.v) || tie(a, b, true) || (a.r.date < b.r.date ? -1 : 1));

  // players who have games in this season/map, for the picker
  const ps = [...new Set(M.rowsFor({ season: sf, map: ctx.m }).map(r => r.player))]
    .sort((a, b) => M.nickname(a, sf).localeCompare(M.nickname(b, sf), 'en', { sensitivity: 'base' }));

  const chips = `<div class="chips" role="group" aria-label="Stat">${STATS.map(([k, l]) => `<a class="chip" href="${ctx.link('records', k, { tab: player })}"${k === key ? ' aria-current="true"' : ''}>${l}</a>`).join('')}</div>`;
  const picker = `<label class="pick"><span>Player</span><select id="recPlayer"><option value="">Everyone</option>${ps.map(p => `<option value="${esc(p)}"${p === player ? ' selected' : ''}>${esc(M.nickname(p, sf))}</option>`).join('')}</select></label>`;

  const table = (list, title, note) => {
    if (!list.length) return `<div class="head"><h2>${title}</h2></div><div class="glass empty">No games with this stat in the selection.</div>`;
    const top = list.slice(0, 10), rec = top[0].v;
    // keep every game tied with the record, even past 10
    const extra = list.slice(10).filter(x => x.v === rec && !tie(x, top[0], title === 'Worst games'));
    const showList = extra.length <= 10 ? [...top, ...extra] : top;
    const moreTied = extra.length > 10 ? extra.length : 0;
    let rank = 0, prev = null;
    return `<div class="head"><h2>${title}</h2><p>${note}</p></div>
    <div class="glass scroll board recs"><table><thead><tr><th class="l">#</th><th class="l">Player</th><th class="l hs">Date</th><th class="l hs">Map</th><th class="hs">Score</th><th${key === 'kills' ? '' : ' class="hs"'}>K</th><th${key === 'deaths' ? '' : ' class="hs"'}>D</th><th${key === 'adr' ? '' : ' class="hs"'}>ADR</th><th class="hs hm">KAST</th><th>Rating</th>${SHOWN.has(key) ? '' : `<th>${esc(label)}</th>`}</tr></thead><tbody>
    ${showList.map((x, i) => {
      if (prev === null || x.v !== prev || (key === 'entry' && n(x.r.fd) !== n(showList[i - 1].r.fd))) rank = i + 1;
      prev = x.v; const r = x.r, m = r.match, isRec = x.v === rec && (key !== 'entry' || n(r.fd) === n(top[0].r.fd));
      const hl = k => (k === key ? ' class="hl"' : '');
      return `<tr data-href="${ctx.link('match', m.id)}"${isRec ? ' class="rec"' : ''}><td class="pos l">${rank}</td><td class="l">${who(M, r.player, m.season, ctx.link('player', r.player))}</td>
        <td class="l hs"><a href="${ctx.link('match', m.id)}">${esc(fmtDate(m.date, false))}</a></td><td class="l hs">${esc(m.map)}</td><td class="hs">${esc(m.score)}</td>
        <td class="${key === 'kills' ? 'hl' : 'hs'}">${r.kills}</td><td class="${key === 'deaths' ? 'hl' : 'hs'}">${r.deaths}</td><td${key === 'adr' ? ' class="hl"' : ' class="hs"'}>${f(r.adr, 1)}</td><td class="hs hm">${f(r.kast, 0)}%</td><td>${rt(r.rating)}</td>${SHOWN.has(key) ? '' : `<td class="hl">${fmt(x.v, r)}</td>`}</tr>`;
    }).join('')}</tbody></table></div>${moreTied ? `<p class="note">…and ${moreTied} more games tied with the record.</p>` : ''}`;
  };

  const scope = `${ctx.s === 'all' ? 'All seasons' : 'Season ' + ctx.s.slice(1)}${ctx.m ? ', ' + esc(ctx.m) : ''}${player ? ', ' + esc(M.nickname(player, sf)) : ''}: ${rows.length} player-games.`;
  const extraNote = key === 'entry' ? ' Opening kills – deaths; games without an opening duel are left out.' : '';
  return {
    title: `Records: ${label}`, art: best[0]?.r.map,
    html: section(`${subnav(ctx, 'records')}<div class="head"><h1>Records</h1><p>${scope}${extraNote}</p></div><div class="recbar">${chips}${picker}</div>`) +
      section(table(best, 'Best games', lowerBetter ? 'Fewest first.' : 'Highest first. The record and any games tied with it are marked.')) +
      (BEST_ONLY.has(key) ? '' : section(table(worst, 'Worst games', lowerBetter ? 'Most first.' : 'Lowest first.'))),
    after() {
      document.getElementById('recPlayer')?.addEventListener('change', e => { location.hash = ctx.link('records', key, { tab: e.target.value || null }); });
    },
  };
}
