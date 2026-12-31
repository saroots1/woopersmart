// "Share it wrapped": one thing passed on as a parcel. The link carries only a code of the title, for a number could be looked up
// on eBay and give the thing away. The sheet it opens, unwrap.js with the paper of wrap.js, is only fetched for such a link.
import { titleCode } from './fresh.js';
import { pass, passed } from './one.js';
export const MESSAGE = "Something from Wooper's Mart, in brown paper. Pull it off and have a look."; // never the thing, its price, or why
export const GONE = 'What was in the paper is not on the shelves right now. Here is what is.';
export const FAILED = 'The wrapped parcel would not open.';
export const RELOAD = 'Reload the page and try again.';
export const wrappedLink = (at, code) => at.origin + at.pathname + '#wrapped-' + code;
// the address is anybody's: only what could be a code is read, and none of it is ever shown
export const wrappedCode = hash => /^#wrapped-([0-9a-z]{1,7})$/.exec(hash)?.[1] || '';
const SHEET = new URL('./unwrap.js', import.meta.url).href, PAPER = new URL('./wrap.js', import.meta.url).href;

const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };

export function wrappedParcel({ stock, one, door, load = again => Promise.all([import(SHEET + again), import(PAPER + again)]) }) {
  let mine = '', sheet = null, turn = 0, failed = 0, hush = 0;
  const root = document.documentElement;
  const said = el('p', 'unseen'); said.setAttribute('aria-live', 'polite'); document.body.append(said); // for screen readers
  const say = text => { clearTimeout(hush); said.textContent = ''; hush = setTimeout(() => { said.textContent = text; hush = setTimeout(() => { said.textContent = ''; }, 2000); }, 100); };
  const holding = () => root.classList.contains('holding');
  const walking = () => root.classList.contains('gl') && !root.classList.contains('still') && !matchMedia('(prefers-reduced-motion: reduce)').matches;

  document.addEventListener('mart:wrap', async e => {
    const { id, in: box } = e.detail, p = stock.find(q => q.id === id), code = p && titleCode(p.title); if (!code) return;
    const url = wrappedLink(location, code);
    passed(box, await pass(navigator, MESSAGE, url), url, say);
  });

  const busy = () => door.wanted || door.pond; // never over the book or the pond
  function sorry(from) { // one sentence where the list begins, and one more try
    const at = one.missing(++failed > 1 ? `${FAILED} ${RELOAD}` : FAILED, from); if (failed > 1) return;
    const again = el('button', '', 'Try again'); again.type = 'button'; again.addEventListener('click', () => open(scrollY)); at.append(' ', again);
  }
  async function open(from) {
    const code = wrappedCode(location.hash), now = ++turn; if (!code || busy() || !stock.length) return; // an empty shop has its own sentence
    mine = location.hash; history.replaceState({ ...history.state, wrapped: 1 }, ''); // marked as seen: a press of the link brings an unmarked one
    one.clear();
    const p = stock.find(q => titleCode(q.title) === code); if (!p) return void one.missing(GONE, from);
    const item = (at, button) => one.ask('#item-' + p.id, at, null, button); // as a link to the thing: it waits for the shop, or is marked in the list
    if (typeof document.createElement('dialog').showModal !== 'function') return void item(from);
    const had = holding();
    let files; try { files = await load(failed ? '?again=' + failed : ''); } catch (e) { console.error(e); if (now === turn) sorry(from); return; }
    // they may have gone elsewhere while it was on its way
    if (now !== turn || busy() || holding() && !had || document.querySelector('dialog[open]')) return;
    try {
      document.dispatchEvent(new CustomEvent('mart:down')); // whatever is in the hand goes back first
      const up = files[0].openParcel({ p, code, draw: files[1].parcelOn, walking, onClose: shop => {
        if (sheet === up) { sheet = null; door.paper = false; door.afterPond?.(); } // the shop draws again, see app.js
        if (shop) item(scrollY, true);
      } });
      sheet = up; door.paper = true; // nothing is drawn behind it, so the paper moves smoothly while the shop is built
    } catch (e) { console.error(e); sorry(from); }
  }
  addEventListener('hashchange', () => {
    turn++; sheet?.close();
    if (history.state) return; // only a link that is followed brings an entry without one: Back to a parcel seen before is no new parcel
    open(scrollY);
  });
  // the same link pressed again changes nothing after the #, so no hashchange says so
  addEventListener('popstate', e => { if (!e.state && !sheet && mine && location.hash === mine) open(scrollY); });
  open(0);
}
