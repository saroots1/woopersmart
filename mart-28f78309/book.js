// The pop-up book on the counter. The paper is Paper Sets, folded by its own engine in a hidden frame (../sets/host.js): it hands over every sheet with
// its matrix, and here those sheets are drawn in the shop's light. Opening the book flies the camera in; on the way the real thing fades in over the
// drawing, through the same camera, so there is no seam between the book on the counter and the show inside it.
import * as T from '../vendor/three.module.min.js';
const V3 = T.Vector3, { clamp, lerp, smoothstep: smooth } = T.MathUtils, v = value => ({ value }), io = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

const SHEETV = /* glsl */`
uniform vec2 uSize; uniform mat4 uStage; varying vec2 vP; varying vec3 vW, vS; varying vec3 vN;
void main(){ vP=position.xy*uSize; vec4 s=modelMatrix*vec4(vP,0.,1.); vS=s.xyz; vec4 w=uStage*s; vW=w.xyz; vN=normalize(mat3(uStage)*(mat3(modelMatrix)*vec3(0.,0.,1.))); gl_Position=projectionMatrix*viewMatrix*w; }`;
// Bright printed paper under a warm lamp. uOwn takes it to its own flat colours for the hand-over.
const SHEETF = /* glsl */`
uniform sampler2D t; uniform mat3 uU; uniform vec4 uInk, uBox; uniform float uHas, uBright, uDark, uSheen, uOwn, uDim, uFold, uHinge; uniform vec3 uE, uUnWB, uKey; varying vec2 vP; varying vec3 vW, vS, vN;
vec3 lin(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }
void main(){
  if(abs(vS.x-uBox.x)>uBox.y||vS.y>uBox.z+.5||vS.z>uBox.w) discard; // a pop-up is never bigger than its page
  vec4 c=uInk; if(uHas>.5){ vec2 q=(uU*vec3(vP,1.)).xy; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.) discard; vec4 k=texture2D(t,vec2(q.x,1.-q.y)); c=vec4(k.rgb/max(k.a,.004),k.a*uInk.a); }
  if(uBright>0.){ c.rgb=min(c.rgb*uBright,1.); }
  c.rgb=mix(c.rgb,vec3(.102,.043,.18),uDark);
#ifdef DEEP
  if(c.a<.5) discard; gl_FragColor=vec4(0.,0.,0.,-(viewMatrix*vec4(vW,1.)).z);
#else
  if(c.a<.004) discard; vec3 N=normalize(vN),V=normalize(cameraPosition-vW); if(dot(N,V)<0.) N=-N;
  float up=(uBox.z-vS.y)*uFold, back=(vS.z+uHinge)*uFold; // how high above the page, how far from the fold
  vec3 E=uE*(.50+.34*max(N.y,0.)+.62*max(dot(N,normalize(uKey-vW)),0.)); E*=mix(.70,1.,smoothstep(0.,.05,max(up,0.)+max(N.y,0.)*.2))*mix(.80,1.,smoothstep(-.01,.10,N.y>.5?back:.1));
  vec3 a=lin(c.rgb), lit=a*E*uDim, own=a/1.12*uUnWB; vec3 o=mix(lit,own,uOwn); if(uSheen>-9.){ float d=vP.x/900.-.2-uSheen*.6; o+=.05*exp(-d*d*60.); }
  gl_FragColor=vec4(o/(1.+.6*max(o.r,max(o.g,o.b)))*c.a,c.a);
#endif
}`;
const SHADEF = /* glsl */`varying vec2 vP; varying vec3 vW,vS,vN; uniform vec2 uSize; uniform float uA; void main(){ vec2 q=abs(vP/uSize-.5)*2.; float d=length(max(q-.62,0.)/.38); gl_FragColor=vec4(0.,0.,0.,uA*pow(max(0.,1.-d),1.6)); }`;

/* ---------- the cover, printed here so the book is there from the first look round the shop ---------- */
export function coverArt(w, h, mark) {
  const c = document.createElement('canvas'), k = 1100 / Math.max(w, h); c.width = Math.round(w * k); c.height = Math.round(h * k); const g = c.getContext('2d'), W = c.width, H = c.height, wide = W > H, cx = W / 2, cy = H * (wide ? .56 : .5);
  g.fillStyle = '#ffc41f'; g.fillRect(0, 0, W, H); g.fillStyle = '#ffd75a'; for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, b = a + Math.PI / 26, r = W + H; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.lineTo(cx + Math.cos(b) * r, cy + Math.sin(b) * r); g.fill(); }
  g.fillStyle = 'rgba(226,120,0,.55)'; const st = 17; for (let y = 0, r = 0; y < H + st; y += st / 2, r++) for (let x = r & 1 ? st / 2 : 0; x < W + st; x += st) { const q = clamp(Math.hypot((x - cx) / W, (y - cy) / H) * 1.9 - .55, 0, 1) * st * .5; if (q > .6) { g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); } }
  const die = (t, x, y, s, fill, side, rot = 0) => { g.save(); g.translate(x, y); g.rotate(rot); g.font = `${s}px "Bagel Fat One","Arial Black",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; for (let i = 9; i >= 0; i--) { g.strokeStyle = side; g.lineWidth = s * .17; g.strokeText(t, s * .011 * i, s * .014 * i); } g.strokeStyle = '#fffdf8'; g.lineWidth = s * .09; g.strokeText(t, 0, 0); g.fillStyle = fill; g.fillText(t, 0, 0); g.restore(); };
  const fit = (t, max, s) => { g.font = `${s}px "Bagel Fat One","Arial Black",sans-serif`; const m = g.measureText(t).width; return m > max ? s * max / m : s; }, deep = '#2b1150';
  if (wide) { const s = fit('The Pop-Up Shop', W * .84, H * .38); die('The Pop-Up Shop', cx, H * .45, s, '#f2356f', deep, -.03); }
  else { die('The', cx, H * .19, W * .2, '#fffdf8', deep, -.06); die('Pop-Up', cx, H * .36, fit('Pop-Up', W * .84, W * .4), '#f2356f', deep, -.04); die('Shop', cx, H * .55, fit('Shop', W * .8, W * .42), '#1b8fd6', deep, .03); }
  g.fillStyle = '#fffdf8'; const ph = wide ? H * .17 : W * .15, fs = ph * .52; g.font = `700 ${fs}px "Zen Maru Gothic",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const line = 'Everything in stock, standing up', lines = wide ? [line] : ['Everything in stock,', 'standing up'], pw = Math.min(W * .88, Math.max(...lines.map(l => g.measureText(l).width)) + fs * 1.6), py = wide ? H * .82 : H * .82;
  g.save(); g.translate(cx, py); g.rotate(.012); g.beginPath(); g.roundRect(-pw / 2, -ph * lines.length / 2, pw, ph * lines.length, fs * .35); g.fill(); g.fillStyle = deep; lines.forEach((l, i) => g.fillText(l, 0, (i - (lines.length - 1) / 2) * fs * 1.25)); g.restore();
  if (mark) { const s = wide ? H * .2 : W * .2; g.save(); g.translate(wide ? W * .085 : cx, wide ? H * .82 : H * .7); g.fillStyle = '#fffdf8'; g.beginPath(); g.arc(0, 0, s * .58, 0, 7); g.fill(); g.imageSmoothingEnabled = false; g.drawImage(mark, -s * .42, -s * .42, s * .84, s * .84); g.restore(); }
  g.strokeStyle = '#fffdf8'; g.lineWidth = 10; g.strokeRect(16, 16, W - 32, H - 32); return c;
}

export class Book {
  /* spot: the middle of the fold, on the counter. room: the biggest it may be, in metres */
  constructor({ U, solid, R, scene, spot, yaw, room, dpr, wake }) {
    Object.assign(this, { U, solid, R, spot: new V3(...spot), yaw, room, dpr, wake }); this.root = new T.Group(); this.root.position.copy(this.spot); this.root.rotation.y = yaw; scene.add(this.root);
    this.paper = new T.Scene(); this.paper.matrixWorldAutoUpdate = false; this.stage = v(new T.Matrix4()); this.sheets = new Map(); this.tex = new Map(); this.own = v(0); this.box = v(new T.Vector4()); this.fold = v(1); this.hinge = v(0); this.E = v(new V3(.8, .74, .66)); this.key = v(new V3(-.95, 2.3, -2.4));
    this.geo = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)); this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.state = 'shut'; this.t = 0; this.up = 0; this.pop = 0; this.dive = 0; this.squash = 1; this.thump = 0; this.vt = 0; this.want = false; this.api = null; this.version = -1; this.hover = 0; this.lift = 0;
    this.none = new T.DataTexture(new Uint8Array(4), 1, 1); this.none.needsUpdate = true;
  }
  get ready() { return !!this.api && !this.api.still && this.version === this.api.version; }
  /* paper is this wide and deep: worked out like the frame does it, so the shut book is the right shape before the frame exists */
  static page(W, H) { const m = W / H < .9, eye = H * (m ? .26 : .3), e = H * (m ? .56 : .62), P = H * 1.7, B = H * .81, S = P / (P + B), front = P - e * P / (1.12 * H - eye); return { w: W / S * 1.14, h: Math.max(B + front + 20, (eye + .08 * H) / S + e), P, B, e, eye, F: eye + e }; }
  size(W, H) {
    const p = this.pg = Book.page(W, H); this.W = W; this.H = H; const s = this.s = Math.min(this.room[0] / p.w, this.room[1] / p.h); this.w = p.w * s; this.d = p.h * s; this.up3 = .034;
    const q = new T.Matrix4().makeTranslation(-W / 2, -p.F, p.B), k = new T.Matrix4().makeScale(s, -s, s), up = new T.Matrix4().makeTranslation(0, this.up3 + .001, 0); this.root.updateMatrix(); this.stage.value.copy(this.root.matrix).multiply(up).multiply(k).multiply(q); this.box.value.set(W / 2, p.w / 2, p.F, p.h - p.B + .5); this.fold.value = s; this.hinge.value = p.B;
    this.build();
  }
  build() { // boards and the block of pages
    for (const o of [...this.root.children]) { this.root.remove(o); o.geometry?.dispose(); o.children.forEach(c => c.geometry?.dispose()); } const { w, d, up3 } = this, x = w / 2 + .012, z = d + .012, L = this.level || [104, 96, 84, 34];
    const mk = f => { const m = this.solid(f), a = m.geometry.attributes.aLight.array; for (let i = 0; i < a.length; i++) a[i] = L[i % 4]; return m; }, red = { col: '#f2356f', occ: false, rough: .35 };
    this.root.add(mk(p => { p.box(-x, 0, -.012, x, .007, z, red); p.box(-x, .007, -.014, x, up3 - .001, -.004, red); for (let i = 0, n = 7, y = .007, h = (up3 - .007) / n; i < n; i++, y += h) { const j = .003 * ((i * 5) % 3); p.box(-w / 2 + j, y, 0, w / 2 - j, y + h * .86, d - j, { col: i % 2 ? '#fff6e6' : '#ecdcc4', occ: false, rough: .9, flat: true, skip: 'B' }); } }));
    this.lid = new T.Group(); this.lid.position.set(0, up3 + .002, -.006); this.lid.add(mk(p => { p.box(-x, .001, .0, x, .008, z + .006, { ...red, skip: 'T' }); })); this.root.add(this.lid);
    const g = new T.PlaneGeometry(x * 2, z + .006); g.rotateX(-Math.PI / 2); g.translate(0, .0085, (z + .006) / 2); this.face = this.face || new T.ShaderMaterial({ vertexShader: 'varying vec2 vUv; varying vec3 vW,vN; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `varying vec2 vUv; varying vec3 vW,vN; uniform sampler2D t; uniform vec3 uE,uKey; uniform float uDim,uGlow; void main(){ vec3 N=normalize(vN),V=normalize(cameraPosition-vW); if(!gl_FrontFacing) N=-N; vec3 a=texture2D(t,vUv).rgb; vec3 c=a*uE*(.55+.30*max(N.y,0.)+.5*max(dot(N,normalize(uKey-vW)),0.)); vec3 h=normalize(normalize(uKey-vW)+V); c+=vec3(1.,.9,.75)*pow(max(dot(N,h),0.),60.)*.5; c*=1.+uGlow*.25; c*=uDim; gl_FragColor=vec4(c/(1.+.6*max(c.r,max(c.g,c.b))),-(viewMatrix*vec4(vW,1.)).z); }`, uniforms: { t: v(this.none), uE: this.E, uKey: this.key, uDim: this.U.uDim, uGlow: this.glow = v(0) }, side: T.DoubleSide });
    this.lid.add(new T.Mesh(g, this.face)); this.print();
    const sh = new T.PlaneGeometry(1, 1); sh.translate(.5, .5, 0); this.shade = this.shade || new T.ShaderMaterial({ vertexShader: 'uniform vec2 uSize; varying vec2 vP; varying vec3 vW,vS,vN; void main(){ vP=position.xy*uSize; vW=vS=vN=vec3(0.); gl_Position=projectionMatrix*modelViewMatrix*vec4((position.x-.5)*uSize.x,0.,(position.y-.5)*uSize.y,1.); }', fragmentShader: SHADEF, uniforms: { uSize: v(new T.Vector2()), uA: v(.5) }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.ZeroFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor });
    this.shade.uniforms.uSize.value.set(x * 2 + .16, z + .16); const m = new T.Mesh(sh, this.shade); m.position.set(.006, .0015, d / 2 + .008); m.renderOrder = 1; m.frustumCulled = false; this.root.add(m); this.lid.rotation.x = -this.up * Math.PI / 180;
  }
  print(mark) { if (mark) this.mark = mark; if (!this.w) return; const c = new T.CanvasTexture(coverArt(this.w, this.d, this.mark)); c.colorSpace = T.SRGBColorSpace; c.anisotropy = 8; this.art?.dispose(); this.art = this.face.uniforms.t.value = c; }
  light(E) { this.E.value.set(...E); this.wake(); }

  /* ---------- the paper ---------- */
  copy(key, src) { // a smaller copy, made once: on the counter nothing is ever seen at full size
    let t = this.tex.get(key); if (t) return t; if (this.spent > 5) return null; const t0 = performance.now(), w = src.naturalWidth || src.width, h = src.naturalHeight || src.height, k = Math.min(1, 1180 * this.dpr / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height);
    t = new T.CanvasTexture(c); t.colorSpace = T.NoColorSpace; t.premultiplyAlpha = true; t.anisotropy = 4; this.R.initTexture(t); c.width = c.height = 1; this.tex.set(key, t); this.spent += performance.now() - t0; return t;
  }
  mesh(n, i) {
    const u = { t: v(this.none), uU: v(new T.Matrix3()), uInk: v(new T.Vector4(1, 1, 1, 1)), uHas: v(0), uBright: v(0), uDark: v(0), uSheen: v(-10), uSize: v(new T.Vector2()), uStage: this.stage, uOwn: this.own, uBox: this.box, uFold: this.fold, uHinge: this.hinge, uE: this.E, uKey: this.key, uDim: this.U.uDim, uUnWB: this.U.uUnWB }, base = { vertexShader: SHEETV, uniforms: u, side: n.back ? T.BackSide : T.DoubleSide, transparent: true, depthWrite: false, blending: T.CustomBlending };
    const a = new T.Mesh(this.geo, this.mats(base, false)), b = new T.Mesh(this.geo, this.mats(base, true)); for (const m of [a, b]) { m.matrixAutoUpdate = m.matrixWorldAutoUpdate = m.frustumCulled = false; } this.paper.add(a, b); return { u, a, b };
  }
  mats(base, deep) { return new T.ShaderMaterial(deep ? { ...base, fragmentShader: '#define DEEP\n' + SHEETF, blendSrc: T.ZeroFactor, blendDst: T.OneFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.ZeroFactor } : { ...base, fragmentShader: SHEETF, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }); }
  lay(list) { // put every sheet where the folding engine says it is
    const seen = new Set(), M = new T.Matrix4(), F = this.pg.F, q = this.squash; list.sort((a, b) => a.z - b.z); let order = 0; this.spent = 0; this.missing = 0;
    for (const { n, M: m, page, own } of list) {
      const flat = q < 1 && !page && n.key !== undefined; M.fromArray(m); if (flat) { const e = M.elements; for (const c of [0, 4, 8]) e[c + 1] *= q; e[13] = F + (e[13] - F) * q; }
      const skins = own ? [{ wants: true, key: own, alpha: 1, bright: 0, dark: 0 }] : this.api.skins(n); let set = this.sheets.get(n); if (!set) this.sheets.set(n, set = []); seen.add(n);
      for (let i = 0; i < Math.max(skins.length, set.length); i++) {
        const s = skins[i], o = set[i] || (set[i] = this.mesh(n, i)); if (!s || s.alpha <= .004) { o.a.visible = o.b.visible = false; continue; } let t = null; if (s.wants) { t = own || this.tex.get(s.key) || (s.src && this.copy(s.key, s.src)); if (!t) { this.missing++; o.a.visible = o.b.visible = false; continue; } }
        const u = o.u; u.t.value = t || this.none; u.uHas.value = t ? 1 : 0; if (s.ink) u.uInk.value.set(...s.ink, s.alpha); else u.uInk.value.set(1, 1, 1, s.alpha); if (s.U) u.uU.value.fromArray(s.U); else u.uU.value.set(1 / n.w, 0, 0, 0, 1 / n.h, 0, 0, 0, 1); u.uBright.value = s.bright; u.uDark.value = s.dark; u.uSheen.value = s.sheen ?? -10; u.uSize.value.set(n.w, n.h);
        for (const x of [o.a, o.b]) { x.matrixWorld.copy(M); x.visible = true; } o.b.visible = s.alpha > .9; o.a.renderOrder = 100 + order; o.b.renderOrder = 1000 + order++;
      }
    }
    for (const [n, set] of this.sheets) if (!seen.has(n)) for (const o of set) o.a.visible = o.b.visible = false;
  }
  clear() { for (const set of this.sheets.values()) for (const o of set) { this.paper.remove(o.a, o.b); o.a.material.dispose(); o.b.material.dispose(); } this.sheets.clear(); for (const t of this.tex.values()) t.dispose(); this.tex.clear(); }

  /* ---------- every frame ---------- */
  step(dt, near, budget) {
    const A = this.api, was = this.state; if (A && !A.still && this.dive === 0 && (near || this.version >= 0)) { if (A.version !== this.version) { if (this.state !== 'shut') this.shut(true); if (near && A.work(budget)) { this.clear(); this.version = A.version; const { W, H } = A.G; if (W !== this.W || H !== this.H) this.size(W, H); this.warm = 0; } } else if (!A.printed) A.work(this.state === 'shut' ? 7 : 4); }
    if (this.state === 'shut') { if (this.ready && this.warm < 3) { this.squash = 1; this.lay(this.pose(dt, 1, 90)); if (!this.missing) this.warm++; else if ((this.late = (this.late || 0) + dt) > 3) this.warm = 3; this.lay([]); if (this.warm === 3) this.pose(.001, 0, 90); } else if (this.want && this.ready && (this.rest = (this.rest || 0) - dt) <= 0) { this.state = 'opening'; this.t = 0; } }
    else if (this.state === 'opening') { this.t += dt; const u = clamp(this.t / .95, 0, 1); this.up = 90 * (u < .8 ? io(u / .8) : 1 + .035 * Math.sin((u - .8) / .2 * Math.PI)); this.pop = smoothLin(this.t, .50, 1.95); this.squash = clamp(Math.sin(Math.min(this.up, 90) * Math.PI / 180) ** 1.4, .02, 1); if (this.t > 1.95) this.state = 'open'; if (!this.want) this.shut(); }
    else if (this.state === 'open') { this.up = 90; this.pop = 1; if (!this.want && this.dive === 0) this.shut(); }
    else if (this.state === 'closing') { this.t += dt; const u = clamp(this.t / .62, 0, 1), f = 1 - u * u; this.up = this.from * f; this.squash = Math.min(this.squash, Math.max(.02, Math.sin(this.up * Math.PI / 180) ** 1.4)); if (u >= 1) { this.state = 'shut'; this.up = 0; this.pop = 0; this.rest = .45; this.vt = 1.6; this.drop(); if (this.ready) this.pose(.001, 0, 90); } }
    this.vt += (-this.thump * 420 - this.vt * 15) * dt; this.thump += this.vt * dt; this.lift += ((this.hover && this.state === 'shut' ? 1 : 0) - this.lift) * (1 - Math.exp(-dt * 10)); if (this.glow) this.glow.value = this.hover ? 1 : 0;
    this.lid.rotation.x = -(this.up + this.lift * 9 + Math.max(0, this.thump) * 26) * Math.PI / 180; if (this.state !== 'shut' && this.ready && !this.leaving) this.lay(this.loose ? this.bare(this.up) : this.pose(dt, this.pop, this.up)); else if (was !== 'shut' && this.state === 'shut') this.lay([]);
    return this.state !== 'shut' || Math.abs(this.thump) + Math.abs(this.vt) > .002 || (this.lift > .01 && this.lift < .99) || this.want;
  }
  pose(dt, pop, up) { const l = this.api.pose(dt, pop, up); for (const s of l) s.page = /(^| )(pf|pshade)( |$)/.test(s.n.el.className); return l; }
  /* the pages it was left open at, with everything on them already folded down */
  bare(up) { const l = this.api.bare(up), k = this.loose, out = []; for (const s of l) { const r = this.api.role(s.n); if (r === 'floor' || r === 'back') { s.page = true; s.own = k[r]; if (s.own) out.push(s); } } return out; }
  hold(page) { const mk = src => { if (!src || src.width < 2) return null; const k = Math.min(1, 1100 / src.width), c = document.createElement('canvas'); c.width = src.width * k; c.height = src.height * k; c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); const t = new T.CanvasTexture(c); t.premultiplyAlpha = true; t.colorSpace = T.NoColorSpace; this.R.initTexture(t); return t; }; this.drop(); this.loose = { floor: mk(page.floor), back: mk(page.back) }; }
  drop() { this.loose?.floor?.dispose(); this.loose?.back?.dispose(); this.loose = null; }
  shut(now) { if (this.state === 'shut') return; this.from = this.up; this.state = 'closing'; this.t = now ? 9 : 0; }

  /* ---------- the way in ---------- */
  /* where the frame's own camera stands, and its lens: the last frame of the dive is exactly the first frame inside */
  goal(vw, vh) { const { P, eye } = this.pg, W = this.W, m = this.stage.value, p = new V3(W / 2, eye, P).applyMatrix4(m), q = new T.Quaternion().setFromEuler(new T.Euler(0, this.yaw, 0)); return { p, q, lens: [2 * P / vw, 2 * P / vh, 1 - W / vw, -(1 - 2 * eye / vh)] }; }
  aim(cam, vw, vh, k) { this.box.value.y = this.pg.w / 2 * (1 + .1 * smooth(k, .3, .55)); // k 0: wherever the walk has put the camera. 1: inside
    const g = this.goal(vw, vh), e = cam.projectionMatrix.elements, a = [e[0], e[5], e[8], e[9]], b = clamp(k, 0, 1), y = Math.sin(b * Math.PI) * .10; cam.position.lerp(g.p, b); cam.position.y += y * (1 - b); cam.quaternion.slerp(g.q, smooth(b, 0, .9)); cam.updateMatrixWorld(); [0, 5, 8, 9].forEach((i, j) => { e[i] = lerp(a[j], g.lens[j], b); }); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  /* the shop's camera, said the way the folding engine says it: from the book's own space to pixels on the page */
  through(cam, vw, vh) { const e = new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(this.stage.value).elements, o = new Array(16); for (let c = 0; c < 16; c += 4) { const w = e[c + 3]; o[c] = vw / 2 * (e[c] + w); o[c + 1] = vh / 2 * (w - e[c + 1]); o[c + 2] = 0; o[c + 3] = w; } return o; }
  hit(ray) { // the shut book, or the open page and whatever stands on it
    const m = new T.Matrix4().copy(this.root.matrixWorld).invert(), o = ray.origin.clone().applyMatrix4(m), d = ray.direction.clone().transformDirection(m), hi = this.up > 40 ? this.d : .06; let a = 0, b = 99; for (const [k, l, h] of [['x', -this.w / 2, this.w / 2], ['y', 0, hi], ['z', -.02, this.d + .02]]) { let p = (l - o[k]) / d[k], q = (h - o[k]) / d[k]; if (p > q) [p, q] = [q, p]; a = Math.max(a, p); b = Math.min(b, q); } return a < b ? a : 0;
  }
}
const smoothLin = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
