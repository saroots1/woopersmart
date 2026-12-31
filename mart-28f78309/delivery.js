// The delivery box on the counter: its four flaps, the little hop, where a tap lands, where the camera stands and what comes out next.
// world.js builds the box itself and says where it is: { x, y, z } is the middle of its floor, then w, h and d.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, TAU = Math.PI / 180;
export const OUT = .33, DONE = .6; // seconds after opening: when the first thing comes out, and when the flaps are still

/* each flap: its hinge on the rim, the slab it is when shut, what it turns about and which way, and how far past upright it ends */
export function flaps({ w, h, d }) {
  const x = w / 2, z = d / 2, t = .004, side = .1;
  return [
    { name: 'front', at: [0, h + .001, z], size: [-x, 0, -z, x, t, 0], axis: 'x', sign: 1, lean: 30, over: 4, wait: 0 },
    { name: 'back', at: [0, h + .001, -z], size: [-x, 0, 0, x, t, z], axis: 'x', sign: -1, lean: 28, over: 4, wait: .03 },
    { name: 'left', at: [-x, h - .005, 0], size: [0, 0, -z + .004, side, t, z - .004], axis: 'z', sign: 1, lean: 27, over: 0, wait: .1 }, // short and never further, the open book is next door
    { name: 'right', at: [x, h - .005, 0], size: [-side, 0, -z + .004, 0, t, z - .004], axis: 'z', sign: -1, lean: 27, over: 0, wait: .1 },
  ];
}
export const angle = (f, t) => { const u = clamp((t - f.wait) / .42, 0, 1); return f.sign * TAU * ((90 + f.lean) * (1 - (1 - u) ** 3) + f.over * Math.sin(Math.PI * u)); };
export const hop = u => u < .34 ? .03 * Math.sin(Math.PI * u / .34) : 0;
export const turn = (i, d, n) => ((i + d) % n + n) % n;

/* how far along the ray the box is, or 0 if it misses. Open, the flaps count too */
export function hit(b, ray, open) {
  const x = b.w / 2 + (open ? .05 : 0), z = b.d / 2 + (open ? .08 : 0); let near = 0, far = 99;
  for (const [k, lo, hi] of [['x', b.x - x, b.x + x], ['y', b.y, b.y + b.h + (open ? .16 : .03)], ['z', b.z - z, b.z + z]]) { let p = (lo - ray.origin[k]) / ray.direction[k], q = (hi - ray.origin[k]) / ray.direction[k]; if (p > q) [p, q] = [q, p]; near = Math.max(near, p); far = Math.min(far, q); }
  return near < far ? near : 0;
}
/* the stop at the box: camera, what it looks at, and the width and height that must fit */
export const shot = ({ x, y, z }, tall) => tall ? { p: [x + .22, y + .92, z + 1.55], t: [x, y + .17, z], need: [.66, 1], ap: .4 } : { p: [x + .45, y + .8, z + 1.65], t: [x + .02, y + .17, z], need: [1.45, .92], ap: .4 };
/* where a thing starts inside the box, and how small it has to be to fit there. q is its width, height and depth */
export function from(b, q) { const s = Math.min(1, (b.w - .07) / Math.max(q.w, q.d), (b.h - .05) / q.h); return { s, p: [b.x, b.y + .017 + q.h * s / 2, b.z] }; }
/* how much a thing belongs to the box (o.box, 0 to 1): it moves towards want from a standstill, so that nothing lurches when it is put back half way */
export function fade(o, want, dt) { o.bv += ((want - o.box) * 100 - o.bv * 20) * dt; o.box = clamp(o.box + o.bv * dt, 0, 1); if (Math.abs(want - o.box) < .001 && Math.abs(o.bv) < .01) { o.box = want; o.bv = 0; } }

export class Delivery {
  constructor({ at, node, solid }) {
    this.at = at; this.node = node; node.position.set(at.x, at.y, at.z); this.opened = false; this.t = 0; this.next = 1.5; this.up = 9;
    this.flaps = flaps(at).map(f => {
      const m = solid(p => { const [a, b, c, d, e, g] = f.size; p.box(a, b, c, d, e, g, { col: '#c79a68', occ: false, rough: .8 }); if (f.axis === 'x') p.box(-.025, e, c, .025, e + .001, g, { col: '#e9cf9e', occ: false, rough: .3, flat: true }); }); // the tape
      const L = m.geometry.attributes.aLight.array; for (let i = 0; i < L.length; i++) L[i] = [104, 96, 84, 34][i % 4]; m.position.set(...f.at); node.add(m); return { f, m };
    });
    this.pose();
  }
  pose() { for (const { f, m } of this.flaps) m.rotation[f.axis] = angle(f, this.t); this.node.position.y = this.at.y + hop(this.up); }
  open() { this.opened = true; }
  step(dt, near) { // shut, and somebody near: one small hop every five or six seconds
    this.up += dt; if (this.opened) this.t = Math.min(DONE, this.t + dt); else if (near && (this.next -= dt) <= 0) { this.up = 0; this.next = 5 + Math.random(); }
    this.pose();
  }
}
