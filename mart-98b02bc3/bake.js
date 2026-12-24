// Light baker. Runs in a few web workers: traces soft light from the lamps and the dusk sky onto every
// flat face (as lightmap patches) and onto the vertices of curved things. The stock changes, so the light
// has to be worked out in the visitor's browser rather than shipped.
let nb = 0, B, ALB, LT, nl = 0, SKY;
let nodeMin, nodeMax, nodeA, nodeN, order;
let seed = 1;
const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };

function buildBvh() {
  order = new Int32Array(nb).map((_, i) => i);
  nodeMin = new Float32Array(nb * 2 * 3 + 6); nodeMax = new Float32Array(nb * 2 * 3 + 6);
  nodeA = new Int32Array(nb * 2 + 2); nodeN = new Int32Array(nb * 2 + 2);
  let used = 1;
  const go = (n, s, e) => {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = s; i < e; i++) for (let a = 0; a < 3; a++) {
      const o = order[i] * 6; lo[a] = Math.min(lo[a], B[o + a]); hi[a] = Math.max(hi[a], B[o + 3 + a]);
    }
    for (let a = 0; a < 3; a++) { nodeMin[n * 3 + a] = lo[a]; nodeMax[n * 3 + a] = hi[a]; }
    if (e - s <= 3) { nodeA[n] = s; nodeN[n] = e - s; return; }
    let ax = 0; for (let a = 1; a < 3; a++) if (hi[a] - lo[a] > hi[ax] - lo[ax]) ax = a;
    const part = Array.from(order.subarray(s, e)).sort((p, q) => (B[p * 6 + ax] + B[p * 6 + 3 + ax]) - (B[q * 6 + ax] + B[q * 6 + 3 + ax]));
    order.set(part, s);
    const m = (s + e) >> 1, l = used; used += 2;
    nodeA[n] = l; nodeN[n] = 0; go(l, s, m); go(l + 1, m, e);
  };
  go(0, 0, nb);
}

const stack = new Int32Array(64);
let hT = 0, hI = -1, hA = 0;
let skip = -1; // a product that has been taken off the shelf
function trace(ox, oy, oz, dx, dy, dz, tmax, self, any) {
  const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
  hT = tmax; hI = -1;
  let sp = 0; stack[sp++] = 0;
  while (sp) {
    const n = stack[--sp], k = n * 3;
    let a = (nodeMin[k] - ox) * ix, b = (nodeMax[k] - ox) * ix, lo = a < b ? a : b, hi = a < b ? b : a;
    a = (nodeMin[k + 1] - oy) * iy; b = (nodeMax[k + 1] - oy) * iy; if (a > b) { const c = a; a = b; b = c; } if (a > lo) lo = a; if (b < hi) hi = b;
    a = (nodeMin[k + 2] - oz) * iz; b = (nodeMax[k + 2] - oz) * iz; if (a > b) { const c = a; a = b; b = c; } if (a > lo) lo = a; if (b < hi) hi = b;
    if (hi < 0 || lo > hi || lo > hT) continue;
    const cnt = nodeN[n];
    if (!cnt) { stack[sp++] = nodeA[n]; stack[sp++] = nodeA[n] + 1; continue; }
    for (let q = nodeA[n], e = q + cnt; q < e; q++) {
      const id = order[q]; if (id === self || id === skip) continue;
      const o = id * 6; let ax = 0;
      a = (B[o] - ox) * ix; b = (B[o + 3] - ox) * ix; lo = a < b ? a : b; hi = a < b ? b : a;
      a = (B[o + 1] - oy) * iy; b = (B[o + 4] - oy) * iy; if (a > b) { const c = a; a = b; b = c; } if (a > lo) { lo = a; ax = 1; } if (b < hi) hi = b;
      a = (B[o + 2] - oz) * iz; b = (B[o + 5] - oz) * iz; if (a > b) { const c = a; a = b; b = c; } if (a > lo) { lo = a; ax = 2; } if (b < hi) hi = b;
      if (lo > hi || hi < 0 || lo < 0 || lo >= hT) continue; // rays that start inside a box ignore it
      hT = lo; hI = id; hA = ax; if (any) return true;
    }
  }
  return hI >= 0;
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
      if (trace(x, y, z, dx, dy, dz, q - .03, self, true)) continue;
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
  if (trace(x, y, z, dx, dy, dz, q - .03, -1, true)) return;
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
      if (!trace(ox, oy, oz, dx, dy, dz, 60, id, false)) { acc4[3] += skyL(dx, dy, dz) * (tr * .3 + tg * .5 + tb * .2); break; }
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
