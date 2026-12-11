// Insights: the sub-navigation shared by Records, Win rates, Eco-hunters and Graphs,
// plus the Eco-hunters and Graphs pages.
//   #/eco       follows season + map filters
//   #/graphs    follows season + map filters
import { esc, f, pct } from './ui.js';
import { agg, attributes } from './stats.js';

export const INSIGHTS = [['records', 'Records'], ['winrates', 'Win rates'], ['spread', 'Consistency'], ['opponents', 'Opponents']];
export const subnav = (ctx, cur) => `<nav class="subnav" aria-label="Insights">${INSIGHTS.map(([k, t]) => `<a href="${ctx.link(k, null)}"${k === cur ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`;
// the nerd corner: the technical pages, out of the main navigation
export const NERD = [['nerd', 'Nerd corner'], ['methodology', 'How it works'], ['eco', 'Eco-hunters'], ['graphs', 'Graphs']];
export const nerdnav = (ctx, cur) => `<nav class="subnav nerdnav" aria-label="Nerd corner">${NERD.map(([k, t]) => `<a href="${ctx.link(k, null)}"${k === cur ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`;

const section = inner => `<section class="band"><div class="wrap">${inner}</div></section>`;
const n = v => (typeof v === 'number' && isFinite(v) ? v : 0);
const minGames = ctx => (ctx.s === 'all' ? (ctx.m ? 10 : 30) : (ctx.m ? 3 : 10));
const scope = ctx => `${ctx.s === 'all' ? 'All seasons' : 'Season ' + ctx.s.slice(1)}${ctx.m ? ', ' + esc(ctx.m) : ''}`;
const byPlayer = rows => { const g = new Map(); for (const r of rows) { if (!g.has(r.player)) g.set(r.player, []); g.get(r.player).push(r); } return g; };

// ---- eco-hunters -----------------------------------------------------------------------
// Same two metrics as the old page:
//   Op% lowbuy = his opening duels vs a lowbuy / team's opening duels vs a lowbuy (same for full buys)
//   ratio      = Op% lowbuy / Op% full    (>105% leans to eco rounds, <95% to full buys)
//   K% lowbuy  = his kills vs a lowbuy / his kills; compared with the team's share (±2 points)
// "Lowbuy" = the opponents spent at most $16,500 ($3,300 a player). Opening duels count won or lost.
export function eco(ctx) {
  const { M } = ctx, sf = ctx.s === 'all' ? null : ctx.s;
  const rows = M.rowsFor({ season: sf, map: ctx.m });
  const min = minGames(ctx);
  const tot = { low: 0, kills: 0 };
  for (const r of rows) { tot.low += n(r.killsVsLow); tot.kills += n(r.kills); }
  const teamK = tot.kills ? tot.low / tot.kills * 100 : null;
  const list = [...byPlayer(rows)].map(([p, rs]) => {
    const s = k => rs.reduce((a, r) => a + n(r[k]), 0);
    const opLow = s('lowbuyRounds') ? s('openingsVsLow') / s('lowbuyRounds') * 100 : null;
    const opFull = s('fullbuyRounds') ? s('openingsVsFull') / s('fullbuyRounds') * 100 : null;
    return { p, games: rs.length, opLow, opFull, ratio: opLow != null && opFull ? opLow / opFull * 100 : null,
      kLow: s('kills') ? s('killsVsLow') / s('kills') * 100 : null };
  });
  const shown = list.filter(x => x.games >= min), rest = list.length - shown.length;
  const cls = (v, hi, lo) => (v == null ? '' : v > hi ? ' class="bad"' : v < lo ? ' class="good"' : '');
  const p0 = v => (v == null ? '–' : v.toFixed(0) + '%');
  const COLS = [['games', 'Games'], ['opLow', 'Op% lowbuy'], ['opFull', 'Op% full'], ['ratio', 'Lowbuy ÷ full'], ['kLow', 'K% lowbuy']];
  const body = sortKey => [...shown].sort((a, b) => (b[sortKey] ?? -1) - (a[sortKey] ?? -1)).map(x => `<tr data-href="${ctx.link('player', x.p)}">
    <td class="l"><b>${esc(M.nickname(x.p))}</b> <small class="mute">${esc(M.players.get(x.p)?.short || x.p)}</small></td><td>${x.games}</td>
    <td class="hs">${p0(x.opLow)}</td><td class="hs">${p0(x.opFull)}</td><td${cls(x.ratio, 105, 95)}>${p0(x.ratio)}</td><td${cls(x.kLow, teamK + 2, teamK - 2)}>${p0(x.kLow)}</td></tr>`).join('');
  return {
    title: 'Eco-hunters',
    html: section(`${nerdnav(ctx, 'eco')}<div class="head"><h1>Eco-hunters</h1><p>${scope(ctx)}. Who gets his frags off the hardest rounds, and who off the cheap ones.</p></div>
      <div class="ecogrid">
        <div class="glass prose">
          <p>A <b>lowbuy</b> round is one where the opponents spent at most $16,500 ($3,300 a player). Two numbers point to the eco-hunters:</p>
          <p><b>Opening duels.</b> Op% lowbuy is the share of the team's opening duels against a lowbuy that he took; Op% full is the same against a full buy. Duels count whether he won or lost them. Lowbuy ÷ full above 105% means he goes first more often when the opponents are poor (red); below 95% means he goes first more when they're fully bought (green).</p>
          <p><b>Kills.</b> K% lowbuy is the share of his kills made against a lowbuy. More than 2 points above the team's share is red, more than 2 below is green.</p>
        </div>
        <div class="glass bigstat"><small>Team's kills against a lowbuy</small><b>${teamK == null ? '–' : teamK.toFixed(0) + '%'}</b><span class="mute">${tot.low} of ${tot.kills} kills</span></div>
      </div>`) +
      section(`<div class="head"><h2>Players</h2><p>Players with ${min}+ games${rest ? ` (${rest} with fewer are left out)` : ''}. Click a column to sort.</p></div>
      ${shown.length ? `<div class="glass scroll board eco"><table><thead><tr><th class="l">Player</th>${COLS.map(([k, t]) => `<th${k === 'opLow' || k === 'opFull' ? ' class="hs"' : ''}><button class="sort" data-k="${k}"${k === 'kLow' ? ' aria-pressed="true"' : ''}>${t}</button></th>`).join('')}</tr></thead><tbody id="ecoBody">${body('kLow')}</tbody></table></div>` : '<div class="glass empty">Nobody has enough games in this selection.</div>'}`),
    after() {
      document.querySelectorAll('.eco .sort').forEach(b => b.addEventListener('click', () => {
        document.querySelectorAll('.eco .sort').forEach(x => x.removeAttribute('aria-pressed'));
        b.setAttribute('aria-pressed', 'true');
        document.getElementById('ecoBody').innerHTML = body(b.dataset.k);
      }));
    },
  };
}

// ---- graphs ----------------------------------------------------------------------------
// The four charts of the old Graphs page, on the new rating and attributes.
function nice(lo, hi, count = 5) {
  if (hi === lo) { hi += 1; lo -= 1; }
  const raw = (hi - lo) / count, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
  return { lo: Math.floor(lo / step) * step, hi: Math.ceil(hi / step) * step, step };
}

function scatter(id, pts, { xl, yl, fx, fy, refX, refY, quads }) {
  const svg = document.getElementById(id); if (!svg) return;
  const draw = () => {
    const W = svg.clientWidth, H = svg.clientHeight, L = 52, R = 18, T = 14, B = 44;
    if (!W || !pts.length) { svg.innerHTML = pts.length ? '' : `<text x="20" y="30">No players with enough games.</text>`; return; }
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const X = nice(Math.min(...xs, refX ?? Infinity), Math.max(...xs, refX ?? -Infinity)), Y = nice(Math.min(...ys, refY ?? Infinity), Math.max(...ys, refY ?? -Infinity));
    const x = v => L + (v - X.lo) / (X.hi - X.lo) * (W - L - R), y = v => T + (1 - (v - Y.lo) / (Y.hi - Y.lo)) * (H - T - B);
    let o = '';
    for (let v = Y.lo; v <= Y.hi + 1e-9; v += Y.step) o += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(255,255,255,.08)"/><text x="${L - 8}" y="${y(v) + 5}" text-anchor="end">${fy(v)}</text>`;
    for (let v = X.lo; v <= X.hi + 1e-9; v += X.step) o += `<line y1="${T}" y2="${H - B}" x1="${x(v)}" x2="${x(v)}" stroke="rgba(255,255,255,.08)"/><text x="${x(v)}" y="${H - B + 20}" text-anchor="middle">${fx(v)}</text>`;
    // quadrant names sit in the four corners, behind the dots: [top-left, top-right, bottom-left, bottom-right]
    if (quads && refX != null && refY != null) {
      const fs = W < 520 ? 11 : 13, pad = 8;
      const corner = (txt, right, bottom) => `<text class="qd" x="${right ? W - R - pad : L + pad}" y="${bottom ? H - B - pad : T + pad + fs}" text-anchor="${right ? 'end' : 'start'}" style="font-size:${fs}px">${esc(txt)}</text>`;
      o += corner(quads[0], false, false) + corner(quads[1], true, false) + corner(quads[2], false, true) + corner(quads[3], true, true);
    }
    if (refY != null) o += `<line x1="${L}" x2="${W - R}" y1="${y(refY)}" y2="${y(refY)}" stroke="rgba(255,255,255,.4)" stroke-dasharray="4 4"/>`;
    if (refX != null) o += `<line y1="${T}" y2="${H - B}" x1="${x(refX)}" x2="${x(refX)}" stroke="rgba(255,255,255,.4)" stroke-dasharray="4 4"/>`;
    o += `<text class="ax" x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle">${esc(xl)}</text><text class="ax" transform="translate(14 ${(T + H - B) / 2}) rotate(-90)" text-anchor="middle">${esc(yl)}</text>`;
    // labels: right of the dot, nudged down when they would sit on an earlier label
    const placed = [];
    let dots = '', labels = '';
    for (const p of [...pts].sort((a, b) => y(a.y) - y(b.y))) {
      const px = x(p.x), py = y(p.y), w = p.label.length * 7.5 + 4, left = px + w + 10 > W - R;
      if (p.quiet) { dots += `<g class="pt"><circle cx="${px}" cy="${py}" r="4" fill="rgba(242,245,248,.55)"/><title>${esc(p.name)}: ${esc(xl)} ${fx(p.x, true)}, ${esc(yl)} ${fy(p.y, true)}</title><circle cx="${px}" cy="${py}" r="10" fill="transparent"/></g>`; continue; }
      let ly = py + 5;
      for (let k = 0; k < 6 && placed.some(q => Math.abs(q.y - ly) < 14 && Math.abs(q.x - (left ? px - 9 - w : px + 9)) < Math.max(q.w, w)); k++) ly += 13;
      placed.push({ x: left ? px - 9 - w : px + 9, y: ly, w });
      dots += `<g class="pt"><circle cx="${px}" cy="${py}" r="5.5" fill="#f2f5f8" stroke="rgba(10,14,19,.9)" stroke-width="2"/><title>${esc(p.name)}: ${esc(xl)} ${fx(p.x, true)}, ${esc(yl)} ${fy(p.y, true)}</title><circle cx="${px}" cy="${py}" r="12" fill="transparent"/></g>`;
      labels += `<text class="lb" x="${left ? px - 9 : px + 9}" y="${ly}" text-anchor="${left ? 'end' : 'start'}">${esc(p.label)}</text>`;
    }
    svg.innerHTML = o + dots + `<g pointer-events="none">${labels}</g>`;
  };
  new ResizeObserver(draw).observe(svg);
}

const avg = (pts, k) => (pts.length ? pts.reduce((s, q) => s + q[k], 0) / pts.length : null);

export function graphs(ctx) {
  const { M } = ctx, sf = ctx.s === 'all' ? null : ctx.s;
  const rows = M.rowsFor({ season: sf, map: ctx.m });
  const min = minGames(ctx);
  const groups = byPlayer(rows);
  const aggs = new Map([...groups].map(([k, v]) => [k, agg(v)]));
  const attr = attributes(aggs, k => aggs.get(k).rating);
  const name = p => M.nickname(p), label = p => M.players.get(p)?.short || p;
  const pt = (p, xv, yv) => ({ x: xv, y: yv, label: label(p), name: name(p) });
  const regular = [...groups.keys()].filter(p => groups.get(p).length >= min);

  const sets = {
    g1: [...groups.keys()].filter(p => aggs.get(p).rating != null).map(p => ({ ...pt(p, groups.get(p).length, aggs.get(p).rating), quiet: groups.get(p).length < min / 2 })),
    g2: regular.map(p => pt(p, attr.get(p)?.Firepower, attr.get(p)?.Entrying)).filter(q => q.x != null && q.y != null),
    g3: regular.map(p => pt(p, attr.get(p)?.Opening, attr.get(p)?.Clutching)).filter(q => q.x != null && q.y != null),
    g4: regular.map(p => { const a = aggs.get(p), g = groups.get(p).length; return pt(p, a.trades / g, a.deathsTraded / g); }),
  };
  const chart = (id, title, note) => `<div class="glass sec gr"><div class="sech"><h3>${title}</h3></div><p class="note" style="margin:0 0 6px">${note}</p><div class="fig gfig"><svg id="${id}" role="img" aria-label="${esc(title)}"></svg></div></div>`;
  const int = v => String(Math.round(v)), d2 = v => v.toFixed(2), d1 = v => v.toFixed(1);
  return {
    title: 'Graphs',
    html: section(`${nerdnav(ctx, 'graphs')}<div class="head"><h1>Graphs</h1><p>${scope(ctx)}. Hover a dot for the exact numbers.</p></div>`) +
      section(`<div class="grs">
        ${chart('g1', 'Rating against games played', `Everyone who played; players with under ${Math.ceil(min / 2)} games are unnamed dots (hover them). Dashed lines: a 1.00 rating and ${min} games. Ratings over a few games swing a lot, so the left half is the least reliable.`)}
        ${chart('g2', 'Firepower against entrying', `Attributes (0–100, 50 is average for the season). Players with ${min}+ games.`)}
        ${chart('g3', 'Opening against clutching', `Players with ${min}+ games. Dashed lines mark 50.`)}
        ${chart('g4', 'Trade kills against deaths traded, per game', `How often he avenges a teammate, against how often a teammate avenges him. Players with ${min}+ games; dashed lines are their averages.`)}
      </div>`),
    after() {
      scatter('g1', sets.g1, { xl: 'Games', yl: 'Rating', fx: int, fy: d2, refX: min, refY: 1,
        quads: ['Good start, few games', 'Proven above average', 'Rough start, few games', 'Proven below average'] });
      scatter('g2', sets.g2, { xl: 'Firepower', yl: 'Entrying', fx: int, fy: int, refX: 50, refY: 50,
        quads: ['Space maker, low firepower', 'Entry who also frags', 'Low impact', 'Fragger behind the entry'] });
      scatter('g3', sets.g3, { xl: 'Opening', yl: 'Clutching', fx: int, fy: int, refX: 50, refY: 50,
        quads: ['Bad opener, great clutcher', 'Great opener, great clutcher', 'Bad opener, bad clutcher', 'Great opener, bad clutcher'] });
      scatter('g4', sets.g4, { xl: 'Trade kills per game', yl: 'Deaths traded per game', fx: d1, fy: d1, refX: avg(sets.g4, 'x'), refY: avg(sets.g4, 'y'),
        quads: ['Bait: gets avenged, rarely avenges', 'In the thick of it', 'Lone wolf', 'Avenger: trades, rarely needs it'] });
    },
  };
}
