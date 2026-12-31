// The WebGL pond: one height field, one caustic map, one long dive.
import * as T from '../../vendor/three.module.min.js';
import * as G from './shaders.js';
const { L, WAVES } = G;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const A = s => '../../' + s;
const hash = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const lin = h => new T.Color(h || '#9fc4c8');

export async function createPond({ canvas, context, map, glow, dive, reduced, frame, swimTo, tag, isPortrait, standIn, onLost }) {
  const rest0 = () => new Promise(f => setTimeout(f));      // hand the page back between heavy steps
  const coarse = matchMedia('(pointer: coarse)').matches, small = coarse || innerWidth < 760;
  const r = new T.WebGLRenderer({ canvas, context, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: reduced });
  r.autoClear = false; r.outputColorSpace = T.LinearSRGBColorSpace; r.info.autoReset = false;
  await rest0();
  const F = T.HalfFloatType, scene = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, .05, 120); cam.rotation.order = 'YXZ';
  scene.matrixWorldAutoUpdate = true;
  const rt = (w, h, o = {}) => new T.WebGLRenderTarget(w, h, { type: F, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, ...o });
  const rep = { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping };
  const N = small ? 192 : 256, CN = small ? 384 : 640;
  let simA = rt(N, N, rep), simB = rt(N, N, rep); const hRT = rt(N, N, rep), cRT = rt(CN, CN, { ...rep, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, anisotropy: 4 });
  let bgRT, bg2, aRT, bRT, b1, b2;

  const n = dive.length, all = [...dive, ...(glow ? [glow] : [])];
  const DEPTH = map.depth, yCard = -DEPTH, FLOOR = yCard - 1.75;
  const U = { uT: { value: 0 }, uDepth: { value: DEPTH }, uHI: { value: 0 }, uHS: { value: glow ? 1 : 0 }, uFloorY: { value: FLOOR }, uSunUp: { value: 1 }, tH: { value: hRT.texture }, tC: { value: cRT.texture }, tBg: { value: null }, uCam: { value: new T.Vector3() }, uHP: { value: new T.Vector3(0, yCard, -4) }, uRes: { value: new T.Vector2() }, uAbove: { value: 1 } };
  const sh = Array.from({ length: 10 }, () => new T.Vector4()), shS = Array.from({ length: 10 }, () => new T.Vector4());
  const mat = (vertexShader, fragmentShader, uniforms = {}, o = {}) => new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...U, ...uniforms }, ...o });

  // full-screen passes
  const qCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), qGeo = new T.PlaneGeometry(2, 2), qMesh = new T.Mesh(qGeo); qMesh.frustumCulled = false; const qScene = new T.Scene(); qScene.add(qMesh);
  const pass = (m, target) => { qMesh.material = m; r.setRenderTarget(target); r.render(qScene, qCam); };
  const q = (f, u) => new T.ShaderMaterial({ vertexShader: G.quadVert, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false });
  const drops = Array.from({ length: 8 }, () => new T.Vector4()), dropR = Array.from({ length: 8 }, () => new T.Vector2());
  const mSim = q(G.simFrag, { tS: { value: null }, uPx: { value: 1 / N }, uDrop: { value: drops }, uDropR: { value: dropR }, uDamp: { value: .988 } });
  const mH = q(G.heightFrag, { tS: { value: null }, uPx: { value: 1 / N }, uT: U.uT, uAmb: { value: 1 } });
  const mBg = q(G.bgFrag, { ...U, uInvVP: { value: new T.Matrix4() }, uSteps: { value: small ? 12 : 24 } });
  const mBright = q(G.brightFrag, { tA: { value: null }, uD: { value: new T.Vector2() }, uTh: { value: .85 } });
  const mBlur = q(G.blurFrag, { tA: { value: null }, uD: { value: new T.Vector2() } });
  const mFinal = q(G.finalFrag, { tA: { value: null }, tB: { value: null }, tH: { value: hRT.texture }, uCross: { value: 0 }, uUnder: { value: 0 }, uAsp: { value: 1 }, uT: U.uT, uBloom: { value: .5 }, uDeep: { value: 0 } });
  await rest0();
  // caustic grid
  const cg = new T.PlaneGeometry(1.24, 1.24, small ? 200 : 300, small ? 200 : 300); cg.translate(.5, .5, 0);
  const cMesh = new T.Mesh(cg, new T.ShaderMaterial({ vertexShader: G.causVert, fragmentShader: G.causFrag, uniforms: { tH: { value: hRT.texture }, uN: { value: CN } }, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendEquation: T.AddEquation, depthTest: false, depthWrite: false, side: T.DoubleSide }));
  cMesh.frustumCulled = false; const cScene = new T.Scene(); cScene.add(cMesh);

  await rest0();
  // lettering
  await Promise.race([Promise.all([document.fonts.load('400 200px "Bagel Fat One"'), document.fonts.load('700 20px "Zen Maru Gothic"')]), new Promise(f => setTimeout(f, 900))]);
  const lettering = (lines, w, h, size, lead, align = 'center') => {
    const c = document.createElement('canvas'), t = new T.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = T.NoColorSpace; t.premultiplyAlpha = false;
    t.draw = () => { c.width = w; c.height = h; const g = c.getContext('2d'); g.clearRect(0, 0, w, h); g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; g.textAlign = align;
      let px = size; g.font = `400 ${px}px "Bagel Fat One", "Arial Rounded MT Bold", sans-serif`; const wide = Math.max(...lines.map(l => g.measureText(l[0]).width)); if (wide > w * .97) { px *= w * .97 / wide; g.font = `400 ${px}px "Bagel Fat One", "Arial Rounded MT Bold", sans-serif`; }
      lines.forEach(([s, dx = 0], i) => g.fillText(s, (align === 'center' ? w / 2 : w * .015) + dx * px, h / 2 + px * (.36 + (i - (lines.length - 1) / 2) * lead))); t.needsUpdate = true; };
    t.draw(); document.fonts.ready.then(() => document.fonts.load('400 200px "Bagel Fat One"')).then(t.draw).catch(() => {}); return t;
  };
  await rest0();
  const big = small ? 1024 : 2048;
  const tName = lettering([["Wooper's"], ['Mart']], big, big / 2, big * .272, .84), tLine = lettering([['The deeper'], ['you swim, the'], ['higher the price.']], big, big / 2, big * .155, .98, 'center');
  const shU = { uSh: { value: sh }, uShS: { value: shS } };
  const bed = new T.Mesh(new T.PlaneGeometry(70, 70).rotateX(-Math.PI / 2), mat(G.worldVert, G.bedFrag, { ...shU, uFade: { value: 1 }, uLs: { value: 1 }, tL: { value: tName }, uLP: { value: new T.Vector4(0, -.7, 0, 1) } }, { transparent: true, depthWrite: false })); bed.position.y = -2.3; bed.renderOrder = 1;
  const typeGeo = new T.PlaneGeometry(1, .5, 90, 45);
  const name = new T.Mesh(typeGeo.clone().rotateX(-Math.PI / 2), mat(G.typeVert, G.typeFrag, { ...shU, tL: { value: tName }, uFade: { value: 1 }, uLie: { value: 1 }, uWob: { value: .55 }, uTint: { value: new T.Color(.98, 1.0, .97) } }, { transparent: true, depthWrite: false, side: T.DoubleSide })); name.position.y = -.62; name.renderOrder = 2; name.frustumCulled = false;
  const line = new T.Mesh(typeGeo, mat(G.typeVert, G.typeFrag, { ...shU, tL: { value: tLine }, uFade: { value: 1 }, uLie: { value: 0 }, uWob: { value: .25 }, uTint: { value: new T.Color(.0, .055, .085) } }, { transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide })); line.renderOrder = 6; line.frustumCulled = false;
  const surfGeo = new T.PlaneGeometry(90, 90).rotateX(-Math.PI / 2);
  const top = new T.Mesh(surfGeo, mat(G.worldVert, G.topFrag, { tA: { value: null }, uVP: { value: new T.Matrix4() }, uGlint: { value: 1.6 } }, { depthWrite: false })); top.renderOrder = 0;
  const under = new T.Mesh(surfGeo, mat(G.worldVert, G.underFrag, {}, { side: T.BackSide })); under.renderOrder = 0;
  const bgq = new T.Mesh(qGeo, mat(G.quadVert, G.bgDraw, {}, { depthTest: false, depthWrite: false })); bgq.frustumCulled = false; bgq.renderOrder = -1;
  const spots = Array.from({ length: 48 }, () => new T.Vector4());
  const floor = new T.Mesh(new T.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), mat(G.worldVert, G.floorFrag, { uSpot: { value: spots }, uFade: { value: 1 } })); floor.position.y = FLOOR;
  const mN = small ? 260 : 620, mp = new Float32Array(mN * 3), ms = new Float32Array(mN); for (let i = 0; i < mN; i++) { mp[i * 3] = hash(i) * 13; mp[i * 3 + 1] = hash(i + 999) * 8; mp[i * 3 + 2] = hash(i + 4999) * 11; ms[i] = hash(i + 8999); }
  const mg = new T.BufferGeometry(); mg.setAttribute('position', new T.BufferAttribute(mp, 3)); mg.setAttribute('seed', new T.BufferAttribute(ms, 1));
  const motes = new T.Points(mg, mat(G.moteVert, G.moteFrag, { uPR: { value: 1 } }, { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor })); motes.frustumCulled = false; motes.renderOrder = 8;
  scene.add(motes, bed, name, line, top, under, bgq, floor);

  await rest0();
  // weed, stems and stones
  const plants = (() => { const at = [], how = []; const pads = [[-3.6, -4.6], [3.5, -3.7], [5.6, -8.2], [-7.4, -9.6], [.9, -11.5], [-2.2, -15.5], [9, -14]];
    pads.forEach(([x, z], i) => { at.push(x, 0, z, 24 + hash(i) * 8); how.push(.10 + hash(i + 3) * .05, hash(i + 20), 1, 0); });
    const m = small ? 46 : 84; for (let i = 0; i < m; i++) { const k = i / m, edge = hash(i + 70) < .5 ? -1 : 1, near = i % 9 === 0, z = near ? -2.6 - hash(i + 31) : -7.4 - hash(i + 200) * 11, half = -z * .60, len = 15 + hash(i + 77) * 10; at.push(edge * (near ? half * (1.08 + hash(i) * .16) : half * (.22 + hash(i + 5) * 1.05)), -10.5 - hash(i + 150) * 6 - k * 2, z, len); how.push(near ? .16 : .22 + hash(i + 9) * .34, hash(i + 11), 0, near ? 1 : 3); }
    const strip = new T.PlaneGeometry(1, 1, 2, 44), g = new T.InstancedBufferGeometry(); g.index = strip.index; g.setAttribute('position', strip.attributes.position); g.setAttribute('uv', strip.attributes.uv);
    g.setAttribute('aAt', new T.InstancedBufferAttribute(new Float32Array(at), 4)); g.setAttribute('aHow', new T.InstancedBufferAttribute(new Float32Array(how), 4)); g.instanceCount = at.length / 4;
    const me = new T.Mesh(g, mat(G.plantVert, G.plantFrag, { uSqueeze: { value: 1 } }, { side: T.DoubleSide, alphaToCoverage: true })); me.frustumCulled = false; me.renderOrder = 1; return me; })();
  const boulder = seed => { const g = new T.SphereGeometry(1, 72, 48), p = g.attributes.position, v = new T.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const a = v.x * 1.7 + seed * 5, b = v.y * 1.9 + seed * 3, c = v.z * 1.6 + seed; const n = Math.sin(a + Math.sin(b * 1.3)) * Math.cos(c + Math.sin(a * .7)) * .15 + Math.sin(b * 2.1 + a) * Math.sin(c * 2.3) * .05; v.multiplyScalar(1 + n); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals();
    const N2 = g.attributes.normal; for (let r0 = 0; r0 <= 48; r0++) { const a = r0 * 73, b = a + 72; v.fromBufferAttribute(N2, a); tmpV.fromBufferAttribute(N2, b); v.add(tmpV).normalize(); N2.setXYZ(a, v.x, v.y, v.z); N2.setXYZ(b, v.x, v.y, v.z); } return g; };
  const tmpV = new T.Vector3(), rocks = []; for (const k of [1, 2.3, 4.1]) { await rest0(); rocks.push(boulder(k)); }
  const stoneMat = mat(G.stoneVert, G.stoneFrag);
  // x, y, z, width, height, depth
  const stones = [[-9.5, -33, -14, 6.5, 4.6, 6], [10.5, -31, -17, 7, 5, 6], [-6.8, -39.5, -9.5, 3.6, 4.4, 4], [8.2, -40, -12, 4.8, 5.6, 5], [1, -45.5, -27, 13, 7, 7], [-9.4, -48, -13, 5, 5, 5], [8, -50, -10.5, 3.7, 3.1, 4], [-15, -56, -25, 9, 9, 8], [14, -57, -26, 9, 8, 8], [-9.2, -FLOOR * -1 + .6, -15, 5, 3.6, 4], [10, FLOOR + .3, -16.5, 6, 4.4, 5], [1.5, FLOOR - 1, -24, 9, 5, 6]]
    .map(([x, y, z, a, b, c], i) => { const m = new T.Mesh(rocks[i % 3], stoneMat); m.position.set(x, i === 9 ? FLOOR + .6 : y, z); m.userData.x = x; m.scale.set(a, b, c); m.rotation.y = i * 1.7; m.renderOrder = 0; scene.add(m); return m; });
  scene.add(plants);
  const dressing = cy => { plants.visible = cy < -.05 && cy > -44; for (const m of stones) m.visible = Math.abs(m.position.y - cy) < m.scale.y * 1.3 + (cam.position.z - m.position.z) * .62; };

  // products
  const white = new T.DataTexture(new Uint8Array([200, 220, 225, 255]), 1, 1); white.needsUpdate = true;
  const boxGeo = new T.BoxGeometry(1, 1, 1);
  const layers = (count, w, h, d) => { const pos = [], uv = [], nor = [], lay = [], idx = []; for (let i = 0; i < count; i++) { const z = d / 2 - d * i / Math.max(count - 1, 1), b = i * 4; pos.push(-w / 2, -h / 2, z, w / 2, -h / 2, z, w / 2, h / 2, z, -w / 2, h / 2, z); uv.push(0, 0, 1, 0, 1, 1, 0, 1); for (let k = 0; k < 4; k++) { nor.push(0, 0, 1); lay.push(i / count); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('layer', new T.Float32BufferAttribute(lay, 1)); g.setIndex(idx); return g; };
  await rest0();
  const items = all.map((p, i) => {
    const isBox = p.kind === 'box' && p.front, photo = !isBox && p.kind !== 'card' && p.kind !== 'free', face = isBox ? p.front : p.cut || { w: 1, h: 1 };
    const asp = face.w / face.h || 1, area = p.kind === 'card' ? 1.42 : 1.62, w = area * Math.sqrt(asp), h = area / Math.sqrt(asp), d = isBox ? clamp((p.depth || .2) * w, .05, 1.1) : p.kind === 'card' ? .018 : photo ? .05 : .11;
    const solid = isBox || photo, edge = (isBox && p.edge || ['#f4f7f6', '#f4f7f6', '#ffffff', '#dfe7e6']).map(lin);
    const m = mat(G.prodVert, G.prodFrag, { tMap: { value: white }, tSpine: { value: white }, uEdge: { value: edge }, uSize: { value: new T.Vector3(w, h, d) }, uPal: { value: lin(p.palette?.[isBox ? 0 : 2] || p.edge?.[0]) }, uHas: { value: 0 }, uAct: { value: 0 }, uClip: { value: 0 }, uHover: { value: 0 }, uLit: { value: 0 }, uSolid: { value: 0 }, MM: { value: null } }, { defines: { ...(solid ? { BOX: 1 } : {}), ...(p.kind === 'card' ? { CARD: 1 } : {}), ...(isBox && p.spine ? { SPINE: 1 } : {}) }, side: solid ? T.FrontSide : T.DoubleSide, transparent: true, blending: T.NoBlending });
    if (!solid) m.alphaToCoverage = true;
    const geo = solid ? new T.BoxGeometry(w, h, d) : layers(p.kind === 'card' ? 4 : 12, w, h, d);
    if (solid) geo.setAttribute('layer', new T.BufferAttribute(new Float32Array(geo.attributes.position.count), 1));
    const mesh = new T.Mesh(geo, m); mesh.renderOrder = 4; m.uniforms.MM.value = mesh.matrixWorld;
    const hit = new T.Mesh(boxGeo); hit.scale.set(w, h, Math.max(d, .1)); hit.visible = false; mesh.add(hit); scene.add(mesh);
    map.stops[i].it = null; const it = { p, i, w, h, d, solid, mesh, hit, m, u: m.uniforms, pos: new T.Vector3(), vel: new T.Vector3(), rot: new T.Vector3(), rv: new T.Vector3(), sc: 1, act: 0, spin: 0, spinV: 0, hov: 0, seed: hash(i + 1), side: map.stops[i].side, stop: map.stops[i], band: map.stops[i].band, card: p === glow, foc: 0, float: map.floats.indexOf(p) };
    hit.userData.it = it; return it;
  });
  const card = items.find(i => i.card) || null, crowd = items.filter(i => i !== card);

  // textures arrive in dive order, one upload per idle moment
  const load = async src => { const img = new Image(); img.src = A(src); await img.decode(); const t = new T.Texture(img); t.colorSpace = T.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = small ? 4 : 8; t.needsUpdate = true; r.initTexture(t); return t; };
  const blank = it => { const f = it.solid && it.p.front || it.p.cut || { w: 1, h: 1 }, t = new T.CanvasTexture(standIn(it.p, f.w, f.h)); t.colorSpace = T.SRGBColorSpace; it.u.tMap.value = t; it.ready = 1; };
  const fill = async it => { try { const f = it.solid && it.p.front ? it.p.front : it.p.cut; if (!f) return blank(it); it.u.tMap.value = await load(f.src); it.ready = 1; if (it.p.spine && it.solid) load(it.p.spine.src).then(t => { it.u.tSpine.value = t; }).catch(() => { it.m.defines = { BOX: 1 }; it.m.needsUpdate = true; }); } catch { blank(it); } };
  const surfCount = () => Math.min(map.floats.length, portrait ? (H < 640 ? 4 : 5) : 8), floaters = () => items.filter(i => i.float >= 0 && i.float < surfCount()).sort((a, b) => a.float - b.float);
  let portrait = isPortrait(), W = 1, H = 1, q0 = 1, camH = 8, halfW = 5, halfH = 3.3;

  // where things float on the first screen, as fractions of what the camera can see
  const spotsWide = [[-.80, -.46, .20], [.80, -.46, -.16], [-.86, .10, -.22], [.85, .30, .18], [.32, -.70, .10], [.50, .62, -.12], [-.40, -.74, -.1], [.06, .74, .08]];
  const spotsTall = [[-.48, -.80, .2], [.50, -.78, -.16], [-.54, .09, -.18], [.54, .10, .16], [.08, .35, -.10]];

  // ---- camera path --------------------------------------------------------
  let keys = [];
  function path() {
    const V = map.v, k = [[0, camH, -76, camH * .2], [V * .30, camH * .74, -77, camH * .14], [V * .78, .0, -74, 0], [V * 1.02, -1.25, -14, 0], [V * 1.26, -1.9, 46, 0], [V * 1.46, -2.2, 45, 0]];
    for (const b of map.bands) { if (b.type === 'glow') { k.push([b.c - b.h * .24, yCard + .15, -3, 0], [b.c + b.h * .2, yCard + .1, -3, 0]); continue; } const d = -b.y / DEPTH, p = ({ solo: -3, group: -3, giant: 7 })[b.type] - 9 * smooth(.5, .8, d); k.push([b.c - b.h * .3, b.y + .35, p, 0], [b.c + b.h * .3, b.y - .35, p, 0]); }
    if (!card) k.push([map.end - V * .5, yCard + .3, -4, 0]);
    k.push([map.end - V * .55, yCard + (portrait ? 1.5 : 1.05), -9, portrait ? 6.4 : 3.5], [map.end, yCard + (portrait ? 1.2 : .75), portrait ? -17 : -15.5, portrait ? 6.8 : 3.7]);
    k.sort((a, b) => a[0] - b[0]); keys = k.filter((a, i) => !i || a[0] > k[i - 1][0] + 1);
    const m = keys.map((_, i) => [1, 2, 3].map(c => { if (!i || i === keys.length - 1) return 0; const a = keys[i - 1], b = keys[i], d = keys[i + 1], s0 = (b[c] - a[c]) / (b[0] - a[0]), s1 = (d[c] - b[c]) / (d[0] - b[0]); return s0 * s1 <= 0 ? 0 : 2 * s0 * s1 / (s0 + s1); }));
    keys.m = m;
  }
  const at = s => { if (s <= keys[0][0]) return keys[0].slice(1); const e = keys.at(-1); if (s >= e[0]) return e.slice(1); let i = 1; while (keys[i][0] < s) i++; const a = keys[i - 1], b = keys[i], h = b[0] - a[0], t = (s - a[0]) / h, t2 = t * t, t3 = t2 * t; return [1, 2, 3].map((c, j) => (2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * h * keys.m[i - 1][j] + (-2 * t3 + 3 * t2) * b[c] + (t3 - t2) * h * keys.m[i][j]); };

  let lastRaw = -1, movedAt = 0; const camMove = new T.Vector3(), camWas = new T.Vector3();
  function rest(y) {
    const V = map.v, B = map.bands; if (!B.length || y < V * .45) return y < V * .45 ? 0 : y; if (y < B[0].c - B[0].h * .5) return V * 1.4;
    for (const b of B) { const q = (y - b.c) / b.h, k = b.type === 'glow' ? .2 : .26; if (q > -.5 && q <= .5) { if (b.type === 'glow' && q > .35) break; return b.c + clamp(q, -k, k) * b.h; } }
    return Math.max(y, map.end - V * .72);
  }
  let quality = 1;
  function resize() {
    portrait = isPortrait(); W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight;
    const cap = Math.sqrt((small ? 1.5e6 : 3.6e6) / (W * H)); q0 = Math.min(devicePixelRatio || 1, small ? 1.5 : 2, cap) * quality;
    const w = Math.round(W * q0), h = Math.round(H * q0); r.setPixelRatio(1); r.setSize(w, h, false);
    for (const t of [bgRT, bg2, aRT, bRT, b1, b2]) t?.dispose();
    bgRT = rt(w / 3 | 0, h / 3 | 0); bg2 = rt(w / 3 | 0, h / 3 | 0); aRT = rt(w, h, { depthBuffer: true, samples: 0 }); bRT = rt(w, h, { depthBuffer: true, samples: 4 }); b1 = rt(w / 4 | 0, h / 4 | 0); b2 = rt(w / 4 | 0, h / 4 | 0);
    U.uRes.value.set(w, h); motes.material.uniforms.uPR.value = h / 330; U.tBg.value = bgRT.texture; top.material.uniforms.tA.value = aRT.texture; mFinal.uniforms.tA.value = bRT.texture; mFinal.uniforms.tB.value = b1.texture; mFinal.uniforms.uAsp.value = W / H;
    cam.aspect = W / H; cam.fov = 40; cam.updateProjectionMatrix();
    camH = portrait ? 11.4 : 8.6; const tn = Math.tan(20 * Math.PI / 180); halfH = camH * 1.02 * tn; halfW = halfH * cam.aspect;
    const short = !portrait && H < 480, nw = portrait ? halfW * 1.86 : Math.min(halfW * 1.50, halfH * (short ? 2.35 : 2.9)); plants.material.uniforms.uSqueeze.value = portrait ? .56 : 1; for (const m of stones) m.position.x = m.userData.x * (portrait ? .62 : 1);
    name.scale.setScalar(nw); name.position.z = portrait ? -halfH * .37 : -halfH * (short ? .24 : .06); name.position.x = 0; bed.material.uniforms.uLP.value.set(0, -.62, name.position.z, nw);
    const lw = portrait ? 6.0 * cam.aspect * .67 : 5.2; line.scale.setScalar(lw); path();
  }

  // ---- input --------------------------------------------------------------
  const ptr = { x: 0, y: 0, nx: 0, ny: 0, on: false, moved: 0, last: null, sx: 0, sy: 0 }, ray = new T.Raycaster(), v2 = new T.Vector2(), hitP = new T.Vector3(), queue = [];
  const isUI = e => e.target.closest?.('a,button,dialog');
  const setPtr = (x, y) => { ptr.x = x; ptr.y = y; ptr.nx = x / W * 2 - 1; ptr.ny = 1 - y / H * 2; ptr.on = true; ptr.moved = performance.now(); };
  const waterPoint = () => { ray.setFromCamera(v2.set(ptr.nx, ptr.ny), cam); const o = ray.ray.origin, d = ray.ray.direction; if (o.y <= .05 || d.y >= -.05) return null; const t = -o.y / d.y; return hitP.set(o.x + d.x * t, 0, o.z + d.z * t); };
  const wet = () => cam.position.y < .05;
  const uvAt = () => { if (wet()) return [(ptr.nx * .5 + .5) * W / H * .42 + .1, (ptr.ny * .5 + .5) * .42 + .1]; const p = waterPoint(); return p && [p.x / L, p.z / L]; };
  const stir = () => { const u = uvAt(); if (!u) { ptr.last = null; return; } if (ptr.last && !wet() === !ptr.wasWet) { const dx = u[0] - ptr.last[0], dz = u[1] - ptr.last[1], sp = Math.hypot(dx, dz); if (sp > .0015 && sp < .4) queue.push([ptr.last[0], ptr.last[1], dx, dz, .013, -Math.min(sp * 1.5, .034)]); if (sp <= .0015) return; } ptr.last = u; ptr.wasWet = wet(); };
  const pick = () => { ray.setFromCamera(v2.set(ptr.nx, ptr.ny), cam); const h = ray.intersectObjects(items.filter(i => i.mesh.visible).map(i => i.hit), false)[0]; return h ? h.object.userData.it : null; };
  let hover = null, drag = null, called = null, down = null;
  const splash = (k = 1) => { const u = uvAt(); if (u) queue.push([u[0], u[1], 0, 0, .020, -.11 * k]); };
  if (!reduced) {
    addEventListener('pointermove', e => { setPtr(e.clientX, e.clientY); if (drag) { const dx = e.clientX - drag.x; drag.it.spinV = dx * .011 * 60; drag.it.spin += dx * .011; drag.x = e.clientX; drag.far += Math.abs(dx); return; } stir(); }, { passive: true });
    addEventListener('touchmove', e => { const t = e.touches[0]; setPtr(t.clientX, t.clientY); if (!drag) stir(); }, { passive: true });
    addEventListener('pointerdown', e => { if (isUI(e)) return; setPtr(e.clientX, e.clientY); ptr.last = null; stir(); const it = pick(); down = { it, x: e.clientX, y: e.clientY, sy: scrollY }; if (it && it.act > .6) drag = { it, x: e.clientX, far: 0 }; else splash(1); }, { passive: true });
    const up = e => { const d = down, g = drag; down = drag = null; ptr.last = null; if (e.type === 'pointercancel' || !d) return; if (g && g.far > 6) return; if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 9 || Math.abs(scrollY - d.sy) > 6) return; if (d.it && d.it !== called && (d.it.act < .6 || d.it.stop.mini)) call(d.it); else if (!d.it && called && !map.travelling) release(); if (e.pointerType !== 'mouse') ptr.on = false; };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    document.addEventListener('pointerleave', () => { ptr.on = false; });
  }
  // picking something up: it comes to you, and the two of you go down together
  function call(it) {
    if (it.card || !it.stop.mini || Math.abs(sy - it.band.c) > it.band.h * .42) { called = it; it.home = false; map.chosen = it.stop; map.travelling = true; it.vel.y += wet() ? 0 : 2.4; tag.classList.remove('on');
      swimTo(it.stop.c, whole => { if (called !== it) return; if (whole) it.home = true; else release(); }); }
    else { called = it; it.home = true; map.chosen = it.stop; map.travelling = false; }
  }
  function release() { called = map.chosen = null; map.travelling = false; }

  // ---- motion -------------------------------------------------------------
  const wave = (x, z, t) => { let h = 0, gx = 0, gz = 0; for (const w of WAVES) { const f = w.x * x + w.z * z - w.w * t + w.p, c = Math.cos(f); h += w.a * Math.sin(f); gx += w.a * w.x * c; gz += w.a * w.z * c; } return [h, gx, gz]; };
  const tP = new T.Vector3(), tR = new T.Vector3(), tmp = new T.Vector3(), fwd = new T.Vector3(), stage = new T.Vector3();
  const D = 4.7; let sy = scrollY, time = reduced ? 21.4 : 8, first = true, gather = 0, stirAcc = 0;
  const seat = crowd.map((_, k) => { const rows = [7, 10, 13, 17]; let row = 0, i = k; while (i >= rows[row] && row < 3) i -= rows[row++]; const left = crowd.length - rows.slice(0, row).reduce((a, b) => a + b, 0), c = Math.min(rows[row], left); return { row, f: c > 1 ? i / (c - 1) * 2 - 1 : 0, c }; });

  // how a group hangs together: x and y as fractions of half the view, w and h as shares of it
  const GW = { 1: [[0, .1, .3, .5]], 2: [[-.40, .16, .28, .50], [.40, .04, .28, .50]], 3: [[-.58, .22, .23, .42], [0, .02, .23, .42], [.58, .24, .23, .42]], 4: [[-.68, .26, .185, .40], [-.225, -.02, .185, .40], [.225, .28, .185, .40], [.66, .00, .185, .40]],
    5: [[-.60, .50, .17, .25], [0, .54, .17, .25], [.60, .48, .17, .25], [-.31, -.36, .17, .25], [.31, -.34, .17, .25]], 6: [[-.60, .52, .17, .24], [0, .46, .17, .24], [.60, .54, .17, .24], [-.60, -.32, .17, .24], [0, -.38, .17, .24], [.60, -.30, .17, .24]] };
  // phones: rows measured in pixels between the header and the bottom edge, so nothing runs under either
  const seatIn = st => { const n = st.of, j = st.j, px = y => 1 - 2 * y / H, tiny = H < 640;
    if (!portrait && H < 480) { const w = 1.76 / n; return { x: (j - (n - 1) / 2) * w - .04, y: .15 + (j % 2 ? -.06 : .06), w: Math.min(.28, .76 / n), h: .37, beside: 0 }; }
    if (!portrait) { const s = (GW[n] || GW[6])[j % 6]; return { x: s[0], y: s[1], w: s[2], h: s[3], beside: 0 }; }
    const top = 72, area = H - top - 26;
    if (n <= 4) { const row = area / Math.max(n, 2.6), left = j % 2 === 0; return { x: left ? -.48 : .46, y: px(top + area / 2 + (j - (n - 1) / 2) * row), w: .42, h: Math.min(.22, row * .8 / H), beside: left ? 1 : -1 }; }
    const one = n % 2 && j === n - 1, R = area * (n % 2 ? .365 : 1 / 3), ph = Math.min(.15 * H, R - (tiny ? 104 : 140));
    return { x: one ? -.46 : j % 2 ? .47 : -.47, y: px(one ? top + 2 * R + (area - 2 * R) / 2 : top + (j >> 1) * R + ph / 2 + 4), w: .40, h: ph / H, beside: one ? 1 : 0 }; };
  function place(dt) {
    const V = map.v, t = time, cy = cam.position.y, sN = surfCount();
    const vh = 2 * D * Math.tan(20 * Math.PI / 180), vw = vh * cam.aspect;
    gather = smooth((card ? card.stop.c + card.stop.h * .12 : map.end - V * 1.5), (card ? card.stop.c + card.stop.h * .62 : map.end - V * .5), sy);
    const hs = U.uHP.value; let shi = 0; for (const s of shS) s.z = 0; let sp = 0;
    const ch = called && !map.travelling ? called : null;
    for (const it of items) {
      const k = it.i, st = it.stop, b = it.band, s0 = it.seed, onTop = it.float >= 0 && it.float < sN; st.q = (sy - b.c) / b.h;
      let act = it.card ? smooth(-.62, -.30, st.q) : 1 - smooth(.33, .5, Math.abs(st.q));
      const aside = ch && it !== ch && b === ch.band; if (aside) act = 0; if (map.travelling) act = it === called ? 1 : it.card ? act : 0;
      it.act += (act - it.act) * (1 - Math.exp(-dt * (it === called ? 7 : 11)));
      const a = it.act, solo = b.type !== 'group' || it === called; it.foc += ((solo ? 1 : 0) - it.foc) * (1 - Math.exp(-dt * 6));
      const lay = b.type === 'group' ? seatIn(st) : null, lx = lay ? lay.x : it.side * .45, ly = lay ? lay.y : 0;
      // before its turn it waits further down and back; after, it goes by you, up and to the side
      const gone = smooth(-.12, .16, st.q), out = lx || .3;
      tP.set(mix(lx * (portrait ? 2.2 : 5.2), Math.sign(out) * (portrait ? 1.7 : 3.6) + lx * 2, gone) + Math.sin(t * .23 + s0 * 9) * .35, b.y + mix(-1.5 + ly * 1.6, 2.6 + ly, gone) + Math.sin(t * .4 + s0 * 20) * .22, mix(-9.5 - s0 * 3, -3.6 - s0 * 1.6, gone));
      tR.set(Math.sin(t * .31 + s0 * 7) * .22, it.side * .55 + Math.sin(t * .17 + s0 * 5) * .5, Math.sin(t * .27 + s0 * 11) * .16 + (s0 - .5) * .5);
      if (aside) tP.set(lx * (portrait ? 3 : 8), b.y - 2.6 + ly, -14 - s0 * 2);
      let sc = 1.05;
      if (it.card) { tP.set(0, yCard, -4); sc = 1; }
      // floating on the surface
      if (onTop) {
        const f = (portrait ? spotsTall : spotsWide)[it.float], fk = it.float, go = 1 - smooth(V * (.74 + fk * .03), V * (1.24 + fk * .03), sy);
        if (go > 0) {
          const x = f[0] * halfW, z = f[1] * halfH, w = wave(x, z, t), sub = it.solid ? (fk % 4 === 1 ? -.12 : 0) : (fk % 2 ? -.42 : .16);
          tmp.set(x + Math.sin(t * .21 + s0 * 30) * .10, w[0] * 1.6 + sub + (it.solid ? -it.d * .12 : 0), z + Math.cos(t * .18 + s0 * 17) * .10); tP.lerp(tmp, go);
          tR.set(mix(tR.x, -Math.PI / 2 + w[2] * 1.6 + Math.sin(t * .7 + s0 * 8) * .035, go), mix(tR.y, 0, go), mix(tR.z, f[2] + Math.sin(t * .24 + s0 * 12) * .07, go)); tR.y += -w[1] * 1.5 * go;
          sc = mix(sc, portrait ? Math.min(.84, (fk === 4 ? 1.02 : 1.7) / it.h) : 1.0, go); it.go = go;
        } else it.go = 0;
        const under = it.go || 0; if (under > .05 && shi < 10) { sh[shi].set(it.pos.x, it.pos.z, -it.rot.z, it.pos.y); shS[shi].set(it.w * .5 * it.sc, it.h * .5 * it.sc, under, 0); shi++; }
      }
      // gathered round the light at the bottom
      let g = 0;
      if (!it.card && gather > 0) {
        const s = seat[k], R = portrait ? [2.5, 3.6, 4.7, 5.8][s.row] : [3.7, 5.0, 6.3, 7.6][s.row], span = portrait ? [1.25, 1.0, .85, .75][s.row] : [1.62, 1.28, 1.08, .95][s.row], th = s.f * span * (.42 + .58 * Math.min(1, s.c / 7)) + (s.row % 2 ? .06 : 0);
        g = smooth(k / n * .35, .65 + k / n * .35, gather); const fs = portrait ? .74 : .92;
        tmp.set(Math.sin(th) * R * (portrait ? .82 : 1.22), FLOOR + it.h * .5 * fs + s.row * (portrait ? 1.35 : 1.18) + (s.row ? Math.sin(t * .5 + s0 * 14) * .07 : -.02), -4 - Math.cos(th) * R * .95 + .3);
        tP.lerp(tmp, g); const face = Math.atan2(cam.position.x * .6 - tmp.x, cam.position.z + 1 - tmp.z) * .75; tR.set(mix(tR.x, -.05 + s.row * .06, g), mix(tR.y, face + (s0 - .5) * .35, g), mix(tR.z, (s0 - .5) * (s.row ? .2 : .07), g)); sc = mix(sc, fs, g);
        if (g > .4 && s.row === 0 && sp < 48) spots[sp++].set(it.pos.x, it.pos.z, it.w * .46 * it.sc, smooth(.4, 1, g));
      }
      // on stage: in front of you, whichever way you are heading
      if (a > .001) {
        const qn = clamp(st.q ?? 0, -.6, .6), fit = portrait ? Math.min(vw * .74 / (it.w + it.d * .3), vh * .40 / it.h) : Math.min(vw * .40 / (it.w + it.d * .35), vh * .60 / it.h);
        if (it.card) {
          const pull = smooth(st.c + st.h * .22, map.end - V * .55, sy); const ss = portrait ? Math.min(fit * (H < 640 ? .78 : 1), 1.55) : Math.min(fit, 1.95);
          tmp.set(mix(portrait ? 0 : -it.side * -1.28, 0, pull), yCard + (portrait ? (H < 640 ? .80 : .60) : .1) * (1 - pull) + mix(0, portrait ? .5 : .22, pull) + Math.sin(t * .8) * .05, mix(-D + .1, -4.1, pull)); tP.lerp(tmp, a);
          tR.set(mix(tR.x, Math.sin(t * .53) * .10, a), mix(tR.y, Math.sin(t * .42) * .48 - ptr.nx * .3 * (ptr.on ? 1 : 0), a), Math.sin(t * .37) * .04); sc = mix(sc, mix(ss, 1.04, pull), a);
        } else {
          const hugeP = b.type === 'giant' && !st.mini, f1 = hugeP ? (portrait ? Math.min(vw * 1.02 / (it.w + it.d * .3), vh * .56 / it.h) : Math.min(vw * .49 / (it.w + it.d * .35), vh * .93 / it.h)) : fit, F = it.foc;
          const breathe = Math.sin(t * .9 + s0 * 5) * .035; let px = portrait ? 0 : it.side * vw * (hugeP ? .20 : .205), py = (portrait ? vh * (hugeP ? .165 : .185) : vh * -.005) - qn * vh * .16, pz = -D, ps = f1;
          if (lay) { const zz = -D - (s0 - .4) * .9 - (ch && it !== ch ? 2.6 : 0), kz = -zz / D, gs = Math.min(vw * lay.w / (it.w + it.d * .4), vh * lay.h / it.h) * (-(-D - (s0 - .4) * .9) / D), spread = ch && it !== ch ? 1.25 : 1;
            px = mix(lay.x * vw * .5 * kz * spread, px, F); py = mix((lay.y * vh * .5 - qn * vh * .03) * kz, py, F); pz = mix(zz, pz, F); ps = mix(gs, f1, F); }
          fwd.set(px, py + breathe, pz).applyQuaternion(cam.quaternion).add(cam.position); tP.lerp(fwd, a);
          const lim = (it.solid ? 1 : .42) * mix(.75, 1, F); const yaw = (-it.side * (hugeP ? .42 : .50) - qn * it.side * 1.15 + Math.sin(t * .45 + s0 * 4) * .13 + (ptr.on ? ptr.nx * .22 : 0)) * lim;
          tR.set(mix(tR.x, cam.rotation.x * .9 + (hugeP ? -.02 : .10) + Math.sin(t * .6) * .04 - (ptr.on ? ptr.ny * .12 : 0), a), mix(tR.y, yaw, a), mix(tR.z, Math.sin(t * .5 + s0 * 3) * .035 + (lay ? (s0 - .5) * .16 * (1 - F) : 0), a)); sc = mix(sc, ps, a);
        }
      }
      // pushing things about with the pointer
      if (ptr.on && !drag && !reduced && (it.go || 0) > .5 && !wet()) { const w = waterPoint(); if (w) { const dx = it.pos.x - w.x, dz = it.pos.z - w.z, d = Math.hypot(dx, dz), f = Math.exp(-d * d * 1.1) * clamp(1 - (performance.now() - ptr.moved) / 260); it.vel.x += dx * f * dt * 16; it.vel.z += dz * f * dt * 16; it.rv.z += dx * f * dt * 5; it.rv.x += dz * f * dt * 9; it.rv.y -= dx * f * dt * 9; } }
      // springs with drag: buoyant when resting, firmer when called
      if (a > .02) it.pos.addScaledVector(camMove, a * .92);
      if (first) { it.pos.copy(tP); it.rot.copy(tR); it.sc = sc; }
      const K = mix(13, it === called ? 130 : 60, a), C = mix(4.8, it === called ? 19 : 12.5, a), RK = mix(9, 26, a), RC = mix(3.4, 6.6, a), steps = Math.ceil(dt / .017), h = dt / steps;
      for (let s = 0; s < steps; s++) {
        it.vel.addScaledVector(tmp.copy(tP).sub(it.pos), K * h); it.vel.multiplyScalar(Math.exp(-C * h)); it.pos.addScaledVector(it.vel, h);
        it.rv.addScaledVector(tmp.copy(tR).sub(it.rot), RK * h); it.rv.multiplyScalar(Math.exp(-RC * h)); it.rot.addScaledVector(it.rv, h);
      }
      it.sc += (sc - it.sc) * (1 - Math.exp(-dt * 6));
      if (!drag || drag.it !== it) { it.spin += it.spinV * dt; it.spinV *= Math.exp(-dt * 2.2); if (Math.abs(it.spinV) < 1.2) { const home = Math.round(it.spin / (2 * Math.PI)) * 2 * Math.PI; it.spin += (home - it.spin) * (1 - Math.exp(-dt * 1.6)); } } else it.spinV *= Math.exp(-dt * 8);
      it.hov += ((hover === it && a < .5 ? 1 : 0) - it.hov) * (1 - Math.exp(-dt * 10));
      const m = it.mesh; m.position.copy(it.pos); if (it.hov > .01) { if (it.go > .5 && !wet()) m.position.y += it.hov * .22; else m.position.z += it.hov * .4; }
      // water drags on anything moving through it
      m.rotation.order = 'YXZ'; const dragX = clamp(it.vel.y * .035, -.35, .35) * (1 - (it.go || 0)); m.rotation.set(it.rot.x + dragX, it.rot.y + it.spin, it.rot.z - clamp(it.vel.x * .05, -.3, .3)); m.scale.setScalar(it.sc);
      const dy = Math.abs(it.pos.y - cy), dz = cam.position.z - it.pos.z; m.visible = !!(it.card ? sy > st.c - st.h * .9 : dy < 4 + dz * .5 || (it.go || 0) > .01) && dz > -1;
      const u = it.u; u.uAct.value = it.card ? a * .16 : a * (ch && it !== ch && b === ch.band ? .25 : 1);
      // where the words go
      const lab = st.mini && it.foc < .5; st.full = !lab; const see = it.card ? 1 - smooth(.3, .46, Math.abs(st.q)) : 1 - smooth(.29, .41, Math.abs(st.q));
      st.o = (map.travelling ? 0 : lab ? see * (ch ? 0 : 1) : it === called ? see * smooth(.6, .95, it.foc) : st.mini ? 0 : see);
      if (lab && st.o > .001) { const beside = lay.beside; tmp.set(beside ? 0 : 0, beside ? 0 : -it.h * .5 * it.sc - .05, 0).applyQuaternion(cam.quaternion).add(it.pos); tmp.project(cam); st.x = (tmp.x * .5 + .5) * W; st.y = (.5 - tmp.y * .5) * H + (beside ? 0 : 10); st.ax = -.5; st.ay = 0; if (beside) { st.x = beside > 0 ? W * .515 : W * .055; st.ax = 0; st.ay = -.5; } } u.uHover.value = it.hov; u.uHas.value += ((it.ready ? 1 : 0) - u.uHas.value) * (reduced ? 1 : 1 - Math.exp(-dt * 5)); u.uLit.value = it.card ? .0 : mix(1, .15, a);
    }
    for (; sp < 48; sp++) spots[sp].w = 0;
    if (card) { hs.copy(card.pos); hs.z += .25; U.uHI.value = mix(1.8, 3.2, gather) * smooth(.40, .97, -cam.position.y / DEPTH) * (1 + .06 * Math.sin(t * 1.3)); }
    else { hs.set(0, yCard + 2.3, -3.4); U.uHI.value = 2.8 * smooth(map.end - V * 1.1, map.end - V * .3, sy); }
    first = false;
  }

  // ---- the frame ----------------------------------------------------------
  let simClock = 0, bob = 0;
  function water(dt) {
    simClock = Math.min(simClock + dt, .05); const S = 1 / 120; let did = 0;
    while (simClock >= S && did < 5) {
      simClock -= S; did++;
      for (let i = 0; i < 8; i++) { const d = did === 1 ? queue.shift() : null; if (d) { drops[i].set(d[0], d[1], d[2], d[3]); dropR[i].set(d[4], d[5]); } else dropR[i].y = 0; }
      mSim.uniforms.tS.value = simA.texture; pass(mSim, simB); [simA, simB] = [simB, simA];
    }
    mH.uniforms.tS.value = simA.texture; pass(mH, hRT);
    r.setRenderTarget(cRT); r.setClearColor(0, 1); r.clear(); r.render(cScene, qCam01);
  }
  const qCam01 = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const set = (clip, above) => { for (const it of items) { it.u.uClip.value = clip; it.u.uSolid.value = clip > 0 ? 1 : 0; } U.uAbove.value = above ? 1 : 0; };
  function draw() {
    const cy = cam.position.y, V = map.v, above = cy > 0; cam.updateMatrixWorld(); U.uCam.value.copy(cam.position); U.uT.value = time;
    mBg.uniforms.uInvVP.value.copy(cam.projectionMatrix).multiply(cam.matrixWorldInverse).invert();
    set(0, above); pass(mBg, bgRT); for (const s of [1, 2]) { mBlur.uniforms.tA.value = bgRT.texture; mBlur.uniforms.uD.value.set(s / bgRT.width, 0); pass(mBlur, bg2); mBlur.uniforms.tA.value = bg2.texture; mBlur.uniforms.uD.value.set(0, s / bgRT.height); pass(mBlur, bgRT); }
    const bf = 1 - smooth(-.9, -2.4, -(-cy)) ; const bedFade = above ? 1 : 1 - smooth(0, 1.5, -cy); bed.visible = name.visible = bedFade > .01 && bf >= 0; bed.material.uniforms.uFade.value = bedFade; name.material.uniforms.uFade.value = smooth(.25, 1.7, cy); name.visible = cy > .25; bed.material.uniforms.uLs.value = smooth(.1, 1.7, cy);
    const lf = smooth(V * 1.06, V * 1.22, sy) * (1 - smooth(V * 1.50, V * 1.66, sy)); line.visible = lf > .01 && !called; line.material.uniforms.uFade.value = lf; if (line.visible) { const e = .76 + (sy / V - 1.4) * .3; line.position.set(cam.position.x, cam.position.y + Math.sin(e) * 6.4, -Math.cos(e) * 6.4); line.rotation.x = e; }
    under.visible = !above && cy > -16; dressing(above ? 1 : cy); bgq.visible = true; floor.visible = cy < FLOOR + 9; floor.material.uniforms.uFade.value = 1 - smooth(4, 9, cy - FLOOR); top.visible = false; motes.visible = !above;
    r.setClearColor(0, 1);
    if (above) {
      set(1, true); r.setRenderTarget(aRT); r.clear(); r.render(scene, cam);
      top.material.uniforms.uVP.value.copy(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      bed.visible = name.visible = bgq.visible = line.visible = floor.visible = false; top.visible = true; set(-1, true); r.setRenderTarget(bRT); r.clear(); r.render(scene, cam);
    } else { set(0, false); r.setRenderTarget(bRT); r.clear(); r.render(scene, cam); }
    mBright.uniforms.tA.value = bRT.texture; mBright.uniforms.uD.value.set(1 / bRT.width, 1 / bRT.height); const deep = clamp(-cy / DEPTH); mBright.uniforms.uTh.value = mix(1.0, .42, smooth(.6, 1, deep)); pass(mBright, b1);
    for (let i = 0; i < 2; i++) { const s = 1 + i * 1.6; mBlur.uniforms.tA.value = b1.texture; mBlur.uniforms.uD.value.set(s / b1.width, 0); pass(mBlur, b2); mBlur.uniforms.tA.value = b2.texture; mBlur.uniforms.uD.value.set(0, s / b1.height); pass(mBlur, b1); }
    mFinal.uniforms.uCross.value = Math.exp(-cy * cy * 3.2) * (reduced ? 0 : 1); mFinal.uniforms.uUnder.value = above ? 0 : 1; mFinal.uniforms.uBloom.value = mix(.35, .75, smooth(.6, 1, deep)); mFinal.uniforms.uDeep.value = smooth(.1, .8, deep);
    pass(mFinal, null);
  }
  function look(dt) {
    const raw = scrollY, now = performance.now(); if (raw !== lastRaw) { lastRaw = raw; movedAt = now; } const idle = now - movedAt > 170 && !map.travelling, want = reduced ? raw : idle ? rest(raw) : raw;
    sy = first || reduced ? want : sy + (want - sy) * (1 - Math.exp(-dt * (idle ? 4.5 : 9))); if (Math.abs(want - sy) < .2) sy = want;
    camWas.copy(cam.position); const [y, pitch, z] = at(sy); cam.position.set(0, y, z); const dv = smooth(map.v * .9, map.v * 1.4, sy);
    cam.position.x = Math.sin(time * .21) * .10 * dv; cam.rotation.set(pitch * Math.PI / 180 + (ptr.on ? ptr.ny * .012 : 0), Math.sin(time * .17) * .018 * dv - (ptr.on ? ptr.nx * .018 : 0), Math.sin(time * .19) * .012 * dv); cam.updateMatrixWorld(); camMove.copy(cam.position).sub(camWas); if (first) camMove.set(0, 0, 0);
  }
  function label() {
    const want = ptr.on && !coarse && !drag && !called ? pick() : null; if (want !== hover) { hover = want; }
    const show = hover && hover.act < .5 ? hover : null; document.body.style.cursor = drag ? 'grabbing' : hover ? (hover.act > .6 ? 'grab' : 'pointer') : '';
    tag.classList.toggle('on', !!show); if (!show) return;
    if (tag.it !== show) { tag.it = show; tag.children[0].textContent = (show.p.from ? 'From $' : '$') + show.p.price.toLocaleString('en-AU', { minimumFractionDigits: show.p.price % 1 ? 2 : 0 }); tag.children[1].textContent = show.p.title; }
    const x = clamp(ptr.x + 18, 8, W - 270), y = clamp(ptr.y + 22, 70, H - 120); tag.style.transform = `translate(${x | 0}px,${y | 0}px)`;
  }

  await rest0(); resize(); await rest0();
  { const warm = new T.Scene(); for (const m of [mSim, mH, mBg, mBright, mBlur, mFinal]) warm.add(new T.Mesh(qGeo, m)); const c = r.compileAsync ? [r.compileAsync(warm, qCam), r.compileAsync(cScene, qCam), r.compileAsync(scene, cam)] : []; await Promise.race([Promise.all(c), new Promise(f => setTimeout(f, 6000))]); }
  if (reduced) {
    await Promise.all(floaters().map(fill));
    queue.push([.12, .06, 0, 0, .03, -.2], [-.2, -.1, 0, 0, .03, -.16]);
    const paint = () => { sy = 0; first = true; look(.016); for (let i = 0; i < 26; i++) water(1 / 60); first = true; place(.016); items.forEach(i => { i.u.uHas.value = i.ready ? 1 : 0; }); water(1 / 60); draw(); };
    const go = () => { const Y = scrollY; const keep = window.scrollY; void Y; void keep; paint(); }; go(); document.fonts.ready.then(() => setTimeout(go, 60));
    canvas.addEventListener('webglcontextlost', () => onLost()); return { pause() {}, release() {}, resize() { resize(); go(); } };
  }

  let crawl = 0; const born = performance.now(); let raf = 0, last = 0, held = false, lost = false, acc = 0, calm = 0, raises = 0; const spans = [];
  const tick = now => {
    raf = requestAnimationFrame(tick); const ms = now - last; last = now; const dt = clamp(ms / 1000, .001, .05), real = clamp(ms / 1000, .001, .4); time += dt;
    // shed pixels, not frames, if the machine is struggling
    if (ms < 1500) {
      acc += ms; spans.push(ms);
      if (spans.length === 45 || acc > 1500) {
        const mid = spans.sort((a, b) => a - b)[spans.length >> 1]; acc = spans.length = 0;   // the median: one hitch while a picture loads is not a slow machine
        if (now - born > 1500) {
          crawl = mid > 75 ? crawl + (mid > 150 ? 2 : 1) : 0; if (crawl > 5) { giveUp(); return; }
          if (mid > 21 && quality > .42) { quality = Math.max(.42, quality * (mid > 40 ? .66 : .84)); mBg.uniforms.uSteps.value = Math.max(8, mBg.uniforms.uSteps.value * .8 | 0); calm = 0; resize(); }
          else if (mid < 17.5 && quality < 1 && raises < 2 && ++calm > 12) { calm = 0; raises++; quality = Math.min(1, quality / .84); resize(); }
        }
      }
    }
    look(real); if (called?.home && Math.abs(sy - called.stop.c) < called.stop.h * .25) { map.travelling = false; if (!called.stop.mini) release(); } else if (called?.home && !map.travelling && Math.abs(sy - called.stop.c) > called.stop.h * .4) release(); place(dt); frame(sy); label();
    // floating things rock, and rocking makes rings
    bob += dt; if (bob > .34 && cam.position.y > 0) { bob = 0; const fl = floaters(), it = fl[Math.floor(Math.random() * fl.length)]; if (it) queue.push([it.pos.x / L, it.pos.z / L, 0, 0, .045 * it.sc, (Math.random() - .5) * .035]); }
    if (cam.position.y < 1.2 && cam.position.y > -.6 && Math.abs(scrollY - sy) > 3) queue.push([(Math.random() - .5) * .2, (Math.random() - .5) * .14, 0, 0, .035, -.05]);
    if (queue.length > 24) queue.length = 24;
    water(dt); draw();
  };
  const giveUp = () => { lost = true; release(); run(); onLost(); };
  // the first frame, one kind of thing at a time: a graphics card finishes building each program the first time it is used
  look(.016); place(.016); await rest0(); water(1 / 60); await rest0(); pass(mBg, bgRT); await rest0();
  { const kinds = new Map(scene.children.filter(o => o.material).map(o => [o.material.fragmentShader + JSON.stringify(o.material.defines || {}), o])), was = new Map(scene.children.map(o => [o, o.visible]));
    for (const o of kinds.values()) { for (const c of scene.children) c.visible = c === o; const cull = o.frustumCulled; o.frustumCulled = false; r.setRenderTarget(bRT); r.render(scene, cam); r.getContext().flush(); o.frustumCulled = cull; await rest0(); if (lost) return null; }
    for (const [o, v] of was) o.visible = v; }
  draw(); first = true; await rest0();
  const run = () => { const on = !held && !lost && !document.hidden; if (on && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); } else if (!on && raf) { cancelAnimationFrame(raf); raf = 0; } };
  document.addEventListener('visibilitychange', run);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!lost) giveUp(); });
  queue.push([.1, .05, 0, 0, .03, -.16]);
  run();
  (async () => { const fl = scrollY < map.v ? floaters() : [], far = i => Math.abs(i.stop.c - scrollY) + (fl.includes(i) ? 0 : 1); for (const it of fl) await fill(it); for (const it of items.filter(i => !fl.includes(i)).sort((a, b) => far(a) - far(b))) { await fill(it); await new Promise(f => setTimeout(f, 30)); } })();
  if (location.hash === '#debug') window.DEBUG = { items, cam, U, get sy() { return sy; }, get q() { return q0; } };
  return { pause(v) { held = v; run(); }, resize() { resize(); sy = lastRaw = scrollY; first = true; }, release };
}
