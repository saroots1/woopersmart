// What somebody is keeping an eye on. The list is kept in the visitor's own browser; nothing is sent anywhere.
import { money } from './list.js';
import { marks } from './fresh.js';
const KEY = 'mart-eye', MOST = 30, STALE = 60 * 24 * 3600e3, base = '';
export const NEXT_TIME = "Next time you come, we'll show you how it's doing.";
const number = m => !/^[tp]:/.test(m), title = m => m.startsWith('t:'); // the marks from fresh.js that are looked at here: a shared picture says too little to name a price by

// some browsers hand out a store that only refuses when written to
export function usable(store) { try { store.setItem(KEY + '-try', '1'); store.removeItem(KEY + '-try'); return true; } catch { return false; } }

const good = e => !!e && typeof e.k === 'string' && Array.isArray(e.m) && e.m.every(m => typeof m === 'string') && e.m.some(number)
  && typeof e.title === 'string' && Number.isFinite(e.price) && Number.isFinite(e.at) && Number.isFinite(e.seen);
function read(store) {
  const text = store.getItem(KEY); // a store that cannot be read must not be written over, so this may throw
  try { const was = JSON.parse(text); return Array.isArray(was) ? was.filter(good).slice(-MOST) : []; } catch { return []; }
}
const save = (store, list) => store.setItem(KEY, JSON.stringify(list));
const entry = (products, p, now) => ({ k: now + '-' + p.id, m: marks(p), title: String(p.title || ''), price: p.price, from: !!p.from, last: !!p.last, at: now, seen: now, twin: titled(products.map(marks), marks(p)) > 1 });

// how many listings on the shelves carry the title in these marks
const titled = (theirs, mine) => { const want = mine.find(title); return want ? theirs.filter(m => m.includes(want)).length : 0; };

/* which thing on the shelves each entry is, if any. One thing belongs to one entry at most, and an exact number wins over a look-alike.
   Under a new number only the title counts, and only while it has never been shared: a price said about the wrong thing is worse than none */
export function match(list, products) {
  const found = list.map(() => undefined), theirs = products.map(marks), taken = new Set();
  const take = (i, fits) => { const j = theirs.findIndex((m, n) => !taken.has(n) && fits(m)); if (j >= 0) { taken.add(j); found[i] = products[j]; } };
  list.forEach((e, i) => take(i, m => m.includes(e.m.find(number))));
  list.forEach((e, i) => { if (!found[i] && e.twin !== true && titled(theirs, e.m) === 1) take(i, m => m.includes(e.m.find(title))); });
  return found;
}

// the stored list as it stands against today's shelves. eBay relists under new numbers, so what is found again takes the new marks;
// the price on the day it was marked stays the measure
function look(products, store, now) {
  const was = read(store), at = match(was, products), theirs = products.map(marks), list = [], found = [];
  was.forEach((e, i) => {
    const p = at[i], seen = Math.min(e.seen, now); if (!p && now - seen > STALE) return;
    const next = p ? { ...e, m: marks(p), title: String(p.title || ''), seen: now } : { ...e, seen };
    if (titled(theirs, next.m) > 1) next.twin = true; // once two have stood under its title, only its number can tell it apart
    list.push(next); found.push(p);
  });
  return { list, found };
}

export function marked(products, store, now) {
  let got; try { got = look(products, store, now); } catch { return { list: [], found: [] }; }
  try { if (store.getItem(KEY) !== null) save(store, got.list); } catch { }
  return got;
}

/* keep an eye on it, or stop. Read afresh each time: another tab may have written since. True if the list now holds it */
export function set(products, store, now, id, on) {
  const p = products.find(q => q.id === id); if (!p) return false;
  let had = false;
  try {
    const { list, found } = look(products, store, now), i = found.indexOf(p); had = i >= 0;
    if (on === had) return on;
    if (!on) list.splice(i, 1);
    else {
      // full: the one not seen on the shelves for longest makes room
      while (list.length >= MOST) list.splice(list.indexOf([...list].sort((a, b) => a.seen - b.seen || a.at - b.at)[0]), 1);
      list.push(entry(products, p, now));
    }
    save(store, list); return on;
  } catch { return had; }
}
/* a whole list at once, the first of `ids` as the newest. Nothing makes room for these: only as many as there are free places.
   True if some were left out because the list is full */
export function setAll(products, store, now, ids) {
  try {
    const { list, found } = look(products, store, now), want = ids.map(id => products.find(p => p.id === id)).filter(p => p && !found.includes(p)), room = Math.max(0, MOST - list.length);
    list.push(...want.slice(0, room).reverse().map(p => entry(products, p, now))); save(store, list);
    return want.length > room && read(store).length >= MOST;
  } catch { return false; }
}
export function drop(products, store, now, k) { try { save(store, look(products, store, now).list.filter(e => e.k !== k)); } catch { } }

/* one true sentence about one entry, and where it belongs in the order. `p` is missing when it is not on the shelves */
export function compare(e, p) {
  if (!p) return { rank: 4, text: 'Not on the shelves right now.' };
  // "From $x" against a single price says nothing about which is cheaper
  const cents = !!p.from === (e.from === true) ? Math.round(p.price * 100) - Math.round(e.price * 100) : null;
  const last = !!p.last && e.last !== true;
  const change = cents ? `${money({ price: Math.abs(cents) / 100 })} ${cents < 0 ? 'less' : 'more'} than when you marked it` : '';
  const text = change ? change + (last ? ', and this is the last one.' : '.') : last ? 'This is the last one.' : cents === 0 ? 'Still here, same price.' : 'Still here.';
  return { rank: cents < 0 ? 0 : last ? 1 : cents > 0 ? 2 : 3, text, cheaper: cents < 0, last };
}
export function visit(products, store, now) {
  const { list, found } = marked(products, store, now);
  return list.map((e, i) => ({ e, p: found[i], ...compare(e, found[i]) })).sort((a, b) => a.rank - b.rank);
}
export const message = lines => lines.some(l => l.cheaper) ? 'Something you marked costs less now.' : lines.some(l => l.last) ? 'Something you marked is down to the last one.' : '';

const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };

/* the buttons on the cards and the ticket, and the section at the top of the list. `hold` makes a change without moving what is being read, or the card that was pressed.
   `tell` hears which marked things are on the shelves, newest marked first, for wish.js.
   Gives back the line for the first view, if there is something to say */
export function keepAnEye({ stock, store, clock = Date.now, hold = f => f(), tell }) {
  // nothing new could be kept, so nothing new is offered. What was kept before is still shown, and a shorter list may well be writable
  const can = usable(store); if (!can) for (const b of document.querySelectorAll('.eye,.watch')) b.remove();
  const lines = visit(stock, store, clock()), said = el('p', 'unseen'); said.setAttribute('aria-live', 'polite'); document.body.append(said);
  const news = message(lines); let told = false, box = null, rows = [];
  function paint(card) {
    let list = [], found = []; try { ({ list, found } = look(stock, store, clock())); } catch { }
    const on = new Set(found.filter(Boolean).map(p => p.id));
    for (const b of document.querySelectorAll('[data-eye]')) {
      const has = on.has(b.getAttribute('data-eye')); b.setAttribute('aria-pressed', String(has)); b.hidden = false;
      if (b.className === 'watch') b.textContent = has ? 'Keeping an eye on it' : 'Keep an eye on it';
    }
    if (can) tell?.(list.map((e, i) => ({ at: e.at, p: found[i] })).filter(x => x.p).reverse().sort((a, b) => b.at - a.at).map(x => x.p), card);
    const still = new Set(list.map(e => e.k)), out = rows.filter(r => !still.has(r.k));
    if (!out.length) return;
    hold(() => { for (const r of out) r.li.remove(); rows = rows.filter(r => still.has(r.k)); if (!rows.length) box.remove(); }, card);
    const link = document.querySelector('#hello .news'); // its line in the first view goes when it is no longer true
    if (link?.getAttribute('href') === '#watched' && message(rows) !== news) link.hidden = true;
  }
  if (lines.length) {
    box = el('section', 'watched'); box.id = 'watched'; const ul = el('ul'); box.append(el('h3', '', "You're keeping an eye on"), el('p', 'kept', 'Kept in this browser only.'), ul);
    for (const { e, p, text, cheaper, last } of lines) {
      const li = el('li'), pic = el('span', 'thumb'), words = el('div'), title = p ? p.title : e.title;
      if (p) { const im = el('img'); im.alt = ''; im.addEventListener('error', () => im.remove(), { once: true }); im.src = base + p.cut.src; pic.append(im); }
      const name = el(p ? 'a' : 'span', 'nm', title); if (p) { name.href = p.url; name.target = '_blank'; name.rel = 'noopener'; }
      const line = el('p'); if (p) line.append(el('strong', '', money(p)), ' '); line.append(text); words.append(name, line);
      const stop = el('button', 'stop', 'Stop'); stop.type = 'button'; stop.setAttribute('aria-label', 'Stop keeping an eye on ' + title);
      stop.addEventListener('click', () => {
        const i = rows.findIndex(r => r.li === li); drop(stock, store, clock(), e.k); paint();
        let to = (rows[i] || rows[i - 1])?.stop; if (!to) { to = document.querySelector('#stock h2'); to.setAttribute('tabindex', '-1'); }
        to.focus();
      });
      li.append(pic, words, stop); ul.append(li); rows.push({ k: e.k, li, stop, cheaper, last });
    }
    (document.querySelector('#stock .ways') || document.getElementById('shelves')).before(box);
  }
  document.addEventListener('mart:eye', e => {
    const { id, in: at } = e.detail, want = at.querySelector('[data-eye]').getAttribute('aria-pressed') !== 'true';
    const has = set(stock, store, clock(), id, want); paint(at.id === 'ticket' ? undefined : at); // the card stays under the finger
    if (!want) at.querySelector('.note')?.remove();
    if (!want || !has || told) return;
    told = true; at.querySelector('.note')?.remove(); const n = el('p', 'note', NEXT_TIME); n.setAttribute('aria-hidden', 'true'); at.append(n); said.textContent = NEXT_TIME;
    setTimeout(() => { n.remove(); said.textContent = ''; }, 5000);
  });
  document.addEventListener('mart:eyes', () => paint()); // another thing is on the ticket
  document.addEventListener('mart:keep', e => { e.detail.full = setAll(stock, store, clock(), e.detail.ids); paint(e.detail.at); }); // an opened wish list, see wish.js
  addEventListener('storage', e => { if (e.key === KEY || e.key === null) paint(); }); // another tab
  paint();
  if (box && location.hash === '#watched' && scrollY < 10) box.scrollIntoView({ behavior: 'instant' });
  return news;
}
