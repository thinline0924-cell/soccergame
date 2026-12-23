// 画面の進行。ルールは engine.js、相手は bot.js、街の表示は view.js。
import * as E from './engine.js';
import { decide } from './bot.js';
import { view, art } from './view.js';
import { SITES, PLACE, CARD, CLUB } from './cards.js';

const $ = id => document.getElementById(id), ME = 0;
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('fue2/' + k)) ?? d; } catch { return d; } };
const store = (k, v) => { try { v === null ? localStorage.removeItem('fue2/' + k) : localStorage.setItem('fue2/' + k, JSON.stringify(v)); } catch { /* 保存できない環境でも遊べる */ } };
const meta = Object.assign({ papers: [], fast: false }, load('meta', {}));

let G = null, D = null, run = 0, sel = null, picks = [], bet = null, goal = null, answer = null, hurry = null;
const hue = s => `style="background:${CLUB[s].color};color:${CLUB[s].ink}"`, club = s => `<span class="club" ${hue(s)}>${CLUB[s].name}</span>`;
const wait = ms => new Promise(r => { const id = setTimeout(done, meta.fast ? ms * .4 : ms); function done() { clearTimeout(id); hurry = null; r(); } hurry = done; });

/* ---------- 表示用の写し。出来事に合わせて少しずつ進める ---------- */
const sync = () => { D = { sites: structuredClone(G.sites), pts: G.seats.map(p => p.pts), ev: G.seats.map(p => p.ev + p.gain), inv: G.inv, market: G.market.map(c => ({ ...c })), week: G.week }; paint(); };
function paint() {
  view.show(D);
  const mine = goal?.kind === 'site';
  for (const k of SITES) { const S = D.sites[k], o = S.own; view.tag(k, `${PLACE[k].name}${S.n.map((n, i) => n ? `<i ${hue(i)}>${n}</i>` : '').join('')}`, mine && goal.ok(k) ? 'aim' : '', o === null ? '' : CLUB[o].color, o === null ? '' : CLUB[o].ink); }
  CLUB.forEach((c, i) => view.tag('s' + i, c.name, 'home', c.color, c.ink)); view.tag('inv', '捜査官', 'inv');
  const now = G.phase === 'city' && !G.over ? G.wait[0] : null, order = E.ranking({ seats: G.seats.map((p, i) => ({ ...p, pts: D.pts[i] })) });
  const most = Math.max(...D.ev);
  $('owners').innerHTML = `<div class="wk"><span>週</span><b>${D.week}<small>/${E.WEEKS}</small></b></div>` + CLUB.map((c, i) => `<button type="button" id="own-${i}" data-s="${i}" class="${now === i ? 'now' : ''}"><u ${hue(i)}>${order.indexOf(i) + 1}</u><span>${c.name}</span><b>${D.pts[i]}<small>点</small></b><em class="${most && D.ev[i] === most ? 'most' : ''}">証拠 ${D.ev[i]}</em></button>`).join('') + '<button type="button" id="menu-b">メニュー</button>';
  $('owners').querySelectorAll('[data-s]').forEach(b => b.onclick = () => info('s' + b.dataset.s)); $('menu-b').onclick = () => side('menu');
}
const say = t => { const e = $('toast'); e.hidden = !t; e.innerHTML = t || ''; };

/* ---------- 札 ---------- */
const nums = k => { const c = CARD[k]; return k === 'proof' ? '' : `<span class="nums"><i>街<b>${c.put ?? (c.free ? '効' : '–')}</b></i><i>試合<b>${c.pow ?? (k === 'photo' ? '効' : '–')}</b></i></span>`; };
const face = (k, x = '') => `<img src="${art[k]}" alt="" draggable="false"><strong>${CARD[k].name}</strong>${nums(k)}${CARD[k].ev ? `<em>証拠+${CARD[k].ev}</em>` : ''}${x}`;
const tell = k => { const c = CARD[k]; if (k === 'proof') return '出すことも、伏せることもできない。最後に一番多い者が逮捕される。'; return [c.free ? `街:${c.city}` : c.put === null ? '街には出せない' : `街:駒を${c.put}つ置く。${c.city ? c.city + '。' : ''}`, k === 'kill' ? '試合には伏せられない' : `試合:${[c.pow ? `力${c.pow}` : '', c.game || ''].filter(Boolean).join('。') || '力0'}`, c.ev ? `使うと証拠が${c.ev}枚増える` : ''].filter(Boolean).map(t => `<span>${t}</span>`).join(''); };

function tray(title, body, act = '', cls = '') {
  const t = $('tray'); t.hidden = false; t.className = cls;
  t.innerHTML = `<div class="say"><div>${title}</div><nav>${act}</nav></div>${body}`; requestAnimationFrame(() => view.tray(t.hidden ? 0 : t.offsetHeight));
}
const handHtml = (on, can) => `<div class="hand">${G.seats[ME].hand.map(c => `<button type="button" class="card ${c.k} ${on(c) ? 'on' : ''} ${can(c) ? '' : 'no'}" id="c-${c.id}" data-c="${c.id}">${face(c.k)}</button>`).join('')}</div>`;
const cardOf = id => G.seats[ME].hand.find(c => c.id === id);

/* ---------- 自分の番 ---------- */
const ask = () => new Promise(r => { answer = c => { answer = null; goal = null; sel = null; say(''); $('tray').querySelectorAll('nav button,.bet button,.card').forEach(b => b.disabled = true); $('tray').classList.add('idle'); if (c.card) $('c-' + c.card)?.remove(); if (['inv', 'blame'].includes(G.phase)) tray('<b>日曜</b>', ''); view.look(null); $('info').hidden = true; paint(); r(c); }; draw(); });
const need = (id, t, f) => { const b = $(id); if (b) b.onclick = f; return b; };
const owners = (list, id) => `<div class="who4">${list.map(i => `<button type="button" id="${id}-${i}" ${hue(i)}>${CLUB[i].name}<small>${D.pts[i]}点　証拠${D.ev[i]}</small></button>`).join('')}</div>`;
function draw() {
  if (!answer) return;
  const p = G.seats[ME], c = sel && cardOf(sel), foe = E.rival(G, ME);
  goal = null;
  if (G.phase === 'toss') {
    tray(c ? `<b>${CARD[c.k].name}</b>${tell(c.k)}` : '<b>港の力。1枚捨てる</b>', handHtml(x => x.id === sel, () => true), c ? '<button type="button" id="ok" class="main">捨てる</button>' : '');
    need('ok', 0, () => answer?.({ card: sel }));
  } else if (G.phase === 'city') {
    const left = E.TURNS - G.order.slice(0, G.turn % 4).filter(i => i === ME).length - Math.floor(G.turn / 4), can = x => E.canPlay(G, ME, x), ok = c && can(c), d = c && CARD[c.k];
    if (ok && !d.free) goal = { kind: 'site', ok: () => true };
    tray(c ? `<b>${d.name}</b>${tell(c.k)}${goal ? '<span class="cue">置く場所を街から選ぶ</span>' : ''}` : `<b>街に札を出す。あと${left}枚</b><span>残した札から2枚を、土曜の${CLUB[foe].name}戦に伏せる</span>`,
      handHtml(x => x.id === sel, can), (ok && d.free && !d.aim ? '<button type="button" id="ok" class="main">使う</button>' : '') + '<button type="button" id="pass">見送る</button>');
    if (ok && d.aim) { $('tray').querySelector('nav').insertAdjacentHTML('afterbegin', owners([1, 2, 3], 'aim')); for (const i of [1, 2, 3]) need('aim-' + i, 0, () => answer?.({ t: 'play', card: sel, aim: i })); }
    need('ok', 0, () => answer?.({ t: 'play', card: sel })); need('pass', 0, () => answer?.({ t: 'pass' }));
    drag(can);
  } else if (G.phase === 'hide') {
    const free = x => x.k !== 'proof' && x.k !== 'kill', side2 = E.matches(G).find(m => !m.includes(ME)), cs = E.holds(G, ME, 'casino');
    tray(c ? `<b>${CARD[c.k].name}</b>${tell(c.k)}` : `<b>土曜の${CLUB[foe].name}戦に、2枚まで伏せる</b><span>基本の力は${E.BASE}。${E.holds(G, foe, 'hospital') ? '病院を敵に握られ、1下がる。' : ''}引き分けは${E.holds(G, ME, 'referee') ? 'こちらの勝ち。' : E.holds(G, foe, 'referee') ? '相手の勝ち。' : 'そのまま引き分け。'}</span>`,
      (cs ? `<div class="bet"><span>賭場の力。もう一方の試合で勝つのは</span>${side2.map(i => `<button type="button" id="bet-${i}" class="${bet === i ? 'on' : ''}" ${hue(i)}>${CLUB[i].name}</button>`).join('')}</div>` : '') + handHtml(x => picks.includes(x.id), free), `<button type="button" id="ok" class="main">${picks.length ? picks.length + '枚伏せる' : '伏せずに試合へ'}</button>`);
    if (cs) for (const i of side2) need('bet-' + i, 0, () => { bet = bet === i ? null : i; draw(); });
    need('ok', 0, () => { const r = { t: 'hide', cards: picks, bet }; picks = []; bet = null; answer?.(r); });
  } else if (G.phase === 'inv') {
    goal = { kind: 'site', ok: k => k !== G.inv }; tray('<b>警察署の力。捜査官を向かわせる</b><span>着いた場所を握る者に、証拠が1枚増える</span><span class="cue">行き先を街から選ぶ</span>', '');
  } else if (G.phase === 'blame') {
    tray('<b>新聞社の力。証拠1枚を誰に回すか</b><span>あなたは今週、証拠を' + p.gain + '枚受け取る</span>', '', owners([1, 2, 3], 'to') + '<button type="button" id="pass">回さない</button>');
    for (const i of [1, 2, 3]) need('to-' + i, 0, () => answer?.({ seat: i })); need('pass', 0, () => answer?.({ seat: null }));
  } else if (G.phase === 'draft') return market(true);
  $('tray').querySelectorAll('[data-c]').forEach(b => b.onclick = () => tap(+b.dataset.c));
  paint();
}
function tap(id) {
  const c = cardOf(id); if (!c) return;
  if (G.phase === 'hide' && c.k !== 'proof' && c.k !== 'kill') { if (picks.includes(id)) { picks = picks.filter(x => x !== id); sel = null; } else { if (picks.length === E.HIDE) picks.shift(); picks.push(id); sel = id; } } else sel = sel === id ? null : id;
  draw();
}
// 札を指でつかんで、街へ落とす
function drag(can) {
  $('tray').querySelectorAll('[data-c]').forEach(b => {
    b.onpointerdown = e => {
      const id = +b.dataset.c, c = cardOf(id), x0 = e.clientX, y0 = e.clientY; if (!can(c) || CARD[c.k].free) return; let g = null;
      const mv = e => { if (!g) { if (y0 - e.clientY < 14 && Math.abs(e.clientX - x0) < 24) return; g = b.cloneNode(true); g.id = ''; g.classList.add('ghost'); g.style.width = b.offsetWidth + 'px'; document.body.append(g); b.classList.add('gone'); sel = id; goal = { kind: 'site', ok: () => true }; paint(); } g.style.transform = `translate(${e.clientX - b.offsetWidth / 2}px,${e.clientY - b.offsetHeight * .8}px)`; const k = site(e.clientX, e.clientY); for (const s of SITES) $('tag-' + s).classList.toggle('over', s === k); };
      const end = e => { removeEventListener('pointermove', mv); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); if (!g) return; g.remove(); b.classList.remove('gone'); addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => removeEventListener('click', stop, true), 50); const k = e.type === 'pointerup' && site(e.clientX, e.clientY); if (k && answer) answer({ t: 'play', card: id, site: k }); else draw(); };
      addEventListener('pointermove', mv); addEventListener('pointerup', end); addEventListener('pointercancel', end);
    };
  });
}
const stop = e => { e.stopPropagation(); e.preventDefault(); };
const site = (x, y) => { const t = document.elementsFromPoint(x, y).find(e => SITES.includes(e.id?.slice(4)) && e.id.startsWith('tag-')); if (t) return t.id.slice(4); if (y > innerHeight - $('tray').offsetHeight) return null; const k = view.at(x, y); return SITES.includes(k) ? k : null; };

view.on(k => {
  hurry?.(); if (!G || G.over && !$('paper').hidden) return;
  if (answer && goal?.kind === 'site' && SITES.includes(k) && goal.ok(k)) return answer(G.phase === 'inv' ? { site: k } : { t: 'play', card: sel, site: k });
  if (k === 'inv') return info(D.inv); if (!k) { $('info').hidden = true; if (answer && sel) { sel = null; draw(); } return; } info(k);
}, () => {});

/* ---------- 場所とオーナーの説明 ---------- */
function info(k) {
  const b = $('info'); if (!SITES.includes(k)) {
    const s = +k[1], p = G.seats[s], held = SITES.filter(x => D.sites[x].own === s), n = E.WEEKS;
    b.innerHTML = `<button type="button" id="info-x">閉じる</button><h2>${CLUB[s].name}</h2><p>${p.w}勝${p.d}分${p.l}敗　得失点${p.gf - p.ga > 0 ? '+' : ''}${p.gf - p.ga}</p><p>握っている場所:${held.map(x => PLACE[x].name).join('、') || 'なし'}</p><p>使った汚い札:${Object.keys(p.used).filter(x => CARD[x].ev).map(x => `${CARD[x].name}${p.used[x] > 1 ? '×' + p.used[x] : ''}`).join('、') || 'なし'}</p>`;
  } else { const S = D.sites[k]; b.innerHTML = `<button type="button" id="info-x">閉じる</button><h2>${PLACE[k].name}</h2><p>${PLACE[k].power}</p><ul>${S.n.map((n, i) => [n, i]).filter(x => x[0]).sort((a, c) => c[0] - a[0]).map(([n, i]) => `<li>${club(i)}<b>${n}</b>${S.own === i ? '握っている' : ''}</li>`).join('') || '<li>誰もいない</li>'}</ul>${D.inv === k ? '<p class="red">捜査官がいる</p>' : ''}`; }
  b.hidden = false; $('info-x').onclick = () => { b.hidden = true; view.look(null); }; view.look(k);
}

/* ---------- 出来事を順に見せる ---------- */
const WHY = { accuse: '告発', inv: '捜査官' };
async function show(evs, id) {
  const live = () => id === run;
  for (let i = 0; i < evs.length && live(); i++) {
    const e = evs[i];
    if (e.t === 'week') { sync(); $('score').hidden = true; tray(`<b>第${e.week}週</b>${E.matches(G).map(([a, b]) => `<span class="vs">${club(a)}対${club(b)}</span>`).join('')}`, ''); await wait(1500); }
    if (e.t === 'play') {
      const c = CARD[e.k]; D.sites = structuredClone(G.sites); view.arc('s' + e.seat, e.site || 's' + (e.aim ?? e.seat), CLUB[e.seat].color);
      say(`<img src="${art[e.k]}" alt="">${club(e.seat)}<b>${c.name}</b>${e.site ? PLACE[e.site].name + 'へ' : e.aim != null ? club(e.aim) + 'へ' : '証拠を1枚消した'}${e.cut.map(([s, n]) => `<small>${CLUB[s].name}の駒が${n}つ消えた</small>`).join('')}`);
      D.ev = G.seats.map(p => p.ev + p.gain); await wait(e.seat === ME ? 350 : 500); if (!live()) return; paint(); await wait(e.seat === ME ? 500 : 950);
    }
    if (e.t === 'pass' && e.seat !== ME) { say(`${club(e.seat)}見送った`); paint(); await wait(650); }
    if (e.t === 'match') { say(''); const rest = []; while (evs[i + 1] && ['proof', 'fall', 'bet'].includes(evs[i + 1].t)) rest.push(evs[++i]); await saturday(e.res, rest, live); if (!live()) return; }
    if (e.t === 'inv') { D.inv = e.site; const o = evs[i + 1]?.t === 'proof' && evs[i + 1].why === 'inv' ? evs[++i] : null; say(`<b>捜査官</b>${e.by !== null ? club(e.by) + 'の手引きで' : ''}${PLACE[e.site].name}へ`); view.show(D); await wait(1500); if (!live()) return; if (o) { D.ev[o.seat]++; paint(); say(`${club(o.seat)}<b class="red">証拠+1</b>${PLACE[e.site].name}を握っていた`); await wait(1400); } }
    if (e.t === 'blame') { D.ev[e.seat]--; D.ev[e.to]++; paint(); say(`${club(e.seat)}新聞で${club(e.to)}に証拠を1枚なすりつけた`); await wait(1600); }
    if (e.t === 'clean') { sync(); say(''); market(false); await wait(500); }
    if (e.t === 'take') { const b = $('m-' + e.i); if (b) { b.classList.add('taken'); b.insertAdjacentHTML('beforeend', `<span class="stamp" ${hue(e.seat)}>${CLUB[e.seat].name}</span>`); } await wait(e.seat === ME ? 500 : 800); if (!live()) return; D.market.splice(e.i, 1); if (G.phase === 'draft') market(false); }
    if (e.t === 'trial') { await trial(live); return; }
  }
  if (live()) { say(''); if (!G.over && G.phase !== 'draft') sync(); }
}
function market(mine) {
  const who = G.phase === 'draft' ? G.wait[0] : null;
  tray(sel !== null && mine ? `<b>${CARD[G.market[sel].k].name}</b>${tell(G.market[sel].k)}` : `<b>${mine ? '札を1枚取る' : who != null ? CLUB[who].name + 'が選んでいる' : '日曜。新しい札'}</b><span>取った札は捨て札に入り、山札が切り直されると手に来る</span>`, `<div class="hand">${D.market.map((c, i) => `<button type="button" class="card ${c.k} ${mine && sel === i ? 'on' : ''}" id="m-${i}">${face(c.k)}</button>`).join('')}</div>`, mine && sel !== null ? '<button type="button" id="ok" class="main">これを取る</button>' : '');
  D.market.forEach((c, i) => $('m-' + i).onclick = () => { if (mine) { sel = sel === i ? null : i; draw(); } }); if (mine) need('ok', 0, () => answer?.({ i: sel }));
}

/* ---------- 土曜 ---------- */
async function saturday(res, rest, live) {
  const r = res.find(r => r.a === ME || r.b === ME), o = res.find(x => x !== r), m = r.a === ME ? 0 : 1, f = 1 - m, foe = [r.a, r.b][f];
  $('info').hidden = true; document.body.classList.add('night'); view.night(true, res.map(x => x.a)); view.match(true, r.a, r.a, r.b); view.look('s' + r.a);
  $('us').innerHTML = club(ME); $('them').innerHTML = club(foe); $('goals').textContent = '–'; $('score').hidden = false;
  let L = r.orig.map((cs, i) => cs.map(c => ({ ...c, val: CARD[c.k].pow || 0, off: false, by: i })));
  const row = (i, open) => `<div class="pile ${i === m ? 'me' : ''}">${L[i].map(c => `<div class="card ${open ? c.k : 'back'} ${c.off ? 'off' : ''} ${c.hot ? 'hot' : ''}" id="d-${c.id}">${open ? `<img src="${art[c.k]}" alt=""><strong>${CARD[c.k].name}</strong><span class="val">${c.off ? '無効' : ['photo', 'accuse'].includes(c.k) && !c.val ? '効' : c.val}</span>` : ''}</div>`).join('') || '<p>伏せ札なし</p>'}</div>`;
  const put = (open, title, sums) => tray(title, `<div class="duel">${row(m, open)}<div class="sum">${sums ? `<b>${sums[m]}</b><b>${sums[f]}</b>` : '<b>?</b><b>?</b>'}</div>${row(f, open)}</div>`, '', 'fight');
  put(false, `<b>土曜の夜</b><span>${CLUB[ME].name}対${CLUB[foe].name}</span>`); await wait(1700); if (!live()) return;
  const base = i => E.BASE - (E.holds(G, [r.a, r.b][1 - i], 'hospital') ? 1 : 0), calc = () => [0, 1].map(i => Math.max(0, base(i) + L[i].reduce((s, c) => s + (c.off ? 0 : c.val), 0)));
  L.forEach((cs, i) => cs.forEach(c => { if (c.k === 'whistle' && D.sites.referee.own === [r.a, r.b][i]) c.val = 7; }));
  put(true, '<b>同時にめくる</b>', calc()); for (const i of [0, 1]) for (const c of L[i]) { const from = { whistle: 'referee', chart: 'hospital', accuse: 'police', mole: 'press', photo: 'press' }[c.k]; if (from) view.arc(from, 's' + r.a, CLUB[[r.a, r.b][i]].color); }
  await wait(1700); if (!live()) return;
  const find = id => L.flat().find(c => c.id === id);
  for (const s of r.steps) {
    const who = s.side < 0 ? '' : club([r.a, r.b][s.side]); let t = ''; L.flat().forEach(c => c.hot = false);
    if (s.k === 'photo') { const c = find(s.id); c.off = c.hot = true; t = `${who}写真で「${CARD[c.k].name}」を消した`; }
    if (s.k === 'chart') { const c = find(s.id); c.val = 0; c.hot = true; t = `${who}診断書で「${CARD[c.k].name}」の力が0に`; }
    if (s.k === 'mole') { if (s.side < 0) t = '内通者どうしが鉢合わせ、何も起きない'; else { const g = find(s.got), v = find(s.gave), i = s.side; L[i][L[i].indexOf(v)] = g; L[1 - i][L[1 - i].indexOf(g)] = v; g.hot = v.hot = true; if (g.k === 'whistle') g.val = D.sites.referee.own === [r.a, r.b][i] ? 7 : 5; t = `${who}内通者が「${CARD[g.k].name}」と「${CARD[v.k].name}」を入れ替えた`; } }
    if (s.k === 'accuse') t = `${who}告発。相手の汚い札が見つかった`;
    put(true, `<b>${t}</b>`, calc()); await wait(1700); if (!live()) return;
  }
  L.flat().forEach(c => c.hot = false); const win = r.win === ME, g = [r.goals[m], r.goals[f]];
  put(true, `<b>${r.sum[m]}対${r.sum[f]}。${r.ref ? '笛が、審判協会を握る側に吹かれた。' : ''}${win ? '勝った' : r.win === null ? '引き分け' : '負けた'}</b>`, r.sum); $('goals').textContent = `${g[0]} - ${g[1]}`; if (r.win !== null) view.lure((r.win === r.a ? 1 : -1) * 5.6);
  D.pts = G.seats.map(p => p.pts); view.look(null); await wait(600); if (!live()) return; paint();
  const lines = rest.map(e => { if (e.t === 'proof') { D.ev[e.seat] += e.n; return `<li>${club(e.seat)}<b class="red">証拠+${e.n}</b>${CARD[e.why]?.name || WHY[e.why]}${e.why === 'accuse' ? 'された' : ''}</li>`; } if (e.t === 'fall') return `<li>${club(e.seat)}<b>勝点+2</b>負け筋</li>`; return `<li>${club(e.seat)}${e.hit ? '<b>勝点+1</b>賭けが当たった' : '賭けが外れた'}</li>`; });
  D.ev = G.seats.map((p, i) => D.ev[i]); await wait(1500); if (!live()) return;
  paint();
  await new Promise(ok => { tray('<b>第' + D.week + '週の結果</b>', `<ul class="res"><li>${club(ME)}<b>${g[0]} - ${g[1]}</b>${club(foe)}</li><li>${club(o.a)}<b>${o.goals[0]} - ${o.goals[1]}</b>${club(o.b)}</li></ul><ul class="res small">${lines.join('')}</ul>`, '<button type="button" id="ok" class="main">日曜へ</button>'); $('ok').onclick = ok; });
  document.body.classList.remove('night'); view.match(false); view.night(false); $('score').hidden = true;
}

/* ---------- 裁判と新聞 ---------- */
async function trial(live) {
  const o = G.over; D.ev = G.seats.map(p => p.ev); D.pts = G.seats.map(p => p.pts); D.sites = structuredClone(G.sites); paint(); store('save', null); say('');
  tray(`<b>裁判</b><span>証拠が一番多いオーナーが逮捕される</span>`, `<ul class="res bars">${[...CLUB.keys()].sort((a, b) => D.ev[b] - D.ev[a]).map(i => `<li>${club(i)}<i style="--n:${D.ev[i]}"></i><b>${D.ev[i]}</b></li>`).join('')}</ul>`); await wait(2600); if (!live()) return;
  if (o.jail !== null) { D.inv = 's' + o.jail; view.show(D); view.look('s' + o.jail); say(`<b>捜査官</b>${club(o.jail)}へ向かう`); await wait(2000); if (!live()) return; view.dead(o.jail); say(`${club(o.jail)}<b class="red">逮捕</b>`); await wait(2200); if (!live()) return; }
  view.look('s' + o.win); say(`${club(o.win)}<b>優勝</b>`); await wait(2200); if (!live()) return; view.look(null); await wait(900); if (!live()) return;
  const p = paper(); meta.papers.unshift(p); meta.papers.length = Math.min(40, meta.papers.length); store('meta', meta); front(p, false);
}
function paper() {
  const o = G.over, N = i => CLUB[i].name, me = G.seats[ME], raw = E.ranking(G)[0], u = me.used, r = o.rank.indexOf(ME) + 1; let head, sub;
  if (o.jail === ME) { head = raw === ME ? '首位のオーナー、逮捕' : 'サルディオのオーナー逮捕'; sub = raw === ME ? `優勝は${N(o.win)}に。勝点${me.pts}は記録から消える` : `優勝は${N(o.win)}。証拠${me.ev}枚が裁判所に積まれた`; }
  else if (o.win === ME) { head = !me.ev ? '潔白の優勝' : raw === o.jail ? '繰り上げ優勝' : u.kill ? '消えた者たちと優勝杯' : u.whistle > 1 ? '買われた笛、買われた優勝' : u.lose ? '負けて獲った優勝' : 'サルディオ、優勝'; sub = raw === o.jail ? `首位だった${N(raw)}のオーナーは、祝賀会ではなく獄中へ` : o.jail === null ? '裁判所は、誰の名前も呼ばなかった' : `${N(o.jail)}のオーナーは証拠${G.seats[o.jail].ev}枚で逮捕`; }
  else { head = `優勝は${N(o.win)}`; sub = `サルディオは${r}位。${o.jail === null ? '逮捕者は出なかった' : `${N(o.jail)}のオーナーは逮捕`}`; }
  const T = { kill: l => l.site && `${PLACE[l.site].name}で人が消えた。${N(l.seat)}の車が目撃されている。`, crash: l => l.site ? `${PLACE[l.site].name}前の事故。${N(l.seat)}の関与が噂される。` : `${N(l.seat)}の対戦相手の車が、試合前に橋から落ちた。`, whistle: l => !l.site && `${N(l.seat)}の試合で、説明のつかない笛が吹かれた。`, chart: l => !l.site && `${N(l.seat)}の対戦相手に、存在しない病名の診断書。`, mole: l => !l.site && `${N(l.seat)}は、相手の作戦を前夜に知っていた。`, accuse: l => l.aim != null && `${N(l.seat)}が${N(l.aim)}の不正を告発した。`, blame: l => `${N(l.seat)}を追う記事が、なぜか${N(l.aim)}の記事に変わった。`, scape: l => `${N(l.seat)}の書類が、${N(l.aim)}の金庫から見つかった。`, lose: l => !l.site && `${N(l.seat)}は、負ける前から笑っていた。` }, W = ['kill', 'crash', 'scape', 'blame', 'lose', 'accuse', 'mole', 'whistle', 'chart'];
  const seen = new Set(), body = G.log.filter(l => T[l.k]).sort((a, b) => W.indexOf(a.k) - W.indexOf(b.k)).map(l => [l.week, T[l.k](l), l.k]).filter(x => x[1] && !seen.has(x[1]) && seen.add(x[1])).filter((x, i, a) => a.slice(0, i).filter(y => y[2] === x[2]).length < 2).slice(0, 6).sort((a, b) => a[0] - b[0]).map(x => x.slice(0, 2));
  return { head, sub, body: body.length ? body : [[6, '不正の痕跡は見つからなかった。']], table: o.rank.map((i, n) => [i, i === o.jail ? '逮捕' : n + 1 + '位', G.seats[i].pts, G.seats[i].ev]), r: o.jail === ME ? '逮捕' : r + '位', pts: me.pts };
}
function front(p, old) {
  const d = $('paper'); let img = ''; try { img = view.photo(); } catch { /* 写真なしで刷る */ }
  $('tray').hidden = true; say(''); $('info').hidden = true; $('owners').hidden = true;
  d.innerHTML = `<article><header><b>港湾日報</b><span>第6週　月曜日</span></header><h2>${p.head}</h2><figure>${img ? `<img alt="街の模型" src="${img}">` : ''}</figure><section><h3>${p.sub}</h3>${p.body.map(b => `<p><b>第${b[0]}週</b>${b[1]}</p>`).join('')}</section><table><thead><tr><th></th><th></th><th>勝点</th><th>証拠</th></tr></thead><tbody>${p.table.map(t => `<tr class="${t[0] === ME ? 'me' : ''}"><td>${t[1]}</td><td>${CLUB[t[0]].name}</td><td>${t[2]}</td><td>${t[3]}</td></tr>`).join('')}</tbody></table></article><div class="after">${old ? '' : '<button type="button" id="again">もう一度</button>'}<button type="button" id="to-title">${old ? '閉じる' : '題名の画面へ'}</button></div>`;
  d.hidden = false; d.scrollTop = 0; $('to-title').onclick = () => { d.hidden = true; title(); }; if (!old) $('again').onclick = () => { d.hidden = true; begin(); };
}

/* ---------- 進行 ---------- */
async function loop() {
  const id = ++run; answer = null; let first = true;
  while (G && !G.over && id === run) {
    const w = E.waiting(G), s = w.find(i => i !== ME) ?? w[0]; let cmd;
    if (first && G.phase === 'city' && !G.turn) { first = false; await show([{ t: 'week', week: G.week }], id); if (id !== run) return; }
    first = false;
    if (s === ME) { cmd = await ask(); if (id !== run) return; }
    else { if (G.phase === 'city') { paint(); idle(s); await wait(420); if (id !== run) return; } if (G.phase === 'draft') { market(false); await wait(500); if (id !== run) return; } cmd = decide(E.seen(G, s), s, CLUB[s].nature); }
    const ev = E.apply(G, s, cmd); store('save', G.over ? null : G); await show(ev, id);
  }
}
const idle = s => tray(`<b>${CLUB[s].name}の番</b>`, handHtml(() => false, () => true), '', 'idle');
function enter() { document.body.classList.remove('titled'); for (const k of ['title', 'side', 'paper', 'info']) $(k).hidden = true; $('owners').hidden = false; view.drift(false); view.night(false); view.match(false); view.show(null); view.face(); view.look(null); sel = null; picks = []; bet = null; sync(); loop(); }
function begin() { G = E.create(crypto.getRandomValues(new Int32Array(1))[0]); store('save', G); enter(); }
function title() {
  run++; hurry?.(); answer = null; G = null; for (const k of ['side', 'tray', 'info', 'owners', 'score', 'paper']) $(k).hidden = true; say(''); document.body.classList.remove('night'); document.body.classList.add('titled'); $('title').hidden = false;
  view.show(null); view.match(false); view.tray(0); view.night(true, [0, 1, 2, 3]); view.drift(true); view.look(null);
  const s = load('save', null), ok = s?.v === 2 && !s.over;
  $('menu').innerHTML = (ok ? `<button type="button" id="cont">続きから<span>第${s.week}週</span></button>` : '') + `<button type="button" id="new">始める</button><button type="button" id="how">遊び方</button><button type="button" id="old">過去の一面<span>${meta.papers.length ? meta.papers.length + '枚' : ''}</span></button>`;
  if (ok) $('cont').onclick = () => { G = s; enter(); }; $('new').onclick = begin; $('how').onclick = () => side('how'); $('old').onclick = () => side('papers');
}
const SIDE = {
  how: () => `<h2>遊び方</h2><p>4人のオーナーが、6週の総当たりで勝点を争う。ただし最後の裁判で、<b>証拠を一番多く持つ者は逮捕され、失格になる</b>。</p>
    <ol><li><b>月曜</b>札を5枚引く。</li><li><b>平日</b>順番に3枚ずつ街へ出す。駒が一番多い者が、その場所の力を使える。</li><li><b>金曜</b>残った札から2枚まで、試合に伏せる。</li><li><b>土曜</b>相手と同時にめくり、力の大きい側が勝つ。勝てば勝点3、引き分けは1。</li><li><b>日曜</b>捜査官が動く。順位の低い者から新しい札を取る。</li></ol>
    <p>同じ札を街にも試合にも使える。街で使い切れば、試合が手薄になる。</p><h3>場所の力</h3><dl>${SITES.map(k => `<div><dt>${PLACE[k].name}</dt><dd>${PLACE[k].power}</dd></div>`).join('')}</dl><h3>札</h3><div class="all">${Object.keys(CARD).map(k => `<div class="card ${k}">${face(k)}<p>${tell(k)}</p></div>`).join('')}</div>`,
  papers: () => `<h2>過去の一面</h2>${meta.papers.length ? `<ul class="old">${meta.papers.map((p, i) => `<li><button type="button" id="old-${i}" data-old="${i}"><b>${p.head}</b><span>${p.r}　勝点${p.pts}</span></button></li>`).join('')}</ul>` : '<p>まだ一枚もない。</p>'}`,
  menu: () => `<h2>メニュー</h2><div class="list"><button type="button" id="m-how">遊び方と札の一覧</button><button type="button" id="m-fast">進む速さ<span>${meta.fast ? '速い' : '普通'}</span></button><button type="button" id="m-quit">題名の画面へ<span>続きから再開できる</span></button></div>`,
};
function side(k) {
  const d = $('side'); d.innerHTML = `<button type="button" id="side-x">閉じる</button>${SIDE[k]()}`; d.hidden = false; d.scrollTop = 0; $('side-x').onclick = () => d.hidden = true;
  if (k === 'menu') { $('m-how').onclick = () => side('how'); $('m-fast').onclick = () => { meta.fast = !meta.fast; store('meta', meta); side('menu'); }; $('m-quit').onclick = title; }
  d.querySelectorAll('[data-old]').forEach(b => b.onclick = () => { d.hidden = true; $('title').hidden = true; front(meta.papers[b.dataset.old], true); });
}
addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('side').hidden) $('side').hidden = true; else if (sel !== null && answer) { sel = null; draw(); } } });
$('toast').onclick = () => hurry?.(); addEventListener('resize', () => { if (!$('tray').hidden) view.tray($('tray').offsetHeight); });
title();
