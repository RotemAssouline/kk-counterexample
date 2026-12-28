/* Helpers of the interactive figures (assets/fig-*.js). Colors come from the variables of wiki.css. */
window.applet = (function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const css = document.createElement('style');
  css.textContent = `
.applet { max-width: 640px; margin: 0 auto; font: 14px/1.4 var(--w-sans, system-ui, sans-serif); color: var(--text-normal); text-align: left; }
.applet svg { display: block; width: 100%; height: auto; box-sizing: border-box; border: 1px solid var(--background-modifier-border); border-radius: 4px; background: var(--background-primary); user-select: none; -webkit-user-select: none; }
.applet .row { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem; }
.applet .bar { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem .9rem; margin: .5rem 0; }
.applet label { display: flex; flex: 1 1 16rem; align-items: center; gap: .6rem; }
.applet input[type=range] { flex: 1; min-width: 8rem; accent-color: var(--interactive-accent); }
.applet button { font: inherit; padding: .2rem .7rem; border: 1px solid var(--background-modifier-border); border-radius: 4px; background: var(--background-primary); color: inherit; cursor: pointer; }
.applet button[aria-pressed=true] { border-color: var(--interactive-accent); color: var(--interactive-accent); }
.applet output { font-variant-numeric: tabular-nums; }
.applet text { font: 18px Georgia, "Times New Roman", serif; fill: var(--text-normal); paint-order: stroke; stroke: var(--background-primary); stroke-width: 4px; stroke-linejoin: round; }
.applet .it { font-style: italic; }
.applet .line { fill: none; stroke: var(--text-normal); stroke-width: 1.4; }
.applet .thin { fill: none; stroke: var(--text-muted); stroke-width: .8; }
.applet .hidden { stroke-dasharray: 4 4; stroke: var(--text-muted); }
.applet .accent { fill: none; stroke: var(--interactive-accent); stroke-width: 3.5; stroke-linecap: round; }
.applet .area { fill: var(--interactive-accent); fill-opacity: .2; stroke: var(--interactive-accent); stroke-width: 1.2; }
.applet .dot { fill: var(--interactive-accent); stroke: var(--background-primary); stroke-width: 2; }
`;
  document.head.append(css);
  function el(tag, attrs, parent, text) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    if (parent) parent.append(e);
    return e;
  }
  const path = (pts, closed) => 'M' + pts.map((p) => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L') + (closed ? 'Z' : '');
  /** Calls f(x, y, dx, dy), in the coordinates of the viewBox, while the pointer is down on the svg s. */
  function drag(s, f) {
    let last = null;
    const at = (e) => { const b = s.getBoundingClientRect(), v = s.viewBox.baseVal; return [(e.clientX - b.left) * v.width / b.width, (e.clientY - b.top) * v.height / b.height]; };
    const go = (e) => { const p = at(e); f(p[0], p[1], p[0] - last[0], p[1] - last[1]); last = p; };
    s.addEventListener('pointerdown', (e) => { if (e.button) return; last = at(e); s.setPointerCapture(e.pointerId); go(e); });
    s.addEventListener('pointermove', (e) => { if (last) go(e); });
    for (const n of ['pointerup', 'pointercancel']) s.addEventListener(n, () => { last = null; });
  }
  return { el, path, drag };
})();
