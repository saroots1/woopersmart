// Runs before the first paint: decides which page this visitor gets and builds every section, so the page has its full height at once.
window.POND = (() => {
const root = document.documentElement, $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };
const asset = s => '../../' + s;
const money = p => '$' + p.toFixed(p % 1 ? 2 : 0).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const small = p => [p.presale && 'Pre-order', p.last && 'Last one'].filter(Boolean).join(', ');

// The pond is sorted by price: cheapest at the surface, dearest in the deep.
// A holo card, if there is one, waits at the bottom and lights the place up.
const all = [...(window.WOOPER?.products || [])].sort((a, b) => a.price - b.price);
const glow = all.filter(p => p.kind === 'card').pop() || null;
const dive = all.filter(p => p !== glow);

// ---- how colourful a product is, from its own palette -----------------------
const hsv = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), M = Math.max(r, g, b), d = M - Math.min(r, g, b); const H = !d ? 0 : M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return { h: H / 6, c: d }; };
const look = p => { const c = (p.palette || []).map(hsv), s = c.map(x => x.c).sort((a, b) => a - b); return { vivid: s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : .15, hue: c.length ? c.reduce((a, b) => b.c > a.c ? b : a).h : 0 }; };
const looks = new Map(all.map(p => [p, look(p)])), hueGap = (a, b) => { const d = Math.abs(a - b); return Math.min(d, 1 - d) * 2; };

// ---- what floats on the first screen: categories in proportion to stock, then the most colourful and least alike
const floats = [];
{ const cats = [...new Set(dive.map(p => p.cat))], share = c => dive.filter(p => p.cat === c).length / dive.length, left = new Set(dive);
  while (floats.length < Math.min(8, dive.length)) {
    const owed = cats.filter(c => [...left].some(p => p.cat === c)).map(c => [c, share(c) * (floats.length + 1) - floats.filter(p => p.cat === c).length]).sort((a, b) => b[1] - a[1])[0][0];
    const pick = [...left].filter(p => p.cat === owed).map(p => [p, looks.get(p).vivid * 1.4 + (p.front ? .25 : 0) + (floats.length ? Math.min(...floats.map(f => hueGap(looks.get(f).hue, looks.get(p).hue))) : 0) * .9]).sort((a, b) => b[1] - a[1])[0][0];
    floats.push(pick); left.delete(pick);
  } }

// ---- the rhythm of the dive: one alone, a group, one enormous, a group, one alone ...
const beats = (() => {
  const n = dive.length, most = n > 26 ? 6 : 4.25; let g = 0; while (n - (g + 1) > g * most) g++;
  if (n < 4) return dive.map((p, i) => ({ type: i % 2 ? 'giant' : 'solo', ps: [p] }));
  let rest = n - (g + 1); const sizes = Array.from({ length: g }, (_, i) => { const s = Math.round(rest / (g - i)); rest -= s; return s; });
  const out = []; let at = 0; const take = k => dive.slice(at, at += k);
  const hero = p => (p.front ? 1 + Math.min(p.front.w * p.front.h, 6e5) / 6e5 : 0) + looks.get(p).vivid * 1.6 + (p.cat === 'pokemon' ? .4 : 0);
  out.push({ type: 'solo', ps: take(1) });
  sizes.forEach((s, i) => {
    const giant = i % 2 === 0;
    if (giant && i < g - 1) {                      // let the enormous one be a good one: slide the cut by one either way
      const cut = [0, -1, 1].filter(d => s + d >= 2 && s + d <= Math.ceil(most) && sizes[i + 1] - d >= 2 && sizes[i + 1] - d <= Math.ceil(most)).sort((a, b) => hero(dive[at + s + b]) - hero(dive[at + s + a]))[0] || 0;
      s += cut; sizes[i + 1] -= cut;
    }
    out.push({ type: s > 1 ? 'group' : 'solo', ps: take(s) }, { type: giant ? 'giant' : 'solo', ps: take(1) });
  });
  return out.filter(b => b.ps.length);
})();

function caption(p, side, pale, many) {
  const note = small(p);
  const a = el('a', { href: p.url, target: '_blank', rel: 'noopener' },
    el('h2', { textContent: p.title }), el('span', { className: 'price' }, p.from ? el('small', { textContent: 'From ' }) : null, money(p.price)),
    note ? el('span', { className: 'note', textContent: note }) : null, el('span', { className: 'pill', textContent: 'See it on eBay' }));
  return el('div', { className: `cap ${side}${pale ? ' pale' : ''}${many ? ' mini' : ''}` }, a, many ? el('button', { type: 'button', className: 'plain back', textContent: 'Put it back' }) : null);
}

const stops = [], bands = [];
const DEPTH = 62;                                    // units from the surface to the bottom, however much is in stock
const levels = beats.map((_, i) => beats.length > 1 ? -3.6 - i / (beats.length - 1) * (DEPTH * .915 - 3.6) : -3.6);
let flip = 0;
const addBeat = (b, i, isGlow) => {
  const sec = el('section', { className: `beat ${isGlow ? 'glow' : b.type}` }), y = isGlow ? -DEPTH : levels[i];
  const band = { type: isGlow ? 'glow' : b.type, sec, y, stops: [] };
  const side = b.type === 'group' ? 0 : flip++ % 2 ? -1 : 1;
  b.ps.forEach((p, j) => {
    const s = side || (j % 2 ? -1 : 1), cap = caption(p, s > 0 ? 'l' : 'r', isGlow || -y / DEPTH > .11, b.type === 'group');
    if (isGlow) cap.append(el('p', { className: 'aside', textContent: 'No sun gets down here. All of this light is coming off the card.' }));
    const wrap = el('article', { className: `stop ${s > 0 ? 'r' : 'l'}` }, cap), stop = { p, sec: wrap, cap, side: s, glow: !!isGlow, band, j, of: b.ps.length, o: 0, q: -9, mini: b.type === 'group' };
    sec.append(wrap); band.stops.push(stop); stops.push(stop);
  });
  $('#dive').append(sec); bands.push(band);
};

// a stand-in for a picture that will not load: a plain box in the product's own colour, with its name on it
function standIn(p, w, h) {
  const c = document.createElement('canvas'), k = 640 / Math.max(w, h); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext('2d'), base = (p.palette || [])[0] || '#1c8fa3', n = parseInt(base.slice(1), 16), dark = (n >> 16) * .3 + (n >> 8 & 255) * .6 + (n & 255) * .1 < 140;
  g.fillStyle = base; g.fillRect(0, 0, c.width, c.height); g.fillStyle = dark ? '#effffb' : '#04303d'; g.textAlign = 'center';
  let px = c.width * .13, lines; const cut = () => { g.font = `700 ${px}px "Zen Maru Gothic", system-ui, sans-serif`; lines = ['']; for (const word of p.title.split(' ')) { const t = (lines.at(-1) + ' ' + word).trim(); g.measureText(t).width > c.width * .82 && lines.at(-1) ? lines.push(word) : lines[lines.length - 1] = t; } };
  cut(); while (px > 14 && (lines.length * px * 1.25 > c.height * .8 || lines.some(l => g.measureText(l).width > c.width * .88))) { px *= .9; cut(); }
  lines.forEach((l, i) => g.fillText(l, c.width / 2, c.height / 2 + px * (.35 + 1.25 * (i - (lines.length - 1) / 2))));
  return c;
}
const picture = (p, props) => { const im = el('img', { alt: '', ...props }); im.addEventListener('error', () => { im.src = standIn(p, p.cut.w || 1, p.cut.h || 1).toDataURL(); }, { once: true }); im.src = asset(p.cut.src); return im; };

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
// asked for once, here, and handed on: starting the graphics twice would cost the visitor twice
const canvas = Object.assign(document.createElement('canvas'), { id: 'pond' }); canvas.setAttribute('aria-hidden', 'true');
const context = (() => { try { return canvas.getContext('webgl2', { alpha: false, antialias: false, depth: true, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: reduced }); } catch { return null; } })();
const gl2 = !!context && !!(context.getExtension('EXT_color_buffer_float') || context.getExtension('EXT_color_buffer_half_float'));
root.classList.add(reduced || !gl2 || !all.length ? 'still' : 'live');
if (reduced && gl2) root.classList.add('gl');

function addPictures() {                             // the page without the show carries its own pictures; their boxes are sized before they load
  for (const s of stops) if (s.p.cut) { const pic = picture(s.p, { className: 'pic', width: s.p.cut.w, height: s.p.cut.h, loading: 'lazy' }); pic.style.setProperty('--ar', s.p.cut.w / s.p.cut.h); s.sec.prepend(pic); }
  $('.floats').append(...floats.filter(p => p.cut).slice(0, 6).map(p => picture(p, { width: p.cut.w, height: p.cut.h })));
}
function build() {
  $('#pond').replaceWith(canvas);
  beats.forEach((b, i) => addBeat(b, i));
  if (glow) addBeat({ type: 'solo', ps: [glow] }, 0, true); else root.classList.add('no-glow');
  if (root.classList.contains('still')) addPictures();
}
return { all, glow, dive, floats, stops, bands, DEPTH, reduced, gl2, canvas, context, build, addPictures, picture, standIn, money, small, el };
})();
