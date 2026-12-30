// Light baker. Runs in a few web workers: traces soft light from the lamps and the dusk sky onto every
// flat face (as lightmap patches) and onto the vertices of curved things. The stock changes, so the light
// has to be worked out in the visitor's browser rather than shipped.
let nb = 0, B, ALB, LT, nl = 0, SKY;
let seed = 1;
const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };

/* What does a ray hit? This is four fifths of all the work, so it is written for speed: a tree of the boxes split where rays are least likely to need both
   halves, nearer half first, and shadow rays try the box that blocked the last one before anything else. */
let N, K, C, leafB, leafId; // per node: bounds; first child or first leaf box; how many boxes (0 = not a leaf). Leaf boxes lie together, in tree order
function buildBvh() {
  const half = (lo, hi) => { const x = hi[0] - lo[0], y = hi[1] - lo[1], z = hi[2] - lo[2]; return x * y + y * z + z * x; };
  N = new Float32Array(nb * 12 + 6); K = new Int32Array(nb * 2 + 1); C = new Int32Array(nb * 2 + 1); leafB = new Float32Array(nb * 6); leafId = new Int32Array(nb); let used = 1, put = 0; const L = new Float64Array(nb + 1);
  const bounds = ids => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const i of ids) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], B[i * 6 + a]); hi[a] = Math.max(hi[a], B[i * 6 + 3 + a]); } return [lo, hi]; };
  const go = (n, ids) => {
    const [lo, hi] = bounds(ids), m = ids.length; for (let a = 0; a < 3; a++) { N[n * 6 + a] = lo[a]; N[n * 6 + 3 + a] = hi[a]; } let best = m * half(lo, hi), cut = 0, bySide = null;
    if (m > 1) for (let ax = 0; ax < 3; ax++) { const s = [...ids].sort((p, q) => (B[p * 6 + ax] + B[p * 6 + 3 + ax]) - (B[q * 6 + ax] + B[q * 6 + 3 + ax]) || p - q), grow = (l, h, i) => { for (let a = 0; a < 3; a++) { l[a] = Math.min(l[a], B[i * 6 + a]); h[a] = Math.max(h[a], B[i * 6 + 3 + a]); } return half(l, h); };
      let l = [1e9, 1e9, 1e9], h = [-1e9, -1e9, -1e9]; for (let i = 0; i < m; i++) L[i + 1] = grow(l, h, s[i]) * (i + 1); l = [1e9, 1e9, 1e9]; h = [-1e9, -1e9, -1e9]; for (let i = m - 1; i > 0; i--) { const cost = grow(l, h, s[i]) * (m - i) + L[i] + half(lo, hi) * .9; if (cost < best) { best = cost; cut = i; bySide = s; } } }
    if (!cut && m <= 4) { K[n] = put; C[n] = m; for (const i of ids) { leafId[put] = i; for (let a = 0; a < 6; a++) leafB[put * 6 + a] = B[i * 6 + a]; put++; } return; }
    if (!cut) { cut = m >> 1; bySide = ids; } const c = used; used += 2; K[n] = c; C[n] = 0; go(c, bySide.slice(0, cut)); go(c + 1, bySide.slice(cut));
  };
  go(0, Array.from({ length: nb }, (_, i) => i));
}

const stack = new Int32Array(128), stackT = new Float64Array(128);
let hT = 0, hI = -1, hA = 0, blocker = -1;
let skip = -1; // a product that has been taken off the shelf
function trace(ox, oy, oz, dx, dy, dz, tmax, self) { // the nearest box
  const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9), x0 = ix < 0 ? 3 : 0, y0 = iy < 0 ? 4 : 1, z0 = iz < 0 ? 5 : 2, x1 = 3 - x0, y1 = 5 - y0, z1 = 7 - z0;
  let best = tmax, id = -1, axis = 0, sp = 0, n = 0;
  for (;;) {
    const cnt = C[n];
    if (cnt) {
      for (let q = K[n], e = q + cnt; q < e; q++) {
        const o = q * 6; let ax = 0, lo = (leafB[o + x0] - ox) * ix, hi = (leafB[o + x1] - ox) * ix, a = (leafB[o + y0] - oy) * iy; if (a > lo) { lo = a; ax = 1; } a = (leafB[o + z0] - oz) * iz; if (a > lo) { lo = a; ax = 2; }
        if (lo < 0 || lo > best) continue; a = (leafB[o + y1] - oy) * iy; if (a < hi) hi = a; a = (leafB[o + z1] - oz) * iz; if (a < hi) hi = a; if (lo > hi) continue; // rays that start inside a box ignore it
        const b = leafId[q]; if (b === self || b === skip || lo === best && (id < 0 || b > id)) continue; best = lo; id = b; axis = ax;
      }
    } else {
      const l = K[n], o = l * 6; let p = (N[o + x0] - ox) * ix, ph = (N[o + x1] - ox) * ix, a = (N[o + y0] - oy) * iy; if (a > p) p = a; a = (N[o + z0] - oz) * iz; if (a > p) p = a; a = (N[o + y1] - oy) * iy; if (a < ph) ph = a; a = (N[o + z1] - oz) * iz; if (a < ph) ph = a;
      let r = (N[o + 6 + x0] - ox) * ix, rh = (N[o + 6 + x1] - ox) * ix; a = (N[o + 6 + y0] - oy) * iy; if (a > r) r = a; a = (N[o + 6 + z0] - oz) * iz; if (a > r) r = a; a = (N[o + 6 + y1] - oy) * iy; if (a < rh) rh = a; a = (N[o + 6 + z1] - oz) * iz; if (a < rh) rh = a;
      const lh = p <= ph && ph >= 0 && p <= best, rr = r <= rh && rh >= 0 && r <= best;
      if (lh && rr) { if (p <= r) { stack[sp] = l + 1; stackT[sp++] = r; n = l; } else { stack[sp] = l; stackT[sp++] = p; n = l + 1; } continue; }
      if (lh) { n = l; continue; } if (rr) { n = l + 1; continue; }
    }
    do { if (!sp) { hT = best; hI = id; hA = axis; return id >= 0; } n = stack[--sp]; } while (stackT[sp] > best);
  }
}
function blocked(ox, oy, oz, dx, dy, dz, tmax, self) { // anything at all in the way
  const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9), x0 = ix < 0 ? 3 : 0, y0 = iy < 0 ? 4 : 1, z0 = iz < 0 ? 5 : 2, x1 = 3 - x0, y1 = 5 - y0, z1 = 7 - z0; let sp = 0, n = 0;
  const hit = q => { const o = q * 6; let lo = (leafB[o + x0] - ox) * ix, hi = (leafB[o + x1] - ox) * ix, a = (leafB[o + y0] - oy) * iy; if (a > lo) lo = a; a = (leafB[o + z0] - oz) * iz; if (a > lo) lo = a; if (lo < 0 || lo >= tmax) return false; a = (leafB[o + y1] - oy) * iy; if (a < hi) hi = a; a = (leafB[o + z1] - oz) * iz; if (a < hi) hi = a; if (lo > hi) return false; const b = leafId[q]; return b !== self && b !== skip; };
  if (blocker >= 0 && hit(blocker)) return true;
  for (;;) {
    const cnt = C[n];
    if (cnt) { for (let q = K[n], e = q + cnt; q < e; q++) if (hit(q)) { blocker = q; return true; } }
    else {
      const l = K[n], o = l * 6; let p = (N[o + x0] - ox) * ix, ph = (N[o + x1] - ox) * ix, a = (N[o + y0] - oy) * iy; if (a > p) p = a; a = (N[o + z0] - oz) * iz; if (a > p) p = a; a = (N[o + y1] - oy) * iy; if (a < ph) ph = a; a = (N[o + z1] - oz) * iz; if (a < ph) ph = a;
      let r = (N[o + 6 + x0] - ox) * ix, rh = (N[o + 6 + x1] - ox) * ix; a = (N[o + 6 + y0] - oy) * iy; if (a > r) r = a; a = (N[o + 6 + z0] - oz) * iz; if (a > r) r = a; a = (N[o + 6 + y1] - oy) * iy; if (a < rh) rh = a; a = (N[o + 6 + z1] - oz) * iz; if (a < rh) rh = a;
      const lh = p <= ph && ph >= 0 && p < tmax, rr = r <= rh && rh >= 0 && r < tmax;
      if (lh && rr) { if (p <= r) { stack[sp++] = l + 1; n = l; } else { stack[sp++] = l; n = l + 1; } continue; } if (lh) { n = l; continue; } if (rr) { n = l + 1; continue; }
    }
    if (!sp) return false; n = stack[--sp];
  }
}
let near = new Int32Array(4096), nearN = 0; // boxes that touch the patch being lit
function gather(o, u, v) {
  const lo = [0, 1, 2].map(a => o[a] + Math.min(0, u[a]) + Math.min(0, v[a]) - .01), hi = [0, 1, 2].map(a => o[a] + Math.max(0, u[a]) + Math.max(0, v[a]) + .01); nearN = 0;
  for (let i = 0; i < nb; i++) { const k = i * 6; if (B[k] < hi[0] && B[k + 3] > lo[0] && B[k + 1] < hi[1] && B[k + 4] > lo[1] && B[k + 2] < hi[2] && B[k + 5] > lo[2]) near[nearN++] = i; }
}
function inside(x, y, z, self) {
  for (let k = 0; k < nearN; k++) { const i = near[k]; if (i === self || i === skip) continue; const o = i * 6;
    if (x > B[o] && x < B[o + 3] && y > B[o + 1] && y < B[o + 4] && z > B[o + 2] && z < B[o + 5]) return true; }
  return false;
}

// Lights are 17 floats: type(0 rect, 1 ball), centre3, du3, dv3, n3, rgb3, strength
const LS = 18; // last: half-size, for culling
let dr = 0, dg = 0, db = 0;
function direct(x, y, z, nx, ny, nz, S, self) {
  dr = dg = db = 0;
  for (let l = 0; l < nl; l++) {
    const o = l * LS, ball = LT[o] === 1;
    const cx = LT[o + 1] - x, cy = LT[o + 2] - y, cz = LT[o + 3] - z, d2 = cx * cx + cy * cy + cz * cz;
    const est = LT[o + 16] / (d2 + .05);
    if (est < .012) continue;
    if (cx * nx + cy * ny + cz * nz < -LT[o + 17]) continue; // wholly behind this surface
    if (!ball && -(cx * LT[o + 10] + cy * LT[o + 11] + cz * LT[o + 12]) < -.02) continue; // light faces away
    const s = est > .5 ? S : est > .1 ? Math.max(1, S >> 1) : 1;
    let acc = 0;
    for (let i = 0; i < s; i++) {
      let lx, ly, lz, w;
      if (ball) {
        const r = LT[o + 4]; let a, b, c, q;
        do { a = rnd() * 2 - 1; b = rnd() * 2 - 1; c = rnd() * 2 - 1; q = a * a + b * b + c * c; } while (q > 1);
        lx = cx + a * r; ly = cy + b * r; lz = cz + c * r;
      } else {
        const u = (i + rnd()) / s - .5, v = rnd() - .5;
        lx = cx + LT[o + 4] * u + LT[o + 7] * v; ly = cy + LT[o + 5] * u + LT[o + 8] * v; lz = cz + LT[o + 6] * u + LT[o + 9] * v;
      }
      const q2 = lx * lx + ly * ly + lz * lz, q = Math.sqrt(q2), dx = lx / q, dy = ly / q, dz = lz / q;
      const c = dx * nx + dy * ny + dz * nz; if (c <= 0) continue;
      w = c / (q2 + .012);
      if (!ball) { const cl = -(dx * LT[o + 10] + dy * LT[o + 11] + dz * LT[o + 12]); if (cl <= 0) continue; w *= cl; }
      if (blocked(x, y, z, dx, dy, dz, q - .03, self)) continue;
      acc += w;
    }
    if (acc) { acc *= LT[o + 16] / s / Math.PI; dr += acc * LT[o + 13]; dg += acc * LT[o + 14]; db += acc * LT[o + 15]; }
  }
}
function oneLight(x, y, z, nx, ny, nz) { // one importance-picked shadow ray, for bounced light
  dr = dg = db = 0; let tot = 0;
  for (let l = 0; l < nl; l++) { const o = l * LS, cx = LT[o + 1] - x, cy = LT[o + 2] - y, cz = LT[o + 3] - z;
    const c = cx * nx + cy * ny + cz * nz, d2 = cx * cx + cy * cy + cz * cz;
    let w = c > -.2 ? LT[o + 16] / (d2 + .1) : 0;
    if (LT[o] === 0 && w) { const b = -(cx * LT[o + 10] + cy * LT[o + 11] + cz * LT[o + 12]); if (b <= 0) w = 0; }
    pick[l] = w; tot += w; }
  if (!tot) return;
  let r = rnd() * tot, l = 0; while (l < nl - 1 && (r -= pick[l]) > 0) l++;
  const o = l * LS, u = rnd() - .5, v = rnd() - .5, rect = LT[o] === 0;
  const lx = LT[o + 1] - x + (rect ? LT[o + 4] * u + LT[o + 7] * v : 0), ly = LT[o + 2] - y + (rect ? LT[o + 5] * u + LT[o + 8] * v : 0), lz = LT[o + 3] - z + (rect ? LT[o + 6] * u + LT[o + 9] * v : 0);
  const q2 = lx * lx + ly * ly + lz * lz, q = Math.sqrt(q2), dx = lx / q, dy = ly / q, dz = lz / q, c = dx * nx + dy * ny + dz * nz;
  if (c <= 0) return;
  let w = c / (q2 + .05); if (rect) { const cl = -(dx * LT[o + 10] + dy * LT[o + 11] + dz * LT[o + 12]); if (cl <= 0) return; w *= cl; }
  if (blocked(x, y, z, dx, dy, dz, q - .03, -1)) return;
  w *= LT[o + 16] * tot / Math.max(pick[l], 1e-6) / Math.PI; w = Math.min(w, 6);
  dr = w * LT[o + 13]; dg = w * LT[o + 14]; db = w * LT[o + 15];
}
let pick;
const skyL = (dx, dy, dz) => dy < -.02 ? 0 : (.55 + .9 * Math.pow(1 - Math.min(1, Math.abs(dy)), 3)) * (.8 + .35 * dz);

const BN = 3;
const acc4 = new Float64Array(4);
function indirect(x, y, z, nx, ny, nz, S, self) {
  acc4.fill(0);
  let tx = Math.abs(nx) > .9 ? 0 : 1, ty = Math.abs(nx) > .9 ? 1 : 0, tz = 0;
  let bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx; let q = 1 / Math.hypot(bx, by, bz); bx *= q; by *= q; bz *= q;
  tx = by * nz - bz * ny; ty = bz * nx - bx * nz; tz = bx * ny - by * nx;
  const rot = rnd();
  for (let i = 0; i < S; i++) {
    let r1 = (i + rnd()) / S, ph = 6.2831853 * ((i * .61803399 + rot) % 1), sr = Math.sqrt(r1), c = Math.sqrt(1 - r1);
    let dx = (tx * Math.cos(ph) + bx * Math.sin(ph)) * sr + nx * c, dy = (ty * Math.cos(ph) + by * Math.sin(ph)) * sr + ny * c, dz = (tz * Math.cos(ph) + bz * Math.sin(ph)) * sr + nz * c;
    let ox = x, oy = y, oz = z, tr = 1, tg = 1, tb = 1, id = self;
    for (let b = 0; b < BN; b++) {
      if (!trace(ox, oy, oz, dx, dy, dz, 60, id)) { acc4[3] += skyL(dx, dy, dz) * (tr * .3 + tg * .5 + tb * .2); break; }
      const k = hI * 3, ax = hA; tr *= ALB[k]; tg *= ALB[k + 1]; tb *= ALB[k + 2];
      const mx = ax === 0 ? -Math.sign(dx) : 0, my = ax === 1 ? -Math.sign(dy) : 0, mz = ax === 2 ? -Math.sign(dz) : 0;
      ox += dx * hT + mx * .004; oy += dy * hT + my * .004; oz += dz * hT + mz * .004; id = -1;
      oneLight(ox, oy, oz, mx, my, mz);
      acc4[0] += tr * dr; acc4[1] += tg * dg; acc4[2] += tb * db;
      if (b === BN - 1) break;
      let a, e, g, l2; do { a = rnd() * 2 - 1; e = rnd() * 2 - 1; g = rnd() * 2 - 1; l2 = a * a + e * e + g * g; } while (l2 > 1 || l2 < .01);
      l2 = 1 / Math.sqrt(l2); dx = mx + a * l2; dy = my + e * l2; dz = mz + g * l2; l2 = 1 / (Math.hypot(dx, dy, dz) || 1); dx *= l2; dy *= l2; dz *= l2;
    }
  }
  for (let i = 0; i < 4; i++) acc4[i] /= S;
}

const enc = (v, m) => { v = Math.sqrt(Math.max(0, v) / m); return v >= 1 ? 255 : (v * 255 + rnd()) | 0; };

function blur(src, ok, w, h, ch) {
  const out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let W = 0; const o = (y * w + x) * ch, s = [0, 0, 0, 0];
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const a = x + i, b = y + j; if (a < 0 || b < 0 || a >= w || b >= h) continue;
      const k = b * w + a; if (!ok[k]) continue;
      const g = (i ? 1 : 2) * (j ? 1 : 2); W += g; for (let c = 0; c < ch; c++) s[c] += src[k * ch + c] * g;
    }
    for (let c = 0; c < ch; c++) out[o + c] = W ? s[c] / W : 0;
  }
  return out;
}
function fill(src, ok, w, h, ch) { // spread good texels into ones buried in walls
  for (let pass = 0; pass < 3; pass++) {
    const add = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x; if (ok[k]) continue;
      let W = 0; const s = [0, 0, 0, 0];
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const a = x + i, b = y + j; if (a < 0 || b < 0 || a >= w || b >= h) continue; const q = b * w + a; if (!ok[q]) continue; W++; for (let c = 0; c < ch; c++) s[c] += src[q * ch + c]; }
      if (W) { for (let c = 0; c < ch; c++) src[k * ch + c] = s[c] / W; add.push(k); } }
    if (!add.length) break; for (const k of add) ok[k] = 1;
  }
}

function patch(p, SD, SI) {
  const { o, u, v, n, nu, nv, self } = p, cnt = nu * nv; gather(o, u, v);
  const at = (i, j, w, h, f) => { // texel centres sit on the face edges, pulled in slightly
    const a = w > 1 ? Math.min(1 - .2 / w, Math.max(.2 / w, i / (w - 1))) : .5, b = h > 1 ? Math.min(1 - .2 / h, Math.max(.2 / h, j / (h - 1))) : .5;
    f(o[0] + u[0] * a + v[0] * b + n[0] * .004, o[1] + u[1] * a + v[1] * b + n[1] * .004, o[2] + u[2] * a + v[2] * b + n[2] * .004);
  };
  let D = new Float32Array(cnt * 3); const ok = new Uint8Array(cnt);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) at(i, j, nu, nv, (x, y, z) => {
    const k = j * nu + i; if (inside(x, y, z, self)) return; ok[k] = 1;
    direct(x, y, z, n[0], n[1], n[2], SD, self); D[k * 3] = dr; D[k * 3 + 1] = dg; D[k * 3 + 2] = db; });
  D = blur(D, ok, nu, nv, 3); fill(D, ok, nu, nv, 3);
  const cu = Math.max(2, Math.ceil(nu / 3)), cv = Math.max(2, Math.ceil(nv / 3)), ok2 = new Uint8Array(cu * cv); let I = new Float32Array(cu * cv * 4);
  for (let j = 0; j < cv; j++) for (let i = 0; i < cu; i++) at(i, j, cu, cv, (x, y, z) => {
    const k = j * cu + i; if (inside(x, y, z, self)) return; ok2[k] = 1; indirect(x, y, z, n[0], n[1], n[2], SI, self); for (let c = 0; c < 4; c++) I[k * 4 + c] = acc4[c]; });
  I = blur(I, ok2, cu, cv, 4); fill(I, ok2, cu, cv, 4); I = blur(I, ok2, cu, cv, 4);
  const out = new Uint8Array(cnt * 4);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const fx = nu > 1 ? i / (nu - 1) * (cu - 1) : 0, fy = nv > 1 ? j / (nv - 1) * (cv - 1) : 0, x0 = Math.min(cu - 2, fx | 0), y0 = Math.min(cv - 2, fy | 0), a = fx - x0, b = fy - y0, k = j * nu + i;
    for (let c = 0; c < 4; c++) {
      const g = (q, w) => I[((y0 + w) * cu + x0 + q) * 4 + c];
      const val = (g(0, 0) * (1 - a) + g(1, 0) * a) * (1 - b) + (g(0, 1) * (1 - a) + g(1, 1) * a) * b;
      out[k * 4 + c] = enc(c < 3 ? val + D[k * 3 + c] : val, c < 3 ? 4 : 2);
    }
  }
  return out;
}
function quick(p) { // first light: half the detail, stretched. The full pass fades in over it.
  const { nu, nv } = p, a = Math.max(2, Math.ceil(nu / 2)), b = Math.max(2, Math.ceil(nv / 2)); if (nu * nv < 30) return patch(p, 1, 4); const s = patch({ ...p, nu: a, nv: b }, 1, 5), out = new Uint8Array(nu * nv * 4);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const fx = i / (nu - 1) * (a - 1), fy = j / (nv - 1) * (b - 1), x = Math.min(a - 2, fx | 0), y = Math.min(b - 2, fy | 0), u = fx - x, v = fy - y, k = (j * nu + i) * 4, o = (y * a + x) * 4, q = a * 4; for (let c = 0; c < 4; c++) out[k + c] = (s[o + c] * (1 - u) + s[o + 4 + c] * u) * (1 - v) + (s[o + q + c] * (1 - u) + s[o + q + 4 + c] * u) * v; }
  return out;
}
function points(p, SD, SI) {
  const c = p.pos.length / 3, out = new Uint8Array(c * 4), seen = new Map(); SI = Math.max(3, Math.ceil(SI * .45)); SD = Math.max(1, SD >> 1);
  for (let i = 0; i < c; i++) {
    const key = Math.round(p.pos[i * 3] * 500) + '_' + Math.round(p.pos[i * 3 + 1] * 500) + '_' + Math.round(p.pos[i * 3 + 2] * 500) + '_' + Math.round(p.nor[i * 3] * 4) + Math.round(p.nor[i * 3 + 1] * 4) + Math.round(p.nor[i * 3 + 2] * 4), was = seen.get(key);
    if (was !== undefined) { out.set(out.subarray(was * 4, was * 4 + 4), i * 4); continue; } seen.set(key, i);
    const nx = p.nor[i * 3], ny = p.nor[i * 3 + 1], nz = p.nor[i * 3 + 2], e = p.lift || .012;
    const x = p.pos[i * 3] + nx * e, y = p.pos[i * 3 + 1] + ny * e, z = p.pos[i * 3 + 2] + nz * e;
    direct(x, y, z, nx, ny, nz, SD, -1); const a = dr, b = dg, d = db; indirect(x, y, z, nx, ny, nz, SI, -1);
    out[i * 4] = enc(acc4[0] + a, 4); out[i * 4 + 1] = enc(acc4[1] + b, 4); out[i * 4 + 2] = enc(acc4[2] + d, 4); out[i * 4 + 3] = enc(acc4[3], 2);
  }
  return out;
}

// The noise every material uses, as one tile that repeats: r is four octaves, g is one.
function noiseTile(S, P) {
  const out = new Uint8Array(S * S * 2), fr = v => v - Math.floor(v), hash = (x, y) => { x = fr(x * 123.34); y = fr(y * 456.21); const d = x * (x + 45.32) + y * (y + 45.32); return fr((x + d) * (y + d)); }, sum = new Float32Array(S * S);
  const octave = (n, amp, off, put) => { const g = new Float32Array(n * n); for (let i = 0; i < n * n; i++) g[i] = hash(i % n, i / n | 0); for (let y = 0; y < S; y++) { const v = y / S * n + off, j = Math.floor(v), q = v - j, b = q * q * (3 - 2 * q), r0 = j % n * n, r1 = (j + 1) % n * n; for (let x = 0; x < S; x++) { const u = x / S * n + off, i = Math.floor(u), p = u - i, a = p * p * (3 - 2 * p), i0 = i % n, i1 = (i + 1) % n; put(y * S + x, amp * ((g[r0 + i0] * (1 - a) + g[r0 + i1] * a) * (1 - b) + (g[r1 + i0] * (1 - a) + g[r1 + i1] * a) * b)); } } };
  for (let o = 0; o < 4; o++) octave(P << o, .5 / (1 << o), 0, (k, v) => { sum[k] += v; }); octave(P, 1, .5, (k, v) => { out[k * 2 + 1] = v * 255; }); for (let k = 0; k < sum.length; k++) out[k * 2] = sum[k] * 255; return out;
}
onmessage = ({ data }) => {
  if (data.noise) { const n = noiseTile(data.noise, 32); postMessage({ noise: n }, [n.buffer]); return; }
  if (data.relight !== undefined) { // a few faces again, without one product in the way
    skip = data.skip; const out = [], move = []; for (const job of data.jobs) { const d = patch(job, 5, 30); out.push([job.id, d]); move.push(d.buffer); }
    skip = -1; postMessage({ relight: data.relight, batch: out }, move); return;
  }
  B = data.boxes; ALB = data.albedo; LT = data.lights; nb = B.length / 6; nl = LT.length / LS; pick = new Float32Array(nl); seed = data.seed;
  buildBvh(); const T0 = performance.now();
  for (const [k, [SD, SI]] of data.passes.entries()) {
    const jobs = data.jobs;
    let batch = [], move = [], t = performance.now();
    const send = () => { if (batch.length) postMessage({ batch, k }, move); batch = []; move = []; t = performance.now(); };
    for (const job of jobs) {
      const d = job.pos ? points(job, SD, SI) : k ? patch(job, SD, SI) : quick(job);
      batch.push([job.id, d]); move.push(d.buffer);
      if (performance.now() - t > 220) send();
    }
    send(); postMessage({ pass: k + 1, ms: performance.now() - T0 });
  }
};
