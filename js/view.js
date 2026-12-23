import * as THREE from 'three';
import { build, shade, sites, stadia, lands, oval, TIERS, W, D } from './city.js';
import { shoot, FIG } from './art.js';
import { CLUB } from './cards.js';

// 街の立体表示。ルールは知らず、渡された状態を映すだけ。

const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = t => t * t * (3 - 2 * t);

const KEYS = Object.keys(sites);
let st = null, chosen = null, live = false, playing = false, drift = false, home = 0, onPick = () => {}, onFrame = () => {};

/* ---------- 描画の土台 ---------- */
let gl;
try { gl = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); }
catch { $('wait').textContent = 'この端末では立体表示(WebGL)が使えないため、模型を表示できません。'; throw new Error('WebGL unavailable'); }
const small = Math.min(innerWidth, innerHeight) < 700;
gl.setPixelRatio(Math.min(devicePixelRatio, 2));
gl.toneMapping = THREE.NeutralToneMapping;
gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false;
const art = shoot(gl); gl.shadowMap.needsUpdate = true;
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
const HUE = CLUB.map(c => new THREE.Color(c.color)), PLAIN = new THREE.Color('#f7f7f3'), DEAD = new THREE.Color('#4a504c');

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

const white = paint('#f7f7f3'), grass = ['#4d8a45', '#5a9950'].map(c => paint(c, { windows: false })), chalk = paint('#ffffff', { windows: false });
const grounds = parts.grounds.map((g, i) => {
  const lamp = new THREE.MeshStandardMaterial({ color: '#e8e8e2', emissive: '#fff6dc', emissiveIntensity: 0 }), mat = paint(CLUB[i].color, { glow: 0, windows: false });
  solid(g.base.geometry(), white); solid(g.grassA.geometry(), grass[0], false); solid(g.grassB.geometry(), grass[1], false); solid(g.line.geometry(), chalk, false); solid(g.lamp.geometry(), lamp);
  const tiers = solid(g.tiers.geometry(), mat); return { ...g, tiers, mat, lamp, show: 2, lit: 0, to: 0, dead: false };
});
const marks = {}, picks = [];
for (const k of KEYS) { const mat = paint('#fff'); mat.color.copy(PLAIN); marks[k] = solid(parts.marks[k].geometry(), mat); }
const zone = (name, x, z, w, h, d) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false })); b.position.set(x, h / 2, z); b.name = name; b.updateMatrixWorld(); picks.push(b); };
for (const k of KEYS) { const s = sites[k]; zone(k, s.at[0], s.at[1], s.keep[0] * 2, s.top, s.keep[1] * 2); zone(k, s.yard.x, s.yard.z + 1.4, s.yard.w, 2, 4.4); }
stadia.forEach((s, i) => zone('s' + i, s.at[0], s.at[1], s.a * 2 + 7, 4, s.b * 2 + 7));

/* ---------- 駒と証拠の束 ---------- */
const figs = CLUB.map(c => { const m = new THREE.InstancedMesh(FIG, new THREE.MeshStandardMaterial({ color: c.color, roughness: .5 }), 160); m.count = 0; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; });
const slabs = new THREE.InstancedMesh(new THREE.BoxGeometry(2.1, .3, 1.5), new THREE.MeshStandardMaterial({ color: '#d8361f', roughness: .6 }), 120); slabs.count = 0; slabs.castShadow = true; slabs.frustumCulled = false; scene.add(slabs);
let men4 = [], paper4 = [];
const syncList = (old, want) => want.map(w => { const o = old.find(q => q.id === w.id); return o ? { ...w, y: o.y, v: o.v } : { ...w, y: calm ? 0 : 7 + Math.random() * 4, v: 0 }; });
function layMen() {
  const want = [];
  for (const k of KEYS) { const yd = sites[k].yard; let row = 0; st.sites[k].n.forEach((n, s) => { if (!n) return; const gap = Math.min(1.25, (yd.w - .6) / Math.max(1, n - 1 || 1)); for (let i = 0; i < n; i++) want.push({ id: k + s + '-' + i, s, x: yd.x + (i - (n - 1) / 2) * gap, z: yd.z + row * 1.15 }); row++; }); }
  men4 = syncList(men4, want);
  paper4 = syncList(paper4, st.ev.flatMap((n, s) => { const q = stadia[s]; return Array.from({ length: n }, (_, i) => ({ id: 'e' + s + '-' + i, x: q.at[0] + q.a + 2.6 + Math.floor(i / 8) * 2.4, z: q.at[1] + q.b + 1.2, base: .12 + (i % 8) * .32, a: (i * 37 % 7 - 3) * .05 })); }));
}
const mx = new THREE.Matrix4(), qt = new THREE.Quaternion(), YUP = new THREE.Vector3(0, 1, 0);
function fall(dt) { // 新しい駒と証拠は上から落ちてくる
  let busy = false; const n = [0, 0, 0, 0], drop = o => { if (o.y > 0) { o.v += 60 * dt; o.y = Math.max(0, o.y - o.v * dt); busy = true; } };
  for (const o of men4) { drop(o); figs[o.s].setMatrixAt(n[o.s]++, mx.makeScale(1.55, 1.55, 1.55).setPosition(o.x, o.y, o.z)); }
  figs.forEach((f, i) => { f.count = n[i]; f.instanceMatrix.needsUpdate = true; });
  paper4.forEach((o, i) => { drop(o); slabs.setMatrixAt(i, mx.compose(new THREE.Vector3(o.x, o.base + .15 + o.y, o.z), qt.setFromAxisAngle(YUP, o.a), new THREE.Vector3(1, 1, 1))); }); slabs.count = paper4.length; slabs.instanceMatrix.needsUpdate = true;
  return busy;
}

/* ---------- 光 ---------- */
const sky = new THREE.HemisphereLight('#f2f6f3', '#7d8a80', 1.35), sun = new THREE.DirectionalLight('#fffaf0', 3.3);
sun.position.set(-78, 74, 34); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 2048 : 4096);
Object.assign(sun.shadow.camera, { left: -84, right: 84, top: 66, bottom: -62, near: 10, far: 240 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .06; sun.shadow.radius = 2.4;
const floods = stadia.map(s => { const l = new THREE.PointLight('#fff4da', 0, 30, 1.5); l.position.set(s.at[0], 9, s.at[1]); scene.add(l); return l; });
scene.add(sky, sun);
const SKY = [new THREE.Color('#f2f6f3'), new THREE.Color('#7fa8a0')], SUN = [new THREE.Color('#fffaf0'), new THREE.Color('#a9d0c8')];
// 照明塔からピッチへ落ちる光の筋
const beams = stadia.map(() => new THREE.MeshBasicMaterial({ color: '#fff2cf', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, vertexColors: true }));
grounds.forEach((gr, i) => { for (const [x, z] of gr.pylons) {
  const [cx, cz] = stadia[i].at, g = new THREE.BufferGeometry(), p = [], c = [], foot = oval(lerp(cx, x, .12), lerp(cz, z, .12), 4.2, 2.8, 20);
  foot.forEach((a, i) => { const b = foot[(i + 1) % 20]; p.push(x, 8.8, z, a[0], .2, a[1], b[0], .2, b[1]); c.push(1, 1, 1, 0, 0, 0, 0, 0, 0); });
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const m = new THREE.Mesh(g, beams[i]); m.renderOrder = 3; scene.add(m);
} });

/* ---------- 指示が街を飛ぶ線 ---------- */
const arcs = [];
const spotOf = k => k[0] === 's' && k.length === 2 ? new THREE.Vector3(stadia[+k[1]].at[0], 4, stadia[+k[1]].at[1]) : new THREE.Vector3(sites[k].at[0], sites[k].top * .8, sites[k].at[1]);
function arc(from, to, color) {
  const a = spotOf(from), b = spotOf(to), c = new THREE.QuadraticBezierCurve3(a, new THREE.Vector3((a.x + b.x) / 2, 10 + a.distanceTo(b) * .25, (a.z + b.z) / 2), b), mat = new THREE.MeshBasicMaterial({ color });
  const line = new THREE.Mesh(new THREE.TubeGeometry(c, 60, .16, 6), mat), bead = new THREE.Mesh(new THREE.SphereGeometry(.8, 16, 12), mat); scene.add(line, bead); arcs.push({ c, line, bead, t: 0, len: line.geometry.index.count });
}
function fly(dt) { for (let i = arcs.length - 1; i >= 0; i--) { const q = arcs[i]; q.t += calm ? 1 : dt / .55; const h = Math.min(1, q.t), tail = Math.max(0, Math.min(1, q.t - 1.1)); q.c.getPoint(ease(h), q.bead.position); const f = Math.floor(q.len * tail / 36) * 36; q.line.geometry.setDrawRange(f, Math.max(0, Math.floor(q.len * ease(h) / 36) * 36 - f)); if (q.t > 2.1) { scene.remove(q.line, q.bead); q.line.geometry.dispose(); q.bead.geometry.dispose(); q.line.material.dispose(); arcs.splice(i, 1); } } return arcs.length > 0; }

/* ---------- 選手(試合中だけ動く) ---------- */
const men = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.16, .42, 3, 8), new THREE.MeshStandardMaterial({ roughness: .6 }), 22), ball = new THREE.Mesh(new THREE.SphereGeometry(.16, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff' }));
const FORM = [[-.95, 0], [-.68, -.7], [-.74, -.25], [-.74, .25], [-.68, .7], [-.4, -.5], [-.46, 0], [-.4, .5], [-.08, -.6], [-.02, 0], [-.08, .6]];
for (let i = 0; i < 22; i++) men.setColorAt(i, HUE[i < 11 ? 0 : 1]);
men.frustumCulled = false; men.visible = ball.visible = false; scene.add(men, ball);
const pos = Array.from({ length: 22 }, (_, i) => { const f = FORM[i % 11], q = i < 11 ? 1 : -1; return [f[0] * 5.1 * q, f[1] * 2.9 * q]; });
let bx = 0, bz = 0, lure = null;
function play(t, dt) {
  const tx = lure ?? Math.sin(t * .62) * 3.6 + Math.sin(t * 1.7) * 1.1, tz = lure != null ? 0 : Math.sin(t * .93 + 1) * 2.2 + Math.cos(t * 2.1) * .7;
  const k = 1 - Math.exp(-dt * 2.6); bx = lerp(bx, clamp(tx, -5.4, 5.4), k); bz = lerp(bz, clamp(tz, -3.1, 3.1), k);
  const m = new THREE.Matrix4(), [cx, cz] = stadia[home].at;
  let near = [-1, -1], nd = [99, 99]; pos.forEach((p, i) => { const d = Math.hypot(p[0] - bx, p[1] - bz), s = i < 11 ? 0 : 1; if (i % 11 && d < nd[s]) { nd[s] = d; near[s] = i; } });
  pos.forEach((p, i) => {
    const f = FORM[i % 11], q = i < 11 ? 1 : -1, keeper = i % 11 === 0;
    let gx = f[0] * 5.1 * q + (keeper ? 0 : bx * .42 + q * 1.2), gz = f[1] * 2.9 * q + bz * (keeper ? .15 : .28) + Math.sin(t * 1.3 + i * 2) * .3;
    if (near.includes(i)) { gx = bx - q * .3; gz = bz + (i < 11 ? .2 : -.2); }
    const e = 1 - Math.exp(-dt * (near.includes(i) ? 3 : 1.6)); p[0] = lerp(p[0], clamp(gx, -5.3, 5.3), e); p[1] = lerp(p[1], clamp(gz, -3.2, 3.2), e);
    men.setMatrixAt(i, m.makeTranslation(cx + p[0], .62, cz + p[1]));
  });
  men.instanceMatrix.needsUpdate = true; ball.position.set(cx + bx, .38, cz + bz);
}

/* ---------- 視点 ---------- */
const eye = { az: .3, el: .66, d: 1, x: 0, z: 0, sx: 0, sy: 0, f: 1 }, goal = { ...eye }, face = () => innerWidth < 760 ? [-1.2, .78] : [.3, .66];
[goal.az, goal.el] = face();
let vw = 1, vh = 1, night = 0, nightTo = 0, dirty = 3;
const fit = () => { const a = vw / vh; return a > 1.55 ? 298 : a > .8 ? 298 * 1.55 / a : 520; };
const back = () => Object.assign(goal, { x: 0, z: 0, d: 1 });
function frame() {
  // 札の列が下を覆う分だけ、街を上へ寄せる
  const n = vw <= 760; goal.f = titled ? 1 : clamp(.6 * vh / Math.max(120, vh - tray - (n ? 96 : 80)), 1, 1.4); goal.sx = titled && !n ? -vw * .25 : 0; goal.sy = titled ? vh * (n ? .17 : .13) : tray / 2 - (n ? 48 : 44);
  dirty = 3;
}
let tray = 0, titled = false;
function resize() { vw = innerWidth; vh = innerHeight; gl.setSize(vw, vh, false); cam.aspect = vw / vh; frame(); }
function aim() {
  const d = fit() * eye.d * (eye.f || 1), c = Math.cos(eye.el);
  cam.position.set(eye.x + Math.sin(eye.az) * c * d, Math.sin(eye.el) * d, eye.z + Math.cos(eye.az) * c * d); cam.lookAt(eye.x, 0, eye.z);
  cam.setViewOffset(vw, vh, eye.sx, eye.sy, vw, vh);
}

/* ---------- 名札 ---------- */
const tags = {}, v3 = new THREE.Vector3();
for (const k of [...KEYS, 's0', 's1', 's2', 's3', 'inv']) { const b = document.createElement('button'); b.type = 'button'; b.id = 'tag-' + k; b.onclick = () => onPick(k); $('labels').append(b); tags[k] = b; }
function place() {
  const lift = vw <= 760 ? 44 : 48, put = (b, x, y, z, h = -lift) => { v3.set(x, y, z).project(cam); b.style.transform = `translate(${Math.round((v3.x + 1) / 2 * vw)}px,${Math.round((1 - v3.y) / 2 * vh + h)}px)`; };
  for (const [k, s] of Object.entries(sites)) put(tags[k], s.at[0] + (k === 'port' ? 5 : 0), s.top + .6, s.at[1]);
  stadia.forEach((s, i) => put(tags['s' + i], s.at[0] + s.a * (i === 1 ? .7 : -.3), grounds[i].show * .36 + 1.4, s.at[1] - s.b));
  tags.inv.hidden = !pawn.visible; if (pawn.visible) put(tags.inv, pawn.position.x, pawn.position.y, pawn.position.z + 1.4, 4);
}

/* ---------- 捜査官の駒 ---------- */
const pawn = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [1.25, 0], [1.25, .35], [.95, .6], [.5, 1.5], [.36, 2.9], [.72, 3.15], [.36, 3.35], [.62, 3.75], [.7, 4.15], [.52, 4.6], [0, 4.85]].map(p => new THREE.Vector2(...p)), 32), new THREE.MeshStandardMaterial({ color: '#d8361f', roughness: .35, emissive: '#d8361f', emissiveIntensity: .12 }));
pawn.visible = false; pawn.castShadow = true; scene.add(pawn);
const stand = k => k[0] === 's' && k.length === 2 ? new THREE.Vector3(stadia[+k[1]].at[0] - stadia[+k[1]].a - 1, 0, stadia[+k[1]].at[1] + stadia[+k[1]].b + 2.8) : new THREE.Vector3(sites[k].at[0] + sites[k].keep[0] * .55, 0, sites[k].at[1] + sites[k].keep[1] - .6);
let hop = null, spot = null;
/* ---------- 操作 ---------- */
const pad = $('view'), ptr = new Map(); let moved = 0, pinch = 0, mid = null;
pad.onpointerdown = e => { pad.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) moved = 0; pinch = 0; mid = null; };
pad.oncontextmenu = e => e.preventDefault();
// 画面上の移動量だけ、街を水平にずらす
const pan = (dx, dy) => {
  const k = 2 * Math.tan(Math.PI / 15) * fit() * eye.d * (eye.f || 1) / vh, c = Math.cos(eye.az), s = Math.sin(eye.az), q = dy / Math.sin(eye.el);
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
  if (e.type === 'pointerup' && moved <= 6 && !ptr.size) { onPick(view.at(e.clientX, e.clientY)); }
};
pad.onpointerup = pad.onpointercancel = up;
pad.addEventListener('wheel', e => { e.preventDefault(); goal.d = clamp(goal.d * Math.exp(e.deltaY * .001), .3, 1.25); dirty = 3; }, { passive: false });
addEventListener('resize', resize);

/* ---------- 毎フレーム ---------- */
let last = performance.now(), clock = 0, falling = false;
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(.05, (now - last) / 1000); last = now; clock += dt;
  let busy = false; const k = calm ? 1 : 1 - Math.exp(-dt * 4.2);
  for (const q in eye) { const g = goal[q] - eye[q]; if (Math.abs(g) > 1e-4) { eye[q] += g * k; if (Math.abs(g) > (q[0] === 's' ? .2 : .0008)) busy = true; } }
  if (night !== nightTo) {
    night = calm ? nightTo : clamp(night + Math.sign(nightTo - night) * dt / 1.6, 0, 1); const n = ease(night); busy = true;
    U.uNight.value = n; sun.intensity = lerp(3.3, .55, n); sky.intensity = lerp(1.35, .46, n); floods.forEach((l, i) => { const v = n * grounds[i].to; l.intensity = 330 * v; beams[i].opacity = .13 * v; grounds[i].lamp.emissiveIntensity = 3 * v; grounds[i].mat.userData.glow.value = .55 * grounds[i].to; }); sun.color.lerpColors(SUN[0], SUN[1], n); sky.color.lerpColors(SKY[0], SKY[1], n);
    scene.background.lerpColors(ROOM[0], ROOM[1], n);
  }
  if (st) for (const key of KEYS) {
    const o = st.sites[key].own, m = marks[key].material, want = o === null ? PLAIN : HUE[o], g = o === null ? 0 : 1;
    if (Math.abs(m.color.r - want.r) + Math.abs(m.color.g - want.g) + Math.abs(m.color.b - want.b) + Math.abs(m.userData.glow.value - g) > .004) { m.color.lerp(want, k); m.userData.glow.value = lerp(m.userData.glow.value, g, k); busy = true; }
  }
  grounds.forEach((g, i) => { const to = st ? Math.min(TIERS, st.pts[i] + 2) : 9; if (Math.abs(g.show - to) > .01) { g.show = calm ? to : g.show + Math.sign(to - g.show) * Math.min(Math.abs(to - g.show), dt * 5); busy = true; if (Math.abs(g.show - to) < .02) gl.shadowMap.needsUpdate = true; } g.tiers.geometry.setDrawRange(0, g.cuts[Math.max(0, Math.round(g.show) - 1)]); const w = g.dead ? DEAD : HUE[i]; if (Math.abs(g.mat.color.r - w.r) + Math.abs(g.mat.color.g - w.g) > .004) { g.mat.color.lerp(w, k); busy = true; } });
  if (fly(dt)) busy = true; if (falling) { falling = fall(dt); busy = true; if (!falling) gl.shadowMap.needsUpdate = true; }
  if (hop) { hop.t = calm ? 1 : Math.min(1, hop.t + dt / 1.3); const e = ease(hop.t); pawn.position.lerpVectors(hop.a, hop.b, e); pawn.position.y = Math.sin(e * Math.PI) * 9; busy = true; if (hop.t === 1) hop = null; }
  if (drift && !calm) { goal.az += dt * .035; busy = true; }
  if (playing) { if (!calm) play(clock, dt); busy = true; }
  onFrame(dt);
  if (busy) dirty = 3;
  if (dirty > 0) { dirty--; aim(); gl.render(scene, cam); place(); }
}
resize(); back(); Object.assign(eye, goal); gl.shadowMap.needsUpdate = true;
requestAnimationFrame(t => { last = t; tick(t); $('wait').hidden = true; });

/* ---------- 画面側から使う口 ---------- */
export { art };
export const view = {
  on(pick, step) { onPick = pick; onFrame = step; },
  // s: { sites, pts, ev, inv }。null なら題名用の空の街
  show(s) { st = s && structuredClone(s); if (st) { layMen(); falling = true; } else { men4 = []; paper4 = []; falling = true; grounds.forEach(g => g.dead = false); } this.inv(st?.inv); dirty = 3; },
  tag(k, html, cls, color, ink) { const t = tags[k]; if (t.innerHTML !== html) t.innerHTML = html; t.className = cls; t.style.background = color || ''; t.style.color = ink || ''; },
  tray(h) { if (tray !== h) { tray = h; frame(); } },
  look(k) {
    const at = !k ? null : k[0] === 's' && k.length === 2 ? stadia[+k[1]].at : sites[k].at;
    if (at) Object.assign(goal, { x: at[0] * .7, z: at[1] * .7, d: k[0] === 's' && k.length === 2 ? .52 : .66 }); else back();
    frame();
  },
  face() { [goal.az, goal.el] = face(); eye.az = ((eye.az - goal.az + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI + goal.az; },
  night(on, lit = []) { if (on) grounds.forEach((g, i) => g.to = lit.includes(i) ? 1 : 0); nightTo = on ? 1 : 0; if (on && night === 1) night = .999; dirty = 3; },
  drift(on) { drift = titled = on; frame(); },
  match(on, at = 0, a = 0, b = 1) { live = on; playing = on; men.visible = ball.visible = on; lure = null; home = at; if (on) { for (let i = 0; i < 22; i++) men.setColorAt(i, HUE[i < 11 ? a : b]); men.instanceColor.needsUpdate = true; play(clock, 0); } frame(); },
  lure(x) { lure = x; },
  arc, dead(i) { grounds[i].dead = true; dirty = 3; },
  at(x, y) { const q = new THREE.Raycaster(); q.setFromCamera(new THREE.Vector2(x / vw * 2 - 1, 1 - y / vh * 2), cam); return q.intersectObjects(picks)[0]?.object.name || null; },
  inv(k) { if (!k) { pawn.visible = false; spot = null; hop = null; } else if (k !== spot) { const b = stand(k); if (spot) hop = { a: pawn.position.clone().setY(0), b, t: 0 }; else pawn.position.copy(b); pawn.visible = true; spot = k; } dirty = 3; },
  photo() { tray = 0; back(); frame(); Object.assign(eye, goal, vw > 760 ? { d: .78, sy: 0, f: 1 } : { sy: 0, f: 1 }); [eye.az, eye.el] = [goal.az, goal.el]; aim(); gl.render(scene, cam); return gl.domElement.toDataURL('image/jpeg', .8); },
};
