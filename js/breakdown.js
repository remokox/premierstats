// Player → Rating tab: what his rating is made of.   #/player/<id>/rating
// The rating is linear in its six parts, so a season's rating splits exactly:
//   rating − 1.00 = Σ weight × (part − 1) ÷ R  +  (1 ÷ R − 1)
// where each part is his round-weighted average for the selection (1.00 = average),
// the weights are 0.75 × (.30 .22 .18 .18 .12) and 0.25 for swing, and R is the
// all-seasons average of the raw rating (it puts the average round at exactly 1.00).
import { esc, f, pct, rtx as rt } from './ui.js';
import { BASELINE } from './data.js';

const n = v => (typeof v === 'number' && isFinite(v) ? v : 0);
export const PARTS = [
  ['killRating', 'Kills', 0.75 * 0.30, 'Kills per round'],
  ['survivalRating', 'Survival', 0.75 * 0.22, 'Rounds survived (saves count half, traded deaths count half as survived)'],
  ['damageRating', 'Damage', 0.75 * 0.18, 'ADR'],
  ['kastRating', 'KAST', 0.75 * 0.18, 'Rounds with a kill, assist, survival or trade'],
  ['multikillRating', 'Multikills', 0.75 * 0.12, 'Rounds with 2+ kills'],
  ['swingRating', 'Round swing', 0.25, 'Change in round-win chance he caused, per round'],
];

// round-weighted averages of the parts over a set of player-games
export function partsOf(rows) {
  const v = rows.filter(r => r.rating != null && n(r.rounds) > 0);
  const W = v.reduce((s, r) => s + r.rounds, 0);
  const out = { rounds: W, games: v.length, provisional: v.some(r => r.swingEstimated) };
  for (const [k] of PARTS) out[k] = W ? v.reduce((s, r) => s + n(r[k]) * r.rounds, 0) / W : null;
  out.rating = W ? v.reduce((s, r) => s + r.rating * r.rounds, 0) / W : null;
  const R = BASELINE.ratingRaw || 1;
  out.contrib = PARTS.map(([k, , w]) => (out[k] == null ? 0 : w * (out[k] - 1) / R));
  out.scale = 1 / R - 1;
  return out;
}

export function ratingTab(ctx, id, rows) {
  const { M } = ctx;
  const P = partsOf(rows);
  const max = Math.max(0.05, ...P.contrib.map(Math.abs));
  const x = v => (Math.abs(v) / max * 50).toFixed(2) + '%';
  const sgn = v => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}`;

  // the sentence: biggest gains and costs
  const named = PARTS.map(([, l], i) => [l, P.contrib[i]]);
  const ups = named.filter(c => c[1] >= 0.01).sort((a, b) => b[1] - a[1]), downs = named.filter(c => c[1] <= -0.01).sort((a, b) => a[1] - b[1]);
  const list = xs => xs.map(([l, v]) => `${l.toLowerCase()} (${sgn(v)})`).join(xs.length > 2 ? ', ' : ' and ').replace(/, ([^,]*)$/, ' and $1');
  const sentence = `${esc(M.nickname(id))}'s ${f(P.rating)} is 1.00 ${ups.length ? `plus ${list(ups.slice(0, 3))}` : ''}${ups.length && downs.length ? ', ' : ''}${downs.length ? `minus ${list(downs.slice(0, 3)).replace(/−/g, '')}` : ''}${!ups.length && !downs.length ? 'with every part close to average' : ''}.`;

  const chart = `<div class="glass sec bdown">
    <div class="brow bhead"><span></span><div class="bhl"><span>Costs him</span><span>Gives him</span></div><span></span><span></span><span class="bw"></span></div>
    ${PARTS.map(([k, l, w], i) => { const c = P.contrib[i];
      return `<div class="brow"><span class="bl">${l}</span><div class="bt"><i class="mid"></i><i class="${c >= 0 ? 'pos' : 'neg'}" style="${c >= 0 ? `left:50%;width:${x(c)}` : `right:50%;width:${x(c)}`}"></i></div>
        <b class="${c >= 0.005 ? 'good' : c <= -0.005 ? 'bad' : ''}">${sgn(c)}</b><span class="bp">${rt(P[k], k === 'swingRating' && P.provisional)}</span><span class="bw mute">× ${w.toFixed(3)}</span></div>`; }).join('')}
    <div class="brow sum"><span class="bl">Rating</span><div></div><b></b><span class="bp">${rt(P.rating, P.provisional)}</span><span></span></div>
    <p class="note" style="margin:10px 0 0">Each bar is what that part adds to or takes from 1.00: its weight × (his part − 1.00). The middle column is the part itself, where 1.00 is the all-seasons average. ${Math.abs(P.scale) >= 0.005 ? `The parts add up to ${sgn(P.contrib.reduce((a, b) => a + b, 0))}; the last ${sgn(P.scale)} comes from setting the average round to exactly 1.00.` : 'The bars add up to his rating minus 1.00.'}</p></div>`;

  // his raw numbers against the all-seasons averages
  const sum = M.summary(rows);
  const W = rows.reduce((s, r) => s + n(r.rounds), 0) || 1;
  const eff = rows.reduce((s, r) => s + n(r.effSurv) * n(r.rounds), 0) / W, mk = rows.reduce((s, r) => s + n(r.mkpr) * n(r.rounds), 0) / W;
  const swing = rows.reduce((s, r) => s + n(r.swingPR) * n(r.rounds), 0) / W;
  const raw = `<div class="glass scroll board"><table><thead><tr><th class="l">Stat</th><th>His</th><th class="hp">Average</th><th>Part</th></tr></thead><tbody>
    <tr><td class="l">Kills per round</td><td>${f(sum.kpr)}</td><td class="mute hp">${f(BASELINE.kpr)}</td><td>${f(P.killRating)}</td></tr>
    <tr><td class="l">Survival</td><td>${pct(eff, 1)}</td><td class="mute hp">${pct(BASELINE.effSurv, 1)}</td><td>${f(P.survivalRating)}</td></tr>
    <tr><td class="l">ADR</td><td>${f(sum.adr, 1)}</td><td class="mute hp">${f(BASELINE.adr, 1)}</td><td>${f(P.damageRating)}</td></tr>
    <tr><td class="l">KAST</td><td>${pct(sum.kast, 1)}</td><td class="mute hp">${pct(BASELINE.kast, 1)}</td><td>${f(P.kastRating)}</td></tr>
    <tr><td class="l">Multikill rounds</td><td>${f(mk, 3)}</td><td class="mute hp">${f(BASELINE.mkpr, 3)}</td><td>${f(P.multikillRating)}</td></tr>
    <tr><td class="l">Round swing</td><td><span class="${P.provisional ? 'est' : ''}">${swing >= 0 ? '+' : '−'}${Math.abs(swing).toFixed(2)}%</span></td><td class="mute hp">0%</td><td>${f(P.swingRating)}</td></tr>
  </tbody></table></div><p class="note">Part = his number ÷ the average (round swing: 1 + 3 × swing). Kills, multikill rounds and swing are per round; survival counts saves as half a death and traded deaths as half survived. Over these ${P.games} games and ${P.rounds.toLocaleString('en-GB')} rounds; averages are over every round of all five seasons.</p>`;

  // season by season (ignores the season filter, follows the map filter)
  const seasons = M.seasons.map(s => s.id).map(s => [s, partsOf(M.rowsFor({ player: id, season: s, map: ctx.m }))]).filter(([, p]) => p.games);
  const bySeason = `<div class="glass scroll board cgrid"><table><thead><tr><th class="l">Season</th>${PARTS.map(([, l]) => `<th>${l === 'Round swing' ? 'Swing' : l}</th>`).join('')}<th>Rating</th></tr></thead><tbody>
    ${seasons.map(([s, p]) => `<tr><td class="l">${s} <small class="mute">${p.games} games</small></td>${PARTS.map(([k]) => `<td>${rt(p[k], k === 'swingRating' && p.provisional)}</td>`).join('')}<td>${rt(p.rating, p.provisional)}</td></tr>`).join('')}
  </tbody></table></div><p class="note">Every season${ctx.m ? ` on ${esc(ctx.m)}` : ''}, whatever season is picked above. Read down a column to see which part changed.</p>`;

  return { html: `<div class="glass prose lead" style="margin-bottom:16px"><p>${sentence}</p></div>
    <div class="ccols"><div><div class="head"><h2>What makes the rating</h2></div>${chart}</div><div><div class="head"><h2>His numbers</h2></div>${raw}</div></div>
    <div class="head" style="margin-top:22px"><h2>Parts by season</h2></div>${bySeason}` };
}
