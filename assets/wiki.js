/* Wiki chrome for the notes (vanilla JS, no build step).
   - left sidebar with the parts of the notes and the sections of the current page (scroll-spy);
   - hover/focus previews of references (equations, results, footnotes, definitions), also across pages;
   - a side panel ("secondary window") with a stack of references, breadcrumbs, back/forward, pin;
   - "Go there" navigation that records where you came from, and a chip that takes you back.
   Loaded synchronously in <head> (it only sets classes there); the rest runs at DOMContentLoaded.
   Taken from the symmetric-mahler notes; the pages are listed in assets/site.js.
   In edit mode (html.editing, see editor/) clicks belong to the editor: Ctrl/Cmd-click follows a reference. */
(function () {
  'use strict';

  const SITE_MAP = window.SITE; // assets/site.js
  const ALL = SITE_MAP.pages;
  // Anchors of numbered objects; other anchors are previewed if they point to a paragraph, a display,
  // a callout or a footnote (but not to a section heading).
  const REF_RE = /^(eq-|lemma-|theorem-|proposition-|prop-|corollary-|cor-|conjecture-|definition-|remark-|example-|fig-|fn-|def-)/;
  const HOVER_DELAY = 250;

  const root = document.documentElement;
  const store = (s) => ({
    get(k) { try { const v = s().getItem(k); return v == null ? null : JSON.parse(v); } catch (e) { return null; } },
    set(k, v) { try { s().setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
    del(k) { try { s().removeItem(k); } catch (e) { /* storage unavailable */ } },
  });
  const LS = store(() => window.localStorage), SS = store(() => window.sessionStorage);

  root.classList.add('wiki');
  if (LS.get('wiki-sb-collapsed')) root.classList.add('wiki-sb-collapsed');
  const savedW = LS.get('wiki-panel-w');
  if (savedW) root.style.setProperty('--w-panel-w', savedW + 'px');

  // The site root is the parent of the directory of this script (assets/); pages are named by
  // their path relative to it ('index.html', or a nested path for a test page).
  const SCRIPT = document.currentScript;
  const SITE = new URL('../', SCRIPT && SCRIPT.src ? SCRIPT.src : location.href);
  const relFile = (u) => {
    if (u.protocol !== SITE.protocol || u.host !== SITE.host || !u.pathname.startsWith(SITE.pathname)) return null;
    const rel = decodeURIComponent(u.pathname.slice(SITE.pathname.length));
    return !rel || rel.endsWith('/') ? rel + 'index.html' : rel;
  };
  const abs = (file) => new URL(file, SITE).href;
  const here = new URL(location.href);
  const CURRENT = relFile(here) || 'index.html';
  const partOf = (file) => ALL.find((p) => p.file === file);
  const pageName = (file) => { const p = partOf(file); return p ? h('span', { html: p.title }).textContent.replace(/\\[()]/g, '') : file.replace(/\.html$/, ''); };
  const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const editing = () => root.classList.contains('editing');
  const wide = () => window.innerWidth >= 900;

  // ---------------------------------------------------------------- helpers
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const k in attrs || {}) {
      if (k === 'class') el.className = attrs[k];
      else if (k === 'html') el.innerHTML = attrs[k];
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] != null && attrs[k] !== false) el.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    }
    for (const c of kids) if (c != null) el.append(c);
    return el;
  }
  const ICON = {
    menu: '<svg viewBox="0 0 16 16"><path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"/></svg>',
    hide: '<svg viewBox="0 0 16 16"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg>',
    back: '<svg viewBox="0 0 16 16"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg>',
    fwd: '<svg viewBox="0 0 16 16"><path d="M6 3.5 10.5 8 6 12.5"/></svg>',
    close: '<svg viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
    pin: '<svg viewBox="0 0 16 16"><path d="M6 2.5h4M7 2.5v4L4.5 9.5h7L9 6.5v-4M8 9.5v4"/></svg>',
    ret: '<svg viewBox="0 0 16 16"><path d="M6 3 2.5 6.5 6 10"/><path d="M2.5 6.5H10a3.5 3.5 0 0 1 3.5 3.5v2.5"/></svg>',
  };
  const iconBtn = (name, label, onclick, extra) =>
    h('button', Object.assign({ type: 'button', class: 'wiki-icon-btn', 'aria-label': label, title: label, html: ICON[name], onclick }, extra || {}));

  function openAncestors(el) { for (; el; el = el.parentElement) if (el.tagName === 'DETAILS') el.open = true; }
  window.openAncestors = openAncestors;

  /** Plain text of a node: typeset formulas contribute the text of their assistive MathML. */
  function plain(node) {
    if (!node) return '';
    const c = node.cloneNode(true);
    c.querySelectorAll('mjx-container').forEach((m) => {
      const mml = m.querySelector('mjx-assistive-mml');
      m.replaceWith(mml ? mml.textContent : '');
    });
    c.querySelectorAll('sup.fn').forEach((s) => s.remove());
    return c.textContent.replace(/\\\(|\\\)/g, '').replace(/\\/g, '').replace(/\s+/g, ' ').trim();
  }
  const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

  // ---------------------------------------------------------------- MathJax
  let mjWait = null;
  function mjReady() {
    if (mjWait) return mjWait;
    mjWait = new Promise((res) => {
      const t0 = Date.now();
      (function check() {
        const M = window.MathJax;
        if (M && M.startup && M.startup.promise && M.typesetPromise) M.startup.promise.then(res, res);
        else if (Date.now() - t0 > 15000) res();
        else setTimeout(check, 40);
      })();
    });
    return mjWait;
  }
  let mjQueue = Promise.resolve();
  function typeset(node) {
    mjQueue = mjQueue.then(mjReady).then(() => {
      const M = window.MathJax;
      if (M && M.typesetPromise && node.isConnected) return M.typesetPromise([node]);
    }).catch(() => {});
    return mjQueue;
  }
  function untypeset(node) { try { if (window.MathJax && MathJax.typesetClear) MathJax.typesetClear([node]); } catch (e) { /* ignore */ } }
  /** TeX source of the formula in a span.math (raw page, or typeset page via MathJax's item list). */
  function texOf(mathEl) {
    const t = mathEl.textContent;
    if (/\\tag\{/.test(t)) return t;
    try {
      const items = MathJax.startup.document.getMathItemsWithin(mathEl);
      if (items && items.length) return items.map((i) => i.math).join(' ');
    } catch (e) { /* not typeset by MathJax */ }
    return t;
  }

  // ---------------------------------------------------------------- references
  /** The in-site target of a link, or null. */
  function parseRef(a) {
    if (!a || !a.getAttribute) return null;
    const raw = a.getAttribute('href') || a.getAttribute('xlink:href');
    if (!raw || a.classList.contains('fnback') || a.target === '_blank') return null;
    let u;
    try { u = new URL(raw, location.href); } catch (e) { return null; }
    const file = relFile(u);
    if (!file || !/\.html$/.test(file)) return null;
    const id = decodeURIComponent(u.hash.slice(1));
    if (id.startsWith('fnref-')) return null;
    return { file, id, href: abs(file) + (id ? '#' + encodeURIComponent(id) : '') };
  }

  function kindOf(el) {
    if (!el) return null;
    if (el.matches('div.callout')) return 'callout';
    if (el.matches('details.fig')) return 'figure';
    if (el.matches('span.math')) return 'eq';
    if (el.tagName === 'SPAN' && !el.textContent.trim() && el.nextElementSibling && el.nextElementSibling.matches('span.math')) return 'eq';
    if (el.matches('.footnotes li')) return 'note';
    if (el.tagName === 'P' || el.tagName === 'LI' || el.tagName === 'TR') return 'para';
    return null;
  }

  const docs = new Map();
  function getDoc(file) {
    if (file === CURRENT && !editing()) return Promise.resolve(document);
    if (!docs.has(file)) {
      docs.set(file, fetch(abs(file), { credentials: 'same-origin' })
        .then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); })
        .then((t) => new DOMParser().parseFromString(t, 'text/html'))
        .catch(() => null));
    }
    return docs.get(file);
  }
  const docSync = new Map(); // file -> parsed Document once loaded
  function previewableSync(ref) {
    if (!ref || !ref.id) return false;
    if (REF_RE.test(ref.id)) return true;
    const d = ref.file === CURRENT ? document : docSync.get(ref.file);
    return !!(d && kindOf(d.getElementById(ref.id)));
  }

  function calloutLabel(el) {
    const t = plain(el.querySelector('.callout-title'));
    const m = t.match(/^((?:Theorem|Lemma|Proposition|Corollary|Conjecture|Definition|Remark|Example)\s+[A-Za-z0-9.′'’]+)/);
    return m ? m[1].replace(/\.$/, '') : clip(t, 40);
  }
  function labelOf(file, id, el, kind) {
    if (kind === 'callout') return calloutLabel(el);
    if (kind === 'figure') return clip(plain(el.querySelector('summary')).replace(/^(Figure\s+[\w.]*\w).*$/, '$1'), 40);
    if (kind === 'eq') {
      const math = el.matches('span.math') ? el : el.nextElementSibling;
      // a typeset display: its number is in the assistive MathML
      const tag = math.querySelector('mjx-assistive-mml mlabeledtr > mtd');
      if (tag) return tag.textContent.trim();
      const m = texOf(math).match(/\\tag\{([^}]*)\}/);
      if (m) return '(' + m[1].replace(/&prime;|\\prime|'/g, '′') + ')';
      return id.startsWith('def-') ? 'Definition' : id.startsWith('bound-') ? 'Bound' : id.startsWith('step-') ? 'Step' : 'Display';
    }
    if (kind === 'note') {
      const lis = [...el.parentElement.children];
      return 'Note ' + (lis.indexOf(el) + 1);
    }
    const b = el.firstElementChild;
    if (b && b.tagName === 'B' && el.firstChild === b) return clip(plain(b).replace(/[.:]$/, ''), 40);
    return id.startsWith('def-') ? 'Definition' : 'Paragraph';
  }

  /** A clean copy of a node of page `file`: no ids, links rewritten to work from here. */
  function cloneFrom(node, file) {
    const c = document.importNode(node, true);
    if (c.nodeType !== 1) return c;
    c.querySelectorAll('script').forEach((s) => s.remove());
    const all = [c, ...c.querySelectorAll('*')];
    for (const e of all) {
      if (e.id) e.removeAttribute('id');
      if (e.tagName === 'A') {
        const href = e.getAttribute('href');
        if (href && href.startsWith('#') && file !== CURRENT) e.setAttribute('href', abs(file) + href);
      }
    }
    return c;
  }

  /** Builds the preview content of a reference; resolves to {box,label,file,id} or {error}. */
  async function resolve(ref) {
    const doc = await getDoc(ref.file);
    if (!doc) return { error: 'fetch' };
    if (ref.file !== CURRENT) docSync.set(ref.file, doc);
    const el = doc.getElementById(ref.id);
    const kind = kindOf(el);
    if (!kind) return { error: el ? 'section' : 'missing' };
    const box = h('div', { class: 'wiki-content' });
    if (kind === 'callout' || kind === 'figure') {
      box.append(cloneFrom(el, ref.file));
      const nx = el.nextElementSibling;
      if (nx && nx.matches('details.proof')) { const p = cloneFrom(nx, ref.file); p.open = !!ref.proof; box.append(p); }
    } else if (kind === 'eq') {
      const math = el.matches('span.math') ? el : el.nextElementSibling;
      const host = el.closest('.callout');
      if (host && host.id) {
        box.append(h('p', { class: 'wiki-in' }, 'In ', h('a', { href: abs(ref.file) + '#' + host.id }, calloutLabel(host))));
      }
      const prev = el.previousElementSibling;
      if (prev && prev.tagName === 'P') { const p = cloneFrom(prev, ref.file); p.classList.add('wiki-ctx'); box.append(p); }
      else if (el.parentElement.tagName === 'P') {
        // the display is inside a paragraph: show the text between the previous display and this one
        const p = h('p', { class: 'wiki-ctx' });
        for (let n = el.previousSibling; n && !(n.nodeType === 1 && n.matches('span.math, span[id]')); n = n.previousSibling) p.prepend(cloneFrom(n, ref.file));
        if (p.textContent.trim()) box.append(p);
      }
      box.append(cloneFrom(math, ref.file));
      // with `proof`: the proof that follows the display, opened
      const nx = math.nextElementSibling;
      if (ref.proof && nx && nx.matches('details.proof')) { const p = cloneFrom(nx, ref.file); p.open = true; box.append(p); }
    } else if (kind === 'note') {
      const d = h('div', { class: 'wiki-note' });
      for (const n of el.childNodes) d.append(cloneFrom(n, ref.file));
      d.querySelectorAll('.fnback').forEach((x) => x.remove());
      box.append(d);
    } else {
      box.append(cloneFrom(el, ref.file));
      let sib = el.nextElementSibling, n = 0, lastMath = false;
      while (sib && n < 4 && el.tagName === 'P') {
        const isMath = sib.matches('span.math'), isAnchor = sib.tagName === 'SPAN' && !sib.textContent.trim();
        if (isAnchor) { sib = sib.nextElementSibling; continue; }
        if (isMath || (sib.tagName === 'P' && lastMath)) { box.append(cloneFrom(sib, ref.file)); lastMath = isMath; n++; }
        else break;
        if (!isMath) break;
        sib = sib.nextElementSibling;
      }
    }
    return { box, label: labelOf(ref.file, ref.id, el, kind), file: ref.file, id: ref.id, kind };
  }

  /** Shortens the context paragraph before a display to its last sentence. */
  function trimContext(box) {
    const p = box.querySelector('.wiki-ctx');
    if (!p || p.textContent.length < 240) return;
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement.closest('mjx-container') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    let best = null, t;
    while ((t = walker.nextNode())) {
      const re = /[.!?](\s+)/g; let m;
      while ((m = re.exec(t.data))) {
        const end = m.index + m[0].length, rest = t.data.slice(end);
        const nextIsMath = !rest.trim() && t.nextSibling && t.nextSibling.nodeType === 1;
        if (/^[A-Z(\\]/.test(rest) || nextIsMath) best = { t, end };
      }
    }
    if (!best) return;
    const r = document.createRange();
    r.setStart(p, 0); r.setEnd(best.t, best.end);
    const after = document.createRange(); after.setStart(best.t, best.end); after.setEnd(p, p.childNodes.length);
    if (after.toString().trim().length < 12) return;
    r.deleteContents();
    p.prepend('… ');
  }

  // ---------------------------------------------------------------- positions and origins
  function chromeEl(el) { return el.closest('.wiki-chrome'); }
  function capturePos() {
    let best = null, bestTop = -Infinity;
    for (const el of document.body.querySelectorAll('[id]')) {
      if (el.id.startsWith('wiki-') || chromeEl(el) || !el.getClientRects().length) continue;
      const top = el.getBoundingClientRect().top;
      if (top <= 12 && top > bestTop) { best = el; bestTop = top; }
    }
    return { y: window.scrollY, anchor: best ? best.id : null, offset: best ? bestTop : 0 };
  }
  function restorePos(pos) {
    if (!pos) return;
    const el = pos.anchor && document.getElementById(pos.anchor);
    if (el) { openAncestors(el.parentElement); }
    if (el && el.getClientRects().length) window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - pos.offset);
    else window.scrollTo(0, pos.y);
  }
  function contextLabel(el) {
    if (!el || el.nodeType !== 1) return pageName(CURRENT);
    if (el.closest('#wiki-panel, #wiki-pop')) return null;
    const proof = el.closest('details.proof');
    if (proof) return clip(plain(proof.querySelector('summary')).replace(/\.$/, ''), 44);
    const co = el.closest('.callout');
    if (co) return calloutLabel(co);
    const li = el.closest('.footnotes li[id]');
    if (li) return labelOf(CURRENT, li.id, li, 'note');
    const sec = el.closest('details.sec');
    if (sec) { const h3 = sec.querySelector('summary h3'); if (h3) return clip(plain(h3).replace(/^(?:[A-Z]\.)?\d+\.\s*/, ''), 44); }
    return pageName(CURRENT);
  }
  function viewportEl() {
    const main = document.body.querySelector('h1') || document.body;
    const r = main.getBoundingClientRect();
    const x = Math.max(r.left + 40, Math.min(r.left + r.width / 2, window.innerWidth - 40));
    const y = window.innerHeight * 0.3;
    const el = document.elementFromPoint(x, y);
    return el && !chromeEl(el) ? el : null;
  }
  function makeOrigin(fromEl, label) {
    const src = fromEl && !fromEl.closest('#wiki-panel, #wiki-pop') ? fromEl : viewportEl();
    return { file: CURRENT, href: location.href, label: label || contextLabel(src) || pageName(CURRENT), pos: capturePos() };
  }
  function saveHerePos() {
    try { history.replaceState(Object.assign({}, history.state, { wikiPos: capturePos() }), ''); } catch (e) { /* ignore */ }
  }

  function scrollToTarget(el, smooth) {
    if (!el) return;
    openAncestors(el);
    let t = el;
    if (t.tagName === 'SPAN' && !t.textContent.trim() && t.nextElementSibling) t = t.nextElementSibling;
    const r = t.getBoundingClientRect();
    const y = window.scrollY + r.top - Math.min(window.innerHeight * 0.22, 180);
    window.scrollTo({ top: Math.max(0, y), behavior: smooth && !reduceMotion() ? 'smooth' : 'auto' });
    flash(t);
  }
  function flash(el) {
    el.classList.remove('wiki-flash'); void el.offsetWidth; el.classList.add('wiki-flash');
    setTimeout(() => el.classList.remove('wiki-flash'), 2000);
  }

  /** Navigates the main view to a reference, recording where we came from. */
  function goThere(ref, fromEl, label) {
    const origin = makeOrigin(fromEl, label);
    hidePop();
    if (!panel.pinned) closePanel(false);
    if (ref.file === CURRENT) {
      saveHerePos();
      const el = ref.id ? document.getElementById(ref.id) : null;
      history.pushState({ wikiFrom: origin }, '', ref.id ? '#' + encodeURIComponent(ref.id) : location.pathname);
      if (el) scrollToTarget(el, true); else window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' });
      updateChip();
    } else {
      saveHerePos();
      SS.set('wiki-arrival', { href: new URL(ref.href, location.href).href, from: origin });
      savePanel();
      location.href = ref.href;
    }
  }

  // ---------------------------------------------------------------- back chip
  let chip;
  function buildChip() {
    chip = h('div', { id: 'wiki-chip', class: 'wiki-chrome', role: 'region', 'aria-label': 'Return' },
      h('button', { type: 'button', class: 'wiki-chip-go', onclick: chipBack, html: ICON.ret + '<span></span>' }),
      iconBtn('close', 'Dismiss', () => {
        const s = Object.assign({}, history.state); delete s.wikiFrom;
        history.replaceState(s, ''); updateChip();
      }));
    document.body.append(chip);
  }
  function updateChip() {
    const from = history.state && history.state.wikiFrom;
    if (!from) { chip.classList.remove('show'); return; }
    const where = from.file !== CURRENT && from.label !== pageName(from.file) ? ' · ' + pageName(from.file) : '';
    chip.querySelector('.wiki-chip-go span').textContent = 'Back to ' + from.label + where;
    chip.querySelector('.wiki-chip-go').title = 'Return to where you were (' + from.label + where + ')';
    chip.classList.add('show');
  }
  function chipBack() {
    const from = history.state && history.state.wikiFrom;
    if (!from) return;
    history.back();
  }

  // ---------------------------------------------------------------- popover
  let pop, popTimer = 0, hideTimer = 0, popLink = null, popSeq = 0;
  function buildPop() {
    pop = h('div', { id: 'wiki-pop', class: 'wiki-chrome', role: 'tooltip', hidden: true,
      onmouseenter: () => clearTimeout(hideTimer), onmouseleave: () => scheduleHide() });
    document.body.append(pop);
  }
  function schedulePop(a) {
    clearTimeout(popTimer); clearTimeout(hideTimer);
    if (popLink === a && !pop.hidden) return;
    popTimer = setTimeout(() => showPop(a), HOVER_DELAY);
  }
  function scheduleHide() { clearTimeout(popTimer); clearTimeout(hideTimer); hideTimer = setTimeout(hidePop, 220); }
  function hidePop() {
    clearTimeout(popTimer); clearTimeout(hideTimer); popSeq++;
    if (!pop || pop.hidden) return;
    pop.classList.remove('show'); popLink = null;
    const p = pop;
    setTimeout(() => { if (!p.classList.contains('show')) { untypeset(p); p.hidden = true; p.replaceChildren(); } }, 140);
  }
  async function showPop(a) {
    const ref = parseRef(a);
    if (!ref || !ref.id || !a.isConnected) return;
    const seq = ++popSeq;
    const res = await resolve(ref);
    if (seq !== popSeq || !a.isConnected) return;
    if (res.error === 'section' || res.error === 'missing') return;
    untypeset(pop);
    pop.replaceChildren();
    pop.hidden = false; pop.classList.remove('show'); pop.style.visibility = 'hidden';
    if (res.error) {
      pop.append(h('div', { class: 'wiki-pop-fallback' }, 'Preview unavailable here. ',
        h('a', { href: ref.href }, 'Open in ' + pageName(ref.file) + ' →')));
    } else {
      pop.append(h('div', { class: 'wiki-pop-head' }, h('b', null, res.label),
        ref.file !== CURRENT ? h('span', null, pageName(ref.file)) : null,
        h('span', { class: 'wiki-hint' }, 'click to open in panel')), res.box);
      await typeset(pop);
      if (seq !== popSeq) return;
      trimContext(res.box);
    }
    popLink = a;
    placePop(a);
    pop.style.visibility = '';
    requestAnimationFrame(() => pop.classList.add('show'));
  }
  function placePop(a) {
    const rects = a.getClientRects();
    const r = rects.length ? rects[0] : a.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight, pw = pop.offsetWidth, ph = pop.offsetHeight;
    let left = Math.min(Math.max(8, r.left - 16), vw - pw - 8);
    let top = r.bottom + 8;
    if (top + ph > vh - 8 && r.top - ph - 8 > 8) top = r.top - ph - 8;
    pop.style.left = Math.max(8, left) + 'px';
    pop.style.top = Math.max(8, Math.min(top, vh - ph - 8)) + 'px';
  }

  // ---------------------------------------------------------------- side panel
  const panel = { el: null, stack: [], idx: -1, pinned: false, open: false, originEl: null, kbd: false, seq: 0 };
  function buildPanel() {
    const resize = h('div', { class: 'wiki-panel-resize', 'aria-hidden': 'true' });
    panel.el = h('aside', { id: 'wiki-panel', class: 'wiki-chrome', 'aria-label': 'Reference panel', tabindex: '-1' },
      resize,
      h('div', { class: 'wiki-panel-bar' },
        iconBtn('back', 'Back (Alt+←)', () => panelStep(-1), { 'data-act': 'back' }),
        iconBtn('fwd', 'Forward (Alt+→)', () => panelStep(1), { 'data-act': 'fwd' }),
        h('span', { class: 'wiki-sp' }),
        iconBtn('pin', 'Pin the panel (keep it open across pages)', () => { panel.pinned = !panel.pinned; renderBar(); savePanel(); },
          { 'data-act': 'pin', 'aria-pressed': 'false' }),
        iconBtn('close', 'Close (Esc)', () => closePanel(true))),
      h('nav', { class: 'wiki-crumbs', 'aria-label': 'Panel history' }),
      h('div', { class: 'wiki-panel-title' },
        h('h2', { tabindex: '-1' }), h('span', { class: 'wiki-page' }),
        h('button', { type: 'button', class: 'wiki-go', title: 'Show this in the main view (Ctrl/⌘-click on a reference does the same)',
          onclick: () => { const e = panel.stack[panel.idx]; if (e) goThere(e, panel.originEl); } }, 'Go there →')),
      h('div', { class: 'wiki-panel-body' }));
    document.body.append(panel.el);
    // resizing
    resize.addEventListener('pointerdown', (e) => {
      e.preventDefault(); resize.setPointerCapture(e.pointerId); resize.classList.add('drag');
      const move = (ev) => {
        const w = Math.round(Math.min(Math.max(window.innerWidth - ev.clientX, 300), window.innerWidth * 0.7));
        root.style.setProperty('--w-panel-w', w + 'px'); dock();
      };
      const up = () => {
        resize.classList.remove('drag'); resize.removeEventListener('pointermove', move);
        LS.set('wiki-panel-w', panel.el.offsetWidth);
      };
      resize.addEventListener('pointermove', move);
      resize.addEventListener('pointerup', up, { once: true });
    });
  }
  function dock() {
    // Dock (push the text) only when the text column keeps its width; otherwise float over it.
    const sb = wide() && !root.classList.contains('wiki-sb-collapsed') ? document.getElementById('wiki-sidebar').offsetWidth : 0;
    const bodyW = document.body.getBoundingClientRect().width + 32;
    const free = window.innerWidth - sb - (panel.el ? panel.el.offsetWidth : 448);
    root.classList.toggle('wiki-panel-docked', panel.open && wide() && free >= bodyW);
  }
  function openPanel(ref, opts) {
    const entry = { file: ref.file, id: ref.id, href: ref.href, label: opts && opts.label, proof: !!(opts && opts.proof) };
    if (opts && opts.push && panel.open) {
      const cur = panel.stack[panel.idx];
      if (cur && cur.file === entry.file && cur.id === entry.id && cur.proof === entry.proof) return;
      panel.stack = panel.stack.slice(0, panel.idx + 1);
      panel.stack.push(entry); panel.idx = panel.stack.length - 1;
    } else {
      panel.stack = [entry]; panel.idx = 0;
    }
    if (opts && opts.originEl) panel.originEl = opts.originEl;
    panel.kbd = !!(opts && opts.kbd);
    showPanel();
    renderPanel();
  }
  function showPanel() {
    if (panel.open) return;
    panel.open = true;
    root.classList.add('wiki-animate');
    panel.el.classList.add('open');
    dock();
  }
  function closePanel(restoreFocus) {
    if (!panel.open) return;
    panel.open = false;
    panel.el.classList.remove('open');
    root.classList.remove('wiki-panel-docked');
    savePanel();
    if (restoreFocus && panel.kbd && panel.originEl && panel.originEl.isConnected) panel.originEl.focus();
  }
  function panelStep(d) {
    const i = panel.idx + d;
    if (i < 0 || i >= panel.stack.length) return;
    panel.idx = i; renderPanel();
  }
  function renderBar() {
    const q = (s) => panel.el.querySelector(s);
    q('[data-act=back]').disabled = panel.idx <= 0;
    q('[data-act=fwd]').disabled = panel.idx >= panel.stack.length - 1;
    q('[data-act=pin]').setAttribute('aria-pressed', String(panel.pinned));
    const crumbs = q('.wiki-crumbs'); crumbs.replaceChildren();
    let items = panel.stack.map((e, i) => i);
    if (items.length > 5) items = [0, -1, ...items.slice(-3)];
    items.forEach((i, k) => {
      if (k) crumbs.append(h('span', { class: 'sep' }, '›'));
      if (i < 0) { crumbs.append(h('span', null, '…')); return; }
      const e = panel.stack[i];
      crumbs.append(h('button', { type: 'button', 'aria-current': i === panel.idx ? 'true' : null,
        onclick: () => { panel.idx = i; renderPanel(); } }, e.label || e.id));
    });
    crumbs.hidden = panel.stack.length < 2;
  }
  async function renderPanel() {
    const e = panel.stack[panel.idx];
    const seq = ++panel.seq;
    const body = panel.el.querySelector('.wiki-panel-body');
    const title = panel.el.querySelector('.wiki-panel-title h2');
    title.textContent = e.label || '…';
    panel.el.querySelector('.wiki-page').textContent = pageName(e.file);
    renderBar();
    const res = await resolve(e);
    if (seq !== panel.seq) return;
    untypeset(body);
    body.replaceChildren();
    body.scrollTop = 0;
    if (res.error) {
      body.append(h('p', { class: 'wiki-panel-msg' }, res.error === 'fetch'
        ? 'This page cannot be loaded here (opened from a file?). Use “Go there”.' : 'Nothing to preview here. Use “Go there”.'));
    } else {
      e.label = res.label; title.textContent = res.label; renderBar();
      body.append(res.box);
      await typeset(body);
      trimContext(res.box);
    }
    savePanel();
    if (panel.kbd) title.focus({ preventScroll: true });
  }
  function savePanel() {
    if (panel.pinned && panel.open) SS.set('wiki-panel', { stack: panel.stack, idx: panel.idx, pinned: true });
    else SS.del('wiki-panel');
  }
  function restorePanel() {
    const s = SS.get('wiki-panel');
    if (!s || !s.stack || !s.stack.length) return;
    panel.stack = s.stack; panel.idx = Math.min(s.idx, s.stack.length - 1); panel.pinned = true;
    showPanel(); renderPanel();
  }

  // ---------------------------------------------------------------- sidebar
  let spyItems = [];
  function buildSidebar() {
    const sb = h('nav', { id: 'wiki-sidebar', class: 'wiki-chrome', 'aria-label': 'Notes' });
    const head = h('div', { class: 'wiki-sb-head' },
      h('a', { class: 'wiki-sb-title', href: abs('index.html'), html: SITE_MAP.title + '<span>' + (SITE_MAP.subtitle || '') + '</span>' }),
      iconBtn('hide', 'Hide the sidebar', toggleSidebar, { class: 'wiki-icon-btn wiki-sb-close' }));
    const scroll = h('div', { class: 'wiki-sb-scroll' });
    const group = (label, parts) => {
      scroll.append(h('div', { class: 'wiki-sb-label' }, label));
      const ul = h('ul', { class: 'wiki-parts' });
      for (const p of parts) {
        const cur = p.file === CURRENT;
        const li = h('li', { class: 'wiki-part' + (cur ? ' current' : '') },
          h('a', { class: 'wiki-part-link', href: abs(p.file), html: p.title, 'aria-current': cur ? 'page' : null }));
        if (cur) { const secs = sectionList(); if (secs.children.length) li.append(secs); }
        ul.append(li);
      }
      scroll.append(ul);
    };
    const groups = [...new Set(ALL.map((p) => p.group || 'Notes'))];
    for (const g of groups) group(g, ALL.filter((p) => (p.group || 'Notes') === g));
    scroll.append(h('div', { class: 'wiki-sb-label' }, 'This page'),
      h('button', { type: 'button', class: 'wiki-tool-btn', onclick: () => window.print() }, 'Print'));
    sb.append(head, scroll);
    const menu = iconBtn('menu', 'Contents', () => {
      if (wide()) toggleSidebar(); else root.classList.toggle('wiki-drawer-open');
    });
    menu.id = 'wiki-menu-btn'; menu.classList.add('wiki-chrome');
    const backdrop = h('div', { id: 'wiki-backdrop', class: 'wiki-chrome', onclick: () => root.classList.remove('wiki-drawer-open') });
    document.body.prepend(menu, backdrop, sb);
    sb.addEventListener('click', (e) => {
      const a = e.target.closest('a');
      if (a && !wide()) root.classList.remove('wiki-drawer-open');
    });
  }
  function sectionList() {
    const ul = h('ul', { class: 'wiki-secs' });
    spyItems = [];
    const heads = document.querySelectorAll(editing() ? '.ProseMirror h3[id], .ProseMirror h4[id]' : 'details.sec > summary > h3[id], details.sec h4[id]');
    for (const hd of heads) {
      if (chromeEl(hd)) continue;
      const sub = hd.tagName === 'H4';
      const a = h('a', { href: '#' + hd.id });
      const clone = document.importNode(hd, true);
      clone.querySelectorAll('[data-tex]').forEach((x) => x.replaceWith('\\(' + x.dataset.tex + '\\)'));
      clone.querySelectorAll('.ProseMirror-widget, .ProseMirror-trailingBreak, .ProseMirror-separator').forEach((x) => x.remove());
      clone.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
      const txt = clone.innerHTML.trim();
      const m = txt.match(/^(\d+(?:\.\d+)*)\.?\s+([\s\S]*)$/); // "3. Title" or "3.1 Title"
      if (m) a.append(h('span', { class: 'wiki-num' }, m[1]), h('span', { html: m[2] }));
      else a.append(h('span', { html: txt }));
      ul.append(h('li', { class: sub ? 'sub' : null }, a));
      spyItems.push({ hd, a });
    }
    return ul;
  }
  /** Lists the sections of the current page again (the editor calls it after a save). */
  function refreshSections() {
    const li = document.querySelector('.wiki-part.current');
    if (!li) return;
    const old = li.querySelector('.wiki-secs'), ul = sectionList();
    if (old) old.remove();
    if (ul.children.length) { li.append(ul); typeset(ul); spy(); }
  }
  function toggleSidebar() {
    root.classList.add('wiki-animate');
    if (!wide()) { root.classList.remove('wiki-drawer-open'); return; }
    const c = root.classList.toggle('wiki-sb-collapsed');
    LS.set('wiki-sb-collapsed', c);
    dock();
  }
  let spyRaf = 0;
  function spy() {
    spyRaf = 0;
    if (!spyItems.length) return;
    const line = window.innerHeight * 0.3;
    let cur = null;
    for (const it of spyItems) if (it.hd.getBoundingClientRect().top <= line && it.hd.getClientRects().length) cur = it;
    if (!cur && window.scrollY < 50) cur = null;
    for (const it of spyItems) {
      const on = it === cur;
      it.a.classList.toggle('active', on);
      if (on) it.a.setAttribute('aria-current', 'location'); else it.a.removeAttribute('aria-current');
    }
    if (cur) {
      const box = document.querySelector('.wiki-sb-scroll');
      const ar = cur.a.getBoundingClientRect(), br = box.getBoundingClientRect();
      if (ar.top < br.top + 8) box.scrollTop -= br.top + 8 - ar.top;
      else if (ar.bottom > br.bottom - 8) box.scrollTop += ar.bottom - br.bottom + 8;
    }
  }

  // ---------------------------------------------------------------- events
  function refLink(target) {
    const a = target && target.closest && target.closest('a[href]');
    if (!a || a.closest('#wiki-sidebar, #wiki-chip, .wiki-panel-bar, .wiki-crumbs')) return null;
    return a;
  }
  function onClick(e) {
    if (e.defaultPrevented || e.button !== 0) return;
    const a = refLink(e.target);
    if (!a) {
      // same-page hash links in the chrome (sidebar): open collapsed ancestors of the target
      const s = e.target.closest && e.target.closest('a[href^="#"]');
      if (s) openAncestors(document.getElementById(decodeURIComponent(s.getAttribute('href').slice(1))));
      return;
    }
    const ref = parseRef(a);
    if (!ref) return;
    if (editing() && a.closest('.ProseMirror') && !(e.ctrlKey || e.metaKey)) return; // the editor's click
    if (e.shiftKey || e.altKey) return; // browser default (new window, download)
    const inPanel = !!a.closest('#wiki-panel'), inPop = !!a.closest('#wiki-pop');
    e.preventDefault();
    const kbd = e.detail === 0;
    if (e.ctrlKey || e.metaKey || !previewableSync(ref)) {
      goThere(ref, inPanel || inPop ? null : a);
      return;
    }
    hidePop();
    if (inPanel || (inPop && panel.open)) openPanel(ref, { push: true, kbd });
    else openPanel(ref, { push: panel.pinned, originEl: a, kbd });
  }
  function onOver(e) {
    const a = refLink(e.target);
    if (!a) return;
    if (a.closest('#wiki-pop')) { clearTimeout(hideTimer); return; }
    const ref = parseRef(a);
    if (!ref || !ref.id || (!previewableSync(ref) && ref.file === CURRENT)) return;
    if (!a.classList.contains('wiki-ref')) a.classList.add('wiki-ref');
    schedulePop(a);
  }
  function onOut(e) {
    const a = refLink(e.target);
    if (!a || a.closest('#wiki-pop')) return;
    if (e.relatedTarget && a.contains(e.relatedTarget)) return;
    if (e.relatedTarget && pop.contains(e.relatedTarget)) return;
    scheduleHide();
  }
  function onFocusIn(e) {
    const a = refLink(e.target);
    if (!a || a.closest('#wiki-pop') || !a.matches(':focus-visible')) return;
    const ref = parseRef(a);
    if (ref && ref.id && (previewableSync(ref) || ref.file !== CURRENT)) schedulePop(a);
  }
  function onFocusOut(e) {
    const a = refLink(e.target);
    if (a && !(e.relatedTarget && pop.contains(e.relatedTarget))) scheduleHide();
  }
  function onKey(e) {
    if (e.key === 'Escape') {
      if (pop && !pop.hidden) { hidePop(); return; }
      if (root.classList.contains('wiki-drawer-open')) { root.classList.remove('wiki-drawer-open'); return; }
      if (panel.open && (!panel.pinned || panel.el.contains(document.activeElement))) closePanel(true);
    } else if (e.altKey && panel.open && panel.el.contains(document.activeElement)) {
      if (e.key === 'ArrowLeft') { panelStep(-1); e.preventDefault(); }
      if (e.key === 'ArrowRight') { panelStep(1); e.preventDefault(); }
    }
  }

  // ---------------------------------------------------------------- used by the editor
  window.wiki = {
    current: CURRENT, pageName, capturePos, restorePos, refreshSections,
    /** Forget the copies of the pages kept for the previews. */
    forget() { docs.clear(); docSync.clear(); },
  };

  // ---------------------------------------------------------------- start
  let userScrolled = false;
  function init() {
    buildSidebar(); buildPop(); buildPanel(); buildChip();
    // Arrival from another page through "Go there": attach the origin to this history entry.
    const arr = SS.get('wiki-arrival');
    if (arr && arr.href === location.href) {
      SS.del('wiki-arrival');
      try { history.replaceState(Object.assign({}, history.state, { wikiFrom: arr.from }), ''); } catch (e) { /* ignore */ }
    }
    updateChip();
    restorePanel();

    document.addEventListener('click', onClick);
    document.addEventListener('mouseover', onOver);
    document.addEventListener('mouseout', onOut);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', () => { if (!spyRaf) spyRaf = requestAnimationFrame(spy); if (pop && !pop.hidden && !pop.matches(':hover')) hidePop(); }, { passive: true });
    window.addEventListener('resize', () => { dock(); spy(); });
    for (const ev of ['wheel', 'touchstart', 'keydown', 'pointerdown']) window.addEventListener(ev, () => { userScrolled = true; }, { passive: true, once: true });
    window.addEventListener('hashchange', () => {
      const el = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (el && el.matches('h3, h4')) openAncestors(el);
      else if (el) scrollToTarget(el, false);
    });
    window.addEventListener('popstate', (e) => {
      updateChip();
      const pos = e.state && e.state.wikiPos;
      if (pos) requestAnimationFrame(() => restorePos(pos));
      else if (location.hash) openAncestors(document.getElementById(decodeURIComponent(location.hash.slice(1))));
    });
    window.addEventListener('pageshow', (e) => { if (e.persisted) { updateChip(); dock(); } });
    let closed = [];
    window.addEventListener('beforeprint', () => { closed = [...document.querySelectorAll('details:not([open])')]; closed.forEach((d) => { d.open = true; }); });
    window.addEventListener('afterprint', () => { closed.forEach((d) => { d.open = false; }); });

    // Initial position: reveal the hash target (or restore a recorded position) once the formulas are typeset.
    const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    const backForward = nav && nav.type === 'back_forward';
    const st = history.state || {};
    if (location.hash) openAncestors(document.getElementById(decodeURIComponent(location.hash.slice(1))));
    mjReady().then(() => requestAnimationFrame(() => {
      if (backForward && st.wikiPos) restorePos(st.wikiPos);
      else if (location.hash && !userScrolled) {
        const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
        if (el && !el.matches('h3, h4')) scrollToTarget(el, false);
        else if (el) el.scrollIntoView();
      }
      spy();
      typeset(document.getElementById('wiki-sidebar'));
    }));
    spy();
    setTimeout(() => root.classList.add('wiki-animate'), 400);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
