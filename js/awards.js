// Awards: one page per season (#/awards?s=S4) and one per player (#/awards/<player>?s=S4).
// Hand-made content (titles, write-ups, chosen stats, best-pistol counts, hand-entered
// ranks) comes from data/awards.json; everything else is worked out from the games.
//
// Rules carried over from the old Awards tab:
//   boosters: counts of games that hit a threshold (or a per-match best/worst);
//             totals ranked among everyone, per game ranked among players with boostersMin+ games
//   radar:    each axis scaled between the 5th and 95th percentile of players with
//             more than radarMin games, clamped; a small floor keeps 0 off the centre
//   notable stats: the hand-picked list; the rank is worked out live among everyone who
//             played that season (on that map, if the stat is for one map)
import { esc, f, pct, pic, plate, rt, plural, rarityColor, rarityName } from './ui.js';
import { agg, attributes, WEAPON_GROUPS } from './stats.js';

export const AW = { data: null };   // filled by app.js from data/awards.json
const section = inner => `<section class="band"><div class="wrap">${inner}</div></section>`;
const n = v => (typeof v === 'number' && isFinite(v) ? v : 0);
const div = (a, b) => (b ? a / b : null);

// ---- metrics -------------------------------------------------------------------------
// get(a, ctx) with a = agg(rows) and ctx = { rows, attr }; fmt; lower = lower is better
const F = { dec2: v => f(v), dec1: v => f(v, 1), int: v => (v == null ? '–' : String(Math.round(v))), pct1: v => pct(v), pct0: v => pct(v, 0) };
export const METRICS = {
  rating30: { label: 'Rating 3.0', get: a => a.rating, fmt: 'dec2' },
  openingSuccess: { label: 'Opening success', get: a => a.openSuccess, fmt: 'pct1' },
  clutchPtsRound: { label: 'Clutch points per round', get: a => a.clutchPPR, fmt: 'dec2' },
  survivalRate: { label: 'Survival rate', get: a => div((a.J - a.L) - a.saves * 0.5 + a.deathsTraded * 0.5, a.J), fmt: 'dec2' },
  multikillRate: { label: 'Multikill rate', get: a => a.multiPct, fmt: 'pct1' },
  enemiesFlashedG: { label: 'Enemies flashed per game', get: a => div(a.ef, a.games), fmt: 'dec2' },
  adr: { label: 'ADR', get: a => a.adr, fmt: 'dec1' },
  mapsPlusRating: { label: 'Games rated 1.00+', get: (a, c) => div(c.rows.filter(r => n(r.rating) > 0.99).length, c.rows.length), fmt: 'pct1' },
  hs: { label: 'Headshot %', get: a => a.hs, fmt: 'pct1' },
  anubisTradeRatio: { label: 'Trades ÷ times traded', get: a => div(a.trades, a.deathsTraded), fmt: 'dec2' },
  tradeRatio: { label: 'Trades ÷ times traded', get: a => div(a.trades, a.deathsTraded), fmt: 'dec2' },
  sniperKillsRound: { label: 'Sniper kills per round', get: a => a.sniperKPR, fmt: 'dec2' },
  utilKills100: { label: 'Utility kills per 100 rounds', get: a => a.utilKillsPer100, fmt: 'dec2' },
  openingKillsRound: { label: 'Opening kills per round', get: a => a.okpr, fmt: 'dec2' },
  supportRounds: { label: 'Support rounds', get: a => a.supportPct, fmt: 'pct1' },
  entryingScore: { label: 'Entrying', get: (a, c) => c.attr?.Entrying, fmt: 'int' },
  tradedDeaths: { label: 'Traded deaths', get: a => a.tdPct, fmt: 'pct1' },
  assistedKills: { label: 'Assisted kills', get: a => a.assistedPct, fmt: 'pct1' },
  damagePerKill: { label: 'Damage per kill', get: a => a.dmgPerKill, fmt: 'int' },
  winAfterOpening: { label: 'Win % after his opening kill', get: a => a.winAfterOpening, fmt: 'pct1' },
  winRate: { label: 'Win rate', get: a => a.winRate, fmt: 'pct1' },
  utilDamageGame: { label: 'Utility damage per game', get: a => div(a.ud, a.games), fmt: 'int' },
  assistsRound: { label: 'Assists per round', get: a => a.apr, fmt: 'dec2' },
  openingAttempts: { label: 'Opening attempts', get: a => a.openAttempts, fmt: 'pct1' },
  tradingScore: { label: 'Trading', get: (a, c) => c.attr?.Trading, fmt: 'int' },
  oneVoneWin: { label: '1v1 win %', get: a => a.oneOnOneWin, fmt: 'pct1' },
  openingDeathsRound: { label: 'Opening deaths per round', get: a => a.odpr, fmt: 'dec2', lower: true },
  savesPerLoss: { label: 'Saves per lost round', get: a => a.savesPerLoss, fmt: 'pct1' },
  kast: { label: 'KAST', get: a => a.kast, fmt: 'pct1' },
  firstKillWonRounds: { label: 'Opening kill in won rounds', get: a => a.fkWonPct, fmt: 'pct1' },
  timeAliveRound: { label: 'Seconds alive per round', get: a => a.timeAlivePR, fmt: 'int' },
  sniperKillsPct: { label: 'Sniper kills %', get: a => a.sniperPct, fmt: 'pct1' },
  openingScore: { label: 'Opening', get: (a, c) => c.attr?.Opening, fmt: 'int' },
  utilityScore: { label: 'Utility', get: (a, c) => c.attr?.Utility, fmt: 'int' },
  dpr: { label: 'Deaths per round', get: a => a.dpr, fmt: 'dec2', lower: true },
  kd: { label: 'K/D', get: a => a.kd, fmt: 'dec2' },
  clutchesWon: { label: 'Clutches won', get: a => a.clutchesWon, fmt: 'int' },
  tradeKillsPct: { label: 'Trade kills %', get: a => a.tradesPct, fmt: 'pct1' },
  openingDeathsTraded: { label: 'Opening deaths traded', get: a => a.fdTradedPct, fmt: 'pct1' },
  lastAlive: { label: 'Last alive', get: a => a.lastAlivePct, fmt: 'pct1' },
  // the short list for players without hand-picked stats
  fkfd: { label: 'Opening kills ÷ deaths', get: a => div(a.fk, a.fd), fmt: 'dec2' },
};
const BASIC = ['kd', 'adr', 'hs', 'kast', 'fkfd', 'utilDamageGame', 'enemiesFlashedG', 'rating30'].map(metric => ({ metric, label: METRICS[metric].label, map: null }));

const RADAR = [
  ['Rating', a => a.rating, 'dec2'], ['K/D', a => a.kd, 'dec2'], ['ADR', a => a.adr, 'dec1'], ['KPRW', a => a.kprw, 'dec2'],
  ['1k+ rounds', a => a.oneplusPct, 'pct1'], ['2k+ rounds', a => a.multiPct, 'pct1'], ['KAST', a => a.kast, 'pct1'],
  ['Opening success', a => a.openSuccess, 'pct1'], ['1v1 win', a => a.oneOnOneWin, 'pct1'], ['UD per round', a => a.udPR, 'dec2'],
  ['Blind time / round', a => a.blindPR, 'dec2'],
];

// ---- boosters ------------------------------------------------------------------------
const SMG = WEAPON_GROUPS.SMG, RAMBO = ['XM1014', 'knife', 'MAG-7', 'Nova', 'Sawed-Off', 'Zeus x27'];
const w = (r, k) => n(r.weapons?.[k]);
const perRow = {
  'Carry': r => n(r.kills) >= 20,
  'Quad': r => n(r.k4) >= 1 || n(r.k5) >= 1,
  'Clutch': r => n(r.c1v2) + n(r.c1v3) + n(r.c1v4) + n(r.c1v5) >= 1,
  'Mister consistent': r => n(r.kast) > 85,
  'Avenger': r => n(r.tradeKills) >= 4,
  'Farmer': r => SMG.reduce((s, k) => s + w(r, k), 0) >= 3,
  'Cannon fodder': r => n(r.rounds) > 0 && n(r.rounds) - n(r.deaths) <= 5,
  'Bait': r => n(r.deathsTraded) >= 4,
  'Assist': r => n(r.assists) >= 4,
  'Flash': r => n(r.flashAssists) >= 2,
  'Saver': r => n(r.saves) >= 1,
  'Rambo': r => RAMBO.some(k => w(r, k) >= 1),
  'Kobe': r => w(r, 'HE grenade') >= 1,
};
// per match: everyone tied at the best (or worst) gets it
const perMatch = {
  'Top of scoreboard': ps => { const k = r => [n(r.kills), n(r.assists), -n(r.deaths)]; return pick(ps, k, 1); },
  'Bottom of scoreboard': ps => { const k = r => [n(r.kills), n(r.assists), -n(r.deaths)]; return pick(ps, k, -1); },
  'Aim bot': ps => pick(ps, r => [n(r.hsPct)], 1),
};
function pick(ps, key, dir) {
  const cmp = (a, b) => { const x = key(a), y = key(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return (x[i] - y[i]) * dir; return 0; };
  const best = ps.reduce((b, r) => (cmp(r, b) > 0 ? r : b), ps[0]);
  return ps.filter(r => cmp(r, best) === 0).map(r => r.player);
}
// one player's booster counts over any set of his games (any season/map): used for the
// stickers on the player page. Best pistol round needs per-game parser data, so it is
// only counted where that exists. Negative boosters (bottom of scoreboard, cannon fodder)
// are left out: the profile only shows good things.
const NOT_STICKERS = new Set(['Bottom of scoreboard', 'Cannon fodder', 'Bait']);
export function boosterCounts(M, player, rows) {
  if (!AW.data) return [];
  return AW.data.boosters.filter(b => !NOT_STICKERS.has(b.name)).map(b => {
    let c = 0;
    if (perRow[b.name]) c = rows.filter(perRow[b.name]).length;
    else if (perMatch[b.name]) c = rows.filter(r => perMatch[b.name](r.match.players).includes(player)).length;
    else if (b.name === 'Best pistol round') c = rows.reduce((s, r) => s + n(r.pistolPoints), 0);
    return { ...b, count: c };
  }).filter(b => b.count > 0).sort((a, b) => b.count - a.count);
}

const rankOf = (v, all, lower) => 1 + all.filter(x => (lower ? x < v : x > v)).length;   // competition ranking
const ord = i => i + (['th', 'st', 'nd', 'rd'][(i % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][i % 100] || 'th');

function boosters(M, season, S) {
  const rows = M.rowsFor({ season }), games = new Map();
  for (const r of rows) games.set(r.player, (games.get(r.player) || 0) + 1);
  const ids = [...games.keys()];
  const out = new Map();
  for (const b of AW.data.boosters) {
    const c = new Map(ids.map(p => [p, 0]));
    let manual = false;
    if (perRow[b.name]) for (const r of rows) { if (perRow[b.name](r)) c.set(r.player, c.get(r.player) + 1); }
    else if (perMatch[b.name]) for (const m of M.matchesFor({ season })) for (const p of perMatch[b.name](m.players)) c.set(p, c.get(p) + 1);
    else if (b.name === 'Best pistol round') {
      // counted per game by the parser when the season has it, else the hand totals
      if (S.pistolHandUpTo != null) {
        // hand count up to a match, parser points for the games after it
        manual = 'mixed';
        for (const p of ids) c.set(p, S.players[p]?.bestPistol ?? 0);
        for (const r of rows) if (r.matchId > S.pistolHandUpTo) c.set(r.player, c.get(r.player) + n(r.pistolPoints));
      } else if (rows.some(r => r.pistolPoints != null)) {
        for (const r of rows) c.set(r.player, c.get(r.player) + n(r.pistolPoints));
      } else {
        manual = true;
        if (!Object.values(S.players).some(x => x.bestPistol != null)) { out.set(b.name, null); continue; }
        for (const p of ids) c.set(p, S.players[p]?.bestPistol ?? 0);
      }
    }
    const per = new Map(ids.map(p => [p, c.get(p) / (games.get(p) * (b.name === 'Best pistol round' ? 2 : 1))]));
    const elig = ids.filter(p => games.get(p) >= S.boostersMin);
    out.set(b.name, { count: c, per, manual, totals: ids.map(p => c.get(p)), pers: elig.map(p => per.get(p)), elig: new Set(elig) });
  }
  return { out, games };
}

// ---- radar ---------------------------------------------------------------------------
function pctl(sorted, p) {
  if (!sorted.length) return NaN; if (sorted.length === 1) return sorted[0];
  const r = p * (sorted.length - 1), lo = Math.floor(r), hi = Math.ceil(r);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (r - lo);
}
function radarSvg(values, labels) {
  const N = values.length, cx = 300, cy = 250, R = 165;
  const pt = (i, r) => [cx + Math.sin(2 * Math.PI * i / N) * r, cy - Math.cos(2 * Math.PI * i / N) * r];
  let o = '';
  for (const k of [0.25, 0.5, 0.75, 1]) o += `<polygon points="${values.map((_, i) => pt(i, R * k).join(',')).join(' ')}" fill="none" stroke="rgba(255,255,255,${k === 1 ? 0.25 : 0.1})"/>`;
  values.forEach((_, i) => { const [x, y] = pt(i, R); o += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="rgba(255,255,255,.1)"/>`; });
  o += `<polygon points="${values.map((v, i) => pt(i, R * v).join(',')).join(' ')}" fill="rgba(242,245,248,.16)" stroke="#f2f5f8" stroke-width="2" stroke-linejoin="round"/>`;
  labels.forEach(([name, val], i) => {
    const [x, y] = pt(i, R + 26), s = Math.sin(2 * Math.PI * i / N), anchor = Math.abs(s) < 0.2 ? 'middle' : s > 0 ? 'start' : 'end';
    o += `<text x="${x.toFixed(1)}" y="${(y - 2).toFixed(1)}" text-anchor="${anchor}" class="rl">${esc(name)}</text><text x="${x.toFixed(1)}" y="${(y + 16).toFixed(1)}" text-anchor="${anchor}" class="rv">${esc(val)}</text>`;
  });
  return `<svg viewBox="-115 0 830 500" class="radar" role="img" aria-label="Stat profile">${o}</svg>`;
}

// ---- pages ---------------------------------------------------------------------------
const seasonLabel = s => `Season ${s.slice(1)}`;
function seasonPool(M, season, map) {
  const g = new Map();
  for (const r of M.rowsFor({ season, map })) { if (!g.has(r.player)) g.set(r.player, []); g.get(r.player).push(r); }
  const aggs = new Map([...g].map(([k, v]) => [k, agg(v)]));
  const attr = attributes(aggs, k => aggs.get(k).rating);
  return { g, aggs, attr };
}
function ranks(M, season) {   // end rank and peak from our own games
  const out = new Map();
  for (const r of [...M.rowsFor({ season })].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.matchId - b.matchId))) {
    if (typeof r.pointsBefore !== 'number') continue;
    const after = r.pointsBefore + n(r.pointsChange), o = out.get(r.player) || { peak: 0 };
    o.end = after; o.peak = Math.max(o.peak, r.pointsBefore, after); out.set(r.player, o);
  }
  return out;
}
const hasWriteups = S => Object.values(S.players).some(p => p.summary);
const seasonDone = (M, s) => !M.seasons.find(x => x.id === s)?.current;

function intro(ctx, season, S) {
  if (!hasWriteups(S)) return seasonDone(ctx.M, season)
    ? `<p class="note">There are no written awards for ${seasonLabel(season)}. Boosters, stats and the profile below are worked out from the games.</p>`
    : `<p class="note">${seasonLabel(season)} is still running. Titles and write-ups are added when it ends; boosters, stats and the profile below already update with every game.</p>`;
  // a season can carry its own note (S.intro in awards.json); otherwise the S2-S4 wording
  return `<p class="note">${esc(S.intro || 'Titles and write-ups were written at the end of the season. The numbers in them were updated to the new rating in December 2026.')}</p>`;
}

// ---- case opening ------------------------------------------------------------------------
// every title has a skin rarity, graded by how good it sounds (titleRarity in awards.json;
// a title missing there counts as Mil-Spec). Shown on the reel and on a title once it's opened.
const tierOf = t => AW.data?.titleRarity?.[t] || 'milspec';
const rarStyle = t => `--rc:${rarityColor(tierOf(t))}`;
// titles stay sealed until opened once in this browser
const openKey = (s, p) => `ps-case-${s}-${p}`;
export const isOpen = (s, p) => { try { return localStorage.getItem(openKey(s, p)) === '1'; } catch { return true; } };
const setOpen = (s, p) => { try { localStorage.setItem(openKey(s, p), '1'); } catch { /* no storage: nothing to remember */ } };

// the reel: every season title there is (S2-S4) plus the extra reel titles from awards.json,
// shuffled anew on every visit. It always stops on the player's own title at WIN, and that
// title is left out of the fillers so it can't sit right next to the line.
const WIN = 36, ITEMS = 42;
function reel(own) {
  const all = new Set([...Object.values(AW.data.seasons).flatMap(S => Object.values(S.players).map(e => e.title).filter(Boolean)), ...(AW.data.reelTitles || [])]);
  all.delete(own);
  const pool = [...all], list = [];
  for (let i = 0; i < ITEMS; i++) {
    if (i === WIN) { list.push(own); continue; }
    let t; do { t = pool[Math.floor(Math.random() * pool.length)]; } while (pool.length > 1 && t === list[i - 1]);
    list.push(t);
  }
  return `<div class="case" id="case"><div class="casewin"><div class="reel" id="reel">${list.map(t => `<div class="ritem" style="${rarStyle(t)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v3h3v2a5 5 0 0 1-4.6 5A5 5 0 0 1 13 16v2h3v3H8v-3h3v-2a5 5 0 0 1-2.4-3A5 5 0 0 1 4 8V6h3zm-1 5a3 3 0 0 0 1.2 2.4V8zm12 0v2.4A3 3 0 0 0 18 8z"/></svg><b>${esc(t)}</b><small>${rarityName(tierOf(t))}</small></div>`).join('')}</div><i class="caseline"></i></div>
    <div class="casebtns"><button class="btn go" id="openCase" type="button">Open case</button><button class="btn" id="skipCase" type="button">Skip</button><button class="btn sndbtn" id="sndCase" type="button" aria-pressed="${soundOn()}">${soundOn() ? 'Sound on' : 'Sound off'}</button></div>
    ${contents(own, pool)}</div>`;
}
// what the case can drop, best first, like the game's case preview
const ORDER = ['gold', 'covert', 'classified', 'restricted', 'milspec', 'industrial', 'consumer'];
function contents(own, pool) {
  const all = [...new Set([own, ...pool])];
  const groups = ORDER.map(k => [k, all.filter(t => tierOf(t) === k).sort()]).filter(([, l]) => l.length);
  return `<div class="ccontents"><div class="cch"><b>Case contents</b><small>${all.length} titles · one of them is his</small></div>
    ${groups.map(([k, l]) => `<div class="ccg" style="--rc:${rarityColor(k)}"><span class="ccr">${rarityName(k)}</span><div class="ccl">${l.map(t => `<span class="cci">${esc(t)}</span>`).join('')}</div></div>`).join('')}</div>`;
}

// ---- case sounds (made in the browser, only after a click; remembered on/off) ---------------
const soundOn = () => { try { return localStorage.getItem('ps-sound') !== 'off'; } catch { return true; } };
let actx = null;
function audio() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); return actx; } catch { return null; } }
function tone(freq, start, dur, type = 'square', vol = 0.06) {
  const a = audio(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + start;
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
const tick = () => tone(1900 + Math.random() * 200, 0, 0.03, 'square', 0.035);
// the drop: higher rarities get more notes; gold gets the full fanfare
const DROP = { consumer: [440], industrial: [440, 554], milspec: [523, 659], restricted: [523, 659, 784], classified: [587, 740, 880], covert: [659, 831, 988, 1319], gold: [523, 659, 784, 1047, 1319, 1568] };
function dropSound(tier) { (DROP[tier] || DROP.milspec).forEach((f, i) => tone(f, i * 0.09, tier === 'gold' ? 0.9 : 0.5, 'triangle', 0.09)); }
function caseAfter(season, p, title) {
  const box = document.getElementById('case'), strip = document.getElementById('reel'), btn = document.getElementById('openCase'), skip = document.getElementById('skipCase'), snd = document.getElementById('sndCase');
  if (!box) return;
  const tier = tierOf(title);
  let raf = 0, finished = false;
  const done = () => {
    if (finished) return; finished = true;
    cancelAnimationFrame(raf);
    setOpen(season, p); box.classList.add('opened', 'tier-' + tier);
    const trophy = document.getElementById('sealed'); trophy?.classList.add('revealed');
    if (soundOn()) dropSound(tier);
    if (tier === 'gold' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      trophy?.classList.add('goldhit');
      const fl = document.createElement('div'); fl.className = 'goldflash'; document.body.appendChild(fl); setTimeout(() => fl.remove(), 1600);
    }
  };
  const geom = () => { const w = strip.children[0].offsetWidth, gap = parseFloat(getComputedStyle(strip).columnGap) || 0; return { w, step: w + gap, centre: box.querySelector('.casewin').clientWidth / 2 }; };
  // a tick every time a new card passes the line
  const follow = () => {
    const { step, centre } = geom(); let last = -1;
    const loop = () => {
      const tx = new DOMMatrixReadOnly(getComputedStyle(strip).transform).m41, i = Math.floor((centre - tx) / step);
      if (i !== last) { if (last >= 0 && soundOn()) tick(); last = i; }
      if (!finished) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  };
  const land = instant => {
    const { w, step, centre } = geom();
    const x = WIN * step + w / 2 - centre + (instant ? 0 : (Math.random() - 0.5) * w * 0.7);
    if (instant || matchMedia('(prefers-reduced-motion: reduce)').matches) { strip.style.transition = 'none'; strip.style.transform = `translateX(${-x}px)`; done(); return; }
    strip.style.transform = `translateX(${-x}px)`;
    follow();
    strip.addEventListener('transitionend', done, { once: true });
  };
  btn.addEventListener('click', () => { btn.disabled = true; box.classList.add('spinning'); if (soundOn()) audio(); land(false); });
  skip.addEventListener('click', () => land(true));
  snd.addEventListener('click', () => {
    const on = !soundOn(); try { localStorage.setItem('ps-sound', on ? 'on' : 'off'); } catch { /* not remembered */ }
    snd.setAttribute('aria-pressed', String(on)); snd.textContent = on ? 'Sound on' : 'Sound off';
  });
}

export function awards(ctx, playerKey) {
  const { M } = ctx;
  if (!AW.data) return { title: 'Awards', html: section('<div class="glass empty">The awards data didn\'t load.</div>') };
  if (ctx.s === 'all') {
    return { title: 'Awards', html: section(`<div class="head"><h1>Awards</h1><p>Awards are given per season.</p></div><div class="chips">${M.seasons.map(s => `<a class="chip" href="${ctx.link('awards', null, { s: s.id })}">${seasonLabel(s.id)}</a>`).join('')}</div>`) };
  }
  const season = ctx.s, S = AW.data.seasons[season] || { players: {}, radarMin: 30, boostersMin: 25 };
  const pool = seasonPool(M, season, null);
  const order = [...pool.g.keys()].sort((a, b) => pool.g.get(b).length - pool.g.get(a).length);
  const picker = `<label class="pick"><span>Player</span><select id="awPlayer"><option value="">Everyone</option>${order.map(p => `<option value="${esc(p)}"${p === playerKey ? ' selected' : ''}>${esc(M.nickname(p, season))}</option>`).join('')}</select></label>`;
  const after = () => document.getElementById('awPlayer')?.addEventListener('change', e => { location.hash = ctx.link('awards', e.target.value || null); });

  if (!playerKey || !pool.g.has(playerKey)) {
    // the ceremony: everyone who played, titled awards first
    const card = p => {
      const e = S.players[p] || {}, g = pool.g.get(p).length, sealed = e.title && !isOpen(season, p);
      const title = e.title ? (sealed ? '<span class="sealedtxt">Sealed case</span>' : `<span class="ttl" style="${rarStyle(e.title)}">${esc(e.title)}</span><i class="rarn" style="${rarStyle(e.title)}">${rarityName(tierOf(e.title))}</i>`) : e.summary ? '<span class="mute">Short write-up</span>' : hasWriteups(S) ? '<span class="mute">Participation trophy</span>' : '';
      return `<a class="awcard glass${e.title ? ' titled' : ''}${sealed ? ' sealed' : ''}" href="${ctx.link('awards', p)}">${pic(M, p, 'awph')}<span><b>${esc(M.nickname(p, season))}</b><small>${plural(g, 'game')} · ${f(pool.aggs.get(p).rating)} rating</small>${title ? `<em>${title}</em>` : ''}</span></a>`;
    };
    const titled = order.filter(p => S.players[p]?.title), rest = order.filter(p => !S.players[p]?.title);
    return { title: `${seasonLabel(season)} awards`, art: null,
      after() { after(); document.getElementById('openAll')?.addEventListener('click', () => { titled.forEach(p => setOpen(season, p)); location.reload(); }); },
      html: section(`<div class="head"><h1>${seasonLabel(season)} awards</h1>${picker}</div>${intro(ctx, season, S)}${titled.some(p => !isOpen(season, p)) ? '<p class="note">Each title is sealed in a case until you open it on the player\'s page. <button class="linkbtn" id="openAll" type="button">Open them all at once</button></p>' : ''}`) +
        (titled.length ? section(`<div class="head"><h2>Awards</h2></div><div class="awgrid">${titled.map(card).join('')}</div>`) : '') +
        section(`<div class="head"><h2>${titled.length ? 'Everyone else' : 'Players'}</h2></div><div class="awgrid">${rest.map(card).join('')}</div>`) };
  }

  // ---- one player
  const p = playerKey, e = S.players[p] || {}, rows = pool.g.get(p), a = pool.aggs.get(p);
  const own = ranks(M, season).get(p) || {};
  const endRank = e.endRank ?? own.end ?? null, peak = e.peak ?? own.peak ?? null;
  const fromGames = (e.endRank == null && own.end != null) || (e.peak == null && own.peak != null);
  const sealed = e.title && !isOpen(season, p);
  const trophy = e.title ? `<div class="trophy${sealed ? ' sealed' : ''}" id="sealed" style="${rarStyle(e.title)}"><span aria-hidden="true">🏆</span><span class="ttl">${esc(e.title)}</span><span class="sealedtxt">Sealed case</span><i class="rarlbl">${rarityName(tierOf(e.title))}</i></div>`
    : (!e.summary && hasWriteups(S)) ? '<div class="trophy dim"><span aria-hidden="true">🏆</span>Participation trophy</div>' : '';
  const text = e.summary || ((hasWriteups(S) && !e.summary) ? 'This player has not played enough games for his season totals to be trustworthy. Thanks for taking part though!' : '');

  // notable stats with live ranks
  const list = e.notable || BASIC;
  // ranks are among the season's regulars (as in the old write-ups), plus the player himself
  const regular = new Set([...pool.g].filter(([k, v]) => v.length >= S.boostersMin || k === p).map(([k]) => k));
  const pools = new Map([[null, pool]]);
  const poolFor = map => { if (!pools.has(map)) pools.set(map, seasonPool(M, season, map)); return pools.get(map); };
  const notable = list.map(x => {
    const m = METRICS[x.metric]; if (!m) return null;
    const P = poolFor(x.map), mine = P.aggs.get(p);
    const val = k => m.get(P.aggs.get(k), { rows: P.g.get(k), attr: P.attr.get(k) });
    const v = mine ? val(p) : null;
    const all = [...P.aggs.keys()].filter(k => regular.has(k)).map(val).filter(y => y != null && isFinite(y));
    return { label: x.label + (x.map && !x.label.includes(x.map) ? ` (${x.map})` : ''), v: v == null ? '–' : F[m.fmt](v),
      rank: v == null ? null : rankOf(v, all, m.lower), of: all.length, games: mine ? P.g.get(p).length : 0 };
  }).filter(Boolean);

  // radar
  const qual = [...pool.aggs].filter(([k]) => pool.g.get(k).length > S.radarMin).map(([, v]) => v);
  const sw = v => (v == null ? '–' : `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}%`);
  const radarVals = [], radarLabels = [];
  for (const [label, get, fmt] of RADAR) {
    const vals = qual.map(get).filter(v => v != null && isFinite(v)).sort((x, y) => x - y);
    const lo = pctl(vals, 0.05), hi = pctl(vals, 0.95), v = get(a);
    let t = v == null || !isFinite(v) || isNaN(lo) ? 0 : hi === lo ? 0.5 : Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
    radarVals.push(0.1 + 0.9 * t);
    radarLabels.push([label, fmt === 'swing' ? sw(v) : F[fmt](v)]);
  }

  // boosters
  const B = boosters(M, season, S);
  const cell = (b, view) => {
    const d = B.out.get(b.name);
    let main = '–', sub = d === null ? 'not recorded' : '';
    if (d) {
      if (view === 'per') { main = pct(d.per.get(p), 1); sub = d.elig.has(p) ? ord(rankOf(d.per.get(p), d.pers)) : `under ${S.boostersMin} games`; }
      else { const c = d.count.get(p); main = `${c} ${c === 1 ? 'time' : 'times'}`; sub = ord(rankOf(c, d.totals)); }
    }
    return `<div class="bcell"><img src="img/boosters/${esc(b.icon)}" alt="" loading="lazy"><b>${esc(b.name)}</b><small class="mute">${esc(b.tip)}</small><span class="bv">${main}</span><span class="br">${sub}</span></div>`;
  };
  const grid = view => AW.data.boosters.map(b => cell(b, view)).join('');

  const head = `<div class="awhero glass">${pic(M, p, 'awbig')}<div class="awwho"><h1>${esc(M.nickname(p, season))}</h1><p class="mute">${esc(M.players.get(p)?.short || p)} · ${seasonLabel(season)} · ${plural(rows.length, "game")}</p>${trophy}</div>
    <div class="awnums"><div><small>Rating</small><b>${rt(a.rating, a.provisional)}</b></div><div><small>End rank</small>${plate(endRank)}</div><div><small>Peak</small>${plate(peak)}</div></div></div>
    ${fromGames ? '<p class="note">Ranks marked by the game data (not hand-entered) only count games played in this group.</p>' : ''}`;
  return {
    title: `${M.nickname(p, season)}, ${seasonLabel(season)} awards`, art: mostPlayed(rows), after() {
      after();
      if (sealed) caseAfter(season, p, e.title);
      document.querySelectorAll('.bview button').forEach(btn => btn.addEventListener('click', () => {
        document.querySelectorAll('.bview button').forEach(x => x.setAttribute('aria-pressed', String(x === btn)));
        document.getElementById('bgrid').innerHTML = grid(btn.dataset.v);
      }));
    },
    html: section(`<div class="head"><a class="btn" href="${ctx.link('awards', null)}">All ${seasonLabel(season)} awards</a>${picker}</div>${head}${sealed ? reel(e.title) : ''}${intro(ctx, season, S)}`) +
      section(`<div class="awcols">
        <div class="awleft">
          ${text ? `<div class="glass prose awtext"><p>${esc(text)}</p></div>` : ''}
          <div class="head"><h2>Notable stats</h2><p>Rank among players with ${S.boostersMin}+ games in ${seasonLabel(season)}${list.some(x => x.map) ? ' (who played that map, for map stats)' : ''}.</p></div>
          <div class="glass scroll board"><table><thead><tr><th class="l">Stat</th><th>Value</th><th>Rank</th></tr></thead><tbody>${notable.map(x => `<tr><td class="l">${esc(x.label)}${x.games && x.games < 5 ? ` <small class="mute">(${x.games} games)</small>` : ''}</td><td>${x.v}</td><td>${x.rank ? `${ord(x.rank)} <small class="mute">of ${x.of}</small>` : '–'}</td></tr>`).join('')}</tbody></table></div>
        </div>
        <div class="awright"><div class="head"><h2>Profile</h2><p>Centre is the bottom 5% of players with more than ${S.radarMin} games, the edge the top 5%.</p></div><div class="glass radarbox">${radarSvg(radarVals, radarLabels)}</div></div>
      </div>`) +
      section(`<div class="head"><h2>Boosters</h2><div class="bview seg" role="group" aria-label="Totals or per game"><button data-v="tot" aria-pressed="true">Totals</button><button data-v="per" aria-pressed="false">Per game</button></div></div>
        <p class="note" style="margin:-4px 0 12px">Games where he hit each mark. Per game ranks only count players with ${S.boostersMin}+ games. Best pistol round ${B.out.get('Best pistol round')?.manual === 'mixed' ? `was counted by hand up to game #${S.pistolHandUpTo} and by the parser after that` : B.out.get('Best pistol round')?.manual ? 'was counted by hand this season' : B.out.get('Best pistol round') ? 'is counted by the parser' : 'was not recorded this season'}.</p>
        <div class="bgrid" id="bgrid">${grid('tot')}</div>`),
  };
}
const mostPlayed = rows => { const c = new Map(); for (const r of rows) c.set(r.map, (c.get(r.map) || 0) + 1); return [...c].sort((a, b) => b[1] - a[1])[0]?.[0] || null; };
