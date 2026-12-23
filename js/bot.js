// コンピューターのオーナー。seen() で得た、自分に見える情報だけで命令を決める。
import { SITES, CARD } from './cards.js';
import { canPlay, rival, matches, ranking, holds, WEEKS } from './engine.js';
const STYLE = { bold: { dirt: .8, fight: 1.15, noise: .5 }, careful: { dirt: 1.5, fight: .95, noise: .4 }, sly: { dirt: 1.05, fight: 1, noise: .8 } };
const SITE = { referee: 2.6, hospital: 3, press: 2.4, police: 2.2, casino: 2, port: 2.4 };
const total = p => p.ev + p.gain;

// 証拠1枚の重さ。最多に近いほど、終盤ほど重い
function load(V, s) { const mine = total(V.seats[s]), top = Math.max(...V.seats.filter((_, i) => i !== s).map(total)); return (mine + 1 > top ? 2.3 : mine + 2 > top ? 1.5 : .8) * (.7 + V.week / WEEKS * .7); }
const power = (V, s, k, foe) => ({ photo: 2.6, mole: 3, chart: 4, accuse: 2 + Math.min(2.5, foe.dirty * .35), lose: ranking(V).indexOf(s) > 1 ? 4.2 : 1.5, whistle: holds(V, s, 'referee') ? 7 : 5 }[k] ?? CARD[k].pow ?? -9);

export function decide(V, s, nature = 'sly', rand = Math.random) {
  const T = STYLE[nature], me = V.seats[s], L = load(V, s) * T.dirt, foe = V.seats[rival(V, s)], z = () => (rand() - .5) * T.noise;
  const fit = c => power(V, s, c.k, foe) * T.fight - (CARD[c.k].ev || 0) * L;
  if (V.phase === 'toss') return { card: [...me.hand].sort((a, b) => keep(a) - keep(b))[0].id };
  function keep(c) { return c.k === 'proof' ? -5 : Math.max(fit(c), (CARD[c.k].put || 0) * 1.2 - CARD[c.k].ev * L) + z(); }
  if (V.phase === 'city') {
    const left = Math.ceil((12 - V.turn) / 4), best = { v: .15, cmd: { t: 'pass' } }, tryIt = (v, cmd) => { v += z(); if (v > best.v) { best.v = v; best.cmd = cmd; } };
    const hands = me.hand.filter(c => c.k !== 'proof'), pair = cs => cs.filter(c => c.k !== 'kill').map(fit).sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a + Math.max(0, b), 0), all = pair(hands);
    const seenK = new Set();
    for (const c of hands) {
      if (seenK.has(c.k)) continue; seenK.add(c.k);
      const d = CARD[c.k], cost = (all - pair(hands.filter(x => x !== c))) * .8 + d.ev * L;
      if (c.k === 'hush') { if (canPlay(V, s, c)) tryIt(L * 1.4 - cost, { t: 'play', card: c.id }); continue; }
      if (c.k === 'scape') { if (canPlay(V, s, c)) { const aim = [0, 1, 2, 3].filter(i => i !== s).sort((a, b) => V.seats[b].pts * .5 + total(V.seats[b]) - V.seats[a].pts * .5 - total(V.seats[a]))[0]; tryIt(L * 1.8 - cost, { t: 'play', card: c.id, aim }); } continue; }
      if (d.put === null) continue;
      for (const k of SITES) {
        const S = V.sites[k], n = [...S.n];
        if (c.k === 'photo') { let b = -1; n.forEach((x, i) => { if (i !== s && x && (b < 0 || x > n[b])) b = i; }); if (b >= 0) n[b]--; }
        if (c.k === 'crash') n.forEach((_, i) => { if (i !== s) n[i] = 0; }); if (c.k === 'kill' && S.own !== null && S.own !== s) n[S.own] = 0;
        n[s] += d.put; const m = Math.max(...n.filter((_, i) => i !== s)), lead = n[s] - m, had = S.own === s, wins = lead > 0 || had && lead === 0;
        let w = SITE[k]; if (k === 'press' && me.gain) w += 1; if (k === V.inv) w -= .2; if (S.own === rival(V, s) && (k === 'hospital' || k === 'referee')) w += 1;
        const before = S.n[s] - Math.max(...S.n.filter((_, i) => i !== s)), sure = x => 1 / (1 + Math.exp(-(x - (left - 1) * .9) * .9));
        tryIt(w * ((wins ? sure(lead) : .12) - (had ? sure(before) : 0)) * 1.25 - cost, { t: 'play', card: c.id, site: k });
      }
    }
    return best.cmd;
  }
  if (V.phase === 'hide') {
    const cs = me.hand.filter(c => c.k !== 'proof' && c.k !== 'kill').map(c => [fit(c) + z(), c]).filter(x => x[0] > .2).sort((a, b) => b[0] - a[0]).slice(0, 2).map(x => x[1].id);
    const m = matches(V).find(m => !m.includes(s)), form = i => V.seats[i].pts + V.seats[i].gf * .2 + V.seats[i].handN * .8 + (holds(V, i, 'hospital') ? 2 : 0) + (holds(V, i, 'referee') ? 2 : 0) + rand() * 2;
    return { t: 'hide', cards: cs, bet: holds(V, s, 'casino') ? (form(m[0]) > form(m[1]) ? m[0] : m[1]) : null };
  }
  const threat = i => total(V.seats[i]) * 1.2 + V.seats[i].pts * .5;
  if (V.phase === 'inv') return { site: SITES.filter(k => k !== V.inv).map(k => [V.sites[k].own === null ? 0 : V.sites[k].own === s ? -9 : threat(V.sites[k].own) + 1 + z(), k]).sort((a, b) => b[0] - a[0])[0][1] };
  if (V.phase === 'blame') return { seat: [0, 1, 2, 3].filter(i => i !== s).sort((a, b) => threat(b) - threat(a))[0] };
  if (V.phase === 'draft') {
    const last = ranking(V).indexOf(s) > 1, W = { star: 4.6, whistle: 4.8 - L * .5, chart: 4 - L * .5, mole: 3.2 - L * .5, crash: 5 - L, kill: 5 - L * 1.1, accuse: 3.4, hush: 1 + Math.min(3.5, me.ev * .9), scape: 1 + Math.min(3.8, me.ev), lose: last ? 3.8 : 1 };
    return { i: V.market.map((c, i) => [W[c.k] + z() * 2, i]).sort((a, b) => b[0] - a[0])[0][1] };
  }
}
