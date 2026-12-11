// Player statistics, rebuilt 1:1 from the 'sum stats - maps' formulas of the
// season sheets. Column letters in comments are that sheet's, so every number
// can be traced back to the formula it replaces.
//
//   agg(rows)                      totals + rates for any set of player-games
//   attributes(pool, ratingOf)     the seven 0-100 attributes for every player
//                                  in a pool (Map player -> agg)
import { SNIPERS } from './data.js';

const n = v => (typeof v === 'number' && isFinite(v) ? v : 0);
const div = (a, b) => (b ? a / b : null);

export const WEAPON_GROUPS = {
  Rifle: ['AK-47', 'M4A1-S', 'M4A4', 'Galil AR', 'FAMAS', 'SG 553', 'AUG'],
  Sniper: ['AWP', 'SSG 08', 'SCAR-20', 'G3SG1'],
  SMG: ['MAC-10', 'MP9', 'PP-Bizon', 'P90', 'UMP-45', 'MP7', 'MP5-SD'],
  Pistol: ['Desert Eagle', 'Glock-18', 'USP-S', 'Five-SeveN', 'Dual Berettas', 'Tec-9', 'P250', 'R8 Revolver', 'P2000', 'CZ75-Auto'],
  Grenade: ['HE grenade', 'Molotov/Incendiary'],
  Other: ['knife', 'Negev', 'M249', 'Zeus x27', 'XM1014', 'MAG-7', 'Nova', 'Sawed-Off'],
};
export const ECO_WEAPONS = ['MAC-10', 'MP9', 'PP-Bizon', 'P90', 'UMP-45', 'MP7', 'MP5-SD', 'XM1014', 'MAG-7', 'Nova', 'Sawed-Off'];

// Per-game helpers, as the Database tab computes them
export const kastRounds = r => Math.round(n(r.kast) / 100 * n(r.rounds));                 // BI
export const killRounds = r => n(r.k1) + n(r.k2) + n(r.k3) + n(r.k4) + n(r.k5);            // BK
export const multiRounds = r => n(r.k2) + n(r.k3) + n(r.k4) + n(r.k5);                     // BL
export const clutchesWon = r => n(r.c1v1) + n(r.c1v2) + n(r.c1v3) + n(r.c1v4) + n(r.c1v5);
export const sniperKills = r => SNIPERS.reduce((s, w) => s + n(r.weapons?.[w]), 0);        // CF

export function agg(rows) {
  const t = { games: rows.length, wins: 0, losses: 0, ties: 0, J: 0, S: 0, T: 0, K: 0, L: 0, M: 0, U: 0, W: 0, Y: 0,
    fk: 0, fd: 0, trades: 0, deathsTraded: 0, ef: 0, ud: 0, k5: 0, k4: 0, k3: 0, k2: 0, k1: 0, krw: 0, oneplus: 0, multi: 0,
    fdTraded: 0, support: 0, assisted: 0, winsAfterEntry: 0, lossesAfterEntry: 0, c1v5: 0, c1v4: 0, c1v3: 0, c1v2: 0, c1v1: 0,
    clutchPts: 0, lastAlive: 0, timeAlive: 0, lost1v1: 0, saves: 0, sniperKills: 0, sniperMultis: 0, sniperEntries: 0,
    utilKills: 0, fa: 0, blind: 0, swing: 0, ratingW: 0, estRounds: 0, weapons: {} };
  for (const r of rows) {
    const J = n(r.rounds);
    if (r.outcome === 'win') t.wins++; else if (r.outcome === 'loss') t.losses++; else t.ties++;
    t.J += J; t.S += n(r.roundsWon); t.T += n(r.roundsLost);
    t.K += n(r.kills); t.L += n(r.deaths); t.M += n(r.assists);
    t.U += Math.round(J * n(r.adr));                     // BT damage
    t.W += Math.round(n(r.hsPct) / 100 * n(r.kills));    // AW hs kills
    t.Y += kastRounds(r);
    t.fk += n(r.fk); t.fd += n(r.fd); t.trades += n(r.tradeKills); t.deathsTraded += n(r.deathsTraded);
    t.ef += n(r.enemiesFlashed); t.ud += n(r.utilityDamage);
    for (const k of ['k5', 'k4', 'k3', 'k2', 'k1', 'c1v5', 'c1v4', 'c1v3', 'c1v2', 'c1v1']) t[k] += n(r[k]);
    t.krw += n(r.krw); t.oneplus += killRounds(r); t.multi += multiRounds(r);
    t.fdTraded += n(r.fdTraded); t.support += kastRounds(r) - killRounds(r);      // BQ = BI - BK
    t.assisted += n(r.assistedKills); t.winsAfterEntry += n(r.winsAfterEntry); t.lossesAfterEntry += n(r.lossesAfterEntry);
    t.clutchPts += n(r.c1v1) + 2 * n(r.c1v2) + 4 * n(r.c1v3) + 8 * n(r.c1v4) + 16 * n(r.c1v5);   // BY
    t.lastAlive += n(r.lastAlive); t.timeAlive += n(r.timeAlive); t.lost1v1 += n(r.lost1v1); t.saves += n(r.saves);
    t.sniperKills += sniperKills(r); t.sniperMultis += n(r.sniperMultikills); t.sniperEntries += n(r.sniperEntries);
    t.utilKills += n(r.weapons?.['HE grenade']) + n(r.weapons?.['Molotov/Incendiary']);   // CK
    t.fa += n(r.flashAssists); t.blind += n(r.blindTime);
    t.swing += n(r.swingPR) * J;                         // real or estimated round swing
    if (r.rating != null) t.ratingW += r.rating * J;
    if (r.swingEstimated) t.estRounds += J;
    for (const w in r.weapons || {}) t.weapons[w] = (t.weapons[w] || 0) + r.weapons[w];
  }
  const { J, K, L, S, T } = t, cw = t.c1v1 + t.c1v2 + t.c1v3 + t.c1v4 + t.c1v5;
  Object.assign(t, {
    clutchesWon: cw, winRate: div(t.wins, t.wins + t.losses),
    kd: div(K, L), kpr: div(K, J), dpr: div(L, J), apr: div(t.M, J), adr: div(t.U, J), hs: div(t.W, K), kast: div(t.Y, J),
    mpr: div(t.k5 + t.k4 + t.k3 + t.k2, J), roundSwing: div(t.swing, J), rating: div(t.ratingW, J), provisional: t.estRounds > 0,
    kprw: div(t.krw, S), oneplusPct: div(t.oneplus, J), multiPct: div(t.multi, J),               // BD BG BK
    tdPR: div(t.deathsTraded, J), tdPct: div(t.deathsTraded, L), fdTradedPct: div(t.fdTraded, t.fd),   // BS BT BX
    supportPct: div(t.support, J), tradesPR: div(t.trades, J), tradesPct: div(t.trades, K),       // CB CJ CK
    assistedPct: div(t.assisted, K), dmgPerKill: div(t.U, K),                                      // CN CQ
    okpr: div(t.fk, J), odpr: div(t.fd, J), openAttempts: div(t.fk + t.fd, J), openSuccess: div(t.fk, t.fk + t.fd),   // CY DA DC DE
    fkWonPct: div(t.winsAfterEntry, S), winAfterOpening: div(t.winsAfterEntry, t.winsAfterEntry + t.lossesAfterEntry), // DI DJ
    clutchPPR: div(t.clutchPts, J), lastAlivePct: div(t.lastAlive, J), timeAlivePR: div(t.timeAlive, J),   // DY EA ED
    oneOnOneWin: div(cw, cw + t.lost1v1), savesPerLoss: div(t.saves, T),                                    // EF EI
    sniperKPR: div(t.sniperKills, J), sniperPct: div(t.sniperKills, K), sniperMultiPR: div(t.sniperMultis, J), sniperEntryPR: div(t.sniperEntries, J),
    udPR: div(t.ud, J), utilKillsPer100: J ? t.utilKills / J * 100 : null, faPR: div(t.fa, J), blindPR: div(t.blind, J),
  });
  return t;
}

// ---- attributes ---------------------------------------------------------------------
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const sd = (a, sample) => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - (sample ? 1 : 0))); };
const sum = (P, k) => P.reduce((s, p) => s + p[k], 0);

export const ATTRIBUTES = ['Firepower', 'Entrying', 'Trading', 'Opening', 'Clutching', 'Sniping', 'Utility'];

/** pool: Map(player -> agg). ratingOf(player) -> rating used inside Firepower.
 *  Returns Map(player -> {Firepower: 0-100, ...}). */
export function attributes(pool, ratingOf) {
  const ids = [...pool.keys()], P = ids.map(id => pool.get(id));
  if (!P.length) return new Map();
  // pull toward the pool average: (x + 20 * poolRate) / (n + 20)
  const shr = (x, nn, poolRate, scale = 1) => (x + 20 * poolRate) / (nn + 20) * scale;
  const rL = sum(P, 'deathsTraded') / sum(P, 'L'), rBW = sum(P, 'fdTraded') / sum(P, 'fd'), rJ = sum(P, 'support') / sum(P, 'J');
  const rTK = sum(P, 'trades') / sum(P, 'K'), rAK = sum(P, 'assisted') / sum(P, 'K'), rDK = sum(P, 'U') / sum(P, 'K');
  const rOp = sum(P, 'fk') / (sum(P, 'fk') + sum(P, 'fd'));
  const rWa = sum(P, 'winsAfterEntry') / (sum(P, 'winsAfterEntry') + sum(P, 'lossesAfterEntry'));
  const rCl = sum(P, 'clutchesWon') / (sum(P, 'clutchesWon') + sum(P, 'lost1v1'));
  const rSn = sum(P, 'sniperKills') / sum(P, 'K'), rUk = sum(P, 'utilKills') / sum(P, 'J');
  const m = P.map((p, i) => ({
    BB: p.kpr, BD: p.kprw, BE: p.adr, BH: p.oneplusPct * 100, BI: ratingOf(ids[i]), BL: p.multiPct * 100,
    BS: p.tdPR, BU: shr(p.deathsTraded, p.L, rL, 100), BY: shr(p.fdTraded, p.fd, rBW, 100), BZ: p.apr, CC: shr(p.support, p.J, rJ, 100),
    CJ: p.tradesPR, CL: shr(p.trades, p.K, rTK, 100), CO: shr(p.assisted, p.K, rAK, 100), CV: shr(p.U, p.K, rDK),
    CY: p.okpr, DA: p.odpr, DC: p.openAttempts, DF: shr(p.fk, p.fk + p.fd, rOp),
    DK: shr(p.winsAfterEntry, p.winsAfterEntry + p.lossesAfterEntry, rWa),
    DY: p.clutchPPR, EA: p.lastAlivePct, ED: p.timeAlivePR, EG: shr(p.clutchesWon, p.clutchesWon + p.lost1v1, rCl), EI: p.savesPerLoss,
    EQ: p.sniperKPR, ES: shr(p.sniperKills, p.K, rSn), EU: p.sniperMultiPR, EW: p.sniperEntryPR,
    FE: p.udPR, FB: shr(p.utilKills, p.J, rUk, 100), FI: p.faPR, FK: p.blindPR,
  }));
  const z = (k, sample = true, invert = false) => {
    const vals = m.map(x => (x[k] == null || !isFinite(x[k]) ? 0 : x[k])), mu = mean(vals), s = sd(vals, sample);
    return vals.map(v => (s ? (invert ? mu - v : v - mu) / s : 0));
  };
  const avgZ = (keys, sample = true, weights) => {
    const Z = keys.map(k => (Array.isArray(k) ? z(k[0], sample, true) : z(k, sample)));
    return ids.map((_, i) => (weights ? Z.reduce((s, zz, j) => s + zz[i] * weights[j], 0) : mean(Z.map(zz => zz[i]))));
  };
  const score = arr => arr.map(v => Math.max(0, Math.min(100, Math.round(30 * v + 50))));
  const A = {
    Firepower: score(avgZ(['BB', 'BD', 'BE', 'BH', 'BI', 'BL'], false)),
    Entrying: score(avgZ(['BS', 'BU', 'BY', 'BZ', 'CC'])),
    Trading: score(avgZ(['CJ', 'CL', 'CO', 'CV'])),
    Opening: score(avgZ(['CY', ['DA'], 'DC', 'DF', 'DK'])),
    Clutching: score(avgZ(['DY', 'EA', 'ED', 'EG', 'EI'], true, [0.5, 0.125, 0.125, 0.125, 0.125])),
    Sniping: score(avgZ(['EQ', 'ES', 'EU', 'EW'])),
    Utility: score(avgZ(['FE', 'FB', 'FI', 'FK'])),
  };
  return new Map(ids.map((id, i) => [id, Object.fromEntries(ATTRIBUTES.map(a => [a, A[a][i]]))]));
}
