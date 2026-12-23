// 自動対戦でルールの矛盾を探し、札と性格の強さを測る
import * as E from '../js/engine.js';
import { decide } from '../js/bot.js';
import { SITES, CARD } from '../js/cards.js';
const N = +process.argv[2] || 1000, ok = (c, m) => { if (!c) { console.error('失敗:', m); process.exit(1); } };
const proofs = p => [...p.deck, ...p.hand, ...p.disc, ...p.hid].filter(c => c.k === 'proof').length;
const mix = [['bold', 'careful', 'sly', 'rand'], ['careful', 'sly', 'rand', 'bold'], ['sly', 'rand', 'bold', 'careful'], ['rand', 'bold', 'careful', 'sly']];
const T = {}, C = {}, seatWin = [0, 0, 0, 0], own = Object.fromEntries(SITES.map(k => [k, 0])); let cmds = 0, evs = 0, flip = 0, winEv = 0, draws = 0, games = 0, topEv = 0;
const randomCmd = (V, s, R) => {
  const h = V.seats[s].hand, pick = a => a[Math.floor(R() * a.length)];
  if (V.phase === 'toss') return { card: pick(h).id };
  if (V.phase === 'city') { const c = pick(h); return c && E.canPlay(V, s, c, 'port') ? { t: 'play', card: c.id, site: pick(SITES), aim: (s + 1 + Math.floor(R() * 3)) % 4 } : { t: 'pass' }; }
  if (V.phase === 'hide') return { cards: h.filter(c => !['proof', 'kill'].includes(c.k)).slice(0, 2).map(c => c.id) };
  if (V.phase === 'inv') return { site: pick(SITES.filter(k => k !== V.inv)) };
  if (V.phase === 'blame') return { seat: (s + 1) % 4 };
  return { i: Math.floor(R() * V.market.length) };
};
for (let g = 0; g < N; g++) {
  let G = E.create(g * 7919 + 5), q = g + 1; const R = () => (q = q * 16807 % 2147483647) / 2147483647, who = mix[g % 4]; let guard = 0;
  while (!G.over) {
    const s = E.waiting(G)[0]; ok(s !== undefined && ++guard < 300, '進まなくなった ' + G.phase);
    const V = E.seen(G, s); ok(V.seats.every((p, i) => p.deck === null && (i === s || !p.hand && !p.hid)), '他人の手札が見えている');
    if (g % 5 === 0) G = JSON.parse(JSON.stringify(G));
    const hadWeek = G.week; E.apply(G, s, who[s] === 'rand' ? randomCmd(V, s, R) : decide(V, s, who[s], R)); cmds++;
    G.seats.forEach((p, i) => ok(proofs(p) === p.ev && p.gain >= 0, `証拠の枚数が合わない 席${i} ${proofs(p)} ${p.ev}`)); for (const k of SITES) { ok(G.sites[k].n.every(n => n >= 0), '駒が負'); if (G.phase === 'hide' && G.wait.length === 4 && G.sites[k].own !== null) own[k]++; }
    if (G.week !== hadWeek) for (const r of G.match) { games++; if (r.win === null) draws++; }
  }
  ok(G.seats.reduce((a, p) => a + p.gf - p.ga, 0) === 0 && G.seats.every(p => p.w + p.d + p.l === 6), '戦績が合わない');
  const raw = E.ranking(G)[0]; if (raw === G.over.jail) flip++; seatWin[G.over.win]++; evs += G.seats.reduce((a, p) => a + p.ev, 0) / 4; winEv += G.seats[G.over.win].ev; topEv += Math.max(...G.seats.map(p => p.ev));
  G.seats.forEach((p, s) => { const t = T[who[s]] ??= { win: 0, jail: 0, pts: 0, ev: 0 }; t.win += G.over.win === s; t.jail += G.over.jail === s; t.pts += p.pts; t.ev += p.ev; for (const k in p.used) if (who[s] !== 'rand') { const c = C[k] ??= [0, 0, 0]; c[0]++; c[1] += G.over.win === s; c[2] += p.used[k]; } });
}
const pc = x => (x * 100).toFixed(0).padStart(3) + '%';
for (const k in T) console.log(k.padEnd(8), '優勝', pc(T[k].win / N), '逮捕', pc(T[k].jail / N), '勝点', (T[k].pts / N).toFixed(1), '証拠', (T[k].ev / N).toFixed(1));
console.log('席ごとの優勝', seatWin.map(x => pc(x / N)).join(' '), '| 裁判で首位が入れ替わる', pc(flip / N), '| 証拠 平均', (evs / N).toFixed(1), '最多', (topEv / N).toFixed(1), '優勝者', (winEv / N).toFixed(1), '| 引き分け', pc(draws / games), '| 命令/回', (cmds / N).toFixed(0));
console.log('札を使った席の優勝率(使った回数):', Object.entries(C).sort((a, b) => b[1][1] / b[1][0] - a[1][1] / a[1][0]).map(([k, c]) => `${CARD[k].name}${pc(c[1] / c[0])}(${(c[2] / N).toFixed(1)})`).join(' '));
