// Decides where every product goes, from what it is. Nothing here knows any product by name or id.
import * as T from '../vendor/three.module.min.js';
import { breathe } from './breathe.js';
import { C, frame, unit, deck, velvet, lathe, M, rng, pot, rod } from './world.js';

// Rough real size in cm (geometric mean of the front), from generic product words. Squashed towards the middle so small things stay readable.
const SIZES = [[/booster bundle/, 13], [/half booster/, 15], [/booster box/, 17], [/elite trainer|\betb\b/, 18], [/premium collection/, 31], [/\bcase\b/, 33], [/deck/, 10], [/collection|gift|ex box/, 27], [/lego|set\b/, 23], [/controller|console/, 18], [/station/, 15], [/packs?\b/, 19], [/\bcoin\b|uncirculated|\bunc\b|\$\d\b/, 9], [/hot wheels|die-?cast|1:64/, 13]];
// "x2", "3x", "x3 + ... x3": how many things are in the one listing
export const count = t => { let n = 0; for (const m of t.matchAll(/(?:^|\s)x\s?(\d{1,2})\b|\b(\d{1,2})\s?x(?=\s)/gi)) n += +(m[1] || m[2]); return Math.max(1, n); };
export function size(p) {
  const art = p.front || p.cut, ar = art.w / art.h, t = p.title.toLowerCase(), many = p.kind === 'card' ? 1 : Math.min(2.6, Math.sqrt(count(t))), packs = /\bpacks?\b/.test(t);
  const cm = p.kind === 'card' ? 9 : (SIZES.find(s => s[0].test(t)) || [0, 20])[1] * (packs ? Math.min(1.25, many) : many);
  const s = .142 * Math.sqrt(cm) * (p.kind === 'card' ? 1.18 : 1); let w = s * Math.sqrt(ar), h = s / Math.sqrt(ar); const grand = many > 1.9 && !packs, k = Math.min(1, (grand ? 1.2 : 1.08) / w, (grand ? 1.3 : .8) / h); w *= k; h *= k;
  const d = p.kind === 'box' ? Math.min(.36, Math.max(.05, w * (p.depth || .2))) : p.kind === 'card' ? .014 : p.kind === 'photo' ? .05 : .035;
  return { w, h, d, grand };
}

export const CASE_Z = -1.78;
// `wished`: the numbers of what somebody's wish list puts in the window, up to three of them and of any kind. They stand nowhere else, see wish.js
export function planStock(all, wished = []) {
  const P = all.map((p, i) => ({ p, i, ...size(p) })), hung = wished.map(id => P.find(o => o.p.id === id)).filter(Boolean).slice(0, 3), take = f => P.filter(o => !hung.includes(o) && f(o));
  const cards = take(o => o.p.kind === 'card').slice(0, 4), inCase = new Set(cards);
  const more = take(o => o.p.cat === 'more' && !inCase.has(o));
  let poke = take(o => o.p.cat === 'pokemon' && !inCase.has(o)), tcg = take(o => !inCase.has(o) && !more.includes(o) && !poke.includes(o));
  // the window gets a few of the handsomest boxes
  const pool = (poke.length > 5 ? poke : [...poke, ...tcg, ...more]).filter(o => o.p.kind === 'box'), nWin = P.length > 7 ? Math.min(3, pool.length) : 0;
  const vivid = o => (o.p.palette || []).reduce((s, h) => { const v = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); return s + (Math.max(...v) - Math.min(...v)) / 255; }, 0) * Math.sqrt(o.w * o.h);
  const win = hung.length ? hung : [...pool].sort((a, b) => vivid(b) - vivid(a)).slice(0, nWin); const inWin = new Set(win);
  poke = poke.filter(o => !inWin.has(o)); tcg = tcg.filter(o => !inWin.has(o)); const col = more.filter(o => !inWin.has(o));
  return { P, cards, win, poke, tcg, C: col, ...(hung.length && { wished: true }) };
}

const TW = .37, TH = TW * 186 / 330, wide = (q, k, tw = TW) => Math.max(q.w * k + (q.spin ? .16 : 0), tw + .015); // nothing stands closer than its ticket is wide
const HANG = .312; // a ticket hangs .2 below its shelf; the rest is air, so that from eye height it never covers what stands beneath
function rowsFor(items, L, H0, nMin = 2, tall = 1.45, hang = HANG) { // keep whichever number of rows shows things biggest
  let best = null;
  for (let n = nMin; n < 6; n++) {
    const H = H0 / n, rows = Array.from({ length: n }, () => ({ it: [], used: 0 })), big = o => Math.min(tall, (H - hang - (o.spin ? .1 : 0)) / o.h);
    for (const o of [...items].sort((a, b) => b.w * big(b) - a.w * big(a))) { const r = rows.reduce((m, q) => q.used < m.used - .001 ? q : m, rows[0]); r.it.push(o); r.used += wide(o, big(o)) + .08; }
    const used = Math.max(.1, ...rows.map(r => r.used)), k = Math.min(1, (L - .2) / used), show = items.reduce((s, o) => s + Math.min(1.1, big(o)) * k, 0);
    if (!best || show > best.show * 1.04) best = { rows, H, n, show, used, k, scale: o => big(o) * k };
  }
  return best;
}

export async function stockShop(w, uv, plan, phone) {
  const R = rng(11), places = [], tagsB = w.part('tags', 2), tagsL = w.part('tagsL', 2), tagsR = w.part('tagsR', 2), un = {}, deal = deck(R);
  const place = (o, pos, yaw, k, opt = {}) => { const q = { ...o, w: o.w * k, h: o.h * k, d: o.d * k, pos, yaw, ...opt }; places.push(q); return q; };
  // a many-in-one bundle that a normal shelf would squash gets a tall bay to itself
  const bayFor = (items, o) => { const H = (o.top - o.base) / (o.rows || 2), g = items.filter(q => q.grand && q.h > (H - HANG) * 1.25).sort((a, b) => b.w * b.h - a.w * a.h)[0]; if (!g || items.length < 2) return null; const k = Math.min(1, (o.top - o.base - .20) / g.h, 1.15 / g.w); return { q: g, k, w: g.w * k + .2 }; };
  const wall = async (id, f0, items, o) => {
    const tagPart = id === 'pokemon' ? tagsL : id === 'more' ? tagsR : tagsB, side = id === 'pokemon' ? 'L' : id === 'more' ? 'R' : ''; await breathe();
    const bay = bayFor(items, o), rest = bay ? items.filter(q => q !== bay.q) : items, bw = bay ? bay.w : 0, fit = rowsFor(rest, o.L - bw, o.top - o.base, o.rows, o.tall, o.hang); if (o.snug) o.L = Math.min(o.L, bw + Math.max(1.15 - bw, fit.used + .25)); const f = f0(o.L); o.bay = bw;
    const p = w.part(id, o.prio || 2), ys = Array.from({ length: fit.n }, (_, i) => o.base + i * fit.H), u = unit(w, p, f, { ...o, rows: ys, H: fit.H }); un[id] = { ...u, ...o, rows: ys, H: fit.H };
    const prop = (a, y) => deal(p, f.at(a, y, o.D * .4), f.yaw, fit.H < .75);
    // a very crowded shelf gets smaller tickets rather than overlapping ones
    let tw = TW; while (tw > .2 && fit.rows.some(r => r.it.reduce((s, q) => s + wide(q, fit.scale(q), tw), 0) > o.L - bw - .17)) tw *= .97; const th = tw * 186 / 330;
    const ticket = (q, c, y) => tagPart.face(f.at(c - tw / 2, y - th - .022, o.D + .022), f.R.map(v => v * tw), [0, th, 0], { uv: uv.tags[q.i], col: '#ffffff', mat: 12, ticket: true, flat: true, den: 12, rough: .5 });
    if (bay) { const { q, k } = bay, y = ys[0], D = q.d * k; place(q, f.at(bw / 2 + .02, y + q.h * k / 2 + .001, o.D - .2 - D / 2), f.yaw, k, { zone: id, side }); ticket(q, bw / 2 + .02, y); }
    for (const [ri, r] of fit.rows.entries()) {
      await breathe(); const y = ys[ri], L = o.L - bw; let it = [...r.it]; // tallest towards the middle, a bit uneven
      const mid = []; it.sort((a, b) => a.h - b.h).forEach((q, i) => i % 2 ? mid.push(q) : mid.unshift(q)); if (ri % 2) mid.reverse(); it = mid.reverse();
      // props only ever get space that is left over once everything is as big as it can be
      const used = it.reduce((s, q) => s + wide(q, fit.scale(q), tw), 0), spare = L - .16 - used, n = it.length, slots = n + 1, each = n > 3 ? 1 : 2, room = Math.floor((spare - slots * .1) / .40), props = Math.max(0, Math.min(room, n < 4 ? 2 : each)), gap = (spare - props * .27) / (slots + props);
      const put = Array(slots).fill(0); for (let i = 0; i < props; i++) put[n < 2 ? (id === 'tcg' ? 0 : i % 2) : (ri + i * 2 + (ri % 2 ? 1 : 0)) % slots]++;
      let a = bw + .08; const drop = s => { for (let j = 0; j < put[s]; j++) { a += gap; prop(a + .135, y); a += .27; } a += gap; };
      it.forEach((q, i) => {
        drop(i); const K = fit.scale(q), W = wide(q, K, tw), c = a + W / 2; a += W;
        const D = q.d * K, b = q.spin ? o.D * .5 : o.D - .19 - D / 2, up = q.spin ? .062 : 0, pos = f.at(c, y + up + q.h * K / 2 + .001, b);
        place(q, pos, f.yaw + (q.spin ? 0 : (R() - .5) * .1), K, { zone: id, spin: q.spin, side });
        ticket(q, c, y);
        if (q.spin) { const m = f.at(c, y, b), r = Math.min(.27, q.w * K * .42 + .04); p.mesh(lathe([[0, 0], [r, 0], [r, .02], [r * .96, .026], [r * .96, .03], [r * .98, .034], [r * .98, .052], [r * .9, .058], [0, .058]], 44), M(...m), { col: C.rasp, rough: .15 }); w.occ(m[0] - r * .7, y, m[2] - r * .7, m[0] + r * .7, y + .055, m[2] + r * .7, C.rasp);
          const top = y + fit.H - .06, s = f.at(c, top, o.D * .55); rod(p, s, [s[0], top - .1, s[2]], .006, { col: C.dark }); p.mesh(lathe([[.012, .09], [.03, .085], [.085, 0], [.08, 0], [.02, .07]], 22), M(s[0], top - .17, s[2]), { col: C.butter, rough: .2 }); p.mesh(new T.SphereGeometry(.03, 10, 8), M(s[0], top - .16, s[2]), { col: '#ffe0b0', mat: 6, emit: 9, nolight: true }); w.ball([s[0], top - .19, s[2]], .03, '#ffd7a0', 1.1); w.cur = id; w.glow([s[0], top - .16, s[2]], .5, '#ffbb70', .22); }
      });
      drop(n);
    }
    if (o.top + .34 < 2.62) [['blades', C.rasp], ['bloom', C.butter], ['ball', C.sky]].forEach(([k, c], i) => pot(p, ...f.at(o.L * (.14 + i * .36), o.top + .34, o.D * .5), .085, .12, c, k, R)); // plants live on top
  };
  // Pokémon stays under the Pokémon sign for as long as it can be shown near full size there. What is left goes under "More Pokémon".
  const A = [...plan.poke], over = [], ph = phone && A.length > 0, few = A.length < 5, aOpt = n => ph ? { L: 4.3, D: .56, base: .28, top: 2.42, sign: uv.pokemon, rows: n > 6 ? 3 : n > 2 ? 2 : 1, snug: true, hang: .395 } : { L: few ? 3.1 : 4.3, D: .56, base: n > 11 ? .3 : .5, top: 2.24, sign: uv.pokemon };
  const room = () => { const o = aOpt(A.length), b = bayFor(A, o), rest = b ? A.filter(q => q !== b.q) : A; const f = rowsFor(rest, o.L - (b ? b.w : 0), o.top - o.base, o.rows, undefined, o.hang), tight = f.used > o.L - (b ? b.w : 0) - .1; return f.k < (tight ? .9 : .7) || (!ph && f.show / Math.max(1, rest.length) < .60); };
  const all = [...A]; while (A.length > 5 && room()) { let i = A.length - 1; while (i > 0 && A[i].grand) i--; over.unshift(...A.splice(i, 1)); }
  if (over.length < 3) { A.splice(0, A.length, ...all); over.length = 0; } // a second sign needs more than a box or two under it
  if (A.length) await wall('pokemon', L => frame('x', -2.7, ph ? -1.02 : few ? -1.7 : -1.0, 1), A, aOpt(A.length));
  { const T0 = plan.tcg, bo = { D: .52, base: .98, top: 2.54 }, share = over.length && T0.length ? Math.min(.7, Math.max(.34, over.reduce((s, q) => s + q.w, 0) / [...over, ...T0].reduce((s, q) => s + q.w, 0))) : over.length ? 1 : 0, full = 3.9;
    if (over.length) await wall('poke2', () => frame('z', -6, -1.85, 1), over, { ...bo, L: full * share - (share < 1 ? .04 : 0), sign: uv.poke2 });
    if (T0.length) { const L = share ? full * (1 - share) - .04 : full; await wall('tcg', l => frame('z', -6, phone && !share ? -l / 2 : 2.05 - L, 1), T0, { ...bo, L, snug: phone && !share, sign: uv.tcg, rows: T0.length < 4 && L < 2.6 ? 2 : T0.length < 3 ? 1 : 2, tall: T0.length < 3 ? 1.6 : 1.45 }); } }
  if (plan.C.length) { let turns = 0; const c = plan.C.map(o => ({ ...o, spin: o.p.kind === 'free' && !o.grand && turns++ < 3 })); await wall('more', L => frame('x', 2.7, -5.75, -1), c, phone ? { L: 3.3, D: .66, base: c.length > 4 ? .3 : c.length < 3 ? .8 : .5, top: c.length < 3 ? 2.2 : 2.44, sign: uv.more, snug: true, rows: c.length < 3 ? 1 : 2 } : { L: 3.3, D: .66, base: c.length < 3 ? .9 : .66, top: 2.44, sign: uv.more, rows: c.length < 3 ? 1 : 2 }); }
  await breathe();

  // window display on stepped blocks
  if (plan.win.length) {
    const p = w.part('window', 0), n = plan.win.length, cols = [C.rasp, C.butter, C.tealL], hs = [.30, .42, .34]; p.box(-2.58, .5, -.82, .44, .58, -.16, { col: C.cream, rough: .4, den: 26 }); p.box(-2.58, 0, -.8, .44, .5, -.74, { col: C.pink, mat: 3, p: .13 });
    const it = [...plan.win].sort((a, b) => b.w - a.w), ord = n === 3 ? [it[1], it[0], it[2]] : it, tot = ord.reduce((s, o) => s + o.w, 0), k = Math.min(plan.wished ? 1.6 : 1.3, 2.74 / (tot + .14 * n), (plan.wished ? .96 : 1.04) / Math.max(...ord.map(o => o.h))) /* a wished card alone is shown big, and a tall bundle stays under the window's middle bar and lamp */, gap = (2.9 - tot * k) / (n + 1); let x = -2.52;
    ord.forEach((o, i) => { x += gap; const W = o.w * k, c = x + W / 2; x += W; const h = hs[i % 3], z = -.5, y = .58 + h; p.box(c - W / 2 - .05, .58, z - .2, c + W / 2 + .05, y, z + .2, { col: cols[i % 3], rough: .35, den: 20 }); place(o, [c, y + o.h * k / 2 + .001, z + .12 - o.d * k / 2 + .02], (1 - i) * .16 * (n > 1 ? 1 : 0), k, { zone: 'window' });
      const tw = .42; tagsB.face([c - tw / 2, .618, -.155], [tw, 0, 0], [0, tw * 186 / 330, -.04], { uv: uv.tags[o.i], col: '#ffffff', mat: 12, ticket: true, flat: true, den: 12, rough: .5 }); });
    if (plan.wished) tagsB.face([-1.45, .425, .118], [.76, 0, 0], [0, .19, 0], /* on the sill: higher up, the awning hides it from the street */ { uv: uv.wish, col: '#ffffff', mat: 12, flat: true, den: 12, rough: .5 });
    p.box(-2.58, 2.2, -.24, .42, 2.23, -.2, { col: '#ffd9a0', mat: 6, emit: 5, occ: false, den: 2 }); for (let i = 0; i < 4; i++) w.rect([-2.2 + i * .75, 2.19, -.22], [.75, 0, 0], [0, 0, .05], [0, -1, -.35], '#ffe0ba', 24);
  }

  if (ph) { const u = un.pokemon, a = u.at(0, 0, 0)[2], b = u.at(u.L, 0, 0)[2]; if (-.98 - a > .3) velvet(w, 'velvetL1', -1, a + .04, -.98); if (b + 5.94 > .3) velvet(w, 'velvetL2', -1, -5.94, b - .04); } // the stacked view wants no bare wall
  // glass case for single cards
  if (plan.cards.length) {
    const n = plan.cards.length, p = w.part('case', 2), X = 2.2, Z = CASE_Z, hw = .44 + (n - 1) * .25, y = .98, top = 2.06, hd = .34; w.cur = 'case'; un.case = { X, Z, y, top, hw, hd }; velvet(w, 'velvet', 1, Z - hw - .16, Math.min(-.98, Z + hw + .4)); w.cur = 'case';
    p.box(X - hd, .06, Z - hw, X + hd, y - .06, Z + hw, { col: C.plum, rough: .3 }); p.box(X - hd + .04, 0, Z - hw + .04, X + hd - .04, .06, Z + hw - .04, { col: C.dark }); p.box(X - hd - .02, y - .06, Z - hw - .02, X + hd + .02, y, Z + hw + .02, { col: C.brass, mat: 10, rough: .22, bounce: C.brass }); p.box(X - hd + .03, y, Z - hw + .03, X + hd - .03, y + .012, Z + hw - .03, { col: '#3a2342', rough: .9, den: 34 });
    p.box(X - hd - .015, top, Z - hw - .015, X + hd + .015, top + .07, Z + hw + .015, { col: C.brass, mat: 10, rough: .22 }); for (const a of [-1, 1]) for (const b of [-1, 1]) p.box(X + a * hd - .009, y, Z + b * hw - .009, X + a * hd + .009, top, Z + b * hw + .009, { col: C.brass, mat: 10, rough: .22, occ: false, den: 6 });
    p.box(X + hd - .02, y, Z - hw, X + hd - .01, top, Z + hw, { col: '#4a2c52', rough: .95, den: 24 });
    p.box(X - .28, top - .025, Z - hw * .8, X - .22, top - .002, Z + hw * .8, { col: '#ffe9cc', mat: 6, emit: 5, p: 3, occ: false, den: 2 }); w.rect([X - .25, top - .03, Z], [0, 0, hw * 1.5], [.05, 0, 0], [.55, -.8, 0], '#fff0dc', 24); w.glow([X - .3, top - .1, Z], 1.1, '#ffd9a0', .07, 2);
    plan.cards.forEach((o, i) => { const z = Z + (i - (n - 1) / 2) * -.5, s = n > 1 ? .92 : 1.42; p.mesh(lathe([[0, 0], [.13, 0], [.13, .02], [.12, .03], [.03, .035], [.02, .1], [0, .1]], 30), M(X + .02, y + .01, z), { col: C.brass, mat: 10, rough: .2 }); place(o, [X + .02, y + .115 + o.h * s / 2, z], -Math.PI / 2, s, { zone: 'case', sway: 1, side: 'R' });
      tagsR.face([X - hd + .045, y + .014, z - .15], [0, 0, .30], [.09, .14, 0], { uv: uv.tags[o.i], col: '#ffffff', mat: 12, ticket: true, flat: true, den: 14 }); });
  }
  return { places, un };
}

/* ---------- geometry for one product ---------- */
export function productPart(w, q) { // registers its faces with the baker; q.pos/yaw are its spot on the shelf
  const { w: W, h: H, d: D, p } = q, e = p.edge || ['#eee', '#eee', '#f6f6f6', '#ddd'], kind = p.kind, m = M(...q.pos, 0, q.yaw), pal = (p.palette || ['#cbb', '#cbb', '#cbb'])[1];
  const part = w.part('p' + q.i, q.zone === 'window' ? 0 : 2); part.m = m; const c = Math.abs(Math.cos(q.yaw)), s = Math.abs(Math.sin(q.yaw)), ex = (W * c + D * s) / 2, ez = (W * s + D * c) / 2, k = [];
  if (kind === 'box' || kind === 'photo') q.self = w.occ(q.pos[0] - ex, q.pos[1] - H / 2, q.pos[2] - ez, q.pos[0] + ex, q.pos[1] + H / 2, q.pos[2] + ez, pal);
  else { const f = kind === 'card' ? .5 : .27; q.self = w.occ(q.pos[0] - ex * f * 2, q.pos[1] - H / 2, q.pos[2] - ez * (kind === 'card' ? 1 : 1), q.pos[0] + ex * f * 2, q.pos[1] + H * (kind === 'card' ? .4 : .24), q.pos[2] + ez, pal); }
  const o = { self: q.self, den: 20 }, x = W / 2, y = H / 2, z = D / 2, F = (a, b, d, opt) => part.face(a, b, d, { ...o, ...opt });
  if (kind === 'box' || kind === 'photo') {
    F([-x, -y, z], [W, 0, 0], [0, H, 0], { mat: 0, keep: true });
    F([x, -y, z], [0, 0, -D], [0, H, 0], { mat: 1, uv: [.985, 0, .985, 1], col: e[1] }); if (p.spine) F([-x, -y, -z], [0, 0, D], [0, H, 0], { mat: 3 }); else F([-x, -y, -z], [0, 0, D], [0, H, 0], { mat: 1, uv: [.015, 0, .015, 1], col: e[0] });
    F([-x, y, z], [W, 0, 0], [0, 0, -D], { mat: 1, uv: [0, .985, 1, .985], col: e[2] }); F([-x, -y, -z], [W, 0, 0], [0, 0, D], { mat: 1, uv: [0, .015, 1, .015], col: e[3], den: 4, keep: true }); F([x, -y, -z], [-W, 0, 0], [0, H, 0], { mat: 2, p: 1, col: e[1], den: 10, keep: true });
  } else if (kind === 'card') {
    F([-x, -y, z], [W, 0, 0], [0, H, 0], { mat: 4, keep: true, den: 34 }); for (let i = 1; i < 5; i++) F([-x, -y, z - D * i / 5], [W, 0, 0], [0, H, 0], { mat: 7, keep: true, den: 5, flat: true }); F([x, -y, -z], [-W, 0, 0], [0, H, 0], { mat: 6, uv: [1, 0, 0, 1], keep: true, den: 12, col: '#23407e' });
  } else { q.fFront = F([-x, -y, z], [W, 0, 0], [0, H, 0], { mat: 6, keep: true }); q.fBack = F([x, -y, -z], [-W, 0, 0], [0, H, 0], { mat: 6, keep: true, den: 8 }); }
  q.part = part; return part;
}

/* cut-outs become die-cut standees: trace the outline, give it a paper edge and some thickness */
export function outline(img, N = 120) {
  const pad = 7, s = N / Math.max(img.width, img.height), W = Math.ceil(img.width * s) + pad * 2, H = Math.ceil(img.height * s) + pad * 2, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, pad, pad, W - pad * 2, H - pad * 2);
  const px = g.getImageData(0, 0, W, H).data, A = new Float32Array(W * H), r = 2; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > 110) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const a = x + i, b = y + j; if (i * i + j * j <= r * r + 1 && a > 0 && b > 0 && a < W - 1 && b < H - 1) A[b * W + a] = 1; }
  for (let k = 0; k < 2; k++) { const B = A.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { let t = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) t += B[(y + j) * W + x + i]; A[y * W + x] = t / 9; } }
  for (let x = 0; x < W; x++) A[x] = A[(H - 1) * W + x] = 0; for (let y = 0; y < H; y++) A[y * W] = A[y * W + W - 1] = 0;
  const next = new Map(), pt = new Map(), T0 = .5; const ek = (x, y, v) => (y * W + x) * 2 + v; // v 0: edge to the right, 1: edge downwards
  const put = (x, y, v) => { const k = ek(x, y, v); if (!pt.has(k)) { const a = A[y * W + x], b = v ? A[(y + 1) * W + x] : A[y * W + x + 1], t = (T0 - a) / (b - a); pt.set(k, v ? [x, y + t] : [x + t, y]); } return k; };
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) { const a = A[y * W + x] > T0, b = A[y * W + x + 1] > T0, d = A[(y + 1) * W + x + 1] > T0, e = A[(y + 1) * W + x] > T0, q = a | b << 1 | d << 2 | e << 3; if (!q || q === 15) continue;
    const top = () => put(x, y, 0), bot = () => put(x, y + 1, 0), l = () => put(x, y, 1), rt = () => put(x + 1, y, 1), L = (p, n) => next.set(p, n);
    ({ 1: () => L(l(), top()), 2: () => L(top(), rt()), 3: () => L(l(), rt()), 4: () => L(rt(), bot()), 5: () => { L(l(), top()); L(rt(), bot()); }, 6: () => L(top(), bot()), 7: () => L(l(), bot()), 8: () => L(bot(), l()), 9: () => L(bot(), top()), 10: () => { L(top(), rt()); L(bot(), l()); }, 11: () => L(bot(), rt()), 12: () => L(rt(), l()), 13: () => L(rt(), top()), 14: () => L(top(), l()) })[q](); }
  const loops = [], seen = new Set(); for (const k0 of next.keys()) { if (seen.has(k0)) continue; const lp = []; let k = k0; while (k !== undefined && !seen.has(k)) { seen.add(k); lp.push(pt.get(k)); k = next.get(k); } let ar = 0; lp.forEach((p, i) => { const n = lp[(i + 1) % lp.length]; ar += p[0] * n[1] - n[0] * p[1]; }); ar /= 2; if (Math.abs(ar) < W * H * .004) continue; loops.push({ ar, lp }); }
  const sg = Math.sign(loops.reduce((m, l) => Math.abs(l.ar) > Math.abs(m.ar) ? l : m, loops[0])?.ar || 1); // outer loops share the biggest one's winding
  const soft = p => { for (let k = 0; k < 5; k++) p = p.map((q, i) => { const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length]; return [(a[0] + b[0] + q[0] * 2) / 4, (a[1] + b[1] + q[1] * 2) / 4]; }); return p; };
  return loops.filter(l => Math.sign(l.ar) === sg).map(l => soft(l.lp).filter((_, i) => i % 2 === 0).map(p => [(p[0] + .5 - pad) / (W - pad * 2), 1 - (p[1] + .5 - pad) / (H - pad * 2)]));
}
export function standeeGeometry(q, img, lm) {
  const loops = outline(img), { w: W, h: H, d: D } = q, a = { position: [], normal: [], aCol: [], aLm: [], aLight: [], aFace: [], aUv: [], aMat: [] }, idx = [], f = q.fFront, b = q.fBack; let n = 0;
  const put = (u, v, z, nx, ny, nz, mat, F, col) => { a.position.push((u - .5) * W, (v - .5) * H, z); a.normal.push(nx, ny, nz); a.aCol.push(...col); const uu = Math.min(1, Math.max(0, F === b ? 1 - u : u)), vv = Math.min(1, Math.max(0, v)); a.aLm.push((F.x + .5 + uu * (F.nu - 1)) / lm.W, (F.y + .5 + vv * (F.nv - 1)) / lm.H); a.aLight.push(0, 0, 0, 0); a.aFace.push(u * W, v * H, 0, 0); a.aUv.push(u, v); a.aMat.push(mat, .4, 0, 0); return n++; };
  for (const lp of loops) { const v2 = lp.map(p => new T.Vector2(p[0], p[1])), ccw = T.ShapeUtils.isClockWise(v2) ? (v2.reverse(), v2) : v2, tri = T.ShapeUtils.triangulateShape(ccw, []); const s = n; for (const p of ccw) put(p.x, p.y, D / 2, 0, 0, 1, 8, f, [1, 1, 1]); for (const t of tri) idx.push(s + t[0], s + t[1], s + t[2]); const s2 = n; for (const p of ccw) put(p.x, p.y, -D / 2, 0, 0, -1, 9, b, [1, 1, 1]); for (const t of tri) idx.push(s2 + t[0], s2 + t[2], s2 + t[1]);
    ccw.forEach((p, i) => { const r = ccw[(i + 1) % ccw.length]; let nx = (r.y - p.y) * H, ny = -(r.x - p.x) * W; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; const c = [1, 1, 1], k = put(p.x, p.y, D / 2, nx, ny, 0, 5, f, c); put(p.x, p.y, -D / 2, nx, ny, 0, 5, b, c); put(r.x, r.y, -D / 2, nx, ny, 0, 5, b, c); put(r.x, r.y, D / 2, nx, ny, 0, 5, f, c); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); }); }
  const g = new T.BufferGeometry(), S = { position: 3, normal: 3, aCol: 3, aLm: 2, aFace: 4, aUv: 2, aMat: 4 }; for (const k in S) g.setAttribute(k, new T.BufferAttribute(new Float32Array(a[k]), S[k])); g.setAttribute('aLight', new T.BufferAttribute(new Uint8Array(a.aLight), 4, true)); g.setIndex(idx); return g;
}
