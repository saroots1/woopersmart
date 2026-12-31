// What a link to one thing shows while the 3D shop is still on its way: its picture, its price and Buy, on a ticket that stands
// where the shop's own will, so that nothing jumps under a thumb when the thing comes to the hand. See one.js.
import { money, flag, picture, overline, seller } from './list.js';
export const OPENING = "Opening the shop. It'll be in your hand in a moment.";
export const LOOK = 'Look around first';

const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };

/* close() is told when they would rather look round; asks(p) says whether the ticket will ask about the parcel too */
export function earlyCard({ close, asks = () => null }) {
  const root = document.documentElement, held = () => document.getElementById('ticket');
  let box = null, shown = '', hush = 0;
  const said = el('p', 'unseen'); said.setAttribute('aria-live', 'polite'); document.body.append(said); // there before anything is said
  const say = text => { clearTimeout(hush); said.textContent = ''; if (text) hush = setTimeout(() => { said.textContent = text; hush = setTimeout(() => { said.textContent = ''; }, 3000); }, 100); };
  const focused = () => box && box.contains(document.activeElement) ? document.activeElement : null;
  const same = (where, was) => (where.querySelector('.' + was.className) || where.querySelector('.buy'))?.focus({ preventScroll: true });
  // takes the card away. Gives back what had the focus in it
  function drop() {
    if (!box) return null; const was = focused(); box.remove(); box = null; shown = ''; say(''); root.classList.remove('early'); return was;
  }
  function show(p) {
    if (shown === p.id) return;
    let asking = false; try { asking = !!asks(p); } catch (e) { console.error(e); }
    const slip = el('div', asking ? 'asking' : ''); slip.id = 'slip';
    const over = overline(p); if (over) slip.append(el('p', 'from', over));
    const line = el('p', 'line'); line.append(el('strong', 'cost', money(p))); if (flag(p)) line.append(el('span', 'flag', flag(p)));
    const buy = el('a', 'buy', 'Buy it on eBay'); buy.href = p.url; buy.target = '_blank'; buy.rel = 'noopener';
    const back = el('button', 'back', LOOK); back.type = 'button'; back.addEventListener('click', () => close());
    const row = el('div', 'row'), wait = el('p', 'soon', OPENING); row.append(back);
    slip.append(el('h2', '', p.title), line);
    const sold = seller(); if (sold) slip.append(el('p', 'sold', sold));
    slip.append(buy);
    // the line stands where the ticket has Keep an eye, so that Buy is at the same height on both
    if (held()?.querySelector('.watch') || held()?.querySelector('.tsend')) { slip.append(wait); if (asking) slip.append(el('div', 'pguess')); } // keep.js takes it off where nothing can be kept
    else row.append(wait);
    slip.append(row);
    const pic = el('div', 'pic'), im = picture(p); im.fetchPriority = 'high'; pic.append(im);
    const next = el('div'); next.id = 'early'; next.setAttribute('role', 'region'); next.setAttribute('aria-label', 'The item from your link'); next.append(pic, slip);
    const was = focused();
    if (box) box.remove(); box = next; shown = p.id;
    const first = document.querySelector('header'); if (first) first.before(box); else document.body.append(box); // early in the order of Tab; nobody's focus is taken
    root.classList.add('early'); if (was) same(box, was);
    say([p.title, money(p), flag(p), OPENING].filter(Boolean).join('. ').replace('..', '.'));
  }
  // the picture stays where it is while the lights of the shop come up behind it, or there is a moment with nothing there
  function linger(pic) {
    if (pic?.complete === false) return; // still on its way: if it then failed, its paper stand-in would be left behind for good
    const r = pic?.getBoundingClientRect?.(); if (!r?.width) return;
    Object.assign(pic.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); pic.classList.add('parting'); document.body.append(pic); setTimeout(() => pic.remove(), 800);
  }
  // the shop has put it in their hand: its ticket is here at once, without swinging in
  function took() {
    if (!box) return; const t = held(), up = t?.classList.contains('up'); if (up) { t.classList.add('settled'); linger(box.querySelector('.pic')?.firstElementChild); }
    const was = drop(); if (was && up) same(t, was);
  }
  addEventListener('keydown', e => { if (box && !box.inert && e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) { e.preventDefault(); close(); } });
  return { show, drop, took };
}
