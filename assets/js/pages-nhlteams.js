/* Dynasty Puck HQ - NHL Standings: the 32 NHL clubs' standings (record, points, last 10, streak, home / road) and
   team stats that feed our categories (power-play and penalty-kill %, shots, hits, blocks, takeaways), next to each
   club's fantasy schedule (games this week, next week and in our playoff weeks) and how many of its players our
   league owns. Data: data/nhlteams.js from tools/research/nhl_teams.py (NHL standings + stats API, nightly), loaded
   when the page opens; schedule from DP.nhl.sched. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};

  var wait = null;
  DP.loadNhlTeams = function (done) {
    if (DP.nhlteams) return done(DP.nhlteams);
    if (wait) { wait.push(done); return; }
    wait = [done];
    var end = function () { var w = wait || []; wait = null; w.forEach(function (f) { f(DP.nhlteams || null); }); };
    var s = document.createElement('script');
    s.src = 'data/nhlteams.js?v=' + encodeURIComponent((DP.meta && DP.meta.built) || '');
    s.onload = end; s.onerror = end;
    document.head.appendChild(s);
  };

  var rec = function (a) { return a && a[0] !== null && a[0] !== undefined ? a[0] + '-' + a[1] + '-' + a[2] : '–'; };
  var pct = function (x) { return (100 * x).toFixed(1); };

  DP.pages.nhlteams = {
    title: 'NHL Standings',
    render: function (el, hsh) {
      var E = DP.E, me = DP.state.team, q = hsh.q, view = ['div', 'wc', 'league', 'stats'].indexOf(q.v) >= 0 ? q.v : 'div';
      var head = '<div class="page-head"><h1>🏒 NHL Standings</h1><p class="sub">The 32 NHL clubs: standings, the team stats behind our categories, and each club\'s fantasy schedule. Updated nightly from the NHL.</p></div>';
      el.innerHTML = head + '<p class="small muted">Loading the standings…</p>';
      DP.loadNhlTeams(function (N) {
        if (!document.body.contains(el)) return;
        if (!N || !N.t) { el.innerHTML = head + '<div class="callout">The NHL standings file isn\'t published yet. It fills in with the nightly build.</div>'; return; }
        var T = N.t, ab = Object.keys(T), wi = Math.max(0, E.nowWeek()), wn = E.lockWeek();
        var po = ((DP.meta.playoffs || {}).weeks || []).map(function (n) { return n - 1; });
        var owned = {}, mine = {}, pros = {};   // league rosters: players off the minors slot, and prospects in it
        E.P.forEach(function (p) { var c = p.nt; if (!c || !p.gm) return; if (p.fs === 'M') { pros[c] = (pros[c] || 0) + 1; return; } owned[c] = (owned[c] || 0) + 1; if (p.gm === me) mine[c] = (mine[c] || 0) + 1; });
        var rows = ab.map(function (a) {
          var t = T[a], g = E.wg[a] || [], bb = E.b2b[a] || [];
          var poG = po.reduce(function (s, i) { return s + (g[i] || 0); }, 0), poB = po.reduce(function (s, i) { return s + (bb[i] || 0); }, 0);
          return { a: a, t: t, g0: g[wi] || 0, g1: wn !== null ? g[wn] || 0 : null, poG: poG, poB: poB, own: owned[a] || 0, mine: mine[a] || 0, pros: pros[a] || 0 };
        });
        var h = head + '<div class="callout small">Standings as of <b>' + esc(U.date(new Date(N.asOf + 'T12:00:00Z'))) + '</b>. Points: 2 for a win, 1 for an overtime or shootout loss (OTL). P% = points per point available. RW = regulation wins (the first tiebreaker between clubs level on points and games played). GF and GA here are the standings\' (a shootout win counts as one goal for); the Team stats tab\'s goals a game leave shootouts out. Sources: ' + N.src.map(function (s) { return esc(s.name); }).join(', ') + '.</div>';
        h += '<div class="controls"><div class="seg" role="group" aria-label="View">' + [['div', 'Divisions'], ['wc', 'Wild card'], ['league', 'League'], ['stats', 'Team stats']].map(function (x) { return '<button type="button" data-v="' + x[0] + '" aria-pressed="' + (view === x[0]) + '" class="' + (view === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div></div>';
        var cols = ['Team', 'GP', 'W', 'L', 'OTL', 'PTS', 'P%', 'RW', 'GF', 'GA', 'Diff', 'L10', 'Strk', 'Home', 'Road'];
        var tr = function (r, rank, cls) {
          var t = r.t, d = t.gf - t.ga;
          return '<tr' + (cls ? ' class="' + cls + '"' : '') + (r.mine ? ' title="' + r.mine + ' of your players"' : '') + '><td class="nowrap"><span class="faint">' + rank + '</span> <b>' + esc(r.a) + '</b> <span class="small muted nt-n">' + esc(t.n) + '</span>' + (t.clinch ? ' <span class="badge info" title="Clinch mark from the NHL">' + esc(t.clinch) + '</span>' : '') + '</td>' +
            [t.gp, t.w, t.l, t.otl, '<b>' + t.pts + '</b>', t.ppct.toFixed(3).replace(/^0/, ''), t.rw, t.gf, t.ga, '<span class="' + (d > 0 ? 'good' : d < 0 ? 'bad' : '') + '">' + U.sgn(d, 0) + '</span>', rec(t.l10), esc(t.stk), rec(t.home), rec(t.road)].map(function (c) { return '<td class="num">' + c + '</td>'; }).join('') + '</tr>';
        };
        var table = function (title, list, cut, hint) {
          return '<div class="card flush" style="margin-top:14px"><h2 style="padding:12px 12px 0">' + title + '</h2>' + (hint ? '<div class="hint" style="padding:0 12px">' + hint + '</div>' : '') + '<div class="tbl-wrap" tabindex="0" role="region" aria-label="' + esc(title) + '"><table class="t compact nhlst"><thead><tr>' + cols.map(function (c, i) { return '<th' + (i ? ' class="num"' : '') + '>' + c + '</th>'; }).join('') + '</tr></thead><tbody>' +
            list.map(function (r, i) { return tr(r, i + 1, cut && i === cut ? 'cut' : ''); }).join('') + '</tbody></table></div></div>';
        };
        var bySeq = function (k) { return function (a, b) { return (a.t[k] || 99) - (b.t[k] || 99); }; };
        if (view === 'div' || view === 'wc') {
          var divs = {};
          rows.forEach(function (r) { (divs[r.t.div] = divs[r.t.div] || []).push(r); });
          ['E', 'W'].forEach(function (cf) {
            var dn = Object.keys(divs).filter(function (d) { return divs[d][0].t.conf === cf; }).sort();
            if (view === 'div') dn.forEach(function (d) { h += table(esc(d), divs[d].sort(bySeq('divSeq')), 3, 'The top 3 make the playoffs; a line marks the cut. Two more in each conference get the wild cards.'); });
            else {
              dn.forEach(function (d) { h += table(esc(d) + ' (top 3)', divs[d].sort(bySeq('divSeq')).slice(0, 3)); });
              var wc = rows.filter(function (r) { return r.t.conf === cf && r.t.wc; }).sort(bySeq('wc'));
              h += table((cf === 'E' ? 'Eastern' : 'Western') + ' wild card', wc, 2, 'The next two in the conference take the wild cards; a line marks the cut.');
            }
          });
        } else if (view === 'league') {
          h += table('League', rows.slice().sort(bySeq('lgSeq')), 0, 'All 32 clubs in the NHL\'s league order (by points).');
        } else {
          h += '<div class="card flush" style="margin-top:14px"><h2 style="padding:12px 12px 0">Team stats and fantasy schedule</h2><div class="hint" style="padding:0 12px">Per game this season; goals a game leave out shootout goals, as the NHL\'s team stats do. PP% feeds STP (power-play points); SF and SA per game are shots for and against (a club that allows many shots means more shots and saves for both sides); hits, blocks and takeaways are the club\'s own. Wk = NHL games in that fantasy week; Playoffs = games in our playoff weeks (' + po.map(function (i) { return i + 1; }).join(', ') + '), with back-to-backs in them. Owned = this club\'s players on Dynasty Puck rosters outside the minors slot; Prospects = those in it.</div><div id="nt-t" style="padding:0 12px 12px"></div></div>';
        }
        el.innerHTML = h;
        U.qsa('[data-v]', el).forEach(function (b) { b.addEventListener('click', function () { DP.go('nhlteams', null, { v: b.dataset.v === 'div' ? undefined : b.dataset.v }); }); });
        if (view !== 'stats') return;
        // goals a game from the NHL's team summary (no shootout goals); the standings' GF/GA only for an older data file
        var per = function (r, k) { var t = r.t; if ((k === 'gf' || k === 'ga') && t[k + 's'] != null) return t.sgp ? t[k + 's'] / t.sgp : 0; var n = k === 'hit' || k === 'blk' || k === 'tk' ? t.rgp : t.gp; return n ? t[k] / n : 0; };
        ui.table(U.qs('#nt-t', el), {
          rows: rows, sort: 'ppct', csv: 'nhl-team-stats.csv', search: function (r) { return r.a + ' ' + r.t.n; },
          rowCls: function (r) { return r.mine ? 'mine' : ''; },
          cols: [
            { k: 'a', l: 'Team', v: function (r) { return r.a; }, f: function (r) { return '<b>' + esc(r.a) + '</b> <span class="small muted nt-n">' + esc(r.t.n) + '</span>'; }, asc: true },
            { k: 'ppct', l: 'P%', cls: 'num', v: function (r) { return r.t.ppct; }, f: function (r) { return r.t.ppct.toFixed(3).replace(/^0/, ''); } },
            { k: 'gf', l: 'GF/G', cls: 'num', v: function (r) { return per(r, 'gf'); }, f: function (r) { return per(r, 'gf').toFixed(2); } },
            { k: 'ga', l: 'GA/G', cls: 'num', v: function (r) { return -per(r, 'ga'); }, f: function (r) { return per(r, 'ga').toFixed(2); } },
            { k: 'sf', l: 'SF/G', cls: 'num', v: function (r) { return r.t.sfg; }, f: function (r) { return r.t.sfg.toFixed(1); } },
            { k: 'sa', l: 'SA/G', cls: 'num', v: function (r) { return r.t.sag; }, f: function (r) { return r.t.sag.toFixed(1); } },
            { k: 'pp', l: 'PP%', cls: 'num', v: function (r) { return r.t.pp; }, f: function (r) { return pct(r.t.pp); } },
            { k: 'pk', l: 'PK%', cls: 'num', v: function (r) { return r.t.pk; }, f: function (r) { return pct(r.t.pk); } },
            { k: 'sat', l: 'SAT% 5v5', cls: 'num', title: 'Shot-attempt share at 5-on-5 (SAT%): this club\'s share of the shot attempts (on goal, missed or blocked) at even strength 5-on-5 in its games, from the NHL\'s team reports', v: function (r) { return r.t.sat; }, f: function (r) { return pct(r.t.sat); } },
            { k: 'fo', l: 'FO%', cls: 'num', v: function (r) { return r.t.fo; }, f: function (r) { return pct(r.t.fo); } },
            { k: 'hit', l: 'Hit/G', cls: 'num', v: function (r) { return per(r, 'hit'); }, f: function (r) { return per(r, 'hit').toFixed(1); } },
            { k: 'blk', l: 'Blk/G', cls: 'num', v: function (r) { return per(r, 'blk'); }, f: function (r) { return per(r, 'blk').toFixed(1); } },
            { k: 'tk', l: 'Tk/G', cls: 'num', v: function (r) { return per(r, 'tk'); }, f: function (r) { return per(r, 'tk').toFixed(1); } },
            { k: 'g0', l: 'Wk ' + (wi + 1), cls: 'num', v: function (r) { return r.g0; } },
            { k: 'g1', l: wn !== null ? 'Wk ' + (wn + 1) : 'Next', cls: 'num', v: function (r) { return r.g1 === null ? -1 : r.g1; }, f: function (r) { return r.g1 === null ? '–' : r.g1; } },
            { k: 'po', l: 'Playoffs', cls: 'num', title: 'Games in our playoff weeks (back-to-backs in them)', v: function (r) { return r.poG; }, f: function (r) { return r.poG + (r.poB ? ' <span class="faint small">(' + r.poB + ' b2b)</span>' : ''); } },
            { k: 'own', l: 'Owned', cls: 'num', title: 'Players from this club on Dynasty Puck rosters (active, reserve, IR); yours in brackets', v: function (r) { return r.own; }, f: function (r) { return r.own + (r.mine ? ' <span class="faint small">(' + r.mine + ' yours)</span>' : ''); } },
            { k: 'pros', l: 'Prospects', cls: 'num', title: 'This club\'s players in Dynasty Puck minors slots', v: function (r) { return r.pros; } }
          ]
        });
      });
    }
  };
})();
