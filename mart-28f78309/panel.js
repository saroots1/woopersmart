// The brown-paper panel above the shelves. The sheet it opens, wrap.js, is only fetched when somebody asks.
import { dayOf, key } from './today.js';
import { sitting, read, possible } from './parcel.js';
import { money } from './list.js';
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
export const NUMBER = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
export const FAILED = 'The parcel would not open. Try again in a moment.';
// a newer version of the page may have taken this one's files away, and then no later try will do
export const RELOAD = 'Reload the page and try again.';
export const TOO_OLD = 'This browser is too old to open the parcel.';
export const CLUE = { dearer: 'Dearer than that.', cheaper: 'Cheaper than that.', same: 'Same price, but not that one.' };
export const guessesLeft = n => `${n} ${n === 1 ? 'guess' : 'guesses'} left`;
// another listing of one title can ask another price than the one the clue is about: then the clue names it
const NAMED = { dearer: at => `Dearer than ${at}.`, cheaper: at => `Cheaper than ${at}.`, same: at => `${at} too, but not that one.` };
// asked for by address, like the pond in outback.js: the paper is not part of the first visit
const PAPER = new URL('./wrap.js', import.meta.url).href;

/* what the panel says about a game as it stands */
export function words(g) {
  if (g.done === 1) return [`You got today's parcel in ${g.guesses.length === 1 ? 'one' : g.guesses.length}.`, "There's another one tomorrow."];
  if (g.done) return [`It was ${g.title}.`, "There's another one tomorrow."];
  const left = g.tries - g.guesses.length, n = `${NUMBER[left]} ${left === 1 ? 'guess' : 'guesses'}`;
  return ['One thing from our shelves is wrapped up.', g.guesses.length ? `You have ${n} left.` : `You have ${n}.`];
}

// what is sent carries ?parcel, for some apps cut off what follows #. Any other address of the shop's own wins over it
const ASKS = /^parcel(=|$)/, THEIRS = /^#(item-|wrapped-|wish-|shelf-|book$|pond$|watched$|today$)/;
const parts = () => location.search.slice(1).split('&').filter(Boolean);
export const asked = () => location.hash === '#parcel' || !THEIRS.test(location.hash) && parts().some(p => ASKS.test(p));
// once done the address is put right, or a reload or Back would open the game again
function clean(query) {
  if (typeof location === 'undefined') return;
  const q = parts().filter(p => !(query && ASKS.test(p))).join('&'), url = location.pathname + (q && '?' + q) + (location.hash === '#parcel' ? '' : location.hash);
  if (url !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', url);
}

// the pop-up book or the pond has the screen, or the walk is on its way into the book
const elsewhere = () => !!document.documentElement?.matches('.inbook, .opening');

// what was in the parcel and the words for its ticket. Only for a finished game, and only while the thing is on the shelves
const finished = (sitting, g) => {
  const p = g?.done && sitting.card(g), n = g?.guesses.length;
  return p ? { p, said: g.done === 1 ? `Got it in ${n === 1 ? 'one' : n}.` : 'It was this one all along.' } : null;
};

// the panel once it stands, for the shop, which has the parcel too: done, play(back, reveal), look(), ask(p) and guess(p, day) for the
// ticket, won() for the game just finished there, and shop = { opened, closed, failed, warm, takes, after } if it sets one
export let brownPaper = null;

export function parcelPanel({ stock, store, hold = f => f(), clock = () => new Date(), load = again => import(PAPER + again) }) {
  let game = sitting(stock, store, dayOf(clock())); if (!game.now()) return null;
  const box = el('section', 'parcel'), pic = el('span', 'parcelpic'), text = el('div'), line = el('p'), more = el('p'), go = el('button', 'try'), bad = el('p', 'failed');
  pic.setAttribute('aria-hidden', 'true'); go.type = 'button'; bad.setAttribute('role', 'alert'); bad.hidden = true;
  text.append(el('h3', '', "What's in the brown paper?"), line, more, go, bad); box.append(pic, text);
  // one sitting a day: it remembers the game even where the browser will not
  const today = () => { const day = dayOf(clock()); return game.day === day ? game : game = sitting(stock, store, day); };
  function paint() {
    const g = today().now(); box.hidden = !g; box.done = !!g?.done; if (!g) return;
    const [a, b] = words(g); line.textContent = a; more.textContent = b; go.textContent = g.done ? 'Look at it again' : 'Have a guess';
  }
  paint();
  let busy = false, up = false, failed = 0, over = null; // over: finished on a ticket, kept past midnight
  const sorry = (e, text, back) => { console.error(e); hold(() => { bad.textContent = text; bad.hidden = false; }); if (back) box.shop?.failed(text); };
  // `linked`: opened by the address, not by the button; `from` is how far down they were when it was asked for. `back` is the shop's
  // button when it was asked for on the walk: focus goes there again, and the shop is told
  async function open(linked, from, back, reveal) {
    if (busy || up) return; busy = true; bad.hidden = true;
    let sheet = null, lost = null;
    // a browser may remember a file that failed to arrive, so a second try asks under another address
    try { sheet = await load(failed ? '?again=' + failed : ''); } catch (e) { lost = e; failed++; }
    // on a slow line they may have gone somewhere else meanwhile: a link then gives up without a word
    // from the walk the same, and also when they have since picked something up or set off for the book or the pond
    if ((linked || back) && (elsewhere() || back && box.shop?.away())) { busy = false; if (linked) clean(true); return; }
    if (lost) sorry(lost, failed > 1 ? RELOAD : FAILED, back);
    if (sheet) try {
      const playing = today(); // the sheet keeps this day even past midnight
      // from the walk, the last guess may shut the sheet: the shop then shows what was inside itself
      const onDone = back ? g => !!box.shop?.takes?.(finished(playing, g)) : undefined;
      // whoever came by a link is left at the top, not sent to a button far down
      if (!playing.now()) hold(paint); else up = !!sheet.openSheet({ game: playing, reveal, onDone, onClose: () => { up = false; hold(paint); if (!linked) (back && !box.shop?.lost() ? back : go).focus({ preventScroll: true }); if (back) { box.shop?.closed(); box.shop?.after?.(); } } });
      if (up && back) { box.shop?.opened(); box.shop?.warm?.(); }
    } catch (e) { sorry(e, e?.message === 'no showModal' ? TOO_OLD : FAILED, back); }
    busy = false;
    // after a failed link ?parcel stays, so that a reload tries again. Once a sheet has opened, however it was asked for, it goes
    if (linked || up) clean(bad.hidden);
    // said where they are, unless they have already set off
    if (linked && !bad.hidden && Math.abs(scrollY - from) <= 10) { box.scrollIntoView({ block: 'center', behavior: 'instant' }); go.focus({ preventScroll: true }); }
  }
  go.addEventListener('click', () => open(false));
  box.play = (back, reveal) => open(false, 0, back, reveal); box.look = () => hold(paint);
  // for the ticket of whatever is in the hand, see list.js: nothing before a game is begun and after it is over
  box.ask = p => {
    const g = today().on(), c = g && game.cards.find(c => c.key === key(p.title)); if (g) box.shop?.warm?.(); if (!c) return null;
    return possible(game.cards, g.guesses).includes(c.key) ? { day: g.day, left: guessesLeft(g.tries - g.guesses.length) } : { day: g.day, said: 'Not in the parcel.' };
  };
  // `day` is the one the ticket showed. Past midnight, or finished in another tab, no guess is used and the line goes
  box.guess = (p, day) => {
    const was = box.ask(p); if (!was || was.day !== day) return null; if (!was.left) return was;
    const k = key(p.title), g = game.guess(k), last = g.guesses.at(-1); hold(paint);
    if (last?.key !== k) return box.ask(p);
    const used = g.guesses.length;
    if (g.done) over = finished(game, g);
    if (g.done) return g.done === 1 ? { said: `Yes! You got it in ${used === 1 ? 'one' : used}.`, go: 'Take the paper off' } : { said: 'That was your last guess.', go: 'See what it was' };
    const clue = last.price === p.price ? CLUE[last.said] : NAMED[last.said](money({ price: last.price }));
    return { day, said: `${clue} ${guessesLeft(g.tries - used)}.` };
  };
  box.won = () => over;
  addEventListener('storage', e => { if (e.key === 'mart-parcel' || e.key === null) hold(() => paint()); }); // another tab
  document.getElementById('shelves').before(box);
  if (typeof location !== 'undefined') {
    if (asked()) open(true, 0);
    addEventListener('hashchange', e => {
      if (location.hash !== '#parcel') return;
      const from = new URL(e.oldURL).hash; clean(false); // or the same link would do nothing the next time
      if (from !== '#book' && from !== '#pond') open(true, scrollY); // not over the book or the pond
    });
  }
  return brownPaper = box;
}
