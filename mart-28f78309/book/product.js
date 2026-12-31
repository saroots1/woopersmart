/* The products: real boxes from their straightened panels, die-cut standees for odd shapes, and one foil card. */
'use strict';
const ASSET = '../../', DPR = PXR, STILL = matchMedia('(prefers-reduced-motion: reduce)').matches || (() => { // no graphics card to turn pages with: show the standing sets instead of a slideshow
  try { const g = document.createElement('canvas').getContext('webgl', { failIfMajorPerformanceCaveat: true }); if (!g) return true; g.getExtension('WEBGL_lose_context')?.loseContext(); return false; } catch { return true; } })();
const isWide = p => p.kind === 'free' && p.cut.w / p.cut.h > 2.1;
const faceOf = p => p.front || p.cut;
const imgCache = new Map();
function loadImg(src) { if (!imgCache.has(src)) imgCache.set(src, new Promise(res => { const i = new Image(); i.decoding = 'async'; i.onload = () => i.decode ? i.decode().then(() => res(i), () => res(i)) : res(i); let tries = 0; i.onerror = () => ++tries < 3 ? setTimeout(() => i.src = ASSET + src + '?r' + tries, 400 * tries) : res(null); i.src = ASSET + src; })); return imgCache.get(src); }

/* Foil: a sheet of facets, each catching the light at its own angle. Three masks share the facets but not their brightness. */
/* a copy at the size it will be drawn, made in the print queue: one picture per slice */
const small = (src, w, h) => loadImg(src).then(i => i && new Promise(res => enqueue((function* () { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height); x.getImageData(0, 0, 1, 1); yield; res(c); })())));
const FOIL_FS = `precision highp float; varying vec2 v; uniform sampler2D art, facet; uniform vec2 L; uniform float T; uniform float A;
float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
vec3 spec(float p){ return .5 + .5 * cos(6.2832 * (p + vec3(0., .33, .67))); }
void main(){ vec4 a = texture2D(art, v); vec3 c = a.a > 0. ? a.rgb / a.a : a.rgb, f = texture2D(facet, v).rgb; float lum = dot(c, vec3(.3, .55, .15)), d = length((v - L) * vec2(1., A));
 float p = v.x * 1.5 + v.y * .7 + T * 1.5 + L.y * .5, band = pow(.5 + .5 * cos(6.2832 * (p + f.r * .55)), 2.), q = v.x * -.9 + v.y * 1.7 - T * 1.1 + f.g * .5, band2 = pow(.5 + .5 * cos(6.2832 * q), 3.);
 float flash = pow(max(0., cos(6.2832 * f.b + T * 7. + L.y * 5.)), 14.), near = exp(-d * d * 2.2), m = mix(.4, 1., smoothstep(.08, .6, lum));
 vec3 foil = spec(p * 1.2 + f.g * .25) * band * .62 + spec(q + .3) * band2 * .4 + spec(f.r + T) * flash * .5; c = c / (1. - clamp(foil * m * (.5 + .75 * near), 0., .72));
 vec2 cell = floor(v * vec2(170., 170. * A)); float r = h(cell), s = step(.8, h(cell + 7.)) * pow(max(0., cos(r * 50. + T * 26. + L.y * 17.)), 40.); c += spec(r + T) * s * (.25 + .9 * near) * .8;
 c += vec3(1., .98, .94) * (.36 * exp(-d * d * 11.) + .1 * near); c *= mix(1.03, .84, smoothstep(.15, 1.2, d)); gl_FragColor = vec4(clamp(c, 0., 1.) * a.a, a.a); }`;
class Foil {
  constructor() {
    const c = this.c = el('canvas', 'foilgl'), g = this.g = c.getContext('webgl', { premultipliedAlpha: true, antialias: false, alpha: true }); if (!g) throw 0;
    const P = this.P = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, 'attribute vec2 p; varying vec2 v; void main(){ v = vec2(p.x, 1. - p.y); gl_Position = vec4(p * 2. - 1., 0., 1.); }'], [g.FRAGMENT_SHADER, FOIL_FS]]) { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); g.attachShader(P, o); } g.linkProgram(P);
  }
  start() { if (this.u) return true; const { g, P } = this; if (!g.getProgramParameter(P, g.LINK_STATUS)) return false; g.useProgram(P); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW); const l = g.getAttribLocation(P, 'p'); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 2, g.FLOAT, false, 0, 0); this.u = {}; for (const n of ['art', 'facet', 'L', 'T', 'A']) this.u[n] = g.getUniformLocation(P, n); g.uniform1i(this.u.facet, 1); this.tex(1, facets()); return true; }
  tex(unit, src) { const g = this.g; g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src); for (const [k, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, v); }
  dress(src, w, h) { this.c.width = src.width; this.c.height = src.height; this.g.viewport(0, 0, src.width, src.height); this.tex(0, src); this.g.uniform1f(this.u.A, h / w); this.ready = true; this.draw(.5, .35, 0); }
  draw(x, y, t) { if (!this.ready) return; const { g, u } = this; g.uniform2f(u.L, x, y); g.uniform1f(u.T, t); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); }
}
let facetArt; function facets() { if (facetArt) return facetArt; const W = 256, H = 352, R = rng('foil'), cols = 11, rows = 15, pt = [], c = facetArt = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) pt.push([(i + (i && i < cols ? R.r(-.42, .42) : 0)) * W / cols, (j + (j && j < rows ? R.r(-.42, .42) : 0)) * H / rows]);
  const tri = (a, b, d) => { x.fillStyle = x.strokeStyle = `rgb(${R() * 255 | 0},${R() * 255 | 0},${R() * 255 | 0})`; x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.lineTo(...d); x.closePath(); x.fill(); x.stroke(); }; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + 1, d = a + cols + 1, e = d + 1; if ((i + j) & 1) { tri(pt[a], pt[b], pt[d]); tri(pt[b], pt[e], pt[d]); } else { tri(pt[a], pt[b], pt[e]); tri(pt[a], pt[e], pt[d]); } } return c; }
/* made ahead of time, while the cover is up, so the shader is compiled before anyone reaches the card */
let spareFoil = null; function primeFoil() { enqueue((function* () { try { const f = new Foil(); yield; for (let i = 0; i < 40; i++) yield; if (f.start()) spareFoil = f; } catch { spareFoil = false; } })()); }
/* White card photographs grey. Work out how far its paper is from white and light it by that much; colour is left alone. */
function lampOf(p) { const e = (p.edge || []).map(hex2lch).filter(c => c.c < .04 && c.l > .74); if (e.length < 2) return 1.03; return clamp(.965 / Math.max(...e.map(c => c.l)), 1.05, 1.24); }

/* a picture that will not load becomes a printed card with its name on */
const noPic = (p, k) => { const n = el('span', 'nopic', el('span', '', p.title)); n.style.cssText = `--a:${k.hot};--b:${k.hot2};color:${lumOf(k.hot) > .3 ? k.deep : '#fffdf8'}`; return n; };
class Product {
  constructor(p, inks, maxW, maxH, o = {}) {
    this.p = p; this.inks = inks; const f = faceOf(p), k = Math.min(maxW / f.w, maxH / f.h);
    this.w = f.w * k; this.h = f.h * k; this.kind = p.front ? 'box' : p.kind === 'card' ? 'card' : p.kind === 'free' ? 'free' : 'photo';
    this.d = this.kind === 'box' ? Math.max(.05, p.depth || .2) * this.w : this.kind === 'card' ? 3 : this.kind === 'photo' ? this.w * .05 : Math.max(8, this.w * .035);
    this.spin = el('div', 'spin'); this.bounce = el('div', 'bounce', this.spin); this.shadow = el('div', 'pshadow'); this.el = el('div', 'prod', this.shadow, this.bounce); this.el._prod = this;
    Object.assign(this, { x: 0, y: 0, z: 0, yaw0: o.yaw ?? -26, sway: o.sway ?? 20, rate: o.rate ?? .5, tilt: o.tilt ?? 0, u: 0, vu: 0, pt: 0, vp: 0, fall: 0, vy: 0, sq: 0, vs: 0, state: 'up', lift: 0, idle: 9, t: rng(p.id).r(0, 6), H: o.H || 900, delay: 0, fx: .5, fy: .35 });
    const sd = Math.max(this.d, this.w * .16); Object.assign(this.shadow.style, { width: this.w + 'px', height: sd + 'px', left: -this.w / 2 + 'px', top: -sd / 2 + 'px' });
    this[this.kind](); this.el.dataset.kind = this.kind;
  }
  face(w, h, tf, cls, ...kids) { const f = el('div', 'face ' + cls, ...kids); Object.assign(f.style, { width: w + 'px', height: h + 'px', left: -w / 2 + 'px', top: -this.h / 2 - h / 2 + 'px', transform: tf }); this.spin.append(f); if (this.el._n) rig(this.el, this.el._n.key); return f; }
  img(src, fallback = true) { const i = el('img'); i.alt = ''; i.draggable = false; i.decoding = 'async'; let tries = 0, sub; i.onerror = () => { i.style.visibility = 'hidden'; if (!sub && fallback) i.before(sub = noPic(this.p, this.inks)); if (++tries < 3) setTimeout(() => i.src = ASSET + src + '?r' + tries, 400 * tries); }; i.onload = () => { i.style.visibility = ''; sub?.remove(); }; i.src = ASSET + src; return i; }
  /* plain printed panel: flat ink, crease lines, a fine dot screen falling away from the light */
  panel(w, h, col, seal) {
    const step = clamp(this.w / 60, 4.5, 8), c = hex2lch(col), dk = lch(c.l * .8, c.c * .9, c.h), lt = lch(Math.min(.99, c.l + .07), c.c * .7, c.h), g = [S('path', { d: rect(0, 0, w, h), fill: col }), S('path', { d: dots(w, h, step, (x, y) => .52 * span(y, h * .3, h * 1.15)), fill: dk, opacity: .55 })], m = Math.min(w, h), f = clamp(m * .06, 3, 9);
    if (seal) g.push(S('path', { d: scallop(w / 2, h / 2, m * .24, 14), fill: '#fffdf8' }));
    g.push(S('path', { d: rect(f, f, w - 2 * f, h - 2 * f), stroke: dk, 'stroke-width': 1.2, opacity: .5 }), S('path', { d: `M0 .8H${w}M.8 0V${h}`, stroke: lt, 'stroke-width': 1.6 }), S('path', { d: `M0 ${h - .8}H${w}M${w - .8} 0V${h}`, stroke: dk, 'stroke-width': 1.6, opacity: .7 })); return svg(w, h, g);
  }
  /* the printed back, as sheets for the single canvas */
  seal() { GLS?.pic('mark.svg', 256, 256); const c = this.rearArt, m = Math.min(this.w, this.h) * .3; return [{ tex: c }, { pic: 'mark.svg', pw: 256, ph: 256, rect: [(this.w - m) / 2, (this.h - m) / 2, m, m] }]; }
  /* stands in for a picture that will not load */
  named() { const { w, h, inks: k } = this, s = Math.min(w, h) * .085, lines = []; let q = ''; for (const t of this.p.title.split(' ')) { if (q && textW(q + ' ' + t) * s > w * .72) { lines.push(q); q = t; } else q = q ? q + ' ' + t : t; } lines.push(q); const c = svg(w, h, S('path', { d: rect(0, 0, w, h), fill: k.hot }), S('path', { d: rays(w / 2, h / 2, w + h, 18), fill: k.hot2 }), S('path', { d: rect(w * .1, h / 2 - s * (lines.length * .65 + .5), w * .8, s * (lines.length * 1.3 + 1), 4), fill: k.hot }), S('path', { d: rect(2, 2, w - 4, h - 4), stroke: '#fffdf8', 'stroke-width': 4 }), lines.map((t, i) => { const n = S('text', { x: w / 2 - textW(t) * s / 2, y: h / 2 + s * ((i - (lines.length - 1) / 2) * 1.3 + .36), 'font-size': s, fill: lumOf(k.hot) > .3 ? k.deep : '#fffdf8' }); n.text = t; return n; })); enqueue(develop(c)); return c; }
  back(col) { const m = Math.min(this.w, this.h) * .3, i = el('img', 'seal'); i.src = ASSET + 'mark.svg'; i.alt = ''; i.style.width = m + 'px'; return [this.rearArt = this.panel(this.w, this.h, col || this.inks.hot, true), i]; }
  box() {
    const { p, w, h, d } = this, e = (p.edge || ['#e6e2dc', '#e6e2dc', '#f4f1ec', '#cfcac2']).map(c => { const q = hex2lch(c), white = q.c < .03 && q.l > .74; return white ? lch(clamp(q.l * 1.13, .88, .965), q.c * .7, q.h) : lch(q.l * 1.02, q.c * 1.3, q.h); }), main = [e[0], e[1]].sort((a, b) => hex2lch(b).c - hex2lch(a).c)[0];
    const side = (W, H, tf, c, shade) => { const s = el('i', 'shade'); s.style.opacity = shade; const pc = this.panel(W, H, c), f = this.face(W, H, tf, 'side', pc, s); f._skin = [{ tex: pc, dark: shade }]; return f; };
    this.lit(this.face(w, h, `translateZ(${d / 2}px)`, 'front', this.img(p.front.src)));
    this.face(w, h, `rotateY(180deg) translateZ(${d / 2}px)`, 'rear', ...this.back(main))._skin = this.seal();
    if (p.spine) { GLS?.pic(p.spine.src); const s = el('i', 'shade'); s.style.opacity = .1; this.face(d, h, `rotateY(-90deg) translateZ(${w / 2}px)`, 'side', this.img(p.spine.src, false), s)._skin = [{ pic: p.spine.src, dark: .1, instead: () => { const c = this.panel(d, h, e[0]); enqueue(develop(c)); return c; } }]; } else side(d, h, `rotateY(-90deg) translateZ(${w / 2}px)`, e[0], .06);
    side(d, h, `rotateY(90deg) translateZ(${w / 2}px)`, e[1], .03);
    side(w, d, `rotateX(90deg) translateZ(${h / 2}px)`, e[2], 0);
  }
  lit(f) { this.sheen = el('i', 'sheen'); this.dark = el('i', 'dark'); GLS?.pic(faceOf(this.p).src); f._skin = [{ pic: faceOf(this.p).src, bright: lampOf(this.p), lit: this, instead: () => this.named() }]; const im = f.querySelector('img'); im.style.filter = `brightness(${lampOf(this.p).toFixed(3)}) contrast(1.05) saturate(1.06)`; f.append(el('i', 'lamp'), this.sheen, this.dark); return f; }
  photo() {
    const { p, w, h, d } = this, pic = this.img(p.cut.src); const f = this.lit(this.face(w, h, `translateZ(${d / 2}px)`, 'front print', pic)); f.style.setProperty('--b', w * .045 + 'px'); f._skin.unshift({ ink: [1, 1, 1] }); f._skin[1].rect = [w * .045, w * .045, w * .91, h - w * .09];
    this.face(w, h, `rotateY(180deg) translateZ(${d / 2}px)`, 'rear', ...this.back())._skin = this.seal();
    for (const [W, H, tf, c] of [[d, h, `rotateY(-90deg) translateZ(${w / 2}px)`, '#d9d2c8'], [d, h, `rotateY(90deg) translateZ(${w / 2}px)`, '#eee7dd'], [w, d, `rotateX(90deg) translateZ(${h / 2}px)`, '#fff']]) { const f = this.face(W, H, tf, 'side'); f.style.background = c; f._skin = [{ ink: c === '#fff' ? [1, 1, 1] : rgb(c) }]; }
  }
  free() { // cardboard standee, cut round the product
    const { p, w, h, d } = this, pad = Math.max(5, Math.min(w, h) * .026), W = w + pad * 2, H = h + pad * 2, n = 7, cs = [], q = Math.min(DPR, 1400 / W);
    for (let i = 0; i < n; i++) { const c = document.createElement('canvas'); c.width = 1; c.height = 1; const f = this.face(W, H, `translateZ(${lerp(-d / 2, d / 2, i / (n - 1))}px)`, 'cutout', c); f.style.top = -H + pad + 'px'; cs.push(c); (this.stackOf ||= []).push(f); }
    small(p.cut.src, w * q, h * q).then(im => { if (!im) { this.spin.replaceChildren(); this.stackOf = null; if (GLS) { this.lit(this.face(w, h, `translateZ(${d / 2}px)`, 'front', el('img')))._skin = [{ tex: this.named() }]; this.face(w, h, `rotateY(180deg) translateZ(${d / 2}px)`, 'rear')._skin = [{ tex: this.named() }]; return; } this.face(w, h, `translateZ(${d / 2}px)`, 'front', noPic(p, this.inks)); this.face(w, h, `rotateY(180deg) translateZ(${d / 2}px)`, 'rear', noPic(p, this.inks)); return; } const me = this; enqueue((function* () {
      const mk = () => { const c = document.createElement('canvas'); c.width = Math.ceil(W * q); c.height = Math.ceil(H * q); const x = c.getContext('2d'); x.scale(q, q); return [c, x]; };
      const sil = col => { const [c, x] = mk(); for (let a = 0; a < 26; a++) x.drawImage(im, pad + Math.cos(a / 26 * TAU) * pad * .8, pad + Math.sin(a / 26 * TAU) * pad * .8, w, h); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, W, H); return c; };
      const card = sil('#cdb89a'); yield; const white = sil('#fffdf8'); yield; const rear = sil(me.inks.hot); yield;
      if (GLS) { const [top, x] = mk(); x.drawImage(white, 0, 0, W, H); x.drawImage(im, pad, pad, w, h); for (const c of [rear, card, top]) { GLS.load(c, c, true); yield; } me.stackOf.forEach((f, i) => { f._skin = [{ tex: i === 0 ? rear : i === n - 1 ? top : card }]; if (f._n) f._n.skin = null; }); wake(); return; }
      for (let i = 0; i < n; i++) { const c = cs[i]; c.width = card.width; c.height = card.height; const x = c.getContext('2d'); x.drawImage(i === 0 ? rear : i === n - 1 ? white : card, 0, 0); if (i === n - 1) { x.scale(q, q); x.drawImage(im, pad, pad, w, h); } yield; }
    })()); });
  }
  card() {
    const { p, w, h, d } = this; this.front = this.face(w, h, `translateZ(${d / 2}px)`, 'front holo', this.img(p.cut.src), el('i', 'foil flat')); this.front.style.setProperty('--r', w * .045 + 'px');
    // real foil in a small shader; without WebGL the card keeps a plain moving shine
    const q = Math.min(DPR, 1.5); this.shine = { x: .5, y: .35, t: 0 }; GLS?.pic(p.cut.src); this.front._skin = [{ pic: p.cut.src, foil: this.shine, instead: () => { delete this.front._skin[0].foil; return this.named(); } }]; if (!GLS) small(p.cut.src, w * q, h * q).then(im => { if (!im) return; try { const f = spareFoil || new Foil(); spareFoil = null; if (!f.start()) return; f.dress(im, w, h); this.front.append(f.c); this.front.classList.add('gl'); this.foil = f; this.light(0); } catch { } });
    const b = this.face(w, h, `rotateY(180deg) translateZ(${d / 2}px)`, 'rear', svg(w, h, S('path', { d: rect(0, 0, w, h, w * .045), fill: this.inks.hot }), S('path', { d: rect(w * .045, w * .045, w * .91, h - w * .09, w * .02), fill: this.inks.hot2 }), S('path', { d: scallop(w / 2, h / 2, w * .24, 14), fill: '#fffdf8' })), this.back()[1]); b.style.background = 'none'; this.rearArt = b.firstChild; b._skin = this.seal();
  }
  place(x, y, z) { this.x = x; this.y = y; this.z = z; tf(this.el, `translate3d(${x}px,${y}px,${z}px)`); return this; }
  drop(delay = 0) { if (this.state !== 'up') return; if (STILL) { this.state = 'down'; this.fall = 0; return; } this.state = 'wait'; this.delay = delay; this.fall = -1.25 * this.H; this.vy = 0; }
  up() { this.state = 'up'; this.fall = -1.25 * this.H; this.sq = this.vs = 0; this.u = this.vu = 0; this.hits = 0; }
  poke(v = 340) { this.vu += v; if (this.state === 'down') { this.vy = -1.15 * this.H; this.fall = -1; this.state = 'fall'; this.hits = 1; } }
  step(dt, onLand) {
    if (this.state === 'up') { this.el.style.visibility = 'hidden'; return; }
    if (this.state === 'wait') { this.delay -= dt; this.el.style.visibility = 'hidden'; if (this.delay > 0) return; this.state = 'fall'; this.spinIn = 1; }
    this.el.style.visibility = ''; if (!STILL) this.t += dt * this.rate;
    if (this.state === 'fall') { this.vy += 5.4 * this.H * dt; this.fall += this.vy * dt; if (this.fall >= 0) { const v = this.vy / this.H; this.fall = 0; this.vs -= v * 2.3; if (!this.hits) onLand && onLand(this, v); this.hits = (this.hits || 0) + 1; if (v > .8 && this.hits < 3) this.vy *= -.23; else { this.vy = 0; this.state = 'down'; } } }
    this.vs += (-330 * this.sq - 15 * this.vs) * dt; this.sq = clamp(this.sq + this.vs * dt, -.24, .2);
    if (this.spinIn) this.spinIn = Math.max(0, this.spinIn - dt / 1.5);
    if (this.held) { this.idle = 0; } else { this.idle += dt; this.u += this.vu * dt; this.vu *= Math.exp(-dt * 1.7); this.pt += this.vp * dt; this.vp *= Math.exp(-dt * 4); this.pt *= Math.exp(-dt * 1.6);
      if (Math.abs(this.vu) < 50) { const near = Math.round(this.u / 360) * 360; this.u += (near - this.u) * (1 - Math.exp(-dt * Math.min(1.4, this.idle * .5))); } }
    this.pt = clamp(this.pt, -38, 38); this.render();
  }
  render() {
    const yaw = this.yawNow = this.yaw0 + Math.sin(this.t) * this.sway + this.u - (this.spinIn ? ease.inn(this.spinIn) * 300 : 0), sq = this.sq;
    tf(this.bounce, `translate3d(0,${(this.fall + this.lift).toFixed(1)}px,0) scale3d(${(1 - sq * .7).toFixed(4)},${(1 + sq).toFixed(4)},${(1 - sq * .7).toFixed(4)})`);
    tf(this.spin, `rotateX(${(this.tilt + this.pt).toFixed(2)}deg) rotateY(${yaw.toFixed(2)}deg)`);
    const hi = clamp(-(this.fall + this.lift) / this.H); tf(this.shadow, `rotateX(90deg) translate(${(this.w * .07).toFixed(1)}px,${(-this.w * .03).toFixed(1)}px) rotate(${(-yaw).toFixed(1)}deg) scale(${(1.04 - hi * .5).toFixed(3)})`); this.shadow.style.opacity = (.42 * (1 - hi)).toFixed(3);
    const a = yaw * TAU / 360, s = Math.sin(a), turned = Math.cos(a + (this.ringTurn || 0)) < 0; if (this.stackOf && turned !== !!this.turned) { this.turned = turned; const c = this.stackOf; c.forEach((f, i) => { if (f._n) { f._n.i = 1 + (turned ? c.length - 1 - i : i); stack(f._n); } else this.turned = undefined; }); }
    this.sheenAt = s; this.darkAt = clamp(s * .13, 0, .13); if (this.sheen && !GLS) { this.sheen.style.transform = `translateX(${(-s * 130).toFixed(1)}%) skewX(-18deg)`; this.dark.style.opacity = clamp(s * .13, 0, .13).toFixed(3); }
    if (this.front) this.light(s);
  }
  light(s) { const x = clamp(this.fx - s * .5), y = clamp(this.fy + this.pt / 90); if (GLS) { Object.assign(this.shine, { x, y, t: s * 1.4 + (this.fx - .5) * .9 + (this.fy - .5) * .4 }); return; } if (this.foil) return this.foil.draw(x, y, s * 1.4 + (this.fx - .5) * .9 + (this.fy - .5) * .4); const F = this.front.style; F.setProperty('--x', (x * 100).toFixed(1) + '%'); F.setProperty('--y', (y * 100).toFixed(1) + '%'); F.setProperty('--sx', (x * 220 + s * 90).toFixed(1) + '%'); }
}

/* Grab and spin, with inertia. Vertical swipes still scroll the page. */
function grabbable(root) {
  let g = null, moved = 0, lx, ly, lt;
  root.addEventListener('pointerdown', e => { const t = e.target.closest('.prod') || (GLS && !e.target.closest('a,button') && under(e.clientX, e.clientY)); if (!t || e.button) return; g = t._prod; moved = 0; lx = e.clientX; ly = e.clientY; lt = performance.now(); g.held = true; g.vu = g.vp = 0; root.classList.add('holding'); });
  addEventListener('pointermove', e => { if (GLS && !g && !STILL && e.pointerType === 'mouse') theatre.style.cursor = !e.target.closest('a,button') && under(e.clientX, e.clientY) ? 'grab' : ''; if (!g) return; const dx = e.clientX - lx, dy = e.clientY - ly, now = performance.now(), dt = Math.max(8, now - lt) / 1000; moved += Math.abs(dx) + Math.abs(dy); const k = 150 / Math.max(140, g.w);
    g.u += dx * k * 1.25; g.vu = lerp(g.vu, dx * k * 1.25 / dt, .45); if (e.pointerType !== 'touch') { g.pt = clamp(g.pt - dy * k * .6, -38, 38); } lx = e.clientX; ly = e.clientY; lt = now; });
  const end = e => { if (!g) return; const q = g; g = null; q.held = false; root.classList.remove('holding'); if (performance.now() - lt > 90) q.vu = 0; q.vu = clamp(q.vu, -1500, 1500); if (moved < 7 && e.type === 'pointerup') { q.poke(); q.onpoke && q.onpoke(); } };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
}
