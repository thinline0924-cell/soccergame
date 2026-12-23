// 画面の進行。ルールは engine.js、街の表示は view.js。
import * as E from './engine.js';
import { view } from './view.js';
import { SITES, PLACE, NATURE, HOW, AFFAIR, ORIGIN, ME, RIVAL } from './data.js';

const $ = id => document.getElementById(id);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('fue/' + k)) ?? d; } catch { return d; } };
const store = (k, v) => { try { v === null ? localStorage.removeItem('fue/' + k) : localStorage.setItem('fue/' + k, JSON.stringify(v)); } catch { /* 保存できない環境でも遊べる */ } };
const COLOR = { [RIVAL]: '#141a17', 'ポルト・アレーナ': '#2f7f86', 'ヴィラ・ネーラ': '#5b6670', 'カステル・ロッソ': '#b03a26', 'ラグーナ': '#e9ece8' };

let G = null, M = null, cur = null, note = null, run = null, sum = null, sureGo = false;
const meta = Object.assign({ runs: 0, papers: [], writer: false, priest: false, tip: false }, load('meta', {}));
const save = () => store('save', G);

/* ---------- 街への反映 ---------- */
function paint() {
  const next = G && E.invHere(G) ? E.guess(G) : [];
  view.show(Object.fromEntries(['stadium', ...SITES].map(k => {
    if (k === 'stadium') return [k, { s: 'own', text: 'スタジアム' }];
    const p = G?.people[k], word = p && E.own(p) && p.grudge >= 50 ? (p.grudge >= 75 ? ' 限界' : ' 恨み') : '';
    return [k, { s: p?.holder || '', text: PLACE[k].name + word, next: !M && next.includes(k) }];
  })));
  view.inv(G && E.invHere(G) ? G.inv.at : null);
  if (G) $('tag-inv').textContent = `捜査官 ${G.inv.name}`;
  const s = $('status'); s.hidden = !G || !!M || !!G.over; if (!G) return;
  s.innerHTML = [['週', `${G.week}<small>/${E.WEEKS}</small>`], ['資金', `${G.money}<small>万</small>`, G.money < 0], ['順位', G.results.length ? `${E.rank(G)}<small>位</small>` : '–'], ['証拠', `${Math.min(G.file.length, E.PAGES)}<small>/${E.PAGES}</small>`, G.file.length >= E.PAGES - 1], ['残り', `${G.hands}<small>手</small>`, 0, 1]]
    .map(c => `<div class="${c[2] ? 'bad' : c[3] ? 'hand' : ''}"><span>${c[0]}</span><b>${c[1]}</b></div>`).join('');
}
function bar() {
  const b = $('bar'); b.hidden = !G || !!G.over || !!sum || G.caught;
  if (b.hidden) return;
  b.innerHTML = M ? `<button id="go" type="button">${M.over ? '日曜の清算へ' : '早送り'}</button>`
    : `<button id="go" type="button">${sureGo ? `${G.hands}手残して試合へ` : '土曜の試合へ'}</button>` + [['news', '報せ'], ['table', '順位表'], ['file', '証拠'], ['help', 'メニュー']].map(x => `<button type="button" id="b-${x[0]}">${x[1]}</button>`).join('');
  $('go').onclick = M ? (M.over ? sunday : skip) : () => { if (G.hands && !sureGo) { sureGo = true; bar(); } else kick(); };
  if (!M) for (const k of ['news', 'table', 'file', 'help']) $('b-' + k).onclick = () => open(cur?.k === k ? null : k);
}

/* ---------- 書面 ---------- */
const locked = () => G && (G.caught || sum);
function open(k, keep) {
  if (M && !sum) return;
  if (locked() && k !== 'caught' && k !== 'sum') return;
  if (!keep) note = null; sureGo = false;
  cur = k ? { k } : null; draw(); bar();
  const at = k && (SITES.includes(k) || k === 'stadium' || k === 'inv') ? k : G?.squad.some(p => p.id === k) ? 'stadium' : null;
  view.choose(at, !!k); view.look(at);
}
const head = (t, back) => `<div class="top"><h2>${t}</h2>${back === 0 ? '' : `<button type="button" class="x" id="close">${back || '閉じる'}</button>`}</div>`;
const dl = rows => `<dl>${rows.filter(Boolean).map(r => `<div><dt>${r[0]}</dt><dd>${r[1]}</dd></div>`).join('')}</dl>`;
const told = () => note ? `<p class="done ${note.tone}">${note.text}</p>` : '';
const ways = t => { const o = E.options(G, t); return o.length ? `<div class="ways">${o.map(w => `<button type="button" id="way-${w.id}" data-way="${w.id}" class="${w.kill ? 'kill' : ''}" ${w.no ? 'disabled' : ''}><b>${w.label}</b><span>${w.no || w.text}</span><i>${[w.cost ? w.cost + '万' : '', w.no ? '' : w.odds || ''].filter(Boolean).join('　')}</i></button>`).join('')}</div>` : ''; };
const standings = () => `<table><thead><tr><th></th><th>クラブ</th><th>勝-分-敗</th><th>差</th><th>点</th></tr></thead><tbody>${E.ranking(G).map((t, i) => `<tr class="${t.me ? 'me' : ''}"><td>${i + 1}</td><td>${t.name}</td><td>${t.w}-${t.d}-${t.l}</td><td>${t.gd > 0 ? '+' : ''}${t.gd}</td><td>${t.p}</td></tr>`).join('')}</tbody></table>`;
const list = a => `<ul class="news">${a.map(n => `<li class="${n.tone || ''}">${n.at ? `<button type="button" data-at="${n.at}">${n.text}</button>` : `<p>${n.text}</p>`}</li>`).join('')}</ul>`;

const PAGE = {
  news: () => head(`第${G.week}週 月曜`) + list(G.news.length ? G.news : [{ text: '街は静かだ。' }]) + (G.week === 1 ? `<p class="note rule">土曜までに3手打てる。街の拠点を選び、そこにいる人間を探り、握る。スタジアムでは選手を扱う。</p>` : ''),
  table: () => head('順位表') + standings() + `<p class="note">${E.WEEKS}週を終えて首位なら優勝。最終節の相手は${RIVAL}。</p>` + (G.results.length ? `<h3>これまでの試合</h3><ul class="res">${G.results.map(r => `<li><span>第${r.week}節 ${r.home ? '' : '敵地'}</span><span>${r.opp}</span><b>${r.a} - ${r.b}</b></li>`).join('')}</ul>` : ''),
  file: () => head('証拠') + `<p class="note">${E.PAGES}枚そろうと逮捕される。</p><ol class="file">${Array.from({ length: E.PAGES }, (_, i) => G.file[i] ? `<li class="has"><b>${G.file[i].text}</b><span>第${G.file[i].week || 1}週</span></li>` : '<li></li>').join('')}</ol>`,
  help: () => head('メニュー') + dl([['握る', '買えば早いが金が続く限り。脅すには弱みが要り、恨みが積もる。恩は返事が翌週になる。'], ['恨み', '積もるほど裏切り、捜査官に口を割る。使うたび、少しずつ積もる。宥めれば下がる。'], ['捜査官', '赤い駒。毎週、赤い下線のついた場所のどれかを訪ねる。'], ['証拠', `${E.PAGES}枚で逮捕。握っている者を身代わりに差し出せば続けられるが、次は残る証拠が増える。`], ['金', '日曜に負の残高が2週続くと破産する。'], ['保存', '一手ごとに、このブラウザへ自動で残る。']]) + `<div class="ways one"><button type="button" id="quit"><b>題名の画面へ</b></button></div>`,
  stadium: () => {
    const f = E.fixture(G), o = G.table[f.i], c = E.forecast(G), pc = v => Math.round(v * 100);
    return head('スタジアム') + told() + `<h3>第${G.week}節 ${f.home ? 'ホーム' : '敵地'}</h3><p class="who">${o.name}</p>
      <div class="odds"><i style="flex:${pc(c.win)}">勝ち ${pc(c.win)}%</i><i style="flex:${pc(c.draw)}">${pc(c.draw)}%</i><i style="flex:${pc(c.lose)}">負け ${pc(c.lose)}%</i></div>${ways('stadium')}
      <h3>主力の5人</h3><ul class="men">${G.squad.map(p => `<li><button type="button" id="man-${p.id}" data-man="${p.id}" class="${p.holder}"><span>${p.pos}</span><b>${p.name}</b><em>${'■'.repeat(p.skill)}<s>${'■'.repeat(5 - p.skill)}</s></em><small>${p.out ? '欠場' : E.own(p) ? '握っている' : p.holder === 'rival' ? '敵の手' : p.pend ? '返事待ち' : ''}</small></button></li>`).join('')}</ul>`;
  },
  inv: () => { const g = E.guess(G); return head(`捜査官 ${G.inv.name}`) + told() + `<p class="note">首都から来た。${G.inv.no > 1 ? '前任者が死んだ理由を、まだ調べている。' : 'サッカーは見ない。'}</p>` + dl([['いる場所', PLACE[G.inv.at].name], ['次は', G.inv.stall ? '足止めされている' : g.map(s => PLACE[s].name).join(' か '), ]]) + (cur.pick ? `<h3>どこへ向かわせるか</h3><div class="ways one">${cur.pick.map(s => `<button type="button" id="to-${s}" data-to="${s}"><b>${PLACE[s].name}</b></button>`).join('')}</div>` : ways('inv')); },
  caught: () => { const h = E.held(G); return head('令状が出た', 0) + `<p class="who">証拠が${E.PAGES}枚そろった。</p><p class="note">${h.length ? '誰かが、全部自分のしたことだと言えばいい。言わせられるのは、あなたが握っている者だけだ。' : '代わりに差し出せる者は、もういない。'}</p><div class="ways one">${h.map(p => `<button type="button" id="give-${p.site}" data-give="${p.site}"><b>${E.full(p)}</b><span>${HOW[p.how]}</span></button>`).join('')}<button type="button" id="surrender" class="kill"><b>${h.length ? '自分で出頭する' : '連行される'}</b></button></div>`; },
  sum: () => head('日曜の清算', 0) + `<p class="big">${sum.a} - ${sum.b}</p><p class="note">${sum.home ? '' : '敵地 '}${sum.opp}</p>` + (sum.text.length ? list(sum.text.map(t => ({ at: null, text: t[1], tone: t[2] }))) : '') + `<h3>金</h3>` + dl([...sum.money.map(m => [m[0], `${m[1] > 0 ? '+' : ''}${m[1]}万`]), ['残高', `<b>${G.money}万</b>`]]).replace('<dl>', '<dl class="cash">') + `<h3>他の試合</h3><ul class="res">${sum.others.map(o => `<li><span>${o[0]}</span><b>${o[1]} - ${o[2]}</b><span>${o[3]}</span></li>`).join('')}</ul><h3>順位</h3>${standings()}<button type="button" id="on" class="cta">${G.over ? '翌朝の新聞' : '月曜へ'}</button>`,
  origin: () => head('誰として始めるか', '戻る') + Object.entries(ORIGIN).map(([k, o]) => { const no = o.lock && !meta[k]; return `<button type="button" class="origin" id="as-${k}" data-as="${k}" ${no ? 'disabled' : ''}><b>${o.name}</b>${no ? `<span>${o.lock}</span>` : `<span>${o.text}</span>${o.perk.map(x => `<em>${x}</em>`).join('')}`}</button>`; }).join(''),
  papers: () => head('過去の一面', '戻る') + (meta.papers.length ? `<ul class="old">${meta.papers.map((p, i) => `<li><button type="button" id="old-${i}" data-old="${i}"><b>${p.head}</b><span>${ORIGIN[p.origin].name}　第${p.week}週　${p.score}</span></button></li>`).join('')}</ul>` : '<p class="note">まだ一枚もない。</p>'),
};
function person() {
  const k = cur.k, p = E.target(G, k), man = !!p.pos;
  if (p.holder === 'gone') return head(PLACE[k].name) + told() + `<p class="who">空席</p><p class="note">${p.killed ? `${p.name}の葬儀は済んだ。` : `${p.name}の行き先は、誰も知らない。`}後任は${p.left > 1 ? '再来週までに決まる' : '来週決まる'}。</p>`;
  const state = E.own(p) ? HOW[p.how] : p.holder === 'rival' ? `${RIVAL}が握っている` : p.pend ? '恩を売り、返事を待っている' : '誰のものでもない';
  return head(man ? p.name : PLACE[k].name, man ? 'スタジアムへ' : '') + told() + `<p class="who">${man ? `${p.pos}　主力` : E.full(p)}</p>${man ? '' : `<p class="note">${PLACE[k].role}</p>`}`
    + dl([['いま', `<mark class="${p.holder}">${state}</mark>`], E.own(p) && ['胸の内', E.mood(p)], ['性格', p.known ? NATURE[p.nature].name : '分からない'], man ? ['事情', E.own(p) ? AFFAIR[p.affair].fix : p.known ? AFFAIR[p.affair].name : '分からない'] : ['弱み', p.known ? p.weak : '分からない'], man && p.out ? ['状態', `あと${p.out}週出られない`] : 0]) + ways(k);
}
function draw() {
  const p = $('panel'); p.hidden = !cur; document.body.classList.toggle('open', !!cur); if (!cur) return;
  p.innerHTML = (PAGE[cur.k] || person)(); p.scrollTop = 0;
  const on = (q, f) => p.querySelectorAll(q).forEach(b => b.onclick = () => f(b));
  on('#close', () => { if (cur.k === 'origin' || cur.k === 'papers') { cur = null; title(); } else open(G.squad.some(q => q.id === cur.k) ? 'stadium' : null); });
  on('[data-way]', b => { const o = E.options(G, cur.k).find(x => x.id === b.dataset.way); if (o.pick) { cur.pick = o.pick; draw(); } else doAct(cur.k, o.id); });
  on('[data-to]', b => doAct('inv', 'lure', b.dataset.to));
  on('[data-at]', b => { view.choose(b.dataset.at, true); view.look(b.dataset.at); });
  on('[data-man]', b => open(b.dataset.man));
  on('[data-give]', b => { const t = E.betray(G, b.dataset.give); save(); paint(); note = null; if (G.over) return ending(); cur = null; if (G.done) { sum = null; monday(t); } else { G.news.unshift({ text: t, at: b.dataset.give, tone: 'bad' }); save(); open('news'); } });
  on('#surrender', () => { E.finish(G, 'arrest'); ending(); });
  on('#on', () => { sum = null; if (G.over) ending(); else if (G.caught) open('caught'); else monday(); });
  on('#quit', () => { G = null; title(); });
  on('[data-as]', b => begin(b.dataset.as));
  on('[data-old]', b => front(meta.papers[b.dataset.old], true));
}
function doAct(k, id, arg) {
  const had = G.people[k]?.holder; note = E.act(G, k, id, arg); save(); paint();
  if (G.caught) return open('caught');
  open(k === 'inv' && !E.invHere(G) ? 'news' : k, true);
  if (G.people[k]?.holder === 'own' && (had !== 'own' || id === 'use' || id.startsWith('bet'))) view.pulse(k);
}

/* ---------- 週の進行 ---------- */
function begin(o) {
  const seed = crypto.getRandomValues(new Int32Array(1))[0];
  G = E.create(o, seed, meta.tip ? ['tip'] : []); enter(); save();
}
function enter() {
  document.body.classList.remove('titled'); $('title').hidden = true; view.drift(false); view.night(false); view.face(); M = null; sum = null; cur = null;
  paint(); open(G.caught ? 'caught' : 'news');
}
function monday(first) { G.done = false; E.startWeek(G); if (first) G.news.unshift({ text: first, at: null, tone: 'bad' }); save(); paint(); open(G.caught ? 'caught' : 'news'); }
function kick() {
  open(null); M = E.kickoff(G); run = { t: 0, hold: 0, ask: null }; document.body.classList.add('night');
  $('us').textContent = ME; $('them').textContent = M.opp; $('goals').textContent = '0 - 0'; $('clock').textContent = '0分'; $('call').textContent = M.home ? 'ホーム。笛が鳴った。' : `敵地、${M.opp}戦。笛が鳴った。`; $('score').hidden = false;
  view.night(true); view.match(true, COLOR[M.opp]); view.look('match'); paint(); bar();
}
const tally = () => $('goals').textContent = `${M.a} - ${M.b}`;
function beat(fast) { // 次の出来事を一つ
  const e = E.step(G, M); run.t = e.t; $('clock').textContent = e.t + '分';
  if (e.end) { M.over = true; $('clock').textContent = '終了'; $('call').textContent = M.a > M.b ? '勝った。' : M.a < M.b ? '負けた。' : '引き分け。'; view.lure(null); view.still(true); return bar(); }
  if (e.ask) { const q = E.question(G, M, e); if (q) ask(e, q); return; }
  $('call').textContent = e.text; if (e.at) view.pulse(e.at);
  if (e.goal) { tally(); view.lure(e.goal * 7.7); }
  run.hold = fast ? 0 : 2.1;
}
function ask(e, q) {
  run.ask = e; const d = $('decide'); view.lure(e.ask === 'whistle' ? 6 : 0);
  d.innerHTML = `<p>${q.text}</p><div>${['a', 'b'].map(k => `<button type="button" id="ans-${k}"><b>${q[k][0]}</b>${q[k][1]}</button>`).join('')}</div>`; d.hidden = false; $('bar').hidden = true;
  const done = y => { const r = E.answer(G, M, e, y); d.hidden = true; run.ask = null; run.hold = 2.4; $('call').textContent = r.text; if (r.goal) { tally(); view.lure(r.goal * 7.7); } else view.lure(null); if (r.at) view.pulse(r.at); bar(); };
  $('ans-a').onclick = () => done(true); $('ans-b').onclick = () => done(false);
}
function skip() { while (!M.over && !run.ask) beat(true); }
view.on(k => { if (!G) return; if (M || locked()) return; open(k); }, dt => {
  if (!M || M.over || run.ask) return;
  if (run.hold > 0) { run.hold -= dt; if (run.hold <= 0) view.lure(null); return; }
  run.t = Math.min(90, run.t + dt * 8); const n = M.ev[M.i];
  if (run.t >= n.t) beat(); else $('clock').textContent = Math.floor(run.t) + '分';
});
function sunday() {
  sum = { ...E.settle(G, M), a: M.a, b: M.b, opp: M.opp, home: M.home }; M = null; $('score').hidden = true; document.body.classList.remove('night'); view.match(false); view.night(false);
  G.done = true; // 清算済み。ここで閉じても試合をやり直せないようにする
  save(); paint(); cur = { k: 'sum' }; draw(); bar(); view.choose(null, true); view.look(null);
}

/* ---------- 終わり ---------- */
function ending() {
  const p = G.over.paper, fresh = [];
  const give = (k, t) => { if (!meta[k]) { meta[k] = true; fresh.push(t); } };
  meta.runs++; meta.papers.unshift(p); meta.papers.length = Math.min(meta.papers.length, 40);
  give('writer', '出自「記者くずれ」'); if (p.how === 'win' && !p.kills) give('priest', '出自「神父」'); if (p.how === 'arrest' || G.scapes) give('tip', '手口「密告する」');
  store('meta', meta); store('save', null); sum = null; cur = null; draw(); view.choose(null, false); view.look(null); paint(); bar();
  setTimeout(() => front(p, false, fresh), 700);
}
function front(p, old, fresh = []) {
  const d = $('paper'); let img = ''; try { img = view.photo(); } catch { /* 写真なしで刷る */ }
  d.innerHTML = `<article><header><b>サルディオ新報</b><span>第${p.week}週　月曜日</span></header><h2>${p.head}</h2><figure>${img ? `<img alt="サルディオの街" src="${img}">` : ''}<figcaption>${p.mine ? '優勝を祝う街。本紙は今季もクラブと共に歩んだ。'.replace('優勝を祝う', p.how === 'win' ? '優勝を祝う' : '静かな朝を迎えた') : 'スタジアムと市街。撮影は匿名の読者。'}</figcaption></figure><section><h3>${p.sub}</h3>${p.body.map(b => `<p><b>第${b[0]}週</b>${b[1]}</p>`).join('')}<p class="data">${p.score}、${p.rank}位。${ORIGIN[p.origin].name}としての10週間。</p></section></article>
    <div class="after">${fresh.length ? `<p>次から選べる:${fresh.join('、')}</p>` : ''}${p.how === 'win' && !old ? '<p>第2章「首都」は、まだ刷り上がっていない。</p>' : ''}<button type="button" id="again">${old ? '閉じる' : '題名の画面へ'}</button></div>`;
  d.hidden = false; d.scrollTop = 0; $('again').onclick = () => { d.hidden = true; if (!old) { G = null; title(); } };
}
function title() {
  M = null; sum = null; cur = null; draw(); bar(); $('status').hidden = true; $('score').hidden = true; $('decide').hidden = true; document.body.classList.remove('night'); document.body.classList.add('titled');
  view.match(false); view.night(true); view.drift(true); view.choose(null, false); view.look(null); view.inv(null); $('title').hidden = false;
  const s = load('save', null), ok = s?.v === 1 && !s.over;
  if (s?.over) { G = s; document.body.classList.remove('titled'); $('title').hidden = true; view.night(false); view.drift(false); return ending(); }
  $('menu').innerHTML = (ok ? `<button type="button" id="cont">続きから<span>第${s.week}週　${ORIGIN[s.origin].name}</span></button>` : '') + `<button type="button" id="new">${ok ? '新しく始める' : '始める'}</button><button type="button" id="old">過去の一面<span>${meta.papers.length ? meta.papers.length + '枚' : ''}</span></button>`;
  if (ok) $('cont').onclick = () => { G = s; if (G.done && !G.caught) { G.done = false; E.startWeek(G); save(); } enter(); };
  $('new').onclick = () => side('origin'); $('old').onclick = () => side('papers');
}
function side(k) { cur = { k }; $('title').hidden = true; draw(); view.choose(null, true); }
addEventListener('keydown', e => { if (e.key === 'Escape' && $('close')) $('close').click(); });
paint(); title();
