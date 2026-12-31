// The plain part of the shop: every product as an ordinary link, and the ticket for whatever is in your hand.
export const money = p => (p.from ? 'From ' : '') + '$' + p.price.toLocaleString('en-AU', { minimumFractionDigits: p.price % 1 ? 2 : 0, maximumFractionDigits: 2 });
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const base = '';
const names = { pokemon: 'Pokémon', tcg: 'Other trading cards', more: 'Collectables' };
const flag = p => p.last ? (p.presale ? 'Pre-order, last one' : 'Last one') : p.presale ? 'Pre-order' : '';
export { flag };
/* the thing's picture as it stands on its card, and a paper one with its title if that will not load */
export function picture(p, lazy) {
  const im = el('img'); im.src = base + p.cut.src; im.width = p.cut.w; im.height = p.cut.h; im.alt = ''; if (lazy) im.loading = 'lazy'; im.decoding = 'async'; if (p.kind === 'photo') im.className = 'photo';
  im.addEventListener('error', () => { const b = el('span', 'blank', p.title); if (p.palette) b.style.setProperty('--c', p.palette[0]); b.setAttribute('aria-hidden', 'true'); im.replaceWith(b); }, { once: true });
  return im;
}
const filler = () => { const f = el('li', 'fill'); f.setAttribute('aria-hidden', 'true'); f.append(el('span', 'stand'), el('span', 'tk')); return f; };

export function buildList(stock, fresh = new Set(), mark = 'New') {
  const at = document.getElementById('shelves');
  const cats = [...new Set(stock.map(p => p.cat))].sort((a, b) => ['pokemon', 'tcg', 'more'].indexOf(a) - ['pokemon', 'tcg', 'more'].indexOf(b));
  const cards = [], kinds = []; // where everything belongs, for putting it back
  for (const c of cats) {
    const items = stock.filter(p => p.cat === c); if (!items.length) continue;
    const s = el('section', 'aisle'); s.id = 'shelf-' + c; const h = el('h3', '', names[c] || 'Everything else'); s.append(h); const ul = el('ul', 'shelf'), first = cards.length;
    for (const p of items) {
      const li = el('li'), a = el('a', 'item'); li.setAttribute('data-id', p.id); a.href = p.url; a.target = '_blank'; a.rel = 'noopener';
      const st = el('span', 'stand'); st.append(picture(p, true)); const tk = el('span', 'tk' + (p.last ? ' last' : '')); const nm = el('span', 'nm', p.title); if (fresh.has(p.id)) nm.prepend(el('b', 'isnew', mark), ' '); tk.append(nm); const r = el('span', 'pr'); r.append(el('strong', '', money(p))); if (flag(p)) r.append(el('em', '', flag(p))); tk.append(r); a.append(st, tk); li.append(a);
      // shown and set by keep.js, if this browser can keep anything
      const eye = el('button', 'eye'); eye.type = 'button'; eye.hidden = true; eye.setAttribute('data-eye', p.id); eye.setAttribute('aria-pressed', 'false'); eye.setAttribute('aria-label', 'Keep an eye on ' + p.title); eye.addEventListener('click', () => document.dispatchEvent(new CustomEvent('mart:eye', { detail: { id: p.id, in: li } }))); li.append(eye);
      const b = el('button', 'pick', 'Pick it up'); b.type = 'button'; b.setAttribute('aria-label', 'Pick up ' + p.title + ' in the shop'); b.addEventListener('click', () => document.dispatchEvent(new CustomEvent('mart:take', { detail: { id: p.id, from: b } }))); li.append(b);
      // where there is no walk, and so no ticket to send it from, see wrapped.js
      const wr = el('button', 'wrapit', 'Share it wrapped'); wr.type = 'button'; wr.setAttribute('aria-label', 'Share ' + p.title + ' wrapped'); wr.addEventListener('click', () => document.dispatchEvent(new CustomEvent('mart:wrap', { detail: { id: p.id, in: li } }))); li.append(wr);
      const sh = el('button', 'share', 'Share'); sh.type = 'button'; sh.setAttribute('aria-label', 'Share ' + p.title); sh.addEventListener('click', () => document.dispatchEvent(new CustomEvent('mart:share', { detail: { id: p.id, in: li } }))); li.append(sh); ul.append(li); cards.push({ price: p.price, li });
    }
    const f = filler(); ul.append(f); s.append(ul); at.append(s); kinds.push({ s, f, own: cards.slice(first) });
  }
  for (const a of document.querySelectorAll('[data-go]')) a.hidden = !cats.includes(a.dataset.go);
  // carry the shelf on to the end of the row
  const even = () => { for (const ul of at.querySelectorAll('.shelf')) { if (ul.parentNode?.hidden) continue; /* no columns to count */ const cols = getComputedStyle(ul).gridTemplateColumns.split(' ').length, f = ul.lastElementChild, k = (cols - (ul.children.length - 1) % cols) % cols; f.hidden = !k; f.style.gridColumn = `span ${k || 1}`; } };
  requestAnimationFrame(even); addEventListener('resize', even);
  const ways = document.querySelector('.ways');
  if (ways && stock.length > 3) { // cheapest first: the same cards move into one row of shelves and back, so whatever is on them goes along
    const low = el('section', 'aisle cheap'), ul = el('ul', 'shelf'), end = filler(); ul.append(end); low.append(el('h3', '', 'Lowest price first'), ul); low.hidden = true; at.prepend(low); // first, as on a phone other things stand between the shelves, see arrange()
    const row = el('p', 'sub assort'), b = el('button', '', 'Lowest price first'); b.type = 'button'; row.append(b); ways.append(row);
    const sort = on => {
      if (on !== low.hidden) return;
      const root = document.documentElement.style; root.overflowAnchor = 'none'; // the browser is not to chase a card that moves
      if (on) end.before(...[...cards].sort((x, y) => x.price - y.price).map(c => c.li)); else for (const k of kinds) k.f.before(...k.own.map(c => c.li));
      for (const k of kinds) k.s.hidden = on; low.hidden = !on; b.textContent = on ? 'Back to shelves by kind' : 'Lowest price first'; even();
      requestAnimationFrame(() => requestAnimationFrame(() => { root.overflowAnchor = ''; }));
    };
    b.addEventListener('click', () => sort(low.hidden));
    // a jump to one kind needs the shelves by kind: back before a header link jumps, and for a typed address jump again
    // on the window, to hear last: not when the walk answers the link itself, or it opens in a new tab
    addEventListener('click', e => { if (!e.defaultPrevented && !e.button && !(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) && e.target.closest?.('[data-go]')) sort(false); });
    addEventListener('hashchange', e => { if (low.hidden || !/^#shelf-/.test(location.hash) || ['#book', '#pond'].includes(new URL(e.oldURL).hash)) return; /* closing those is no jump */ sort(false); document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' }); });
  }
  document.getElementById('count').textContent = !stock.length ? 'The shelves are empty this minute. Try the eBay store below.' : stock.length === 1 ? 'One thing in stock right now.' : `${stock.length} things in stock right now.`;
}

/* On a phone the things for sale come first. What stands above them on a wide screen goes between the shelves: the book, the pond and today's pick after the first,
   the parcel after the second, the sentence about prices to the end. Moved, not drawn elsewhere, so that Tab and a screen reader go the way the eye does. */
export function arrange(hold = f => f()) {
  const q = c => document.querySelector(c), shelves = document.getElementById('shelves'), ways = q('.ways'), prices = q('.prices'), line = document.getElementById('count')?.parentNode, todays = q('.todays'), doors = [q('.asbook'), q('.aspond')].filter(Boolean);
  const phone = matchMedia('(max-width:720px)'), row = el('div', 'extras');
  const lay = () => {
    const had = document.activeElement, game = q('.parcel'), kinds = [...shelves.querySelectorAll('.aisle')].filter(s => s.id);
    if (phone.matches) {
      row.append(...doors); if (todays) row.append(todays);
      if (kinds[0]) kinds[0].after(row); else shelves.append(row);
      if (game) (kinds[1] || row).after(game);
      if (prices) shelves.append(prices);
    } else {
      if (prices) line?.append(prices);
      if (todays && line) line.after(todays);
      ways?.prepend(...doors); if (game) shelves.before(game); row.remove();
    }
    if (had !== document.activeElement) had.focus({ preventScroll: true }); // what is moved loses it
  };
  if (phone.matches) lay();
  phone.addEventListener?.('change', () => hold(lay));
}

/* the shop's record (not the item's: "sold" under a price reads as that thing's), made of the footer's own sentence. That one is typed by hand: should it read otherwise, there is no line, never half of one */
export function seller() {
  const facts = (document.querySelector('.facts')?.textContent || '').replace(/\s+/g, ' ').trim();
  const m = /^(\d[\d.,]*[KkMm]?\+?) items sold on eBay, with (\d{1,3}(?:\.\d+)?%) positive feedback \((January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})\)\./.exec(facts);
  return m ? `We've sold ${m[1]} items on eBay, ${m[2]} positive feedback (${m[3]}\u00a0${m[4]})` : ''; // the month never parts from its year
}

let picked = ''; // today's pick, for its ticket
/* what a ticket says over the title of today's pick */
export const overline = p => picked && p.id === picked ? "Today's pick" : '';
/* the quiet line under the heading that opens it, see one.js. Built with the rest of the list, so nothing moves under anybody */
export function todaysPick(p) {
  picked = p?.id || '';
  const line = p && document.querySelector('.todays');
  if (line) { line.querySelector('a').textContent = `Today's pick: ${p.title}`; line.hidden = false; }
}

export function takeHooks({ put, next }) {
  const t = document.getElementById('ticket'), q = s => t.querySelector(s), tip = document.getElementById('tip'); let cur = null, inHand = null;
  const sold = q('.sold'); if (sold) { sold.textContent = seller(); sold.hidden = !sold.textContent; }
  q('.back').addEventListener('click', () => put()); q('.prev').addEventListener('click', () => next(-1)); q('.next').addEventListener('click', () => next(1));
  q('.share').addEventListener('click', () => document.dispatchEvent(new CustomEvent('mart:share', { detail: { id: inHand, in: t } })));
  const eye = q('.watch'); eye?.addEventListener('click', () => document.dispatchEvent(new CustomEvent('mart:eye', { detail: { id: inHand, in: t } })));
  const send = q('.tsend'); send?.addEventListener('click', () => document.dispatchEvent(new CustomEvent('mart:wrap', { detail: { id: inHand, in: t } }))); // see wrapped.js
  const stops = () => [...t.querySelectorAll('a,button,input')].filter(e => e.offsetParent !== null /* not one that is put away */), up = () => t.classList.contains('up');
  // guessing from the shelves, see panel.js: nothing shows without a game, before it is begun and after it is over
  const guess = q('.pguess'); let game = null, onIt = null, day = null;
  const lay = a => {
    guess.hidden = !a; t.classList.toggle('asking', !!a); if (!a) return; // `asking`: small screens put Keep an eye away
    const ask = q('.ptry'), line = q('.panswer'), off = q('.poff'); day = a.day;
    ask.hidden = !a.left; ask.querySelector('small').textContent = a.left || ''; line.hidden = !a.said; line.textContent = a.said || ''; off.hidden = !a.go; off.textContent = a.go || '';
  };
  document.addEventListener('keydown', e => { // while something is in your hand, Tab goes round its ticket
    if (e.key !== 'Tab' || !up() || document.activeElement?.className === 'panswer' /* on from an answer as the page goes */) return; const s = stops(), i = s.indexOf(document.activeElement); if (i < 0 || (e.shiftKey ? i === 0 : i === s.length - 1)) { e.preventDefault(); s[i < 0 || !e.shiftKey ? 0 : s.length - 1].focus({ preventScroll: true }); } });
  return {
    game(hooks, unwrap) {
      game = hooks;
      // the focus goes to the answer, not to a button that a second press would work
      q('.ptry').addEventListener('click', () => { const a = game.guess(onIt, day); lay(a); q(!a ? '.back' : a.left ? '.ptry' : '.panswer').focus({ preventScroll: true }); });
      q('.poff').addEventListener('click', unwrap);
    },
    show(p, focus, note, said) { if (game) { onIt = p; lay(said ? { said, go: 'See my result' } : game.ask(p)); } const from = q('.from'), over = said ? 'What was in the brown paper' : note || overline(p); /* `said`: the line of a finished game */ from.textContent = over; from.hidden = !over; q('h2').textContent = p.title; q('.cost').textContent = money(p); q('.buy').href = p.url; inHand = p.id; q('.share').setAttribute('aria-label', 'Share ' + p.title); send?.setAttribute('aria-label', 'Share ' + p.title + ' wrapped'); if (eye) { eye.setAttribute('data-eye', p.id); eye.setAttribute('aria-label', 'Keep an eye on ' + p.title); document.dispatchEvent(new CustomEvent('mart:eyes')); } t.querySelector('.note')?.remove(); const f = q('.flag'); f.textContent = flag(p); f.hidden = !flag(p); const was = up(); t.inert = false; t.classList.remove('up', 'settled'); void t.offsetWidth; t.classList.add('up'); if (focus && (said || !was)) q(said ? '.panswer' : '.buy').focus({ preventScroll: true }); },
    hide() { t.classList.remove('up', 'settled'); t.inert = true; t.querySelector('.note')?.remove(); },
    hover(p, x, y) { if (p !== cur) { cur = p; tip.classList.toggle('on', !!p); if (p) { tip.firstElementChild.textContent = p.title; tip.lastElementChild.textContent = money(p); } } if (p) tip.style.transform = `translate(${Math.min(x + 18, innerWidth - 290)}px,${Math.min(y + 20, innerHeight - 100)}px)`; },
  };
}
