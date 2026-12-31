// The sheet a "Share it wrapped" link opens: one thing in brown paper, pulled off in three goes. Fetched only for such a link,
// see wrapped.js, with the paper itself, parcelOn of wrap.js. It is no game: nothing is guessed, kept or counted.
import { money, flag } from './list.js';
import { num } from './today.js';
const base = '', PULLS = 3, WAIT = 3000; // WAIT: how long a pull waits for the picture before the paper tears without it
export const HEADING = 'Something from our shelves, in brown paper';
export const PULL = 'Pull some paper off';
export const FINE = 'Just for a look. Opening it buys nothing.';
export const STATE = ['A parcel in brown paper, with one small piece torn off.', 'More of the paper is off.', 'Most of the paper is off.', 'The paper is off.'];

const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };

/* `draw` is parcelOn. onClose(true) when they asked to see the thing in the shop */
export function openParcel({ p, code, draw, walking, onClose, reduced = matchMedia('(prefers-reduced-motion: reduce)').matches }) {
  const sheet = el('dialog', 'psheet wrapped'), form = el('form'), head = el('div', 'phead'), h2 = el('h2', '', HEADING), shut = el('button', 'shut', 'Close');
  h2.id = 'wrapped-title'; sheet.setAttribute('aria-labelledby', 'wrapped-title'); shut.type = 'button';
  const look = el('div', 'plook'), room = el('div', 'proom'), said = el('p', 'unseen'), pile = el('div', 'pile'), end = el('div', 'pend'), go = el('button', 'go pull', PULL);
  said.setAttribute('aria-live', 'polite'); said.textContent = STATE[0]; go.type = 'button'; end.hidden = true;
  head.append(h2, shut); look.append(room, said); pile.append(end, go, el('p', 'pfine', FINE)); form.append(head, look, pile); sheet.append(form); document.body.append(sheet);

  // the seed is the code, so one link always tears the same way
  const src = p.kind === 'box' && p.front || p.cut, seed = num(code);
  let canvas = null, paper = null, pulls = 0, got = !src.src || typeof Image === 'undefined', timer = 0, fresh = false, shop = false;
  function hang(thing) {
    const c = el('canvas'); c.setAttribute('aria-hidden', 'true'); c.addEventListener('click', pull);
    if (canvas) canvas.replaceWith(c); else room.append(c);
    canvas = c; paper = draw(c, thing, seed, PULLS, reduced);
  }
  const paint = moving => { paper.size(); paper.to(Math.min(PULLS, pulls + 1), pulls >= PULLS, moving); };
  // a picture that does not come: a parcel with the same shape and only its colour inside, on which the paper can still be seen to tear
  function without() { if (got) return; got = true; paper.stop(); hang({ cut: { src: '', w: src.w, h: src.h }, palette: p.palette }); paint(false); }
  function pull() {
    if (pulls >= PULLS) return; pulls++; said.textContent = STATE[pulls];
    if (!got && !timer) timer = setTimeout(without, WAIT);
    if (pulls < PULLS) return paint(true);
    // only now is it named
    const title = el('h3', '', p.title), line = el('p', 'line'), buy = el('a', 'buy', 'See it on eBay'), back = el('button', 'pback', 'Back to the shop');
    title.setAttribute('tabindex', '-1'); line.append(el('strong', 'cost', money(p))); if (flag(p)) line.append(el('span', 'flag', flag(p)));
    buy.href = p.url; buy.target = '_blank'; buy.rel = 'noopener'; back.type = 'button'; back.addEventListener('click', () => sheet.close());
    end.append(title, line, buy);
    if (walking()) { const see = el('button', 'psendgo', 'See it in the shop'); see.type = 'button'; see.addEventListener('click', () => { shop = true; sheet.close(); }); end.append(see); }
    end.append(back); end.hidden = false; go.remove(); form.className = 'pdone'; pile.scrollTop = 0;
    paint(true); title.focus({ preventScroll: true });
    fresh = true; setTimeout(() => { fresh = false; }, 500); // a second tap meant for the paper must not open eBay
  }
  go.addEventListener('click', pull);
  end.addEventListener('click', e => { if (fresh) { e.preventDefault(); e.stopPropagation(); } }, true);
  shut.addEventListener('click', () => sheet.close());
  sheet.addEventListener('keydown', e => e.stopPropagation()); // nothing in the shop answers a key pressed in here
  const resize = () => paper.size();
  sheet.addEventListener('close', () => { clearTimeout(timer); paper.stop(); removeEventListener('resize', resize); sheet.remove(); onClose(shop); });
  addEventListener('resize', resize);
  sheet.showModal(); hang(p); paint(false); go.focus({ preventScroll: true });
  if (!got) { const probe = new Image(); probe.onload = probe.onerror = () => { got = true; }; probe.src = base + src.src; }
  return sheet;
}
