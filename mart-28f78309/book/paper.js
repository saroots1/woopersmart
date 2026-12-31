/* Inks, paper and die-cutting: everything here draws, nothing here moves. */
'use strict';
const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const ease = { out: t => 1 - (1 - t) ** 3, inn: t => t * t * t, io: t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2, back: (t, s = 1.9) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2 };
const span = (t, a, b) => clamp((t - a) / (b - a));

function rng(seed) { // mulberry32 from any string
  let h = 1779033703; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 3432918353), h = h << 13 | h >>> 19;
  const f = () => { h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  f.r = (a, b) => a + (b - a) * f(); f.pick = a => a[Math.floor(f() * a.length)]; f(); f(); return f;
}

/* ---- colour: oklch, so every hue can be pushed to the brightest ink it can print as ---- */
const toLin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, toS = v => v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055;
function hex2lch(hex) {
  const n = parseInt(hex.slice(1), 16), r = toLin((n >> 16) / 255), g = toLin((n >> 8 & 255) / 255), b = toLin((n & 255) / 255);
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  const L = .2104542553 * l + .793617785 * m - .0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, B = .0259040371 * l + .7827717662 * m - .808675766 * s;
  return { l: L, c: Math.hypot(A, B), h: (Math.atan2(B, A) * 360 / TAU + 360) % 360 };
}
function lch(L, C, H) {
  for (let c = C; ; c -= .006) {
    const a = c * Math.cos(H * TAU / 360), b = c * Math.sin(H * TAU / 360);
    const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
    const v = [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s];
    if (c <= 0 || v.every(x => x > -.003 && x < 1.003)) return '#' + v.map(x => Math.round(clamp(toS(clamp(x))) * 255).toString(16).padStart(2, '0')).join('');
  }
}
// brightest printable ink per hue [hue, lightness, chroma]
const INK = [[0, .68, .23], [28, .645, .235], [48, .73, .19], [70, .81, .17], [95, .885, .185], [122, .85, .21], [148, .77, .2], [172, .79, .145], [200, .78, .13], [232, .71, .15], [258, .6, .2], [285, .58, .22], [310, .62, .24], [340, .69, .235], [360, .68, .23]];
const inkCache = new Map(); function ink(h, dl = 0, kc = 1) { const key = h.toFixed(1) + '|' + dl.toFixed(3) + '|' + kc; let v = inkCache.get(key); if (!v) inkCache.set(key, v = mixInk(h, dl, kc)); return v; }
function mixInk(h, dl, kc) {
  h = (h % 360 + 360) % 360; let i = 1; while (INK[i][0] < h) i++;
  const a = INK[i - 1], b = INK[i], t = (h - a[0]) / (b[0] - a[0]);
  return lch(clamp(lerp(a[1], b[1], t) + dl, .1, .985), lerp(a[2], b[2], t) * kc, h);
}
const hd = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
const lumOf = hex => { const n = parseInt(hex.slice(1), 16); return .2126 * toLin((n >> 16) / 255) + .7152 * toLin((n >> 8 & 255) / 255) + .0722 * toLin((n & 255) / 255); };

/* A set of inks from the product's own palette. `avoid` is the last backdrop hue, so neighbours never match. */
const inksCache = new Map(); function inksFor(p, avoid = -1) { const key = p.id + '|' + Math.round(avoid); let v = inksCache.get(key); if (!v) inksCache.set(key, v = chooseInks(p, avoid, rng(p.id + 'ink'))); return v; }
function chooseInks(p, avoid, R) {
  const pal = (p.palette && p.palette.length ? p.palette : [ink(R() * 360)]).map(hex2lch);
  const strong = [...pal].sort((a, b) => b.c - a.c), main = strong[0].h, hues = [main];
  for (const c of strong) if (c.c > .025 && hues.every(h => hd(h, c.h) > 34)) hues.push(c.h);
  const own = hues.length;
  for (const off of [180, 150, 215, 95, 265]) { if (hues.length >= 4) break; const h = (main + off) % 360; if (hues.every(x => hd(x, h) > 34)) hues.push(h); }
  // the backdrop: contrasts with the thing standing on it and with the page before; the product's own colours get a head start
  const sky = hues.map((h, i) => [hd(h, main) / 180 + (avoid < 0 ? 0 : 1.5 * Math.min(hd(h, avoid), 100) / 100) + (i && i < own ? .55 : 0) + R() * .12, h]).sort((a, b) => b[0] - a[0])[0][1];
  const rest = hues.filter(h => h !== sky).sort((a, b) => hd(b, sky) - hd(a, sky)), hot = rest[0], pop = rest[1] ?? (sky + 110) % 360;
  return mixInks(sky, hot, pop, rest[2] ?? pop);
}
// a darker printing of the same ink: yellows go to orange rather than mud
const shade = (h, k = 1) => { const y = clamp(1 - hd(h, 98) / 42); return ink(h - 30 * y * k, -.13 * k * (1 - y * .72), .96); };
const mixInks = (sky, hot, pop, ext = pop) => ({
  hue: sky, hotHue: hot, popHue: pop,
  sky: ink(sky), sky2: hd(sky, 98) < 34 ? shade(sky, .42) : ink(sky, .065, .92), skyD: shade(sky), hot: ink(hot), hot2: ink(hot, .09, .7), hotD: shade(hot), pop: ink(pop), popD: shade(pop), ext: ink(ext),
  pale: lch(.965, .035, pop), deep: lch(.27, .11, sky > 35 && sky < 165 ? 300 : sky), white: '#fffdf8' });

/* ---- drawing ----
   Scenery is described as a small SVG-like tree, then inked onto a canvas a few milliseconds at a time.
   Bitmaps make the page turns cheap: nothing vector is left to rasterise while the paper is moving. */
const NS = 'http://www.w3.org/2000/svg'; let UID = 0;
const PXR = Math.min(window.devicePixelRatio || 1, innerWidth < 760 ? 1.5 : 2);
const S = (tag, at = {}, ...kids) => ({ tag, at, kids: kids.flat().filter(Boolean) });
function SD(tag, at = {}, ...kids) { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); e.append(...kids); return e; } // real SVG, for the tickets
function el(tag, cls, ...kids) { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.flat().filter(k => k != null && k !== false)); return e; }
function svg(w, h, ...kids) { const c = document.createElement('canvas'); c.width = c.height = 0; c.className = 'pc'; c.style.display = 'none'; c.setAttribute('aria-hidden', 'true'); c._p = { w, h, k: 1, kids: kids.flat().filter(Boolean) }; return c; }
const sharp = (c, k) => { if (c._p) c._p.k = k; return c; };
const P2 = d => new Path2D(d); let GRAIN;
function* ink2(x, n, clips, px) {
  if (n._p) { for (const k of n._p.kids) yield* ink2(x, k, clips, px); return; }
  const a = n.at; if (n.tag === 'clipPath') return; x.save();
  if (a.transform) { const m = a.transform.match(/translate\(\s*([-\d.e]+)[ ,]*([-\d.e]+)?/); if (m) x.translate(+m[1], +(m[2] || 0)); }
  if (a.opacity != null) x.globalAlpha *= a.opacity;
  let masked = null; const cp = a['clip-path'] && clips.get(a['clip-path'].slice(5, -1)); if (cp) { const q = cp.kids[0]; if (q.tag === 'text') masked = q; else x.clip(P2(q.at.d), q.at['clip-rule'] || 'nonzero'); }
  if (masked) { const t = document.createElement('canvas'); t.width = px[0]; t.height = px[1]; const y = t.getContext('2d', { willReadFrequently: true }); y.setTransform(x.getTransform()); for (const k of n.kids) yield* ink2(y, k, clips, px); y.globalCompositeOperation = 'destination-in'; letter(y, masked.at, masked.text, '#000'); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(t, 0, 0); x.restore(); return; }
  if (n.tag === 'text') { if (a.punch) x.globalCompositeOperation = 'destination-out'; letter(x, a, n.text); }
  else if (n.tag === 'path') {
    const style = f => f === 'url(#grain)' ? GRAIN : f; if (a.d.dots) { x.fillStyle = style(a.fill); yield* screen(x, a.d); }
    else { const p = P2(a.d), fill = () => { if (a.fill && a.fill !== 'none') { x.fillStyle = style(a.fill); x.fill(p, a['fill-rule'] || 'nonzero'); } }, line = () => { if (a.stroke) { x.strokeStyle = a.stroke; x.lineWidth = a['stroke-width'] || 1; x.lineJoin = a['stroke-linejoin'] || 'miter'; x.setLineDash((a['stroke-dasharray'] || '').split(' ').filter(Boolean).map(Number)); x.stroke(p); } }; if (a['paint-order']) { line(); fill(); } else { fill(); line(); } }
    yield;
  } else for (const k of n.kids) yield* ink2(x, k, clips, px);
  x.restore();
}
function letter(x, a, text, force) { x.font = `${a['font-size']}px ${FACE}`; x.lineJoin = 'round'; if (a.stroke && !force) { x.strokeStyle = a.stroke; x.lineWidth = a['stroke-width']; x.strokeText(text, a.x, a.y); } let f = force || a.fill; if (f === 'url(#foil)') { const s = +a['font-size'], g = x.createLinearGradient(a.x, a.y - s, a.x + s * .9, a.y); ['#fff3a8', '#ffb3de', '#a9d8ff', '#fffdf8', '#b4ffd4', '#cdb8ff', '#ffd9a8'].forEach((c, i) => g.addColorStop(i / 6, c)); f = g; } x.fillStyle = f; x.fillText(text, a.x, a.y); }
function* screen(x, q) { const { w, h, step, fn, x0, y0 } = q, hy = step / 2; let row = 0; for (let y = y0; y < y0 + h + step; y += hy, row++) { x.beginPath(); for (let X = x0 + (row & 1 ? hy : 0); X < x0 + w + step; X += step) { const r = clamp(fn(X, y)) * step * .54; if (r > .55) { x.moveTo(X + r, y); x.arc(X, y, r, 0, TAU); } } x.fill(); if ((row & 3) === 3) yield; } }
const PLATES = []; // spare drawing surfaces, reused
function* develop(c) {
  const p = c._p; if (p.done) return; p.done = true; const q = Math.min(PXR * p.k, Math.sqrt(5.5e6 / (p.w * p.h))), W = Math.max(1, Math.ceil(p.w * q)), H = Math.max(1, Math.ceil(p.h * q)); const plate = PLATES.pop() || document.createElement('canvas'); plate.width = W; plate.height = H; const x = plate.getContext('2d', { willReadFrequently: true }); x.scale(W / p.w, H / p.h);
  const clips = new Map(), walk = n => { if (n._p) return n._p.kids.forEach(walk); if (n.tag === 'clipPath') clips.set(n.at.id, n); n.kids.forEach(walk); }; p.kids.forEach(walk); for (const n of p.kids) for (const _ of ink2(x, n, clips, [W, H])) { x.getImageData(0, 0, 1, 1); yield; } /* reading a pixel makes the browser draw now, not all at the end */
  if (GLS) GLS.load(c, plate, p.k < 1); else { c.width = W; c.height = H; c.getContext('2d').drawImage(plate, 0, 0); c.style.display = ''; } if (PLATES.length < 3) PLATES.push(plate); yield 1;
}
function blank(c) { if (GLS) GLS.drop(c); c.width = c.height = 0; c.style.display = 'none'; c._p.done = false; }
/* the print queue: work that can wait is done in slices between frames */
const QUEUE = []; const enqueue = (g, own) => QUEUE.push({ g, own });
function press(ms, own) { const t = performance.now(); let i = own ? QUEUE.findIndex(j => j.own === own) : 0; while (i >= 0 && QUEUE.length) { const j = QUEUE[i]; let d; do d = j.g.next().done; while (!d && performance.now() - t < ms); if (d) QUEUE.splice(i, 1); if (performance.now() - t >= ms) return; i = own ? QUEUE.findIndex(j => j.own === own) : 0; } }
const n1 = v => Math.round(v * 10) / 10;
const poly = pts => 'M' + pts.map(p => n1(p[0]) + ' ' + n1(p[1])).join('L') + 'Z';

function grainDefs() {
  const c = document.createElement('canvas'); c.width = c.height = 180; const x = c.getContext('2d'), R = rng('grain');
  for (let i = 0; i < 5200; i++) { x.fillStyle = R() < .5 ? `rgba(255,255,255,${R.r(.05, .2)})` : `rgba(40,20,60,${R.r(.03, .1)})`; const s = R.r(.5, 1.7); x.fillRect(R() * 180, R() * 180, s, s); }
  x.lineWidth = .5; for (let i = 0; i < 90; i++) { x.strokeStyle = `rgba(${R() < .5 ? '255,255,255' : '60,40,70'},${R.r(.06, .17)})`; x.beginPath(); const a = R() * 180, b = R() * 180; x.moveTo(a, b); x.quadraticCurveTo(a + R.r(-9, 9), b + R.r(-9, 9), a + R.r(-13, 13), b + R.r(-13, 13)); x.stroke(); }
  GRAIN = x.createPattern(c, 'repeat'); c.toBlob(b => b && document.documentElement.style.setProperty('--grain', `url(${URL.createObjectURL(b)})`));
}

/* One piece of card: hard paper shadow, white die-cut edge, flat ink, optional halftone tone, paper grain. */
function paper(d, fill, o = {}) {
  const { edge = 4, sh = [5, 7], tone, toneC = 'rgba(0,0,0,.14)', line, extra } = o, id = 'c' + ++UID;
  return S('g', {},
    sh && S('path', { d, transform: `translate(${sh})`, fill: '#1a0b2e', opacity: .24, stroke: '#1a0b2e', 'stroke-width': edge * 2, 'stroke-linejoin': 'round' }),
    S('path', { d, fill, stroke: o.edgeC || '#fffdf8', 'stroke-width': edge * 2, 'stroke-linejoin': 'round', 'paint-order': 'stroke' }),
    (tone || extra) && S('clipPath', { id }, S('path', { d })),
    tone && S('g', { 'clip-path': `url(#${id})` }, S('path', { d: tone, fill: toneC })),
    extra && S('g', { 'clip-path': `url(#${id})` }, extra),
    line && S('path', { d, transform: 'translate(3 -2.5)', fill: 'none', stroke: line, 'stroke-width': 2, 'stroke-linejoin': 'round' }),
    S('path', { d, fill: 'url(#grain)' }));
}
/* Halftone: a 45 degree dot screen whose dot size follows fn(x,y) in 0..1 */
const dots = (w, h, step, fn, x0 = 0, y0 = 0) => ({ dots: 1, w, h, step, fn, x0, y0 });
const rays = (cx, cy, r, n, a0 = 0) => { let d = ''; for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU, b = a + TAU / n / 2; d += `M${n1(cx)} ${n1(cy)}L${n1(cx + Math.cos(a) * r)} ${n1(cy + Math.sin(a) * r)}L${n1(cx + Math.cos(b) * r)} ${n1(cy + Math.sin(b) * r)}Z`; } return d; };
function burst(cx, cy, r, n, depth = .3, R = null, jit = .16) { const p = []; for (let i = 0; i < n * 2; i++) { const a = i / n / 2 * TAU - TAU / 4, k = (i & 1 ? 1 - depth : 1) * (R ? 1 + R.r(-jit, jit) * (i & 1 ? .45 : 1) : 1); p.push([cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k]); } return poly(p); }
function scallop(cx, cy, r, n, bump = .55) { let d = ''; for (let i = 0; i <= n; i++) { const a = i / n * TAU, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r, q = r * TAU / n * bump; d += i ? `A${n1(q)} ${n1(q)} 0 0 1 ${n1(x)} ${n1(y)}` : `M${n1(x)} ${n1(y)}`; } return d + 'Z'; }
const circle = (cx, cy, r) => `M${n1(cx - r)} ${n1(cy)}a${n1(r)} ${n1(r)} 0 1 0 ${n1(2 * r)} 0a${n1(r)} ${n1(r)} 0 1 0 ${n1(-2 * r)} 0Z`;
const rect = (x, y, w, h, r = 0) => r ? `M${n1(x + r)} ${n1(y)}h${n1(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${n1(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${n1(2 * r - w)}a${r} ${r} 0 0 1 ${-r} ${-r}v${n1(2 * r - h)}a${r} ${r} 0 0 1 ${r} ${-r}Z` : `M${n1(x)} ${n1(y)}h${n1(w)}v${n1(h)}h${n1(-w)}Z`;
function torn(x0, x1, y, amp, R, step = 9) { const p = []; let v = 0; for (let x = x0; x < x1; x += step * R.r(.5, 1.5)) { v = v * .72 + R.r(-1, 1) * amp; p.push([x, y + v]); } p.push([x1, y]); return p; }
function tornRing(cx, cy, rx, ry, R, rough = .06, n = 110) { const p = [], f = [R.r(0, 9), R.r(0, 9), R.r(0, 9)]; let v = 0; for (let i = 0; i < n; i++) { const a = i / n * TAU; v = v * .5 + R.r(-1, 1) * rough * .55; const k = 1 + rough * (Math.sin(a * 3 + f[0]) + .8 * Math.sin(a * 5 + f[1]) + .5 * Math.sin(a * 9 + f[2])) + v; p.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); } return p; }
function cloud(w, h) { const b = h * .98; return `M${n1(w * .12)} ${n1(b)}a${n1(h * .27)} ${n1(h * .27)} 0 0 1 ${n1(w * .02)} ${n1(-h * .52)}a${n1(h * .34)} ${n1(h * .34)} 0 0 1 ${n1(w * .27)} ${n1(-h * .24)}a${n1(h * .36)} ${n1(h * .36)} 0 0 1 ${n1(w * .33)} ${n1(h * .1)}a${n1(h * .27)} ${n1(h * .27)} 0 0 1 ${n1(w * .16)} ${n1(h * .66)}Z`; }
function waveStrip(w, h, len, amp, ph = 0) { let d = `M0 ${n1(h)}L0 ${n1(amp)}`; const n = Math.ceil(w / len) + 1; for (let i = 0; i < n; i++) { const x = (i - ph) * len; d += `C${n1(x + len * .3)} ${n1(amp * 1.9)} ${n1(x + len * .55)} ${n1(amp * 1.7)} ${n1(x + len * .72)} ${n1(amp * .35)}C${n1(x + len * .78)} ${n1(-amp * .1)} ${n1(x + len * .93)} ${n1(-amp * .05)} ${n1(x + len)} ${n1(amp)}`; } return d + `L${n1((n - ph) * len)} ${n1(h)}Z`; }

/* ---- type as paper: one cut-out letter ---- */
const FACE = '"Dela Gothic One","Arial Black","Hiragino Kaku Gothic StdN",sans-serif', mctx = document.createElement('canvas').getContext('2d');
const advs = new Map(), adv = ch => { if (!advs.has(ch)) advs.set(ch, measureCh(ch)); return advs.get(ch); };
const measureCh = ch => { mctx.font = `100px ${FACE}`; return mctx.measureText(ch).width / 100 + .03; };
const textW = s => [...s].reduce((w, c) => w + adv(c), 0);
const fit = (s, maxW, maxS) => Math.min(maxS, maxW / textW(s));
function glyph(ch, size, o) {
  const { fill, side, edge = size * .035, ext = size * .1, tone, mis } = o, key = size * .022, pad = edge + key + ext + size * .06, w = adv(ch) * size + pad * 2, h = size * 1.12 + pad * 2, bx = pad, by = pad + size * .9;
  const T = (x, y, a) => { const t = S('text', { x: n1(x), y: n1(y), 'font-size': n1(size), 'font-family': FACE, ...a }); t.text = ch; return t; };
  const g = [], steps = Math.max(3, Math.round(ext / 1.6)), id = 'g' + ++UID;
  g.push(T(bx + ext * 1.25, by + ext * 1.35, { fill: '#1a0b2e', opacity: .22, stroke: '#1a0b2e', 'stroke-width': edge * 2, 'stroke-linejoin': 'round' }));
  for (let i = steps; i >= 0; i--) g.push(T(bx + ext * .7 * i / steps, by + ext * i / steps, { fill: side, stroke: side, 'stroke-width': (edge + key) * 2, 'stroke-linejoin': 'round' }));
  g.push(T(bx, by, { fill: '#fffdf8', stroke: '#fffdf8', 'stroke-width': edge * 2, 'stroke-linejoin': 'round' }));
  if (mis) g.push(T(bx - size * .012, by - size * .012, { fill: mis }));
  g.push(T(bx + (mis ? size * .014 : 0), by + (mis ? size * .012 : 0), { fill }));
  if (tone) { const st = Math.max(5, size * .055); g.push(S('clipPath', { id }, T(bx, by, {})), S('g', { 'clip-path': `url(#${id})` }, S('path', { d: dots(w, size * .85, st, (x, y) => .95 * span(y, by - size * .5, by + size * .05), 0, by - size * .5), fill: tone }))); }
  return { node: svg(w, h, g), w, h, ox: bx, base: h - by, adv: adv(ch) * size };
}
