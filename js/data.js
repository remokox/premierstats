// =============================================================================
// Premier stats -- data layer
//
// Loads the JSON files written by export_data.py and turns them into one model
// the pages query. All numbers on the site come from here; nothing is
// precomputed in the spreadsheet.
//
//   const model = await loadModel('https://raw.githubusercontent.com/remokox/premierstats/main/data');
//   model.summary(model.rowsFor({ season: 'S4', player: 'remo' }))
//
// RATING ("Rating 3.0", same formula as the sheet, two changes):
//   * the baseline is ALL seasons together, so 1.00 means the same everywhere
//   * every average is weighted by rounds, so a 30-round game counts more than
//     a 13:2
// Per game:
//   kill   = KPR / avg KPR                      survival = effSurv / avg effSurv
//   damage = ADR / avg ADR                      KAST     = KAST / avg KAST
//   multi  = (2k+3k+4k+5k)/rounds / avg of that
//   base5  = .30 kill + .22 survival + .18 damage + .18 KAST + .12 multi
//   swing  = 1 + (round swing per round / 100) * 3
//   raw    = .75 base5 + .25 swing      rating = raw / avg raw
// effSurv = ((rounds - deaths) - saves * .5 + deaths traded * .5) / rounds
//
// Because every part is a per-round rate divided by a fixed average, a
// player's rating over many games (round-weighted mean of game ratings) is
// exactly the rating of his combined totals.
//
// ROUND SWING not filled in yet (current season, until the end-of-season
// fill) is ESTIMATED from the game's other stats, with a linear model trained
// on every game that has a real value. Such games carry swingEstimated = true.
// =============================================================================

// ---- column names in the JSON -> field names used in code --------------------
const PM_FIELDS = {
  'match_id': 'matchId', 'season': 'season', 'player_id': 'player',
  'points before': 'pointsBefore', 'points change': 'pointsChange',
  'rounds played': 'rounds', 'rounds won': 'roundsWon', 'rounds lost': 'roundsLost',
  'kills': 'kills', 'deaths': 'deaths', 'assists': 'assists', 'ADR': 'adr', 'HS%': 'hsPct',
  'KAST': 'kast', 'enemies flashed': 'enemiesFlashed', 'flash assists': 'flashAssists',
  'enemies blind time [s]': 'blindTime', 'utility damage': 'utilityDamage',
  'first kill': 'fk', 'first death': 'fd', 'trade kills': 'tradeKills',
  'deaths traded': 'deathsTraded', 'traded FK': 'tradedFk', 'FD was traded': 'fdTraded',
  '1v5': 'c1v5', '1v4': 'c1v4', '1v3': 'c1v3', '1v2': 'c1v2', '1v1': 'c1v1',
  '5k': 'k5', '4k': 'k4', '3k': 'k3', '2k': 'k2', '1k': 'k1',
  'round swing * rounds': 'swingTotal', 'KRW': 'krw', 'assisted kills': 'assistedKills',
  'wins after entry': 'winsAfterEntry', 'losses after entry': 'lossesAfterEntry',
  'last alive rounds': 'lastAlive', 'time alive [s]': 'timeAlive', '1v1s lost': 'lost1v1',
  'saves': 'saves', 'sniper multikills': 'sniperMultikills', 'sniper entries': 'sniperEntries',
  'opening attempts vs lowbuy (< 16500$)': 'openingsVsLow',
  'opening attempts vs fullbuy (> 16500$)': 'openingsVsFull',
  'openingi lowbuy SUMA': 'lowbuyRounds', 'openingi fullbuy SUMA': 'fullbuyRounds',
  'kills vs lowbuy': 'killsVsLow', 'kills vs fullbuy': 'killsVsFull',
  'pistol points': 'pistolPoints',   // best player of the pistol round (0-2 a game); blank = not recorded
};
export const WEAPONS = ['AK-47', 'M4A1-S', 'AWP', 'Desert Eagle', 'M4A4', 'Glock-18', 'USP-S',
  'MAC-10', 'MP9', 'Galil AR', 'Five-SeveN', 'Dual Berettas', 'FAMAS', 'Tec-9', 'SSG 08',
  'PP-Bizon', 'P250', 'HE grenade', 'R8 Revolver', 'XM1014', 'P90', 'SG 553', 'knife', 'AUG',
  'P2000', 'Molotov/Incendiary', 'CZ75-Auto', 'MAG-7', 'Nova', 'Sawed-Off', 'M249', 'SCAR-20',
  'G3SG1', 'UMP-45', 'Negev', 'MP7', 'MP5-SD', 'Zeus x27'];
export const SNIPERS = ['AWP', 'SSG 08', 'SCAR-20', 'G3SG1'];

const MATCH_FIELDS = {
  'match_id': 'id', 'season': 'season', 'date': 'date', 'game of day': 'gameOfDay', 'map': 'map',
  'outcome': 'outcome', 'score': 'score', 'rounds': 'rounds', 'avg opponent rank': 'avgRank',
  'rounds played CT': 'ctPlayed', 'rounds won CT': 'ctWon', 'rounds played T': 'tPlayed',
  'rounds won T': 'tWon', 'pistol CT': 'pistolCt', '2nd round defend CT': 'secondCt',
  'pistol T': 'pistolT', '2nd round defend T': 'secondT',
  'won after 1st kill': 'wonAfterFk', 'lost after 1st kill': 'lostAfterFk',
  'won after 1st kill CT': 'wonAfterFkCt', 'lost after 1st kill  CT': 'lostAfterFkCt',
  'won after 1st kill T': 'wonAfterFkT', 'lost after 1st kill T': 'lostAfterFkT',
  'won after 1st death': 'wonAfterFd', 'lost after 1st death': 'lostAfterFd',
  'won after 1st death CT': 'wonAfterFdCt', 'lost after 1st death  CT': 'lostAfterFdCt',
  'won after 1st death T': 'wonAfterFdT', 'lost after 1st death T': 'lostAfterFdT',
};
const CLUTCH_FIELDS = { 'match_id': 'matchId', 'season': 'season', 'player_id': 'player',
  'date': 'date', 'map': 'map', 'situation': 'situation', 'result': 'result', 'round': 'round' };

function objects(table, fields, extra) {
  const idx = table.columns.map(c => fields[c] || (extra && extra(c)) || null);
  return table.rows.map(r => {
    const o = {};
    idx.forEach((k, i) => { if (k) o[k] = r[i]; });
    return o;
  });
}

// ---- loading -------------------------------------------------------------------
export async function loadModel(baseUrl, fetchJson) {
  const get = fetchJson || (async (name) => {
    const res = await fetch(`${baseUrl}/${name}`, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
    return res.json();
  });
  const meta = await get('meta.json');
  const seasonIds = meta.seasons.rows.map(r => r[0]);
  const [seasons, winProb] = await Promise.all([
    Promise.all(seasonIds.map(s => get(`${s}.json`))),
    get('win_prob.json'),
  ]);
  return buildModel(meta, seasons, winProb);
}

// ---- model ---------------------------------------------------------------------
export function buildModel(meta, seasonFiles, winProb) {
  const seasonInfo = meta.seasons.rows.map(([id, pool, current]) => ({
    id, maps: String(pool || '').split(',').map(s => s.trim()).filter(Boolean),
    current: String(current || '').toLowerCase() === 'yes',
  }));
  const pc = meta.players.columns, pi = n => pc.indexOf(n);
  const players = new Map(meta.players.rows.map(r => {
    const id = r[pi('player_id')], g = n => (pi(n) >= 0 ? r[pi(n)] : null);
    return [id, { id, short: g('short name') || id, steamId: g('steam_id'), avatar: g('avatar'), avatarDate: g('avatar date') }];
  }));
  const nicks = new Map();              // player -> Map(season -> nickname)
  for (const [p, s, n] of meta.nicknames.rows) {
    if (!nicks.has(p)) nicks.set(p, new Map());
    nicks.get(p).set(s, n);
  }
  const order = seasonInfo.map(s => s.id);

  const matches = [], rows = [], clutches = [];
  for (const f of seasonFiles) {
    matches.push(...objects(f.matches, MATCH_FIELDS));
    rows.push(...objects(f.player_matches, PM_FIELDS, c => (WEAPONS.includes(c) ? 'w:' + c : null)));
    clutches.push(...objects(f.clutches, CLUTCH_FIELDS));
  }
  const matchById = new Map(matches.map(m => [m.id, m]));
  for (const m of matches) { m.players = []; m.clutches = []; }
  for (const r of rows) {
    const m = matchById.get(r.matchId);
    r.match = m; r.map = m.map; r.date = m.date; r.outcome = m.outcome;
    r.weapons = {};
    for (const w of WEAPONS) { r.weapons[w] = r['w:' + w] || 0; delete r['w:' + w]; }
    m.players.push(r);
  }
  for (const c of clutches) { const m = matchById.get(c.matchId); if (m) m.clutches.push(c); }

  computeRatings(rows);

  const model = {
    seasons: seasonInfo, players, matches, rows, clutches, matchById,
    winProb: objects(winProb, { 'season': 'season', 'map': 'map', 'planted': 'planted',
      'T alive': 'tAlive', 'CT alive': 'ctAlive', 'T wins': 'tWins', 'CT wins': 'ctWins' }),
    updated: meta.updated,
    currentSeason: (seasonInfo.find(s => s.current) || seasonInfo[seasonInfo.length - 1]).id,

    /** nickname a player had at the end of a season (or his latest one) */
    nickname(player, season) {
      const m = nicks.get(player);
      if (!m) return players.get(player)?.short || player;
      if (season && m.has(season)) return m.get(season);
      for (let i = order.length - 1; i >= 0; i--) if (m.has(order[i])) return m.get(order[i]);
      return player;
    },
    /** picture for a player: Steam avatar, else the photo from the repo, else null (show the initial) */
    picture(player, photos = {}) {
      const p = players.get(player);
      return p?.avatar || (photos[player] ? photos[player] : null);
    },
    nicknameHistory(player) {
      const m = nicks.get(player) || new Map();
      return order.filter(s => m.has(s)).map(s => ({ season: s, nickname: m.get(s) }));
    },

    /** player-game rows matching a filter: { season(s), player(s), map(s), from, to } */
    rowsFor(f = {}) {
      const set = v => (v == null ? null : new Set([].concat(v)));
      const S = set(f.season), P = set(f.player), M = set(f.map);
      return rows.filter(r => (!S || S.has(r.season)) && (!P || P.has(r.player)) &&
        (!M || M.has(r.map)) && (!f.from || r.date >= f.from) && (!f.to || r.date <= f.to));
    },
    matchesFor(f = {}) {
      const set = v => (v == null ? null : new Set([].concat(v)));
      const S = set(f.season), M = set(f.map);
      return matches.filter(m => (!S || S.has(m.season)) && (!M || M.has(m.map)));
    },
    summary,
    groupBy(rowsIn, keyFn) {
      const g = new Map();
      for (const r of rowsIn) { const k = keyFn(r); if (!g.has(k)) g.set(k, []); g.get(k).push(r); }
      return new Map([...g].map(([k, v]) => [k, summary(v)]));
    },
  };
  return model;
}

// ---- rating --------------------------------------------------------------------
const num = v => (typeof v === 'number' && isFinite(v) ? v : 0);

function rates(r) {
  const n = num(r.rounds);
  r.kpr = num(r.kills) / n;
  r.dpr = num(r.deaths) / n;
  r.mkpr = (num(r.k2) + num(r.k3) + num(r.k4) + num(r.k5)) / n;
  r.effSurv = ((n - num(r.deaths)) - num(r.saves) * 0.5 + num(r.deathsTraded) * 0.5) / n;
  r.kastRate = num(r.kast) / 100;
}

// features for the round-swing estimate (all per round)
function swingFeatures(r) {
  const n = num(r.rounds);
  return [1, r.kpr, r.dpr, num(r.adr), r.kastRate, r.mkpr, num(r.fk) / n, num(r.fd) / n,
    num(r.assists) / n, num(r.tradeKills) / n,
    (num(r.c1v1) + num(r.c1v2) + num(r.c1v3) + num(r.c1v4) + num(r.c1v5)) / n,
    num(r.lost1v1) / n, num(r.roundsWon) / n];
}

// weighted least squares via normal equations + Gaussian elimination
function fitLinear(X, y, w) {
  const k = X[0].length;
  const A = Array.from({ length: k }, () => new Array(k + 1).fill(0));
  for (let i = 0; i < X.length; i++) {
    for (let a = 0; a < k; a++) {
      A[a][k] += w[i] * X[i][a] * y[i];
      for (let b = 0; b < k; b++) A[a][b] += w[i] * X[i][a] * X[i][b];
    }
  }
  for (let a = 0; a < k; a++) A[a][a] += 1e-9;       // keeps it solvable
  for (let c = 0; c < k; c++) {
    let p = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < k; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let j = c; j <= k; j++) A[r][j] -= f * A[c][j];
    }
  }
  return A.map((row, i) => row[k] / row[i]);
}

export const BASELINE = {};   // filled by computeRatings, shown on the methodology page

function computeRatings(rows) {
  const valid = rows.filter(r => num(r.rounds) > 0);
  valid.forEach(rates);

  // round swing: real where filled in, otherwise estimated
  const known = valid.filter(r => r.swingTotal != null);
  let beta = null;
  if (known.length > 50) {
    beta = fitLinear(known.map(swingFeatures), known.map(r => r.swingTotal / r.rounds),
      known.map(r => r.rounds));
  }
  for (const r of valid) {
    if (r.swingTotal != null) { r.swingPR = r.swingTotal / r.rounds; r.swingEstimated = false; }
    else if (beta) {
      r.swingPR = swingFeatures(r).reduce((s, x, i) => s + x * beta[i], 0);
      r.swingEstimated = true;
    } else { r.swingPR = 0; r.swingEstimated = true; }
  }

  const W = valid.reduce((s, r) => s + r.rounds, 0);
  const wavg = f => valid.reduce((s, r) => s + f(r) * r.rounds, 0) / W;
  const avg = { kpr: wavg(r => r.kpr), effSurv: wavg(r => r.effSurv), adr: wavg(r => num(r.adr)),
    kast: wavg(r => r.kastRate), mkpr: wavg(r => r.mkpr) };
  for (const r of valid) {
    r.killRating = r.kpr / avg.kpr;
    r.survivalRating = r.effSurv / avg.effSurv;
    r.damageRating = num(r.adr) / avg.adr;
    r.kastRating = r.kastRate / avg.kast;
    r.multikillRating = r.mkpr / avg.mkpr;
    r.swingRating = 1 + (r.swingPR / 100) * 3;
    r.base5 = 0.30 * r.killRating + 0.22 * r.survivalRating + 0.18 * r.damageRating +
              0.18 * r.kastRating + 0.12 * r.multikillRating;
    r.ratingRaw = r.base5 * 0.75 + r.swingRating * 0.25;
  }
  const rawAvg = wavg(r => r.ratingRaw);
  for (const r of valid) r.rating = r.ratingRaw / rawAvg;
  Object.assign(BASELINE, avg, { ratingRaw: rawAvg, rounds: W, swingModel: beta });
}

// ---- totals for any set of player-game rows ---------------------------------------
export function summary(rs) {
  const s = { games: rs.length, wins: 0, losses: 0, ties: 0, rounds: 0, roundsWon: 0, kills: 0,
    deaths: 0, assists: 0, damage: 0, hsKills: 0, kastRounds: 0, fk: 0, fd: 0, tradeKills: 0,
    deathsTraded: 0, clutchesWon: 0, lost1v1: 0, k5: 0, k4: 0, k3: 0, k2: 0, k1: 0, krw: 0,
    utilityDamage: 0, enemiesFlashed: 0, flashAssists: 0, ratingSum: 0, swingEstimatedRounds: 0,
    weapons: {} };
  for (const r of rs) {
    const n = num(r.rounds);
    if (r.outcome === 'win') s.wins++; else if (r.outcome === 'loss') s.losses++; else s.ties++;
    s.rounds += n; s.roundsWon += num(r.roundsWon);
    s.kills += num(r.kills); s.deaths += num(r.deaths); s.assists += num(r.assists);
    s.damage += Math.round(n * num(r.adr));                   // sheet: ROUND(rounds*ADR)
    s.hsKills += Math.round(num(r.hsPct) / 100 * num(r.kills)); // sheet: ROUND(HS%*kills)
    s.kastRounds += Math.round(num(r.kast) / 100 * n);          // sheet: ROUND(KAST*rounds)
    s.fk += num(r.fk); s.fd += num(r.fd); s.tradeKills += num(r.tradeKills);
    s.deathsTraded += num(r.deathsTraded); s.lost1v1 += num(r.lost1v1);
    s.clutchesWon += num(r.c1v1) + num(r.c1v2) + num(r.c1v3) + num(r.c1v4) + num(r.c1v5);
    for (const k of ['k5', 'k4', 'k3', 'k2', 'k1']) s[k] += num(r[k]);
    s.krw += num(r.krw); s.utilityDamage += num(r.utilityDamage);
    s.enemiesFlashed += num(r.enemiesFlashed); s.flashAssists += num(r.flashAssists);
    if (r.rating != null) s.ratingSum += r.rating * n;
    if (r.swingEstimated) s.swingEstimatedRounds += n;
    for (const w in r.weapons || {}) s.weapons[w] = (s.weapons[w] || 0) + r.weapons[w];
  }
  const d = (a, b) => (b ? a / b : null);
  Object.assign(s, {
    winRate: d(s.wins, s.wins + s.losses),               // ties excluded, as in the sheet
    kd: d(s.kills, s.deaths), adr: d(s.damage, s.rounds), hsPct: d(s.hsKills, s.kills),
    kast: d(s.kastRounds, s.rounds), kpr: d(s.kills, s.rounds), dpr: d(s.deaths, s.rounds),
    rating: d(s.ratingSum, s.rounds),
    provisional: s.swingEstimatedRounds > 0,             // rating uses estimated round swing
  });
  return s;
}
