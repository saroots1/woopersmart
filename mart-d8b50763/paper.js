// Today's parcel on its crate by the counter: string, bow and tag while the game is on, torn paper and tissue once it is over.
// world.js builds the crate and the paper box, open at the top: { x, y, z } is the middle of the box's floor, then w, h and d.
import * as T from '../vendor/three.module.min.js';
import { hop } from './delivery.js';
const V3 = T.Vector3, KRAFT = '#ad7a4c', INSIDE = '#f0d9ae', STRING = '#cf2a55';
export { KRAFT, INSIDE, STRING }; // peel.js wraps the thing itself in the same

export const shot = ({ x, y, z }, tall) => tall ? { p: [x + .2, y + .95, z + 1.55], t: [x, y + .14, z], need: [.66, 1], ap: .4 } : { p: [x + .35, y + .85, z + 1.65], t: [x, y + .07, z], need: [1.45, .94], ap: .4 }; // the button must not lie over it
/* what a tap may land on: the parcel and the crate under it */
export const solidly = b => ({ ...b, y: 0, h: b.y + b.h });

const geo = pts => { const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pts.flat(), 3)); g.computeVertexNormals(); return g; };
const tri = (p, a, b, c, col) => p.mesh(geo([a, b, c]), null, { col, rough: .85 }), both = (p, a, b, c, col) => { tri(p, a, b, c, col); tri(p, a, c, b, col); };
const rod = (p, a, b, r, col) => { const A = new V3(...a), d = new V3(...b).sub(A), L = d.length(); p.mesh(new T.CylinderGeometry(r, r, L, 6), new T.Matrix4().compose(A.addScaledVector(d, .5), new T.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()), new V3(1, 1, 1)), { col, rough: .5 }); };

/* the lid, the string both ways round, a bow of two loops and two tails, and the tag */
function wrapping(p, { w, h, d }, tag) {
  const x = w / 2, z = d / 2, s = .01, t = .004, band = (a, b, c, e, f, g) => p.box(a, b, c, e, f, g, { col: STRING, occ: false, rough: .5, flat: true });
  p.face([-x, h, z], [w, 0, 0], [0, 0, -d], { col: KRAFT, rough: .8 });
  band(-s, h, -z - t, s, h + t, z + t); band(-s, 0, z, s, h, z + t); band(-s, 0, -z - t, s, h, -z);
  band(-x - t, h, -s, x + t, h + t + .001, s); band(x, 0, -s, x + t, h, s); band(-x - t, 0, -s, -x, h, s);
  for (const k of [-1, 1]) {
    const loop = new T.TorusGeometry(.036, .0085, 8, 22); loop.scale(1.25, .56, 1);
    p.mesh(loop, new T.Matrix4().compose(new V3(k * .045, h + .016, .012), new T.Quaternion().setFromEuler(new T.Euler(-.55, k * .3, k * .3)), new V3(1, 1, 1)), { col: STRING, rough: .4 });
  }
  p.mesh(new T.SphereGeometry(.015, 10, 8), new T.Matrix4().makeTranslation(0, h + .012, .012), { col: '#a91f43', rough: .4 });
  for (const [a, b] of [[[-.07, h + .007, z + .006], [-.105, h - .085, z + .008]], [[-.028, h + .007, z + .006], [-.04, h - .12, z + .008]]]) { rod(p, [0, h + .011, .012], a, .006, STRING); rod(p, a, b, .006, STRING); }
  // the tag hangs on a thread over the front, a little askew
  const c = [.098, h - .09, z + .012], W = .1, H = .128, q = -.16, u = [W * Math.cos(q), W * Math.sin(q), 0], v = [-H * Math.sin(q), H * Math.cos(q), 0];
  rod(p, [0, h + .011, .012], [c[0], h + .006, z + .006], .0022, '#fff1dc'); rod(p, [c[0], h + .006, z + .006], [c[0] + v[0] * .36, c[1] + v[1] * .36, c[2]], .0022, '#fff1dc');
  p.face([0, 1, 2].map(i => c[i] - u[i] / 2 - v[i] / 2), u, v, { uv: tag, mat: 5, flat: true });
}

/* what is left of the lid round a ragged hole, its torn points curled back, and one strip pulled down over the front */
function torn(p, { w, h, d }) {
  const x = w / 2, z = d / 2, corner = Math.atan2(z, x), angles = [corner, Math.PI - corner, Math.PI + corner, 2 * Math.PI - corner, ...[.25, 1.25, 1.9, 2.9, 3.6, 4.4, 5.05, 5.9]].sort((a, b) => a - b);
  const reach = [1, .78, 1.12, .84, 1.05, .76, 1.1, .9, .8, 1.08, .82, 1], y = h;
  const hole = angles.map((a, i) => [Math.cos(a) * .14 * reach[i], y, Math.sin(a) * .108 * reach[i]]);
  const edge = angles.map(a => { const c = Math.cos(a), s = Math.sin(a), k = Math.min(x / Math.abs(c), z / Math.abs(s)); return [c * k, y, s * k]; });
  angles.forEach((a, i) => {
    const j = (i + 1) % angles.length, A = hole[i], B = hole[j];
    both(p, A, edge[i], edge[j], KRAFT); both(p, A, edge[j], B, KRAFT);
    const mx = (A[0] + B[0]) / 2, mz = (A[2] + B[2]) / 2, m = Math.hypot(mx, mz), ox = mx / m, oz = mz / m, up = .022 + (i * 7 % 5) * .004, out = .052 + (i * 3 % 4) * .012;
    const C = [A[0] * .75 + mx * .25 + ox * .012, y + up, A[2] * .75 + mz * .25 + oz * .012], D = [B[0] * .75 + mx * .25 + ox * .012, y + up, B[2] * .75 + mz * .25 + oz * .012], E = [mx + ox * out, y + up * .5, mz + oz * out];
    both(p, A, B, D, KRAFT); both(p, A, D, C, KRAFT); both(p, C, D, E, INSIDE);
  });
  const f = z + .006; both(p, [-.11, y + .012, z - .02], [.035, y + .012, z - .02], [.03, y, f], INSIDE); both(p, [-.11, y + .012, z - .02], [.03, y, f], [-.1, y, f], INSIDE);
  both(p, [-.1, y, f], [.03, y, f], [-.005, h - .085, f + .022], INSIDE); both(p, [-.1, y, f], [-.005, h - .085, f + .022], [-.07, h - .06, f + .016], INSIDE);
}
function tissue(p, { w, h, d }) {
  const x = w / 2 - .004, z = d / 2 - .004, y = h - .022;
  p.face([-x, y, z], [2 * x, 0, 0], [0, 0, -2 * z], { col: '#efe6e0', rough: .9 });
  [[-.13, -.04, -.01, .06, .04], [-.08, .07, .05, -.02, .028], [-.03, -.08, .11, .04, .042], [.02, .07, .13, -.05, .032], [-.11, -.07, .04, -.05, .034], [-.13, .05, -.01, .09, .024], [0, .02, .12, .07, .036]].forEach(([a, b, c, e, up], i) => both(p, [a, y, b], [c, y, e], [(a + c) / 2 + (i % 2 ? .022 : -.022), h + up, (b + e) / 2 - .012], ['#fffaf4', '#eadfe4', '#f6ece2'][i % 3]));
}

export class Paper {
  constructor({ at, node, solid, tag }) {
    this.at = at; this.node = node; node.position.set(at.x, at.y, at.z); this.next = 2 + 3 * Math.random(); this.up = 9;
    // lit like the flaps of the delivery box; the tissue catches more
    const make = (group, light, build) => { const m = solid(build), L = m.geometry.attributes.aLight.array; for (let i = 0; i < L.length; i++) L[i] = light[i % 4]; group.add(m); };
    this.wrapped = new T.Group(); this.torn = new T.Group(); node.add(this.wrapped, this.torn);
    make(this.wrapped, [110, 101, 88, 40], p => wrapping(p, at, tag));
    make(this.torn, [110, 101, 88, 40], p => torn(p, at)); make(this.torn, [122, 119, 114, 60], p => tissue(p, at));
    this.set(false);
  }
  set(done) { this.done = !!done; this.wrapped.visible = !done; this.torn.visible = this.done; }
  step(dt, near) { // still wrapped, and somebody near: one small hop now and then
    this.up += dt; if (!this.done && near && (this.next -= dt) <= 0) { this.up = 0; this.next = 4.5 + 3 * Math.random(); }
    this.node.position.y = this.at.y + (this.done ? 0 : hop(this.up));
  }
}
