#!/usr/bin/env python3
"""The app's scripts of a built site as few minified files. Called by tools/assemble_site.sh and tools/test/parts_check.js.

  python3 tools/bundle_site.py <site dir> [--plain]        --plain: put together, not minified (no terser needed)

Every <script src="assets/js/..."> of index.html goes, in order, into assets/app.min.js, which index.html then loads in
their place as app.min.js?v=<hash>. The scripts between two comments

  <!-- part:auction (why it is a part) --> ... <!-- /part:auction -->

go into a file of their own, assets/auction.min.js, that nobody downloads before a page of it is opened:
assets/js/app.js (partOf, loadPart) fetches it then. index.html tells it where, before the app starts:

  window.dpParts = { auction: { src: 'assets/auction.min.js?v=<hash>', pages: ['auction-room', ...] } }

pages: the ones its files define with DP.pages[...]. A part only fits the app it was built with. An app opened before a
release and used after it would fetch the new part, so a part starts by comparing: another release, and the page reloads
once instead of running it.
The separate files stay published. Without terser (no network) the site keeps its separate scripts, parts and all.
"""
import hashlib, json, os, re, subprocess, sys

TAG = r'<script src="(assets/js/[^"]+)"></script>'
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


def main():
    d, plain = sys.argv[1], '--plain' in sys.argv[2:]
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
    for k, js in made.items():
        first = ("if(window.dpApp&&window.dpApp!=='%s'){var dpOld=0;try{dpOld=sessionStorage.getItem('dp_part')!=='%s';sessionStorage.setItem('dp_part','%s')}catch(e){}"
                 "if(dpOld){window.dpAgain=1;location.reload();throw new Error('This page is from an earlier version of the site: opening the new one')}}\n") % (v, v, v)
        js = first.encode() + js
        open(os.path.join(d, 'assets', k + '.min.js'), 'wb').write(js)
        pages = []
        for f in parts[k]:
            pages += re.findall(r"DP\.pages(?:\.|\[')([\w-]+)(?:'\])? = \{", open(os.path.join(d, f), encoding='utf-8').read())
        say[k] = {'src': 'assets/%s.min.js?v=%s' % (k, sha(js)), 'pages': pages}
    open(os.path.join(d, 'assets', 'app.min.js'), 'wb').write(code)
    head = '  <script>window.dpApp = %s; window.dpParts = %s;</script>\n' % (json.dumps(v), json.dumps(say)) if say else ''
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
