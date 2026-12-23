// ルール。人もコンピューターも同じ命令 (apply) で進める。状態は保存と通信ができる値だけ。
import { SITES, CARD } from './cards.js';

export const WEEKS = 6, TURNS = 3, BASE = 3, HIDE = 2;
const ROUND = [[[0, 1], [2, 3]], [[2, 0], [3, 1]], [[0, 3], [1, 2]], [[1, 0], [3, 2]], [[0, 2], [1, 3]], [[3, 0], [2, 1]]];
const rnd = G => { let t = G.r = (G.r + 0x6D2B79F5) | 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const shuffle = (G, a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(G) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const card = (G, k) => ({ id: ++G.uid, k });
const pull = (a, id) => { const i = a.findIndex(c => c.id === id); return i < 0 ? null : a.splice(i, 1)[0]; };

export function create(seed) {
  const G = { v: 2, seed, r: seed | 0, uid: 0, week: 0, phase: '', turn: 0, order: [], seats: [], sites: {}, supply: [], market: [], inv: 'police', wait: [], match: null, over: null, log: [] };
  for (let s = 0; s < 4; s++) G.seats.push({ deck: shuffle(G, Object.entries(CARD).flatMap(([k, c]) => Array.from({ length: c.start || 0 }, () => card(G, k)))), hand: [], disc: [], hid: [], ready: false, bet: null, gain: 0, ev: 0, pts: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, dirty: 0, used: {} });
  for (const s of SITES) G.sites[s] = { n: [0, 0, 0, 0], own: null };
  G.supply = shuffle(G, Object.entries(CARD).flatMap(([k, c]) => Array.from({ length: c.n || 0 }, () => card(G, k))));
  G.market = G.supply.splice(0, 5); G.first = Math.floor(rnd(G) * 4);
  week(G, []);
  return G;
}

/* ---------- 誰の番か ---------- */
export const waiting = G => G.over ? [] : G.wait;
export const matches = G => ROUND[G.week - 1];
export const rival = (G, s) => { const m = matches(G).find(m => m.includes(s)); return m[0] === s ? m[1] : m[0]; };
export const ranking = G => [0, 1, 2, 3].sort((a, b) => G.seats[b].pts - G.seats[a].pts || G.seats[b].gf - G.seats[b].ga - G.seats[a].gf + G.seats[a].ga || G.seats[b].gf - G.seats[a].gf || a - b);
export const holds = (G, s, k) => G.sites[k].own === s;

// 座席 s から見える範囲だけを残した写し。他人の手札と伏せ札は枚数だけ
export function seen(G, s) {
  const V = structuredClone(G); V.r = 0; V.seed = 0; V.supply = V.supply.length;
  V.seats.forEach((p, i) => { p.deckN = p.deck.length; p.handN = p.hand.length; p.hidN = p.hid.length; p.deck = null; if (i !== s) { p.hand = null; p.hid = null; p.bet = null; } });
  return V;
}

/* ---------- 週 ---------- */
function week(G, ev) {
  G.week++; ev.push({ t: 'week', week: G.week });
  for (let s = 0; s < 4; s++) { const p = G.seats[s]; p.gain = 0; p.ready = false; p.bet = null; draw(G, p, holds(G, s, 'port') ? 6 : 5); }
  ev.push({ t: 'draw' });
  G.order = [0, 1, 2, 3].map(i => (G.first + G.week - 1 + i) % 4); G.turn = 0;
  const port = G.sites.port.own;
  if (port !== null) { G.phase = 'toss'; G.wait = [port]; } else city(G);
}
function draw(G, p, n) { while (n--) { if (!p.deck.length) { p.deck = shuffle(G, p.disc); p.disc = []; } if (!p.deck.length) return; p.hand.push(p.deck.pop()); } }
function city(G) { G.phase = 'city'; if (G.turn >= TURNS * 4) { G.phase = 'hide'; G.wait = [0, 1, 2, 3]; } else G.wait = [G.order[G.turn % 4]]; }

// 拠点を握る者。同数なら、先に握っていた者
function claim(S) { const m = Math.max(...S.n); if (!m) { S.own = null; return; } if (S.own !== null && S.n[S.own] === m) return; const t = S.n.filter(x => x === m).length; S.own = t === 1 ? S.n.indexOf(m) : null; }
const gain = (G, s, n, ev, why) => { if (!n) return; G.seats[s].gain += n; ev.push({ t: 'proof', seat: s, n, why }); };

// その札を街に出せるか
export function canPlay(G, s, c, site, aim) {
  const p = G.seats[s], d = CARD[c.k];
  if (c.k === 'hush') return p.ev + p.gain > 0;
  if (c.k === 'scape') return p.ev + p.gain > 0 && (aim === undefined || aim !== s && aim >= 0 && aim < 4);
  return d.put !== null && (site === undefined || !!G.sites[site]);
}
function dropProof(p) { // 手札、これから増える分、捨て札、山札の順に1枚なくす
  const from = a => { const i = a.findIndex(c => c.k === 'proof'); return i < 0 ? null : a.splice(i, 1)[0]; };
  const c = from(p.hand); if (c) { p.ev--; return true; }
  if (p.gain) { p.gain--; return true; }
  if (from(p.disc) || from(p.deck)) { p.ev--; return true; }
  return false;
}

export function apply(G, s, cmd) {
  const ev = [], p = G.seats[s], no = m => { throw new Error(m); };
  if (!G.wait.includes(s)) no('番ではない');
  if (G.phase === 'toss') { const c = pull(p.hand, cmd.card) || no('手札にない'); p.disc.push(c); ev.push({ t: 'toss', seat: s }); city(G); return ev; }
  if (G.phase === 'city') {
    if (cmd.t === 'play') {
      const c = p.hand.find(c => c.id === cmd.card) || no('手札にない'), d = CARD[c.k], S = G.sites[cmd.site];
      if (!canPlay(G, s, c, d.free ? undefined : cmd.site ?? 'x', cmd.aim)) no('出せない札');
      if (d.aim && cmd.aim === undefined) no('相手が決まっていない');
      pull(p.hand, c.id); p.used[c.k] = (p.used[c.k] || 0) + 1;
      const e = { t: 'play', seat: s, k: c.k, site: d.free ? null : cmd.site, aim: d.aim ? cmd.aim : null, cut: [] }; ev.push(e);
      if (c.k === 'hush') dropProof(p); else p.disc.push(c);
      if (c.k === 'scape') { dropProof(p); give(G, cmd.aim, 1); }
      if (S && !d.free) {
        const cut = (i, n) => { n = Math.min(n, S.n[i]); if (n) { S.n[i] -= n; e.cut.push([i, n]); } };
        if (c.k === 'photo') { let b = -1; S.n.forEach((n, i) => { if (i !== s && n && (b < 0 || n > S.n[b] || n === S.n[b] && i === S.own)) b = i; }); if (b >= 0) cut(b, 1); }
        if (c.k === 'crash') S.n.forEach((n, i) => i !== s && cut(i, n));
        if (c.k === 'kill' && S.own !== null && S.own !== s) cut(S.own, 99);
        S.n[s] += d.put; const was = S.own; claim(S); if (was !== S.own) ev.push({ t: 'own', site: cmd.site, seat: S.own, was });
      }
      if (d.ev) { p.dirty += d.ev; gain(G, s, d.ev, ev, c.k); }
      note(G, s, c.k, cmd.site, cmd.aim);
    } else ev.push({ t: 'pass', seat: s });
    G.turn++; city(G); return ev;
  }
  if (G.phase === 'hide') {
    const ids = [...new Set(cmd.cards || [])]; if (ids.length > HIDE) no('2枚まで');
    for (const id of ids) { const c = p.hand.find(c => c.id === id) || no('手札にない'); if (c.k === 'proof' || c.k === 'kill') no('伏せられない札'); }
    if (holds(G, s, 'casino') && cmd.bet != null) { if (!matches(G).find(m => !m.includes(s)).includes(cmd.bet)) no('その試合には賭けられない'); p.bet = cmd.bet; }
    p.hid = ids.map(id => pull(p.hand, id)); p.ready = true; G.wait = G.wait.filter(x => x !== s); ev.push({ t: 'hide', seat: s, n: ids.length });
    if (!G.wait.length) saturday(G, ev);
    return ev;
  }
  if (G.phase === 'inv') { if (!G.sites[cmd.site] || cmd.site === G.inv) no('そこへは動かせない'); move(G, cmd.site, ev, s); return ev; }
  if (G.phase === 'blame') { if (cmd.seat != null) { if (cmd.seat === s || !G.seats[cmd.seat]) no('回せない'); p.gain--; G.seats[cmd.seat].gain++; ev.push({ t: 'blame', seat: s, to: cmd.seat }); note(G, s, 'blame', null, cmd.seat); } clean(G, ev); return ev; }
  if (G.phase === 'draft') {
    const c = G.market.splice(cmd.i, 1)[0] || no('その札はない'); p.disc.push(c); ev.push({ t: 'take', seat: s, k: c.k, i: cmd.i });
    G.wait = [G.pick.shift()]; if (G.wait[0] === undefined) { while (G.market.length < 5 && G.supply.length) G.market.push(G.supply.pop()); week(G, ev); }
    return ev;
  }
  no('進められない');
}
const give = (G, s, n) => { const p = G.seats[s]; for (let i = 0; i < n; i++) p.disc.push(card(G, 'proof')); p.ev += n; };
const note = (G, seat, k, site = null, aim = null) => G.log.push({ week: G.week, seat, k, site, aim });

/* ---------- 試合 ---------- */
const might = (G, s, k) => k === 'whistle' && holds(G, s, 'referee') ? 7 : CARD[k].pow || 0;
const worth = (G, s, c) => might(G, s, c.k) + ({ photo: 2.5, mole: 3, chart: 1.5, accuse: 1, lose: 1 }[c.k] || 0);
// 二人の伏せ札から結果を出す。steps は画面でめくる順
export function duel(G, a, b, ca, cb) {
  const side = [a, b], C = [ca, cb].map((cs, i) => cs.map(c => ({ id: c.id, k: c.k, by: side[i], off: null, val: might(G, side[i], c.k) }))), steps = [];
  const live = i => C[i].filter(c => !c.off), top = (i, f = () => true) => live(i).filter(f).sort((x, y) => worth(G, side[i], y) - worth(G, side[i], x) || x.id - y.id)[0];
  const shots = [0, 1].map(i => live(i).filter(c => c.k === 'photo').length);
  for (const i of [0, 1]) for (let n = 0; n < shots[i]; n++) { const t = top(1 - i, c => c.k !== 'photo'); if (t) { t.off = 'photo'; steps.push({ k: 'photo', side: i, id: t.id }); } }
  const moles = [0, 1].map(i => live(i).find(c => c.k === 'mole'));
  if (moles[0] && moles[1]) steps.push({ k: 'mole', side: -1 });
  else for (const i of [0, 1]) if (moles[i]) {
    const theirs = top(1 - i); if (!theirs) continue;
    const mine = live(i).filter(c => c !== moles[i]).sort((x, y) => x.val - y.val)[0] || moles[i];
    C[i][C[i].indexOf(mine)] = theirs; C[1 - i][C[1 - i].indexOf(theirs)] = mine; theirs.val = might(G, side[i], theirs.k); mine.val = might(G, side[1 - i], mine.k);
    steps.push({ k: 'mole', side: i, got: theirs.id, gave: mine.id });
  }
  for (const i of [0, 1]) for (const c of live(i)) if (c.k === 'chart') { const t = live(1 - i).filter(c => c.val > 0).sort((x, y) => y.val - x.val)[0]; if (t) { t.val = 0; steps.push({ k: 'chart', side: i, id: t.id }); } }
  const proof = [0, 0];
  for (const i of [0, 1]) if (live(i).some(c => c.k === 'accuse') && [ca, cb][1 - i].some(c => CARD[c.k].ev)) { proof[1 - i] += 2; steps.push({ k: 'accuse', side: i }); }
  const sum = [0, 1].map(i => Math.max(0, BASE - (holds(G, side[1 - i], 'hospital') ? 1 : 0) + live(i).reduce((s, c) => s + c.val, 0)));
  let d = sum[0] - sum[1], ref = false;
  if (!d) for (const i of [0, 1]) if (holds(G, side[i], 'referee')) { d = i ? -1 : 1; ref = true; }
  const fall = [0, 1].map(i => live(i).some(c => c.k === 'lose') && (i ? d > 0 : d < 0));
  return { a, b, cards: C, orig: [ca, cb].map(cs => cs.map(c => ({ id: c.id, k: c.k }))), steps, sum, win: d > 0 ? a : d < 0 ? b : null, diff: Math.abs(d), ref, proof, fall };
}
function saturday(G, ev) {
  const res = matches(G).map(([a, b]) => {
    const r = duel(G, a, b, G.seats[a].hid, G.seats[b].hid), low = Math.floor(rnd(G) * 2.4), hi = low + Math.min(5, Math.ceil(r.diff / 1.6));
    r.goals = r.win === null ? [low, low] : r.win === a ? [hi, low] : [low, hi];
    [[a, 0], [b, 1]].forEach(([s, i]) => { const p = G.seats[s], x = r.goals[i], y = r.goals[1 - i]; p.gf += x; p.ga += y; if (x > y) { p.w++; p.pts += 3; } else if (x === y) { p.d++; p.pts++; } else p.l++; });
    return r;
  });
  G.match = res; ev.push({ t: 'match', res });
  for (const r of res) [r.a, r.b].forEach((s, i) => {
    const p = G.seats[s];
    for (const c of p.hid) { p.used[c.k] = (p.used[c.k] || 0) + 1; if (CARD[c.k].ev) { p.dirty += CARD[c.k].ev; gain(G, s, CARD[c.k].ev, ev, c.k); note(G, s, c.k); } if (c.k === 'accuse' && r.proof[1 - i]) note(G, s, 'accuse', null, i ? r.a : r.b); }
    gain(G, s, r.proof[i], ev, 'accuse');
    if (r.fall[i]) { p.pts += 2; ev.push({ t: 'fall', seat: s }); }
    p.disc.push(...p.hid, ...p.hand); p.hid = []; p.hand = [];
  });
  for (let s = 0; s < 4; s++) { const p = G.seats[s]; if (p.bet !== null) { const m = res.find(r => r.a !== s && r.b !== s), hit = m.win === p.bet; if (hit) p.pts++; ev.push({ t: 'bet', seat: s, on: p.bet, hit }); } }
  const po = G.sites.police.own;
  if (po !== null) { G.phase = 'inv'; G.wait = [po]; return; }
  const open = SITES.filter(k => k !== G.inv), sum = k => G.sites[k].n.reduce((a, b) => a + b, 0), m = Math.max(...open.map(sum)), c = open.filter(k => sum(k) === m);
  move(G, c[Math.floor(rnd(G) * c.length)], ev, null);
}
function move(G, site, ev, by) {
  G.inv = site; ev.push({ t: 'inv', site, by }); const o = G.sites[site].own; if (o !== null) gain(G, o, 1, ev, 'inv');
  const pr = G.sites.press.own; if (pr !== null && G.seats[pr].gain > 0) { G.phase = 'blame'; G.wait = [pr]; } else clean(G, ev);
}
function clean(G, ev) {
  G.seats.forEach((p, s) => { give(G, s, p.gain); p.gain = 0; });
  if (G.week >= WEEKS) return trial(G, ev);
  for (const k of SITES) { const S = G.sites[k]; S.n = S.n.map((n, i) => i === S.own ? 1 : 0); }
  ev.push({ t: 'clean' }); G.phase = 'draft'; G.pick = ranking(G).reverse(); G.wait = [G.pick.shift()];
}
function trial(G, ev) {
  const most = Math.max(...G.seats.map(p => p.ev)), rk = ranking(G), jail = most ? rk.find(s => G.seats[s].ev === most) : null, held = s => SITES.filter(k => holds(G, s, k)).length;
  const left = rk.filter(s => s !== jail).sort((a, b) => G.seats[b].pts - G.seats[a].pts || held(b) - held(a) || rk.indexOf(a) - rk.indexOf(b));
  G.over = { jail, win: left[0], rank: [...left, ...(jail === null ? [] : [jail])] }; G.phase = 'over'; G.wait = []; ev.push({ t: 'trial', ...G.over });
}
