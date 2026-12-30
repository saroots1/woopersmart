// The way in and out of the pop-up book: the frame it lives in, the Back button, focus, and what happens when it will not load.
// The 3D shop hangs its own opening on this (door.shop). Without it, or with reduced motion, the book simply opens over the page.
const SRC = new URL('book/index.html', import.meta.url).href, root = document.documentElement;
/* shared with the way out the back (outback.js): the page behind a frame keeps still and out of reach, and how such a frame is made */
const rest = own => [...document.body.children].filter(e => e !== own && !/^(SCRIPT|NOSCRIPT)$/.test(e.tagName));
export const lock = own => { root.classList.add('inbook'); for (const e of rest(own)) if (!e.inert) { e.inert = true; e.dataset.bookInert = 1; } };
export const unlock = own => { root.classList.remove('inbook'); for (const e of rest(own)) if (e.dataset.bookInert) { e.inert = false; delete e.dataset.bookInert; } };
export function framed(id, title, src, fail) { // a page that does not say it is hosted has not loaded
  const f = document.createElement('iframe'); f.id = id; f.title = title; f.setAttribute('aria-hidden', 'true'); f.inert = true; f.tabIndex = -1; f.src = src;
  f.addEventListener('load', () => { let there = false; try { there = f.contentDocument.documentElement.classList.contains('hosted'); } catch { } if (!there) fail(); }); document.body.append(f); return f;
}
export const door = {
  api: null, frame: null, shop: null, wanted: false, inside: false, broken: false, from: null, onready: [],
  /* somebody followed a link to #book, or reloaded inside it. Leave a clean page behind it, so that Back and the button both have somewhere to go */
  linked: location.hash === '#book', arrive() { if (!this.linked) return; this.linked = false; if (location.hash !== '#book') return; history.replaceState(null, '', location.pathname + location.search); this.open(null); },
  load() { // nothing is fetched until somebody comes near
    if (this.frame || this.broken) return; this.frame = framed('book', 'The pop-up book', SRC, () => this.fail()); this.timer = setTimeout(() => { if (!this.api) this.fail(); }, 20000);
  },
  fail() { console.warn('the pop-up book did not load'); clearTimeout(this.timer); this.broken = true; this.api = null; this.frame?.remove(); this.frame = null; root.classList.add('nobook'); this.shop?.broken(); if (this.wanted) { this.wanted = false; root.classList.remove('opening'); unlock(this.frame); if (history.state?.book) history.back(); document.getElementById('stock').scrollIntoView({ behavior: 'instant' }); } },
  push(state, url) { history.pushState(state, '', url); }, // app.js may hand over an entry of its own instead, see back.js
  open(from, quiet) { if (this.wanted || this.broken) return; this.away?.(); /* the pond, if Back or Forward came straight from it */ this.wanted = true; this.from = from || null; history.scrollRestoration = 'manual'; /* the page may change shape while the book is open: the shop puts itself back */ if (!quiet) { this.push({ book: 1 }, '#book', () => this.wanted); history.scrollRestoration = 'manual'; } this.load(); if (this.shop) this.shop.open(); else { this.show(); this.lock(); if (this.api) this.enter(); } },
  show() { const f = this.frame; if (!f) return; f.style.visibility = 'visible'; if (!this.shop) f.style.opacity = 1; },
  lock() { lock(this.frame); },
  enter() { const f = this.frame; this.inside = true; f.inert = false; f.removeAttribute('aria-hidden'); f.style.opacity = 1; f.style.visibility = 'visible'; f.style.pointerEvents = 'auto'; this.lock(); f.contentWindow.focus(); this.api.enter(this.keys); },
  ask() { if (!this.wanted) return; if (history.state?.book) history.back(); else this.leave(); }, // Escape and the button go through history too, so Back never opens it again
  leave() {
    if (!this.wanted) return; this.wanted = false; const f = this.frame, was = this.inside; this.inside = false; if (f) { f.inert = true; f.setAttribute('aria-hidden', 'true'); f.style.pointerEvents = 'none'; }
    unlock(f); const page = was && this.api ? this.api.leave() : null;
    if (this.shop) this.shop.close(was, page); else this.hide(); const b = this.from; this.from = null; if (b?.isConnected) b.focus({ preventScroll: true }); setTimeout(() => { if (!this.wanted) history.scrollRestoration = 'auto'; }, 400);
  },
  hide() { const f = this.frame; if (f) { f.style.opacity = 0; f.style.visibility = 'hidden'; } },
};
window.martBook = { ready(api) { clearTimeout(door.timer); door.api = api; for (const f of door.onready) f(api); if (door.wanted && !door.shop) door.enter(); }, close() { door.ask(); } };
addEventListener('popstate', () => { if (history.state?.book) door.open(null, true); else door.leave(); });
document.addEventListener('click', e => { const b = e.target.closest?.('[data-book]'); if (b) { e.preventDefault(); door.keys = e.detail === 0; door.open(b); } });
