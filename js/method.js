// Methodology: how the rating, round swing and attributes are worked out, and why
// the ratings are lower than on the old sheets.   #/methodology
// The live numbers (averages, season averages, the round swing model) come from
// the model, so the page stays true as games are added.
import { esc, f, pct } from './ui.js';
import { nerdnav } from './insights.js';
import { BASELINE, summary } from './data.js';

const section = inner => `<section class="band"><div class="wrap">${inner}</div></section>`;

// the old sheets' season ratings next to the new ones (S4, all maps), recorded
// once when the rating was rebuilt in December 2026
const OLD_VS_NEW = [['Remo', 260, 1.43, 1.29], ['Nefik', 242, 1.25, 1.13], ['Ołmi', 66, 1.36, 1.23], ['Badum', 165, 1.08, 0.99],
  ['Vulpes', 190, 0.85, 0.79], ['Krakers', 187, 0.77, 0.72], ['Piorun', 1, 0.66, 0.62]];
const OLD_AVG_ROUND = [['S2', 1.068], ['S3', 1.087], ['S4', 1.104]];

const PARTS = [
  ['Kills', 0.30, 'Kills per round.'],
  ['Survival', 0.22, 'Rounds he survived, per round. A save in a lost round counts half, and a death the team traded back counts half as survived.'],
  ['Damage', 0.18, 'ADR.'],
  ['KAST', 0.18, 'Share of rounds with a kill, assist, survival or trade.'],
  ['Multikills', 0.12, 'Rounds with 2+ kills, per round.'],
];

export function methodology(ctx) {
  const { M } = ctx;
  const B = BASELINE;
  const seasons = M.seasons.map(s => { const a = summary(M.rowsFor({ season: s.id })); return [s.id, a.games / 5, a.rounds / 5, a.rating, a.provisional]; });
  const est = M.rows.filter(r => r.swingEstimated);
  const estSeasons = [...new Set(est.map(r => r.season))];

  const bar = `<div class="wbar" role="img" aria-label="Rating weights: 75% from five per-round stats, 25% from round swing">
    ${PARTS.map(([n, w]) => `<span style="flex:${w * 0.75}"><b>${n}</b><small>${Math.round(w * 75 * 10) / 10}%</small></span>`).join('')}
    <span class="sw" style="flex:0.25"><b>Round swing</b><small>25%</small></span></div>`;

  return {
    title: 'How it works', art: M.matches[M.matches.length - 1]?.map,
    after() {
      document.querySelectorAll('.toc [data-to]').forEach(b => b.addEventListener('click', () => document.getElementById(b.dataset.to)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })));
    },
    html: section(`${nerdnav(ctx, 'methodology')}<div class="head"><h1>How it works</h1><p>How every number on this site is worked out, and why the ratings are lower than on the old sheets.</p></div>
      <div class="mgrid">
        <nav class="glass toc" aria-label="On this page"><button type="button" data-to="m-rating">The rating</button><button type="button" data-to="m-swing">Round swing</button><button type="button" data-to="m-drop">Why ratings went down</button><button type="button" data-to="m-seasons">Seasons side by side</button><button type="button" data-to="m-attr">Attributes</button><button type="button" data-to="m-other">Other numbers</button></nav>
        <div class="glass prose lead"><p><b>1.00 is the average round</b> played by anyone in the group, over all five seasons. A 1.20 player does 20% more per round than that; a 0.80 player 20% less. Ratings are always weighted by rounds, so a 30-round overtime counts more than a 13:2.</p></div>
      </div>`) +

      section(`<div class="head" id="m-rating"><h2>The rating</h2><p>Rating 3.0, worked out for every player in every game, then averaged over rounds.</p></div>
        ${bar}
        <div class="secs two-m">
          <div class="glass prose"><p><b>Step 1, five per-round stats.</b> Each one is divided by its all-seasons average, so 1.00 is average for every part:</p>
            <table class="kv">${PARTS.map(([n, w, d]) => `<tr><td class="l"><b>${n}</b> (weight ${w.toFixed(2)})<br><span class="mute">${d}</span></td><td>${n === 'Kills' ? f(B.kpr, 3) : n === 'Survival' ? f(B.effSurv, 3) : n === 'Damage' ? f(B.adr, 1) : n === 'KAST' ? pct(B.kast) : f(B.mkpr, 3)}</td></tr>`).join('')}</table>
            <p class="note">The right column is the all-seasons average each stat is divided by, over ${Math.round(B.rounds / 5).toLocaleString('en-GB')} rounds.</p></div>
          <div class="glass prose"><p><b>Step 2, mix in round swing.</b> The five parts are added with their weights. That makes up 75% of the rating; round swing makes up the other 25%, as <code>1 + 3 × round swing per round</code>. So +5% round swing counts as 1.15.</p>
            <p><b>Step 3, set the average to 1.00.</b> The result is divided by its own average over every round of every season. That last step is what puts all five seasons on one scale.</p>
            <p><b>A season or a career</b> is the round-weighted average of the games in it. The same applies to a map, a month or any filter on the site.</p></div>
        </div>`) +

      section(`<div class="head" id="m-swing"><h2>Round swing</h2></div>
        <div class="secs two-m">
          <div class="glass prose"><p>Round swing is the change in the team's chance of winning the round, credited to whoever caused it. The chance comes from a table per map: how often T wins from each number of players alive (say 4 T against 3 CT), with and without the bomb down, counted from that season's games.</p>
            <p>Every kill moves that chance. A kill's change goes to the killer, split with the assister (77% / 23%), or with the teammate whose death he avenged within 5 seconds (76.5% / 23.5%), or among all three (59% / 17.5% / 23.5%). A death charges the drop to whoever died. When the round ends, the gap between the last chance and the result (100% for a win, 0% for a loss) is shared by his teammates still alive, or goes to the last one to die. The plant itself is credited to nobody.</p>
            <p>The total is divided by the rounds played, so +5% means he added 5 points of round-win chance per round on average. It's filled in at the end of each season.</p></div>
          <div class="glass prose"><p><b>Before it is filled in</b>${estSeasons.length ? ` (now: ${estSeasons.map(esc).join(', ')})` : ''}, the site estimates it from the game's other stats. It uses a straight-line fit learned from every game that has the real value: kills, deaths, ADR, KAST, multikills, opening duels, assists, trades, clutches, 1v1s lost and rounds won, all per round. On whole seasons the estimate is off by about 0.002 of rating.</p>
            <p>Anything that uses an estimate is marked with a dotted underline or ≈, and it's replaced by the real value when the season ends. ${est.length ? `${est.length} player-games use the estimate right now.` : 'No game uses an estimate right now.'}</p></div>
        </div>`) +

      section(`<div class="head" id="m-drop"><h2>Why ratings went down</h2><p>Every regular is about 7–11% lower than on the old season sheets. Nobody got worse: the scale moved.</p></div>
        <div class="secs two-m">
          <div class="glass prose"><p>The old sheets set each season so that the <b>average player</b> was 1.00, with every player counting once. A player with 1 game weighed as much as one with 260. The occasional players usually rate low, so they pulled that average down and lifted everyone else. Measured in rounds, the average round on the old sheets was well above 1.00:</p>
            <table class="kv">${OLD_AVG_ROUND.map(([s, v]) => `<tr><td class="l">${s}, average round on the old scale</td><td>${f(v)}</td></tr>`).join('')}</table>
            <p>The new rating sets the <b>average round</b> to 1.00, over all seasons at once. That takes out those 7–10%. Because the change is the same for everyone in a season, the order of the players doesn't change.</p></div>
          <div class="glass prose"><p><b>Season 4 on both scales</b></p>
            <table class="kv"><tr><td class="l mute">Player, games</td><td class="mute">Old → new</td></tr>${OLD_VS_NEW.map(([p, g, o, n]) => `<tr><td class="l">${esc(p)} <span class="mute">${g}</span></td><td>${f(o)} → ${f(n)}</td></tr>`).join('')}</table>
            <p class="note">Two smaller changes come with it: every season is measured against the same all-seasons averages, and S1 is included. Write-ups in Awards were updated to the new numbers.</p></div>
        </div>`) +

      section(`<div class="head" id="m-seasons"><h2>Seasons side by side</h2><p>With one scale, a season's average round can now drift from 1.00. These are small, so a 1.10 in S1 and a 1.10 in S4 mean the same.</p></div>
        <div class="glass scroll board"><table><thead><tr><th class="l">Season</th><th>Games</th><th class="hs">Rounds</th><th>Average round</th></tr></thead><tbody>
        ${seasons.map(([s, g, r, rt, prov]) => `<tr><td class="l">Season ${s.slice(1)}</td><td>${Math.round(g)}</td><td class="hs">${Math.round(r).toLocaleString('en-GB')}</td><td>${prov ? '<span class="est">' : ''}${f(rt)}${prov ? '</span>' : ''}</td></tr>`).join('')}
        </tbody></table></div>
        <p class="note">Opponent strength isn't in the rating. S1 opponents were lower ranked for everyone (the game had just come out), so an S1 rating was earned against weaker sides than the same rating in a later season.</p>`) +

      section(`<div class="head" id="m-attr"><h2>Attributes</h2><p>Firepower, Entrying, Trading, Opening, Clutching, Sniping and Utility, each 0–100.</p></div>
        <div class="glass prose"><p>Each attribute is built from 4–6 stats, the same ones as the season sheets. Every stat is compared with everyone who played that season: how many standard deviations above or below the average he is. The attribute is <code>50 + 30 × the average of those</code>, kept between 0 and 100. So 50 is average, 80 is one standard deviation above it, and 20 one below.</p>
          <p>Players with few games are pulled toward the average first: rates are worked out as if every player had 20 extra rounds (or kills) at the group's average. That stops a 3-game player from scoring 100 off one good night. Opening counts fewer opening deaths as better. Clutching gives clutch points half the weight and its other four stats an eighth each.</p></div>`) +

      section(`<div class="head" id="m-other"><h2>Other numbers</h2></div>
        <div class="glass prose"><table class="kv">
          <tr><td class="l"><b>Win rate</b></td><td class="txt">Wins ÷ (wins + losses). Ties count as games but not in the rate.</td></tr>
          <tr><td class="l"><b>Games rated 1.00+</b></td><td class="txt">Share of games with a rating above 0.99.</td></tr>
          <tr><td class="l"><b>Clutch points</b></td><td class="txt">1v1 = 1, 1v2 = 2, 1v3 = 4, 1v4 = 8, 1v5 = 16.</td></tr>
          <tr><td class="l"><b>Lowbuy</b></td><td class="txt">Opponents spent at most $16,500 on the round ($3,300 a player). Pistol rounds are left out.</td></tr>
          <tr><td class="l"><b>Best pistol round</b></td><td class="txt">Most kills in the pistol round, then more unassisted kills, then more assists, then survived. Ties share it.</td></tr>
          <tr><td class="l"><b>Sources</b></td><td class="txt">The stats come from the csstats match pages, read by the parser into one spreadsheet of all seasons and published here. Typed in by hand: round swing, best pistol rounds for S2–S4 and S5 up to game #940, hand-entered end ranks and peaks, and the award write-ups.</td></tr>
        </table></div>`),
  };
}
