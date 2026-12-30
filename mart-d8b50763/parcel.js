// The rules of "What's in the brown paper?". No page here, see panel.js and wrap.js.
import { key, picker } from './today.js';

const KEY = 'mart-parcel', MOST = 400, SORTS = ['pokemon', 'tcg', 'more'];
const pictured = p => !!p.cut?.src && !p.cut.src.endsWith('mark.svg'); // mark.svg stands in for a photo that failed
const fair = p => pictured(p) && !p.from; // "From $x" is no price to guess against
const cents = x => Math.round(x * 100);

/* what can be guessed: one per title, in the shop's own order (never by price, that would give it away) */
export function shelves(stock) {
  const by = new Map(), before = (a, b) => (fair(b) - fair(a) || a.price - b.price || (String(a.id) < String(b.id) ? -1 : 1)) < 0;
  for (const p of stock) { const k = key(p.title); if (!k || !Number.isFinite(p.price)) continue; const was = by.get(k); if (!was || before(p, was)) by.set(k, p); }
  const rank = p => (SORTS.indexOf(p.cat) + 4) % 4;
  return stock.filter(p => by.get(key(p.title)) === p).sort((a, b) => rank(a) - rank(b)).map(p => ({ key: key(p.title), price: p.price, p }));
}
export const guesses = titles => titles >= 32 ? 6 : titles >= 10 ? 5 : titles >= 6 ? 3 : 0;

/* day -> today's pick: one of what can be guessed that has a picture, or of all of it where nothing has one. The shop opens it for
   ?today and the game never wraps it up, so both ask here. daily.py has the same for the posts */
export function picks(stock, all = shelves(stock)) {
  const seen = all.filter(c => pictured(c.p));
  return picker((seen.length ? seen : all).map(c => c.p), 'pick');
}
/* the thing wrapped up that day, or null if the shelves are too bare for a game. Never what today's pick gives, which must not give it away */
export function answerer(stock) {
  const all = shelves(stock), mine = all.filter(c => fair(c.p)).map(c => c.p);
  if (!guesses(all.length) || mine.length < 3) return () => null;
  const pick = picks(stock, all);
  return picker(mine, 'parcel', day => { const p = pick(day); return p && key(p.title); });
}
export const answer = (stock, day) => answerer(stock)(day);

// what to say about the thing in the parcel against a guess
export function compare(inside, guess) { const d = cents(inside) - cents(guess); return d > 0 ? 'dearer' : d < 0 ? 'cheaper' : 'same'; }
/* the keys that can still be right */
export const possible = (cards, past) => cards.filter(c => past.every(g => c.key !== g.key && compare(c.price, g.price) === g.said)).map(c => c.key);

const whole = x => Number.isInteger(x);
const goodGuess = g => !!g && typeof g.key === 'string' && typeof g.title === 'string' && Number.isFinite(g.price) && ['dearer', 'cheaper', 'same', 'right'].includes(g.said);
const goodGame = g => !!g && whole(g.day) && typeof g.key === 'string' && typeof g.title === 'string' && whole(g.tries) && g.tries > 0 && g.tries < 9
  && Array.isArray(g.guesses) && g.guesses.every(goodGuess) && [0, 1, 2].includes(g.done);
export function read(store) {
  try {
    const was = JSON.parse(store.getItem(KEY)); if (was?.v !== 1) throw 0;
    return { v: 1, now: goodGame(was.now) ? was.now : null, days: (Array.isArray(was.days) ? was.days : []).filter(d => Array.isArray(d) && whole(d[0]) && whole(d[1])).slice(-MOST) };
  } catch { return { v: 1, now: null, days: [] }; }
}
// a store that cannot be written only means the game is not remembered
function write(store, game) {
  const kept = read(store);
  if (!kept.now || kept.now.day <= game.day) kept.now = game; // a sheet left open past midnight does not undo the new day's game
  if (game.done && !kept.days.some(d => d[0] === game.day)) kept.days = [...kept.days, [game.day, game.done === 1 ? game.guesses.length : 0]].slice(-MOST);
  try { store.setItem(KEY, JSON.stringify(kept)); } catch { }
}

/* one visitor's game on one day. What is in the store is read afresh every time, another tab may have played since */
export function sitting(stock, store, day) {
  const cards = shelves(stock), find = k => cards.find(c => c.key === k), pick = answerer(stock);
  let mine = null, gone = false;
  function now() {
    const theirs = read(store).now, stored = theirs?.day === day ? theirs : null;
    let g = stored && (!mine || stored.done || stored.guesses.length >= mine.guesses.length) ? stored : mine;
    const card = g && find(g.key);
    if (g && !g.done && !card) { g = mine = null; gone = true; } // it left the shelves half way: here is another one
    if (!g) {
      const p = pick(day); if (!p) return null;
      return { day, key: key(p.title), title: p.title, tries: guesses(cards.length), guesses: [], done: 0 };
    }
    // the price may have changed since a guess: the clues must stay true of what is in the parcel now
    if (card && !g.done) g = { ...g, guesses: g.guesses.map(x => ({ ...x, said: compare(card.price, x.price) })) };
    return g;
  }
  return {
    day, cards, now,
    get days() { return read(store).days; }, // [day, guesses used or 0], for the stamps
    get gone() { return gone; },
    heard() { gone = false; }, // the visitor has been told
    card: g => find(g.key)?.p, // undefined once it has left the shelves
    // the game, only if it was opened on this day, here or in another tab, is still on, and what was wrapped then is still to be had
    on() { const g = now(), was = read(store).now, begun = mine || (was?.day === day ? was : null); return g && !g.done && begun && find(begun.key) ? g : null; },
    open() { const g = now(); if (g) write(store, mine = g); return g; },
    guess(k) {
      const g = now(), c = find(k); if (!g || g.done || !c || !possible(cards, g.guesses).includes(k)) return g;
      const inside = find(g.key), said = k === g.key ? 'right' : compare(inside.price, c.price), past = [...g.guesses, { key: k, title: c.p.title, price: c.price, said }];
      write(store, mine = { ...g, guesses: past, done: said === 'right' ? 1 : past.length >= g.tries ? 2 : 0 });
      return mine;
    },
  };
}
