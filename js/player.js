// Player page: hero + ten tabs, same content as the old site's player detail.
//   #/player/<id>[/<tab>]   tabs: overview individual matches weapons clutches
//                                 placements streaks scores sessions roles
// Every tab follows the season and map filters.
import { esc, f, pct, cap, fmtDate, rt, tag, pic, plate, tiles, plural, weaponIcon, matchRows, matchTable } from './ui.js';
import { AW, boosterCounts, isOpen } from './awards.js';
import { PLAYER_NERD } from './nerd.js';
import { agg, attributes, ATTRIBUTES, WEAPON_GROUPS, ECO_WEAPONS, sniperKills } from './stats.js';
import { WEAPONS } from './data.js';
import { careerTab } from './career.js';
import { ratingTab } from './breakdown.js';

// the tabs shown on the page; the nerd tabs (rating, individual, scores, sessions) still work
// at the same addresses but are reached from the Nerd corner and the link under the overview
const TABS = [['overview', 'Overview'], ['matches', 'Matches'], ['weapons', 'Weapons'], ['clutches', 'Clutches'],
  ['placements', 'Placements'], ['streaks', 'Streaks'], ['roles', 'Roles'], ['career', 'Career']];
const ALL_TABS = [...TABS, ...PLAYER_NERD];
const section = inner => `<section class="band"><div class="wrap">${inner}</div></section>`;
const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.matchId ?? a.id) - (b.matchId ?? b.id));
const sname = s => (s === 'all' ? 'all seasons' : `season ${s.slice(1)}`);
const good = (v, mid = 1) => (v == null ? '' : v >= mid ? 'g' : 'r');
const fmtD = d => fmtDate(d, false);

// ---------------------------------------------------------------------------------------
export function player(ctx, id) {
  const { M } = ctx, p = M.players.get(id);
  if (!p) return { title: 'Not found', html: section(`<div class="glass empty">There's no player "${esc(id)}". <a href="${ctx.link('players', null)}">All players</a></div>`) };
  const sf = ctx.s === 'all' ? null : ctx.s;
  const rows = M.rowsFor({ player: id, season: sf, map: ctx.m }).sort(byDate);
  const nick = M.nickname(id, sf);
  const tab = ALL_TABS.some(t => t[0] === ctx.tab) ? ctx.tab : 'overview';

  const runs = [];
  for (const h of M.nicknameHistory(id)) { const r = runs[runs.length - 1]; if (r && r.nickname === h.nickname) r.to = h.season; else runs.push({ nickname: h.nickname, from: h.season, to: h.season }); }
  const histTxt = runs.length > 1 ? `Played as ${runs.map(r => `${esc(r.nickname)} (${r.from}${r.to !== r.from ? '–' + r.to : ''})`).join(', ')}.` : '';
  const mapsPlayed = new Map(); rows.forEach(r => mapsPlayed.set(r.map, (mapsPlayed.get(r.map) || 0) + 1));
  const art = [...mapsPlayed].sort((a, b) => b[1] - a[1])[0]?.[0];

  const nerdTab = PLAYER_NERD.find(t => t[0] === tab);
  const head = profileCard(ctx, id, rows, nick, histTxt) +
    `<nav class="subtabs" aria-label="Player sections">${TABS.map(([k, t]) => `<a href="${ctx.link('player', id, { tab: k === 'overview' ? null : k })}"${k === tab ? ' aria-current="page"' : ''}>${t}</a>`).join('')}${nerdTab ? `<a class="nerdtab" href="${ctx.link('player', id, { tab: nerdTab[0] })}" aria-current="page">Nerd: ${nerdTab[1]}</a>` : ''}</nav>`;
  if (!rows.length) {
    return { title: nick, art, html: section(`${head}<div class="empty glass">${esc(nick)} has no games in ${esc(sname(ctx.s))}${ctx.m ? ` on ${esc(ctx.m)}` : ''}. <a href="${ctx.link('player', id, { s: 'all', m: null })}">Show all seasons, all maps</a></div>`) };
  }
  const T = { overview, individual, matches, weapons, clutches, placements, streaks, scores, sessions, roles, career: (c, i) => careerTab(c, i), rating: (c, i, rs) => ratingTab(c, i, rs) }[tab];
  const out = T(ctx, id, rows, nick);
  return { title: `${nick}${tab === 'overview' ? '' : ' · ' + ALL_TABS.find(t => t[0] === tab)[1]}`, art, html: section(head + out.html) + (out.more || ''), after: out.after };
}

// ---- profile card (like the CS2 profile: rank, medals, stickers) ------------------------------
// medals: every season title he won (all seasons, whatever the filter), linking to that award
// stickers: his most frequent good boosters in the current selection
function profileCard(ctx, id, rows, nick, histTxt) {
  const { M } = ctx, p = M.players.get(id), sf = ctx.s === 'all' ? null : ctx.s;
  const ranked = rows.filter(r => typeof r.pointsBefore === 'number' && r.pointsBefore > 0);
  const lastR = ranked[ranked.length - 1], now = lastR ? lastR.pointsBefore + (typeof lastR.pointsChange === 'number' ? lastR.pointsChange : 0) : null;
  const peak = ranked.length ? Math.max(...ranked.flatMap(r => [r.pointsBefore, r.pointsBefore + (typeof r.pointsChange === 'number' ? r.pointsChange : 0)])) : null;
  const medals = Object.entries(AW.data?.seasons || {}).map(([s, S]) => [s, S.players?.[id]?.title]).filter(([, t]) => t);
  const stickers = rows.length ? boosterCounts(M, id, rows).slice(0, 5) : [];
  const tilt = [-7, 4, -3, 6, -5];
  return `<div class="pcard glass">
    <div class="pcav">${pic(M, id, 'big', { avatar: false })}</div>
    <div class="pcmain"><small class="pclbl">${esc(cap(sname(ctx.s)))}${ctx.m ? `, ${esc(ctx.m)}` : ''} · ${plural(rows.length, 'game')}</small><h1>${esc(nick)}</h1>
      <p>${esc(p.short)}${p.steamId ? ` · <a href="https://csstats.gg/player/${esc(p.steamId)}" rel="noopener">csstats profile</a>` : ''}</p>${histTxt ? `<p class="pchist">${histTxt}</p>` : ''}
      ${stickers.length ? `<div class="stickers" aria-label="Boosters">${stickers.map((b, i) => `<span class="sticker" style="--r:${tilt[i]}deg" title="${esc(b.name)}: ${esc(b.tip)}"><img src="img/boosters/${esc(b.icon)}" alt="${esc(b.name)}"><em>×${b.count}</em></span>`).join('')}</div>` : ''}</div>
    <div class="pcside">
      <div class="pcrank"><small>${sf && !M.seasons.find(x => x.id === sf)?.current ? 'Season end' : 'Premier now'}</small>${plate(now)}</div>
      <div class="pcrank"><small>Peak</small>${plate(peak)}</div>
      ${medals.length ? `<div class="medals" aria-label="Season titles">${medals.map(([s, t]) => isOpen(s, id)
        ? `<a class="medal" href="${ctx.link('awards', id, { s, m: null })}" title="${esc(s)}: ${esc(t)}"><i>${esc(s)}</i><span>${esc(t)}</span></a>`
        : `<a class="medal sealed" href="${ctx.link('awards', id, { s, m: null })}" title="${esc(s)}: sealed case. Open it on the awards page."><i>${esc(s)}</i><span>Sealed case</span></a>`).join('')}</div>` : ''}
    </div></div>`;
}

// ---- fun facts: positive one-liners worked out from the selection ----------------------------
function placementCounts(rows, id) {
  const counts = [0, 0, 0, 0, 0]; let games = 0;
  for (const r of rows) {
    const five = r.match.players; if (five.length !== 5) continue;
    const ranked = [...five].sort((a, b) => (b.adr || 0) - (a.adr || 0) || (b.kills || 0) - (a.kills || 0));
    const pos = ranked.findIndex(x => x.player === id); if (pos >= 0) { counts[pos]++; games++; }
  }
  return { counts, games };
}
function funFacts(ctx, id, rows) {
  const { M } = ctx, out = [], a = agg(rows), link = ctx.link;
  const add = (big, text, href) => out.push(`<${href ? `a href="${href}"` : 'div'} class="fact"><b>${big}</b><span>${text}</span></${href ? 'a' : 'div'}>`);
  const pl = placementCounts(rows, id);
  if (pl.counts[0] && pl.games >= 3) add(`${Math.round(pl.counts[0] / pl.games * 100)}%`, `of games he tops our scoreboard (${pl.counts[0]} of ${pl.games})`, link('player', id, { tab: 'placements' }));
  const win = longest(rows, r => r.outcome === 'win', r => fmtD(r.date));
  if (win.len >= 2) add(win.len, 'wins in a row, his longest streak', link('player', id, { tab: 'streaks' }));
  const best = rows.filter(r => r.rating != null).reduce((b, r) => (!b || r.rating > b.rating ? r : b), null);
  if (best) add(f(best.rating), `his best game: ${esc(best.map)} ${esc(best.match.score)}, ${esc(fmtD(best.date))}`, link('match', best.matchId));
  const most = rows.reduce((b, r) => (!b || (r.kills || 0) > (b.kills || 0) ? r : b), null);
  if (most && most.kills) add(most.kills, `kills in one game, on ${esc(most.map)}`, link('match', most.matchId));
  if (a.k5) add(a.k5, a.k5 === 1 ? 'ace' : 'aces');
  else if (a.k4) add(a.k4, a.k4 === 1 ? 'quad kill' : 'quad kills');
  const cl = clutchList(ctx, id).filter(c => c.result === 'won');
  const big = cl.filter(c => c.situation !== '1v1').sort((x, y) => y.situation.localeCompare(x.situation))[0];
  if (cl.length) add(cl.length, `clutches won${big ? `, the biggest a ${esc(big.situation)}` : ''}`, link('player', id, { tab: 'clutches' }));
  const fav = Object.entries(a.weapons || {}).sort((x, y) => y[1] - x[1])[0];
  if (fav && fav[1]) add(`${weaponIcon(fav[0], 'factw')}`, `${esc(fav[0])}: his favourite, ${fav[1]} kills`, link('player', id, { tab: 'weapons' }));
  const byMap = new Map(); rows.forEach(r => { if (!byMap.has(r.map)) byMap.set(r.map, []); byMap.get(r.map).push(r); });
  const need = rows.length >= 40 ? 8 : 4;
  const bm = [...byMap].filter(([, rs]) => rs.length >= need).map(([m, rs]) => [m, agg(rs).rating, rs.length]).sort((x, y) => y[1] - x[1])[0];
  if (bm && byMap.size > 1) add(esc(bm[0]), `his best map: ${f(bm[1])} rating over ${bm[2]} games`, link('map', bm[0]));
  const good = longest(rows, r => r.rating >= 1, r => fmtD(r.date));
  if (good.len >= 3) add(good.len, 'good games (1.00+) in a row, his best run', link('player', id, { tab: 'streaks' }));
  return out.length ? `<div class="head facthead"><h2>Fun facts</h2></div><div class="facts">${out.slice(0, 8).join('')}</div>` : '';
}

// ---- overview ------------------------------------------------------------------------
function overview(ctx, id, rows) {
  const { M } = ctx, sf = ctx.s === 'all' ? null : ctx.s;
  const a = agg(rows);
  // attributes: compared with everyone who played in the season (all maps), like the sheet
  const pool = new Map();
  for (const r of M.rowsFor({ season: sf })) { if (!pool.has(r.player)) pool.set(r.player, []); pool.get(r.player).push(r); }
  const aggs = new Map([...pool].map(([k, v]) => [k, agg(v)]));
  const attr = attributes(aggs, k => aggs.get(k).rating).get(id) || {};
  const line = (k, v) => `<tr><td class="l">${k}</td><td>${v}</td></tr>`;
  const block = (title, score, list) => `<div class="glass sec"><div class="sech"><h3>${title}</h3>${score != null ? `<span class="score num">${score}<small>/100</small></span>` : ''}</div><table class="kv">${list.map(([k, v]) => line(k, v)).join('')}</table></div>`;
  const side = `<div class="glass side-stats">
    ${[['Rating', f(a.rating)], ['K/D', f(a.kd)], ['ADR', f(a.adr, 1)], ['KAST', pct(a.kast)], ['Headshot %', pct(a.hs)], ['Multikills', pct(a.multiPct)], ['KPR', f(a.kpr)], ['DPR', f(a.dpr)],
      ['Kills', a.K], ['Deaths', a.L], ['Rounds', a.J], ['Maps played', a.games]]
      .map(([k, v]) => `<div class="ss"><span>${k}</span><b class="num">${v}</b></div>`).join('')}
    <div class="attrs">${ATTRIBUTES.map(n => `<div class="attr"><span>${n}</span><div class="abar"><i style="width:${attr[n] ?? 0}%"></i></div><b class="num">${attr[n] ?? '–'}</b></div>`).join('')}</div>
    <p class="note">Attributes compare ${esc(M.nickname(id, sf))} with everyone who played in ${esc(sname(ctx.s))}, on all maps. 50 is about average; players with few rounds are pulled toward the middle.</p></div>`;
  const secs = [
    block('Firepower', attr.Firepower, [['Kills per round', f(a.kpr)], ['Kills per round win', f(a.kprw)], ['Damage per round', f(a.adr, 1)], ['Rating', f(a.rating)], ['Rounds with a multikill', pct(a.multiPct)], ['Rounds with a kill', pct(a.oneplusPct)]]),
    block('Entrying', attr.Entrying, [['Traded deaths per round', f(a.tdPR)], ['Traded deaths', pct(a.tdPct)], ['Opening deaths traded', pct(a.fdTradedPct)], ['Assists per round', f(a.apr)], ['Support rounds', pct(a.supportPct)]]),
    block('Trading', attr.Trading, [['Trade kills per round', f(a.tradesPR)], ['Trade kills', pct(a.tradesPct)], ['Assisted kills', pct(a.assistedPct)], ['Damage per kill', a.dmgPerKill == null ? '–' : Math.floor(a.dmgPerKill)]]),
    block('Opening', attr.Opening, [['Opening kills per round', f(a.okpr)], ['Opening deaths per round', f(a.odpr)], ['Opening attempts', pct(a.openAttempts)], ['Opening success', pct(a.openSuccess)], ['Win % after opening kill', pct(a.winAfterOpening)]]),
    block('Clutching', attr.Clutching, [['Clutch points per round', f(a.clutchPPR)], ['Last alive', pct(a.lastAlivePct)], ['1-on-1 win %', pct(a.oneOnOneWin)], ['Time alive per round', a.timeAlivePR == null ? '–' : f(a.timeAlivePR) + ' s'], ['Saves per round lost', pct(a.savesPerLoss)]]),
    block('Sniping', attr.Sniping, [['Sniper kills per round', f(a.sniperKPR)], ['Sniper kills', pct(a.sniperPct)], ['Sniper multikills per round', f(a.sniperMultiPR)], ['Sniper opening kills per round', f(a.sniperEntryPR)]]),
    block('Utility', attr.Utility, [['Utility damage per round', f(a.udPR)], ['Utility kills per 100 rounds', f(a.utilKillsPer100)], ['Flash assists per round', f(a.faPR)], ['Time opponents flashed per round', f(a.blindPR) + ' s']]),
  ];
  // by season
  const all = M.rowsFor({ player: id, map: ctx.m });
  const nickNow = M.nickname(id, sf);
  const seasons = M.seasons.map(x => ({ x, rs: all.filter(r => r.season === x.id) })).filter(o => o.rs.length);
  const seasonTable = `<div class="glass scroll board"><table><thead><tr><th class="l">Season</th><th>Games</th><th class="hs">Win</th><th>K/D</th><th>ADR</th><th class="hs">KAST</th><th class="hs">HS</th><th>Rating</th></tr></thead><tbody>
    ${seasons.map(({ x, rs }) => { const q = agg(rs); return `<tr data-href="${ctx.link('player', id, { s: x.id })}"><td class="l"><a href="${ctx.link('player', id, { s: x.id })}">${x.id}</a>${M.nickname(id, x.id) !== nickNow ? ` <span class="mute hs" style="font-size:15px">as ${esc(M.nickname(id, x.id))}</span>` : ''}</td><td>${q.games}</td><td class="hs">${pct(q.winRate, 0)}</td><td>${f(q.kd)}</td><td>${f(q.adr, 1)}</td><td class="hs">${pct(q.kast, 0)}</td><td class="hs">${pct(q.hs, 0)}</td><td>${rt(q.rating, q.provisional)}</td></tr>`; }).join('')}
    </tbody></table></div>`;
  return {
    html: `${funFacts(ctx, id, rows)}<div class="pov">${side}<div class="secs">${secs.join('')}</div></div>
      <div class="glass kdbox"><div class="sech"><h3>Premier rating over time</h3><span class="mute">${ctx.s === 'all' ? 'Every season; ranks reset between seasons' : esc(cap(sname(ctx.s)))}, all maps</span></div><div class="fig kdfig rankfig"><svg id="rankchart" role="img" aria-label="Premier rating after each game"></svg></div></div>
      <div class="head" style="margin-top:24px"><h2>By season</h2>${ctx.m ? `<p>On ${esc(ctx.m)} only.</p>` : ''}</div>${seasonTable}
      <p class="note nerdrow">Nerd corner for ${esc(M.nickname(id, sf))}: ${PLAYER_NERD.map(([k, t]) => `<a href="${ctx.link('player', id, { tab: k })}">${t}</a>`).join(' · ')}</p>`,
    after: () => rankChart(M.rowsFor({ player: id, season: sf }).sort(byDate)),
  };
}

// Premier rating after each game, drawn over the rank colour bands (as in the game), all maps.
// The line breaks between seasons (ranks reset) and where a game has no visible rank.
const BANDS = [[0, '#8b97a3'], [5000, '#A0D2E8'], [10000, '#4B8FD6'], [15000, '#8E44AD'], [20000, '#B83DBA'], [25000, '#C0202C'], [30000, '#e8c33a']];
function rankChart(rows) {
  const svg = document.getElementById('rankchart'); if (!svg) return;
  const pts = rows.map((r, i) => (typeof r.pointsBefore === 'number' && r.pointsBefore > 0 ? { i, v: r.pointsBefore + (typeof r.pointsChange === 'number' ? r.pointsChange : 0), r } : null));
  const ok = pts.filter(Boolean);
  const draw = () => {
    const W = svg.clientWidth, H = svg.clientHeight, L = 54, R = 14, T = 10, B = 30;
    if (!W) return;
    if (!ok.length) { svg.innerHTML = `<text x="${W / 2}" y="${H / 2 - 4}" text-anchor="middle"><tspan x="${W / 2}">No games with a visible Premier rank</tspan><tspan x="${W / 2}" dy="20">in this selection.</tspan></text>`; return; }
    const vs = ok.map(p => p.v);
    const lo = Math.max(0, Math.floor((Math.min(...vs) - 600) / 1000) * 1000), hi = Math.ceil((Math.max(...vs) + 600) / 1000) * 1000;
    const N = Math.max(1, rows.length - 1), x = i => L + i / N * (W - L - R), y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    let o = '';
    // colour bands
    BANDS.forEach(([from, col], k) => {
      const to = BANDS[k + 1]?.[0] ?? Infinity, a = Math.max(lo, from), b = Math.min(hi, to);
      if (b > a) o += `<rect x="${L}" width="${W - L - R}" y="${y(b)}" height="${y(a) - y(b)}" fill="${col}" opacity=".16"/><rect x="${L - 5}" width="4" y="${y(b)}" height="${y(a) - y(b)}" fill="${col}"/>`;
    });
    const step = hi - lo > 12000 ? 5000 : hi - lo > 5000 ? 2000 : 1000;
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) o += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(255,255,255,.08)"/><text x="${L - 10}" y="${y(v) + 5}" text-anchor="end">${(v / 1000).toFixed(0)}k</text>`;
    // season boundaries
    rows.forEach((r, i) => { if (i && r.season !== rows[i - 1].season) o += `<line x1="${x(i - 0.5)}" x2="${x(i - 0.5)}" y1="${T}" y2="${H - B}" stroke="rgba(255,255,255,.35)" stroke-dasharray="3 4"/>`; });
    const firstOf = new Map(); rows.forEach((r, i) => { if (!firstOf.has(r.season)) firstOf.set(r.season, i); });
    let last = -1e9; for (const [sea, i] of firstOf) { const px = x(i); if (px - last > 44) { o += `<text x="${px + 4}" y="${H - 8}">${esc(sea)}</text>`; last = px; } }
    // the line, broken between seasons and over unranked games
    let seg = [], prev = null;
    const flush = () => { if (seg.length > 1) o += `<polyline fill="none" stroke="#f2f5f8" stroke-width="2.2" stroke-linejoin="round" points="${seg.join(' ')}"/>`; else if (seg.length === 1) o += `<circle cx="${seg[0].split(',')[0]}" cy="${seg[0].split(',')[1]}" r="2.5" fill="#f2f5f8"/>`; seg = []; };
    pts.forEach((p, i) => { if (!p || (prev && prev.r.season !== p.r.season)) flush(); if (p) { seg.push(`${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`); prev = p; } });
    flush();
    const peak = ok.reduce((m, p) => (p.v > m.v ? p : m));
    o += `<circle cx="${x(peak.i)}" cy="${y(peak.v)}" r="5" fill="#f2f5f8" stroke="rgba(10,14,19,.9)" stroke-width="2"/><text class="lb" x="${x(peak.i) + (x(peak.i) > W - 120 ? -8 : 8)}" y="${y(peak.v) - 8}" text-anchor="${x(peak.i) > W - 120 ? 'end' : 'start'}">Peak ${peak.v.toLocaleString('en-GB')}</text>`;
    const cw = (W - L - R) / N;
    o += `<g>${ok.map(p => `<rect x="${(x(p.i) - cw / 2).toFixed(1)}" y="${T}" width="${Math.max(2, cw).toFixed(1)}" height="${H - T - B}" fill="transparent"><title>${esc(fmtD(p.r.date))}, ${esc(p.r.map)} ${esc(p.r.match.score)}: ${p.v.toLocaleString('en-GB')}</title></rect>`).join('')}</g>`;
    svg.innerHTML = o;
  };
  new ResizeObserver(draw).observe(svg);
}

// ---- individual ----------------------------------------------------------------------
function individual(ctx, id, rows) {
  const a = agg(rows);
  const grp = g => WEAPON_GROUPS[g].reduce((s, w) => s + (a.weapons[w] || 0), 0);
  const tbl = (title, list) => `<div class="glass sec"><div class="sech"><h3>${title}</h3></div><table class="kv">${list.map(([k, v]) => `<tr><td class="l">${k}</td><td>${v}</td></tr>`).join('')}</table></div>`;
  return { html: `<div class="secs four">
    ${tbl('Overall', [['Kills', a.K], ['Deaths', a.L], ['Kill / death', f(a.kd)], ['Kills per round', f(a.kpr)], ['Rounds with kills', a.oneplus], ['Kill − death difference', `${a.K - a.L > 0 ? '+' : ''}${a.K - a.L}`]])}
    ${tbl('Rounds by kills', [['0 kills', a.J - a.oneplus], ['1 kill', a.k1], ['2 kills', a.k2], ['3 kills', a.k3], ['4 kills', a.k4], ['5 kills', a.k5]])}
    ${tbl('Opening duels', [['Opening kills', a.fk], ['Opening deaths', a.fd], ['Opening kill ratio', f(a.fd ? a.fk / a.fd : null)], ['Team win % after his opening kill', pct(a.winAfterOpening)], ['Rounds won that he opened', pct(a.fkWonPct)]])}
    ${tbl('Kills by weapon type', Object.keys(WEAPON_GROUPS).map(g => [g, grp(g)]))}
  </div>` };
}

// ---- matches -------------------------------------------------------------------------
let shownM = 50;
function matches(ctx, id, rows) {
  const { M } = ctx, a = agg(rows);
  const over = rows.filter(r => r.rating >= 1).length;
  let best = 0, cur = 0; rows.forEach(r => { if (r.rating >= 1) { cur++; best = Math.max(best, cur); } else cur = 0; });
  const desc = [...rows].reverse();
  shownM = 50;
  const body = () => desc.slice(0, shownM).map(r => {
    const pm = r.kills - r.deaths, [us, them] = String(r.match.score).split(':');
    return `<tr data-href="${ctx.link('match', r.matchId)}"><td class="l"><a href="${ctx.link('match', r.matchId)}">${esc(fmtD(r.date))}</a></td><td class="l">${esc(r.map)}</td><td class="hs">${tag(r.outcome)}</td>
      <td><span style="color:${r.outcome === 'win' ? 'var(--win)' : r.outcome === 'loss' ? 'var(--loss)' : 'var(--mute)'}">${esc(us)}</span><span class="mute">:${esc(them)}</span></td>
      <td class="hp">${r.kills}–${r.deaths}</td><td class="hs" style="color:${pm >= 0 ? 'var(--win)' : 'var(--loss)'}">${pm > 0 ? '+' : pm < 0 ? '−' : ''}${Math.abs(pm)}</td><td>${rt(r.rating, r.swingEstimated)}</td></tr>`;
  }).join('');
  return {
    html: `${tiles([['Rating', f(a.rating)], ['Win rate, ties excluded', pct(a.winRate)], ['Games with 1.00+ rating', pct(rows.length ? over / rows.length : null)], ['Best 1.00+ streak', best]])}
      <div class="glass scroll board" style="margin-top:14px"><table><thead><tr><th class="l">Date</th><th class="l">Map</th><th class="hs">Result</th><th>Score</th><th class="hp">K–D</th><th class="hs">+/−</th><th>Rating</th></tr></thead><tbody id="pmrows">${body()}</tbody></table></div>
      ${desc.length > shownM ? '<div class="more"><button class="btn" id="pmore">Show 50 more</button></div>' : ''}`,
    after() { const b = document.getElementById('pmore'); if (b) b.addEventListener('click', () => { shownM += 50; document.getElementById('pmrows').innerHTML = body(); if (shownM >= desc.length) b.remove(); }); },
  };
}

// ---- weapons -------------------------------------------------------------------------
function weapons(ctx, id, rows) {
  const a = agg(rows), total = WEAPONS.reduce((s, w) => s + (a.weapons[w] || 0), 0);
  const list = WEAPONS.map(w => ({ w, k: a.weapons[w] || 0 })).sort((x, y) => y.k - x.k);
  if (!total) return { html: '<div class="glass empty">No weapon kills recorded for this selection.</div>' };
  const big = list.filter(x => x.k / total >= 0.01), rest = list.filter(x => x.k && x.k / total < 0.01).reduce((s, x) => s + x.k, 0);
  const bars = [...big, ...(rest ? [{ w: 'Other (under 1% each)', k: rest }] : [])];
  const max = bars[0].k;
  const gap = a.K - total;
  return { html: `<div class="two"><div class="glass pan"><h3>Kills by weapon</h3><p class="note" style="margin:0 0 10px">${total} kills with a recorded weapon${gap > 0 ? `; ${gap} kill${gap === 1 ? '' : 's'} in this selection have none recorded` : ''}.</p>
    <div class="hbars wbars">${bars.map(b => `<div class="hb"><span>${weaponIcon(b.w)}${esc(b.w)}</span><div class="hbt"><i style="width:${b.k / max * 100}%"></i></div><b class="num">${b.k}</b><em class="num">${pct(b.k / total)}</em></div>`).join('')}</div></div>
    <div class="glass scroll board wtab"><table><thead><tr><th class="l">Weapon</th><th>Kills</th><th>Share</th></tr></thead><tbody>${list.map(x => `<tr><td class="l"><span class="wcell">${weaponIcon(x.w)}<span>${esc(x.w).replace('/', '/<wbr>')}</span></span></td><td>${x.k}</td><td>${pct(x.k / total)}</td></tr>`).join('')}</tbody></table></div></div>` };
}

// ---- clutches ------------------------------------------------------------------------
function clutchList(ctx, id) {
  const { M } = ctx, sf = ctx.s === 'all' ? null : ctx.s;
  return M.clutches.filter(c => c.player === id && (!sf || c.season === sf) && (!ctx.m || c.map === ctx.m))
    .map(c => ({ ...c, match: M.matchById.get(c.matchId) }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.matchId || 0) - (b.matchId || 0) || (a.round || 0) - (b.round || 0)));
}
function clutches(ctx, id, rows) {
  const cl = clutchList(ctx, id), w = cl.filter(c => c.result === 'won').length, l = cl.filter(c => c.result === 'lost').length;
  const sits = ['1v1', '1v2', '1v3', '1v4', '1v5'];
  const by = sits.map(s => ({ s, w: cl.filter(c => c.situation === s && c.result === 'won').length, l: cl.filter(c => c.situation === s && c.result === 'lost').length }));
  return { html: `${tiles([['Won', w], ['Lost', l], ['Difference', `<span style="color:${w - l > 0 ? 'var(--win)' : w - l < 0 ? 'var(--loss)' : 'inherit'}">${w - l > 0 ? '+' : ''}${w - l}</span>`], ['1v1 win %', pct(w + l ? w / (w + l) : null)]])}
    <div class="two cl" style="margin-top:14px"><div><div class="glass scroll board"><table><thead><tr><th class="l">Situation</th><th>Won</th><th>Lost</th></tr></thead><tbody>${by.map(x => `<tr><td class="l">${x.s}</td><td>${x.w}</td><td>${x.l || (x.s === '1v1' ? 0 : '–')}</td></tr>`).join('')}</tbody></table></div>
    <p class="note">Every clutch he won ended with him winning a 1v1, so 1v1 win % counts all of them against his lost 1v1s. Losses are only recorded as 1v1s: only the winner's side of a clutch is known.</p></div>
    <div class="glass scroll board"><table><thead><tr><th class="l">Date</th><th class="l">Map</th><th>1vX</th><th>Result</th><th class="hs">Round</th></tr></thead><tbody>
    ${cl.length ? [...cl].reverse().map(c => `<tr${c.matchId ? ` data-href="${ctx.link('match', c.matchId)}"` : ''}><td class="l">${c.matchId ? `<a href="${ctx.link('match', c.matchId)}">${esc(fmtD(c.date))}</a>` : esc(fmtD(c.date))}</td><td class="l">${esc(c.map)}</td><td>${esc(c.situation)}</td><td style="color:${c.result === 'won' ? 'var(--win)' : 'var(--loss)'}">${c.result === 'won' ? 'Won' : 'Lost'}</td><td class="hs">${c.round ?? '–'}</td></tr>`).join('') : '<tr><td colspan="5" class="l mute">No clutches in this selection.</td></tr>'}
    </tbody></table></div></div>` };
}

// ---- placements ----------------------------------------------------------------------
function placements(ctx, id, rows) {
  const { counts, games } = placementCounts(rows, id);
  const max = Math.max(...counts, 1);
  return { html: `<p class="note" style="margin:0 0 12px">Place on our scoreboard by ADR (kills break ties), over ${games} games.</p>
    <div class="glass pan"><div class="hbars">${['1st', '2nd', '3rd', '4th', '5th'].map((o, i) => `<div class="hb"><span>${o}</span><div class="hbt"><i style="width:${counts[i] / max * 100}%"></i></div><b class="num">${counts[i]}</b><em class="num">${pct(games ? counts[i] / games : null)}</em></div>`).join('')}</div></div>` };
}

// ---- streaks -------------------------------------------------------------------------
function longest(seq, pred, dateOf) {
  const runs = []; let len = 0, start = 0;
  seq.forEach((x, i) => { if (pred(x)) { if (!len) start = i; len++; } else { if (len) runs.push({ start, end: i - 1, len }); len = 0; } });
  if (len) runs.push({ start, end: seq.length - 1, len });
  const best = runs.reduce((m, r) => Math.max(m, r.len), 0);
  const txt = runs.filter(r => r.len === best).map(r => { const a = dateOf(seq[r.start]), b = r.end === seq.length - 1 ? 'now' : dateOf(seq[r.end]); return a === b ? esc(a) : `${esc(a)} – ${esc(b)}`; });
  return { len: best, txt: best ? txt.join('<br>') : '–' };
}
function streaks(ctx, id, rows) {
  const d = r => fmtD(r.date), cl = clutchList(ctx, id);
  const list = [
    ['Longest win streak', longest(rows, r => r.outcome === 'win', d)], ['Longest loss streak', longest(rows, r => r.outcome === 'loss', d)],
    ['Longest 1.00+ rating streak', longest(rows, r => r.rating >= 1, d)], ['Longest under-1.00 rating streak', longest(rows, r => r.rating < 1, d)],
    ['Longest K − D ≥ 0 streak', longest(rows, r => r.kills - r.deaths >= 0, d)], ['Longest K − D < 0 streak', longest(rows, r => r.kills - r.deaths < 0, d)],
    ['Most clutches won in a row', longest(cl, c => c.result === 'won', d)], ['Most clutches lost in a row', longest(cl, c => c.result === 'lost', d)],
  ];
  return { html: `<div class="glass scroll board stk"><table><thead><tr><th class="l">Streak</th><th>Games</th><th class="l">When</th></tr></thead><tbody>${list.map(([k, v]) => `<tr><td class="l">${k}</td><td>${v.len}</td><td class="l" style="white-space:normal;font-size:17px">${v.txt}</td></tr>`).join('')}</tbody></table></div>
    <p class="note">"Now" means the streak is still running. Clutch streaks count clutches, not games.</p>` };
}

// ---- by score ------------------------------------------------------------------------
function bucketTable(title, list) {
  return `<div><div class="head"><h3>${title}</h3></div><div class="glass scroll board"><table><thead><tr><th class="l">Score</th><th>Games</th><th>K/D</th><th>Rating</th></tr></thead><tbody>
    ${list.map(([k, rs]) => { const a = rs.length ? agg(rs) : null; return `<tr><td class="l">${esc(k)}</td><td>${rs.length}</td><td class="${a ? good(a.kd) : ''}">${a ? f(a.kd) : '–'}</td><td>${a ? rt(a.rating, a.provisional) : '–'}</td></tr>`; }).join('')}
    </tbody></table></div></div>`;
}
function scores(ctx, id, rows) {
  const by = new Map(); rows.forEach(r => { const s = r.match.score; if (!by.has(s)) by.set(s, []); by.get(s).push(r); });
  const parse = s => s.split(':').map(Number);
  const base = { win: Array.from({ length: 12 }, (_, i) => `13:${i}`), loss: Array.from({ length: 12 }, (_, i) => `${i}:13`), tie: ['15:15'] };
  const group = o => {
    const keys = new Set(base[o]); for (const [s, rs] of by) if (rs[0].outcome === o) keys.add(s);
    return [...keys].sort((a, b) => { const [x1, y1] = parse(a), [x2, y2] = parse(b); return (x1 + y1) - (x2 + y2) || (o === 'loss' ? x1 - x2 : y1 - y2); }).map(k => [k, by.get(k) || []]);
  };
  return { html: `<div class="secs three">${bucketTable('Wins', group('win'))}${bucketTable('Losses', group('loss'))}${bucketTable('Ties', group('tie'))}</div>` };
}

// ---- game of day ---------------------------------------------------------------------
function sessions(ctx, id, rows) {
  const by = new Map(); let lastDate = null, pos = 0;
  rows.forEach(r => { if (r.date !== lastDate) { pos = 1; lastDate = r.date; } else pos++; if (!by.has(pos)) by.set(pos, []); by.get(pos).push(r); });
  const ord = nn => nn + (['th', 'st', 'nd', 'rd'][(nn % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][nn % 100] || 'th');
  const maxPos = Math.max(...by.keys());
  return { html: `<p class="note" style="margin:0 0 12px">Counts only the games ${esc(ctx.M.nickname(id))} played that day: his first game is "1st" even if the others had started earlier.</p>
    <div class="glass scroll board"><table><thead><tr><th class="l">Game of the day</th><th>Games</th><th>K/D</th><th>Rating</th></tr></thead><tbody>
    ${Array.from({ length: maxPos }, (_, i) => i + 1).map(k => { const rs = by.get(k) || [], a = rs.length ? agg(rs) : null; return `<tr><td class="l">${ord(k)}</td><td>${rs.length}</td><td class="${a ? good(a.kd) : ''}">${a ? f(a.kd) : '–'}</td><td>${a ? rt(a.rating, a.provisional) : '–'}</td></tr>`; }).join('')}
    </tbody></table></div>` };
}

// ---- roles ---------------------------------------------------------------------------
const ROLES = [
  { icon: 'main_awp', name: 'Main AWP', metric: 'AWP kills per round', tiers: ['above 0.35', '0.20 or above', 'below 0.20'], b: r => { const v = (r.weapons.AWP || 0) / r.rounds; return v > 0.35 ? 0 : v >= 0.2 ? 1 : 2; } },
  { icon: 'hs_machine', name: 'HS Machine', metric: 'Headshot percentage', tiers: ['above 60%', '50% or above', 'below 50%'], b: r => (r.hsPct > 60 ? 0 : r.hsPct >= 50 ? 1 : 2) },
  { icon: 'support', name: 'Support', metric: 'Support rounds (assist, survived or traded, no kill)', tiers: ['above 25%', '17% or above', 'below 17%'], b: r => { const v = (Math.round(r.kast / 100 * r.rounds) - ((r.k1 || 0) + (r.k2 || 0) + (r.k3 || 0) + (r.k4 || 0) + (r.k5 || 0))) / r.rounds; return v > 0.25 ? 0 : v >= 0.17 ? 1 : 2; } },
  { icon: 'multi_fragger', name: 'Multi Fragger', metric: 'Multikill rounds per round', tiers: ['above 0.20', '0.14 or above', 'below 0.14'], b: r => (r.mkpr > 0.2 ? 0 : r.mkpr >= 0.14 ? 1 : 2) },
  { icon: 'leader', name: 'Leader', metric: 'Team result', tiers: ['win in regulation', 'win in overtime, or a tie', 'loss'], b: r => (r.outcome === 'win' ? (r.rounds > 24 ? 1 : 0) : r.outcome === 'tie' ? 1 : r.outcome === 'loss' ? 2 : null) },
  { icon: 'eco_friendly', name: 'Eco Friendly', metric: 'SMG and shotgun kills per round', tiers: ['above 0.07', '0.02 or above', 'below 0.02'], b: r => { const v = ECO_WEAPONS.reduce((s, w) => s + (r.weapons[w] || 0), 0) / r.rounds; return v > 0.07 ? 0 : v >= 0.02 ? 1 : 2; } },
  { icon: 'entry_fragger', name: 'Entry Fragger', metric: 'Opening kills per round', tiers: ['above 0.15', '0.08 or above', 'below 0.08'], b: r => { const v = (r.fk || 0) / r.rounds; return v > 0.15 ? 0 : v >= 0.08 ? 1 : 2; } },
  { icon: 'stathunter', name: 'Stathunter', metric: 'Game rating', tiers: ['above 1.30', '1.00 or above', 'below 1.00'], b: r => (r.rating > 1.3 ? 0 : r.rating >= 1 ? 1 : 2) },
  { icon: 'camper', name: 'Camper', metric: 'Deaths per round (lower is better)', tiers: ['below 0.55', '0.65 or below', 'above 0.65'], b: r => (r.dpr < 0.55 ? 0 : r.dpr <= 0.65 ? 1 : 2) },
  { icon: 'noob', name: 'Noob', metric: 'Game rating, upside down', tiers: ['below 0.85', '1.12 or below', 'above 1.12'], b: r => (r.rating < 0.85 ? 0 : r.rating <= 1.12 ? 1 : 2) },
];
const split = c => { const t = c[0] + c[1] + c[2]; if (!t) return null; const raw = c.map(x => x / t * 100), fl = raw.map(Math.floor); let rem = 100 - fl.reduce((s, x) => s + x, 0); raw.map((v, i) => ({ i, fr: v - Math.floor(v) })).sort((a, b) => b.fr - a.fr).slice(0, rem).forEach(o => fl[o.i]++); return fl; };
function roles(ctx, id, rows) {
  const cards = ROLES.map(R => {
    const c = [0, 0, 0]; rows.forEach(r => { const k = R.b(r); if (k != null) c[k]++; });
    const s = split(c);
    return { R, s, top: s ? s[0] : -1 };
  }).sort((a, b) => b.top - a.top);
  return { html: `<p class="note" style="margin:0 0 12px">Every game is sorted into GOAT, mid or noob for each role; the bars show how often. Best role first.</p>
    <div class="roles">${cards.map(({ R, s }) => `<div class="glass role"><img src="img/roles/${R.icon}.png" alt="" width="56" height="56" loading="lazy"><div class="rb">
      <div class="rn"><b>${R.name}</b><span class="mute">${esc(R.metric)}</span></div>
      <div class="rbar">${s ? ['goat', 'mid', 'noob'].map((k, i) => `<i class="${k}" style="width:${s[i]}%">${s[i] >= 9 ? s[i] + '%' : ''}</i>`).join('') : '<i class="none">No games</i>'}</div>
      <div class="rt3"><span class="goat">GOAT: ${esc(R.tiers[0])}</span><span class="mid">Mid: ${esc(R.tiers[1])}</span><span class="noob">Noob: ${esc(R.tiers[2])}</span></div></div></div>`).join('')}</div>` };
}
