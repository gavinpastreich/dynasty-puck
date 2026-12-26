#!/usr/bin/env python3
"""The published style sheet for older phones too (iPhones on iOS 15 and 16, Chrome 95 to 110). Called by tools/bundle_site.py;
assets/app.css itself is written for today's browsers and needs no care. Three things go wrong there without this step:

  color-mix(): unknown before iOS 16.2 and Chrome 111. As our colors come from variables, such a line isn't skipped, it empties
      the property: a see-through menu over the page's text, white frames. An earlier plain line doesn't help (it is replaced
      before the browser finds out), so every rule with color-mix() is followed by the same rule with a plain color, inside
      @supports not (...), which today's browsers skip.
  a list of selectors, one of them unknown (:has() before iOS 15.4 and Chrome 105): the whole rule is dropped, the others too.
      The unknown ones get a rule of their own, with the same content right behind it: no difference in today's browsers.
  @container (a card's own width): unknown before iOS 16 and Chrome 105, everything in it is dropped. It is said again with the
      screen's width, for those browsers only. Nearly the same on a phone, where a card is as wide as the screen.

The plain colors: every theme color also as numbers, --accent-n: 240,136,62, so rgba(var(--accent-n), .17) is accent at 17%.
U.tint() (assets/js/util.js) uses them for colors set by a script.

  python3 tools/old_css.py <app.css>          prints the finished style sheet        (docs/BUILD_NOTES.md, "Older phones")
"""
import re, sys

NO_MIX = '@supports not (color: color-mix(in srgb, red, red))'
NO_BOX = '@supports not (container-type: inline-size)'
NEW = r':has\(|:focus-visible|::backdrop|:fullscreen'   # selectors iOS 15.0 or Chrome 95 don't know


def end_of(s, i, stop):
    """The first of the characters `stop` in s from i on that isn't inside a comment, a string or brackets."""
    deep = 0
    while i < len(s):
        c = s[i]
        if s.startswith('/*', i):
            i = s.index('*/', i) + 1
        elif c in '"\'':
            i += 1
            while s[i] != c:
                i += 2 if s[i] == '\\' else 1
        elif deep == 0 and c in stop:
            return i
        elif c in '([':
            deep += 1
        elif c in ')]':
            deep -= 1
        i += 1
    return len(s)


def split(s, sep):
    out, i = [], 0
    while i <= len(s):
        j = end_of(s, i, sep)
        out.append(s[i:j])
        i = j + 1
    return out


def bare(s):
    return re.sub(r'/\*.*?\*/', '', s, flags=re.S).strip()


def blocks(css):
    """(everything before the brace, what is inside or None for a line like @import) in order; together they are the whole text."""
    i = 0
    while i < len(css):
        j = end_of(css, i, '{;')
        if j >= len(css) or css[j] == ';':
            yield css[i:j + 1], None
            i = j + 1
            continue
        k, deep = j + 1, 1
        while deep:
            k = end_of(css, k, '{}')
            deep += 1 if css[k] == '{' else -1
            k += 1
        yield css[i:j], css[j + 1:k - 1]
        i = k


def decls(body):
    for d in split(bare(body), ';'):
        if ':' in d:
            k, v = d.split(':', 1)
            yield k.strip(), v.strip()


def rules(css):
    for pre, body in blocks(css):
        p = bare(pre)
        if body is None or re.match(r'@(-webkit-)?(keyframes|font-face|page)', p):
            continue
        if p[:1] == '@':
            yield from rules(body)
        else:
            yield p, body


def numbers(css):
    """Which colors have a number form: the ones set as #rrggbb, and names for one of those (--go: var(--warn))."""
    known, more = set(), True
    alias = [(k, v) for _, b in rules(css) for k, v in decls(b) if k[:2] == '--']
    while more:
        more = False
        for k, v in alias:
            if k not in known and number(v, known):
                known.add(k)
                more = True
    return known


def number(v, known):
    m = re.match(r'#([0-9a-f]{6})$', v, re.I)
    if m:
        return ','.join(str(int(m.group(1)[i:i + 2], 16)) for i in (0, 2, 4))
    m = re.match(r'var\((--[\w-]+)\)$', v)
    return 'var(%s-n)' % m.group(1) if m and m.group(1) in known else None


def plain(prop, value, known):
    """The declaration's value without color-mix()."""
    under = []

    def one(args):
        _, a, b = [x.strip() for x in split(args, ',')]
        m = re.match(r'(.*?)\s+([\d.]+%|calc\(.*\))$', a, re.S)
        a, pct = (m.group(1), m.group(2)) if m else (a, '50%')
        pct = '%g' % (float(pct[:-1]) / 100) if pct[-1] == '%' else re.sub(r'([\d.]+)%', lambda x: '%g' % (float(x.group(1)) / 100), pct)
        name = re.match(r'var\((--[\w-]+)', a)
        if not name:                                   # currentColor: a line takes it whole; a ground of it would hide the text on it
            return 'transparent' if prop.startswith('background') else a
        n = name.group(1)
        fall = re.match(r'var\(--[\w-]+\s*,\s*var\((--[\w-]+)\)\)$', a)
        if n not in known and fall:                    # var(--info, var(--link)) with no --info anywhere
            n = fall.group(1)
        if prop == 'color':                            # text: the stronger of the two
            return a
        if n not in known and b != 'transparent':      # a color only the page knows (a team's): the one it is mixed into
            return b
        if b != 'transparent' and b not in under:
            under.append(b)
        return 'rgba(var(%s-n), %s)' % (n, pct)
    out, i = '', 0
    while True:
        j = value.find('color-mix(', i)
        if j < 0:
            out += value[i:]
            break
        k = end_of(value, j + 10, ')')
        out += value[i:j] + one(value[j + 10:k])
        i = k + 1
    # mixed into a solid color: that one lies under it
    if under and prop == 'background' and 'rgba(' in out:
        out = (out if 'gradient(' in out else 'linear-gradient(%s, %s)' % (out, out)) + ', ' + under[0]
    return out


def finish(css, known=None):
    known = numbers(css) if known is None else known
    out = []
    for pre, body in blocks(css):
        if body is None:
            out.append(pre)
            continue
        p = bare(pre)
        if p[:1] == '@':
            inner = body if re.match(r'@(-webkit-)?(keyframes|font-face|page)', p) else finish(body, known)
            out.append('%s{%s}' % (pre, inner))
            m = re.match(r'@container\s*(\((?:min|max)-width:[^()]*\))$', p)
            if m:
                out.append(' %s { @media %s {%s} }' % (NO_BOX, m.group(1), inner))
            continue
        sels = [x.strip() for x in split(p, ',')]
        new = [x for x in sels if re.search(NEW, x)]
        old = [x for x in sels if x not in new]
        if new and len(sels) > 1:
            head = pre[:len(pre) - len(pre.lstrip())]
            out.append(head + ' '.join('%s {%s}' % (x, body) for x in ([', '.join(old)] if old else []) + new))
        else:
            out.append('%s{%s}' % (pre, body))
        add = []
        for k, v in decls(body):
            if 'color-mix(' in v:
                add.append('%s: %s' % (k, plain(k, v, known)))
            elif k in known and number(v, known):
                add.append('%s-n: %s' % (k, number(v, known)))
        if add:
            out.append(' %s { %s { %s } }' % (NO_MIX, ', '.join(old or sels), '; '.join(add)))
    return ''.join(out)


if __name__ == '__main__':
    sys.stdout.write(finish(open(sys.argv[1], encoding='utf-8').read()))
