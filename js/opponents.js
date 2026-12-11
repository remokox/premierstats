// Opponents, in plain words: how we do in easier and tougher lobbies.   #/opponents
// Follows the season and map filters.
//
// Each season's games are split into three equal groups by the lobby's average rank
// (from the match page): our easiest third, the middle third and our toughest third.
// It's worked out inside each season, so S1's lower ranks don't count as "easy".
// (The old version also compared the opponents' rank with ours; that needed all five
// of our ranks visible and a formula, so it was dropped.)
import { esc, f, pct, rt, plate, pic } from './ui.js';
import { subnav } from './insights.js';
import { wr } from './winrates.js';

const section = inner => `<section class="band"><div class="wrap">${inner}</div></section>`;
const okRank = v => typeof v === 'number' && v > 0;
const LEVELS = [['Easier lobbies', 'Our easiest third of games'], ['Even lobbies', 'The middle third'], ['Tougher lobbies', 'Our toughest third of games']];
const STEP = 0.05;   // a rating gap smaller than this reads as "the same"

let cache = null;
function levels(M) {
  if (cache?.M === M) return cache.map;
  const map = new Map();
  for (const s of M.seasons) {
    const ms = M.matches.filter(m => m.season === s.id && okRank(m.avgRank)).sort((a, b) => a.avgRank - b.avgRank);
    ms.forEach((m, i) => map.set(m.id, Math.min(2, Math.floor(i * 3 / ms.length))));
  }
  cache = { M, map };
  return map;
}
const median = v => { const x = [...v].sort((a, b) => a - b); return x.length ? x[Math.floor((x.length - 1) / 2)] : null; };

export function opponents(ctx) {
  const { M } = ctx, sf = ctx.s === 'all' ? null : ctx.s;
  const lv = levels(M);
  const ms = M.matchesFor({ season: sf, map: ctx.m }).filter(m => lv.has(m.id));
  const scope = `${sf ? `Season ${sf.slice(1)}` : 'All seasons'}${ctx.m ? `, ${esc(ctx.m)}` : ''}`;
  const min = ctx.s === 'all' ? (ctx.m ? 10 : 30) : (ctx.m ? 3 : 10);
  if (!ms.length) return { title: 'Opponents', html: section(`${subnav(ctx, 'opponents')}<div class="glass empty">No games with a lobby rank in this selection.</div>`) };

  const groups = [0, 1, 2].map(i => ms.filter(m => lv.get(m.id) === i));

  // per player, per group
  const byP = new Map();
  for (const m of ms) for (const r of m.players) { if (!byP.has(r.player)) byP.set(r.player, [[], [], []]); byP.get(r.player)[lv.get(m.id)].push(r); }
  const sum = rs => M.summary(rs);

  const cards = groups.map((g, i) => {
    const s = wr(g), need = Math.max(3, Math.round(min / 3));
    const star = [...byP].map(([p, by]) => ({ p, s: sum(by[i]) })).filter(x => x.s.games >= need).sort((a, b) => b.s.rating - a.s.rating)[0];
    return `<div class="glass lobcard l${i}"><div class="lobh"><b>${LEVELS[i][0]}</b><small>${LEVELS[i][1]}</small></div>
      <div class="lobmid"><div><small>Typical lobby</small>${plate(median(g.map(m => m.avgRank)))}</div><div class="lobwr"><small>We win</small><b>${pct(s.p, 0)}</b></div></div>
      <div class="lobrec">${s.w} won, ${s.l} lost${s.t ? `, ${s.t} tied` : ''}</div>
      ${star ? `<a class="lobstar" href="${ctx.link('player', star.p, { tab: null })}">${pic(M, star.p)}<span><small>Stood out</small><b>${esc(M.nickname(star.p))}</b></span><em>${f(star.s.rating)}</em></a>` : ''}</div>`;
  }).join('');

  const players = [...byP].map(([p, by]) => ({ p, all: sum(by.flat()), g: by.map(sum) })).filter(x => x.all.games >= min).sort((a, b) => b.all.rating - a.all.rating);
  // everyone plays worse against tougher lobbies, so each player's drop is compared with the team's
  const teamG = [0, 1, 2].map(i => sum(groups[i].flatMap(m => m.players)));
  const teamDrop = teamG[2].rating - teamG[0].rating;
  const verdict = x => {
    const [e, , t] = x.g;
    if (e.games < 3 || t.games < 3) return ['few', 'Not enough games in both'];
    const d = (t.rating - e.rating) - teamDrop;
    return d >= STEP ? ['up', 'Steps up when it gets tough'] : d <= -STEP ? ['easy', 'Best in easier lobbies'] : ['same', 'Holds level with the team'];
  };
  const cell = s => (s.games ? `${rt(s.rating)}<small>${s.games} games</small>` : '<span class="mute">–</span>');
  const table = players.length ? `<div class="glass scroll board lobt"><table><thead><tr><th class="l">Player</th><th>Easier</th><th>Even</th><th>Tougher</th><th class="l hp">Verdict</th></tr></thead><tbody>
    ${players.map(x => { const [k, v] = verdict(x); return `<tr data-href="${ctx.link('player', x.p, { tab: null })}"><td class="l lp"><a href="${ctx.link('player', x.p, { tab: null })}"><b>${esc(M.nickname(x.p))}</b></a><span class="verdict vsm ${k}">${v}</span></td>${x.g.map(s => `<td>${cell(s)}</td>`).join('')}<td class="l hp lv"><span class="verdict ${k}">${v}</span></td></tr>`; }).join('')}
  </tbody></table></div>` : '<div class="glass empty">Nobody has enough games in this selection.</div>';

  return {
    title: 'Opponents', art: ctx.m || null,
    html: section(`${subnav(ctx, 'opponents')}<div class="head"><h1>Easy lobbies, tough lobbies</h1><p>${scope}. Every season's games, split into three equal groups by how high-ranked the lobby was.</p></div>
      <div class="lobcards">${cards}</div>`) +
      section(`<div class="head"><h2>Who steps up</h2><p>Each player's rating in easier, even and tougher lobbies. Players with ${min}+ games.</p></div>${table}
        <p class="note">Everyone plays a bit worse in tougher lobbies: as a team our rating goes from ${f(teamG[0].rating)} in easier lobbies to ${f(teamG[2].rating)} in tougher ones. The verdict compares each player's drop with the team's. "Steps up" means he drops at least ${STEP.toFixed(2)} less than the team, "Best in easier lobbies" at least ${STEP.toFixed(2)} more; anything closer holds level.</p>`),
  };
}
