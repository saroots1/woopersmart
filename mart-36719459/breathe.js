// Lets the page breathe while the shop is being built: short slices of work, and in between everybody else goes first.
// (scheduler.yield would put our own work back at the front of the queue, and scrolling and taps would still wait.)
// Handing the thread back costs almost nothing in Chrome and Firefox and up to 30 ms in WebKit, so the slices are sized by what it costs here.
let since = performance.now(), framed = since, cost = 0, slowPost = false; const waiting = [], port = new MessageChannel(), now = () => performance.now();
port.port1.onmessage = () => waiting.shift()?.();
const post = () => slowPost ? new Promise(r => setTimeout(r)) : new Promise(r => { waiting.push(r); port.port2.postMessage(0); });
export async function tick() {
  const t = now();
  if (t - framed > 70 && !document.hidden) { await Promise.race([new Promise(r => requestAnimationFrame(r)), new Promise(r => setTimeout(r, 24))]); framed = now(); if (cost < 5) await post(); } // let a picture and any input through
  else { await post(); const c = now() - t; if (c > 12) slowPost = true; cost += (c - cost) * .4; }
  since = now();
}
export const breathe = ms => now() - since > (ms ?? Math.min(36, Math.max(8, cost * 2))) ? tick() : undefined;
