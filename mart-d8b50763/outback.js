// The way out the back to The Pond: the same kind of frame as the pop-up book (door.js), fetched only when somebody asks
// for it and taken away again when they come back in, because a phone cannot hold two live WebGL pages for long.
import { door, lock, unlock, framed } from './door.js';
const SRC = new URL('pond/index.html', import.meta.url).href, root = document.documentElement;
export const outback = {
  api: null, frame: null, wanted: false, broken: false, leaving: false, from: null,
  /* somebody followed a link to #pond, or reloaded inside it. Leave a clean page behind it, as the book does */
  linked: location.hash === '#pond', arrive() { if (!this.linked) return; this.linked = false; if (location.hash !== '#pond') return; history.replaceState(null, '', location.pathname + location.search); this.open(null); },
  open(from, quiet) {
    if (this.wanted || this.broken || door.wanted || root.classList.contains('nopond')) return;
    document.dispatchEvent(new CustomEvent('mart:down')); // whatever is in the hand goes back first
    this.wanted = door.pond = true; this.leaving = false; this.from = from || null; history.scrollRestoration = 'manual';
    if (!quiet) { door.push({ pond: 1 }, '#pond', () => this.wanted); history.scrollRestoration = 'manual'; }
    const f = this.frame = framed('outback', 'The Pond out the back', SRC, () => this.fail()); this.timer = setTimeout(() => { if (!this.api) this.fail(); }, 20000);
    lock(f); f.inert = false; f.removeAttribute('aria-hidden'); f.tabIndex = 0; // in front of them at once
  },
  ready(api) { if (!this.wanted) return; clearTimeout(this.timer); this.api = api; this.frame.contentWindow.focus(); api.enter(); },
  ask() { if (!this.wanted || this.leaving) return; if (history.state?.pond) { this.leaving = true; history.back(); } else this.leave(); }, // through history, so Back never opens it again
  leave() {
    if (!this.wanted) return; this.wanted = door.pond = this.leaving = false; clearTimeout(this.timer); const f = this.frame; this.frame = this.api = null;
    try { f.contentWindow.POND.context.getExtension('WEBGL_lose_context').loseContext(); } catch { } // hand the graphics back now, not whenever the browser gets round to it
    f.remove(); unlock(null); const b = this.from; this.from = null; if (b?.isConnected) b.focus({ preventScroll: true });
    door.afterPond?.(); setTimeout(() => { if (!this.wanted && !door.wanted) history.scrollRestoration = 'auto'; }, 400);
  },
  fail() { if (!this.wanted) return; console.warn('the pond did not load'); this.broken = true; root.classList.add('nopond'); const back = history.state?.pond && !this.leaving; this.leave(); if (back) history.back(); },
};
door.away = () => outback.leave();
window.martPond = { ready(api) { outback.ready(api); }, close() { outback.ask(); } };
addEventListener('popstate', () => { if (history.state?.pond) outback.open(null, true); else outback.leave(); });
addEventListener('hashchange', () => { if (location.hash === '#pond' && !history.state) { outback.linked = true; outback.arrive(); } }); // the address typed or bookmarked while the shop is open
addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented) outback.ask(); });
document.addEventListener('click', e => { const b = e.target.closest?.('[data-pond]'); if (b) { e.preventDefault(); outback.open(b); } });
