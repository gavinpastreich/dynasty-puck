"""Does a skater's last 14 days (his stats, or his ice time) predict next week's stats beyond the season blend?

For each fantasy week from week 4 on, the rest-of-season rate of build_data.season_to_date() is rebuilt from the
stored game logs (raw/<season>/gamelog/): per category, (ROS_K x preseason rate + stats so far) / (ROS_K + GP so far),
pulled toward the average with ROS_SHRINK, with p.pre in data/league.js as the preseason rate (goals as plain goals
here, not the shots mix: both sides of each comparison share it). Target: his per-game stats in that week (2+ games).
Loss = squared error of the week's totals divided by its games, summed over skaters and weeks, per category.
Alternatives, each printed as loss / the blend's loss (under 1 = better):
  - recent x L: the last 14 days' games counted L extra times in the evidence
  - TOI ratio ^ b: every rate scaled by (ice time per game over the last 14 days / season so far) ^ b
  - PP TOI ratio ^ b: assists and STP scaled by the same ratio of power-play time (+0.3 min, players with 0.3+ PP min)
Also by half (the first four weeks and the rest) to see whether a gain holds.
Run from the repo root: python tools/research/recent_form.py
"""
import datetime as dt
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.dirname(HERE))
import build_data as B  # noqa: E402

GL = os.path.join(ROOT, *B.CFG.get("rawFolder", "raw/2026-27").split("/"), "gamelog")
CATS = ["PtD", "G", "A", "PIM", "SOG", "STP", "Hit", "Blk", "Tk", "Cor"]


def league_players():
    for line in open(os.path.join(ROOT, "data", "league.js"), encoding="utf-8"):
        if line.startswith("DP.players="):
            return json.loads(line[len("DP.players="):].rstrip().rstrip(";"))


def league_meta():
    for line in open(os.path.join(ROOT, "data", "league.js"), encoding="utf-8"):
        if line.startswith("DP.meta="):
            return json.loads(line[len("DP.meta="):].rstrip().rstrip(";"))


def vec(r, d):
    """Game-log skater row (game_log.COLS_S) -> category values; Cor from the build's published translation."""
    g, a = r[3], r[4]
    return [g + a if d else 0, g, a, r[5], r[6], r[7], r[8], r[9], r[10],
            1.045 * r[11] + 0.103 * r[12] - 0.070 * r[13] - 0.027]


def main():
    days = {f[:10]: json.load(open(os.path.join(GL, f)))["s"] for f in sorted(os.listdir(GL)) if f.endswith(".json")}
    last = dt.date.fromisoformat(max(days))
    weeks = [w for w in league_meta()["weeks"] if not w.get("po")]
    d0 = dt.date.fromisoformat(weeks[0]["start"])
    cuts = [dt.date.fromisoformat(w["start"]) for w in weeks[3:] if dt.date.fromisoformat(w["start"]) + dt.timedelta(days=2) <= last]
    P = {str(p["nhl"]): p for p in league_players() if p.get("nhl") and p.get("pos") != "G" and p.get("pre") and p["pre"][0] > 0}

    def agg(pid, d, lo, hi):
        n, s, toi, pp = 0, [0.0] * 10, 0.0, 0.0
        x = lo
        while x <= hi:
            r = days.get(x.isoformat(), {}).get(pid)
            if r:
                n += 1
                s = [a + b for a, b in zip(s, vec(r, d))]
                toi += r[14]
                pp += r[12]
            x += dt.timedelta(days=1)
        return n, s, toi, pp

    data = []
    for c in cuts:
        rows = []
        for pid, p in P.items():
            d = p["pos"] == "D"
            pre = p["pre"]
            base = [pre[i] / pre[0] for i in range(1, 11)]
            if not d:
                base[0] = 0.0
            G, S, T, PP = agg(pid, d, d0, c - dt.timedelta(days=1))
            g14, s14, t14, pp14 = agg(pid, d, c - dt.timedelta(days=14), c - dt.timedelta(days=1))
            tg, ts, _, _ = agg(pid, d, c, min(last, c + dt.timedelta(days=6)))
            rows.append(dict(base=base, G=G, S=S, T=T, PP=PP, g14=g14, s14=s14, t14=t14, pp14=pp14, tg=tg, ts=ts, d=d))
        data.append(rows)

    def loss(sel, lam=0.0, beta=0.0, beta_pp=0.0):
        out = [0.0] * 10
        for w in sel:
            rows = data[w]
            rates = [[(B.ROS_K[cat] * r["base"][i] + r["S"][i] + lam * r["s14"][i]) / (B.ROS_K[cat] + r["G"] + lam * r["g14"])
                      for i, cat in enumerate(CATS)] for r in rows]
            avg = []
            for i in range(10):
                sw = sum(r["G"] for r in rows if i or r["d"])
                avg.append(sum(rates[j][i] * r["G"] for j, r in enumerate(rows) if i or r["d"]) / sw)
            for j, r in enumerate(rows):
                if r["tg"] < 2:
                    continue
                m = [1.0] * 10
                if r["G"] >= 6 and r["g14"] >= 3 and r["T"] > 0:
                    ratio = max(0.6, min(1.6, (r["t14"] / r["g14"]) / (r["T"] / r["G"])))
                    m = [ratio ** beta] * 10
                    if beta_pp and r["PP"] / r["G"] > 0.3:
                        rp = max(0.4, min(2.5, (r["pp14"] / r["g14"] + 0.3) / (r["PP"] / r["G"] + 0.3)))
                        m[2] *= rp ** beta_pp
                        m[5] *= rp ** beta_pp
                for i, cat in enumerate(CATS):
                    if i == 0 and not r["d"]:
                        continue
                    x = (avg[i] + B.ROS_SHRINK[cat] * (rates[j][i] - avg[i])) * m[i]
                    out[i] += (x * r["tg"] - r["ts"][i]) ** 2 / r["tg"]
        return out

    print("weeks from", [str(c) for c in cuts], "skaters with 2+ games each week",
          [sum(1 for r in rows if r["tg"] >= 2) for rows in data])
    halves = {"all": range(len(cuts)), "first 4": range(min(4, len(cuts))), "rest": range(4, len(cuts))}
    for hn, sel in halves.items():
        if not sel:
            continue
        ref = loss(sel)
        print(f"-- {hn} weeks (loss / the blend's)")
        for name, kw in ([(f"recent x{l}", dict(lam=l)) for l in (0.25, 0.5, 1.0, 2.0)] +
                         [(f"TOI ratio ^{b}", dict(beta=b)) for b in (0.25, 0.5, 1.0)] +
                         [(f"PP TOI ratio ^{b}", dict(beta_pp=b)) for b in (0.25, 0.5, 1.0)]):
            L = loss(sel, **kw)
            tot = sum(L) / sum(ref)
            print(f"  {name:18s} " + " ".join(f"{c}:{l / b:.3f}" for c, l, b in zip(CATS, L, ref)) + f"  | sum {tot:.4f}")


if __name__ == "__main__":
    main()
