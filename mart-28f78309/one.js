// A link to one thing: reading it from the address, passing it on, and showing it to whoever follows it.
import { titleCode } from './fresh.js';
export const NOT_HERE = 'That one is not on the shelves right now. Here is what is.'; // true of a sale, a typo and a listing taken down alike
export const FETCHING = 'Getting it off the shelf for you.';
export const wanted = hash => /^#item-(\d{9,15})$/.exec(hash)?.[1] || ''; // digits only, as long as the builder accepts
// the thing's own page when the builder wrote one, so the chat shows its picture; #go there sends a visitor on into the shop
export const link = (at, id, page) => page ? new URL(page, at.origin + at.pathname).href + '#go' : at.origin + at.pathname + '#item-' + id;
/* the phone's share sheet, or else the clipboard. Says what is left to do: '' nothing, 'copied' say so, 'show' let them copy it by hand */
let up = 0; // one share sheet at a time, whoever asks: a second would be refused, and its link copied behind the first. Not for good: some browsers never say that a sheet is gone
export async function pass(nav, title, url, copy = url) { // copy: what goes on the clipboard when the link alone is not the whole message
  if (up && Date.now() - up < 3000) return '';
  const sent = coded(url, title); if (copy === url) copy = sent;
  if (nav.share) { const mine = up = Date.now(); try { await nav.share({ title, text: title, url: sent }); return ''; } catch (e) { if (e?.name === 'AbortError') return ''; } finally { if (up === mine) up = 0; } } // they changed their mind
  try { await nav.clipboard.writeText(copy); return 'copied'; } catch { return 'show'; }
}
// one address for good, ?today or #today, that opens another thing every day: parcel.js picks() says which.
// Anything after # is somewhere else they asked for, and so is the parcel
export const TODAY = '#today';
export const asksToday = at => !at.hash && /[?&]today(=|&|$)/.test(at.search) && !/[?&]parcel(=|&|$)/.test(at.search);

/* eBay gives a thing a new number when it lists it again, so a link that is passed on carries a code of the title too: #item-<number>-<code>.
   The number counts first, the code only when nothing has that number. A damaged code leaves the number to go by */
const CODED = /^#item-(\d{9,15})-([0-9a-z]*)/;
export const coded = (url, title) => { const code = url.includes('#item-') && titleCode(title); return code ? url + '-' + code : url; };
export const numbered = hash => CODED.exec(hash)?.[1] || wanted(hash); // the number in either form
export const found = (stock, hash) => { const id = numbered(hash), code = CODED.exec(hash)?.[2]; return stock.find(p => p.id === id) || (code ? stock.find(p => titleCode(p.title) === code) : undefined); };

const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };

// what is left after pass(), said or shown in the box whose button was pressed
const note = (box, e) => { box.querySelector('.note')?.remove(); box.append(e); return e; };
export function passed(box, left, url, say) {
  if (left === 'copied') { const n = note(box, el('p', 'note', 'Link copied')); n.setAttribute('aria-hidden', 'true'); say('Link copied'); setTimeout(() => n.remove(), 2000); }
  if (left === 'show') { const f = note(box, el('input', 'note')); f.readOnly = true; f.value = url; f.setAttribute('aria-label', 'Link to copy'); f.addEventListener('blur', () => setTimeout(() => f.remove())); f.focus({ preventScroll: true }); f.select(); }
}

/* walking() says whether this is the 3D walk, busy() whether the pop-up book is open */
export function oneThing({ stock, walking, busy }) {
  let todo = '', chosen = false, ready = false, moved = false, y0 = 0, marked = null, gone = null, hush = 0, sharing = false, back = null; // back: what was pressed for it, where "Put it back" returns them
  let pick = '', opening = false; // today's pick, and whether the address the page arrived with asks for it
  let card = null; // what is shown of the thing while the shop is still on its way, see early.js
  const tell = (what, p) => { try { card?.[what](p); } catch (e) { console.error(e); } }; // the shop goes on without it
  const said = el('p', 'unseen'); said.setAttribute('aria-live', 'polite'); document.body.append(said); // for screen readers
  const say = text => { clearTimeout(hush); said.textContent = ''; hush = setTimeout(() => { said.textContent = text; hush = setTimeout(() => { said.textContent = ''; }, 2000); }, 100); };
  const cue = document.querySelector('#hello .cue'), words = cue?.textContent;
  const wait = on => { if (cue) cue.textContent = on ? FETCHING : words; }; // or they would scroll off while it is on its way
  // somebody who has already started looking round is left where they are. A tap or a key is not that, the page moving is.
  addEventListener('scroll', () => { if (todo && Math.abs(scrollY - y0) > 10) { moved = true; wait(false); tell('drop'); } }, { passive: true });
  function mark(id) { marked?.classList.remove('linked'); marked = id ? document.querySelector(`#shelves li[data-id="${id}"]`) : null; marked?.classList.add('linked'); return marked; }
  function go() { // do what the address asked, as soon as there is something to do it with
    if (!walking()) tell('drop'); // no shop, or it gave up: the list has it
    if (!todo || busy() || (walking() && !ready)) return;
    const id = todo; todo = ''; wait(false);
    if (walking() && !moved) { document.dispatchEvent(new CustomEvent('mart:take', { detail: back ? { id, from: back } : chosen ? { id, chosen } : { id } })); return tell('took'); } // in one go: never both, never neither
    const li = mark(id); if (!li || moved) return; // moved on: the card is marked for when they get to it
    li.scrollIntoView({ block: 'center', behavior: 'instant' }); li.querySelector('a').focus({ preventScroll: true });
  }
  function notHere(text = NOT_HERE) {
    mark(null); document.dispatchEvent(new CustomEvent('mart:down')); // whatever is in the hand goes back first
    if (!gone) { gone = el('p', 'sub gone'); document.querySelector('#stock h2').after(gone); }
    gone.textContent = text; gone.hidden = false; say(text); if (!moved) document.getElementById('stock').scrollIntoView({ behavior: 'instant' });
  }
  // for another kind of link to a thing, see wrapped.js: the same place for its own sentence, which is put away when it comes good
  const clear = () => { if (gone) gone.hidden = true; };
  function missing(text, from) { todo = ''; wait(false); tell('drop'); y0 = from; moved = Math.abs(scrollY - from) > 10; notHere(text); return gone; }
  function ask(hash, from = 0, press = null, button = false) { // button: a button on this page asked for it, so Back puts it down, see back.js
    const first = opening; opening = false; // only on arrival: coming Back to ?today must not open it again
    if (busy()) return tell('drop');
    todo = ''; back = press; wait(false); const at = first || hash === TODAY ? '#item-' + pick : hash; if (!numbered(at) || !stock.length) return tell('drop'); // an empty shop has its own sentence
    y0 = from; moved = Math.abs(scrollY - from) > 10; if (gone) gone.hidden = true;
    const p = found(stock, at); if (!p) { tell('drop'); return notHere(); }
    todo = p.id; chosen = button; wait(walking() && !ready && !moved); go(); // the number it goes by now
    tell(todo && !moved && !press ? 'show' : 'drop', p); // a press in the list has its card there
  }
  // the same page can be given a new address. Coming back out of the pop-up book or the pond is not one.
  addEventListener('hashchange', e => { if (!['#book', '#pond'].includes(new URL(e.oldURL).hash)) ask(location.hash, scrollY); });

  document.addEventListener('mart:share', async e => {
    const { id, in: box } = e.detail, p = stock.find(q => q.id === id); if (!p || sharing) return; // the share sheet is still up
    const url = link(location, id, p.page); let left; sharing = true;
    try { left = await pass(navigator, p.title, url); } finally { sharing = false; }
    passed(box, left, coded(url, p.title), say);
  });

  function daily(id) { // before the first ask(), while the address is still as they came
    pick = id || ''; opening = asksToday(location);
    // a press of the line is answered here and leaves the address alone: it is a wish made where they are, to come back to,
    // and Back has nothing to undo. Opened in a new tab it goes by the href
    document.addEventListener('click', e => {
      if (!pick || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest?.('a[href="#today"]'); if (!a) return;
      e.preventDefault(); ask(TODAY, scrollY, a);
    });
  }

  // "Look around first": it is not put in their hand later, and its card in the list is marked for when they get there
  function forget() { mark(todo); todo = ''; wait(false); tell('drop'); }

  return { ask, go, missing, clear, daily, forget, early(c) { card = c; }, coming: () => todo, ready() { ready = true; go(); } };
}
