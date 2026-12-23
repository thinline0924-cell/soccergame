import * as THREE from 'three';
import { build, shade, sites, lands, oval, W, D } from './city.js';

// 街の立体表示。ルールは知らず、渡された状態を映すだけ。

const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = t => t * t * (3 - 2 * t);

let st = Object.fromEntries(Object.keys(sites).map(k => [k, { s: k === 'stadium' ? 'own' : '', hit: false, text: k }]));
let chosen = null, shift = 0, live = false, playing = false, drift = false, onPick = () => {}, onFrame = () => {};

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
let vw = 1, vh = 1, night = 0, nightTo = 0, dirty = 3;
const fit = () => { const a = vw / vh; return a > 1.45 ? 238 : a > .8 ? 238 * 1.45 / a : 450; };
const home = () => Object.assign(goal, { x: 0, z: 0, d: 1 });
function frame() {
  const panel = shift, narrow = vw <= 760;
  goal.sx = panel && !narrow ? 186 : 0; goal.sy = panel && narrow ? vh * .27 : live ? -24 : narrow ? 4 : 0;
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
for (const k of [...Object.keys(sites), 'inv']) { const b = document.createElement('button'); b.type = 'button'; b.id = 'tag-' + k; b.onclick = () => onPick(k); $('labels').append(b); tags[k] = b; }
function dress() { for (const k in sites) { const q = st[k]; tags[k].className = (q.hit ? 'hit' : q.s) + (chosen === k ? ' on' : '') + (q.next ? ' next' : ''); tags[k].textContent = q.text; } tags.inv.className = 'hit' + (chosen === 'inv' ? ' on' : ''); }
function place() {
  const up = vw <= 760 ? 44 : 48, put = (b, x, y, z) => { v3.set(x, y, z).project(cam); b.style.transform = `translate(${Math.round((v3.x + 1) / 2 * vw)}px,${Math.round((1 - v3.y) / 2 * vh - up)}px)`; };
  for (const [k, s] of Object.entries(sites)) put(tags[k], s.at[0], s.top + .6, s.at[1]);
  tags.inv.hidden = !pawn.visible; if (pawn.visible) put(tags.inv, pawn.position.x, pawn.position.y + 5.6, pawn.position.z);
}

/* ---------- 捜査官の駒 ---------- */
const pawn = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [1.25, 0], [1.25, .35], [.95, .6], [.5, 1.5], [.36, 2.9], [.72, 3.15], [.36, 3.35], [.62, 3.75], [.7, 4.15], [.52, 4.6], [0, 4.85]].map(p => new THREE.Vector2(...p)), 32), new THREE.MeshStandardMaterial({ color: '#d8361f', roughness: .35, emissive: '#d8361f', emissiveIntensity: .12 }));
pawn.visible = false; pawn.castShadow = true; scene.add(pawn);
const stand = k => new THREE.Vector3(sites[k].at[0] + sites[k].keep[0] * .55, 0, sites[k].at[1] + sites[k].keep[1] + .4);
let hop = null, spot = null;
/* ---------- 操作 ---------- */
const pad = $('view'), ptr = new Map(); let moved = 0, pinch = 0, mid = null;
pad.onpointerdown = e => { pad.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) moved = 0; pinch = 0; mid = null; };
pad.oncontextmenu = e => e.preventDefault();
// 画面上の移動量だけ、街を水平にずらす
const pan = (dx, dy) => {
  const k = 2 * Math.tan(Math.PI / 15) * fit() * eye.d / vh, c = Math.cos(eye.az), s = Math.sin(eye.az), q = dy / Math.sin(eye.el);
  goal.x = clamp(goal.x - (dx * c + q * s) * k, -60, 60); goal.z = clamp(goal.z - (-dx * s + q * c) * k, -40, 40);
};
pad.onpointermove = e => {
  const p = ptr.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
  if (ptr.size === 1 && (e.buttons === 2 || e.shiftKey)) pan(dx, dy);
  else if (ptr.size === 1) { if (moved > 6) { goal.az -= dx * .005; goal.el = clamp(goal.el + dy * .004, .34, 1.35); } }
  else { const [a, b] = [...ptr.values()], l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) goal.d = clamp(goal.d * pinch / l, .3, 1.25); pinch = l; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (mid) pan(m[0] - mid[0], m[1] - mid[1]); mid = m; }
  dirty = 3;
};
const up = e => {
  if (!ptr.delete(e.pointerId)) return; pinch = 0; mid = null;
  if (e.type === 'pointerup' && moved <= 6 && !ptr.size) { const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(e.clientX / vw * 2 - 1, 1 - e.clientY / vh * 2), cam); const h = r.intersectObjects(picks)[0]; onPick(h ? h.object.name : null); }
};
pad.onpointerup = pad.onpointercancel = up;
pad.addEventListener('wheel', e => { e.preventDefault(); goal.d = clamp(goal.d * Math.exp(e.deltaY * .001), .3, 1.25); dirty = 3; }, { passive: false });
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
  if (hop) { hop.t = calm ? 1 : Math.min(1, hop.t + dt / 1.3); const e = ease(hop.t); pawn.position.lerpVectors(hop.a, hop.b, e); pawn.position.y = Math.sin(e * Math.PI) * 9; busy = true; if (hop.t === 1) hop = null; }
  if (drift && !calm) { goal.az += dt * .035; busy = true; }
  if (playing) { if (!calm) play(clock, dt); busy = true; }
  onFrame(dt);
  if (busy) dirty = 3;
  if (dirty > 0) { dirty--; aim(); gl.render(scene, cam); place(); }
}
resize(); home(); Object.assign(eye, goal); dress(); gl.shadowMap.needsUpdate = true;
requestAnimationFrame(t => { last = t; tick(t); $('wait').hidden = true; });

/* ---------- 画面側から使う口 ---------- */
export const view = {
  on(pick, step) { onPick = pick; onFrame = step; },
  show(state) { st = state; dress(); dirty = 3; },
  choose(k, panel) { chosen = k in sites || k === 'inv' ? k : null; shift = panel ? 1 : 0; dress(); frame(); },
  look(k) {
    const w = vw <= 760;
    if (k === 'match') Object.assign(goal, { x: -4, z: 5, d: .86 });
    else if (k === 'inv') Object.assign(goal, { x: pawn.position.x, z: pawn.position.z, d: w ? .4 : .5 });
    else if (sites[k]) Object.assign(goal, { x: sites[k].at[0], z: sites[k].at[1], d: w ? .4 : .5 });
    else home();
    frame();
  },
  face() { [goal.az, goal.el] = face(); eye.az = ((eye.az - goal.az + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI + goal.az; },
  night(on) { nightTo = on ? 1 : 0; dirty = 3; },
  drift(on) { drift = on; },
  match(on, color) { live = on; playing = on; men.visible = ball.visible = on; lure = null; if (on) { const c = new THREE.Color(color); for (let i = 11; i < 22; i++) men.setColorAt(i, c); men.instanceColor.needsUpdate = true; play(clock, 0); } frame(); },
  still(on) { playing = !on; },
  lure(x) { lure = x; },
  pulse(k) { if (wires[k]) wires[k].t = 0; },
  inv(k) { if (!k) { pawn.visible = false; spot = null; hop = null; } else if (k !== spot) { const b = stand(k); if (spot) hop = { a: pawn.position.clone().setY(0), b, t: 0 }; else pawn.position.copy(b); pawn.visible = true; spot = k; } dirty = 3; },
  photo() { aim(); gl.render(scene, cam); return gl.domElement.toDataURL('image/jpeg', .8); },
};
