// A wish list: what somebody keeps an eye on, sent to whoever is buying as one link, and shown to whoever opens it. Nothing of it is kept or sent anywhere else.
// Where the 3D walk is, a page opened with the link stays in front of the shop, with the wished things in its window.
import { money, flag } from './list.js';
import { titleCode } from './fresh.js';
import { pass } from './one.js';
const MOST = 12, ALL = 30, base = '';
export const TITLE = "My wish list from Wooper's Mart";
export const MINE = "Things I'm keeping an eye on at Wooper's Mart";
// under an opened list: a press marks it all in this browser, for whoever sent it to themselves
export const keepThem = n => `Keep an eye on ${n === 1 ? 'this' : 'these'}`;
export const keeping = n => `You're keeping an eye on ${n === 1 ? 'this' : 'all of these'}.`;
export const noRoom = (left, n) => `Your list is full, so ${n === 1 ? 'this is' : `${left} of these ${left === 1 ? 'is' : 'are'}`} not on it.`;
export const UNSAVED = 'This browser would not save that.';
export const CAME = 'These came with the link you opened. Prices are what they cost now.';
export const NONE = 'What was on this wish list is not on the shelves right now. Here is what is.';
export const SEE = 'See the wish list you opened';
export const seeAll = n => `See all ${n} on the wish list`;
export const headline = n => `Somebody's ${n === 1 ? 'wish is' : 'wishes are'} in our window.`;
export const missing = n => `${n} more ${n === 1 ? 'is' : 'are'} not on the shelves right now.`;
export const sendWords = n => `Send my wish list (${n} ${n === 1 ? 'thing' : 'things'})`;
// codes of the titles, for eBay gives a thing a new number when it lists it again
export const wishLink = (at, codes) => at.origin + at.pathname + '#wish-' + codes.join('.');
// the address is anybody's: only what could be a code is read, and none of it is ever shown
export const wished = hash => hash.startsWith('#wish-') ? [...new Set(hash.slice(6).split('.').filter(c => /^[0-9a-z]{1,7}$/.test(c)))].slice(0, ALL) : [];

const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };

export function wishList({ stock, hold = f => f() }) {
  let codes = [], every = [], row = null, button = null, box = null, line = null, sharing = false, hush = 0;
  let have = null, under = null; // the codes of what is marked here, once keep.js has said, and what stands under an opened list
  let hung = [], unhang = null; // what stands in the window for this visit, and how the page is put back without it
  const walking = () => { const c = document.documentElement?.classList; return !!c?.contains('gl') && !c.contains('still') && !matchMedia('(prefers-reduced-motion: reduce)').matches; };
  const said = el('p', 'unseen'); said.setAttribute('aria-live', 'polite'); document.body.append(said); // for screen readers
  const say = text => { clearTimeout(hush); said.textContent = ''; hush = setTimeout(() => { said.textContent = text; hush = setTimeout(() => { said.textContent = ''; }, 2000); }, 100); };
  const note = e => { row.querySelector('.note')?.remove(); row.append(e); return e; };

  async function send(title, list) {
    if (sharing || !list.length) return; // the share sheet is still up
    const url = wishLink(location, list); let left; sharing = true;
    try { left = await pass(navigator, title, url); } finally { sharing = false; }
    if (left === 'copied') { const n = note(el('p', 'note', 'Link copied')); n.setAttribute('aria-hidden', 'true'); say('Link copied'); setTimeout(() => n.remove(), 2000); }
    if (left === 'show') { const f = note(el('input', 'note')); f.readOnly = true; f.value = url; f.setAttribute('aria-label', 'Link to copy'); f.addEventListener('blur', () => setTimeout(() => f.remove())); f.focus({ preventScroll: true }); f.select(); }
  }

  // the sender's own look: the window is only dressed when a page is opened, and an address that differs only after the # opens nothing.
  // So the link goes with a few letters more, and Back is then a real way back to the page as they left it
  function look() { location.assign(wishLink(location, codes).replace('#', location.search === '?window' ? '?window=2#' : '?window#')); }

  // the marked things that are on the shelves, newest marked first: keep.js says, each time it looks. `card` is what was pressed
  function marked(things, card) {
    every = [...new Set(things.map(p => titleCode(p.title)).filter(Boolean))].slice(0, ALL); codes = every.slice(0, MOST);
    have = new Set(every); draw('', card); // the list has changed, so what was said about it may not hold
    const text = codes.length ? sendWords(codes.length) : '';
    if (!row) {
      const ways = document.querySelector('#stock .ways'); if (!text || !ways) return;
      row = el('p', 'sub aswish'); row.hidden = true; button = el('button'); button.type = 'button'; button.addEventListener('click', () => send(TITLE, codes)); row.append(button); ways.append(row);
      if (walking()) { const peek = el('button', 'peek', 'See it in our window'); peek.type = 'button'; peek.addEventListener('click', look); row.append(peek); }
      const own = el('button', 'own', 'Send it to yourself'); own.type = 'button'; own.addEventListener('click', () => send(MINE, every)); row.append(own);
    }
    if ((row.hidden ? '' : button.textContent) === text) return;
    hold(() => { row.hidden = !text; if (text) button.textContent = text; }, card); // it is above the shelves: nothing being read may move
  }

  // by title, as the link goes: of two listings under one title either counts
  const unmarked = () => under.got.filter(p => !have.has(titleCode(p.title)));

  // under an opened list: the button while something on it is not marked, and `why` if a press could not mark it all
  function draw(why, card) {
    if (!under) return;
    const { got, at, press, told } = under, left = unmarked().length, text = !left ? keeping(got.length) : why;
    if (press.hidden === !left && told.textContent === text) return;
    const change = () => { press.hidden = !left; told.textContent = text; if (text) at.append(told); else told.remove(); };
    if (under.shown) hold(change, card); else change();
  }

  // keep.js does the marking and then says what is marked: only that is claimed
  function keepAll() {
    const { got, at, told } = under, want = unmarked(); if (!want.length) return;
    const detail = { ids: want.map(p => p.id), at, full: false }; document.dispatchEvent(new CustomEvent('mart:keep', { detail }));
    const left = unmarked().length, why = !left ? '' : detail.full ? noRoom(left, got.length) : UNSAVED;
    draw(why, at); if (left) say(why); else told.focus({ preventScroll: true });
  }

  // the section for whoever opened the link, in place of one from an earlier link
  function show(list) {
    const got = list.map(c => stock.find(p => titleCode(p.title) === c)).filter(Boolean), gone = list.length - got.length;
    const s = el('section', 'watched wish'), h = el('h3', '', 'A wish list'); s.id = 'wish'; h.setAttribute('tabindex', '-1'); s.append(h); under = null;
    if (got.length) {
      const ul = el('ul'); s.append(el('p', 'kept', CAME), ul);
      for (const p of got) {
        const li = el('li'), pic = el('span', 'thumb'), words = el('div'), im = el('img'); im.alt = ''; im.addEventListener('error', () => im.remove(), { once: true }); im.src = base + p.cut.src; pic.append(im);
        const name = el('a', 'nm', p.title); name.href = p.url; name.target = '_blank'; name.rel = 'noopener';
        const line = el('p'); line.append(el('strong', '', money(p))); if (flag(p)) line.append(' ', el('em', '', flag(p)));
        words.append(name, line); li.append(pic, words); ul.append(li);
      }
      if (have) { // never told where nothing can be kept, see keep.js
        const at = el('div', 'akeep'), press = el('button', '', keepThem(got.length)), told = el('p'); press.type = 'button'; press.addEventListener('click', keepAll); told.setAttribute('tabindex', '-1'); at.append(press); s.append(at);
        under = { got, at, press, told, shown: false }; draw('');
      }
      if (gone) s.append(el('p', 'more', missing(gone)));
    } else s.append(el('p', 'more', NONE));
    hold(() => {
      box?.remove(); (document.getElementById('watched') || document.querySelector('#stock .ways') || document.getElementById('shelves')).before(s); box = s; if (under) under.shown = true;
      const gone = document.querySelector('#stock .gone'); if (gone) gone.hidden = true; // about an earlier link: one.js shows it again when it has to
    });
    return { s, h, got, words: got.length ? CAME : NONE };
  }

  // the first three of them go in the window, and the first words say so
  function hang(got) {
    const h1 = document.querySelector('#hello h1'), was = h1?.textContent, from = scrollY; let walked = from > 10;
    hung = got.slice(0, 3).map(p => p.id); if (h1) h1.textContent = headline(hung.length);
    addEventListener('scroll', () => { walked ||= Math.abs(scrollY - from) > 10; }, { passive: true });
    unhang = () => { if (h1) h1.textContent = was; if (line) line.textContent = SEE; if (!walked) box.scrollIntoView({ behavior: 'instant' }); };
  }
  // the 3D shop could not start, or stopped: whoever has not moved is brought to the list, as where there never was one
  function plain() { const back = unhang; unhang = null; hung = []; back?.(); }

  // a press of the line in the first view: the address stays, so that a reload still shows the list. Opened in a new tab it goes by the href
  function go(e) {
    if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); box.scrollIntoView({ behavior: 'instant' }); box.querySelector('h3').focus({ preventScroll: true });
  }

  // `here`: the address changed under somebody who is already on the page
  function open(here) {
    const list = wished(location.hash); if (!list.length || !stock.length) return; // an empty shop has its own sentence
    if (here) document.dispatchEvent(new CustomEvent('mart:down')); // whatever is in the hand goes back first
    const moved = !here && scrollY > 10, { s, h, got, words } = show(list); // somebody already looking round is left where they are
    if (!here && got.length && walking()) hang(got);
    // the section is far below the 3D walk: whoever arrived with the link is told so in the first view, in place of any other news
    if (!here) { line = document.querySelector('#hello .news'); if (line) { line.textContent = hung.length && got.length > 3 ? seeAll(got.length) : SEE; line.hidden = false; line.addEventListener('click', go); } }
    else if (line) line.textContent = SEE; // a later link: the count was the first one's
    line?.setAttribute('href', '#wish-' + list.join('.')); // not #wish alone: in a new tab that would be a page without the list
    if (!moved && (here || !hung.length)) s.scrollIntoView({ behavior: 'instant' });
    if (here) h.focus({ preventScroll: true }); else say('A wish list. ' + words);
  }
  // coming back out of the pop-up book or the pond is no new wish
  addEventListener('hashchange', e => { if (!['#book', '#pond'].includes(new URL(e.oldURL).hash)) open(true); });

  return { marked, arrive: () => open(false), hung: () => hung, plain };
}
