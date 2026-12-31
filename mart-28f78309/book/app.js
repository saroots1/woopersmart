/* Casting, page turning, and the loop. */
'use strict';
const $ = s => document.querySelector(s), theatre = $('#theatre'), world = $('#world'), hud = $('#hud'), show = $('#show');
const PRODUCTS = ((window.WOOPER || {}).products || []).filter(p => p && p.url && p.title && p.cut);
const PTR = { x: .5, y: .5, live: false, sx: .5, sy: .5 };

/* ---- casting: who gets which set. By shape, colour and price, never by name. ---- */
function cast(list) {
  const N = list.length, left = new Set(list), take = (...ps) => (ps.forEach(p => left.delete(p)), ps), acts = [];
  const lc = p => (p.palette || ['#cccccc']).map(hex2lch), vivid = p => { const c = lc(p).map(x => x.c * x.l).sort((a, b) => b - a); return c[0] + (c[1] || 0) + .6 * (c[2] || 0); }, asp = p => faceOf(p).w / faceOf(p).h, pale = p => p.edge ? p.edge.map(hex2lch).reduce((s, x) => s + x.l - x.c, 0) / 4 : 0;
  const boxes = () => [...left].filter(p => p.kind === 'box' && p.front), card = list.find(p => p.kind === 'card');
  // cover: the most colourful few, one of each shape where possible
  const share = p => list.filter(q => q.cat === p.cat).length / N, hs = p => vivid(p) + share(p) * .12, byViv = [...list].sort((a, b) => hs(b) - hs(a)), hero = []; for (const p of byViv) { if (hero.length < 5 && p.kind === 'box' && !hero.some(q => Math.abs(asp(q) - asp(p)) < .04) && hero.filter(q => q.kind === 'box').length < 4) hero.push(p); } const odd = byViv.find(p => p.kind === 'free' && !isWide(p) && p.cut.w / p.cut.h < 1.1 && p.cut.w / p.cut.h > .85) || card; if (odd) hero.splice(3, 0, odd); for (const p of byViv) if (hero.length < 5 && !hero.includes(p)) hero.push(p);
  if (card && N > 1) take(card);
  // twins: same price, same proportions
  let duo = null; const bx = boxes(); for (let i = 0; i < bx.length && !duo; i++) for (let j = i + 1; j < bx.length; j++) if (bx[i].price === bx[j].price && Math.abs(asp(bx[i]) - asp(bx[j])) < .06 && Math.abs((bx[i].depth || 0) - (bx[j].depth || 0)) < .1) { duo = take(bx[i], bx[j]); break; }
  // solos
  const want = clamp(Math.round(N * .23), 1, 5), sc = p => vivid(p) * 3 + Math.log10(p.price + 1) * .12 + (p.kind === 'box' ? .35 : p.kind === 'photo' ? 0 : .1) - (isWide(p) ? .5 : 0), solo = []; const pool = [...left].sort((a, b) => sc(b) - sc(a)); const cats = {};
  for (const p of pool) if (solo.length < want && (cats[p.cat] || 0) < Math.ceil(want * .6)) { solo.push(p); cats[p.cat] = (cats[p.cat] || 0) + 1; } for (const p of pool) if (solo.length < want && !solo.includes(p)) solo.push(p); take(...solo);
  const like = { burst: p => vivid(p) * 2.4, stairs: p => (asp(p) < .85 ? .8 : .1), tunnel: p => (Math.abs(asp(p) - 1) < .12 ? .7 : .2), waves: p => (asp(p) > 1.25 ? .9 : .1), garden: p => pale(p) * .7 }, typed = []; { const ps = [...solo]; let ts = Object.keys(like); while (ps.length) { let b = [-1]; for (const t of ts) for (const p of ps) { const v = like[t](p); if (v > b[0]) b = [v, t, p]; } typed.push([b[1], b[2]]); ps.splice(ps.indexOf(b[2]), 1); ts = ts.filter(t => t !== b[1]); if (!ts.length) ts = Object.keys(like); } }
  const order = ['burst', 'stairs', 'tunnel', 'waves', 'garden']; typed.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])); const S1 = typed.map(([type, p]) => ({ type, items: [p] }));
  // ensembles
  const grab = n => take(...[...left].sort((a, b) => (isWide(a) - isWide(b)) || (b.kind === 'box') - (a.kind === 'box')).slice(0, n)); const ens = []; let par = null; const L = () => left.size;
  const kinds = STILL ? [['windows', 4], ['line', 4]] : [['windows', 4], ['carousel', 6], ['line', 5]], used = {}, big = N > 30;
  // small shows get a parade of everyone left; big ones take turns round the other ensembles until a parade can hold the rest
  for (let i = 0; STILL ? L() > 2 : L() > (i ? (i > 1 || !big ? 15 : 9) : 6); i++) { const [type, n] = kinds[i % kinds.length], nth = used[type] = (used[type] ?? -1) + 1; ens.push({ type, nth, items: grab(Math.min(L(), type === 'carousel' && big ? 8 : n)) }); }
  if (L() >= 3 && !STILL) par = { type: 'parade', items: take(...left) }; if (L() === 2) ens.push({ type: 'duet', items: take(...left) }); if (L() === 1) ens.push({ type: 'burst', items: take(...left) });
  // running order: loud, quiet, together, sparkle...
  const seq = [{ type: 'hero', items: hero.slice(0, 5) }], push = a => a && seq.push(a); push(S1[0]); push(S1[1]); push(duo && { type: 'duet', items: duo }); push(card && N > 1 && { type: 'foil', items: [card] }); push(S1[2]); push(ens[0]); push(S1[3]); push(ens[1]); push(S1[4]); ens.slice(2).forEach(push); S1.slice(5).forEach(push); push(par); if (N > 1) push({ type: 'finale', items: list });
  let last = 95; for (const a of seq) {
    if (a.type === 'hero') a.inks = mixInks(92, 5, 228, 172); else if (a.type === 'finale') a.inks = mixInks(hd(last, 232) < 45 ? 172 : 232, 12, 92, 340); else a.inks = inksFor(a.items[0], last);
    if (a.type === 'duet') a.pair = [a.inks, inksFor(a.items[1], a.inks.hue)]; a.each = new Map(a.items.map((p, i) => [p, inksFor(p, a.type === 'finale' || a.type === 'hero' ? -1 : a.type === 'parade' ? a.inks.hue : [30, 200, 320, 95][i % 4])])); last = a.inks.hue;
    if (a.type === 'parade') { let was = a.inks.hue; for (const p of a.items) { const q = a.each.get(p), hs = [q.hotHue, q.popHue, q.hue], sc = h => Math.min(hd(h, a.inks.hue), 80) + 1.3 * Math.min(hd(h, was), 90), b = [...hs].sort((x, y) => sc(y) - sc(x)); a.each.set(p, mixInks(b[1], b[0], b[2])); was = b[0]; } }
  } return seq;
}

/* ---- confetti ---- */
const cv = $('#confetti'), cx2 = cv.getContext('2d'); let bits = [], cq = 1;
function sizeConfetti() { cq = Math.min(1.5, devicePixelRatio || 1); cv.width = G.W * cq; cv.height = G.H * cq; }
const bit = (x, y, vx, vy, c, s) => bits.length < 420 && bits.push({ x, y, vx, vy, c, s, r: Math.random() * 6, vr: (Math.random() - .5) * 14, f: Math.random() * 6, vf: 6 + Math.random() * 10, t: 0, k: Math.random() * 3 | 0, life: 1.5 + Math.random() * 1.1 });
function puff(q, A, v) { if (STILL || A.hudHidden) return; const s = G.S(q.z), x = G.W / 2 + (q.x - G.W / 2) * s, y = G.eye + (q.y - G.eye) * s, w = q.w * s / 2, k = q.inks, cs = [k.hot, k.pop, '#fffdf8', k.sky, k.ext], n = Math.round(clamp(q.w * s / 9, 14, 46)); for (let i = 0; i < n; i++) { const e = Math.random() * 2 - 1, u = G.H * (.25 + Math.random() * .75); bit(x + e * w, y - 4, e * u * .85, -u * (1.05 - Math.abs(e) * .55), cs[i % 5], G.H * (.006 + Math.random() * .009)); } }
function confettiRain(k) { if (STILL) return; const cs = [k.hot, k.pop, '#fffdf8', k.ext]; for (let i = 0; i < (G.m ? 90 : 170); i++) bit(Math.random() * G.W, -Math.random() * G.H * .8, (Math.random() - .5) * 90, 60 + Math.random() * 160, cs[i % 4], G.H * (.007 + Math.random() * .009)), bits.length && (bits[bits.length - 1].life = 3.2); }
let dirty = false; function drawBits(dt) {
  if (!bits.length) { if (dirty) { cx2.setTransform(1, 0, 0, 1, 0, 0); cx2.clearRect(0, 0, cv.width, cv.height); dirty = false; } return; } dirty = true; cx2.setTransform(1, 0, 0, 1, 0, 0); cx2.clearRect(0, 0, cv.width, cv.height);
  bits = bits.filter(b => (b.t += dt) < b.life && b.y < G.H + 30); for (const b of bits) { b.vy += G.H * 1.25 * dt; b.vy *= Math.exp(-dt * 1.5); b.vx *= Math.exp(-dt * 2); b.x += (b.vx + Math.sin(b.f * .5) * 26) * dt; b.y += b.vy * dt; b.r += b.vr * dt; b.f += b.vf * dt; const co = Math.cos(b.r), si = Math.sin(b.r), sq = Math.cos(b.f); cx2.setTransform(co * cq, si * cq, -si * sq * cq, co * sq * cq, b.x * cq, b.y * cq); cx2.globalAlpha = clamp((b.life - b.t) * 3); cx2.fillStyle = b.c; if (b.k === 0) { cx2.beginPath(); cx2.arc(0, 0, b.s * .8, 0, 7); cx2.fill(); } else if (b.k === 1) cx2.fillRect(-b.s, -b.s * .6, b.s * 2, b.s * 1.2); else { cx2.beginPath(); cx2.moveTo(0, -b.s); cx2.lineTo(b.s, b.s); cx2.lineTo(-b.s, b.s); cx2.fill(); } } cx2.globalAlpha = 1;
}

/* ---- the book ---- */
let dir = 1, top0 = 0, acts = [], pages = [], marks = [], total = 0, D = 0, vD = 0, castShadow;
function mkPage(parent, i) { const f = el('div', 'pf'), r = el('div', 'pf rev'), sh = el('div', 'pshade'), e = el('div', 'page', f, r, sh); e.style.cssText = `width:${G.PW}px;height:${G.PH}px;left:${G.W / 2 - G.PW / 2}px;top:${G.F - G.PH}px;transform-origin:50% 100%`; f.style.cssText = sh.style.cssText = `width:${G.PW}px;height:${G.PH}px`; r.style.cssText = f.style.cssText + ';transform:rotateX(180deg)'; sh.style.opacity = 0; parent.append(e); rig(e); return { e, f, r, sh, i }; }
/* which sheet lies over which, for the whole book */
function over(pg, z) { if (pg.z !== z) { pg.z = z; pg.f.style.zIndex = pg.r.style.zIndex = pg.sh.style.zIndex = z; } }
function setPage(pg, ang, dy = 0, dz = 0) { tf(pg.e, `translate3d(0,${dy}px,${-G.B + dz}px) rotateX(${(-ang).toFixed(2)}deg)`); }
function build(i) { const a = acts[i]; if (!a || a.built) return; a.build(); a.el.style.display = 'none'; world.append(a.el); hud.append(a.hud); pages[i + 1].f.append(a.back); pages[i].r.append(a.floor); for (const L of a.layers) L.done = false; }
/* heights first: everything below the show depends on them, so they are fixed before any drawing */
function layout() {
  advs.clear(); const secs = STILL ? show.querySelectorAll('.scene') : null; measure(STILL ? show.clientWidth : theatre.clientWidth, STILL ? secs[0].clientHeight : theatre.clientHeight); let y = 0;
  if (STILL) { marks = SEQ.map((s, i) => ({ h0: i * G.H, h1: (i + 1) * G.H })); total = (SEQ.length - 1) * G.H; }
  else { const T = .8, hold = a => a.type === 'hero' ? .45 : a.type === 'parade' ? Math.max(.8, (a.items.length - 1) * (G.m ? .5 : .36)) : a.type === 'finale' ? .7 : a.type === 'windows' || a.type === 'foil' || a.type === 'line' ? .95 : a.type === 'carousel' ? .4 * a.items.length : .7; marks = SEQ.map((a, i) => { const h = hold(a) * G.H, m = { h0: y, h1: y + h }; y += h + (i < SEQ.length - 1 ? T * G.H : 0); return m; }); total = y; show.style.height = Math.round(total + G.H) + 'px'; }
  top0 = show.offsetTop; reserve();
}
const reserve = () => { try { sessionStorage.setItem('sets:' + innerWidth, show.offsetHeight + ',' + $('#programme').offsetHeight); } catch { } };
/* where the reader is, in terms that survive a new size: which set and how far through it, or which line of the list */
const rowsOfList = () => document.querySelectorAll('#ph,#list li,.facts,.big,footer');
const spot = () => ({ ...spotOf(), y: scrollY, w: innerWidth, h: G.H, dir });
function spotOf() {
  const y = scrollY - top0; if (y < total + G.H * .5) { for (let i = 0; i < marks.length; i++) { const m = marks[i]; if (y <= m.h1 || i === marks.length - 1) return { i, f: (y - m.h0) / Math.max(1, m.h1 - m.h0) }; const n = marks[i + 1], r = (y - m.h1) / (n.h0 - m.h1 || 1); if (y < n.h0) return r > .5 ? { i: i + 1, f: 0 } : { i, f: 1 }; } }
  const all = rowsOfList(); for (let k = 0; k < all.length; k++) { const r = all[k].getBoundingClientRect(); if (r.bottom > 0) return { k, off: r.top }; } return { k: all.length - 1, off: 0 };
}
function goTo(s) { if (!s) return; let y; if (s.i != null && s.w === innerWidth && s.h === G.H) { y = s.y; dir = s.dir; } else if (s.i != null) { const m = marks[Math.min(s.i, marks.length - 1)]; y = top0 + m.h0 + s.f * (m.h1 - m.h0); } else { const e = rowsOfList()[s.k]; if (!e) return; y = scrollY + e.getBoundingClientRect().top - s.off; } if (Math.abs(scrollY - y) > 1) scrollTo({ top: y, behavior: 'instant' }); }

/* a set is printed behind a plain copy of its own backdrop, folded once out of sight so the graphics card has met it, then revealed */
let phase = 'off', first = 0, drill = 0; const veil = el('canvas', 'veil'); veil.setAttribute('aria-hidden', 'true');
function setup(at = 0) { version++;
  if (GLS) { GLS.clear(); GLS.size(G.W, G.H); if (GLS.canvas.parentNode !== theatre) theatre.prepend(GLS.canvas); }
  world.replaceChildren(); hud.replaceChildren(); bits = []; QUEUE.length = 0; sizeConfetti();
  acts = SEQ.map(s => new Act({ ...s })); pages = []; for (let i = 0; i <= acts.length; i++) { const p = mkPage(world, i); p.e.style.display = 'none'; pages.push(p); } castShadow = el('div', 'castsh'); castShadow.style.cssText = `width:${G.PW}px;height:${G.PH}px;left:${G.W / 2 - G.PW / 2}px;top:${G.F - G.PH - 1}px;transform-origin:50% 100%;transform:translateZ(${-G.B}px) rotateX(-90deg)`; world.append(castShadow); rig(castShadow); castShadow.style.zIndex = 3; castShadow.style.opacity = 0; camKey = '';
  first = clamp(at, 0, acts.length - 1); D = first; vD = 0; intro = 0; phase = 'print'; veil.width = G.W; veil.height = G.H; veil.drawn = false; if (!GLS) theatre.append(veil); theatre.style.background = acts[first].inks.sky;
}
function drawVeil(a) { const s = G.S(-G.B), h = G.fy(-G.B), x = veil.getContext('2d'); x.fillStyle = a.inks.hot2; x.fillRect(0, h, G.W, G.H - h); x.drawImage(a.back, G.W / 2 - G.PW * s / 2, h - G.PH * s, G.PW * s, G.PH * s); veil.drawn = true; }
const DRILL = [.1, .15, .18, .21, .26];
function opening(dt) {
  if (phase === 'on') return false;
  const want = Math.min(acts.length - 1, Math.round(target())); if (want !== first) { setup(want); return true; }
  const a = acts[first]; if (GLS && phase === 'print' && a.built) { pages.forEach((p, i) => { p.e.style.display = i === first || i === first + 1 ? '' : 'none'; p.on = false; }); setPage(pages[first], 90); setPage(pages[first + 1], 0); aim(0, 0); GLS.run(gather([[pages[first], 1], [pages[first + 1], 2]]), a.inks.sky); if (a.inked && !QUEUE.some(j => j.own === a)) { phase = 'on'; intro = 0; theatre.style.background = ''; return false; } }
  if (phase === 'print') { if (!a.built) { build(first); return true; } if (!a.inked) { a.ink(); if (first === 0) a.hud.classList.add('on'); return true; } press(36, a); if (!GLS && !veil.drawn && a.back.width) drawVeil(a); if (!GLS && !QUEUE.some(j => j.own === a)) { phase = 'drill'; drill = 0; } return true; }
  if (phase === 'drill') { const n = DRILL.length * 2; if (drill >= n || first === acts.length - 1) { for (const q of a.prods) if (!a.manual) q.up(); for (const L of a.layers) L.done = L.hit = false; bits = []; a.vw = a.wob = 0; D = first; vD = 0; intro = 0; phase = 'on'; veil.remove(); theatre.style.background = ''; return false; } intro = 1; for (const q of a.prods) if (!a.manual) { q.state = 'down'; q.fall = 0; } drilling = first + DRILL[drill++ >> 1]; frame(.001); drilling = null; a.hud.classList.toggle('on', first === 0); a.on = false; return true; }
  return false;
}
let drilling = null;
let lastY = 0, idle = 0, visible = true;
function target() { const y = scrollY - top0; let t = 0, raw = 0; for (let i = 0; i < acts.length - 1; i++) { raw = clamp((y - marks[i].h1) / (marks[i + 1].h0 - marks[i].h1)); if (raw < 1) { if (raw > 0 && idle > .16) raw = (dir > 0 ? raw > .22 : raw > .78) ? 1 : 0; return i + raw; } t = i + 1; } return t; }
function frame(dt) {
  const y = scrollY; if (Math.abs(y - lastY) > .5) { if (phase === 'on') dir = y > lastY ? 1 : -1; idle = 0; lastY = y; } else idle += dt;
  const T = drilling ?? target(); if (drilling != null) { D = T; vD = 0; } if (Math.abs(T - D) > 1.35) { D = T - Math.sign(T - D) * 1.0; vD = 0; }
  // critically damped, so the page has weight but always lands
  const w = 8.2; vD += (w * w * (T - D) - 2 * w * vD) * dt; vD = clamp(vD, -1.9, 1.9); D += vD * dt; if (Math.abs(T - D) < .0012 && Math.abs(vD) < .02) { D = T; vD = 0; } D = clamp(D, 0, acts.length - 1);
  const c = Math.min(Math.floor(D), acts.length - 1), u = D - c; if (drilling == null) prepare(c, u);
  pages.forEach((p, i) => { const on = i === c || i === c + 1 || (i === c + 2 && acts[c + 1]?.inked); if (p.on !== on) { p.on = on; p.e.style.display = on ? '' : 'none'; } });
  const q = span(u, .05, .62), bend = q < .82 ? (q / .82) ** 2.1 : 1 - .05 * Math.sin((q - .82) / .18 * Math.PI); let fall = bend; setPage(pages[c], 90, 0, 0); setPage(pages[c + 1], fall * 90, u > 0 ? -2 : 0, 0); if (pages[c + 2]) setPage(pages[c + 2], 0, 0, -3); pages[c + 1].sh.style.opacity = (fall * .3).toFixed(3); castShadow.style.opacity = u > 0 && fall < .99 ? (fall * .3).toFixed(3) : 0;
  acts.forEach((a, i) => { if (!a.built) return; const on = (i === c && u < .5) || (i === c + 1 && u > .44), warm = !on && i === c + 1 && a.inked; if (a.warm !== warm) { a.warm = warm; a.el.classList.toggle('warm', warm); a.el.inert = warm; if (warm) { a.el.style.display = ''; a.update(.001, 1, 0, 0); a.prods.forEach(q => { q.el.style.visibility = ''; }); a.hud.classList.remove('on'); a.on = false; } else if (!on) a.el.style.display = 'none'; a.layers.forEach(L => L.done = false); } if (a.vis !== on) { a.vis = on; a.el.style.display = on || warm ? '' : 'none'; if (!on && !warm) { a.update(.001, i === c ? 1 : 0, i === c ? 1 : 0, 0); a.layers.forEach(L => L.done = false); } } if (!on) return; const m = marks[i], hold = clamp((y - top0 - m.h0) / Math.max(1, m.h1 - m.h0)); a.update(dt, i === c ? intro : span(u, .44, 1), i === c ? span(u, 0, .42) : 0, hold); });
  PTR.sx = lerp(PTR.sx, PTR.x, 1 - Math.exp(-dt * 5)); PTR.sy = lerp(PTR.sy, PTR.y, 1 - Math.exp(-dt * 5)); const moved = aim((PTR.sy - .5) * -2.6, (PTR.sx - .5) * 7), under = fall * 90 > 60 && reversed(pages[c + 1]);
  over(pages[c], 2); over(pages[c + 1], under ? 6 : 4); if (pages[c + 2]) over(pages[c + 2], 1);
  if (GLS) OUT = SHOWN = [];
  for (const i of [c, c + 1, c + 2]) if (pages[i]?.on) { BASE = pages[i].z * 1e7; draw(pages[i].e._n, CAM, moved); } BASE = 3e7; if (!GLS || castShadow.style.opacity > 0) draw(castShadow._n, CAM, moved);
  acts.forEach((a, i) => { if (!a.built || !(a.vis || a.warm)) return; const z = a.warm ? 0 : i === c ? 5 : 7; if (a.z !== z) a.el.style.zIndex = a.z = z; if (a.fresh) { a.fresh = false; rig(a.el); } BASE = z * 1e7; if (!GLS || !a.warm) draw(a.el._n, CAM, moved); }); if (GLS) { OUT = null; GLS.run(SHOWN, acts[c].inks.hot2); } drawBits(dt);
}
function gather(ps) { OUT = []; for (const [p, z] of ps) { BASE = z * 1e7; draw(p.e._n, CAM, true); } const o = OUT; OUT = null; return o; }
/* has the falling page gone past edge-on, as seen from the eye? */
function reversed(pg) { const a = parseFloat(pg.e._tf.split('rotateX(')[1]) * -RAD, t = G.PH * Math.cos(a), z = -G.B + G.PH * Math.sin(a); return t < G.e * (z + G.B) / (G.P + G.B); }
/* keep the sets either side of this one printed, a few milliseconds a frame; clear away the rest */
let primed = false;
function prepare(c, u) {
  const now = acts[c], next = acts[c + 1], prev = acts[c - 1]; if (!now.built) build(c); if (!now.inked) now.ink(); if (QUEUE.length) press(u > 0 ? 5 : 26, now);
  const calm = intro >= 1 && now.prods.every(q => q.state !== 'fall' && q.state !== 'wait');
  if (next && (u > 0 || calm)) { if (!next.built) build(c + 1); else if (!next.inked) next.ink(); else if (u > .4) press(9, next); }
  if (prev && u === 0 && idle > .5 && calm && !QUEUE.length) { if (!prev.built) build(c - 1); else if (!prev.inked) prev.ink(); }
  if (calm && !primed) { primed = true; if (!GLS && PRODUCTS.some(p => p.kind === 'card')) primeFoil(); }
  if (QUEUE.length) press(u > 0 ? 4 : 5); if (u === 0 && idle > .6) for (let i = 0; i < acts.length; i++) if (Math.abs(i - c) > 1 && acts[i].inked) { acts[i].unink(); break; }
}
let intro = 0, prev = 0, slow = 0;
function loop(now) { if (!inside) return; requestAnimationFrame(loop); const dt = clamp((now - prev) / 1000, .001, .034); prev = now; if (!visible || !acts.length || opening(dt)) return; if (intro < 1) intro = Math.min(1, intro + dt / 1.35); frame(dt); pageNo(); }

/* ---- stillness: every set standing, one under another ---- */
let scenes = [], sceneIO; const live = new Set(); let busy = 60;
function stillFrame() { document.documentElement.classList.add('still'); show.replaceChildren(...SEQ.map(() => el('section', 'scene'))); }
function still() {
  sceneIO?.disconnect(); live.clear(); GLS?.clear(); QUEUE.length = 0; camKey = ''; scenes = [...show.children].map((sec, i) => { sec.replaceChildren(); sec.classList.remove('off'); return { sec, s: SEQ[i] }; }); const up = stand;
  sceneIO = new IntersectionObserver(es => es.forEach(e => { const o = scenes.find(x => x.sec === e.target); if (e.isIntersecting && !o.a) { const a = o.a = new Act({ ...o.s }).build(); a.ink(); const w = el('div', 'w3'), f = mkPage(w, 0), b = mkPage(w, 1); f.r.append(a.floor); b.f.append(a.back); setPage(f, 90); setPage(b, 0); w.append(a.el); over(f, 2); over(b, 1); a.el.style.zIndex = 5; a.pages = [f, b]; o.sec.append(w, a.hud); up(a); up(a); } if (!o.a) return; o.sec.classList.toggle('off', !e.isIntersecting); e.isIntersecting ? live.add(o.a) : live.delete(o.a); }), { rootMargin: '4% 0px' }); scenes.forEach(o => sceneIO.observe(o.sec)); busy = 60;
}
function stand(a) { a.update(.016, 1, 0, 0); if (a.fresh) { a.fresh = false; rig(a.el); } aim(0, 0); if (!GLS) { for (const n of [...a.pages.map(p => p.e._n), a.el._n]) draw(n, CAM, false); return; }
  const l = gather([[a.pages[0], 2], [a.pages[1], 1]]); OUT = l; BASE = 5e7; draw(a.el._n, CAM, false); OUT = null; GLS.size(G.W, G.H); GLS.run(l); if (!a.print) { a.print = el('canvas', 'glstage'); a.print.setAttribute('aria-hidden', 'true'); a.el.parentNode.before(a.print); } const c = a.print; if (c.width !== GLS.canvas.width) { c.width = GLS.canvas.width; c.height = GLS.canvas.height; } c.getContext('2d').drawImage(GLS.canvas, 0, 0); a.shown = l; }
function stillLoop() { for (const t of ['pointerdown', 'pointermove', 'click', 'scroll', 'keydown']) addEventListener(t, () => { busy = 240; }, { passive: true, capture: true }); (function tick() { press(12); if (QUEUE.length || busy > 0) live.forEach(stand); busy--; requestAnimationFrame(tick); })(); }

/* ---- the plain list ---- */
function programme() {
  const names = { pokemon: 'Pokémon', tcg: 'Other trading cards', more: 'Toys and collectables' }, order = ['pokemon', 'tcg', 'more'], cats = [...new Set(PRODUCTS.map(p => p.cat))].sort((a, b) => (order.indexOf(a) + 9) % 9 - (order.indexOf(b) + 9) % 9), box = $('#list');
  if (!PRODUCTS.length) { box.append(el('p', 'lede', 'The shelves are being restocked. The eBay store always has the latest list.')); return; }
  for (const c of cats) { const ul = el('ul'); PRODUCTS.filter(p => p.cat === c).forEach(p => { const i = el('img'); i.src = ASSET + p.cut.src; i.alt = ''; i.loading = 'lazy'; i.decoding = 'async'; i.onerror = () => { i.onerror = null; i.src = ASSET + 'mark.svg'; }; const a = el('a', '', el('span', 'th', i), el('span', 'nm', p.title, p.last ? el('b', 'stamp', 'Last one') : null, p.presale ? el('b', 'stamp', 'Presale') : null), el('span', 'ld'), el('b', 'pr', (p.from ? 'From ' : '') + money(p))); a.href = p.url; const k = inksFor(p); a.style.setProperty('--c', k.sky); ul.append(el('li', '', a)); }); box.append(el('section', '', el('h3', '', names[c] || 'More'), ul)); }
}

/* ---- go ---- */
let SEQ = [], touched = false, sizing = false, place = null;
const breathe = () => new Promise(r => setTimeout(r)), nav = performance.getEntriesByType?.('navigation')[0]?.type;
(async () => {
  if (HOST) hostBar();
  programme(); if (!PRODUCTS.length) { show.style.display = 'none'; return; }
  await breathe(); countWords(PRODUCTS); SEQ = cast(PRODUCTS); await breathe(); if (STILL) stillFrame(); layout();
  for (const t of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(t, () => { touched = true; }, { passive: true, capture: true, once: true });
  // coming back to this page: the browser puts the scroll back, this corrects it once the type has settled
  let back = null; try { if (!HOST && (nav === 'reload' || nav === 'back_forward')) back = JSON.parse(sessionStorage.getItem('sets:spot')); } catch { } addEventListener('pagehide', () => { try { sessionStorage.setItem('sets:spot', JSON.stringify(sizing ? place : spot())); } catch { } });
  const faces = () => Promise.all([document.fonts.load('100px "Dela Gothic One"', "Wooper's Mart"), ...[500, 700, 900].map(w => document.fonts.load(w + ' 16px "Zen Maru Gothic"', 'abc'))]).then(f => f.every(x => x.length)).catch(() => false);
  // the page is set in a fallback until every face is here, then changes once, holding the reader's place; faces that come later than that wait for the next visit
  const dress = () => { const s = back && !touched ? back : spot(); document.documentElement.classList.add('type'); $('#programme').style.height = ''; layout(); goTo(s); }, face = faces();
  if (WANT_GL) try { GLS = new Press(); document.documentElement.classList.add('gl'); } catch { GLS = null; }
  await breathe(); grainDefs(); await breathe(); const inTime = await Promise.race([face, new Promise(r => setTimeout(r, 900, false))]); await breathe(); if (inTime) dress(); else { $('#programme').style.height = ''; if (back && !touched) goTo(back); face.then(ok => { if (ok && !touched && scrollY < 4 && !STILL) { dress(); setup(0); } }); }
  addEventListener('scroll', () => { if (!sizing) place = spot(); }, { passive: true }); place = spot();
  let W = innerWidth, H = G.H, rt; const refit = () => { const h = STILL ? scenes[0].sec.clientHeight : theatre.clientHeight; if (innerWidth === W && Math.abs(h - H) < 3) { sizing = false; return; } W = innerWidth; H = h; layout(); goTo(place); if (STILL) still(); else setup(Math.min(acts.length - 1, place.i ?? acts.length - 1)); requestAnimationFrame(() => requestAnimationFrame(() => { goTo(place); sizing = false; })); };
  addEventListener('resize', () => { sizing = true; clearTimeout(rt); rt = setTimeout(refit, 160); });
  if (STILL) { still(); grabbable(show); stillLoop(); if (HOST) hostStill(); return; }
  await breathe(); setup(Math.round(target())); grabbable(theatre);
  new IntersectionObserver(e => { visible = e[0].isIntersecting; }).observe(theatre);
  // tabbing along the parade brings each cart to the middle
  theatre.addEventListener('focusin', e => { theatre.scrollTop = theatre.scrollLeft = 0; const s = e.target.closest('.skirt'); if (!s) return; const i = acts.findIndex(a => a.type === 'parade'), k = acts[i].links.indexOf(s), m = marks[i]; scrollTo({ top: top0 + m.h0 + k / Math.max(1, acts[i].links.length - 1) * (m.h1 - m.h0), behavior: 'instant' }); });
  addEventListener('pointermove', e => { if (e.pointerType === 'touch' && !e.isPrimary) return; PTR.x = clamp(e.clientX / innerWidth); PTR.y = clamp(e.clientY / innerHeight); PTR.live = true; }, { passive: true }); addEventListener('pointerup', e => { if (e.pointerType === 'touch') { PTR.live = false; PTR.x = PTR.y = .5; } }); addEventListener('keydown', e => { if (e.key === 'Escape') acts.forEach(a => a.on && a.escape && a.escape()); }); addEventListener('pointercancel', () => { PTR.live = false; PTR.x = PTR.y = .5; }); document.documentElement.addEventListener('pointerleave', () => { PTR.live = false; PTR.x = PTR.y = .5; });
  if (matchMedia('(pointer:coarse)').matches) { let b0 = null; addEventListener('deviceorientation', e => { if (e.gamma == null) return; b0 ??= e.beta; b0 = lerp(b0, e.beta, .01); PTR.live = true; PTR.x = clamp(.5 + e.gamma / 50); PTR.y = clamp(.5 + (e.beta - b0) / 50); }); }
  if (HOST) return host(); prev = performance.now(); requestAnimationFrame(loop);
})();
