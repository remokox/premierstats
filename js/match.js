// One match:  #/match/<id>[/<view>]   view = overview (default) | detail | rating
// Everything here comes from the five player rows, the match row ('map details'
// fields) and the clutch rows of that game. Opponents are not recorded.
import { esc, f, pct, fmtDate, plate, rt, rtx, who, weaponIcon, matchHeader, matchSides, matchBoard, matchRows, matchTable } from './ui.js';
import { plays, killfeed } from './killfeed.js';
import { clutchesWon, sniperKills } from './stats.js';

const section = inner => `<section class="band"><div class="wrap">${inner}</div></section>`;
const n = v => (typeof v === 'number' && isFinite(v) ? v : 0);
const chrono = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.gameOfDay || 0) - (b.gameOfDay || 0) || a.id - b.id);
// 'rating' (the rating parts) is a nerd-corner view: still at #/match/<id>/rating, linked under the scoreboard, not a button
const VIEWS = [['overview', 'Scoreboard'], ['detail', 'Detailed']];

function detailBoard(M, m, link, ranked) {
  return `<div class="glass scroll board mdet"><table><thead><tr><th class="l">Player</th><th class="hp" title="Opening kills – opening deaths">Opening</th><th class="hs" title="Kills that avenged a teammate">Trades</th><th class="hs" title="His deaths a teammate avenged">Traded</th><th class="hs" title="Rounds with 2, 3, 4 and 5 kills">2k/3k/4k/5k</th><th title="Clutches won">Clutches</th><th class="hs" title="Utility damage">UD</th><th class="hs" title="Enemies flashed">EF</th><th class="hs" title="Flash assists">FA</th><th class="hs">AWP etc.</th><th class="hs" title="Survived a lost round">Saves</th></tr></thead><tbody>
  ${ranked.map(r => `<tr><td class="l">${who(M, r.player, m.season, link('player', r.player))}</td>
    <td class="hp">${n(r.fk)}–${n(r.fd)}</td>
    <td class="hs">${n(r.tradeKills)}</td><td class="hs">${n(r.deathsTraded)}</td>
    <td class="hs">${n(r.k2)}/${n(r.k3)}/${n(r.k4)}/${n(r.k5)}</td><td title="${n(r.lost1v1)} lost 1v1">${clutchesWon(r)}</td>
    <td class="hs">${n(r.utilityDamage)}</td><td class="hs">${n(r.enemiesFlashed)}</td><td class="hs">${n(r.flashAssists)}</td><td class="hs">${sniperKills(r)}</td><td class="hs">${n(r.saves)}</td></tr>`).join('')}
  </tbody></table></div>`;
}

function ratingBoard(M, m, link, ranked) {
  // each part is that stat divided by its all-seasons average, so 1.00 = average
  const parts = [['killRating', 'Kills'], ['survivalRating', 'Survival'], ['damageRating', 'Damage'], ['kastRating', 'KAST'], ['multikillRating', 'Multikills'], ['swingRating', 'Swing']];
  return `<div class="glass scroll board"><table><thead><tr><th class="l">Player</th>${parts.map(([, l]) => `<th${['Multikills', 'KAST', 'Survival', 'Damage'].includes(l) ? ' class="hs"' : ''}>${l}</th>`).join('')}<th>Rating</th></tr></thead><tbody>
  ${ranked.map(r => `<tr><td class="l">${who(M, r.player, m.season, link('player', r.player))}</td>${parts.map(([k, l]) => `<td${['Multikills', 'KAST', 'Survival', 'Damage'].includes(l) ? ' class="hs"' : ''}>${rtx(r[k], k === 'swingRating' && r.swingEstimated)}</td>`).join('')}<td>${rtx(r.rating, r.swingEstimated)}</td></tr>`).join('')}
  </tbody></table></div>
  <p class="note">Each part is his number for this game divided by the all-seasons average, so 1.00 is an average round. The rating weighs them 30/22/18/18/12 for 75% and adds swing for the other 25%. <a href="${link('methodology', null)}">How it works</a></p>`;
}

function roundsPanel(m) {
  const res = v => (v === 'win' ? '<b class="good">won</b>' : v === 'loss' ? '<b class="bad">lost</b>' : '<span class="mute">–</span>');
  const of = (w, l) => (n(w) + n(l) ? `${n(w)} of ${n(w) + n(l)}` : '–');
  if (m.ctPlayed == null) return '<div class="glass prose"><p class="mute">No round details for this game.</p></div>';
  const low = m.players[0]?.lowbuyRounds, lowK = m.players.reduce((s, r) => s + n(r.killsVsLow), 0), K = m.players.reduce((s, r) => s + n(r.kills), 0);
  return `<div class="glass sec"><table class="kv">
    <tr><td class="l">CT side</td><td>${m.ctWon} of ${m.ctPlayed} rounds</td></tr>
    <tr><td class="l">T side</td><td>${m.tWon} of ${m.tPlayed} rounds</td></tr>
    <tr><td class="l">CT pistol, then the next round</td><td>${res(m.pistolCt)}, ${res(m.secondCt)}</td></tr>
    <tr><td class="l">T pistol, then the next round</td><td>${res(m.pistolT)}, ${res(m.secondT)}</td></tr>
    <tr><td class="l">Rounds won after <b>our</b> opening kill</td><td>${of(m.wonAfterFk, m.lostAfterFk)}</td></tr>
    <tr><td class="l">Rounds won after <b>our</b> opening death</td><td>${of(m.wonAfterFd, m.lostAfterFd)}</td></tr>
    ${typeof low === 'number' ? `<tr><td class="l">Rounds against a lowbuy</td><td>${low}${K ? ` <small class="mute">(${Math.round(lowK / K * 100)}% of our kills)</small>` : ''}</td></tr>` : ''}
  </table></div>`;
}

function clutchPanel(M, m, link) {
  const cs = [...m.clutches].sort((a, b) => a.round - b.round);
  if (!cs.length) return '<div class="glass prose"><p class="mute">Nobody was left alone in a round.</p></div>';
  return `<div class="glass sec"><table class="kv">${cs.map(c => `<tr><td class="l">Round ${c.round}: <a href="${link('player', c.player)}">${esc(M.nickname(c.player))}</a> ${esc(c.situation)}</td><td>${c.result === 'won' ? '<b class="good">won</b>' : '<span class="bad">lost</span>'}</td></tr>`).join('')}</table></div>`;
}

function lineupPanel(M, m, link) {
  const key = x => x.players.map(r => r.player).sort().join('|'), k = key(m);
  const same = M.matches.filter(x => key(x) === k);
  const rec = list => { const w = list.filter(x => x.outcome === 'win').length, l = list.filter(x => x.outcome === 'loss').length, t = list.length - w - l; return `${w}–${l}${t ? `–${t}` : ''}`; };
  const inSeason = same.filter(x => x.season === m.season);
  const sorted = [...same].sort(chrono), i = sorted.findIndex(x => x.id === m.id);
  return `<div class="glass sec"><table class="kv">
    <tr><td class="l">Games together, all seasons</td><td>${same.length} <small class="mute">(${rec(same)})</small></td></tr>
    <tr><td class="l">In ${esc(m.season)}</td><td>${inSeason.length} <small class="mute">(${rec(inSeason)})</small></td></tr>
    <tr><td class="l">This was their game number</td><td>${i + 1}</td></tr>
  </table><p class="note" style="margin:8px 0 0"><a href="${link('winrates', null, { s: 'all', m: null })}">All lineups in Win rates</a></p></div>`;
}

function weaponsPanel(M, m, link, ranked) {
  return `<div class="wgrid">${ranked.map(r => {
    const top = Object.entries(r.weapons || {}).filter(([, k]) => k > 0).sort((a, b) => b[1] - a[1]).slice(0, 4);
    return `<div class="glass sec"><div class="sech"><h3><a href="${link('player', r.player)}">${esc(M.nickname(r.player))}</a></h3><span class="mute">${r.kills} kills</span></div>
      ${top.length ? `<table class="kv wkv">${top.map(([w, k]) => `<tr><td class="l">${weaponIcon(w)}<span>${esc(w)}</span></td><td>${k}</td></tr>`).join('')}</table>` : '<p class="mute">No weapon data for this game.</p>'}</div>`;
  }).join('')}</div>`;
}

export function match(ctx, id, view) {
  const { M } = ctx, m = M.matchById.get(Number(id));
  if (!m) return null;
  view = VIEWS.some(v => v[0] === view) || view === 'rating' ? view : 'overview';
  const link = ctx.link;
  const ranked = [...m.players].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  const all = [...M.matches].sort(chrono), i = all.findIndex(x => x.id === m.id);
  const prev = all[i - 1], next = all[i + 1];
  const navBtn = (x, label) => (x ? `<a class="btn navm" href="${link('match', x.id, { tab: view === 'overview' ? null : view })}"><small>${label}</small>${esc(x.map)} ${esc(x.score)}</a>` : '');
  const sameDay = M.matches.filter(x => x.date === m.date).sort(chrono);
  const hl = plays(M, m);
  const board = view === 'detail' ? detailBoard(M, m, link, ranked) : view === 'rating' ? ratingBoard(M, m, link, ranked) : matchBoard(M, m, link, ranked);

  return {
    title: `${m.map} ${m.score}, ${fmtDate(m.date, false)}`, art: m.map,
    html: section(`${matchHeader(m, link, matchSides(m))}
        <div class="mtools"><div class="seg" role="group" aria-label="Scoreboard view">${VIEWS.map(([k, l]) => `<a href="${link('match', m.id, { tab: k === 'overview' ? null : k })}" aria-pressed="${k === view}">${l}</a>`).join('')}</div>
        <div class="mnav">${navBtn(prev, 'Previous game')}${navBtn(next, 'Next game')}</div></div>
        ${board}
        <p class="note">Only our five are recorded; the other team's players aren't in the data. ${view === 'rating' ? `<a href="${link('match', m.id, { tab: null })}">Back to the scoreboard</a>` : `<a class="nerdl" href="${link('match', m.id, { tab: 'rating' })}">Nerd corner: rating parts</a>`}</p>`) +
      section(`<div class="mpanels">
        <div><div class="head"><h2>Killfeed</h2><p>This game's highlights.</p></div>${hl.length ? killfeed(hl, M, link) : '<div class="glass prose"><p class="mute">Nothing out of the ordinary.</p></div>'}</div>
        <div><div class="head"><h2>Rounds</h2></div>${roundsPanel(m)}</div>
        <div><div class="head"><h2>Clutches</h2></div>${clutchPanel(M, m, link)}</div>
        <div><div class="head"><h2>This lineup</h2></div>${lineupPanel(M, m, link)}</div>
      </div>`) +
      section(`<div class="head"><h2>Weapons</h2><p>Each player's most-used weapons this game.</p></div>${weaponsPanel(M, m, link, ranked)}`) +
      (sameDay.length > 1 ? section(`<div class="head"><h2>That evening</h2><p>${sameDay.length} games on ${esc(fmtDate(m.date))}.</p></div>${matchTable(matchRows(M, sameDay, link))}`) : ''),
  };
}
