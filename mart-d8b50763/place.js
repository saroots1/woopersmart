// Holds what somebody is reading in the list still while the page around it changes shape.
const stockEl = document.getElementById('stock');
export function reading(not) { // the first thing in the list that is properly on screen, or nothing if they are not down there
  if (stockEl.getBoundingClientRect().top > innerHeight * .6) return null;
  for (const el of document.querySelectorAll('#stock h2,#stock h3,#stock .shelf li:not(.fill),footer p')) { if (not && el.closest(not)) continue; const r = el.getBoundingClientRect(); if (r.height && r.bottom > 70) return { el, top: r.top }; }
  return null;
}
export function keep(spot) { if (!spot?.el.isConnected || !spot.el.getClientRects().length) return; /* a shelf put away measures 0 */ const d = spot.el.getBoundingClientRect().top - spot.top; if (Math.abs(d) > .5) scrollTo({ top: scrollY + d, behavior: 'instant' }); }
export function quietly(change) { // run a layout change without the browser also trying to help
  const s = document.documentElement.style; s.overflowAnchor = 'none'; change(); requestAnimationFrame(() => requestAnimationFrame(() => { s.overflowAnchor = ''; }));
}
// A change that takes things out above the shelves. A card that was pressed stays under the finger. Otherwise what is being read stays, or, if that is what goes, something that does not.
export function holdOver(change, card) { const spot = card ? { el: card, top: card.getBoundingClientRect().top } : reading(), other = card ? null : reading('#watched'); quietly(() => { change(); keep(spot?.el.isConnected ? spot : other); }); }
// Pages without the 3D walk only have the list to look after.
export function holdListOnResize() { let spot = null, until = 0, t; const look = () => { if (performance.now() > until) spot = reading(); }; addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(look, 60); }, { passive: true }); addEventListener('resize', () => { until = performance.now() + 450; quietly(() => keep(spot)); setTimeout(() => quietly(() => keep(spot)), 200); }); look(); }
