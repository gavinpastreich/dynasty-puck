"""Backtest the goals part of the rest-of-season blend (build_data.season_to_date) on this season.

Evidence = goals so far, or a mix of goals and shots x the player's normal shooting % (his goals / shots over the last
three NHL seasons, pulled toward the league rate for his position with SH_PRIOR shots, as on Buy Low / Sell High;
environment SH_K to try another weight; the run also prints the loss at several weights).
Prior = the Fantrax preseason projection (p.pre in data/league.js). Splits: games to Oct 26 / Nov 9 / Nov 25 as evidence,
the per-game rate from then to the last finished day as the target (as in the ROS backtest, docs/BUILD_NOTES.md).
Run from the repo root: python tools/research/ros_goals_backtest.py [end date]
"""
import datetime as dt
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import nhl_api as API  # noqa: E402
import scoreboard as SB  # noqa: E402
import build_data as B  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
START = "2026-10-06"


def players():
    for line in open(os.path.join(ROOT, "data", "league.js"), encoding="utf-8"):
        if line.startswith("DP.players="):
            return json.loads(line[len("DP.players="):].rstrip().rstrip(";"))


def main():
    end = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1][0].isdigit() else (dt.date.today() - dt.timedelta(days=1)).isoformat()
    P = [p for p in players() if p.get("pos") != "G" and p.get("nhl") and p.get("pre") and p["pre"][0] > 0]
    sk_hist, _, _ = B.nhl_history()
    lg = {}
    last = B.SEASON_ID - 10001
    for d in (True, False):
        g = s = 0
        for pid, rows in sk_hist.items():
            r = rows.get(last)
            if r and (r.get("pos") == "D") == d:
                g += r["g"]; s += r["sog"]
        lg[d] = g / s if s else 0.1
    norm, hist = {}, {}
    SH_K = float(os.environ.get("SH_K", B.SH_PRIOR))   # the norm's pull toward the league rate, in shots
    for p in P:
        rows = [r for s_, r in sk_hist.get(p["nhl"], {}).items() if s_ >= B.SEASON_ID - 30003]
        G0 = sum(r["g"] for r in rows); S0 = sum(r["sog"] for r in rows)
        norm[p["nhl"]] = (G0 + lg[p["pos"] == "D"] * SH_K) / (S0 + SH_K)
        hist[p["nhl"]] = (G0, S0, lg[p["pos"] == "D"])
    data, dd, raw = [], [], []
    for cut in ("2026-10-26", "2026-11-09", "2026-11-25"):
        ev, _ = SB.range_stats(START, cut, max_age_days=30)
        nxt = (dt.date.fromisoformat(cut) + dt.timedelta(days=1)).isoformat()
        tg, _ = SB.range_stats(nxt, end, max_age_days=1)
        for p in P:
            e, t = ev.get(p["nhl"]), tg.get(p["nhl"])
            if not e or not t or not e["gp"] or t["gp"] < 3:
                continue
            pre = p["pre"][2] / p["pre"][0]
            data.append((cut, pre, e["gp"], e["g"], e["sog"] * norm[p["nhl"]], t["g"], t["gp"]))
            raw.append((cut, pre, e["gp"], e["g"], e["sog"], hist[p["nhl"]], t["g"], t["gp"]))
            if p["pos"] == "D":
                dd.append((p["pre"][1] / p["pre"][0], e["gp"], e["g"], e["sog"] * norm[p["nhl"]], e["a"], t["g"] + t["a"], t["gp"]))
    print(f"{len(data)} player-splits (to {end})")

    def loss(k, w):
        return sum(((k * pre + w * g + (1 - w) * ssh) / (k + gp) - tg / tgp) ** 2 * tgp
                   for _, pre, gp, g, ssh, tg, tgp in data) / sum(d[6] for d in data)
    for cut in sorted({d[0] for d in data}):   # the chosen mix against the current one, split by split
        sub = [d for d in data if d[0] == cut]
        L = lambda k, w: sum(((k * pre + w * g + (1 - w) * ssh) / (k + gp) - tg / tgp) ** 2 * tgp
                             for _, pre, gp, g, ssh, tg, tgp in sub) / sum(d[6] for d in sub)
        print(f"  evidence to {cut}: {len(sub)} players; goal weight 0.3, k=10 vs current: {L(10, 0.3) / L(40, 1.0):.3f}")
    for lab, keep in (("projected 30+ goals per 82 preseason", lambda d: d[1] * 82 >= 30), ("the rest", lambda d: d[1] * 82 < 30)):
        sub = [d for d in data if keep(d)]
        L = lambda k, w: sum(((k * pre + w * g + (1 - w) * ssh) / (k + gp) - tg / tgp) ** 2 * tgp
                             for _, pre, gp, g, ssh, tg, tgp in sub) / sum(d[6] for d in sub)
        kb, eb = min(((k, L(k, 0.3)) for k in range(0, 201, 5)), key=lambda x: x[1])
        print(f"  {lab}: {len(sub)}; goal weight 0.3, k=10 vs current: {L(10, 0.3) / L(40, 1.0):.3f} (best k at 0.3: {kb}, {eb / L(40, 1.0):.3f})")
    base = loss(40, 1.0)
    print(f"goals only, k=40 (current): {base:.6f}")
    for w in (1.0, 0.7, 0.5, 0.3, 0.0):
        k, e = min(((k, loss(k, w)) for k in range(0, 201, 5)), key=lambda x: x[1])
        print(f"  goal weight {w:.1f}: best k={k:3d} loss {e:.6f} ({e / base:.3f} of current)")

    # the norm's weight (SH_PRIOR shots of the league rate): the current blend (goal weight 0.3, k 10) by split
    def loss_sh(K, sub, k=10, w=0.3):
        tot = 0.0
        for cut, pre, gp, g, sog, (G0, S0, lgr), tg, tgp in sub:
            ssh = sog * (G0 + lgr * K) / (S0 + K)
            tot += ((k * pre + w * g + (1 - w) * ssh) / (k + gp) - tg / tgp) ** 2 * tgp
        return tot / sum(d[7] for d in sub)
    cuts = sorted({d[0] for d in raw})
    print(f"normal SH% weight (shots of the league rate), goal weight 0.3, k 10, loss vs SH_PRIOR {B.SH_PRIOR}:")
    for K in (60, 120, 200, 300, 400, 600, 800, 1000, 1500):
        print(f"  {K:4d}: all {loss_sh(K, raw) / loss_sh(B.SH_PRIOR, raw):.4f}  " + "  ".join(
            f"to {c} {loss_sh(K, [d for d in raw if d[0] == c]) / loss_sh(B.SH_PRIOR, [d for d in raw if d[0] == c]):.4f}" for c in cuts)
            + "   best k/w there: " + "{:.4f}".format(min(loss_sh(K, raw, k, w) for k in range(0, 61, 5) for w in (0.2, 0.3, 0.4, 0.5)) / loss_sh(B.SH_PRIOR, raw)))

    def loss_d(k, w):   # defensemen's points (2G+A category uses G and A; PtD = G + A for D)
        return sum(((k * pre + w * g + (1 - w) * ssh + a) / (k + gp) - tp / tgp) ** 2 * tgp
                   for pre, gp, g, ssh, a, tp, tgp in dd) / sum(d[6] for d in dd)
    based = loss_d(25, 1.0)
    print(f"D points (PtD), goals only, k=25 (current): {based:.6f}  ({len(dd)} splits)")
    for w in (1.0, 0.5, 0.3):
        k, e = min(((k, loss_d(k, w)) for k in range(0, 201, 5)), key=lambda x: x[1])
        print(f"  goal weight {w:.1f}: best k={k:3d} loss {e:.6f} ({e / based:.3f} of current)")


if __name__ == "__main__":
    main()
