// Builds the shop out of boxes, faces and turned shapes, and keeps the list of what the light baker must light.
import { breathe } from './breathe.js';
import * as T from '../vendor/three.module.min.js';
const V3 = T.Vector3, hexc = new T.Color();
const lin = h => { hexc.set(h); return [hexc.r, hexc.g, hexc.b]; };
export const C = { teal: '#1b7077', tealD: '#0f4d57', tealL: '#3f979a', pink: '#ef8b9d', rasp: '#cf2a55', cream: '#ffeedd', butter: '#ffd284', sky: '#a5cbdc', plum: '#573a5e', honey: '#d0904f', mint: '#d3e7df', white: '#f7f1ec', brass: '#e2a84f', leaf: '#3f8f5b', leafD: '#24654a', kraft: '#c79a68', stone: '#8d8797', dark: '#28303a' };
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

export class World {
  constructor(density) { this.den = density; this.faces = []; this.boxes = []; this.lights = []; this.points = []; this.parts = []; this.glows = []; }
  part(name, prio = 1) { const p = new Part(this, name, prio); this.parts.push(p); this.cur = name; return p; }
  occ(x0, y0, z0, x1, y1, z1, col, bounce = 1) { const c = Array.isArray(col) ? col : lin(col || '#888'); this.boxes.push([Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), c[0] * bounce, c[1] * bounce, c[2] * bounce]); return this.boxes.length - 1; }
  rect(c, u, v, n, col, L) { const A = Math.hypot(...u) * Math.hypot(...v), m = Math.hypot(...n); this.lights.push([0, ...c, ...u, ...v, ...n.map(a => a / m), ...lin(col), L * A, .5 * (Math.hypot(...u) + Math.hypot(...v))]); }
  ball(c, r, col, I) { this.lights.push([1, ...c, r, 0, 0, 0, 0, 0, 0, 0, 0, ...lin(col), I, r]); }
  glow(p, size, col, a, sign) { this.glows.push({ p, size, col: lin(col), a, sign: sign || 0, part: this.cur }); }
  // work out which faces are visible, give each a patch in the lightmap
  async pack() {
    const q = [];
    const hid = f => { const { o, u, v, n } = f; for (let gi = 0; gi < 49; gi++) { const a = .02 + (gi % 7) * .16, b = .02 + (gi / 7 | 0) * .16; const x = o[0] + u[0] * a + v[0] * b + n[0] * .003, y = o[1] + u[1] * a + v[1] * b + n[1] * .003, z = o[2] + u[2] * a + v[2] * b + n[2] * .003; let s = false; for (let i = 0; i < this.boxes.length && !s; i++) { if (i === f.self) continue; const c = this.boxes[i]; s = x > c[0] && x < c[3] && y > c[1] && y < c[4] && z > c[2] && z < c[5]; } if (!s) return false; } return true; };
    for (const f of this.faces) { await breathe(); if (f.fixed) continue; f.hidden = f.keep ? false : hid(f); if (f.hidden) continue; const lu = Math.hypot(...f.u), lv = Math.hypot(...f.v), d = f.den * this.den; f.nu = Math.max(2, Math.min(200, Math.round(lu * d) + 1)); f.nv = Math.max(2, Math.min(200, Math.round(lv * d) + 1)); q.push(f); }
    q.sort((a, b) => b.nv - a.nv); const W = 1024; let x = 0, y = 0, row = 0;
    for (const f of q) { if (x + f.nu > W) { x = 0; y += row; row = 0; } f.x = x; f.y = y; x += f.nu; row = Math.max(row, f.nv); }
    this.lmW = W; this.lmH = Math.max(4, Math.ceil((y + row) / 4) * 4); this.live = q; this.texels = q.reduce((s, f) => s + f.nu * f.nv, 0);
  }
  jobs() {
    const out = []; this.live.forEach((f, i) => out.push({ id: i, o: f.o, u: f.u, v: f.v, n: f.n, nu: f.nu, nv: f.nv, self: f.self ?? -1, prio: f.prio, cost: f.nu * f.nv }));
    this.points.forEach((p, i) => out.push({ id: -1 - i, pos: p.pos, nor: p.nor, lift: p.lift, prio: p.prio, cost: p.pos.length / 3 * 1.3 }));
    return out.sort((a, b) => a.prio - b.prio);
  }
}
const UVQ = [[0, 0], [1, 0], [1, 1], [0, 1]];
export class Part {
  constructor(w, name, prio) { this.w = w; this.name = name; this.prio = prio; this.a = { position: [], normal: [], aCol: [], aLm: [], aLight: [], aFace: [], aUv: [], aMat: [] }; this.idx = []; this.n = 0; this.fs = []; this.ps = []; this.m = null; }
  face(o, u, v, opt = {}) { // o,u,v in the part's own space; part.m maps to the world for baking
    const p = this.a, n = new V3().crossVectors(new V3(...u), new V3(...v)).normalize(), W = Math.hypot(...u), H = Math.hypot(...v), c = lin(opt.col || '#fff'), r = opt.uv || [0, 0, 1, 1];
    for (const [a, b] of UVQ) { p.position.push(o[0] + u[0] * a + v[0] * b, o[1] + u[1] * a + v[1] * b, o[2] + u[2] * a + v[2] * b); p.normal.push(n.x, n.y, n.z); p.aCol.push(...c); p.aLm.push(opt.fixed ? -1 : 0, opt.fixed ? -1 : 0); p.aLight.push(...(opt.fixed || [0, 0, 0, 90])); p.aFace.push(a * W, b * H, opt.flat ? 0 : W, opt.flat ? 0 : H); p.aUv.push(r[0] + (r[2] - r[0]) * a, r[1] + (r[3] - r[1]) * b); p.aMat.push(opt.mat || 0, opt.rough ?? .55, opt.emit || 0, opt.p || 0); }
    const f = { part: this, vs: this.n, den: opt.den ?? 22, self: opt.self, prio: this.prio, keep: opt.keep, fixed: !!opt.fixed, ticket: opt.ticket };
    if (this.m) { const O = new V3(...o).applyMatrix4(this.m), U = new V3(...u).transformDirection(this.m).multiplyScalar(W), N = n.clone().transformDirection(this.m), Vv = new V3(...v).transformDirection(this.m).multiplyScalar(H); f.o = O.toArray(); f.u = U.toArray(); f.v = Vv.toArray(); f.n = N.toArray(); } else { f.o = o; f.u = u; f.v = v; f.n = [n.x, n.y, n.z]; }
    f.i0 = this.idx.length; this.idx.push(this.n, this.n + 1, this.n + 2, this.n, this.n + 2, this.n + 3); this.n += 4; this.fs.push(f); this.w.faces.push(f); return f;
  }
  box(x0, y0, z0, x1, y1, z1, opt = {}) {
    if (x0 > x1) [x0, x1] = [x1, x0]; if (y0 > y1) [y0, y1] = [y1, y0]; if (z0 > z1) [z0, z1] = [z1, z0];
    if (opt.occ !== false) opt = { ...opt, self: this.w.occ(x0, y0, z0, x1, y1, z1, opt.bounce || opt.col) };
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, s = opt.skip || '';
    if (!s.includes('R')) this.face([x1, y0, z1], [0, 0, -d], [0, h, 0], opt); if (!s.includes('L')) this.face([x0, y0, z0], [0, 0, d], [0, h, 0], opt);
    if (!s.includes('F')) this.face([x0, y0, z1], [w, 0, 0], [0, h, 0], opt); if (!s.includes('B')) this.face([x1, y0, z0], [-w, 0, 0], [0, h, 0], opt);
    if (!s.includes('T')) this.face([x0, y1, z1], [w, 0, 0], [0, 0, -d], opt); if (!s.includes('U')) this.face([x0, y0, z0], [w, 0, 0], [0, 0, d], opt); return opt.self;
  }
  mesh(geo, mtx, opt = {}) { // curved things: lit per vertex
    const g = geo.clone(); if (mtx) g.applyMatrix4(mtx); const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, c = lin(opt.col || '#fff'), p = this.a, s = this.n, pos = new Float32Array(P.count * 3), nor = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { const k = opt.flip ? -1 : 1; pos.set([P.getX(i), P.getY(i), P.getZ(i)], i * 3); nor.set([N.getX(i) * k, N.getY(i) * k, N.getZ(i) * k], i * 3); p.position.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); p.normal.push(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]); const j = opt.vary ? 1 - opt.vary * .5 + opt.vary * ((i * 37 % 100) / 100) : 1; p.aCol.push(c[0] * j, c[1] * j, c[2] * j); p.aLm.push(-1, -1); p.aLight.push(20, 18, 16, 90); p.aFace.push(0, 0, 0, 0); p.aUv.push(U ? U.getX(i) * (opt.su || 1) : 0, U ? U.getY(i) * (opt.sv || 1) : 0); p.aMat.push(opt.mat || 0, opt.rough ?? .5, opt.emit || 0, opt.p || 0); }
    const ix = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i); for (let i = 0; i < ix.length; i += 3) this.idx.push(s + ix[i], s + ix[i + (opt.flip ? 2 : 1)], s + ix[i + (opt.flip ? 1 : 2)]);
    this.n += P.count; if (!opt.nolight) { const r = { part: this, vs: s, pos, nor, prio: this.prio, lift: opt.lift }; if (this.m) { const a = new V3(); const nm = new T.Matrix3().getNormalMatrix(this.m); for (let i = 0; i < P.count; i++) { a.fromArray(pos, i * 3).applyMatrix4(this.m).toArray(pos, i * 3); a.fromArray(nor, i * 3).applyMatrix3(nm).normalize().toArray(nor, i * 3); } } this.w.points.push(r); } geo.dispose?.(); g.dispose(); }
  build(material) {
    const w = this.w; for (const f of this.fs) { if (f.hidden || f.fixed) continue; UVQ.forEach(([a, b], i) => { this.a.aLm[(f.vs + i) * 2] = (f.x + .5 + a * (f.nu - 1)) / w.lmW; this.a.aLm[(f.vs + i) * 2 + 1] = (f.y + .5 + b * (f.nv - 1)) / w.lmH; }); }
    const dead = new Set(this.fs.filter(f => f.hidden).map(f => f.i0)), idx = []; for (let i = 0; i < this.idx.length; i++) { if (dead.has(i)) { i += 5; continue; } idx.push(this.idx[i]); }
    const g = new T.BufferGeometry(), S = { position: 3, normal: 3, aCol: 3, aLm: 2, aFace: 4, aUv: 2, aMat: 4 }; for (const k in S) g.setAttribute(k, new T.BufferAttribute(new Float32Array(this.a[k]), S[k]));
    g.setAttribute('aLight', new T.BufferAttribute(new Uint8Array(this.a.aLight), 4, true)); g.setIndex(idx); const m = new T.Mesh(g, material); m.frustumCulled = false; m.name = this.name; this.mesh3 = m; this.a = null; return m;
  }
}
const M = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new T.Matrix4().compose(new V3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new V3(sx, sy, sz));
const lathe = (pts, seg = 28) => new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), seg);
const cyl = (r0, r1, h, s = 18, open = false) => new T.CylinderGeometry(r1, r0, h, s, 1, open);
const rod = (p, a, b, r, opt, seg = 7) => { const A = new V3(...a), B = new V3(...b), d = B.clone().sub(A), L = d.length(); const q = new T.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()); p.mesh(new T.CylinderGeometry(r, r, L, seg, 1), new T.Matrix4().compose(A.add(B).multiplyScalar(.5), q, new V3(1, 1, 1)), opt); };

/* ---------- little props ---------- */
function pot(p, x, y, z, r, h, col, kind, R, leaf = C.leaf) {
  p.mesh(lathe([[0, 0], [r * .72, 0], [r * .78, h * .06], [r, h * .92], [r * 1.07, h * .92], [r * 1.07, h], [r * .9, h], [r * .86, h * .8], [0, h * .8]], 22), M(x, y, z), { col, rough: .35 }); p.w.occ(x - r * .75, y, z - r * .75, x + r * .75, y + h * .95, z + r * .75, col);
  if (kind === 'ball') { const s = r * 1.55; p.mesh(new T.CylinderGeometry(r * .09, r * .11, h * 1.2, 6), M(x, y + h * 1.3, z), { col: '#6d4a35' }); const g = new T.SphereGeometry(s, 30, 20), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const v = new V3().fromBufferAttribute(P, i), k = 1 + .09 * Math.sin(v.x * 31 / s * .5 + 1) * Math.sin(v.y * 27 / s * .5) * Math.sin(v.z * 29 / s * .5); P.setXYZ(i, v.x * k, v.y * k, v.z * k); } g.computeVertexNormals(); p.mesh(g, M(x, y + h * 1.9 + s * .8, z), { col: leaf, mat: 9, rough: .8 }); p.w.occ(x - s * .7, y + h * 1.9 + s * .1, z - s * .7, x + s * .7, y + h * 1.9 + s * 1.5, z + s * .7, leaf); }
  if (kind === 'blades') for (let i = 0; i < 11; i++) { const a = i * 2.4, l = r * (2.4 + R() * 2.2); const g = new T.ConeGeometry(r * .17, l, 5, 5); g.translate(0, l / 2, 0); g.scale(1, 1, .35); p.mesh(g, M(x + Math.cos(a) * r * .4, y + h * .8, z + Math.sin(a) * r * .4, Math.sin(a) * .22, a, -Math.cos(a) * .22), { col: i % 3 ? leaf : C.leafD, rough: .45, mat: 9 }); }
  if (kind === 'bloom') for (let i = 0; i < 9; i++) { const a = i * 2.4, q = r * (.25 + .8 * Math.sqrt(i / 9)), yy = y + h * 1.25 + r * (.95 - q / r * .55); p.mesh(new T.IcosahedronGeometry(r * .42, 1), M(x + Math.cos(a) * q, yy, z + Math.sin(a) * q), { col: i % 4 === 1 ? '#f6b7c3' : i % 4 === 2 ? '#b9a4df' : '#ee7f9b', rough: .9, mat: 9, vary: .3 }); if (i < 7) p.mesh(new T.SphereGeometry(r * .5, 8, 6), M(x + Math.cos(a) * r * .8, y + h * 1.02, z + Math.sin(a) * r * .8, 0, 0, 0, 1, .45, 1), { col: C.leafD, mat: 9, rough: .7 }); }
  if (kind === 'cactus') { p.mesh(new T.CapsuleGeometry(r * .42, r * 1.7, 5, 12), M(x, y + h * 1.0 + r, z), { col: '#4f9a6c', rough: .7, mat: 9 }); p.mesh(new T.CapsuleGeometry(r * .2, r * .5, 4, 8), M(x + r * .55, y + h + r * 1.1, z), { col: '#4f9a6c', rough: .7, mat: 9 }); p.mesh(new T.SphereGeometry(r * .17, 8, 6), M(x, y + h + r * 2.35, z), { col: C.pink }); }
}
function parcel(p, x, y, z, w, h, d, uv, face) { p.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, { col: C.kraft, rough: .8, den: 16 }); p.box(x - .03, y + .001, z - d / 2 - .002, x + .03, y + h + .002, z + d / 2 + .002, { col: '#e9cf9e', rough: .3, den: 10, occ: false, flat: true }); if (uv && h > .13) p.face([x - w * .42, y + h * .22, z + d / 2 + .004], [Math.min(.17, w * .36), 0, 0], [0, Math.min(.115, h * .6), 0], { uv, mat: 5, flat: true, den: 10 }); }
// Things somebody has put on a gap in the shelf. Dealt like a deck, so nothing turns up twice until all have been used.
const PROPS = {
  plant: (p, m, R) => pot(p, m[0], m[1], m[2], .105, .15, C.pink, 'blades', R),
  cactus: (p, m, R) => pot(p, m[0], m[1], m[2], .11, .13, C.butter, 'cactus', R),
  bloom: (p, m, R) => pot(p, m[0], m[1], m[2], .11, .13, C.sky, 'bloom', R),
  vase: (p, [x, y, z], R) => { p.mesh(lathe([[0, 0], [.1, 0], [.125, .05], [.125, .2], [.08, .27], [.055, .3], [.055, .36], [.07, .375], [.05, .375], [0, .3]], 24), M(x, y, z), { col: C.sky, rough: .15 }); for (let i = 0; i < 5; i++) { const a = i * 2.5; rod(p, [x, y + .35, z], [x + Math.cos(a) * .1, y + .5 + R() * .08, z + Math.sin(a) * .1], .005, { col: C.leafD }, 5); p.mesh(new T.IcosahedronGeometry(.042, 1), M(x + Math.cos(a) * .1, y + .52 + R() * .06, z + Math.sin(a) * .1), { col: i % 2 ? C.pink : C.butter, rough: .8 }); } },
  tin: (p, [x, y, z]) => { p.mesh(lathe([[0, 0], [.092, 0], [.095, .006], [.095, .2], [.09, .206], [0, .206]], 30), M(x, y, z), { col: C.rasp, rough: .22 }); p.mesh(lathe([[.0965, .05], [.0975, .052], [.0975, .15], [.0965, .152]], 30), M(x, y, z), { col: C.cream, rough: .35 }); p.mesh(lathe([[.0985, .2], [.0985, .236], [.093, .243], [.03, .247], [.026, .262], [0, .266]], 30), M(x, y, z), { col: C.brass, mat: 10, rough: .2 }); },
  globe: (p, [x, y, z], R, yaw) => { const m = M(x, y, z, 0, yaw); p.mesh(lathe([[0, 0], [.085, 0], [.085, .012], [.03, .025], [.016, .05], [.016, .085], [0, .085]], 24), m, { col: C.honey, mat: 1, rough: .3 }); p.mesh(new T.SphereGeometry(.115, 28, 20), M(x, y + .215, z), { col: '#58a9c4', rough: .14 }); p.mesh(new T.TorusGeometry(.13, .007, 8, 40, Math.PI * 1.15), m.clone().multiply(M(0, .215, 0, 0, 0, -1.95)), { col: C.brass, mat: 10, rough: .2 }); for (const [a, b, s] of [[.3, .5, .05], [.9, -.1, .042], [-.5, .1, .055], [-.2, -.6, .035], [2.6, .3, .06]]) p.mesh(new T.SphereGeometry(s, 10, 8), m.clone().multiply(M(Math.sin(a) * Math.cos(b) * .09, .215 + Math.sin(b) * .09, Math.cos(a) * Math.cos(b) * .09, 0, 0, 0, 1, .8, 1)), { col: '#7fb972', rough: .4 }); },
  teapot: (p, [x, y, z], R, yaw) => { const m = M(x, y, z, 0, yaw); p.mesh(lathe([[0, 0], [.07, 0], [.115, .045], [.125, .09], [.105, .145], [.06, .165], [0, .165]], 30), m, { col: C.cream, rough: .16 }); p.mesh(lathe([[.066, .162], [.06, .178], [.02, .19], [.018, .2], [.024, .212], [0, .222]], 24), m, { col: C.rasp, rough: .16 }); rod(p, ...[[.1, .06, 0], [.2, .155, 0]].map(q => new V3(...q).applyMatrix4(m).toArray()), .02, { col: C.cream, rough: .16 }, 12); p.mesh(new T.TorusGeometry(.055, .012, 10, 26, Math.PI * 1.1), m.clone().multiply(M(-.115, .095, 0, 0, 0, Math.PI / 2 - .15)), { col: C.cream, rough: .16 }); },
  clock: (p, [x, y, z], R, yaw) => { const m = M(x, y, z, 0, yaw); p.mesh(cyl(.105, .105, .06, 34).rotateX(Math.PI / 2), m.clone().multiply(M(0, .135, 0)), { col: C.butter, rough: .2 }); p.mesh(new T.CircleGeometry(.088, 34), m.clone().multiply(M(0, .135, .032)), { col: C.cream, rough: .3 }); for (const [a, l] of [[.9, .05], [-.7, .07]]) p.mesh(new T.PlaneGeometry(.01, l), m.clone().multiply(M(Math.sin(a) * l / 2, .135 + Math.cos(a) * l / 2, .034, 0, 0, -a)), { col: C.tealD }); for (const s of [-1, 1]) { p.mesh(new T.SphereGeometry(.036, 14, 10), m.clone().multiply(M(s * .058, .242, 0)), { col: C.brass, mat: 10, rough: .2 }); rod(p, ...[[s * .05, .05, 0], [s * .078, 0, .01]].map(q => new V3(...q).applyMatrix4(m).toArray()), .008, { col: C.brass, mat: 10 }); } },
  boat: (p, [x, y, z], R, yaw) => { const m = M(x, y + .015, z, 0, yaw), h = new T.SphereGeometry(.15, 22, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); h.scale(1, .5, .42); p.mesh(h, m.clone().multiply(M(0, .075, 0)), { col: C.rasp, rough: .25 }); const d = new T.CircleGeometry(.148, 24).rotateX(-Math.PI / 2); d.scale(1, 1, .42); p.mesh(d, m.clone().multiply(M(0, .075, 0)), { col: C.honey, mat: 1 }); rod(p, ...[[0, .07, 0], [0, .37, 0]].map(q => new V3(...q).applyMatrix4(m).toArray()), .006, { col: C.honey }, 6); for (const [P, c] of [[[.012, .11, 0, .13, .11, 0, .012, .35, 0], C.cream], [[-.012, .12, 0, -.012, .32, 0, -.1, .12, 0], C.butter]]) { const t = new T.BufferGeometry(); t.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); t.computeVertexNormals(); p.mesh(t, m, { col: c, rough: .9 }); p.mesh(t.clone(), m, { col: c, rough: .9, flip: true }); } },
  mug: (p, [x, y, z], R) => { p.mesh(lathe([[0, 0], [.058, 0], [.06, .005], [.06, .13], [.052, .13], [.052, .02], [0, .02]], 24), M(x, y, z), { col: C.tealL, rough: .2 }); p.mesh(new T.TorusGeometry(.036, .009, 8, 20), M(x + .07, y + .066, z), { col: C.tealL, rough: .2 }); [C.rasp, C.butter, C.pink, C.sky].forEach((c, i) => { const a = i * 1.7, t = [x + Math.cos(a) * .055, y + .23 + R() * .04, z + Math.sin(a) * .055]; rod(p, [x - Math.cos(a) * .02, y + .03, z - Math.sin(a) * .02], t, .009, { col: c, rough: .35 }, 6); }); },
  rings: (p, [x, y, z]) => { [[C.rasp, .072, 0], [C.butter, .062, .05], [C.tealL, .05, .096], [C.pink, .038, .138], [C.sky, .028, .172]].forEach(([c, r, h]) => p.mesh(new T.TorusGeometry(r, .027, 12, 30), M(x, y + h + .026, z, Math.PI / 2), { col: c, rough: .2 })); p.mesh(new T.SphereGeometry(.028, 14, 10), M(x, y + .23, z), { col: C.rasp, rough: .2 }); },
  books: (p, [x, y, z], R, yaw) => { const s = Math.abs(Math.sin(yaw)) > .5; let a = -.11; [[C.teal, .04, .25], [C.butter, .03, .21], [C.rasp, .05, .27], [C.sky, .035, .23], [C.plum, .045, .25]].forEach(([c, t, h]) => { if (s) p.box(x - .09, y, z + a, x + .09, y + h, z + a + t, { col: c, den: 16, rough: .5 }); else p.box(x + a, y, z - .09, x + a + t, y + h, z + .09, { col: c, den: 16, rough: .5 }); a += t + .002; }); },
};
export function deck(R) { let left = []; return (p, at, yaw, low) => { if (!left.length) left = Object.keys(PROPS).sort(() => R() - .5); let i = low ? left.findIndex(k => !/vase|plant|cactus|boat/.test(k)) : 0; if (i < 0) i = 0; const k = left.splice(i, 1)[0]; PROPS[k](p, at, R, yaw); if (k !== 'books') p.w.occ(at[0] - .08, at[1], at[2] - .08, at[0] + .08, at[1] + .18, at[2] + .08, C.cream); }; }

export function velvet(w, name, s, z0, z1) { // a drape on one of the side walls
  const cu = w.part(name, 2), g = new T.PlaneGeometry(z1 - z0, 2.36, Math.round((z1 - z0) * 60), 5), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); P.setZ(i, .055 + .032 * Math.sin(x * 25 + Math.sin(x * 7) * 1.3) * (1.1 - (y + 1.18) / 5)); } g.computeVertexNormals(); cu.mesh(g, M(s * 2.685, 1.2, (z0 + z1) / 2, 0, -s * Math.PI / 2, 0), { col: '#8a2546', rough: .85, lift: .03 });
  rod(cu, [s * 2.6, 2.4, z0 - .06], [s * 2.6, 2.4, z1 + .06], .018, { col: C.brass, mat: 10, rough: .2 }, 10); for (const z of [z0 - .06, z1 + .06]) cu.mesh(new T.SphereGeometry(.034, 12, 10), M(s * 2.6, 2.4, z), { col: C.brass, mat: 10, rough: .2 });
}
/* ---------- wall units ---------- */
export function frame(axis, wall, start, dir) { // maps (along, up, out) to the world
  const R = axis === 'x' ? [0, 0, dir] : [dir, 0, 0], F = axis === 'x' ? [dir, 0, 0] : [0, 0, 1];
  const o = axis === 'x' ? [wall, 0, start] : [start, 0, wall]; if (axis === 'x') { R[2] = -dir; }
  return { R, F, yaw: Math.atan2(F[0], F[2]), at: (a, y, b) => [o[0] + R[0] * a + F[0] * b, y, o[2] + R[2] * a + F[2] * b] };
}
export function unit(w, p, f, { L, D, base, rows, H, top, sign, bay = 0, col = C.teal }) {
  const bx = (a0, y0, b0, a1, y1, b1, o) => { const A = f.at(a0, y0, b0), B = f.at(a1, y1, b1); return p.box(A[0], A[1], A[2], B[0], B[1], B[2], o); };
  const fc = (a, y, b, W, Hh, o) => { const A = f.at(a, y, b); return p.face(A, f.R.map(v => v * W), [0, Hh, 0], o); };
  if (base > .2) { bx(0, .08, 0, L, base - .05, D - .03, { col, rough: .4 }); bx(.05, 0, 0, L - .05, .08, D - .1, { col: C.tealD }); const n = Math.max(2, Math.round(L / .72)), s = L / n; for (let i = 0; i < n; i++) { bx(i * s + .03, .12, D - .03, (i + 1) * s - .03, base - .09, D - .005, { col, rough: .35, den: 14 }); if (base < .45) continue; const k = f.at(i * s + (i % 2 ? .1 : s - .1), base - .285, D + .012); p.mesh(new T.SphereGeometry(.022, 10, 8), M(...k), { col: C.brass, mat: 10, rough: .25 }); } }
  bx(0, base - .05, 0, L, top, .035, { col: C.tealD, bounce: C.teal, mat: 3, p: .16, rough: .7 });
  for (const a of [0, L - .06]) bx(a, base - .05, 0, a + .06, top, D - .02, { col, rough: .4 });
  rows.forEach((y, i) => {
    const a0 = i ? bay : 0; if (i === 1 && bay) bx(bay - .05, base - .05, 0, bay, top, D - .02, { col, rough: .4 });
    bx(i ? Math.max(.06, a0) : 0, y - .05, i ? .03 : 0, L - (i ? .06 : 0), y, D, { col: C.honey, mat: 1, rough: .42, den: 26 });
    bx(a0, y - .12, D, L, y + .006, D + .014, { col: '#e9d2c0', rough: .35, den: 14, occ: false });
    const up = i + 1 < rows.length ? rows[i + 1] - .05 : top; // light under whatever is above
    const b0 = i + 1 < rows.length ? bay : 0; bx(b0 + .08, up - .035, D - .1, L - .08, up - .004, D - .05, { col: '#ffe6c6', mat: 6, emit: 3.6, occ: false, den: 2 });
    const seg = Math.max(1, Math.round((L - b0 - .2) / .75)), sl = (L - b0 - .2) / seg; for (let k = 0; k < seg; k++) { const c = f.at(b0 + .1 + sl * (k + .5), up - .045, D - .045); w.rect(c, f.R.map(v => v * sl), f.F.map((v, j) => v * .05 + (j === 1 ? .04 : 0)), [-f.F[0] * .72, -.75, -f.F[2] * .72], '#ffe3c2', 10.5); }
  });
  bx(-.03, top, 0, L + .03, top + .3, D + .02, { col, rough: .4 }); bx(-.05, top + .3, 0, L + .05, top + .34, D + .05, { col: C.honey, mat: 1 });
  if (sign) { const W = Math.min(1.62, L - .24); fc(L / 2 - W / 2, top + .15 - W * 59 / 760, D + .026, W, W * 118 / 760, { uv: sign, mat: 5, flat: true, rough: .5, den: 16 }); }
  return { ...f, bx, fc };
}

/* ---------- the other times of year (season.js names them): all on the front, and nothing before the sign, the window or the door ---------- */
const brass = { col: C.brass, mat: 10, rough: .25 };
// a cord on three little posts that stand on the cornice, above the sign. Hands back the height of the cord at x
function cord(s, y, sag) {
  for (const x of [-2.88, 0, 2.88]) { rod(s, [x, 3.45, .17], [x, y + .03, .17], .014, brass, 6); s.mesh(new T.SphereGeometry(.028, 8, 6), M(x, y + .045, .17), brass); }
  const at = x => { const k = Math.abs(x) / 2.88; return y - sag * 4 * k * (1 - k); };
  for (let i = 0; i < 48; i++) { const a = -2.88 + i * .12; rod(s, [a, at(a), .17], [a + .12, at(a + .12), .17], .006, { col: C.cream, nolight: true }, 4); }
  return at;
}
function lantern(s, w, x, top, z, k) { // red paper on brass caps, hung from `top`; k is its size
  const h = .105 * k, y = top - .055 * k - h, pts = [[.06, -1], [.105, -.76], [.132, -.3], [.132, .3], [.105, .76], [.06, 1]].map(p => new T.Vector2(p[0] * k, p[1] * h));
  for (let i = 0; i < 12; i++) s.mesh(new T.LatheGeometry(pts, 2, i * Math.PI / 6, Math.PI / 6), M(x, y, z), { col: i % 2 ? '#d61c2c' : '#a80f24', mat: 6, emit: i % 2 ? 1.7 : 1.3, p: 1, nolight: true }); // ribbed, like folded paper
  rod(s, [x, top, z], [x, y + h, z], .005 * k, { col: C.cream, nolight: true }, 4);
  for (const q of [-1, 1]) s.mesh(cyl(.066 * k, .066 * k, .034 * k, 12), M(x, y + q * (h + .012 * k), z), brass);
  s.mesh(cyl(.034 * k, .011 * k, .09 * k, 8), M(x, y - h - .075 * k, z), { col: '#ffc24a', mat: 6, emit: 1.3, p: 1, nolight: true });
  w.glow([x, y, z + .05], .85 * k, '#ff5436', .3, 1);
}
function balloons(s, x0, side) { // a bunch on a hook at each end of the sign board, above the awning, where a phone still sees it
  const z = .37; rod(s, [x0, 2.6, .04], [x0, 2.6, .2], .012, brass, 6);
  [[-.13, 2.86, -.01, C.teal], [.15, 2.95, .03, C.butter], [-.02, 3.12, .08, C.rasp], [-.15, 3.3, 0, C.cream], [.13, 3.32, .02, C.pink], [-.01, 3.5, .03, C.tealL]].forEach(([dx, y, dz, col]) => {
    const x = x0 + side * dx; s.mesh(new T.SphereGeometry(.15, 18, 12), M(x, y, z + dz, 0, 0, 0, 1, 1.2, 1), { col, rough: .12 });
    s.mesh(cyl(.036, .006, .04, 8), M(x, y - .19, z + dz), { col, rough: .3 }); rod(s, [x0, 2.6, .2], [x, y - .2, z + dz], .0035, { col: C.cream, nolight: true }, 3); });
}
function pumpkin(s, w, x, z, r, yaw) { // carved, with a candle's light behind the face
  const rib = a => .9 + .1 * Math.sqrt(Math.abs(Math.cos(a * 4))), m = M(x, r * .76, z, 0, yaw), g = new T.SphereGeometry(r, 40, 14), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const f = rib(Math.atan2(P.getX(i), P.getZ(i))); P.setXYZ(i, P.getX(i) * f, P.getY(i) * .8 * f, P.getZ(i) * f); } g.computeVertexNormals();
  s.mesh(g, m, { col: '#e56a12', rough: .42 }); rod(s, [x, r * 1.45, z], [x + r * .12, r * 1.83, z], r * .09, { col: '#54702f', rough: .7 }, 7);
  // the face lies on the skin: each corner, in units of r, is pushed out to where the pumpkin's surface is
  const on = (u, v) => { const n = Math.sqrt(Math.max(0, 1 - u * u - v * v)), f = rib(Math.atan2(u, n)) * r * 1.025; return [u * f, v * f * .8, n * f]; };
  const at = [], mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], cut = (a, b, c, deep) => { if (!deep) { at.push(...on(...a), ...on(...b), ...on(...c)); return; } const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); cut(a, ab, ca, deep - 1); cut(ab, b, bc, deep - 1); cut(ca, bc, c, deep - 1); cut(ab, bc, ca, deep - 1); };
  for (const q of [-1, 1]) { const a = [q * .55, .12], b = [q * .14, .1], c = [q * .34, .48]; cut(...(q < 0 ? [a, b, c] : [b, a, c]), 2); }
  cut([-.1, -.12], [.1, -.12], [0, .07], 1);
  const lip = i => { const u = -.64 + i * .16, k = (u / .64) ** 2; return [[u, -.25 + .2 * k - (i % 2 ? .1 : 0)], [u, -.56 + .46 * k + (i % 2 ? 0 : .06) * (1 - k)]]; }; // teeth above and below
  for (let i = 0; i < 8; i++) { const [a, b] = lip(i), [c, d] = lip(i + 1); cut(b, d, c, 1); cut(b, c, a, 1); }
  const face = new T.BufferGeometry(); face.setAttribute('position', new T.BufferAttribute(new Float32Array(at), 3)); face.computeVertexNormals();
  s.mesh(face, m, { col: '#ffcf52', mat: 6, emit: 2.6, p: 1, nolight: true });
  w.glow([x + Math.sin(yaw) * (r + .04), r * .72, z + Math.cos(yaw) * (r + .04)], r * 3.4, '#ff8a22', .26, 1); w.occ(x - r * .6, 0, z - r * .6, x + r * .6, r * 1.2, z + r * .6, '#e56a12');
}
const DRESS = {
  lunar(s, w) { // a row of lanterns over the sign and a smaller one each side of the door
    const at = cord(s, 3.99, .06); for (let i = 0; i < 10; i++) { const x = (i < 5 ? -2.88 : 0) + (i % 5 + .5) * .576; lantern(s, w, x, at(x), .17, 1.14); }
    for (const x of [.65, 2.15]) { rod(s, [x, 2.07, 0], [x, 2.07, .14], .011, brass, 6); lantern(s, w, x, 2.07, .13, .76); }
  },
  pokemonday(s, w) { // bunches of balloons either side of the sign and a string of little flags along the top. Nobody's trademark, and no words
    const at = cord(s, 3.9, .1);
    for (let i = 0; i < 24; i++) { const x = -2.88 + (i + .5) * .24, t = new T.BufferGeometry(); t.setAttribute('position', new T.BufferAttribute(new Float32Array([x, at(x) - .25, .185, x + .1, at(x + .1), .185, x - .1, at(x - .1), .185]), 3)); t.computeVertexNormals(); s.mesh(t, null, { col: FLAGS[i % 5], rough: .85 }); }
    balloons(s, -2.5, -1); balloons(s, 2.5, 1);
  },
  halloween(s, w) { // three pumpkins by the door and a string of orange and plum bulbs
    const at = t => { const k = t * 6 % 1; return new V3(-2.88 + t * 5.76, 3.435 - .22 * k * (1 - k), .235); };
    for (let i = 0; i < 48; i++) rod(s, at(i / 48).toArray(), at((i + .9999) / 48).toArray(), .005, { col: C.dark, nolight: true }, 4);
    for (let i = 0; i < 20; i++) { const q = at((i + .5) / 20), c = i % 2 ? '#a24fd6' : '#ff8c1a'; s.mesh(new T.SphereGeometry(.037, 10, 7), M(q.x, q.y - .04, q.z, 0, 0, 0, 1, 1.3, 1), { col: c, mat: 6, emit: 3.2, p: 1, nolight: true }); w.glow([q.x, q.y - .04, q.z + .02], .34, c, .34, 1); }
    pumpkin(s, w, 2.22, .92, .25, -.3); pumpkin(s, w, 2.62, 1.17, .17, -.55); pumpkin(s, w, .54, .74, .18, -.1);
  },
};
const FLAGS = [C.rasp, C.butter, C.tealL, C.pink, C.cream];
/* ---------- the building ---------- */
export async function buildShop(w, uv, opt) {
  await breathe();
  const R = rng(7), out = {};
  await breathe();
  const g = w.part('ground', 0); // drawn with its own shader
  await breathe();
  g.face([-26, 0, 3.4], [23.14, 0, 0], [0, 0, -45], { den: .7, keep: true }); g.face([2.86, 0, 3.4], [23.14, 0, 0], [0, 0, -45], { den: .7, keep: true });
  await breathe();
  g.face([-2.86, 0, 3.4], [5.72, 0, 0], [0, 0, -3.4], { den: 16, keep: true }); g.face([-2.86, 0, -6.1], [5.72, 0, 0], [0, 0, -35.5], { den: 1, keep: true });
  await breathe();
  g.face([-26, 0, 20], [52, 0, 0], [0, 0, -16.6], { den: 1.6, keep: true });
  await breathe();
  w.occ(-26, -1, -42, 26, 0, 20, [.12, .11, .13]);
  await breathe();
  const fl = w.part('floor', 1); fl.face([-2.85, .001, 0], [5.7, 0, 0], [0, 0, -6.1], { mat: 1, den: 30, keep: true, col: '#d99' }); w.boxes.push([-2.85, -.5, -6.1, 2.85, .0005, 0, .55, .36, .36]);

  /* front of the shop */
  await breathe();
  const f = w.part('front', 0), T1 = { col: C.teal, rough: .38 }, TD = { col: C.tealD, rough: .4 };
  await breathe();
  f.box(-2.85, 0, -.16, -2.6, 2.6, 0, T1); f.box(.45, 0, -.16, .85, 2.6, 0, T1); f.box(1.95, 0, -.16, 2.85, 2.6, 0, T1); f.box(-2.6, 2.3, -.16, 1.95, 2.6, 0, { ...T1, bounce: C.teal });
  await breathe();
  f.box(-2.6, 0, -.16, .45, .55, 0, { col: C.pink, bounce: C.pink, rough: .4 });
  await breathe();
  f.box(-2.86, 0, 0, -.0 + .84, .09, .05, TD); f.box(1.96, 0, 0, 2.86, .09, .05, TD);
  await breathe();
  f.box(-2.62, .09, 0, .47, .55, .03, { col: '#e9687f', mat: 2, p: .115, rough: .16, den: 20 });
  await breathe();
  f.box(-2.66, .55, -.2, .5, .615, .11, { col: C.cream, rough: .35 });
  await breathe();
  for (const x of [-2.6, .39]) f.box(x, .61, -.1, x + .06, 2.3, -.04, { col: C.cream, rough: .35, den: 14 }); f.box(-2.6, 1.93, -.1, .45, 1.98, -.04, { col: C.cream, rough: .35, den: 14 });
  // pilasters
  await breathe();
  for (const [a, b] of [[-2.85, -2.63], [.5, .8], [2.02, 2.8]]) { f.box(a + .03, .2, 0, b - .03, 2.05, .022, { col: C.tealL, rough: .35, den: 16 }); f.box(a + .06, .24, .02, b - .06, 2.01, .03, { ...T1, den: 16 }); }
  await breathe();
  f.box(2.14, .92, .02, 2.68, 1.64, .05, { col: C.honey, mat: 1, den: 16 }); f.face([2.175, .955, .053], [.47, 0, 0], [0, .65, 0], { uv: uv.notice, mat: 5, flat: true, den: 18 });
  // fascia and lit sign
  await breathe();
  f.box(-2.85, 2.6, -.16, 2.85, 3.36, .05, TD); f.box(-2.93, 3.36, -.2, 2.93, 3.45, .2, { col: C.cream, rough: .4 }); f.box(-2.89, 3.29, -.1, 2.89, 3.36, .12, { col: C.pink, rough: .4 }); f.box(-2.9, 2.55, 0, 2.9, 2.62, .1, { col: C.cream, rough: .4 });
  await breathe();
  f.box(-1.98, 2.67, .05, 1.98, 3.27, .17, { col: C.rasp, rough: .3 }); f.face([-1.9, 2.69 + .0, .176], [3.8, 0, 0], [0, .565, 0], { uv: uv.sign, mat: 8, emit: 1.45, den: 6, flat: true });
  await breathe();
  for (let i = 0; i < 4; i++) w.rect([-1.42 + i * .95, 2.97, .2], [.95, 0, 0], [0, .5, 0], [0, 0, 1], '#ffbe72', 2.0); w.glow([0, 2.97, .3], 5.2, '#ff9d4a', .10, 1);
  // blade sign
  await breathe();
  rod(f, [2.72, 2.52, .0], [2.72, 2.52, .75], .018, { col: C.brass, mat: 10, rough: .3 }); rod(f, [2.72, 2.52, .42], [2.72, 2.4, .42], .01, { col: C.brass, mat: 10 }); f.mesh(cyl(.27, .27, .07, 40).rotateZ(Math.PI / 2), M(2.72, 2.12, .42), { col: C.rasp, rough: .3 });
  await breathe();
  for (const s of [1, -1]) f.face([2.72 + s * .037, 1.87, .42 + s * .25], [0, 0, -s * .5], [0, .5, 0], { uv: uv.blade, mat: 8, emit: 1.1, flat: true, den: 5 }); w.ball([2.72, 2.12, .72], .1, '#ffcf90', .5); w.glow([2.72, 2.12, .42], 1.5, '#ffb35c', .2, 1);

  /* awning */
  await breathe();
  const aw = w.part('awning', 0), S = .285, X0 = -2.85, AW = 20, y0 = 2.56, z0 = .06, y1 = 2.14, z1 = 1.12, wid = AW * S;
  await breathe();
  const slope = new T.PlaneGeometry(wid, Math.hypot(y0 - y1, z1 - z0), 40, 6); { const P = slope.attributes.position, uu = slope.attributes.uv; for (let i = 0; i < P.count; i++) { const u = uu.getX(i), v = uu.getY(i), sag = Math.sin(v * Math.PI) * .035; P.setXYZ(i, X0 + u * wid, y1 + (y0 - y1) * v - sag, z1 + (z0 - z1) * v); uu.setXY(i, u * wid, v); } slope.computeVertexNormals(); }
  await breathe();
  const cloth = { col: C.rasp, mat: 7, p: S, rough: .9, lift: .03 }; aw.mesh(slope, null, cloth); aw.mesh(slope.clone(), M(0, -.012, 0), { ...cloth, flip: true });
  await breathe();
  const val = new T.PlaneGeometry(wid, 1, AW * 8, 2); { const P = val.attributes.position, uu = val.attributes.uv; for (let i = 0; i < P.count; i++) { const u = uu.getX(i), v = uu.getY(i), k = u * AW, b = .13 + .075 * Math.sqrt(Math.max(0, Math.sin(Math.PI * (k % 1 || 0)))); P.setXYZ(i, X0 + u * wid, y1 - b * (1 - v), z1 + .02 + .006 * Math.sin(u * 60)); uu.setXY(i, u * wid, v); } val.computeVertexNormals(); }
  await breathe();
  aw.mesh(val, null, cloth); aw.mesh(val.clone(), M(0, 0, -.004), { ...cloth, flip: true }); for (let i = 0; i < 4; i++) { const a = i / 4, b = (i + 1) / 4; w.occ(X0, y1 + (y0 - y1) * (1 - b) - .02, z1 + (z0 - z1) * (1 - a), X0 + wid, y1 + (y0 - y1) * (1 - b) + .06, z1 + (z0 - z1) * (1 - b), [.5, .16, .2]); }
  await breathe();
  for (const x of [X0 + .02, X0 + wid - .02]) rod(aw, [x, 1.95, .02], [x, y1, z1], .014, { col: C.cream });
  await breathe();
  out.drip = { x0: X0, x1: X0 + wid, y: y1 - .2, z: z1 };
  // bulbs under the awning
  await breathe();
  for (const x of [-1.9, -.3, 1.4]) { const y = 2.2; rod(f, [x, 2.34, .42], [x, y + .05, .42], .008, { col: C.dark }); f.mesh(new T.SphereGeometry(.065, 14, 10), M(x, y, .42), { col: '#ffd092', mat: 6, emit: 7, nolight: true }); w.ball([x, y - .02, .42], .06, '#ffc07a', 1.7); w.glow([x, y, .42], .95, '#ffab55', .34); }

  /* street things */
  await breathe();
  const st = w.part('street', 0);
  await breathe();
  { const x = -3.3, z = 1.75; const a = .16, m = M(x, 0, z, 0, .35, 0); st.m = null; // chalkboard
    for (const s of [1, -1]) { const q = m.clone().multiply(M(0, 0, s * .16, -s * a, s < 0 ? Math.PI : 0, 0)); const b = new T.BoxGeometry(.62, .86, .03); b.translate(0, .45, 0); st.mesh(b, q, { col: C.honey, rough: .5 }); if (s > 0) { const o = new V3(-.26, .06, .018).applyMatrix4(q), u = new V3(.52, 0, 0).transformDirection(q).multiplyScalar(.52), v = new V3(0, 1, 0).transformDirection(q).multiplyScalar(.52 * 1.3 + .06); st.face(o.toArray(), u.toArray(), v.toArray(), { uv: uv.chalk, mat: 5, flat: true, den: 12 }); } } w.occ(x - .25, 0, z - .15, x + .25, .75, z + .12, C.honey); }
  await breathe();
  pot(st, .64, 0, .3, .13, .22, C.butter, 'bloom', R); await breathe(); pot(st, 2.2, 0, .34, .16, .3, C.sky, 'ball', R, '#3c8a5e'); await breathe(); pot(st, 2.5, 0, .5, .12, .2, C.rasp, 'blades', R); await breathe(); pot(st, -2.72, 0, .42, .19, .32, C.sky, 'ball', R, '#2f7d5c'); await breathe(); pot(st, -2.32, 0, .36, .12, .2, C.pink, 'bloom', R);
  await breathe();
  { // crate
    const x = -1.75, z = .42; for (let i = 0; i < 3; i++) { st.box(x - .3, .03 + i * .11, z + .17, x + .3, .11 + i * .11, z + .19, { col: C.honey, mat: 1, den: 14 }); st.box(x - .3, .03 + i * .11, z - .19, x + .3, .11 + i * .11, z - .17, { col: C.honey, mat: 1, den: 14 }); for (const s of [-1, 1]) st.box(x + s * .3 - .01, .03 + i * .11, z - .17, x + s * .3 + .01, .11 + i * .11, z + .17, { col: C.honey, mat: 1, den: 14 }); }
    for (let i = 0; i < 5; i++) pot(st, x - .2 + (i % 3) * .2, .06, z - .07 + (i > 2 ? .14 : 0) + .0, .075, .13, [C.pink, C.butter, C.sky][i % 3], i % 2 ? 'bloom' : 'blades', R); }
  await breathe();
  bike(st, 3.62, .62); // lane beside the shop
  await breathe();
  f.box(1.0, 0, .02, 1.8, .03, .62, { col: C.tealD, rough: .95 }); f.face([1.04, .032, .6], [.72, 0, 0], [0, 0, -.56], { uv: uv.rug, mat: 5, flat: true, den: 18, rough: .95 });
  await breathe();
  { const x = 5.1, z = 2.3; st.mesh(cyl(.07, .045, 4.4, 12), M(x, 2.2, z), { col: C.tealD, rough: .4 }); w.occ(x - .04, 0, z - .04, x + .04, 4.3, z + .04, C.tealD); rod(st, [x, 4.25, z], [x - .85, 4.42, z], .025, { col: C.tealD }); st.mesh(lathe([[0, .2], [.06, .2], [.09, .12], [.26, 0], [.25, -.012], [.05, .1], [0, .1]], 24), M(x - .85, 4.2, z), { col: C.tealD, rough: .35 }); st.mesh(new T.SphereGeometry(.1, 14, 10), M(x - .85, 4.2, z), { col: '#ffd9ae', mat: 6, emit: 9, p: 2, nolight: true }); w.ball([x - .85, 4.1, z], .1, '#ffbf85', 7); w.glow([x - .85, 4.18, z], 2.3, '#ff9f55', .5); }
  // poles, wires, far roofs
  await breathe();
  const far = w.part('far', 0), hz = ['#4b4568', '#544a6e', '#443f63']; for (let i = 0; i < 17; i++) { const x = -23 + i * 2.95 + R() * 1.1, z = -11 - R() * 6, h = 2.1 + R() * 2.6, wd = 1.5 + R() * 1.2; if (Math.abs(x) < 3.4 && h > 3.4) continue; const c = hz[i % 3]; far.box(x - wd, 0, z - 1.4, x + wd, h, z + 1.4, { col: c, den: 1, occ: false, flat: true }); const rf = new T.CylinderGeometry(.001, 1, 1, 4, 1).rotateY(Math.PI / 4); far.mesh(rf, M(x, h + .55, z, 0, 0, 0, wd * 1.6, 1.1, 2.3), { col: '#3c3557', nolight: true }); for (let k = 0; k < 3; k++) if (R() > .45) { const wx = x - wd * .6 + k * wd * .55, wy = h * (.45 + .25 * (k % 2)); far.box(wx, wy, z + 1.4, wx + .32, wy + .42, z + 1.42, { col: k % 2 ? '#ffb769' : '#ffd79c', mat: 6, emit: 1.4, p: 2, den: 1, occ: false, flat: true }); } }
  await breathe();
  const wi = w.part('wires', 0);
  await breathe();
  for (const [x, z] of [[-6.2, -3.5], [7.8, -4.5]]) { wi.mesh(cyl(.09, .06, 6.6, 9), M(x, 3.3, z), { col: '#3f3650', rough: .8 }); wi.box(x - .7, 5.9, z - .04, x + .7, 5.98, z + .04, { col: '#3f3650', den: 2, occ: false }); for (const q of [-.6, 0, .6]) wi.mesh(new T.CylinderGeometry(.03, .04, .12, 8), M(x + q, 6.04, z), { col: '#c9c3d6' }); }
  await breathe();
  for (const q of [-.6, 0, .6]) { const a = new V3(-6.2 + q, 6.08, -3.5), b = new V3(7.8 + q, 6.08, -4.5), m = a.clone().lerp(b, .5); m.y -= 1.5; for (const [A, B, MM] of [[a, b, m], [a, new V3(-24, 6.4, -1), new V3(-15, 4.6, -2)], [b, new V3(26, 6.4, -6), new V3(17, 4.7, -5)]]) wi.mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(A, MM, B), 26, .012, 4), null, { col: '#352e47', nolight: true }); }
  // a low wall and hedge either side
  await breathe();
  const hg = w.part('hedge', 0); for (const s of [-1, 1]) { const a = s < 0 ? -9 : 4.3, b = s < 0 ? -4.1 : 9; hg.box(a, 0, -1.6, b, .55, -1.42, { col: '#b98d95', mat: 2, p: .3, rough: .8, den: 5 }); hg.box(a - .02, .55, -1.64, b + .02, .62, -1.38, { col: '#cfc0c4', den: 5 }); for (let i = 0; i < 8; i++) { const x = a + (b - a) * (i + .5) / 8, r = .42 + R() * .2; const g2 = new T.SphereGeometry(r, 18, 12); hg.mesh(g2, M(x, .72 + r * .3, -1.95, 0, R() * 6, 0, 1.15, .95, .9), { col: i % 3 ? '#2f6f59' : '#3a7f5f', mat: 9, rough: .9 }); } }

  await breathe();
  if (opt.season === 'christmas') { // a string of bulbs along the front and a wreath by the door
    const s = w.part('season', 0), cols = ['#ffcf7a', '#ff7d93', '#8fe0d0', '#ffcf7a', '#ff9a6b'], at = t => { const k = t * 6 % 1; return new V3(-2.88 + t * 5.76, 3.335 - .30 * k * (1 - k), .235); };
    for (let i = 0; i < 72; i++) rod(s, at(i / 72).toArray(), at((i + .9999) / 72).toArray(), .005, { col: C.tealD, nolight: true }, 4); for (let i = 0; i < 24; i++) { const q = at((i + .5) / 24), c = cols[i % 5]; s.mesh(new T.SphereGeometry(.031, 12, 8), M(q.x, q.y - .038, q.z, 0, 0, 0, 1, 1.3, 1), { col: c, mat: 6, emit: 3.4, p: 1, nolight: true }); w.glow([q.x, q.y - .04, q.z + .02], .34, c, .30, 1); }
    for (let i = 0; i < 34; i++) { const a = i / 34 * Math.PI * 2, r = .155 + .018 * Math.sin(i * 2.7); s.mesh(new T.IcosahedronGeometry(.045 + .012 * Math.sin(i * 4.1), 1), M(2.41 + Math.cos(a) * r, 1.93 + Math.sin(a) * r, .075), { col: i % 3 ? '#2f7a55' : '#3f9166', mat: 9, rough: .8 }); if (i % 5 === 0) s.mesh(new T.SphereGeometry(.024, 10, 8), M(2.41 + Math.cos(a) * .16, 1.93 + Math.sin(a) * .16, .13), { col: i % 2 ? C.butter : C.rasp, rough: .15 }); }
    for (const q of [-1, 1]) s.mesh(new T.SphereGeometry(.055, 12, 8), M(2.41 + q * .055, 1.785, .125, 0, 0, q * .4, 1.2, .6, .5), { col: C.rasp, rough: .4 }); s.mesh(new T.SphereGeometry(.024, 10, 8), M(2.41, 1.785, .15), { col: C.rasp, rough: .3 });
  }
  else if (DRESS[opt.season]) DRESS[opt.season](w.part('season', 0), w);
  /* side and back walls */
  await breathe();
  const sh = w.part('shell', 1), wl = w.part('shellL', 1), wr = w.part('shellR', 1), side = s => s < 0 ? wl : wr, ZC = -.92, clap = { col: C.sky, mat: 11, rough: .8, den: 7 };
  await breathe();
  for (const s of [-1, 1]) { const a = s < 0 ? -2.85 : 2.7, o = { col: C.mint, bounce: C.mint, mat: 11, rough: .85, den: 14 }; side(s).box(a, 0, -6.15, a + .15, 2.95, ZC, o); sh.box(a, 0, ZC, a + .15, 2.95, -.16, o); }
  await breathe();
  sh.box(-2.7, 0, -6.15, 2.7, 2.95, -6, { col: C.mint, mat: 11, rough: .85, den: 14 });
  await breathe();
  for (const s of [-1, 1]) { side(s).box(s * 2.9, 0, -6.2, s * 2.852, 2.95, ZC, { ...clap, col: '#7fb3c6' }); sh.box(s * 2.9, 0, ZC, s * 2.852, 2.95, .0, { ...clap, col: '#7fb3c6' }); }
  await breathe();
  { const o = { col: C.cream, fixed: [80, 70, 62, 120], rough: .5 }; for (const s of [-1, 1]) { sh.face([s < 0 ? -2.91 : 2.69, 2.952, 0], [.22, 0, 0], [0, 0, ZC], o); side(s).face([s < 0 ? -2.91 : 2.69, 2.952, ZC], [.22, 0, 0], [0, 0, -6.21 - ZC], o); side(s).face(s < 0 ? [-2.91, 0, ZC + .001] : [2.69, 0, ZC + .001], [.22, 0, 0], [0, 2.95, 0], o); } sh.face([-2.69, 2.952, -5.99], [5.38, 0, 0], [0, 0, -.22], o); } // the cut edge you see when the roof is off
  // wainscot
  await breathe();
  for (const s of [-1, 1]) for (const [P, a, b] of [[side(s), -6, ZC], [sh, ZC, -.16]]) { P.box(s * 2.7, 0, a, s * 2.68, .92, b, { col: C.pink, mat: 3, p: .13, rough: .5, den: 14, occ: false }); P.box(s * 2.7, .92, a, s * 2.672, .97, b, { col: C.cream, rough: .4, den: 10, occ: false }); }
  await breathe();
  sh.box(-2.7, 0, -6, 2.7, .1, -5.97, { col: C.cream, den: 8, occ: false });
  /* roof: ceiling, lamps, the little flat upstairs. All of it lifts off at the end. */
  await breathe();
  const rf = w.part('roof', 0); rf.box(-2.85, 2.95, -6.15, 2.85, 3.1, -.16, { col: '#f3e4dc', bounce: '#f3e4dc', rough: .8, den: 9 }); for (let i = 0; i < 4; i++) rf.box(-2.7, 2.84, -1 - i * 1.4, 2.7, 2.95, -.9 - i * 1.4, { col: C.honey, mat: 1, den: 10 });
  await breathe();
  const lamps = [[-1.0, -1.35], [-.95, -2.5], [.95, -2.5]]; for (const [x, z] of lamps) { const y = 2.34; rod(rf, [x, 2.95, z], [x, y + .22, z], .008, { col: C.dark }); const pr = [[.02, .24], [.05, .24], [.07, .17], [.2, .06], [.25, 0], [.244, -.004], [.19, .05], [.06, .155], [.02, .17]]; rf.mesh(lathe(pr, 30), M(x, y, z), { col: C.rasp, rough: .18 }); rf.mesh(new T.SphereGeometry(.085, 16, 12), M(x, y + .02, z), { col: '#ffdfb0', mat: 6, emit: 8, nolight: true }); w.ball([x, y - .06, z], .11, '#ffdfba', 3.7); w.glow([x, y - .02, z], 1.3, '#ffb566', .2); }
  await breathe();
  { // upstairs
    const x0 = -2.1, x1 = 1.5, zf = -1.35, zb = -5.1, yb = 3.1, yt = 4.72, o = { col: C.sky, bounce: C.sky, mat: 11, rough: .75, den: 11 };
    rf.box(x0, yb, zb, x1, yt, zf, o); rf.box(x0 - .02, yb, zf, x1 + .02, yb + .18, zf + .04, { col: C.pink, den: 9 });
    const rl = 3.05, mx = (zf + zb) / 2, half = (zf - zb) / 2 + .32, rise = 1.25; for (const s of [1, -1]) { const len = Math.hypot(half, rise), a = Math.atan2(rise, half); const pg = new T.PlaneGeometry(x1 - x0 + .6, len, 16, 8), uu = pg.attributes.uv; for (let i = 0; i < uu.count; i++) uu.setXY(i, uu.getX(i) * 17, uu.getY(i) * 11); pg.translate(0, len / 2, 0); rf.mesh(pg, M((x0 + x1) / 2, yt - .08, mx + s * half, -(Math.PI / 2 - a), 0, 0).premultiply(s > 0 ? new T.Matrix4() : new T.Matrix4().makeTranslation(x0 + x1, 0, 2 * mx).multiply(new T.Matrix4().makeRotationY(Math.PI)).multiply(new T.Matrix4().makeTranslation(0, 0, 0))), { col: C.plum, mat: 4, rough: .4, lift: .04 }); }
    rf.box(x0 - .32, yt - .13, zf + .26, x1 + .32, yt - .03, zf + .36, { col: C.cream, den: 8 });
    for (const s of [0, 1]) { const xx = s ? x1 : x0, tri = new T.BufferGeometry(); const P = [xx, yt, zf, xx, yt, zb, xx, yt + rise * .86, mx]; tri.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); tri.setIndex(s ? [0, 1, 2] : [0, 2, 1]); tri.computeVertexNormals(); rf.mesh(tri, null, { col: C.sky, mat: 11 }); } w.occ(x0, yt, mx - 1, x1, yt + .7, mx + 1, C.plum); rf.box(x0 - .3, yt + rise - .1, mx - .06, x1 + .3, yt + rise + .0, mx + .06, { col: C.plum, den: 8 });
    // lit window with curtains, and a dark one
    const win = (cx, ww, lit) => { const y = 3.55, h = .8; rf.box(cx - ww / 2 - .07, y - .07, zf, cx + ww / 2 + .07, y + h + .07, zf + .05, { col: C.cream, den: 12 }); rf.box(cx - ww / 2, y, zf + .04, cx + ww / 2, y + h, zf + .055, { col: lit ? '#ffc070' : '#3a4a6b', mat: lit ? 6 : 0, emit: lit ? 1.25 : 0, p: 2, rough: .1, den: 5, occ: false }); if (lit) { for (const s of [-1, 1]) for (let k = 0; k < 4; k++) rf.box(cx + s * (ww / 2 - k * .045) - .024, y, zf + .055, cx + s * (ww / 2 - k * .045) + .024, y + h, zf + .06 + (k % 2) * .012, { col: '#e88d74', mat: 6, emit: .55, p: 2, den: 4, occ: false, flat: true }); w.rect([cx, y + h / 2, zf + .1], [ww, 0, 0], [0, h, 0], [0, 0, 1], '#ffab5c', 1.8); w.glow([cx, y + h / 2, zf + .12], 2.2, '#ff9a45', .13); } rf.box(cx - .018, y, zf + .055, cx + .018, y + h, zf + .08, { col: C.cream, den: 8, occ: false }); rf.box(cx - ww / 2, y + h * .55, zf + .055, cx + ww / 2, y + h * .55 + .03, zf + .08, { col: C.cream, den: 8, occ: false }); rf.box(cx - ww / 2 - .12, y - .12, zf, cx + ww / 2 + .12, y - .06, zf + .15, { col: C.cream, den: 12 }); };
    win(-1.15, .95, 1); win(.55, .8, 0);
    for (let i = 0; i < 4; i++) pot(rf, -1.48 + i * .22, 3.49, zf + .11, .06, .1, i % 2 ? C.rasp : C.butter, i % 2 ? 'bloom' : 'blades', R);
    // balcony rail, plants and somebody's washing
    for (let i = 0; i <= 26; i++) { const x = -2.7 + i * (5.4 / 26); rod(rf, [x, 3.44, -.06], [x, 3.88, -.06], .009, { col: C.tealD }, 5); } rf.box(-2.74, 3.88, -.085, 2.74, 3.92, -.035, { col: C.tealD, den: 10 }); await breathe(); pot(rf, 2.2, 3.1, -.75, .22, .36, C.butter, 'ball', R); await breathe(); pot(rf, -2.42, 3.1, -.6, .17, .3, C.rasp, 'blades', R); await breathe(); pot(rf, 1.72, 3.1, -.5, .13, .24, C.sky, 'bloom', R);
    rod(rf, [1.7, 4.45, -1.2], [2.62, 4.3, -.6], .006, { col: C.cream }, 5); rod(rf, [2.62, 3.1, -.6], [2.62, 4.34, -.6], .018, { col: C.tealD }); [[C.pink, .24, .34], [C.white, .2, .3], [C.butter, .22, .26]].forEach(([c, a, h], i) => { const t = .16 + i * .3, x = 1.7 + .92 * t, z = -1.2 + .6 * t, y = 4.45 - .15 * t; const pg = new T.PlaneGeometry(a, h, 6, 5), P = pg.attributes.position; for (let k = 0; k < P.count; k++) P.setZ(k, .02 * Math.sin(P.getX(k) * 34) * (1 - pg.attributes.uv.getY(k))); pg.computeVertexNormals(); rf.mesh(pg, M(x, y - h / 2, z, 0, -.57, 0), { col: c, rough: .95 }); rf.mesh(pg.clone(), M(x, y - h / 2, z, 0, -.57, 0), { col: c, rough: .95, flip: true }); });
    rf.box(-1.7, 5.0, -3.9, -1.36, 6.3, -3.55, { col: '#b98d95', mat: 2, p: .12, rough: .8, den: 9 }); rf.box(-1.75, 6.3, -3.95, -1.31, 6.38, -3.5, { col: C.cream, den: 9 }); rod(rf, [1.1, 5.7, -3.2], [1.1, 6.9, -3.2], .012, { col: '#8a8398' }, 5); for (let i = 0; i < 4; i++) rod(rf, [.8 + i * .03, 6.8 - i * .14, -3.2], [1.4 - i * .03, 6.8 - i * .14, -3.2], .008, { col: '#8a8398' }, 4);
  }
  /* door: slides behind the right-hand pier */
  await breathe();
  const d = w.part('door', 0), z = -.24; d.box(.84, .02, z - .025, .92, 2.28, z + .025, { col: C.rasp, rough: .3, den: 12 }); d.box(1.88, .02, z - .025, 1.96, 2.28, z + .025, { col: C.rasp, rough: .3, den: 12 }); d.box(.92, .02, z - .025, 1.88, .3, z + .025, { col: C.rasp, rough: .3, den: 12 }); d.box(.92, 2.18, z - .025, 1.88, 2.28, z + .025, { col: C.rasp, rough: .3, den: 12 }); d.box(.92, .98, z - .02, 1.88, 1.03, z + .02, { col: C.rasp, rough: .3, den: 12 });
  await breathe();
  rod(d, [.97, .8, z + .07], [.97, 1.35, z + .07], .017, { col: C.brass, mat: 10, rough: .2 }, 10); d.face([1.16, 1.42, z + .03], [.48, 0, 0], [0, .272, 0], { uv: uv.open, mat: 5, flat: true, den: 12 }); d.face([1.06, 1.08, z + .03], [.17, 0, 0], [0, .059, 0], { uv: uv.slide, mat: 5, flat: true, den: 12 });
  /* bell on its bracket, just inside */
  await breathe();
  const be = w.part('bell', 1); be.m = M(1.4, 2.14, -.42); be.mesh(lathe([[0, .085], [.012, .085], [.014, .02], [.03, 0], [.052, -.03], [.07, -.08], [.105, -.13], [.112, -.145], [.1, -.145], [.05, -.06], [0, -.02]], 24), null, { col: C.brass, mat: 10, rough: .15 }); be.mesh(new T.SphereGeometry(.026, 12, 8), M(0, -.15, 0), { col: C.rasp, rough: .2 }); { const cv = new T.CatmullRomCurve3([[1.4, 2.29, -.3], [1.4, 2.27, -.36], [1.4, 2.21, -.38], [1.4, 2.2, -.44], [1.4, 2.25, -.47], [1.4, 2.27, -.43], [1.4, 2.235, -.41]].map(q => new V3(...q))); f.mesh(new T.TubeGeometry(cv, 34, .007, 6), null, { col: C.brass, mat: 10, rough: .2 }); }

  /* counter, dressed */
  await breathe();
  const k = w.part('counter', 2), cz = -4.62, cy = .86; k.box(-1.47, .07, cz - .25, .5, cy - .05, cz + .22, { col: C.rasp, rough: .3, bounce: C.rasp }); k.box(-1.42, 0, cz - .2, .45, .07, cz + .16, { col: C.dark }); k.box(-1.52, cy - .05, cz - .3, .55, cy, cz + .28, { col: C.honey, mat: 1, rough: .3, den: 30 }); k.box(-1.41, .16, cz + .22, .44, .74, cz + .235, { col: C.pink, mat: 2, p: .1, rough: .15, den: 18, occ: false });
  await breathe();
  { const x = .27, z2 = cz; k.box(x - .2, cy, z2 - .15, x + .2, cy + .13, z2 + .17, { col: C.mint, rough: .3 }); k.box(x - .18, cy + .13, z2 - .13, x + .18, cy + .22, z2 + .02, { col: C.mint, rough: .3 }); k.box(x - .13, cy + .22, z2 - .08, x + .13, cy + .34, z2 - .02, { col: C.mint, rough: .3 }); k.face([x - .115, cy + .232, z2 - .017], [.23, 0, 0], [0, .1, 0], { uv: uv.till, mat: 8, emit: .7, flat: true, den: 5 }); for (let i = 0; i < 12; i++) k.box(x - .14 + (i % 4) * .075, cy + .13, z2 + .035 + (i / 4 | 0) * .042, x - .09 + (i % 4) * .075, cy + .145, z2 + .067 + (i / 4 | 0) * .042, { col: i === 3 ? C.rasp : C.cream, den: 8, occ: false }); k.face([x - .16, cy + .015, z2 + .173], [.15, 0, 0], [0, .15, 0], { uv: uv.note, mat: 5, flat: true, den: 14 }); }
  await breathe();
  const [fx, fy] = opt.delivery ? [1.19, -.3] : [0, 0]; // with a delivery the facts card stands on the parcels beside the counter
  k.box(-.46 + fx, cy + fy, cz + .03, -.08 + fx, cy + fy + .015, cz + .13, { col: C.brass, den: 10 }); k.face([-.46 + fx, cy + fy + .015, cz + .1], [.38, 0, 0], [0, .271, -.05], { uv: uv.facts, mat: 5, flat: true, den: 20 }); k.face([-.08 + fx, cy + fy + .015, cz + .095], [-.38, 0, 0], [0, .271, -.05], { col: C.kraft, den: 8, flat: true });
  await breathe();
  if (opt.delivery) { // new things arrive in a box, open at the top. Its flaps are delivery.js's
    const B = out.box = { x: -.26, y: cy, z: -4.64, w: .34, h: .24, d: .34 }, p = w.part('delivery', 2), x = B.w / 2, z = B.d / 2, t = .012; p.m = M(B.x, B.y, B.z); // it hops, so it is a thing of its own
    const wall = (x0, y0, z0, x1, y1, z1) => p.box(x0, y0, z0, x1, y1, z1, { col: C.kraft, rough: .8, den: 30, occ: false, self: w.occ(B.x + x0, B.y + y0, B.z + z0, B.x + x1, B.y + y1, B.z + z1, C.kraft) });
    wall(-x, 0, -z, x, t, z); wall(-x, t, z - t, x, B.h, z); wall(-x, t, -z, x, B.h, t - z); wall(-x, t, t - z, t - x, B.h, z - t); wall(x - t, t, t - z, x, B.h, z - t);
    p.face([-.075, .055, z + .003], [.15, 0, 0], [0, .1, 0], { uv: uv.parcel, mat: 5, flat: true, den: 24 });
  }
  await breathe();
  { const di = w.part('ding', 2); di.m = M(.0, cy, cz + .16); out.ding = [0, cy, cz + .16]; di.mesh(lathe([[0, 0], [.07, 0], [.07, .015], [.062, .02], [.058, .045], [.035, .068], [.008, .074], [.008, .085], [0, .087]], 22), null, { col: C.brass, mat: 10, rough: .12 }); }
  await breathe();
  out.book = [-.985, cy + .001, cz - .235]; // the pop-up book lies here: the middle of its fold
  await breathe();
  parcel(k, .93, 0, cz + .0, .52, .34, .4, uv.parcel); parcel(k, .92, .34, cz - .02, .36, .22, .3, uv.parcel);
  await breathe();
  if (opt.today) { // today's parcel, on a crate in front of the pile. Its lid, string and torn paper are paper.js's
    const X = .98, Z = -4.12, P = out.today = { x: X, y: .16, z: Z, w: .38, h: .245, d: .3 };
    k.box(X - .23, 0, Z - .19, X + .23, P.y, Z + .19, { col: C.honey, mat: 1, rough: .45, den: 26 });
    for (const y of [.045, .105]) k.box(X - .215, y, Z + .19, X + .215, y + .01, Z + .192, { col: '#6d4a35', occ: false, den: 8, flat: true }); // the gaps between its boards
    for (const x of [-.215, .185]) k.box(X + x, 0, Z + .19, X + x + .03, P.y, Z + .198, { col: C.honey, mat: 1, occ: false, den: 14 });
    const p = w.part('today', 2), x = P.w / 2, z = P.d / 2; p.m = M(X, P.y, Z); // it hops
    p.box(-x, 0, -z, x, P.h, z, { col: '#ad7a4c', rough: .8, den: 30, skip: 'T', occ: false, self: w.occ(X - x, P.y, Z - z, X + x, P.y + P.h, Z + z, '#ad7a4c') }); // browner than the pile behind it
  }
  /* clock, bunting, umbrellas, stool */
  await breathe();
  const b = w.part('bits', 2); b.mesh(cyl(.21, .21, .05, 36).rotateX(Math.PI / 2), M(-1.75, 2.52, -.19), { col: C.rasp, rough: .3 }); // over the window, inside
  await breathe();
  b.face([-1.75 + .19, 2.33, -.219], [-.38, 0, 0], [0, .38, 0], { uv: uv.clock, mat: 5, flat: true, den: 16 }); out.clock = [-1.75, 2.52, -.224];
  await breathe();
  { const x = 2.42, zz = -.55; b.mesh(lathe([[0, 0], [.12, 0], [.15, .5], [.138, .5], [.11, .03], [0, .03]], 22), M(x, 0, zz), { col: C.sky, rough: .25 }); w.occ(x - .09, 0, zz - .09, x + .09, .48, zz + .09, C.sky); [[C.rasp, .03, .06], [C.butter, -.05, -.04], [C.plum, .05, -.05]].forEach(([c, a, e]) => { rod(b, [x + a * .4, .05, zz + e * .4], [x + a * 1.8, .8, zz + e * 1.8], .028, { col: c }, 8); rod(b, [x + a * 1.8, .8, zz + e * 1.8], [x + a * 2.2, .98, zz + e * 2.2], .009, { col: C.honey }, 6); b.mesh(new T.TorusGeometry(.035, .009, 6, 12, Math.PI), M(x + a * 2.2 + .035, .98, zz + e * 2.2), { col: C.honey }); }); }
  await breathe();
  const flags = [C.rasp, C.butter, C.tealL, C.pink, C.cream]; { const A = new V3(-2.6, 2.82, -2.55), B = new V3(2.6, 2.82, -2.55); const at = t => new V3().lerpVectors(A, B, t).add(new V3(0, -.24 * 4 * t * (1 - t), 0)); for (let i = 0; i < 19; i++) { const p0 = at(i / 19 + .006), p1 = at((i + 1) / 19 - .006), m = p0.clone().lerp(p1, .5); m.y -= .2; const tri = new T.BufferGeometry(); tri.setAttribute('position', new T.BufferAttribute(new Float32Array([...m, ...p1, ...p0]), 3)); tri.computeVertexNormals(); rf.mesh(tri, null, { col: flags[i % 5], rough: .9 }); rf.mesh(tri.clone(), null, { col: flags[i % 5], rough: .9, flip: true }); rod(rf, at(i / 19).toArray(), at((i + 1) / 19).toArray(), .004, { col: C.cream, nolight: true }, 4); } }
  await breathe();
  b.box(-.7, 0, -3.0, .9, .012, -1.7, { col: C.teal, rough: .95, occ: false, den: 26 }); b.box(-.62, .012, -2.92, .82, .014, -1.78, { col: C.butter, rough: .95, occ: false, den: 26, flat: true }); b.box(-.59, .014, -2.89, .79, .016, -1.81, { col: C.teal, rough: .95, occ: false, den: 26, flat: true });
  return out;
}
function bike(p, x, z) { // leaning by the lane
  const m = M(x, 0, z, -.1, .18, 0), P = (a, y) => new V3(a, y, 0).applyMatrix4(m).toArray(), r = .3, a = -.5, b = .5, fr = { col: C.rasp, rough: .2 };
  for (const c of [a, b]) { p.mesh(new T.TorusGeometry(r, .02, 8, 44), m.clone().multiply(M(c, r + .02, 0)), { col: '#2a2d38', rough: .6 }); p.mesh(new T.TorusGeometry(r - .025, .008, 6, 44), m.clone().multiply(M(c, r + .02, 0)), { col: '#d9d6df', mat: 10 }); for (let i = 0; i < 9; i++) { const t = i * Math.PI / 9; rod(p, P(c + Math.cos(t) * (r - .02), r + .02 + Math.sin(t) * (r - .02)), P(c - Math.cos(t) * (r - .02), r + .02 - Math.sin(t) * (r - .02)), .003, { col: '#cfcbd6', nolight: true }, 4); } }
  const h = r + .02, S = [[a, h, -.1, h], [-.1, h, -.2, .72], [a, h, -.18, .62], [-.17, .6, .36, .7], [-.1, h, .37, .62], [b, h, .34, .8], [-.2, .72, -.21, .8]]; for (const s of S) rod(p, P(s[0], s[1]), P(s[2], s[3]), .015, fr); p.mesh(new T.CapsuleGeometry(.04, .14, 4, 10), m.clone().multiply(M(-.2, .82, 0, 0, 0, Math.PI / 2, 1, 1, 1.4)), { col: '#7b4a36', rough: .5 }); rod(p, P(.34, .8), P(.33, .88), .012, { col: C.brass, mat: 10 }); { const q = m.clone().multiply(M(.31, .89, 0)); rod(p, new V3(0, 0, -.2).applyMatrix4(q).toArray(), new V3(0, 0, .2).applyMatrix4(q).toArray(), .012, { col: C.brass, mat: 10 }); }
  const bk = m.clone().multiply(M(.52, .74, 0)); p.mesh(new T.CylinderGeometry(.15, .115, .2, 16, 1, true), bk, { col: C.honey, mat: 1 }); p.mesh(new T.CylinderGeometry(.15, .115, .2, 16, 1, true), bk, { col: C.honey, mat: 1, flip: true }); for (let i = 0; i < 6; i++) p.mesh(new T.IcosahedronGeometry(.062, 2), m.clone().multiply(M(.52 + Math.cos(i * 2.4) * .075, .87, Math.sin(i * 2.4) * .075)), { col: i % 2 ? C.pink : C.butter, mat: 9, rough: .9 }); p.w.occ(x - .4, .3, z - .05, x + .4, .6, z + .02, C.rasp);
}
export { M, lathe, rod, cyl, pot, lin };
