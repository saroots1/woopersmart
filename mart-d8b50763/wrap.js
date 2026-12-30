// The sheet with the parcel in it, and the paper round it. Fetched only when somebody asks to play, see panel.js.
import { money, flag } from './list.js';
import { key, num } from './today.js';
import { possible } from './parcel.js';
import { pass } from './one.js';
import { CLUE, guessesLeft } from './panel.js';

const base = '', N = 12; // the picture is judged in N x N cells
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* ---------- where the paper tears: all in the unit square ---------- */
const G = 40, FIRST = .05, MOST = .6, EDGE = .015, FLAT = 2.5; // FLAT: a cell with less going on than this says nothing
const SIDE = 16, HARD = 24, NEAR = .4, CLOSE = 6, GREY = 16, PRINT = .12; // HARD: a step in light and dark as sharp as the edge of a letter
export const shapeOf = picture => Math.min(4 / 3, Math.max(3 / 4, picture.w / picture.h || 1));

// a torn patch of area pi r^2 on a parcel `ratio` wide for 1 high: a few slow waves, pulled `long` one way the seed picks, the edge
// finely frayed with a nick or two
function ragged(R, ratio, long) {
  const n = 52, step = 2 * Math.PI / n, turn = R() * 7, p2 = R() * 7, p3 = R() * 7, a2 = .06 + R() * .12, a3 = .04 + R() * .1;
  const nicks = new Map(Array.from({ length: 4 }, () => [Math.floor(R() * n), R() < .5 ? .8 + R() * .08 : 1.11 + R() * .08]));
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i + (R() - .5) * .7) * step, m = (1 + a2 * Math.cos(2 * a + p2) + a3 * Math.cos(3 * a + p3) + (R() - .5) * .11) * (nicks.get(i) ?? 1);
    const u = Math.cos(a) * m * Math.sqrt(long), v = Math.sin(a) * m / Math.sqrt(long);
    return [u * Math.cos(turn) - v * Math.sin(turn), u * Math.sin(turn) + v * Math.cos(turn)];
  });
  const area = pts.reduce((sum, [x, y], i) => sum + x * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * y, 0) / 2, k = Math.sqrt(Math.PI / area), sx = 1 / Math.sqrt(ratio);
  return (x, y, r) => pts.map(([a, b]) => [x + a * k * r * sx, y + b * k * r / sx].map(v => Math.min(1 - EDGE, Math.max(EDGE, v))));
}
// the cells of an n x n grid whose middle lies inside the outline
export function cells(poly, n) {
  const out = [];
  for (let row = 0; row < n; row++) {
    const y = (row + .5) / n, xs = [];
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [ax, ay] = poly[i], [bx, by] = poly[j]; if ((ay > y) !== (by > y)) xs.push(ax + (y - ay) / (by - ay) * (bx - ax)); }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) for (let col = Math.max(0, Math.ceil(xs[i] * n - .5)); col < n && (col + .5) / n <= xs[i + 1]; col++) out.push(row * n + col);
  }
  return out;
}

/* one tear for each guess allowed, the first of them open from the start. `detail` says for each of N x N cells how much goes on in it, 0
   for nothing to see, and `detail.ink` how much of it is edges as sharp as lettering's; without it the seed alone decides. The first hole
   goes where there is something but not much going on and few such edges: blank paper says nothing and lettering says the name */
export function tears(detail, seed, tries, ratio) {
  const R = rng(seed), r = Math.sqrt(FIRST / Math.PI), seen = new Set(), out = [];
  const alive = detail ? detail.filter(d => d > FLAT).sort((a, b) => a - b) : [], busy = alive[Math.floor(alive.length * .75)] ?? Infinity;
  const ink = c => detail.ink?.[c] ?? 0;
  const add = poly => { out.push(poly); for (const c of cells(poly, G)) seen.add(c); };
  const first = ragged(R, ratio, 1.1 + R() * .2), reach = first(.5, .5, r), far = i => Math.max(...reach.map(p => Math.abs(p[i] - .5))) + EDGE, mx = far(0), my = far(1);
  if (!alive.length) add(first(mx + R() * (1 - 2 * mx), my + R() * (1 - 2 * my), r));
  else {
    const spots = [];
    for (let i = 0; i <= 16; i++) for (let j = 0; j <= 16; j++) {
      const poly = first(mx + i / 16 * (1 - 2 * mx), my + j / 16 * (1 - 2 * my), r), under = cells(poly, N), count = test => under.filter(c => test(detail[c])).length;
      spots.push({ poly, blank: count(d => d <= FLAT), busy: count(d => d >= busy), ink: Math.max(0, ...under.map(ink)), mean: under.reduce((a, c) => a + detail[c], 0) / (under.length || 1) });
    }
    const means = spots.map(s => s.mean).sort((a, b) => a - b), lo = means[Math.floor(means.length * .2)], hi = means[Math.floor(means.length * .4)];
    for (const s of spots) s.cost = s.blank * 30 + s.busy * 7 + s.ink * 600 + Math.max(0, lo - s.mean, s.mean - hi) / (hi - lo || 1);
    const low = Math.min(...spots.map(s => s.cost)), fit = spots.filter(s => s.cost <= low + CLOSE);
    add(fit[Math.floor(R() * fit.length)].poly);
  }
  // the others run along the paper in strips: each the smallest that brings what is seen up to its share, keeping off the lettering while there are guesses left
  for (let k = 1; k < tries; k++) {
    const want = Math.ceil((FIRST + (MOST - FIRST) * k / (tries - 1)) * G * G); let best = null;
    for (let t = 0; t < 15; t++) {
      const make = ragged(R, ratio, 1.8 + R() * 1.2), x = .1 + R() * .8, y = .1 + R() * .8; let small = 0, big = 1.6;
      for (let i = 0; i < 11; i++) { const mid = (small + big) / 2; if (seen.size + cells(make(x, y, mid), G).filter(c => !seen.has(c)).length >= want) big = mid; else small = mid; }
      const poly = make(x, y, big), under = cells(poly, N), share = test => under.filter(test).length / (under.length || 1);
      const cost = big + (detail ? .12 * share(c => ink(c) > .1 || detail[c] >= busy) * (1 - k / tries) + .06 * share(c => detail[c] <= FLAT) : 0);
      if (!best || cost < best.cost) best = { poly, cost };
    }
    add(best.poly);
  }
  return out;
}

/* ---------- the picture and the paper ---------- */
// a box's front fills the parcel; anything else lies whole on white tissue
function behind(g, W, H, it, tissue = true) {
  const { img, fills, colour } = it;
  if (!img) { g.fillStyle = colour; g.fillRect(0, 0, W, H); return; }
  if (tissue && !fills) { g.fillStyle = '#fdfaf4'; g.fillRect(0, 0, W, H); }
  const iw = img.naturalWidth, ih = img.naturalHeight, k = fills ? Math.max(W / it.w, H / it.h) : Math.min(W * .94 / it.w, H * .94 / it.h), w = it.w * k, h = it.h * k;
  if (iw && ih) g.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
}
/* `d` is the RGBA of the picture drawn small and square. Colour counts as well as light and dark in how much goes on: art is colourful,
   print mostly two dull tones. Lettering is told by its sharp steps of light and dark, and a cell beside it counts for part of them */
export function measure(d) {
  const S = Math.sqrt(d.length / 4), side = S / N, light = p => d[p] * .3 + d[p + 1] * .59 + d[p + 2] * .11, sharp = [];
  const detail = Array.from({ length: N * N }, (_, n) => {
    let sum = 0, count = 0, clear = 0, hard = 0, flat = 0, colour = 0;
    for (let y = Math.floor(n / N) * side, j = 0; j < side; j++, y++) for (let x = n % N * side, i = 0; i < side; i++, x++) {
      const p = (y * S + x) * 4; if (d[p + 3] < 128) { clear++; continue; }
      colour += Math.max(d[p], d[p + 1], d[p + 2]) - Math.min(d[p], d[p + 1], d[p + 2]);
      for (const q of [x + 1 < S ? p + 4 : p, y + 1 < S ? p + S * 4 : p]) if (d[q + 3] >= 128) {
        const step = Math.max(Math.abs(d[p] - d[q]), Math.abs(d[p + 1] - d[q + 1]), Math.abs(d[p + 2] - d[q + 2]));
        sum += step; count++; if (step < 8) flat++; if (Math.abs(light(p) - light(q)) > HARD) hard++;
      }
    }
    const dull = colour < (side * side - clear) * GREY;
    // thin grey print on a plain ground is hardly any detail, and names the thing all the same
    sharp.push(!count ? 0 : dull && flat > count * .6 && hard > count * PRINT ? Math.max(.5, hard / count) : hard / count);
    return clear > side * side / 2 || !count ? 0 : sum / count * (.5 + colour / (side * side - clear) / 255);
  });
  detail.ink = sharp.map((own, n) => {
    let most = own;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = n % N + dx, y = Math.floor(n / N) + dy; if (x >= 0 && x < N && y >= 0 && y < N) most = Math.max(most, sharp[y * N + x] * (dx && dy ? NEAR * NEAR : dx || dy ? NEAR : 1)); }
    return most;
  });
  return detail;
}
// drawn small, as it lies in the parcel. null where the pixels cannot be had
function judge(it, ratio) {
  try {
    const S = N * SIDE, c = el('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true });
    g.scale(1 / ratio, 1); behind(g, S * ratio, S, it, false);
    return measure(g.getImageData(0, 0, S, S).data);
  } catch { return null; }
}
const path = (g, poly, W, H) => { g.beginPath(); for (const [x, y] of poly) g.lineTo(x * W, y * H); g.closePath(); };
const layer = (W, H) => { const c = el('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')]; };

function kraft(W, H, seed) {
  const [c, g] = layer(W, H), R = rng(seed ^ 0x5eed), u = Math.max(W, H) / 400;
  g.fillStyle = '#c79a68'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) { const x = R() * W, y = R() * H, a = R() * 6.3, l = (2 + R() * 7) * u; g.strokeStyle = R() < .5 ? 'rgba(255,235,200,.22)' : 'rgba(95,55,20,.16)'; g.lineWidth = u * .8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  // two folds, each a light edge beside a dark one
  for (const [ax, ay, bx, by] of [[0, .1 + R() * .1, .24 + R() * .1, 0], [1, .8 + R() * .1, .66 + R() * .1, 1]])
    for (const [shade, off] of [['rgba(255,240,215,.55)', 0], ['rgba(90,50,15,.28)', 2 * u]]) { g.strokeStyle = shade; g.lineWidth = 2 * u; g.beginPath(); g.moveTo(ax * W, ay * H + off); g.lineTo(bx * W, by * H + off); g.stroke(); }
  const light = g.createLinearGradient(0, 0, W, H); light.addColorStop(0, 'rgba(255,238,210,.22)'); light.addColorStop(1, 'rgba(80,40,10,.2)'); g.fillStyle = light; g.fillRect(0, 0, W, H);
  return c;
}
// string crossing once, with a bow
function twine(W, H) {
  const [c, g] = layer(W, H), u = Math.min(W, H) / 100, x = W * .5, y = H * .5;
  const draw = () => {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.moveTo(0, y); g.lineTo(W, y);
    for (const s of [-1, 1]) { g.moveTo(x, y); g.bezierCurveTo(x + s * 7 * u, y - 13 * u, x + s * 20 * u, y - 8 * u, x, y); g.moveTo(x, y); g.quadraticCurveTo(x + s * 4 * u, y + 6 * u, x + s * 9 * u, y + 12 * u); }
    g.stroke();
  };
  g.lineCap = 'round'; g.strokeStyle = 'rgba(70,35,8,.45)'; g.lineWidth = 2 * u; g.translate(0, .5 * u); draw(); g.translate(0, -.5 * u); g.strokeStyle = '#f6e7c6'; g.lineWidth = 1.3 * u; draw();
  g.fillStyle = '#f6e7c6'; g.beginPath(); g.arc(x, y, 2 * u, 0, 7); g.fill();
  return c;
}
// where torn paper shows its pale inside: round the hole, here wide and there hardly at all
function core(hole, W, H) {
  const u = Math.max(W, H) / 200, mid = [0, 1].map(k => hole.reduce((a, p) => a + p[k], 0) / hole.length);
  return hole.map(([x, y], i) => { const dx = (x - mid[0]) * W, dy = (y - mid[1]) * H, wide = .3 + 2.4 * (Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1) ** 2, k = u * wide / (Math.hypot(dx, dy) || 1); return [x + dx * k / W, y + dy * k / H]; });
}
// the paper with these holes in it: the string goes with what is torn away, and each edge gets its pale rim
function wrapped(W, H, paper, string, holes) {
  const [c, g] = layer(W, H); g.drawImage(paper, 0, 0); if (string) g.drawImage(string, 0, 0);
  g.globalCompositeOperation = 'destination-out'; for (const h of holes) { path(g, h, W, H); g.fill(); }
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#f0dcb8'; for (const h of holes) { path(g, core(h, W, H), W, H); g.fill(); }
  return c;
}
// lying on top: its shadow falls into the holes
function lay(g, W, H, c) { g.save(); g.shadowColor = 'rgba(45,20,0,.55)'; g.shadowBlur = Math.max(W, H) / 40; g.shadowOffsetY = Math.max(W, H) / 120; g.drawImage(c, 0, 0); g.restore(); }

/* draws the parcel on `canvas` and keeps it so. Nothing runs while nothing moves */
export function parcelOn(canvas, p, seed, tries, reduced) {
  const front = p.kind === 'box' && p.front, src = front || p.cut, ratio = shapeOf(src), g = canvas.getContext?.('2d');
  const it = { w: src.w, h: src.h, img: null, fills: !!front, colour: p.palette?.[0] || '#6d6780' };
  let holes = [], open = 1, off = false, shown = { open: 1, off: false }, frame = 0, kit = null, ready = false, due = null;
  const stop = () => { cancelAnimationFrame(frame); frame = 0; };
  // the layers are made once, for a still picture or for a whole movement; what comes back draws one moment of it
  function prepare() {
    if (!g) return () => { };
    const W = canvas.width, H = canvas.height;
    if (!kit || kit.W !== W || kit.H !== H) kit = { W, H, paper: kraft(W, H, seed), string: twine(W, H) };
    const clear = () => g.clearRect(0, 0, W, H);
    if (!ready) { const whole = wrapped(W, H, kit.paper, kit.string, []); return () => { clear(); lay(g, W, H, whole); }; }
    const some = holes.slice(0, shown.open);
    if (shown.off) { // at the end the string goes first, then all the paper
      let bare = null, string = null;
      return t => {
        clear(); behind(g, W, H, it); if (t >= 1) return;
        bare ||= wrapped(W, H, kit.paper, null, some); string ||= wrapped(W, H, kit.string, null, some);
        const fall = Math.max(0, (t - .3) / .7);
        g.save(); g.globalAlpha = 1 - fall; g.translate(0, fall * fall * H * .5); lay(g, W, H, bare);
        g.globalAlpha = Math.max(0, 1 - t / .35) * (1 - fall); g.drawImage(string, 0, 0); g.restore();
      };
    }
    const rest = wrapped(W, H, kit.paper, kit.string, some); let piece = null;
    return t => {
      clear(); behind(g, W, H, it); lay(g, W, H, rest);
      if (t >= 1 || shown.open < 2 || !holes[shown.open - 1]) return;
      // the piece that has just come away, dropping
      if (!piece) {
        const [c, q] = layer(W, H); q.drawImage(wrapped(W, H, kit.paper, kit.string, holes.slice(0, shown.open - 1)), 0, 0);
        q.globalCompositeOperation = 'destination-in'; path(q, holes[shown.open - 1], W, H); q.fill(); piece = c;
      }
      g.save(); g.globalAlpha = 1 - t; g.translate(W / 2, H / 2 + t * t * H * .3); g.rotate(t * .12); g.drawImage(piece, -W / 2, -H / 2); g.restore();
    };
  }
  const draw = () => prepare()(1);
  function move(ms) {
    stop(); if (reduced || !ready) return draw();
    const moment = prepare(); let from = null;
    const tick = now => { from ??= now; const t = Math.min(1, (now - from) / ms); moment(t); frame = t < 1 ? requestAnimationFrame(tick) : 0; };
    frame = requestAnimationFrame(tick);
  }
  function size() {
    const box = canvas.parentNode, r = box.getBoundingClientRect?.(); if (!r?.width || !r.height) return;
    const w = Math.min(r.width, r.height * ratio), h = w / ratio, k = Math.min(Math.min(2, window.devicePixelRatio || 1), 900 / Math.max(w, h));
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px'; canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); stop(); draw();
  }
  function arrived(img) { it.img = img; holes = tears(img ? judge(it, ratio) : null, seed, tries, ratio); ready = true; const then = due; due = null; if (then) then(); else draw(); }
  if (typeof Image === 'undefined' || !src.src) arrived(null);
  else { const img = new Image(); img.onload = () => arrived(img); img.onerror = () => arrived(null); img.src = base + src.src; }
  return {
    size, stop,
    to(n, done, moving) {
      if (done && moving && !ready) { due = () => this.to(n, done, moving); return; } // the fall waits for the picture
      const tore = n > open && !off, fell = done && !off; open = n; off = done; shown = { open: n, off: done };
      if (moving && fell) move(750); else if (moving && tore) move(450); else { stop(); draw(); }
    },
  };
}

/* ---------- the sheet ---------- */
const LINE = { dearer: 'dearer than that', cheaper: 'cheaper than that', same: 'same price, but not that one' };
export const GONE = 'What was in the parcel has just left the shelves, so here is another one.';

/* ---------- sent to a friend, and the stamps: nothing here says what was inside ---------- */
export const boast = g => g.done === 1 ? `I got today's parcel at Wooper's Mart in ${g.guesses.length === 1 ? 'one' : g.guesses.length}. Can you?` : "Today's parcel at Wooper's Mart fooled me. Can you guess it?";

function sender(g) {
  const box = el('div', 'psend'), go = el('button', 'psendgo', 'Send my result'), live = el('p', 'unseen');
  go.type = 'button'; live.setAttribute('aria-live', 'polite'); box.append(go, live);
  const note = e => { box.querySelector('.note')?.remove(); box.append(e); return e; };
  let sending = false, hush = 0;
  go.addEventListener('click', async () => {
    if (sending) return; sending = true; // the share sheet is still up
    const url = location.origin + location.pathname + '?parcel', words = boast(g), all = words + ' ' + url; let left;
    try { left = await pass(navigator, words, url, all); } finally { sending = false; }
    if (left === 'copied') {
      const n = note(el('p', 'note', 'Copied')); n.setAttribute('aria-hidden', 'true');
      clearTimeout(hush); live.textContent = ''; hush = setTimeout(() => { live.textContent = 'Copied'; }, 100); setTimeout(() => n.remove(), 2000);
    }
    if (left === 'show') { const f = note(el('input', 'note')); f.readOnly = true; f.value = all; f.setAttribute('aria-label', 'Message to copy'); f.addEventListener('blur', () => setTimeout(() => f.remove())); f.focus({ preventScroll: true }); f.select(); }
  });
  return box;
}

const WEEK = ['Thursday', 'Friday', 'Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday']; // day 0, the first of 1970, was a Thursday
export const weekday = day => WEEK[(day % 7 + 7) % 7];
/* the last six days, today and tomorrow. Nothing is counted in a row, and a day without a game is only a thin ring */
function stamps(days, today) {
  const used = new Map(days), card = el('div', 'pstamps'), row = el('ol'), told = [];
  row.setAttribute('aria-hidden', 'true'); // read out as one sentence instead
  for (let day = today - 6; day <= today + 1; day++) {
    const n = day > today ? undefined : used.get(day), kind = day > today ? 'soon' : n > 0 && n < 9 ? 'got' : n === 0 ? 'lost' : 'free', li = el('li');
    li.append(el('span', 'pstamp ' + kind, kind === 'got' ? String(n) : kind === 'lost' ? '\u00d7' : ''), el('span', 'pday', kind === 'soon' ? 'Tomorrow' : weekday(day).slice(0, 3)));
    row.append(li);
    if (kind === 'got' || kind === 'lost') told.push(`${day === today ? 'Today' : weekday(day)}: ${kind === 'got' ? `got it in ${n === 1 ? 'one' : n}` : 'it fooled you'}.`);
  }
  card.append(row, el('p', 'unseen', `Your stamps. ${told.join(' ')}`));
  return card;
}

// `reveal`: the game was finished on a ticket, so here the paper is still on and falls
// `onDone`: asked at the last guess; true when the shop will show the end itself, and then the sheet just shuts
export function openSheet({ game, onClose, reveal, onDone, reduced = matchMedia('(prefers-reduced-motion: reduce)').matches }) {
  // before anything is opened or appended: without it the sheet would be a heap at the foot of the page (Safari before 15.4)
  if (typeof document.createElement('dialog').showModal !== 'function') throw new Error('no showModal');
  document.dispatchEvent(new CustomEvent('mart:down')); // whatever is in the hand goes back first
  let g = game.open(); if (!g) return null;
  const inside = game.card(g);
  const sheet = el('dialog', 'psheet'), form = el('form'), head = el('div', 'phead'), h2 = el('h2', '', "What's in the brown paper?"), shut = el('button', 'shut', 'Close');
  h2.id = 'psheet-title'; sheet.setAttribute('aria-labelledby', 'psheet-title'); shut.type = 'button';
  const look = el('div', 'plook'), room = el('div', 'proom'), canvas = el('canvas'), about = el('p', 'unseen'), said = el('p', 'said');
  canvas.setAttribute('aria-hidden', 'true'); said.setAttribute('aria-live', 'polite'); said.setAttribute('tabindex', '-1');
  const pile = el('div', 'pile'), past = el('ul', 'ppast'), choices = el('fieldset'), grid = el('div', 'pcards'), not = el('p', 'pnot', 'Not these'), outs = el('div', 'pcards'), end = el('div', 'pend');
  const bar = el('div', 'pbar'), chosen = el('p', 'chosen'), go = el('button', 'go', "That's my guess");
  go.type = 'submit'; end.hidden = true;
  choices.append(el('legend', '', 'Which one is it?'), grid, not, outs); not.hidden = true;
  const cards = game.cards.map((c, i) => {
    const label = el('label', 'pcard'), radio = el('input'), thumb = el('span', 'pthumb'), im = el('img');
    radio.type = 'radio'; radio.name = 'parcelpick'; radio.value = String(i);
    im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.addEventListener('error', () => im.remove(), { once: true }); im.src = base + c.p.cut.src; thumb.append(im);
    label.append(radio, thumb, el('span', 'nm', c.p.title), el('strong', '', money(c.p))); grid.append(label);
    radio.addEventListener('change', () => { pick = c; mark(); });
    return { c, label, radio };
  });
  head.append(h2, shut); room.append(canvas); look.append(room, about, said);
  // said once, and only over a game still to be played
  if (game.gone) { if (!g.done) pile.append(el('p', 'pgone', GONE)); game.heard(); }
  // the guesses stand under the cards while the game is on; at the end above them, under the thing and its link, which are in view without scrolling
  pile.append(end, choices, past, el('p', 'pfine', 'Just a game. Nothing to buy, nothing to win.')); bar.append(chosen, go);
  form.append(head, look, pile, bar); sheet.append(form); document.body.append(sheet);

  let pick = null;
  function mark() {
    for (const x of cards) x.label.classList.toggle('on', x.c === pick);
    chosen.textContent = pick ? `${pick.p.title}, ${money(pick.p)}` : 'Pick one from the shelves.'; go.disabled = !pick;
  }
  // what it can still be first, the rest under the line, both in the shop's order. Only a card that changes sides is moved
  function sort(can) {
    cards.forEach((x, i) => {
      const to = can.has(x.c.key) ? grid : outs; if (x.label.parentNode === to) return;
      const next = cards.slice(i + 1).find(y => y.label.parentNode === to); if (next) next.label.before(x.label); else to.append(x.label);
    });
    not.hidden = !outs.children.length;
  }

  const paper = parcelOn(canvas, inside || { cut: { src: '', w: 1, h: 1 } } /* gone: only the paper and a colour */, num(key(g.title) + '|' + g.day), g.tries, reduced);

  // only once the words are in place is it known how much room is left for the parcel
  function unwrap(open, moving) { paper.size(); paper.to(open, !!g.done, moving); }
  function show(moving, before) {
    const left = g.tries - g.guesses.length, last = g.guesses.at(-1), open = Math.min(g.tries, g.guesses.length + 1);
    past.textContent = '';
    for (const x of g.guesses) if (x.said !== 'right') past.append(el('li', '', `${x.title}, ${money({ price: x.price, from: game.card(x)?.from })}: ${LINE[x.said]}`));
    about.textContent = g.done ? 'The paper is off the parcel.' : `A parcel in brown paper. ${open === 1 ? 'One piece is' : open + ' pieces are'} torn off.`;
    if (!g.done) {
      const can = new Set(possible(game.cards, g.guesses));
      for (const x of cards) { const no = !can.has(x.c.key); x.radio.disabled = no; x.label.classList.toggle('off', no); if (no) x.radio.checked = false; if (no && pick === x.c) pick = null; }
      said.textContent = `${last ? CLUE[last.said] + ' ' : ''}${guessesLeft(left)}.`;
      sort(can); pile.scrollTop = 0; mark(); return unwrap(open, moving);
    }
    form.className = 'pdone';
    said.className = 'said over';
    said.textContent = g.done === 1 ? (g.guesses.length === 1 ? 'Got it in one.' : `Got it in ${g.guesses.length}.`) : 'It was this one all along.';
    choices.before(past); choices.hidden = true; bar.hidden = true; end.hidden = false; end.textContent = '';
    const p = game.card(g), title = el('h3', '', p?.title ?? g.title), back = el('button', 'pback', 'Back to the shop'); title.setAttribute('tabindex', '-1'); back.type = 'button'; back.addEventListener('click', () => sheet.close());
    end.append(title);
    if (p) {
      const line = el('p', 'line'), a = el('a', 'buy', 'See it on eBay'); line.append(el('strong', 'cost', money(p))); if (flag(p)) line.append(el('span', 'flag', flag(p)));
      a.href = p.url; a.target = '_blank'; a.rel = 'noopener'; end.append(line, a);
    } else end.append(el('p', 'line', 'Not on the shelves right now.'));
    end.append(sender(g));
    const days = game.days; if (days.some(d => d[0] === g.day)) end.append(stamps(days, g.day)); // a browser that keeps nothing gets no card
    end.append(el('p', 'next', "There's another one tomorrow."), back); pile.scrollTop = 0; unwrap(before ?? open, moving);
    if (moving) title.focus({ preventScroll: true });
  }
  form.addEventListener('submit', e => {
    e.preventDefault(); if (!pick || g.done) return;
    const k = pick.key; g = game.guess(k) || g; pick = null; for (const x of cards) x.radio.checked = false;
    if (g.done && onDone?.(g)) return void sheet.close();
    show(true); if (!g.done) said.focus({ preventScroll: true }); // also when it did not count: cards may have moved
  });
  shut.addEventListener('click', () => sheet.close());
  sheet.addEventListener('keydown', e => e.stopPropagation()); // nothing in the shop answers a key pressed in here
  const resize = () => paper.size();
  sheet.addEventListener('close', () => { paper.stop(); removeEventListener('resize', resize); sheet.remove(); onClose?.(); });
  addEventListener('resize', resize);
  sheet.showModal(); if (reveal && g.done) show(true, g.guesses.length); else show(false);
  return sheet;
}
