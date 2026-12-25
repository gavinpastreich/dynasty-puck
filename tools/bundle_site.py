#!/usr/bin/env python3
"""The app's scripts of a built site as few minified files. Called by tools/assemble_site.sh and tools/test/parts_check.js.

  python3 tools/bundle_site.py <site dir> [--plain]        --plain: put together, not minified (no terser needed)

Every <script src="assets/js/..."> of index.html goes, in order, into assets/app.min.js, which index.html then loads in
their place as app.min.js?v=<hash>. The scripts between two comments

  <!-- part:auction (why it is a part) --> ... <!-- /part:auction -->

go into a file of their own, assets/auction.min.js, that nobody downloads before a page of it is opened:
assets/js/app.js (partOf, loadPart) fetches it then. index.html tells it where, before the app starts:

  window.dpParts = { auction: { src: 'assets/auction.min.js?v=<hash>', pages: ['auction-room', ...] } }

pages: the ones its files define with DP.pages[...]. The part "rest" is the code of every page but the Dashboard: it comes
right after the Dashboard, or along with the app when the site is opened on another page. A part only fits the app it was built with. An app opened before a
release and used after it would fetch the new part, so a part starts by comparing: another release, and the page reloads
once instead of running it.

The nightly data is split the same way when index.html has the comment <!-- data: ... --> above its data scripts:

  data/start.js   what every page needs: data/league.js and data/prospects.js without the fields below, and the small files
  data/more.js    the rest: MORE_FILES, last year's draft class and the MORE fields of the players (season and career lines,
                  only read by a player's own page and a few others). The app fetches it right after its first page
                  (loadPart('more')); the pages that read any of it wait for it (USES in assets/js/app.js)

assets/js/engine.js values young players from their career lines, so those stay in start.js (KEEP). tools/test/parts_check.js
compares every page with the whole data, and counts any read of a field that hasn't come yet.
The separate files stay published. Without terser (no network) the site keeps its separate scripts, parts and all.

assets/app.css gets what older phones need (tools/old_css.py): nothing changes in today's browsers.
"""
import hashlib, json, os, re, subprocess, sys

TAG = r'<script src="(assets/js/[^"]+)"></script>'
DATA = r'[ \t]*<script src="data/([\w-]+)\.js"></script>\n'
MORE_FILES = ('radar', 'draft')
MORE = ('h', 'car', 'tkc', 'slug', 'ht', 'wt', 'fxp')
TERSER = ['npx', '--yes', 'terser@5.36.0']


def sha(b):
    return hashlib.sha1(b).hexdigest()[:10]


def put_together(d, files, plain):
    if plain:
        return ''.join(open(os.path.join(d, f), encoding='utf-8').read() + '\n;' for f in files).encode()
    r = subprocess.run(TERSER + files + ['--compress', '--mangle', '--comments', 'false'], cwd=d, capture_output=True)
    if r.returncode or not r.stdout.strip():
        raise OSError((r.stderr or b'terser wrote nothing').decode(errors='replace').strip().split('\n')[-1])
    return r.stdout


def literal(v):
    """A value as JavaScript: big ones as JSON.parse('...'), which browsers read in about two thirds of the time."""
    t = json.dumps(v, ensure_ascii=False, separators=(',', ':'))
    return t if len(t) < 20000 else "JSON.parse('" + t.replace('\\', '\\\\').replace("'", "\\'").replace('\u2028', '\\u2028').replace('\u2029', '\\u2029') + "')"


def read_data(d, name):
    """A file of the nightly data: [(what comes before the value, the value), ...], line by line (DP.players=[...];)."""
    out = []
    for line in open(os.path.join(d, 'data', name + '.js'), encoding='utf-8').read().split('\n'):
        line = re.sub(r'^window\.DP=window\.DP\|\|\{\};', '', line.strip())
        m = re.match(r'(DP\.\w+)=([\[{].*[\]}]);?$', line)
        if m:
            out.append((m.group(1), json.loads(m.group(2))))
        elif line and not re.match(r'/\*.*\*/$', line):
            raise ValueError('data/%s.js: neither a value nor a comment: %s' % (name, line[:60]))
    return out


def split_data(d, html):
    """Writes data/start.js and data/more.js; returns {'start': its address, 'more': its address}, or None to leave the data as it is."""
    names = re.findall(DATA, html)
    if '<!-- data:' not in html or 'league' not in names:
        return None
    try:
        first, rest, built = [], [], ''
        for n in names:
            for k, v in read_data(d, n):
                if k == 'DP.meta':
                    built = v['built']
                if n in MORE_FILES:
                    rest.append('%s=%s;' % (k, literal(v)))
                    continue
                if k == 'DP.players':
                    ids, more = set(), {}
                    y = int(built[:4]) + (int(built[5:7]) - 1) / 12.0 + int(built[8:10]) / 365.0
                    for p in v:
                        if p['id'] in ids:
                            raise ValueError('two players with the id ' + p['id'])
                        ids.add(p['id'])
                        b = p.get('dob')
                        age = y - (int(b[:4]) + (int(b[5:7]) - 1) / 12.0 + int(b[8:10]) / 365.0) if b else 0
                        # the value model: career and season lines of anybody under 25 (26.5 here, to be sure), and of prospects
                        young = age < 26.5 or p.get('ct') in ('MNR', 'ELC1')
                        out = {f: p.pop(f) for f in MORE if f in p and not (young and f in ('h', 'car'))}
                        if out:
                            more[p['id']] = out
                    rest.append('(function(m){DP.players.forEach(function(p){var x=m[p.id],k;for(k in x)p[k]=x[k]})})(%s);' % literal(more))
                if k == 'DP.prospects':
                    late = {j: v.pop(j) for j in list(v) if re.match(r'draft\d{4}$', j)}
                    rest.append('(function(m){for(var k in m)DP.prospects[k]=m[k]})(%s);' % literal(late))
                first.append('%s=%s;' % (k, literal(v)))
    except (OSError, ValueError, KeyError, TypeError) as e:
        print('%s keeps its separate data files (%s)' % (d, e))
        return None
    say = {}
    for name, lines in (('start', first), ('more', rest + ['if(DP.E)DP.E._pool=null;DP.dataMore=1;'])):
        js = ('window.DP=window.DP||{};\n' + '\n'.join(lines) + '\n').encode()
        open(os.path.join(d, 'data', name + '.js'), 'wb').write(js)
        say[name] = 'data/%s.js?v=%s' % (name, sha(js))
    print('Data: %s' % ', '.join('%s.js %d KB' % (n, round(os.path.getsize(os.path.join(d, 'data', n + '.js')) / 1024)) for n in say))
    return say


def style(d):
    f = os.path.join(d, 'assets', 'app.css')
    try:
        import old_css
        css = open(f, encoding='utf-8').read()
        if old_css.NO_MIX not in css:
            css = old_css.finish(css)
            open(f, 'w', encoding='utf-8').write(css)
    except Exception as e:   # (the style sheet as it is still suits every newer browser)
        print('%s: app.css goes out as it is, without the lines for older phones (%s: %s)' % (d, type(e).__name__, e))


def old_page(d, files):
    """From here on no page of this site asks for the separate scripts; one from before the bundle, still in somebody's browser, does: they lead it to the new page."""
    try:
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'old_page.js'), encoding='utf-8') as f:
            first = re.sub(r'^/\*.*?\*/\s*', '', f.read(), flags=re.S)
        for name in files:
            f = os.path.join(d, name)
            js = open(f, encoding='utf-8').read()
            open(f, 'w', encoding='utf-8').write(first + js)
    except Exception as e:   # (only a page from before the bundle would miss it, for ten minutes)
        print('%s: the separate scripts go out without the way to the new page (%s: %s)' % (d, type(e).__name__, e))


def main():
    d, plain = sys.argv[1], '--plain' in sys.argv[2:]
    style(d)
    page = os.path.join(d, 'index.html')
    html = open(page, encoding='utf-8').read()
    parts = {}
    for m in re.finditer(r'<!-- part:(\w+)\b.*?-->(.*?)<!-- /part:\1 -->', html, re.S):
        parts[m.group(1)] = re.findall(TAG, m.group(2))
    apart = {f for fs in parts.values() for f in fs}
    app = [f for f in re.findall(TAG, html) if f not in apart]
    if not app:
        return
    try:
        code = put_together(d, app, plain)
        made = {k: put_together(d, fs, plain) for k, fs in parts.items() if fs}
    except OSError as e:
        print('terser unavailable: %s keeps its separate scripts (%s)' % (d, e))
        return
    v = sha(code)
    say = {}
    old_page(d, [f for f in app + sorted(apart) if not f.endswith('/util.js')])   # (util.js has the same in it)
    for k, js in made.items():
        first = ("if(window.dpApp&&window.dpApp!=='%s'){var dpOld=0;try{dpOld=sessionStorage.getItem('dp_part')!=='%s';sessionStorage.setItem('dp_part','%s')}catch(e){}"
                 "if(dpOld){window.dpAgain=1;location.reload();throw new Error('This page is from an earlier version of the site: opening the new one')}}\n") % (v, v, v)
        # (asked for twice on a very slow connection, both answers come: the second must not run, every listener would be there twice)
        js = (first + "if(!(window.dpRan=window.dpRan||{}).%s){dpRan.%s=1;\n" % (k, k)).encode() + js + b'\n}\n'
        open(os.path.join(d, 'assets', k + '.min.js'), 'wb').write(js)
        pages = []
        for f in parts[k]:
            pages += re.findall(r"DP\.pages(?:\.|\[')([\w-]+)(?:'\])? = \{", open(os.path.join(d, f), encoding='utf-8').read())
        say[k] = {'src': 'assets/%s.min.js?v=%s' % (k, sha(js)), 'pages': pages}
    open(os.path.join(d, 'assets', 'app.min.js'), 'wb').write(code)
    data = split_data(d, html)
    if data:
        say['more'] = {'src': data['more'], 'pages': []}
        html = re.sub(DATA, lambda m, n=[]: (n.append(1), '  <script src="%s"></script>\n' % data['start'] if len(n) == 1 else '')[1], html)
        html = re.sub(r'[ \t]*<!-- data:.*?-->\n', '', html, flags=re.S)
    # opened on another page than the Dashboard (a link): the parts its page needs are fetched along with the app, not after it
    early = ("(function(){var r=(/^#\\/?([\\w-]+)/.exec(location.hash)||[])[1],P=window.dpParts;if(r&&r!=='home')for(var k in P)if(k==='rest'||P[k].pages.indexOf(r)>=0)"
             "{var l=document.createElement('link');l.rel='preload';l.as='script';l.href=P[k].src;document.head.appendChild(l)}})();") if 'rest' in made else ''
    head = '  <script>window.dpApp = %s; window.dpParts = %s;%s</script>\n' % (json.dumps(v), json.dumps(say), early) if say else ''
    seen = []

    def swap(m):
        if m.group(1) in apart:
            return ''
        seen.append(1)
        return head + '  <script src="assets/app.min.js?v=%s"></script>\n' % v if len(seen) == 1 else ''
    html = re.sub(r'[ \t]*' + TAG + r'\n', swap, html)
    html = re.sub(r'[ \t]*<!-- /?part:\w+.*?-->\n', '', html, flags=re.S)
    open(page, 'w', encoding='utf-8').write(html)
    kb = lambda b: '%d KB' % round(len(b) / 1024)
    print('Bundled %d scripts into %s/assets/app.min.js (%s, %s)' % (len(app), d, v, kb(code)) +
          ''.join('; %d into %s.min.js (%s)' % (len(parts[k]), k, kb(made[k])) for k in made))


main()
