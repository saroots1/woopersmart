/* Paper Sets as the pop-up book on The Mart's counter. The shop owns the camera and says when; this side does the folding.
   Until the reader is inside, nothing here runs by itself: the shop asks for a pose, and gets back every sheet of paper with its
   matrix, to draw in its own light. For the dive in, the same sheets are laid over the shop through the shop's camera. */
'use strict';
const HOST = (() => { try { return (frameElement && parent.martBook) || null; } catch { return null; } })();
let inside = !HOST, version = 0;
/* on the one-canvas path the drawings go straight to the graphics card, so keep a small copy of what the shop needs */
const KEPT = new Map(); let keeping = false;
function keepCopy(key, src) { if (!HOST || !(keeping || acts.some(a => a.back === key || a.floor === key))) return; const k = Math.min(1, 1300 / src.width), c = document.createElement('canvas'); c.width = Math.max(1, src.width * k); c.height = Math.max(1, src.height * k); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); KEPT.set(key, c); }

let pageNo = () => {};
function hostBar() {
  const base = el('base'); base.target = '_blank'; document.head.append(base); // eBay opens beside the shop, as it does everywhere else in it
  const was = $('.brand'), back = el('button', 'brand', was.firstElementChild, el('span', '', 'Back to the shop')), nav = $('.bar nav'); back.type = 'button'; was.replaceWith(back); back.addEventListener('click', () => HOST.close());
  if (STILL) nav.replaceChildren(); else {
    const go = d => { const i = clamp(Math.round(D) + d, 0, marks.length - 1); scrollTo({ top: top0 + marks[i].h0, behavior: 'smooth' }); }, mk = (t, n, d) => { const b = el('button', '', t); b.type = 'button'; b.setAttribute('aria-label', n); b.addEventListener('click', () => go(d)); return b; };
    const a = mk('\u2039', 'Previous page', -1), n = el('span'), b = mk('\u203a', 'Next page', 1), box = el('div', 'pager', a, n, b); nav.setAttribute('aria-label', 'Pages'); nav.replaceChildren(box); let shown = ''; pageNo = () => { const i = Math.round(D), t = `${i + 1} of ${acts.length}`; if (t === shown) return; shown = t; n.textContent = t; a.disabled = i < 1; b.disabled = i >= acts.length - 1; back.classList.toggle('done', b.disabled); }; n.textContent = `1 of ${SEQ.length || 1}`;
  }
  addEventListener('keydown', e => { if (e.key !== 'Escape' || e.defaultPrevented || !inside) return; if (acts.some(a => a.on && a.escape && a.busy?.())) return; HOST.close(); }, true);
}
function hostStill() { inside = false; HOST.ready({ still: true, enter(keys) { inside = true; document.documentElement.classList.remove('trip'); scrollTo(0, 0); if (keys) $('.brand').focus({ preventScroll: true }); }, leave() { inside = false; } }); }

function host() {
  const css = document.documentElement.classList; let printed = -1, c = 0, met = -1, wings = null;
  /* only the page that is open, and the two sheets it stands between */
  function only(i) { c = i; pages.forEach((p, j) => { p.on = j === i || j === i + 1; p.e.style.display = p.on ? '' : 'none'; }); acts.forEach((a, j) => { if (!a.built) return; a.warm = false; a.el.classList.remove('warm'); a.el.inert = false; a.vis = j === i; a.el.style.display = a.vis ? '' : 'none'; }); castShadow.style.opacity = 0; }
  const role = n => n.el === pages[c].r ? 'floor' : n.el === pages[c + 1].f ? 'back' : n.el.className === 'pshade' ? 'shade' : null;
  const collect = (P, raw) => { const a = acts[c]; if (a.fresh) { a.fresh = false; rig(a.el); } RAW = raw; OUT = []; for (const [n, z] of [[pages[c].e._n, 2], [pages[c + 1].e._n, 4], [a.el._n, 5]]) { BASE = z * 1e7; draw(n, P, true); } const l = OUT; OUT = null; RAW = false; return l; };
  function fly(C) { // the same sheets, over the shop, through the shop's camera
    CAM = C; camKey = ''; if (GLS) { GLS.size(G.W, G.H); GLS.run(collect(C, false), null); return; }
    const a = acts[c]; if (a.fresh) { a.fresh = false; rig(a.el); } over(pages[c], 2); over(pages[c + 1], 4); if (a.z !== 5) a.el.style.zIndex = a.z = 5; for (const n of [pages[c].e._n, pages[c + 1].e._n, a.el._n]) draw(n, C, true);
  }
  const pics = new Map(), pic = src => { if (!pics.has(src)) { pics.set(src, null); loadImg(src).then(i => pics.set(src, i || false)); } return pics.get(src); }, ID = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  HOST.ready({
    get G() { return G; }, get version() { return version; }, get count() { return acts.length; }, get printed() { return printed === version && !QUEUE.length; },
    /* print the first page a few milliseconds at a time. True once it can be folded */
    work(ms) {
      const a = acts[0]; if (printed === version && a.inked) { if (QUEUE.length) press(ms); return true; }
      if (!a.built) { build(0); return false; } if (!a.inked) { keeping = true; a.ink(); return false; } press(ms, a); if (QUEUE.some(j => j.own === a)) return false;
      printed = version; phase = 'on'; intro = 0; D = vD = 0; veil.remove(); theatre.style.background = ''; only(0); return true; },
    /* pop 0..1, and how far the cover is up, in degrees. Every sheet with its matrix, in the book's own space */
    pose(dt, pop, up) { const a = acts[0]; if (c) only(0); a.hudHidden = true; a.update(dt, pop, 0, 0); setPage(pages[0], 90); setPage(pages[1], 90 - up); return collect(ONE, true); },
    /* just the open page and its cover, for when it shuts */
    bare(up) { setPage(pages[c], 90); setPage(pages[c + 1], 90 - up); RAW = true; OUT = []; for (const [n, z] of [[pages[c].e._n, 2], [pages[c + 1].e._n, 4]]) { BASE = z * 1e7; draw(n, ONE, true); } const l = OUT; OUT = null; RAW = false; return l; },
    role,
    /* what is printed on one sheet: pictures the shop may copy, or nothing yet */
    skins(n) {
      return skinOf(n).map(s => { let src = null, key = s.tex || s.pic; if (s.tex) src = GLS ? KEPT.get(s.tex) || null : s.tex.width > 1 ? s.tex : null; else if (s.pic) { const i = pic(s.pic); if (i === false && s.instead) { s.pic = null; s.tex = s.instead(); return null; } src = i || null; }
        const r = s.rect || [0, 0, n.w, n.h]; return { key, src, wants: !!key, ink: s.ink || null, U: s.U || (r[0] || r[1] || r[2] !== n.w || r[3] !== n.h ? [1 / r[2], 0, 0, 0, 1 / r[3], 0, -r[0] / r[2], -r[1] / r[3], 1] : null), alpha: s.fade ? parseFloat(s.fade.style.opacity || 1) : s.alpha ?? 1, bright: s.bright || 0, dark: s.lit ? s.lit.darkAt || 0 : s.dark || 0, sheen: s.lit ? s.lit.sheenAt || 0 : null }; }).filter(Boolean); },
    fly,
    /* the graphics card meets the sheets a few at a time, all but invisibly, instead of all at once on the first frame of the dive. True once it has met them all */
    rehearse(some, C) {
      if (GLS || met === version) return true; if (!wings || wings.v !== version) { wings = [...world.querySelectorAll('.layer,.bf,.face,.pf,.pshadow')].filter(e => e.closest('.act') ? e.closest('.act') === acts[0].el : e.parentNode === pages[0].e || e.parentNode === pages[1].e); wings.v = version; for (const e of wings) e.classList.add('wing'); }
      for (const e of wings.splice(0, some)) e.classList.remove('wing'); fly(C); if (!wings.length) { met = version; wings = null; } return met === version; },
    enter(keys) { for (const e of wings || []) e.classList.remove('wing'); wings = null; css.remove('trip'); acts[0].hudHidden = false; inside = true; phase = 'on'; intro = 1; D = vD = 0; keeping = false; PTR.x = PTR.y = PTR.sx = PTR.sy = .5; camKey = ''; lastY = 0; scrollTo(0, 0); prev = performance.now(); pageNo(); requestAnimationFrame(loop); theatre.tabIndex = -1; (keys ? $('.brand') : theatre).focus({ preventScroll: true }); },
    /* shutting it: which page it was open at, and its two sheets */
    leave() { inside = false; css.add('trip'); bits = []; if (phase !== 'on') return null; const i = Math.round(D); if (!acts[i].inked) return null; acts[i].escape?.(); only(i); setPage(pages[i], 90); setPage(pages[i + 1], 0); const src = k => GLS ? KEPT.get(k) : k; return { i, back: src(acts[i].back), floor: src(acts[i].floor) }; },
    fold(dt, k, C) { const a = acts[c]; a.hudHidden = true; a.update(dt, 1, k, 0); fly(C); },
    reset() { scrollTo(0, 0); D = vD = 0; const a = acts[0]; if (c) acts[c].update(.001, 0, 0, 0); if (a.built) { a.update(.001, 0, 0, 0); only(0); } if (!a.inked) printed = -1; keeping = true; },
  });
}
