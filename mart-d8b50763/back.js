// The phone's Back puts down what is in the hand instead of leaving the shop. One history entry stands for "something is out" and
// the address stays as it is. Every other way of putting it back uses the entry up, or a Back would be for nothing.
let hear = null; // listened for at import, ahead of the book's and the pond's: they must not hear our own going back
if (typeof addEventListener === 'function') addEventListener('popstate', e => hear?.(e));

export function backButton({ busy = () => false } = {}) {
  let holding = () => false, put = () => {};
  let was = false; // something was out when last looked
  let open = false; // our entry is under the visitor's feet
  let going = false; // we have asked to go back and are not there yet
  let want = false, next = null, href = ''; // what else to do once we are, and the address of our entry
  let place = 0; // how far down they were when the page was reloaded on our entry
  const ours = () => !!history.state?.mart;
  function enter() {
    if (open || going) return;
    history.scrollRestoration = 'manual'; // the page under our entry must not jump when Back reaches it
    // ours is not: from a link followed with something in the hand, Back comes to it, and the browser puts them back where they were
    history.pushState({ mart: 1 }, ''); history.scrollRestoration = 'auto'; open = true; href = location.href;
  }
  // a moment later: the pond may take the entry over, or another thing may be out at once, and then there is nothing to use up
  const leave = () => setTimeout(() => { if (!open || going || was || !ours()) return; going = true; href = location.href; history.back(); });
  const calm = () => setTimeout(() => { if (!open && !going && !ours() && !busy()) history.scrollRestoration = 'auto'; }, 400);
  // the book and the pond have entries of their own: theirs takes the place of ours. still(): is it wanted by the time we can
  function over(state, url, still = () => true) {
    if (going) { next = () => { if (still()) { over(state, url); history.scrollRestoration = 'manual'; } else calm(); }; return; } // a push now would be undone by the going back
    history[ours() ? 'replaceState' : 'pushState'](state, '', url); open = want = false;
  }
  // quiet: it came to the hand by a link, and Back leaves as it always has
  function sync(quiet) {
    const is = !!holding(); if (is === was) return; was = is;
    if (!is) { want = false; leave(); } else if (!quiet) { if (going) want = true; else enter(); }
  }
  hear = e => {
    if (going) { // our own
      going = open = false; e.stopImmediatePropagation();
      if (place && scrollY < 10) scrollTo({ top: place, behavior: 'instant' });
      place = 0;
      if (location.search !== new URL(href).search) history.replaceState(history.state, '', href); // the parcel tidied the address meanwhile
      if (next) { const then = next; next = null; want = false; then(); }
      else if (want) { want = false; setTimeout(() => { if (was) enter(); else calm(); }); } // not in here: WebKit would then take them to the top
      else calm();
    } else if (ours()) { // Forward, or Back from a link followed with something out: it goes back, and we go on past our entry
      open = true; href = location.href; if (was) { was = false; put(true); } leave();
    } else if (open) { // Back. A link to another part of the page changes the address, and is no Back
      open = false; if (location.href === href && was) { was = false; put(); } calm();
    }
  };
  // a reload, or coming back from elsewhere, can land on our entry with empty hands
  if (ours()) { open = true; href = location.href; place = history.state.y || 0; addEventListener('load', leave, { once: true }); }
  // WebKit does not keep the place over a reload for an entry like ours, so it is noted too
  addEventListener('pagehide', () => { if (ours()) history.replaceState({ mart: 1, y: scrollY }, ''); });
  addEventListener('pageshow', e => { if (e.persisted) going = false; }); // what we had asked for is not coming any more

  // a plain press of a link to this very page that nothing else answers. Heard last, on the window
  function followed(e) {
    if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const a = e.target?.closest?.('a[href]'); if (!a || a.target === '_blank') return;
    const url = a.href, hash = url.indexOf('#'); if (hash < 0 || url.slice(0, hash) !== location.href.split('#')[0]) return;
    if (going) { e.preventDefault(); next = () => setTimeout(() => { history.scrollRestoration = 'auto'; location.assign(url); }); } // the going back would undo it
    else if (!open) { if (!busy()) history.scrollRestoration = 'auto'; } // just after a put: Back from there is to find this place again
    else if (url === location.href) { e.preventDefault(); document.getElementById(url.slice(hash + 1))?.scrollIntoView({ behavior: 'instant' }); } // it would write over our entry
  }

  // isOut(): is something in the hand or on its way there. putDown(stay) does what "Put it back" does, stay: where they are
  // Call it after the shop's own listeners are on, so that these hear what they have done
  function hand(isOut, putDown) {
    holding = isOut; put = putDown;
    for (const t of ['pointerup', 'click', 'keydown']) addEventListener(t, () => sync());
    addEventListener('click', followed);
    document.addEventListener('mart:down', () => sync());
    document.addEventListener('mart:take', e => sync(!e.detail?.from && !e.detail?.chosen));
  }
  return { hand, sync, over };
}
