// ゲームのルール。画面には触れない。状態 G はそのまま保存できる値だけで持つ。
import { SITES, NAMES, PLACE, NATURE, SAY, AFFAIR, POS, CLUBS, RIVAL, ME, GRUDGE } from './data.js';

export const WEEKS = 10, HANDS = 3, PAGES = 4;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const rnd = G => { let t = G.r = (G.r + 0x6D2B79F5) | 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hit = (G, p) => rnd(G) < p, pick = (G, a) => a[Math.floor(rnd(G) * a.length)];
const shuffle = (G, a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(G) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const poisson = (G, l) => { let k = 0, p = 1; const e = Math.exp(-l); do { k++; p *= rnd(G); } while (p > e); return k - 1; };
const name = G => { if (!G.names.length) G.names = shuffle(G, NAMES); return G.names.pop(); };
const log = (G, k, w, bad, nice) => G.log.push({ week: G.week, k, w, bad, nice });
const news = (G, text, at = null, tone = '') => G.news.push({ text, at, tone });
const page = (G, text) => { G.file.push({ week: G.week, text }); };

export const own = p => p.holder === 'own';
export const full = p => p.pos ? `${p.pos} ${p.name}` : `${PLACE[p.site].job} ${p.name}`;
export const mood = p => GRUDGE.find(g => p.grudge < g[0])[1];
export const held = G => SITES.map(s => G.people[s]).filter(own);

const person = (G, site) => ({ site, name: name(G), nature: pick(G, Object.keys(NATURE)), weak: pick(G, PLACE[site].weak), known: G.origin === 'writer', holder: '', how: '', grudge: 0, trace: 0, used: false, pend: false, left: 0, killed: false });

/* ---------- 開始 ---------- */
export function create(origin, seed, tricks = []) {
  const G = { v: 1, seed, r: seed | 0, origin, tricks, week: 0, hands: HANDS, money: 80, names: [], people: {}, squad: [], sign: 0, table: [], rounds: [], news: [], log: [], file: [], results: [], prep: null, inv: null, over: null, caught: false, kills: 0, bets: 0 };
  for (const s of SITES) G.people[s] = person(G, s);
  const affairs = shuffle(G, Object.keys(AFFAIR));
  G.squad = POS.map((pos, i) => ({ id: 'p' + i, pos, name: name(G), skill: [2, 3, 3, 4, 3][i] + (hit(G, .3) ? 1 : 0) - (hit(G, .3) ? 1 : 0), affair: affairs[i], nature: pick(G, Object.keys(NATURE)), known: origin === 'writer', holder: '', how: '', grudge: 0, trace: 0, used: false, pend: false, out: 0 }));
  const o = shuffle(G, CLUBS), st = shuffle(G, [47, 51, 55, 60]);
  G.table = [{ name: ME, me: true }, ...o.map((n, i) => ({ name: n, str: st[i] })), { name: RIVAL, str: 64, rival: true }].map(t => ({ ...t, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 }));
  // 総当たり2回。最終節は必ず首位クラブと当たる
  const ring = [1, 2, 3, 4, 5], first = [];
  for (let r = 0; r < 5; r++) { const a = [0, ...ring.slice(r), ...ring.slice(0, r)]; first.push([[a[0], a[5]], [a[1], a[4]], [a[2], a[3]]].map(m => r % 2 ? [m[1], m[0]] : m)); }
  first.push(...first.splice(0, first.findIndex(r => r[0].includes(5)) + 1));
  G.rounds = [...first, ...first.map(r => r.map(([a, b]) => [b, a]))];
  const take = pick(G, SITES.filter(s => !(origin === 'whistle' && s === 'referee') && !(origin === 'docker' && s === 'port')));
  G.people[take].holder = 'rival';
  const grab = (s, how) => Object.assign(G.people[s], { holder: 'own', how, grudge: 8, known: true });
  if (origin === 'heir') G.money = 150;
  if (origin === 'writer') G.money = 40;
  if (origin === 'whistle') { grab('referee', 'favor'); page(G, '15年前の試合の映像'); }
  if (origin === 'docker') grab('port', 'favor');
  G.inv = { name: name(G), at: null, next: null, maybe: null, sure: false, arrive: origin === 'docker' ? 2 : 3, stall: false, no: 1 };
  startWeek(G);
  return G;
}

/* ---------- 強さと順位 ---------- */
export const strength = G => 34 + G.sign * 2.6 + G.squad.reduce((s, p) => s + (p.out ? 0 : p.holder === 'rival' ? -.6 : p.skill * 1.2 + (own(p) ? 2.2 : 0)), 0);
const power = (G, i) => i === 0 ? strength(G) : G.table[i].str + (G.table[i].rival ? SITES.filter(s => G.people[s].holder === 'rival').length * 1.3 : 0);
export const ranking = G => G.table.map((t, i) => ({ ...t, i, gd: t.gf - t.ga })).sort((a, b) => b.p - a.p || b.gd - a.gd || b.gf - a.gf || a.i - b.i);
export const rank = G => ranking(G).findIndex(t => t.me) + 1;
export const fixture = G => { const m = G.rounds[G.week - 1].find(m => m.includes(0)); return { home: m[0] === 0, i: m[0] === 0 ? m[1] : m[0] }; };
const rates = (G, a, b, home) => { const d = a - b + (home ? 2.5 : -2.5); return [1.3 * Math.exp(d / 21), 1.3 * Math.exp(-d / 21)]; };
const forecastOf = (la, lb) => { const P = (l, k) => { let v = Math.exp(-l); for (let i = 1; i <= k; i++) v *= l / i; return v; }; let w = 0, d = 0; for (let a = 0; a < 9; a++) for (let b = 0; b < 9; b++) { const q = P(la, a) * P(lb, b); if (a > b) w += q; else if (a === b) d += q; } return { win: w, draw: d, lose: 1 - w - d }; };
const myRates = G => { const f = fixture(G); return rates(G, strength(G), power(G, f.i) - G.prep.weaken, f.home); };
export const forecast = G => forecastOf(...myRates(G));
export const odds = (G, side) => Math.round(clamp(.9 / Math.max(.05, forecast(G)[side]), 1.15, 5) * 10) / 10;

/* ---------- 週の始まり ---------- */
export function startWeek(G) {
  G.week++; G.hands = HANDS; G.news = []; G.prep = { weaken: 0, whistle: false, bet: null, notes: [] };
  const all = [...SITES.map(s => G.people[s]), ...G.squad];
  for (const p of all) p.used = false;
  // 恩は、翌週に返ってくる
  for (const p of all) if (p.pend) {
    p.pend = false;
    if (p.holder === 'gone') continue;
    if (hit(G, chance(G, p, 'favor'))) { seize(G, p, 'favor'); news(G, `${full(p)}。${pick(G, SAY.favor)}`, p.site, 'good'); }
    else news(G, `${full(p)}。${pick(G, SAY.favorNo)}`, p.site);
  }
  if (G.week === 1) news(G, `来たばかりのあなたに、街の目は冷たい。${WEEKS}週後に首位でなければ、クラブは売られる。`);
  for (const s of SITES) {
    const p = G.people[s];
    if (p.holder === 'gone') { if (--p.left <= 0) { G.people[s] = person(G, s); const q = G.people[s]; if (hit(G, .25) && rivals(G) < 3) q.holder = 'rival'; news(G, `${PLACE[s].name}に後任。${full(q)}。`, s, q.holder === 'rival' ? 'bad' : ''); } continue; }
    if (!own(p)) continue;
    p.grudge = clamp(p.grudge + { buy: 3, threat: 6, favor: 1 }[p.how] * (p.nature === 'loyal' ? .5 : p.nature === 'proud' ? 1.5 : 1), 0, 100);
    if (hit(G, (p.grudge - 55) / 110)) { // 裏切り
      p.holder = 'rival'; p.how = ''; page(G, `${full(p)}の密告`); news(G, `${full(p)}が、モンテクラロ側についた。手土産は、あなたの話だった。`, s, 'bad');
      log(G, 'betray', 6, `${full(p)}は、恨みからすべてを明かした。`, `${full(p)}は、一身上の都合で職を離れた。`);
    }
  }
  if (G.week > 1) { squadWeek(G); rivalWeek(G); investigate(G); }
  if (G.file.length >= PAGES) G.caught = true;
  return G;
}
const rivals = G => SITES.filter(s => G.people[s].holder === 'rival').length;

function squadWeek(G) {
  for (const p of G.squad) {
    if (p.out) { p.out--; if (!p.out) news(G, `${full(p)}が練習に戻った。`, 'stadium', 'good'); continue; }
    if (own(p)) { p.grudge = clamp(p.grudge + (p.how === 'threat' ? 6 : 2), 0, 100); if (p.grudge > 75 && hit(G, .4)) { p.holder = ''; p.how = ''; news(G, `${full(p)}が、もう指示は聞かないと言っている。`, 'stadium', 'bad'); } continue; }
    if (!p.holder && hit(G, .1)) { p.out = 1; news(G, `${full(p)}。${AFFAIR[p.affair].text}`, 'stadium', 'bad'); }
  }
}

function rivalWeek(G) {
  for (const s of SITES) if (G.people[s].holder === 'rival' && hit(G, .28)) {
    const fit = G.squad.filter(p => !p.out);
    if (s === 'hospital' && fit.length) { const p = pick(G, fit); p.out = 1; news(G, `病院が${full(p)}に、出場を止める診断書を出した。`, s, 'bad'); }
    if (s === 'press') { page(G, '新聞の追及記事'); news(G, '一面に、あなたの金の出どころを問う記事。', s, 'bad'); }
    if (s === 'casino' || s === 'port') { G.money -= 8; news(G, `${PLACE[s].name}からの嫌がらせで、8万が消えた。`, s, 'bad'); }
  }
  if (!hit(G, .7)) return;
  const loose = SITES.map(s => G.people[s]).filter(p => own(p) && (p.grudge > 45 || p.nature === 'greedy' && p.how === 'buy' || p.nature === 'climber' && rank(G) > 3));
  const free = SITES.map(s => G.people[s]).filter(p => !p.holder && !p.pend);
  if (loose.length && hit(G, .45)) { const p = pick(G, loose); if (hit(G, .25 + p.grudge / 160)) { p.holder = 'rival'; p.how = ''; news(G, `${full(p)}が、モンテクラロの車で帰った。`, p.site, 'bad'); log(G, 'poach', 3, `${full(p)}は、より高い値をつけた側に移った。`, `${full(p)}が新たな立場に就いた。`); } else news(G, `モンテクラロが${full(p)}に声をかけた。今回は断ったらしい。`, p.site); return; }
  if (rivals(G) < 3 && free.length && hit(G, .5)) { const p = pick(G, free); p.holder = 'rival'; news(G, `${full(p)}が、モンテクラロのオーナーと食事をした。`, p.site, 'bad'); return; }
  const soft = G.squad.filter(p => !p.holder && !p.out);
  if (soft.length && hit(G, .3)) { const p = pick(G, soft); p.holder = 'rival'; news(G, `${full(p)}の車が新しくなった。買ったのは、モンテクラロらしい。`, 'stadium', 'bad'); }
}

/* ---------- 捜査官 ---------- */
export const invHere = G => G.inv.at !== null;
function plan(G) {
  const v = G.inv, c = SITES.filter(s => s !== v.at), w = c.map(s => { const p = G.people[s]; return .6 + p.trace * 1.6 + (own(p) ? .7 + p.grudge / 60 : 0) + (p.killed ? 2 : 0); });
  const draw = () => { let t = rnd(G) * w.reduce((a, b) => a + b, 0); for (let i = 0; i < c.length; i++) if ((t -= w[i]) <= 0) return i; return c.length - 1; };
  const a = draw(); v.next = c[a]; w[a] = 0; v.maybe = c[draw()]; v.sure = own(G.people.police) || G.origin === 'writer';
  v.order = hit(G, .5);
}
export const guess = G => G.inv.sure || !G.inv.maybe ? [G.inv.next] : G.inv.order ? [G.inv.next, G.inv.maybe] : [G.inv.maybe, G.inv.next];
function investigate(G) {
  const v = G.inv;
  if (v.at === null) {
    if (G.week < v.arrive) { if (G.week === v.arrive - 1) news(G, `首都の捜査官${v.name}が、来週この街に来る。`, null, 'bad'); return; }
    v.at = 'police'; news(G, `捜査官${v.name}が着任した。警察署に机を置いた。`, 'police', 'bad'); plan(G); return;
  }
  if (v.stall) { v.stall = false; news(G, `署長が書類を出し渋り、捜査官${v.name}は動けなかった。`, 'police', 'good'); plan(G); return; }
  v.at = v.next; const s = v.at, p = G.people[s], who = `捜査官${v.name}が${PLACE[s].name}へ。`;
  if (p.holder === 'gone') {
    if (p.killed) { p.killed = false; page(G, `${full(p)}の検死報告`); news(G, who + `${full(p)}の死に、事件性を見ている。`, s, 'bad'); }
    else news(G, who + '机は空だった。行き先を知る者はいない。', s, 'good');
  } else if (own(p) && hit(G, .12 + p.grudge / 105 + NATURE[p.nature].crack - (p.how === 'favor' ? .08 : 0))) {
    p.holder = ''; p.how = ''; page(G, `${full(p)}の証言`); news(G, who + `${full(p)}は${pick(G, SAY.crack)}`, s, 'bad');
    log(G, 'crack', 5, `${full(p)}は、捜査官の前ですべてを認めた。`, `${full(p)}は捜査に協力し、潔白が確かめられた。`);
  } else if (p.trace && hit(G, Math.min(.85, p.trace * .5))) { p.trace = 0; page(G, `${PLACE[s].name}に残った痕跡`); news(G, who + '机の引き出しから、消し忘れた記録が出た。', s, 'bad'); }
  else if (p.holder === 'rival' && v.tip) { p.holder = ''; news(G, who + `${full(p)}とモンテクラロの関係が表に出た。`, s, 'good'); }
  else news(G, who + `${full(p)}は${pick(G, SAY.silent)}`, s);
  v.tip = false; p.trace *= .5; plan(G);
}

/* ---------- 人を握る ---------- */
export function chance(G, p, way) {
  let c = NATURE[p.nature][way];
  if (p.holder === 'rival') c -= .15; if (G.origin === 'heir') c -= .1; if (p.grudge > 40 && !own(p)) c -= .15; if (p.pos) c += .1;
  return clamp(c, .03, .98);
}
const seize = (G, p, how) => {
  const from = p.holder; Object.assign(p, { holder: 'own', how, grudge: { buy: 18, threat: 42, favor: 5 }[how] }); p.trace += { buy: .6, threat: .3, favor: .1 }[how];
  const w = p.pos ? 1 : 3, x = { buy: ['の口座に、毎週同じ額が振り込まれていた', 'に、クラブが感謝状を贈った'], threat: ['は、過去の弱みで脅されていた', 'と、クラブが友好協定を結んだ'], favor: ['は、オーナーに大きな借りがあった', 'が、オーナーの人柄を称えた'] }[how];
  log(G, how, w + (from === 'rival' ? 1 : 0), `${full(p)}${x[0]}。`, `${full(p)}${x[1]}。`);
};
export const price = (G, p) => (p.pos ? 14 : 24) + (p.holder === 'rival' ? 14 : 0);
const killCost = G => G.origin === 'docker' ? 12 : 30;
const sureness = (G, p, way) => p.known ? (c => c >= .75 ? '見込み高い' : c >= .45 ? '五分五分' : '見込み薄い')(chance(G, p, way)) : '読めない';
const USE = {
  whistle: ['笛を買う', '今週の試合で一度だけ、判定をこちらに倒せる'], chart: ['診断書を書かせる', '相手の主力を欠場させる'],
  retract: ['記事で消す', '証拠を1枚、誤報に変える'], stall: ['捜査を遅らせる', '来週、捜査官を動けなくする'], cargo: ['荷を通す', '30万が入る。港に痕跡が残る'],
};

// 対象ごとの、いま選べる手
export function options(G, t) {
  const o = [], add = (id, label, text, cost = 0, no = '', x = {}) => o.push({ id, label, text, cost, no: no || (G.hands < 1 ? '今週の手は使い切った' : cost && G.money < cost ? '金が足りない' : ''), ...x });
  if (G.over || G.caught) return o;
  const v = G.inv;
  if (t === 'inv') {
    if (!invHere(G)) return o;
    add('lure', '偽の情報を流す', '来週の行き先を、こちらで決める', 10, '', { pick: SITES.filter(s => s !== v.at && s !== v.next || !v.sure && s !== v.at) });
    if (G.origin !== 'priest') add('killinv', '消す', '後任が来るまで2週。必ず証拠が1枚残る', 50, '', { kill: 1 });
    return o;
  }
  if (t === 'stadium') {
    const f = G.table[fixture(G).i];
    add('sign', '補強する', '選手を一人買い、地力を上げる', 36 + G.sign * 14);
    add('bribe', '相手の選手を買う', `${f.name}の主力に、手を抜かせる`, 28, G.prep.bribed ? '今週はもう買った' : '');
    return o;
  }
  const p = target(G, t);
  if (p.holder === 'gone') return o;
  if (!p.known) add('probe', '探る', p.pos ? '性格と、抱えている事情を調べる' : '性格と弱みを調べる');
  if (!own(p)) {
    add('buy', '買う', p.pos ? '早い。金が要る' : '早い。毎週5万かかる', price(G, p), '', { odds: sureness(G, p, 'buy') });
    add('threat', '脅す', '金は要らない。恨みが残る', 0, p.known ? '' : '弱みを知らない', { odds: sureness(G, p, 'threat') });
    add('favor', '恩を売る', G.origin === 'priest' ? 'その場で返事が来る' : '返事は来週。恨まれにくい', p.pos ? 8 : 12, p.pend ? '返事を待っている' : '', { odds: sureness(G, p, 'favor') });
    if (p.holder === 'rival' && !p.pos && G.tricks.includes('tip')) add('tip', '密告する', '捜査官を向かわせ、敵の手から外す', 0, invHere(G) ? v.at === p.site ? '捜査官はもうここにいる' : '' : '捜査官がまだいない');
  } else {
    if (!p.pos) {
      const u = PLACE[p.site].use, done = p.used ? '今週はもう使った' : '';
      if (u === 'bet') { for (const [id, l, side] of [['betwin', '勝ちに賭ける', 'win'], ['betlose', '負けに賭ける', 'lose']]) add(id, l, `30万を賭ける。当たれば${odds(G, side)}倍`, 30, done); }
      else add('use', USE[u][0], USE[u][1], 0, done || (u === 'retract' && !G.file.length ? '消す証拠がない' : u === 'stall' && !invHere(G) ? '捜査官がまだいない' : ''));
    }
    if (p.grudge >= 20) add('calm', '宥める', '恨みを鎮める', 8);
  }
  if (!p.pos) {
    const port = G.people.port;
    if (own(port) && p !== port) add('ship', '船に乗せる', '街から消える。死体は残らない', 10, port.used ? '港は今週もう使った' : '');
    if (G.origin !== 'priest') add('kill', '消す', '後任が来るまで空席になる。誰が来るかは分からない', killCost(G), '', { kill: 1 });
  }
  return o;
}
export const target = (G, t) => G.people[t] || G.squad.find(p => p.id === t);

export function act(G, t, id, arg) {
  const o = options(G, t).find(x => x.id === id);
  if (!o || o.no) return { tone: 'bad', text: o ? o.no : 'その手は使えない' };
  G.hands--; G.money -= o.cost;
  const say = (text, tone = '') => ({ text, tone }), p = target(G, t), v = G.inv;
  const irk = n => { p.grudge = clamp(p.grudge + n * (p.nature === 'loyal' ? .5 : p.nature === 'proud' ? 1.5 : 1) * (p.how === 'threat' ? 1.4 : p.how === 'favor' ? .8 : 1), 0, 100); };
  switch (id) {
    case 'probe': p.known = true; return say(NATURE[p.nature].hint, 'good');
    case 'buy':
      if (hit(G, chance(G, p, 'buy'))) { seize(G, p, 'buy'); return say(pick(G, SAY.buy), 'good'); }
      G.money += Math.round(o.cost * .6); p.trace += .8; p.grudge = clamp(p.grudge + 10, 0, 100);
      if (p.nature === 'clean' && !p.pos && hit(G, .6)) { page(G, `${full(p)}の通報`); if (G.file.length >= PAGES) G.caught = true; return say('封筒は、そのまま警察に届けられた。', 'bad'); }
      return say(pick(G, SAY.buyNo), 'bad');
    case 'threat':
      if (hit(G, chance(G, p, 'threat'))) { seize(G, p, 'threat'); return say(pick(G, SAY.threat), 'good'); }
      p.grudge = clamp(p.grudge + 25, 0, 100); p.trace += .6;
      if (p.nature === 'proud' && !p.pos && !p.holder) { p.holder = 'rival'; return say('その足で、モンテクラロのオーナーに会いに行った。', 'bad'); }
      return say(pick(G, SAY.threatNo), 'bad');
    case 'favor':
      if (G.origin === 'priest') { if (hit(G, chance(G, p, 'favor') + .08)) { seize(G, p, 'favor'); return say(pick(G, SAY.favor), 'good'); } return say(pick(G, SAY.favorNo), 'bad'); }
      p.pend = true; return say('手は打った。返事は月曜に来る。');
    case 'tip': v.next = t; v.maybe = null; v.sure = true; v.tip = true; return say('差出人のない手紙を、捜査官の机に置かせた。', 'good');
    case 'calm': p.grudge = clamp(p.grudge - 32, 0, 100); return say('時間をかけて話を聞いた。少し落ち着いたようだ。', 'good');
    case 'use': {
      p.used = true; irk(9); p.trace += .4; const u = PLACE[p.site].use;
      if (u === 'whistle') { G.prep.whistle = true; return say('今週の主審が決まった。合図は、あなたが出す。', 'good'); }
      if (u === 'chart') { G.prep.weaken += 14; G.prep.notes.push(['hospital', '相手の主力がいない。病院の診断書が、今朝届いた。']); log(G, 'chart', 3, '相手選手の診断書は、病院で偽造されていた。', '相手の主力は、惜しくも体調不良で欠場した。'); return say('存在しない病名が、相手の主力の名前の横に書かれた。', 'good'); }
      if (u === 'retract') { const f = G.file.shift(); log(G, 'retract', 3, `「${f.text}」は、一度は誤報として葬られていた。`, '本紙は過去の誤報を訂正し、オーナーに謝罪した。'); return say(`「${f.text}」は、明日から誤報になる。`, 'good'); }
      if (u === 'stall') { v.stall = true; return say('令状の書式が、急に変わったことになった。', 'good'); }
      G.money += 30; p.trace += .5; log(G, 'cargo', 1, '港では、記録にない荷が何度も揚がっていた。', '港の取扱量は、過去最高を記録した。'); return say('夜のうちに荷が動いた。30万が入った。', 'good');
    }
    case 'betwin': case 'betlose': p.used = true; irk(6); G.bets++; G.prep.bet = { side: id === 'betwin' ? 'win' : 'lose', odds: odds(G, id === 'betwin' ? 'win' : 'lose'), stake: 30 }; return say(id === 'betwin' ? '自分のクラブの勝ちに、30万を置いた。' : '自分のクラブの負けに、30万を置いた。胴元は何も聞かなかった。', 'good');
    case 'ship': { const port = G.people.port; port.used = true; port.trace += .3; port.grudge = clamp(port.grudge + 6, 0, 100); Object.assign(p, { holder: 'gone', left: 2, killed: false, trace: 0, pend: false }); log(G, 'ship', 4, `${full(p)}は、夜の船で国外に消えた。`, `${full(p)}は、長い休暇に入った。`); return say('夜明け前の船に、名前のない客が一人乗った。', 'good'); }
    case 'kill': {
      if (G.origin !== 'docker' && hit(G, .15)) { page(G, `${full(p)}襲撃の目撃者`); if (G.file.length >= PAGES) G.caught = true; p.grudge = 95; if (own(p)) p.holder = ''; p.how = ''; return say('しくじった。本人は生きていて、顔も見られている。', 'bad'); }
      Object.assign(p, { holder: 'gone', left: 2, killed: true, pend: false }); G.kills++;
      for (const q of held(G)) q.grudge = clamp(q.grudge + (q.how === 'threat' ? -12 : q.how === 'favor' ? 12 : 4), 0, 100);
      log(G, 'kill', 9, `${full(p)}の死は、事故ではなかった。`, `${full(p)}が急逝した。オーナーは花輪を贈った。`);
      return say(pick(G, ['電話は一本で済んだ。翌朝、車が海から引き揚げられた。', '「終わりました」とだけ、連絡が来た。', '葬儀の日取りが、先に届いた。']), 'bad');
    }
    case 'killinv': {
      page(G, `捜査官${v.name}の死`); if (hit(G, .25)) { page(G, '捜査官襲撃の目撃者'); if (G.file.length >= PAGES) G.caught = true; return say('捜査官は生きている。もう、手段を選ばないだろう。', 'bad'); }
      log(G, 'killinv', 10, `捜査官${v.name}は、この街で殺された。`, `捜査官${v.name}が、不慮の事故で亡くなった。`); G.kills++;
      G.inv = { name: name(G), at: null, next: null, maybe: null, sure: false, arrive: G.week + 3, stall: false, no: v.no + 1 };
      if (G.file.length >= PAGES) G.caught = true; return say('首都に、棺が一つ送り返された。後任はすぐ決まるだろう。', 'bad');
    }
    case 'lure': v.next = arg; v.maybe = null; v.sure = true; return say(`捜査官の手帳に、${PLACE[arg].name}の名前が書き足された。`, 'good');
    case 'sign': G.sign++; return say(pick(G, ['契約書に判を押した。土曜から使える。', '無名だが、足は速い。', '他所で干されていた選手を、安く引き取った。']), 'good');
    case 'bribe': {
      G.prep.bribed = true; const f = G.table[fixture(G).i];
      if (hit(G, .8)) { G.prep.weaken += 10; G.prep.notes.push(['stadium', '相手のディフェンダーが、不自然に足を止めた。']); log(G, 'bribe', 4, `${f.name}の選手は、手を抜く見返りに金を受け取っていた。`, `${f.name}は精彩を欠いた。`); return say('ロッカーに封筒を入れさせた。', 'good'); }
      page(G, `${f.name}の選手の告発`); if (G.file.length >= PAGES) G.caught = true; return say('選手は、封筒を監督に見せた。', 'bad');
    }
  }
}

/* ---------- 試合 ---------- */
export function kickoff(G) {
  const f = fixture(G), [la, lb] = myRates(G), M = { opp: G.table[f.i].name, home: f.home, a: 0, b: 0, i: 0, ev: [], blown: false };
  G.prep.notes.forEach((n, i) => M.ev.push({ t: 5 + i * 7, at: n[0], text: n[1] }));
  if (G.prep.bet) M.ev.push({ t: 3, at: 'casino', text: G.prep.bet.side === 'win' ? '賭場から。こちらの勝ちに乗ったのは、あなただけだ。' : '賭場から。あなたの金は、相手の勝ちに乗っている。' });
  for (const [n, s] of [[Math.min(6, poisson(G, la)), 1], [Math.min(6, poisson(G, lb)), -1]]) for (let i = 0; i < n; i++) M.ev.push({ t: 8 + Math.floor(rnd(G) * 80), goal: s });
  const star = G.squad.filter(p => own(p) && !p.out && (p.pos !== 'GK' || G.prep.bet?.side === 'lose'));
  if (star.length) M.ev.push({ t: 58, ask: 'push', who: pick(G, star).id });
  if (G.prep.whistle) M.ev.push({ t: 77, ask: 'whistle', at: 'referee' });
  M.ev.push({ t: 90, end: true }); sort(M);
  return M;
}
const sort = M => M.ev.sort((a, b) => a.t - b.t || (a.end ? 1 : 0) - (b.end ? 1 : 0));
// 介入の選択肢。出番がなければ null
export function question(G, M, e) {
  const lose = G.prep.bet?.side === 'lose';
  if (e.ask === 'push') {
    const p = target(G, e.who);
    if (lose) return { text: `${full(p)}が、こちらの合図を待っている。`, a: ['手を抜かせる', '相手に点が入る。選手は恨む'], b: ['何もしない', '結果は運に任せる'] };
    if (M.a > M.b) return null;
    return { text: `${full(p)}の足が限界に近い。まだ走れと言えば、走る。`, a: ['走らせる', '得点が近づく。壊れるかもしれない'], b: ['休ませる', '残りは他の選手で戦う'] };
  }
  return { text: 'エリア内で接触。主審が、こちらを見ている。', a: [lose ? '相手に吹かせる' : '吹かせる', own(G.people.press) ? 'PK。新聞はこちらが押さえている' : 'PK。新聞社が嗅ぎつける'], b: ['流す', '今夜は使わない'] };
}
export function answer(G, M, e, yes) {
  const lose = G.prep.bet?.side === 'lose', t = e.t;
  if (e.ask === 'push') {
    const p = target(G, e.who);
    if (!yes) return { text: lose ? '合図は送らなかった。' : `${p.name}を下げた。` };
    if (lose) { M.ev = M.ev.filter(x => !(x.t > t && x.goal === 1)); for (let i = 0; i < 2; i++) M.ev.push({ t: t + 6 + i * 11, goal: -1 }); sort(M); p.grudge = clamp(p.grudge + 24, 0, 100); log(G, 'throw', 6, `${full(p)}は、オーナーの命令で負けていた。`, 'チームは力を出し切ったが、及ばなかった。'); return { text: `${p.name}が、簡単なボールを後ろに逸らした。` }; }
    if (hit(G, .55)) M.ev.push({ t: t + 5 + Math.floor(rnd(G) * 20), goal: 1, by: p.name }); if (hit(G, .35)) M.ev.push({ t: 86, hurt: p.id }); sort(M); p.grudge = clamp(p.grudge + 10, 0, 100);
    return { text: `${p.name}は頷いて、また走り出した。` };
  }
  if (!yes) return { text: 'プレーは続く。貸しは残した。' };
  M.blown = true; const s = lose ? -1 : 1; if (s > 0) M.a++; else M.b++; G.people.referee.grudge = clamp(G.people.referee.grudge + 8, 0, 100);
  log(G, 'whistle', 5, `第${G.week}節のPKは、買われた笛だった。`, `第${G.week}節、主審は勇気ある判定を下した。`);
  return { text: s > 0 ? 'PK。決めた。スタンドの半分は喜び、半分は主審を見ている。' : 'PK。相手が決めた。味方の選手が、主審ではなくあなたを見ている。', goal: s, at: 'referee' };
}
// 出来事を一つ進める。戻り値を画面が読む
export function step(G, M) {
  const e = M.ev[M.i++];
  if (e.goal) { if (e.goal > 0) M.a++; else M.b++; const w = G.squad.filter(p => !p.out && p.pos !== 'GK'); return { ...e, text: e.goal > 0 ? (e.by || w.length ? `ゴール。${e.by || pick(G, w).name}が決めた。` : 'ゴール。こぼれ球を押し込んだ。') : pick(G, [`失点。${M.opp}が決めた。`, '失点。守備が一歩遅れた。', '失点。セットプレーから押し込まれた。']) }; }
  if (e.hurt) { const p = target(G, e.hurt); p.out = 2; return { ...e, text: `${p.name}が倒れた。担架が入る。` }; }
  return e;
}

/* ---------- 日曜の清算 ---------- */
const book = (t, a, b) => { t.gf += a; t.ga += b; if (a > b) { t.w++; t.p += 3; } else if (a === b) { t.d++; t.p++; } else t.l++; };
export function settle(G, M) {
  const f = fixture(G), S = { money: [], others: [], text: [] }, cash = (label, n) => { if (n) { S.money.push([label, n]); G.money += n; } };
  book(G.table[0], M.a, M.b); book(G.table[f.i], M.b, M.a); G.results.push({ week: G.week, opp: M.opp, home: M.home, a: M.a, b: M.b });
  for (const [x, y] of G.rounds[G.week - 1]) if (x && y) { const [la, lb] = rates(G, power(G, x), power(G, y), true), a = Math.min(6, poisson(G, la)), b = Math.min(6, poisson(G, lb)); book(G.table[x], a, b); book(G.table[y], b, a); S.others.push([G.table[x].name, a, b, G.table[y].name]); }
  cash('入場料', M.home ? 30 : 0); cash('放映権', 14); cash('勝利給の配当', M.a > M.b ? 10 : 0);
  cash('給与', -20 - G.sign * 2); cash('買った人物への支払い', -5 * held(G).filter(p => p.how === 'buy').length);
  const b = G.prep.bet; if (b && (b.side === 'win' ? M.a > M.b : M.a < M.b)) { cash('賭けの払い戻し', Math.round(b.stake * b.odds)); log(G, 'bet', b.side === 'lose' ? 6 : 2, b.side === 'lose' ? 'オーナーは、自分のクラブの負けに賭けていた。' : 'オーナーは、自分のクラブに大金を賭けていた。', '地元経済は、週末の試合で大いに潤った。'); }
  if (M.blown) {
    const pr = G.people.press;
    if (own(pr)) S.text.push(['press', 'あの判定は、どの記事にもなっていない。', 'good']);
    else if (hit(G, pr.holder === 'rival' ? .7 : .4)) { page(G, `第${G.week}節の疑惑の判定`); S.text.push(['press', '新聞が、あの判定を一面に載せた。', 'bad']); }
    else S.text.push(['press', '判定への抗議があったが、記事は小さかった。', '']);
  }
  if (G.file.length >= PAGES) G.caught = true;
  if (G.money < 0) S.text.push([null, '金庫が空だ。来週も赤字なら、クラブは差し押さえられる。', 'bad']);
  G.broke = G.money < 0 ? (G.broke || 0) + 1 : 0;
  if (G.broke >= 2) finish(G, 'broke'); else if (G.week >= WEEKS && !G.caught) finish(G, rank(G) === 1 ? 'win' : 'fail');
  return S;
}

/* ---------- 逮捕と身代わり ---------- */
export function betray(G, site) {
  const p = G.people[site]; if (!G.caught || !own(p)) return null;
  Object.assign(p, { holder: 'gone', left: 2, killed: false, trace: 0 }); G.caught = false; G.scapes = (G.scapes || 0) + 1; G.file = G.file.slice(-Math.min(G.scapes, PAGES - 1));
  for (const q of held(G)) q.grudge = clamp(q.grudge + 14, 0, 100);
  log(G, 'scape', 8, `${full(p)}は、オーナーの罪をかぶって投獄された。`, `${full(p)}が、すべての罪を認めた。`);
  if (G.week >= WEEKS && G.results.length >= WEEKS) finish(G, rank(G) === 1 ? 'win' : 'fail');
  return `${full(p)}が、全部自分がやったと言っている。`;
}
export function finish(G, how) { if (!G.over) G.over = { how, rank: rank(G), week: G.week, paper: paper(G, how) }; G.caught = false; return G.over; }

/* ---------- 最後の一面 ---------- */
function paper(G, how) {
  const mine = own(G.people.press) && how !== 'arrest', n = {}; for (const l of G.log) n[l.k] = (n[l.k] || 0) + 1;
  const top = [...G.log].sort((a, b) => b.w - a.w), seen = new Set(), body = []; for (const l of top) { const t = mine ? l.nice : l.bad; if (!seen.has(t) && body.length < 5) { seen.add(t); body.push([l.week, t]); } }
  body.sort((a, b) => a[0] - b[0]);
  const r = rank(G), me = G.table[0], dirty = G.log.length;
  let head, sub;
  if (how === 'win') {
    head = mine ? 'サルディオ、歓喜の初優勝' : G.kills > 1 ? '血で買った優勝' : n.whistle > 1 ? '買われた笛、買われた優勝' : n.scape ? '身代わりの上に立つ王者' : n.threat > 2 ? '恐怖で獲った優勝' : dirty < 4 ? 'サルディオ、奇跡の優勝' : '優勝の裏で、街が沈黙した';
    sub = mine ? '献身のオーナー、街と一つになった10週間' : dirty < 4 ? '疑う声はあるが、証拠はほとんどない' : '祝賀の列に、審判の姿もあった';
  } else if (how === 'arrest') { head = 'サルディオのオーナー逮捕'; sub = G.log.some(l => l.k === 'scape') ? '差し出せる名前は、もう残っていなかった' : '誰も、代わりに名乗り出なかった'; }
  else if (how === 'broke') { head = 'サルディオ、破産'; sub = mine ? 'オーナーは最後まで街を愛した' : '金の行き先は、帳簿に残っていない'; }
  else { head = mine ? `サルディオ、堂々の${r}位` : dirty > 8 ? `あれだけ汚して、${r}位` : `サルディオ、${r}位で終わる`; sub = mine ? 'クラブ売却へ、オーナーは笑顔で街を去る' : 'クラブは売却へ。新しい買い手はモンテクラロ系'; }
  if (!body.length) body.push([G.week, '不正の痕跡は見つからなかった。']);
  return { head, sub, body, mine, week: G.week, origin: G.origin, how, rank: r, score: `${me.w}勝${me.d}分${me.l}敗`, kills: G.kills, seed: G.seed };
}
