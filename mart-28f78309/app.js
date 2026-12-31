import { backButton } from './back.js';
import { arrange, buildList, takeHooks, todaysPick } from './list.js';
import { reading, keep, quietly, holdListOnResize, holdOver } from './place.js';
import { breathe, tick } from './breathe.js';
import { door } from './door.js';
import { outback } from './outback.js';
import { news, words, fromBox, shelf } from './fresh.js';
import { oneThing, wanted } from './one.js';
import { earlyCard } from './early.js';
import { keepAnEye } from './keep.js';
import { wishList } from './wish.js';
import { parcelPanel, brownPaper } from './panel.js';
import { picks } from './parcel.js';
import { dayOf } from './today.js';
import { wrappedParcel } from './wrapped.js';
import { seasonOf } from './season.js';
const W = window.WOOPER || { products: [] }, stock = W.products, root = document.documentElement; // index.html has already put gl, still or nogl on the root
const wish = wishList({ stock, hold: holdOver }); // a wish list sent as a link, see wish.js
const fresh = news(stock, shelf(), Date.now(), location.search), newsLink = document.querySelector('#hello .news'); // what came in since they were last here
buildList(stock, fresh.ids, fresh.sample ? 'Example' : 'New');
if (fresh.ids.size) { newsLink.textContent = words(fresh); newsLink.hidden = false; document.getElementById('count').append(' ' + words(fresh)); }
const watched = keepAnEye({ stock, store: shelf(), hold: holdOver, tell: (things, card) => wish.marked(things, card) }); // see keep.js
if (watched && !fresh.sample && !fresh.ids.size) { newsLink.textContent = watched; newsLink.href = '#watched'; newsLink.hidden = false; } // a delivery keeps the place
let daily; try { daily = picks(stock)(dayOf(new Date())); } catch (e) { console.error(e); } // one pick for this visit: the line, the ticket and ?today
todaysPick(daily);
try { parcelPanel({ stock, store: shelf(), hold: holdOver }); } catch (e) { console.error(e); } // a game that fails must not take the shop with it
try { arrange(holdOver); } catch (e) { console.error(e); } // the shelves first on a phone
try { wish.arrive(); } catch (e) { console.error(e); } // after everything else in the list is in place
if (/^#shelf-/.test(location.hash) && scrollY < 10) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });

const reduced = root.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches, slot = document.getElementById('stage'), canvas = window.martStage?.[0] || slot; if (canvas !== slot) { canvas.id = 'stage'; canvas.setAttribute('aria-hidden', 'true'); slot.replaceWith(canvas); }
let stopShop = () => {};
const back = backButton({ busy: () => door.wanted || door.pond }); door.push = back.over; // Back puts down what is in the hand, see back.js
function plain() { // the still picture and the list, without moving whatever is being read
  if (plain.done) return; plain.done = true; stopShop(); door.shop = null; const kept = ['inbook', 'nobook', 'nopond'].filter(c => root.classList.contains(c)); window.martPlain(); root.classList.add(...kept); if (door.wanted && !door.inside && door.api) door.ask(); // half way in when the shop went: step back out
  holdListOnResize(); const hello = document.getElementById('hello'); hello.style.opacity = ''; hello.inert = false;
  plain.after?.();
}
const one = oneThing({ stock, walking: () => root.classList.contains('gl') && !reduced, busy: () => door.wanted || door.pond }); plain.after = () => one.go(); // a link to one thing, see one.js
{ const then = plain.after; plain.after = () => { wish.plain(); then(); }; } // a wish list's window goes with the 3D shop, see wish.js
try { one.early(earlyCard({ close: () => one.forget(), asks: p => brownPaper?.ask(p) })); } catch (e) { console.error(e); } // price and Buy before the shop is built
one.daily(daily?.id); // ?today, before anything below puts the address right
if (!root.classList.contains('gl') || !stock.length) plain(); else { if (reduced) holdListOnResize(); tick().then(start).catch(e => { console.error(e); plain(); door.arrive(); }); }
if (!stock.length) document.documentElement.classList.add('nobook'); else if (!root.classList.contains('gl') || reduced) door.arrive();
one.ask(location.hash);
try { wrappedParcel({ stock, one, door }); } catch (e) { console.error(e); } // a parcel somebody sent, see wrapped.js
if (!stock.length) root.classList.add('nopond'); else outback.arrive(); // the pond needs no 3D shop

const mark = n => performance.mark('mart ' + n);
async function start() { mark('start');
  const [T, S, WL, PR, ST, BK, DL, PA] = await Promise.all([import('../vendor/three.module.min.js'), import('./shaders.js'), import('./world.js'), import('./prints.js'), import('./stock.js'), import('./book.js'), import('./delivery.js'), import('./paper.js')]); mark('imports'); await breathe();
  const V3 = T.Vector3, { clamp, lerp, smoothstep: smooth } = T.MathUtils;
  const phone = Math.min(innerWidth, innerHeight) < 620 || matchMedia('(pointer: coarse)').matches;
  const today = window.__martDay ? new Date(window.__martDay) : new Date(), season = seasonOf(today, location.search);
  let lettered = false; const fonts = Promise.race([Promise.all(['40px "Bagel Fat One"', '700 20px "Zen Maru Gothic"', '500 20px "Zen Maru Gothic"', '40px "Yusei Magic"'].map(f => document.fonts.load(f, 'Aé$1'))).then(() => { lettered = true; }), new Promise(r => setTimeout(r, 1800))]).catch(() => 0);

  { // The graphics process is still starting up. Ask it to say when it is ready instead of standing there waiting.
    const gl = window.martStage?.[1]; if (gl?.getExtension('KHR_parallel_shader_compile')) { const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); for (let i = 0; i < 90 && gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED; i++) await new Promise(r => setTimeout(r, 12)); gl.deleteSync(f); } mark('gpu up'); }
  if (door.linked && !reduced) setTimeout(() => door.load(), 600); // they came for the book: fetch it while the shop goes up
  const R = new T.WebGLRenderer({ canvas, context: window.martStage?.[1], antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
  R.autoClear = false; R.outputColorSpace = T.LinearSRGBColorSpace; R.toneMapping = T.NoToneMapping;
  let dead = false, held = null; const workers = []; // `held` is up here because put() may be asked before the shop is built
  stopShop = () => { dead = true; workers.forEach(k => k.terminate()); };
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!dead) { put(); plain(); door.arrive(); } });
  if (window.martStage?.[1]?.isContextLost()) throw new Error('the 3D picture went before the shop was listening');

  const v = value => ({ value });
  const U = { uLm: v(null), uLmB: v(null), uMix: v(0), uPrint: v(null), uNoise: v(null), uEnvIn: v(null), uEnvOut: v(null), uSky: v(new T.Color(.50, .53, .95)), uFog: v(new T.Color(.30, .205, .36)), uLamp: v(0), uSign: v(0), uTime: v(0), uEnvOn: v(0), uDim: v(1), uOpen: v(0), uHaze: v(13),
    uSpot: v(new T.Vector4(2.1, 1.5, ST.CASE_Z, 0)), uCar: v(new T.Vector4(-99, 0, 1, 0)), uRefl: v(null), uReflM: v(new T.Matrix4()), uReflOn: v(1), uDrops: v(Array.from({ length: 8 }, () => new T.Vector4(0, 0, 9, 0))), uUnWB: v(new V3(1, 1, 1)), uSticker: v(new T.Vector4()) };
  const mat = (frag, extra = {}, u = {}) => new T.ShaderMaterial({ vertexShader: S.VERT, fragmentShader: frag, uniforms: { ...U, ...u }, ...extra });
  const mShop = mat(S.SHOP), mGround = mat(S.GROUND), noA = { blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, transparent: true, depthWrite: false };
  const mGlass = mat(S.GLASS, { ...noA, side: T.DoubleSide });
  const glowMat = new T.ShaderMaterial({ vertexShader: S.GLOWV, fragmentShader: S.GLOWF, uniforms: U, ...noA, blendDst: T.OneFactor }), skyMat = new T.ShaderMaterial({ vertexShader: S.SKYV, fragmentShader: S.SKYF, uniforms: U, side: T.BackSide, depthWrite: false });
  const tri = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)).setAttribute('uv', new T.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2))); tri.frustumCulled = false; const flat = new T.Scene(); flat.add(tri); const flatCam = new T.Camera();
  const pass = (f, u, d) => new T.ShaderMaterial({ vertexShader: S.QUADV, fragmentShader: f, uniforms: Object.fromEntries(Object.entries(u).map(([k, x]) => [k, { value: x }])), depthTest: false, depthWrite: false, defines: d || {} }), v2 = () => new T.Vector2();
  const pCoc = pass(S.COC, { t: null, uFocus: 5, uAper: .5, px: v2() }), pBok = [20, phone ? 26 : 42].map(TAPS => pass(S.BOKEH, { t: null, px: v2(), uMax: 9 }, { TAPS })), pDown = pass(S.DOWN, { t: null, px: v2(), uKnee: 0 }), pUp = pass(S.UP, { t: null, px: v2(), uKnee: 0 }), pFin = pass(S.FINAL, { t: null, tb: null, tg: null, px: v2(), uTime: 0, uFocus: 5, uAper: .5, uExp: 1.12, uAspect: 1, uDof: 1, uWB: new V3(1, 1, 1) });
  pUp.blending = T.CustomBlending; pUp.blendSrc = pUp.blendDst = T.OneFactor; pUp.transparent = true;
  // Shaders start compiling now, next to everything else that has to happen.
  const recipes = [mShop, mat(S.STOCK), mGround, skyMat, mGlass, glowMat, pFin, pCoc, ...pBok, pDown, pUp], ask = m => R.compileAsync(new T.Mesh(tri.geometry, m), flatCam).catch(() => 0);
  // Firefox cannot say when a shader is done, and any question waits for everything sent before it. So there they go over one at a time, with room to finish.
  const oneByOne = async () => { const gl = R.getContext(); for (const set of [[0], [1], [2], [3, 4, 5, 6], [7, 8, 9, 10, 11]]) { for (const i of set) ask(recipes[i]); gl.flush(); await new Promise(r => setTimeout(r, 190)); for (const i of set) { const q = R.properties.get(recipes[i]).currentProgram?.program; if (q) gl.getProgramParameter(q, gl.LINK_STATUS); } } };
  const linking = R.extensions.has('KHR_parallel_shader_compile') ? recipes.map(ask) : [oneByOne().catch(() => 0)]; mark('compile asked');
  // Workers take a moment to start, so they start first too.
  const crew = Array.from({ length: Math.max(1, Math.min(phone ? 3 : navigator.hardwareConcurrency >= 12 ? 6 : 4, (navigator.hardwareConcurrency || 4) - 2)) }, () => { const k = new Worker(new URL('./bake.js', import.meta.url)); k.onerror = e => console.error('bake', e.message); workers.push(k); return k; });
  const noise = new Promise(ok => { crew[0].onmessage = ({ data }) => { const t = new T.DataTexture(data.noise, 512, 512, T.RGFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; U.uNoise.value = t; ok(); }; crew[0].postMessage({ noise: 512 }); }); await breathe();

  /* ---------- the shop and what's in it ---------- */
  const wished = wish.hung(), sheet = PR.makeSheet(stock, wished.length > 0), plan = ST.planStock(stock, wished), w = new WL.World(phone ? .72 : 1);
  mark('sheet'); const built = await WL.buildShop(w, sheet.uv, { season, delivery: fresh.ids.size > 0 && !reduced, today: !!brownPaper && !reduced }); mark('built'); const { places, un } = await ST.stockShop(w, sheet.uv, plan, phone); for (const q of places) { await breathe(); ST.productPart(w, q); } mark('stocked'); await w.pack(); mark('packed'); await breathe();

  // Two lightmaps, so any change of light can be a fade: uLm is what you see, uLmB is what is coming.
  const lmW = w.lmW, lmH = w.lmH, lmTexOf = data => { const t = new T.DataTexture(data, lmW, lmH, T.RGBAFormat); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return t; };
  const lmA = new Uint8Array(lmW * lmH * 4), lmB = new Uint8Array(lmW * lmH * 4); for (let i = 3; i < lmA.length; i += 4) lmA[i] = lmB[i] = 88;
  let texA = lmTexOf(lmA), texB = lmTexOf(lmB); const base0 = { data: null };
  const print = new T.CanvasTexture(sheet.canvas); print.colorSpace = T.SRGBColorSpace; print.anisotropy = 8; print.premultiplyAlpha = true;
  let painting = Promise.resolve(); const repaint = () => painting = painting.then(async () => { await sheet.paint(); await breathe(); print.needsUpdate = true; if (lettered && sheet.art.mark) { R.initTexture(print); sheet.canvas.width = sheet.canvas.height = 1; painting = new Promise(() => {}); } wake(); }); // once it is final the drawing itself (18 MB) can go
  const mk = new Image(), marked = new Promise(ok => { mk.onload = () => { sheet.art.mark = mk; ok(); }; mk.onerror = ok; }); mk.src = 'mark.svg';
  U.uLm.value = texA; U.uLmB.value = texB; U.uPrint.value = print; U.uSticker.value.set(...sheet.uv.mark);
  const cubeRT = () => new T.WebGLCubeRenderTarget(phone ? 64 : 128, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), cubeIn = cubeRT(), cubeOut = cubeRT();
  /* ---------- light, worked out in workers ---------- */
  const lampsOn = { t: -1 }, mix = { on: false, t: 0, len: 1, final: false }; let passes = 0, envDue = 0;
  const writeFace = (dst, id, d) => { const f = w.live[id]; for (let r = 0; r < f.nv; r++) dst.set(d.subarray(r * f.nu * 4, (r + 1) * f.nu * 4), ((f.y + r) * lmW + f.x) * 4); };
  const coming = () => texB.image.data, showing = () => texA.image.data;
  function fade(len) { texB.needsUpdate = true; mix.on = true; mix.t = 0; mix.len = reduced ? .001 : len; wake(); }
  function settle() { // the new light becomes the light
    [texA, texB] = [texB, texA]; U.uLm.value = texA; U.uLmB.value = texB; U.uMix.value = 0; mix.on = false;
    if (mix.final) { mix.final = false; for (const p of w.parts) { const g = p.mesh3?.geometry; if (g?.attributes.aLightB) { g.attributes.aLight.array.set(g.attributes.aLightB.array); g.attributes.aLight.needsUpdate = true; } } base0.data = showing().slice(); envDue = 1; relight(); }
  }
  const verts = (id, d, both) => { const p = w.points[-1 - id], g = p.part.mesh3.geometry.attributes; for (const a of both ? [g.aLight, g.aLightB] : [g.aLightB]) { a.array.set(d, p.vs * 4); a.needsUpdate = true; } };
  const stats = window.__bake = { texels: w.texels, boxes: w.boxes.length, H: lmH, t0: performance.now(), log: [] };
  let mail = []; // answers that arrive before there are meshes to put them on
  { const all = w.jobs(), n = crew.length, lists = Array.from({ length: n }, () => ({ jobs: [], cost: 0 })); all.sort((a, b) => a.prio - b.prio || b.cost - a.cost).forEach(j => { const l = lists.reduce((m, q) => q.cost < m.cost ? q : m); l.jobs.push(j); l.cost += j.cost; });
    const boxes = new Float32Array(w.boxes.flatMap(b => b.slice(0, 6))), albedo = new Float32Array(w.boxes.flatMap(b => b.slice(6))), lights = new Float32Array(w.lights.flat()), done = [0, 0];
    lists.forEach((l, i) => { const k = crew[i]; (i ? Promise.resolve() : noise).then(() => { k.onmessage = hear; }); setTimeout(() => k.postMessage({ boxes, albedo, lights, seed: 77 + i * 991, jobs: l.jobs, passes: phone ? [[1, 4], [4, 22]] : [[1, 4], [4, 28]] }), i * 30);
      const hear = e => { if (e.data.noise) return; if (mail) mail.push([read, e]); else read(e); }, read = ({ data }) => {
        if (dead) return; if (data.relight !== undefined) return gotRelight(data);
        if (data.batch) for (const [id, d] of data.batch) { if (id >= 0) { writeFace(coming(), id, d); if (!data.k) writeFace(showing(), id, d); } else verts(id, d, !data.k); }
        if (data.pass && ++done[data.pass - 1] === n) { passes = data.pass; stats.log.push(Math.round(performance.now() - stats.t0)); mark('pass ' + passes); if (passes === 1) { texA.needsUpdate = texB.needsUpdate = true; envDue = 1; lampsOn.t = 0; } else { mix.final = true; fade(2.6); root.dataset.baked = '1'; } }
        wake(); }; }); }
  mark('bake sent'); await breathe();
  const scene = new T.Scene(), hand = new T.Scene(), nodes = {}, products = [];
  // The side walls hang on hinges at the back corners. They only open in the last shot.
  const HX = 2.775, HZ = -6, hinges = Object.fromEntries([['L', -1], ['R', 1]].map(([k, s]) => { const pivot = new T.Group(), inner = new T.Group(); pivot.position.set(s * HX, 0, HZ); inner.position.set(-s * HX, 0, -HZ); pivot.add(inner); scene.add(pivot); return [k, { s, pivot, inner, at: pivot.position.clone() }]; }));
  const sideOf = { shellL: 'L', pokemon: 'L', tagsL: 'L', shellR: 'R', more: 'R', tagsR: 'R', case: 'R', velvet: 'R', velvetL1: 'L', velvetL2: 'L' }, home = name => sideOf[name] ? hinges[sideOf[name]].inner : scene;
  const bySpot = new Map(places.map(q => [q.part, q])), white = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
  for (const p of w.parts) {
    await breathe(); const q = bySpot.get(p); if (!p.n) continue;
    if (q) {
      const pal = q.p.palette || ['#d8c7c7', '#d8c7c7'], u = { map: v(white), uSpine: v(white), uHand: v(0), uHover: v(0), uReady: v(0), uSweep: v(-2), uTagUv: v(new T.Vector4(...sheet.uv.tags[q.i])), uPal: v(new T.Color(pal[1] || pal[0])) };
      const mesh = p.build(mat(S.STOCK, {}, u)); mesh.position.fromArray(q.pos); mesh.rotation.y = q.yaw; mesh.frustumCulled = true; mesh.geometry.computeBoundingSphere(); scene.add(mesh); if (q.fFront) mesh.visible = false;
      products.push({ q, mesh, u, t: 0, vt: 0, to: 0, home: new V3(...q.pos), homeQ: mesh.quaternion.clone(), yaw: 0, pitch: 0, vy: 0, vp: 0, hover: 0, box: 0, bv: 0, out: false, sq: 0, vsq: 0, roll: 0, vr: 0, heavy: smooth(q.w * q.h * (1 + q.d), .10, .62), half: new V3(q.w / 2, q.h / 2, Math.max(q.d / 2, .05)) });
    } else { const m = p.build(p.name === 'ground' || p.name === 'floor' ? mGround : mShop); nodes[p.name] = m; home(p.name).add(m); }
  }
  for (const m of Object.values(nodes)) { const g = m.geometry; g.setAttribute('aLightB', g.attributes.aLight.clone()); } for (const o of products) o.mesh.geometry.setAttribute('aLightB', o.mesh.geometry.attributes.aLight.clone());
  nodes.bell.position.set(1.4, 2.14, -.42); nodes.ding.position.fromArray(built.ding); mark('parts'); await breathe();
  // glass: window, door, case
  const gw = { faces: [], lights: [], points: [], boxes: [], occ() { return -1; }, lmW: 1, lmH: 1 };
  const small = (make, material) => { const p = new WL.Part(gw, 'bit', 0); make(p); p.fs.forEach(f => { f.x = f.y = 0; f.nu = f.nv = 2; }); const m = p.build(material); m.geometry.attributes.aLm.array.fill(-1); m.geometry.setAttribute('aLightB', m.geometry.attributes.aLight); return m; };
  const pane = (o, u, vv, rain) => { const m = small(p => p.face(o, u, vv, { mat: rain }), mGlass); m.renderOrder = 5; return m; };
  scene.add(pane([-2.54, .62, -.07], [2.93, 0, 0], [0, 1.68, 0], 1)); nodes.door.add(pane([.92, 1.03, -.24], [.96, 0, 0], [0, 1.15, 0], 1), pane([.92, .3, -.24], [.96, 0, 0], [0, .68, 0], 1));
  if (un.case) { const { X, Z, y, top, hw, hd } = un.case; hinges.R.inner.add(pane([X - hd, y, Z - hw], [0, 0, hw * 2], [0, top - y, 0], 0), pane([X - hd, y, Z + hw], [hd * 2, 0, 0], [0, top - y, 0], 0), pane([X + hd, y, Z - hw], [-hd * 2, 0, 0], [0, top - y, 0], 0)); U.uSpot.value.set(X - .15, 1.5, Z, 0); }
  // glows
  for (const key of ['roof', 'L', 'R', '*']) {
    const gs = w.glows.filter(g => (g.part === 'roof' ? 'roof' : sideOf[g.part] || '*') === key); if (!gs.length) continue; const g = new T.BufferGeometry(), a = { position: [], uv: [], aC: [], aS: [] }, ix = [];
    gs.forEach((o, i) => { for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { a.position.push(...o.p); a.uv.push(x, y); a.aC.push(...o.col, o.a); a.aS.push(o.size, o.sign); } const k = i * 4; ix.push(k, k + 1, k + 2, k, k + 2, k + 3); });
    for (const [k, n] of [['position', 3], ['uv', 2], ['aC', 4], ['aS', 2]]) g.setAttribute(k, new T.Float32BufferAttribute(a[k], n)); g.setIndex(ix); const m = new T.Mesh(g, glowMat); m.frustumCulled = false; m.renderOrder = 8; (key === 'roof' ? nodes.roof : key === '*' ? scene : hinges[key].inner).add(m);
  }
  const sky = new T.Mesh(new T.SphereGeometry(1, 32, 20), skyMat); sky.frustumCulled = false; sky.renderOrder = 2; scene.add(sky);
  // the clock over the window keeps the visitor's own time
  const hands = [[.085, .016], [.125, .010]].map(([l, t], i) => { const m = small(p => p.box(-t / 2, -.015, -.004 - i * .004, t / 2, l, -i * .004, { col: WL.C.tealD, occ: false, flat: true }), mShop); m.geometry.attributes.aLight.array.fill(70); m.position.fromArray(built.clock); scene.add(m); return m; });
  // the pop-up book on the counter
  const book = new BK.Book({ U, R, scene, spot: built.book, yaw: .05, room: [.93, .475], dpr: Math.min(1.5, devicePixelRatio || 1), wake: () => wake(), solid: make => small(make, mShop) }); marked.then(() => { if (sheet.art.mark) book.mark = sheet.art.mark; });
  const crate = built.box && new DL.Delivery({ at: built.box, node: nodes.delivery, solid: make => small(make, mShop) }); // the delivery box, when something new came in
  const paper = built.today && new PA.Paper({ at: built.today, node: nodes.today, solid: make => small(make, mShop), tag: sheet.uv.tag }); // today's parcel, when there is a game
  // drips off the awning
  const dripMat = new T.ShaderMaterial({ vertexShader: 'varying vec3 n; void main(){ n=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 n; uniform float uLamp; void main(){ gl_FragColor=vec4(vec3(1.,.72,.5)*(.22+.55*uLamp*max(0.,n.y*.5+.5)),8.); }', uniforms: U }), dripGeo = new T.SphereGeometry(.012, 8, 6);
  const drips = U.uDrops.value.map((vec, i) => { const m = new T.Mesh(dripGeo, dripMat); m.visible = false; scene.add(m); return { m, v: vec, wait: .4 + i * .37, y: 0, vy: 0, grow: 0, state: 0 }; });

  // Lift something off a shelf and its shadow has to go too: light the faces around it again, without it.
  const lit = new Map(); let turn = 0, lastDark = null;
  function askRelight(o) {
    if (!base0.data || lit.has(o)) return; lit.set(o, { need: 0, faces: [] }); const [x, y, z] = o.q.pos, r = Math.max(o.q.w, o.q.d) / 2 + .42, up = o.q.h / 2 + .4, jobs = [];
    w.live.forEach((f, id) => { if (f.part === o.q.part || f.part.name === 'ground') return; const lo = i => f.o[i] + Math.min(0, f.u[i]) + Math.min(0, f.v[i]), hi = i => f.o[i] + Math.max(0, f.u[i]) + Math.max(0, f.v[i]); if (lo(0) > x + r || hi(0) < x - r || lo(1) > y + up || hi(1) < y - up || lo(2) > z + r || hi(2) < z - r) return; jobs.push({ id, o: f.o, u: f.u, v: f.v, n: f.n, nu: f.nu, nv: f.nv, self: f.self ?? -1, cost: f.nu * f.nv }); });
    jobs.sort((a, b) => b.cost - a.cost); const share = workers.map(() => ({ jobs: [], cost: 0 })); jobs.forEach(j => { const s = share.reduce((m, q) => q.cost < m.cost ? q : m); s.jobs.push(j); s.cost += j.cost; }); const L = lit.get(o); share.forEach((s, i) => { if (!s.jobs.length) return; L.need++; workers[i].postMessage({ relight: products.indexOf(o), skip: o.q.self, jobs: s.jobs }); });
  }
  function gotRelight({ relight: i, batch }) { const L = lit.get(products[i]); L.faces.push(...batch); if (--L.need === 0) { L.ready = true; relight(); } }
  function relight() { // make the light match whatever is off the shelf right now
    if (!base0.data || mix.on) return; const o = held, L = o && lit.get(o), want = L?.ready ? o : null; if (want === lastDark) return; if (o && !L?.ready && !lastDark) return;
    const d = coming(); d.set(base0.data); if (want) for (const [id, px] of L.faces) writeFace(d, id, px); lastDark = want; fade(.45);
  }

  /* ---------- pictures ---------- */
  const loader = new T.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' }), base = '';
  const grab = src => new Promise((ok, no) => loader.load(base + src, b => { const t = new T.Texture(b); t.flipY = false; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.needsUpdate = true; ok(t); }, undefined, no));
  const pic = async (src, failed) => { for (let i = 0; ; i++) try { return await grab(src + (i ? '?r' + i : '')); } catch (e) { failed?.(); if (i > 3) throw e; await new Promise(r => setTimeout(r, 400 * 2 ** i)); } };
  const foot = o => { const { w: fw, h } = o.q, a = Math.min(fw * .7, .4); if (o.q.spin) return; const m = small(p => p.box(-a / 2, -h / 2 - .002, -.07, a / 2, -h / 2 + .012, .07, { col: '#ffeedd', occ: false, flat: true }), mShop); const L = m.geometry.attributes.aLight.array; for (let i = 0; i < L.length; i++) L[i] = [92, 84, 76, 50][i % 4]; o.mesh.add(m); };
  // No picture: a plain printed box with the name on it, so there is never a hole on the shelf or in the hand.
  function plainBox(o) {
    if (o.plain || o.u.uReady.value || dead) return; o.plain = true; const c = new T.CanvasTexture(sheet.plain(o.q.p)); c.colorSpace = T.SRGBColorSpace; c.anisotropy = 8; o.u.map.value = c; o.u.uReady.value = 1;
    if (o.q.p.kind !== 'box' && o.q.p.kind !== 'photo') { const { w: a, h, d } = o.q, D = Math.max(d, .1), x = a / 2, y = h / 2, z = D / 2, col = (o.q.p.palette || ['#ef8b9d'])[0], g = small(p => { p.face([-x, -y, z], [a, 0, 0], [0, h, 0], { mat: 0 }); p.face([x, -y, z], [0, 0, -D], [0, h, 0], { mat: 1, col, uv: [.98, 0, .98, 1] }); p.face([-x, -y, -z], [0, 0, D], [0, h, 0], { mat: 1, col, uv: [.02, 0, .02, 1] }); p.face([-x, y, z], [a, 0, 0], [0, 0, -D], { mat: 1, col, uv: [0, .98, 1, .98] }); p.face([x, -y, -z], [-a, 0, 0], [0, h, 0], { mat: 2, p: 1, col }); }, o.mesh.material).geometry; const L = g.attributes.aLight.array; for (let i = 0; i < L.length; i++) L[i] = [118, 110, 100, 60][i % 4]; o.was = o.mesh.geometry; o.mesh.geometry = g; g.computeBoundingSphere(); }
    o.mesh.visible = true; wake();
  }
  // Pictures go up once the graphics process has finished with the shaders, or every upload would stand in that queue.
  const clear = Promise.all(linking);
  const loadOne = async o => {
    const p = o.q.p, late = setTimeout(() => plainBox(o), 6000);
    try {
      const t = await pic((p.front || p.cut).src, () => plainBox(o)); await clear; if (dead) return; clearTimeout(late); await breathe(); if (o.was) { o.mesh.geometry.dispose(); o.mesh.geometry = o.was; }
      if (o.q.fFront) { const b = t.image, c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d'); g.translate(0, b.height); g.scale(1, -1); g.drawImage(b, 0, 0); await breathe(); const geo = ST.standeeGeometry(o.q, c, { W: lmW, H: lmH }); geo.setAttribute('aLightB', geo.attributes.aLight); o.mesh.geometry.dispose(); o.mesh.geometry = geo; geo.computeBoundingSphere(); foot(o); }
      if (p.spine) o.u.uSpine.value = await pic(p.spine.src).catch(() => { const c = new T.Color((p.edge || ['#ddd'])[0]), d = new T.DataTexture(new Uint8Array([c.r * 255, c.g * 255, c.b * 255, 255]), 1, 1); d.needsUpdate = true; return d; }); await breathe(); R.initTexture(t); t.image.close?.(); o.u.map.value = t; o.u.uReady.value = 1; o.mesh.visible = true; envDue = Math.max(envDue, .4); wake();
    } catch (e) { clearTimeout(late); plainBox(o); console.warn('picture missing', p.cut?.src); }
  };
  { const rank = { window: 0, pokemon: 1, tcg: 2, case: 2, more: 3 }, first = one.coming() || wanted(location.hash), turnOf = o => o.q.p.id === first ? -1 : rank[o.q.zone] ?? 4, queue = [...products].sort((a, b) => turnOf(a) - turnOf(b)); Promise.all([0, 1, 2].map(async () => { while (queue.length) await loadOne(queue.shift()); })).then(() => { root.dataset.pics = '1'; wake(); }); }

  /* ---------- camera ---------- */
  const cam = new T.PerspectiveCamera(35, 1, .05, 90), shots = [], shot = (id, len, p, t, need, o = {}) => shots.push({ id, len, p: new V3(...p), t: new V3(...t), need, ap: o.ap ?? .5, hush: o.hush || 0, row: o.row });
  const walk = document.getElementById('walk'), hello = document.getElementById('hello'); let vw = 0, vh = 0, tall = false, starts = [], total = 1, unit = 9; const isTall = matchMedia('(max-aspect-ratio:17/20)'), TAIL = 145; // the walk's height lives in style.css
  const at = id => starts[shots.findIndex(s => s.id === id)] ?? 0, has = id => shots.some(s => s.id === id);
  // On phones the stops are made from the products: whole things, in groups that fit the width, never a piece of bare wall.
  const spans = (zone, along) => places.filter(q => q.zone === zone).map(q => { const c = along(q.pos), h = Math.max(q.w, .39) / 2; return [c - h, c + h]; }).sort((a, b) => a[0] - b[0]);
  const groups = (items, W) => { const out = []; for (const s of items) { const g = out.at(-1); if (g && Math.max(g[1], s[1]) - g[0] <= W) g[1] = Math.max(g[1], s[1]); else out.push([...s]); } return out; };
  function direct() {
    shots.length = 0; const P = tall, c = un.case;
    if (P) shot('street', 80, [-1.0, 1.15, 11.5], [.05, 2.55, 0], [6.3, 7], { ap: .35 }); else shot('street', 90, [-4.9, .8, 12.4], [-1.8, 2.06, 0], [10.3, 6.2], { ap: .4 });
    const win = places.filter(q => q.zone === 'window').sort((a, b) => a.pos[0] - b.pos[0]);
    if (P && win.length) { const row = { items: spans('window', p => p[0]), axis: 0 }; groups(row.items, 1.3).forEach(([a, b], i) => { const c = (a + b) / 2; shot('window' + i, 45, [c * .9 - .1, 1.36, 2.6], [c, 1.28, -.4], [Math.max(1.2, b - a + .2), 1.6], { ap: .45, row }); }); }
    else shot('window', 75, [-2.1, 1.3, 3.7], [-1.0, 1.32, -.3], P ? [2, 2] : [3.4, 1.95]);
    if (P) shot('step', 42, [1.42, 1.5, 3.0], [1.1, 1.46, -.6], [1.6, 3]); else shot('step', 60, [.95, 1.42, 3.0], [1.32, 1.42, -.6], [2.4, 2.12], { ap: .45 });
    if (!P) shot('in', 65, [1.75, 1.72, -.62], [-.75, 1.12, -4.4], [6.4, 3.9], { ap: .25 });
    const bookShot = () => { const [bx, by, bz] = built.book; if (P) shot('book', 62, [bx + .13, by + .80, bz + 1.72], [bx + .005, by + .195, bz + .2], [.37, .91], { ap: .35 }); else shot('book', 80, [bx + .42, by + .74, bz + 1.72], [bx + .05, by + .245, bz + .12], [1.34, .80], { ap: .4 }); };
    // along a wall unit: n stops, close enough on phones for the stock to fill the width
    const along = (id, u, need, len, y0, lead, far) => {
      if (P) { const O = u.at(0, 0, 0), row = { items: spans(id, p => u.R[0] * (p[0] - O[0]) + u.R[2] * (p[2] - O[2])), u }; const seen = ([l, r]) => Math.max(1.12, r - l + .16, need[1] * cam.aspect) / 2 - .04; return groups(row.items, need[0] - .1).filter(([l, r], i, all) => { const q = all[i - 1]; return !q || r > (q[0] + q[1]) / 2 + seen(q); }).forEach(([l, r], i) => { const a = (l + r) / 2, cp = u.at(a + lead(clamp(a / u.L, 0, 1)), y0, far); if (cp[2] < -3.72) { cp[2] = -3.62; if (id === 'pokemon') { cp[0] -= .45; cp[1] = 1.64; } } shot(id + i, len, cp, u.at(a, (u.base + u.top) / 2 - .06, u.D - .2), [Math.max(1.12, r - l + .16), need[1]], { ap: .4, row }); }); }
      const n = u.L < 3.5 && id === 'pokemon' ? 1 : id === 'pokemon' ? 2 : 1, half = need[0] / 2; for (let i = 0; i < n; i++) { const e = n > 1 ? i / (n - 1) : 0, a = n > 1 ? lerp(half + .02, u.L - half - .02, e) : u.L / 2; const cp = u.at(a + lead(e), y0, far); if (cp[2] < -3.62) cp[2] = -3.62; /* stay on the customer's side of the counter */ shot(id + i, len, cp, u.at(a, (u.base + u.top) / 2 + (P ? -.06 : -.15), u.D - .2), need, { ap: .4 }); } };
    if (un.pokemon) { const u = un.pokemon, H = u.top - u.base; along('pokemon', u, P ? [1.42, H + .86] : [3.0, H + .64], P ? 48 : 75, u.top > 2.4 ? 1.7 : 1.5, e => P ? .25 - e * .3 : -.1 - e * .62, P ? 3.0 : 3.15); }
    bookShot();
    if (built.box) { const s = DL.shot(built.box, P); shot('parcel', 55, s.p, s.t, s.need, { ap: s.ap }); }
    if (built.today) { const s = PA.shot(built.today, P); shot('paper', 55, s.p, s.t, s.need, { ap: s.ap }); }
    if (P) { if (un.poke2) along('poke2', un.poke2, [1.5, 1.9], 48, 2.12, () => 0, 2.9); if (un.tcg) along('tcg', un.tcg, [1.5, 1.9], 48, 2.12, () => 0, 2.9); }
    else if (un.tcg || un.poke2) { const a = (un.poke2 || un.tcg).at(0, 0, 0)[0], u = un.tcg || un.poke2, b = u.at(u.L, 0, 0)[0], x = (a + b) / 2; shot(un.tcg && un.poke2 ? 'back' : un.tcg ? 'tcg0' : 'poke20', 75, [x + .3, 2.2, -2.62], [x, 1.36, -5.68], [b - a + .05, 2.42], { ap: .4 }); }
    if (un.more) { const u = un.more; if (P) along('more', u, [1.5, u.top - u.base + .9], 48, 1.55, e => .95 - e * .8, 2.9); else shot('more0', 75, u.at(u.L / 2 + .75, 1.62, 3.35), u.at(u.L / 2, (u.top + u.base) / 2 - .2, u.D - .2), [3.6, u.top - u.base + .66], { ap: .45 }); }
    // the good card: house lights down, a slow half-circle round the case so the foil does its thing
    if (c) { const n = plan.cards.length, y = n > 1 ? 1.32 : 1.49, need = P ? [n > 1 ? 1.35 : .94, 1.2] : [1.1 + (n - 1) * .45, n > 1 ? 1.3 : 1.28]; shot('case', 85, [c.X - 1.55, 1.62, c.Z + .62], [c.X, y, c.Z], need, { ap: .8, hush: 1 }); shot('case2', 60, [c.X - 1.6, 1.46, c.Z - .58], [c.X, y, c.Z], need, { ap: .8, hush: 1 }); }
    // back out through the door, up over the street, and the lid comes off
    shot('out', 45, [1.4, 1.55, P ? 1.7 : 1.9], P ? [.35, 1.4, -5] : [.75, 1.42, -5], P ? [2.5, 3] : [3.3, 2.0], { ap: .3 });
    if (P) { shot('over', 60, [-1.6, 8.2, 13.5], [0, 2.3, -1.4], [6.5, 9], { ap: .5 }); shot('lid', 110, [0, 11.4, 15.5], [0, 4.15, -4.6], [6.5, 13], { ap: .25 }); }
    else { shot('over', 70, [-4.8, 6.2, 15], [-.5, 2.7, -2.2], [13, 8.7], { ap: .55 }); shot('lid', 110, [-.5, 12.6, 9.6], [0, .7, -3.9], [14.6, 7.6], { ap: .3 }); }
    // fit the shots to the height that was reserved from the start
    total = P ? 1062 : 980; const k = total / shots.slice(0, -1).reduce((s, q) => s + q.len, 0); let y = 0; starts = shots.map(s => { const a = y; y += s.len * k; return a; }); unit = walk.offsetHeight / (total + TAIL); clearWords(P);
  }
  // The first shot makes room for the words, whatever shape the screen is.
  const probe = new T.PerspectiveCamera(), words = document.createRange();
  function clearWords(P) {
    const s = shots[0], h1 = hello.querySelector('h1'), p = hello.querySelector('p'), link = hello.querySelector('.news:not([hidden])'), foot = link || p, box = hello.getBoundingClientRect(), edge = e => { words.selectNodeContents(e); return words.getBoundingClientRect(); }, below = foot.offsetTop + foot.offsetHeight + 14, beside = Math.max(edge(h1).right, edge(p).right, link ? link.getBoundingClientRect().right : 0) - box.left + 18;
    for (let i = 0; i < 70; i++) {
      probe.fov = fovFor(s); probe.aspect = cam.aspect; probe.position.copy(s.p); probe.lookAt(s.t); probe.updateProjectionMatrix(); probe.updateMatrixWorld(); const px = (x, y, z) => { o3.set(x, y, z).project(probe); return [(o3.x + 1) / 2 * vw, (1 - o3.y) / 2 * vh]; };
      if (P) { if (Math.min(px(-1.5, 6.4, -3.7)[1], px(-.3, 6.0, -3.2)[1]) > below) break; if (px(0, 0, 1.2)[1] < vh * .90) s.t.y += .07; else { s.need = s.need.map(v => v * 1.025); } }
      else { if (Math.min(px(-2.9, 3, -6.1)[0], px(-2.9, 3, 0)[0]) > beside) break; if (px(3.0, 2, 1.1)[0] < vw * .985) { s.t.x -= .08; s.p.x -= .03; } else s.need = s.need.map(v => v * 1.02); }
    }
  }
  const fovFor = s => clamp(T.MathUtils.radToDeg(2 * Math.atan(Math.max(s.need[1], s.need[0] / cam.aspect) / 2 / s.p.distanceTo(s.t))), 14, 74);
  function layout() { const r = canvas.getBoundingClientRect(); vw = Math.round(r.width); vh = Math.round(r.height); tall = isTall.matches; cam.aspect = vw / vh; direct(); book.size(vw, vh); }
  // Turning the phone changes how many screens the walk has, so remember the stop and not the pixels.
  const ORDER = ['street', 'window', 'step', 'in', 'pokemon', 'book', 'parcel', 'paper', 'poke', 'tcg', 'back', 'more', 'case', 'out', 'over', 'lid'], group = s => s.id.replace(/\d+$/, ''), along0 = () => (scrollY - walk.offsetTop) / unit; let spot = null, holding = 0;
  const span = g => { const i = shots.findIndex(s => group(s) === g); let j = i; while (j < shots.length && group(shots[j]) === g) j++; return [starts[i], j < shots.length ? starts[j] : total + TAIL - 100]; };
  function remember() { if (reduced || !starts.length || performance.now() < holding) return; const list = reading(); if (list) { spot = { list }; return; } const x = along0() + .1; let i = 0; while (i < shots.length - 1 && x >= starts[i + 1]) i++; const g = group(shots[i]), [a, b] = span(g); spot = { g, k: clamp((x - a) / (b - a), 0, 1) }; }
  function restore() { if (!spot) return; if (spot.list) return quietly(() => keep(spot.list)); let g = spot.g; if (!shots.some(s => group(s) === g)) { const at = ORDER.indexOf(g); g = shots.map(group).sort((a, b) => Math.abs(ORDER.indexOf(a) - at) - Math.abs(ORDER.indexOf(b) - at))[0]; } const [a, b] = span(g); quietly(() => scrollTo({ top: walk.offsetTop + (a + (b - a) * spot.k) * unit, behavior: 'instant' })); st.x = st.cur = clamp(along0(), 0, total); heldAt = scrollY; }
  const curve = (a, b, c, d, t, out) => { const f = k => { const m1 = (c[k] - a[k]) * .28, m2 = (d[k] - b[k]) * .28, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * c[k] + (t3 - t2) * m2; }; out.set(f('x'), f('y'), f('z')); };
  const st = { x: 0, cur: 0, px: 0, py: 0, mx: 0, my: 0, focus: 8, ap: .5, F: 8, A: .5 }, tgt = new V3(), right = new V3();
  function place(at, time) { // `at` is how far along the walk we are, in vh. Shots are held; the moves between them are quick.
    let i = 0; while (i < shots.length - 2 && at >= starts[i + 1]) i++; const a = shots[i], b = shots[i + 1], raw = clamp((at - starts[i]) / (starts[i + 1] - starts[i]), 0, 1), still = i === 0 ? .04 : tall && a.row !== b.row ? .3 : .17, q = clamp((raw - still) / (1 - still * 2), 0, 1), t = raw * .1 + q * q * q * (q * (6 * q - 15) + 10) * .9;
    curve(shots[Math.max(0, i - 1)].p, a.p, b.p, shots[Math.min(shots.length - 1, i + 2)].p, t, cam.position); curve(shots[Math.max(0, i - 1)].t, a.t, b.t, shots[Math.min(shots.length - 1, i + 2)].t, t, tgt); cam.fov = lerp(fovFor(a), fovFor(b), t); st.focus = lerp(a.p.distanceTo(a.t), b.p.distanceTo(b.t), t); st.ap = lerp(a.ap, b.ap, t); U.uSpot.value.w = lerp(a.hush, b.hush, smooth(raw, a.hush > b.hush ? .1 : .25, a.hush > b.hush ? .6 : .9));
    if (a.row && a.row === b.row) { // between two stops, step back just far enough that one thing is always whole
      const u = a.row.u, m = u ? u.R[0] * (tgt.x - u.at(0, 0, 0)[0]) + u.R[2] * (tgt.z - u.at(0, 0, 0)[2]) : tgt.x, whole = 2 * Math.min(...a.row.items.map(([l, r]) => Math.max(Math.abs(l - m), Math.abs(r - m)))) + .12, now = Math.min(lerp(a.need[0], b.need[0], t), 2 * cam.position.distanceTo(tgt) * Math.tan(T.MathUtils.degToRad(cam.fov / 2)) * cam.aspect); if (whole > now) cam.position.sub(tgt).multiplyScalar(whole / now).add(tgt); }
    const d = cam.position.distanceTo(tgt), amp = Math.min(.42, d * .055) * (1 + U.uSpot.value.w * 1.6); right.subVectors(tgt, cam.position).cross(cam.up).normalize(); cam.position.addScaledVector(right, st.mx * amp + Math.sin(time * .31) * .005 * d); cam.position.y += -st.my * amp * .55 + Math.sin(time * .43 + 1) * .003 * d; cam.lookAt(tgt); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  const near = (id, x) => { const i = shots.findIndex(s => s.id === id); return i < 1 ? 0 : clamp((x - starts[i - 1]) / (starts[i] - starts[i - 1]), 0, 1); };

  /* ---------- drawing chain, and how hard to push it ---------- */
  const LEVELS = [{ q: 1, taps: 1, msaa: 4, refl: .5, dof: 1 }, { q: .84, taps: 1, msaa: 4, refl: .45, dof: 1 }, { q: .72, taps: 0, msaa: 4, refl: .4, dof: 1 }, { q: .66, taps: 0, msaa: 2, refl: .33, dof: 0 }, { q: .5, taps: 0, msaa: 0, refl: .28, dof: 0, half: 1 }];
  let level = 0, odd = 0; const HF = { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter }, rt = {};
  function makeTargets() {
    const L = LEVELS[level], pr = (phone ? Math.min(devicePixelRatio || 1, 1.5) : Math.min(2, Math.max(1.3, devicePixelRatio || 1))) * L.q; R.setPixelRatio(pr); R.setSize(vw, vh, false); const a = Math.max(2, Math.floor(vw * pr)), b = Math.max(2, Math.floor(vh * pr)); for (const k in rt) rt[k].dispose();
    rt.main = new T.WebGLRenderTarget(a, b, { ...HF, depthBuffer: true, samples: L.msaa }); rt.coc = new T.WebGLRenderTarget(a >> 1, b >> 1, HF); rt.bok = new T.WebGLRenderTarget(a >> 1, b >> 1, HF); for (let i = 0; i < 5; i++) rt['d' + i] = new T.WebGLRenderTarget(Math.max(2, a >> (i + 2)), Math.max(2, b >> (i + 2)), HF);
    rt.refl = new T.WebGLRenderTarget(Math.floor(a * L.refl), Math.floor(b * L.refl), { ...HF, depthBuffer: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); U.uRefl.value = null;
  }
  const blit = (m, src, out) => { m.uniforms.t.value = src.texture; m.uniforms.px.value.set(1 / src.width, 1 / src.height); tri.material = m; R.setRenderTarget(out); R.render(flat, flatCam); };
  const vcam = new T.PerspectiveCamera(), bias = new T.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1), up = new V3(), look = new V3();
  function mirror() {
    vcam.position.copy(cam.position); vcam.position.y *= -1; look.set(0, 0, -1).applyQuaternion(cam.quaternion).add(cam.position); look.y *= -1; up.set(0, 1, 0).applyQuaternion(cam.quaternion); vcam.up.set(-up.x, up.y, -up.z); vcam.lookAt(look); vcam.projectionMatrix.copy(cam.projectionMatrix); vcam.updateMatrixWorld(); U.uReflM.value.copy(bias).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    nodes.ground.visible = nodes.floor.visible = false; R.setRenderTarget(rt.refl); R.clear(); R.render(scene, vcam); nodes.ground.visible = nodes.floor.visible = true; U.uRefl.value = rt.refl.texture;
  }
  // What shiny things see. One face of one cube at a time, so it never costs a visible frame.
  const cubes = [[cubeIn, [0, 1.45, -2.9]], [cubeOut, [-.4, 1.2, 4.2]]].map(([c, p]) => { const cc = new T.CubeCamera(.05, 80, c); cc.position.set(...p); cc.coordinateSystem = R.coordinateSystem; cc.updateCoordinateSystem(); cc.updateMatrixWorld(); return [c, cc]; }); let faces = [];
  function envStep() {
    const [c, cc, i] = faces.shift(), keep = ['uLamp', 'uSign', 'uRefl', 'uReflOn', 'uEnvOn', 'uEnvIn', 'uEnvOut'].map(k => [k, U[k].value]), spotW = U.uSpot.value.w, car = U.uCar.value.y, roof = nodes.roof.visible; U.uEnvOn.value = 0; U.uLamp.value = U.uSign.value = 1; U.uReflOn.value = 0; U.uSpot.value.w = U.uCar.value.y = 0; U.uEnvIn.value = U.uEnvOut.value = null; nodes.roof.visible = true;
    c.texture.generateMipmaps = i === 5; R.setRenderTarget(c, i); R.clear(); R.render(scene, cc.children[i]); for (const [k, x] of keep) U[k].value = x; U.uSpot.value.w = spotW; U.uCar.value.y = car; nodes.roof.visible = roof; if (!faces.length) { U.uEnvIn.value = cubeIn.texture; U.uEnvOut.value = cubeOut.texture; U.uEnvOn.value = 1; }
  }
  function draw(time) {
    const L = LEVELS[level], dof = L.dof || held; if (envDue && !faces.length && (envDue >= 1 || root.dataset.pics)) { envDue = 0; faces = cubes.flatMap(([c, cc]) => [0, 1, 2, 3, 4, 5].map(i => [c, cc, i])); } if (faces.length && L0 < .02) envStep();
    if (!L.half || !U.uRefl.value || (odd ^= 1)) mirror(); R.setRenderTarget(rt.main); R.clear(); R.render(scene, cam); if (book.state !== 'shut') R.render(book.paper, cam); if (hand.children.length) { R.clearDepth(); R.render(hand, cam); }
    if (dof) { pCoc.uniforms.uFocus.value = st.F; pCoc.uniforms.uAper.value = st.A; blit(pCoc, rt.main, rt.coc); const m = pBok[L.taps]; m.uniforms.uMax.value = Math.min(16, rt.coc.height / 62); blit(m, rt.coc, rt.bok); }
    pDown.uniforms.uKnee.value = .55; blit(pDown, rt.main, rt.d0); pDown.uniforms.uKnee.value = 0; for (let i = 0; i < 4; i++) blit(pDown, rt['d' + i], rt['d' + (i + 1)]); for (let i = 4; i > 0; i--) blit(pUp, rt['d' + i], rt['d' + (i - 1)]);
    const u = pFin.uniforms, k = has('in') ? smooth(near('in', st.cur), .1, .9) : smooth(near('step', st.cur), .7, 1), wb = (has('in') ? k : smooth(st.cur, at('step') + 4, at('step') + 34)) * (1 - smooth(near('over', st.cur), .1, .7)); u.uWB.value.set(1 - .13 * wb, 1 + .015 * wb, 1 + .34 * wb); U.uUnWB.value.set(1, 1, 1).divide(u.uWB.value);
    u.tb.value = rt.bok.texture; u.tg.value = rt.d0.texture; u.uTime.value = reduced ? 0 : time; u.uFocus.value = st.F; u.uAper.value = st.A; u.uAspect.value = cam.aspect; u.uDof.value = dof ? 1 : 0; u.uExp.value = 1.12 + .3 * lidAt; blit(pFin, rt.main, null);
  }
  // Watch the clock: step down as soon as frames run late, back up only after a good quiet spell, and remember what failed.
  // If stepping down changes nothing, the screen itself is slow (an iPhone in Low Power Mode shows 30 frames a second): go back up and take that as normal.
  const gov = { n: 0, sum: 0, late: 0, good: 0, beat: 16.7, ban: new Map(), rest: 0, from: null };
  const setLevel = l => { level = l; gov.good = 0; gov.rest = 12; gov.n = gov.sum = gov.late = 0; makeTargets(); };
  function govern(ms, now) {
    if (!passes || lampsOn.t < 2.5 || mix.on || ms > 160) return; if (gov.rest > 0) { gov.rest--; return; } gov.n++; gov.sum += ms; if (ms > gov.beat * 1.5) gov.late++; if (gov.n < (gov.sum / gov.n > gov.beat * 1.45 ? 22 : 45)) return;
    const avg = gov.sum / gov.n, late = gov.late / gov.n, slow = avg > gov.beat * 1.23 || late > .3; gov.n = gov.sum = gov.late = 0;
    if (gov.from && slow && avg > gov.from.avg * .9 && level - gov.from.level >= 2) { const back = gov.from.level; gov.beat = Math.min(40, Math.max(gov.beat, Math.min(avg, gov.from.avg))); gov.from = null; gov.ban.clear(); return setLevel(back); }
    if (slow && level < LEVELS.length - 1) { if (!gov.from || avg < gov.from.avg * .9) gov.from = { level, avg }; const fails = (gov.ban.get(level)?.n || 0) + 1; gov.ban.set(level, { n: fails, until: now + 15000 * 2 ** fails }); return setLevel(Math.min(LEVELS.length - 1, level + (avg > gov.beat * 2 ? 2 : 1))); }
    if (!slow) gov.from = null; if (gov.beat > 17 && avg < gov.beat * .75) gov.beat = Math.max(16.7, avg); // the cap has been lifted again
    if (avg < gov.beat * 1.06 && late < .04 && level > 0) { if (++gov.good >= 6 && now > (gov.ban.get(level - 1)?.until || 0)) setLevel(level - 1); } else gov.good = 0;
  }

  /* ---------- picking things up ---------- */
  let L0 = 0, hover = null, heldAt = 0, drag = null, moved = 0, lidAt = 0, lastMove = null; const ui = takeHooks({ put: () => put(), next: d => step(d) });
  const ray = new T.Raycaster(), inv = new T.Matrix4(), o3 = new V3(), d3 = new V3();
  function pick(cx, cy) {
    const r = canvas.getBoundingClientRect(); ray.setFromCamera({ x: (cx - r.left) / vw * 2 - 1, y: -((cy - r.top) / vh * 2 - 1) }, cam); let best = null, bd = 30; if (boxAt() || paperAt()) return null; // the box and the parcel are in front of whatever is behind them
    for (const o of products) { if (o.t > .3 || !o.mesh.visible) continue; inv.copy(o.mesh.matrixWorld).invert(); o3.copy(ray.ray.origin).applyMatrix4(inv); d3.copy(ray.ray.direction).transformDirection(inv); let lo = 0, hi = 99; for (const k of ['x', 'y', 'z']) { const e = o.half[k] + (phone ? .03 : .01), i = 1 / d3[k]; let a = (-e - o3[k]) * i, b = (e - o3[k]) * i; if (a > b) [a, b] = [b, a]; lo = Math.max(lo, a); hi = Math.min(hi, b); } if (lo < hi && lo < bd) { best = o; bd = lo; } }
    return best && st.cur < at('step') + 8 && best.q.zone !== 'window' ? null : best; // from the street you can only reach the window
  }
  // Two bells, both real: the one on the counter you ding, the one over the door you nudge.
  const dingEl = document.getElementById('ding'), ding = { a: 0, v: 0, sq: 0, vs: 0 }, bellSpots = [[new V3(...built.ding).add(new V3(0, .05, 0)), .13, () => { ding.v = 9; ding.vs = -5; }], [new V3(1.4, 2.08, -.42), .2, () => { bell.v += bell.v < 0 ? -4.5 : 4.5; }]];
  function bellAt() { if (st.cur < at('step') || L0 > .05) return null; for (const b of bellSpots) if (ray.ray.distanceToPoint(b[0]) < b[1] && cam.position.distanceTo(b[0]) < 6.5) return b; return null; }
  const bookAt = () => !door.broken && st.cur > at('in') && st.cur < at(has('case') ? 'case' : 'out') && L0 < .05 && cam.position.distanceTo(book.spot) < 5 && book.hit(ray.ray) > 0;
  const boxAt = () => !!crate && st.cur > at('step') && st.cur < at(has('case') ? 'case' : 'out') && L0 < .05 && cam.position.distanceTo(crate.node.position) < 4.5 && DL.hit(built.box, ray.ray, crate.t > 0) > 0;
  const paperAt = () => !!paper && st.cur > at('step') && st.cur < at(has('case') ? 'case' : 'out') && L0 < .05 && cam.position.distanceTo(paper.node.position) < 4.5 && DL.hit(PA.solidly(built.today), ray.ray, false) > 0;
  let paperHit = false; // a tap found the parcel, its click is still to come
  function ring(b) { b[2](); o3.copy(b[0]).project(cam); dingEl.style.left = (o3.x + 1) / 2 * vw + 'px'; dingEl.style.top = (1 - o3.y) / 2 * vh - 30 + 'px'; dingEl.classList.remove('on'); void dingEl.offsetWidth; dingEl.classList.add('on'); wake(); }
  let origin = null, unpack = null, refocus = 0; // where in the list a thing was picked up from, and going through the delivery box: what is in it and which one is out
  const arrivals = () => stock.filter(p => fresh.ids.has(p.id)).map(p => products.find(o => o.q.p.id === p.id)).filter(Boolean);
  function lookIn(keys) {
    const list = arrivals(); if (!crate || dead || !list.length) return; if (held) put(); origin = null; unpack = { list, i: 0, wait: true, keys, y: scrollY }; crate.open(); document.getElementById('openbox').textContent = 'Look in the box again'; wake();
  }
  function take(o) {
    if (unpack && o !== unpack.list[unpack.i]) unpack = null; // they took something else
    if (held === o || dead) return; if (!o.mesh.visible) plainBox(o); if (held) put(true); held = o; heldAt = scrollY; o.to = 1; o.out = !!unpack; if (o.out) o.crate = null; if (o.t < .02) { o.box = o.out ? 1 : 0; o.bv = 0; } if (unpack) unpack.wait = false; o.yaw = -1.5; o.pitch = .22; o.vy = 2.4 - o.heavy * .7; o.vp = -.25; o.idle = 0; o.vsq = 1.5; o.sweep = 0; if (!o.peel) ui.show(o.q.p, !!origin || !!unpack?.keys, unpack ? fromBox(unpack.i, unpack.list.length) : ''); /* wrapped, it has no name yet */ root.classList.add('holding'); setHover(null); askRelight(o); relight(); wake();
  }
  function put(quiet, stay) {
    if (!held) return; const o = held; o.to = 0; o.fell = false; held = null; drag = null; canvas.style.cursor = ''; root.classList.remove('holding'); wake(); if (o.peel) { o.peel.paper.off(); o.peel = null; } o.told = false; const after = o.after; o.after = null; if (quiet) return; ui.hide(); const u = unpack; unpack = null; if (u) { if (u.keys && !stay) refocus = performance.now() + 1500; return; } if (!origin) { if (!stay) after?.(); return; } // out of the box: it goes to its shelf, focus back to the box's button
    const from = origin; origin = null; from.el.focus({ preventScroll: true }); if (stay) return; // back to the same button, in the same place on screen
    setTimeout(() => { if (held || dead) return; quietly(() => keep(from)); from.el.focus({ preventScroll: true }); }, reduced ? 0 : 420);
  }
  function step(d) { if (unpack) { unpack.i = DL.turn(unpack.i, d, unpack.list.length); return take(unpack.list[unpack.i]); } const i = products.indexOf(held); take(products[(i + d + products.length) % products.length]); }
  function setHover(o, x, y) { book.hover = !o && x !== undefined && !held && bookAt(); const c = o || book.hover || (x !== undefined && !held && (boxAt() || paperAt() || bellAt())) ? 'pointer' : held ? 'grab' : ''; if (canvas.style.cursor !== c) canvas.style.cursor = c; if (hover !== o) { hover = o; if (o) askRelight(o); } ui.hover(o && !held ? o.q.p : null, x, y); }
  addEventListener('pointermove', e => {
    st.px = (e.clientX / innerWidth) * 2 - 1; st.py = (e.clientY / innerHeight) * 2 - 1;
    if (drag && held) { const o = held, g = 1.15 - o.heavy * .35, dx = e.clientX - drag.x, dy = e.clientY - drag.y, dt = Math.max(.008, (e.timeStamp - drag.t) / 1000), kx = .0088 * g, ky = .006 * g; o.yaw += dx * kx; o.pitch = clamp(o.pitch + dy * ky, -1.1, 1.1); o.vy = o.vy * .45 + dx * kx / dt * .55; o.vp = o.vp * .45 + dy * ky / dt * .55; o.vr -= dx * .012; o.idle = 0; drag.x = e.clientX; drag.y = e.clientY; drag.t = e.timeStamp; }
    if (drag) moved += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0); lastMove = e.pointerType === 'mouse' && e.target === canvas ? e : null; if (!lastMove) setHover(null); wake();
  }, { passive: true });
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, t: e.timeStamp, x0: e.clientX, y0: e.clientY }; moved = 0; paperHit = false; if (held) { held.vy = held.vp = 0; if (e.pointerType === 'mouse') canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; } });
  addEventListener('pointerup', e => { if (!drag) return; const far = Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0), stale = e.timeStamp - drag.t > 90; drag = null; if (held) { canvas.style.cursor = 'grab'; if (stale) held.vy = held.vp = 0; } if (e.target !== canvas || far > 8 || moved > 24 || reduced || dead) return; const o = pick(e.clientX, e.clientY); if (held) { if (!onHeld(e.clientX, e.clientY)) held.peel ? unveil(held) : put(); } else if (o) take(o); else if (boxAt()) lookIn(false); else if (paperAt()) paperHit = true; else if (bookAt()) door.open(null); else { const b = bellAt(); if (b) ring(b); } });
  addEventListener('pointercancel', () => { drag = null; });
  // not on pointerup: the sheet could be up in time for the same tap's click to land on it
  canvas.addEventListener('click', () => { if (paperHit) { paperHit = false; brownPaper.play(paperBtn); } });
  const onHeld = (x, y) => { const p = held.mesh.position.clone().project(cam), r = canvas.getBoundingClientRect(); return Math.hypot(x - r.left - (p.x + 1) / 2 * vw, y - r.top - (1 - p.y) / 2 * vh) < Math.min(vw, vh) * .38; };
  addEventListener('keydown', e => { if (!held) return; if (e.key === 'Escape') held.peel ? unveil(held) : put(); else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { held.vy += e.key === 'ArrowLeft' ? -3 : 3; held.idle = 0; wake(); } });
  const goTo = (id, behavior) => scrollTo({ top: walk.offsetTop + at(id) * unit, behavior });
  document.addEventListener('mart:take', e => {
    const d = e.detail, o = products.find(q => q.q.p.id === (d.id || d)); if (!o || reduced || dead || !ready) return; if (held?.peel) put(true); unpack = null; origin = d.from ? { el: d.from, top: d.from.getBoundingClientRect().top } : null;
    // stop at whichever shot looks most squarely at it
    let best = shots[0], bd = 1e9; for (const s of shots) { if (/street|step|^in$|book|parcel|paper|out|over|lid/.test(s.id)) continue; const d = s.t.distanceTo(o.home) + (s.id.startsWith(o.q.zone) ? 0 : 5); if (d < bd) { bd = d; best = s; } } quietly(() => goTo(best.id, 'instant')); st.x = st.cur = at(best.id); take(o); heldAt = scrollY;
  });
  document.addEventListener('mart:down', () => { unpack = null; put(false, true); });
  document.addEventListener('click', e => { const a = e.target.closest?.('[data-go]'); if (!a || reduced || dead || !ready) return; const s = shots.find(q => q.id.startsWith(a.dataset.go)) || (a.dataset.go === 'tcg' && shots.find(q => q.id === 'back')); if (!s || !un[a.dataset.go]) return; e.preventDefault(); if (held) put(false, true); goTo(s.id, 'smooth'); });

  // the delivery: the line in the first view walks to the box, the button or a tap opens it
  newsLink.addEventListener('click', e => { if (newsLink.getAttribute('href').startsWith('#wish')) return; /* wish.js's line, not the delivery's */ if (!crate || reduced || dead || !ready) return; e.preventDefault(); if (held) put(false, true); if (e.detail === 0) refocus = performance.now() + 6000; goTo('parcel', 'smooth'); }); // otherwise the link goes to the list
  document.getElementById('openbox').addEventListener('click', e => lookIn(e.detail === 0));

  back.hand(() => !dead && !!(held || unpack?.wait), stay => { unpack = null; put(false, stay); }); canvas.addEventListener('webglcontextlost', () => back.sync()); // after the listeners above

  const bp = new V3(), camQ = new T.Quaternion(), sp = new T.Quaternion(), eu = new T.Euler(), hp = new V3(), fw = new V3(), rgt = new V3(), upv = new V3(), hq = new T.Quaternion(), hingeQ = new T.Quaternion(), ctl = new V3(), Y = new V3(0, 1, 0);
  function moveStock(dt, time) {
    for (const o of products) {
      const was = o.t, H = o.q.side && lidAt ? hinges[o.q.side] : null, m = o.mesh;
      // a spring you can feel: heavy boxes come slower and settle softer
      const K = o.to ? lerp(78, 46, o.heavy) : 70, D = o.to ? lerp(12.2, 10.6, o.heavy) : 15.5; o.vt += ((o.to - o.t) * K - o.vt * D) * dt; o.t += o.vt * dt; if (Math.abs(o.to - o.t) < .0006 && Math.abs(o.vt) < .004) { o.t = o.to; o.vt = 0; }
      if (!o.to && !o.fell && was > 0 && o.t < .02) { o.fell = true; o.vsq = -2.2 - o.heavy; if (o.t < 0) { o.t = 0; o.vt = 0; } } if (!o.to && o.t < 0) { o.t = 0; o.vt = 0; }
      o.vsq += (-o.sq * 420 - o.vsq * 17) * dt; o.sq += o.vsq * dt;
      const h = o === hover ? 1 : 0; o.hover += (h - o.hover) * (1 - Math.exp(-dt * 12)); o.u.uHover.value = o.hover; const t = clamp(o.t, 0, 1.25);
      let hy = 0; if (o.q.spin) hy = Math.sin(time * .55 + o.q.i) * .62; if (o.q.sway) hy = Math.sin(time * .55) * .12 - st.mx * .16;
      o3.copy(o.home); hq.copy(o.homeQ); if (H) { hingeQ.setFromAxisAngle(Y, H.pivot.rotation.y); o3.sub(H.at).applyQuaternion(hingeQ).add(H.pivot.position); hq.premultiply(hingeQ); }
      fw.set(0, 0, 1).applyQuaternion(hq); ctl.copy(o3).addScaledVector(fw, .75); ctl.y += .30; if (hy) hq.multiply(sp.setFromEuler(eu.set(0, hy, 0))); if (o.hover > .002) { o3.addScaledVector(fw, .07 * o.hover); o3.y += .025 * o.hover; }
      let tiny = 0, fits = 1; if (!o.to && t <= .001) o.box = o.bv = 0; else if (o.box || o.out) DL.fade(o, o.to && o.out ? 1 : 0, dt);
      if (o.box) { const s = DL.from(o.crate || built.box, o.q); o3.lerp(bp.fromArray(s.p), o.box); bp.y += .55; bp.z += .1; ctl.lerp(bp, o.box); fits = s.s; tiny = o.box * (1 - smooth(t, 0, .75)); } // out of the box: up through the top, small at first
      if (t > .001) {
        const layer = o.box > .5 && t < .3 ? scene : hand; if (m.parent !== layer) layer.add(m); const Dz = 2.1, vH = 2 * Dz * Math.tan(T.MathUtils.degToRad(cam.fov / 2)), vW = vH * cam.aspect, diag = Math.hypot(o.q.w, o.q.d), k = tall ? Math.min(vH * .40 / o.q.h, vW * .76 / diag) : Math.min(vH * .60 / o.q.h, vW * .46 / diag);
        camQ.copy(cam.quaternion); fw.set(0, 0, -1).applyQuaternion(camQ); rgt.set(1, 0, 0).applyQuaternion(camQ); upv.set(0, 1, 0).applyQuaternion(camQ); hp.copy(cam.position).addScaledVector(fw, Dz).addScaledVector(rgt, (tall ? 0 : -vW * .15) + st.lag * vW * .02).addScaledVector(upv, (tall ? vH * .135 : 0) + Math.sin(time * 1.1) * vH * .006);
        const mine = drag && held === o;
        if (o.to && !mine) { o.idle += dt; o.yaw += o.vy * dt; o.pitch = clamp(o.pitch + o.vp * dt, -.85, .85); const fr = Math.exp(-dt * lerp(1.9, 1.35, o.heavy)); o.vy *= fr; o.vp *= fr; const calm = smooth(o.idle, 1.3, 4), full = Math.round(o.yaw / (Math.PI * 2)) * Math.PI * 2; o.yaw += ((full - .12 + Math.sin(time * .6) * .42) - o.yaw) * dt * 1.1 * calm; o.pitch += (Math.sin(time * .5) * .06 + .05 - o.pitch) * dt * 1.6 * calm; }
        o.vr += (-o.roll * 60 - o.vr * 7 - (st.vx || 0) * 2.2 * (1 + o.heavy)) * dt; o.roll = clamp(o.roll + o.vr * dt, -.3, .3);
        o.sweep = Math.min(1, (o.sweep || 0) + (o.t > .55 ? dt * 1.15 : 0)); o.u.uSweep.value = lerp(-1.1, 1.1, o.sweep) * (o.q.w + o.q.h * .55) * .62;
        camQ.multiply(sp.setFromEuler(eu.set(o.pitch, o.yaw, o.roll, 'XYZ'))); const e = clamp(t, 0, 1), a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t; m.position.set(0, 0, 0).addScaledVector(o3, a).addScaledVector(ctl, b).addScaledVector(hp, c); m.quaternion.slerpQuaternions(hq, camQ, smooth(e, .04, 1)); m.scale.setScalar(lerp(1 + (k - 1) * t, fits, tiny)); m.scale.y *= 1 + o.sq * .5; o.u.uHand.value = smooth(t, .05, .7);
      } else if (was > 0 || m.parent !== scene || hy || o.hover > .001 || o.dirty || H || Math.abs(o.sq) > .0005) { if (m.parent !== scene) scene.add(m); m.position.copy(o3); m.position.y += Math.min(0, o.sq) * o.q.h * .25; m.quaternion.copy(hq); const z = lerp(1, fits, tiny); m.scale.set(z, z * (1 + o.sq * .5), z); o.u.uHand.value = 0; o.dirty = o.hover > .001 || !!H || Math.abs(o.sq) > .0005; }
    }
  }

  /* ---------- three quiet things that move by themselves: drips, the bell, a car going past ---------- */
  const bell = { a: 0, v: 0 }, car = { t: -5, dir: 1 }; let doorWas = 0;
  function life(dt, time, door) {
    const pull = (door - doorWas) / Math.max(dt, .001); doorWas = door; if (Math.abs(pull) > .02 && door > .05 && door < .98) bell.v += clamp(pull, -4, 4) * dt * 4.2; bell.v += (-bell.a * 74 - bell.v * .95) * dt; bell.a = clamp(bell.a + bell.v * dt, -.75, .75); ding.v += (-ding.a * 900 - ding.v * 5) * dt; ding.a += ding.v * dt; ding.vs += (-ding.sq * 700 - ding.vs * 12) * dt; ding.sq += ding.vs * dt; nodes.ding.rotation.z = ding.a; nodes.ding.scale.set(1 - ding.sq * .4, 1 + ding.sq, 1 - ding.sq * .4); nodes.bell.rotation.z = bell.a; nodes.bell.rotation.x = bell.a * .3;
    car.t += dt; const T1 = 5.2, x = car.t / T1; if (x > 1) { car.t = -7 - Math.random() * 7; car.dir *= -1; } const on = x > 0 && x < 1; U.uCar.value.set(on ? car.dir * lerp(-15, 15, x) : -99, on ? .95 * Math.sin(x * Math.PI) ** .7 * (1 - U.uOpen.value) : 0, car.dir, 0);
    for (const d of drips) {
      if (d.state === 0) { d.m.visible = false; if ((d.wait -= dt) < 0) { d.state = 1; d.grow = 0; d.x = built.drip.x0 + (Math.floor(Math.random() * 20) + .5) * .285; } }
      else if (d.state === 1) { d.grow += dt * 1.1; const g = Math.min(1, d.grow); d.m.visible = true; d.m.scale.set(g, g * (1 + g * .9), g); d.m.position.set(d.x, built.drip.y - g * .018, built.drip.z); if (g >= 1) { d.state = 2; d.y = built.drip.y - .018; d.vy = 0; } } // swells, hangs, lets go
      else if (d.state === 2) { d.vy += 9 * dt; d.y -= d.vy * dt; d.m.scale.set(.8, 1.5 + d.vy * .35, .8); d.m.position.y = d.y; if (d.y < 0) { d.state = 3; d.m.visible = false; d.v.set(d.x, built.drip.z, .001, 0); } }
      else { d.v.z += dt; if (d.v.z > 1.6) { d.state = 0; d.wait = Math.random() * 2.4; } }
    }
    const n = new Date(), mm = n.getMinutes() + n.getSeconds() / 60; hands[0].rotation.z = (n.getHours() % 12 + mm / 60) * Math.PI / 6; hands[1].rotation.z = mm * Math.PI / 30;
  }

  /* ---------- the pop-up book: it opens as you come up to it, and you can go in ---------- */
  let going = 0, gone = 0, bookUi = false; const openBtn = document.getElementById('openbook');
  function turnPages(dt) {
    const i = shots.findIndex(s => s.id === 'book'), b = starts[i], a = starts[i - 1] ?? b - 60, c = starts[i + 1] ?? b + 60, here = st.cur > b - (b - a) * .46 && st.cur < b + (c - b) * .42; book.want = here && !held && !door.broken || going !== 0 || door.wanted;
    if (passes > 1 && root.dataset.pics && !door.broken && st.cur > a - 40 && st.cur < c + 40) door.load();
    book.step(dt, passes > (door.wanted ? 0 : 1) && (st.cur > a - 30 && st.cur < c + 40 || door.wanted), going || held ? 3 : 9); const ui = here && !held && !going && !door.wanted && st.cur > b - (b - a) * .25 && st.cur < b + (c - b) * .3; if (ui !== bookUi) { bookUi = ui; root.classList.toggle('atbook', ui); openBtn.inert = !ui; }
    if (book.state === 'open' && !going && !door.inside && !book.missing && door.api.printed && book.met !== book.version) { const f = door.frame; f.style.visibility = 'visible'; f.style.opacity = .002; if (door.api.rehearse(door.wanted ? 6 : 3, book.through(cam, vw, vh))) { book.met = book.version; door.hide(); } }
    if (door.wanted && !going && !door.inside && book.state === 'open' && door.api.printed && book.met === book.version) { going = 1; gone = 0; door.show(); }
    book.busy = !!door.frame && !door.broken && st.cur > a - 40 && st.cur < c + 40 && !(book.met === book.version && book.ready && door.api.printed); // getting the book ready says nothing about how fast this phone is
    if (!going) return; gone = clamp(gone + going * dt / (going > 0 ? 1.55 : 1.25), 0, 1); const k = book.dive = gone < .5 ? 4 * gone ** 3 : 1 - (2 - 2 * gone) ** 3 / 2; book.own.value = smooth(k, .15, .75); book.aim(cam, vw, vh, k); const C = book.through(cam, vw, vh), f = door.frame;
    if (going > 0) { door.api.fly(C); f.style.opacity = smooth(k, .55, .86); if (gone >= 1) { going = 0; root.classList.remove('opening'); door.enter(); } }
    else { const p = 1 - gone, fade = smooth(p, .42, .62); if (fade < 1) { book.lay(book.bare(90)); door.api.fold(dt, smooth(p, .02, .42), C); f.style.opacity = 1 - fade; } else if (book.leaving) { book.leaving = false; door.hide(); door.api.reset(); book.up = 90; book.pop = 0; book.squash = 1; book.state = 'open'; book.shut(); } if (gone <= 0) { going = 0; book.dive = 0; book.own.value = 0; } }
  }
  /* ---------- the way out the back: offered on the last look round before the door ---------- */
  let pondUi = false; const pondBtn = document.getElementById('openpond');
  function turnPond() {
    const i = shots.findIndex(s => s.id === 'out'), b = starts[i], a = starts[i - 1] ?? b - 45, c = starts[i + 1] ?? b + 45;
    const ui = has('out') && !held && !unpack && !going && !door.wanted && st.cur > b - (b - a) * .4 && st.cur < b + (c - b) * .4; if (ui !== pondUi) { pondUi = ui; root.classList.toggle('atpond', ui); pondBtn.inert = !ui; }
  }

  /* ---------- today's parcel: the same game as in the list, see panel.js ---------- */
  let paperUi = false, paperNear = false, paperSorry = 0, paperKept = null; const paperBtn = document.getElementById('openparcel');
  const paperWords = () => { const words = brownPaper.done ? 'See what was in the paper' : "What's in the brown paper?"; if (!paperSorry && paperBtn.textContent !== words) paperBtn.textContent = words; };
  const paperHush = () => { clearTimeout(paperSorry); paperSorry = 0; paperWords(); turnPaper(0); };
  function turnPaper(dt) {
    const i = shots.findIndex(s => s.id === 'paper'), b = starts[i], a = starts[i - 1] ?? b - 60, c = starts[i + 1] ?? b + 60, near = st.cur > a - 40 && st.cur < c + 40;
    if (near && !paperNear) brownPaper.look(); paperNear = near; // it may be another day by now
    paper.set(brownPaper.done); paper.step(dt, near); paperWords();
    if (held?.peel) paper.torn.visible = false; // its paper is still in the air
    // while it has something to say, or after a sheet opened from a ticket until they walk on, the button is up wherever they stand,
    // and the style sheet keeps the other three out of its way
    if (paperKept !== null && (held || Math.abs(st.cur - paperKept) > 30)) paperKept = null;
    const stays = !!paperSorry || paperKept !== null;
    const ui = !held && !unpack && !going && !door.wanted && !door.pond && (stays || st.cur > b - (b - a) * .3 && st.cur < b + (c - b) * .3); if (ui !== paperUi) { paperUi = ui; root.classList.toggle('atpaper', ui); paperBtn.inert = !ui; }
    root.classList.toggle('papersorry', ui && stays);
  }
  if (paper) {
    paperBtn.addEventListener('click', () => brownPaper.play(paperBtn));
    // nothing is drawn behind the sheet, as with the pond; a file that did not come is said on the button, the panel is far down
    brownPaper.shop = {
      opened() { door.paper = true; paperHush(); },
      away: () => going !== 0 || !!door.wanted || !!door.pond || !!held || !!unpack, // the flight out of the book shows in no class
      lost: () => dead,
      closed() { door.paper = false; last = 0; paper.set(brownPaper.done); wake(); },
      failed(text) { clearTimeout(paperSorry); paperBtn.textContent = text; paperSorry = setTimeout(paperHush, 5000); turnPaper(0); },
    };
  }

  // "Take the paper off" on a ticket. The thing goes back first, the game gives up while one is in the hand. From a card in the list
  // the run back waits until the sheet is shut: down there the button that can say the paper did not come is put away
  function takePaperOff() {
    const from = origin, told = held?.told; origin = null; put(false, true);
    // the first time the thing comes back wrapped and the paper falls off it. After that the button says "See my result"
    if (!told && dress(brownPaper.won(), from)) return;
    brownPaper.play({ focus() {
      if (from) { quietly(() => keep(from)); from.el.focus({ preventScroll: true }); return; }
      paperKept = st.cur; turnPaper(0); paperBtn.focus({ preventScroll: true }); // something in sight to stand on
    } }, !told).then(() => { if (paperSorry) paperBtn.focus({ preventScroll: true }); });
  }
  if (brownPaper) ui.game(brownPaper, takePaperOff);

  /* ---------- the end of the game in the shop: what was in the parcel comes up wrapped and the paper falls off it, see peel.js ---------- */
  // fetched only once a game is on. Until it is here, or if it does not come, the flat sheet does what it always did
  const PEEL = new URL('./peel.js', import.meta.url).href; let Peel = null, peelAsked = false, peelFailed = 0, peelNext = null;
  function warmPeel() { if (Peel || peelAsked || reduced || dead) return; peelAsked = true; import(PEEL + (peelFailed ? '?again=' + peelFailed : '')).then(m => { Peel = m.Peel; }, e => { peelFailed++; console.error(e); }).finally(() => { peelAsked = false; }); }
  // the thing on its shelf, if the shop can show it coming out of the parcel now
  const canPeel = won => Peel && built.today && !reduced && !dead && ready && !door.inside && !door.pond && !door.wanted && !going && won && products.find(q => q.q.p.id === won.p.id);
  // out of the crate; when that is not in the picture, up from under it
  function crateAt(o) {
    const c = built.today, p = new V3(c.x, c.y + .2, c.z), far = p.distanceTo(cam.position); p.project(cam);
    if (far < 8 && p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1) return c;
    p.set(0, -3.2 * Math.tan(T.MathUtils.degToRad(cam.fov / 2)), -2.1).applyQuaternion(cam.quaternion).add(cam.position);
    return { x: p.x, y: p.y - o.q.h / 2, z: p.z, w: 9, h: 9, d: 9 };
  }
  function dress(won, from) {
    const o = canPeel(won); if (!o) return false; let paper;
    const skin = col => mat(S.STOCK, {}, { map: v(white), uSpine: v(white), uTagUv: v(new T.Vector4()), uPal: v(new T.Color(col)), uReady: v(0), uHand: o.u.uHand, uHover: o.u.uHover, uSweep: o.u.uSweep });
    try { paper = new Peel({ w: o.q.w, h: o.q.h, d: o.q.d, least: o.q.fFront ? .17 : .1, small, skin }); } catch (e) { console.error(e); return false; } // a standee's foot sticks out further than the card it is
    if (held) put(false, true); unpack = null; o.peel = { paper, said: won.said }; take(o);
    // it may have been in the hand this moment: from the crate it comes, and never a frame without its paper
    o.t = o.vt = o.vy = o.vp = o.vsq = o.sweep = 0; o.box = 1; o.bv = 0; o.out = true; o.crate = crateAt(o); o.yaw = -.5; o.pitch = .3; o.mesh.add(paper.shell); origin = from;
    o.after = () => { paperKept = st.cur; turnPaper(0); paperBtn.focus({ preventScroll: true }); }; // put back, with no card to go to
    return true;
  }
  function turnPeel(o, dt) {
    const { paper } = o.peel, state = paper.step(dt, { hand, cam, reach: 4.2 * Math.tan(T.MathUtils.degToRad(cam.fov / 2)) });
    if (paper.shake) o.mesh.rotateZ(paper.shake);
    if (!paper.clear) o.idle = 0; else if (!o.peel.turned) { o.peel.turned = true; o.vy = 1.9; o.sweep = 0; } // still as a parcel, then it turns in the light
    if (state === 'bare') unveil(o);
  }
  // the paper is off, or is to be at once: now the ticket may say what it is
  function unveil(o) { const { paper, said } = o.peel; paper.off(); o.peel = null; o.told = true; ui.show(o.q.p, true, '', said); wake(); }
  if (brownPaper?.shop) Object.assign(brownPaper.shop, {
    warm: warmPeel,
    takes: won => !!(peelNext = canPeel(won) ? won : null), // asked at the last guess in the sheet
    after() { const won = peelNext; peelNext = null; if (won && !dress(won, null)) brownPaper.play(null, true); }, // the sheet is shut
  });

  /* ---------- the delivery box ---------- */
  let boxUi = false;
  function turnBox(dt) {
    const i = shots.findIndex(s => s.id === 'parcel'), b = starts[i], a = starts[i - 1] ?? b - 60, c = starts[i + 1] ?? b + 60;
    if (unpack?.wait && Math.abs(scrollY - unpack.y) > innerHeight * .3) unpack = null; // they walked on before anything came out
    crate.step(dt, st.cur > a - 40 && st.cur < c + 40); if (unpack?.wait && crate.t >= DL.OUT) take(unpack.list[unpack.i]);
    const ui = !held && !unpack && !going && !door.wanted && st.cur > b - (b - a) * .3 && st.cur < b + (c - b) * .3, btn = document.getElementById('openbox'); if (ui !== boxUi) { boxUi = ui; root.classList.toggle('atbox', ui); btn.inert = !ui; }
    if (ui && refocus) { if (performance.now() < refocus) btn.focus({ preventScroll: true }); refocus = 0; }
  }
  door.shop = {
    open() { unpack = null; if (held) put(true); if (held === null) ui.hide(); root.classList.add('opening'); if (st.cur < at('book') - 25 || st.cur > at('book') + 25 || scrollY > walk.offsetTop + walk.offsetHeight) { quietly(() => goTo('book', 'instant')); st.x = st.cur = at('book'); } last = 0; wake(); },
    close(was, page) { root.classList.remove('opening'); last = 0; if (was && page) { book.hold(page); book.leaving = true; going = -1; gone = 1; } else if (going > 0 || was) { going = 0; gone = 0; book.dive = 0; book.own.value = 0; door.hide(); door.api?.reset?.(); book.version = -1; } wake(); },
    broken() { book.want = false; going = 0; book.dive = 0; wake(); },
  };
  door.afterPond = () => { last = 0; wake(); one.go(); }; // nothing was drawn while they were out there
  if (reduced || dead) door.shop = null; else door.onready.push(api => { if (api.still) door.shop = null; else book.api = api; });

  /* ---------- every frame ---------- */
  let ready = false, last = 0, raf = 0, extra = 0, time = 0, shown = false;
  function wake() { if (ready && !raf && !dead && !door.inside && !door.pond && !door.paper) raf = requestAnimationFrame(frame); }
  const flick = t => t < 0 ? 0 : t < .10 ? .7 : t < .17 ? .08 : t < .30 ? .55 : t < .40 ? .15 : Math.min(1, .5 + (t - .4) * 1.1);
  function frame(now) {
    raf = 0; if (dead) return; const ms = now - (last || now - 16), dt = Math.min(.05, ms / 1000), y = scrollY - walk.offsetTop; last = now;
    if (held && !reduced && y > walk.offsetHeight + 40) put(false, true); // a far jump must not leave it in the hand, out of sight
    back.sync();
    if (document.hidden || (!reduced && y > walk.offsetHeight + 40)) { last = 0; if (!faces.length || document.hidden) return; } // past the shop: stop drawing until somebody scrolls back
    time += dt; const t = reduced ? 7 : time; U.uTime.value = t; st.x = reduced ? 0 : clamp(y / unit, 0, total); if (!shown) st.cur = st.x; st.cur += (st.x - st.cur) * (1 - Math.exp(-dt * 6.5)); if (Math.abs(st.x - st.cur) < .01) st.cur = st.x;
    const free = phone || reduced ? 0 : held ? .3 : 1, kf = 1 - Math.exp(-dt * 3.2), mx0 = st.mx; st.mx += (st.px * free - st.mx) * kf; st.my += (st.py * free - st.my) * kf; st.vx = (st.mx - mx0) / Math.max(dt, .001); st.lag = (st.lag || 0) + (st.vx - (st.lag || 0)) * (1 - Math.exp(-dt * 5));
    if (lampsOn.t >= 0) { lampsOn.t += dt; if (reduced) lampsOn.t = 9; U.uLamp.value = flick(lampsOn.t - .04); U.uSign.value = flick(lampsOn.t - .6); if (lampsOn.t > .06 && !root.classList.contains('lit')) stats.lit = performance.now(), root.classList.add('lit'); }
    if (mix.on) { mix.t += dt / mix.len; const k = clamp(mix.t, 0, 1); U.uMix.value = k * k * (3 - 2 * k); if (k >= 1) settle(); } relight();
    place(st.cur, reduced ? 0 : t); if (!reduced) { turnPages(dt); turnPond(); } if (crate && !reduced) turnBox(dt); if (paper && !reduced) turnPaper(dt);
    const open = smooth(near('step', st.cur), .4, .95); nodes.door.position.x = open; if (reduced) { /* nothing stirs */ } else life(dt, t, open);
    // the lid: a crack of light, a tilt, then up and away; then the side walls swing out
    const L = L0 = near('lid', st.cur), a = smooth(L, .10, .42), b = smooth(L, .30, .66); lidAt = reduced ? 0 : L > .1 ? smooth(L, .46, .97) : 0; nodes.roof.position.set(0, a * a * 1.1 + b * b * 13, -b * b * 7); nodes.roof.rotation.set(-a * .07 - b * .28, 0, a * .02); nodes.roof.visible = b < .999; nodes.far.visible = tall || L < .6; nodes.wires.visible = L < .42; nodes.hedge.position.y = -2 * smooth(L, .36, .6); nodes.hedge.visible = L < .6; U.uReflOn.value = 1 - .96 * smooth(L, .3, .62); U.uHaze.value = 13 + 6 * near('over', st.cur) + 8 * lidAt;
    for (const k of ['L', 'R']) { // wide screens: open like a doll's house. Tall ones: swing right round and stack above the back wall.
      const h = hinges[k]; if (!tall) { h.pivot.rotation.y = h.s * lidAt * 1.02; continue; } const turn = smooth(lidAt, 0, .62), dock = smooth(lidAt, .30, 1);
      h.pivot.rotation.y = h.s * turn * Math.PI / 2; h.pivot.position.copy(h.at); h.pivot.position.x -= h.s * (HX + 2.54) * dock; h.pivot.position.y = (k === 'R' ? 3.0 : 6.0) * dock; h.pivot.position.z += Math.sin(dock * Math.PI) * 1.6; } U.uOpen.value = lidAt;
    if (held && Math.abs(scrollY - heldAt) > innerHeight * .3) put(false, true);
    if (lastMove && !drag) setHover(held ? null : pick(lastMove.clientX, lastMove.clientY), lastMove.clientX, lastMove.clientY);
    moveStock(dt, t); if (held?.peel) turnPeel(held, dt); const hk = clamp(held ? held.t : Math.max(0, ...products.map(o => o.t)), 0, 1); U.uDim.value = 1 - .52 * hk; st.F = lerp(st.focus, 2.1, hk); st.A = lerp(st.ap, 1.6, hk); if (hk && U.uSpot.value.w) U.uSpot.value.w *= 1 - hk * .5; if (book.dive) { st.F = lerp(st.F, cam.position.distanceTo(book.spot), book.dive); st.A *= 1 - smooth(book.dive, .1, .7); }
    hello.style.opacity = String(Math.max(0, 1 - st.cur / 34)); hello.inert = st.cur > 30; const i0 = has('in') ? at('in') : at('step') + 30; root.classList.toggle('hinting', st.cur > i0 && st.cur < i0 + 150 && !held);
    draw(t); if (passes && !shown) { shown = true; root.classList.add('drawn'); stats.drawn = performance.now(); }
    if (!reduced) { if (book.dive || book.busy) gov.rest = 30; else govern(ms, now); if (!door.inside) wake(); } else if (passes < 2 || mix.on || !root.dataset.pics || extra++ < 6) wake();
  }
  addEventListener('scroll', () => { if (dead) return; remember(); root.classList.toggle('past', scrollY > walk.offsetTop + walk.offsetHeight - 60); if (!reduced) wake(); }, { passive: true }); document.addEventListener('visibilitychange', wake); let rz; addEventListener('resize', () => { if (dead || (phone && Math.abs(innerWidth - vw) < 2)) return; holding = performance.now() + 600; layout(); restore(); clearTimeout(rz); rz = setTimeout(() => { layout(); restore(); makeTargets(); wake(); if (door.paper) { place(st.cur, time); draw(time); } /* nothing else draws behind the sheet */ }, 140); setTimeout(() => { restore(); wake(); }, 380); });
  // Getting ready, one small piece at a time: lettering, shaders, then everything drawn once out of sight.
  await breathe(); while (mail.length) { const [f, e] = mail.shift(); f(e); await breathe(); } mail = null;
  await Promise.race([Promise.all([fonts, marked]), new Promise(r => setTimeout(r, 1500))]); mark('fonts'); await repaint(); mark('painted'); if (!lettered) document.fonts.ready.then(() => { if (!dead) repaint(); }); await breathe();
  if (dead) return; layout(); makeTargets(); place(clamp(along0(), 0, total), 0); await breathe(); await Promise.all([noise, ...linking]);mark('compiled'); if (dead) return; const all = []; scene.traverse(o => { if (o.isMesh) all.push(o); });
  const warm = o => { const vis = o.visible, cull = o.frustumCulled, kids = o.children; o.visible = true; o.frustumCulled = false; o.children = []; R.setRenderTarget(rt.main); R.render(o, cam); o.visible = vis; o.frustumCulled = cull; o.children = kids; };
  const near1 = new Set(products.filter(o => o.q.zone !== 'window').map(o => o.mesh)), later = all.filter(o => near1.has(o)); // whatever is deeper in the shop can wait until the street is up
  for (const o of all) { if (near1.has(o)) continue; await breathe(); if (dead) return; warm(o); }
  for (const [m, a, b] of [[pCoc, 'main', 'coc'], [pBok[0], 'coc', 'bok'], [pBok[1], 'coc', 'bok'], [pDown, 'main', 'd0'], [pUp, 'd1', 'd0'], [pFin, 'main', 'coc']]) { await breathe(); blit(m, rt[a], rt[b]); }
  await breathe(); if (dead) return; mark('warmed'); ready = true; if (door.linked) { quietly(() => goTo('book', 'instant')); st.x = st.cur = at('book'); } remember(); wake(); if (!reduced) door.arrive(); (async () => { for (const o of later) { await new Promise(r => setTimeout(r, 40)); if (dead) return; warm(o); } })();
  one.ready(); // and now a link to one thing can put it in their hand
  window.__mart = { book, door, get going() { return going; }, rt, sheet, st, nodes, shots, starts: () => starts, take, put, products, U, R, places, un, gov, lit, mix, get level() { return level; }, get total() { return total; }, get lid() { return lidAt; }, get unit() { return unit; }, get tall() { return tall; }, boxes: w.boxes, tickets: w.faces.filter(f => f.ticket).map((f, i) => ({ i, o: f.o, u: f.u, v: f.v, part: f.part.name })), cam, ring, bellSpots, remember, get spot() { return spot; }, bench() { const t = performance.now(), px = new Uint8Array(4), g = R.getContext(); for (let i = 0; i < 40; i++) { draw(time + i * .016); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); } return (performance.now() - t) / 40; } };
}
