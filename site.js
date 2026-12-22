(() => {
  const $ = s => document.querySelector(s), grid = $('#grid'), cards = [...grid.children], chips = [...document.querySelectorAll('.chip')];
  let cat = 'all';
  document.querySelectorAll('.tools, .chips').forEach(e => { e.hidden = false; });
  // A stock badge is only worth showing while the page is fresh.
  if (Date.now() - Date.parse(document.documentElement.dataset.at) > 48 * 36e5) document.querySelectorAll('[data-stock]').forEach(b => b.remove());
  const words = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const text = new Map(cards.map(c => [c, words(c.querySelector('.name').textContent + (c.dataset.cat === 'pokemon' ? ' pokemon' : ''))]));
  const apply = () => {
    const q = words($('#q').value).split(/\s+/).filter(Boolean);
    let n = 0;
    for (const c of cards) {
      const on = (cat === 'all' || c.dataset.cat === cat) && q.every(w => text.get(c).includes(w));
      c.hidden = !on; n += on;
    }
    $('#none').hidden = n > 0;
    $('#say').textContent = n + (n === 1 ? ' item' : ' items');
  };
  chips.forEach(b => b.addEventListener('click', () => {
    cat = b.dataset.f;
    chips.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    apply();
  }));
  $('#q').addEventListener('input', apply);
  $('#sort').addEventListener('change', e => {
    const d = { up: 1, down: -1 }[e.target.value];
    grid.append(...(d ? [...cards].sort((a, b) => d * (a.dataset.price - b.dataset.price)) : cards));
  });
})();
