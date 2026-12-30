// Which thing the shop picks for a day. The same shelves give everybody the same answer, whatever their clock's zone.
// Python is to work out the same one day, so the mixing is in whole 32-bit numbers only.
export const START = 20788; // 2026-12-01, where the walk through the days begins

let melbourne = null;
try { melbourne = new Intl.DateTimeFormat('en-US', { timeZone: 'Australia/Melbourne', year: 'numeric', month: 'numeric', day: 'numeric' }); } catch { }

/* the calendar day in Melbourne as whole days since 1970; where the zone is not known, the visitor's own date */
export function dayOf(date) {
  let y, m, d;
  try { const p = {}; for (const x of melbourne.formatToParts(date)) p[x.type] = +x.value; ({ year: y, month: m, day: d } = p); } catch { }
  if (!y) { y = date.getFullYear(); m = date.getMonth() + 1; d = date.getDate(); }
  return Date.UTC(y, m - 1, d) / 864e5;
}

// eBay renumbers what is listed again, so a thing is known by its title
export const key = title => String(title || '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
export function num(text) { let h = 0x811c9dc5; for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 0x01000193) >>> 0; return h; }
export function score(n, day, salt) {
  let h = (n ^ Math.imul(day, 0x9e3779b1) ^ num(salt)) >>> 0;
  h = Math.imul(h ^ h >>> 16, 0x85ebca6b) >>> 0; h = Math.imul(h ^ h >>> 13, 0xc2b2ae35) >>> 0;
  return (h ^ h >>> 16) >>> 0;
}

/* day -> thing. The highest score wins, but not what won in the last k days, so when some other thing sells, today's answer nearly
   always stays (counting days round the shelves would move it every time). `barred(day)` may name one key that must not win that day */
export function picker(things, salt, barred = () => null) {
  const by = new Map(); // one per title; which of two look-alikes must not depend on their order
  for (const t of things) { const k = key(t.title), was = by.get(k); if (!was || String(t.id) < String(was.t.id)) by.set(k, { t, k, n: num(k) }); }
  const all = [...by.values()], most = all.length < 2 ? 0 : Math.min(6, Math.max(1, Math.floor(all.length / 2)));
  const won = new Map(); let recent = [], next = START;
  const one = (day, out) => {
    const no = barred(day); let best = null, high = -1;
    for (const skip of [out, []]) { // with next to nothing to choose from, a repeat beats no answer
      for (const c of all) { if (c.k === no || skip.includes(c.k)) continue; const s = score(c.n, day, salt); if (s > high || s === high && c.k < best.k) { best = c; high = s; } }
      if (best) return best;
    }
    return null;
  };
  return day => {
    if (day < START) return one(day, [])?.t ?? null;
    for (; next <= day; next++) { const w = one(next, recent); won.set(next, w); if (w) recent = [...recent, w.k].slice(-most || recent.length + 1); }
    return won.get(day)?.t ?? null;
  };
}
export const choose = (things, day, salt, barred) => picker(things, salt, barred)(day);
