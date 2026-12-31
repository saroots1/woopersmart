/* The folding engine. Browsers disagree about sorting and clipping planes that share a 3D space, so none of that is left to them:
   every sheet of paper is a flat element with one finished matrix (perspective included), sheets that face away are hidden here,
   and what covers what is an explicit z-index worked out from depth. Groups are plain wrappers that only pass their matrix down. */
'use strict';
const GROUPS = /(^| )(act|grp|ring|p3|wsheet|prod|bounce|spin|page)( |$)/, SHEETS = /(^| )(layer|bf|face|pshadow|pf|pshade|castsh|room|door|tag|skirt)( |$)/;
const ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], RAD = Math.PI / 180;
function mul(a, b) { const o = new Array(16); for (let c = 0; c < 16; c += 4) { const x = b[c], y = b[c + 1], z = b[c + 2], w = b[c + 3]; for (let r = 0; r < 4; r++) o[c + r] = a[r] * x + a[r + 4] * y + a[r + 8] * z + a[r + 12] * w; } return o; }
/* in-place steps: m = m * step */
function shift(m, x, y, z) { for (let r = 0; r < 4; r++) m[12 + r] += m[r] * x + m[4 + r] * y + m[8 + r] * z; }
function turn(m, i, j, a) { const c = Math.cos(a), s = Math.sin(a); for (let r = 0; r < 4; r++) { const p = m[i + r], q = m[j + r]; m[i + r] = p * c + q * s; m[j + r] = q * c - p * s; } }
function size3(m, x, y, z) { for (let r = 0; r < 4; r++) { m[r] *= x; m[4 + r] *= y; m[8 + r] *= z; } }
const STEP = /([a-zA-Z0-9]+)\(([^)]*)\)/g;
function steps(m, str) {
  STEP.lastIndex = 0; let q; while ((q = STEP.exec(str))) { const v = q[2].split(','), a = parseFloat(v[0]), b = parseFloat(v[1]), c = parseFloat(v[2]); switch (q[1]) {
    case 'translate3d': shift(m, a, b, c); break; case 'translate': shift(m, a, b || 0, 0); break; case 'translateX': shift(m, a, 0, 0); break; case 'translateY': shift(m, 0, a, 0); break; case 'translateZ': shift(m, 0, 0, a); break;
    case 'rotateX': turn(m, 4, 8, a * RAD); break; case 'rotateY': turn(m, 8, 0, a * RAD); break; case 'rotate': case 'rotateZ': turn(m, 0, 4, a * RAD); break;
    case 'scale': size3(m, a, v[1] == null ? a : b, 1); break; case 'scale3d': size3(m, a, b, c); break; } } }
/* say how something is folded; the matrix is worked out when the page is next drawn */
function tf(e, str) { if (e._tf === str) return; e._tf = str; if (e._n) e._n.dirty = true; }
function local(n) { const m = ONE.slice(); shift(m, n.l + n.ox, n.t + n.oy, 0); steps(m, n.el._tf || ''); shift(m, -n.ox, -n.oy, 0); return m; }
const part = (s, size, d) => s == null ? size * d : s.endsWith('%') ? size * parseFloat(s) / 100 : /^(left|top)$/.test(s) ? 0 : /^(right|bottom)$/.test(s) ? size : s === 'center' ? size / 2 : parseFloat(s) || 0;
const level = key => Math.round((key / G.H + 3) * 20000);
/* take over an element and everything folded inside it. Safe to call again after adding pieces. */
function rig(e, key = 0, at = { i: 0 }) {
  let n = e._n; const cls = e.className || '', group = GROUPS.test(cls);
  if (!n) { const s = e.style, w = parseFloat(s.width) || 0, h = parseFloat(s.height) || 0, o = (s.transformOrigin || '').split(' '); n = e._n = { el: e, leaf: !group, l: parseFloat(s.left) || 0, t: parseFloat(s.top) || 0, w, h, ox: part(o[0] || null, w, .5), oy: part(o[1] || null, h, .5), dirty: true, back: e._oneSided ?? (/(^| )(face|pf|pshade)( |$)/.test(cls) && !/cutout/.test(cls)), kids: null, M: null, D: null, dom: /(^| )(tag|skirt|castl)( |$)/.test(cls), pop: e._pop };
    e._tf ??= s.transform || ''; s.left = s.top = '0'; s.transform = group ? 'none' : ''; s.transformOrigin = group ? '' : '0 0'; if (group) s.width = s.height = ''; }
  if (e._key != null) { key = e._key; at = { i: 0 }; } n.key = key;
  if (group) { n.kids = []; for (const c of e.children) if (GROUPS.test(c.className) || SHEETS.test(c.className)) n.kids.push(rig(c, key, at)); }
  else { n.i = at.i++; stack(n); } return n;
}
function stack(n) { const z = level(n.key) + n.i; if (n.z !== z) { n.z = z; n.el.style.zIndex = z; } }
function setKey(e, key) { if (e._key === key) return; e._key = key; const go = n => { n.key = key; if (n.leaf) stack(n); else n.kids.forEach(go); }; if (e._n) go(e._n); }
const facingAway = n => { const m = n.M, w = n.w || 1, h = n.h || 1, a = m[15], b = m[3] * w + a, c = m[7] * h + a, x = m[12] / a, y = m[13] / a; return a <= 0 || b <= 0 || c <= 0 || ((m[0] * w + m[12]) / b - x) * ((m[5] * h + m[13]) / c - y) - ((m[1] * w + m[13]) / b - y) * ((m[4] * h + m[12]) / c - x) <= 0; };
const f7 = v => Math.abs(v) < 1e-9 ? 0 : +v.toPrecision(7);
let OUT = null, BASE = 0, RAW = false; // when drawing to one canvas, sheets are collected here instead of being styled
function draw(n, P, force) {
  const s = n.el.style; if (s.display === 'none' || (s.visibility === 'hidden' && !n.away)) { n.late = true; return; }
  const go = force || n.dirty || n.late; if (n.dirty || !n.L) n.L = local(n); n.dirty = n.late = false; if (go) n.M = mul(P, n.L);
  if (!n.leaf) { for (const k of n.kids) draw(k, n.M, go); return; } const m = n.M;
  if (OUT) { if (RAW || !n.back || !facingAway(n)) OUT.push({ n, M: n.pop ? n.pop(m) : m, z: BASE + n.z }); if (!n.dom) return; } if (!go) return;
  if (n.back) { const away = facingAway(n); if (away !== !!n.away) { n.away = away; s.visibility = away ? 'hidden' : ''; } if (away) return; }
  const k = 1 / (m[15] || 1e-6), t = `matrix3d(${f7(m[0] * k)},${f7(m[1] * k)},0,${f7(m[3] * k)},${f7(m[4] * k)},${f7(m[5] * k)},0,${f7(m[7] * k)},0,0,1,0,${f7(m[12] * k)},${f7(m[13] * k)},0,1)`; if (t !== n.D) { n.D = t; s.transform = t; }
}
/* the camera: perspective about the eye line, and a slight turn of the whole theatre with the pointer */
let CAM = ONE, camKey = ''; function aim(rx, ry) { const key = rx.toFixed(3) + ry.toFixed(3) + G.W + 'x' + G.H; if (key === camKey) return false; camKey = key; const m = ONE.slice(), oy = G.eye + G.e * .5, oz = -G.H * .3; shift(m, G.W / 2, G.eye, 0); const p = ONE.slice(); p[11] = -1 / G.P; const c = mul(m, p); shift(c, -G.W / 2, -G.eye, 0); shift(c, G.W / 2, oy, oz); turn(c, 4, 8, rx * RAD); turn(c, 8, 0, ry * RAD); shift(c, -G.W / 2, -oy, -oz); CAM = c; return true; }
