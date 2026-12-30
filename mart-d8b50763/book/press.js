/* One canvas for every sheet of paper. Safari's engine is not consistent about perspective on ordinary elements (one build drops it entirely),
   so there the finished sheets are drawn here instead, back to front, with the very same matrices. Links, buttons and tickets stay real elements on top. */
'use strict';
const WEBKIT = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Edg|Android/.test(navigator.userAgent), WANT_GL = WEBKIT || location.hash === '#gl';
const VS = `attribute vec2 p; uniform mat4 M; uniform mat3 U; uniform vec2 size, view; varying vec2 v; void main(){ vec2 l = p * size; v = (U * vec3(l, 1.)).xy; vec4 q = M * vec4(l, 0., 1.); gl_Position = vec4(q.x * 2. / view.x - q.w, q.w - q.y * 2. / view.y, 0., q.w); }`;
const FS = `precision highp float; varying vec2 v; uniform sampler2D art; uniform vec4 ink; uniform float solid, bright, sheen, dark, shape;
vec3 lit(vec3 c, float a){ vec3 d = mix(((16. * c - 12.) * c + 4.) * c, sqrt(c), step(.25, c)); return mix(c, d, a); }
float band(float t, float a, float b, float c, float d){ return smoothstep(a, b, t) * (1. - smoothstep(c, d, t)); }
void main(){ if (v.x < 0. || v.y < 0. || v.x > 1. || v.y > 1.) discard; if (solid > .5) { gl_FragColor = vec4(ink.rgb * ink.a, ink.a); return; }
 vec4 t = texture2D(art, v); vec3 c = t.a > 0. ? t.rgb / t.a : t.rgb;
 if (bright > 0.) { c = clamp(c * bright, 0., 1.); c = clamp((c - .5) * 1.05 + .5, 0., 1.); float g = dot(c, vec3(.2126, .7152, .0722)); c = clamp(mix(vec3(g), c, 1.06), 0., 1.);
  float r = length((v - vec2(.22, .04)) / vec2(1.2, .9)); c = lit(c, r < .45 ? mix(.5, .12, r / .45) : mix(.12, 0., clamp((r - .45) / .27, 0., 1.)));
  float x = (v.x + .3 + sheen * 2.08 + .325 * (v.y - .5) * shape) / 1.6; c = mix(c, vec3(1.), .2 * band(x, .38, .41, .41, .45) + .13 * band(x, .46, .48, .48, .5)); }
 c = mix(c, vec3(.102, .043, .18), dark); gl_FragColor = vec4(c, 1.) * t.a * ink.a; }`;
class Press {
  constructor() {
    const c = this.canvas = el('canvas', 'glstage'); c.setAttribute('aria-hidden', 'true'); const o = { alpha: !!HOST, antialias: true, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true }; this.g = c.getContext('webgl2', o); this.two = !!this.g; this.g ||= c.getContext('webgl', o); if (!this.g) throw 0;
    c.addEventListener('webglcontextlost', e => { e.preventDefault(); this.dead = true; }); c.addEventListener('webglcontextrestored', () => { this.dead = false; this.begin(); typeof setup === 'function' && !STILL && setup(Math.round(D)); }); this.begin();
  }
  begin() {
    const g = this.g, make = fs => { const P = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, fs]]) { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); g.attachShader(P, o); } g.bindAttribLocation(P, 0, 'p'); g.linkProgram(P); const u = {}; for (const n of ['M', 'U', 'size', 'view', 'art', 'ink', 'solid', 'bright', 'sheen', 'dark', 'shape', 'facet', 'L', 'T', 'A']) u[n] = g.getUniformLocation(P, n); return { P, u }; };
    this.paper = make(FS); this.foil = make(FOIL_FS); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.disable(g.DEPTH_TEST); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); this.aniso = g.getExtension('EXT_texture_filter_anisotropic'); this.tex = new Map(); this.pics = new Map();
  }
  /* bitmaps go up once, when they are finished */
  load(key, src, fine) {
    const g = this.g; if (this.dead) return; this.drop(key); keepCopy(key, src); const t = g.createTexture(); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    if (fine && this.two) { g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); if (this.aniso) g.texParameterf(g.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); } else g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); this.tex.set(key, t); return t;
  }
  drop(key) { KEPT.delete(key); const t = this.tex.get(key); if (t) { this.g.deleteTexture(t); this.tex.delete(key); } }
  clear() { for (const t of this.tex.values()) this.g.deleteTexture(t); this.tex.clear(); this.pics.clear(); this.facet = null; }
  /* a picture from the assets, asked for by name. null: still coming, false: never */
  pic(src, w, h) { const have = this.pics.get(src); if (have !== undefined) return have ? this.tex.get(have) : have; this.pics.set(src, null); loadImg(src).then(i => { if (this.pics.get(src) !== null) return; if (!i) { this.pics.set(src, false); wake(); return; } enqueue((function* (me) { let s = i; if (w) { s = document.createElement('canvas'); s.width = w; s.height = h; s.getContext('2d').drawImage(i, 0, 0, w, h); yield; } me.load(src, s, true); me.pics.set(src, src); wake(); })(this)); }); return null; }
  size(w, h) { const c = this.canvas, W = Math.round(w * PXR), H = Math.round(h * PXR); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } this.w = w; this.h = h; this.g.viewport(0, 0, W, H); }
  run(list, bg) {
    if (this.dead) return; const g = this.g, c = hex2lch ? parseInt((bg || '#ffc91f').slice(1), 16) : 0; if (bg === null) g.clearColor(0, 0, 0, 0); else g.clearColor((c >> 16) / 255, (c >> 8 & 255) / 255, (c & 255) / 255, 1); g.clear(g.COLOR_BUFFER_BIT); list.sort((a, b) => a.z - b.z); this.at = null;
    for (const q of list) for (const s of skinOf(q.n)) this.quad(q, s);
  }
  use(P) { if (this.at !== P) { this.at = P; this.g.useProgram(P.P); this.g.uniform2f(P.u.view, this.w, this.h); this.g.uniform1i(P.u.art, 0); if (P.u.facet) this.g.uniform1i(P.u.facet, 1); } return P.u; }
  quad(q, s) {
    const g = this.g, n = q.n; let tex = null; if (!s.ink || s.tex) { tex = s.pic ? this.pic(s.pic, s.pw, s.ph) : this.tex.get(s.tex); if (tex === false && s.instead) { s.pic = null; s.tex = s.instead(); return; } if (!tex) return; }
    const r = s.rect || [0, 0, n.w, n.h], U = s.U || [1 / r[2], 0, 0, 0, 1 / r[3], 0, -r[0] / r[2], -r[1] / r[3], 1], u = this.use(s.foil ? this.foil : this.paper); g.uniformMatrix4fv(u.M, false, q.M); g.uniformMatrix3fv(u.U, false, U); g.uniform2f(u.size, n.w, n.h); g.activeTexture(g.TEXTURE0); if (tex) g.bindTexture(g.TEXTURE_2D, tex);
    if (s.foil) { if (!this.facet) { this.facet = this.load('facets', facets(), true); g.bindTexture(g.TEXTURE_2D, tex); } g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, this.facet); g.uniform2f(u.L, s.foil.x, s.foil.y); g.uniform1f(u.T, s.foil.t); g.uniform1f(u.A, n.h / n.w); }
    else { const k = s.ink || [1, 1, 1], a = s.fade ? parseFloat(s.fade.style.opacity || 1) : s.alpha ?? 1; if (a <= 0) return; g.uniform4f(u.ink, k[0], k[1], k[2], a); g.uniform1f(u.solid, tex ? 0 : 1); g.uniform1f(u.bright, s.bright || 0); g.uniform1f(u.sheen, s.lit ? s.lit.sheenAt || 0 : 0); g.uniform1f(u.dark, s.lit ? s.lit.darkAt || 0 : s.dark || 0); g.uniform1f(u.shape, n.h / n.w); }
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  }
}
let GLS = null; const wake = () => { if (typeof busy !== 'undefined') busy = Math.max(busy, 30); };
const NIGHT = [.102, .043, .18], rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
/* what is printed on a sheet */
function skinOf(n) {
  if (n.skin && !n.skin.live) return n.skin; const e = n.el; if (e._skin) return n.skin = e._skin; const cls = e.className;
  if (/pshadow|pshade|castsh/.test(cls)) return n.skin = [{ ink: NIGHT, fade: e }];
  if (e._disc) { const [rz, sc, w, h, pad] = e._disc, a = -rz * RAD, c = Math.cos(a) / sc, s = Math.sin(a) / sc, cx = w / 2, cy = h / 2, px = cx + pad, py = cy + pad; const k = [{ tex: e.firstChild, U: [c / w, s / h, 0, -s / w, c / h, 0, (cx - c * px + s * py) / w, (cy - s * px - c * py) / h, 1] }]; k.live = true; return k; }
  const c = e.querySelector('canvas'); if (!c) return []; if (/(^| )pf/.test(cls)) return [{ tex: c }]; return n.skin = [{ tex: c, rect: [0, 0, n.w, e._full || n.h] }];
}
/* which product is under the finger: the topmost sheet whose outline holds the point */
let SHOWN = []; function under(x, y) {
  if (STILL) { const sec = document.elementFromPoint(x, y)?.closest('.scene'), a = sec && scenes.find(o => o.sec === sec)?.a; if (!a?.shown) return null; SHOWN = a.shown; const r = sec.getBoundingClientRect(); x -= r.left; y -= r.top; }
  for (let i = SHOWN.length; i--;) { const { n, M } = SHOWN[i], e = n.el.closest('.prod'); if (!e || /pshadow/.test(n.el.className)) continue; let s = 0, ok = true; const P = [[0, 0], [n.w, 0], [n.w, n.h], [0, n.h]].map(([a, b]) => { const w = M[3] * a + M[7] * b + M[15]; return [(M[0] * a + M[4] * b + M[12]) / w, (M[1] * a + M[5] * b + M[13]) / w]; }); for (let k = 0; k < 4 && ok; k++) { const a = P[k], b = P[(k + 1) % 4], c = Math.sign((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])); if (c && s && c !== s) ok = false; s ||= c; } if (ok) return e; } return null;
}
