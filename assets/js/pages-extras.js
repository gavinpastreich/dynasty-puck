/* Dynasty Puck HQ - extras: Trade Value Chart, Contention Windows, Weekly Preview (+ hooks used by other pages). */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, C = DP.C;
  DP.pages = DP.pages || {};

  // ------------------------------------------------------------ Trade Value Chart
  DP.pages.values = {
    title: 'Trade Values',
    render: function (el, hsh) {
      // One price for a player on every page: the site's model, as on his own page and in the Trade Machine. What this league's own trades paid
      // stands in the column next to it, on the same scale (the typical player is worth the same at both prices), so more there than here = the
      // league pays more than the model does. There was a menu for the two instead, opened on the league's prices on a
      // scale of its own: Bedard was 9.7 here and -10.9 in the Trade Machine (dynasty veteran, 2026-12-24)
      var E = DP.E, q = hsh.q, me = DP.state.team, L = E.tradeL(E.LENS_MODEL), OP = DP.ourPrices(), punt = DP.mycats.on(me);
      var assets = E.P.filter(function (p) { return p.gm || (p.r && p.projGP >= 20); }).map(function (p) { return { kind: 'player', p: p, v: E.dvWith(p, L), o: OP ? E.dvWith(p, OP.L) * OP.k : 0 }; })
        .concat((DP.league.picks || []).filter(function (pk) { return pk.year > DP.E.Y0; }).map(function (pk) { return { kind: 'pick', pk: pk, v: E.pickValue(pk, L), o: OP ? E.pickValue(pk, OP.L) * OP.k : 0 }; }))
        .sort(function (a, b) { return b.v - a.v; });
      assets = assets.filter(function (a) { return a.v > 0.2 || a.o > 0.2; });
      var top = assets.length ? assets[0].v : 1, pp = DP.pickPremium();
      // tiers: new tier when value drops more than 12% below the tier's first asset
      var tier = 1, head = assets.length ? assets[0].v : 0;
      assets.forEach(function (a, i) { if (a.v < head * 0.88 && head > 0.2 && i > 0) { tier++; head = a.v; } a.tier = tier; a.rank = i + 1; });
      // floor and ceiling (E.dvRangeWith: the bad-case and good-case paths valued on this lens), on the same scale. E.dvRange
      // keeps each player's range (p._rng, until the model changes); a first visit works out ~600 of them (0.15 s on a
      // phone-speed CPU), so then they're filled in after the table is drawn, a few per turn
      var rng = function (a) { if (a.kind !== 'player' || !E.dvRange) { a.up = -1; return; } var r = E.dvRangeWith(a.p, L); a.lo = Math.max(0, r.lo); a.hi = r.hi; a.up = a.hi - a.v; };
      var rngLater = !!E.dvRange && assets.some(function (a) { return a.kind === 'player' && !(a.p._rng && a.p._rng.v === E.version); });
      assets.forEach(function (a) { if (rngLater && a.kind === 'player') a.up = -1; else rng(a); });
      var h = '<div class="page-head"><h1>' + DP.pageHead('values') + '</h1><p class="sub">Every player and future pick by dynasty value, the number on his own page and in the Trade Machine. A new tier starts 12% below the top of the last one. ' + (OP ? '<b>Our trades paid</b>: the same asset at the prices that fit this league\'s own ' + OP.n + ' trades best' + (pp && pp.x > 1.25 ? ', where a draft pick counts ' + U.fmt(pp.x, 1) + ' times what the model says' : '') + '. More there than under Value: the league pays more than the model does.' : '') + '' + (me ? ' <b>Worth to you</b> is for your roster: ' + U.hue('green') + ' fits you better than most, ' + U.hue('red') + ' is worth more to others.' : '') + '</p></div>';
      h += (me ? DP.mycats.line(me, { say: '"Worth to you" leaves them out; the values count all ' + E.NC + '.' }) : '') + '<div id="v-t"></div>';
      el.innerHTML = h;
      var moLater = !!DP.loadValues;
      var tbl = ui.table(U.qs('#v-t', el), {
        rows: assets, sort: OP && q.lens === 'league' ? 'o' : 'rank', desc: !!OP && q.lens === 'league', page: 100, csv: 'trade-value-chart.csv',
        search: function (a) { return a.kind === 'player' ? a.p.n + ' ' + (a.p.gm || 'FA') : E.pickLabel(a.pk) + ' pick ' + a.pk.owner; },
        filters: [{ l: 'Type', opts: [['', 'All'], ['F', 'Forwards'], ['D', 'Defense'], ['G', 'Goalies'], ['pick', 'Picks'], ['mnr', 'MNR prospects']], fn: function (a, v) { return v === 'pick' ? a.kind === 'pick' : a.kind === 'player' && (v === 'mnr' ? a.p.ct === 'MNR' : a.p.slot === v); } },
          { l: 'Owner', opts: [['', 'All'], ['__fa', 'Free agents']].concat(DP.meta.gms.map(function (g) { return [g.code, g.name]; })), def: '', fn: function (a, v) { var o = a.kind === 'pick' ? a.pk.owner : a.p.gm; return v === '__fa' ? !o : o === v; } }],
        rowCls: function (a) { var o = a.kind === 'pick' ? a.pk.owner : a.p.gm; return (o === me && me ? 'mine' : '') + (a.rank > 1 && assets[a.rank - 2] && assets[a.rank - 2].tier !== a.tier ? ' sep' : ''); },
        cols: [{ k: 'rank', l: '#', title: 'Rank', cls: 'num', v: function (a) { return a.rank; } },
          // Asset before Tier: on a phone the first column after # stays in view and the decision columns move up next to it,
          // so with Tier first the names were cut off (tenth HQ usability test)
          { k: 'asset', l: 'Asset', v: function (a) { return a.kind === 'player' ? a.p.n : E.pickLabel(a.pk); }, f: function (a) { return a.kind === 'player' ? ui.pcell(a.p, { pos: 1 }) : '<span class="pos">PK</span> <b>' + esc(a.pk.year + ' Round ' + a.pk.round) + '</b> <span class="small muted">' + esc(U.poss(U.teamName(a.pk.orig))) + ' · ~#' + E.pickOverall(a.pk) + '</span>'; } },
          { k: 'tier', l: 'Tier', cls: 'num', v: function (a) { return a.tier; }, f: function (a) { return '<span class="badge info">T' + a.tier + '</span>'; } },
          { k: 'owner', l: 'Owner', v: function (a) { return a.kind === 'pick' ? a.pk.owner : (a.p.gm || 'zz'); }, f: function (a) { return a.kind === 'pick' ? U.teamLabel(a.pk.owner) : ui.owner(a.p); } },
          { k: 'ct', l: 'Contract', cls: 'nw', v: function (a) { return a.kind === 'player' ? a.p.ct : 'pick'; }, f: function (a) { return a.kind === 'player' ? ui.pill(a.p.ct) + ' ' + (a.p.gm ? U.m(a.p.sal26) : '') : ''; } },
          { k: 'age', l: 'Age', cls: 'num', title: 'Age today', v: function (a) { return a.kind === 'player' && a.p.age ? U.ageNow(a.p) : null; }, f: function (a) { return a.kind === 'player' && a.p.age ? U.fmt(U.ageNow(a.p), 1) : ''; } },
          { k: 'pts', ph: 1, l: 'Value', cls: 'num', title: 'Dynasty value by the site\'s model, as on his own page', v: function (a) { return a.v; }, f: function (a) { return '<div class="pbar sh">' + ui.meter(Math.max(0, a.v) / top) + '<b class="num" style="width:40px">' + U.fmt(a.v, 1) + '</b></div>'; } },
          OP ? { k: 'o', ph: 1, l: 'Our trades paid', cls: 'num', title: 'The same asset at the prices that fit this league\'s own ' + OP.n + ' trades best (' + DP.lensText(OP.L) + '), on the same scale: the typical player is worth the same in both columns', v: function (a) { return a.o; }, f: function (a) { return U.fmt(a.o, 1); } } : null,
          // the change of the last month, in percent: it reads the same on any lens and scale. The value history comes after the table is drawn
          DP.loadValues ? { k: 'mo', l: '30 days', cls: 'num', title: 'How much his dynasty value changed since the night on file nearest 30 days back. "What moved" has the reasons.', v: function (a) { return a.mo ? a.mo.pct : null; }, f: function (a) {
            if (a.kind !== 'player' || a.mo === undefined) return '<span class="faint">' + (a.kind === 'player' && moLater ? '…' : '–') + '</span>';
            return a.mo && a.mo.pct !== null ? '<span title="Dynasty value ' + U.fmt(a.mo.v0, 1) + ' → ' + U.fmt(a.mo.v1, 1) + ' in ' + DP.valueWin(3) + '">' + ui.delta(Math.round(a.mo.pct * 100), 0) + '<span class="faint">%</span></span>' : '<span class="faint">–</span>';
          } } : null,
          { k: 'rng', l: 'Floor – ceiling', cls: 'num', title: 'The value in a bad case and a good case (10th and 90th percentile of the model\'s outcomes), at the same prices. Sort for the biggest upside.', v: function (a) { return a.up; }, f: function (a) { return a.kind === 'player' && a.lo !== undefined ? '<span class="small nw"><span class="muted">' + U.fmt(a.lo, a.hi < 10 ? 1 : 0) + '</span> – <b>' + U.fmt(a.hi, a.hi < 10 ? 1 : 0) + '</b></span>' : '<span class="faint">' + (a.kind === 'player' && rngLater ? '…' : '–') + '</span>'; } },
          me ? { k: 'you', ph: 1, l: 'Worth to you', cls: 'num', title: 'Use value for ' + U.teamName(me) + ' on the same scale: roster fit x your win-now weight (what you would lose, for your own players)' + (punt.length ? ', without the categories you are giving up (' + DP.mycats.names(punt) + ')' : '') + '. Colored against how you value assets overall.', v: function (a) { return a.you === undefined ? null : a.you; }, f: function (a) {
            if (a.you === undefined) return '<span class="faint">…</span>';
            var r = rel && a.v > top / 50 ? a.you / (a.v * rel) : 1; // vs how this team values assets in general
            return '<b class="' + (r > 1.12 ? 'good' : r < 0.88 ? 'bad' : '') + '">' + U.fmt(a.you, 1) + '</b>';
          } } : null]
      });
      // work done in turns stops when the table is gone (`el` is the page's frame, which stays when another page is drawn,
      // so checking it kept the work going on the next page)
      var box = U.qs('#v-t', el), v0 = E.version, alive = function () { return document.body.contains(box) && E.version === v0; };   // (newer rosters: the page is drawn again with them)
      if (moLater) setTimeout(function () {
        DP.loadValues(function (V) { if (!alive()) return; moLater = false; if (V) assets.forEach(function (a) { if (a.kind === 'player') a.mo = DP.moverRow(a.p.id, 3); }); tbl.update(); });
      }, 400);
      if (rngLater) setTimeout(function () { U.inTurns(assets, rng, function () { rngLater = false; tbl.update(); }, alive); }, 0);
      // "worth to you": exact roster-fit use value, filled in small batches so the page stays responsive
      var rel = null; // this team's median (worth to you / market) ratio, set when every asset is priced
      if (me) {
        // a few assets per turn (U.inTurns: about 40 ms, then the page gets a turn; fixed 40-asset batches took 0.15-0.26 s
        // each on a phone-speed CPU)
        setTimeout(function () {
          U.inTurns(assets, function (a, i) {
            var u = a.kind === 'pick' ? E.pickValue(a.pk, L) : a.p.gm === me ? -E.useValue(me, [], [a.p], L, punt).total : E.useValue(me, [a.p], [], L, punt).total;
            a.you = Math.round(u * 10) / 10;
            if ((i + 1) % 200 === 0 && i + 1 < assets.length) tbl.update();
          }, function () {
            var rs = assets.filter(function (a) { return a.v > top / 50; }).map(function (a) { return a.you / a.v; }).sort(function (x, y) { return x - y; });
            rel = rs.length ? rs[Math.floor(rs.length / 2)] : 1;
            tbl.update();
          }, alive);
        }, 30);
      }
    }
  };

  // ------------------------------------------------------------ Contention windows
  DP.pages.windows = {
    title: 'This year or later',
    render: function (el) {
      var E = DP.E, me = DP.state.team, CT = E.contention();
      var rows = E.teams.map(function (t) { var c = CT[t], s = c.strength; return { t: t, c: c, s: s, now: s[0], avg3: (s[0] + s[1] + s[2]) / 3 }; });
      var all = []; rows.forEach(function (r) { all = all.concat(r.s); });
      var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
      var avgY = E.YEARS.map(function (_, y) { return E.sum(rows.map(function (r) { return r.s[y]; })) / rows.length; });
      var nC = rows.filter(function (r) { return r.c.tier === 'contender'; }).length, nB = rows.filter(function (r) { return r.c.tier === 'bubble'; }).length;
      var topShare = E.sum(rows.map(function (r) { return r.c.tier === 'contender' ? r.c.odds : 0; }));
      var y0 = rows[0].c.y0;   // the season the status is about: this one, or the next once it is over
      // due: that season's auction is still to come, so it has no odds and nobody has a status yet (DP.early); the seasons after it stay
      var due = DP.early(y0);
      // during a playoff round the title odds start from its live score, as on every other page (DP.getSim): filled in below
      var round = !y0 && DP.liveRound();
      var h = due ? '<div class="page-head"><h1>' + DP.pageHead('windows') + '</h1><p class="sub">Who is built for which seasons: each roster\'s projected strength by season (best ' + U.rule('lineup') + ', only players it still controls then). Window = the seasons where its projected title odds beat an average team\'s 1 in ' + E.teams.length + ', with nobody added.</p></div>' + DP.earlyHtml(y0, me) : '<div class="page-head"><h1>' + DP.pageHead('windows') + '</h1><p class="sub">Who is really playing for the ' + DP.sy(y0) + ' title, and who is built for later. Status comes from ' + (y0 ? 'each roster\'s projected strength that season, with the players already under contract for it' : 'the season sim\'s title odds' + (round ? ' from before this round (the title odds in the table start from its score so far)' : '')) + '; the heat map is the WAR of the best ' + U.rule('lineup') + ' of the whole roster in each season (only players it still controls then), so it is higher than a week\'s lineup on the Team Hub. Window = the seasons where its projected title odds beat an average team\'s 1 in ' + E.teams.length + '.</p></div>';
      if (!due) h += '<div class="stats">' + DP.statTile('Contenders', String(nC), (round ? '…' : U.pct(topShare, 0)) + ' of the title ' + (y0 ? 'share' : 'odds') + ' between them') + DP.statTile('In the mix', String(nB), 'behind the contenders in title odds') + DP.statTile('Not contending', String(rows.length - nC - nB), E.nextOnly() && !y0 ? 'out of this season\'s race' : 'better off selling ' + DP.sy(y0) + ' value') + '</div>';
      // phones: the strength-by-season heat map comes right after the team, the status columns after it (they pushed the
      // heat map off a 412px screen. HQ usability test 10)
      var narrow = window.matchMedia && window.matchMedia('(max-width: 600px)').matches;
      var lead = function (a, b) { return narrow ? b + a : a + b; };
      h += '<div class="card"><div class="tbl-wrap"><table class="t heat"><thead><tr><th>Team</th>' + lead(due ? '' : '<th class="num">' + (y0 ? 'Title share ' + DP.sy(y0) : 'Title odds') + '</th><th class="num" title="What one ' + DP.sy(y0) + ' category win is worth to this team vs the league average">Win-now weight</th>', E.YEARS.map(function (y) { return '<th class="num hc" title="' + y + '">' + y.slice(2) + '</th>'; }).join('')) + '<th>Window</th><th>Strategy</th></tr></thead><tbody>';
      rows.sort(function (a, b) { return (due ? 0 : b.c.k[y0] - a.c.k[y0]) || b.avg3 - a.avg3; }).forEach(function (r) {
        // window: the seasons whose projected title share beats an average team's (1 in 14), shown as ranges
        var c = r.c, label = DP.windowLabel(c.share);
        h += '<tr class="' + (r.t === me ? 'mine' : '') + '"><td>' + U.teamChip(r.t, { link: 1, b: 1 }) + '<div class="tc-sub">' + DP.tierBadge(r.t) + '</div></td>' + lead(due ? '' : '<td class="num" data-odds="' + esc(r.t) + '">' + (round ? '…' : DP.poPct(c.odds, 1)) + '</td><td class="num">×' + U.fmt(c.k[y0], 2) + '</td>', r.s.map(function (v, y) {
          var t = (v - lo) / (hi - lo || 1);
          return '<td class="hc" style="background:' + C.heat(t) + ';color:' + C.heatInk(t) + '" data-tip="' + esc('<div class="tv">' + U.fmt(v, 0) + ' WAR</div><div class="tl">' + U.teamName(r.t) + ' · ' + E.YEARS[y] + (y && !(due && y === y0) ? ' · projected title share on this roster ' + U.pct(c.share[y], 0) : '') + '</div>') + '">' + U.fmt(v, 0) + '</td>';
        }).join('')) + '<td class="small" style="min-width:140px">' + esc(label).replace(/\d{4}-\d\d/g, '<span class="nw">$&</span>') + '</td><td class="small" style="min-width:110px"><b>' + esc(DP.strategy(r.t).short) + '</b></td></tr>';
      });
      h += '</tbody></table></div><p class="small muted">More intense shading = stronger roster that season.' + (due ? ' ' + DP.sy(y0) + ' has only the players signed so far.</p></div>' : ' <b>Win-now weight</b>: title odds rise steeply with strength only near the top, so an extra ' + DP.sy(0) + ' category win is worth several times more to a contender than to the league average, and little to a team out of the race (floor ×' + E.CONTEND.floor + (E.nextOnly() ? '' : ': that production can still be flipped at the deadline') + '). Contender = weight ≥ ×' + E.CONTEND.contender + ', in the mix ≥ ×' + E.CONTEND.bubble + '. Later seasons use the same curve on each roster\'s projected strength, pulled most of the way back toward average (rosters change a lot in a year). The Trade Machine and Trade Finder use these weights.</p></div>');
      if (me) {
        var mine = rows.find(function (r) { return r.t === me; }), avg = avgY;
        h += '<div class="u-mt grid g2"><div class="card"><h2>' + U.teamBadge(me) + ' ' + esc(U.teamName(me)) + ': ' + esc(DP.strategy(me).short) + '</h2><p>' + esc(DP.strategy(me).text) + '</p><p class="small"><a href="' + U.hash('team', me, { view: 'strat', at: 'tj-strat' }) + '">Buy and sell targets on your Team Hub →</a></p></div>' +
          '<div class="card"><h2>' + U.teamBadge(me) + ' ' + esc(U.teamName(me)) + ' vs the league</h2>' + C.lines(E.YEARS.map(function (y) { return y.slice(2); }), [{ name: U.teamName(me), values: mine.s.map(function (v) { return +v.toFixed(1); }), color: U.teamColor(me) }, { name: 'League average', values: avg.map(function (v) { return +v.toFixed(1); }), color: 'var(--s1)', dash: true }], { height: 220, width: C.half(), title: 'Window vs league average' }) + '</div></div>';
      }
      el.innerHTML = h;
      if (round) DP.getSim(function (sim) {
        var top = 0; sim.forEach(function (x) { var td = el.querySelector('[data-odds="' + x.t + '"]'); if (td) td.textContent = DP.poPct(x.champ, 1); if (CT[x.t].tier === 'contender') top += x.champ; });
        var b = el.querySelector('.stat .d'); if (b) b.textContent = U.pct(top, 0) + ' of the title odds between them';
      });
    }
  };

  // ------------------------------------------------------------ Weekly preview (copy-ready for the league chat)
  // a team with a much better chance than one above it: why, under the Standings; ask: only the question, as a link to it (the Playoff Race) (a tester: "9th
  // has under 1%, 10th has 35%?"). '' when no two teams are 15 points apart that way, or the regular season is over
  DP.oddsWhy = function (sim, ask) {
    var E = DP.E, act = E.actual(), got = null, by = {}, xs = {}; if (!act || act.odd || E.poSeeds()) return '';
    sim.forEach(function (r) { by[r.t] = r; }); (E.expStandings || []).forEach(function (r) { xs[r.t] = r; });
    var rows = act.list.map(function (r) { var t = r.t, a = act.rec[t]; return { t: t, a: a, x: xs[t], sim: by[t], pct: (a.W + a.T / 2) / Math.max(1, a.W + a.L + a.T) }; }).sort(U.by(function (r) { return r.pct; }, true));
    rows.forEach(function (lo, i) { rows.slice(0, i).forEach(function (hi, j) { var d = lo.sim && hi.sim ? lo.sim.po - hi.sim.po : 0; if (d >= 0.15 && (!got || d > got.d)) got = { d: d, lo: lo, hi: hi, i: i + 1, j: j + 1 }; }); });
    if (!got || !got.lo.x || !got.hi.x) return '';
    var left = function (r) { return '<span class="nw">' + U.wlt({ W: r.x.W - r.a.W, L: r.x.L - r.a.L, T: r.x.T - r.a.T }) + '</span>'; }, nm = function (r) { return esc(U.teamName(r.t)); };
    var q = 'Why does ' + nm(got.lo) + ' (' + U.ord(got.i) + ') have ' + esc(DP.poPct(got.lo.sim.po)) + ' and ' + nm(got.hi) + ' (' + U.ord(got.j) + ') ' + esc(DP.poPct(got.hi.sim.po)) + '?';
    return ask ? '<a href="#/standings?at=st-why">' + q + ' →</a>' : '<b>' + q + '</b> The odds go by the weeks still to play: with today\'s rosters and their schedules, ' + nm(got.lo) + ' projects to go ' + left(got.lo) + ' from here and ' + nm(got.hi) + ' ' + left(got.hi) + '.';
  };

  // ------------------------------------------------------------ Standings (Fantrax, live) + projected finish
  // at the foot of a page whose table is also one of the Google Sheet formulas (Data & Updates); tv: the view of the page it belongs to
  DP.sheetLink = function (tv) { return '<p class="small muted u-mt"' + (tv ? ' data-tv="' + tv + '"' : '') + '>These numbers in your own Google Sheet, kept up to date: <a href="#/data?at=sheets">copy a formula →</a></p>'; };
  // one team on one line, on top of Standings and Playoff odds: the number of the Dashboard's and the Team Hub's tile that opens the
  // page (tools/test/tiles_check.js). On a phone the table shows neither the projected place nor, for a low team, its row
  DP.oddsLine = function (t, sim) {
    var E = DP.E, PS = DP.poStatus(t), s = PS ? null : E.expStandings.filter(function (x) { return x.t === t; })[0], r = sim && sim.filter(function (x) { return x.t === t; })[0], b = function (x) { return '<b>' + esc(x) + '</b>'; }, L = [], act = E.actual(), a = act && !act.odd ? act.rec[t] : null;
    if (PS) { L.push(b(U.ord(DP.standPlace(t))) + ' of ' + E.teams.length + (a ? ' (' + U.wlt(a) + ')' : '')); if (PS.made) L.push(U.ord(PS.seed) + ' seed'); L.push('playoffs: ' + b(PS.short)); if (PS.by) L.push('lost to ' + esc(U.teamName(PS.by))); if (!PS.out && !PS.champ) L.push('title odds ' + b(r ? DP.poPct(r.champ, 1) : '…')); }
    else { if (a) L.push(U.ord(DP.standPlace(t)) + ' now (' + U.wlt(a) + ')'); L.push('projected finish ' + b(U.ord(s.rank)) + ' (' + U.wlt(s) + ')', 'playoff odds ' + b(r ? DP.poPct(r.po) : '…'), 'title odds ' + b(r ? DP.poPct(r.champ, 1) : '…')); }
    return b(U.teamName(t) + ':') + ' ' + ui.facts(L);
  };
  DP.pages.standings = {
    title: 'Standings',
    render: function (el, hsh) {
      // over: every regular-season week is in, so nothing here is a projection any more except the title odds
      var E = DP.E, act = E.actual(), PO = DP.meta.playoffs || {}, FX = DP.league.fantrax || {}, div = FX.divisions || {}, me = DP.state.team, over = !!E.poSeeds(), soon = !!DP.early(0), one = soon ? '' : hsh.q.team || me;   // soon: before the auction, no projections; one: the team of the line on top
      var h = '<div class="page-head"><h1>' + DP.pageHead('standings') + '</h1><p class="sub">' + (over ? 'How the regular season ended, and where each team stands in the <a href="#/playoffs">playoffs</a>. ' : soon ? '' : 'Where every team stands, where it should finish and its playoff odds. ') + 'The records come from Fantrax (' + (DP.live.state === 'ok' ? 'live' : 'nightly sync') + ')' + (over || soon ? '.' : ', the rest from a simulation of the weeks left.') + (DP.midWeekNote && DP.midWeekNote() ? ' ' + esc(DP.midWeekNote()) : '') + '</p></div>';
      var line = one ? '<div id="st-me">' + DP.oddsLine(one) + '</div>' : '';   // (in one box with the weeks played, when that is all there is to say)
      if (soon) h += DP.earlyHtml(0, me);
      else if (!act && E.nowWeek() > 0) h += '<div class="callout">The standings aren\'t in the data right now, so this page shows projections only.</div>';
      else if (!act) h += '<div class="callout">No matchups completed yet. ' + esc(DP.lockText(0) ? 'Week 1 ' + DP.lockText(0) + '.' : '') + ' Until its results are in, this page shows projections only.</div>';
      else if (act.odd) h += '<div class="callout warn">The Fantrax standings don\'t add up to 15 categories per week, so the sim is projecting from scratch.</div>';
      else if (!over) { h += '<div class="callout">' + line + act.done + ' of ' + E.REG_WEEKS + ' regular-season weeks played.' + (DP.withWeek && DP.withWeek() ? ' <span class="ph-only">Under each record: with week ' + DP.withWeek().wk + (DP.withWeek().final ? '' : ' as it stands') + ', and the places it moves.</span>' : '') + '</div>'; line = ''; }
      if (line) h += '<div class="callout">' + line + '</div>';
      h += '<div class="card flush"><div id="st-table" style="padding:12px"></div><p class="small muted u-pad u-padb" id="st-why" hidden></p></div>' + (Object.keys(div).length ? '<p class="small muted">Divisions come from Fantrax. Playoffs: ' + (PO.teams || 8) + ' teams, no byes; ' + (PO.divisionWinnersTopSeeds ? 'the two division winners are seeds 1-2, everyone else by category win%' : 'seeded by category win%') + '.</p>' : '') + DP.sheetLink();
      if (DP.bumpChart && act && !act.odd && act.done >= 2) h += '<div class="u-mt card" id="st-race"><h2>The race so far <a class="u-right btn sm" href="#/rivals">Rivalries →</a></h2><div class="hint">Every team\'s place after each week (from the weekly results: Fantrax\'s official scores). Dashed line = the playoff cut.</div>' + DP.bumpChart(me) + '</div>';
      el.innerHTML = h;
      // projected final record: the expected one the dashboard and Team Hub show (E.expStandings), not the sim's average, which
      // differed by a category from Monte Carlo noise (174-153-33 here, 175-153-32 there: fourth HQ usability test)
      var expBy = {}; (E.expStandings || []).forEach(function (r) { expBy[r.t] = r; });
      var rows = E.teams.map(function (t) { var a = act && !act.odd ? act.rec[t] : null; return { t: t, a: a, x: expBy[t], div: div[t] || '', pct: a ? (a.W + a.T / 2) / Math.max(1, a.W + a.L + a.T) : null }; });
      var recA = function (r) { return r.a ? r.a.W + '-' + r.a.L + '-' + r.a.T : E.nowWeek() > 0 ? '–' : '0-0-0'; };   // nothing on file mid-season isn't a record
      var divs = U.uniq(rows.map(function (r) { return r.div; }).filter(Boolean)).sort();
      var recX = function (r) { return r.x ? U.wlt(r.x) : '–'; };
      // the week that isn't in the standings yet, as the Live Scoreboard has it: the record and place with it, and what it moves
      var WW = DP.withWeek ? DP.withWeek() : null, PH = DP.C.phone(), wkL = WW ? 'With week ' + WW.wk + (WW.final ? '' : ' so far') : '';
      // (the arrow never pushes a record out of its column: on a computer it has a place of its own behind, on a phone it stands in front)
      var recW = function (r) {
        var x = WW.rec[r.t], d = x.was - x.place, mv = d ? '<span class="small ' + (d > 0 ? 'good">▲' : 'bad">▼') + Math.abs(d) + '</span>' : '', rec = x.W + '-' + x.L + '-' + x.T;
        return '<span class="nw' + (PH ? ' st-ph">' + (mv ? mv + ' ' : '') + rec : '">' + rec + ' <span class="st-pl">' + U.ord(x.place) + '</span> <span class="st-mv">' + mv + '</span>') + '</span>';
      };
      var tbl = ui.table(U.qs('#st-table', el), {
        rows: rows, sort: soon ? 't' : act && !act.odd ? 'pct' : 'proj', desc: soon ? false : undefined, csv: 'dynasty-puck-standings.csv',
        filters: divs.length > 1 ? [{ l: 'Division', opts: [['', 'Both']].concat(divs.map(function (d) { return [d, d]; })), fn: function (r, v) { return r.div === v; } }] : [], rowCls: function (r) { return r.t === me ? 'mine' : ''; },
        cols: [
          { k: 't', l: 'Team', v: function (r) { return U.teamName(r.t); }, f: function (r) { return U.teamChip(r.t, { link: 1, b: 1 }); } },
          { k: 'div', l: 'Div', v: function (r) { return r.div; } },
          { k: 'rec', ph: 1, l: 'W-L-T', cls: 'num', v: function (r) { return r.pct; }, f: function (r) { return recA(r) + (PH && WW ? '<span class="pmore small muted">' + recW(r) + '</span>' : ''); } },
          { k: 'pct', l: 'Win%', cls: 'num', v: function (r) { return r.pct; }, f: function (r) { return r.a ? U.rate(r.pct) : '–'; } },
          { k: 'gb', l: 'GB', cls: 'num', v: function (r) { return r.a ? r.a.gb : null; }, f: function (r) { return r.a && r.a.gb ? U.fmt(r.a.gb, 1) : '–'; }, title: 'Games back (Fantrax)' },
          WW && !PH ? { k: 'now', l: wkL, cls: 'num', title: 'The record and place with this week\'s matchup added as it stands on the Live Scoreboard' + (WW.final ? '; Fantrax\'s own score can differ by a category' : ' (the week isn\'t over)'), v: function (r) { return WW.rec[r.t].pct; }, f: recW } : null,
          { k: 'proj', l: 'Proj final', cls: 'num', v: function (r) { return r.x ? r.x.pct : null; }, f: recX, title: 'Projected final category record: the real record so far plus the expected categories in the weeks left' },
          { k: 'seed', l: 'Avg seed', cls: 'num', v: function (r) { return r.sim ? -r.sim.avgSeed : null; }, f: function (r) { return r.sim ? U.fmt(r.sim.avgSeed, 1) : '…'; } },
          { k: 'po', ph: 1, l: 'Playoffs', cls: 'num', title: 'Chance of a top-8 finish (season sim). ' + (DP.midWeekNote ? DP.midWeekNote() : ''), v: function (r) { return r.sim ? r.sim.po : null; }, f: function (r) { return r.sim ? DP.poPct(r.sim.po) : '…'; } },
          { k: 'otr', l: 'Odds, 30 days', cls: 'num', title: 'Playoff odds since the night on file nearest 30 days back (nightly season sim)', v: function (r) { return r.od; }, f: function (r) { return r.od === undefined || r.od === null ? '' : (DP.oddsSpark ? DP.oddsSpark(r.t, 30, 64, 24) : '') + ' <span class="small u-dw">' + ui.delta(r.od * 100, 0) + '</span>'; } },
          { k: 'champ', ph: over ? 0 : 1, l: 'Title', cls: 'num', v: function (r) { return r.sim ? r.sim.champ : null; }, f: function (r) { return over && !DP.poStatus(r.t).made ? '–' : r.sim ? DP.poPct(r.sim.champ, 1) : '…'; } },
          { k: 'p1', l: '#1 pick', cls: 'num', v: function (r) { return r.sim ? r.sim.slot[0] : null; }, f: function (r) { return r.sim ? DP.poPct(r.sim.slot[0], 1) : '…'; }, title: 'Chance of the worst record = first pick in the ' + DP.yr(1) + ' league draft' }
        ].filter(function (c) { return c && !((over || soon) && /^(now|proj|seed|po|otr|p1)$/.test(c.k)) && !(soon && c.k === 'champ') && !(c.k === 'champ' && E.champion()); }).concat(over ? [
          { k: 'st', ph: 1, cls: 'nw', l: 'Playoffs', v: function (r) { var S = DP.poStatus(r.t); return S.champ ? 9 : !S.made ? 0 : S.out ? S.k + 1 : 8; }, f: function (r) { var S = DP.poStatus(r.t); return '<span class="badge ' + (S.champ || !S.out ? 'good' : S.made ? '' : 'bad') + '">' + esc(S.short) + '</span>' + (PH && !S.out && !S.champ && r.sim ? '<span class="pmore small muted">' + DP.poPct(r.sim.champ, 1) + ' title</span>' : ''); } }
        ] : [])
      });
      if (soon) return;
      if (!over && DP.loadValues) DP.loadValues(function (V) {
        if (!V || !V.odds || !document.body.contains(el)) return;
        var n = V.dates.length - 1, j = V.ref[3];
        rows.forEach(function (r) { var o = V.odds[r.t]; r.od = o && o.po[n] !== null && o.po[j] !== null ? o.po[n] - o.po[j] : null; });
        tbl.update();
      });
      DP.getSim(function (sim) {
        var by = {}; sim.forEach(function (r) { by[r.t] = r; });
        rows.forEach(function (r) { r.sim = by[r.t]; });
        tbl.update(); if (one) U.qs('#st-me', el).innerHTML = DP.oddsLine(one, sim);
        var box = U.qs('#st-why', el), why = DP.oddsWhy(sim);
        if (box && why) { box.innerHTML = why; box.hidden = false; }
      }, 1500);
    }
  };

  // who a team misses in week wi: the players its injury rule has out who would be in its best lineup if they were healthy, best
  // first (by season WAR over 2 it named Chychrun only: Bedard and Pettersson, out for weeks, have little season left)
  DP.missing = function (t, wi) {
    var E = DP.E, ros = E.rosters[t] || [], hurt = ros.filter(function (p) { return p.inj && p.r && E.injuredOut(p, wi) && E.games(p, wi).N; }), on = {}, lu;
    if (!hurt.length) return [];
    lu = E.lineup(ros.map(function (p) { return hurt.indexOf(p) < 0 ? p : Object.assign({}, p, { inj: null, _ib: null, avail: p._al || p.avail }); }), wi, { injuries: true });
    lu.F.concat(lu.D, lu.G).forEach(function (x) { on[x.p.id] = x.v; });
    return hurt.filter(function (p) { return on[p.id] > 0; }).sort(function (a, b) { return on[b.id] - on[a.id]; });
  };
  // the preview half of The Weekly (pages-weekly.js): every matchup of week w written up, into #pv-out inside el
  // "Edges: A in Hit/PIM; B in W/STP. Swing cats: SOG, G, SHO." The three closest categories are the swing ones; a side's
  // edges are others it is more likely to win than lose (shutouts were an edge for one team and a toss-up in the same line).
  // One with none has "none": its closest ones are the swing ones, named right after (it showed "Edges: Bethesda Bullies in
  // Cor/Tk/PIM" while trailing in all 15: eighth usability test)
  DP.edgesText = function (pr, a, b) {
    var E = DP.E, sw = pr.map(function (x, c) { return [c, Math.abs(x.w - x.l)]; }).sort(function (x, y) { return x[1] - y[1]; }).slice(0, 3).map(function (x) { return x[0]; });
    var nm = function (l) { return l.slice(0, 3).map(function (x) { return E.CATS[x[0]].l; }).join('/'); };
    var of = function (sg, t) {
      var r = pr.map(function (x, c) { return [c, sg * (x.w - x.l)]; }).sort(function (x, y) { return y[1] - x[1]; }), up = r.filter(function (x) { return x[1] > 0 && sw.indexOf(x[0]) < 0; });
      return t + (up.length ? ' in ' + nm(up) : ': none');
    };
    return 'Edges: ' + of(1, a) + '; ' + of(-1, b) + '. Swing cats: ' + sw.map(function (c) { return E.CATS[c].l; }).join(', ') + '.';
  };
  DP.weekPreview = function (el, w) {
    var E = DP.E, wi = w - 1, wk = E.weeks[wi];
    U.qs('#pv-out', el).innerHTML = '<p class="muted">Writing previews…</p>';
    var write = function (sim) {
      if (!U.qs('#pv-out', el)) return;
      var games = E.weekGames(w), cards = [], gRisk = false, text = ['Dynasty Puck: ' + U.wk(wk) + ' preview (' + U.date(new Date(wk.start + 'T12:00:00Z')) + ' – ' + U.date(new Date(wk.end + 'T12:00:00Z')) + ')', ''];
      var gradsThisWeek = E.P.filter(function (p) { return p.gm && p.ct === 'MNR'; }).map(function (p) { return [p, E.graduation(p)]; }).filter(function (x) { return x[1].week === wi; });
      // what each matchup is worth (season sim: playoff odds if each side wins or loses it)
      var ST = DP.stakes && sim ? DP.stakes(sim, w) : null, stOf = {}, motw = ST && ST.games.length && ST.games[0].sw > 0.04 ? ST.games[0] : null;
      if (ST) ST.games.forEach(function (x) { stOf[x.a.t + '|' + x.b.t] = x; stOf[x.b.t + '|' + x.a.t] = x; });
      // a matchup a turn (all seven 3,000-run week simulations in one go froze a phone for 0.4 s; each is seeded by
      // its week and place, so the same numbers)
      U.inTurns(games, function (g, gi) {
        var A = DP.weekLu(g[1], wi), B = DP.weekLu(g[2], wi);
        var pr = E.matchupProbs(A, B), mc = DP.bestWeekSim(A, B, w, gi), ea = E.sum(pr.map(function (x) { return x.w + x.t / 2; }));
        var fav = mc.win >= mc.loss ? g[1] : g[2], favP = Math.max(mc.win, mc.loss);
        var ES = DP.edgesText(pr, U.teamName(g[1]), U.teamName(g[2]));
        var ng = function (agg) { return E.sum(agg.lu.F.concat(agg.lu.D).map(function (x) { return E.games(x.p, wi).N; })); };
        var gA = ng(A), gB = ng(B);
        var inj = [g[1], g[2]].map(function (t) { return [t, DP.missing(t, wi)]; }).filter(function (x) { return x[1].length; });
        if (A.r.gFail > 0.12 || B.r.gFail > 0.12) gRisk = true;
        var tone = favP > 0.75 ? 'strong favorite' : favP > 0.6 ? 'favorite' : Math.abs(mc.win - mc.loss) >= 0.1 ? 'slight favorite' : 'coin flip'; // a 37/54 split (9% ties) is no coin flip
        var lines = [
          (gi + 1) + '. ' + U.teamName(g[1]) + (wk.po ? ' vs ' : ' at ') + U.teamName(g[2]) + ': ' + (tone === 'coin flip' ? 'coin flip, ' + U.odds(mc.win) + ' / ' + U.odds(mc.loss) : U.teamName(fav) + ' ' + tone + ' (' + U.odds(favP) + ')') + ', expected cats ' + U.fmt(ea, 1) + '-' + U.fmt(E.sum(E.flipProbs(pr).map(function (x) { return x.w + x.t / 2; })), 1) + '.',
          '   ' + ES,
          '   Skater games: ' + gA + ' vs ' + gB + (Math.abs(gA - gB) >= 5 ? ' (big schedule edge to ' + U.teamName(gA > gB ? g[1] : g[2]) + ')' : '') + '.' + (A.r.gFail > 0.12 || B.r.gFail > 0.12 ? ' Goalie-minimum risk with each team\'s best goalies started: ' + U.teamName(g[1]) + ' ' + U.odds(A.r.gFail) + ', ' + U.teamName(g[2]) + ' ' + U.odds(B.r.gFail) + '.' : '')
        ];
        if (inj.length) lines.push('   Out, would start if healthy: ' + inj.map(function (x) { return x[1].map(function (p) { return p.n; }).join(', ') + ' (' + U.teamName(x[0]) + ')'; }).join('; ') + '.');
        var sx = stOf[g[1] + '|' + g[2]], stl = [];
        if (sx) {
          stl = [sx.a, sx.b].filter(function (x) { return x.sw >= 0.03; }).map(function (x) { return U.teamName(x.t) + ' ' + DP.poPct(x.poW) + ' with a win, ' + DP.poPct(x.poL) + ' with a loss'; });
          if (stl.length) lines.push('   Playoff odds at stake: ' + stl.join('; ') + '.' + (motw === sx ? ' Matchup of the week.' : ''));
        }
        // for the chat two lines a matchup: who is favored, and the one thing that matters most about it (the page has the rest)
        var most = motw === sx && sx && stl.length ? 'Matchup of the week. For the playoffs: ' + stl.join('; ') : inj.length ? 'Out: ' + inj.map(function (x) { return x[1].slice(0, 3).map(function (p) { return p.n; }).join(', ') + (x[1].length > 3 ? ' and ' + (x[1].length - 3) + ' more' : '') + ' (' + U.teamName(x[0]) + ')'; }).join('; ') : Math.abs(gA - gB) >= 5 ? 'Skater games: ' + gA + ' vs ' + gB + ', the edge to ' + U.teamName(gA > gB ? g[1] : g[2]) : ES.replace(/^.*Swing cats: /, 'Closest: ').replace(/\.$/, '');
        text.push(lines[0].replace(/, expected cats .*/, ''), '   ' + most);
        // the card doesn't say the favorite twice (the text version for the chat does); your own matchup comes first
        var mine = g[1] === DP.state.team || g[2] === DP.state.team, exp = /expected cats (\d+\.\d)-(\d+\.\d)/.exec(lines[0]);
        cards[mine ? 'unshift' : 'push']('<div class="card pv-c' + (mine ? ' mine-card' : '') + '"><h3><span class="pv-n">' + U.teamBadge(g[1]) + ' ' + esc(U.teamName(g[1])) + '</span> <span class="muted">' + (wk.po ? 'vs' : 'at') + '</span> <span class="pv-n">' + U.teamBadge(g[2]) + ' ' + esc(U.teamName(g[2])) + '</span></h3><div class="pv-t"><span class="badge ' + (tone === 'coin flip' ? 'warn' : 'good') + '">' + esc(tone === 'coin flip' ? 'coin flip' : U.teamName(fav) + ' ' + U.odds(favP)) + '</span><a class="u-right btn sm" href="' + U.hash('matchup', null, { w: w, a: g[1], b: g[2] }) + '" aria-label="Open matchup: ' + esc(U.teamName(g[1]) + ' and ' + U.teamName(g[2])) + '">Open matchup</a></div>' +
          '<ul class="list-plain small">' + ['Categories expected: ' + exp[1] + ' to ' + exp[2] + '.'].concat(lines.slice(1)).map(function (l) { return '<li>' + esc(l.trim()).replace(/^([^:]+:)/, '<b>$1</b>') + '</li>'; }).join('') + '</ul></div>');
      }, function () {
        var grads = '';
        if (gradsThisWeek.length) {
          var gl = 'Graduation watch: ' + gradsThisWeek.map(function (x) { return x[0].n + ' (' + U.teamName(x[0].gm) + ', ' + x[1].cgp + '/' + x[1].thr + ')'; }).join(', ') + ' projected to cross the career-GP line this week.';
          text.push('', gl); grads = '<div class="u-mt callout warn">' + esc(gl) + '</div>';
        }
        text.push('', 'More on each: ' + DP.chat.link(U.hash('weekly', null, { w: w })));
        var out = U.qs('#pv-out', el);
        if (!out) return;
        // lineup watch: every team's Fantrax lineup vs optimal (only for the week lineups are being set for)
        var watch = '', now = '', lw = E.lockWeek();
        // the week in progress has already locked: point to its live score and to the week lineups are being set for
        if (wi === E.nowWeek() && !DP.weekPast(wi + 1)) {
          var wt = DP.weekName(wi), nx = lw !== null && !E.weeks[lw].po;
          now = '<div class="callout">' + wt.charAt(0).toUpperCase() + wt.slice(1) + ' is underway and its lineups are locked: <a href="#/live">Live Scoreboard →</a>.' + (!nx ? '' : ' Week ' + E.weeks[lw].n + ' ' + esc(DP.lockText(lw)) + ': <a href="' + U.hash('weekly', null, { w: lw + 1 }) + '">preview Week ' + E.weeks[lw].n + ' with the lineup watch →</a>') + '</div>';
        }
        if (lw === wi) {
          var rows = E.teams.map(function (t) { return { t: t, c: DP.lineupChk(t, wi) }; });
          watch = '<div class="u-mt card" data-fold="Who has set their best lineup, and who is leaving wins on the bench"><h2>Lineup watch <span class="muted small">' + esc(DP.lockText(wi)) + '</span></h2><div class="hint">Each team\'s lineup as set in Fantrax vs its optimal weekly lineup: expected category wins left on the table.</div><div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th class="num">Set</th><th class="num">Optimal</th><th class="num">Gap</th><th class="cw-l">Swaps</th></tr></thead><tbody>' +
            rows.sort(function (x, y) { return (y.c ? y.c.eOpt - y.c.eSet : 9) - (x.c ? x.c.eOpt - x.c.eSet : 9); }).map(function (r) {
              var c = r.c, gap = c ? c.eOpt - c.eSet : null;
              return '<tr class="' + (r.t === DP.state.team ? 'mine' : '') + '"><td>' + U.teamChip(r.t, { link: 1 }) + '</td>' + (c ? '<td class="num">' + U.fmt(c.eSet, 2) + '</td><td class="num">' + U.fmt(c.eOpt, 2) + '</td><td class="num ' + (gap > 0.3 ? 'bad' : gap > 0.05 ? 'warn' : 'good') + '">' + (gap > 0.05 ? U.fmt(DP.lineupGain(c), 2) : '✓') + '</td><td class="small cw-l">' + (c.start.length ? c.start.length + ' (' + c.start.slice(0, 2).map(function (x) { return esc(x.p.n); }).join(', ') + (c.start.length > 2 ? '…' : '') + ')' : '–') + '</td>' : '<td colspan="4" class="muted small">no lineup set in Fantrax</td>') + '</tr>';
            }).join('') + '</tbody></table></div></div>';
        }
        out.innerHTML = now + DP.earlyNote('matchup') + '<div class="grid g2 pv-g">' + cards.join('') + '</div>' + (gRisk ? '<p class="small muted">Goalie-minimum risk here is with each team\'s best goalies. For the goalies each team has set' + (lw === wi ? '' : ' for the next lock') + ': <a href="#/commish">Commissioner Checks</a>.</p>' : '') + grads + watch + '<details class="u-mt"><summary>The text for the chat</summary><textarea id="pv-text" rows="14" aria-label="The preview as text">' + esc(text.join('\n')) + '</textarea></details>';
        U.qs('#pv-copy', el).onclick = function () { U.copy(text.join('\n'), 'Preview copied. Paste it in the league chat.'); };
      }, function () { return document.body.contains(el); });
    };
    setTimeout(function () { if (wi < E.REG_WEEKS && !DP.early(0)) DP.getSim(write); else write(null); }, 30);
  };
})();
