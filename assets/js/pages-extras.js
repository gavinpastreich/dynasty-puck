/* Dynasty Puck HQ - extras: Trade Value Chart, Contention Windows, Weekly Preview (+ hooks used by other pages). */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, C = DP.C;
  DP.pages = DP.pages || {};

  // ------------------------------------------------------------ Trade Value Chart
  DP.pages.values = {
    title: 'Trade Value Chart',
    render: function (el, hsh) {
      var E = DP.E, q = hsh.q, me = DP.state.team, LS = DP.lenses(q, true), lensKey = q.lens || 'league', L = LS[lensKey] || LS.league;
      var assets = E.P.filter(function (p) { return p.gm || (p.r && p.projGP >= 20); }).map(function (p) { return { kind: 'player', p: p, v: E.dvWith(p, L) }; })
        .concat((DP.league.picks || []).filter(function (pk) { return pk.year > DP.E.Y0; }).map(function (pk) { return { kind: 'pick', pk: pk, v: E.pickValue(pk, L) }; }))
        .filter(function (a) { return a.v > 0.2; }).sort(function (a, b) { return b.v - a.v; });
      var top = assets.length ? assets[0].v : 1;
      // tiers: new tier when value drops more than 12% below the tier's first asset
      var tier = 1, head = assets.length ? assets[0].v : 0;
      assets.forEach(function (a, i) { if (a.v < head * 0.88 && i > 0) { tier++; head = a.v; } a.tier = tier; a.pts = Math.round(a.v / top * 1000) / 10; a.rank = i + 1; });
      // floor and ceiling (E.dvRangeWith: the bad-case and good-case paths valued on this lens), on the 100 scale. E.dvRange
      // keeps each player's range (p._rng, until the model changes); a first visit works out ~600 of them (0.15 s on a
      // phone-speed CPU), so then they're filled in after the table is drawn, a few per turn
      var rng = function (a) { if (a.kind !== 'player' || !E.dvRange) { a.up = -1; return; } var r = E.dvRangeWith(a.p, L); a.lo = Math.max(0, r.lo / top * 100); a.hi = r.hi / top * 100; a.up = a.hi - a.pts; };
      var rngLater = !!E.dvRange && assets.some(function (a) { return a.kind === 'player' && !(a.p._rng && a.p._rng.v === E.version); });
      assets.forEach(function (a) { if (rngLater && a.kind === 'player') a.up = -1; else rng(a); });
      var h = '<div class="page-head"><h1>' + ui.icon('values') + 'Dynasty Trade Value Chart</h1><p class="sub">Every player and future pick on one scale (100 = most valuable asset). Tiers break when value falls 12% below the top of the tier. Default lens: <b>league-implied</b>, fitted to the league\'s real trades; switch to the model lens to compare.' + (LS.league && LS.league.pick > 1.5 ? ' It counts draft picks ×' + U.fmt(LS.league.pick, 1) + ' (how this league has priced them in trades), so picks rank far higher here than on the model lens the Team Hub, Trade Finder and Draft Race use.' : '') + (assets.length ? ' Points are scaled so the top asset is 100: here ' + esc(assets[0].kind === 'player' ? assets[0].p.n : E.pickLabel(assets[0].pk) + ' pick') + ', dynasty value ' + U.fmt(top, 1) + '. Player pages, the Trade Finder and the Trade Machine show dynasty value itself, on the model lens; hover a value here to see it.' : '') + (me ? ' <b>Worth to you</b> puts the same assets on the same scale for your roster and window; green = fits you better than most assets do (relative to market), red = worth more to other teams.' : '') + '</p></div>';
      h += '<div class="controls"><label>Lens <select id="v-lens">' + ['league', 'model'].map(function (k) { return '<option value="' + k + '"' + (k === lensKey ? ' selected' : '') + '>' + esc(LS[k].name) + '</option>'; }).join('') + '</select></label><span class="small muted">' + esc(DP.lensText(L)) + '</span></div><div id="v-t"></div>';
      el.innerHTML = h;
      // a new lens redraws the page; the table keeps its filters, search and sort (sixth HQ usability test: comparing your
      // players across lenses meant setting Owner again every time)
      var keep = DP._valuesKeep; DP._valuesKeep = null;
      U.qs('#v-lens', el).addEventListener('change', function (e) { DP._valuesKeep = tbl.state(); DP.go('values', null, { lens: e.target.value }); });
      var tbl = ui.table(U.qs('#v-t', el), {
        rows: assets, sort: 'rank', desc: false, page: 100, csv: 'trade-value-chart.csv', state: keep,
        search: function (a) { return a.kind === 'player' ? a.p.n + ' ' + (a.p.gm || 'FA') : E.pickLabel(a.pk) + ' pick ' + a.pk.owner; },
        filters: [{ l: 'Type', opts: [['', 'All'], ['F', 'Forwards'], ['D', 'Defense'], ['G', 'Goalies'], ['pick', 'Picks'], ['mnr', 'MNR prospects']], fn: function (a, v) { return v === 'pick' ? a.kind === 'pick' : a.kind === 'player' && (v === 'mnr' ? a.p.ct === 'MNR' : a.p.slot === v); } },
          { l: 'Owner', opts: [['', 'All'], ['__fa', 'Free agents']].concat(DP.meta.gms.map(function (g) { return [g.code, g.name]; })), def: '', fn: function (a, v) { var o = a.kind === 'pick' ? a.pk.owner : a.p.gm; return v === '__fa' ? !o : o === v; } }],
        rowCls: function (a) { var o = a.kind === 'pick' ? a.pk.owner : a.p.gm; return (o === me && me ? 'mine' : '') + (a.rank > 1 && assets[a.rank - 2] && assets[a.rank - 2].tier !== a.tier ? ' sep' : ''); },
        cols: [{ k: 'rank', l: '#', cls: 'num', v: function (a) { return a.rank; } },
          // Asset before Tier: on a phone the first column after # stays in view and the decision columns move up next to it,
          // so with Tier first the names were cut off (tenth HQ usability test)
          { k: 'asset', l: 'Asset', v: function (a) { return a.kind === 'player' ? a.p.n : E.pickLabel(a.pk); }, f: function (a) { return a.kind === 'player' ? ui.pcell(a.p, { pos: 1 }) : '<span class="pos">PK</span> <b>' + esc(a.pk.year + ' Round ' + a.pk.round) + '</b> <span class="small muted">' + esc(U.poss(U.teamName(a.pk.orig))) + ' · ~#' + E.pickOverall(a.pk) + '</span>'; } },
          { k: 'tier', l: 'Tier', cls: 'num', v: function (a) { return a.tier; }, f: function (a) { return '<span class="badge info">T' + a.tier + '</span>'; } },
          { k: 'owner', l: 'Owner', v: function (a) { return a.kind === 'pick' ? a.pk.owner : (a.p.gm || 'zz'); }, f: function (a) { return a.kind === 'pick' ? U.teamLabel(a.pk.owner) : ui.owner(a.p); } },
          { k: 'ct', l: 'Contract', v: function (a) { return a.kind === 'player' ? a.p.ct : 'pick'; }, f: function (a) { return a.kind === 'player' ? ui.pill(a.p.ct) + ' ' + (a.p.gm ? U.m(a.p.sal26) : '') : ''; } },
          { k: 'age', l: 'Age', cls: 'num', title: 'Age today', v: function (a) { return a.kind === 'player' && a.p.age ? U.ageNow(a.p) : null; }, f: function (a) { return a.kind === 'player' && a.p.age ? U.fmt(U.ageNow(a.p), 1) : ''; } },
          { k: 'pts', ph: 1, l: 'Value (100 = top)', cls: 'num', v: function (a) { return a.pts; }, f: function (a) { return '<div class="pbar">' + ui.meter(a.pts / 100) + '<b class="num" style="width:40px" title="Dynasty value ' + U.fmt(a.v, 1) + ' on this lens">' + U.fmt(a.pts, 1) + '</b></div>'; } },
          { k: 'rng', l: 'Floor – ceiling', cls: 'num', title: 'The value in a bad case and a good case (10th and 90th percentile of the model\'s outcomes), valued on this lens, on the same 100 scale. Sort for the biggest upside.', v: function (a) { return a.up; }, f: function (a) { return a.kind === 'player' && a.lo !== undefined ? '<span class="small nw"><span class="muted">' + U.fmt(a.lo, 0) + '</span> – <b>' + U.fmt(a.hi, 0) + '</b></span>' : '<span class="faint">' + (a.kind === 'player' && rngLater ? '…' : '–') + '</span>'; } },
          me ? { k: 'you', ph: 1, l: 'Worth to you', cls: 'num', title: 'Use value for ' + U.teamName(me) + ' on the same 100 scale: roster fit x your win-now weight (what you would lose, for your own players). Colored against how you value assets overall.', v: function (a) { return a.you === undefined ? null : a.you; }, f: function (a) {
            if (a.you === undefined) return '<span class="faint">…</span>';
            var r = rel && a.pts > 2 ? a.you / (a.pts * rel) : 1; // vs how this team values assets in general
            return '<b class="' + (r > 1.12 ? 'good' : r < 0.88 ? 'bad' : '') + '">' + U.fmt(a.you, 1) + '</b>';
          } } : null]
      });
      // work done in turns stops when the table is gone (`el` is the page's frame, which stays when another page is drawn,
      // so checking it kept the work going on the next page)
      var box = U.qs('#v-t', el), alive = function () { return document.body.contains(box); };
      if (rngLater) setTimeout(function () { U.inTurns(assets, rng, function () { rngLater = false; tbl.update(); }, alive); }, 0);
      // "worth to you": exact roster-fit use value, filled in small batches so the page stays responsive
      var rel = null; // this team's median (worth to you / market) ratio, set when every asset is priced
      if (me) {
        // a few assets per turn (U.inTurns: about 40 ms, then the page gets a turn; fixed 40-asset batches took 0.15-0.26 s
        // each on a phone-speed CPU)
        setTimeout(function () {
          U.inTurns(assets, function (a, i) {
            var u = a.kind === 'pick' ? E.pickValue(a.pk, L) : a.p.gm === me ? -E.useValue(me, [], [a.p], L).total : E.useValue(me, [a.p], [], L).total;
            a.you = Math.round(u / top * 1000) / 10;
            if ((i + 1) % 200 === 0 && i + 1 < assets.length) tbl.update();
          }, function () {
            var rs = assets.filter(function (a) { return a.pts > 2; }).map(function (a) { return a.you / a.pts; }).sort(function (x, y) { return x - y; });
            rel = rs.length ? rs[Math.floor(rs.length / 2)] : 1;
            tbl.update();
          }, alive);
        }, 30);
      }
    }
  };

  // ------------------------------------------------------------ Contention windows
  DP.pages.windows = {
    title: 'Contention Windows',
    render: function (el) {
      var E = DP.E, me = DP.state.team, CT = E.contention();
      var rows = E.teams.map(function (t) { var c = CT[t], s = c.strength; return { t: t, c: c, s: s, now: s[0], avg3: (s[0] + s[1] + s[2]) / 3 }; });
      var all = []; rows.forEach(function (r) { all = all.concat(r.s); });
      var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
      var avgY = E.YEARS.map(function (_, y) { return E.sum(rows.map(function (r) { return r.s[y]; })) / rows.length; });
      var nC = rows.filter(function (r) { return r.c.tier === 'contender'; }).length, nB = rows.filter(function (r) { return r.c.tier === 'bubble'; }).length;
      var topShare = E.sum(rows.map(function (r) { return r.c.tier === 'contender' ? r.c.odds : 0; }));
      var y0 = rows[0].c.y0;   // the season the status is about: this one, or the next once it is over
      var h = '<div class="page-head"><h1>' + ui.icon('windows') + 'Contention Windows</h1><p class="sub">Who is really playing for the ' + DP.sy(y0) + ' title, and who is built for later. Status comes from ' + (y0 ? 'each roster\'s projected strength that season, with the players already under contract for it' : 'the season sim\'s title odds') + '; the heat map is each roster\'s projected strength by season (best 12 F / 6 D / 2 G by projected WAR, counting only seasons the team still controls the player). Window = the seasons where the team\'s projected title share beats an average team\'s 1 in ' + E.teams.length + ' (' + DP.sy(0) + ' from the sim, later seasons from roster strength alone). Signings, trades and drafts will change it.</p></div>';
      h += '<div class="stats">' + DP.statTile('Contenders', String(nC), U.pct(topShare, 0) + ' of the title ' + (y0 ? 'share' : 'odds') + ' between them') + DP.statTile('On the bubble', String(nB), 'one big move from contending') + DP.statTile('Not contending', String(rows.length - nC - nB), E.nextOnly() && !y0 ? 'out of this season\'s race' : 'better off selling ' + DP.sy(y0) + ' value') + '</div>';
      // phones: the strength-by-season heat map comes right after the team, the status columns after it (they pushed the
      // heat map off a 412px screen. HQ usability test 10)
      var narrow = window.matchMedia && window.matchMedia('(max-width: 600px)').matches;
      var lead = function (a, b) { return narrow ? b + a : a + b; };
      h += '<div class="card"><div class="tbl-wrap"><table class="t heat"><thead><tr><th>Team</th>' + lead('<th>Status</th><th class="num">' + (y0 ? 'Title share ' + DP.sy(y0) : 'Title odds') + '</th><th class="num" title="What one ' + DP.sy(y0) + ' category win is worth to this team vs the league average">Win-now weight</th>', E.YEARS.map(function (y) { return '<th class="num">' + y + '</th>'; }).join('')) + '<th>Window</th><th>Strategy</th></tr></thead><tbody>';
      rows.sort(function (a, b) { return b.c.k[y0] - a.c.k[y0] || b.avg3 - a.avg3; }).forEach(function (r) {
        // window: the seasons whose projected title share beats an average team's (1 in 14), shown as ranges
        var c = r.c, label = DP.windowLabel(c.share);
        h += '<tr class="' + (r.t === me ? 'mine' : '') + '"><td>' + U.teamChip(r.t, { link: 1, b: 1 }) + '</td>' + lead('<td>' + DP.tierBadge(r.t) + '</td><td class="num">' + U.pct(c.odds, 1) + '</td><td class="num">×' + U.fmt(c.k[y0], 2) + '</td>', r.s.map(function (v, y) {
          var t = (v - lo) / (hi - lo || 1);
          return '<td class="hc" style="background:' + C.heat(t) + ';color:' + C.heatInk(t) + '" data-tip="' + esc('<div class="tv">' + U.fmt(v, 0) + ' WAR</div><div class="tl">' + U.teamName(r.t) + ' · ' + E.YEARS[y] + (y ? ' · projected title share on this roster ' + U.pct(c.share[y], 0) : '') + '</div>') + '">' + U.fmt(v, 0) + '</td>';
        }).join('')) + '<td class="small" style="min-width:150px">' + esc(label) + '</td><td class="small" style="min-width:120px"><b>' + esc(DP.strategy(r.t).short) + '</b></td></tr>';
      });
      h += '</tbody></table></div><p class="small muted">More intense shading = stronger roster that season. <b>Win-now weight</b>: title odds rise steeply with strength only near the top, so an extra ' + DP.sy(0) + ' category win is worth several times more to a contender than to the league average, and little to a team out of the race (floor ×' + E.CONTEND.floor + (E.nextOnly() ? '' : ': that production can still be flipped at the deadline') + '). Contender = weight ≥ ×' + E.CONTEND.contender + ', bubble ≥ ×' + E.CONTEND.bubble + '. Later seasons use the same curve on each roster\'s projected strength, pulled most of the way back toward average (rosters change a lot in a year). The Trade Machine and Trade Finder use these weights.</p></div>';
      if (me) {
        var mine = rows.find(function (r) { return r.t === me; }), avg = avgY;
        h += '<div class="u-mt grid g2"><div class="card"><h2>' + U.teamBadge(me) + ' ' + esc(U.teamName(me)) + ': ' + esc(DP.strategy(me).short) + '</h2><p>' + esc(DP.strategy(me).text) + '</p><p class="small"><a href="#/team/' + encodeURIComponent(me) + '">Buy and sell targets on your Team Hub →</a></p></div>' +
          '<div class="card"><h2>' + U.teamBadge(me) + ' ' + esc(U.teamName(me)) + ' vs the league</h2>' + C.lines(E.YEARS.map(function (y) { return y.slice(2); }), [{ name: U.teamName(me), values: mine.s.map(function (v) { return +v.toFixed(1); }), color: U.teamColor(me) }, { name: 'League average', values: avg.map(function (v) { return +v.toFixed(1); }), color: 'var(--s1)', dash: true }], { height: 220, width: 900, title: 'Window vs league average' }) + '</div></div>';
      }
      if (DP.teamRangeCard) h += DP.teamRangeCard(me);
      el.innerHTML = h;
    }
  };

  // ------------------------------------------------------------ Weekly preview (copy-ready for the league chat)
  // ------------------------------------------------------------ Standings (Fantrax, live) + projected finish
  DP.pages.standings = {
    title: 'Standings',
    render: function (el) {
      var E = DP.E, act = E.actual(), FX = DP.league.fantrax || {}, div = FX.divisions || {}, me = DP.state.team;
      var h = '<div class="page-head"><h1>' + ui.icon('standings') + 'Standings</h1><p class="sub">Category W-L-T straight from Fantrax (' + (DP.live.state === 'ok' ? 'live' : 'nightly sync') + '), with projected final records (the real record plus the expected categories in the weeks left) and odds from the season sim, which starts from the real standings and simulates only the weeks left.' + (DP.midWeekNote && DP.midWeekNote() ? ' ' + esc(DP.midWeekNote()) : '') + '</p></div>';
      if (!act && E.nowWeek() > 0) h += '<div class="callout">The standings aren\'t in the data right now, so this page shows projections only.</div>';
      else if (!act) h += '<div class="callout">No matchups completed yet. ' + esc(DP.lockText(0) ? 'Week 1 ' + DP.lockText(0) + '.' : '') + ' Until then this page shows projections only.</div>';
      else if (act.odd) h += '<div class="callout warn">The Fantrax standings don\'t add up to 15 categories per week, so the sim is projecting from scratch.</div>';
      else h += '<div class="callout">' + act.done + ' of ' + E.REG_WEEKS + ' regular-season weeks played.</div>';
      h += '<div class="card flush"><div id="st-table" style="padding:12px"></div></div><div class="u-mt grid g2" id="st-divs"></div>';
      if (DP.bumpChart && act && !act.odd && act.done >= 2) h += '<div class="u-mt card"><h2>The race so far <a class="u-right btn sm" href="#/rivals">Rivalries →</a></h2><div class="hint">Every team\'s place after each week (from the weekly results: Fantrax\'s official scores). Dashed line = the playoff cut.</div>' + DP.bumpChart(me) + '</div>';
      el.innerHTML = h;
      // projected final record: the expected one the dashboard and Team Hub show (E.expStandings), not the sim's average, which
      // differed by a category from Monte Carlo noise (174-153-33 here, 175-153-32 there: fourth HQ usability test)
      var expBy = {}; (E.expStandings || []).forEach(function (r) { expBy[r.t] = r; });
      var rows = E.teams.map(function (t) { var a = act && !act.odd ? act.rec[t] : null; return { t: t, a: a, x: expBy[t], div: div[t] || '', pct: a ? (a.W + a.T / 2) / Math.max(1, a.W + a.L + a.T) : null }; });
      var recA = function (r) { return r.a ? r.a.W + '-' + r.a.L + '-' + r.a.T : E.nowWeek() > 0 ? '–' : '0-0-0'; };   // nothing on file mid-season isn't a record
      var recX = function (r) { return r.x ? U.wlt(r.x) : '–'; };
      var tbl = ui.table(U.qs('#st-table', el), {
        rows: rows, sort: act && !act.odd ? 'pct' : 'proj', csv: 'dynasty-puck-standings.csv', rowCls: function (r) { return r.t === me ? 'mine' : ''; },
        cols: [
          { k: 't', l: 'Team', v: function (r) { return U.teamName(r.t); }, f: function (r) { return U.teamChip(r.t, { link: 1, b: 1 }); } },
          { k: 'div', l: 'Div', v: function (r) { return r.div; } },
          { k: 'rec', ph: 1, l: 'W-L-T', cls: 'num', v: function (r) { return r.pct; }, f: recA },
          { k: 'pct', l: 'Win%', cls: 'num', v: function (r) { return r.pct; }, f: function (r) { return r.a ? U.rate(r.pct) : '–'; } },
          { k: 'gb', l: 'GB', cls: 'num', v: function (r) { return r.a ? r.a.gb : null; }, f: function (r) { return r.a && r.a.gb ? U.fmt(r.a.gb, 1) : '–'; }, title: 'Games back (Fantrax)' },
          { k: 'proj', l: 'Proj final', cls: 'num', v: function (r) { return r.x ? r.x.pct : null; }, f: recX, title: 'Projected final category record: the real record so far plus the expected categories in the weeks left' },
          { k: 'seed', l: 'Avg seed', cls: 'num', v: function (r) { return r.sim ? -r.sim.avgSeed : null; }, f: function (r) { return r.sim ? U.fmt(r.sim.avgSeed, 1) : '…'; } },
          { k: 'po', ph: 1, l: 'Playoffs', cls: 'num', title: 'Chance of a top-8 finish (season sim). ' + (DP.midWeekNote ? DP.midWeekNote() : ''), v: function (r) { return r.sim ? r.sim.po : null; }, f: function (r) { return r.sim ? U.pct(r.sim.po) : '…'; } },
          { k: 'otr', l: 'Odds, 30 days', cls: 'num', title: 'Playoff odds since the night on file nearest 30 days back (nightly season sim; Playoff Picture)', v: function (r) { return r.od; }, f: function (r) { return r.od === undefined || r.od === null ? '' : (DP.oddsSpark ? DP.oddsSpark(r.t, 30, 64, 24) : '') + ' <span class="small">' + ui.delta(r.od * 100, 0) + '</span>'; } },
          { k: 'champ', ph: 1, l: 'Title', cls: 'num', v: function (r) { return r.sim ? r.sim.champ : null; }, f: function (r) { return r.sim ? U.pct(r.sim.champ, 1) : '…'; } },
          { k: 'p1', l: '#1 pick', cls: 'num', v: function (r) { return r.sim ? r.sim.slot[0] : null; }, f: function (r) { return r.sim ? U.pct(r.sim.slot[0], 1) : '…'; }, title: 'Chance of the worst record = first pick in the ' + DP.yr(1) + ' league draft' }
        ]
      });
      if (DP.loadValues) DP.loadValues(function (V) {
        if (!V || !V.odds || !document.body.contains(el)) return;
        var n = V.dates.length - 1, j = V.ref[3];
        rows.forEach(function (r) { var o = V.odds[r.t]; r.od = o && o.po[n] !== null && o.po[j] !== null ? o.po[n] - o.po[j] : null; });
        tbl.update();
      });
      DP.getSim(function (sim) {
        var by = {}; sim.forEach(function (r) { by[r.t] = r; });
        rows.forEach(function (r) { r.sim = by[r.t]; });
        tbl.update();
        var box = U.qs('#st-divs', el); if (!box) return;
        // exact ties keep Fantrax's order (its standings rank), not the projection's (ninth data audit)
        var fxRank = {}; (DP.league.standings || []).forEach(function (r, i) { fxRank[r.t] = r.rank || i + 1; });
        var divs = U.uniq(rows.map(function (r) { return r.div; }).filter(Boolean)).sort();
        box.innerHTML = divs.map(function (d) {
          var rs = rows.filter(function (r) { return r.div === d; }).sort(function (a, b) { return (b.pct || 0) - (a.pct || 0) || (fxRank[a.t] || 99) - (fxRank[b.t] || 99) || b.sim.pct - a.sim.pct; });
          return '<div class="card"><h2>' + esc(d) + ' division</h2><div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th class="num">W-L-T</th><th class="num">Playoffs</th><th class="num">Proj final</th></tr></thead><tbody>' + rs.map(function (r) {
            // Playoffs before Proj final: on a phone the last column was the one cut off (seventh HQ usability test)
            return '<tr class="' + (r.t === me ? 'mine' : '') + '"><td>' + U.teamChip(r.t) + '</td><td class="num">' + recA(r) + '</td><td class="num"><b>' + U.pct(r.sim.po) + '</b></td><td class="num">' + recX(r) + '</td></tr>';
          }).join('') + '</tbody></table></div></div>';
        }).join('') + (divs.length ? '<p class="small muted span2">Divisions come from Fantrax. Playoffs: 8 teams, no byes; the two division winners are seeds 1-2, everyone else by category win%.</p>' : '');
      }, 1500);
    }
  };

  DP.pages.preview = {
    title: 'Weekly Preview',
    render: function (el, hsh) {
      var E = DP.E, w = +(hsh.q.w || DP.lockWeekNo()), wi = w - 1, wk = E.weeks[wi];   // next week: the one the next lock applies to
      var h = '<div class="page-head"><h1>' + ui.icon('preview') + 'Weekly Preview</h1><p class="sub">Auto-written previews of every matchup: favorite, win probability, the categories most likely to swing, schedule edges, injuries and graduation watch. Win chances pit both teams\' best lineups (3,000 simulated weeks each); Opponent Scouting also shows yours against the lineup they have set in Fantrax. Copy the text version into the league chat.</p></div>';
      h += '<div class="controls"><label>Week <select id="pv-w">' + E.weeks.map(function (x, i) { return x.po && !E.weekGames(i + 1).length && i + 1 !== w ? '' : '<option value="' + (i + 1) + '"' + (i + 1 === w ? ' selected' : '') + '>' + (x.po ? 'Playoffs round ' + x.po : 'Week ' + x.n) + ' · ' + U.date(new Date(x.start + 'T12:00:00Z')) + '</option>'; }).join('') + '</select></label><button class="btn" id="pv-copy">' + ui.icon('copy') + 'Copy text version</button></div><div id="pv-out"><p class="muted">Writing previews…</p></div>';
      el.innerHTML = h;
      U.qs('#pv-w', el).addEventListener('change', function (e) { DP.go('preview', null, { w: e.target.value }); });
      if (!E.weekGames(w).length) { U.qs('#pv-out', el).innerHTML = '<p class="muted">Who meets whom here is settled by ' + (wk.po > 1 ? 'playoffs round ' + (wk.po - 1) : 'the final standings') + '. The <a href="#/playoffs">Playoff Picture</a> has the bracket as it looks now.</p>'; return; }
      if (E.now() >= E.lockTime(wi) && (E.nowWeek() > wi || E.seasonOver())) U.qs('.controls', el).insertAdjacentHTML('afterend', '<div class="callout small">This week has been played: <a href="' + U.hash('weekly', null, { w: w }) + '">see what happened</a>. Below is what a preview says with today\'s rosters and projections.</div>');
      setTimeout(function () { (DP.loadDepthLog || function (cb) { cb(null); })(function (L) {
        if (!U.qs('#pv-out', el)) return;
        var games = DP.E.weekGames(w), cards = [], text = ['Dynasty Puck: ' + (wk.po ? 'Playoffs round ' + wk.po : 'Week ' + w) + ' preview (' + U.date(new Date(wk.start + 'T12:00:00Z')) + ' – ' + U.date(new Date(wk.end + 'T12:00:00Z')) + ')', ''];
        var gradsThisWeek = E.P.filter(function (p) { return p.gm && p.ct === 'MNR'; }).map(function (p) { return [p, E.graduation(p)]; }).filter(function (x) { return x[1].week === wi; });
        // what each matchup is worth (season sim: playoff odds if each side wins or loses it)
        var ST = DP.stakes && wi < E.REG_WEEKS ? DP.stakes(E.baseSim(), w) : null, stOf = {}, motw = ST && ST.games.length && ST.games[0].sw > 0.04 ? ST.games[0] : null;
        if (ST) ST.games.forEach(function (x) { stOf[x.a.t + '|' + x.b.t] = x; stOf[x.b.t + '|' + x.a.t] = x; });
        // a matchup a turn (all seven 3,000-run week simulations in one go froze a phone for 0.4 s; each is seeded by
        // its week and place, so the same numbers)
        U.inTurns(games, function (g, gi) {
          var A = E.teamWeek(E.rosters[g[1]], wi, { injuries: true }), B = E.teamWeek(E.rosters[g[2]], wi, { injuries: true });
          var pr = E.matchupProbs(A, B), mc = DP.bestWeekSim(A, B, w, gi), ea = E.sum(pr.map(function (x) { return x.w + x.t / 2; }));
          var fav = mc.win >= mc.loss ? g[1] : g[2], favP = Math.max(mc.win, mc.loss);
          var swing = pr.map(function (x, c) { return [c, Math.abs(x.w - x.l)]; }).sort(function (x, y) { return x[1] - y[1]; }).slice(0, 3).map(function (x) { return E.CATS[x[0]].l; });
          // a side's edges are the categories it is more likely to win than lose; one that leads in none gets its closest
          // ones, said as such (it showed "Edges: Bethesda Bullies in Cor/Tk/PIM" while trailing in all 15: eighth usability test)
          var edgeOf = function (sg, t) {
            var r = pr.map(function (x, c) { return [c, sg * (x.w - x.l)]; }).sort(function (x, y) { return y[1] - x[1]; }), up = r.filter(function (x) { return x[1] > 0; });
            var nm = function (l) { return l.slice(0, 3).map(function (x) { return E.CATS[x[0]].l; }).join('/'); };
            return U.teamName(t) + (up.length ? ' in ' + nm(up) : ': none (closest in ' + nm(r) + ')');
          };
          var ng = function (agg) { return E.sum(agg.lu.F.concat(agg.lu.D).map(function (x) { return E.games(x.p, wi).N; })); };
          var gA = ng(A), gB = ng(B);
          var inj = E.rosters[g[1]].concat(E.rosters[g[2]]).filter(function (p) { return p.inj && p.r && p.WAR > 2 && E.injuredOut(p, wi); });
          var tone = favP > 0.75 ? 'strong favorite' : favP > 0.6 ? 'favorite' : Math.abs(mc.win - mc.loss) >= 0.1 ? 'slight favorite' : 'coin flip'; // a 37/54 split (9% ties) is no coin flip
          var lines = [
            (gi + 1) + '. ' + U.teamName(g[1]) + (wk.po ? ' vs ' : ' at ') + U.teamName(g[2]) + ': ' + (tone === 'coin flip' ? 'coin flip, ' + U.pct(mc.win) + ' / ' + U.pct(mc.loss) : U.teamName(fav) + ' ' + tone + ' (' + U.pct(favP) + ')') + ', expected cats ' + U.fmt(ea, 1) + '-' + U.fmt(E.sum(E.flipProbs(pr).map(function (x) { return x.w + x.t / 2; })), 1) + '.',
            '   Edges: ' + edgeOf(1, g[1]) + '; ' + edgeOf(-1, g[2]) + '. Swing cats: ' + swing.join(', ') + '.',
            '   Skater games: ' + gA + ' vs ' + gB + (Math.abs(gA - gB) >= 5 ? ' (big schedule edge to ' + U.teamName(gA > gB ? g[1] : g[2]) + ')' : '') + '.' + (A.r.gFail > 0.12 || B.r.gFail > 0.12 ? ' Goalie-minimum risk with each team\'s best two goalies started: ' + U.teamName(g[1]) + ' ' + U.pct(A.r.gFail) + ', ' + U.teamName(g[2]) + ' ' + U.pct(B.r.gFail) + ' (Opponent Scouting and Commissioner Checks show it for the goalies actually set, which can differ).' : '')
          ];
          if (inj.length) lines.push('   Missing: ' + inj.map(function (p) { return p.n + ' (' + U.teamName(p.gm) + ')'; }).join(', ') + '.');
          var sx = stOf[g[1] + '|' + g[2]];
          if (sx) {
            var stl = [sx.a, sx.b].filter(function (x) { return x.sw >= 0.03; }).map(function (x) { return U.teamName(x.t) + ' ' + U.pct(x.poW) + ' with a win, ' + U.pct(x.poL) + ' with a loss'; });
            if (stl.length) lines.push('   Playoff odds at stake: ' + stl.join('; ') + '.' + (motw === sx ? ' Matchup of the week.' : ''));
          }
          text = text.concat(lines);
          cards.push('<div class="u-mb card"><h3>' + U.teamBadge(g[1]) + ' ' + esc(U.teamName(g[1])) + ' <span class="muted">' + (wk.po ? 'vs' : 'at') + '</span> ' + esc(U.teamName(g[2])) + ' <span class="badge ' + (tone === 'coin flip' ? 'warn' : 'good') + '">' + esc(tone === 'coin flip' ? 'coin flip' : U.teamName(fav) + ' ' + U.pct(favP)) + '</span> <a class="u-right btn sm" href="' + U.hash('matchup', null, { w: w, a: g[1], b: g[2] }) + '">Open matchup</a></h3>' +
            '<p class="small">' + lines.map(function (l) { return esc(l.trim()); }).join('<br>') + '</p></div>');
        }, function () {
          if (gradsThisWeek.length) {
            var gl = 'Graduation watch: ' + gradsThisWeek.map(function (x) { return x[0].n + ' (' + U.teamName(x[0].gm) + ', ' + x[1].cgp + '/' + x[1].thr + ')'; }).join(', ') + ' projected to cross the career-GP line this week.';
            text.push('', gl); cards.push('<div class="callout warn">' + esc(gl) + '</div>');
          }
          // waiver watch: the three free agents with the strongest Breakout Watch signal (any age), for the week being previewed
          var nw = E.nowWeek() === null ? -1 : E.nowWeek(), ww = DP.breakoutData && wi >= nw && wi <= nw + 1 ? DP.breakoutData(L, { maxAge: 99, fa: true }).filter(function (x) { return x.score > 1; }).slice(0, 3) : [];
          if (ww.length) {
            var wl = 'Waiver watch: ' + ww.map(function (x) { var d = x.p.dep || {}, bits = [x.p.nt, d.ln, d.pp ? 'PP' + d.pp : '']; if (x.io && x.io.dS !== null && x.io.dS >= 1) bits.push('+' + DP.mmss(x.io.dS) + ' a game'); return x.p.n + ' (' + bits.filter(Boolean).join(', ') + ')'; }).join('; ') + '. The free agents on the rise right now (Breakout Watch signal, any age).';
            text.push('', wl); cards.push('<div class="callout">' + ui.icon('up') + ' ' + esc(wl) + ' <a href="#/fa">Free Agents →</a></div>');
          }
          text.push('', 'Generated by Dynasty Puck HQ: https://gavinpastreich.github.io/dynasty-puck/');
          var out = U.qs('#pv-out', el);
          if (!out) return;
          // lineup watch: every team's Fantrax lineup vs optimal (only for the week lineups are being set for)
          var watch = '', lw = E.lockWeek();
          // the week in progress has already locked: point to its live score and to the week lineups are being set for
          if (lw !== null && wi === lw - 1 && !E.weeks[lw].po) {
            watch = '<div class="callout">Week ' + E.weeks[wi].n + ' is underway and its lineups are locked: <a href="#/live">Live Scoreboard →</a>. Week ' + E.weeks[lw].n + ' ' + esc(DP.lockText(lw)) + ': <a href="' + U.hash('preview', null, { w: lw + 1 }) + '">preview Week ' + E.weeks[lw].n + ' with the lineup watch →</a></div>';
          }
          if (lw === wi) {
            var rows = E.teams.map(function (t) { return { t: t, c: E.lineupCheck(t, wi) }; });
            watch = '<div class="u-mb card"><h3>Lineup watch <span class="muted small">' + esc(DP.lockText(wi)) + '</span></h3><div class="hint">Each team\'s lineup as set in Fantrax vs its optimal weekly lineup: expected category wins left on the table.</div><div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th class="num">Set</th><th class="num">Optimal</th><th class="num">Gap</th><th class="cw-l">Swaps</th></tr></thead><tbody>' +
              rows.sort(function (x, y) { return (y.c ? y.c.eOpt - y.c.eSet : 9) - (x.c ? x.c.eOpt - x.c.eSet : 9); }).map(function (r) {
                var c = r.c, gap = c ? c.eOpt - c.eSet : null;
                return '<tr class="' + (r.t === DP.state.team ? 'mine' : '') + '"><td>' + U.teamChip(r.t, { link: 1 }) + '</td>' + (c ? '<td class="num">' + U.fmt(c.eSet, 1) + '</td><td class="num">' + U.fmt(c.eOpt, 1) + '</td><td class="num ' + (gap > 0.3 ? 'bad' : gap > 0.05 ? 'warn' : 'good') + '">' + (gap > 0.05 ? U.fmt(gap, 2) : '✓') + '</td><td class="small cw-l">' + (c.start.length ? c.start.length + ' (' + c.start.slice(0, 2).map(function (x) { return esc(x.p.n); }).join(', ') + (c.start.length > 2 ? '…' : '') + ')' : '–') + '</td>' : '<td colspan="4" class="muted small">no lineup set in Fantrax</td>') + '</tr>';
              }).join('') + '</tbody></table></div></div>';
          }
          out.innerHTML = watch + cards.join('') + '<details><summary>Text version</summary><textarea id="pv-text" rows="18">' + esc(text.join('\n')) + '</textarea></details>';
          U.qs('#pv-copy', el).onclick = function () { U.copy(text.join('\n'), 'Preview copied. Paste it in the league chat.'); };
        }, function () { return document.body.contains(el); });
      }); }, 30);
    }
  };
})();
