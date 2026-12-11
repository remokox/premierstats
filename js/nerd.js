// Nerd corner: the hub for the technical pages that are kept out of the main navigation.
//   #/nerd   links to How it works, Eco-hunters and Graphs, plus the per-player and
//            per-match technical views (rating breakdown, individual, by score, game of day).
import { esc } from './ui.js';
import { nerdnav } from './insights.js';

const section = inner => `<section class="band"><div class="wrap">${inner}</div></section>`;
const PAGES = [
  ['methodology', 'How it works', 'How the rating, round swing and attributes are worked out, and why the ratings are lower than on the old sheets.'],
  ['eco', 'Eco-hunters', 'Who takes his duels and kills against poor opponents, and who against full buys.'],
  ['graphs', 'Graphs', 'Scatter plots: rating against games played, firepower against entrying, opening against clutching, trades.'],
];
// player tabs that live here instead of on the player page
export const PLAYER_NERD = [['rating', 'Rating breakdown'], ['individual', 'Individual'], ['scores', 'By score'], ['sessions', 'Game of the day']];

export function nerd(ctx) {
  const { M } = ctx;
  const ps = [...M.players.keys()].filter(p => M.rowsFor({ player: p }).length >= 10)
    .sort((a, b) => M.nickname(a).localeCompare(M.nickname(b), 'en', { sensitivity: 'base' }));
  const first = ps.includes('remo') ? 'remo' : ps[0];
  const links = p => PLAYER_NERD.map(([k, t]) => `<a class="btn" href="${ctx.link('player', p, { tab: k })}">${t}</a>`).join('');
  return {
    title: 'Nerd corner',
    html: section(`${nerdnav(ctx, 'nerd')}<div class="head"><h1>Nerd corner</h1><p>The technical side of the site: how the numbers are made, and the pages that need a stats explanation to read. Nothing here is needed to enjoy the rest.</p></div>
      <div class="nerdgrid">${PAGES.map(([k, t, d]) => `<a class="glass nerdcard" href="${ctx.link(k, null)}"><b>${t}</b><span>${esc(d)}</span></a>`).join('')}</div>`) +
      section(`<div class="head"><h2>Player deep dives</h2><p>The player-page tabs that moved here.</p></div>
      <div class="glass pan nerdpick"><label class="pick"><span>Player</span><select id="nerdP">${ps.map(p => `<option value="${esc(p)}"${p === first ? ' selected' : ''}>${esc(M.nickname(p))}</option>`).join('')}</select></label><div class="nerdbtns" id="nerdBtns">${links(first)}</div></div>`) +
      section(`<div class="head"><h2>Match rating parts</h2></div><div class="glass prose"><p>Every match page has a <b>Nerd corner: rating parts</b> link under the scoreboard. It shows the six parts each player's rating is built from, including round swing.</p></div>`),
    after() {
      document.getElementById('nerdP')?.addEventListener('change', e => { document.getElementById('nerdBtns').innerHTML = links(e.target.value); });
    },
  };
}
