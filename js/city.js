// 街の模型の形状を作る。1単位 = およそ10m。x は右、z は手前。
import * as THREE from 'three';

export const W = 130, D = 90;               // 台座の大きさ
const HMAX = 14;                             // 陰りテクスチャの高さの上限

let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const rr = (a, b) => a + (b - a) * rnd();

/* ---------- 平面図形 ---------- */
const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const centroid = p => { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } return [x / p.length, z / p.length]; };
const segDist = (p, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1e-9;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
};
const lineDist = (p, l) => { let m = 1e9; for (let i = 0; i + 1 < l.length; i++) m = Math.min(m, segDist(p, l[i], l[i + 1])); return m; };
const inside = (p, poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};
// 点 o を通り法線 n の直線で、n 側を残して切る
const clip = (poly, o, n) => {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const da = (a[0] - o[0]) * n[0] + (a[1] - o[1]) * n[1], db = (b[0] - o[0]) * n[0] + (b[1] - o[1]) * n[1];
    if (da >= 0) out.push(a);
    if (da * db < 0) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
};
const inset = (poly, d) => {
  let r = poly; const s = Math.sign(area(poly));
  for (let i = 0; i < poly.length && r.length > 2; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-6) continue;
    const n = [-(b[1] - a[1]) / l * s, (b[0] - a[0]) / l * s];
    r = clip(r, [a[0] + n[0] * d, a[1] + n[1] * d], n);
  }
  return r;
};
const split = (poly, min, jitter, out, depth = 0) => {
  const A = Math.abs(area(poly));
  if (poly.length < 3 || A < min * rr(.75, 1.5)) { if (poly.length > 2) out.push(poly); return; }
  let best = 0, e = null;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > best) { best = l; e = [a, b]; } }
  const t = rr(.4, .6), o = [e[0][0] + (e[1][0] - e[0][0]) * t, e[0][1] + (e[1][1] - e[0][1]) * t];
  const g = Math.atan2(e[1][1] - e[0][1], e[1][0] - e[0][0]) + rr(-1, 1) * jitter / (1 + depth * .6), n = [Math.cos(g), Math.sin(g)];
  split(clip(poly, o, n), min, jitter, out, depth + 1);
  split(clip(poly, o, [-n[0], -n[1]]), min, jitter, out, depth + 1);
};
const smooth = (pts, n = 10) => new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1]))).getPoints(pts.length * n).map(v => [v.x, v.z]);
export const rect = (x, z, w, d, r = 0) => [[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => { a /= 2; b /= 2; return [x + a * Math.cos(r) - b * Math.sin(r), z + a * Math.sin(r) + b * Math.cos(r)]; });
export const oval = (x, z, a, b, n = 48, e = 1) => Array.from({ length: n }, (_, i) => {
  const t = i / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
  return [x + a * Math.sign(c) * Math.abs(c) ** e, z + b * Math.sign(s) * Math.abs(s) ** e];
});

/* ---------- 立体 ---------- */
const pits = [];                             // 競技場の内側(低いまま保つ)
const heights = [];                          // 陰り用の高さの記録
export class Mass {
  constructor() { this.p = []; this.n = []; this.w = []; }
  tri(a, b, c, dir, wa = [0, 0], wb = wa, wc = wa, s = -1) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n); if (l < 1e-9) return;
    if (n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2] < 0) { [b, c, wb, wc] = [c, b, wc, wb]; n = n.map(q => -q); }
    this.p.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.n.push(n[0] / l, n[1] / l, n[2] / l);
    this.w.push(...wa, s, ...wb, s, ...wc, s);
  }
  // 輪郭 A(高さ ya)と B(高さ yb)を結ぶ面。dir: out / in / up / down
  strip(A, ya, B, yb, dir = 'out', win = false) {
    const c = centroid(A), s = win ? rnd() : -1; let u = 0;
    for (let i = 0; i < A.length; i++) {
      const j = (i + 1) % A.length, a = A[i], b = A[j], d = B[j], e = B[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const mx = (a[0] + b[0]) / 2 - c[0], mz = (a[1] + b[1]) / 2 - c[1];
      const k = dir === 'up' ? [0, 1, 0] : dir === 'down' ? [0, -1, 0] : dir === 'in' ? [-mx, 0, -mz] : [mx, 0.001, mz];
      const P = [a[0], ya, a[1]], Q = [b[0], ya, b[1]], R = [d[0], yb, d[1]], S = [e[0], yb, e[1]];
      this.tri(P, Q, R, k, [u, ya], [u + l, ya], [u + l, yb], s);
      this.tri(P, R, S, k, [u, ya], [u + l, yb], [u, yb], s);
      u += l;
    }
  }
  cap(P, y, dir = 1) {
    const c = centroid(P);
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; this.tri([c[0], y, c[1]], [a[0], y, a[1]], [b[0], y, b[1]], [0, dir, 0]); }
  }
  prism(P, y0, y1, win = true, note = true) {
    this.strip(P, y0, P, y1, 'out', win); this.cap(P, y1);
    if (y0 > .3) this.cap(P, y0, -1);
    if (note) heights.push([P, y1]);
  }
  box(x, z, w, d, y0, y1, r = 0, win = true) { this.prism(rect(x, z, w, d, r), y0, y1, win); }
  hip(P, y0, y1, rise, win = true) {
    this.strip(P, y0, P, y1, 'out', win);
    const c = centroid(P), eave = P.map(q => [c[0] + (q[0] - c[0]) * 1.05, c[1] + (q[1] - c[1]) * 1.05]);
    const T = P.map(q => [c[0] + (q[0] - c[0]) * .35, c[1] + (q[1] - c[1]) * .35]);
    this.strip(eave, y1, T, y1 + rise, 'up'); this.cap(T, y1 + rise); heights.push([P, y1 + rise * .5]);
  }
  dome(x, z, r, y, h, n = 32) {
    let A = oval(x, z, r, r, n), ya = y;
    for (let i = 1; i <= 8; i++) { const t = i / 8 * Math.PI / 2, q = Math.max(.02, Math.cos(t)) * r, B = oval(x, z, q, q, n), yb = y + Math.sin(t) * h; this.strip(A, ya, B, yb, 'out'); A = B; ya = yb; }
    this.cap(A, ya); heights.push([oval(x, z, r * .8, r * .8, 16), y + h * .6]);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('wall', new THREE.Float32BufferAttribute(this.w, 3));
    return g;
  }
}

/* ---------- 地形 ---------- */
const river = smooth([[-24, -45], [-19, -31], [-9, -18], [7, -5], [26, 8], [46, 20]]);
const bank = side => river.map((p, i) => {
  const a = river[Math.max(0, i - 1)], b = river[Math.min(river.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const w = 1.9 + 1.1 * (i / river.length) ** 3;
  return [p[0] - (b[1] - a[1]) / l * w * side, p[1] + (b[0] - a[0]) / l * w * side];
});
const west = bank(1), east = bank(-1); west[0][1] = east[0][1] = -45;
const coastN = smooth([[65, -31], [56, -22], [51, -10], [50, 4], [48.5, 16.5]], 6);
const coastS = smooth([[43, 23.5], [41, 31], [35, 38], [31, 45]], 6);
export const lands = [
  [[-65, -45], ...west, ...coastS, [-65, 45]],
  [[65, -45], ...coastN, ...[...east].reverse()],
];
export const onLand = (p, m = 0) => {
  for (const l of lands) if (inside(p, l)) {
    if (!m) return true;
    for (let i = 0; i < l.length; i++) {
      const a = l[i], b = l[(i + 1) % l.length];
      if (Math.abs(a[0]) > 64.9 && a[0] === b[0] || Math.abs(a[1]) > 44.9 && a[1] === b[1]) continue;
      if (segDist(p, a, b) < m) return false;
    }
    return true;
  }
  return false;
};

/* ---------- 拠点 ---------- */
export const sites = {
  referee: { at: [-46, 8], keep: [6.4, 5.4], top: 5.6 },
  hospital: { at: [-42, -25], keep: [7.4, 6], top: 8 },
  press: { at: [12, -21], keep: [4.6, 4.6], top: 14 },
  police: { at: [34, -8], keep: [5.6, 5.2], top: 8 },
  casino: { at: [25, 30], keep: [6.2, 5.8], top: 6.4 },
  port: { at: [51, -14], keep: [8, 8.5], top: 7.5 },
};
for (const s of Object.values(sites)) s.yard = { x: s.at[0], z: s.at[1] + s.keep[1] + .9, w: s.keep[0] * 2 - 1 };
sites.port.yard = { x: 45, z: -9.6, w: 8 };
// 4つのクラブ。a, b は客席の内側の半径、e と n で形を変える
export const stadia = [
  { at: [-13, 20], a: 8.2, b: 6, e: .72, n: 64 },
  { at: [30, -32], a: 7.4, b: 5.2, e: .16, n: 64 },
  { at: [-21, -8], a: 7.4, b: 6.6, e: 1, n: 64 },
  { at: [-44, 33], a: 8.6, b: 6.4, e: 1, n: 8 },
];
const ROOM = 4.3;
export const TIERS = 21;
const church = [-4, -36];
const roads = [
  [[-13, 20], [-46, 8]], [[-46, 8], [-42, -25]], [[-13, 20], [25, 30]], [[-13, 20], [-9, -10], church],
  [[-46, 8], [-44, 33]], [[12, -21], [30, -32]], [[-13, 20], [4, 4], [12, -21], church], [[12, -21], [34, -8]], [[34, -8], [51, -14]],
  [[25, 30], [23, 7], [34, -8]], [[-65, 27], [-13, 20]], [[-13, 20], [-20, 45]],
];

function landmarks() {
  const m = Object.fromEntries(Object.keys(sites).map(k => [k, new Mass()]));
  // 審判協会:列柱と破風
  { const [x, z] = sites.referee.at, q = m.referee;
    q.box(x, z, 10.4, 8.4, 0, .35, 0, false); q.box(x, z, 9.8, 7.8, .35, .7, 0, false);
    q.box(x, z - .7, 8, 5.4, .7, 3.6);
    for (let i = 0; i < 8; i++) q.prism(oval(x - 3.85 + i * 1.1, z + 3.1, .27, .27, 10), .7, 3.6, false, false);
    q.box(x, z + .1, 9, 7.2, 3.6, 4.1, 0, false);
    const L = x - 4.5, R = x + 4.5, F = z + 3.7, B = z - 3.5;
    q.tri([L, 4.1, F], [R, 4.1, F], [x, 5.5, F], [0, 0, 1]); q.tri([L, 4.1, B], [R, 4.1, B], [x, 5.5, B], [0, 0, -1]);
    for (const s of [L, R]) { q.tri([s, 4.1, F], [s, 4.1, B], [x, 5.5, B], [s - x, 5, 0]); q.tri([s, 4.1, F], [x, 5.5, B], [x, 5.5, F], [s - x, 5, 0]); }
  }
  // 病院:十字の棟と屋上ヘリポート
  { const [x, z] = sites.hospital.at, q = m.hospital;
    q.box(x, z, 12.6, 9.6, 0, 1.3); q.box(x, z, 11.6, 3.2, 1.3, 6.2); q.box(x, z, 3.4, 8.8, 1.3, 7.1);
    q.prism(oval(x, z, 1.5, 1.5, 24), 7.1, 7.35, false); q.box(x + 4.6, z + 3.4, 2.2, 1.6, 1.3, 2.1);
  }
  // 新聞社:塔と電波塔
  { const [x, z] = sites.press.at, q = m.press;
    q.box(x, z, 8, 7.4, 0, 2.2); q.box(x - .7, z - .3, 4.6, 4.2, 2.2, 9.4); q.box(x - .7, z - .3, 3.4, 3, 9.4, 10.6);
    for (let i = 0; i < 5; i++) q.box(x - .7, z - .3, .8 - i * .14, .8 - i * .14, 10.6 + i * .75, 11.35 + i * .75, 0, false);
    q.box(x + 2.4, z + 1.8, 2.2, 2.4, 2.2, 3.6);
  }
  // 警察署:中庭を囲む棟と望楼
  { const [x, z] = sites.police.at, q = m.police;
    q.box(x, z - 3.3, 9.8, 2.6, 0, 3.7); q.box(x, z + 3.3, 9.8, 2.6, 0, 3.3); q.box(x - 3.7, z, 2.4, 4, 0, 3.5); q.box(x + 3.7, z, 2.4, 4, 0, 3.5);
    q.box(x - 3.6, z + 3.3, 2.9, 3, 0, 6.4); q.box(x - 3.6, z + 3.3, 3.4, 3.5, 6.4, 6.9, 0, false); q.hip(rect(x - 3.6, z + 3.3, 2.4, 2.4), 6.9, 7.1, 1, false);
  }
  // 賭場:円形の館と丸屋根
  { const [x, z] = sites.casino.at, q = m.casino;
    q.prism(oval(x, z, 5.4, 5, 40), 0, 1.5); q.prism(oval(x, z, 4, 3.8, 40), 1.5, 2.9); q.dome(x, z, 3.1, 2.9, 2.4);
    q.prism(oval(x, z, .35, .35, 12), 5.2, 6, false); q.box(x - 4.4, z - 3.6, 2, 2, 0, 3.4, .6); q.box(x + 4.4, z - 3.6, 2, 2, 0, 3.4, -.6);
  }
  // 港:桟橋、倉庫、起重機、貨物船
  { const [x, z] = sites.port.at, q = m.port;
    q.box(58.5, -9, 13, 3.2, -1.2, .05, 0, false); q.box(57.5, 0, 14, 2.8, -1.2, .05, 0, false);
    for (let i = 0; i < 3; i++) q.hip(rect(x - 5 , z - 4.6 + i * 3.3, 6.4, 2.6), 0, 1.7, .7, false);
    const crane = (cx, cz) => {
      for (const a of [-.8, .8]) for (const b of [-.9, .9]) q.box(cx + a, cz + b, .22, .22, 0, 4.4, 0, false);
      q.box(cx, cz, 2, 2.2, 4.2, 4.6, 0, false); q.box(cx, cz + 1.4, .34, 9, 5, 5.35, 0, false); q.box(cx, cz - .6, .3, .3, 4.6, 6.9, 0, false); q.box(cx, cz - .4, .8, 1.1, 4.6, 5.5, 0, false);
    };
    crane(55.5, -9.2); crane(60.8, -9.2);
    for (let i = 0; i < 16; i++) q.box(52.6 + (i % 8) * 1.45, .2 - (i > 7 ? .9 : 0), 1.25, .6, 0, .55 * (1 + (i * 7 % 3)), 0, false);
    const hull = [[53.2, -6.3], [62, -6.3], [63.8, -4.9], [62, -3.5], [53.2, -3.5]];
    q.prism(hull, -1.1, .7, false); q.box(54.6, -4.9, 1.7, 2.2, .7, 2.9); for (let i = 0; i < 5; i++) q.box(56.7 + i * 1.12, -4.9, .95, 2, .7, 1.2 + (i % 3) * .45, 0, false);
  }
  return m;
}

function stadium({ at: [x, z], a, b, e, n }) {
  const base = new Mass(), tiers = new Mass(), grassA = new Mass(), grassB = new Mass(), line = new Mass(), lamp = new Mass(), cuts = [];
  const o = d => oval(x, z, a + d, b + d, n, e).map(p => n === 8 ? [x + (p[0] - x) * Math.cos(Math.PI / 8) - (p[1] - z) * Math.sin(Math.PI / 8), z + (p[0] - x) * Math.sin(Math.PI / 8) + (p[1] - z) * Math.cos(Math.PI / 8)] : p);
  base.prism(o(ROOM), 0, .12, false, false); base.cap(o(0), .14);
  // 客席は勝点の数だけ見せる。1段ずつ外へ広がる
  for (let k = 0; k < TIERS; k++) {
    const I = o(k * .16), O = o(2.2 + k * .09), y = .12 + k * .36, t = y + .36;
    tiers.strip(I, y, I, t, 'in'); tiers.strip(I, t, O, t, 'up'); tiers.strip(O, y, O, t, 'out'); tiers.strip(O, t - .07, o(2.2 + k * .09 + .1), t, 'down'); cuts.push(tiers.p.length / 3);
  }
  heights.push([o(2.4), 1.6]); pits.push([x, z, a - .4, b - .4]);
  const pw = 11.2, pd = 7.2, ln = (u, v, w, d) => line.prism(rect(x + u, z + v, w, d), .2, .22, false, false), t = .1;
  for (let i = 0; i < 8; i++) (i % 2 ? grassA : grassB).prism(rect(x - pw / 2 + (i + .5) * pw / 8, z, pw / 8, pd), .12, .2, false, false);
  ln(0, -3.3, 10.6, t); ln(0, 3.3, 10.6, t); ln(0, 0, t, 6.6); for (const s of [-1, 1]) { ln(5.3 * s, 0, t, 6.6); ln(3.8 * s, 0, t, 3.6); ln(4.55 * s, 1.8, 1.5, t); ln(4.55 * s, -1.8, 1.5, t); }
  line.strip(oval(x, z, 1, 1, 32), .22, oval(x, z, .9, .9, 32), .22, 'up');
  const pylons = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([u, v]) => [x + u * (a + 2.9), z + v * (b + 2.9)]);
  for (const [u, v] of pylons) { base.box(u, v, .34, .34, 0, 8.6, 0, false); lamp.box(u, v, 1.8, .3, 8.2, 9.4, Math.atan2(z - v, x - u) + Math.PI / 2, false); }
  return { base, tiers, cuts, grassA, grassB, line, lamp, pylons };
}

export function build() {
  const city = new Mass(), trees = [];
  const clear = (p, m = 0) => {
    for (const s of Object.values(sites)) if (Math.abs(p[0] - s.at[0]) < s.keep[0] + m && Math.abs(p[1] - s.at[1]) < s.keep[1] + m) return false;
    for (const s of Object.values(sites)) if (Math.abs(p[0] - s.yard.x) < s.yard.w / 2 + .6 + m && p[1] > s.yard.z - 1 - m && p[1] < s.yard.z + 4 + m) return false;
    for (const s of stadia) if (Math.abs(p[0] - s.at[0]) < s.a + ROOM + m && Math.abs(p[1] - s.at[1]) < s.b + ROOM + m) return false;
    return Math.hypot(p[0] - church[0], p[1] - church[1]) > 6 + m;
  };
  const roadDist = p => Math.min(...roads.map(l => lineDist(p, l)));
  const blocks = [];
  split([[-64.6, -44.6], [64.6, -44.6], [64.6, 44.6], [-64.6, 44.6]], 74, .5, blocks);
  for (const b of blocks) {
    const core = inset(b, .62); if (core.length < 3 || Math.abs(area(core)) < 5) continue;
    const c0 = centroid(core), park = rnd() < .045;
    if (park) { for (let i = 0; i < 26; i++) { const p = [c0[0] + rr(-4, 4), c0[1] + rr(-4, 4)]; if (inside(p, core) && onLand(p, 1) && clear(p, .5)) trees.push([...p, rr(.35, .62)]); } continue; }
    const lots = []; split(core, 7.5, .05, lots, 3);
    const lift = rr(-.25, .45);
    for (const l of lots) {
      const c = centroid(l);
      let edge = 1e9; for (let i = 0; i < core.length; i++) edge = Math.min(edge, segDist(c, core[i], core[(i + 1) % core.length]));
      if (edge > 2.1) { if (rnd() < .5 && onLand(c, .8) && clear(c)) trees.push([c[0], c[1], rr(.3, .5)]); continue; }
      if (!l.every(p => onLand(p, 1) && clear(p) && roadDist(p) > .95)) continue;
      const P = inset(l, .035); if (P.length < 3 || Math.abs(area(P)) < 1) continue;
      const mid = Math.exp(-((c[0] - 14) ** 2 + (c[1] + 16) ** 2) / 620);
      let h = 1.25 + rr(0, .8) + lift + mid * rr(1.2, 3.4); if (mid > .35 && rnd() < .07) h += rr(1.5, 3.5);
      if (h < 3.4 && P.length === 4 && rnd() < .72) city.hip(P, 0, h, rr(.35, .7));
      else { city.prism(P, 0, h); const t = inset(P, .45); if (t.length > 2 && Math.abs(area(t)) > .8) city.prism(t, h, h + rr(.25, .6), false); }
    }
  }
  // 大聖堂(街の目印。操作の対象ではない)
  { const [x, z] = church;
    city.hip(rect(x, z, 3.4, 9), 0, 3.4, 1.1, false); city.hip(rect(x, z - 1, 8, 3), 0, 3.2, 1, false); city.prism(oval(x, z - 1, 1.7, 1.7, 24), 3, 5.2, false); city.dome(x, z - 1, 1.8, 5.2, 1.9, 24);
    for (const s of [-1.5, 1.5]) { city.box(x + s, z + 4.4, 1.2, 1.2, 0, 5.6, 0, false); city.hip(rect(x + s, z + 4.4, 1.2, 1.2), 5.6, 5.7, 1.5, false); }
  }
  // 道が川を渡る所に橋を架ける
  for (const l of roads) for (let i = 0; i + 1 < l.length; i++) {
    const a = l[i], b = l[i + 1], n = 200, at = j => [a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n], wet = [];
    for (let j = 0; j <= n; j++) { const p = at(j); if (!onLand(p) && lineDist(p, river) < 4) wet.push(p); }
    if (wet.length < 2) continue;
    const p = wet[0], q = wet[wet.length - 1], r = Math.atan2(q[1] - p[1], q[0] - p[0]), x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2, len = Math.hypot(q[0] - p[0], q[1] - p[1]) + 1.6;
    city.box(x, z, len, 1.9, -.12, .16, r, false); city.box(x - Math.sin(r) * .9, z + Math.cos(r) * .9, len, .14, .16, .5, r, false); city.box(x + Math.sin(r) * .9, z - Math.cos(r) * .9, len, .14, .16, .5, r, false); city.box(x, z, .7, 1.7, -1.2, -.12, r, false);
  }
  for (const l of roads) for (let i = 0; i + 1 < l.length; i++) {
    const a = l[i], b = l[i + 1], n = Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5), dx = (b[0] - a[0]) / n, dz = (b[1] - a[1]) / n, k = .62 / Math.hypot(dx, dz);
    for (let j = 1; j < n; j++) for (const s of [-1, 1]) { const p = [a[0] + dx * j - dz * k * s, a[1] + dz * j + dx * k * s]; if (onLand(p, .5) && clear(p, .1) && rnd() < .85) trees.push([...p, rr(.24, .36)]); }
  }
  return { city, trees, marks: landmarks(), grounds: stadia.map(stadium) };
}

/* ---------- 陰り:高さの地図をぼかして、低い所ほど暗くする ---------- */
export function shade() {
  const S = 6, w = W * S, h = D * S, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  for (const [P, y] of heights.slice().sort((a, b) => a[1] - b[1])) {
    const v = Math.round(Math.min(1, y / HMAX) * 255); g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath();
    P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo']((p[0] + W / 2) * S, (p[1] + D / 2) * S)); g.fill();
  }
  g.fillStyle = '#000'; for (const [x, z, a, b] of pits) { g.beginPath(); g.ellipse((x + W / 2) * S, (z + D / 2) * S, a * S, b * S, 0, 0, 7); g.fill(); }
  const src = g.getImageData(0, 0, w, h).data;
  const blur = r => {
    let a = new Float32Array(w * h), b = new Float32Array(w * h);
    for (let i = 0; i < a.length; i++) a[i] = src[i * 4];
    for (let k = 0; k < 3; k++) for (const [n, m, sn, sm] of [[w, h, 1, w], [h, w, w, 1]]) {
      for (let j = 0; j < m; j++) { let s = 0; const o = j * sm; for (let i = -r; i <= r; i++) s += a[o + Math.max(0, i) * sn];
        for (let i = 0; i < n; i++) { b[o + i * sn] = s / (2 * r + 1); s += a[o + Math.min(n - 1, i + r + 1) * sn] - a[o + Math.max(0, i - r) * sn]; } }
      [a, b] = [b, a];
    }
    return a;
  };
  const A = blur(3), B = blur(14), out = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { out[i * 4] = A[i]; out[i * 4 + 1] = B[i]; out[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(out, w, h); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return { map: t, max: HMAX };
}
