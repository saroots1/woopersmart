// Everything printed or hand-lettered in the shop, drawn onto one sheet.
import { breathe } from './breathe.js';
export const SIGN = '"Bagel Fat One", "Arial Rounded MT Bold", system-ui, sans-serif';
export const TEXT = '"Zen Maru Gothic", "Segoe UI", system-ui, sans-serif';
export const HAND = '"Yusei Magic", "Comic Sans MS", cursive';
export const INK = '#0b3d47', RASP = '#c92a52', BUTTER = '#ffd984', PAPER = '#fff8ef';

export const money = p => (p.from ? 'From ' : '') + '$' + p.price.toLocaleString('en-AU', { minimumFractionDigits: p.price % 1 ? 2 : 0, maximumFractionDigits: 2 });

export function makeSheet(products, wished) {
  const c = document.createElement('canvas'); c.width = 2048;
  const g = c.getContext('2d', { willReadFrequently: true }) /* in memory: a GPU canvas would queue behind the shader compiler */, jobs = []; let x = 4, y = 4, row = 0;
  const slot = (w, h, draw) => {
    if (x + w + 8 > 2048) { x = 4; y += row + 8; row = 0; }
    const r = { x, y, w, h, uv: [] }; x += w + 8; row = Math.max(row, h); jobs.push([r, draw]); return r.uv;
  };
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  const fit = (t, font, max, size) => { g.font = font.replace('$', size); const wd = g.measureText(t).width; if (wd > max) g.font = font.replace('$', size = Math.max(8, Math.floor(size * max / wd))); return size; };
  const mark = (cx, cy, r) => { if (art.mark) g.drawImage(art.mark, cx - r, cy - r, r * 2, r * 2); };
  const art = {};
  const wrap = (t, w, max) => { const out = ['']; for (const s of t.split(/\s+/)) { const k = out.length - 1, n = (out[k] + ' ' + s).trim(); if (g.measureText(n).width <= w || !out[k]) out[k] = n; else out.push(s); } if (out.length > max) { out.length = max; out[max - 1] = out[max - 1].replace(/.{2}$/, '') + '…'; } return out; };

  const ts = products.length > 110 ? .5 : 1, uv = {
    sign: slot(1680, 250, (w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#ffe2a0'); l.addColorStop(.5, '#ffd27a'); l.addColorStop(1, '#ffc766'); g.fillStyle = l; g.fillRect(0, 0, w, h);
      g.fillStyle = '#a90f38'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit('Wooper\u2019s Mart', '$px ' + SIGN, w * .7, 212); g.fillText('Wooper\u2019s Mart', w / 2, h * .53); mark(150, h / 2, 112); mark(w - 150, h / 2, 112); }),
    mark: slot(256, 256, (w, h) => mark(w / 2, h / 2, 126)),
    pokemon: slot(760, 118, board('Pokémon')), poke2: slot(760, 118, board('More Pokémon')), tcg: slot(760, 118, board('Other trading cards')), more: slot(760, 118, board('Collectables')),
    blade: slot(256, 256, (w, h) => { g.fillStyle = '#ffe6b0'; g.beginPath(); g.arc(w / 2, h / 2, 127, 0, 7); g.fill(); mark(w / 2, h / 2, 104); }),
    open: slot(300, 170, (w, h) => { g.fillStyle = PAPER; rr(2, 2, w - 4, h - 4, 22); g.fill(); g.strokeStyle = RASP; g.lineWidth = 7; rr(12, 12, w - 24, h - 24, 15); g.stroke(); g.fillStyle = RASP; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '92px ' + SIGN; g.fillText('Open', w / 2, h * .54); }),
    chalk: slot(400, 520, (w, h) => { g.fillStyle = '#1b3a3f'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 40; i++) g.fillRect((i * 97) % w, (i * 57) % h, 90, 5);
      g.textAlign = 'center'; g.fillStyle = '#fff3e0'; g.font = '62px ' + HAND; ['Come in', 'out of', 'the wet'].forEach((t, i) => g.fillText(t, w / 2, 100 + i * 72)); g.strokeStyle = '#ffb3bf'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i <= 40; i++) g.lineTo(90 + i * 5.5, 288 + Math.sin(i * .9) * 7); g.stroke();
      g.fillStyle = '#ffcf87'; g.font = '43px ' + HAND; ['Have a look.', 'Pick things up.', 'That\u2019s allowed.'].forEach((t, i) => g.fillText(t, w / 2, 356 + i * 56)); }),
    facts: slot(420, 300, (w, h) => { g.fillStyle = PAPER; g.fillRect(0, 0, w, h); g.strokeStyle = INK; g.lineWidth = 4; g.strokeRect(12, 12, w - 24, h - 24); g.textAlign = 'center'; g.fillStyle = RASP; g.font = '78px ' + SIGN; g.fillText('2.6K+ sold', w / 2, 106); g.fillStyle = INK; g.font = '700 36px ' + TEXT; g.fillText('100% positive feedback', w / 2, 170); g.font = '500 28px ' + TEXT; g.fillText('on eBay, December 2026', w / 2, 214); g.fillText('Thank you!', w / 2, 258); }),
    notice: slot(300, 415, (w, h) => { g.fillStyle = PAPER; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.fillStyle = RASP; g.font = '50px ' + SIGN; ['If it has', 'a ticket, it', 'can be yours.'].forEach((t, i) => { fit(t, '$px ' + SIGN, w - 34, 52); g.fillText(t, w / 2, 88 + i * 56); }); g.fillStyle = INK; g.font = '35px ' + HAND; ['The bell stays.', 'We like the bell.'].forEach((t, i) => { fit(t, '$px ' + HAND, w - 34, 36); g.fillText(t, w / 2, 290 + i * 48); }); }),
    note: slot(230, 230, (w, h) => { g.fillStyle = '#ffd45e'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(160,90,0,.12)'; g.fillRect(0, 0, w, 34); g.fillStyle = '#51310c'; g.textAlign = 'center'; g.font = '39px ' + HAND; ['Out the back', 'packing.', 'Ding the bell'].forEach((t, i) => { fit(t, '$px ' + HAND, w - 26, 40); g.fillText(t, w / 2, 86 + i * 50); }); }),
    parcel: slot(240, 160, (w, h) => { g.fillStyle = '#fffdf8'; g.fillRect(0, 0, w, h); g.fillStyle = '#39424a'; for (let i = 0; i < 34; i++) g.fillRect(18 + i * 6, 104, 1 + (i * 7) % 4, 40); g.fillRect(18, 20, 120, 8); g.fillRect(18, 38, 160, 8); g.fillRect(18, 56, 92, 8); mark(204, 34, 27); }),
    slide: slot(260, 90, (w, h) => { g.fillStyle = PAPER; rr(1, 1, w - 2, h - 2, 44); g.fill(); g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '46px ' + HAND; g.fillText('slides', w / 2, h * .52); }),
    clock: slot(256, 256, (w, h) => { g.fillStyle = PAPER; g.beginPath(); g.arc(128, 128, 127, 0, 7); g.fill(); g.fillStyle = INK; for (let i = 0; i < 12; i++) { g.save(); g.translate(128, 128); g.rotate(i * Math.PI / 6); g.fillRect(i % 3 ? -3 : -6, -112, i % 3 ? 6 : 12, i % 3 ? 16 : 26); g.restore(); } mark(128, 176, 24); }),
    rug: slot(400, 260, (w, h) => { g.fillStyle = '#0f5d66'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffd984'; g.lineWidth = 9; g.strokeRect(22, 22, w - 44, h - 44); g.fillStyle = '#ffe9c4'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '74px ' + SIGN; g.fillText('Hello', w / 2, h * .52); }),
    till: slot(200, 90, (w, h) => { g.fillStyle = '#0c2a24'; g.fillRect(0, 0, w, h); g.fillStyle = '#8df0c0'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.font = '58px ' + SIGN; g.fillText('$0.00', w - 14, h * .54); }),
    tag: slot(150, 192, (w, h) => { g.fillStyle = PAPER; g.beginPath(); g.moveTo(34, 2); g.lineTo(w - 34, 2); g.lineTo(w - 2, 40); g.lineTo(w - 2, h - 2); g.lineTo(2, h - 2); g.lineTo(2, 40); g.closePath(); g.fill(); g.strokeStyle = RASP; g.lineWidth = 6; g.stroke();
      g.fillStyle = INK; g.beginPath(); g.arc(w / 2, 26, 10, 0, 7); g.fill(); g.fillStyle = RASP; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '132px ' + SIGN; g.fillText('?', w / 2, h * .6); }),
    ...(wished && { wish: slot(480, 120, (w, h) => { g.fillStyle = PAPER; g.fillRect(0, 0, w, h); g.strokeStyle = RASP; g.lineWidth = 6; g.strokeRect(9, 9, w - 18, h - 18); g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; const t = 'Somebody\u2019s wish list'; fit(t, '$px ' + HAND, w - 46, 54); g.fillText(t, w / 2, h * .53); }) }),
    tags: products.map(p => slot(330 * ts, 186 * ts, (w, h) => { g.scale(ts, ts); ticket(p, w / ts, h / ts); })),
  };
  function board(t) { return (w, h) => { g.fillStyle = PAPER; g.fillRect(0, 0, w, h); g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(t, '$px ' + SIGN, w - 60, 86); g.fillText(t, w / 2, h * .54); }; }
  function ticket(p, w, h) { // name on up to three lines, price as big as it will go
    g.fillStyle = p.last ? '#ffdc6e' : '#fffdf6'; rr(1, 1, w - 2, h - 2, 10); g.fill(); g.strokeStyle = p.last ? '#e9b93c' : '#eadfce'; g.lineWidth = 2; rr(5, 5, w - 10, h - 10, 7); g.stroke();
    g.textBaseline = 'alphabetic'; g.fillStyle = '#082f38'; g.textAlign = 'left'; let fs, ls; for (fs of [25, 22, 19, 17]) { g.font = `700 ${fs}px ` + TEXT; ls = wrap(p.title.replace(/\s+/g, ' '), w - 32, 9); if (ls.length <= (fs > 22 ? 2 : 3)) break; }
    ls = wrap(p.title.replace(/\s+/g, ' '), w - 32, 3); ls.forEach((t, i) => g.fillText(t, 16, 12 + fs + i * fs * 1.12));
    const s = p.presale ? 'Pre-order' : p.last ? 'Last one' : p.from ? 'From' : ''; g.font = '27px ' + HAND; const sw = s ? g.measureText(s).width + 14 : 0; if (s) g.fillText(s, 16, h - 24);
    const m = money(p).replace('From ', ''); g.fillStyle = '#c11745'; g.textAlign = 'right'; fit(m, '$px ' + SIGN, w - 34 - sw, 88); g.fillText(m, w - 16, h - 20);
  }
  const H = c.height = Math.min(4096, Math.ceil((y + row + 8) / 256) * 256); for (const [r] of jobs) r.uv.push(r.x / 2048, 1 - (r.y + r.h) / H, (r.x + r.w) / 2048, 1 - r.y / H);
  const paint = async () => { g.clearRect(0, 0, 2048, H); for (const [r, d] of jobs) { await breathe(); g.save(); g.translate(r.x, r.y); g.beginPath(); g.rect(0, 0, r.w, r.h); g.clip(); d(r.w, r.h); g.restore(); } };
  const plain = p => { const c = document.createElement('canvas'), a = p.front || p.cut, k = 512 / Math.max(a.w, a.h); c.width = Math.max(160, a.w * k); c.height = Math.max(160, a.h * k); const q = c.getContext('2d'), W = c.width, h = c.height, col = (p.palette || ['#ef8b9d'])[0];
    q.fillStyle = col; q.fillRect(0, 0, W, h); q.fillStyle = PAPER; q.beginPath(); q.roundRect(W * .07, h * .07, W * .86, h * .86, 14); q.fill(); q.fillStyle = INK; q.textAlign = 'center'; q.textBaseline = 'middle'; let fs = Math.min(W, h) * .13, ls = []; for (; fs > 12; fs *= .88) { q.font = `700 ${fs}px ` + TEXT; ls = ['']; for (const s of p.title.trim().split(/\s+/)) { const n = (ls[ls.length - 1] + ' ' + s).trim(); if (q.measureText(n).width <= W * .74 || !ls[ls.length - 1]) ls[ls.length - 1] = n; else ls.push(s); } if (ls.length * fs * 1.25 < h * .56 && ls.every(l => q.measureText(l).width <= W * .78)) break; }
    ls.forEach((l, i) => q.fillText(l, W / 2, h * .42 + (i - (ls.length - 1) / 2) * fs * 1.25)); if (art.mark) { const s = Math.min(W, h) * .17; q.drawImage(art.mark, W / 2 - s / 2, h * .78 - s / 2, s, s); } return c; };
  return { canvas: c, uv, paint, art, plain };
}
