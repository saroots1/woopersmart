// Holds what somebody is reading in the list still while the page around it changes shape.
const stockEl = document.getElementById('stock');
export function reading() { // the first thing in the list that is properly on screen, or nothing if they are not down there
  if (stockEl.getBoundingClientRect().top > innerHeight * .6) return null;
  for (const el of document.querySelectorAll('#stock h2,#stock h3,#stock .shelf li:not(.fill),footer p')) { const r = el.getBoundingClientRect(); if (r.height && r.bottom > 70) return { el, top: r.top }; }
  return null;
}
export function keep(spot) { if (!spot?.el.isConnected) return; const d = spot.el.getBoundingClientRect().top - spot.top; if (Math.abs(d) > .5) scrollTo({ top: scrollY + d, behavior: 'instant' }); }
export function quietly(change) { // run a layout change without the browser also trying to help
  const s = document.documentElement.style; s.overflowAnchor = 'none'; change(); requestAnimationFrame(() => requestAnimationFrame(() => { s.overflowAnchor = ''; }));
}
// Pages without the 3D walk only have the list to look after.
export function holdListOnResize() { let spot = null, until = 0, t; const look = () => { if (performance.now() > until) spot = reading(); }; addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(look, 60); }, { passive: true }); addEventListener('resize', () => { until = performance.now() + 450; quietly(() => keep(spot)); setTimeout(() => quietly(() => keep(spot)), 200); }); look(); }
