"""Shutouts (and wins) of two sides of two goalies: is the category level as often as HQ says?

Compares the rounded bell curve E.matchupProbs used until 2026-12-23 with counting (binomial starts x chance per start, what
E.matchupProbs does now for shutouts), on random pairs of regular starters in the week after each cut of five past seasons and
this one. Prints how often the category was level, what each way said, and the win / level / loss log loss.
Needs `past_weeks.py --fetch` once. Results: docs/wip/model-changes.md, 9.

    python3 tools/research/shutouts.py
"""
import sys
from math import comb, erf, log
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import goalie_shots as G  # noqa: E402
import past_weeks as P  # noqa: E402

rng = np.random.default_rng(5)


def phi(z):
    return 0.5 * (1 + erf(z / 2 ** 0.5))


def curve(a, va, b, vb):
    """Win, level, loss of A from normal totals rounded to whole numbers."""
    s, mu = max(1e-9, va + vb) ** 0.5, a - b
    w, l = 1 - phi((0.5 - mu) / s), phi((-0.5 - mu) / s)
    return w, max(0, 1 - w - l), l


def count(starts, chance):
    """Chances of 0, 1, 2 ... in these starts."""
    p = np.array([1.0])
    for g, w in zip(starts, chance):
        p = np.convolve(p, [comb(int(g), k) * w ** k * (1 - w) ** (int(g) - k) for k in range(int(g) + 1)])
    return p


def exact(p, q):
    n = max(len(p), len(q))
    p, q = np.pad(p, (0, n - len(p))), np.pad(q, (0, n - len(q)))
    t, w = (p * q).sum(), (p[1:] * np.cumsum(q)[:-1]).sum()
    return w, t, 1 - w - t


for col, cat in ((4, "SHO"), (1, "W")):
    weeks = []
    for name, D in [(str(s), G.past(s)) for s in P.GOALIE_GAMES] + [("this season", G.this())]:
        out = []
        for cut in range(21, D["n"] - 7, 7):
            h0, v = G.models(D, cut)
            r, h = v[cat, "site"], D["X"][:, cut:cut + 7].sum(1)
            reg = np.where((h0[:, 0] >= .35 * D["T"][:, :cut, 0].sum(1).mean()) & (h[:, 0] > 0))[0]   # regulars who played
            for _ in range(8):
                p = rng.permutation(reg)
                for i in range(0, len(p) - 3, 4):
                    q = p[i:i + 4]
                    g, w = h[q, 0], np.clip(r[q], .001, .9)
                    m, va = g * w, g * w * (1 - w)
                    a, b = h[q[:2], col].sum(), h[q[2:], col].sum()
                    o = 0 if a > b else 1 if a == b else 2
                    x = curve(m[:2].sum(), va[:2].sum(), m[2:].sum(), va[2:].sum())
                    y = exact(count(g[:2], w[:2]), count(g[2:], w[2:]))
                    out.append([cut, o == 1, x[1], y[1], -log(max(1e-4, x[o])), -log(max(1e-4, y[o]))])
        out = np.array(out)
        weeks.append(np.array([out[out[:, 0] == c, 4:].mean(0) for c in np.unique(out[:, 0])]))
        print("%-3s %-11s %5d pairs  level %.1f%%, the curve says %.1f%%, counting %.1f%%  log loss %.4f -> %.4f" %
              (cat, name, len(out), *(100 * out[:, 1:4].mean(0)), *out[:, 4:].mean(0)))
    w = np.concatenate(weeks[:-1])
    d = w[:, 1] - w[:, 0]
    bs = [d[rng.integers(0, len(d), len(d))].mean() for _ in range(2000)]
    print("%-3s past seasons, average week: %.4f -> %.4f, %+.4f (%+.4f to %+.4f); this season %+.4f" %
          (cat, *w.mean(0), d.mean(), *np.percentile(bs, [5, 95]), (weeks[-1][:, 1] - weeks[-1][:, 0]).mean()))
