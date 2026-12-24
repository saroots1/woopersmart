// The plain part of the shop: every product as an ordinary link, and the ticket for whatever is in your hand.
export const money = p => (p.from ? 'From ' : '') + '$' + p.price.toLocaleString('en-AU', { minimumFractionDigits: p.price % 1 ? 2 : 0, maximumFractionDigits: 2 });
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const base = '';
const names = { pokemon: 'Pokémon', tcg: 'Other trading cards', more: 'Collectables' };
const flag = p => p.last ? 'Last one' : p.presale ? 'Pre-order' : '';

export function buildList(stock) {
  const at = document.getElementById('shelves');
  const cats = [...new Set(stock.map(p => p.cat))].sort((a, b) => ['pokemon', 'tcg', 'more'].indexOf(a) - ['pokemon', 'tcg', 'more'].indexOf(b));
  for (const c of cats) {
    const items = stock.filter(p => p.cat === c); if (!items.length) continue;
    const s = el('section', 'aisle'); s.id = 'shelf-' + c; const h = el('h3', '', names[c] || 'Everything else'); s.append(h); const ul = el('ul', 'shelf');
    for (const p of items) {
      const li = el('li'), a = el('a', 'item'); a.href = p.url; a.target = '_blank'; a.rel = 'noopener';
      const im = el('img'); im.src = base + p.cut.src; im.width = p.cut.w; im.height = p.cut.h; im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; if (p.kind === 'photo') im.className = 'photo'; im.addEventListener('error', () => { const b = el('span', 'blank', p.title); if (p.palette) b.style.setProperty('--c', p.palette[0]); b.setAttribute('aria-hidden', 'true'); im.replaceWith(b); }, { once: true });
      const st = el('span', 'stand'); st.append(im); const tk = el('span', 'tk' + (p.last ? ' last' : '')); tk.append(el('span', 'nm', p.title)); const r = el('span', 'pr'); r.append(el('strong', '', money(p))); if (flag(p)) r.append(el('em', '', flag(p))); tk.append(r); a.append(st, tk); li.append(a);
      const b = el('button', 'pick', 'Pick it up'); b.type = 'button'; b.setAttribute('aria-label', 'Pick up ' + p.title + ' in the shop'); b.addEventListener('click', () => document.dispatchEvent(new CustomEvent('mart:take', { detail: { id: p.id, from: b } }))); li.append(b); ul.append(li);
    }
    const f = el('li', 'fill'); f.setAttribute('aria-hidden', 'true'); f.append(el('span', 'stand'), el('span', 'tk')); ul.append(f); s.append(ul); at.append(s);
  }
  for (const a of document.querySelectorAll('[data-go]')) a.hidden = !cats.includes(a.dataset.go);
  // carry the shelf on to the end of the row
  const even = () => { for (const ul of at.querySelectorAll('.shelf')) { const cols = getComputedStyle(ul).gridTemplateColumns.split(' ').length, f = ul.lastElementChild, k = (cols - (ul.children.length - 1) % cols) % cols; f.hidden = !k; f.style.gridColumn = `span ${k || 1}`; } };
  requestAnimationFrame(even); addEventListener('resize', even);
  document.getElementById('count').textContent = !stock.length ? 'The shelves are empty this minute. Try the eBay store below.' : stock.length === 1 ? 'One thing in stock right now.' : `${stock.length} things in stock right now.`;
}

export function takeHooks({ put, next }) {
  const t = document.getElementById('ticket'), q = s => t.querySelector(s), tip = document.getElementById('tip'); let cur = null;
  q('.back').addEventListener('click', () => put()); q('.prev').addEventListener('click', () => next(-1)); q('.next').addEventListener('click', () => next(1));
  const stops = () => [...t.querySelectorAll('a,button')], up = () => t.classList.contains('up');
  document.addEventListener('keydown', e => { // while something is in your hand, Tab goes round its ticket
    if (e.key !== 'Tab' || !up()) return; const s = stops(), i = s.indexOf(document.activeElement); if (i < 0 || (e.shiftKey ? i === 0 : i === s.length - 1)) { e.preventDefault(); s[i < 0 || !e.shiftKey ? 0 : s.length - 1].focus({ preventScroll: true }); } });
  return {
    show(p, focus) { q('h2').textContent = p.title; q('.cost').textContent = money(p); q('.buy').href = p.url; const f = q('.flag'); f.textContent = flag(p); f.hidden = !flag(p); const was = up(); t.inert = false; t.classList.remove('up'); void t.offsetWidth; t.classList.add('up'); if (focus && !was) q('.buy').focus({ preventScroll: true }); },
    hide() { t.classList.remove('up'); t.inert = true; },
    hover(p, x, y) { if (p !== cur) { cur = p; tip.classList.toggle('on', !!p); if (p) { tip.firstElementChild.textContent = p.title; tip.lastElementChild.textContent = money(p); } } if (p) tip.style.transform = `translate(${Math.min(x + 18, innerWidth - 290)}px,${Math.min(y + 20, innerHeight - 100)}px)`; },
  };
}
