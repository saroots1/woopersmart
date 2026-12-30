// The brown paper round what has come out of today's parcel: a closed shell that rides on the thing and hides it, then ragged pieces that
// fall out of the picture. app.js gives it its colours, its clock and the camera, and takes it away again.
import * as T from '../vendor/three.module.min.js';
import { KRAFT, INSIDE, STRING } from './paper.js';

// seconds since it began to rise out of the crate: the string goes, the paper tears, nothing is left
export const LOOSE = .95, TEARS = 1.15, BARE = 2.3;
const V3 = T.Vector3, N = 8, LIGHT = [110, 101, 88, 40]; // lit like the parcel on its crate
const hash = (x, y, z, k) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + k * 19.19 + 1.3) * 43758.5453; return s - Math.floor(s); };
const smooth = u => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
// where each piece is torn from, in a box from -1 to 1
const SEEDS = [[-.7, .65, .9], [.8, .2, 1], [-.35, -.75, .9], [-1, -.05, -.6], [.85, .7, -.5], [.4, -.8, -.6]];

/* the surface of a box of half sizes `half`, crumpled outwards only, shared out among the seeds: one list of corners each */
export function shreds(half) {
  const out = SEEDS.map(() => []), crumple = .007;
  // hashed from the grid point, so that two faces agree along their edge and there is no gap
  const corner = c => {
    const j = c.map((q, k) => Math.abs(q) < .999 ? q + (hash(...c, k) - .5) * 1.1 / N : q), bump = hash(...c, 3) * crumple;
    return { n: j, p: j.map((q, k) => q * half[k] + (Math.abs(c[k]) < .999 ? 0 : Math.sign(c[k]) * bump)) };
  };
  for (let a = 0; a < 3; a++) for (const side of [-1, 1]) {
    const at = (i, j) => { const c = [0, 0, 0]; c[a] = side; c[(a + 1) % 3] = i * 2 / N - 1; c[(a + 2) % 3] = j * 2 / N - 1; return corner(c); };
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      for (const t of [[0, 1, 2], [0, 2, 3]]) {
        const tri = (side > 0 ? t : [t[0], t[2], t[1]]).map(k => q[k]), m = [0, 1, 2].map(k => (tri[0].n[k] + tri[1].n[k] + tri[2].n[k]) / 3);
        const far = SEEDS.map((s, n) => Math.hypot(m[0] - s[0], m[1] - s[1], m[2] - s[2]) + hash(...m, n + 4) * .16);
        out[far.indexOf(Math.min(...far))].push(...tri.map(v => v.p));
      }
    }
  }
  return out;
}

/* the string both ways round, crossing on the front, and the bow on the crossing */
function twine(p, [x, y, z], s) {
  const t = .009, band = (a, b, c, d, e, f) => p.box(a, b, c, d, e, f, { occ: false, rough: .5, flat: true });
  band(-s, -y - t, z, s, y + t, z + t); band(-s, -y - t, -z - t, s, y + t, -z); band(-s, y, -z, s, y + t, z); band(-s, -y - t, -z, s, -y, z);
  band(-x - t, -s, z, x + t, s, z + t + .001); band(-x - t, -s, -z - t - .001, x + t, s, -z); band(x, -s, -z, x + t, s, z); band(-x - t, -s, -z, -x, s, z);
}
function bow(p, [x, y], s) {
  const r = Math.min(.075, Math.max(.035, Math.min(x, y) * .3)), m = (px, py, pz, rz, sx, sy) => new T.Matrix4().compose(new V3(px, py, pz), new T.Quaternion().setFromEuler(new T.Euler(0, 0, rz)), new V3(sx, sy, 1));
  for (const k of [-1, 1]) {
    p.mesh(new T.TorusGeometry(r, s * .8, 6, 18), m(k * r * 1.05, r * .3, 0, k * .42, 1.2, .62), { rough: .4, nolight: true });
    p.mesh(new T.CylinderGeometry(s * .75, s * .75, r * 2.1, 6), m(k * r * .5, -r * .92, -.002, k * .5, 1, 1), { rough: .4, nolight: true });
  }
  p.mesh(new T.SphereGeometry(s * 1.9, 10, 8), m(0, 0, .002, 0, 1, 1), { rough: .4, nolight: true });
}

export class Peel {
  /* w, h, d: the thing as it stands on its shelf, its middle at 0. `least`: a flat thing is still a parcel. `small` makes a mesh the
     way app.js does, `skin` a material of one colour */
  constructor({ w, h, d, least = .1, small, skin }) {
    const pad = .014 + .02 * Math.max(w, h), half = [w / 2 + pad, h / 2 + pad, Math.max(d + .04, least) / 2];
    this.half = half; this.t = 0; this.state = 'wrapped'; this.shake = 0; this.flying = []; this.waiting = [];
    this.shell = new T.Group(); this.skins = [KRAFT, INSIDE, STRING].map(skin); this.meshes = [];
    const [paper, inside, string] = this.skins;
    const make = (build, material) => { const m = small(build, material), L = m.geometry.attributes.aLight.array; for (let i = 0; i < L.length; i++) L[i] = LIGHT[i % 4]; this.meshes.push(m); return m; };
    const sheet = (pts, mid) => {
      const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pts.flatMap(q => [q[0] - mid.x, q[1] - mid.y, q[2] - mid.z]), 3)); g.computeVertexNormals();
      return p => p.mesh(g, null, { mat: 5, rough: .85, nolight: true }); // lit by hand below, the shop's baker never hears of it
    };
    shreds(half).forEach((pts, i) => {
      if (!pts.length) return;
      const mid = new T.Box3().setFromPoints(pts.map(q => new V3(...q))).getCenter(new V3());
      const m = make(sheet(pts, mid), paper), back = pts.map((_, k) => pts[k - k % 3 + [0, 2, 1][k % 3]]); // the same seen from inside, pale
      m.add(make(sheet(back, mid), inside)); m.position.copy(mid); this.shell.add(m);
      this.waiting.push({ m, at: TEARS + [0, .07, .16, .1, .2, .13][i], piece: i });
    });
    const s = Math.min(.012, .006 + .008 * Math.min(w, h));
    const bands = make(p => twine(p, half, s), string), knot = make(p => bow(p, half, s), string);
    knot.position.z = half[2] + .016; this.shell.add(bands, knot);
    this.waiting.push({ m: bands, at: LOOSE, string: 'bands' }, { m: knot, at: LOOSE, string: 'bow' });
  }
  // the thing may be seen: the pieces are out of its way
  get clear() { return this.state === 'bare' || this.t > TEARS + .35; }
  /* `hand` is where what has come away goes, `cam` whose picture it falls out of, `reach` that picture's height at the thing */
  step(dt, { hand, cam, reach }) {
    if (this.state === 'bare') return this.state;
    const t = this.t += dt;
    this.shake = t > LOOSE - .34 && t < TEARS ? Math.sin((t - LOOSE) * 48) * .055 * smooth((t - LOOSE + .34) / .2) : 0;
    if (t >= BARE) { this.off(); return this.state; }
    if (t >= TEARS) this.state = 'falling'; else if (t >= LOOSE) this.state = 'loose';
    this.waiting = this.waiting.filter(w => t < w.at || (this.fly(w, hand, cam, reach), false));
    for (const f of this.flying) {
      const u = t - f.at, life = f.life, k = u / life, rip = Math.min(1, u / .07);
      f.m.position.copy(f.from).addScaledVector(f.gap, rip).addScaledVector(f.v, u).addScaledVector(f.fall, u * u / 2);
      f.m.quaternion.setFromAxisAngle(f.axis, f.spin * u).multiply(f.turned);
      f.m.scale.copy(f.size).multiplyScalar((1 + f.swell * smooth(k)) * (1 - smooth((k - .6) / .4)));
    }
    return this.state;
  }
  fly(w, hand, cam, reach) {
    const m = w.m, right = new V3(1, 0, 0).applyQuaternion(cam.quaternion), up = new V3(0, 1, 0).applyQuaternion(cam.quaternion), back = new V3(0, 0, 1).applyQuaternion(cam.quaternion);
    this.shell.updateWorldMatrix(true, true);
    const middle = new V3().setFromMatrixPosition(this.shell.matrixWorld), out = new V3().setFromMatrixPosition(m.matrixWorld).sub(middle);
    hand.attach(m);
    const f = { m, at: w.at, life: BARE - w.at, from: m.position.clone(), turned: m.quaternion.clone(), size: m.scale.clone(), swell: 0, v: new V3(), gap: new V3(), fall: up.clone().multiplyScalar(-3.6 * reach), axis: right.clone(), spin: 0 };
    if (w.string === 'bands') { f.life = .3; f.swell = .6; f.v.addScaledVector(up, -.1 * reach).addScaledVector(right, -.25 * reach); f.axis.copy(back); f.spin = 2.5; }
    else if (w.string) { f.life = .42; f.v.addScaledVector(up, 1.1 * reach).addScaledVector(right, .5 * reach); f.axis.copy(back); f.spin = 9; }
    else {
      const x = out.dot(right), y = out.dot(up), z = out.dot(back), side = Math.abs(x) > .02 ? Math.sign(x) : w.piece % 2 ? 1 : -1, l = out.length() || 1;
      // sideways above all, so that nothing stays in front of the thing or comes at the camera
      f.v.addScaledVector(right, side * reach * (.34 + .3 * Math.abs(x) / l)).addScaledVector(up, reach * (.28 + .3 * y / l)).addScaledVector(back, reach * .12 * z / l);
      f.gap.copy(out).setLength(reach * .035);
      f.axis.set(hash(w.piece, 1, 0, 0) - .5, hash(w.piece, 2, 0, 0) - .5, -side * .5).normalize(); f.spin = 3 + 3 * hash(w.piece, 3, 0, 0);
    }
    this.flying.push(f);
  }
  /* all of it gone, wherever it had got to */
  off() {
    this.state = 'bare'; this.shake = 0; this.flying = []; this.waiting = [];
    for (const m of this.meshes) { m.removeFromParent(); m.geometry.dispose(); }
    for (const s of this.skins) s.dispose();
    this.shell.removeFromParent(); this.meshes = []; this.skins = [];
  }
}
