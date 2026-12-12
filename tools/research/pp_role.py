"""Does a skater's power-play unit tonight say more about his scoring than his rest-of-season rates already do?

Research tool (not part of the nightly). For weekly cutoffs this season, every skater with 8+ games before the cutoff:
  - his Daily Faceoff power-play unit that night (tools/research/depth.json as committed that night: PP1, PP2 or none),
  - his power-play minutes per game so far (NHL game logs, raw/<season>/gamelog/),
  - the model's rest-of-season rates at the cutoff, rebuilt with today's rule from the game logs (build_data.py
    season_to_date: ROS_K prior games on the preseason rate, ROS_G_MIX goals from shots, ROS_SHRINK toward the average),
and what he did after it (points, special-teams points and PP minutes per game, to the latest game log; 6+ games).
Then: do the PP unit and PP minutes explain what the rates miss? Weighted least squares on the residual (actual - model)
per game, with cross-validation by player (a player's cutoffs stay together), against the model alone.

    python tools/research/pp_role.py            (needs the git history of tools/research/depth.json: a full clone)
"""
import json, os, re, subprocess, sys, unicodedata, datetime as dt
from collections import defaultdict

import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
CFG = json.load(open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8"))
RAW = os.path.join(ROOT, *CFG.get("rawFolder", "raw/2026-27").split("/"))
COLS = ["team", "opp", "home", "g", "a", "pim", "sog", "stp", "hit", "blk", "tk", "sat", "pp", "shtoi", "toi"]
IX = {c: i for i, c in enumerate(COLS)}
sys.path.insert(0, os.path.join(ROOT, "tools"))
import build_data as B  # noqa: E402  (ROS_K, ROS_G_MIX, SH_PRIOR, ROS_SHRINK: the rule the site uses today)

MIN_BEFORE, MIN_AFTER = 8, 6


def norm(n):
    n = unicodedata.normalize("NFKD", n).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z]", "", n)


def players():
    src = open(os.path.join(ROOT, "data", "league.js"), encoding="utf-8").read()
    line = next(l for l in src.splitlines() if l.startswith("DP.players="))
    out = {}
    for p in json.loads(line[len("DP.players="):].rstrip(";")):
        if p.get("nhl") and p.get("pos") != "G":
            out[str(p["nhl"])] = p
    return out


def game_logs():
    days = {}
    d = os.path.join(RAW, "gamelog")
    for f in sorted(os.listdir(d)):
        if f.endswith(".json"):
            days[f[:-5]] = json.load(open(os.path.join(d, f), encoding="utf-8")).get("s", {})
    return days


def depth_nights():
    """{date: depth.json teams} for the last commit of each day (git history)."""
    log = subprocess.run(["git", "log", "--format=%H %cI", "--", "tools/research/depth.json"], cwd=ROOT,
                         capture_output=True, text=True, check=True).stdout.split("\n")
    last = {}
    for row in log:
        if not row.strip():
            continue
        h, when = row.split()
        day = when[:10]
        last.setdefault(day, h)  # newest first: the first seen is the day's last commit
    return last


def depth_at(commit):
    txt = subprocess.run(["git", "show", f"{commit}:tools/research/depth.json"], cwd=ROOT, capture_output=True,
                         text=True, check=True).stdout
    return json.loads(txt).get("teams", {})


def main():
    P = players()
    logs = game_logs()
    days = sorted(logs)
    nights = depth_nights()
    cutoffs = []
    d0 = dt.date(2026, 10, 20)
    while d0 <= dt.date.fromisoformat(days[-1]) - dt.timedelta(days=14):
        cutoffs.append(d0.isoformat())
        d0 += dt.timedelta(days=7)
    cats = ["G", "A", "STP"]
    rows = []
    for c in cutoffs:
        nd = max((d for d in nights if d <= c), default=None)
        if not nd:
            continue
        dep = depth_at(nights[nd])
        unit = {}
        for t, tm in dep.items():
            for u in (1, 2):
                for n in tm.get(f"pp{u}", []) or []:
                    unit.setdefault((t, norm(n)), u)
        before, after = defaultdict(lambda: defaultdict(float)), defaultdict(lambda: defaultdict(float))
        team_at = {}
        for d in days:
            tgt = before if d < c else after
            for nid, r in logs[d].items():
                if r[IX["toi"]] is None:
                    continue
                s = tgt[nid]
                s["gp"] += 1
                for k in ("g", "a", "stp", "sog", "pp", "toi"):
                    s[k] += r[IX[k]] or 0
                if d < c:
                    team_at[nid] = r[IX["team"]]
        cand = []
        for nid, b in before.items():
            p = P.get(nid)
            a = after.get(nid)
            if not p or b["gp"] < MIN_BEFORE or not a or a["gp"] < MIN_AFTER:
                continue
            pre = p.get("pre") or p["p26"]
            if not pre or not pre[0]:
                continue
            t = team_at.get(nid)
            u = unit.get((t, norm(p["n"])), 0)
            # the model's rest-of-season rates at the cutoff, today's rule (season_to_date, without the level terms)
            base = {"G": pre[2] / pre[0], "A": pre[3] / pre[0], "STP": pre[6] / pre[0], "SOG": pre[5] / pre[0]}
            sh = (pre[2] + 0.1 * B.SH_PRIOR) / (pre[5] + B.SH_PRIOR) if pre[5] else 0.1   # his normal shooting %, roughly
            ev = {"G": B.ROS_G_MIX * b["g"] + (1 - B.ROS_G_MIX) * b["sog"] * sh, "A": b["a"], "STP": b["stp"]}
            rr = {k: (B.ROS_K[k] * base[k] + ev[k]) / (B.ROS_K[k] + b["gp"]) for k in cats}
            ice = p.get("ice") or []
            ppl = ice[3] if len(ice) >= 5 and ice[4] >= 20 else None   # last season's PP minutes per game (20+ GP)
            cand.append({"c": c, "nid": nid, "n": p["n"], "pos": p["pos"], "unit": u, "ppb": b["pp"] / b["gp"], "ppl": ppl,
                         "toib": b["toi"] / b["gp"], "gpb": b["gp"], "gpa": a["gp"], "rr": rr,
                         "y": {"G": a["g"] / a["gp"], "A": a["a"] / a["gp"], "STP": a["stp"] / a["gp"]},
                         "ppa": a["pp"] / a["gp"]})
        # ROS_SHRINK toward this cutoff's average rate (by position for the D-only PtD; here all skaters)
        for k in cats:
            w = sum(x["gpb"] for x in cand)
            mu = sum(x["rr"][k] * x["gpb"] for x in cand) / w if w else 0
            for x in cand:
                x["rr"][k] = mu + B.ROS_SHRINK[k] * (x["rr"][k] - mu)
        rows += cand
        print(f"{c}: depth from {nd}, {len(cand)} skaters, PP1 {sum(1 for x in cand if x['unit'] == 1)}, "
              f"PP2 {sum(1 for x in cand if x['unit'] == 2)}")
    print(f"{len(rows)} player-cutoffs, {len(set(x['nid'] for x in rows))} players")

    # first stage: does tonight's unit say where his PP minutes go, beyond his PP minutes so far?
    X = np.array([[1, x["ppb"], x["unit"] == 1, x["unit"] == 2] for x in rows], float)
    yv = np.array([x["ppa"] for x in rows]); w = np.array([x["gpa"] for x in rows], float)
    beta = np.linalg.lstsq(X * np.sqrt(w)[:, None], yv * np.sqrt(w), rcond=None)[0]
    print("PP min/game after = %.2f + %.2f x PP min so far + %.2f PP1 + %.2f PP2" % tuple(beta))

    players_ = sorted(set(x["nid"] for x in rows))
    rng = np.random.default_rng(7)
    fold = {nid: i % 5 for i, nid in enumerate(rng.permutation(players_))}

    def feats(x, kind):
        u1, u2 = float(x["unit"] == 1), float(x["unit"] == 2)
        if kind == "unit":
            return [u1, u2]
        if kind == "unit+pp":
            return [u1, u2, x["ppb"]]
        if kind == "pp":
            return [x["ppb"]]
        if kind == "dpp":     # PP minutes now vs last season's (a new role the preseason projection may not know)
            return [x["ppb"] - (x["ppl"] if x["ppl"] is not None else x["ppb"])]
        if kind == "pp+dpp":
            return [x["ppb"], x["ppb"] - (x["ppl"] if x["ppl"] is not None else x["ppb"])]
        if kind == "shift":   # unit now vs his PP minutes so far: PP1 ~ 2.8 min, PP2 ~ 1.2 (first stage)
            return [u1 * 1.0 + u2 * 0.4 - x["ppb"] / 3.0]
        return []

    for k in cats:
        base_r = np.array([x["y"][k] - x["rr"][k] for x in rows])
        wts = np.array([x["gpa"] for x in rows], float)
        mse0 = float(np.sum(wts * base_r ** 2) / wts.sum())
        bias = float(np.sum(wts * base_r) / wts.sum())
        print(f"\n{k}: model alone, weighted MSE per game {mse0:.5f} (bias {bias:+.4f}/game)")
        for kind in ("unit", "pp", "unit+pp", "shift", "dpp", "pp+dpp"):
            pred = np.zeros(len(rows))
            for f in range(5):
                tr = [i for i, x in enumerate(rows) if fold[x["nid"]] != f]
                te = [i for i, x in enumerate(rows) if fold[x["nid"]] == f]
                Xt = np.array([[1] + feats(rows[i], kind) for i in tr], float)
                bt = np.linalg.lstsq(Xt * np.sqrt(wts[tr])[:, None], base_r[tr] * np.sqrt(wts[tr]), rcond=None)[0]
                pred[te] = np.array([[1] + feats(rows[i], kind) for i in te], float) @ bt
            mse = float(np.sum(wts * (base_r - pred) ** 2) / wts.sum())
            Xa = np.array([[1] + feats(x, kind) for x in rows], float)
            ba = np.linalg.lstsq(Xa * np.sqrt(wts)[:, None], base_r * np.sqrt(wts), rcond=None)[0]
            # intercept-only CV for a fair comparison (the bias alone)
            pred0 = np.zeros(len(rows))
            for f in range(5):
                tr = [i for i, x in enumerate(rows) if fold[x["nid"]] != f]
                te = [i for i, x in enumerate(rows) if fold[x["nid"]] == f]
                pred0[te] = np.sum(wts[tr] * base_r[tr]) / wts[tr].sum()
            mse_b = float(np.sum(wts * (base_r - pred0) ** 2) / wts.sum())
            early = [i for i, x in enumerate(rows) if x["c"] <= "2026-11-03"]
            late = [i for i, x in enumerate(rows) if x["c"] >= "2026-11-10"]
            Xe = np.array([[1] + feats(rows[i], kind) for i in early], float)
            be = np.linalg.lstsq(Xe * np.sqrt(wts[early])[:, None], base_r[early] * np.sqrt(wts[early]), rcond=None)[0]
            pl = np.array([[1] + feats(rows[i], kind) for i in late], float) @ be
            b0 = np.sum(wts[early] * base_r[early]) / wts[early].sum()
            ml = float(np.sum(wts[late] * (base_r[late] - pl) ** 2) / wts[late].sum())
            m0 = float(np.sum(wts[late] * (base_r[late] - b0) ** 2) / wts[late].sum())
            print(f"  + {kind:8s} time split (fit to Nov 3, test from Nov 10): {(ml / m0 - 1) * 100:+.2f}% vs bias-only")
            print(f"  + {kind:8s} CV MSE {mse:.5f} ({(mse / mse_b - 1) * 100:+.2f}% vs bias-only {mse_b:.5f}); "
                  f"coefs {np.round(ba, 4).tolist()}")


if __name__ == "__main__":
    main()
