/* Dynasty Puck HQ - "Potential fantasy app replacement": the rules lab. This season's real weekly team totals
   (E.history: the same numbers as the scoreboard) scored under other formats, category sets and playoff sizes, so the
   commissioner and the owners can see what a rule idea would have done before anyone votes on it. Nothing here changes
   the league or the sandbox. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var FX = DP.FX;

  var FORMATS = [
    ['cat', 'Category W-L-T', 'ours: every category of every matchup is a win, loss or tie; standings by category win %'],
    ['match', 'One win per matchup', 'whoever takes more categories wins the week (equal = a tie); standings by matchup win %'],
    ['ap', 'All-play', 'every week each team plays all 13 others, category by category: the same stats with no schedule luck'],
    ['roto', 'Rotisserie', 'no matchups: season totals ranked in each category, 14 points for first down to 1 (ratios from the summed goalie totals)']
  ];
  var FMT = {}; FORMATS.forEach(function (f) { FMT[f[0]] = f; });

  // one category result from a's side (E.catResults): 1 win, -1 loss, 0 tie, -2 both lose (goalie minimum)
  function tally(rec, x) {
    if (x === 1) rec.W++; else if (x === 0) rec.T++; else rec.L++;
  }

  // standings under a format with categories `on` (array of booleans): [{t, W, L, T, pct, pts}] best first
  function score(fmt, on) {
    var E = DP.E, H = E.history(), teams = E.teams, NC = E.NC, res = {};
    teams.forEach(function (t) { res[t] = { t: t, W: 0, L: 0, T: 0, pts: 0 }; });
    var weeks = H.weeks.filter(function (w) { return w.games && w.games.length; });
    if (fmt === 'cat' || fmt === 'match') {
      weeks.forEach(function (w) {
        w.games.forEach(function (g) {
          var a = { W: 0, L: 0, T: 0 }, b = { W: 0, L: 0, T: 0 };
          g.r.forEach(function (x, c) {
            if (!on[c]) return;
            tally(a, x);
            tally(b, x === 1 ? -1 : x === -1 ? 1 : x);
          });
          if (fmt === 'cat') { ['W', 'L', 'T'].forEach(function (k) { res[g.a][k] += a[k]; res[g.b][k] += b[k]; }); }
          else if (a.W > b.W) { res[g.a].W++; res[g.b].L++; }
          else if (b.W > a.W) { res[g.b].W++; res[g.a].L++; }
          else { res[g.a].T++; res[g.b].T++; }
        });
      });
    } else if (fmt === 'ap') {
      weeks.forEach(function (w) {
        teams.forEach(function (t) {
          teams.forEach(function (u) {
            if (u === t) return;
            E.catResults(w.vec[t], w.vec[u]).forEach(function (x, c) { if (on[c]) tally(res[t], x); });
          });
        });
      });
    } else {   // rotisserie: season totals, ranked per category
      var sum = {};
      teams.forEach(function (t) {
        var s = {};
        weeks.forEach(function (w) { var tt = w.tot[t] || {}; Object.keys(tt).forEach(function (k) { s[k] = (s[k] || 0) + (tt[k] || 0); }); });
        sum[t] = E.weekVec(s);
      });
      E.CATS.forEach(function (cat, c) {
        if (!on[c]) return;
        var vals = teams.map(function (t) { return { t: t, v: sum[t][c] }; }).filter(function (x) { return x.v !== null && isFinite(x.v); });
        vals.forEach(function (x) {
          var better = vals.filter(function (y) { return cat.low ? y.v < x.v - 1e-9 : y.v > x.v + 1e-9; }).length;
          var same = vals.filter(function (y) { return Math.abs(y.v - x.v) <= 1e-9; }).length;
          res[x.t].pts += teams.length - better - (same - 1) / 2;   // ties share the points
        });
      });
    }
    var out = teams.map(function (t) {
      var r = res[t], n = r.W + r.L + r.T;
      r.pct = fmt === 'roto' ? r.pts : n ? (r.W + 0.5 * r.T) / n : 0;
      return r;
    });
    out.sort(function (a, b) { return b.pct - a.pct || b.W - a.W || (a.t < b.t ? -1 : 1); });
    out.forEach(function (r, i) { r.rank = i + 1; });
    return out;
  }
  FX.labScore = score;
  // playoff seeds: division winners first when the league says so (config playoffs.divisionWinnersTopSeeds), then the rest
  function seeds(st) {
    var div = ((DP.league.fantrax || {}).divisions) || {}, P = DP.meta.playoffs || {}, order = st.map(function (r) { return r.t; });
    if (!P.divisionWinnersTopSeeds) return order;
    var won = {}, top = [];
    order.forEach(function (t) { var d = div[t]; if (d && !won[d]) { won[d] = 1; top.push(t); } });
    return top.concat(order.filter(function (t) { return top.indexOf(t) < 0; }));
  }
  function recText(fmt, r) {
    if (fmt === 'roto') return U.fmt(r.pts, 1) + ' pts';
    return r.W + '-' + r.L + '-' + r.T + ' <span class="faint">(' + (r.pct * 100).toFixed(1) + '%)</span>';
  }

  DP.pages['app-lab'] = {
    title: 'Rules lab · app prototype',
    render: function (el, hsh) {
      var E = DP.E, H = E.history(), NC = E.NC, P = DP.meta.playoffs || {}, q = hsh.q || {};
      var fmt = FMT[q.f] ? q.f : 'cat';
      var off = (q.off || '').split(',').filter(function (k) { return E.CATS.some(function (c) { return c.k === k; }); });
      var on = E.CATS.map(function (c) { return off.indexOf(c.k) < 0; });
      var nOn = on.filter(Boolean).length;
      var poReal = P.teams || 8, po = [4, 6, 8, 10].indexOf(+q.po) >= 0 ? +q.po : poReal;
      var weeks = H.weeks.filter(function (w) { return w.games && w.games.length; });
      var go = function (ch) {
        var nq = { f: fmt === 'cat' ? null : fmt, off: off.join(','), po: po === poReal ? null : po };
        Object.keys(ch).forEach(function (k) { nq[k] = ch[k]; });
        return U.hash('app-lab', null, nq);
      };
      var h = FX.head('🧪 Rules lab', 'This season\'s real weekly stats, scored under other rules: drop or add back categories, change the format or the playoff field, and see who would be where. For the commissioner and the owners to look at a rule idea before anyone votes on it. Nothing here changes the league.');
      if (!weeks.length) { el.innerHTML = h + '<div class="card"><p class="muted">No finished weeks yet.</p></div>'; FX.wire(el); return; }
      if (!nOn) { on = E.CATS.map(function () { return true; }); off = []; nOn = NC; }

      // controls
      h += '<div class="card"><h2>Rules to try</h2><div class="fxlab-row"><span class="small muted">Format</span><div class="seg" role="group" aria-label="Scoring format">' + FORMATS.map(function (f) {
        return '<a class="' + (f[0] === fmt ? 'on' : '') + '" href="' + go({ f: f[0] === 'cat' ? null : f[0] }) + '"' + (f[0] === fmt ? ' aria-current="true"' : '') + '>' + esc(f[1]) + (f[0] === 'cat' ? ' <span class="faint">(ours)</span>' : '') + '</a>';
      }).join('') + '</div></div><p class="small muted" style="margin:4px 0 10px">' + esc(FMT[fmt][1]) + ': ' + esc(FMT[fmt][2]) + '.</p>';
      h += '<div class="fxlab-row"><span class="small muted">Categories (' + nOn + ' of ' + NC + ')</span><div class="fxlab-cats">' + E.CATS.map(function (c, i) {
        var nx = on[i] ? off.concat([c.k]) : off.filter(function (k) { return k !== c.k; });
        if (on[i] && nOn === 1) return '<span class="fxlab-cat on" title="At least one category stays on">' + esc(c.l) + '</span>';
        return '<a class="fxlab-cat' + (on[i] ? ' on' : '') + '" href="' + go({ off: nx.join(',') }) + '" title="' + esc(c.name || c.l) + (on[i] ? ': click to leave it out' : ': click to put it back') + '">' + esc(c.l) + '<span class="sr-only">' + (on[i] ? ' (counted)' : ' (left out)') + '</span></a>';
      }).join('') + '</div></div>';
      h += '<div class="fxlab-row"><span class="small muted">Playoff teams</span><div class="seg" role="group" aria-label="Playoff teams">' + [4, 6, 8, 10].map(function (n) {
        return '<a class="' + (n === po ? 'on' : '') + '" href="' + go({ po: n === poReal ? null : n }) + '">' + n + (n === poReal ? ' <span class="faint">(ours)</span>' : '') + '</a>';
      }).join('') + '</div>' + (fmt !== 'cat' || off.length || po !== poReal ? '<a class="small" href="#/app-lab" style="margin-left:auto">Back to our rules</a>' : '') + '</div></div>';

      // standings: ours (all categories, category W-L-T) vs the rules picked
      var allOn = E.CATS.map(function () { return true; });
      var base = score('cat', allOn), alt = score(fmt, on);
      var baseRank = {}, baseSeed = {}, altSeed = {};
      base.forEach(function (r) { baseRank[r.t] = r.rank; });
      seeds(base).forEach(function (t, i) { baseSeed[t] = i + 1; });
      seeds(alt).forEach(function (t, i) { altSeed[t] = i + 1; });
      var same = fmt === 'cat' && !off.length;
      var inNow = function (t) { return baseSeed[t] <= poReal; }, inAlt = function (t) { return altSeed[t] <= po; };
      var gain = E.teams.filter(function (t) { return inAlt(t) && !inNow(t); }), lose = E.teams.filter(function (t) { return !inAlt(t) && inNow(t); });
      var lead = alt[0].t, lead0 = base[0].t;
      var movers = alt.map(function (r) { return { t: r.t, d: baseRank[r.t] - r.rank }; }).sort(function (a, b) { return Math.abs(b.d) - Math.abs(a.d); });
      var tn = function (t) { return U.teamBadge(t, 'sm') + ' <b>' + esc(U.teamName(t)) + '</b>'; };
      h += '<div class="card" style="margin-top:14px"><h2>' + (same && po === poReal ? 'Standings under our rules' : 'What changes') + '</h2>';
      if (!same || po !== poReal) {
        var bits = [];
        bits.push(lead === lead0 ? tn(lead) + ' still leads.' : tn(lead) + ' would lead instead of ' + tn(lead0) + '.');
        if (gain.length || lose.length) bits.push('Playoff field (' + po + ' teams vs our ' + poReal + '): ' + (gain.length ? 'in: ' + gain.map(tn).join(', ') : '') + (gain.length && lose.length ? '; ' : '') + (lose.length ? 'out: ' + lose.map(tn).join(', ') : '') + '.');
        else bits.push('Same ' + Math.min(po, poReal) + ' teams in the playoffs' + (po !== poReal ? ' (plus or minus the extra spots)' : '') + '.');
        if (movers[0] && movers[0].d) bits.push('Biggest move: ' + tn(movers[0].t) + ' ' + (movers[0].d > 0 ? 'up ' : 'down ') + Math.abs(movers[0].d) + (Math.abs(movers[0].d) === 1 ? ' place' : ' places') + '.');
        h += '<div class="callout info small">' + bits.join(' ') + '</div>';
      }
      h += '<div class="tbl-wrap"><table class="t stackm fxlab-t"><thead><tr><th class="num">#</th><th>Team</th><th class="num">' + (fmt === 'roto' ? 'Points' : 'Record') + '</th><th class="num" title="Place under our rules: category W-L-T, all 15 categories">Our rules #</th><th class="num">Change</th><th>Playoffs (' + po + ')</th></tr></thead><tbody>' +
        alt.map(function (r) {
          var d = baseRank[r.t] - r.rank, sd = altSeed[r.t];
          var poTxt = inAlt(r.t) ? '<span class="good">Seed ' + sd + '</span>' + (inNow(r.t) ? '' : ' <span class="fxlab-new">new</span>') : '<span class="faint">out</span>' + (inNow(r.t) ? ' <span class="fxlab-gone">was in</span>' : '');
          return '<tr' + (r.t === FX.me() ? ' class="me"' : '') + '><td class="num" data-l="#">' + r.rank + '</td><td data-l="Team">' + U.teamBadge(r.t, 'sm') + ' ' + esc(U.teamName(r.t)) + '</td><td class="num" data-l="' + (fmt === 'roto' ? 'Points' : 'Record') + '">' + recText(fmt, r) + '</td><td class="num" data-l="Ours">' + baseRank[r.t] + '</td><td class="num" data-l="Change">' + (d > 0 ? '<span class="good">▲ ' + d + '</span>' : d < 0 ? '<span class="bad">▼ ' + (-d) + '</span>' : '<span class="faint">–</span>') + '</td><td data-l="Playoffs">' + poTxt + '</td></tr>';
        }).join('') + '</tbody></table></div>';
      // how far the rebuilt records are from the official standings: diff counts |dW|+|dL|+|dT| over teams, so one team's
      // changed category result counts 2; the biggest gap in wins comes from the same comparison
      var offW = 0; (DP.league.standings || []).forEach(function (r) { var x = (H.wlRb || H.wl || {})[r.t]; if (x) offW = Math.max(offW, Math.abs(x.W - r.W)); });
      var chkTxt = !H.check ? 'not compared with the standings right now: they and the weekly totals cover different weeks (the standings update after a week\'s games are final)' :
        !H.check.diff ? 'matching Fantrax\'s category results' :
        'about ' + Math.round(H.check.diff / 2) + ' of ' + H.check.of + ' team category results differ from Fantrax\'s official ones, mostly late stat corrections and near-ties in Corsi, so a record here can be off by up to ' + offW + ' win' + (offW === 1 ? '' : 's') + ' from the standings page and close teams can swap places';
      h += '<p class="small faint">Weeks 1-' + weeks[weeks.length - 1].n + ', from the weekly team totals (' + chkTxt + '). Seeds: ' + (P.divisionWinnersTopSeeds ? 'division winners first, as in our rules, then the rest in order' : 'in order') + '.</p></div>';

      // which categories decide the standings: drop each one alone (our format) and see who moves
      var rows = E.CATS.map(function (c, i) {
        var m = allOn.slice(); m[i] = false;
        var st = score('cat', m), sd = {}, rk = {};
        st.forEach(function (r) { rk[r.t] = r.rank; });
        seeds(st).forEach(function (t, j) { sd[t] = j + 1; });
        var mv = E.teams.map(function (t) { return { t: t, d: baseRank[t] - rk[t] }; });
        var up = mv.slice().sort(function (a, b) { return b.d - a.d; })[0], dn = mv.slice().sort(function (a, b) { return a.d - b.d; })[0];
        var moved = mv.reduce(function (s, x) { return s + Math.abs(x.d); }, 0);
        var flips = E.teams.filter(function (t) { return (sd[t] <= poReal) !== inNow(t); }).length / 2;
        return { c: c, k: c.k, up: up, dn: dn, moved: moved, flips: flips, lead: st[0].t };
      }).sort(function (a, b) { return b.moved - a.moved; });
      h += '<div class="card" style="margin-top:14px"><h2>Which categories decide the standings?</h2><p class="hint">Our format with one category left out at a time. "Places moved" adds up every team\'s change in rank; a big number means that category is doing a lot of the sorting.</p>' +
        '<div class="tbl-wrap"><table class="t stackm fxlab-t"><thead><tr><th>Without</th><th class="num">Places moved</th><th>Gains most</th><th>Loses most</th><th class="num" title="Teams that would swap in or out of our ' + poReal + '-team playoff field">Playoff swaps</th></tr></thead><tbody>' +
        rows.map(function (x) {
          return '<tr><td data-l="Without"><a href="' + U.hash('app-lab', null, { off: x.k, f: fmt === 'cat' ? null : fmt, po: po === poReal ? null : po }) + '">' + esc(x.c.l) + '</a></td><td class="num" data-l="Places moved">' + x.moved + '</td>' +
            '<td data-l="Gains most">' + (x.up.d > 0 ? U.teamBadge(x.up.t, 'sm') + ' ' + esc(U.teamAbbr(x.up.t)) + ' <span class="good">▲ ' + x.up.d + '</span>' : '<span class="faint">–</span>') + '</td>' +
            '<td data-l="Loses most">' + (x.dn.d < 0 ? U.teamBadge(x.dn.t, 'sm') + ' ' + esc(U.teamAbbr(x.dn.t)) + ' <span class="bad">▼ ' + (-x.dn.d) + '</span>' : '<span class="faint">–</span>') + '</td>' +
            '<td class="num" data-l="Playoff swaps">' + (x.flips ? x.flips : '<span class="faint">0</span>') + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';

      // how lucky each format is: our standings vs all-play (schedule luck) in one line
      var ap = score('ap', on), apRank = {};
      ap.forEach(function (r) { apRank[r.t] = r.rank; });
      if (fmt !== 'ap') {
        var luck = alt.map(function (r) { return { t: r.t, d: apRank[r.t] - r.rank }; }).sort(function (a, b) { return b.d - a.d; });
        var lucky = luck[0], unlucky = luck[luck.length - 1];
        if (lucky.d > 0 || unlucky.d < 0) h += '<div class="callout small">🍀 Schedule luck under these rules: ' + (lucky.d > 0 ? tn(lucky.t) + ' sits ' + lucky.d + ' place' + (lucky.d > 1 ? 's' : '') + ' higher than its all-play rank' : '') + (lucky.d > 0 && unlucky.d < 0 ? '; ' : '') + (unlucky.d < 0 ? tn(unlucky.t) + ' ' + (-unlucky.d) + ' lower' : '') + '. All-play takes the schedule out.</div>';
      }
      el.innerHTML = h + '<p class="small faint fxnote">🧪 Prototype: a what-if on real results. Changing the real rules is the commissioner\'s call (config/league.json); this page only shows what a change would have done to this season.</p>';
      FX.wire(el);
    }
  };
})();
