// The page format: the ProseMirror schema, and the translation between a page's HTML and the editor's document.
//   load(html) -> document      save(document, nums) -> html      loses(html, html2) -> what the editor cannot represent
// The HTML is the one described in CLAUDE.md. Anything the schema does not know is kept verbatim in an `html` block or a
// `raw` inline node, so that saving never drops it.
import { Schema, Fragment } from 'prosemirror-model';
import { tableNodes } from 'prosemirror-tables';

export const KINDS = ['Theorem', 'Lemma', 'Proposition', 'Corollary', 'Definition', 'Conjecture', 'Remark', 'Example'];
const TOKEN = '(?:(?:[A-Z]\\.?)?\\d+|\\?)';
export const TAG = new RegExp('\\\\tag\\{' + TOKEN + '\\}');
const REF = new RegExp('^\\(' + TOKEN + '\\)$|^(?:.*\\b)?(?:' + KINDS.join('|') + '|Figure)\\s+' + TOKEN + '$', 's');

// ---------------------------------------------------------------- schema
const text = (cls) => ({ content: 'inline*', defining: true, parseDOM: [{ tag: 'div.' + cls }], toDOM: () => ['div', { class: cls }, 0] });
const box = (cls, content, attrs) => ({
  group: 'block', content, defining: true, isolating: true, attrs,
  parseDOM: [{ tag: 'div[data-box=' + cls + ']', getAttrs: (d) => JSON.parse(d.dataset.attrs) }],
  toDOM: (n) => ['div', { 'data-box': cls, 'data-attrs': JSON.stringify(n.attrs), class: cls === 'callout' ? 'callout callout-' + n.attrs.kind.toLowerCase() : cls, id: n.attrs.id }, 0],
});
const atom = (name, attrs, extra) => ({
  inline: true, group: 'inline', atom: true, attrs,
  parseDOM: [{ tag: 'span[data-atom=' + name + ']', getAttrs: (d) => JSON.parse(d.dataset.attrs) }],
  toDOM: (n) => ['span', { 'data-atom': name, 'data-attrs': JSON.stringify(n.attrs) }, n.type.spec.leafText(n)], ...extra,
});
const tables = tableNodes({ tableGroup: 'block', cellContent: 'paragraph+', cellAttributes: {} });

export const schema = new Schema({
  nodes: {
    doc: { content: '(block | heading)+ (footnotes html*)?' },
    paragraph: { group: 'block', content: 'inline*', attrs: { id: { default: null }, cls: { default: null } }, parseDOM: [{ tag: 'p' }], toDOM: (n) => ['p', { id: n.attrs.id, class: n.attrs.cls }, 0] },
    text: { group: 'inline' },
    heading: {
      content: 'inline*', defining: true, attrs: { level: { default: 3 }, id: { default: null }, open: { default: true } },
      parseDOM: [['h1', 3], ['h2', 3], ['h3', 3], ['h4', 4], ['h5', 4]].map(([tag, level]) => ({ tag, attrs: { level } })),
      toDOM: (n) => ['h' + n.attrs.level, { id: n.attrs.id }, 0],
    },
    math: atom('math', { tex: { default: '' } }, { leafText: (n) => '\\(' + n.attrs.tex + '\\)' }),
    display: atom('display', { tex: { default: '' }, id: { default: null }, num: { default: false } }, { leafText: (n) => '\\[' + n.attrs.tex + '\\]' }),
    ref: atom('ref', { to: {}, text: {}, link: { default: true } }, { leafText: (n) => n.attrs.text }),
    fnref: atom('fnref', { id: {} }, { leafText: () => '' }),
    raw: atom('raw', { html: {} }, { leafText: () => '' }),
    hard_break: { inline: true, group: 'inline', selectable: false, leafText: () => '\n', parseDOM: [{ tag: 'br' }], toDOM: () => ['br'] },
    callout: box('callout', 'callout_title block+', { kind: { default: 'Lemma' }, num: { default: true }, id: { default: null }, cls: { default: null } }),
    callout_title: text('callout-title'),
    proof: box('proof', 'summary block+', { id: { default: null }, open: { default: false } }),
    figure: box('fig', 'summary block+', { id: { default: null }, num: { default: true }, open: { default: true } }),
    summary: text('summary'),
    image: { group: 'block', atom: true, attrs: { src: {}, alt: { default: '' }, width: { default: null } }, draggable: true,
      parseDOM: [{ tag: 'img[src^="images/"]', getAttrs: (d) => ({ src: d.getAttribute('src'), alt: d.alt, width: d.style.width || null }) }],
      toDOM: (n) => ['div', { class: 'figure' }, ['img', { src: n.attrs.src, alt: n.attrs.alt, style: n.attrs.width && 'width:' + n.attrs.width }]] },
    bullet_list: { group: 'block', content: 'list_item+', attrs: { cls: { default: null } }, parseDOM: [{ tag: 'ul' }], toDOM: () => ['ul', 0] },
    ordered_list: { group: 'block', content: 'list_item+', attrs: { start: { default: null }, type: { default: null }, cls: { default: null } },
      parseDOM: [{ tag: 'ol', getAttrs: (d) => ({ start: d.getAttribute('start'), type: d.getAttribute('type') }) }], toDOM: (n) => ['ol', { start: n.attrs.start, type: n.attrs.type }, 0] },
    list_item: { content: 'paragraph block*', defining: true, attrs: { id: { default: null } }, parseDOM: [{ tag: 'li' }], toDOM: (n) => ['li', { id: n.attrs.id }, 0] },
    blockquote: { group: 'block', content: 'block+', defining: true, parseDOM: [{ tag: 'blockquote' }], toDOM: () => ['blockquote', 0] },
    code_block: { group: 'block', content: 'text*', marks: '', code: true, defining: true, parseDOM: [{ tag: 'pre', preserveWhitespace: 'full' }], toDOM: () => ['pre', ['code', 0]] },
    horizontal_rule: { group: 'block', parseDOM: [{ tag: 'hr' }], toDOM: () => ['hr'] },
    html: { group: 'block', atom: true, attrs: { html: {} }, parseDOM: [{ tag: 'div[data-html]', getAttrs: (d) => ({ html: d.dataset.html }) }], toDOM: (n) => ['div', { 'data-html': n.attrs.html }] },
    ...tables,
    table: { ...tables.table, attrs: { cls: { default: 'legend' } } },
    footnotes: { content: 'footnote*', isolating: true, toDOM: () => ['section', { class: 'footnotes' }, ['ol', 0]] },
    footnote: { content: 'paragraph+', attrs: { id: {} }, defining: true, isolating: true, toDOM: (n) => ['li', { id: n.attrs.id }, 0] },
  },
  marks: {
    wrap: { attrs: { tag: {}, attrs: { default: '' } }, excludes: '', toDOM: (m) => [m.attrs.tag, Object.fromEntries(parseAttrs(m.attrs.attrs)), 0] },
    link: { attrs: { href: {}, attrs: { default: '' } }, inclusive: false, parseDOM: [{ tag: 'a[href]', getAttrs: (d) => ({ href: d.getAttribute('href') }) }], toDOM: (m) => ['a', { href: m.attrs.href }, 0] },
    strong: { attrs: { tag: { default: 'b' } }, parseDOM: [{ tag: 'b' }, { tag: 'strong' }, { style: 'font-weight=bold' }], toDOM: () => ['b', 0] },
    em: { attrs: { tag: { default: 'i' } }, parseDOM: [{ tag: 'i' }, { tag: 'em' }, { style: 'font-style=italic' }], toDOM: () => ['i', 0] },
    code: { excludes: 'strong em', parseDOM: [{ tag: 'code' }], toDOM: () => ['code', 0] },
  },
});
const N = schema.nodes, M = schema.marks;

// ---------------------------------------------------------------- HTML -> document
const parseAttrs = (s) => [...new DOMParser().parseFromString('<i ' + s + '></i>', 'text/html').querySelector('i').attributes].map((a) => [a.name, a.value]);
const attrString = (el, skip = []) => [...el.attributes].filter((a) => !skip.includes(a.name)).map((a) => a.name + (a.value === '' ? '' : '="' + escAttr(a.value) + '"')).join(' ');
const has = (el, sel) => el.nodeType === 1 && el.matches(sel);
const blank = (n) => n.nodeType === 3 && !/[^ \t\r\n\f]/.test(n.data);
const only = (el, ...names) => [...el.attributes].every((a) => names.includes(a.name)); // no attribute would be lost
const outer = (n) => (n.nodeType === 8 ? '<!--' + n.data + '-->' : n.outerHTML);
const kids = (el) => [...el.childNodes];
const next = (n) => { do n = n.nextSibling; while (n && blank(n)); return n; };
const BLOCKS = 'p, div, h1, h2, h3, h4, h5, h6, ul, ol, table, details, section, blockquote, pre, hr, script, style, noscript, figure, nav, header, footer, main, article';

/** A display from its TeX; a number at the end of the TeX becomes the attribute num. */
export function displayNode(tex, id) {
  tex = tex.trim();
  const m = tex.match(new RegExp(TAG.source + '$'));
  return N.display.create({ tex: m ? tex.slice(0, m.index).trimEnd() : tex, id: id || null, num: !!m });
}
/** Text with \( \) and \[ \] -> inline nodes. */
function textNodes(s, marks) {
  const out = [], re = /\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]/g;
  let at = 0, m;
  const plain = (t) => { t = t.replace(/[ \t\r\n\f]+/g, ' '); if (t) out.push(schema.text(t, marks)); };
  while ((m = re.exec(s))) {
    plain(s.slice(at, m.index));
    out.push(m[1] != null ? N.math.create({ tex: m[1].trim() }, null, marks) : displayNode(m[2]).mark(marks));
    at = re.lastIndex;
  }
  plain(s.slice(at));
  return out;
}
function inline(nodes, marks = []) {
  const out = [], skip = new Set();
  for (const n of nodes) {
    if (skip.has(n)) continue;
    if (n.nodeType === 3) { out.push(...textNodes(n.data, marks)); continue; }
    if (n.nodeType !== 1) { if (n.nodeType === 8) out.push(N.raw.create({ html: outer(n) })); continue; }
    const nx = next(n), a = n.firstElementChild;
    if (has(n, 'span[id]') && only(n, 'id') && !n.textContent.trim() && !a && nx && isMath(nx) && !nx.id) { out.push(displayNode(nx.textContent.trim().slice(2, -2), n.id).mark(marks)); skip.add(nx); }
    else if (isMath(n)) out.push(displayNode(n.textContent.trim().slice(2, -2), n.id).mark(marks));
    else if (has(n, 'sup.fn') && n.children.length === 1 && has(a, 'a[href^="#fn-"]') && /^(\d+|\?)$/.test(n.textContent.trim())) out.push(N.fnref.create({ id: a.getAttribute('href').slice(1) }));
    else if (has(n, 'a[href*="#"]') && only(n, 'href') && !a && /^(?:[\w.-]+\.html)?#/.test(n.getAttribute('href')) && REF.test(n.textContent)) out.push(N.ref.create({ to: n.getAttribute('href'), text: n.textContent }, null, marks));
    else if (has(n, 'span.ref[data-ref]') && !a) out.push(N.ref.create({ to: n.dataset.ref, text: n.textContent, link: false }, null, marks));
    else if (n.tagName === 'BR') out.push(N.hard_break.create());
    else if (/^(SCRIPT|STYLE|IMG|BUTTON|INPUT|SELECT|SVG|IFRAME|CANVAS|VIDEO|NOSCRIPT)$/i.test(n.tagName) || !n.textContent.trim() || n.querySelector(BLOCKS + ', svg, img')) out.push(N.raw.create({ html: outer(n) }));
    else {
      const t = n.tagName.toLowerCase(), bare = !n.attributes.length;
      const mark = t === 'a' && n.hasAttribute('href') ? M.link.create({ href: n.getAttribute('href'), attrs: attrString(n, ['href']) })
        : (t === 'b' || t === 'strong') && bare ? M.strong.create({ tag: t }) : (t === 'i' || t === 'em') && bare ? M.em.create({ tag: t })
        : t === 'code' && bare ? M.code.create() : M.wrap.create({ tag: t, attrs: attrString(n) });
      out.push(...inline(kids(n), mark.addToSet(marks)));
    }
  }
  return out;
}
const isMath = (n) => has(n, 'span.math') && !n.firstElementChild && /^\\\[[\s\S]*\\\]$/.test(n.textContent.trim());

/** Removes the spaces at the ends, and next to displays and line breaks, where they are not visible. */
function tidy(list) {
  const f = Fragment.from(list), out = [];
  const edge = (n) => !n || n.type === N.display || n.type === N.hard_break;
  f.forEach((n, _, i) => {
    if (n.isText) {
      let t = n.text;
      if (edge(i ? f.child(i - 1) : null)) t = t.replace(/^ +/, '');
      if (edge(i + 1 < f.childCount ? f.child(i + 1) : null)) t = t.replace(/ +$/, '');
      if (t) out.push(schema.text(t, n.marks));
    } else out.push(n);
  });
  return out;
}
const para = (nodes, attrs) => N.paragraph.create(attrs, tidy(inline(nodes)));
const orPara = (list) => (list.length ? list : [N.paragraph.create()]);

function blocks(nodes) {
  const out = [];
  let run = [];
  const flush = () => { if (run.some((n) => !blank(n))) out.push(para(run)); run = []; };
  for (const n of nodes) {
    if ((n.nodeType === 8 && !run.some((r) => !blank(r))) || (n.nodeType === 1 && n.matches(BLOCKS))) { flush(); out.push(...block(n)); } else run.push(n);
  }
  flush();
  return out;
}
/** Comments before the first item. */
const li0 = (ol) => kids(ol).slice(0, kids(ol).indexOf(ol.firstElementChild)).filter((c) => c.nodeType === 8);
function block(n) {
  const verbatim = () => [N.html.create({ html: outer(n) })];
  if (n.nodeType === 8) return verbatim();
  const t = n.tagName, id = n.id || null, cls = n.getAttribute('class');
  if (t === 'P' && only(n, 'id', 'class')) return [para(kids(n), { id, cls })];
  if (/^H[134]$/.test(t) && only(n, 'id')) return [N.heading.create({ level: +t[1], id }, tidy(inline(kids(n))))];
  if (t === 'HR' && only(n)) return [N.horizontal_rule.create()];
  if (t === 'BLOCKQUOTE' && only(n)) return [N.blockquote.create(null, orPara(blocks(kids(n))))];
  if (t === 'PRE' && only(n) && !n.querySelector(':not(code)')) return [N.code_block.create(null, n.textContent ? schema.text(n.textContent) : null)];
  if ((t === 'UL' || t === 'OL') && only(n, 'class', 'start', 'type') && [...n.children].every((c) => c.tagName === 'LI' && only(c, 'id')) && !kids(n).some((c) => c.nodeType === 8)) {
    const items = [...n.children].map((c) => {
      const b = orPara(blocks(kids(c)));
      if (b[0].type !== N.paragraph) b.unshift(N.paragraph.create());
      return N.list_item.create({ id: c.id || null }, b);
    });
    if (items.length) return [t === 'UL' ? N.bullet_list.create({ cls }, items) : N.ordered_list.create({ cls, start: n.getAttribute('start'), type: n.getAttribute('type') }, items)];
  }
  if (has(n, 'details.sec') && only(n, 'class', 'open') && has(n.firstElementChild, 'summary') && has(n.firstElementChild.firstElementChild, 'h3')) {
    const h = block(n.firstElementChild.firstElementChild)[0];
    if (h.type === N.heading) return [N.heading.create({ ...h.attrs, open: n.open }, h.content), ...blocks(kids(n).slice(kids(n).indexOf(n.firstElementChild) + 1))];
  }
  if (has(n, 'div.callout') && only(n, 'class', 'id') && has(n.firstElementChild, 'div.callout-title')) {
    const title = n.firstElementChild, rest = kids(n).slice(kids(n).indexOf(title) + 1);
    const m = title.textContent.trim().match(new RegExp('^(' + KINDS.join('|') + ')(?:\\s+' + TOKEN + '(?![\\w.]*\\w))?'));
    const first = kids(title).find((c) => !blank(c));
    if (m && first.nodeType === 3) {
      const kind = 'callout callout-' + m[1].toLowerCase();
      const c = inline(kids(title));
      const i = c.findIndex((x) => x.isText && x.text.trim()), after = c[i].text.trimStart().slice(m[0].replace(/\s+/g, ' ').length);
      c.splice(0, i + 1, ...(after ? [schema.text(after, c[i].marks)] : []));
      const t2 = tidy(c); // the space before a name in the title is supplied by save()
      return [N.callout.create({ kind: m[1], num: m[0] !== m[1], id, cls: cls === kind ? null : cls }, [N.callout_title.create(null, t2), ...orPara(blocks(rest))])];
    }
  }
  const sum = n.firstElementChild;
  if (has(n, 'details.proof') && only(n, 'class', 'id', 'open') && has(sum, 'summary')) {
    return [N.proof.create({ id, open: n.open }, [N.summary.create(null, tidy(inline(kids(sum)))), ...orPara(blocks(kids(n).slice(kids(n).indexOf(sum) + 1)))])];
  }
  if (has(n, 'details.fig') && only(n, 'class', 'id', 'open') && has(sum, 'summary')) {
    const c = tidy(inline(kids(sum))), m = c[0] && c[0].isText && c[0].text.match(new RegExp('^Figure\\s+' + TOKEN));
    if (m) { const t2 = c[0].text.slice(m[0].length); c.splice(0, 1, ...(t2 ? [schema.text(t2, c[0].marks)] : [])); }
    return [N.figure.create({ id, num: !!m, open: n.open }, [N.summary.create(null, c), ...orPara(blocks(kids(n).slice(kids(n).indexOf(sum) + 1)))])];
  }
  if (has(n, 'div.figure') && only(n, 'class') && n.children.length === 1 && has(sum, 'img') && only(sum, 'src', 'alt', 'style') && !n.textContent.trim()) {
    return [N.image.create({ src: sum.getAttribute('src'), alt: sum.getAttribute('alt') || '', width: sum.style.width || null })];
  }
  if (has(n, 'div.legend-wrap') && n.children.length === 1 && has(sum, 'table.legend') || (t === 'TABLE' && has(n, 'table.legend'))) {
    const table = t === 'TABLE' ? n : sum;
    if (only(table, 'class') && [...table.querySelectorAll('td, th')].every((c) => only(c, 'colspan', 'rowspan')) && !table.querySelector('caption, colgroup, table') && [...table.rows].every((r) => only(r) && r.cells.length)) {
      const rows = [...table.rows].map((r) => N.table_row.create(null, [...r.cells].map((c) => (c.tagName === 'TH' ? N.table_header : N.table_cell)
        .create({ colspan: c.colSpan, rowspan: c.rowSpan }, orPara(blocks(kids(c)).filter((b) => b.type === N.paragraph))))));
      if (rows.length) return [N.table.create({ cls: table.className }, rows)];
    }
  }
  if (has(n, 'section.footnotes') && only(n, 'class') && n.children.length === 1 && has(sum, 'ol') && sum.children.length && [...sum.children].every((c) => has(c, 'li[id^="fn-"]')) && !kids(n).some((c) => c.nodeType === 8) && ![...li0(sum)].length) {
    return [N.footnotes.create(null, [...sum.children].map((li) => {
      const copy = li.cloneNode(true);
      copy.querySelectorAll('a.fnback').forEach((a) => a.remove());
      for (let c = li.nextSibling; c && c.nodeType !== 1; c = c.nextSibling) if (c.nodeType === 8) copy.append(c.cloneNode());
      return N.footnote.create({ id: li.id }, orPara(blocks(kids(copy)).filter((b) => b.type === N.paragraph)));
    }))];
  }
  return verbatim();
}

export function load(html) {
  const body = new DOMParser().parseFromString('<!DOCTYPE html><body>' + html, 'text/html').body;
  let list = blocks(kids(body)), after = [];
  const notes = list.filter((n) => n.type === N.footnotes);
  if (notes.length) { // what follows the footnotes stays there if it is HTML that is kept verbatim (a license, scripts)
    const i = list.findLastIndex((n) => n.type === N.footnotes);
    after = list.slice(i + 1).map((n) => (n.type === N.horizontal_rule ? N.html.create({ html: '<hr>' }) : n));
    if (after.every((n) => n.type === N.html)) list = list.slice(0, i); else after = [];
    list = list.filter((n) => n.type !== N.footnotes);
    if (list.length > 1 && list[list.length - 1].type === N.horizontal_rule) list.pop(); // drawn by the style sheet
    list = [...orPara(list), N.footnotes.create(null, notes.flatMap((n) => n.content.content)), ...after];
  }
  list = orPara(list);
  const doc = N.doc.create(null, list);
  doc.check();
  return doc;
}

// ---------------------------------------------------------------- document -> HTML
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\u00a0/g, '&nbsp;');
const escAttr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const escTex = (s) => s.replace(/&(?=[a-zA-Z#])/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); // & stays readable in alignments
const at = (name, v) => (v == null || v === '' || v === false ? '' : ' ' + name + '="' + escAttr(String(v)) + '"');
const key = (id, num) => (id && num ? num : '?');

/** nums: the numbers as computed by the editor (newNumbers in editor.js); scripts/number.py has the last word. */
export function save(doc, nums) {
  const seen = new Set();
  const order = [];
  const cited = (n) => (n.type === N.fnref ? [n.attrs.id] : n.attrs.html ? [...n.attrs.html.matchAll(/href="#(fn-[^"]+)"/g)].map((m) => m[1]) : []);
  doc.descendants((n) => { for (const id of cited(n)) if (!order.includes(id)) order.push(id); });
  const inHTML = new Set(); // the footnotes whose marker with an id is in verbatim HTML
  doc.descendants((n) => { if (n.attrs.html) for (const m of n.attrs.html.matchAll(/id="fnref-([^"]+)"/g)) inHTML.add('fn-' + m[1]); });

  function atomHTML(n, pos) {
    const a = n.attrs;
    switch (n.type) {
      case N.math: return '\\(' + escTex(a.tex) + '\\)';
      case N.display: {
        const num = nums.at.get(pos) || '?';
        const tex = a.num ? a.tex + '\\tag{' + num + '}' : a.tex.replace(TAG, () => '\\tag{' + num + '}');
        return '\n' + (a.id ? '<span id="' + a.id + '"></span>' : '') + '<span class="math">\\[\n\t' + escTex(tex) + '\n\\]</span>\n';
      }
      case N.ref: { const t = nums.refText(a); return a.link ? '<a href="' + escAttr(a.to) + '">' + esc(t) + '</a>' : '<span class="ref" data-ref="' + escAttr(a.to) + '">' + esc(t) + '</span>'; }
      case N.fnref: {
        const first = !seen.has(a.id) && !inHTML.has(a.id); seen.add(a.id);
        return '<sup class="fn"><a href="#' + a.id + '"' + (first ? ' id="' + a.id.replace(/^fn-/, 'fnref-') + '"' : '') + '>' + (order.indexOf(a.id) + 1) + '</a></sup>';
      }
      case N.raw: return a.html;
      default: return '<br>\n';
    }
  }
  const openTag = (m) => (m.type === M.link ? '<a href="' + escAttr(m.attrs.href) + '"' + (m.attrs.attrs && ' ' + m.attrs.attrs) + '>'
    : m.type === M.wrap ? '<' + m.attrs.tag + (m.attrs.attrs && ' ' + m.attrs.attrs) + '>' : '<' + (m.attrs.tag || 'code') + '>');
  const closeTag = (m) => '</' + (m.type === M.link ? 'a' : m.attrs.tag || 'code') + '>';
  function inl(node, pos) { // pos: the position of the content
    let out = '', open = [];
    node.forEach((n, off) => {
      let keep = 0;
      while (keep < open.length && n.marks.some((m) => m.eq(open[keep]))) keep++;
      while (open.length > keep) out += closeTag(open.pop());
      for (const m of n.marks) if (!open.some((o) => o.eq(m))) { out += openTag(m); open.push(m); }
      out += n.isText ? esc(n.text) : atomHTML(n, pos + off);
    });
    while (open.length) out += closeTag(open.pop());
    return out.replace(/^\n|\n$/g, '').replace(/\n\n+/g, '\n');
  }
  /** Children of a list item, table cell or footnote: a single paragraph is written without <p>. */
  function loose(node, pos) {
    if (node.childCount === 1 && !node.child(0).attrs.id && !node.child(0).attrs.cls) return inl(node.child(0), pos + 1);
    const f = node.child(0);
    if (node.childCount > 1 && f.type === N.paragraph && !f.attrs.id && !f.attrs.cls && node.child(1).type !== N.paragraph) {
      return inl(f, pos + 1) + '\n' + many(node, pos, 1);
    }
    return '\n' + many(node, pos) + '\n';
  }
  function many(node, pos, from = 0) {
    const out = [];
    node.forEach((n, off, i) => { if (i >= from) out.push(blk(n, pos + off)); });
    return out.join('\n');
  }
  function blk(n, pos) {
    const a = n.attrs, inside = pos + 1;
    switch (n.type) {
      case N.paragraph: return '<p' + at('id', a.id) + at('class', a.cls) + '>' + inl(n, inside) + '</p>';
      case N.heading: return '<h' + a.level + at('id', a.id) + '>' + inl(n, inside) + '</h' + a.level + '>';
      case N.horizontal_rule: return '<hr>';
      case N.blockquote: return '<blockquote>\n' + many(n, inside) + '\n</blockquote>';
      case N.code_block: return '<pre><code>' + esc(n.textContent) + '</code></pre>';
      case N.html: return a.html;
      case N.image: return '<div class="figure"><img src="' + escAttr(a.src) + '" alt="' + escAttr(a.alt) + '"' + (a.width ? ' style="width:' + escAttr(a.width) + '"' : '') + '></div>';
      case N.bullet_list: case N.ordered_list: {
        const t = n.type === N.bullet_list ? 'ul' : 'ol', items = [];
        n.forEach((li, off) => items.push('<li' + at('id', li.attrs.id) + '>' + loose(li, inside + off + 1) + '</li>'));
        return '<' + t + at('class', a.cls) + at('start', a.start) + at('type', a.type) + '>\n' + items.join('\n') + '\n</' + t + '>';
      }
      case N.callout: {
        const label = a.kind + (a.num ? ' ' + key(a.id, nums.at.get(pos)) : ''), title = inl(n.child(0), inside + 1);
        return '<div class="' + (a.cls || 'callout callout-' + a.kind.toLowerCase()) + '"' + at('id', a.id) + '><div class="callout-title">' + label + (title && !/^[.,:;]/.test(title) ? ' ' : '') + title + '</div>\n' + many(n, inside, 1) + '\n</div>';
      }
      case N.proof: return '<details class="proof"' + at('id', a.id) + (a.open ? ' open' : '') + '><summary>' + inl(n.child(0), inside + 1) + '</summary>\n' + many(n, inside, 1) + '\n</details>';
      case N.figure: {
        let cap = inl(n.child(0), inside + 1);
        if (a.num) { const l = 'Figure ' + (nums.at.get(pos) || '?'); cap = /^<b>/.test(cap) ? '<b>' + l + (/^<b>[\w(]/.test(cap) ? ' ' : '') + cap.slice(3) : '<b>' + l + '</b>' + (/^[\w(<\\]/.test(cap) ? ' ' : '') + cap; }
        return '<details class="fig"' + at('id', a.id) + (a.open ? ' open' : '') + '><summary>' + cap + '</summary>\n' + many(n, inside, 1) + '\n</details>';
      }
      case N.table: {
        const rows = [], head = [];
        n.forEach((r, off) => {
          let s = '', th = true;
          r.forEach((c, o2) => {
            const t = c.type === N.table_header ? 'th' : 'td'; if (t === 'td') th = false;
            s += '<' + t + (c.attrs.colspan > 1 ? at('colspan', c.attrs.colspan) : '') + (c.attrs.rowspan > 1 ? at('rowspan', c.attrs.rowspan) : '') + '>' + loose(c, inside + off + 1 + o2 + 1) + '</' + t + '>';
          });
          (th && !rows.length ? head : rows).push('<tr>' + s + '</tr>');
        });
        return '<div class="legend-wrap"><table' + at('class', a.cls) + '>\n' + (head.length ? '<thead>\n' + head.join('\n') + '\n</thead>\n' : '') + '<tbody>\n' + rows.join('\n') + '\n</tbody>\n</table></div>';
      }
      default: throw new Error('no HTML for ' + n.type.name);
    }
  }
  // sections: a heading of level 3 and what follows it, up to the next one
  const out = [];
  let inSec = false, past = false, notes = '';
  const tail = [];
  doc.forEach((n, off) => {
    if (past) { tail.push(blk(n, off)); return; }
    if (n.type === N.footnotes) {
      past = true;
      const items = [];
      n.forEach((f, o2) => items.push([order.indexOf(f.attrs.id), '<li id="' + f.attrs.id + '">' + (() => {
        const back = order.includes(f.attrs.id) ? ' <a href="#' + f.attrs.id.replace(/^fn-/, 'fnref-') + '" class="fnback">↩</a>' : '';
        const s = loose(f, off + 1 + o2 + 1);
        return s.endsWith('</p>\n') ? s.slice(0, -5) + back + '</p>\n' : s + back;
      })() + '</li>']));
      items.sort((x, y) => (x[0] < 0 ? 1e9 : x[0]) - (y[0] < 0 ? 1e9 : y[0]));
      if (items.length) notes = '<section class="footnotes"><ol>\n' + items.map((i) => i[1]).join('\n') + '\n</ol></section>';
      return;
    }
    const sec = n.type === N.heading && n.attrs.level === 3;
    if ((sec || (n.type === N.heading && n.attrs.level === 1)) && inSec) { out.push('</details>'); inSec = false; }
    if (sec) { out.push('<details class="sec"' + (n.attrs.open ? ' open' : '') + '><summary>' + blk(n, off) + '</summary>'); inSec = true; } else out.push(blk(n, off));
  });
  if (inSec) out.push('</details>');
  if (notes) out.push(notes);
  out.push(...tail);
  return out.join('\n');
}

// ---------------------------------------------------------------- safety check
/** Compares two pieces of HTML up to layout; returns a description of the first thing that is missing, or null. */
export function loses(a, b) {
  const doc = (s) => new DOMParser().parseFromString('<!DOCTYPE html><body>' + s, 'text/html').body;
  const A = doc(a), B = doc(b);
  const norm = (t) => t.replace(/\\tag\{[^}]*\}/g, '').replace(/(?:\b[A-Z]\.?)?\d+|\?/g, '#').replace(/↩|\s+/g, '').replace(/#+/g, '#');
  const words = (d) => { // the footnotes may be listed in another order
    const notes = [...d.querySelectorAll('section.footnotes > ol > li')].map((e) => { e.remove(); return norm(e.textContent); });
    return norm(d.textContent) + notes.sort().join('');
  };
  const comments = (d) => { const w = document.createTreeWalker(d, NodeFilter.SHOW_COMMENT), out = []; while (w.nextNode()) out.push(w.currentNode.data); return out.sort(); };
  const all = (d, sel, f) => [...d.querySelectorAll(sel)].map(f).sort();
  const miss = (x, y) => { y = [...y]; return x.find((v) => { const i = y.indexOf(v); if (i < 0) return true; y.splice(i, 1); return false; }); };
  for (const [sel, f] of [['[id]', (e) => e.id], ['a[href]:not(.fnback)', (e) => e.getAttribute('href')], ['[class]:not(.sec)', (e) => e.getAttribute('class')], ['script, svg, img, button, table, ul, ol, details', (e) => e.tagName]]) {
    const m = miss(all(A, sel, f), all(B, sel, f));
    if (m != null) return m;
  }
  const c = miss(comments(A), comments(B));
  if (c != null) return '<!--' + c + '-->';
  const x = words(A), y = words(B);
  if (x === y) return null;
  let i = 0;
  while (x[i] === y[i]) i++;
  return '… ' + x.slice(Math.max(0, i - 20), i + 40) + ' …';
}
