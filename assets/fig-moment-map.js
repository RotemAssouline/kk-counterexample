/* The map y -> grad psi(y) of background.html for a triangle and a square, where psi is explicit. */
(function () {
  'use strict';
  const root = document.getElementById('applet-moment-map');
  if (!root) return;
  const { el, path, drag } = window.applet;
  root.innerHTML = '<div class="applet"><div class="bar"><button type="button" data-body="triangle">Triangle</button><button type="button" data-body="square">Square</button></div>' +
    '<div class="row"><svg viewBox="0 0 320 320" role="img" aria-label="The point y in the plane" style="touch-action:none;cursor:crosshair"></svg><svg viewBox="0 0 320 320" role="img" aria-label="The image of y in the body" style="touch-action:none;cursor:crosshair"></svg></div>' +
    '<div class="bar"><span>Ric<sub><i>H</i></sub> = <output class="ric"></output></span><span><i>y</i> = <output class="y"></output></span><span>∇<i>ψ</i>(<i>y</i>) = <output class="x"></output></span></div></div>';
  const [L, R] = root.querySelectorAll('svg'), out = (c) => root.querySelector('output.' + c);
  const S = 7, RADIUS = .5; // the plane is shown for |y_i| <= S; radius of the ball of the metric
  const T = [[-1, -1], [2, -1], [-1, 2]];
  const logistic = (s) => 1 / (1 + Math.exp(-s));
  const BODIES = {
    triangle: { // psi = 3 log(sum exp(y.v_i/3)) + c
      vertices: T, scale: 88, center: [130, 190], ric: '<sup>1</sup>⁄<sub>12</sub> <i>H</i>',
      grad(y) { const l = this.weights(y); return [0, 1].map((k) => T.reduce((s, v, i) => s + l[i] * v[k], 0)); },
      weights(y) { const e = T.map((v) => (y[0] * v[0] + y[1] * v[1]) / 3), m = Math.max(...e), w = e.map((q) => Math.exp(q - m)), s = w[0] + w[1] + w[2]; return w.map((q) => q / s); },
      hess(y) { const l = this.weights(y), x = this.grad(y), H = [0, 0, 0]; T.forEach((v, i) => { const a = v[0] - x[0], b = v[1] - x[1]; H[0] += l[i] * a * a / 3; H[1] += l[i] * a * b / 3; H[2] += l[i] * b * b / 3; }); return H; },
      inverse(x) { const l = [(1 - x[0] - x[1]) / 3, (x[0] + 1) / 3, (x[1] + 1) / 3].map((q) => Math.max(q, 1e-4)); return [Math.log(l[1] / l[0]), Math.log(l[2] / l[0])]; },
    },
    square: { // psi = 2 log cosh(y_1/2) + 2 log cosh(y_2/2) + c
      vertices: [[-1, -1], [1, -1], [1, 1], [-1, 1]], scale: 125, center: [160, 160], ric: '0',
      grad: (y) => y.map((q) => 2 * logistic(q) - 1),
      hess: (y) => { const d = y.map((q) => 2 * logistic(q) * logistic(-q)); return [d[0], 0, d[1]]; },
      inverse: (x) => x.map((q) => { const c = Math.max(-.9995, Math.min(.9995, q)); return Math.log((1 + c) / (1 - c)); }),
    },
  };
  let body = BODIES.triangle, y = [1.2, -.6];
  const PL = (p) => [160 + p[0] * 160 / S, 160 - p[1] * 160 / S];
  const PR = (p) => [body.center[0] + p[0] * body.scale, body.center[1] - p[1] * body.scale];
  const clamp = (p) => p.map((q) => Math.max(-S + .2, Math.min(S - .2, q)));
  function draw() {
    L.replaceChildren(); R.replaceChildren();
    for (let k = -6; k <= 6; k += 2) for (const f of [(s) => [k, s], (s) => [s, k]]) {
      const line = [];
      for (let s = -14; s <= 14; s += .25) line.push(f(s));
      const cls = k ? 'thin' : 'line';
      el('path', { d: path(line.map(PL)), class: cls }, L);
      el('path', { d: path(line.map((p) => PR(body.grad(p)))), class: cls }, R);
    }
    el('path', { d: path(body.vertices.map(PR), true), class: 'line' }, R);
    // the ball {w : w.Hw <= RADIUS^2} is the image of a disc under the inverse of the Cholesky factor of H; H maps it to the right
    const [a, b, c] = body.hess(y), p = Math.sqrt(a), q = b / p, r = Math.sqrt(Math.max(c - q * q, 1e-12)), x = body.grad(y), ball = [], image = [];
    for (let i = 0; i < 90; i++) {
      const s = i * Math.PI / 45, e = [RADIUS * Math.cos(s), RADIUS * Math.sin(s)], w2 = e[1] / r, w = [(e[0] - q * w2) / p, w2];
      ball.push([y[0] + w[0], y[1] + w[1]]);
      image.push([x[0] + a * w[0] + b * w[1], x[1] + b * w[0] + c * w[1]]);
    }
    el('path', { d: path(ball.map(PL), true), class: 'area' }, L);
    el('path', { d: path(image.map(PR), true), class: 'area' }, R);
    const l = PL(y), m = PR(x);
    el('circle', { cx: l[0], cy: l[1], r: 6, class: 'dot' }, L);
    el('circle', { cx: m[0], cy: m[1], r: 6, class: 'dot' }, R);
    const show = (v) => '(' + v.map((s) => (Math.abs(s) < .005 ? 0 : s).toFixed(2).replace('-', '−')).join(', ') + ')';
    out('y').textContent = show(y); out('x').textContent = show(x); out('ric').innerHTML = body.ric;
    for (const n of root.querySelectorAll('button')) n.setAttribute('aria-pressed', String(BODIES[n.dataset.body] === body));
  }
  drag(L, (px, py) => { y = clamp([(px - 160) * S / 160, (160 - py) * S / 160]); draw(); });
  drag(R, (px, py) => { y = clamp(body.inverse([(px - body.center[0]) / body.scale, (body.center[1] - py) / body.scale])); draw(); });
  for (const n of root.querySelectorAll('button')) n.addEventListener('click', () => { body = BODIES[n.dataset.body]; draw(); });
  draw();
})();
