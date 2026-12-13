# Do the model's value changes over one week predict the change a week later? (overreaction = negative)
#   python3 tools/research/value_momentum.py raw/2026-27/values/history.json   (results: docs/BUILD_NOTES.md, 2026-12-13)
# Uses raw/2026-27/values/history.json (every date re-scored with tonight's engine). Skips a week between the two
# changes so a snapshot's own noise can't make a fake negative correlation.
import json, sys, random, datetime as dt
H = json.load(open(sys.argv[1]))
D = H['dates']; idx = {d: i for i, d in enumerate(D)}
def day(d): return dt.date.fromisoformat(d)
def near(d, delta):  # the kept date exactly delta days away, if any
    x = (day(d) + dt.timedelta(days=delta)).isoformat()
    return idx.get(x)
def rank(a):
    o = sorted(range(len(a)), key=lambda i: a[i]); r = [0]*len(a)
    for k, i in enumerate(o): r[i] = k
    return r
def corr(x, y):
    n = len(x); mx = sum(x)/n; my = sum(y)/n
    sx = sum((a-mx)**2 for a in x) ** .5; sy = sum((b-my)**2 for b in y) ** .5
    return sum((a-mx)*(b-my) for a, b in zip(x, y)) / (sx*sy) if sx and sy else float('nan')
def run(key, gap, minv, label):
    rows = []  # (player, d1, d2)
    for d in D:
        i0 = idx[d]; ia = near(d, -7); ib = near(d, 7 + gap); ic = near(d, 14 + gap)
        if ia is None or ib is None or ic is None: continue
        for pid, P in H['p'].items():
            s = P.get(key)
            if not s or len(s) <= ic: continue
            a, b, c, e = s[ia], s[i0], s[ib], s[ic]
            if None in (a, b, c, e) or max(abs(a), abs(b)) < minv: continue
            rows.append((pid, b - a, e - c, d))
    if not rows: print(label, 'no rows'); return
    x = [r[1] for r in rows]; y = [r[2] for r in rows]
    r = corr(x, y); rs = corr(rank(x), rank(y))
    # player-clustered bootstrap for the Pearson r
    by = {}
    for t in rows: by.setdefault(t[0], []).append(t)
    keys = list(by); random.seed(1); bs = []
    for _ in range(400):
        smp = [t for k in random.choices(keys, k=len(keys)) for t in by[k]]
        bs.append(corr([t[1] for t in smp], [t[2] for t in smp]))
    bs.sort(); lo, hi = bs[10], bs[389]
    # slope of the later change on the earlier one (how much of a move comes back)
    mx = sum(x)/len(x); my = sum(y)/len(y)
    slope = sum((a-mx)*(b-my) for a, b in zip(x, y)) / sum((a-mx)**2 for a in x)
    anchors = sorted(set(t[3] for t in rows))
    print('%-34s n=%5d players=%4d anchors=%d (%s..%s)  r=%+.3f [%+.3f, %+.3f]  rank r=%+.3f  slope=%+.3f' % (label, len(rows), len(keys), len(anchors), anchors[0], anchors[-1], r, lo, hi, rs, slope))
for key, minv, nm in (('v', 0.5, 'dynasty value'), ('w', 0.2, 'season WAR projection')):
    run(key, 0, minv, nm + ', next week')
    run(key, 7, minv, nm + ', skip a week')

# Is the dynasty-value persistence just the season running down (each week every value loses the share of the season
# that's gone, in proportion to its level)? Partial out the level, demean by date, and redo it on percentile ranks.
from collections import defaultdict
def resid(y, x):
    mx = sum(x)/len(x); my = sum(y)/len(y); b = sum((a-mx)*(c-my) for a, c in zip(x, y)) / sum((a-mx)**2 for a in x)
    return [c - my - b*(a-mx) for a, c in zip(x, y)]
def pct(i):
    v = sorted((P['v'][i], pid) for pid, P in H['p'].items() if P.get('v') and len(P['v']) > i and P['v'][i] is not None)
    return {pid: k/(len(v)-1) for k, (_, pid) in enumerate(v)}
R = []
for d in D:
    i0, ia, ib, ic = idx[d], near(d, -7), near(d, 7), near(d, 14)
    if None in (ia, ib, ic): continue
    Q = [pct(k) for k in (ia, i0, ib, ic)]
    for pid, P in H['p'].items():
        v = P.get('v')
        if not v or len(v) <= ic or None in (v[ia], v[i0], v[ib], v[ic]) or max(abs(v[ia]), abs(v[i0])) < 0.5: continue
        if not all(pid in q for q in Q): continue
        R.append(dict(d=d, pid=pid, d1=v[i0]-v[ia], d2=v[ic]-v[ib], lvl=v[i0], r1=Q[1][pid]-Q[0][pid], r2=Q[3][pid]-Q[2][pid]))
L = [r['lvl'] for r in R]; e1 = resid([r['d1'] for r in R], L); e2 = resid([r['d2'] for r in R], L)
def demean(vals):
    g = defaultdict(list)
    for v, r in zip(vals, R): g[r['d']].append(v)
    m = {k: sum(a)/len(a) for k, a in g.items()}
    return [v - m[r['d']] for v, r in zip(vals, R)]
byp = defaultdict(list)
for k, r in enumerate(R): byp[r['pid']].append(k)
P_ = list(byp); random.seed(1); bp, br = [], []
y1 = [r['r1'] for r in R]; y2 = [r['r2'] for r in R]
for _ in range(300):
    ks = [k for p in random.choices(P_, k=len(P_)) for k in byp[p]]
    bp.append(corr([e1[k] for k in ks], [e2[k] for k in ks])); br.append(corr([y1[k] for k in ks], [y2[k] for k in ks]))
bp.sort(); br.sort()
print('dynasty value, level partialled out      r=%+.3f [%+.3f, %+.3f]; also demeaned by date r=%+.3f' % (corr(e1, e2), bp[7], bp[292], corr(demean(e1), demean(e2))))
print('dynasty value, percentile rank change    r=%+.3f [%+.3f, %+.3f]' % (corr(y1, y2), br[7], br[292]))
