// Win rates: how the team's results change with the evening, the calendar, the game and the lineup.
//   #/winrates[/<player>]      follows the season and map filters; <player> keeps only games he played
// Win rate = wins / (wins + losses); ties are counted but left out of the rate.
// Each bar has a tick at the team's rate for the selection.
import { esc, pct, tiles } from './ui.js';
import { subnav } from './insights.js';

const DOW = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const section = inner => `<section class="band"><div class="wrap">${inner}</div></section>`;

// evening context for every match, worked out once over all games (not just the filtered ones)
let ctxFor = null;
function evenings(M) {
  if (ctxFor === M) return;
  const byDate = new Map();
  for (const m of M.matches) { if (!byDate.has(m.date)) byDate.set(m.date, []); byDate.get(m.date).push(m); }
  for (const list of byDate.values()) {
    list.sort((a, b) => (a.gameOfDay || 0) - (b.gameOfDay || 0) || a.id - b.id);
    list.forEach((m, i) => { m.nth = i + 1; m.evening = list.length; m.prev = i ? list[i - 1].outcome : null; });
  }
  ctxFor = M;
}

export function wr(list) {
  let w = 0, l = 0, t = 0;
  for (const m of list) m.outcome === 'win' ? w++ : m.outcome === 'loss' ? l++ : t++;
  const n = w + l, p = n ? w / n : null;
  // Wilson 95% interval: used only to decide the colour, never drawn
  let lo = null, hi = null;
  if (n) {
    const z = 1.96, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
    lo = c - h; hi = c + h;
  }
  return { w, l, t, n, games: list.length, p, lo, hi };
}

const score = s => `${s.w}–${s.l}${s.t ? `–${s.t}` : ''}`;
const diff = (p, base) => (p == null || base == null ? '–' : `${p >= base ? '+' : '−'}${Math.abs((p - base) * 100).toFixed(1)}`);
export function bar(s, base) {
  if (s.p == null) return '<div class="wrbar"></div>';
  const x = v => (v * 100).toFixed(1) + '%';
  const cls = s.lo > base ? ' up' : s.hi < base ? ' down' : '';
  return `<div class="wrbar${cls}" title="${pct(s.p)}"><i class="fill" style="width:${x(s.p)}"></i><i class="avg" style="left:${x(base)}"></i></div>`;
}

// one table of groups: [[label, matches], ...]
let tid = 0;
export function table(groups, base, first = 'Group', { empty = 'No games in this selection.', sub = null, fold = false } = {}) {
  const rows = groups.filter(([, ms]) => ms.length);
  if (!rows.length) return `<div class="glass empty">${empty}</div>`;
  const folded = fold && rows.length > 24, id = 'wrt' + (++tid);
  const hidden = i => folded && i >= 10 && i < rows.length - 10;
  return `<div class="glass scroll board wr" id="${id}"><table><thead><tr><th class="l">${first}</th><th>Games</th><th class="hs">W–L</th><th class="l barh">Win rate</th><th></th><th class="hs">vs all</th></tr></thead><tbody>
  ${rows.map(([label, ms, href], i) => { const s = wr(ms); return `${folded && i === 10 ? `<tr class="gap"><td colspan="6"><button class="btn" data-open="${id}">Show the other ${rows.length - 20}</button></td></tr>` : ''}<tr${href ? ` data-href="${href}"` : ''}${hidden(i) ? ' class="fold"' : ''}><td class="l">${label}</td><td>${s.games}</td><td class="hs">${score(s)}</td><td class="l barc">${bar(s, base)}</td><td>${pct(s.p, 0)}</td><td class="hs">${diff(s.p, base)}</td></tr>`; }).join('')}
  </tbody></table></div>${sub ? `<p class="note">${sub}</p>` : ''}`;
}

const head = (h, p) => `<div class="head"><h2>${h}</h2>${p ? `<p>${p}</p>` : ''}</div>`;
const grid = (...blocks) => `<div class="wrgrid">${blocks.map(b => `<div>${b}</div>`).join('')}</div>`;
const sub = (h, inner) => `<h3 class="wrh">${h}</h3>${inner}`;

const mostPlayed = ms => { const c = new Map(); for (const m of ms) c.set(m.map, (c.get(m.map) || 0) + 1); return [...c].sort((a, b) => b[1] - a[1])[0]?.[0] || null; };

export function winrates(ctx, playerKey) {
  const { M } = ctx, sf = ctx.s === 'all' ? null : ctx.s;
  evenings(M);
  const player = playerKey && M.players.has(playerKey) ? playerKey : null;
  const all = M.matchesFor({ season: sf, map: ctx.m });
  const ms = player ? all.filter(m => m.players.some(r => r.player === player)) : all;
  const T = wr(ms), base = T.p ?? 0.5;
  const minPl = ctx.s === 'all' ? (ctx.m ? 8 : 20) : (ctx.m ? 3 : 8);
  const minLine = Math.max(3, Math.round(minPl / 2));
  const nick = p => esc(M.nickname(p));
  const short = p => esc(M.players.get(p)?.short || p);

  // picker: players with games in this season/map
  const ps = [...new Set(all.flatMap(m => m.players.map(r => r.player)))]
    .sort((a, b) => M.nickname(a).localeCompare(M.nickname(b), 'en', { sensitivity: 'base' }));
  const picker = `<label class="pick"><span>Only games with</span><select id="wrPlayer"><option value="">Everyone</option>${ps.map(p => `<option value="${esc(p)}"${p === player ? ' selected' : ''}>${nick(p)}</option>`).join('')}</select></label>`;

  const bucket = (key, labels, of) => labels.map((lab, i) => [lab, ms.filter(m => of(m) === i)]);
  const upTo = (v, max) => Math.min(v, max) - 1;

  // ---- the evening
  const nth = bucket('nth', ['1st game', '2nd game', '3rd game', '4th game', '5th game', '6th or later'], m => upTo(m.nth, 6));
  const len = bucket('len', ['1 game', '2 games', '3 games', '4 games', '5 games', '6 or more'], m => upTo(m.evening, 6));
  const after = [['First game of the evening', ms.filter(m => !m.prev)], ['After a win', ms.filter(m => m.prev === 'win')],
    ['After a loss', ms.filter(m => m.prev === 'loss')], ['After a tie', ms.filter(m => m.prev === 'tie')]];

  // ---- calendar
  const dow = d => (new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7;
  const days = DOW.map((d, i) => [d, ms.filter(m => dow(m.date) === i)]);

  // ---- the game
  const pistols = m => (m.pistolCt === 'win') + (m.pistolT === 'win');
  const pis = [['Both pistols won', ms.filter(m => pistols(m) === 2)], ['One pistol won', ms.filter(m => pistols(m) === 1)], ['No pistol won', ms.filter(m => pistols(m) === 0)]];
  const margin = m => { const [a, b] = String(m.score).split(':').map(Number); return Math.abs(a - b); };
  const ot = m => m.rounds > 24;
  const close = [['Overtime', ms.filter(ot)], ['Close: 2–3 rounds', ms.filter(m => !ot(m) && margin(m) <= 3)],
    ['Clear: 4–7 rounds', ms.filter(m => !ot(m) && margin(m) >= 4 && margin(m) <= 7)], ['One-sided: 8+ rounds', ms.filter(m => !ot(m) && margin(m) >= 8)]];

  // ---- players: with / without
  const inGame = (m, p) => m.players.some(r => r.player === p);
  const others = ps.filter(p => p !== player);
  const ww = others.map(p => { const w = ms.filter(m => inGame(m, p)), wo = ms.filter(m => !inGame(m, p)); return { p, w: wr(w), wo: wr(wo) }; })
    .filter(x => x.w.games >= minPl)
    .sort((a, b) => (b.w.p ?? 0) - (a.w.p ?? 0));
  const wwTable = ww.length ? `<div class="glass scroll board wr"><table><thead><tr><th class="l">Player</th><th>Games</th><th class="l barh">With him</th><th></th><th class="hs">Without</th><th>Diff.</th></tr></thead><tbody>
    ${ww.map(x => `<tr data-href="${ctx.link('player', x.p)}"><td class="l"><b>${nick(x.p)}</b> <small class="mute">${short(x.p)}</small></td><td>${x.w.games}</td><td class="l barc">${bar(x.w, base)}</td><td>${pct(x.w.p, 0)}</td><td class="hs">${x.wo.n ? pct(x.wo.p, 0) : '–'}</td><td>${x.wo.n && x.w.n ? diff(x.w.p, x.wo.p) : '–'}</td></tr>`).join('')}
    </tbody></table></div>` : '<div class="glass empty">Nobody has enough games in this selection.</div>';

  // ---- duos and lineups
  const pairs = new Map(), lines = new Map();
  for (const m of ms) {
    const ids = m.players.map(r => r.player).filter(p => p !== player).sort();
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const k = ids[i] + '|' + ids[j]; if (!pairs.has(k)) pairs.set(k, []); pairs.get(k).push(m);
    }
    const lk = m.players.map(r => r.player).sort().join('|'); if (!lines.has(lk)) lines.set(lk, []); lines.get(lk).push(m);
  }
  const ranked = (map, min) => [...map].filter(([, v]) => v.length >= min).sort((a, b) => (wr(b[1]).p ?? 0) - (wr(a[1]).p ?? 0) || b[1].length - a[1].length);
  const duoRows = ranked(pairs, minPl).map(([k, v]) => [k.split('|').map(nick).join(' + '), v]);
  const lineRows = ranked(lines, minLine).map(([k, v]) => [k.split('|').map(short).join(', '), v]);

  const scope = `${ctx.s === 'all' ? 'All seasons' : 'Season ' + ctx.s.slice(1)}${ctx.m ? ', ' + esc(ctx.m) : ''}${player ? `, games with ${nick(player)}` : ''}`;
  return {
    title: 'Win rates', art: ctx.m || mostPlayed(ms),
    html: section(`${subnav(ctx, 'winrates')}<div class="head"><h1>Win rates</h1><p>${scope}. Ties count as games but not in the win rate.</p></div>
      <div class="recbar"><div style="flex:1 1 520px">${tiles([['Games', T.games], ['Won', T.w], ['Lost', T.l], ['Tied', T.t], ['Win rate', pct(T.p)]])}</div>${picker}</div>
      <p class="note">The white tick on each bar is the team's ${pct(base, 0)} for this selection. Green means clearly better than that and red clearly worse, with enough games that it's unlikely to be luck. Grey bars may just be luck, even when they look far from the tick.</p>`) +
      section(head('The evening', 'Games counted by evening (same date).') + grid(sub('Game of the evening', table(nth, base, 'Game')), sub('Length of the evening', table(len, base, 'Evening of'))) +
        `<div style="margin-top:22px">${sub('After the previous game', table(after, base, 'Game'))}</div>`) +
      section(head('Day of the week') + table(days, base, 'Day')) +
      section(head('How the games went', 'Margin is the round difference at the end of the game.') + grid(sub('Pistol rounds', table(pis, base, 'Pistols')), sub('Close or one-sided', table(close, base, 'Game')))) +
      section(head('With and without', `Team win rate in games each player played, against games he didn't. Players with ${minPl}+ games. Sorted by win rate with him.`) + wwTable +
        '<p class="note">This is the team\'s result with each player in the lineup, not his own performance. It mixes in who he usually played with, so read it next to the duos below.</p>') +
      section(head('Duos', `Every pair with ${minPl}+ games together${player ? ` (alongside ${nick(player)})` : ''}, best first. Long lists show the 10 best and 10 worst.`) + table(duoRows, base, 'Pair', { empty: 'No pair has enough games together in this selection.', fold: true })) +
      section(head('Lineups', `Five-man lineups with ${minLine}+ games, best first.`) + table(lineRows, base, 'Lineup', { empty: 'No lineup has enough games in this selection.', fold: true })),
    after() {
      document.querySelectorAll('[data-open]').forEach(btn => btn.addEventListener('click', () => { document.getElementById(btn.dataset.open).classList.add('open'); btn.closest('tr').remove(); }));
      document.getElementById('wrPlayer')?.addEventListener('change', e => { location.hash = ctx.link('winrates', e.target.value || null); });
    },
  };
}
