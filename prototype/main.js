import * as THREE from 'three';
import { build, shade, sites, lands, oval, onLand, W, D } from './city.js';

const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = t => t * t * (3 - 2 * t);

/* ---------- 台本(すべて試作用の仮の内容) ---------- */
const DATA = {
  stadium: { name: 'スタジアム', who: 'あなたのクラブ', note: '収容2万4千。土曜の夜、街の全員がここを見る。', state: 'own', fixed: 1,
    rows: [['次の相手', '首位 モンテクラロ'], ['予想', 'まともにやれば負ける']] },
  referee: { name: '審判協会', who: '割当主任 ヴァーゴ', note: '誰がどの試合で笛を吹くかを、一人で決めている。', state: 'own', how: 'threat',
    rows: [['弱み', '息子のひき逃げを揉み消した'], ['試合では', '一度だけ、判定をこちらに倒せる']],
    after: { buy: '年俸の3倍を受け取った。次はもっと欲しがる。', threat: '従っている。ただし毎晩、告発状を書いては破っている。', favor: '息子の国外行きを手配した。恩は感じている。', kill: '席は空いた。後任が誰になるかは、協会が決める。' } },
  hospital: { name: '病院', who: '院長 ベルトーニ', note: '両クラブの選手が、ここで検査を受ける。', state: '',
    rows: [['弱み', '治験で死者を出し、記録を差し替えた'], ['試合では', '相手の主力を診断書で欠場させる']],
    after: { buy: '新病棟の寄付として処理した。帳簿に名前が残る。', threat: '署名した。手が震えていたのを看護師が見ている。', favor: '差し替えた記録の原本を、こちらで預かることにした。', kill: '院長室は空いた。原本の行方が分からなくなった。' } },
  press: { name: '新聞社', who: '編集長 ダミアーニ', note: '首位モンテクラロのオーナーが、この新聞の株を持っている。', state: 'rival',
    rows: [['弱み', 'まだ掴んでいない'], ['試合では', '疑惑の判定を、翌朝の一面にする']],
    after: { buy: '広告枠を1年分買った。向こうの株主が気づくのは時間の問題だ。', threat: '黙った。だが部下の記者が、黙った理由を調べ始めた。', favor: '首位クラブの醜聞を渡した。貸しが一つできた。', kill: '翌朝の一面は、編集長の顔写真になった。' } },
  police: { name: '警察署', who: '署長 コスタ', note: '定年まで2年。面倒を何より嫌う。', state: '',
    rows: [['弱み', '別宅の家賃が給料より高い'], ['試合では', '騒ぎが起きても、捜査を遅らせる']],
    after: { buy: '別宅の家主がこちらの名義に変わった。', threat: '従うと言った。目は従っていなかった。', favor: '長年追っていた密輸犯を一人、差し出した。', kill: '署長の葬儀に、首都の捜査官が来ていた。' } },
  casino: { name: '賭場', who: '胴元 リッツォ', note: '街の賭け金は、必ず一度この男の手を通る。', state: 'own', how: 'buy',
    rows: [['弱み', '上がりを組織に少なく報告している'], ['試合では', 'どちらに賭けが集まるか分かる']],
    after: { buy: '売上の2割で話がついた。金が止まれば終わる仲だ。', threat: '笑って頷いた。こういう男が一番危ない。', favor: '借金の取り立てを一件、肩代わりした。', kill: '賭場は三日閉まった。四日目に、知らない男が座っていた。' } },
  port: { name: '港', who: '組合長 マルケージ', note: '荷も人も、記録に残さず動かせる。', state: '',
    rows: [['弱み', '組合費で弟の借金を返した'], ['試合では', '証人を、その夜のうちに船に乗せる']],
    after: { buy: 'コンテナ一つにつき定額。分かりやすい男だ。', threat: '埠頭の若い衆が、こちらの車の番号を控えた。', favor: '弟の借金を消した。組合長は初めて頭を下げた。', kill: '港は一日止まった。組合は犯人を探している。' } },
};
const WAYS = [['buy', '買う', '早い。金が切れたら裏切る'], ['threat', '脅す', '安い。恨みが残る'], ['favor', '恩を売る', '遅い。簡単には裏切らない'], ['kill', '消す', '後任は選べない']];
const HOW = { buy: '金で握っている', threat: '脅して握っている', favor: '恩で握っている' };
const fresh = () => Object.fromEntries(Object.entries(DATA).map(([k, d]) => [k, { s: d.state, how: d.how, hit: 0 }]));
let st = fresh();

/* ---------- 描画の土台 ---------- */
let gl;
try { gl = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); }
catch { $('wait').textContent = 'この端末では立体表示(WebGL)が使えないため、模型を表示できません。'; throw new Error('WebGL unavailable'); }
const small = Math.min(innerWidth, innerHeight) < 700;
gl.setPixelRatio(Math.min(devicePixelRatio, 2));
gl.toneMapping = THREE.NeutralToneMapping;
gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 20, 700);
const ROOM = [new THREE.Color('#26332d'), new THREE.Color('#0c1210')];
scene.background = ROOM[0].clone();

const parts = build(), ao = shade();
const U = { uShade: { value: ao.map }, uMax: { value: ao.max }, uNight: { value: 0 }, uSize: { value: new THREE.Vector2(W, D) } };

// 陰り、壁の窓、夜の窓明かりを標準材質に足す
function paint(color, { rough = .92, glow = 0, windows = true } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough });
  m.userData.glow = { value: glow }; m.customProgramCacheKey = () => 'model' + windows;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { uGlow: m.userData.glow });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      ${windows ? 'attribute vec3 wall; varying vec3 vWall;' : ''} varying vec3 vAt;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      vec4 at = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        at = instanceMatrix * at;
      #endif
      vAt = (modelMatrix * at).xyz; ${windows ? 'vWall = wall;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D uShade; uniform float uMax, uNight, uGlow; uniform vec2 uSize; varying vec3 vAt;
      ${windows ? 'varying vec3 vWall;' : ''}
      float hash(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 hh = texture2D(uShade, vAt.xz / uSize + .5).rg * uMax;
      float occ = 1. - .5 * clamp((hh.r - vAt.y) / 2.4, 0., 1.) - .34 * clamp((hh.g - vAt.y) / 2.6, 0., 1.);
      diffuseColor.rgb *= occ;
      float lit = 0.;
      ${windows ? `if (vWall.z >= 0.) {
        vec2 q = vWall.xy / vec2(.46, .56), f = fract(q), w = fwidth(q);
        float sharp = 1. - smoothstep(.35, .95, max(w.x, w.y));
        vec2 e = smoothstep(vec2(.24, .22), vec2(.24, .22) + w, f) * (1. - smoothstep(vec2(.76, .8) - w, vec2(.76, .8), f));
        float pane = e.x * e.y;
        float on = step(1. - mix(.3, .8, uGlow), hash(vec3(floor(q), vWall.z * 91.)));
        diffuseColor.rgb *= 1. - .34 * mix(.3, pane, sharp);
        lit = mix(.3 * mix(.3, .8, uGlow), pane * on, sharp) * uNight;
      }` : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(1., .74, .4) * lit * 1.25 + diffuseColor.rgb * uGlow * uNight * .34;`);
  };
  return m;
}
const solid = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m; };
const TINT = { own: new THREE.Color('#f4c10a'), rival: new THREE.Color('#141a17'), '': new THREE.Color('#f7f7f3'), gone: new THREE.Color('#87918b'), hit: new THREE.Color('#d8361f') };

// 台座と海
solid(new THREE.BoxGeometry(W, 2.8, D), paint('#1c4a45', { rough: .32, windows: false }), false).position.y = -2.5;
const rim = new THREE.MeshStandardMaterial({ color: '#6b4a30', roughness: .55 });
for (const [x, z, w, d] of [[0, D / 2 + .5, W + 2, 1], [0, -D / 2 - .5, W + 2, 1], [W / 2 + .5, 0, 1, D], [-W / 2 - .5, 0, 1, D]]) solid(new THREE.BoxGeometry(w, 4, d), rim).position.set(x, -2.1, z);
const table = solid(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ color: '#33453d', roughness: 1 }), false); table.rotation.x = -Math.PI / 2; table.position.y = -4.1;
for (const l of lands) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(l.map(p => new THREE.Vector2(p[0], -p[1]))), { depth: 1.2, bevelEnabled: false });
  g.rotateX(-Math.PI / 2); g.translate(0, -1.2, 0); solid(g, paint('#d5d7d0', { windows: false }));
}
solid(parts.city.geometry(), paint('#ecece6'));
{ const geo = new THREE.IcosahedronGeometry(1, 1), t = new THREE.InstancedMesh(geo, paint('#8fa08f', { windows: false }), parts.trees.length), m = new THREE.Matrix4();
  parts.trees.forEach(([x, z, r], i) => t.setMatrixAt(i, m.makeScale(r, r * 1.15, r).setPosition(x, r * 1.25, z))); t.castShadow = t.receiveShadow = true; scene.add(t); }

const S = parts.stadium, white = paint('#f7f7f3');
solid(S.body.geometry(), white); solid(S.seats.geometry(), paint('#f4c10a', { glow: .5, windows: false }));
const grass = ['#4d8a45', '#5a9950'].map(c => paint(c, { windows: false }));
solid(S.grassA.geometry(), grass[0], false); solid(S.grassB.geometry(), grass[1], false); solid(S.line.geometry(), paint('#ffffff', { windows: false }), false);
const lampMat = new THREE.MeshStandardMaterial({ color: '#e8e8e2', emissive: '#fff6dc', emissiveIntensity: 0 }); solid(S.lamp.geometry(), lampMat);

const marks = {}, picks = [];
for (const [k, m] of Object.entries(parts.marks)) if (k !== 'stadium') { const mat = paint('#fff'); mat.color.copy(TINT[st[k].s]); marks[k] = solid(m.geometry(), mat); }
for (const [k, s] of Object.entries(sites)) { const b = new THREE.Mesh(new THREE.BoxGeometry(s.keep[0] * 2, s.top, s.keep[1] * 2), new THREE.MeshBasicMaterial({ visible: false })); b.position.set(s.at[0], s.top / 2, s.at[1]); b.name = k; b.updateMatrixWorld(); picks.push(b); }

/* ---------- 光 ---------- */
const sky = new THREE.HemisphereLight('#f2f6f3', '#7d8a80', 1.35), sun = new THREE.DirectionalLight('#fffaf0', 3.3);
sun.position.set(-78, 74, 34); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 2048 : 4096);
Object.assign(sun.shadow.camera, { left: -84, right: 84, top: 66, bottom: -62, near: 10, far: 240 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .06; sun.shadow.radius = 2.4;
const flood = new THREE.PointLight('#fff4da', 0, 34, 1.5); flood.position.set(-13, 9, 20);
scene.add(sky, sun, flood);
const SKY = [new THREE.Color('#f2f6f3'), new THREE.Color('#7fa8a0')], SUN = [new THREE.Color('#fffaf0'), new THREE.Color('#a9d0c8')];
// 照明塔からピッチへ落ちる光の筋
const beam = new THREE.MeshBasicMaterial({ color: '#fff2cf', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, vertexColors: true });
for (const [x, z] of S.pylons) {
  const [cx, cz] = sites.stadium.at, g = new THREE.BufferGeometry(), p = [], c = [], foot = oval(lerp(cx, x, .12), lerp(cz, z, .12), 5.4, 3.6, 20);
  foot.forEach((a, i) => { const b = foot[(i + 1) % 20]; p.push(x, 9.3, z, a[0], .2, a[1], b[0], .2, b[1]); c.push(1, 1, 1, 0, 0, 0, 0, 0, 0); });
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const m = new THREE.Mesh(g, beam); m.renderOrder = 3; scene.add(m);
}

/* ---------- 握った拠点とスタジアムを結ぶ線 ---------- */
const wires = {}, wireMat = new THREE.MeshBasicMaterial({ color: '#f4c10a' }), beadGeo = new THREE.SphereGeometry(.62, 16, 12);
for (const [k, s] of Object.entries(sites)) if (k !== 'stadium') {
  const [x, z] = s.at, [cx, cz] = sites.stadium.at, d = Math.hypot(x - cx, z - cz), g = 1 - 13 / d;
  const a = new THREE.Vector3(x, s.top * .86, z), b = new THREE.Vector3(lerp(x, cx, g), 5.2, lerp(z, cz, g));
  const curve = new THREE.QuadraticBezierCurve3(a, new THREE.Vector3((a.x + b.x) / 2, 8 + d * .2, (a.z + b.z) / 2), b);
  const line = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, .1, 6), wireMat), bead = new THREE.Mesh(beadGeo, wireMat);
  bead.visible = false; scene.add(line, bead);
  wires[k] = { curve, line, bead, len: line.geometry.index.count, t: -1, show: st[k].s === 'own' ? 1 : 0 };
}

/* ---------- 選手(試合中だけ動く) ---------- */
const men = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.16, .42, 3, 8), new THREE.MeshStandardMaterial({ roughness: .6 }), 22), ball = new THREE.Mesh(new THREE.SphereGeometry(.16, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff' }));
const FORM = [[-.95, 0], [-.68, -.7], [-.74, -.25], [-.74, .25], [-.68, .7], [-.4, -.5], [-.46, 0], [-.4, .5], [-.08, -.6], [-.02, 0], [-.08, .6]];
for (let i = 0; i < 22; i++) men.setColorAt(i, i < 11 ? TINT.own : TINT.rival);
men.frustumCulled = false; men.visible = ball.visible = false; scene.add(men, ball);
const pos = Array.from({ length: 22 }, (_, i) => { const f = FORM[i % 11], q = i < 11 ? 1 : -1; return [f[0] * 7.4 * q, f[1] * 4.4 * q]; });
let bx = 0, bz = 0, lure = null;
function play(t, dt) {
  const tx = lure ?? Math.sin(t * .62) * 5.2 + Math.sin(t * 1.7) * 1.6, tz = lure != null ? 0 : Math.sin(t * .93 + 1) * 3.2 + Math.cos(t * 2.1);
  const k = 1 - Math.exp(-dt * 2.6); bx = lerp(bx, clamp(tx, -7.7, 7.7), k); bz = lerp(bz, clamp(tz, -4.5, 4.5), k);
  const m = new THREE.Matrix4(), [cx, cz] = sites.stadium.at;
  let near = [-1, -1], nd = [99, 99]; pos.forEach((p, i) => { const d = Math.hypot(p[0] - bx, p[1] - bz), s = i < 11 ? 0 : 1; if (i % 11 && d < nd[s]) { nd[s] = d; near[s] = i; } });
  pos.forEach((p, i) => {
    const f = FORM[i % 11], q = i < 11 ? 1 : -1, keeper = i % 11 === 0;
    let gx = f[0] * 7.4 * q + (keeper ? 0 : bx * .42 + q * 1.2), gz = f[1] * 4.4 * q + bz * (keeper ? .15 : .28) + Math.sin(t * 1.3 + i * 2) * .3;
    if (near.includes(i)) { gx = bx - q * .3; gz = bz + (i < 11 ? .2 : -.2); }
    const e = 1 - Math.exp(-dt * (near.includes(i) ? 3 : 1.6)); p[0] = lerp(p[0], clamp(gx, -7.6, 7.6), e); p[1] = lerp(p[1], clamp(gz, -4.6, 4.6), e);
    men.setMatrixAt(i, m.makeTranslation(cx + p[0], .45, cz + p[1]));
  });
  men.instanceMatrix.needsUpdate = true; ball.position.set(cx + bx, .24, cz + bz);
}

/* ---------- 視点 ---------- */
const eye = { az: .3, el: .66, d: 1, x: 0, z: 0, sx: 0, sy: 0 }, goal = { ...eye }, face = () => innerWidth < 760 ? [-1.2, .78] : [.3, .66];
[goal.az, goal.el] = face();
let vw = 1, vh = 1, night = 0, nightTo = 0, chosen = null, dirty = 3;
const fit = () => { const a = vw / vh; return a > 1.45 ? 238 : a > .8 ? 238 * 1.45 / a : 450; };
const home = () => Object.assign(goal, { x: 0, z: 0, d: 1 });
function frame() {
  const panel = !$('panel').hidden, narrow = vw <= 760;
  goal.sx = panel && !narrow ? 186 : 0; goal.sy = panel && narrow ? vh * .27 : match ? -24 : narrow ? 4 : 0;
  dirty = 3;
}
function resize() { vw = innerWidth; vh = innerHeight; gl.setSize(vw, vh, false); cam.aspect = vw / vh; frame(); }
function aim() {
  const d = fit() * eye.d, c = Math.cos(eye.el);
  cam.position.set(eye.x + Math.sin(eye.az) * c * d, Math.sin(eye.el) * d, eye.z + Math.cos(eye.az) * c * d); cam.lookAt(eye.x, 0, eye.z);
  cam.setViewOffset(vw, vh, eye.sx, eye.sy, vw, vh);
}

/* ---------- 名札 ---------- */
const tags = {}, v3 = new THREE.Vector3();
for (const k of Object.keys(sites)) { const b = document.createElement('button'); b.type = 'button'; b.id = 'tag-' + k; b.textContent = DATA[k].name; b.onclick = () => select(k); $('labels').append(b); tags[k] = b; }
function dress() { for (const k in tags) tags[k].className = (st[k].hit ? 'hit' : st[k].s) + (chosen === k ? ' on' : ''); }
function place() { for (const [k, s] of Object.entries(sites)) { v3.set(s.at[0], s.top + .6, s.at[1]).project(cam); tags[k].style.transform = `translate(${Math.round((v3.x + 1) / 2 * vw)}px,${Math.round((1 - v3.y) / 2 * vh - (vw <= 760 ? 44 : 48))}px)`; } }

/* ---------- 拠点の書面 ---------- */
function select(k) {
  if (match) return;
  chosen = k; dress();
  const p = $('panel'), d = DATA[k], s = st[k];
  if (!k) { p.hidden = true; document.body.classList.remove('open'); home(); frame(); return; }
  const told = d.fixed ? '' : s.s === 'gone' ? `<p class="done gone"><b>空席</b><br>${d.after.kill}</p>` : s.s === 'own' ? `<p class="done"><b>${HOW[s.how]}</b><br>${d.after[s.how]}</p>` : s.s === 'rival' ? '<p class="done rival"><b>首位クラブが握っている</b></p>' : '';
  const ways = d.fixed || s.s === 'gone' ? '' : `<div class="ways">${WAYS.filter(w => s.s !== 'own' || w[0] === 'kill').map(w => `<button type="button" id="way-${w[0]}" data-way="${w[0]}" class="${w[0]}"><b>${w[1]}</b><span>${w[2]}</span></button>`).join('')}</div>`;
  p.innerHTML = `<div class="top"><h2>${d.name}</h2><button type="button" class="x" id="close">閉じる</button></div>
    <p class="who">${s.s === 'gone' ? '後任は未定' : d.who}</p><p class="note">${d.note}</p>
    <dl>${d.rows.map(r => `<div><dt>${r[0]}</dt><dd>${r[1]}</dd></div>`).join('')}</dl>${told}${ways}`;
  p.hidden = false; p.scrollTop = 0; document.body.classList.add('open');
  $('close').onclick = () => select(null);
  p.querySelectorAll('[data-way]').forEach(b => b.onclick = () => act(k, b.dataset.way));
  Object.assign(goal, { x: sites[k].at[0], z: sites[k].at[1], d: vw <= 760 ? .4 : .5 }); frame();
}
function act(k, w) { st[k] = { s: w === 'kill' ? 'gone' : 'own', how: w, hit: 0 }; select(k); if (w !== 'kill') wires[k].t = 0; }

/* ---------- 試合の夜 ---------- */
let match = null;
const own = k => st[k].s === 'own';
function script() {
  const e = [];
  e.push([6, own('casino') ? 'casino' : null, own('casino') ? '賭場から。金はほとんどモンテクラロに乗っている。' : '賭場の動きは、こちらには見えない。']);
  e.push([17, own('hospital') ? 'hospital' : null, own('hospital') ? '相手の10番がいない。病院の診断書が、今朝届いた。' : '相手の10番が、今日もよく走っている。']);
  e.push([33, null, '失点。モンテクラロが先に取った。', -1]);
  e.push([55, null, own('hospital') ? '同点。10番のいない中盤を、一気に抜けた。' : '決定機。惜しくも枠の外。', own('hospital') ? 1 : 0]);
  e.push([76, own('referee') ? 'referee' : null, 'エリア内で接触。主審は、笛をくわえたまま止まっている。', 0, own('referee')]);
  e.push([90, null, '']);
  return e;
}
function start() {
  select(null); for (const k in st) st[k].hit = 0; dress();
  match = { t: 0, i: 0, hold: 0, a: 0, b: 0, ev: script(), whistle: false, over: false, ask: false };
  nightTo = 1; document.body.classList.add('night'); men.visible = ball.visible = true;
  $('score').hidden = false; $('when').textContent = '第7週 土曜の夜'; $('goals').textContent = '0 - 0'; $('clock').textContent = '0分'; $('call').textContent = '';
  $('go').textContent = '結果まで飛ばす'; Object.assign(goal, { x: -4, z: 5, d: .86 }); frame();
}
function tally(g) { if (g > 0) match.a++; if (g < 0) match.b++; $('goals').textContent = `${match.a} - ${match.b}`; }
function fire(e) {
  $('call').textContent = e[2]; if (e[1]) wires[e[1]].t = 0;
  if (e[3]) { tally(e[3]); lure = e[3] * 7.7; }
  match.hold = 2.6;
  if (e[4]) ask();
}
function ask() {
  match.ask = true; lure = 6; const d = $('decide');
  d.innerHTML = '<p>主審がこちらを見ている。ヴァーゴの名前を使えるのは、一度だけ。</p><div><button type="button" id="whistle"><b>吹かせる</b>PK。新聞社が嗅ぎつける</button><button type="button" id="wave"><b>流す</b>今夜は使わない</button></div>';
  d.hidden = false; $('whistle').onclick = () => answer(true); $('wave').onclick = () => answer(false); $('whistle').focus({ preventScroll: true });
}
function answer(y) {
  $('decide').hidden = true; match.ask = false; match.whistle = y; match.hold = 2.8;
  if (y) { tally(1); lure = 7.7; wires.referee.t = 0; $('call').textContent = 'PK。決めた。スタンドの半分は喜び、半分は主審を見ている。'; }
  else { lure = null; $('call').textContent = 'プレーは続く。貸しは残した。'; }
}
function finish() {
  const m = match; m.over = true; m.hold = 0; lure = null; $('decide').hidden = true; $('clock').textContent = '終了';
  const r = m.a > m.b ? '勝利。' : m.a < m.b ? '敗戦。' : '引き分け。';
  if (m.whistle && st.press.s === 'rival') { st.press.hit = 1; $('call').textContent = r + '新聞社の灯りが消えない。明日の一面は、あの判定になる。'; }
  else if (m.whistle && own('press')) { $('call').textContent = r + '新聞社は、あの判定を記事にしなかった。'; wires.press.t = 0; }
  else if (m.whistle) $('call').textContent = r + '判定への抗議が、協会に届いている。';
  else $('call').textContent = r + (m.a < m.b ? '街は、負けたクラブに冷たい。' : '街は静かに眠った。');
  dress(); $('go').textContent = '街へ戻る'; dirty = 3;
}
function skip() {
  while (match.i < match.ev.length - 1) { const e = match.ev[match.i++]; if (e[3]) tally(e[3]); }
  finish();
}
function dawn() { match = null; lure = null; nightTo = 0; document.body.classList.remove('night'); men.visible = ball.visible = false; $('score').hidden = true; $('go').textContent = '試合の夜へ'; $('when').textContent = '第7週 日曜'; home(); frame(); }
$('go').onclick = () => !match ? start() : match.over ? dawn() : skip();
$('reset').onclick = () => { if (match) dawn(); st = fresh(); $('decide').hidden = true; $('when').textContent = '第7週 金曜'; select(null); [goal.az, goal.el] = face(); };

/* ---------- 操作 ---------- */
const view = $('view'), ptr = new Map(); let moved = 0, pinch = 0, mid = null;
view.onpointerdown = e => { view.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) moved = 0; pinch = 0; mid = null; };
view.oncontextmenu = e => e.preventDefault();
// 画面上の移動量だけ、街を水平にずらす
const pan = (dx, dy) => {
  const k = 2 * Math.tan(Math.PI / 15) * fit() * eye.d / vh, c = Math.cos(eye.az), s = Math.sin(eye.az), q = dy / Math.sin(eye.el);
  goal.x = clamp(goal.x - (dx * c + q * s) * k, -60, 60); goal.z = clamp(goal.z - (-dx * s + q * c) * k, -40, 40);
};
view.onpointermove = e => {
  const p = ptr.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
  if (ptr.size === 1 && (e.buttons === 2 || e.shiftKey)) pan(dx, dy);
  else if (ptr.size === 1) { if (moved > 6) { goal.az -= dx * .005; goal.el = clamp(goal.el + dy * .004, .34, 1.35); } }
  else { const [a, b] = [...ptr.values()], l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) goal.d = clamp(goal.d * pinch / l, .3, 1.25); pinch = l; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (mid) pan(m[0] - mid[0], m[1] - mid[1]); mid = m; }
  dirty = 3;
};
const up = e => {
  if (!ptr.delete(e.pointerId)) return; pinch = 0; mid = null;
  if (e.type === 'pointerup' && moved <= 6 && !ptr.size) { const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(e.clientX / vw * 2 - 1, 1 - e.clientY / vh * 2), cam); const h = r.intersectObjects(picks)[0]; select(h ? h.object.name : null); }
};
view.onpointerup = view.onpointercancel = up;
view.addEventListener('wheel', e => { e.preventDefault(); goal.d = clamp(goal.d * Math.exp(e.deltaY * .001), .3, 1.25); dirty = 3; }, { passive: false });
addEventListener('keydown', e => { if (e.key === 'Escape' && chosen) select(null); });
addEventListener('resize', resize);

/* ---------- 毎フレーム ---------- */
let last = performance.now(), clock = 0;
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(.05, (now - last) / 1000); last = now; clock += dt;
  let busy = false; const k = calm ? 1 : 1 - Math.exp(-dt * 4.2);
  for (const q in eye) { const g = goal[q] - eye[q]; if (Math.abs(g) > 1e-4) { eye[q] += g * k; if (Math.abs(g) > (q[0] === 's' ? .2 : .0008)) busy = true; } }
  if (night !== nightTo) {
    night = calm ? nightTo : clamp(night + Math.sign(nightTo - night) * dt / 1.6, 0, 1); const n = ease(night); busy = true;
    U.uNight.value = n; sun.intensity = lerp(3.3, .55, n); sky.intensity = lerp(1.35, .46, n); sun.color.lerpColors(SUN[0], SUN[1], n); sky.color.lerpColors(SKY[0], SKY[1], n);
    scene.background.lerpColors(ROOM[0], ROOM[1], n); flood.intensity = 420 * n; beam.opacity = .13 * n; lampMat.emissiveIntensity = 3 * n;
  }
  for (const key in marks) {
    const s = st[key], m = marks[key].material, want = TINT[s.hit ? 'hit' : s.s], g = s.hit || s.s === 'own' ? 1 : 0;
    if (Math.abs(m.color.r - want.r) + Math.abs(m.color.g - want.g) + Math.abs(m.color.b - want.b) + Math.abs(m.userData.glow.value - g) > .004) { m.color.lerp(want, k); m.userData.glow.value = lerp(m.userData.glow.value, g, k); busy = true; }
    const w = wires[key], to = s.s === 'own' ? 1 : 0;
    if (w.show !== to) { w.show = calm ? to : clamp(w.show + Math.sign(to - w.show) * dt / .9, 0, 1); busy = true; }
    w.line.visible = w.show > 0; w.line.geometry.setDrawRange(0, Math.floor(w.len * ease(w.show) / 36) * 36);
    if (w.t >= 0) { w.t += dt / 1.5; busy = true; w.bead.visible = w.t < 1 && !calm; if (w.t < 1) w.curve.getPoint(ease(w.t), w.bead.position); else w.t = -1; }
  }
  if (match) {
    const m = match; busy = true;
    if (!m.over && !m.ask) {
      if (m.hold > 0) { m.hold -= dt; if (m.hold <= 0) lure = null; }
      else if (night === 1) { m.t = Math.min(90, m.t + dt * 6.5); $('clock').textContent = Math.floor(m.t) + '分'; const e = m.ev[m.i]; if (m.t >= e[0]) { m.i++; m.i === m.ev.length ? finish() : fire(e); } }
    }
    if (!m.over && !(calm || m.ask)) play(clock, dt); else if (clock && calm) play(clock, 0);
  }
  if (busy) dirty = 3;
  if (dirty > 0) { dirty--; aim(); gl.render(scene, cam); place(); }
}
resize(); home(); Object.assign(eye, goal); dress(); gl.shadowMap.needsUpdate = true;
requestAnimationFrame(t => { last = t; tick(t); $('wait').hidden = true; });
