/* Dynasty Puck HQ - Commissioner Checks (#/commish) and the commissioner's week in short (DP.commishWeek). */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};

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
    var wi = E.lockWeek(), lineups = wi === null ? [] : E.teams.filter(function (t) { return !isOut(t); }).map(function (t) { return { t: t, c: DP.lineupChk(t, wi), shape: DP.lineupShape(t) }; });
    return { teams: teams, lim: lim, gmiss: gmiss, irHealthy: irHealthy, grads: grads, soon: soon, gradBad: gradBad, gradLog: !!G, late: late, clash: DP.typeClash ? DP.typeClash() : [], lineups: lineups, wi: wi, asOf: asOf, minGP: minGP };
  };
  // hardly any contract of this summer's auction is on the contract sheet (from the build: L.meta.fewSales = [how many, the fewest
  // expected]): what's missing, what it does to the site and what to do. '' when there are enough. Data & Updates says it too
  DP.fewSales = function () {
    var E = DP.E, f = DP.meta.fewSales; if (!f) return '';
    var y = E.Y0, off = E.P.filter(function (p) { return p.gm && p.ct === 'BID' && p.c && p.c.src === 'fantrax'; }).length, A = E.auction || {};
    return '<b>The ' + y + ' auction is mostly missing from the contract sheet:</b> it has ' + f[0] + (f[0] === 1 ? ' contract' : ' contracts') + ' won there (BID, with ' + y + ' under Contract Signed), and the site expects at least ' + f[1] + ', two a team.' +
      (off ? ' Fantrax has ' + off + ' more, whose length the site can only work out from the salary.' : '') +
      (A.none ? ' Until the rest is there, the site has no projected auction prices.' : A.y && A.y !== y ? ' Until the rest is there, projected auction prices go by the ' + A.y + ' auction.' : '') +
      ' To fix it, paste the auction\'s results into the sheet and upload it again under the same name.';
  };
  // what the commissioner has to act on this week, worst first: { lv: 2 against a rule, 1 to look at, 0 to know, t: html,
  // say: a message to the manager, to: the team }
  var andList = function (a) { return a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || ''; };
  DP.commishWeek = function (X) {
    var E = DP.E, out = [], now = E.now(), wk = X.wi !== null ? E.weeks[X.wi] : null, L = DP.league, week = U.wk(wk);
    var add = function (lv, to, t, say) { out.push({ lv: lv, to: to, t: t, say: say || '' }); }, team = function (t) { return U.teamChip(t, { link: 1 }); };
    var names = function (a) { return andList(a.map(function (p) { return p.n; })); }, links = function (a) { return andList(a.map(function (p) { return ui.plink(p); })); };
    // once the season is over, this season's cap, IR slots and staying up or down are behind everybody: nothing to write to a manager about
    var over = E.seasonOver();
    X.teams.forEach(function (r) {
      if (r.space < 0 && !over) add(2, r.t, team(r.t) + ' is <b>' + U.m(-r.space) + ' over the cap</b>.', 'Your team is ' + U.m(-r.space) + ' over the ' + DP.sy(0) + ' cap. Please get under it.');
      if (r.ar > X.lim) add(2, r.t, team(r.t) + ' has <b>' + r.ar + ' players</b> on Active + Bench; the limit is ' + X.lim + '.', 'You have ' + r.ar + ' players on your active roster and bench; the limit is ' + X.lim + '.');
    });
    X.late.forEach(function (tr) { add(2, null, '<b>A trade after the deadline:</b> ' + tr.teams.map(function (t) { return team(t); }).join(' and ') + ', ' + esc(U.moveDate(tr)) + '.'); });
    // the graduation rule: on the active roster at graduation or promoted since = he stays up (gradNote; L.grads from the build)
    if (!over) X.gradBad.forEach(function (x) {
      var g = x.g; add(2, x.t, team(x.t) + ': ' + ui.plink(x.p) + ' <b>is in the minors, but has to stay up</b>. He graduated ' + (g[0] ? U.date(new Date(g[0] + 'T12:00:00Z')).replace(/,.*/, '') : 'before the season') + ' and has been on the active roster since.', x.p.n + ' has graduated and has been on your active roster since, so he can\'t go back to the minors. Please move him up or release him.');
    });
    // (from two weeks before the lock on: in July every team was told that its goalies would miss the minimum in week 1)
    var lk = X.wi !== null && E.lockTime(X.wi), near = !lk || lk - now < 14 * 864e5;
    if (near) X.lineups.forEach(function (r) {
      var c = r.c, lock = wk && E.lockTime(X.wi) ? U.leagueTime(E.lockTime(X.wi), { weekday: 'short', month: 'short', day: 'numeric' }) : '', w = [], m = [];
      if (!c) { w.push('no lineup set'); m.push('no lineup is set'); } else {
        if (r.shape) { w.push(r.shape + ' in the lineup'); m.push('there are ' + r.shape); }
        if (c.hurt.length) { w.push('starting ' + links(c.hurt) + ', injured'); m.push(names(c.hurt) + (c.hurt.length > 1 ? ' are' : ' is') + ' injured'); }
        if (c.dead.length) { w.push(links(c.dead) + ' without a game'); m.push(names(c.dead) + (c.dead.length > 1 ? ' have' : ' has') + ' no games'); }
        if (c.gFailSet > 0.12) { w.push(U.odds(c.gFailSet) + ' risk of missing the ' + X.minGP + '-goalie-game minimum'); m.push('there\'s ' + U.an(U.odds(c.gFailSet)) + ' chance your goalies play fewer than ' + X.minGP + ' games'); }
      }
      if (w.length) add(!c || c.gFailSet > 0.3 ? 1.5 : 1, r.t, team(r.t) + ': ' + w.join('; ') + '.', week + ' locks ' + lock + '. In the lineup you have now, ' + m.join('; ') + '.');
    });
    // prospects a few games short of graduating: the last days to choose where he spends the rest of the season
    if (!over) X.soon.forEach(function (x) {
      var g = x.left + ' NHL game' + (x.left > 1 ? 's' : ''), up = x.p.fs === 'A' || x.p.fs === 'R', gw = E.graduation(x.p).week, by = up && gw !== null && X.wi !== null && gw >= X.wi ? DP.lockDay(gw) : '';
      add(1, x.t, team(x.t) + ': ' + ui.plink(x.p) + ' graduates in ' + g + (up ? ', on the active roster: after that he can\'t go down' + (by ? ' (projected: ' + by + ' is the last lock to send him down at)' : '') + '.' : ', in the minors: he can stay there, but once promoted he stays up.'),
        x.p.n + ' graduates in ' + g + '. ' + (up ? 'He\'s on your active roster: once he graduates he can\'t go back to the minors this season' + (by ? ', and by the projection the lineup lock on ' + by + ' is the last one before that' : '') + '.' : 'He can stay in the minors after that, but once you promote him he can\'t go back down this season.'));
    });
    // in an IR slot, but on no injury list: one line and one message for each team (they stood in one line without a message, and
    // the text for the chat left them out)
    if (X.asOf && !over) E.teams.forEach(function (t) {
      var a = X.irHealthy.filter(function (x) { return x.t === t; }).map(function (x) { return x.p; }), s = a.length > 1; if (!s && !a.length) return;
      add(1, t, team(t) + ': ' + links(a) + (s ? ' are' : ' is') + ' in an IR slot, but not on the injury list. ' + (s ? 'Are they' : 'Is he') + ' still out?', names(a) + (s ? ' are in IR slots' : ' is in an IR slot') + ', but not on the injury list (Daily Faceoff, ' + U.date(new Date(X.asOf + 'T12:00:00Z')) + '). ' + (s ? 'Are they still out? If they\'re' : 'Is he still out? If he\'s') + ' back, please take ' + (s ? 'them' : 'him') + ' off IR.');   // (a question: the list can be behind)
    });
    // a contract type that isn't the same in the two places: the commissioner's own to fix, so no message
    X.clash.forEach(function (x) { add(1, x.p.gm, team(x.p.gm) + ': <b>Fantrax and the contract sheet disagree</b> on ' + ui.plink(x.p) + '. ' + esc(x.t) + '. The site follows Fantrax: correct whichever is wrong.'); });
    // a team with a new name in Fantrax (from the build): the site goes on with the one in the settings
    var ren = (L.fantrax || {}).renamed || {}; E.teams.filter(function (t) { return ren[t]; }).forEach(function (t) {
      add(1, null, team(t) + ' is called <b>' + esc(ren[t]) + '</b> in Fantrax. If that is the new name, change the team\'s <code>name</code> in the <a href="https://github.com/gavinpastreich/dynasty-puck/blob/main/config/league.json" target="_blank" rel="noopener">settings file</a>, and the next morning it\'s everywhere. If it\'s the old one, it still has to be changed in Fantrax.');
    });
    // what the last build couldn't use of the notice, the rule changes and the league's dates in the settings (tools/league_notes.py)
    (Array.isArray(DP.meta.setNotes) ? DP.meta.setNotes : []).forEach(function (x) { add(1, null, '<b>In the settings file:</b> ' + esc(x).replace(/`([^`]+)`/g, '<code>$1</code>')); });
    if (DP.fewSales()) add(1, null, DP.fewSales());
    // and of the last draft's file (tools/draft_file.py)
    (Array.isArray(DP.meta.draftNotes) ? DP.meta.draftNotes : []).forEach(function (x) { add(1, null, '<b>In the draft\'s file:</b> ' + esc(x)); });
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
    // under the cap only as long as somebody is on IR: nothing to rule on, something to know (the Trade Deadline's "with IR back")
    if (!over) X.teams.forEach(function (r) {
      var c = r.space < 0 ? null : E.capWithIR(r.t); if (!c || c.low > -0.0005) return;
      add(0, r.t, team(r.t) + ' has ' + U.m(r.space) + ' of cap space now, but would be <b>' + U.m(-c.low) + ' over</b> once ' + links(c.back.map(function (x) { return x.p; })) + (c.back.length > 1 ? ' are' : ' is') + ' back from IR. Not against a rule today.');
    });
    return out.map(function (x, i) { x.i = i; return x; }).sort(function (a, b) { return b.lv - a.lv || a.i - b.i; });
  };
  DP.pages.commish = {
    title: 'Commissioner Checks',
    render: function (el) {
      var E = DP.E, X = DP.commishChecks(), me = DP.state.team;
      var flags = X.teams.filter(function (r) { return r.space < 0 || r.ar > X.lim; }).length + X.late.length;
      // with old Fantrax rosters the cap and roster checks are as of that day, not now: no green light on them
      var stale = U.fxStale();
      var h = '<div class="page-head"><h1>' + ui.icon('commish') + 'Commissioner Checks</h1><p class="sub">The league rules, checked every night against Fantrax, the weekly results and the injury lists. Flags to look at, not rulings: one can have a good reason.</p></div>';
      // one list to act on (4.9), with a message for each manager
      var W = DP.commishWeek(X), wn = X.wi !== null ? E.weeks[X.wi] : null, told = W.filter(function (x) { return x.say; });
      DP.chat.make.cmweek = function (k) {
        if (k !== 'all') return U.teamName(W[+k].to) + ': ' + W[+k].say;
        var by = {}, ord = []; told.forEach(function (x) { if (!by[x.to]) { by[x.to] = []; ord.push(x.to); } by[x.to].push(x.say); });
        return [(wn && E.lockTime(X.wi) ? (wn.po ? 'Playoff round ' + wn.po : 'Week ' + wn.n) + ' locks ' + U.leagueTime(E.lockTime(X.wi), { weekday: 'short', month: 'short', day: 'numeric' }) + '. ' : '') + 'To look at before then:', ''].concat(ord.map(function (t) { return U.teamName(t) + ': ' + by[t].map(function (s) { return s.replace(/^(Week \d+|Playoff round \d+) locks [^.]*\. /, ''); }).join(' '); })).join('\n');
      };
      // a phone shows what needs somebody, and the notes after it behind "Show all"
      var shown = Math.max(8, W.filter(function (x) { return x.lv >= 1; }).length);
      h += '<div class="card u-mb" id="cm-week"><h2>This week' + (told.length > 1 ? '<span class="u-right">' + DP.chat.btn('cmweek', 'all', 'Copy for the chat') + '</span>' : '') + '</h2><div class="hint">What needs you or a manager' + (X.wi !== null ? ' before week ' + (X.wi + 1) + ' ' + esc(DP.lockText(X.wi)) : '') + ', most urgent first. Copy makes a message for that manager.</div>' +
        (W.length ? '<ul class="list-plain cm-l">' + W.map(function (x, k) { return '<li' + (k >= shown ? ' class="xrowm"' : '') + '><span class="badge ' + (x.lv >= 2 ? 'bad' : x.lv >= 1 ? 'warn' : '') + '">' + (x.lv >= 2 ? 'Rule' : x.lv >= 1 ? 'Look' : 'Info') + '</span><span class="cm-t">' + x.t + '</span>' + (x.say ? DP.chat.btn('cmweek', k, 'Copy', undefined, 'Copy the message' + (x.to ? ' to ' + U.teamName(x.to) : '')) : '') + '</li>'; }).join('') + '</ul>' + ui.xmore(W.length, shown) : '<p class="small muted">✓ Nothing to do.</p>') + '</div>';
      if (stale) h += '<div class="callout warn"><b>To do: the Fantrax API key.</b> The cap and roster checks here use Fantrax\'s rosters from ' + esc(U.fxText()) + ', the last time Fantrax answered: ' + (flags ? '' : 'no team was over the cap or the roster limit then, but ') + 'moves since then aren\'t checked. Fantrax\'s league API needs a key: save it as the GitHub secret <code>FANTRAX_API_KEY</code> (steps in <a href="https://github.com/gavinpastreich/dynasty-puck/blob/main/docs/COMMISSIONER.md" target="_blank" rel="noopener">docs/COMMISSIONER.md</a>) and the next refresh brings everything up to date.</div>';
      else if (!flags) {
        var later = E.seasonOver() ? [] : X.teams.filter(function (r) { return E.capWithIR(r.t).low < -0.0005; });
        h += '<div class="callout good">✓ No team is over the cap or the roster limit' + (X.late.length ? '' : ', and no trade is dated after the deadline') + '.' + (later.length ? ' With ' + (later.length > 1 ? 'their' : 'its') + ' injured players back ' + andList(later.map(function (r) { return esc(U.teamName(r.t)); })) + ' would be over the cap.' : '') + '</div>';
      }
      // on a phone the cards under "This week" start as a line: what needs somebody is in that list already
      var fold = function (t) { return ' data-fold="' + esc(t) + '"'; }, low = X.teams.slice().sort(function (a, b) { return a.space - b.space; })[0], last = X.gmiss[X.gmiss.length - 1];
      h += '<div class="u-mt card flush"' + (low ? fold((low.space < 0 ? 'Over the cap: ' : 'Least space: ') + U.teamName(low.t) + ', ' + U.m(low.space)) : '') + '><h2>Cap and roster, every team</h2><div class="hint">' + DP.sy(0) + ' cap space against each team\'s own cap (traded cap included), what IR and Minors slots take off it, dead cap from dropped contracts, and Active + Bench count (limit ' + X.lim + ').</div><div id="cm-cap" class="u-pad u-padb"></div></div>';
      h += '<div class="u-mt grid g2 tall3">';
      h += '<div class="card"' + fold(last ? X.gmiss.length + ' this season, the last by ' + U.teamName(last.t) + ' in week ' + last.n : 'None this season') + '><h2>Goalie minimum misses</h2><div class="hint">' + (X.gmiss.length ? '<b>' + X.gmiss.length + ' this season.</b> ' : '') + 'Weeks a team\'s locked lineup had fewer than ' + X.minGP + ' goalie games, which loses ' + esc(E.gMinLabel()) + ' (' + esc(E.gMinWhy()) + ').</div>' +
        (X.gmiss.length ? '<ul class="list-plain">' + X.gmiss.map(function (x) { return '<li>' + U.teamChip(x.t, { link: 1 }) + '<span class="u-right small muted">week ' + x.n + ' · ' + x.g + ' goalie GP · <a href="' + U.hash('live', null, { w: x.n }) + '" aria-label="box score of week ' + x.n + '">box score</a></span></li>'; }).join('') + '</ul>' : '<p class="small muted">None this season.</p>') + '</div>';
      h += '<div class="card"' + fold(!X.asOf ? 'The injury list didn\'t load' : !X.irHealthy.length ? 'Nobody' : X.irHealthy.slice(0, 3).map(function (x) { return x.p.n; }).join(', ') + (X.irHealthy.length > 3 ? ' and ' + (X.irHealthy.length - 3) + ' more' : '')) + '><h2>In an IR slot, not on the injury list</h2><div class="hint">IR slots take a player\'s salary off this season\'s cap. ' + (X.irHealthy.length > 1 ? 'These ' + X.irHealthy.length + ' players aren' : 'A player here isn') + '\'t on Daily Faceoff\'s injury lists' + (X.asOf ? ' (' + esc(U.date(new Date(X.asOf + 'T12:00:00Z'))) + ')' : '') + '. Back again, or still out and the list hasn\'t caught up: only the manager knows, so it\'s a question.</div>' +
        (!X.asOf ? '<p class="small muted">The injury list didn\'t load, so this can\'t be checked.</p>' : X.irHealthy.length ? '<ul class="list-plain">' + X.irHealthy.map(function (x) { return '<li>' + ui.pcell(x.p, { pos: 1 }) + '<span class="u-right small muted">' + U.teamLabel(x.t) + ' · ' + U.sal(x.p.sal26) + ' off the cap</span></li>'; }).join('') + '</ul>' : '<p class="small muted">Every IR slot holds a player on the injury list.</p>') + '</div>';
      h += '<div class="card"' + fold(!X.grads.length ? 'None yet' : X.grads.length + (E.seasonOver() ? ', an ELC to sign this summer' : ', at $0 for the rest of this season') + (X.gradBad.length ? '; ' + X.gradBad.length + ' went back down' : '')) + '><h2>MNR players past the graduation line</h2><div class="hint">' + (X.grads.length ? '<b>' + X.grads.length + ' so far.</b> ' : '') + esc(E.RULES.gradNote || '') + (X.gradLog && X.grads.length && !X.gradBad.length ? ' <b>Checked against each night\'s rosters: nobody has gone back down.</b>' : '') + '</div>' +
        (X.grads.length ? '<ul class="list-plain">' + X.grads.map(function (x) { return '<li>' + ui.pcell(x.p, { pos: 1 }) + '<span class="u-right small muted">' + U.teamLabel(x.t) + ' · ' + x.p.cgp + '/' + x.p.gradThr + ' GP · ' + esc((DP.SLOT_NAME || {})[x.p.fs] || x.p.fs || '') + '</span></li>'; }).join('') + '</ul>' : '<p class="small muted">None yet.</p>') + '</div>';
      var bad = X.lineups.filter(function (r) { return !r.c || r.shape || r.c.gFailSet > 0.12 || r.c.hurt.length || r.c.dead.length; });
      h += '<div class="card"' + fold(X.wi === null ? 'No locks left' : bad.length ? bad.length + (bad.length === 1 ? ' team' : ' teams') + ' to look at' : 'Every team is ready') + '><h2>Next lock: lineups</h2><div class="hint">' + (X.wi !== null ? esc(DP.lockText(X.wi).replace(/^l/, 'L')) + '. Teams with no Fantrax lineup, injured or idle starters, or a real risk of missing the goalie minimum.' : 'No locks left.') + '</div>' +
        (X.lineups.length ? bad.length ? '<ul class="list-plain">' + bad.map(function (r) {
            var why = !r.c ? 'no lineup set' : [r.shape || '', r.c.gFailSet > 0.12 ? U.odds(r.c.gFailSet) + ' goalie-minimum risk' : '', r.c.hurt.length ? r.c.hurt.length + ' injured starter' + (r.c.hurt.length > 1 ? 's' : '') : '', r.c.dead.length ? r.c.dead.length + ' starter' + (r.c.dead.length > 1 ? 's' : '') + ' with no games' : ''].filter(Boolean).join(' · ');
            return '<li>' + U.teamChip(r.t, { link: 1 }) + '<span class="u-right small ' + (!r.c || r.c.gFailSet > 0.3 ? 'bad' : 'warn') + '">' + why + '</span></li>';
          }).join('') + '</ul>' : '<p class="small muted">✓ Every team has a lineup with healthy, playing starters.</p>' : '') + '</div>';
      h += '</div>';
      // (a contract type Fantrax and the contract sheet disagree on is under "This week": it stood at the foot of this page only)
      if (X.clash.length) h += '<p class="small muted u-mt">Where Fantrax and the contract sheet disagree on a contract type (under This week), the site follows Fantrax: his contract years, RFA/UFA status and cap numbers come from the Fantrax type.</p>';
      var sc = DP.sheetCalls ? DP.sheetCalls() : null, nm = function (a) { return a.map(function (p) { return ui.plink(p) + ' (' + esc(U.teamName(p.gm)) + ')'; }).join(', '); };
      if (sc && (sc.sheetOnly.length || sc.planOnly.length)) h += '<div class="u-mt callout warn"><b>Next summer\'s decisions:</b> ' + (sc.sheetOnly.length ? 'on the contract sheet\'s list, but not among the Offseason Planner\'s decisions: ' + nm(sc.sheetOnly) + '. ' : '') + (sc.planOnly.length ? 'in the planner, but not on the sheet\'s list: ' + nm(sc.planOnly) + '. ' : '') + 'Check the contract: type, last season, age.</div>';
      if (X.late.length) h += '<div class="u-mt callout bad"><b>Trades dated after the deadline:</b> ' + X.late.map(function (tr) { return esc(U.moveDay(tr)) + ' ' + tr.teams.map(esc).join(' / '); }).join('; ') + '.</div>';
      if (DP.dataTools) h += '<details class="u-mt card fold" id="cm-tools"><summary><h2>Files, export and rebuild</h2></summary><div class="hint">Changes you make here stay in <b>this browser only</b>; the note on top of <a href="#/data">Data & updates</a> takes them back. For everyone else the nightly build does it.</div>' + DP.dataTools.html() + '</details>';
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
})();
