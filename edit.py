#!/usr/bin/env python3
"""Edit the wiki in the browser.

    python edit.py              open the wiki, with an Edit button on every page
    python edit.py --no-open    only start the server

A small local server (Python standard library only). It serves the pages of this folder and adds the editor to
them on the fly, so the files on disk, and the published site, contain no trace of it. Saving writes the HTML page
back and renumbers the site (scripts/number.py). The first run downloads ProseMirror, the library behind the
editor, from registry.npmjs.org into editor/vendor/; the archives are checked against the hashes below.
"""
import base64, difflib, hashlib, html, io, json, mimetypes, os, re, secrets, sys, tarfile, threading, time, urllib.request, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlsplit

ROOT = os.path.dirname(os.path.abspath(__file__))
VENDOR = os.path.join(ROOT, 'editor', 'vendor')
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
import number

PACKAGES = {  # name: (version, module file, sha512 of the archive)
    'orderedmap': ('2.1.1', 'dist/index.js', 'TvAWxi0nDe1j/rtMcWcIj94+Ffe6n7zhow33h40SKxmsmozs6dz/e+EajymfoFcHd7sxNn8yHM8839uixMOV6g=='),
    'prosemirror-commands': ('1.7.3', 'dist/index.js', '0qasJJL5b8qa12ofih8FNsEHHGND83CxKHTYqnkyBB0jZXyeoZCnknJW/TjSs9Tv3l5aHWTnCaPeYI8BdpCIJQ=='),
    'prosemirror-dropcursor': ('1.8.4', 'dist/index.js', 'VmKxhcA6a+h5oPSYmfF1ZNeQqPbyYaIxqZsKqeYCyTlPtrjUgNaHL3P8vVaO19oqAV0zuaM/axkowZHrB1P3Tg=='),
    'prosemirror-gapcursor': ('1.4.1', 'dist/index.js', 'pMdYaEnjNMSwl11yjEGtgTmLkR08m/Vl+Jj443167p9eB3HVQKhYCc4gmHVDsLPODfZfjr/MmirsdyZziXbQKw=='),
    'prosemirror-history': ('1.5.3', 'dist/index.js', 'eVxyydMxDLDud1kfuLjv6TgNeu0gsjoSSZC88gRlZezUblmfhOjPPBI2Xe26619EwlO/0vdeeyio7DQTXj8GrA=='),
    'prosemirror-inputrules': ('1.7.0', 'dist/index.js', '8osbijqTD9BtFWbtWbrJ47zvwwiC4/+Y993VzCKRYjPw3jK+CixvRlFu7UgT6mExqPnu12WOh+IF9l6921vqhA=='),
    'prosemirror-keymap': ('1.2.3', 'dist/index.js', '4HucRlpiLd1IPQQXNqeo81BGtkY8Ai5smHhKW9jjPKRc2wQIxksg7Hl1tTI2IfT2B/LgX6bfYvXxEpJl7aKYKw=='),
    'prosemirror-model': ('1.26.0', 'dist/index.js', 'nCbqZZj862Szny6XpxDHRObBxENtGAX598t0bOecSJA0HznoeQ3fDRJAWZ2HYzdydexnnYgJBVBk9h9qLPCz1Q=='),
    'prosemirror-schema-list': ('1.6.1', 'dist/index.js', 'QiL/QjgCWr+3Mhukm48E5d3XCC8lVEIanixGkXbWKUyxCUGy4ntVffFapmMwQ4vxhZw+8i7117W2N6FSyqyWfA=='),
    'prosemirror-state': ('1.4.4', 'dist/index.js', '6jiYHH2CIGbCfnxdHbXZ12gySFY/fz/ulZE333G6bPqIZ4F+TXo9ifiR86nAHpWnfoNjOb3o5ESi7J8Uz1jXHw=='),
    'prosemirror-tables': ('1.8.5', 'dist/index.js', 'V/0cDCsHKHe/tfWkeCmthNUcEp1IVO3p6vwN8XtwE9PZQLAZJigbw3QoraAdfJPir4NKJtNvOB8oYGKRl+t0Dw=='),
    'prosemirror-transform': ('1.14.0', 'dist/index.js', 'jlK8a3GCPkk7KsFPR6I5FhSXL7PuwcIskvXXEFYf6GirCaXh7DIfkEO+fVgHSBRLVIIjuEOP7aZjeu/REJNYOA=='),
    'prosemirror-view': ('1.46.0', 'dist/index.js', 'roml193dTwXi1JHxLjCWSxqrA1WEquhCE3czpXbOYwDOl0GKFXRBOZUq88tB/FxaVodDPukMF5BV62yjjnVisA=='),
    'rope-sequence': ('1.3.4', 'dist/index.js', 'UT5EDe2cu2E/6O4igUr5PSFs23nvvukicWHx6GnOPlHAiiYbzNuCRQCuiUdHJQcqKalLKlrYJnjY0ySGsXNQXQ=='),
    'w3c-keyname': ('2.2.8', 'index.js', 'dpojBhNsCNN7T82Tm7k26A6G9ML3NkhDsnw9n/eoxSRlVBB4CEtIQ/KTCLI2Fwf3ataSXRhYFkQi3SlnFwPvPQ=='),
}
PAGE = '''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>%s</title>
<link rel="stylesheet" href="assets/note.css">
<link rel="stylesheet" href="assets/wiki.css">
<script src="assets/site.js"></script>
<script src="assets/macros.js"></script>
<script src="assets/wiki.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-chtml.js"></script>
</head>
<body>
%s
</body>
</html>
'''
TOKEN = secrets.token_urlsafe(16)
LOCK = threading.Lock()
SELECTION = os.path.join(ROOT, 'scratch', 'selection.md')  # what is highlighted in the browser, for agents
MARK = '\ue000'


class Refused(Exception):
    pass


def vendor():
    os.makedirs(VENDOR, exist_ok=True)
    for name, (version, module, sha) in PACKAGES.items():
        target = os.path.join(VENDOR, '%s-%s.js' % (name, version))
        if os.path.exists(target):
            continue
        print('downloading', name, version)
        with urllib.request.urlopen('https://registry.npmjs.org/%s/-/%s-%s.tgz' % (name, name, version), timeout=60) as r:
            data = r.read()
        if base64.b64encode(hashlib.sha512(data).digest()).decode() != sha:
            sys.exit('%s: the archive does not have the expected hash' % name)
        with tarfile.open(fileobj=io.BytesIO(data)) as t:
            write(target, t.extractfile('package/' + module).read())


def write(path, data):
    """Replaces a file in one step, so that a half-written page is never seen (or synced)."""
    tmp = path + '.tmp'
    with open(tmp, 'wb') as h:
        h.write(data)
    for k in range(20):
        try:
            return os.replace(tmp, path)
        except PermissionError:  # Windows: another program, such as Dropbox, is reading the file
            time.sleep(.1)
    os.remove(tmp)
    raise Refused('the file is locked by another program: ' + os.path.basename(path))


def page_path(page):
    if not re.fullmatch(r'[\w-][\w.-]*\.html', page or ''):
        raise Refused('not a page: %s' % page)
    return os.path.join(ROOT, page)


def source(page):
    with open(page_path(page), 'rb') as h:
        return h.read().decode('utf-8')


def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()[:20]


def split(s):
    m = re.fullmatch(r'(.*?<body[^>]*>\r?\n?)(.*?)(\r?\n?</body>.*)', s, re.S)
    if not m:
        raise Refused('the page has no <body>')
    return m.groups()


def renumber():
    b = number.build()
    for f, s in b['new'].items():
        if s != b['old'][f]:
            write(page_path(f), s.encode())
    return {'index': b['index'], 'used': b['used'], 'errors': b['errors'], 'warnings': b['warnings']}


def write_site(site):
    s = number.read('assets/site.js')
    write(os.path.join(ROOT, 'assets', 'site.js'), (s[:s.index('window.SITE')] + 'window.SITE = ' + site_json(site) + ';\n').encode())


def site_json(site):
    rows = ',\n'.join('    ' + json.dumps(p, ensure_ascii=False) for p in site['pages'])
    head = ''.join('  %s: %s,\n' % (json.dumps(k), json.dumps(v, ensure_ascii=False)) for k, v in site.items() if k != 'pages')
    return '{\n' + head + '  "pages": [\n' + rows + '\n  ]\n}'


def title_text(h1, site):
    return html.escape(html.unescape(number.plain(h1, 500)).replace('\\(', '').replace('\\)', ''), quote=False) + ' &ndash; ' + html.escape(site['title'], quote=False)


# ---------------------------------------------------------------- what the editor can ask for
def api_save(q):
    old = source(q['page'])
    if digest(old) != q['hash'] and not q.get('force'):
        return {'conflict': True}
    head, body, tail = split(old)
    eol = '\r\n' if '\r\n' in old else '\n'
    h1 = re.search(r'<h1[^>]*>(.*?)</h1>', q['body'], re.S)
    was = re.search(r'<h1[^>]*>(.*?)</h1>', body, re.S)
    if h1 and was and html.unescape(h1.group(1)) != html.unescape(was.group(1)):
        site = number.site()
        title = title_text(h1.group(1), site)
        head = re.sub(r'<title>.*?</title>', lambda m: '<title>' + title + '</title>', head, count=1, flags=re.S)
        for p in site['pages']:  # the menu follows the title of the page, unless it was given a title of its own
            if p['file'] == q['page'] and p['title'] == was.group(1):
                p['title'] = h1.group(1)
                write_site(site)
    new = head + q['body'].replace('\r\n', '\n').replace('\n', eol) + tail
    if new != old:
        write(page_path(q['page']), new.encode())
    r = renumber()
    r['hash'] = digest(source(q['page']))
    return r


def api_pages(q):
    """The menu: order, titles, groups and prefixes of the pages."""
    site = number.site()
    for p in q['pages']:
        if not os.path.exists(page_path(p['file'])):
            raise Refused('no such page: ' + p['file'])
    if {p['file'] for p in site['pages']} - {p['file'] for p in q['pages']}:
        raise Refused('the list of pages has changed on disk; reload the page')
    site['pages'] = [{k: p[k] for k in ('file', 'title', 'group', 'prefix') if p.get(k)} for p in q['pages']]
    write_site(site)
    return renumber()


def api_new(q):
    title = q['title'].strip()
    slug = re.sub(r'[^a-z0-9]+', '-', re.sub(r'<[^>]+>|\\\w+', ' ', title).lower()).strip('-')[:60].strip('-') or 'page'
    name, k = slug, 1
    while os.path.exists(page_path(name + '.html')):
        k += 1
        name = '%s-%d' % (slug, k)
    site = number.site()
    t = html.escape(title, quote=False)
    write(page_path(name + '.html'), (PAGE % (title_text(t, site), '<h1 id="%s">%s</h1>\n<p></p>' % (name, t))).encode())
    site['pages'].append({'file': name + '.html', 'title': t})
    write_site(site)
    return {'file': name + '.html'}


def api_macros(q):
    path = os.path.join(ROOT, 'assets', 'macros.js')
    if 'text' in q:
        if '`' in q['text'] or '${' in q['text']:
            raise Refused('the macros must not contain ` or ${')
        s = number.read('assets/macros.js')
        a = s.index('String.raw`') + len('String.raw`')
        write(path, (s[:a] + '\n' + q['text'].strip() + '\n' + s[s.index('`', a):]).encode())
    s = number.read('assets/macros.js')
    a = s.index('String.raw`') + len('String.raw`')
    return {'text': s[a:s.index('`', a)].strip()}


def api_image(q):
    stem, ext = os.path.splitext(os.path.basename(q['name']))
    if ext.lower() not in ('.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp'):
        raise Refused('not an image: ' + q['name'])
    stem = re.sub(r'[^a-z0-9]+', '-', stem.lower()).strip('-') or 'image'
    os.makedirs(os.path.join(ROOT, 'images'), exist_ok=True)
    name, k = stem, 1
    while os.path.exists(os.path.join(ROOT, 'images', name + ext.lower())):
        k += 1
        name = '%s-%d' % (stem, k)
    write(os.path.join(ROOT, 'images', name + ext.lower()), base64.b64decode(q['data']))
    return {'src': 'images/' + name + ext.lower()}


def api_source(q):
    s = source(q['page'])
    r = renumber_dry()
    r.update({'body': split(s)[1].replace('\r\n', '\n'), 'hash': digest(s), 'site': number.site()})
    return r


def api_select(q):
    """Notes the highlighted text, with its lines in the file. The editor sends the page with a mark at both ends of it."""
    if not q.get('page'):
        if os.path.exists(SELECTION):
            os.remove(SELECTION)
        return {}
    s = source(q['page']).replace('\r\n', '\n')
    if 'body' in q:
        before, text, after = q['body'].split(MARK)
        a = before.count('\n') + len(text[:len(text) - len(text.lstrip())].split('\n')) - 1
        text = text.strip()
        b = a + text.count('\n')
        head, disk, _ = split(s)
        disk = disk.split('\n')
        ops = difflib.SequenceMatcher(None, (q['body'].replace(MARK, '')).split('\n'), disk, autojunk=False).get_opcodes()

        def line(k):  # the layout of the file can differ from that of the editor
            for _, i, i2, j, j2 in ops:
                if i <= k < i2:
                    return min(j + k - i, max(j, j2 - 1))
            return len(disk) - 1
        first = head.count('\n') + 1
        a, b = first + line(a), first + line(b)
    else:
        text, a, b = q['text'].strip(), q['from'], q['to']
        lines = s.split('\n')
        while b > a and not re.sub(r'<[^>]*>', '', lines[b - 1]).strip():
            b -= 1
    if len(text) > 3000:
        text = text[:1500] + '\n[…]\n' + text[-1500:]
    os.makedirs(os.path.dirname(SELECTION), exist_ok=True)
    write(SELECTION, ('%s, line%s\n\n%s\n' % (q['page'], ' %d' % a if a == b else 's %d-%d' % (a, b), text)).encode())
    return {}


def with_lines(s):
    """Adds to the blocks and displays of a page their line numbers, by which the browser reports what is highlighted."""
    out, n = [], 1
    for i, part in enumerate(re.split(r'(<!--.*?-->|<(?:script|style|svg)\b.*?</(?:script|style|svg)>)', s, flags=re.S)):
        if i % 2 == 0:
            part = re.sub(r'\n|<(?:p|li|h[1-6]|td|th|div|summary|pre|blockquote|span)(?=[\s>])', lambda m: m[0] if m[0] == '\n' else m[0] + MARK, part)
        for piece in re.split('(\n|' + MARK + ')', part):
            out.append(' data-line="%d"' % n if piece == MARK else piece)
            n += piece == '\n'
    return ''.join(out)


def renumber_dry():
    b = number.build()
    return {'index': b['index'], 'used': b['used'], 'errors': b['errors'], 'warnings': b['warnings']}


API = {'save': api_save, 'pages': api_pages, 'new': api_new, 'macros': api_macros, 'image': api_image, 'source': api_source, 'select': api_select,
       'version': lambda q: {'hash': digest(source(q['page']))}}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def reply(self, code, data, kind='application/json'):
        self.send_response(code)
        self.send_header('Content-Type', kind + ('; charset=utf-8' if re.match(r'text/|application/js', kind) else ''))
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(data)

    def local(self):  # refuse requests that reach this server under another name (DNS rebinding)
        if self.headers.get('Host', '').rsplit(':', 1)[0] in ('127.0.0.1', 'localhost'):
            return True
        self.reply(403, b'{}')
        return False

    def do_POST(self):
        if not self.local():
            return
        data = self.rfile.read(int(self.headers.get('Content-Length') or 0))
        name = urlsplit(self.path).path[len('/api/'):]
        if self.headers.get('X-Token') != TOKEN or name not in API:
            return self.reply(403, json.dumps({'error': 'edit.py was restarted; reload the page'}).encode())
        try:
            with LOCK:
                r = API[name](json.loads(data))
        except (Refused, OSError, ValueError, KeyError) as e:
            r = {'error': str(e) or type(e).__name__}
        self.reply(200, json.dumps(r, ensure_ascii=False).encode())

    def do_GET(self):
        if not self.local():
            return
        rel = unquote(urlsplit(self.path).path).lstrip('/') or 'index.html'
        path = os.path.normpath(os.path.join(ROOT, rel))
        if not path.startswith(ROOT + os.sep) or not os.path.isfile(path) or '.git' in rel.split('/'):
            return self.reply(404, b'not found', 'text/plain')
        with open(path, 'rb') as h:
            data = h.read()
        kind = {'.js': 'text/javascript', '.svg': 'image/svg+xml'}.get(os.path.splitext(path)[1]) or mimetypes.guess_type(path)[0] or 'application/octet-stream'
        if re.fullmatch(r'[\w-][\w.-]*\.html', rel) and b'assets/wiki.js' in data:
            maps = {n: '/editor/vendor/%s-%s.js' % (n, v[0]) for n, v in PACKAGES.items()}
            add = ('<script type="importmap">%s</script>\n<script>window.EDIT_TOKEN = "%s";</script>\n<link rel="stylesheet" href="editor/editor.css">\n'
                   '<script type="module" src="editor/editor.js"></script>\n</head>' % (json.dumps({'imports': maps}), TOKEN))
            data = with_lines(data.decode('utf-8')).replace('</head>', add, 1).encode()
        self.reply(200, data, kind)


class Server(ThreadingHTTPServer):
    allow_reuse_address = os.name != 'nt'  # on Windows it would let two wikis share a port
    request_queue_size = 64  # several tabs can load at once


def main():
    vendor()
    for port in range(8420, 8440):
        try:
            server = Server(('127.0.0.1', port), Handler)
            break
        except OSError:
            continue
    else:
        sys.exit('no free port between 8420 and 8439')
    url = 'http://localhost:%d/' % port
    api_select({})
    print('The wiki is at %s  (Ctrl+C to stop)' % url, flush=True)
    if '--no-open' not in sys.argv:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
