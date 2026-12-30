// DOM side: the list, the scroll map, the words. pond.js does the water.
const P = window.POND, { all, glow, dive, floats, stops, bands, DEPTH, reduced, gl2, money, small, el } = P;
const root = document.documentElement, $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const holder = $('#dive');

$$('[data-count]').forEach(n => n.textContent = all.length);
const groups = [['pokemon', 'Pokémon'], ['tcg', 'Other trading cards'], ['more', 'More good things']];
const known = new Set(groups.map(g => g[0]));
for (const [cat, name] of groups) {
  const mine = all.filter(p => p.cat === cat || (cat === 'more' && !known.has(p.cat)));
  if (!mine.length) continue;
  $('#rows').append(el('h3', { textContent: name }), el('ul', {}, ...mine.map(p => el('li', {}, el('a', { href: p.url, target: '_blank', rel: 'noopener' },
    p.cut ? P.picture(p, { loading: 'lazy', decoding: 'async', width: 76, height: 70 }) : el('i'),
    el('span', { className: 't', textContent: p.title }),
    el('span', { className: 'p' }, p.from ? el('small', { textContent: 'From' }) : null, money(p.price), small(p) ? el('small', { textContent: small(p) }) : null))))));
}

const dialog = $('#list');
let pond = null;
$$('[data-open-list]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); dialog.showModal(); pond?.pause(true); }));
$('[data-close]').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
dialog.addEventListener('close', () => pond?.pause(false));

// one eased scroll, cancelled by any real input; the wheel itself is never touched
let trip = 0;
function swimTo(y, done) {
  const from = scrollY, dist = y - from, dur = clamp(700 + Math.abs(dist) / innerHeight * 160, 800, 2600), t0 = performance.now(), id = ++trip;
  const step = now => {
    if (id !== trip) return done?.(false);
    const t = clamp((now - t0) / dur), e = t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
    scrollTo({ top: from + dist * e, behavior: 'instant' });
    t < 1 ? requestAnimationFrame(step) : done?.(true);
  };
  requestAnimationFrame(step);
}
for (const ev of ['wheel', 'touchstart', 'keydown']) addEventListener(ev, () => { trip++; }, { passive: true });

// Where the reader is, in terms of the thing in the middle of the screen, so that any change of layout can put them back.
let isStill = root.classList.contains('still'), mark = null, laid = '';
const size = () => innerWidth + 'x' + innerHeight;
const places = () => [$('#hero'), $('#plunge'), ...(isStill ? stops : bands).map(x => x.sec), $('#bottom')];
const boxOf = e => { const r = e.getBoundingClientRect(); return { mid: r.top + r.height / 2, h: r.height || 1 }; };
const remember = () => {
  if (size() !== laid || root.scrollHeight <= innerHeight) return;
  if (scrollY < 4) { mark = { top: true }; return; }
  let best = null; for (const e of places()) { const b = boxOf(e), d = Math.max(0, Math.abs(b.mid - innerHeight / 2) - b.h / 2); if (!best || d < best.d) best = { e, d, k: (innerHeight / 2 - b.mid) / b.h }; }
  mark = { e: best.e, k: best.k, end: root.scrollHeight - innerHeight - scrollY < 4 };
};
const putBack = () => {
  if (!mark) return;
  const y = mark.top ? 0 : mark.end ? root.scrollHeight : (b => scrollY + b.mid + mark.k * b.h - innerHeight / 2)(boxOf(mark.e));
  if (Math.abs(y - scrollY) > 1) scrollTo({ top: y, behavior: 'instant' });
};
addEventListener('scroll', remember, { passive: true });

// the page without the show, for when the graphics give up part way
const still = () => {
  if (isStill) return; remember();
  const band = bands.find(b => b.sec === mark?.e), was = map.chosen || band?.stops[0];
  isStill = true; root.classList.add('still'); root.classList.remove('live', 'wet', 'diving', 'deep', 'at-top', 'gl'); document.body.style.cursor = ''; root.style.background = '';
  $('.intro').removeAttribute('style');
  for (const s of stops) { s.cap.removeAttribute('style'); s.cap.classList.remove('on'); s.cap.classList.toggle('mini', s.mini); }
  P.addPictures();
  if (band) mark = { e: was.sec, k: 0 };
  putBack();
};
const home = () => isStill ? scrollTo(0, 0) : swimTo(0);
$('[data-up]').addEventListener('click', home);
$('.brand').addEventListener('click', e => { e.preventDefault(); home(); });

// scroll map: everything pond.js needs to know about the page, in pixels
const map = { v: 1, stops, bands, floats, depth: DEPTH, end: 0, chosen: null, travelling: false };
let portrait = false;
const measure = () => {
  map.v = innerHeight;
  for (const b of bands) { b.h = b.sec.offsetHeight; b.c = b.sec.offsetTop + b.h / 2 - map.v / 2; for (const s of b.stops) { s.h = b.h; s.c = b.c; } }
  map.end = Math.max(root.scrollHeight - map.v, 1);
};

const bead = $('.gauge .bead'), beadText = $('.gauge .bead span'), gauge = $('.gauge'), intro = $('.intro');
let gaugeH = 1, lastBead = '';
function frame(y) {                                 // called by pond.js, after it has moved everything, with the smoothed scroll
  const V = map.v; let near = null;
  for (const s of stops) {
    const o = s.o;
    if (s.mini && s.wasFull !== !!s.full) { s.wasFull = !!s.full; s.cap.classList.toggle('mini', !s.full); }
    if (o < .002 && !s.shown) continue;
    s.shown = o >= .002; const st = s.cap.style;
    st.opacity = o.toFixed(3); s.cap.classList.toggle('on', o > .5);
    if (s.mini && !s.full) st.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px) translate(${s.ax * 100}%,${s.ay * 100}%)`;
    else { const q = map.chosen === s ? 0 : s.q; st.transform = portrait ? `translateY(${(-q * V * .1).toFixed(1)}px)` : `translateY(calc(-50% + ${(-q * V * .3).toFixed(1)}px))`; }
  }
  for (const b of bands) if (!near || Math.abs(y - b.c) < Math.abs(y - near.c)) near = b;
  if (y < V * .6 || !intro.gone) { const o = 1 - smooth(V * .05, V * .22, y); intro.style.opacity = o; intro.style.visibility = o ? '' : 'hidden'; intro.gone = o === 0; }
  const first = bands[0], last = bands[bands.length - 1], dark = bands.find(b => -b.y / DEPTH > .11);
  root.classList.toggle('at-top', y < V * .5);
  root.classList.toggle('deep', !!dark && y > dark.c - dark.h * .5);
  root.classList.toggle('diving', !!first && y > first.c - V * .5 && y < last.c + last.h * .5);
  if (first) {
    bead.style.transform = `translateY(${(clamp((y - first.c) / Math.max(last.c - first.c, 1)) * gaugeH).toFixed(1)}px)`;
    const txt = near.stops.length > 1 && !map.chosen ? '' : money((map.chosen && !map.travelling ? map.chosen : near.stops[0]).p.price);
    if (txt !== lastBead) beadText.textContent = lastBead = txt;
  }
}
function layout() {
  portrait = innerWidth < 760 || innerWidth < innerHeight; root.classList.toggle('portrait', portrait);
  measure(); gaugeH = gauge.offsetHeight;
  $$('.gauge .t').forEach(n => n.remove());
  if (bands.length > 1) for (const b of bands) { const t = el('i', { className: 't' }); t.style.top = (b.c - bands[0].c) / (bands.at(-1).c - bands[0].c) * 100 + '%'; gauge.append(t); }
}

// keyboard: focusing a link swims to its product
holder.addEventListener('focusin', e => {
  if (isStill || !e.target.matches(':focus-visible')) return;
  const s = stops.find(s => s.cap.contains(e.target));
  if (!s) return;
  if (map.chosen && map.chosen !== s) pond?.release();
  if (Math.abs(scrollY - s.c) > s.h * .25) { pond?.release(); swimTo(s.c); }
});
holder.addEventListener('click', e => { if (e.target.closest('.back')) pond?.release(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !dialog.open) pond?.release(); });

// before the water is ready, the page is already the colour of the depth it is at
const tint = () => { const near = bands.reduce((a, b) => Math.abs(scrollY - b.c) < Math.abs(scrollY - a.c) ? b : a, bands[0]), d = !near || scrollY < near.c - near.h ? 0 : -near.y / DEPTH; root.style.background = ['#3fdcd8', '#6fdfe2', '#33695f', '#2a6480', '#1c469a', '#2f2a80', '#22104f', '#140926'][d < .02 ? 0 : d < .11 ? 1 : d < .32 ? 2 : d < .42 ? 3 : d < .54 ? 4 : d < .7 ? 5 : d < .86 ? 6 : 7]; };
layout(); laid = size(); remember();
document.fonts.ready.then(() => { putBack(); layout(); });
let w = innerWidth, h = innerHeight;
addEventListener('resize', () => {
  if (innerWidth === w && Math.abs(innerHeight - h) < 130 && matchMedia('(pointer: coarse)').matches) return; // phone URL bar
  w = innerWidth; h = innerHeight; trip++; layout(); putBack(); laid = size(); remember(); pond?.resize();
});
// Out the back of The Mart, in a frame of the shop's (see outback.js there). Everywhere else none of this happens.
const HOST = (() => { try { return (frameElement && parent.martPond) || null; } catch { return null; } })();
if (HOST) {
  document.head.append(el('base', { target: '_blank' })); // eBay opens beside the shop, as it does everywhere else in it
  const back = el('button', { type: 'button', className: 'pill out', textContent: 'Back to the shop' }); $('.bar [data-open-list]').before(back); back.addEventListener('click', () => HOST.close());
  addEventListener('keydown', e => { if (e.key !== 'Escape' || dialog.open) return; e.preventDefault(); HOST.close(); }, true); // the list closes first, by itself
  HOST.ready({ enter() { back.focus({ preventScroll: true }); } }); // as soon as there is a way back: the water may take longer
}
if (gl2 && all.length) {
  if (!isStill) { tint(); root.classList.toggle('at-top', scrollY < innerHeight * .5); }
  try {
    const { createPond } = await import(new URL('./pond.js', import.meta.url).href);
    pond = await createPond({ canvas: P.canvas, context: P.context, map, glow, dive, reduced, frame, swimTo, tag: $('.tag'), isPortrait: () => portrait, standIn: P.standIn, onLost: () => { pond = null; root.classList.remove('gl'); still(); } });
    if (dialog.open) pond.pause(true);
    if (!isStill) { root.classList.add('wet'); gaugeH = gauge.offsetHeight; }
  } catch (e) { console.error(e); root.classList.remove('gl'); still(); }
}
