// What has come in since somebody was last here. The list of what the page showed is kept in the visitor's own browser; nothing is sent anywhere.
const KEY = 'mart-seen', VISIT = 2 * 3600e3; // a reload inside two hours is the same visit
export const shelf = () => { try { return localStorage; } catch { return null; } };
// eBay gives a thing a new number when it is listed again, so its title and its picture count as much as its number. A second listing under a title or picture
// that still stands counts as seen too: better to miss one than to call an old thing new. mark.svg stands in for a photo that failed, so it says nothing.
const short = s => { let h = 0; for (const c of s) h = Math.imul(h, 31) + c.codePointAt(0) | 0; return (h >>> 0).toString(36); };
// also carried by a shared link, see one.js. Links already sent hold it, so how it is made has to stay
export const titleCode = text => { const title = String(text || '').replace(/\s+/g, ' ').trim().toLowerCase(); return title ? short(title) : ''; };
export const marks = p => {
  const code = titleCode(p.title), pic = String(p.cut?.src || '').split('/').pop();
  return [p.id, code && 't:' + code, pic && pic !== 'mark.svg' && 'p:' + pic.replace(/\.webp$/, '')].filter(Boolean);
};
// A thing can be off the page for some hours before it is listed again, so the title and picture of what has left are kept for a week from when this visitor
// last saw them, as [mark, time] pairs, the oldest dropped first. A thing back after that has really come in again. Its number is not kept: a relisting changes it.
const KEEP = 7 * 24 * 3600e3, MOST = 150;
function left(was, every, now) { // was: the stored list, already found usable
  const kept = (Array.isArray(was.gone) ? was.gone : []).filter(g => Array.isArray(g) && Number.isFinite(g[1]));
  const gone = new Map([...kept, ...was.now.map(m => [m, was.last])].filter(([m]) => /^[tp]:/.test(m)).map(([m, t]) => [m, Math.min(t, now)])); // a time ahead of the clock counts as now
  every.forEach(m => gone.delete(m));
  return [...gone].filter(([, t]) => now - t <= KEEP).sort((a, b) => b[1] - a[1]).slice(0, MOST);
}
export function news(products, store, now, query) {
  const all = products.map(p => p.id), none = { ids: new Set(), sample: false };
  if (new URLSearchParams(query).has('delivery')) return { ids: new Set(all.slice(0, 3)), sample: true }; // an example to look at, nothing is written
  if (!all.length) return none;
  try {
    const text = store.getItem(KEY); let was = null; try { was = JSON.parse(text); } catch { }
    const every = products.flatMap(marks), known = was && Number.isFinite(was.last) && Array.isArray(was.seen) && Array.isArray(was.now);
    const gone = known ? left(was, every, now) : [];
    // a new visit is measured against what the last one showed and what had left the page before it; a reload keeps the measure it had
    let seen = every;
    if (known) seen = Math.abs(now - was.last) <= VISIT ? was.seen : [...was.now, ...left(was, was.now, now).map(g => g[0])];
    const had = new Set(seen);
    store.setItem(KEY, JSON.stringify({ last: now, seen, now: every, gone }));
    return { ids: new Set(products.filter(p => !marks(p).some(m => had.has(m))).map(p => p.id)), sample: false };
  } catch { return none; }
}
export const words = ({ ids, sample }) => !ids.size ? '' : sample ? 'This is what a delivery looks like.' : ids.size === 1 ? 'One new thing came in since you were last here.' : `${ids.size} new things came in since you were last here.`;
export const fromBox = (i, n) => `From the delivery box, ${i + 1} of ${n}`;
