/* The body K of index.html, rotated by dragging, with the section x_1 = t-1. */
(function () {
  'use strict';
  const root = document.getElementById('applet-bipyramid');
  if (!root) return;
  const { el, path, drag } = window.applet;
  root.innerHTML = '<div class="applet"><svg viewBox="0 0 640 430" role="img" aria-label="The body K and its section" style="touch-action:pan-y;cursor:grab"></svg>' +
    '<div class="bar"><label><span><i>t</i> = <output class="t"></output></span><input type="range" min="0.02" max="1.48" step="0.01" value="0.55" aria-label="t"></label><button type="button">Reset the view</button></div>' +
    '<div>Area of the section: <output class="area"></output>. Average of <i>H</i><sub>11</sub>/<i>t</i> over the section: <output class="avg"></output>.</div></div>';
  const svg = root.querySelector('svg'), slider = root.querySelector('input'), out = (c) => root.querySelector('output.' + c);
  const V = [[-1, 0, 0], [.5, 1.5, 0], [.5, -1.5, 0], [0, 0, 1], [0, 0, -1]];
  const NAMES = ['(−1, 0, 0)', '(½, 3⁄2, 0)', '(½, −3⁄2, 0)', '(0, 0, 1)', '(0, 0, −1)'];
  const FACES = [[0, 1, 3], [0, 1, 4], [0, 2, 3], [0, 2, 4], [1, 2, 3], [1, 2, 4]];
  const NORMALS = [[-1, 1, 1], [-1, 1, -1], [-1, -1, 1], [-1, -1, -1], [2, 0, 1], [2, 0, -1]];
  const EDGES = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4]];
  const START = [2.07, .27];
  let [az, elev] = START;
  // the view: unit vectors to the right, up, and towards the reader (right-handed)
  function frame() {
    const c = [Math.cos(az) * Math.cos(elev), Math.sin(az) * Math.cos(elev), Math.sin(elev)];
    const r = [-Math.sin(az), Math.cos(az), 0];
    return { c, r, u: [c[1] * r[2] - c[2] * r[1], c[2] * r[0] - c[0] * r[2], c[0] * r[1] - c[1] * r[0]] };
  }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function section(t) { // |u|+|v| <= t, |v| <= 3-2t
    const w = Math.min(t, 3 - 2 * t), q = t - w, x = t - 1;
    return q > 0 ? [[x, t, 0], [x, q, w], [x, -q, w], [x, -t, 0], [x, -q, -w], [x, q, -w]] : [[x, t, 0], [x, 0, t], [x, -t, 0], [x, 0, -t]];
  }
  const area = (t) => { const w = Math.min(t, 3 - 2 * t); return 4 * t * w - 2 * w * w; };
  function average(t) { // of h/t, from the integral of h over the section = the integral of (1-s) area(s) over 0 < s < t
    let sum = 0;
    const n = 600;
    for (let i = 0; i < n; i++) { const s = (i + .5) * t / n; sum += (1 - s) * area(s) * t / n; }
    return sum / area(t) / t;
  }
  function draw() {
    const { c, r, u } = frame(), t = +slider.value, P = (x) => [320 + 145 * dot(x, r), 215 - 145 * dot(x, u)];
    const visible = NORMALS.map((n) => dot(n, c) > 1e-9);
    svg.replaceChildren();
    const edge = (e, cls) => el('path', { d: path(e.map((i) => P(V[i]))), class: cls }, svg);
    const front = (e) => FACES.some((f, i) => visible[i] && e.every((k) => f.includes(k)));
    for (const e of EDGES) if (!front(e)) edge(e, 'thin hidden');
    el('path', { d: path(section(t).map(P), true), class: 'area' }, svg);
    for (const e of EDGES) if (front(e)) edge(e, 'line');
    edge([0, 1], 'accent');
    const q = P([t - 1, t, 0]);
    el('circle', { cx: q[0], cy: q[1], r: 6, class: 'dot' }, svg);
    V.forEach((v, i) => {
      const p = P(v), d = [p[0] - 320, p[1] - 215], l = Math.hypot(d[0], d[1]) || 1;
      const a = Math.abs(d[0]) < 30 ? 'middle' : d[0] > 0 ? 'start' : 'end';
      el('text', { x: p[0] + 12 * d[0] / l, y: p[1] + 5 + 15 * d[1] / l, 'text-anchor': a }, svg, NAMES[i]);
    });
    out('t').textContent = t.toFixed(2);
    out('area').textContent = area(t).toFixed(3);
    out('avg').textContent = average(t).toFixed(3) + (t <= 1 ? ' = 1/3 − t/4' : '');
  }
  drag(svg, (x, y, dx, dy) => { az -= dx / 130; elev = Math.max(-1.5, Math.min(1.5, elev + dy / 130)); draw(); });
  slider.addEventListener('input', draw);
  root.querySelector('button').addEventListener('click', () => { [az, elev] = START; draw(); });
  draw();
})();
