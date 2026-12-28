/* The section as t -> 0 in bipyramid.html: the smallest average of 1/r among the functions r on |z_1|+|z_2| <= 1 with
   r >= k z_1, k = 3a/2, and average 1/3. It is attained at max(k z_1, c). The density of z_1 is 1-|z_1|. */
(function () {
  'use strict';
  const root = document.getElementById('applet-average');
  if (!root) return;
  const { el, path } = window.applet;
  root.innerHTML = '<div class="applet"><div class="row"><svg viewBox="0 0 320 300" role="img" aria-label="The section, with the region where the lower bound exceeds one third"></svg><svg viewBox="0 0 320 300" role="img" aria-label="The lower bound and the extremal function of z_1"></svg></div>' +
    '<div class="bar"><label><span><i>ρ</i> = <output class="rho"></output></span><input type="range" min="0" max="0.2" step="0.001" value="0.06" aria-label="rho"></label><button type="button" data-rho="0.125">1⁄8</button><button type="button" data-rho="0.1388888888888889">5⁄36</button></div>' +
    '<div><i>a</i> = <output class="a"></output>. Smallest value of 𝔼(1/<i>r</i>): 3 + <output class="eta"></output>.</div></div>';
  const [D, G] = root.querySelectorAll('svg'), slider = root.querySelector('input'), out = (c) => root.querySelector('output.' + c);
  let rho = .06;
  /** The excess over 3 of the smallest average: the average of (1-3r)^2/r, for r = max(k z_1, c). */
  function solve(k) {
    if (k <= 1 / 3) return { c: 1 / 3, eta: 0 };
    let lo = 0, hi = 1 / 3; // the average c + k(1-c/k)^3/6 of max(k z_1, c) increases with c
    for (let i = 0; i < 80; i++) { const c = (lo + hi) / 2; if (c + k * Math.pow(1 - c / k, 3) / 6 > 1 / 3) hi = c; else lo = c; }
    const c = (lo + hi) / 2, p = c / k, f = (r) => (1 - 3 * r) * (1 - 3 * r) / r, n = 4000;
    let eta = f(c) * (1 - (1 - p) * (1 - p) / 2);
    for (let i = 0; i < n; i++) { const z = p + (i + .5) * (1 - p) / n; eta += f(k * z) * (1 - z) * (1 - p) / n; }
    return { c, eta };
  }
  function draw() {
    const a = (1 - 4 * rho) / 2, k = 1.5 * a, { c, eta } = solve(k);
    D.replaceChildren(); G.replaceChildren();
    // left: the square |z_1|+|z_2| <= 1, and the part where k z_1 > 1/3
    const P = (z) => [160 + 118 * z[0], 150 - 118 * z[1]], z0 = 1 / (3 * k);
    el('path', { d: path([[1, 0], [0, 1], [-1, 0], [0, -1]].map(P), true), class: 'line' }, D);
    if (z0 < 1) el('path', { d: path([[1, 0], [z0, 1 - z0], [z0, z0 - 1]].map(P), true), class: 'area' }, D);
    const q = P([1, 0]);
    el('circle', { cx: q[0], cy: q[1], r: 6, class: 'dot' }, D);
    el('text', { x: q[0] - 2, y: q[1] + 26, 'text-anchor': 'middle' }, D, '(1, 0)');
    el('text', { x: 160, y: 285, 'text-anchor': 'middle' }, D, z0 < 1 ? 'shaded: 3az₁/2 > 1/3' : '3az₁/2 ≤ 1/3 everywhere');
    // right: graphs over z_1
    const Q = (z, r) => [160 + 130 * z, 255 - 270 * r];
    el('path', { d: path([Q(-1.05, 0), Q(1.08, 0)]), class: 'thin' }, G);
    el('path', { d: path([Q(0, 0), Q(0, .86)]), class: 'thin' }, G);
    el('path', { d: path([Q(-1, 1 / 3), Q(1, 1 / 3)]), class: 'thin hidden' }, G);
    el('text', { x: 24, y: Q(0, 1 / 3)[1] - 7 }, G, '1/3');
    el('path', { d: path([Q(0, 0), Q(1, k)]), class: 'line' }, G);
    el('path', { d: path(c < k ? [Q(-1, c), Q(c / k, c), Q(1, k)] : [Q(-1, c), Q(1, c)]), class: 'accent' }, G);
    el('text', { x: 285, y: 275, class: 'it' }, G, 'z₁');
    el('text', { x: Q(.42, .42 * k)[0] + 8, y: Q(.42, .42 * k)[1] + 18 }, G, '3az₁/2');
    out('rho').textContent = rho.toFixed(3); out('a').textContent = a.toFixed(3);
    out('eta').textContent = eta < 1e-13 ? '0' : eta >= .001 ? eta.toFixed(4) : (eta / Math.pow(10, Math.floor(Math.log10(eta)))).toFixed(1) + ' · 10^' + Math.floor(Math.log10(eta));
    out('eta').innerHTML = out('eta').textContent.replace(/\^(-?\d+)/, (m, e) => '<sup>' + e.replace('-', '−') + '</sup>');
  }
  slider.addEventListener('input', () => { rho = +slider.value; draw(); });
  for (const b of root.querySelectorAll('button')) b.addEventListener('click', () => { rho = +b.dataset.rho; slider.value = rho; draw(); });
  draw();
})();
