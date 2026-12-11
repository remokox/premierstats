// Router + top bar. Every view has its own address:
//   #/                      overview          #/players          #/player/remo
//   #/matches               #/match/938       #/maps             #/map/Nuke
//   #/records  #/winrates  #/eco  #/graphs   (the Insights tab)       #/career  #/h2h/<a>/<b>
// Filters ride along as ?s=S4 (or s=all) and &m=Nuke, so any view can be
// bookmarked or sent exactly as seen. Without ?s the current season is used.
import { loadModel } from './data.js';
import { ASSETS, esc, mapImg, mapEmblem, MAP_NAMES } from './ui.js';
import * as P from './pages.js';
import * as PL from './player.js';
import * as RC from './records.js';
import * as WR from './winrates.js';
import * as IN from './insights.js';
import * as AWD from './awards.js';
import * as MT from './method.js';
import * as MA from './match.js';
import * as CR from './career.js';
import * as SP from './spread.js';
import * as OP from './opponents.js';
import * as NR from './nerd.js';

const DATA = 'data';
const TABS = [['overview', 'Overview'], ['players', 'Players'], ['matches', 'Matches'], ['maps', 'Maps'], ['records', 'Insights'], ['awards', 'Awards'], ['career', 'Career']];
const TAB_OF = { player: 'players', match: 'matches', map: 'maps', winrates: 'records', spread: 'records', opponents: 'records', h2h: 'career' };
const NO_FILTERS = new Set(['match']);
const NO_MAP_FILTER = new Set(['maps', 'map', 'awards']);
const NO_FILTERS_PAGES = new Set(['methodology', 'career', 'nerd']);

const $ = id => document.getElementById(id);
let M = null;

function parse() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, q] = h.split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  const qs = new URLSearchParams(q || '');
  const s = qs.get('s');
  return { page: parts[0] || 'overview', arg: parts[1] ?? null, tab: parts[2] ?? null,
    s: s === 'all' || (s && M.seasons.some(x => x.id === s)) ? s : M.currentSeason, sGiven: !!s, m: qs.get('m') || null };
}

function linker(st) {
  return (page, arg, over = {}) => {
    const s = 's' in over ? over.s : st.s, m = 'm' in over ? over.m : st.m;
    const tab = 'tab' in over ? over.tab : (page === st.page && String(arg) === String(st.arg) ? st.tab : null);
    const qs = new URLSearchParams();
    if (s && s !== M.currentSeason) qs.set('s', s);
    if (m && !NO_MAP_FILTER.has(page)) qs.set('m', m);
    const q = qs.toString();
    return `#/${page === 'overview' ? '' : page}${arg != null ? '/' + encodeURIComponent(arg) : ''}${tab ? '/' + tab : ''}${q ? '?' + q : ''}`;
  };
}

function topbar(st) {
  const link = linker(st), tab = TAB_OF[st.page] || st.page;
  $('tabs').innerHTML = TABS.map(([k, t]) => `<a href="${link(k, null)}"${k === tab ? ' aria-current="page"' : ''}>${t}</a>`).join('');
  $('filters').hidden = NO_FILTERS.has(st.page) || NO_FILTERS_PAGES.has(st.page);
  $('seas').innerHTML = [...M.seasons.map(x => x.id), 'all'].map(s =>
    `<button data-s="${s}" aria-pressed="${s === st.s}">${s === 'all' ? 'All-time' : s}</button>`).join('');
  const pool = st.s === 'all' ? [...new Set(M.matches.map(m => m.map))].sort() : (M.seasons.find(x => x.id === st.s)?.maps || []);
  const opts = st.m && !pool.includes(st.m) ? [...pool, st.m] : pool;
  $('msel').hidden = NO_MAP_FILTER.has(st.page);
  $('msel').innerHTML = `<option value="">All maps</option>` + opts.map(x => `<option${x === st.m ? ' selected' : ''}>${esc(x)}</option>`).join('');
}

// ---- back button -------------------------------------------------------------------
// The site keeps its own trail of pages, because inside an embedded viewer (or a phone
// web app) there is no browser back button. A filter change replaces the current
// entry instead of adding one, so Back always goes to the previous PAGE. With no
// earlier page (a shared link), Back goes up to the section the page belongs to.
const trail = [];
const UP = { player: ['players', 'Players'], match: ['matches', 'Matches'], map: ['maps', 'Maps'], winrates: ['records', 'Insights'],
  eco: ['nerd', 'Nerd corner'], graphs: ['nerd', 'Nerd corner'], spread: ['records', 'Insights'], opponents: ['records', 'Insights'], records: ['overview', 'Overview'], awards: ['overview', 'Overview'],
  players: ['overview', 'Overview'], matches: ['overview', 'Overview'], maps: ['overview', 'Overview'], career: ['overview', 'Overview'], h2h: ['career', 'Career'], methodology: ['nerd', 'Nerd corner'], nerd: ['overview', 'Overview'] };
function track(st) {
  const h = location.hash || '#/', top = trail[trail.length - 1], below = trail[trail.length - 2];
  if (below && below.h === h) trail.pop();                                   // went back (our button or the browser's)
  else if (top && top.page === st.page && top.arg === st.arg) top.h = h;     // same page, new filter or tab
  else if (!top || top.h !== h) trail.push({ h, page: st.page, arg: st.arg });
  const b = $('back');
  const bar = $('backbar');
  if (trail.length > 1) { b.hidden = false; $('backl').textContent = 'Back'; b.dataset.to = trail[trail.length - 2].h; }
  else if (UP[st.page]) { const [pg, label] = UP[st.page]; b.hidden = false; $('backl').textContent = label; b.dataset.to = pg === 'overview' ? '#/' : linker(st)(pg, null); }
  else b.hidden = true;
  bar.hidden = b.hidden;
}

function render() {
  let st = parse();
  // a player who didn't play the current season opens on all-time unless a season was asked for
  if (st.page === 'player' && !st.sGiven && M.players.has(st.arg) && !M.rowsFor({ player: st.arg, season: st.s }).length) st = { ...st, s: 'all' };
  const ctx = { M, s: st.s, m: st.m, tab: st.tab, link: linker(st) };
  const fn = { overview: P.overview, players: P.players, player: PL.player, matches: P.matches, match: (c, id, tab) => MA.match(c, id, tab) || P.notFound(c, `There's no match #${id}.`),
    maps: P.maps, map: P.map, records: RC.records, winrates: WR.winrates, eco: IN.eco, graphs: IN.graphs, spread: SP.spread, opponents: OP.opponents, awards: AWD.awards, methodology: MT.methodology, nerd: NR.nerd, career: CR.career,
    h2h: (c, x, y) => CR.h2h(c, x, y) || P.notFound(c, 'Pick two different players to compare.') }[st.page];
  let out;
  try { out = fn ? fn(ctx, st.arg, st.tab) : P.notFound(ctx, `There's no page "${st.page}".`); }
  catch (e) { console.error(e); out = P.notFound(ctx, `This page failed to build (${e.message}).`); }
  topbar(st);
  track(st);
  $('main').innerHTML = out.html;
  document.title = `${out.title} | Premier stats`;
  // pages without their own map (and maps with no picture, like Vertigo) use the latest game's map
  const img = (out.art && mapImg(out.art)) || mapImg(M.matches.reduce((x, m) => (m.date > x.date || (m.date === x.date && m.id > x.id) ? m : x)).map);
  $('art').style.backgroundImage = img ? `url(${img})` : '';
  out.after?.();
  // sideways-scrolling tab rows: keep the current tab in view and fade the edge while more is hidden
  for (const row of document.querySelectorAll('.tabs, .subtabs')) {
    row.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    const hint = () => row.classList.toggle('more', row.scrollLeft + row.clientWidth < row.scrollWidth - 4);
    hint(); row.onscroll = hint;
  }
  if (!render.first && !(render.prev && render.prev.page === st.page && render.prev.arg === st.arg)) window.scrollTo(0, 0);
  render.prev = st;
  render.first = false;
}
render.first = true;

function go(over) {
  const st = parse(), link = linker(st);
  location.hash = link(st.page, st.arg, over);
}

// loading screen, like the game's map loading screen: a random map's art, its name, a progress bar
function loadingScreen() {
  const map = MAP_NAMES[Math.floor(Math.random() * MAP_NAMES.length)], img = mapImg(map);
  document.body.classList.add('is-loading');
  $('main').innerHTML = `<div class="ldscreen" style="${img ? `background-image:url(${img})` : ''}"><div class="ldin">
    ${mapEmblem(map, 'ldemb')}<small>Premier · Competitive</small><h1>${esc(map)}</h1>
    <p id="ldtxt">Connecting to Premier stats…</p><div class="ldbar"><i id="lbar"></i></div></div></div>`;
}

async function start() {
  loadingScreen();
  try {
    ASSETS.photos = await (await fetch('js/photos.json')).json();
  } catch { ASSETS.photos = {}; }
  try {
    AWD.AW.data = await (await fetch(`${DATA}/awards.json`, { cache: 'no-cache' })).json();
  } catch { AWD.AW.data = null; }
  let done = 0;
  const get = async name => {
    const r = await fetch(`${DATA}/${name}`, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
    const j = await r.json();
    done++; $('lbar').style.width = Math.min(100, done / 7 * 100) + '%';
    const t = $('ldtxt'); if (t) t.textContent = done < 3 ? 'Connecting to Premier stats…' : done < 6 ? 'Loading players and matches…' : 'Retrieving server info…';
    return j;
  };
  try {
    M = await loadModel(DATA, get);
  } catch (e) {
    document.body.classList.remove('is-loading');
    $('main').innerHTML = `<div class="loading"><div>Couldn't load the data.<br><span class="mute" style="font:500 15px Barlow,sans-serif;text-transform:none">${esc(e.message)}</span><br><button class="btn" id="retry" style="margin-top:14px">Try again</button></div></div>`;
    $('retry').addEventListener('click', () => location.reload());
    return;
  }
  document.body.classList.remove('is-loading');
  $('updated').textContent = M.updated ? `Data updated ${M.updated}.` : '';
  $('seas').addEventListener('click', e => { const b = e.target.closest('button[data-s]'); if (b) go({ s: b.dataset.s }); });
  $('msel').addEventListener('change', e => go({ m: e.target.value || null }));
  document.addEventListener('click', e => {
    const tr = e.target.closest('tr[data-href]');
    if (tr && !e.target.closest('a')) location.hash = tr.dataset.href;
  });
  $('back').addEventListener('click', () => {
    const to = $('back').dataset.to; if (!to) return;
    if (trail.length < 2) trail.length = 0;   // going up from a page with no history: start a fresh trail there
    location.hash = to;
  });
  window.addEventListener('hashchange', render);
  render();
}

// pictures: Steam avatar -> photo -> initial
document.addEventListener('error', e => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.hasAttribute('data-initial')) return;
  const next = (img.dataset.fb || '').split('|').filter(Boolean);
  if (next.length) { img.dataset.fb = next.slice(1).join('|'); img.src = next[0]; return; }
  const span = document.createElement('span');
  span.className = img.className; span.textContent = img.dataset.initial;
  img.replaceWith(span);
}, true);

start();
