#!/usr/bin/env python3
"""Automatic numbering of the wiki (the analogue of running LaTeX twice). The editor runs it after every save.

    python scripts/number.py            rewrite the numbers
    python scripts/number.py --check    exit 1 if a number is stale or a reference is broken

Numbers are never written by hand: every numbered object has a permanent id, and this script recomputes all
numbers in document order. The pages listed in assets/site.js are numbered continuously, in that order; a page
with a "prefix" (say "A.") has counters of its own. For a new object, write ? instead of the number.
  * statements: <div class="callout callout-lemma" id="ID"><div class="callout-title">Lemma N
    All kinds of statements share one counter. A title without a number is not numbered.
  * equations:  <span id="ID"></span><span class="math">\\[ ... \\tag{N} \\]</span>
  * figures:    <details class="fig" id="ID" open><summary><b>Figure N
  * footnotes:  <a href="#fn-X" id="fnref-X">N</a> gets the position of <li id="fn-X"> in its list.
References are rewritten from their target (on another page: page.html#ID):
  * <a href="#ID">TEXT</a>, or <span class="ref" data-ref="#ID">TEXT</span> where a link is not wanted;
    TEXT is '(N)' or 'words Kind N'. Only N, and Kind if the kind of the target changed, are rewritten.
  * inside TeX: \\href{page.html#ID}{(N)}
"""
import json, os, re, sys

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
KINDS = r'(?:Theorem|Lemma|Corollary|Proposition|Conjecture|Definition|Remark|Example|Figure)'
TOKEN = r'(?:(?:[A-Z]\.?)?\d+|\?)'
CALLOUT = re.compile(r'<div class="callout callout-[\w-]+"([^>]*)>\s*<div class="callout-title">\s*(' + KINDS + r')\s+(' + TOKEN + r')(?![\w.]*\w)')
DISPLAY = re.compile(r'(?:<span id="([^"]+)"></span>\s*)?<span class="math"(?: id="([^"]+)")?>\s*\\\[((?:(?!<span class="math").)*?)\\\]\s*</span>', re.S)
TAG = re.compile(r'\\tag\{(' + TOKEN + r')\}')
FIGURE = re.compile(r'<details class="fig"([^>]*)>\s*<summary>\s*(?:<b>)?\s*Figure\s+(' + TOKEN + r')')
HEADING = re.compile(r'<h([134])[^>]*?\bid="([^"]+)"[^>]*>(.*?)</h\1>', re.S)
COMMENT = re.compile(r'<!--.*?-->', re.S)


def read(path):
    with open(os.path.join(ROOT, path), encoding='utf-8', newline='') as h:
        return h.read()


def site():
    s = read('assets/site.js')
    s = s[s.index('window.SITE'):]
    return json.loads(s[s.index('{'):s.rindex('}') + 1])


def id_of(attrs):
    m = re.search(r'\bid="([^"]+)"', attrs)
    return m and m.group(1)


def plain(html, n=160):
    """The text of a piece of HTML, with the formulas as TeX."""
    s = re.sub(r'<[^>]+>', ' ', COMMENT.sub('', html))
    for a, b in (('&lt;', '<'), ('&gt;', '>'), ('&nbsp;', ' '), ('&ndash;', '–'), ('&amp;', '&')):
        s = s.replace(a, b)
    s = ' '.join(s.split())
    if len(s) > n:  # do not cut inside a formula
        s = s[:n]
        if s.rfind('\\(') > s.rfind('\\)'):
            s = s[:s.rfind('\\(')]
        s += '…'
    return s


def number_page(page, s, count, prefix, errors):
    """(objects, spans): the numbered objects in order, and the places (start, end, number) of their numbers."""
    s = COMMENT.sub(lambda m: ' ' * len(m.group(0)), s)
    ev = [(m.start(3), m.end(3), m.group(2), id_of(m.group(1)), plain(s[m.end(3):m.end(3) + 600])) for m in CALLOUT.finditer(s)]
    for m in FIGURE.finditer(s):
        later = re.compile(r'\bid="(fig-[^"]+)"').search(s, m.end())
        ev.append((m.start(2), m.end(2), 'Figure', id_of(m.group(1)) or (later and later.group(1)), plain(s[m.end(2):].split('</summary>')[0])))
    tags = 0
    for m in DISPLAY.finditer(s):
        for t in list(TAG.finditer(m.group(3)))[:1]:
            tags += 1
            tex = TAG.sub('', m.group(3)).strip()
            ev.append((m.start(3) + t.start(1), m.start(3) + t.end(1), 'eq', m.group(1) or m.group(2), tex))
    if len(TAG.findall(s)) != tags:
        errors.append('%s: a \\tag that is not in a display of the expected form, or two in one display' % page)
    objects, spans = [], []
    for a, b, kind, i, text in sorted(ev, key=lambda e: e[0]):
        c = kind if kind in ('eq', 'Figure') else 'statement'
        count[c] += 1
        num = prefix + str(count[c])
        spans.append((a, b, num))
        objects.append({'id': i, 'kind': kind, 'num': num, 'text': text})
    return objects, spans


def new_text(text, kind, num):
    """The text of a reference to an object, with its current number; None if it does not have the expected form."""
    if re.fullmatch(r'\(' + TOKEN + r'\)', text):
        return '(' + num + ')'
    m = re.fullmatch(r'(.*?)\b' + KINDS + r'(\s+)' + TOKEN + r'((?:\W[^\d]*)?)', text, re.S)
    if m and kind != 'eq':
        return m.group(1) + kind + m.group(2) + num + m.group(3)
    return None if re.search(r'\d|\?', text) else text


def build():
    """Everything that follows from the sources: the pages with current numbers, the objects, and the errors."""
    errors, warnings = [], []
    listed = site()['pages']
    pages = {f: read(f) for f in sorted(os.listdir(ROOT)) if f.endswith('.html')}
    ids = {f: re.findall(r'<[^>]*?\sid="([^"]+)"', COMMENT.sub('', s)) for f, s in pages.items()}
    for f in ids:
        for i in sorted({i for i in ids[f] if ids[f].count(i) > 1}):
            errors.append('%s: the id %s is used twice' % (f, i))
    out, index, labels = dict(pages), {}, {}
    count = {'eq': 0, 'Figure': 0, 'statement': 0}
    for p in listed:
        f = p['file']
        if f not in pages:
            errors.append('assets/site.js: %s does not exist' % f)
            continue
        prefix = p.get('prefix', '')
        c = {'eq': 0, 'Figure': 0, 'statement': 0} if prefix else count
        start = dict(c)
        objects, spans = number_page(f, pages[f], c, prefix, errors)
        for a, b, num in reversed(spans):
            out[f] = out[f][:a] + num + out[f][b:]
        labels.update({f + '#' + o['id']: o for o in objects if o['id']})
        heads = [{'id': m.group(2), 'kind': 'page' if m.group(1) == '1' else 'section', 'text': plain(m.group(3))} for m in HEADING.finditer(pages[f])]
        index[f] = {'title': p['title'], 'prefix': prefix, 'start': start, 'objects': heads + objects}

    used = {}
    for f in pages:
        if f not in index and (TAG.search(pages[f]) or CALLOUT.search(pages[f]) or FIGURE.search(pages[f])):
            errors.append('%s: has numbered objects, but is not listed in assets/site.js' % f)

        def ref(m):
            page, _, frag = m.group('to').rpartition('#')
            page = page or f
            if page not in pages or frag not in ids[page]:
                errors.append('%s: broken reference to %s#%s' % (f, page, frag))
                return m.group(0)
            if page != f:
                used.setdefault(page + '#' + frag, set()).add(f)
            o = labels.get(page + '#' + frag)
            if not o:
                return m.group(0)
            t = new_text(m.group('text'), o['kind'], o['num'])
            if t is None:
                warnings.append('%s: the reference "%s" to %s %s is not of the form (N) or Kind N' % (f, m.group('text'), o['kind'], o['num']))
                return m.group(0)
            return m.group(1) + t + m.group('end')
        comments = COMMENT.findall(out[f])  # what they contain is left alone
        out[f] = COMMENT.sub('\ue001', out[f])
        for r in (r'(<a href="(?P<to>(?:[\w.-]+\.html)?#[^"]+)"[^>]*>)(?P<text>.*?)(?P<end></a>)',
                  r'(<span class="ref" data-ref="(?P<to>[^"]+)">)(?P<text>.*?)(?P<end></span>)',
                  r'(\\href\{(?P<to>[\w.-]*#[^}]+)\}\{)(?P<text>[^}]*)(?P<end>\})'):
            out[f] = re.sub(r, ref, out[f], flags=re.S)
        fn = {i: str(k + 1) for sec in re.findall(r'<section class="footnotes".*?</section>', out[f], re.S)
              for k, i in enumerate(re.findall(r'<li id="(fn-[^"]+)"', sec))}
        out[f] = re.sub(r'(<a href="#(fn-[^"]+)"(?: id="fnref-[^"]+")?>)(?:\d+|\?)(</a>)',
                        lambda m: m.group(1) + fn.get(m.group(2), '?') + m.group(3), out[f])
        out[f] = re.sub('\ue001', lambda m, c=iter(comments): next(c), out[f])
    return {'old': pages, 'new': out, 'index': index, 'used': {k: sorted(v) for k, v in used.items()},
            'errors': list(dict.fromkeys(errors)), 'warnings': list(dict.fromkeys(warnings))}


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    b = build()
    stale = [f for f in b['new'] if b['new'][f] != b['old'][f]]
    for w in b['warnings']:
        print('warning:', w)
    for e in b['errors']:
        print('ERROR:', e)
    if '--check' in sys.argv:
        print('numbering:', 'stale in ' + ', '.join(stale) if stale else 'up to date')
        return 1 if stale or b['errors'] else 0
    for f in stale:
        with open(os.path.join(ROOT, f), 'w', encoding='utf-8', newline='') as h:
            h.write(b['new'][f])
    print('numbering: rewrote', ', '.join(stale) or 'nothing')
    return 1 if b['errors'] else 0


if __name__ == '__main__':
    sys.exit(main())
