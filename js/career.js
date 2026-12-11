// Career: everything across seasons.
//   #/career                 hub: season by season, career totals, nickname timeline, head-to-head picker
//   #/player/<id>/career     one player's seasons side by side (a player-page tab)
//   #/h2h/<a>/<b>            two players compared; follows the season and map filters
import { esc, f, pct, fmtDate, rt, pic, plate, tiles } from './ui.js';
import { agg, attributes, ATTRIBUTES } from './stats.js';

const section = inner => `<section class="band"><div class="wrap">${inner}</div></section>`;
const n = v => (typeof v === 'number' && isFinite(v) ? v : 0);
const chrono = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.matchId ?? a.id) - (b.matchId ?? b.id));
const rec = s => `${s.wins}–${s.losses}${s.ties ? `–${s.ties}` : ''}`;
const MIN_CAREER = 20;

// attributes of every player in one season (pool = everyone that season, optional map)
function seasonAttrs(M, season, map) {
  const g = new Map();
  for (const r of M.rowsFor({ season, map })) { if (!g.has(r.player)) g.set(r.player, []); g.get(r.player).push(r); }
  const aggs = new Map([...g].map(([k, v]) => [k, agg(v)]));
  return attributes(aggs, k => aggs.get(k).rating);
}
const peakOf = rows => { const v = rows.flatMap(r => [r.pointsBefore, typeof r.pointsBefore === 'number' && typeof r.pointsChange === 'number' ? r.pointsBefore + r.pointsChange : null]).filter(x => typeof x === 'number' && x > 0); return v.length ? Math.max(...v) : null; };

// ---- hub ----------------------------------------------------------------------------
export function career(ctx) {
  const { M } = ctx;
  const seasons = M.seasons.map(s => s.id);
  const games = new Map(); for (const r of M.rows) games.set(r.player, (games.get(r.player) || 0) + 1);
  const regulars = [...games].filter(([, g]) => g >= MIN_CAREER).map(([p]) => p);
  const career = new Map(regulars.map(p => [p, M.summary(M.rowsFor({ player: p }))]));
  const bySeason = new Map(regulars.map(p => [p, new Map(seasons.map(s => [s, M.summary(M.rowsFor({ player: p, season: s }))]))]));
  const order = [...regulars].sort((a, b) => career.get(b).rating - career.get(a).rating);

  const grid = `<div class="glass scroll board cgrid"><table><thead><tr><th class="l">Player</th>${seasons.map(s => `<th>${s}</th>`).join('')}<th>Career</th><th class="hs">Games</th></tr></thead><tbody>
    ${order.map(p => { const c = career.get(p); const q = seasons.map(s => bySeason.get(p).get(s)).filter(x => x.games >= 10); const best = q.length > 1 ? Math.max(...q.map(x => x.rating)) : null;
      return `<tr data-href="${ctx.link('player', p, { tab: 'career', s: 'all' })}"><td class="l"><a href="${ctx.link('player', p, { tab: 'career', s: 'all' })}"><b>${esc(M.nickname(p))}</b></a> <small class="mute">${esc(M.players.get(p)?.short || p)}</small></td>
      ${seasons.map(s => { const x = bySeason.get(p).get(s); return x.games ? `<td class="${x.games < 10 ? 'thin' : ''}${x.rating === best ? ' bestc' : ''}">${rt(x.rating, x.provisional)}<small>${x.games}</small></td>` : '<td class="mute">–</td>'; }).join('')}
      <td>${rt(c.rating, c.provisional)}</td><td class="hs">${c.games}</td></tr>`; }).join('')}
  </tbody></table></div>
  <p class="note">Players with ${MIN_CAREER}+ games, best career rating first. The small number is games played; seasons under 10 games are faded, and each player's best season of 10+ games is outlined. All seasons share one scale, so ratings compare across seasons.</p>`;

  // career totals
  const tot = new Map([...games.keys()].map(p => [p, M.summary(M.rowsFor({ player: p }))]));
  const top = (label, get, fmt = v => v) => { const list = [...tot].map(([p, s]) => [p, get(s)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5);
    return `<div class="glass sec"><div class="sech"><h3>${label}</h3></div><table class="kv">${list.map(([p, v], i) => `<tr><td class="l">${i + 1}. <a href="${ctx.link('player', p, { s: 'all' })}">${esc(M.nickname(p))}</a></td><td>${fmt(v)}</td></tr>`).join('')}</table></div>`; };
  const totals = `<div class="ctot">${top('Games', s => s.games)}${top('Wins', s => s.wins)}${top('Kills', s => s.kills, v => v.toLocaleString('en-GB'))}${top('Aces', s => s.k5)}${top('Clutches won', s => s.clutchesWon)}${top('Opening kills', s => s.fk, v => v.toLocaleString('en-GB'))}</div>`;

  // nickname timeline
  const named = [...games.keys()].filter(p => M.nicknameHistory(p).length).sort((a, b) => games.get(b) - games.get(a));
  const changed = named.filter(p => new Set(M.nicknameHistory(p).map(h => h.nickname)).size > 1);
  const nickRow = p => { const h = new Map(M.nicknameHistory(p).map(x => [x.season, x.nickname])); let prev = null;
    return `<tr><td class="l"><a href="${ctx.link('player', p, { s: 'all' })}">${esc(M.players.get(p)?.short || p)}</a></td>${seasons.map(s => { const v = h.get(s); const ch = v && prev && v !== prev; if (v) prev = v;
      return v ? `<td class="l nk${ch ? ' ch' : ''}">${esc(v)}</td>` : '<td class="l mute">–</td>'; }).join('')}</tr>`; };
  const nickTable = `<div class="glass scroll board nicks"><table><thead><tr><th class="l">Player</th>${seasons.map(s => `<th class="l">${s}</th>`).join('')}</tr></thead><tbody>${changed.map(nickRow).join('')}</tbody></table></div>
    <p class="note">${changed.length} players changed their nickname at least once (outlined: a new name that season). Each season shows the name at its end. ${named.length - changed.length} others kept one name.</p>`;

  // head-to-head picker
  const opts = sel => [...games].filter(([, g]) => g >= 10).map(([p]) => p).sort((a, b) => M.nickname(a).localeCompare(M.nickname(b), 'en', { sensitivity: 'base' }))
    .map(p => `<option value="${esc(p)}"${p === sel ? ' selected' : ''}>${esc(M.nickname(p))} (${esc(M.players.get(p)?.short || p)})</option>`).join('');
  const [d1, d2] = order;
  const picker = `<form class="h2hpick glass" id="h2hForm"><label><span>Player</span><select id="h2hA">${opts(d1)}</select></label><span class="vs">vs</span><label><span>Player</span><select id="h2hB">${opts(d2)}</select></label><button class="btn" type="submit">Compare</button></form>`;

  return {
    title: 'Career', art: null,
    html: section(`<div class="head"><h1>Career</h1><p>All five seasons together.</p></div>${picker}`) +
      section(`<div class="head"><h2>Season by season</h2></div>${grid}`) +
      section(`<div class="head"><h2>Career totals</h2><p>Top five, all seasons.</p></div>${totals}`) +
      section(`<div class="head"><h2>Nicknames</h2></div>${nickTable}`),
    after() {
      document.getElementById('h2hForm')?.addEventListener('submit', e => {
        e.preventDefault();
        const a = document.getElementById('h2hA').value, b = document.getElementById('h2hB').value;
        location.hash = ctx.link('h2h', a, { tab: b, s: 'all', m: null });
      });
    },
  };
}

// ---- player tab ---------------------------------------------------------------------
export function careerTab(ctx, id) {
  const { M } = ctx;
  const seasons = M.seasons.map(s => s.id).filter(s => M.rowsFor({ player: id, season: s, map: ctx.m }).length);
  const per = seasons.map(s => { const rs = M.rowsFor({ player: id, season: s, map: ctx.m }); return { s, rs, sum: M.summary(rs), swing: rs.reduce((t, r) => t + n(r.swingPR) * n(r.rounds), 0) / Math.max(1, rs.reduce((t, r) => t + n(r.rounds), 0)) }; });
  const all = M.summary(M.rowsFor({ player: id, map: ctx.m }));
  const nick = new Map(M.nicknameHistory(id).map(h => [h.season, h.nickname]));
  const attrs = new Map(seasons.map(s => [s, seasonAttrs(M, s, ctx.m).get(id)]));
  const x = v => (Math.max(0.4, Math.min(1.6, v)) - 0.4) / 1.2 * 100;   // bar scale 0.40-1.60

  const table = `<div class="glass scroll board"><table><thead><tr><th class="l">Season</th><th class="l hs">Nickname</th><th>Games</th><th class="hs">Record</th><th>Win</th><th>K/D</th><th class="hs">ADR</th><th class="hs">KAST</th><th class="hs">Peak</th><th>Rating</th></tr></thead><tbody>
    ${per.map(({ s, rs, sum, swing }) => `<tr data-href="${ctx.link('player', id, { s, tab: null })}"><td class="l"><a href="${ctx.link('player', id, { s, tab: null })}">Season ${s.slice(1)}</a></td><td class="l hs">${esc(nick.get(s) || '')}</td><td>${sum.games}</td><td class="hs">${rec(sum)}</td><td>${pct(sum.winRate, 0)}</td><td>${f(sum.kd)}</td><td class="hs">${f(sum.adr, 1)}</td><td class="hs">${pct(sum.kast, 0)}</td><td class="hs">${plate(peakOf(rs))}</td><td>${rt(sum.rating, sum.provisional)}</td></tr>`).join('')}
    <tr class="tot"><td class="l"><b>Career</b></td><td class="l hs"></td><td>${all.games}</td><td class="hs">${rec(all)}</td><td>${pct(all.winRate, 0)}</td><td>${f(all.kd)}</td><td class="hs">${f(all.adr, 1)}</td><td class="hs">${pct(all.kast, 0)}</td><td class="hs">${plate(peakOf(M.rowsFor({ player: id, map: ctx.m })))}</td><td>${rt(all.rating, all.provisional)}</td></tr>
  </tbody></table></div>`;

  const bars = `<div class="glass sec cbars">${per.map(({ s, sum }) => `<div class="cb"><span>${s}</span><div class="wrbar"><i class="fill" style="width:${x(sum.rating).toFixed(1)}%"></i><i class="avg" style="left:${x(1).toFixed(1)}%"></i></div><b>${f(sum.rating)}</b></div>`).join('')}
    <p class="note" style="margin:8px 0 0">The tick is 1.00. Bars run from 0.40 to 1.60.</p></div>`;

  const attrTable = `<div class="glass scroll board"><table><thead><tr><th class="l">Attribute</th>${seasons.map(s => `<th>${s}</th>`).join('')}</tr></thead><tbody>
    ${ATTRIBUTES.map(a => `<tr><td class="l">${a}</td>${seasons.map(s => { const v = attrs.get(s)?.[a]; return `<td>${v == null ? '–' : `<span class="att ${v >= 60 ? 'good' : v <= 40 ? 'bad' : ''}">${Math.round(v)}</span>`}</td>`; }).join('')}</tr>`).join('')}
  </tbody></table></div><p class="note">Each season scored against everyone who played that season${ctx.m ? ` on ${esc(ctx.m)}` : ''}: 50 is average. Green 60+, red 40 or less.</p>`;

  return { html: `<p class="note" style="margin:0 0 12px">This tab always covers every season${ctx.m ? `, on ${esc(ctx.m)}` : ''}. Click a season to open it.</p>
    ${table}
    <div class="ccols" style="margin-top:22px"><div><div class="head"><h2>Rating by season</h2></div>${bars}</div><div><div class="head"><h2>Attributes by season</h2></div>${attrTable}</div></div>` };
}

// ---- head-to-head -------------------------------------------------------------------
export function h2h(ctx, a, b) {
  const { M } = ctx;
  if (!M.players.has(a) || !M.players.has(b) || a === b) return null;
  const sf = ctx.s === 'all' ? null : ctx.s;
  const scope = `${sf ? `Season ${sf.slice(1)}` : 'All seasons'}${ctx.m ? `, ${esc(ctx.m)}` : ''}`;
  const ra = M.rowsFor({ player: a, season: sf, map: ctx.m }), rb = M.rowsFor({ player: b, season: sf, map: ctx.m });
  const sa = M.summary(ra), sb = M.summary(rb);
  const na = M.nickname(a), nb = M.nickname(b);
  const ka = M.players.get(a)?.short || a, kb = M.players.get(b)?.short || b;   // short names for tables
  const aa = agg(ra.length ? ra : []), ab = agg(rb.length ? rb : []);

  // one row per stat; the better value is bold
  const rows = [
    ['Games', sa.games, sb.games, v => v, null], ['Record', rec(sa), rec(sb), v => v, null],
    ['Win rate', sa.winRate, sb.winRate, v => pct(v), 1], ['Rating', sa.rating, sb.rating, v => f(v), 1],
    ['K/D', sa.kd, sb.kd, v => f(v), 1], ['ADR', sa.adr, sb.adr, v => f(v, 1), 1], ['KAST', sa.kast, sb.kast, v => pct(v), 1],
    ['Headshot %', sa.hsPct, sb.hsPct, v => pct(v), 1], ['Opening success', aa.openSuccess, ab.openSuccess, v => pct(v), 1],
    ['Opening attempts', aa.openAttempts, ab.openAttempts, v => pct(v), 0], ['Multikill rounds', aa.multiPct, ab.multiPct, v => pct(v), 1],
    ['Clutches won', sa.clutchesWon, sb.clutchesWon, v => v, 1], ['1v1 win', aa.oneOnOneWin, ab.oneOnOneWin, v => pct(v), 1],
    ['Utility damage per round', aa.udPR, ab.udPR, v => f(v, 1), 1], ['Aces', sa.k5, sb.k5, v => v, 1],
  ];
  const cmp = `<div class="glass scroll board h2ht"><table><thead><tr><th class="r">${esc(ka)}</th><th class="c">${scope}</th><th class="l">${esc(kb)}</th></tr></thead><tbody>
    ${rows.map(([l, x, y, fmt, better]) => { const ok = better && typeof x === 'number' && typeof y === 'number' && x !== y; const ax = ok && x > y, ay = ok && y > x;
      return `<tr><td class="r${ax ? ' win' : ''}">${x == null ? '–' : fmt(x)}</td><td class="c mute">${l}</td><td class="l${ay ? ' win' : ''}">${y == null ? '–' : fmt(y)}</td></tr>`; }).join('')}
  </tbody></table></div><p class="note">The better number is bold. Totals like clutches and aces depend on games played, so compare them with the games row in mind.</p>`;

  // attributes, against everyone in the same season(s)/map
  const pool = new Map();
  for (const r of M.rowsFor({ season: sf, map: ctx.m })) { if (!pool.has(r.player)) pool.set(r.player, []); pool.get(r.player).push(r); }
  const pAggs = new Map([...pool].map(([k, v]) => [k, agg(v)]));
  const at = attributes(pAggs, k => pAggs.get(k).rating);
  const A = at.get(a) || {}, B = at.get(b) || {};
  const attrs = `<div class="glass sec h2ha"><div class="leg"><span><i class="sa"></i>${esc(ka)}</span><span><i class="sb"></i>${esc(kb)}</span></div>
    ${ATTRIBUTES.map(k => `<div class="ar"><span>${k}</span><div class="pb"><i class="sa" style="width:${n(A[k])}%"></i></div><b>${A[k] == null ? '–' : Math.round(A[k])}</b><div class="pb"><i class="sb" style="width:${n(B[k])}%"></i></div><b>${B[k] == null ? '–' : Math.round(B[k])}</b></div>`).join('')}
    <p class="note" style="margin:10px 0 0">0–100, 50 is average for ${sf ? `Season ${sf.slice(1)}` : 'all seasons together'}${ctx.m ? ` on ${esc(ctx.m)}` : ''}.</p></div>`;

  // together and apart
  const ids = rs => new Set(rs.map(r => r.matchId));
  const ia = ids(ra), ib = ids(rb);
  const shared = M.matches.filter(m => ia.has(m.id) && ib.has(m.id)).sort(chrono);
  const st = list => ({ wins: list.filter(m => m.outcome === 'win').length, losses: list.filter(m => m.outcome === 'loss').length, ties: list.filter(m => m.outcome !== 'win' && m.outcome !== 'loss').length, games: list.length });
  const recM = list => { const s = st(list); return `${s.wins}–${s.losses}${s.ties ? `–${s.ties}` : ''}`; };
  const wrM = list => { const s = st(list); return s.wins + s.losses ? s.wins / (s.wins + s.losses) : null; };
  const onlyA = M.matches.filter(m => ia.has(m.id) && !ib.has(m.id)), onlyB = M.matches.filter(m => ib.has(m.id) && !ia.has(m.id));
  const row = (m, p) => m.players.find(r => r.player === p);
  let aBetter = 0, bBetter = 0;
  for (const m of shared) { const x = row(m, a).rating ?? 0, y = row(m, b).rating ?? 0; if (x > y) aBetter++; else if (y > x) bBetter++; }
  const sharedA = M.summary(shared.map(m => row(m, a))), sharedB = M.summary(shared.map(m => row(m, b)));
  const together = `<div class="glass sec"><table class="kv">
    <tr><td class="l">Games together</td><td>${shared.length} <small class="mute">(${recM(shared)}, ${pct(wrM(shared), 0)})</small></td></tr>
    <tr><td class="l">${esc(ka)} without ${esc(kb)}</td><td>${onlyA.length} <small class="mute">(${recM(onlyA)}, ${pct(wrM(onlyA), 0)})</small></td></tr>
    <tr><td class="l">${esc(kb)} without ${esc(ka)}</td><td>${onlyB.length} <small class="mute">(${recM(onlyB)}, ${pct(wrM(onlyB), 0)})</small></td></tr>
    ${shared.length ? `<tr><td class="l">Higher rating when together</td><td>${esc(ka)} ${aBetter}, ${esc(kb)} ${bBetter}</td></tr>
    <tr><td class="l">Rating when together</td><td>${f(sharedA.rating)} – ${f(sharedB.rating)}</td></tr>` : ''}
  </table></div>`;

  // by season (ignores the season filter) and by map (follows it)
  const seasons = M.seasons.map(s => s.id);
  const bySeason = `<div class="glass scroll board"><table><thead><tr><th class="l">Season</th><th>${esc(ka)}</th><th>${esc(kb)}</th></tr></thead><tbody>
    ${seasons.map(s => { const x = M.summary(M.rowsFor({ player: a, season: s, map: ctx.m })), y = M.summary(M.rowsFor({ player: b, season: s, map: ctx.m })); if (!x.games && !y.games) return '';
      return `<tr><td class="l">${s}</td><td>${x.games ? `${rt(x.rating, x.provisional)} <small class="mute">${x.games}</small>` : '–'}</td><td>${y.games ? `${rt(y.rating, y.provisional)} <small class="mute">${y.games}</small>` : '–'}</td></tr>`; }).join('')}
  </tbody></table></div>`;
  const maps = [...new Set([...ra, ...rb].map(r => r.map))].sort();
  const byMap = `<div class="glass scroll board"><table><thead><tr><th class="l">Map</th><th>${esc(ka)}</th><th>${esc(kb)}</th></tr></thead><tbody>
    ${maps.map(mp => { const x = M.summary(ra.filter(r => r.map === mp)), y = M.summary(rb.filter(r => r.map === mp));
      return `<tr><td class="l">${esc(mp)}</td><td>${x.games ? `${rt(x.rating, x.provisional)} <small class="mute">${x.games}</small>` : '–'}</td><td>${y.games ? `${rt(y.rating, y.provisional)} <small class="mute">${y.games}</small>` : '–'}</td></tr>`; }).join('')}
  </tbody></table></div>`;

  const last = shared.slice(-10).reverse();
  const lastTable = last.length ? `<div class="glass scroll board"><table><thead><tr><th class="l">Date</th><th class="l hs">Map</th><th>Score</th><th>${esc(ka)}</th><th>${esc(kb)}</th></tr></thead><tbody>
    ${last.map(m => `<tr data-href="${ctx.link('match', m.id)}"><td class="l"><a href="${ctx.link('match', m.id)}">${esc(fmtDate(m.date, false))}</a></td><td class="l hs">${esc(m.map)}</td><td class="${m.outcome === 'win' ? 'good' : m.outcome === 'loss' ? 'bad' : ''}">${esc(m.score)}</td><td>${rt(row(m, a).rating, row(m, a).swingEstimated)}</td><td>${rt(row(m, b).rating, row(m, b).swingEstimated)}</td></tr>`).join('')}
  </tbody></table></div>` : '<div class="glass empty">They haven\'t played a game together in this selection.</div>';

  const swap = `<a class="btn" href="${ctx.link('h2h', b, { tab: a })}">Swap sides</a>`;
  return {
    title: `${na} vs ${nb}`, art: ctx.m || null,
    html: section(`<div class="h2hhead">
        <a class="h2hp" href="${ctx.link('player', a)}">${pic(M, a, 'h2hph')}<span><b>${esc(na)}</b><small>${esc(M.players.get(a)?.short || a)}</small></span></a>
        <div class="h2hvs"><span>vs</span>${swap}</div>
        <a class="h2hp r" href="${ctx.link('player', b)}">${pic(M, b, 'h2hph')}<span><b>${esc(nb)}</b><small>${esc(M.players.get(b)?.short || b)}</small></span></a>
      </div>${cmp}`) +
      section(`<div class="ccols"><div><div class="head"><h2>Attributes</h2></div>${attrs}</div><div><div class="head"><h2>Together and apart</h2></div>${together}</div></div>`) +
      section(`<div class="ccols"><div><div class="head"><h2>By season</h2><p>Rating and games${ctx.m ? `, on ${esc(ctx.m)}` : ''}.</p></div>${bySeason}</div><div><div class="head"><h2>By map</h2><p>${scope}.</p></div>${byMap}</div></div>`) +
      section(`<div class="head"><h2>Last games together</h2></div>${lastTable}`),
  };
}
