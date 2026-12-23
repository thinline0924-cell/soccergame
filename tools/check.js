// ルールの自動検査と、難しさの測定
import * as E from '../js/engine.js';
import { SITES, ORIGIN, PLACE } from '../js/data.js';
const N = +process.argv[2] || 600;
const assert = (c, m) => { if (!c) { console.error('失敗:', m); process.exit(1); } };
const bots = {
  何もしない: () => null,
  でたらめ: (G, R) => { const T = ['stadium', 'inv', ...SITES, ...G.squad.map(p => p.id)].flatMap(t => E.options(G, t).filter(o => !o.no).map(o => [t, o])); if (!T.length) return null; const [t, o] = T[Math.floor(R() * T.length)]; return [t, o.id, o.pick?.[0]]; },
  補強だけ: G => { const o = E.options(G, 'stadium')[0]; return o.no ? null : ['stadium', 'sign']; },
  考えて打つ: G => {
    const can = (t, id) => { const o = E.options(G, t).find(o => o.id === id); return o && !o.no; }, P = s => G.people[s];
    const best = p => ['buy', 'threat', 'favor'].filter(w => can(p.site || p.id, w)).map(w => [w, E.chance(G, p, w) - (w === 'threat' ? .15 : w === 'buy' ? .08 : 0)]).sort((a, b) => b[1] - a[1])[0];
    if (E.invHere(G)) for (const s of E.guess(G)) if (E.own(P(s)) && P(s).grudge > 40 && can(s, 'calm')) return [s, 'calm'];
    if (G.file.length > 2 && can('press', 'use')) return ['press', 'use'];
    if (G.file.length > 2 && can('police', 'use')) return ['police', 'use'];
    if (can('referee', 'use')) return ['referee', 'use'];
    const rf = P('referee'); if (rf.holder !== 'gone' && !E.own(rf) && !rf.pend) { if (!rf.known) return ['referee', 'probe']; const b = best(rf); if (b && b[1] > .4) return ['referee', b[0]]; }
    if (G.week < 8) for (const p of [...G.squad].sort((a, b) => b.skill - a.skill)) if (!E.own(p) && !p.pend && !p.out && can(p.id, 'favor')) return [p.id, 'favor'];
    if (can('hospital', 'use')) return ['hospital', 'use'];
    for (const s of ['referee', 'hospital', 'press', 'port', 'police']) { const p = P(s); if (p.holder === 'gone' || E.own(p) || p.pend) continue; if (!p.known && can(s, 'probe')) return [s, 'probe']; const b = best(p); if (b && b[1] > .5) return [s, b[0]]; }
    if (G.money < 40 && can('port', 'use')) return ['port', 'use'];
    if (G.money > 50 && can('stadium', 'sign')) return ['stadium', 'sign'];
    if (G.money > 40 && can('stadium', 'bribe')) return ['stadium', 'bribe'];
    for (const p of G.squad) { if (E.own(p) || p.pend || p.out) continue; if (can(p.id, 'favor') && G.money > 25) return [p.id, 'favor']; }
    for (const p of E.held(G)) if (p.grudge > 35 && can(p.site, 'calm')) return [p.site, 'calm'];
    return null;
  },
};
const sane = G => { assert(Number.isFinite(G.money) && G.hands >= 0, '資金か手数が壊れた'); for (const s of SITES) { const p = G.people[s]; assert(p.grudge >= 0 && p.grudge <= 110 && !(E.own(p) && !p.how), `${s}の状態 ${JSON.stringify(p)}`); } };
for (const [label, bot] of Object.entries(bots)) for (const o of Object.keys(ORIGIN)) {
  const c = { win: 0, fail: 0, arrest: 0, broke: 0 }; let scape = 0, file = 0, pts = 0, top = 0;
  for (let k = 0; k < N; k++) {
    let G = E.create(o, k * 7919 + 13, ['tip']), s = k + 1; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    while (!G.over) {
      G = JSON.parse(JSON.stringify(G));
      while (G.caught) { const h = E.held(G); if (!h.length) E.finish(G, 'arrest'); else { E.betray(G, h[0].site); scape++; } if (G.over) break; }
      if (G.over) break;
      for (let a; G.hands && !G.caught && (a = bot(G, R));) { const h = G.hands; E.act(G, ...a); assert(G.hands === h - 1, `手が減らない ${a}`); sane(G); }
      if (G.caught) continue;
      const M = E.kickoff(G); let last = 0;
      for (;;) { const e = E.step(G, M); assert(e.t >= last, '試合の時刻が戻った'); last = e.t; if (e.end) break; if (e.ask && E.question(G, M, e)) E.answer(G, M, e, e.ask === 'whistle' || label === 'でたらめ'); }
      E.settle(G, M); sane(G); if (!G.over && !G.caught) E.startWeek(G); else if (!G.over && G.week >= 10) continue; else if (!G.over) { while (G.caught) { const h = E.held(G); if (!h.length) E.finish(G, 'arrest'); else { E.betray(G, h[0].site); scape++; } if (G.over) break; } if (!G.over) E.startWeek(G); }
    }
    assert(G.table.reduce((a, t) => a + t.gf - t.ga, 0) === 0, '得失点が合わない'); assert(G.over.paper.head && G.over.paper.body.length, '一面が空');
    if (G.over.how === 'win' || G.over.how === 'fail') assert(G.results.length === 10 && G.table.every(t => t.w + t.d + t.l === 10), '試合数が合わない');
    pts += G.table[0].p; top += Math.max(...G.table.slice(1).map(t => t.p)); c[G.over.how]++; file += G.file.length;
  }
  const pc = n => String(Math.round(n / N * 100)).padStart(3) + '%';
  console.log(label.padEnd(6, '　'), ORIGIN[o].name.padEnd(6, '　'), `優勝${pc(c.win)} 届かず${pc(c.fail)} 逮捕${pc(c.arrest)} 破産${pc(c.broke)} 身代わり/回 ${(scape / N).toFixed(2)} 勝点${(pts / N).toFixed(1)} 他の最高${(top / N).toFixed(1)}`);
}
