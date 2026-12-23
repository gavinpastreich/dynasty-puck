/* Dynasty Puck HQ - in-season tools: IR activation check, trade deadline hub, playoff picture, commissioner checks. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};

  // ------------------------------------------------------------ IR activation check
  // Players in an IR slot don't count against this season's cap, so bringing one back adds his salary back. Most teams
  // also have all 23 Active + Bench spots full, so activating someone means moving someone else out too.
  // how many of the regular-season weeks still to lock each player starts in the optimal lineup; _n = weeks counted
  DP.lineupUsage = function (team) {
    var E = DP.E, from = E.lockWeek(), st = { _n: 0 };
    if (from === null) from = E.REG_WEEKS;
    for (var wi = from; wi < E.REG_WEEKS; wi++) {
      var lu = E.baseline[team][wi].lu; st._n++;
      lu.F.concat(lu.D, lu.G).forEach(function (x) { st[x.p.id] = (st[x.p.id] || 0) + 1; });
    }
    return st;
  };
  // "with IR back" under a cap-space figure (E.capWithIR): the room left once the IR players the projection has playing
  // again this season are activated (seventh HQ usability test: a buy that fit only while MacKinnon sat on IR)
  DP.irBackWhen = function (x) { var E = DP.E; return x.p._ib ? 'projected back by week ' + E.weeks[x.w].n : 'not on the injury report, so he may be healthy now'; };
  DP.irBackNote = function (ir) {
    if (!ir || !ir.back.length) return '';
    var tip = ir.back.map(function (x) { return x.p.n + ' (' + U.m(x.sal) + ', ' + DP.irBackWhen(x) + '): ' + U.m(x.after); }).join('; ');
    return '<br><span class="small ' + (ir.low < -0.0005 ? 'bad' : 'muted') + '" title="' + esc('Cap space as the IR players the projection has back this season are activated, earliest first. ' + tip) + '">' + U.m(ir.low) + '<span class="no-ph"> with IR back</span></span>';
  };
  DP.irCheck = function (team) {
    var E = DP.E, ros = E.rosters[team] || [], c0 = E.teamCap(team)[0], space = c0.space, wi = E.lockWeek();
    var lim = ((DP.league.fantrax || {}).roster || {}).maxTotalPlayers || 23;
    var onRoster = ros.filter(function (p) { return p.fs === 'A' || p.fs === 'R'; });
    var asOf = ((DP.research || {}).injuries || {}).updated || null, pct = E.RULES.deadCapPct || 0.5;
    var hurt = function (p) { return p.inj && /OUT|IR|Injured/i.test(p.inj[0]) && !p.inj[4]; };
    var rows = ros.filter(function (p) { return p.fs === 'IR'; }).map(function (p) {
      var add = E.offCap(p) === 'IR' ? p.sal26 || 0 : 0;
      var st = !p.inj ? (asOf ? 'healthy' : 'none') : /DTD|day-to-day|GTD|game-time/i.test(p.inj[0] + ' ' + p.inj[2]) ? 'soon' : 'out';   // 'none': the injury list itself is missing
      return { p: p, add: add, after: space - add, st: st, g: wi !== null ? E.games(p, wi).N || 0 : null };
    }).sort(function (a, b) { return (a.st === 'healthy' ? 0 : a.st === 'soon' ? 1 : 2) - (b.st === 'healthy' ? 0 : b.st === 'soon' ? 1 : 2) || b.p.WAR - a.p.WAR; });
    // ways to make room: an injured player still on the active roster can go to IR (frees his salary and a spot);
    // otherwise the least-used salaried players: sent to a Minors slot (off this season's cap, if he's eligible) or dropped
    var toIR = onRoster.filter(hurt).map(function (p) { return { p: p, free: p.sal26 || 0 }; });
    var usage = DP.lineupUsage ? DP.lineupUsage(team) : null;
    var low = onRoster.filter(function (p) { return !hurt(p) && p.ct !== 'MNR' && (p.sal26 || 0) > 0; }).map(function (p) {
      var dead = E.deadCapCounts(p) ? pct : 0;
      return { p: p, minors: p.sal26, drop: p.sal26 * (1 - dead), dead: p.sal26 * dead, use: usage ? usage[p.id] || 0 : null, of: usage ? usage._n : null };
    }).sort(function (a, b) { return E.cmpKeys(E.dropKey(a.p, a.use), E.dropKey(b.p, b.use)); }).slice(0, 4); // cheapest to lose first: dynasty value plus the dead cap a drop leaves (E.dropKey), then how often he starts
    return { team: team, space: space, n: onRoster.length, lim: lim, full: onRoster.length >= lim, rows: rows, toIR: toIR, low: low, asOf: asOf, wi: wi,
      all: space - E.sum(rows.map(function (r) { return r.add; })) };
  };
  function statusText(r, asOf) {
    var p = r.p;
    if (r.st === 'healthy') return '<span class="badge warn">not on the injury report</span> <span class="small muted">' + (asOf ? 'Daily Faceoff, ' + esc(U.date(new Date(asOf + 'T12:00:00Z'))) : '') + ': may be healthy</span>';
    if (r.st === 'none') return '<span class="small muted">the injury list didn\'t load</span>';
    var ret = p.inj[2] ? ' · ' + esc(p.inj[2]) : '';   // inj[3] is the day of the news, often weeks after he was first listed
    return '<span class="badge ' + (r.st === 'soon' ? 'warn' : 'bad') + '">' + esc(p.inj[0]) + '</span> <span class="small muted">' + esc(p.inj[1] || '') + ret + ' · Daily Faceoff, ' + esc(U.date(new Date(p.inj[3] + 'T12:00:00Z'))) + '</span>';
  }
  function toIRLine(o) { return '<li>' + ui.plink(o.p) + ' is injured (' + esc(o.p.inj[0]) + ') but on the active roster: moving them to IR frees a spot and ' + U.m(o.free) + ' of cap.</li>'; }
  DP.irCard = function (team) {
    var X = DP.irCheck(team); if (!X.rows.length && !X.toIR.length) return '';
    var h = '<div class="card span2" id="tj-ir"><h2>IR slots and the cap</h2><div class="hint">Players in an IR slot in Fantrax don\'t count against the ' + DP.sy(0) + ' cap; activating one adds his salary back. ' +
      'Cap space now <b>' + U.m(X.space) + '</b>. Status from Daily Faceoff\'s injury lists' + (X.asOf ? ' (' + esc(U.date(new Date(X.asOf + 'T12:00:00Z'))) + ')' : '') + '.</div>';
    if (X.rows.length) h += '<div class="tbl-wrap"><table class="t"><thead><tr><th>Player</th><th>Status</th><th class="num">Salary</th><th class="num">Space if activated</th>' + (X.wi !== null ? '<th class="num">Games wk ' + DP.E.weeks[X.wi].n + '</th>' : '') + '</tr></thead><tbody>' +
      X.rows.map(function (r) {
        return '<tr><td>' + ui.pcell(r.p, { pos: 1, team: true }) + '</td><td class="ir-st">' + statusText(r, X.asOf) + '</td><td class="num">' + U.m(r.p.sal26) + '</td><td class="num ' + (r.after < 0 ? 'bad' : '') + '"><b>' + U.m(r.after) + '</b>' + (r.after < 0 ? ' over' : '') + '</td>' + (X.wi !== null ? '<td class="num">' + r.g + '</td>' : '') + '</tr>';
      }).join('') + '</tbody></table></div>';
    if (X.rows.length > 1) h += '<p class="small">Activating all ' + X.rows.length + ' leaves <b class="' + (X.all < 0 ? 'bad' : '') + '">' + U.m(X.all) + '</b> of space.</p>';
    // injured players in an Active or Bench spot (with nobody on IR there was no card at all, so nothing said they could go there)
    if (X.toIR.length && !(X.full && X.rows.length)) h += '<ul class="u-mts u-ul small">' + X.toIR.map(toIRLine).join('') + '</ul>';
    if (X.full && X.rows.length) {
      h += '<p class="small"><b>Roster:</b> ' + X.n + ' of ' + X.lim + ' Active + Bench spots are used, so activating anyone also means moving someone out. Cheapest to lose first: what a drop costs (his dynasty value plus the dead cap it leaves), then how often he starts.</p><ul class="small" style="margin:4px 0 0;padding-left:18px">';
      h += X.toIR.map(toIRLine).join('');
      X.low.forEach(function (o) {
        h += '<li>' + ui.plink(o.p) + ' (' + esc(o.p.ct) + ' ' + U.m(o.p.sal26) + (o.use !== null && o.of ? ', starts ' + o.use + ' of the ' + o.of + ' weeks left in the optimal lineup' : '') + '): a Minors slot (if Fantrax lets him) takes ' + U.m(o.minors) + ' off this season\'s cap; dropping him frees ' + U.m(o.drop) + (o.dead ? ' (' + U.m(o.dead) + ' stays as dead cap every remaining year)' : '') + '.</li>';
      });
      h += '</ul>';
    }
    return h + '</div>';
  };
  // the dashboard's to-do list: IR players who look healthy, and whether bringing them back fits
  DP.irTodo = function (team) {
    var X = DP.irCheck(team);
    return X.rows.filter(function (r) { return r.st !== 'out' && r.st !== 'none'; }).map(function (r) {
      return [r.after < 0 ? 'bad' : 'warn', '🩹', esc(r.p.n) + (r.st === 'healthy' ? ' is in an IR slot but not on the injury report' : ' is day-to-day in an IR slot') + ': activating him adds ' + U.m(r.add) + ' (space ' + U.m(r.after) + (r.after < 0 ? ', over the cap' : '') + ')', '#/team/' + encodeURIComponent(team)];
    });
  };
  // the Injuries page: every IR slot in the league
  DP.irLeagueHtml = function () {
    var E = DP.E, me = DP.state.team, rows = [];
    E.teams.forEach(function (t) { DP.irCheck(t).rows.forEach(function (r) { rows.push({ t: t, r: r }); }); });
    if (!rows.length) return '';
    var asOf = ((DP.research || {}).injuries || {}).updated || null;
    return '<details class="u-mb card flush fold"><summary><h2>IR slots around the league <span class="small muted">' + rows.length + ' player' + (rows.length === 1 ? '' : 's') + ' on IR</span></h2></summary><div class="hint">Every player in a Fantrax IR slot (off this season\'s cap) and what activating him would do to his team\'s cap space. "Not on the injury report" = not on Daily Faceoff\'s lists' + (asOf ? ' as of ' + esc(U.date(new Date(asOf + 'T12:00:00Z'))) : '') + '.</div><div class="u-pad u-padb tbl-wrap"><table class="t"><thead><tr><th>Team</th><th>Player</th><th>Status</th><th class="num">Salary</th><th class="num">Team space if activated</th></tr></thead><tbody>' +
      rows.sort(function (a, b) { return a.r.after - b.r.after; }).map(function (x) {
        return '<tr class="' + (x.t === me ? 'mine' : '') + '"><td>' + U.teamChip(x.t, { link: 1 }) + '</td><td>' + ui.pcell(x.r.p, { pos: 1 }) + '</td><td>' + statusText(x.r, asOf) + '</td><td class="num">' + U.m(x.r.p.sal26) + '</td><td class="num ' + (x.r.after < 0 ? 'bad' : '') + '">' + U.m(x.r.after) + '</td></tr>';
      }).join('') + '</tbody></table></div></details>';
  };

  // ------------------------------------------------------------ Trade deadline hub
  function countdown(d) {
    var ms = d - DP.E.now(); if (ms <= 0) return null;
    var dd = Math.floor(ms / 864e5), hh = Math.floor(ms % 864e5 / 36e5), mm = Math.floor(ms % 36e5 / 6e4);
    return { d: dd, h: hh, m: mm, text: (dd ? dd + ' day' + (dd === 1 ? '' : 's') + ' ' : '') + hh + ' hour' + (hh === 1 ? '' : 's') };
  }
  // what a player's 10% hometown discount would be worth at the 2027 auction, on the model's price (bid sets the term)
  DP.htdValue = function (p) {
    var E = DP.E, A = E.auctionPrice(p, 1); if (!A) return null;
    var pctOff = E.RULES.htdPct || 0, yrs = A.term || 1;
    return { price: A.mid, lo: A.lo, hi: A.hi, term: yrs, perYr: A.mid * pctOff, total: A.mid * pctOff * yrs };
  };
  // a contract that ends this season with no rights left: an RFA or ELC whose team can re-sign him (his first decision is
  // next summer and not the 27+ age rule) isn't a rental, even when the model's call is to let him walk (fifth HQ usability test)
  DP.pendingUFA = function (p) {
    if (!(p.yStatus && p.yStatus[1] === 'UFA' && p.ct !== 'MNR')) return false;
    var d = DP.E.nextDecision(p); return !(d && d.y === 1 && d.why !== 'age');
  };
  DP.pages.deadline = {
    title: 'Trade Deadline',
    render: function (el, hsh) {
      var E = DP.E, me = DP.state.team, TS = DP.teamSummary(), C = E.contention();
      var dl = E.RULES.tradeDeadline ? new Date(E.RULES.tradeDeadline) : null, cd = dl && !isNaN(dl) ? countdown(dl) : null;
      // shut: past the deadline with the season still on (no deal can be made); past: the deadline is behind us either way
      var shut = E.tradesClosed(), past = E.nextOnly(), P = function (r) { return past ? r.c.at(1) : { tier: r.c.tier, odds: r.c.champ, k: r.c.k[0] }; };
      var h = '<div class="page-head"><h1>' + ui.icon('deadline') + 'Trade Deadline</h1><p class="sub">' + (past ? 'What the deadline settled: who carries a hometown discount to the ' + DP.yr(1) + ' auction, and where every team stands for ' + DP.sy(1) + '.' : 'Who is buying, who is selling, the rentals on the market and what the hometown discount is worth.') + ' Status and odds come from the season sim; auction prices are the Offseason Planner\'s estimates.</p></div>';
      // on the last day: hours and minutes ("0 days 0 hours" at 11:30 PM said nothing)
      var cdBox = function (n, l) { return '<div><div class="cd-n num">' + n + '</div><div class="cd-l">' + l + '</div></div>'; };
      if (cd) h += '<div class="countdown">' + (cd.d ? cdBox(cd.d, cd.d === 1 ? 'day' : 'days') + cdBox(cd.h, cd.h === 1 ? 'hour' : 'hours') : cdBox(cd.h, cd.h === 1 ? 'hour' : 'hours') + cdBox(cd.m, cd.m === 1 ? 'minute' : 'minutes')) + '<div class="cd-t">until the deadline: <b>' + esc(E.deadlineText()) + '</b>. ' +
        'Trades made after it wait for the offseason, and a player traded after it brings his new team no hometown discount at the ' + DP.yr(1) + ' auction.</div></div>';
      else h += DP.deadlineNote ? DP.deadlineNote() : '<div class="callout warn">The trade deadline has passed.</div>';
      var mt = me && C[me] && !past ? C[me].tier : '';   // your own side of the market before everybody's
      if (me && DP.dealSearchUi && !shut) h += '<div class="u-mb card"><h2>Deals worth a call</h2>' + (mt ? '<p>' + U.teamChip(me, { b: 1 }) + ' ' + DP.tierBadge(me) + ' ' + DP.poPct(C[me].champ, 1) + ' title odds: <b>' + esc(DP.strategy(me).short) + '</b>. <a href="' + U.hash('team', me, { view: 'strat', at: 'tj-strat' }) + '">' + (mt === 'contender' ? 'Who to buy, and from whom' : mt === 'out' ? 'Who to sell, and to whom' : 'Who to buy or sell') + ' →</a></p>' : '') + '<p>The Trade Finder can search all ' + (E.teams.length - 1) + ' other teams for deals that are fair, fit both caps and help both sides' + (past ? '' : ', with your playoff odds after each') + '.</p><p><a class="btn" href="#/finder?mode=all">Search every team</a></p></div>';
      var mineCard = me ? '<div class="u-mt card flush"' + (past ? '' : ' data-fold="What each would cost you at the ' + DP.yr(1) + ' auction, and what the discount saves"') + '><h2>Your pending free agents</h2><div class="hint">' + (cd ? 'Keep them past the deadline and you pay 10% less than your winning bid at the ' + DP.yr(1) + ' auction. Trade one away and his new team gets that discount instead, if the deal is done before the deadline.' : 'The deadline has passed: a player you have held since then, and still hold when he becomes a free agent, costs you 10% less than your winning bid at the ' + DP.yr(1) + ' auction (the bid still sets the term). One picked up after the deadline doesn\'t qualify, and one traded away in the offseason gets no team the discount.') + '</div><div id="dl-mine" class="u-pad u-padb"></div></div>' : '';
      if (past) h += mineCard + '<div class="u-mt card flush"><h2>Where every team stands for ' + DP.sy(1) + '</h2><div class="hint">Title share = how the players already under contract for ' + DP.sy(1) + ' compare with the other teams\' (an even share is ' + U.pct(1 / E.teams.length, 1) + '; the auction and the draft still change it). Cap space is this season\'s; the <a href="#/offseason">Offseason Planner</a> has next season\'s.</div><div id="dl-teams" class="u-pad u-padb"></div></div>';
      else h += '<div class="card flush"><h2>Buyers and sellers</h2><div class="hint">Every team\'s status from its title odds (contender / bubble / not contending), cap space right now (and, under it, what is left once the IR players the projection has back this season are activated) and its three weakest categories in the projections for the rest of the season (rank of 14). Sellers\' chips = their best players on deals that end within two seasons; contenders are buying, and a bubble team has to pick a lane.</div><div id="dl-teams" class="u-pad u-padb"></div></div>';
      if (past) h += '<div class="u-mt card flush"><h2>The other teams\' pending free agents</h2><div class="hint">Contracts that end after this season with no re-sign rights: they go to the ' + DP.yr(1) + ' auction. "Hometown discount" = what his team saves there (10% of the model\'s price, every year of the term the price sets) if it has held him since the deadline and still does when he becomes a free agent; everyone else pays the full bid. RFAs and ELCs aren\'t here: their team can re-sign them.</div><div id="dl-rent" class="u-pad u-padb"></div></div>';
      else h += '<div class="u-mt card flush"><h2>Rentals: pending free agents on teams not contending</h2><div class="hint">Contracts that end after this season with no re-sign rights (he goes to the ' + DP.yr(1) + ' auction) on non-contenders, by projected ' + DP.sy(0) + ' WAR. RFAs and ELCs that end this season aren\'t here: their team can re-sign them, so a buyer gets those rights, not a rental. "Hometown discount" = what his team at season\'s end saves at the auction (10% of the model\'s price, every year of the term the price sets), if it holds him from the deadline on.</div><div id="dl-rent" class="u-pad u-padb"></div></div>';
      if (!past) h += mineCard;
      if (DP.pathCard && (!past || shut)) h += '<div class="u-mt card" id="dl-path" data-fold="Try every realistic addition against your title odds"></div>';
      el.innerHTML = h;
      if (U.qs('#dl-path', el)) DP.pathCard(U.qs('#dl-path', el), (hsh && hsh.q) || {});
      var weak = function (t) { return DP.weakCats(TS[t], 3).map(function (c) { return E.CATS[c].l; }); };
      var chips = function (t) {
        return E.rosters[t].filter(function (p) { return p.ct !== 'MNR' && p.r && p.yStatus && (p.yStatus[1] === 'UFA' || p.yStatus[2] === 'UFA'); }).sort(U.by(function (p) { return p.WAR; }, true)).slice(0, 2);
      };
      var rows = E.teams.map(function (t) { return { t: t, c: C[t], s: TS[t], sp: E.teamCap(t)[0].space, ir: E.capWithIR(t) }; });
      ui.table(U.qs('#dl-teams', el), {
        rows: rows, sort: 'champ', csv: 'deadline-buyers-sellers.csv', rowCls: function (r) { return r.t === me ? 'mine' : ''; },
        cols: [
          { k: 't', l: 'Team', v: function (r) { return U.teamName(r.t); }, f: function (r) { return U.teamChip(r.t, { link: 1, b: 1 }); } },
          { k: 'tier', l: past ? 'Window ' + DP.sy(1) : 'Title window', title: 'Contender / bubble / not contending, from ' + (past ? 'the projected title share' : 'the title odds') + ' (see Windows)', v: function (r) { return P(r).k; }, f: function (r) { var x = P(r).tier; return past ? '<span class="badge ' + (x === 'contender' ? 'good' : x === 'bubble' ? 'warn' : 'info') + '">' + esc(E.TIER[x]) + '</span>' : DP.tierBadge(r.t); } },
          { k: 'champ', ph: 1, l: past ? 'Title share' : 'Title', cls: 'num', v: function (r) { return P(r).odds; }, f: function (r) { return DP.poPct(P(r).odds, 1); } },
          past ? null : { k: 'po', l: 'Playoffs', cls: 'num', v: function (r) { return r.c.po; }, f: function (r) { return DP.poPct(r.c.po); } },
          { k: 'sp', ph: 1, l: 'Cap space', cls: 'num', v: function (r) { return r.sp; }, f: function (r) { return '<span class="' + (r.sp < 1 ? 'bad' : '') + '">' + U.m(r.sp) + '</span>' + DP.irBackNote(r.ir); } },
          past ? null : { k: 'weak', l: 'Weakest cats', v: null, f: function (r) { return '<span class="small">' + weak(r.t).map(esc).join(', ') + '</span>'; } },
          past ? null : { k: 'chips', l: 'Sellers\' chips', cls: 'cw-l', title: 'A non-contender\'s two best players whose deals end within two seasons (then UFA), with projected ' + DP.sy(0) + ' WAR', v: null, f: function (r) { return r.c.tier === 'out' ? '<span class="small">' + chips(r.t).map(function (p) { return ui.plink(p) + ui.injBadge(p) + ' <span class="faint">' + U.fmt(p.WAR, 1) + ' WAR</span>'; }).join(', ') + '</span>' : '<span class="faint small">' + (r.c.tier === 'contender' ? 'buying' : 'pick a lane') + '</span>'; } },
          { k: 'go', l: '', v: null, f: function (r) { return r.t === me ? '' : '<a class="btn sm" href="' + U.hash('trade', null, { t: me ? me + ',' + r.t : r.t }) + '" aria-label="' + (E.tradesClosed() ? 'Plan an offseason trade with ' : 'Build a trade with ') + esc(U.teamName(r.t)) + '">' + (E.tradesClosed() ? 'Plan an offseason trade' : 'Build a trade') + '</a>'; }, csv: false }
        ].filter(Boolean)
      });
      var rent = E.P.filter(function (p) { return p.gm && p.r && DP.pendingUFA(p) && C[p.gm] && (past ? p.gm !== me : C[p.gm].tier === 'out'); }).sort(U.by(function (p) { return p.WAR; }, true)).slice(0, 40);
      var contenders = E.teams.filter(function (t) { return C[t].tier !== 'out'; });
      var htdCols = function (extra) {
        return [
          { k: 'n', l: 'Player', v: function (p) { return p.n; }, f: function (p) { return ui.pcell(p, { pos: 1 }); } },
          { k: 'gm', ph: 1, l: 'Owner', v: function (p) { return p.gm; }, f: function (p) { return U.teamLabel(p.gm); } },
          { k: 'sal', l: 'Salary', cls: 'num', v: function (p) { return p.sal26; }, f: function (p) { return U.m(p.sal26); } },
          { k: 'war', ph: 1, l: 'WAR ' + DP.sy(0).slice(2), cls: 'num', v: function (p) { return p.WAR; }, f: function (p) { return ui.warCell(p.WAR, p); }, title: 'Projected ' + DP.sy(0) + ' WAR (model)' },
          { k: 'price', ph: 1, l: DP.yr(1) + ' price', cls: 'num', v: function (p) { var x = DP.htdValue(p); return x ? x.price : null; }, f: function (p) { var x = DP.htdValue(p); return x ? U.m(x.price, 1) + ' <span class="faint small">' + x.term + 'y</span>' : '–'; }, title: 'Model estimate of his ' + DP.yr(1) + ' auction price (middle) and the term that price sets' },
          { k: 'htd', ph: 1, l: 'Hometown discount', cls: 'num', v: function (p) { var x = DP.htdValue(p); return x ? x.total : null; }, f: function (p) { var x = DP.htdValue(p); return x ? '<b>' + U.m(x.total, 2) + '</b>' + (x.term > 1 ? ' <span class="faint small">' + U.m(x.perYr, 2) + '/yr × ' + x.term + '</span>' : '') : '–'; } }
        ].concat(extra || []);
      };
      // buyers with the cap room for him: a column only when it differs between rentals (it read 9 on all 40, since every
      // rental fit the tightest buyer. HQ usability test); otherwise one line under the table
      var fitN = function (p) { return contenders.filter(function (t) { return E.teamCap(t)[0].space >= p.sal26; }).length; };
      var fitAll = !past && rent.length && rent.every(function (p) { return fitN(p) === contenders.length; });
      var fitCol = fitAll || past ? [] : [{ k: 'fit', l: 'Contenders with room', cls: 'num', v: fitN, title: 'Contending or bubble teams with at least his salary in cap space right now' }];
      ui.table(U.qs('#dl-rent', el), {
        rows: rent, page: 20, phPage: 8, sort: past ? 'price' : 'war', csv: 'deadline-rentals.csv', empty: past ? 'No pending free agents on the other teams.' : 'No pending free agents on non-contending teams.',
        cols: htdCols(fitCol.concat(past ? [] : [
          { k: 'go', l: '', v: null, csv: false, f: function (p) { return '<a class="btn sm" href="' + U.hash('finder', null, { mode: 'get', p: p.id }) + '">What would it take?</a>'; } }]))
      });
      if (fitAll) U.qs('#dl-rent', el).insertAdjacentHTML('afterend', '<p class="u-pad u-padb small muted">Every rental here fits under the cap of all ' + contenders.length + ' contending or bubble teams right now.</p>');
      if (me) {
        var mine = E.rosters[me].filter(function (p) { return p.r && DP.pendingUFA(p); }).sort(U.by(function (p) { return p.WAR; }, true));
        ui.table(U.qs('#dl-mine', el), { rows: mine, sort: 'htd', empty: 'None of your players\' contracts end after this season.', cols: htdCols().filter(function (c) { return c.k !== 'gm'; }) });
      }
    }
  };
  // ------------------------------------------------------------ Playoff picture
  // What can still be ruled in or out for sure, from the official standings: every team has 15 category decisions left
  // per regular-season week; points = W + T/2. Out: at least 8 others already have more points than this team can reach
  // and it can't catch its division leader. In: so few teams can still reach its points that it can't miss.
  // DP.missAbove(t): the fewest others that must finish above a team for it to miss. With division winners as top seeds,
  // a team that doesn't win its division always has that division's winner above it; a winner of another division can
  // only be below it if that whole division is, so with two divisions of 7 and 8 places a team misses only when 8 others
  // finish above it, the same as with no divisions (eighth usability test: it used 6, so "clinch on its own" read ~18
  // points too high and "clinched" came late).
  // Why title odds can trail a team's place in the standings (eighth HQ usability test: a first-place team, 3rd in title
  // odds, found the reason nowhere). The standings only set the seeds; the title is three one-week matchups, decided by
  // the rosters' strength in those weeks. Playoff-week strength = all-play: expected categories a week against every
  // other team's projected optimal lineup (E.baseline, rosters as they are today), averaged over the playoff weeks.
  DP.poStrength = function () {
    var E = DP.E, past = E.poWeeks(), nP = Object.keys(past).length; if (DP._poS && DP._poS.v === E.version && DP._poS.n === nP) return DP._poS.r;
    var wks = ((DP.meta.playoffs || {}).weeks || [25, 26, 27]).map(function (n) { return n - 1; }).filter(function (wi) { return wi < E.NW && !past[wi]; });   // the ones still to play
    var ap = {}, rank = {}, inn = E.poSeeds() ? E.teams.filter(function (t) { return !E.poOut(t); }) : E.teams;   // once the seeds are settled, only the teams still in it count
    E.teams.forEach(function (t) {
      var s = 0, n = 0;
      wks.forEach(function (wi) { var A = E.baseline[t][wi]; if (A) E.teams.forEach(function (u) { if (u !== t && E.baseline[u][wi]) { s += E.sum(E.matchupProbs(A, E.baseline[u][wi]).map(function (x) { return x.w + x.t / 2; })); n++; } }); });
      ap[t] = n ? s / n : null;
    });
    E.teams.forEach(function (t) { rank[t] = 1 + inn.filter(function (u) { return ap[u] > ap[t]; }).length; });
    DP._poS = { v: E.version, n: nP, r: { ap: ap, rank: rank, wks: wks, inn: inn } };
    return DP._poS.r;
  };
  DP.titleWhy = function (t, sim) {
    var E = DP.E, by = {}; sim.forEach(function (r) { by[r.t] = r; });
    var r = by[t]; if (!r || r.po < 0.5 || !E.baseline[t]) return '';
    var sd = E.poSeeds(), S = DP.poStrength(); if (S.ap[t] === null || !S.wks.length || (sd && !r.champ)) return '';
    var tr = 1 + sim.filter(function (x) { return x.champ > r.champ; }).length, sr = 1 + sim.filter(function (x) { return x.avgSeed < r.avgSeed; }).length;
    var fav = sim.slice().sort(function (a, b) { return b.champ - a.champ; })[0].t;
    var top = S.inn.slice().sort(function (a, b) { return S.ap[b] - S.ap[a]; }).slice(0, 3);
    // a final against the favorite only when the two can still meet there (the seeds are settled: opp counts who meets whom)
    var wF = S.wks[S.wks.length - 1], lastR = (r.opp || [])[((DP.meta.playoffs || {}).weeks || [25, 26, 27]).length - 1], meet = !sd || !!(lastR && lastR[fav]);
    var h2h = fav !== t && meet && E.baseline[fav][wF] ? DP.weekSim(t, fav, E.baseline[t][wF], E.baseline[fav][wF], wF + 1) : null;
    var nw = ['', 'one', 'two', 'three', 'four'][S.wks.length] || S.wks.length;
    return 'Title odds ' + U.ord(tr) + ' (' + DP.poPct(r.champ, 1) + ') ' + (sd ? 'from the ' + U.ord(sd.indexOf(t) + 1) + ' seed, with ' + nw + ' one-week matchup' + (S.wks.length === 1 ? '' : 's') + ' left to win. '
      : 'with the ' + (sr === 1 ? 'best' : U.ord(sr) + '-best') + ' average seed (' + U.fmt(r.avgSeed, 1) + '): the standings only set the seeds, and the title is ' + nw + ' one-week matchup' + (S.wks.length === 1 ? '' : 's') + '. ') +
      'In the playoff weeks ' + (t === (DP.state || {}).team ? 'your' : esc(U.teamName(t)) + '\'s') + ' roster as it stands projects <b>' + U.ord(S.rank[t]) + ' of ' + (sd ? 'the ' + S.inn.length + ' still in' : S.inn.length) + '</b> (' + U.fmt(S.ap[t], 1) + ' of ' + E.NC + ' categories a week against the average team; strongest: ' +
      top.map(function (u) { return esc(U.teamName(u)) + ' ' + U.fmt(S.ap[u], 1); }).join(', ') + ').' +
      (h2h ? ' A final against ' + esc(U.teamName(fav)) + ', the title favorite: ' + U.odds(h2h.win) + ' to win (both best lineups, week ' + (wF + 1) + ').' : t === fav ? ' That makes it the title favorite.' : '');
  };
  DP.missAbove = function (t, divs, nPO) {
    var keys = Object.keys(divs || {}); if (!(DP.meta.playoffs || {}).divisionWinnersTopSeeds || !keys.length || !divs[t]) return nPO;
    var size = {}; keys.forEach(function (u) { size[divs[u]] = (size[divs[u]] || 0) + 1; });
    var others = Object.keys(size).filter(function (d) { return d !== divs[t]; }).map(function (d) { return size[d] - 1; }).sort(function (a, b) { return b - a; });
    var atLarge = nPO - Object.keys(size).length, room = size[divs[t]] - 2;   // at-large places, own division's non-winners above it
    for (var k = 0; k <= others.length; k++) {   // k other division winners above it too, with their divisions' teams
      if (room >= atLarge) return Math.min(nPO, 1 + k + atLarge);
      room += others[k] || 0;
    }
    return nPO;
  };
  // Exact "settled" tests over the remaining schedule (ninth data audit: taking each rival's best case on its own misses
  // that two rivals who still meet must split that matchup's 15 categories). Points in half-categories (W x 2 + T), so a
  // matchup hands out 30 and any split of them is a real W-L-T result. Each test is a max flow: matchups -> teams -> sink.
  function maxFlow(nNodes, edges, src, snk) {   // edges [from, to, cap]; Edmonds-Karp on a small graph
    var adj = []; for (var i = 0; i < nNodes; i++) adj.push([]);
    var to = [], cap = [];
    edges.forEach(function (e) { adj[e[0]].push(to.length); to.push(e[1]); cap.push(e[2]); adj[e[1]].push(to.length); to.push(e[0]); cap.push(0); });
    var flow = 0;
    for (;;) {
      var prev = new Array(nNodes).fill(-1), q = [src]; prev[src] = -2;
      for (var h = 0; h < q.length && prev[snk] === -1; h++) adj[q[h]].forEach(function (k) { if (cap[k] > 0 && prev[to[k]] === -1) { prev[to[k]] = k; q.push(to[k]); } });
      if (prev[snk] === -1) return flow;
      var f = Infinity, v = snk; while (v !== src) { var k = prev[v]; f = Math.min(f, cap[k]); v = to[k ^ 1]; }
      v = snk; while (v !== src) { k = prev[v]; cap[k] -= f; cap[k ^ 1] += f; v = to[k ^ 1]; }
      flow += f;
    }
  }
  // games: [[a, b]] left among the other teams (team indexes). cap[u] (half-points a team may still gain), or need[u]
  // (half-points it must still gain); null = no limit / no need. fits(): can every capped team stay within its cap with
  // every game fully played? reach(): can every team with a need meet it?
  function poFits(games, cap) {
    var ed = [], nG = games.length, nT = cap.length, S = nG + nT, T = S + 1, tot = 0;
    games.forEach(function (g, i) {
      if (cap[g[0]] === null || cap[g[1]] === null) return;   // a team with no limit takes the whole matchup
      ed.push([S, i, 30], [i, nG + g[0], 30], [i, nG + g[1], 30]); tot += 30;
    });
    for (var u = 0; u < nT; u++) { if (cap[u] !== null && cap[u] < 0) return false; if (cap[u] !== null) ed.push([nG + u, T, cap[u]]); }
    return maxFlow(nG + nT + 2, ed, S, T) === tot;
  }
  function poReach(games, need) {
    var ed = [], nG = games.length, nT = need.length, S = nG + nT, T = S + 1, tot = 0;
    games.forEach(function (g, i) {
      if (!need[g[0]] && !need[g[1]]) return;
      ed.push([S, i, 30]); if (need[g[0]]) ed.push([i, nG + g[0], 30]); if (need[g[1]]) ed.push([i, nG + g[1], 30]);
    });
    for (var u = 0; u < nT; u++) if (need[u] > 0) { ed.push([nG + u, T, need[u]]); tot += need[u]; }
    return maxFlow(nG + nT + 2, ed, S, T) === tot;
  }
  function combos(arr, k, fn) {   // calls fn(subset) for each k-subset until fn returns true; false after MAX tries
    var MAX = 4000, n = 0, pick = [];
    var rec = function (i) {
      if (pick.length === k) { n++; return fn(pick.slice()) || n > MAX; }
      for (var j = i; j <= arr.length - (k - pick.length); j++) { pick.push(arr[j]); if (rec(j + 1)) return true; pick.pop(); }
      return false;
    };
    if (k <= 0) return fn([]);
    var r = rec(0); return r && n > MAX ? null : r;   // null: too many to try (the answer stays "alive")
  }
  // st for team x by the exact tests: 'out' when every way the season can end has at least nPO others above it and a
  // division rival above it; 'in' when no way has `miss` others at or above it. null = not settled.
  DP.poExact = function (x, pts2, games, divs, nPO, miss) {
    var teams = DP.E.teams, xi = teams.indexOf(x), nT = teams.length, others = [];
    for (var i = 0; i < nT; i++) if (i !== xi) others.push(i);
    var mine = games.filter(function (g) { return g[0] === xi || g[1] === xi; }), rest = games.filter(function (g) { return g[0] !== xi && g[1] !== xi; });
    var left = function (u) { return 30 * games.filter(function (g) { return (g[0] === u || g[1] === u) && g[0] !== xi && g[1] !== xi; }).length; };
    // out: x wins all its games (its best); can at most nPO - 1 others finish strictly above it, or can it win its division?
    var mx = pts2[xi] + 30 * mine.length;
    var capFor = function (free) { return teams.map(function (t, u) { return u === xi || free.indexOf(u) >= 0 ? null : mx - pts2[u]; }); };
    var forced = others.filter(function (u) { return pts2[u] > mx; }), cand = others.filter(function (u) { return pts2[u] <= mx && pts2[u] + left(u) > mx; });
    var k = nPO - 1 - forced.length, alive = null;
    if (k >= 0) {
      if (cand.length <= k) alive = true;
      else {
        var byPts = cand.slice().sort(function (a, b) { return pts2[b] - pts2[a]; });
        alive = poFits(rest, capFor(forced.concat(byPts.slice(0, k)))) || combos(cand, k, function (sub) { return poFits(rest, capFor(forced.concat(sub))); });
      }
    } else alive = false;
    var dRiv = divs[x] ? others.filter(function (u) { return divs[teams[u]] === divs[x]; }) : [];
    var divPossible = !divs[x] ? false : poFits(rest, teams.map(function (t, u) { return dRiv.indexOf(u) >= 0 ? mx - pts2[u] : null; }));
    if (alive === false && !divPossible) return 'out';
    // in: x loses all its games (its worst); can `miss` others reach its points?
    var base = teams.map(function (t, u) { return pts2[u] + 30 * mine.filter(function (g) { return g[0] === u || g[1] === u; }).length; });
    var able = others.filter(function (u) { return base[u] + left(u) >= pts2[xi]; });
    if (able.length < miss) return 'in';
    var needFor = function (sub) { return teams.map(function (t, u) { return sub.indexOf(u) >= 0 ? Math.max(0, pts2[xi] - base[u]) : 0; }); };
    var top = able.slice().sort(function (a, b) { return (base[b] + left(b)) - (base[a] + left(a)); });
    if (poReach(rest, needFor(top.slice(0, miss)))) return null;
    var pass = combos(able, miss, function (sub) { return poReach(rest, needFor(sub)); });
    return pass === false ? 'in' : null;
  };
  DP.playoffMath = function () {
    var E = DP.E, act = E.actual(); if (!act || act.odd) return null;
    var left = Math.max(0, E.REG_WEEKS - act.done) * E.NC, divs = (DP.league.fantrax || {}).divisions || {}, nPO = (DP.meta.playoffs || {}).teams || 8;
    var divSeeds = (DP.meta.playoffs || {}).divisionWinnersTopSeeds && Object.keys(divs).length ? 2 : 0;
    var pts = {}; E.teams.forEach(function (t) { var r = act.rec[t] || { W: 0, T: 0 }; pts[t] = r.W + r.T / 2; });
    var pts2 = E.teams.map(function (t) { return Math.round(2 * pts[t]); }), ix = {}; E.teams.forEach(function (t, i) { ix[t] = i; });
    var games = DP.meta.h2h.filter(function (g) { return g[0] > act.done && g[0] <= E.REG_WEEKS && ix[g[1]] !== undefined && ix[g[2]] !== undefined; }).map(function (g) { return [ix[g[1]], ix[g[2]]]; });
    var out = {}, settled = left === 0 ? E.poSeeds() : null;
    E.teams.forEach(function (t) {
      var miss = DP.missAbove(t, divs, nPO);
      var mx = pts[t] + left, others = E.teams.filter(function (u) { return u !== t; });
      var ahead = others.filter(function (u) { return pts[u] > mx; }).length;
      var canCatch = others.filter(function (u) { return pts[u] + left >= pts[t]; }).length;
      var rivals = others.filter(function (u) { return divs[u] && divs[u] === divs[t]; });
      var divOut = !divs[t] || rivals.some(function (u) { return pts[u] > mx; });
      var divIn = !!divs[t] && rivals.every(function (u) { return pts[u] + left < pts[t]; });
      // a clinched division title is a top seed, so a playoff place too
      var st = ahead >= nPO && divOut ? 'out' : canCatch <= miss - 1 || (divSeeds && divIn) ? 'in' : 'alive';
      if (st === 'alive' && left > 0) st = DP.poExact(t, pts2, games, divs, nPO, miss) || 'alive';
      if (settled) st = settled.indexOf(t) < nPO ? 'in' : 'out';   // the regular season is over: level teams are placed by the seeds
      // points still needed to be sure of a playoff place on points alone: pass the miss-th best possible finish among the
      // others (the 8th: at most 7 can then reach it)
      var maxes = others.map(function (u) { return pts[u] + left; }).sort(function (a, b) { return b - a; });
      out[t] = { pts: pts[t], max: mx, st: st, div: divIn ? 'clinched' : null, need: Math.max(0, maxes[miss - 1] - pts[t] + 0.5), left: left };
    });
    return out;
  };
  // this week's stakes: each matchup of the first unplayed week, with both teams' playoff and title odds if they win or
  // lose it (the result set either way in every simulated season, as the Scenario Builder and the Draft Race do) and the chance to win it (live odds while the week is being played)
  DP.overText = function (pw, tie) { return tie > 0.5 ? 'level' : pw > 0.5 ? 'won' : 'lost'; };   // a week nobody has a game left in (DP.liveOver)
  DP.stakes = function (sim, week) {
    var by = {}; sim.forEach(function (r) { by[r.t] = r; });
    var any = sim.filter(function (r) { return r.stakes; })[0]; if (!any) return null;
    var key = week && any.stakesNext && week === any.stakesNext.wk + 1 ? 'stakesNext' : 'stakes';
    if (week && week !== any[key].wk + 1) return null;
    var n = any[key].wk + 1, sc = DP.league.score, live = sc && sc.week === n && sc.teams && DP.liveOdds;   // a week that is over counts too, until the standings have it: its odds are its result
    var side = function (t, o, k) {
      var x = by[t][key]; if (!x) return null;
      // the plain chance to win, as Live and the Dashboard show it (a tie is neither; fourth HQ usability test)
      var pw = live && o ? (k === 0 ? o.win : o.loss) : x.pW;
      // winning never costs a team: where the few seasons behind an odds make a loss look better than a win (title odds of
      // 11.4% and 10.7%), both get their average, and the page shows no difference
      var pair = function (w, l) { var a = x.pW, b = typeof x.pL === 'number' ? x.pL : 1 - x.pW, m = (a * w + b * l) / ((a + b) || 1); return w >= l ? [w, l] : [m, m]; }, P = pair(x.poW, x.poL), C = pair(x.chW, x.chL);
      return { t: t, pw: pw, over: live && DP.liveOver(o) ? DP.overText(pw, o.tie) : null, po: by[t].po, poLive: live && o ? DP.liveMix(x, by[t].po, pw, k === 0 ? o.loss : o.win, o.tie) : null, poW: P[0], poL: P[1], sw: P[0] - P[1], chW: C[0], chL: C[1] };
    };
    var games = DP.E.weekGames(n).map(function (m) {
      var o = live ? DP.liveOdds(m[1], m[2]) : null, A = side(m[1], o, 0), B = side(m[2], o, 1);
      // what's riding on it (playoff swings + title swings x3), times how open it still is (1 at 50/50, 0 when decided)
      if (!A || !B) return null;
      var tie = Math.max(0, 1 - A.pw - B.pw), ah = A.pw + tie / 2;
      return { a: A, b: B, tie: tie, stake: Math.abs(A.sw) + Math.abs(B.sw) + 3 * (Math.abs(A.chW - A.chL) + Math.abs(B.chW - B.chL)), open: 4 * ah * (1 - ah) };
    }).filter(Boolean);
    games.forEach(function (g) { g.sw = g.stake * Math.max(0, Math.min(1, g.open)); });
    games.sort(function (x, y) { return y.sw - x.sw || y.stake - x.stake; });
    return { n: n, live: !!live, final: !!(live && sc.final), games: games };
  };
  // Playoff odds with the week in progress read from its live score. The season sim plays that week out from its
  // whole-week projection (the nightly one, not the score so far), so mid-week its odds miss how the matchup stands (seventh HQ usability test: the Hub said 36%
  // while the stakes table's 12% to win x 49% + 84% to lose x 30% made 33%). This weights the sim's odds if they win, tie
  // (halfway) or lose the week by the Live Scoreboard's chances; the other matchups stay as projected. At the sim's own
  // chances it gives back the sim's playoff odds exactly: the small rest (losing also says it was a season where the team is
  // weaker, which the odds after a set result don't count) fades out as the week is decided.
  // x = a team's stakes row with its playoff odds (po); null when the sim has no tie count (data/sim.js before 2026-12-19).
  DP.liveMix = function (x, po, pw, pl, pt) {
    if (!x || typeof x.pL !== 'number') return null;
    var mix = function (w, l, t) { return w * x.poW + l * x.poL + t * (x.poW + x.poL) / 2; };
    var open = Math.min(1, x.pW > 0 ? pw / x.pW : 1, x.pL > 0 ? pl / x.pL : 1);
    return Math.max(0, Math.min(1, mix(pw, pl, pt) + open * (po - mix(x.pW, x.pL, Math.max(0, 1 - x.pW - x.pL)))));
  };
  // said wherever the season odds are shown while a week is being played (they play it out from the nightly whole-week projection)
  // a week's win chance with both teams' best lineups: the Weekly Preview's number (3,000 simulated weeks, seeded by the
  // week and the game's place in it), shared so Opponent Scouting and Pickups can show it beside their own (their
  // lineup as set in Fantrax), instead of five pages giving five numbers with the reason in the fine print (seventh HQ
  // usability test: 76, 77, 75, 83 and 82% for one matchup)
  DP.bestWeekSim = function (A, B, w, gi) { return DP.E.simWeek(A, B, DP.WEEK_SIMS, w * 97 + gi); };
  // teams a and b (lineups A and B) simulated for week w with the same 3,000 seeded weeks as DP.bestOdds, in the schedule's
  // order: every page that simulates a matchup goes through here, so the same two lineups read the same chance everywhere,
  // from either side (one week-14 matchup was 38% on the Preview, 40% on the Matchup page, and another 32% and 29% in one
  // box on Opponent Scouting: each page drew its own weeks), and changing one player moves it by his effect, not the draw
  DP.WEEK_SIMS = 3000;
  DP.weekSim = function (a, b, A, B, w) {
    var gs = DP.E.weekGames(w), gi = -1, flip = false;
    gs.forEach(function (g, i) { if ((g[1] === a && g[2] === b) || (g[1] === b && g[2] === a)) { gi = i; flip = g[1] === b; } });
    if (gi < 0) flip = b < a;   // not on the schedule (a what-if, a playoff week): by team code
    if (!flip) return DP.bestWeekSim(A, B, w, gi);
    var mc = DP.bestWeekSim(B, A, w, gi), dist = {};
    Object.keys(mc.dist).forEach(function (k) { dist[k.split('-').reverse().join('-')] = mc.dist[k]; });
    return { win: mc.loss, loss: mc.win, tie: mc.tie, dist: dist };
  };
  var BO = {};
  DP.bestOdds = function (wi, team) {
    var E = DP.E, w = wi + 1, gs = DP.E.weekGames(w), gi = -1;
    gs.forEach(function (g, i) { if (gi < 0 && (g[1] === team || g[2] === team)) gi = i; });
    if (gi < 0) return null;
    var g = gs[gi], ck = E.version + '|' + w + '|' + gi;   // kept while the data stands: the Season Grid asks for every week left
    // a week still open: the baseline is that same best lineup with the injured benched, already worked out
    var lu = function (t) { var b = wi >= E.openFrom() && E.baseline[t] && E.baseline[t][wi]; return b || E.teamWeek(E.rosters[t], wi, { injuries: true }); };
    var mc = BO[ck] || (BO[ck] = DP.bestWeekSim(lu(g[1]), lu(g[2]), w, gi));
    return g[1] === team ? { win: mc.win, loss: mc.loss, tie: mc.tie } : { win: mc.loss, loss: mc.win, tie: mc.tie };
  };
  DP.bestOddsNote = 'Both teams\' best lineups, as on the Weekly Matchup page. The Pickup Planner pits your lineup against the one they have set in Fantrax.';
  DP.midWeekNote = function () {
    var E = DP.E, sc = DP.league.score, act = E.actual(), w = sc && E.weeks[sc.week - 1];
    if (DP.liveRound()) return U.wk(w) + ' is ' + (sc.final ? 'over' : 'in progress') + ': these odds start from its score so far and play out what is left.';
    if (!w || w.po || !sc.teams || !act || sc.week !== act.done + 1) return '';   // (a round that is over: its results are in the odds)
    var play = 'these odds play the whole week from last night\'s projection, not the score so far.';
    return sc.final ? 'Week ' + sc.week + ' is over but not in the standings yet: these odds still play it from last night\'s projection. The Playoff Race page also shows each team\'s odds with its result.'
      : 'Week ' + sc.week + ' is in progress: ' + play + ' The Playoff Race page also shows each team\'s odds with the live score.';
  };
  // one team's playoff odds with its live matchup: {po, live, pw, wk} or null (no week in progress / no live odds yet)
  DP.poLive = function (t, sim) {
    var E = DP.E, sc = DP.league.score; sim = sim || (E._bsim && E._bsim.v === E.version ? E._bsim.res : null);
    var r = sim && sim.filter(function (x) { return x.t === t; })[0], x = r && r.stakes;
    if (!x || !sc || sc.week !== x.wk + 1 || !sc.teams || !DP.liveOdds) return null;
    var m = DP.E.weekGames(sc.week).filter(function (g) { return (g[1] === t || g[2] === t); })[0], o = m && DP.liveOdds(m[1], m[2]);
    if (!o) return null;
    var a = m[1] === t, pw = a ? o.win : o.loss, pl = a ? o.loss : o.win, live = DP.liveMix(x, r.po, pw, pl, o.tie);
    return live === null ? null : { po: r.po, live: live, pw: pw, wk: sc.week };
  };
  // where a team's season stands once the playoff seeds are settled (null before): {seed, made, out, champ, over, k + rd: index and name of
  // the round it lost in, by, sc: [its, their] categories, short, text}. The home page, the Team Hub and What needs me today
  // read it, so none of them sends a team that is out to set a lineup
  DP.poStatus = function (t) {
    var E = DP.E, s = E.poSeeds(); if (!s || !t || s.indexOf(t) < 0) return null;
    var PO = DP.meta.playoffs || {}, nPO = PO.teams || 8, wks = (PO.weeks || [25, 26, 27]).map(function (n) { return n - 1; }), past = E.poWeeks();
    var o = { seed: s.indexOf(t) + 1, champ: E.champion() === t, over: E.seasonOver() }; o.made = o.seed <= nPO; o.out = !o.made;
    wks.forEach(function (wi, k) {
      var m = past[wi] && (E.poPairs(wi) || []).filter(function (x) { return x[0] === t || x[1] === t; })[0]; if (!m) return;
      var w = E.poWinner(m[0], m[1], wi), sc = E.poScore(m[0], m[1], wi);
      if (w !== t) { o.out = true; o.k = k; o.rd = k === wks.length - 1 ? 'the final' : 'round ' + (k + 1); o.by = w; o.sc = m[0] === t ? sc : [sc[1], sc[0]]; }
    });
    o.short = o.champ ? 'Champions' : !o.made ? 'Missed' : o.out ? 'Out in ' + o.rd : 'Still in';
    o.text = o.champ ? 'won the title, from the ' + U.ord(o.seed) + ' seed' : !o.made ? 'finished ' + U.ord(o.seed) + ' and missed the playoffs' : o.out ? 'went out in ' + o.rd + ' against ' + U.teamName(o.by) + ' (' + o.sc[0] + '-' + o.sc[1] + ' in categories' + (o.sc[0] === o.sc[1] ? '; the higher seed goes through' : '') + ')' : 'is in the playoffs as the ' + U.ord(o.seed) + ' seed';
    return o;
  };
  // the bracket once its seeds are settled: every matchup that is known, with its score when it has been played and the
  // simulation's chance to win it when it hasn't; "?" where the pair depends on a matchup still to come
  function realBracket(seeds, by, wks, me) {
    var E = DP.E, nPO = (DP.meta.playoffs || {}).teams || 8, keys = ['r2', 'fin', 'champ'], ch = E.champion(), past = E.poWeeks(), sc0 = DP.league.score, last = wks[wks.length - 1];
    // the round being played: the live odds, as Live and the home page show them; level goes to the higher seed. The season
    // simulation only knows the nightly projection, so it said 52% while Live said 82%
    var lv = function (m, wi) {
      if (past[wi] || !sc0 || sc0.final || !sc0.teams || sc0.week !== wi + 1 || !DP.liveOdds) return null;
      var o = DP.liveOdds(m[0], m[1]); return o ? [1 - o.loss, o.loss] : null;
    };
    var line = function (t, wi, k, sc, j, win, L) {
      var tx = L ? '<span class="num small muted" title="chance to go through, with the score so far (level goes to the higher seed)">' + U.odds(L[j]) + '</span>' : sc ? '<b class="num' + (win === t ? ' good' : '') + '" title="categories won">' + sc[j] + '</b>' : '<span class="num small muted" title="chance to win this matchup">' + U.odds(by[t][keys[k]]) + '</span>';
      return '<div class="bt' + (t === me ? ' mine' : '') + '"><span class="sd">' + (seeds.indexOf(t) + 1) + '</span>' + (win === t ? '<b>' + U.teamChip(t, { link: 1 }) + '</b>' : U.teamChip(t, { link: 1 })) + tx + '</div>';
    };
    var fin = null, b = '<div class="bracket">' + wks.map(function (wi, k) {
      var pr = E.poPairs(wi), n = Math.max(1, nPO / Math.pow(2, k + 1)), played = !!past[wi], h = '<div class="bcol"><div class="bh">' + (k === wks.length - 1 ? 'Final' : 'Round ' + (k + 1)) + ' · week ' + (wi + 1) + (played ? ' · final score' : wi === E.nowWeek() ? ' · being played' : '') + '</div>';
      if (!pr) { for (var q = 0; q < n; q++) h += '<div class="bm"><div class="bt muted small">Set by round ' + k + '</div></div>'; return h + '</div>'; }
      return h + pr.map(function (m) {
        var sc = played ? E.poScore(m[0], m[1], wi) : null, w = played ? E.poWinner(m[0], m[1], wi) : null, L = lv(m, wi);
        if (L && wi === last) { fin = {}; fin[m[0]] = L[0]; fin[m[1]] = L[1]; }
        return '<div class="bm">' + line(m[0], wi, k, sc, 0, w, L) + line(m[1], wi, k, sc, 1, w, L) + '</div>';
      }).join('') + '</div>';
    }).join('');
    var tOdds = function (t) { return fin ? fin[t] || 0 : by[t].champ; };
    var favs = E.teams.filter(function (t) { return tOdds(t) > 0; }).sort(function (x, y) { return tOdds(y) - tOdds(x); }).slice(0, 3);
    b += '<div class="bcol"><div class="bh">' + (ch ? 'Champion' : 'Title odds') + '</div><div class="bm champ">' + (ch ? [ch] : favs).map(function (t) { return '<div class="bt' + (t === me ? ' mine' : '') + '">' + U.teamChip(t, { link: 1 }) + (ch ? '' : '<span class="num small muted" title="title odds">' + DP.poPct(tOdds(t)) + '</span>') + '</div>'; }).join('') + '</div></div></div>';
    var S = DP.poStatus(me), tx = !S ? '' : S.champ || S.out ? '<b>' + esc(U.teamName(me)) + '</b> ' + esc(S.text) + '.' : DP.titleWhy(me, E.teams.map(function (t) { return by[t]; }));
    return b + (tx ? '<div class="u-mts callout small"><b>' + U.teamBadge(me) + ' Your ' + (S.champ || S.out ? 'season' : 'path') + '</b><p style="margin:4px 0">' + tx + '</p></div>' : '');
  }
  DP.pages.playoffs = {
    title: 'Playoff Picture',
    render: function (el, hsh) {
      var E = DP.E, me = DP.state.team, act = E.actual(), M = DP.playoffMath(), divs = (DP.league.fantrax || {}).divisions || {};
      var PO = DP.meta.playoffs || {}, wks = (PO.weeks || [25, 26, 27]).map(function (n) { return n - 1; });
      // once the regular season is in the standings the bracket is real: its seeds, then its results (null before that)
      var real = E.poSeeds(), champT = E.champion(), pastPo = E.poWeeks(), leftPo = wks.filter(function (wi) { return !pastPo[wi]; });
      var h = '<div class="page-head"><h1>' + ui.icon('playoffs') + 'Playoff Picture</h1><p class="sub">' + (champT ? 'The bracket as it was played, and how every team finished. ' : real ? 'The bracket with the results so far, each team\'s odds round by round (simulated from the results on file), and who has the most NHL games in the playoff weeks left. ' : 'The projected bracket, each team\'s odds round by round (from simulated seasons that start from the real standings), what is already settled for sure, and who has the most NHL games in the playoff weeks. This week\'s stakes and who to cheer for are on the <a href="#/race">Playoff Race</a>. ') + esc(String(PO.note || '').replace(/ \(commissioner[^)]*\)/g, '')).replace(/\b1-2\b/, '<span class="nw">1-2</span>') + '</p></div>';
      if (real) h += '<div class="card"><h2>Playoff bracket</h2><div class="hint">Seeds from the final standings' + (PO.divisionWinnersTopSeeds ? ', division winners in seeds 1-2' : '') + '. ' + (champT ? '' : 'Percentages: chance to win the matchup' + (DP.league.score && !DP.league.score.final && wks.indexOf(DP.league.score.week - 1) >= 0 ? ' (the round being played: with the score so far)' : '') + '. ') + (Object.keys(pastPo).length ? 'Scores: categories won that week, rebuilt from the locked lineups and NHL stats; a level matchup goes to the higher seed here. Fantrax has the official result.' : '') + '</div><div id="po-br"><p class="muted small">Simulating the season…</p></div></div>';
      else h += '<div class="card"><h2>Projected bracket</h2><div class="hint">Percentages: round 1 shows the chance to make the playoffs, the later rounds the chance to get that far. Seeds = projected standings (category win %: the real record plus the simulated weeks left), with each division\'s projected leader in seeds 1-2.</div><div id="po-br"><p class="muted small">Simulating the season…</p></div></div>';
      h += '<div class="u-mt card flush"><h2>' + (champT ? 'How every team finished' : 'Odds by round') + '</h2><div class="hint">' + (act && !act.odd && !real ? act.done + ' of ' + E.REG_WEEKS + ' weeks played, ' + (M ? M[E.teams[0]].left : 0) + ' category decisions left for every team. ' : '') + (DP.midWeekNote() ? esc(DP.midWeekNote()) + ' ' : '') + (real ? 'The standings are final.' : '"Settled" only when the math rules it in or out no matter what happens. "Clinch on its own" = category points (W + ½T) that would guarantee a top-' + (PO.teams || 8) + ' finish whatever the other teams do.') + '</div><div id="po-tbl" class="u-pad u-padb"><p class="muted small">…</p></div></div>';
      h += '<div class="u-mt card" data-fold="Every team\'s odds, night by night"><h2>Playoff odds through the season</h2><div class="hint">Every team\'s playoff odds on each night on file: the same season simulation run with that night\'s standings, rosters and projections (re-run with today\'s model, so the nights compare). Point at or tap a line to pick a team out' + (me ? '; yours is the thick one' : '') + '.</div><div id="po-hist"><p class="small muted">Loading…</p></div></div>';
      // closed until the playoffs come into view (two long tables, months ahead of time)
      var pw = DP.inSeason('plweeks') ? ' open' : '';
      if (leftPo.length) h += '<details class="u-mt card flush fold"' + pw + '><summary><h2>Playoff-week schedule</h2></summary><div class="hint">NHL games for each team\'s current optimal lineup (12F / 6D / 2G) in the playoff weeks, from the real NHL schedule: the goalies\' team games count too, so these run above the Calendar\'s, which counts skaters only. More games = more counting stats in a one-week matchup. Rosters as they are today.</div><div id="po-sch" class="u-pad u-padb"></div></details>';
      if (me && E.rosters[me] && leftPo.length && !(real && real.indexOf(me) >= (PO.teams || 8))) h += '<details class="u-mt card flush fold"' + pw + '><summary><h2>Your players in the playoff weeks</h2></summary><div class="hint">NHL games for each player on ' + esc(U.teamName(me)) + ' in each playoff week, from the real NHL schedule (players not in the NHL left out). ★ = in the current optimal lineup for the final week.</div><div id="po-mine" class="u-pad u-padb"></div></details>';
      var q = (hsh && hsh.q) || {};
      h += DP.simAgainHtml(!!(q.n || q.po || q.noise !== undefined));
      el.innerHTML = h;
      DP.simAgain(el, q);
      // schedule edge: the playoff weeks still to play, for the teams that can still be in them
      var rl = function (wi, sh) { var k = wks.indexOf(wi); return (k === wks.length - 1 ? 'Final' : (sh ? 'R' : 'Round ') + (k + 1)) + ' (wk ' + (wi + 1) + ')'; };
      var pairN = real && leftPo.length ? E.poPairs(leftPo[0]) : null, inIt = real ? (pairN ? [].concat.apply([], pairN) : real.slice(0, PO.teams || 8)) : E.teams;
      if (leftPo.length) {
      var sch = inIt.map(function (t) {
        var g = leftPo.map(function (wi) { var lu = E.baseline[t][wi] && E.baseline[t][wi].lu; return lu ? E.sum(lu.F.concat(lu.D, lu.G).map(function (x) { return E.games(x.p, wi).N || 0; })) : 0; });
        return { t: t, g: g, tot: E.sum(g) };
      });
      var lo = Math.min.apply(null, sch.map(function (r) { return r.tot; })), hi = Math.max.apply(null, sch.map(function (r) { return r.tot; }));
      ui.table(U.qs('#po-sch', el), {
        rows: sch, sort: 'tot', csv: 'playoff-week-games.csv', rowCls: function (r) { return r.t === me ? 'mine' : ''; },
        cols: [{ k: 't', l: 'Team', v: function (r) { return U.teamName(r.t); }, f: function (r) { return U.teamChip(r.t, { link: 1 }); } }]
          .concat(leftPo.map(function (wi, k) { return { k: 'g' + k, l: rl(wi), cls: 'num', v: function (r) { return r.g[k]; } }; }))
          .concat([{ k: 'tot', ph: 1, l: 'Total', cls: 'num', v: function (r) { return r.tot; }, f: function (r) { var x = (r.tot - lo) / Math.max(1, hi - lo); return '<b class="' + (x > 0.75 ? 'good' : x < 0.25 ? 'bad' : '') + '">' + r.tot + '</b>'; } }])
      });
      }
      // per player (eighth HQ usability test: the team totals only, so finding who plays most meant flipping three weeks)
      if (U.qs('#po-mine', el)) {
        var luF = E.baseline[me][wks[wks.length - 1]] && E.baseline[me][wks[wks.length - 1]].lu, inLu = {};
        if (luF) luF.F.concat(luF.D, luF.G).forEach(function (x) { inLu[x.p.id] = 1; });
        var mrows = E.rosters[me].filter(function (p) { return p.r && p.nt26; }).map(function (p) {
          var g = leftPo.map(function (wi) { return E.games(p, wi).N || 0; }); return { p: p, g: g, tot: E.sum(g) };
        });
        ui.table(U.qs('#po-mine', el), {
          rows: mrows, sort: 'tot', csv: 'my-playoff-week-games.csv',
          cols: [{ k: 'n', l: 'Player', ph: 1, v: function (r) { return r.p.n; }, f: function (r) { return (inLu[r.p.id] ? '★ ' : '') + ui.pcell(r.p, { pos: 1 }); } }]
            .concat(leftPo.map(function (wi, k) { return { k: 'g' + k, l: rl(wi, 1), cls: 'num', v: function (r) { return r.g[k]; } }; }))
            .concat([{ k: 'tot', l: 'Total', ph: 1, cls: 'num', v: function (r) { return r.tot; }, f: function (r) { return '<b>' + r.tot + '</b>'; } }])
        });
      }
      if (DP.loadValues) DP.loadValues(function (V) { var hb = U.qs('#po-hist', el); if (!hb) return; hb.innerHTML = V && V.odds && Object.keys(V.odds).length ? DP.oddsChart(me) : '<p class="small muted">The odds history comes with the nightly update.</p>'; });
      DP.getSim(function (sim) {
        if (!U.qs('#po-br', el)) return;
        var by = {}; sim.forEach(function (r) { by[r.t] = r; });
        if (real) { U.qs('#po-br', el).innerHTML = realBracket(real, by, wks, me); return oddsTable(by); }
        // projected seeds: the projected standings (category win %), with each division's leader in the top seeds when
        // the league says so, as the simulation seeds every season (sixth HQ usability test: sorting by average seed put
        // two East teams in seeds 1-2)
        var order = sim.slice().sort(function (a, b) { return b.pct - a.pct || a.avgSeed - b.avgSeed; }).map(function (r) { return r.t; });
        var divs = (DP.league.fantrax || {}).divisions || {};
        if (PO.divisionWinnersTopSeeds && order.some(function (t) { return divs[t]; })) {
          var seenD = {}, winners = order.filter(function (t) { var d = divs[t]; if (!d || seenD[d]) return false; seenD[d] = 1; return true; });
          order = winners.concat(order.filter(function (t) { return winners.indexOf(t) < 0; }));
        }
        var seeds = order.slice(0, PO.teams || 8);
        var br = PO.bracket || [[1, 8], [4, 5], [3, 6], [2, 7]];
        var tm = function (t, k) { var r = by[t]; return '<div class="bt' + (t === me ? ' mine' : '') + '"><span class="sd">' + (k + 1) + '</span>' + U.teamChip(t, { link: 1 }) + '<span class="num small muted">' + DP.poPct(r.po) + '</span></div>'; };
        var b = '<div class="bracket"><div class="bcol"><div class="bh">Round 1 · week ' + (wks[0] + 1) + '</div>' + br.map(function (m) {
          return '<div class="bm">' + tm(seeds[m[0] - 1], m[0] - 1) + tm(seeds[m[1] - 1], m[1] - 1) + '</div>';
        }).join('') + '</div>';
        // later rounds: the more likely team of each pair, by its chance to reach that round
        var pairs = br.map(function (m) { return [seeds[m[0] - 1], seeds[m[1] - 1]]; });
        var adv = function (list, key) { return list.map(function (pr) { return by[pr[0]][key] >= by[pr[1]][key] ? pr[0] : pr[1]; }); };
        var r2 = adv(pairs, 'r2'), r2p = [[r2[0], r2[1]], [r2[2], r2[3]]], fin = adv(r2p, 'fin'), champ = by[fin[0]].champ >= by[fin[1]].champ ? fin[0] : fin[1];
        var cell = function (t, key, lab) { return '<div class="bt' + (t === me ? ' mine' : '') + '">' + U.teamChip(t, { link: 1 }) + '<span class="num small muted" title="' + esc(lab) + '">' + U.pct(by[t][key]) + '</span></div>'; };
        b += '<div class="bcol"><div class="bh">Round 2 · week ' + (wks[1] + 1) + '</div>' + r2p.map(function (pr) { return '<div class="bm">' + cell(pr[0], 'r2', 'chance to reach round 2') + cell(pr[1], 'r2', 'chance to reach round 2') + '</div>'; }).join('') + '</div>';
        b += '<div class="bcol"><div class="bh">Final · week ' + (wks[2] + 1) + '</div><div class="bm">' + cell(fin[0], 'fin', 'chance to reach the final') + cell(fin[1], 'fin', 'chance to reach the final') + '</div></div>';
        // the likeliest champions wherever they sit (eighth HQ usability test: the bracket moved on the likelier team of each
        // pair and crowned the 3rd favorite, with the favorite out in round 2)
        var favs = sim.slice().sort(function (x, y) { return y.champ - x.champ; }).slice(0, 3);
        b += '<div class="bcol"><div class="bh">Title odds</div><div class="bm champ">' + favs.map(function (x) { return cell(x.t, 'champ', 'title odds'); }).join('') + '</div></div></div>';
        b += '<p class="small muted">Later rounds show the more likely team from each pair, with its chance to get that far; a projection, not a forecast of any one matchup. Title odds are the three likeliest champions, wherever they sit' + (favs[0].t !== champ ? ' (' + esc(U.teamName(favs[0].t)) + ' is the favorite though the pairs above don\'t carry it to the final)' : '') + '.</p>';
        // my path: seed, likeliest opponents round by round (when the simulation counted them), and why the title odds
        // sit where they do
        var mine = me && by[me];
        if (mine && mine.po >= 0.005) {
          var labs = ['Round 1', 'Round 2', 'Final'], reach = [mine.po, mine.r2, mine.fin];
          var sd = mine.seed.map(function (x, k) { return [k, x]; }).filter(function (x) { return x[0] < (PO.teams || 8) && x[1] >= 0.005; }).sort(function (x, y) { return y[1] - x[1]; }).slice(0, 3);
          b += '<div class="u-mts callout small"><b class="path-h">' + U.teamBadge(me) + ' Your path</b>' +
            '<p style="margin:4px 0">' + DP.titleWhy(me, sim) + '</p>' +
            (sd.length ? '<p style="margin:4px 0">Seed: ' + sd.map(function (x) { return U.ord(x[0] + 1) + ' ' + U.pct(x[1]); }).join(', ') + '.</p>' : '') +
            (mine.opp && mine.opp.length ? '<ul class="list-plain">' + mine.opp.map(function (o, k) {
              var tot = reach[k]; if (!o || !(tot >= 0.005)) return '';
              var top = Object.keys(o).sort(function (x, y) { return o[y] - o[x]; }).slice(0, 3);
              return '<li><b class="nw">' + (labs[k] || 'Round ' + (k + 1)) + '</b><span>' + DP.poPct(tot) + ' to get there. Likeliest opponents: ' + top.map(function (u) { return esc(U.teamName(u)) + ' ' + U.pct(o[u] / tot); }).join(', ') + '</span></li>';
            }).join('') + '</ul><p class="faint" style="margin:2px 0 0">Opponent shares are of the seasons in which you reach that round.</p>' : '') + '</div>';
        }
        U.qs('#po-br', el).innerHTML = b;
        oddsTable(by);
      });
      function oddsTable(by) {
        var expPick = function (s) { return E.sum(s.slot.map(function (x, k) { return x * (k + 1); })); };
        // a round, or the title, for a team that didn't make the playoffs: nothing to give odds on
        var odd = function (r, x, d) { return real && !DP.poStatus(r.t).made ? '–' : DP.poPct(x, d); };
        var rows = E.teams.map(function (t) { return { t: t, s: by[t], m: M ? M[t] : null, a: act && !act.odd ? act.rec[t] : null }; });
        ui.table(U.qs('#po-tbl', el), {
          rows: rows, sort: champT ? 'st' : real ? 'champ' : 'po', csv: 'playoff-odds.csv', rowCls: function (r) { return r.t === me ? 'mine' : ''; },
          cols: [
            { k: 't', l: 'Team', v: function (r) { return U.teamName(r.t); }, f: function (r) { return U.teamChip(r.t, { link: 1, b: 1 }); } },
            { k: 'div', l: 'Div', v: function (r) { return divs[r.t] || ''; } },
            { k: 'rec', l: 'W-L-T', cls: 'num', v: function (r) { return r.m ? r.m.pts : null; }, f: function (r) { return r.a ? r.a.W + '-' + r.a.L + '-' + r.a.T : '–'; } },
            { k: 'seed', l: real ? 'Seed' : 'Avg seed', cls: 'num', v: function (r) { return real ? -real.indexOf(r.t) : -r.s.avgSeed; }, f: function (r) { return real ? (real.indexOf(r.t) < (PO.teams || 8) ? U.ord(real.indexOf(r.t) + 1) : '–') : U.fmt(r.s.avgSeed, 1); } },
            { k: 'po', ph: 1, l: 'Playoffs', cls: 'num', v: function (r) { return r.s.po; }, f: function (r) { return '<b>' + DP.poPct(r.s.po) + '</b>'; } },
            { k: 'r2', l: 'Round 2', cls: 'num', v: function (r) { return r.s.r2; }, f: function (r) { return odd(r, r.s.r2); } },
            { k: 'fin', l: 'Final', cls: 'num', v: function (r) { return r.s.fin; }, f: function (r) { return odd(r, r.s.fin, 1); } },
            { k: 'champ', ph: 1, l: 'Title', cls: 'num', v: function (r) { return r.s.champ; }, f: function (r) { return odd(r, r.s.champ, 1); } },
            { k: 'first', l: '1st place', cls: 'num', v: function (r) { return r.s.first; }, f: function (r) { return U.pct(r.s.first, 1); }, title: 'Chance to win the regular season' },
            { k: 'last', l: 'Last', cls: 'num', v: function (r) { return r.s.last; }, f: function (r) { return DP.poPct(r.s.last, 1); }, title: 'Chance to finish last' },
            { k: 'slot', l: DP.yr(1) + ' pick', cls: 'num', asc: true, v: function (r) { return expPick(r.s); }, f: function (r) { return '#' + U.fmt(expPick(r.s), 1); }, title: 'Expected spot in the ' + DP.yr(1) + ' league draft (the worst team picks first; playoff teams by the round they go out)' },
            { k: 'st', cls: 'nw', l: 'Settled', v: function (r) { return r.m ? (r.m.st === 'in' ? 2 : r.m.st === 'out' ? 0 : 1) : null; }, f: function (r) { return !r.m ? '–' : r.m.st === 'in' ? '<span class="badge good">' + 'clinched' + '</span>' + (r.m.div ? ' <span class="badge good">division</span>' : '') : r.m.st === 'out' ? '<span class="badge bad">' + 'eliminated' + '</span>' : '<span class="faint small">not yet</span>'; } },
            { k: 'need', l: 'Clinch on its own', cls: 'num nw', v: function (r) { return r.m ? r.m.need : null; }, f: function (r) { return r.m ? (r.m.st === 'in' ? '✓' : r.m.need > r.m.left ? '<span class="faint small">needs help</span>' : U.fmt(r.m.need, 1) + ' <span class="faint small">of ' + r.m.left + ' left</span>') : '–'; }, title: 'Category points (W + T/2) it would still need to be sure of a top-8 finish whatever anyone else does. "Needs help" = it can\'t be sure on its own results alone; it needs other teams to lose too.' }
          ].filter(function (c) { return !(real && /^(need|po|first|last|st)$/.test(c.k)) && !(champT && /^(r2|fin|champ)$/.test(c.k)); }).concat(real ? [
            // once the bracket is real: where each team's season stands
            { k: 'st', ph: 1, cls: 'nw', l: 'Playoffs', v: function (r) { var S = DP.poStatus(r.t); return S.champ ? 9 : !S.made ? 0 : S.out ? S.k + 1 : 8; }, f: function (r) { var S = DP.poStatus(r.t); return '<span class="badge ' + (S.champ || !S.out ? 'good' : S.made ? '' : 'bad') + '">' + esc(S.short) + '</span>'; } }
          ] : [])
        });
      }
    }
  };
  // ------------------------------------------------------------ Commissioner checks
  // One page that watches the league rules from the data the site already has. It flags, it doesn't judge: Fantrax
  // enforces most of these itself, and a flag can have a good reason (e.g. the injury list lags a day).
  DP.commishChecks = function () {
    var E = DP.E, lim = ((DP.league.fantrax || {}).roster || {}).maxTotalPlayers || 23, minGP = E.RULES.goalieMinGP || 2;
    var asOf = ((DP.research || {}).injuries || {}).updated || null, dl = E.RULES.tradeDeadline ? new Date(E.RULES.tradeDeadline) : null;
    var teams = E.teams.map(function (t) {
      var c = E.teamCap(t)[0], ros = E.rosters[t];
      return { t: t, space: c.space, cap: c.cap, total: c.total, ir: c.ir || 0, mn: c.mn || 0, dead: c.byType.Dead || 0,
        ar: ros.filter(function (p) { return p.fs === 'A' || p.fs === 'R'; }).length, n: ros.length };
    });
    // in the playoffs only the teams with a matchup: one that is out needs no lineup and no goalies
    var played = function (n, t) { return n <= E.REG_WEEKS || (E.poPairs(n - 1) || []).some(function (m) { return m[0] === t || m[1] === t; }); }, isOut = function (t) { var S = DP.poStatus(t); return !!(S && S.out); };
    var gmiss = [];
    (DP.league.hist || []).forEach(function (w) { E.teams.forEach(function (t) { var x = w.teams[t]; if (x && played(w.n, t) && (x.GGP || 0) < minGP) gmiss.push({ n: w.n, t: t, g: x.GGP || 0 }); }); });
    var irHealthy = [], grads = [], soon = [], gradBad = [], G = DP.league.grads || null;
    E.teams.forEach(function (t) {
      DP.irCheck(t).rows.forEach(function (r) { if (r.st === 'healthy') irHealthy.push({ t: t, p: r.p }); });
      E.rosters[t].forEach(function (p) {
        if (p.ct !== 'MNR') return; var g = G && G[p.id], left = p.gradThr - (p.cgp || 0);
        if (left > 0) { if (left <= 4) soon.push({ t: t, p: p, left: left }); return; }
        grads.push({ t: t, p: p, g: g }); if (g && g[2] && p.fs === 'M') gradBad.push({ t: t, p: p, g: g });
      });
    });
    // trades dated after the deadline's day (the Fantrax export's dates are the league's, Eastern; 11:59 PM ET is the
    // next day in UTC, so the UTC date let a trade made the day after through)
    var dlDay = dl && !isNaN(dl) ? dl.toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) : '';
    // ... and on or before the season's last day: offseason trades are allowed again
    var endDay = E.seasonEnd() ? E.weeks[E.weeks.length - 1].end : '9999';
    var late = dlDay ? (DP.league.trades || []).filter(function (tr) {
      // one from the nightly log carries the day it was seen, by UTC's calendar: every trade made on the deadline's evening
      // would read as the day after. Its window counts instead, as in E.htdInfo: late when Fantrax didn't show it yet
      // after the deadline had passed
      var prev = tr.seen ? Date.parse(tr.prev) : NaN;
      return (isNaN(prev) ? tr.date > dlDay : prev >= +dl) && U.moveDay(tr) <= endDay;
    }) : [];
    var wi = E.lockWeek(), lineups = wi === null ? [] : E.teams.filter(function (t) { return !isOut(t); }).map(function (t) { return { t: t, c: DP.lineupChk(t, wi) }; });
    return { teams: teams, lim: lim, gmiss: gmiss, irHealthy: irHealthy, grads: grads, soon: soon, gradBad: gradBad, gradLog: !!G, late: late, lineups: lineups, wi: wi, asOf: asOf, minGP: minGP };
  };
  // what the commissioner has to act on this week, worst first: { lv: 2 against a rule, 1 to look at, 0 to know, t: html,
  // say: a message to the manager, to: the team }
  var andList = function (a) { return a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || ''; };
  DP.commishWeek = function (X) {
    var E = DP.E, out = [], now = E.now(), wk = X.wi !== null ? E.weeks[X.wi] : null, L = DP.league, week = U.wk(wk);
    var add = function (lv, to, t, say) { out.push({ lv: lv, to: to, t: t, say: say || '' }); }, team = function (t) { return U.teamChip(t, { link: 1 }); };
    var names = function (a) { return andList(a.map(function (p) { return p.n; })); }, links = function (a) { return andList(a.map(function (p) { return ui.plink(p); })); };
    X.teams.forEach(function (r) {
      if (r.space < 0) add(2, r.t, team(r.t) + ' is <b>' + U.m(-r.space) + ' over the cap</b>.', 'Your team is ' + U.m(-r.space) + ' over the ' + DP.sy(0) + ' cap. Please get under it.');
      if (r.ar > X.lim) add(2, r.t, team(r.t) + ' has <b>' + r.ar + ' players</b> on Active + Bench; the limit is ' + X.lim + '.', 'You have ' + r.ar + ' players on your active roster and bench; the limit is ' + X.lim + '.');
    });
    X.late.forEach(function (tr) { add(2, null, '<b>A trade after the deadline:</b> ' + tr.teams.map(function (t) { return team(t); }).join(' and ') + ', ' + esc(U.moveDate(tr)) + '.'); });
    // the graduation rule: on the active roster at graduation or promoted since = he stays up (gradNote; L.grads from the build)
    X.gradBad.forEach(function (x) {
      var g = x.g; add(2, x.t, team(x.t) + ': ' + ui.plink(x.p) + ' <b>is in the minors, but has to stay up</b>. He graduated ' + (g[0] ? U.date(new Date(g[0] + 'T12:00:00Z')).replace(/,.*/, '') : 'before the season') + ' and has been on the active roster since.', x.p.n + ' has graduated and has been on your active roster since, so he can\'t go back to the minors. Please move him up or release him.');
    });
    X.lineups.forEach(function (r) {
      var c = r.c, lock = wk && E.lockTime(X.wi) ? U.leagueTime(E.lockTime(X.wi), { weekday: 'short', month: 'short', day: 'numeric' }) : '', w = [], m = [];
      if (!c) { w.push('no lineup set'); m.push('no lineup is set'); } else {
        if (c.hurt.length) { w.push('starting ' + links(c.hurt) + ', injured'); m.push(names(c.hurt) + (c.hurt.length > 1 ? ' are' : ' is') + ' injured'); }
        if (c.dead.length) { w.push(links(c.dead) + ' without a game'); m.push(names(c.dead) + (c.dead.length > 1 ? ' have' : ' has') + ' no games'); }
        if (c.gFailSet > 0.12) { w.push(U.odds(c.gFailSet) + ' risk of missing the ' + X.minGP + '-goalie-game minimum'); m.push('there\'s a ' + U.odds(c.gFailSet) + ' chance your goalies play fewer than ' + X.minGP + ' games'); }
      }
      if (w.length) add(!c || c.gFailSet > 0.3 ? 1.5 : 1, r.t, team(r.t) + ': ' + w.join('; ') + '.', week + ' locks ' + lock + '. In the lineup you have now, ' + m.join('; ') + '.');
    });
    // prospects a few games short of graduating: the last days to choose where he spends the rest of the season
    X.soon.forEach(function (x) {
      var g = x.left + ' NHL game' + (x.left > 1 ? 's' : ''), up = x.p.fs === 'A' || x.p.fs === 'R';
      add(1, x.t, team(x.t) + ': ' + ui.plink(x.p) + ' graduates in ' + g + (up ? ', on the active roster: after that he can\'t go down.' : ', in the minors: he can stay there, but once promoted he stays up.'),
        x.p.n + ' graduates in ' + g + '. ' + (up ? 'He\'s on your active roster: once he graduates he can\'t go back to the minors this season.' : 'He can stay in the minors after that, but once you promote him he can\'t go back down this season.'));
    });
    // contracts dropped since the last lock but one: what Fantrax's cap hit penalties should show
    var from = new Date(now - 8 * 864e5).toISOString().slice(0, 10), pen = {};
    (L.penalties || []).forEach(function (x) { pen[x.gm + '|' + x.n] = x; });
    (L.moves || []).filter(function (m) { return m.type === 'drop' && m.d >= from; }).forEach(function (m) {
      var p = E.byId[m.id], d = pen[m.from + '|' + (p ? p.n : m.n)]; if (!d) return;
      var y = d.amt.map(function (a, k) { return a > 0 ? '<b>' + U.m(a) + '</b> ' + (k ? 'in ' + DP.sy(k) : 'this season') : ''; }).filter(Boolean);
      add(1, m.from, team(m.from) + ' dropped ' + (p ? ui.plink(p) : esc(m.n || '')) + ' (' + esc(m.ct) + '): dead cap of ' + andList(y) + '. Check that Fantrax has it.');
    });
    var lastW = (L.hist || []).slice(-1)[0];
    X.gmiss.filter(function (x) { return lastW && x.n === lastW.n; }).forEach(function (x) { add(0, x.t, team(x.t) + ' had ' + x.g + ' goalie game' + (x.g === 1 ? '' : 's') + ' in week ' + x.n + ' and lost ' + esc(E.gMinLabel()) + ': <a href="' + U.hash('live', null, { w: x.n }) + '" aria-label="box score of week ' + x.n + '">box score</a>.'); });
    if (X.asOf && X.irHealthy.length) add(0, null, X.irHealthy.length + ' player' + (X.irHealthy.length > 1 ? 's' : '') + ' in an IR slot ' + (X.irHealthy.length > 1 ? 'aren\'t' : 'isn\'t') + ' on the injury list: ' + X.irHealthy.map(function (x) { return ui.plink(x.p) + ' <span class="faint">(' + esc(U.teamName(x.t)) + ')</span>'; }).join(', ') + '.');
    return out.map(function (x, i) { x.i = i; return x; }).sort(function (a, b) { return b.lv - a.lv || a.i - b.i; });
  };
  DP.pages.commish = {
    title: 'Commissioner Checks',
    render: function (el) {
      var E = DP.E, X = DP.commishChecks(), me = DP.state.team;
      var flags = X.teams.filter(function (r) { return r.space < 0 || r.ar > X.lim; }).length + X.late.length;
      // with old Fantrax rosters the cap and roster checks are as of that day, not now: no green light on them
      var stale = U.fxStale(), fxDay = stale && U.fxDate() ? U.fxDate().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
      var h = '<div class="page-head"><h1>' + ui.icon('commish') + 'Commissioner Checks</h1><p class="sub">The league rules, watched from the nightly Fantrax sync, the weekly results and Daily Faceoff\'s injury lists. These are flags to look at, not rulings: Fantrax enforces most limits itself and a flag can have a good reason.</p></div>';
      // one list to act on (4.9), with a message for each manager
      var W = DP.commishWeek(X), wn = X.wi !== null ? E.weeks[X.wi] : null, told = W.filter(function (x) { return x.say; });
      DP.chat.make.cmweek = function (k) {
        if (k !== 'all') return U.teamName(W[+k].to) + ': ' + W[+k].say;
        var by = {}, ord = []; told.forEach(function (x) { if (!by[x.to]) { by[x.to] = []; ord.push(x.to); } by[x.to].push(x.say); });
        return [(wn ? (wn.po ? 'Playoff round ' + wn.po : 'Week ' + wn.n) + ' ' + DP.lockText(X.wi).replace(/ \(in .*/, '') + '. ' : '') + 'To look at before then:', ''].concat(ord.map(function (t) { return U.teamName(t) + ': ' + by[t].map(function (s) { return s.replace(/^(Week \d+|Playoff round \d+) locks [^.]*\. /, ''); }).join(' '); })).join('\n');
      };
      h += '<div class="card u-mb" id="cm-week"><h2>This week' + (told.length > 1 ? '<span class="u-right">' + DP.chat.btn('cmweek', 'all', 'Copy for the chat') + '</span>' : '') + '</h2><div class="hint">What needs you or a manager' + (X.wi !== null ? ' before week ' + (X.wi + 1) + ' ' + esc(DP.lockText(X.wi)) : '') + ', most urgent first. Copy makes a message for that manager.</div>' +
        (W.length ? '<ul class="list-plain cm-l">' + W.map(function (x, k) { return '<li><span class="badge ' + (x.lv >= 2 ? 'bad' : x.lv >= 1 ? 'warn' : '') + '">' + (x.lv >= 2 ? 'Rule' : x.lv >= 1 ? 'Look' : 'Info') + '</span><span class="cm-t">' + x.t + '</span>' + (x.say ? DP.chat.btn('cmweek', k, 'Copy', undefined, 'Copy the message' + (x.to ? ' to ' + U.teamName(x.to) : '')) : '') + '</li>'; }).join('') + '</ul>' : '<p class="small muted">✓ Nothing to do.</p>') + '</div>';
      h += '<div class="stats stats6">' +
        DP.statTile('Over the cap', String(X.teams.filter(function (r) { return r.space < 0; }).length), stale ? 'teams on Fantrax, ' + fxDay : 'teams right now') +
        DP.statTile('Roster over ' + X.lim, String(X.teams.filter(function (r) { return r.ar > X.lim; }).length), 'Active + Bench') +
        DP.statTile('Goalie minimum misses', String(X.gmiss.length), 'this season (' + X.minGP + ' GP a week)') +
        DP.statTile('IR, not on injury list', X.asOf ? String(X.irHealthy.length) : '–', X.asOf ? 'Daily Faceoff ' + U.date(new Date(X.asOf + 'T12:00:00Z')) : 'injury list') +
        DP.statTile('Graduated MNR', String(X.grads.length), 'stay at $0 this season') +
        DP.statTile('Trades after deadline', String(X.late.length), E.deadlineText() || 'no deadline set') + '</div>';
      if (stale) h += '<div class="callout warn"><b>To do: the Fantrax API key.</b> The cap and roster checks here use Fantrax\'s rosters from ' + esc(U.fxText()) + ', the last time Fantrax answered: ' + (flags ? '' : 'no team was over the cap or the roster limit then, but ') + 'moves since then aren\'t checked. Fantrax\'s league API has needed a key since Dec 16: save it as the GitHub secret <code>FANTRAX_API_KEY</code> (steps in <a href="https://github.com/gavinpastreich/dynasty-puck/blob/main/docs/COMMISSIONER.md" target="_blank" rel="noopener">docs/COMMISSIONER.md</a>) and the next refresh brings everything up to date.</div>';
      else if (!flags) h += '<div class="callout good">✓ No team is over the cap or the roster limit' + (X.late.length ? '' : ', and no trade is dated after the deadline') + '.</div>';
      // on a phone the cards under "This week" start as a line: what needs somebody is in that list already
      var fold = function (t) { return ' data-fold="' + esc(t) + '"'; }, low = X.teams.slice().sort(function (a, b) { return a.space - b.space; })[0], last = X.gmiss[X.gmiss.length - 1];
      h += '<div class="u-mt card flush"' + (low ? fold((low.space < 0 ? 'Over the cap: ' : 'Least space: ') + U.teamName(low.t) + ', ' + U.m(low.space)) : '') + '><h2>Cap and roster, every team</h2><div class="hint">' + DP.sy(0) + ' cap space against each team\'s own cap (traded cap included), what IR and Minors slots take off it, dead cap from dropped contracts, and Active + Bench count (limit ' + X.lim + ').</div><div id="cm-cap" class="u-pad u-padb"></div></div>';
      h += '<div class="u-mt grid g2 tall3">';
      h += '<div class="card"' + fold(last ? X.gmiss.length + ' this season, the last by ' + U.teamName(last.t) + ' in week ' + last.n : 'None this season') + '><h2>Goalie minimum misses</h2><div class="hint">Weeks a team\'s locked lineup had fewer than ' + X.minGP + ' goalie games, which loses ' + esc(E.gMinLabel()) + ' (' + esc(E.gMinWhy()) + ').</div>' +
        (X.gmiss.length ? '<ul class="list-plain">' + X.gmiss.map(function (x) { return '<li>' + U.teamChip(x.t, { link: 1 }) + '<span class="u-right small muted">week ' + x.n + ' · ' + x.g + ' goalie GP · <a href="' + U.hash('live', null, { w: x.n }) + '" aria-label="box score of week ' + x.n + '">box score</a></span></li>'; }).join('') + '</ul>' : '<p class="small muted">None this season.</p>') + '</div>';
      h += '<div class="card"' + fold(!X.asOf ? 'The injury list didn\'t load' : !X.irHealthy.length ? 'Nobody' : X.irHealthy.slice(0, 3).map(function (x) { return x.p.n; }).join(', ') + (X.irHealthy.length > 3 ? ' and ' + (X.irHealthy.length - 3) + ' more' : '')) + '><h2>In an IR slot, not on the injury list</h2><div class="hint">IR slots take a player\'s salary off this season\'s cap. These players aren\'t on Daily Faceoff\'s injury lists' + (X.asOf ? ' (' + esc(U.date(new Date(X.asOf + 'T12:00:00Z'))) + ')' : '') + ': healthy, or the list hasn\'t caught up.</div>' +
        (!X.asOf ? '<p class="small muted">The injury list didn\'t load, so this can\'t be checked.</p>' : X.irHealthy.length ? '<ul class="list-plain">' + X.irHealthy.map(function (x) { return '<li>' + ui.pcell(x.p, { pos: 1 }) + '<span class="u-right small muted">' + U.teamLabel(x.t) + ' · ' + U.m(x.p.sal26) + ' off the cap</span></li>'; }).join('') + '</ul>' : '<p class="small muted">Every IR slot holds a player on the injury list.</p>') + '</div>';
      h += '<div class="card"' + fold(!X.grads.length ? 'None yet' : X.grads.length + ', at $0 for the rest of this season' + (X.gradBad.length ? '; ' + X.gradBad.length + ' went back down' : '')) + '><h2>MNR players past the graduation line</h2><div class="hint">' + esc(E.RULES.gradNote || '') + (X.gradLog && X.grads.length && !X.gradBad.length ? ' <b>Checked against each night\'s rosters: nobody has gone back down.</b>' : '') + '</div>' +
        (X.grads.length ? '<ul class="list-plain">' + X.grads.map(function (x) { return '<li>' + ui.pcell(x.p, { pos: 1 }) + '<span class="u-right small muted">' + U.teamLabel(x.t) + ' · ' + x.p.cgp + '/' + x.p.gradThr + ' GP · ' + esc((DP.SLOT_NAME || {})[x.p.fs] || x.p.fs || '') + '</span></li>'; }).join('') + '</ul>' : '<p class="small muted">None yet.</p>') + '</div>';
      var bad = X.lineups.filter(function (r) { return !r.c || r.c.gFailSet > 0.12 || r.c.hurt.length || r.c.dead.length; });
      h += '<div class="card"' + fold(X.wi === null ? 'No locks left' : bad.length ? bad.length + (bad.length === 1 ? ' team' : ' teams') + ' to look at' : 'Every team is ready') + '><h2>Next lock: lineups</h2><div class="hint">' + (X.wi !== null ? esc(DP.lockText(X.wi).replace(/^l/, 'L')) + '. Teams with no Fantrax lineup, injured or idle starters, or a real risk of missing the goalie minimum.' : 'No locks left.') + '</div>' +
        (X.lineups.length ? bad.length ? '<ul class="list-plain">' + bad.map(function (r) {
            var why = !r.c ? 'no lineup set' : [r.c.gFailSet > 0.12 ? U.odds(r.c.gFailSet) + ' goalie-minimum risk' : '', r.c.hurt.length ? r.c.hurt.length + ' injured starter' + (r.c.hurt.length > 1 ? 's' : '') : '', r.c.dead.length ? r.c.dead.length + ' starter' + (r.c.dead.length > 1 ? 's' : '') + ' with no games' : ''].filter(Boolean).join(' · ');
            return '<li>' + U.teamChip(r.t, { link: 1 }) + '<span class="u-right small ' + (!r.c || r.c.gFailSet > 0.3 ? 'bad' : 'warn') + '">' + why + '</span></li>';
          }).join('') + '</ul>' : '<p class="small muted">✓ Every team has a lineup with healthy, playing starters.</p>' : '') + '</div>';
      h += '</div>';
      // a contract type Fantrax and the contract sheet disagree on (the site follows Fantrax; tools/build_data.py marks it)
      var ctd = E.P.filter(function (p) { return p.gm && p.c && p.c.sct && p.c.sct !== p.ct; });
      if (ctd.length) h += '<div class="u-mt callout warn"><b>Fantrax and the contract sheet disagree on a contract type:</b> ' + ctd.map(function (p) {
        return ui.plink(p) + ' (' + esc(U.teamName(p.gm)) + '): Fantrax ' + esc(p.ct) + ' ' + U.m(p.sal26) + ', the sheet ' + esc(p.c.sct) + (p.ct === 'BID' && p.sal26 < E.RULES.minSalary ? ' (a BID contract below the ' + U.m(E.RULES.minSalary) + ' minimum)' : '');
      }).join('; ') + '. The site follows Fantrax, so his contract years, RFA/UFA status and cap numbers come from the Fantrax type: fix whichever is wrong.</div>';
      var sc = DP.sheetCalls ? DP.sheetCalls() : null, nm = function (a) { return a.map(function (p) { return ui.plink(p) + ' (' + esc(U.teamName(p.gm)) + ')'; }).join(', '); };
      if (sc && (sc.sheetOnly.length || sc.planOnly.length)) h += '<div class="u-mt callout warn"><b>Next summer\'s decisions:</b> ' + (sc.sheetOnly.length ? 'on the contract sheet\'s list, but not among the Offseason Planner\'s decisions: ' + nm(sc.sheetOnly) + '. ' : '') + (sc.planOnly.length ? 'in the planner, but not on the sheet\'s list: ' + nm(sc.planOnly) + '. ' : '') + 'Check the contract: type, last season, age.</div>';
      if (X.late.length) h += '<div class="u-mt callout bad"><b>Trades dated after the deadline:</b> ' + X.late.map(function (tr) { return esc(U.moveDay(tr)) + ' ' + tr.teams.map(esc).join(' / '); }).join('; ') + '.</div>';
      if (DP.dataTools) h += '<details class="u-mt card fold" id="cm-tools"><summary><h2>Files, export and rebuild</h2></summary><div class="hint">Changes you make here stay in <b>this browser only</b>; the note on top of <a href="#/data">Data & Updates</a> takes them back. For everyone else the nightly build does it.</div>' + DP.dataTools.html() + '</details>';
      el.innerHTML = h;
      if (DP.dataTools) DP.dataTools.wire(el);
      ui.table(U.qs('#cm-cap', el), {
        rows: X.teams, sort: 'space', desc: false, csv: 'commissioner-cap-roster.csv', rowCls: function (r) { return r.t === me ? 'mine' : ''; },
        cols: [
          { k: 't', l: 'Team', v: function (r) { return U.teamName(r.t); }, f: function (r) { return U.teamChip(r.t, { link: 1, b: 1 }); } },
          { k: 'cap', l: 'Cap', cls: 'num', v: function (r) { return r.cap; }, f: function (r) { return U.m(r.cap, 1); } },
          { k: 'total', l: 'Counted', cls: 'num', v: function (r) { return r.total; }, f: function (r) { return U.m(r.total, 1); }, title: 'Salaries that count this season (Active + Bench) plus dead cap' },
          { k: 'space', ph: 1, l: 'Space', cls: 'num', v: function (r) { return r.space; }, f: function (r) { return '<b class="' + (r.space < 0 ? 'bad' : r.space < 1 ? 'warn' : '') + '">' + U.m(r.space) + '</b>'; } },
          { k: 'ir', l: 'Off cap: IR', cls: 'num', v: function (r) { return r.ir; }, f: function (r) { return r.ir ? U.m(r.ir) : '–'; } },
          { k: 'mn', l: 'Off cap: Minors', cls: 'num', v: function (r) { return r.mn; }, f: function (r) { return r.mn ? U.m(r.mn) : '–'; } },
          { k: 'dead', l: 'Dead cap', cls: 'num', v: function (r) { return r.dead; }, f: function (r) { return r.dead ? U.m(r.dead) : '–'; } },
          { k: 'ar', l: 'Active+Bench', cls: 'num', v: function (r) { return r.ar; }, f: function (r) { return '<span class="' + (r.ar > X.lim ? 'bad' : '') + '">' + r.ar + '/' + X.lim + '</span>'; } },
          { k: 'n', l: 'Roster', cls: 'num', v: function (r) { return r.n; } }
        ]
      });
    }
  };
  // ------------------------------------------------------------ World Juniors (tools/research/wjc.json)
  var NATION = { CAN: 'Canada', USA: 'United States', SWE: 'Sweden', FIN: 'Finland', CZE: 'Czechia', SVK: 'Slovakia', DEU: 'Germany', CHE: 'Switzerland', LVA: 'Latvia', NOR: 'Norway', RUS: 'Russia', DNK: 'Denmark', BLR: 'Belarus', KAZ: 'Kazakhstan' };
  var FLAG = { CAN: '🇨🇦', USA: '🇺🇸', SWE: '🇸🇪', FIN: '🇫🇮', CZE: '🇨🇿', SVK: '🇸🇰', DEU: '🇩🇪', CHE: '🇨🇭', LVA: '🇱🇻', NOR: '🇳🇴', RUS: '🇷🇺' };
  // a country's list is the tournament roster (W.final) or a camp / preliminary list that can still be cut (fourth HQ usability test)
  DP.wjcFinal = function (W, c) { return (W.final || []).indexOf(c) >= 0; };
  DP.wjcShort = function (r) { var n = r.p.n.split(' '); return n.length > 1 && n[0].indexOf('.') < 0 ? n[0].charAt(0) + '. ' + n.slice(1).join(' ') : r.p.n; };
  DP.wjcRows = function () {
    var W = (DP.research || {}).wjc; if (!W) return null;
    var E = DP.E, cut = (W.born || 2007) + '-01-01', teams = {}, named = {};
    Object.keys(W.groups || {}).forEach(function (g) { W.groups[g].teams.forEach(function (c) { teams[c] = g; }); });
    var norm = function (x) { return String(x).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, ''); };
    Object.keys(W.rosters || {}).forEach(function (c) { if (Array.isArray(W.rosters[c])) W.rosters[c].forEach(function (n) { named[norm((W.aliases || {})[n] || n)] = c; }); });
    // W.out: on a list, then withdrew, ruled out injured or cut ({c, d, why}); he stays with that country, marked out
    var out = {};
    Object.keys(W.out || {}).forEach(function (n) { out[norm((W.aliases || {})[n] || n)] = W.out[n]; });
    // a player named to a roster plays for that country, even when the nationality on file differs (Boumedienne: FIN on file, Sweden's roster)
    var row = function (p, r, owned, nhl) {
      var k = norm(p.n), nc = named[k] || null, o = nc ? null : out[k] || null, nat = nc || (o && o.c) || p.nat;
      return { p: p, r: r, nat: nat, onFile: nat !== p.nat ? p.nat : null, g: teams[nat] || null, owned: owned, nhl: nhl, named: nc, out: o };
    };
    var V = DP.radarView ? DP.radarView() : null, seen = {}, rows = [];
    (V ? V.rows : []).forEach(function (r) {
      var p = r.p; if (!p.dob || p.dob < cut) return;
      seen[p.id] = 1; rows.push(row(p, r, !!p.gm, r.nhlNow));
    });
    // young players already past prospect status (ELCs in the NHL) are eligible by age too
    E.P.forEach(function (p) { if (p.gm && !seen[p.id] && p.dob && p.dob >= cut) rows.push(row(p, null, true, true)); });
    return { W: W, rows: rows, teams: teams };
  };
  // a player's line at this World Juniors: the NHL's player pages list international games as a season line of their
  // own ("WJC-20" in this season; the build reads young players' pages nightly while the tournament is on)
  DP.wjcLine = function (p) {
    var id = DP.meta.seasonId, L = (p.car || []).filter(function (s) { return s[0] === id && s[1] === 'WJC-20'; })[0];
    if (!L || !(L[3] > 0)) return null;
    return p.G || p.pos === 'G' || p.slot === 'G' ? { G: true, gp: L[3], w: L[4], gaa: L[5], sv: L[6], so: L[7] } : { gp: L[3], g: L[4], a: L[5], pts: L[6] };
  };
  var wjcText = function (t) {
    return t.G ? t.gp + ' GP · ' + t.w + ' W · ' + U.fmt(t.sv, 3).replace(/^0/, '') + ' · ' + U.fmt(t.gaa, 2) + ' GAA' : t.gp + ' GP · ' + t.g + '-' + t.a + '-' + t.pts;
  };
  var wjcLink = function (r) { return r.r ? '<a class="plink" href="' + U.hash('radar', null, { p: r.r.key }) + '">' + esc(r.p.n) + '</a>' : ui.plink(r.p); };
  function wjcLeaders(rows, me) {
    var L = rows.map(function (r) { return { r: r, t: DP.wjcLine(r.p) }; }).filter(function (x) { return x.t; });
    if (!L.length) return '';
    var who = function (x) { return (x.r.p.gm ? U.teamLabel(x.r.p.gm) : '<span class="faint">unowned</span>'); };
    var link = wjcLink, li = function (x) { return '<li' + (me && x.r.p.gm === me ? ' style="font-weight:600"' : '') + '><span>' + (FLAG[x.r.nat] || '') + ' ' + link(x.r) + ' <span class="small faint">' + who(x) + '</span></span><span class="u-right num small">' + esc(wjcText(x.t)) + '</span></li>'; };
    var sk = L.filter(function (x) { return !x.t.G; }).sort(function (a, b) { return b.t.pts - a.t.pts || b.t.g - a.t.g || a.t.gp - b.t.gp; }).slice(0, 12);
    var gk = L.filter(function (x) { return x.t.G; }).sort(function (a, b) { return b.t.gp - a.t.gp || b.t.sv - a.t.sv; }).slice(0, 6);
    return '<div class="u-mt card"><h2>At the tournament</h2><div class="hint">Prospects on the site with games at this World Juniors (' + L.length + '), from the NHL\'s player pages (international games), read each night while it\'s on, so a day behind at most. Skaters: GP · G-A-P.</div>' +
      (sk.length ? '<ul class="list-plain">' + sk.map(li).join('') + '</ul>' : '') + (gk.length ? '<h3 class="small" style="margin:12px 0 4px">Goalies</h3><ul class="list-plain">' + gk.map(li).join('') + '</ul>' : '') + '</div>';
  }
  DP.WJC = { flag: FLAG, nation: NATION };   // for pages-wjcday.js, with wjcAt, wjcTime and wjcVs below
  // the tournament's games (W.games: start times in Eastern time, as NHL.com lists them; late December = EST, UTC-5)
  var etDate = function (g) { return new Date(g.d + 'T' + g.t + ':00-05:00'); };
  // in Eastern time, or (Settings) the reader's own, with the weekday when that is another day than the Eastern one
  var etTime = function (g) {
    var t = g.t, hr = +t.slice(0, 2), mi = t.slice(3, 5), d = etDate(g);
    if (U.store.get('zone', '') === 'own') return U.leagueTime(d, d.toLocaleDateString('en-CA') === g.d ? {} : { weekday: 'short' });
    return (hr % 12 || 12) + (mi !== '00' ? ':' + mi : '') + (hr < 12 ? ' a.m.' : ' p.m.') + ' ET';
  };
  DP.wjcAt = etDate; DP.wjcTime = etTime;
  var dayName = function (d) { return new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }); };
  // the day the page is about: today when there are games, or else the next day with some (null after the last one)
  var etToday = function () { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(DP.E.now()); };
  var GAME = 3.5 * 36e5;   // (a game with overtime is over by then, as in pages-wjcday.js)
  var toPlay = function (W) { return W.games.concat(W.playoffs || []).filter(function (g) { return +etDate(g) + GAME > +DP.E.now(); }).sort(function (a, b) { return etDate(a) - etDate(b); }); };
  // ---- how the games ended (g.s = [a's goals, b's], g.x = 'OT' or 'SO', read from NHL.com each night: tools/research/wjc_results.py)
  var versus = function (g) {
    var c = function (k, won) { return '<span class="nw">' + (FLAG[k] || '') + ' ' + (won ? '<b>' : '') + esc(NATION[k] || k) + (won ? '</b>' : '') + '</span>'; };
    if (!g.s) return c(g.a) + ' vs ' + c(g.b);
    return c(g.a, g.s[0] > g.s[1]) + ' <span class="nw num wj-s"><b>' + g.s[0] + '–' + g.s[1] + '</b></span> ' + c(g.b, g.s[1] > g.s[0]) + (g.x ? ' <span class="small muted">(' + esc(g.x) + ')</span>' : '');
  };
  // a group's standings: 3 points for a win, 2 for one after regulation, 1 for a loss after regulation. Level on points: the
  // games between those teams (points, goal difference, goals), then all their games
  DP.wjcVs = versus;
  DP.wjcTable = function (W, k) {
    var T = {}, G = (W.groups || {})[k]; if (!G) return [];
    G.teams.forEach(function (c) { T[c] = { c: c, gp: 0, w: 0, ow: 0, ol: 0, l: 0, gf: 0, ga: 0, pts: 0 }; });
    var played = (W.games || []).filter(function (g) { return g.s && T[g.a] && T[g.b]; });
    var add = function (R, g) {
      [[g.a, 0], [g.b, 1]].forEach(function (x) {
        var r = R[x[0]], f = g.s[x[1]], a = g.s[1 - x[1]]; r.gp++; r.gf += f; r.ga += a;
        if (f > a) { r[g.x ? 'ow' : 'w']++; r.pts += g.x ? 2 : 3; } else { r[g.x ? 'ol' : 'l']++; r.pts += g.x ? 1 : 0; }
      });
    };
    played.forEach(function (g) { add(T, g); });
    var rows = G.teams.map(function (c) { return T[c]; });
    var by = function (a, b) { return b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf; };
    rows.sort(function (a, b) { return b.pts - a.pts; });
    var out = [];
    for (var i = 0; i < rows.length;) {
      var lvl = rows.filter(function (r) { return r.pts === rows[i].pts; }), M = {};
      lvl.forEach(function (r) { M[r.c] = { gp: 0, w: 0, ow: 0, ol: 0, l: 0, gf: 0, ga: 0, pts: 0 }; });
      if (lvl.length > 1) played.forEach(function (g) { if (M[g.a] && M[g.b]) add(M, g); });
      out = out.concat(lvl.slice().sort(function (a, b) { return by(M[a.c], M[b.c]) || by(a, b) || G.teams.indexOf(a.c) - G.teams.indexOf(b.c); }));
      i += lvl.length;
    }
    return out;
  };
  // is this country's tournament over? '' = no, or not known yet
  DP.wjcOut = function (W, c) {
    var P = W.playoffs || [], in1 = function (g) { return g.a === c || g.b === c; }, set = function (re) { var L = P.filter(function (g) { return re.test(g.g); }); return L.length && L.every(function (g) { return g.a && g.b; }) ? L : null; };
    var mine = P.filter(in1), last = mine[mine.length - 1];
    if (mine.some(function (g) { return !g.s; })) return '';
    if (!last) return set(/^Quarter/) && (set(/^Releg/) || !P.some(function (g) { return /^Releg/.test(g.g); })) ? 'didn\'t reach the quarterfinals' : '';
    var won = last.s[last.a === c ? 0 : 1] > last.s[last.a === c ? 1 : 0];
    return /^Champ/.test(last.g) ? (won ? 'won gold' : 'won silver') : /^Third/.test(last.g) ? (won ? 'won bronze' : 'finished fourth') : /^Releg/.test(last.g) ? (won ? 'stayed up' : 'relegated') : /^Quarter/.test(last.g) && !won ? 'out in the quarterfinals' : '';
  };
  // your prospects: the ones on a roster with their line so far and their next game, then the ones who can't be there
  function mineCard(W, rows, me) {
    var my = rows.filter(function (r) { return r.p.gm === me; }).sort(function (a, b) { return (b.r ? b.r.stock : 0) - (a.r ? a.r.stock : 0); }), on = my.filter(function (r) { return r.named; }), off = my.filter(function (r) { return !r.named; });
    if (!my.length) return '';
    var left = toPlay(W), today = etToday();
    var next = function (c) {
      var g = left.filter(function (x) { return !x.s && (x.a === c || x.b === c); })[0]; if (!g) return esc((NATION[c] || c) + ' ' + DP.wjcOut(W, c)).replace(/^.* $/, '');   // (nothing: a playoff pairing that isn't known yet)
      var o = g.a === c ? g.b : g.a, d = dayName(g.d), far = Date.parse(g.d) - Date.parse(today) > 6 * 864e5;
      return (g.d === today ? 'Today' : far ? d.replace(/^.*?, /, '') + ',' : d.replace(/,.*/, '')) + ' ' + esc(etTime(g)) + ' <span class="nw">vs ' + (FLAG[o] || '') + ' ' + esc(NATION[o] || o) + '</span>';
    };
    var why = function (r) { return r.out ? r.out.why === 'injured' ? 'injured' : r.out.why || 'withdrew' : r.nhl ? 'in the NHL' : !r.g ? 'country not in it' : (W.rosters || {})[r.nat] ? 'not on the list' : 'no list yet'; };
    var by = {}, order = []; off.forEach(function (r) { var k = why(r); if (!by[k]) { by[k] = []; order.push(k); } by[k].push(r); });
    return '<div class="card" id="wj-mine"><h2>Your prospects</h2>' + (on.length ? '<ul class="list-plain">' + on.map(function (r) {
      var t = DP.wjcLine(r.p), n = next(r.named);
      return '<li><span class="wj-f" title="' + esc(NATION[r.named] || r.named) + '">' + (FLAG[r.named] || esc(r.named)) + '</span><span class="wj-p"><b>' + wjcLink(r) + '</b> <span class="small faint">' + esc((r.p.pos || '') + (r.p.t ? ' · ' + r.p.t : '')) + '</span>' + (n ? '<br><span class="small muted">' + n + '</span>' : '') + '</span>' +
        '<span class="u-right small">' + (t ? '<span class="num nw">' + esc(wjcText(t)) + '</span>' : DP.wjcFinal(W, r.named) ? '<span class="badge good">on the roster</span>' : '<span class="badge" title="On a camp or preliminary list: can still be cut">camp list</span>') + '</span></li>';
    }).join('') + '</ul>' : '<p class="small">None of yours is on a roster or camp list.</p>') +
      (order.length ? '<p class="small muted u-mts">Old enough to play, but not there: ' + order.map(function (k) { return by[k].map(wjcLink).join(', ') + ' (' + esc(k) + ')'; }).join('; ') + '.</p>' : '') + '</div>';
  }
  function gamesCard(W, rows, me) {
    if (!(W.games || []).length) return '';
    var R = W.rosters || {};
    // league-owned players who could be in the game: named to the country's roster, or (before it's added) eligible and not in the NHL
    var side = function (c) { return rows.filter(function (r) { return r.owned && r.nat === c && (R[c] ? r.named === c : !r.nhl); }); };
    var one = function (g) {
      var t = '<span class="nw small muted wj-t">' + esc(etTime(g)) + '</span>', at = ' <span class="faint small">' + esc(g.v) + '</span>';
      if (g.g && !(g.a && g.b)) return '<li>' + t + '<span>' + esc(g.g) + at + '</span></li>';   // (a playoff game whose pairing isn't set)
      var on = side(g.a).concat(side(g.b)), mine = me ? on.filter(function (r) { return r.p.gm === me; }) : [];
      return '<li' + (mine.length ? ' class="mine"' : '') + '>' + t + '<span>' + (g.g ? '<span class="small muted">' + esc(g.g) + '</span> ' : '') + versus(g) + (g.s ? '' : at) +
        '<br><span class="small muted">' + (on.length ? on.length + ' of our prospects' : 'None of our prospects') + (mine.length ? ', <b>yours: ' + mine.map(function (r) { return esc(DP.wjcShort(r)); }).join(', ') + '</b>' : '') + '</span></span></li>';
    };
    var days = {}, order = [], today = etToday(), said = !!(DP.wjcDay && DP.wjcDay()), left = toPlay(W).filter(function (g) { return !said || g.d > today; }), d0 = left[0] ? left[0].d : null, all = W.games.concat(W.playoffs || []);   // (from the first game on today's games are in the card on top, pages-wjcday.js)
    all.forEach(function (g) { if (!days[g.d]) { days[g.d] = []; order.push(g.d); } days[g.d].push(g); });
    order.sort();
    var day = function (d) { return '<h3 class="small wj-d">' + (d === today ? 'Today, ' : '') + esc(dayName(d)) + '</h3><ul class="list-plain wj-g">' + days[d].sort(function (a, b) { return etDate(a) - etDate(b); }).map(one).join('') + '</ul>'; };
    var fold = function (l, t) { return l.length ? '<details class="fine"><summary>' + t + '</summary>' + l.map(day).join('') + '</details>' : ''; };
    var after = order.filter(function (d) { return d0 && d > d0; }), before = order.filter(function (d) { return (!d0 || d < d0) && !(said && d === today); });
    return '<div class="card" id="wj-games"><h2>Games</h2><div class="hint">Our prospects = players on our teams who are on either roster (or on the camp list, until a roster is final). ' + (all.some(function (g) { return !g.a; }) ? esc(W.gamesNote || '') : 'Start times are Eastern (ET).') + '</div>' + (d0 ? day(d0) : '') +
      fold(after, 'The other days (' + after.length + '), playoffs included') + fold(before, d0 ? 'Days already played (' + before.length + ')' : 'All the games') + '</div>';
  }
  // home page to-do line, two weeks before the tournament until the day after it ends: your named prospects, how they did
  // last night (DP.wjcNews, once its file is loaded) and today's games for them
  DP.wjcTodo = function (me) {
    var D = me ? DP.wjcRows() : null; if (!D || !(D.W.games || []).length) return null;
    var W = D.W, E = DP.E, now = E.now(), st = etDate(W.games[0]), en = new Date(W.end + 'T23:59:00-07:00');
    if (st - now > 14 * 864e5) return null;
    var mine = D.rows.filter(function (r) { return r.p.gm === me && r.named; }), out = D.rows.filter(function (r) { return r.p.gm === me && r.out; });
    if (!mine.length && !out.length) return null;
    var last = DP.wjcShort;   // "H. Brzustewicz": one team can own two players with the same last name
    var names = function (rs, k) { return rs.slice(0, k).map(function (r) { return esc(last(r)) + ' ' + (FLAG[r.nat] || ''); }).join(', ') + (rs.length > k ? ' +' + (rs.length - k) : ''); };
    var outTxt = out.length ? ' · out: ' + out.map(function (r) { return esc(last(r)) + ' (' + (r.out.why || 'withdrew') + ')'; }).join(', ') : '';
    var today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
    var news = DP.wjcNews ? DP.wjcNews(me) : '';
    if (now > en || (DP.wjcDay && (DP.wjcDay() || {}).over)) return news && now - new Date(W.end + 'T00:00:00-05:00') < 2 * 864e5 ? ['', '🌍', news, '#/wjc'] : null;
    if (today < W.games[0].d) { // calendar days (Eastern) to opening day
      var dd = Math.round((Date.parse(W.games[0].d + 'T12:00:00Z') - Date.parse(today + 'T12:00:00Z')) / 864e5);
      return ['', '🌍', 'World Juniors ' + (dd === 1 ? 'tomorrow' : 'in ' + dd + ' days') + ': ' + (mine.length ? mine.length + ' of your prospects on a roster or camp list (' + names(mine, 4) + ')' : 'none of your prospects on a roster or camp list') + outTxt, '#/wjc'];
    }
    var all = W.games.concat(W.playoffs || []).filter(function (x) { return x.d === today && x.a && x.b; }), left = all.filter(function (x) { return !news || now - etDate(x) < 3 * 36e5; });   // with the lines so far, only the games still to come
    var g = left.map(function (x) {
      var who = mine.filter(function (r) { return r.nat === x.a || r.nat === x.b; });
      return who.length ? (FLAG[x.a] || '') + ' vs ' + (FLAG[x.b] || '') + ' ' + esc(etTime(x)) + ' (' + who.map(function (r) { return esc(last(r)); }).join(', ') + ')' : '';
    }).filter(Boolean);
    var po = (W.playoffs || []).filter(function (x) { return x.d === today && !(x.a && x.b) && (!news || now - etDate(x) < 3 * 36e5); });
    var pts = mine.map(function (r) { var t = DP.wjcLine(r.p); return t && !t.G ? t.pts : 0; }).reduce(function (a, b) { return a + b; }, 0);
    var tail = pts ? ' · ' + pts + ' point' + (pts === 1 ? '' : 's') + ' so far' : '';
    if (news) tail = '';
    if (g.length) return ['', '🌍', (news ? news + '. Today: ' + g.slice(0, 2).join(' · ') + (g.length > 2 ? ' and ' + (g.length - 2) + ' more' : '') : 'World Juniors today: ' + g.join(' · ')) + tail, '#/wjc'];
    if (po.length) return ['', '🌍', (news ? news + '. Today: ' : 'World Juniors today: ') + esc(po.map(function (x) { return x.g.replace(/ \d+$/, 's'); }).filter(function (x, i, A) { return A.indexOf(x) === i; }).join(', ')) + (mine.length && !news ? ' · ' + mine.length + ' of your prospects ' + (mine.length === 1 ? 'was' : 'were') + ' on a roster' : '') + tail, '#/wjc'];
    if (news) return ['', '🌍', news + (left.length < all.length ? '' : '. No games for yours today'), '#/wjc'];
    return ['', '🌍', 'World Juniors: ' + mine.length + ' of your prospects on a roster (' + names(mine, 4) + '), no games for them today' + tail, '#/wjc'];
  };
  DP.pages.wjc = {
    title: 'World Juniors',
    render: function (el, hsh) {
      var E = DP.E, me = DP.state.team, D = DP.wjcRows();
      var h = '<div class="page-head"><h1>' + ui.icon('wjc') + 'World Juniors</h1><p class="sub">Which of our prospects play, when, and how they do. A big tournament moves a prospect\'s stock.</p></div>';
      h += '<div id="wj-day"></div>';   // from the first game on: how the prospects did yesterday (pages-wjcday.js)
      if (!D) { el.innerHTML = h + '<div class="callout">Tournament details aren\'t loaded yet (tools/research/wjc.json).</div>'; return; }
      var W = D.W, g0 = (W.games || [])[0], st = g0 ? etDate(g0) : new Date(W.start + 'T17:00:00Z'), now = E.now();
      var cd = st > now ? countdown(st) : null;
      // calendar days (Eastern) to opening day, as the dashboard counts them (the whole days left read 7 here and 8 there.
      // HQ usability test); the exact time to the first game is in the tooltip
      var cdays = cd && g0 ? Math.round((Date.parse(g0.d + 'T12:00:00Z') - Date.parse(etToday() + 'T12:00:00Z')) / 864e5) : cd ? cd.d : 0;
      h += (cd ? '<div class="countdown"><div title="' + esc('Days to opening day; first game in ' + cd.text) + '"><div class="cd-n num">' + cdays + '</div><div class="cd-l">' + (cdays === 1 ? 'day' : 'days') + '</div></div><div class="cd-t">' : '<div class="small muted u-mt u-mb"><div>') + '<b>' + esc(W.name) + '</b>: ' + esc(U.date(new Date(W.start + 'T12:00:00Z'))) + ' – ' + esc(U.date(new Date(W.end + 'T12:00:00Z'))) + ', ' + esc((W.venues || []).join(' and ')) + '. ' + esc(W.eligibility || '') + '</div></div>';
      var rows = D.rows, owned = rows.filter(function (r) { return r.owned; }), named = rows.filter(function (r) { return r.named; }), fin = named.filter(function (r) { return DP.wjcFinal(W, r.named); }).length;
      h += '<div class="grid g2">' + (me ? mineCard(W, rows, me) : '') + gamesCard(W, rows, me) + '</div>';
      h += wjcLeaders(rows, me);
      // the ten countries: who of ours is on each list; how the lists stand is behind a click
      h += '<div class="grid g2 u-mt">' + Object.keys(W.groups || {}).map(function (g) {
        var G = W.groups[g], notes = G.teams.filter(function (c) { return (W.rosterNotes || {})[c]; });
        var tb = DP.wjcTable(W, g), on1 = tb.some(function (r) { return r.gp; });   // from the first result on: in the order of the standings
        return '<div class="card"><h2>Group ' + esc(g) + ' <span class="faint small">' + esc(G.venue) + '</span></h2>' + (on1 ? '<div class="hint">The first four reach the quarterfinals. Three points for a win, two for one in overtime or a shootout, one for losing there.</div>' : '') + '<ul class="list-plain wj-gr">' + (on1 ? tb : G.teams.map(function (c) { return { c: c }; })).map(function (r, i) {
          var c = r.c, fate = on1 ? DP.wjcOut(W, c) : '', rec = on1 ? '<br><span class="small"><b class="num">' + r.pts + '</b> point' + (r.pts === 1 ? '' : 's') + ' <span class="muted">· ' + r.gp + ' GP · <span class="nw">' + (r.w + r.ow) + '-' + (r.l + r.ol) + (r.ow + r.ol ? ' (' + [r.ow ? r.ow + ' won' : '', r.ol ? r.ol + ' lost' : ''].filter(Boolean).join(', ') + ' in OT)' : '') + '</span> · <span class="nw">goals ' + r.gf + '–' + r.ga + '</span></span></span>' + (fate ? '<br><span class="small">' + esc(fate.replace(/^./, function (x) { return x.toUpperCase(); })) + '</span>' : '') : '';
          var on = owned.filter(function (r) { return r.named === c; }), has = (W.rosters || {})[c], my = me ? on.filter(function (r) { return r.p.gm === me; }).length : 0;
          return '<li' + (on1 && i === 4 ? ' class="wj-cut"' : '') + '><span>' + (on1 ? '<span class="num muted">' + (i + 1) + '.</span> ' : '') + (FLAG[c] || '') + ' <b>' + esc(NATION[c] || c) + '</b> ' + (on1 && has && DP.wjcFinal(W, c) ? '' : has ? DP.wjcFinal(W, c) ? '<span class="badge good">final roster</span>' : '<span class="badge">camp list</span>' : '<span class="badge">no list yet</span>') + rec + '</span>' +
            '<span class="u-right small muted">' + (has ? (on.length || 'none') + ' of ours' + (my ? (on1 ? '<br>' : ', ') + '<b>' + my + ' yours</b>' : '') : '') + '</span></li>';
        }).join('') + '</ul>' + (notes.length ? '<details class="fine"><summary>How each roster stands</summary>' + notes.map(function (c) { return '<p class="small"><b>' + esc(NATION[c] || c) + ':</b> ' + esc(W.rosterNotes[c]) + '.</p>'; }).join('') + '</details>' : '') + '</div>';
      }).join('') + '</div>';
      if ((W.status || []).length) h += '<details class="fine small"><summary>Roster news (' + W.status.length + ')</summary>' + W.status.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</details>';
      h += '<div class="u-mt card flush"><h2>Everyone young enough</h2><div class="hint">' + rows.length + ' prospects on the site were born in ' + W.born + ' or later, ' + owned.length + ' of them on our teams. ' + named.length + ' are on a list (' + fin + ' on final rosters). The ' + owned.filter(function (r) { return r.nhl; }).length + ' already in the NHL usually stay with their teams. Stock = the Prospect Radar\'s score.</div><div id="wj-t" class="u-pad u-padb"></div></div>';
      h += '<details class="fine small muted"><summary>Sources (checked ' + esc(W.checked || '') + ')</summary><p>' + (W.sources || []).map(function (x) { return '<a target="_blank" rel="noopener" href="' + esc(x.url) + '">' + esc(x.name) + '</a>'; }).join(' · ') + '.</p></details>';
      el.innerHTML = h;
      if (DP.wjcDraw) DP.wjcDraw(U.qs('#wj-day', el));
      var natOpts = [['', 'All']].concat(Object.keys(D.teams).map(function (c) { return [c, (NATION[c] || c)]; })).concat([['other', 'Not playing']]);
      ui.table(U.qs('#wj-t', el), {
        rows: rows, sort: 'stock', csv: 'world-juniors-watch-list.csv', search: function (r) { return r.p.n + ' ' + (NATION[r.nat] || r.nat || ''); },
        rowCls: function (r) { return r.p.gm && r.p.gm === me ? 'mine' : ''; },
        filters: [{ l: 'Owner', def: 'owned', opts: [['', 'Everyone'], ['owned', 'Owned'], ['mine', 'My team'], ['un', 'Not owned']], fn: function (r, v) { return v === 'owned' ? r.owned : v === 'mine' ? r.p.gm === me : !r.owned; } },
          { l: 'Country', opts: natOpts, fn: function (r, v) { return v === 'other' ? !r.g : r.nat === v; } },
          { l: 'Show', opts: [['', 'All'], ['go', 'Not in the NHL'], ['nhl', 'In the NHL']], fn: function (r, v) { return v === 'nhl' ? r.nhl : !r.nhl; } }],
        cols: [
          { k: 'n', l: 'Player', v: function (r) { return r.p.n; }, f: function (r) { return r.r ? '<span class="pc">' + ui.pos(r.p) + '<span class="pct"><a class="plink" href="' + U.hash('radar', null, { p: r.r.key }) + '">' + esc(r.p.n) + '</a> <span class="faint small">' + esc(r.p.t || '') + '</span></span></span>' : ui.pcell(r.p, { pos: 1 }); } },
          { k: 'nat', ph: 1, l: 'Country', v: function (r) { return NATION[r.nat] || r.nat || ''; }, f: function (r) { return '<span class="nw" title="' + esc(NATION[r.nat] || r.nat || '') + '">' + (FLAG[r.nat] || '') + ' <span class="no-ph">' + esc(NATION[r.nat] || r.nat || '–') + '</span><span class="ph-only">' + esc(r.nat || '–') + '</span></span>' + (!r.g ? ' <span class="faint small">' + (r.nat === 'RUS' ? 'can\'t play' : 'not in the top group') + '</span>' : '') + (r.onFile ? ' <span class="faint small">(nationality on file: ' + esc(NATION[r.onFile] || r.onFile) + ')</span>' : ''); } },
          { k: 'dob', l: 'Born', v: function (r) { return r.p.dob; }, f: function (r) { return '<span class="small nw">' + esc(U.dateY ? U.dateY(r.p.dob) : r.p.dob) + '</span>'; } },
          { k: 'gm', ph: 1, l: 'Owner', v: function (r) { return r.p.gm || 'zz'; }, f: function (r) { return r.p.gm ? U.teamLabel(r.p.gm) : '<span class="faint">' + (r.r && r.r.x && !r.r.x.inPool ? 'not in Fantrax' : 'unowned') + '</span>'; }, asc: true },
          { k: 'where', l: 'Playing now', v: function (r) { return r.nhl ? 'NHL' : r.r && r.r.where ? r.r.where.lg : ''; }, f: function (r) { var dn = r.r && r.r.down ? ' <span class="faint small nw">(off the NHL roster, seen ' + esc(U.date(new Date(r.r.down + 'T12:00:00Z'))) + ')</span>' : ''; return r.nhl ? '<span class="badge info">NHL</span>' : r.r && r.r.where ? esc(r.r.where.lg) + ' <span class="faint small">' + esc(r.r.where.team || '') + '</span>' + dn : dn ? dn.replace(/^ /, '') : '–'; } },
          { k: 'line', l: 'This season', cls: 'nw', v: null, f: function (r) { var l = r.r && r.r.lines && r.r.lines[0]; return l ? '<span class="small">' + esc(l[0]) + ' ' + (r.p.slot === 'G' || r.p.G ? l[2] + ' GP' : l[2] + ' GP, ' + l[3] + '-' + l[4] + '-' + l[5]) + '</span>' : '<span class="faint small">–</span>'; } },
          { k: 'tour', ph: 1, l: 'At the tournament', v: function (r) { var t = DP.wjcLine(r.p); return t ? (t.G ? t.gp : t.pts + t.gp / 100) : null; }, f: function (r) { var t = DP.wjcLine(r.p); return t ? '<span class="small nw">' + esc(wjcText(t)) + '</span>' : '<span class="faint small">–</span>'; } },
          { k: 'stock', l: 'Stock', cls: 'num', v: function (r) { return r.r ? r.r.stock : null; }, f: function (r) { return r.r ? U.fmt(r.r.stock, 1) + ' <span class="faint small">#' + r.r.rank + '</span>' : '<span class="faint">–</span>'; } },
          { k: 'named', ph: 1, l: 'Roster', v: function (r) { return r.named ? 1 : r.out ? -1 : 0; }, f: function (r) { return r.named ? (DP.wjcFinal(W, r.named) ? '<span class="badge good">named</span>' : '<span class="badge" title="On a camp or preliminary list: can still be cut">camp list</span>') : r.out ? '<span class="badge warn">' + (r.out.why === 'injured' ? 'out, injured' : r.out.why || 'withdrew') + '</span> <span class="faint small nw">' + esc(U.date(new Date(r.out.d + 'T12:00:00Z'))) + '</span>' : '<span class="faint small">–</span>'; } }
        ].filter(function (c) { return c.k !== 'tour' || rows.some(function (r) { return DP.wjcLine(r.p); }); })   // (empty until the first games)
      });
    }
  };
})();
