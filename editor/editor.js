// The editor: opens the current page of the wiki for editing in place. Added to the pages by edit.py; see README.md for its use.
import { EditorState, Plugin, PluginKey, TextSelection, NodeSelection, Selection } from 'prosemirror-state';
import { EditorView, Decoration, DecorationSet } from 'prosemirror-view';
import { Fragment, Slice } from 'prosemirror-model';
import { history, undo, redo } from 'prosemirror-history';
import { keymap } from 'prosemirror-keymap';
import { baseKeymap, chainCommands, toggleMark, setBlockType, wrapIn, lift } from 'prosemirror-commands';
import { inputRules, InputRule, wrappingInputRule, textblockTypeInputRule } from 'prosemirror-inputrules';
import { wrapInList, splitListItem, liftListItem, sinkListItem } from 'prosemirror-schema-list';
import { dropCursor } from 'prosemirror-dropcursor';
import { gapCursor } from 'prosemirror-gapcursor';
import { tableEditing, goToNextCell, addRowAfter, addColumnAfter, deleteRow, deleteColumn, deleteTable, isInTable, toggleHeaderRow } from 'prosemirror-tables';
import { schema, KINDS, TAG, load, save, loses, displayNode } from './format.js';

const N = schema.nodes, M = schema.marks;
const PAGE = window.wiki.current;
const root = document.documentElement;
let view = null, server = null, popup = null;

// ---------------------------------------------------------------- small tools
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list') el[k] = v; else if (v != null) el.setAttribute(k, v);
  }
  el.append(...kids.filter((x) => x != null));
  return el;
}
async function api(name, data) {
  let r;
  try { r = await (await fetch('/api/' + name, { method: 'POST', headers: { 'X-Token': window.EDIT_TOKEN }, body: JSON.stringify(data) })).json(); } catch (e) { r = { error: 'edit.py is not running' }; }
  if (r.error) throw new Error(r.error);
  return r;
}
const session = { get: (k) => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { /* unavailable */ } } };

// ---------------------------------------------------------------- formulas
let metrics = null;
const mathReady = new Promise((res) => (function wait() { const J = window.MathJax; if (J && J.startup && J.startup.promise && J.tex2chtmlPromise) J.startup.promise.then(res); else setTimeout(wait, 40); })());
let sheet = 0;
function flushSheet() { // the style sheet of the glyphs in use, updated once per batch of formulas
  if (!sheet) sheet = requestAnimationFrame(() => { sheet = 0; const d = MathJax.startup.document; d.clear(); d.updateDocument(); });
}
async function typeset(el, tex, display) {
  const job = (el.job = (el.job || 0) + 1);
  if (!el.firstChild) el.textContent = tex;
  await mathReady;
  metrics = metrics || MathJax.getMetricsFor(view ? view.dom : document.body, true);
  let out;
  try { out = await MathJax.tex2chtmlPromise(tex, { ...metrics, display }); } catch (e) { out = h('span', { className: 'pm-error' }, tex); }
  if (job !== el.job) return;
  out = out.cloneNode(true); out.removeAttribute('tabindex'); // without the menu of MathJax, which would take clicks and keys
  el.replaceChildren(out);
  flushSheet();
}
/** Fills el with a text that contains \( \). */
function rich(el, s) {
  s.split(/(\\\(.*?\\\))/s).forEach((p, i) => { if (i % 2) { const m = h('span'); el.append(m); typeset(m, p.slice(2, -2), false); } else el.append(p); });
  return el;
}

// ---------------------------------------------------------------- numbers
// The numbers of this page are computed here at every change; those of the other pages come from the server.
function idOf(n) { // the id of a figure can be inside its HTML, where scripts look for it
  let id = n.attrs.id;
  if (!id && n.type === N.figure) n.descendants((c) => { const m = !id && c.attrs.html && c.attrs.html.match(/\bid="(fig-[^"]+)"/); if (m) id = m[1]; });
  return id;
}
function newNumbers(doc) {
  const me = server.index[PAGE], count = me ? { ...me.start } : { eq: 0, Figure: 0, statement: 0 }, prefix = me ? me.prefix : '';
  const at = new Map(), labels = {}, notes = [];
  for (const [f, p] of Object.entries(server.index)) for (const o of p.objects) if (o.num) { labels[f + '#' + o.id] = o; if (f === PAGE) labels['#' + o.id] = o; }
  doc.descendants((n, pos) => {
    const a = n.attrs;
    if (a.html) { // numbered objects in HTML that is kept verbatim
      count.eq += (a.html.match(new RegExp(TAG.source, 'g')) || []).length;
      for (const m of a.html.matchAll(/callout-title">\s*[A-Z][a-z]+\s+[A-Z.]*[\d?]|<summary>(?:<b>)?Figure\s+[A-Z.]*[\d?]/g)) count[m[0].includes('Figure') ? 'Figure' : 'statement']++;
    }
    const kind = n.type === N.callout && a.num ? a.kind : n.type === N.figure && a.num ? 'Figure' : n.type === N.display && (a.num || TAG.test(a.tex)) ? 'eq' : null;
    if (n.type === N.fnref && !notes.includes(a.id)) notes.push(a.id);
    if (!kind) return;
    const num = prefix + ++count[kind === 'eq' || kind === 'Figure' ? kind : 'statement'];
    at.set(pos, num);
    const id = idOf(n);
    if (id) labels['#' + id] = labels[PAGE + '#' + id] = { kind, num };
  });
  const refText = (a) => {
    const o = labels[a.to];
    if (!o) return a.text;
    if (o.kind === 'eq') return '(' + o.num + ')';
    const m = a.text.match(/^(.*?)\b[A-Z][a-z]+\s+\S+$/s);
    return (m ? m[1] : '') + o.kind + ' ' + o.num;
  };
  return { at, labels, notes, refText };
}
const numKey = new PluginKey('numbers');
function decorate(doc) {
  const nums = newNumbers(doc), deco = [];
  const add = (pos, n, label) => deco.push(Decoration.node(pos, pos + n.nodeSize, { 'data-n': label }, { label }));
  doc.descendants((n, pos) => {
    const a = n.attrs;
    if (n.type === N.callout) add(pos + 1, n.child(0), a.kind + (a.num ? ' ' + nums.at.get(pos) : ''));
    else if (n.type === N.figure && a.num) add(pos + 1, n.child(0), 'Figure ' + nums.at.get(pos));
    else if (n.type === N.display) add(pos, n, nums.at.get(pos) || '');
    else if (n.type === N.ref) add(pos, n, nums.refText(a));
    else if (n.type === N.fnref) add(pos, n, String(nums.notes.indexOf(a.id) + 1));
    else if (n.type === N.footnote) add(pos, n, String(nums.notes.indexOf(a.id) + 1 || '–'));
  });
  return { nums, deco: DecorationSet.create(doc, deco) };
}
const numbers = new Plugin({
  key: numKey,
  state: { init: (_, s) => decorate(s.doc), apply: (tr, v) => (tr.docChanged || tr.getMeta(numKey) ? decorate(tr.doc) : v) },
  props: {
    decorations(s) {
      const { deco } = numKey.getState(s), { empty, $from } = s.selection;
      if (!empty || !$from.nodeBefore || $from.nodeBefore.type !== N.display || $from.nodeAfter) return deco;
      return deco.add(s.doc, [Decoration.node($from.before(), $from.after(), { class: 'pm-after' })]);
    },
  },
});
const labelIn = (decos) => { const d = decos.find((x) => x.spec.label != null); return d ? d.spec.label : ''; };

// ---------------------------------------------------------------- how the nodes look
class Atom {
  constructor(node, getPos, decos) { this.node = node; this.getPos = getPos; this.dom = h('span', { className: 'pm-atom pm-' + node.type.name, contentEditable: 'false' }); this.draw(labelIn(decos)); }
  draw(label) {
    const { type, attrs: a } = this.node, el = this.dom;
    this.label = label;
    if (type === N.math) { el.dataset.tex = a.tex; typeset(el, a.tex || '\\square', false); } else if (type === N.display) {
      el.classList.add('math');
      if (a.id) el.id = a.id; else el.removeAttribute('id');
      this.preview(a.tex);
    } else if (type === N.ref) el.replaceChildren(h('a', { href: a.to, title: a.to + ' (Ctrl-click to follow)' }, label));
    else if (type === N.fnref) el.replaceChildren(h('sup', { className: 'fn', title: 'Go to the footnote' }, h('a', {}, label)));
    else el.replaceChildren(h('span', { className: 'pm-chip', title: 'HTML: double-click to edit' }, a.html.startsWith('<!--') ? 'comment' : 'HTML'));
  }
  preview(tex) {
    const display = this.node.type === N.display;
    const t = display ? (this.node.attrs.num ? tex + '\\tag{' + this.label + '}' : tex.replace(TAG, () => '\\tag{' + this.label + '}')) : tex;
    typeset(this.dom, t || '\\square', display);
  }
  update(node, decos) {
    if (node.type !== this.node.type) return false;
    const label = labelIn(decos), same = node.sameMarkup(this.node) && label === this.label;
    this.node = node;
    if (!same) this.draw(label);
    return true;
  }
  ignoreMutation() { return true; }
}
/** The title of a statement or of a figure: its label is drawn before the editable text. */
class Title {
  constructor(node, getPos, decos) {
    this.type = node.type;
    this.label = h('span', { className: 'pm-label', contentEditable: 'false', title: 'Kind, number and label', onmousedown: (e) => { e.preventDefault(); properties(getPos() - 1, this.dom); } });
    this.contentDOM = h('span', { className: 'pm-title' });
    this.dom = h('div', { className: node.type === N.callout_title ? 'callout-title' : 'pm-summary' }, this.label, this.contentDOM);
    this.update(node, decos);
  }
  update(node, decos) { if (node.type !== this.type) return false; this.label.textContent = labelIn(decos); this.contentDOM.dataset.empty = node.childCount ? '' : '1'; return true; }
  ignoreMutation(m) { return !this.contentDOM.contains(m.target); }
}
class Html {
  constructor(node, getPos) { this.getPos = getPos; this.dom = h('div', { className: 'pm-html', contentEditable: 'false', title: 'Double-click to edit the HTML' }); this.update(node); }
  update(node) {
    if (node.type !== N.html) return false;
    const inert = new DOMParser().parseFromString(node.attrs.html, 'text/html').body; // scripts do not run here
    inert.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'));
    const t = inert.textContent.trim();
    this.dom.replaceChildren(h('span', { className: 'pm-chip' }, node.attrs.html.startsWith('<!--') ? 'comment' : 'HTML'), ...(t || inert.querySelector('img, svg') ? inert.childNodes : []));
    if (!t && node.attrs.html.startsWith('<!--')) this.dom.append(h('small', {}, node.attrs.html.slice(4, -3).trim().slice(0, 200)));
    return true;
  }
  ignoreMutation() { return true; }
}
const titleView = (n, v, g, d) => new Title(n, g, d);

// ---------------------------------------------------------------- popups: TeX source, HTML source, properties, lists
function closePopup(commit = true) { const p = popup; if (!p) return; popup = null; p.el.remove(); if (commit && p.commit) p.commit(); }
function openPopup(anchor, el, commit) {
  closePopup();
  el.classList.add('pm-popup', 'wiki-chrome');
  document.body.append(el);
  popup = { el, commit };
  place(anchor);
  return popup;
}
function place(anchor) {
  if (!popup) return;
  const r = anchor.getBoundingClientRect(), el = popup.el;
  const below = r.bottom + 8 + el.offsetHeight < window.innerHeight || r.top < el.offsetHeight + 60;
  el.style.left = Math.max(8, Math.min(r.left, window.innerWidth - el.offsetWidth - 12)) + window.scrollX + 'px';
  el.style.top = (below ? r.bottom + 8 : r.top - el.offsetHeight - 8) + window.scrollY + 'px';
}
document.addEventListener('mousedown', (e) => { if (popup && !popup.el.contains(e.target)) closePopup(); }, true);

/** TeX as copied from a paper -> TeX of a display of the wiki. */
function cleanTex(tex) {
  const m = tex.match(/\\label\{([^}]*)\}/);
  tex = tex.replace(/\s*\\label\{[^}]*\}/g, '').replace(/\\(begin|end)\{equation\*?\}/g, '').replace(/\\(begin|end)\{(align|gather)\*?\}/g, '\\$1{$2ed}').replace(/\\(begin|end)\{multline\*?\}/g, '\\$1{gathered}').trim();
  return { tex, id: m && slug(m[1].replace(/:/g, '-')) };
}
const slug = (s) => s.replace(/\\[a-zA-Z]+/g, ' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').split('-').slice(0, 7).join('-');
function freeId(id, doc) { const used = new Set(); doc.descendants((n) => { if (n.attrs.id) used.add(n.attrs.id); }); let k = 1, r = id; while (used.has(r)) r = id + '-' + String.fromCharCode(97 + k++ % 26) + (k > 26 ? k : ''); return r; }
const usedBy = (id) => server.used[PAGE + '#' + id] || [];

/** Changes a label, together with the references to it on this page. */
function relabel(tr, pos, id) {
  const node = tr.doc.nodeAt(pos), old = node.attrs.id;
  if (old === id) return;
  tr.setNodeMarkup(pos, null, { ...node.attrs, id }, node.marks);
  if (old && id) tr.doc.descendants((n, p) => { if (n.type === N.ref && (n.attrs.to === '#' + old || n.attrs.to === PAGE + '#' + old)) tr.setNodeMarkup(p, null, { ...n.attrs, to: '#' + id }, n.marks); });
}
function labelField(id) {
  const users = id ? usedBy(id) : [];
  const input = h('input', { type: 'text', value: id || '', placeholder: 'automatic', disabled: !!users.length, spellcheck: false });
  return { input, row: h('label', { title: users.length ? 'Used on ' + users.join(', ') + '; it can only be changed in the source' : 'The permanent name that references use' }, 'Label ', input) };
}

/** Opens the source of the formula at pos; the formula itself shows the result while typing. */
function editMath(pos, atEnd = true) {
  const node = view.state.doc.nodeAt(pos), nv = view.nodeDOM(pos) && atomOf(pos);
  if (!node || !nv) return;
  let display = node.type === N.display, after = true;
  const area = h('textarea', { value: node.attrs.tex, rows: 1, spellcheck: false, placeholder: 'TeX' });
  const num = h('input', { type: 'checkbox', checked: !!node.attrs.num }), lab = labelField(node.attrs.id);
  const err = h('div', { className: 'pm-tex-error' });
  const kind = h('button', { type: 'button', title: 'Inline or displayed formula', onclick: () => { display = !display; draw(); area.focus(); } });
  const el = h('div', { className: 'pm-tex' }, area, err, h('div', { className: 'pm-row' }, kind, h('label', { className: 'pm-only-display' }, num, ' Numbered'), h('span', { className: 'pm-only-display' }, lab.row)));
  const draw = () => {
    kind.textContent = display ? 'Display' : 'Inline';
    el.classList.toggle('is-display', display);
    area.style.height = 'auto'; area.style.height = area.scrollHeight + 2 + 'px';
    nv.preview(cleanTex(area.value).tex);
    setTimeout(() => { const e = nv.dom.querySelector('mjx-merror'); err.textContent = e ? e.getAttribute('data-mjx-error') || e.textContent : ''; }, 60);
  };
  const done = (dir) => { after = dir; closePopup(); view.focus(); };
  const commit = () => {
    nv.dom.classList.remove('pm-open');
    const tr = view.state.tr, c = cleanTex(area.value);
    let size = 1;
    if (!c.tex) { tr.delete(pos, pos + 1); size = 0; } else {
      const id = lab.input.disabled ? node.attrs.id : slug2(lab.input.value) || c.id || null;
      const neu = display ? N.display.create({ tex: c.tex, num: num.checked, id }, null, node.marks) : N.math.create({ tex: c.tex }, null, node.marks);
      if (neu.eq(node)) nv.draw(nv.label);
      else {
        if (node.type === neu.type && node.attrs.id && id !== node.attrs.id) relabel(tr, pos, id);
        tr.replaceWith(pos, pos + 1, neu);
      }
    }
    tr.setSelection(TextSelection.create(tr.doc, after ? pos + size : pos));
    view.dispatch(tr);
  };
  area.addEventListener('input', draw);
  num.addEventListener('change', () => area.focus());
  area.addEventListener('keydown', (e) => {
    const s = area.selectionStart, t = area.selectionEnd, v = area.value, put = (x, back) => { e.preventDefault(); document.execCommand('insertText', false, x); area.selectionStart = area.selectionEnd -= back; };
    const first = !v.slice(0, s).includes('\n'), last = !v.slice(t).includes('\n');
    if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey || (!display && !e.shiftKey)))) { e.preventDefault(); done(true); } else if ((e.key === 'ArrowRight' && s === t && s === v.length) || (e.key === 'ArrowDown' && last)) { e.preventDefault(); done(true); } else if ((e.key === 'ArrowLeft' && t === 0) || (e.key === 'ArrowUp' && first)) { e.preventDefault(); done(false); } else if (e.key === '$' && v[s - 1] !== '\\') { e.preventDefault(); if (!v && !display) { display = true; draw(); } else done(true); } else if (e.key === 'Backspace' && !v) { e.preventDefault(); done(true); } else if (e.key === '{' && s === t && v[s - 1] !== '\\') put('{}', 1); else if (e.key === '}' && s === t && v[s] === '}' && v[s - 1] !== '\\') { e.preventDefault(); area.selectionStart = area.selectionEnd = s + 1; }
  });
  lab.input.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); done(true); } });
  openPopup(nv.dom, el, commit);
  nv.dom.classList.add('pm-open');
  draw(); place(nv.dom); area.focus();
  area.selectionStart = area.selectionEnd = atEnd ? area.value.length : 0;
}
const slug2 = (s) => s.trim().replace(/[^\w.-]+/g, '-');
const views = new WeakMap();
const atomOf = (pos) => views.get(view.nodeDOM(pos));

function editHtml(pos) {
  const node = view.state.doc.nodeAt(pos), dom = view.nodeDOM(pos);
  const area = h('textarea', { value: node.attrs.html, rows: Math.min(18, node.attrs.html.split('\n').length + 1), spellcheck: false });
  openPopup(dom, h('div', { className: 'pm-tex is-html' }, area), () => {
    if (area.value === node.attrs.html) return;
    view.dispatch(area.value.trim() ? view.state.tr.setNodeMarkup(pos, null, { html: area.value }) : view.state.tr.delete(pos, pos + node.nodeSize));
  });
  area.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closePopup(); view.focus(); } });
  area.focus();
}

/** Kind, number, label and removal of the box, or the label of the heading, at pos. */
function properties(pos, anchor) {
  const node = view.state.doc.nodeAt(pos), a = node.attrs, lab = labelField(a.id), el = h('div', { className: 'pm-props' });
  const kind = h('select', {}, ...KINDS.map((k) => h('option', { selected: k === a.kind }, k))), num = h('input', { type: 'checkbox', checked: !!a.num });
  const img = node.type === N.figure && node.childCount > 1 && node.child(1).type === N.image ? node.child(1) : null, width = h('input', { type: 'text', value: img ? img.attrs.width || '' : '', placeholder: 'e.g. 60%', size: 6 });
  if (node.type === N.callout) el.append(kind);
  if ('num' in a) el.append(h('label', {}, num, ' Numbered'));
  if (img) el.append(h('label', {}, 'Width ', width));
  el.append(lab.row);
  if (node.type.spec.isolating) el.append(h('button', { type: 'button', title: 'Keep the text, without the box', onclick: () => { closePopup(false); const body = []; node.forEach((c, _, i) => { if (i || c.childCount) body.push(i ? c : N.paragraph.create(null, c.content)); }); view.dispatch(view.state.tr.replaceWith(pos, pos + node.nodeSize, body)); view.focus(); } }, 'Remove box'));
  openPopup(anchor || view.nodeDOM(pos), el, () => {
    const tr = view.state.tr, attrs = { ...a };
    if (node.type === N.callout && kind.value !== a.kind) { attrs.kind = kind.value; attrs.cls = null; }
    if ('num' in a) attrs.num = num.checked;
    tr.setNodeMarkup(pos, null, attrs);
    if (img && width.value !== (img.attrs.width || '')) tr.setNodeMarkup(pos + 1 + node.child(0).nodeSize, null, { ...img.attrs, width: width.value || null });
    if (!lab.input.disabled) relabel(tr, pos, slug2(lab.input.value) || null);
    if (!tr.doc.eq(view.state.doc)) view.dispatch(tr);
  });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); closePopup(); view.focus(); } });
  setTimeout(() => { const f = el.querySelector('select, input:not(:disabled)'); if (f) f.focus(); });
}
const LABELLED = [N.callout, N.figure, N.proof, N.heading];
function currentProperties() {
  const s = view.state.selection;
  if (s.node && s.node.type === N.display) return editMath(s.from);
  for (let d = s.$from.depth; d; d--) if (LABELLED.includes(s.$from.node(d).type)) return properties(s.$from.before(d));
  status('Put the cursor in a statement, a figure or a heading');
}

/** A searchable list; pick(item) is called with the chosen one. */
function chooser(items, pick, placeholder) {
  const input = h('input', { type: 'text', placeholder }), list = h('div', { className: 'pm-list' });
  let shown = [], cur = 0;
  const choose = (i) => { const it = shown[i]; closePopup(); view.focus(); if (it) pick(it); };
  const mark = () => [...list.children].forEach((c, i) => { c.classList.toggle('on', i === cur); if (i === cur) c.scrollIntoView({ block: 'nearest' }); });
  const draw = () => {
    const q = input.value.toLowerCase().split(/\s+/);
    shown = items.filter((it) => q.every((w) => it.search.includes(w))).slice(0, 40); cur = 0;
    list.replaceChildren(...shown.map((it, i) => h('div', { onmousedown: (e) => { e.preventDefault(); choose(i); } }, h('b', {}, it.label), rich(h('span'), it.text), h('small', {}, it.where))));
    mark();
  };
  input.addEventListener('input', draw);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); cur = Math.max(0, Math.min(shown.length - 1, cur + (e.key === 'ArrowDown' ? 1 : -1))); mark(); } else if (e.key === 'Enter') { e.preventDefault(); choose(cur); } else if (e.key === 'Escape') { e.preventDefault(); closePopup(); view.focus(); }
  });
  draw();
  openPopup(caret(), h('div', { className: 'pm-chooser' }, input, list));
  input.focus();
}
const caret = () => ({ getBoundingClientRect: () => { const c = view.coordsAtPos(view.state.selection.from); return { left: c.left, top: c.top, bottom: c.bottom }; } });

function insertReference() {
  closePopup();
  const items = [], nums = numKey.getState(view.state).nums, here = [];
  view.state.doc.descendants((n, pos) => {
    const a = n.attrs, num = nums.at.get(pos);
    if (n.type === N.display) here.push({ pos, node: n, label: num ? '(' + num + ')' : 'equation', text: '\\(' + a.tex.slice(0, 200) + '\\)' });
    if (n.type === N.callout && a.num) here.push({ pos, node: n, label: a.kind + ' ' + num, text: n.textBetween(0, n.content.size, ' ').slice(0, 90) });
    if (n.type === N.figure && a.num) here.push({ pos, node: n, label: 'Figure ' + num, text: n.child(0).textContent });
    if (n.type === N.heading && a.level > 1) here.push({ pos, node: n, label: 'Section', text: n.textBetween(0, n.content.size) });
  });
  for (const it of here) items.push({ ...it, where: 'this page', search: (it.label + ' ' + it.text + ' ' + (it.node.attrs.id || '') + ' this page').toLowerCase() });
  for (const [f, p] of Object.entries(server.index)) if (f !== PAGE) for (const o of p.objects) if (o.id) {
    const label = o.kind === 'eq' ? '(' + o.num + ')' : o.num ? o.kind + ' ' + o.num : o.kind === 'page' ? 'Page' : 'Section';
    items.push({ o, file: f, label, text: o.kind === 'eq' ? '\\(' + o.text + '\\)' : o.text, where: window.wiki.pageName(f), search: (label + ' ' + o.text + ' ' + o.id + ' ' + p.title).toLowerCase() });
  }
  chooser(items, (it) => {
    const tr = view.state.tr;
    let to, text = it.label, plain = false;
    if (it.node) { // on this page: make sure that it has a label, and a number
      const a = { ...it.node.attrs }, isEq = it.node.type === N.display;
      if (isEq && !nums.at.get(it.pos)) { a.num = true; text = '(?)'; }
      const id = idOf(it.node) || (a.id = autoId(it.node, tr.doc));
      if (a.id !== it.node.attrs.id || a.num !== it.node.attrs.num) tr.setNodeMarkup(it.pos, null, a, it.node.marks);
      to = '#' + id; plain = it.node.type === N.heading;
    } else { to = it.o.kind === 'page' ? it.file : it.file + '#' + it.o.id; plain = !it.o.num; }
    tr.replaceSelectionWith(plain ? schema.text(it.text.replace(/\\\(|\\\)/g, ''), [M.link.create({ href: to })]) : N.ref.create({ to, text }), false);
    view.dispatch(tr.scrollIntoView());
  }, 'Search equations, statements, sections, pages');
}

function autoId(node, doc) {
  const t = node.type;
  if (t === N.heading) return freeId(slug(node.textContent) || 'section', doc);
  if (t === N.callout || t === N.figure) return freeId([t === N.figure ? 'fig' : node.attrs.kind.toLowerCase(), slug(node.child(0).textContent) || rnd()].join('-'), doc);
  return freeId('eq-' + rnd(), doc);
}
const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => String.fromCharCode(97 + b % 26)).join('');
/** Labels for the numbered objects and headings that have none. */
function fillLabels(all) { // not where the cursor is, since the title may still be typed
  const tr = view.state.tr, from = view.state.selection.$from;
  tr.doc.descendants((n, pos) => {
    if ('id' in n.attrs && !idOf(n) && (n.attrs.num || n.type === N.heading) && (all || !(from.pos > pos && from.pos < pos + n.nodeSize && n.type !== N.display)) && (n.type !== N.heading || n.childCount)) tr.setNodeMarkup(pos, null, { ...n.attrs, id: autoId(n, tr.doc) }, n.marks);
  });
  if (tr.docChanged) view.dispatch(tr.setMeta('addToHistory', false).setMeta('labels', true));
}

// ---------------------------------------------------------------- commands
const inBox = ($p) => { for (let d = $p.depth; d; d--) if ([N.callout, N.proof, N.figure].includes($p.node(d).type)) return d; return 0; };
function insertAtom(node, open) {
  const { from, to } = view.state.selection;
  if (!view.state.selection.$from.parent.inlineContent) return false;
  view.dispatch(view.state.tr.replaceWith(from, to, node).scrollIntoView());
  if (open) editMath(from);
  return true;
}
function insertMath(display) {
  const { from, to, empty } = view.state.selection, tex = empty ? '' : view.state.doc.textBetween(from, to, ' ');
  insertAtom(display ? N.display.create({ tex }) : N.math.create({ tex }), true);
}
function insertBox(type, attrs, title) {
  const s = view.state, tr = s.tr, { $from, $to, empty } = s.selection;
  const head = (type === N.callout ? N.callout_title : N.summary).create(null, title ? schema.text(title) : null);
  const d = inBox($from);
  let pos;
  if (type === N.proof && empty && d && $from.node(d).type === N.callout) { // a proof goes after the statement
    pos = $from.after(d);
    tr.insert(pos, type.create(attrs, [head, N.paragraph.create()]));
  } else {
    const range = $from.blockRange($to);
    if (!range || !range.parent.canReplaceWith(range.startIndex, range.endIndex, type)) return status('Not possible here');
    pos = range.start;
    const body = [];
    for (let i = range.startIndex; i < range.endIndex; i++) body.push(range.parent.child(i));
    if (body.some((b) => b.type === N.heading)) return status('A box cannot contain a section heading');
    tr.replaceWith(range.start, range.end, type.create(attrs, [head, ...body]));
  }
  tr.setSelection(Selection.near(tr.doc.resolve(pos + 1 + head.nodeSize + 1)));
  view.dispatch(tr.scrollIntoView());
  view.focus();
}
/** Enter in an empty last paragraph of a box, or Ctrl-Enter anywhere in it: continue after the box. */
const leaveBox = (force) => (state, dispatch) => {
  const { $from, empty } = state.selection, d = inBox($from);
  if (!d || !empty) return false;
  const box = $from.node(d), last = $from.depth === d + 1 && $from.index(d) === box.childCount - 1 && !$from.parent.content.size && $from.parent.type === N.paragraph;
  if (!force && (!last || box.childCount < 3)) return false;
  if (dispatch) {
    const tr = state.tr, end = $from.after(d);
    tr.insert(end, N.paragraph.create());
    tr.setSelection(TextSelection.create(tr.doc, end + 1));
    if (last && box.childCount > 2) tr.delete($from.before(), $from.after());
    dispatch(tr.scrollIntoView());
  }
  return true;
};
const enterTitle = (state, dispatch) => { // Enter in a title moves to the text below it
  const { $from } = state.selection;
  if (![N.callout_title, N.summary].includes($from.parent.type)) return false;
  if (dispatch) dispatch(state.tr.setSelection(Selection.near(state.doc.resolve($from.after() + 1))).scrollIntoView());
  return true;
};
const backTitle = (state, dispatch) => { // Backspace at the start of the text of a box goes to its title
  const { $from, empty } = state.selection, d = inBox($from);
  if (!d || !empty || $from.parentOffset || $from.depth !== d + 1) return false;
  if ($from.index(d) > 1) return false;
  const box = $from.node(d), blank = box.childCount === 2 && !box.child(1).content.size && box.child(1).isTextblock && (!box.child(0).childCount || box.type === N.proof);
  if (dispatch) {
    if (blank) { const tr = state.tr.replaceWith($from.before(d), $from.after(d), N.paragraph.create()); dispatch(tr.setSelection(TextSelection.create(tr.doc, $from.before(d) + 1))); } else if ($from.index(d) === 1) dispatch(state.tr.setSelection(Selection.near(state.doc.resolve($from.before() - 1), -1)));
  }
  return true;
};
/** The arrow keys walk into a formula; Backspace and Delete first select it. */
const intoMath = (dir, remove) => (state) => {
  const s = state.selection;
  if (!s.empty || !s.$cursor) return false;
  const n = dir > 0 ? s.$cursor.nodeAfter : s.$cursor.nodeBefore;
  if (!n || (n.type !== N.math && n.type !== N.display)) return false;
  const pos = dir > 0 ? s.from : s.from - 1;
  if (remove) view.dispatch(state.tr.setSelection(NodeSelection.create(state.doc, pos))); else editMath(pos, dir < 0);
  return true;
};
function insertFootnote() {
  const s = view.state, id = freeId('fn-' + rnd(), s.doc);
  if (!s.selection.$from.parent.inlineContent || s.selection.$from.node(1).type === N.footnotes) return;
  const tr = s.tr.replaceWith(s.selection.to, s.selection.to, N.fnref.create({ id }));
  const note = N.footnote.create({ id }, N.paragraph.create());
  let at = null, list = false;
  tr.doc.forEach((n, off) => { if (n.type === N.footnotes) { list = true; at = off + n.nodeSize - 1; } });
  if (!list) at = tr.doc.content.size;
  tr.insert(at, list ? note : N.footnotes.create(null, note));
  tr.setSelection(Selection.near(tr.doc.resolve(at + (list ? 1 : 2) + 1)));
  view.dispatch(tr.scrollIntoView());
  view.focus();
}
function jump(type, id) { // between a footnote and its mark
  let to = null;
  view.state.doc.descendants((n, pos) => { if (to == null && n.type === type && n.attrs.id === id) to = pos; });
  if (to != null) view.dispatch(view.state.tr.setSelection(Selection.near(view.state.doc.resolve(type === N.footnote ? to + 2 : to + 1))).scrollIntoView());
}
function insertTable() {
  const cell = (t) => t.create(null, N.paragraph.create()), row = (t) => N.table_row.create(null, [cell(t), cell(t), cell(t)]);
  const s = view.state, tr = s.tr.replaceSelectionWith(N.table.create(null, [row(N.table_header), row(N.table_cell), row(N.table_cell)]));
  let at = null;
  tr.doc.nodesBetween(Math.max(0, s.selection.from - 1), tr.doc.content.size, (n, pos) => { if (at == null && n.type === N.table && pos >= s.selection.from - 1) at = pos; });
  if (at != null) tr.setSelection(TextSelection.create(tr.doc, at + 4)); // the first cell
  view.dispatch(tr.scrollIntoView());
}
function link() {
  closePopup();
  const { from, to, empty, $from } = view.state.selection, old = M.link.isInSet($from.marks()) || ($from.nodeAfter && M.link.isInSet($from.nodeAfter.marks));
  const input = h('input', { type: 'text', value: old ? old.attrs.href : '', placeholder: 'https://… or page.html', size: 40 });
  openPopup(caret(), h('div', { className: 'pm-props' }, h('label', {}, 'Link to ', input)));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closePopup(); view.focus(); }
    if (e.key !== 'Enter') return;
    e.preventDefault(); closePopup();
    const href = input.value.trim(), tr = view.state.tr;
    if (/^\s*javascript:/i.test(href)) return;
    if (empty && old) { // the whole link around the cursor
      const p = $from.parent, start = $from.start();
      p.forEach((n, off) => { if (old.isInSet(n.marks)) { tr.removeMark(start + off, start + off + n.nodeSize, old); if (href) tr.addMark(start + off, start + off + n.nodeSize, M.link.create({ href })); } });
    } else if (empty) { if (href) tr.insert(from, schema.text(href, [M.link.create({ href })])); } else { tr.removeMark(from, to, M.link); if (href) tr.addMark(from, to, M.link.create({ href })); }
    view.dispatch(tr); view.focus();
  });
  input.focus();
}
async function addImages(files, pos) {
  for (const f of files) {
    try {
      const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result.split(',')[1]); r.onerror = rej; r.readAsDataURL(f); });
      const { src } = await api('image', { name: f.name || 'image.png', data });
      const fig = N.figure.create(null, [N.summary.create(), N.image.create({ src })]), tr = view.state.tr;
      let $p = view.state.doc.resolve(pos == null ? view.state.selection.from : pos), at = $p.depth ? $p.after(1) : $p.pos;
      if ($p.depth && $p.node(1).type === N.footnotes) at = $p.before(1);
      tr.insert(at, fig);
      tr.setSelection(Selection.near(tr.doc.resolve(at + 2)));
      view.dispatch(tr.scrollIntoView());
    } catch (e) { status(e.message, true); }
  }
  view.focus();
}
function pickImage() { const i = h('input', { type: 'file', accept: 'image/*', multiple: true }); i.onchange = () => addImages(i.files); i.click(); }

// ---------------------------------------------------------------- typing and pasting
const mathRule = (re, display) => new InputRule(re, (state, m, start, end) => {
  if (state.selection.$from.parent.type.spec.code) return null;
  setTimeout(() => editMath(start));
  return state.tr.replaceWith(start, end, (display ? N.display : N.math).create());
});
const markRule = (re, type) => new InputRule(re, (state, m, start, end) => {
  if (!m[2].trim()) return null;
  const from = start + m[1].length;
  const tr = state.tr.replaceWith(from, end, schema.text(m[2], [type.create()]));
  return tr.removeStoredMark(type);
});
const headingRule = (re, level) => new InputRule(re, (state, m, start, end) => (state.selection.$from.depth === 1 ? state.tr.delete(start, end).setBlockType(start, start, N.heading, { level }) : null));
const rules = inputRules({ rules: [
  mathRule(/\$$/, false), mathRule(/\\\($/, false), mathRule(/\\\[$/, true),
  new InputRule(/(?:\[\[|\\ref|\\eqref)$/, (state, m, start, end) => { setTimeout(insertReference); return state.tr.delete(start, end); }),
  headingRule(/^#\s$/, 3), headingRule(/^##\s$/, 3), headingRule(/^###\s$/, 4),
  wrappingInputRule(/^[-+*]\s$/, N.bullet_list), wrappingInputRule(/^(\d+)[.)]\s$/, N.ordered_list, (m) => ({ start: m[1] === '1' ? null : m[1] }), () => false),
  wrappingInputRule(/^>\s$/, N.blockquote), textblockTypeInputRule(/^```$/, N.code_block),
  markRule(/(^|[^*])\*\*([^*]+)\*\*$/, M.strong), markRule(/(^|[^*])\*([^*\s][^*]*)\*$/, M.em), markRule(/(^|[^`])`([^`]+)`$/, M.code),
  new InputRule(/--$/, '–'), new InputRule(/–-$/, '—'),
] });

/** Text with TeX, as copied from a .tex file -> paragraphs. */
const TEXY = /\$[^$]+\$|\\\(|\\\[|\\begin\{(?:equation|align|gather|multline)|\\(?:emph|textbf|textit|eqref|ref)\{/;
function fromTex(s) {
  const re = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|(\\begin\{(equation|align|gather|multline)(\*?)\}[\s\S]+?\\end\{\4\5\})|\$([^$]+)\$|\\\(([\s\S]+?)\\\)|\\(emph|textit|textbf)\{([^{}]*)\}|\\(eqref|ref)\{([^}]*)\}/g;
  const txt = (t) => t.replace(/(^|[^\\])%.*$/gm, '$1').replace(/\s+/g, ' ').replace(/~/g, '\u00a0').replace(/---/g, '—').replace(/--/g, '–').replace(/``/g, '“').replace(/''/g, '”').replace(/\\([%&#_$])/g, '$1');
  return s.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n/).filter((p) => p.trim()).map((p) => {
    const out = [], put = (t) => { if (t) out.push(schema.text(t)); };
    let at = 0, m;
    while ((m = re.exec(p))) {
      put(txt(p.slice(at, m.index))); at = re.lastIndex;
      const d = m[1] || m[2] || m[3];
      if (d) { const c = cleanTex(d), n = displayNode(c.tex, c.id); out.push(N.display.create({ ...n.attrs, num: n.attrs.num || !!c.id || (!!m[3] && !m[5]) })); } else if (m[6] || m[7]) out.push(N.math.create({ tex: (m[6] || m[7]).trim() }));
      else if (m[8]) out.push(schema.text(m[9] || ' ', [(m[8] === 'textbf' ? M.strong : M.em).create()]));
      else { const id = slug(m[11].replace(/:/g, '-')); out.push(N.ref.create({ to: '#' + id, text: m[10] === 'eqref' ? '(?)' : 'Lemma ?' })); }
    }
    put(txt(p.slice(at)));
    return N.paragraph.create(null, out);
  });
}
const texSlice = (s) => { const p = fromTex(s); return p.length ? new Slice(Fragment.from(p), 1, 1) : Slice.empty; };

// ---------------------------------------------------------------- saving
let saved = null, hash = null, timer = 0, busy = false, conflict = false, blocked = false;
const nums = () => numKey.getState(view.state).nums;
const dirty = () => view && view.state.doc !== saved;
function status(text, bad) { const s = document.getElementById('pm-status'); if (!s) return; s.textContent = text; s.classList.toggle('bad', !!bad); }
function problems(r) {
  const b = document.getElementById('pm-problems'), list = [...r.errors, ...r.warnings];
  b.hidden = !list.length; b.textContent = list.length + (list.length === 1 ? ' problem' : ' problems'); b.title = list.join('\n');
  b.onclick = () => openPopup(b, h('div', { className: 'pm-props pm-problems' }, ...list.map((t) => h('div', {}, t))));
}
async function saveNow(force) {
  clearTimeout(timer);
  if (!view || busy || blocked || (conflict && !force)) return false;
  if (!dirty() && !force) return true;
  busy = true;
  let ok = false;
  try {
    fillLabels();
    const doc = view.state.doc;
    status('Saving…');
    const r = await api('save', { page: PAGE, body: save(doc, nums()), hash, force: !!force });
    if (r.conflict) { showConflict(); return false; }
    server = { ...server, index: r.index, used: r.used };
    hash = r.hash; saved = doc; ok = true; conflict = false;
    window.wiki.forget(); problems(r);
    view.dispatch(view.state.tr.setMeta(numKey, true).setMeta('addToHistory', false));
    window.wiki.refreshSections();
    status(dirty() ? '' : 'Saved');
    if (noted) note(); // its lines may have moved
  } catch (e) { status('Not saved: ' + e.message, true); timer = setTimeout(saveNow, 5000); } finally { busy = false; }
  if (ok && dirty()) schedule();
  return ok;
}
function schedule() { clearTimeout(timer); if (dirty()) { if (!conflict) status('…'); timer = setTimeout(() => (popup ? schedule() : saveNow()), 1200); } }
function showConflict() {
  if (conflict) return;
  conflict = true;
  status('Changed on disk', true);
  const bar = h('div', { id: 'pm-conflict', className: 'wiki-chrome' }, 'This page was changed outside the editor, and you have unsaved changes. ',
    h('button', { type: 'button', onclick: () => { bar.remove(); reload(); } }, 'Load the version on disk'), h('button', { type: 'button', onclick: () => { bar.remove(); saveNow(true); } }, 'Keep mine'));
  document.getElementById('pm-bar').after(bar);
}
async function reload() { // the version on disk, in the same place
  const pos = window.wiki.capturePos(), s = await api('source', { page: PAGE });
  conflict = false; server = s; hash = s.hash;
  view.updateState(makeState(load(s.body))); saved = view.state.doc;
  window.wiki.forget(); window.wiki.refreshSections(); window.wiki.restorePos(pos); problems(s); status('Loaded the new version');
}
async function watch() { // changes made by another program, such as an agent
  try {
    const r = await api('version', { page: PAGE });
    if (view ? r.hash !== hash && !busy : hash && r.hash !== hash) { if (!view) location.reload(); else if (dirty() || popup) showConflict(); else await reload(); }
    if (!view) hash = r.hash;
  } catch (e) { if (view) status(e.message, true); }
  setTimeout(watch, 2000);
}
window.addEventListener('beforeunload', (e) => { if (popup && popup.commit) closePopup(); if (dirty() && !blocked) { saveNow(); e.preventDefault(); } });

// ---------------------------------------------------------------- what is highlighted, noted in scratch/selection.md for agents
const MARK = '\ue000';
let noted = false, noteTimer = 0;
function editorSelection() { // the source of the page, with a mark at both ends of the selection
  const { state } = view, { selection: s } = state;
  if (s.empty) return null;
  const tr = state.tr, block = s.node && s.node.isBlock;
  let { from, to } = s;
  if (!block) {
    const a = s.$from.parent.inlineContent ? s : Selection.findFrom(s.$from, 1, true), b = s.$to.parent.inlineContent ? s : Selection.findFrom(s.$to, -1, true);
    if (!a || !b || a.from >= b.to) return null;
    from = a.from; to = b.to;
  }
  const mark = () => (block ? N.html.create({ html: MARK }) : schema.text(MARK));
  tr.insert(to, mark()).insert(from, mark());
  return { page: PAGE, body: save(tr.doc, newNumbers(tr.doc)) };
}
function pageSelection() { // while reading: the text with its TeX, and the lines of the blocks around it
  const s = getSelection();
  if (!s.rangeCount || s.isCollapsed) return null;
  const r = s.getRangeAt(0), copy = r.cloneContents(), M = window.MathJax, list = M && M.startup && M.startup.document ? [...M.startup.document.math] : [];
  const shown = [...document.querySelectorAll('mjx-container')].filter((e) => r.intersectsNode(e));
  copy.querySelectorAll('mjx-container').forEach((c, i) => {
    const m = list.find((x) => x.typesetRoot === shown[i]);
    if (m) c.replaceWith(m.display ? '\n\\[' + m.math.trim() + '\\]\n' : '\\(' + m.math + '\\)');
  });
  copy.querySelectorAll('p, li, div, h1, h3, h4, summary').forEach((e) => e.append('\n'));
  const text = copy.textContent.replace(/\n\s*\n/g, '\n').trim(), lines = [...document.querySelectorAll('[data-line]')].filter((e) => !e.closest('.wiki-chrome'));
  if (!text || !lines.length) return null;
  const start = r.cloneRange(), end = r.cloneRange(); start.collapse(true); end.collapse(false);
  let from = 0, to = 0;
  for (const e of lines) {
    const k = +e.dataset.line;
    if (!from || start.comparePoint(e, 0) <= 0) from = k;
    if (!to && end.comparePoint(e, 0) > 0) to = Math.max(from, k - 1);
  }
  return { page: PAGE, from, to: to || Math.max(from, +lines[lines.length - 1].dataset.line), text };
}
function note() {
  clearTimeout(noteTimer);
  noteTimer = setTimeout(async () => {
    try {
      const q = view ? editorSelection() : pageSelection();
      if (!q && !noted) return;
      noted = !!q;
      await api('select', q || {});
    } catch (e) { /* the selection is only a convenience */ }
  }, 300);
}
document.addEventListener('selectionchange', () => { if (!popup && document.hasFocus()) note(); });

// ---------------------------------------------------------------- pages and macros
async function pagesDialog() {
  closePopup();
  let list = (await api('source', { page: PAGE })).site.pages.map((p) => ({ ...p }));
  const rows = h('div'), field = (p, k, size, ph) => h('input', { type: 'text', value: p[k] || '', size, placeholder: ph, title: ph, onchange: (e) => { p[k] = e.target.value.trim(); } });
  const draw = () => rows.replaceChildren(...list.map((p, i) => h('div', { className: 'pm-row' },
    h('button', { type: 'button', disabled: !i, title: 'Move up', onclick: () => { list.splice(i - 1, 0, ...list.splice(i, 1)); draw(); } }, '↑'),
    h('button', { type: 'button', disabled: i === list.length - 1, title: 'Move down', onclick: () => { list.splice(i + 1, 0, ...list.splice(i, 1)); draw(); } }, '↓'),
    field(p, 'title', 34, 'Title in the menu'), field(p, 'group', 12, 'Group in the menu'), field(p, 'prefix', 4, 'Prefix of the numbers (A.)'), h('small', {}, p.file))));
  draw();
  const title = h('input', { type: 'text', size: 34, placeholder: 'Title of a new page' });
  const go = async (f) => { try { if (!(await saveNow())) return; await f(); } catch (e) { status(e.message, true); } };
  const el = h('div', { className: 'pm-props pm-dialog' }, rows,
    h('div', { className: 'pm-row' }, title, h('button', { type: 'button', onclick: () => title.value.trim() && go(async () => { const r = await api('new', { title: title.value }); location.href = r.file; }) }, 'Create page')),
    h('div', { className: 'pm-row' }, h('button', { type: 'button', onclick: () => go(async () => { await api('pages', { pages: list }); location.reload(); }) }, 'Save the menu')));
  openPopup(document.getElementById('pm-bar'), el);
}
async function macrosDialog() {
  closePopup();
  const area = h('textarea', { value: (await api('macros', {})).text, rows: 18, cols: 70, spellcheck: false });
  openPopup(document.getElementById('pm-bar'), h('div', { className: 'pm-props pm-dialog' }, h('div', {}, 'TeX macros of all pages'), area,
    h('div', { className: 'pm-row' }, h('button', { type: 'button', onclick: async () => { try { if (!(await saveNow())) return; await api('macros', { text: area.value }); location.reload(); } catch (e) { status(e.message, true); } } }, 'Save macros'))));
}

// ---------------------------------------------------------------- toolbar
const mod = /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl+';
function toolbar() {
  const run = (cmd) => () => { cmd(view.state, view.dispatch, view); view.focus(); };
  const btn = (label, title, onclick, cls) => h('button', { type: 'button', title, className: cls || '', onmousedown: (e) => e.preventDefault(), onclick: () => { closePopup(); onclick(); } }, label);
  const menu = (label, title, items) => {
    const b = btn(label + ' ▾', title, () => openPopup(b, h('div', { className: 'pm-menu' }, ...items.map(([t, f, hint]) => h('button', { type: 'button', onmousedown: (e) => e.preventDefault(), onclick: () => { closePopup(); f(); } }, t, hint ? h('small', {}, hint) : null)))));
    return b;
  };
  const blockType = (type, attrs) => () => { if (!setBlockType(type, attrs)(view.state, view.dispatch)) status('Not possible here'); view.focus(); };
  const sep = () => h('span', { className: 'pm-sep' });
  return h('div', { id: 'pm-bar', className: 'wiki-chrome' },
    menu('Text', 'Kind of paragraph', [['Paragraph', blockType(N.paragraph), mod + '0'], ['Section', blockType(N.heading, { level: 3 }), '# '], ['Subsection', blockType(N.heading, { level: 4 }), '### '], ['Page title', blockType(N.heading, { level: 1 })],
      ['Quotation', run(wrapIn(N.blockquote))], ['Bulleted list', run(wrapInList(N.bullet_list)), '- '], ['Numbered list', run(wrapInList(N.ordered_list)), '1. '], ['List (i), (ii)', run(wrapInList(N.ordered_list, { type: 'i' }))], ['Lift out of list or quotation', run(chainCommands(liftListItem(N.list_item), lift))], ['Code', blockType(N.code_block)]]),
    btn(h('b', {}, 'B'), 'Bold (' + mod + 'B)', run(toggleMark(M.strong))), btn(h('i', {}, 'I'), 'Italic (' + mod + 'I)', run(toggleMark(M.em))), btn('Link', 'Link (' + mod + 'K)', link), sep(),
    btn('$x$', 'Formula: type $ (' + mod + 'M)', () => insertMath(false)), btn('$$', 'Displayed formula: type $$ or \\[ (' + mod + 'Shift+M)', () => insertMath(true)),
    btn('Reference', 'Reference: type [[ or \\ref (' + mod + 'Shift+R)', insertReference), sep(),
    menu('Statement', 'Theorem, lemma, …', KINDS.map((k) => [k, () => insertBox(N.callout, { kind: k, num: k !== 'Remark' })])),
    btn('Proof', 'Proof (' + mod + 'Shift+P)', () => insertBox(N.proof, null, 'Proof.')), btn('Label', 'Kind, number and label of the statement, figure or heading at the cursor', currentProperties), sep(),
    menu('Insert', '', [['Footnote', insertFootnote], ['Figure from an image…', pickImage], ['Table', insertTable], ['Horizontal rule', () => view.dispatch(view.state.tr.replaceSelectionWith(N.horizontal_rule.create()))], ['HTML', () => view.dispatch(view.state.tr.replaceSelectionWith(N.html.create({ html: '<div class="figure interactive" id="fig-name"></div>' })))]]),
    menu('Table', 'Rows and columns', [['Add row', run(addRowAfter)], ['Add column', run(addColumnAfter)], ['Delete row', run(deleteRow)], ['Delete column', run(deleteColumn)], ['Header row', run(toggleHeaderRow)], ['Delete table', run(deleteTable)]]),
    btn('↶', 'Undo (' + mod + 'Z)', run(undo)), btn('↷', 'Redo (' + mod + 'Y)', run(redo)),
    h('span', { className: 'pm-space' }), h('button', { type: 'button', id: 'pm-problems', hidden: true, className: 'bad' }), h('span', { id: 'pm-status', role: 'status' }), sep(),
    btn('Pages', 'New pages, and the menu', pagesDialog), btn('Macros', 'TeX macros', macrosDialog), btn('Done', 'Back to reading (' + mod + 'E)', leave, 'pm-done'));
}

// ---------------------------------------------------------------- the editor
const keys = {
  'Mod-z': undo, 'Mod-y': redo, 'Shift-Mod-z': redo, 'Mod-b': toggleMark(M.strong), 'Mod-i': toggleMark(M.em), 'Mod-0': setBlockType(N.paragraph),
  'Mod-k': () => { link(); return true; }, 'Mod-m': () => { insertMath(false); return true; }, 'Shift-Mod-m': () => { insertMath(true); return true; },
  'Shift-Mod-r': () => { insertReference(); return true; }, 'Shift-Mod-p': () => { insertBox(N.proof, null, 'Proof.'); return true; },
  'Mod-s': () => { saveNow(); return true; }, 'Mod-e': () => { leave(); return true; }, 'Mod-Enter': leaveBox(true),
  Enter: chainCommands(enterTitle, leaveBox(false), splitListItem(N.list_item)), Tab: chainCommands(goToNextCell(1), sinkListItem(N.list_item)), 'Shift-Tab': chainCommands(goToNextCell(-1), liftListItem(N.list_item)),
  'Shift-Enter': (s, d) => { if (d) d(s.tr.replaceSelectionWith(N.hard_break.create()).scrollIntoView()); return true; },
  Backspace: chainCommands(intoMath(-1, true), backTitle), Delete: intoMath(1, true), ArrowLeft: intoMath(-1), ArrowRight: intoMath(1),
};
const makeState = (doc) => EditorState.create({ doc, plugins: [rules, keymap(keys), keymap(baseKeymap), dropCursor(), gapCursor(), history(), tableEditing(), numbers] });

function open(pos, s) {
  const { node } = { node: view.state.doc.nodeAt(pos) };
  if (node.type === N.math || node.type === N.display) editMath(pos); else if (node.type === N.fnref) jump(N.footnote, node.attrs.id); else if (s === 2 && (node.type === N.html || node.type === N.raw)) editHtml(pos); else return false;
  return true;
}
async function enter() {
  const button = document.getElementById('pm-edit');
  let doc, s;
  try {
    s = await api('source', { page: PAGE });
    doc = load(s.body);
  } catch (e) { alert('This page cannot be opened in the editor: ' + e.message); return; }
  server = s; hash = s.hash;
  const lost = loses(s.body, save(doc, newNumbers(doc)));
  const pos = window.wiki.capturePos(), at = window.scrollY / Math.max(1, document.body.scrollHeight);
  if (button) button.remove();
  root.classList.add('editing');
  session.set('editing', '1');
  for (const c of [...document.body.childNodes]) if (!(c.nodeType === 1 && c.matches('.wiki-chrome, mjx-container'))) c.remove();
  const mount = h('div', { id: 'pm-mount' });
  document.body.append(toolbar(), mount);
  view = new EditorView(mount, {
    state: makeState(doc),
    editable: () => !lost,
    nodeViews: { math: atomView2, display: atomView2, ref: atomView2, fnref: atomView2, raw: atomView2, callout_title: titleView, summary: titleView, html: (n, v, g) => new Html(n, g) },
    dispatchTransaction(tr) { view.updateState(view.state.apply(tr)); if (tr.docChanged && !tr.getMeta('labels')) schedule(); },
    handleClickOn: (v, p, node, nodePos, e, direct) => direct && !(e.ctrlKey || e.metaKey) && open(nodePos, 1),
    handleDoubleClickOn: (v, p, node, nodePos, e, direct) => direct && open(nodePos, 2),
    handlePaste(v, e) {
      const d = e.clipboardData, files = [...d.files].filter((f) => f.type.startsWith('image/')), t = d.getData('text/plain'), html = d.getData('text/html');
      if (files.length && !t) { addImages(files); return true; }
      if (html.includes('data-pm-slice') || !TEXY.test(t) || v.state.selection.$from.parent.type.spec.code) return false;
      v.dispatch(v.state.tr.replaceSelection(texSlice(t)).scrollIntoView());
      return true;
    },
    handleDrop(v, e) {
      const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'));
      if (!files.length) return false;
      e.preventDefault(); const p = v.posAtCoords({ left: e.clientX, top: e.clientY }); addImages(files, p && p.pos); return true;
    },
    clipboardTextParser: (t, $c, plain) => (plain || !TEXY.test(t) ? new Slice(Fragment.from(t.split(/\n\s*\n/).map((p) => N.paragraph.create(null, p.trim() ? schema.text(p.replace(/\s+/g, ' ')) : null))), 1, 1) : texSlice(t)),
  });
  saved = view.state.doc;
  problems(s);
  window.wiki.forget(); window.wiki.refreshSections();
  if (lost) {
    blocked = true;
    document.getElementById('pm-bar').after(h('div', { id: 'pm-conflict', className: 'wiki-chrome' }, 'Read-only: the editor would lose something on this page (' + lost.slice(0, 120) + '). Edit the source instead.'));
  } else status('Saved');
  if (pos.anchor && document.getElementById(pos.anchor)) window.wiki.restorePos(pos); else window.scrollTo(0, at * document.body.scrollHeight);
  if (lost) return;
  if (doc.childCount === 2 && doc.child(0).type === N.heading && !doc.child(1).content.size) view.dispatch(view.state.tr.setSelection(Selection.atEnd(doc))); // a new page
  view.focus({ preventScroll: true });
}
const atomView2 = (n, v, g, d) => { const a = new Atom(n, g, d); views.set(a.dom, a); return a; };
async function leave() {
  closePopup();
  if (!blocked) { fillLabels(true); if (!(await saveNow())) return; }
  session.set('editing', '');
  session.set('pm-pos', JSON.stringify(window.wiki.capturePos()));
  blocked = true; // nothing is left to save
  location.reload();
}

function start() {
  document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key === 'e' && !view) { e.preventDefault(); enter(); } });
  watch();
  if (session.get('editing')) { enter(); return; }
  document.body.append(h('button', { type: 'button', id: 'pm-edit', className: 'wiki-chrome', title: 'Edit this page (' + mod + 'E)', onclick: enter }, 'Edit'));
  const pos = session.get('pm-pos');
  if (pos) { session.set('pm-pos', ''); mathReady.then(() => window.wiki.restorePos(JSON.parse(pos))); }
}
start();
