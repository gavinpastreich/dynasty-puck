"""What would the checks NOT notice in the Python side? Like mutate.js: plants one small believable bug at a time in
tools/scoreboard.py, tools/fantrax_api.py or tools/build_data.py (a < for a <=, a dropped `or`, an `if` that always or
never holds, the next index, a line left out, ...), runs the checks that reach that line and lists the bugs that every
check let through.

Works on a copy in the temp folder: the tracked files are never touched, whatever happens, and what a bug writes into the
copy's raw/ and data/ is put back before the next one. No network at all: every address but this machine's own is refused
inside each run (and the proxies point nowhere), so neither Fantrax nor the NHL is ever asked. By hand, not in all.js:

  python tools/test/mutate_py.py scoreboard --n=100              100 bugs, spread over the functions in FOCUS below
  python tools/test/mutate_py.py fantrax --n=100 --seed=2        other ones
  python tools/test/mutate_py.py scoreboard --fn='^(plan|session)$' --n=0      every bug it can think of in these functions
  python tools/test/mutate_py.py build --retry=FILE              only the survivors in an earlier run's results file
  --out=FILE    one JSON line per bug, written as it goes (default: <temp folder>/mutate-<name>.jsonl); a run that was cut
                short goes on where it stopped when started again with the same --out
  --list        only shows the bugs it would plant        --only=FILE   the bugs in a saved --list, with the lines that
                                                                        aren't worth a try taken out by hand
  --checks=a,b  only these checks                          --mins=N      stop after N minutes (exit code 3: more to do)
  --load=N      waits while the machine is busier than that, three minutes at most, then stops too

A survivor is one of three: no visible difference (equivalent), a detail not worth a check, or a hole. For a hole: write
an assertion that passes on the real code and fails on the bug, then --retry. One to ten seconds per bug.
"""
import ast
import hashlib
import json
import os
import random
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ARG = sys.argv[1:]


def opt(name, default=None):
    return next((a[len(name) + 3:] for a in ARG if a.startswith(f"--{name}=")), default)


# checks: the ones most bugs belong to first; reached = only tried for a line they run. SKIP: words, logs, the command line
T = {
    "scoreboard": {"file": "tools/scoreboard.py", "checks": ["check_live.py", "check_pbpcor.py", "check_fantrax.py", "check_dfo.py", "check_gamelog.py", "check_nightly.py"],
                   "skip": r"^(main|_published|add_bench)$"},
    "fantrax": {"file": "tools/fantrax_api.py", "checks": ["check_fantrax.py", "check_live.py", "check_lastgood.py", "check_nightly.py"],
                "skip": r"^(\(top\)|cached)$"},
    "build": {"file": "tools/build_data.py", "checks": ["check_fantrax.py", "check_dfo.py", "check_avail.py", "check_teamnames.py", "check_wjclog.py", "check_nightly.py"],
              "skip": r"^\(top\)$"},
}.get(ARG[0] if ARG else "")


# ---------------------------------------------------------------- every small bug it can think of
class Sites(ast.NodeVisitor):
    """Collects {a, b: byte offsets, r: what takes their place, kind, fn, line}."""
    FLIP = {ast.Lt: "<=", ast.LtE: "<", ast.Gt: ">=", ast.GtE: ">", ast.Eq: "!=", ast.NotEq: "==", ast.Is: "is not", ast.IsNot: "is", ast.In: "not in", ast.NotIn: "in"}
    OPS = {ast.Lt: "<", ast.LtE: "<=", ast.Gt: ">", ast.GtE: ">=", ast.Eq: "==", ast.NotEq: "!=", ast.Is: "is", ast.IsNot: "is not", ast.In: "in", ast.NotIn: "not in"}
    ARI = {ast.Add: ("+", "-"), ast.Sub: ("-", "+"), ast.Mult: ("*", "/"), ast.Div: ("/", "*"), ast.FloorDiv: ("//", "/"), ast.Mod: ("%", "//")}
    QUIET = {"print", "log", "_log"}   # what is only said in the job's log

    def __init__(self, src):
        self.src, self.out, self.fn = src.encode("utf-8"), [], "(top)"
        self.at, n = [0], 0
        for line in self.src.split(b"\n"):
            n += len(line) + 1
            self.at.append(n)
        self.visit(ast.parse(src))

    def span(self, n):
        return self.at[n.lineno - 1] + n.col_offset, self.at[n.end_lineno - 1] + n.end_col_offset

    def text(self, n):
        a, b = self.span(n)
        return self.src[a:b].decode("utf-8")

    def add(self, a, b, r, kind, line):
        if self.src[a:b].decode("utf-8") != r:
            self.out.append({"a": a, "b": b, "r": r, "kind": kind, "fn": self.fn, "line": line})

    def whole(self, n, r, kind):
        self.add(*self.span(n), r, kind, n.lineno)

    def between(self, left, right, old, new, kind):
        """The operator between two nodes (never a # comment's or a string's: only spaces, brackets and it stand there)."""
        a, b = self.span(left)[1], self.span(right)[0]
        m = re.search(rb"(?<![\w<>=!])" + re.escape(old.encode()) + rb"(?![\w=])" if old[0].isalpha() else re.escape(old.encode()), re.sub(rb"#[^\n]*", lambda x: b" " * len(x.group()), self.src[a:b]))
        if m:
            self.add(a + m.start(), a + m.end(), new, kind, left.end_lineno)

    def wordy(self, n):
        return isinstance(n, ast.JoinedStr) or (isinstance(n, ast.Constant) and isinstance(n.value, str)) or (isinstance(n, ast.BinOp) and (self.wordy(n.left) or self.wordy(n.right)))

    def visit_FunctionDef(self, n):
        was, self.fn = self.fn, n.name if self.fn == "(top)" else f"{self.fn}.{n.name}"
        body = n.body[1:] if ast.get_docstring(n, clean=False) is not None else n.body
        for x in n.args.defaults + [d for d in n.args.kw_defaults if d]:
            self.visit(x)
        for x in body:
            self.visit(x)
        self.fn = was

    def visit_ClassDef(self, n):
        for x in n.body:
            self.visit(x)

    def visit_Module(self, n):
        for x in n.body[1:] if ast.get_docstring(n, clean=False) is not None else n.body:
            self.visit(x)

    def visit_JoinedStr(self, n):
        pass   # words (and addresses): the positions inside are not reliable, and few are worth a try

    def visit_Import(self, n):
        pass

    visit_ImportFrom = visit_Raise = visit_Import   # (a raise's words; that it raises at all: the `if` above it)

    def visit_Call(self, n):
        name = n.func.id if isinstance(n.func, ast.Name) else ""
        if name in self.QUIET:
            return
        if name in ("min", "max", "any", "all"):
            self.whole(n.func, {"min": "max", "max": "min", "any": "all", "all": "any"}[name], f"{name}")
        self.generic_visit(n)

    def visit_Compare(self, n):
        items = [n.left] + n.comparators
        for i, o in enumerate(n.ops):
            self.between(items[i], items[i + 1], self.OPS[type(o)], self.FLIP[type(o)], "flip " + self.OPS[type(o)])
        self.generic_visit(n)

    def visit_BoolOp(self, n):
        w = "and" if isinstance(n.op, ast.And) else "or"
        for i, v in enumerate(n.values):
            rest = [self.text(x) for j, x in enumerate(n.values) if j != i]
            self.whole(n, "(" + f" {w} ".join(f"({x})" for x in rest) + ")", f"drop {w} {i + 1}")
        self.generic_visit(n)

    def visit_UnaryOp(self, n):
        if isinstance(n.op, ast.Not):
            self.whole(n, f"bool({self.text(n.operand)})", "drop not")
        self.generic_visit(n)

    def visit_BinOp(self, n):
        if type(n.op) in self.ARI and not self.wordy(n):
            old, new = self.ARI[type(n.op)]
            self.between(n.left, n.right, old, new, "flip " + old)
            self.whole(n, f"({self.text(n.left)})", "drop right of " + old)
        self.generic_visit(n)

    def visit_IfExp(self, n):
        self.whole(n.test, "True", "? always")
        self.whole(n.test, "False", "? never")
        self.generic_visit(n)

    def visit_If(self, n):
        self.whole(n.test, "True", "if always")
        self.whole(n.test, "False", "if never")
        self.generic_visit(n)

    def visit_comprehension(self, n):
        for x in n.ifs:
            self.whole(x, "True", "no filter")
        self.generic_visit(n)

    def visit_Constant(self, n):
        if n.value is True or n.value is False:
            self.whole(n, str(not n.value), "true/false")
        elif isinstance(n.value, int):
            self.whole(n, str(n.value + 1), "constant")
        elif isinstance(n.value, float) and n.value:
            self.whole(n, repr(n.value * 2), "constant")

    def visit_Expr(self, n):
        if isinstance(n.value, ast.Constant):
            return
        if isinstance(n.value, ast.Call):
            f = n.value.func
            if isinstance(f, ast.Name) and f.id in self.QUIET:
                return
            self.whole(n, "pass", "drop line")
        self.generic_visit(n)

    def visit_Assign(self, n):
        if isinstance(n.targets[0], (ast.Subscript, ast.Attribute)):
            self.whole(n, "pass", "drop line")
        self.generic_visit(n)

    def visit_AugAssign(self, n):
        self.whole(n, "pass", "drop line")
        if isinstance(n.op, (ast.Add, ast.Sub)):
            self.whole(n, f"{self.text(n.target)} {'-' if isinstance(n.op, ast.Add) else '+'}= {self.text(n.value)}", "flip +=" if isinstance(n.op, ast.Add) else "flip -=")
        self.generic_visit(n)

    def visit_Continue(self, n):
        self.whole(n, "pass", "drop continue")

    def visit_Break(self, n):
        self.whole(n, "pass", "drop break")

    def visit_Return(self, n):
        if n.value is not None and not (isinstance(n.value, ast.Constant) and not n.value.value):
            self.whole(n.value, "None", "returns nothing")
        self.generic_visit(n)


def valid(src, m):
    try:
        ast.parse(plant(src, m))
        return True
    except SyntaxError:
        return False


def plant(src, m):
    b = src.encode("utf-8")
    return (b[:m["a"]] + m["r"].encode("utf-8") + b[m["b"]:]).decode("utf-8")


def show(src, m):
    b = src.encode("utf-8")
    pre, post = b[max(0, m["a"] - 60):m["a"]].decode("utf-8", "ignore").split("\n")[-1], b[m["b"]:m["b"] + 50].decode("utf-8", "ignore").split("\n")[0]
    old = re.sub(r"\s+", " ", b[m["a"]:m["b"]].decode("utf-8"))
    return f"{pre}[{old[:90]}{'…' if len(old) > 90 else ''} => {m['r'][:90]}]{post}"


# ---------------------------------------------------------------- a copy of what the checks read, and one run of one check
GUARD = '''"""Put into every run by tools/test/mutate_py.py: no address but this machine's own, and which lines of one file ran."""
import atexit, os, socket, sys
_LOCAL = ("127.", "localhost", "::1")
def _no(host):
    if not str(host).startswith(_LOCAL):
        raise OSError("no network in a mutate_py run: " + str(host))
_connect, _getaddr = socket.socket.connect, socket.getaddrinfo
def connect(self, addr):
    if isinstance(addr, tuple):
        _no(addr[0])
    return _connect(self, addr)
def getaddrinfo(host, *a, **k):
    _no(host or "127.0.0.1")
    return _getaddr(host, *a, **k)
socket.socket.connect, socket.getaddrinfo = connect, getaddrinfo
_f, _to = os.environ.get("MUTATE_COVER_FILE"), os.environ.get("MUTATE_COVER_TO")
if _f:
    _seen = set()
    def _local(fr, ev, arg):
        if ev == "line":
            _seen.add(fr.f_lineno)
        return _local
    def _global(fr, ev, arg):
        if fr.f_code.co_filename.endswith(_f):
            _seen.add(fr.f_lineno)
            return _local
    sys.settrace(_global)
    atexit.register(lambda: open(os.path.join(_to, str(os.getpid())), "w").write(" ".join(map(str, sorted(_seen)))))
'''
WRITABLE = ("raw", "data", "config")


class Copy:
    def __init__(self, target):
        self.dir = tempfile.mkdtemp(prefix="dp-mutate-py-")
        self.file = os.path.join(self.dir, *target.split("/"))
        skip = shutil.ignore_patterns("__pycache__", "node_modules", "cache", ".git")
        for f in ("tools", "assets", ".github") + WRITABLE:
            if os.path.isdir(os.path.join(ROOT, f)):
                shutil.copytree(os.path.join(ROOT, f), os.path.join(self.dir, f), ignore=skip)
        for f in os.listdir(ROOT):
            if os.path.isfile(os.path.join(ROOT, f)) and f != ".git":
                shutil.copy2(os.path.join(ROOT, f), os.path.join(self.dir, f))
        self.guard = os.path.join(self.dir, "guard")
        os.makedirs(self.guard)
        with open(os.path.join(self.guard, "sitecustomize.py"), "w", encoding="utf-8") as f:
            f.write(GUARD)
        self.tmp = os.path.join(self.dir, "tmp")
        self.was = self.state()

    def state(self):
        out = {}
        for top in WRITABLE + ("tools",):
            for d, _, files in os.walk(os.path.join(self.dir, top)):
                for f in files:
                    p = os.path.join(d, f)
                    s = os.stat(p)
                    out[os.path.relpath(p, self.dir)] = (s.st_mtime_ns, s.st_size)
        return out

    def mend(self):
        """What a run wrote into the copy, back to what it was (the planted file itself is written before every run)."""
        now, target = self.state(), os.path.relpath(self.file, self.dir)
        for f in set(now) | set(self.was):
            if f == target or now.get(f) == self.was.get(f):
                continue
            p = os.path.join(self.dir, f)
            if f not in self.was:
                os.remove(p)
            else:
                os.makedirs(os.path.dirname(p), exist_ok=True)
                shutil.copy2(os.path.join(ROOT, f), p)

    def run(self, check, limit, cover=None):
        """(passed, seconds, the first failed line). Stops at that line."""
        shutil.rmtree(self.tmp, ignore_errors=True)
        os.makedirs(self.tmp)
        env = {k: v for k, v in os.environ.items() if not k.startswith(("FANTRAX_", "DP_", "GITHUB_", "GH_"))}
        dead = "http://127.0.0.1:9"
        env.update({"PYTHONPATH": self.guard, "PYTHONDONTWRITEBYTECODE": "1", "PYTHONUNBUFFERED": "1", "TMPDIR": self.tmp, "NO_PROXY": "127.0.0.1,localhost",
                    **{k: dead for k in ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy")}})
        if cover:
            env.update({"MUTATE_COVER_FILE": os.path.basename(self.file), "MUTATE_COVER_TO": cover})
        cmd = [sys.executable if check.endswith(".py") else "node", os.path.join(self.dir, "tools", "test", check)]
        t0, log = time.time(), os.path.join(self.dir, "out.txt")
        with open(log, "wb") as f:
            p = subprocess.Popen(cmd, cwd=self.dir, env=env, stdout=f, stderr=subprocess.STDOUT, start_new_session=True)
        why = ""
        while p.poll() is None:
            time.sleep(0.03)
            if time.time() - t0 > limit:
                why = "did not finish"
            elif not cover:
                with open(log, encoding="utf-8", errors="replace") as f:
                    bad = re.search(r"^\s*(FAIL|❌).*\n", f.read(), re.M)
                why = bad.group().strip() if bad else ""
            if why:
                break
        try:
            os.killpg(p.pid, signal.SIGKILL)
        except OSError:
            pass
        p.wait()
        with open(log, encoding="utf-8", errors="replace") as f:
            txt = f.read()
        if not why and p.returncode:
            bad = re.search(r"^\s*(FAIL|❌).*$", txt, re.M) or re.search(r"^\w*(Error|Exception|Refused).*$", txt, re.M)
            why = bad.group().strip() if bad else f"exit {p.returncode} {txt[-150:]}"
        return not why, time.time() - t0, why[:220]


def main():
    if not T:
        print(__doc__)
        return 2
    path = os.path.join(ROOT, *T["file"].split("/"))
    with open(path, encoding="utf-8") as f:
        src = f.read()
    checks = opt("checks").split(",") if opt("checks") else [c for c in T["checks"] if os.path.exists(os.path.join(ROOT, "tools", "test", c))]
    every = Sites(src).out
    raw = src.encode("utf-8")
    key = lambda m: "|".join((m["fn"], m["kind"], m["r"], raw[max(0, m["a"] - 60):m["b"] + 30].decode("utf-8", "ignore")))
    said = lambda m: f"{os.path.basename(path)}:{m['line']} {m['fn']} ({m['kind']}) {show(src, m)}"
    if opt("retry"):
        with open(opt("retry"), encoding="utf-8") as f:
            want = {r["key"] for r in map(json.loads, filter(str.strip, f)) if not r["killed"]}
        pick = [m for m in every if key(m) in want]
        print(f"{len(pick)} of {len(want)} survivors still apply")
    elif opt("only"):
        with open(opt("only"), encoding="utf-8") as f:
            want = {x.rstrip("\n") for x in f if x.strip()}
        pick = [m for m in every if said(m) in want]
        print(f"{len(pick)} of {len(want)} lines still apply")
    else:
        pool = [m for m in every if (re.search(opt("fn"), m["fn"]) if opt("fn") else not re.search(T["skip"], m["fn"]))]
        n, rnd, by = int(opt("n", 100)), random.Random(int(opt("seed", 1))), {}
        for m in pool:
            by.setdefault(m["fn"], []).append(m)
        groups = list(by.values())
        for g in groups:
            rnd.shuffle(g)
        rnd.shuffle(groups)
        pick, i = [], 0
        while any(i < len(g) for g in groups) and (not n or len(pick) < n):   # one from each function in turn, so the long ones don't take over
            pick += [g[i] for g in groups if i < len(g) and valid(src, g[i])]
            i += 1
        pick = pick[:n] if n else pick
        print(f"{len(every)} possible bugs in {T['file']}, {len(pool)} in the functions asked for, {len(pick)} to try")
    pick = [m for m in pick if valid(src, m)]
    if "--list" in ARG:
        for m in sorted(pick, key=lambda m: (m["line"], m["a"])):
            print(said(m))
        return 0
    out, done = opt("out", os.path.join(tempfile.gettempdir(), f"mutate-{ARG[0]}.jsonl")), {}
    if os.path.exists(out) and not (opt("retry") and os.path.abspath(out) == os.path.abspath(opt("retry"))):
        with open(out, encoding="utf-8") as f:
            done = {r["key"]: r for r in map(json.loads, filter(str.strip, f))}
    c = Copy(T["file"])
    try:
        reach = {}
        for k in checks:   # without a change: does it pass, how long does it take, which lines does it run
            ok, secs, why = c.run(k, 600)
            if not ok:
                print(f"{k} fails without any change: {why}")
                return 1
            d = tempfile.mkdtemp(dir=c.dir)
            c.run(k, 600, cover=d)
            lines = set()
            for f in os.listdir(d):
                with open(os.path.join(d, f), encoding="utf-8") as x:
                    lines |= set(map(int, x.read().split()))
            c.mend()
            reach[k] = (secs, lines)
            print(f"  {k}: {secs:.1f} s, {len(lines)} lines of {os.path.basename(path)}")
        t0, mins, load, killed, left, cut = time.time(), float(opt("mins", 0)), float(opt("load", 0)), 0, [], 0

        def busy():
            for i in range(37):
                if not load or os.getloadavg()[0] <= load:
                    return False
                time.sleep(5)
            return True

        for i, m in enumerate(pick):
            k = key(m)
            r = done.get(k)
            if not r:
                if cut or (mins and time.time() - t0 > mins * 60) or busy():
                    cut += 1
                    continue
                last = m["line"] + raw[m["a"]:m["b"]].count(b"\n")
                on = [x for x in checks if reach[x][1] & set(range(m["line"], last + 1))]
                r = dict(fn=m["fn"], line=m["line"], kind=m["kind"], show=show(src, m), key=k, killed="", why="", reach=on)
                with open(c.file, "w", encoding="utf-8") as f:
                    f.write(plant(src, m))
                for x in on:
                    ok, _, why = c.run(x, max(20, reach[x][0] * 6))
                    c.mend()
                    if not ok:
                        r["killed"], r["why"] = x, why
                        break
                with open(out, "a", encoding="utf-8") as f:
                    f.write(json.dumps(r, ensure_ascii=False) + "\n")
            if r["killed"]:
                killed += 1
            else:
                left.append(r)
                if k not in done:
                    print(f"SURVIVED {os.path.basename(path)}:{r['line']} {r['fn']} ({r['kind']}{'' if r['reach'] else ', never run'}) {r['show']}", flush=True)
        if cut:
            print(f"{cut} still to try: start it again with the same --out")
            return 3
        print(f"{killed} of {len(pick)} bugs caught ({100 * killed / (len(pick) or 1):.0f}%); {len(left)} got through, {sum(not r['reach'] for r in left)} of them in code no check runs. {out}")
        return 0
    finally:
        shutil.rmtree(c.dir, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
