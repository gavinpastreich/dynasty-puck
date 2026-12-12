/* Dynasty Puck HQ - "Potential fantasy app replacement": commissioner console and the "Fantrax vs our own app" page. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var FX = DP.FX;

  // ================================================================== Commissioner
  // league-vote review: the AI managers' votes (FX.tradeVotes) and a button to close the vote
  function voteHtml(t) {
    var v = FX.tradeVotes(t);
    return '<span class="small fxvote" title="AI managers veto when the HQ model has one side ahead by more than about 30% of the value changing hands (model gap here: ' + Math.round(v.lop * 100) + '%)">🗳️ ' + v.veto.length + ' of ' + v.voters.length + ' to veto' + (v.veto.length ? ' <span class="faint">(' + v.veto.map(function (x) { return esc(U.teamAbbr(x)); }).join(', ') + ')</span>' : '') + '</span>' +
      '<button class="btn sm ' + (v.pass ? 'primary' : '') + '" type="button" data-' + (v.pass ? 'ok' : 'veto') + '="' + t.id + '">Close the vote: ' + (v.pass ? 'it passes' : 'vetoed') + '</button>';
  }
  DP.pages['app-commish'] = {
    title: 'Commissioner · app prototype',
    render: function (el) {
      var E = DP.E, s = FX.st(), set = s.set, R = E.RULES;
      var h = FX.head('🧑‍⚖️ Commissioner', 'League settings, trade review, waivers and a health check of every roster. In a real version only the commissioner sees this page and every change is logged for the league.');
      var review = s.trades.filter(function (t) { return t.status === 'review'; });
      h += '<div class="grid g2"><div class="card"><h2>Trades waiting for review</h2>' + (review.length ? '<ul class="list-plain">' + review.map(function (t) {
        var lb = function (ks) { return ks.map(function (k) { if (k.indexOf('p:') === 0) { var p = E.byId[k.slice(2)]; return p ? esc(p.n) : '?'; } var pk = E.pickByKey(k.slice(2)); return pk ? esc(E.pickLabel(pk)) : '?'; }).join(', '); };
        return '<li><span class="small">' + U.teamBadge(t.from, 'sm') + ' <b>' + esc(U.teamAbbr(t.from)) + '</b> gives ' + lb(t.give) + '<br>' + U.teamBadge(t.to, 'sm') + ' <b>' + esc(U.teamAbbr(t.to)) + '</b> gives ' + lb(t.get) + '</span><span class="grow"></span>' + (set.tradeReview === 'vote' ? voteHtml(t) : '<button class="btn sm primary" type="button" data-ok="' + t.id + '">Approve</button><button class="btn sm" type="button" data-veto="' + t.id + '">Veto</button>') + '</li>';
      }).join('') + '</ul>' : '<p class="small muted">Nothing to review.</p>') + '</div>';
      h += '<div class="card"><h2>Waivers</h2><p class="small">' + s.claims.length + ' claim' + (s.claims.length === 1 ? '' : 's') + ' pending. Priority: ' + FX.priority().map(function (t) { return esc(U.teamAbbr(t)); }).join(' › ') + ' (' + (set.waivers === 'rolling' ? 'rolling: a winning claim sends the team to the back' : 'reverse standings, reset weekly') + ').</p><button class="btn" type="button" id="cm-wv">Process waivers now</button></div></div>';
      // settings
      var f = function (id, label, input, note) { return '<div class="fxset"><label for="' + id + '">' + label + '</label>' + input + (note ? '<div class="small faint">' + note + '</div>' : '') + '</div>'; };
      var num = function (id, v, step, min, max) { return '<input id="' + id + '" type="number" value="' + v + '" step="' + (step || 1) + '" min="' + (min || 0) + '"' + (max ? ' max="' + max + '"' : '') + '>'; };
      var selc = function (id, v, opts) { return '<select id="' + id + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (String(v) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>'; };
      h += '<div class="card" style="margin-top:14px"><h2>League settings</h2><div class="hint">The league\'s real rules come from config/league.json (shown for reference); the app settings below change this sandbox.</div><div class="fxsets">' +
        f('cm-ros', 'Active roster + bench', num('cm-ros', set.rosterMax, 1, 18, 30), 'Fantrax: ' + (((DP.league.fantrax || {}).roster || {}).maxTotalPlayers || 23)) +
        f('cm-bn', 'Bench slots', num('cm-bn', set.lineup.BN, 1, 0, 8), 'Lineup: ' + set.lineup.F + ' F / ' + set.lineup.D + ' D / ' + set.lineup.G + ' G') +
        f('cm-wvt', 'Waivers', selc('cm-wvt', set.waivers, [['rolling', 'Rolling priority'], ['reverse', 'Reverse standings']])) +
        f('cm-wvh', 'Waiver period (hours)', num('cm-wvh', set.waiverHours, 1, 0, 96)) +
        f('cm-tr', 'Trade review', selc('cm-tr', set.tradeReview, [['commish', 'Commissioner approves'], ['vote', 'League vote (veto by majority)'], ['none', 'None: trades go through at once']])) +
        f('cm-trh', 'Review period (hours)', num('cm-trh', set.reviewHours, 1, 0, 72)) +
        f('cm-dl', 'Trade deadline', selc('cm-dl', set.deadline === false ? 'off' : 'on', [['on', 'Enforced'], ['off', 'Off (sandbox only)']]), E.deadlineText() ? 'League setting: ' + esc(E.deadlineText()) : 'No deadline in the league settings') +
        f('cm-fa', 'FA contract salary ($M)', num('cm-fa', set.faSalary, 0.1, 0.5, 5), 'League minimum: ' + U.m(R.minSalary, 1)) +
        f('cm-lots', 'Auction: players up at once', num('cm-lots', set.lots, 1, 1, 8), 'CouchManagers leagues often run 3-10') +
        f('cm-clock', 'Auction clock (seconds, practice)', num('cm-clock', set.clock, 1, 5, 120), 'A real slow auction: 8-24 hours per bid') +
        f('cm-step', 'Auction bid step ($M)', num('cm-step', set.bidStep, 0.05, 0.05, 1)) +
        f('cm-pace', 'AI bidding pace', selc('cm-pace', set.aiPace, [[0.5, 'Calm'], [1, 'Normal'], [2, 'Frantic']])) +
        f('cm-pick', 'Draft pick clock (seconds, practice)', num('cm-pick', set.pickClock, 1, 5, 300)) +
        '</div><button class="btn primary" type="button" id="cm-save">Save settings</button> <button class="btn ghost" type="button" id="cm-def">Back to defaults</button></div>';
      // league rules reference
      h += '<div class="card" style="margin-top:14px"><h2>League rules in force</h2><ul class="small fxrules">' +
        '<li><b>Categories:</b> ' + E.CATS.map(function (c) { return esc(c.l); }).join(', ') + ' (GAA: lower wins). Weekly head to head; standings = category W-L-T.</li>' +
        '<li><b>Lineups:</b> ' + R.lineup.F + ' F / ' + R.lineup.D + ' D / ' + R.lineup.G + ' G + ' + R.lineup.bench + ' bench, locked weekly. Goalie minimum: ' + R.goalieMinGP + ' GP or all four goalie categories are lost.</li>' +
        '<li><b>Cap:</b> ' + E.YEARS.slice(0, 3).map(function (y, i) { return esc(y) + ' ' + U.m(E.capY(i), 1); }).join(' · ') + '. IR and Minors slots are off the current season\'s cap.</li>' +
        '<li><b>Dead cap:</b> ' + Math.round(R.deadCapPct * 100) + '% of every remaining year when a ' + (R.deadCapContracts || []).join('/') + ' contract is dropped.</li>' +
        '<li><b>MNR graduation:</b> ' + R.gradSkater + ' career NHL GP (skaters) / ' + R.gradGoalie + ' (goalies). ' + esc(R.gradNote || '') + '</li>' +
        '<li><b>ELC:</b> ' + U.m(R.elcSalary, 1) + ' for 1 or 2 years. <b>Hometown discount:</b> ' + Math.round((R.htdPct || 0) * 100) + '% off the winning bid.</li></ul><p class="small"><a href="#/rules">Full rules and methods in HQ →</a></p></div>';
      // health check
      h += '<div class="card" style="margin-top:14px"><h2>Roster health check</h2><div class="tbl-wrap"><table class="t fxhealth stackm"><thead><tr><th>Team</th><th class="num">Roster</th><th class="num">Cap space</th><th>Issues</th></tr></thead><tbody>' + E.teams.map(function (t) {
        var iss = FX.issues(t), c = FX.cap(t);
        return '<tr><td>' + FX.chip(t) + '</td><td class="num" data-l="Roster">' + FX.nonMinors(t) + '/' + set.rosterMax + '</td><td class="num ' + (c.space < 0 ? 'bad' : '') + '" data-l="Cap space">' + U.m(c.space, 2) + '</td><td class="small">' + (iss.length ? iss.map(function (x) { return '<span class="' + (x.lvl === 'bad' ? 'bad' : 'warn') + '">' + x.t + '</span>'; }).join('<br>') : '<span class="good">OK</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div><p class="small faint">Uses the lineups in this app. The real Fantrax lineups are checked nightly on <a href="#/commish">Commissioner Checks</a> in HQ.</p></div>';
      // sandbox tools
      h += '<div class="card" style="margin-top:14px"><h2>Sandbox</h2><p class="small">Saved on this device: ' + s.log.length + ' moves, ' + s.trades.length + ' trades, ' + s.board.length + ' posts' + (s.au ? ', an auction' : '') + (s.dr ? ', a draft' : '') + '. Started ' + esc(FX.ago(s.at)) + ' from data of ' + esc(s.built ? new Date(s.built).toLocaleString() : '?') + '.</p><div class="controls"><button class="btn" type="button" id="cm-sync">Re-sync rosters with the real league</button><button class="btn" type="button" id="cm-exp">⬇ Export (JSON)</button><label class="btn" for="cm-imp">⬆ Import</label><input id="cm-imp" type="file" accept="application/json" class="sr-only"><button class="btn ghost" type="button" id="cm-reset">Start over</button></div></div>';
      h += FX.sandboxNote();
      el.innerHTML = h; FX.wire(el);
      var on = function (id, fn) { var b = U.qs(id, el); if (b) b.addEventListener('click', fn); };
      el.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        var t = b.dataset.ok ? b.dataset.ok : b.dataset.veto; if (!t) return;
        var tr = s.trades.filter(function (x) { return x.id === t; })[0]; if (!tr) return;
        if (b.dataset.ok) { var er = FX.execTrade(tr); U.toast(er ? 'Could not go through: ' + er : 'Approved'); } else { tr.status = 'vetoed'; FX.post('', 'The commissioner vetoed a trade between ' + U.teamName(tr.from) + ' and ' + U.teamName(tr.to) + '.', 1); FX.save(); U.toast('Vetoed'); }
        DP.render();
      });
      on('#cm-wv', function () { var r = FX.processClaims(); U.toast(r.length ? r.length + ' claim(s) awarded' : 'No claims went through'); DP.render(); });
      on('#cm-save', function () {
        var v = function (id) { return U.qs('#' + id, el).value; };
        set.rosterMax = +v('cm-ros'); set.lineup.BN = +v('cm-bn'); set.waivers = v('cm-wvt'); set.waiverHours = +v('cm-wvh'); set.tradeReview = v('cm-tr'); set.reviewHours = +v('cm-trh');
        set.faSalary = +v('cm-fa'); set.lots = Math.max(1, +v('cm-lots')); set.clock = Math.max(5, +v('cm-clock')); set.bidStep = Math.max(0.05, +v('cm-step')); set.aiPace = +v('cm-pace'); set.pickClock = Math.max(5, +v('cm-pick')); set.deadline = v('cm-dl') !== 'off';
        FX.post('', 'The commissioner updated the league settings.', 1); FX.save(); U.toast('Settings saved'); DP.render();
      });
      on('#cm-def', function () { s.set = FX.defaults(); FX.save(); DP.render(); });
      on('#cm-sync', function () { if (confirm('Re-sync rosters, slots and contracts with the real league? Sandbox moves and trades are cleared; settings, the board and offseason work stay.')) { FX.resync(); DP.render(); } });
      on('#cm-exp', function () { U.download('dynasty-puck-app-sandbox.json', JSON.stringify(s), 'application/json'); });
      on('#cm-reset', function () { if (confirm('Start the sandbox over from the real league? Everything here is cleared.')) { FX.reset(); DP.render(); } });
      var imp = U.qs('#cm-imp', el);
      imp.addEventListener('change', function () {
        var f0 = imp.files && imp.files[0]; if (!f0) return;
        var rd = new FileReader();
        rd.onload = function () { try { var o = JSON.parse(rd.result); if (!o || o.v !== 1 || !o.slot) throw new Error('not a sandbox file'); U.store.set('fxapp1', o); location.reload(); } catch (e) { U.toast('Could not import: ' + e.message); } };
        rd.readAsText(f0);
      });
    }
  };

  // ================================================================== Fantrax vs our own app
  DP.pages['app-plan'] = {
    title: 'Fantrax vs our own app',
    render: function (el) {
      var h = FX.head('🧭 Fantrax vs our own app', 'Why a league like ours might want its own app, what this prototype already does, and what it would take to run the league on it for real. Opinions are labeled as such; nothing here is decided.');
      var rows = [
        ['Live scoring', '✅ Real time, every stat', '🟡 NHL stats through the night (live job every few minutes on game nights); a real version would poll the NHL feeds continuously', 'Fantrax'],
        ['Phone app & push alerts', '✅ Native apps', '🟡 Works on phones (installable web app); push via ntfy/email already exists for HQ alerts', 'Fantrax'],
        ['Lineups, adds, drops, waivers', '✅ Automatic, enforced', '✅ In the prototype (enforced on this device); needs a server to enforce lock times for everyone', 'Even'],
        ['Contracts & salary cap', '❌ Salary field only; terms, bands and dead cap live in the contract sheet', '✅ Built in: every contract type, term, band, dead cap, IR/minors cap rules, future seasons', 'Ours'],
        ['MNR graduation', '❌ Tracked by hand', '✅ Career GP counted nightly; graduated players can\'t be sent down', 'Ours'],
        ['Offseason decisions', '❌ Spreadsheet and messages', '✅ RFA/ELC prices from the league formulas, model calls, one place to lock them in', 'Ours'],
        ['Free-agent auction', '❌ Run on CouchManagers, results typed back in', '✅ Auction room with our budgets, bands, hometown discount and max bids; results land on the rosters', 'Ours'],
        ['Prospect draft', '🟡 Fantrax draft tool, separate from contracts', '✅ Draft room with the real pick order, queue, clock, board and prospect rankings', 'Ours'],
        ['Trades', '✅ Proposals, review', '✅ Plus cap and roster checks for both sides, model values, AI offers in the sandbox', 'Ours'],
        ['Analysis (odds, sims, values, prospects)', '🟡 Basic player rankings', '✅ Everything in HQ: matchup odds, season sims, trade values, aging, prospect model', 'Ours'],
        ['Reliability & support', '✅ Their servers, their staff', '🟡 Ours to run: static hosting is free and simple; a database adds one moving part', 'Fantrax'],
        ['Cost', '✅ Free for us', '✅ Likely free: GitHub Pages + a free-tier database handle 14 teams easily (estimate)', 'Even']
      ];
      h += '<div class="card"><h2>Side by side</h2><div class="tbl-wrap"><table class="t fxcmp stackm"><thead><tr><th>What</th><th>Fantrax today</th><th>Our app (this prototype)</th><th>Edge</th></tr></thead><tbody>' + rows.map(function (r) { return '<tr><td><b>' + esc(r[0]) + '</b></td><td class="small" data-l="Fantrax">' + esc(r[1]) + '</td><td class="small" data-l="Our app">' + esc(r[2]) + '</td><td><span class="badge ' + (r[3] === 'Ours' ? 'good' : r[3] === 'Fantrax' ? 'info' : '') + '">' + esc(r[3]) + '</span></td></tr>'; }).join('') + '</tbody></table></div><p class="small faint">Edge = our read, not a measurement.</p></div>';
      h += '<div class="grid g2" style="margin-top:14px"><div class="card"><h2>What the prototype already does</h2><ul class="small">' +
        '<li>Starts from the real league every night: Fantrax rosters and slots, the contract sheet, picks, the schedule, NHL stats.</li>' +
        '<li>League home with live matchups, standings, moves and a message board.</li>' +
        '<li>Lineup editor with the league\'s slot rules, cap checks, MNR graduation lock, IR eligibility and a one-tap optimizer.</li>' +
        '<li>Matchups: live, final or projected, category by category, with win odds.</li>' +
        '<li>News: injuries, line and power-play moves, headlines, hot and cold streaks and value swings for your players, your watch list or free agents, with a lineup check for the week.</li>' +
        '<li>Free agents: adds with roster and cap checks, waiver claims in priority order, drops with dead cap.</li>' +
        '<li>Trades with players and picks, both teams\' cap and roster after the deal, model values, AI answers and counters, a trading block that brings offers.</li>' +
        '<li>Offseason Center: decisions at the formula prices, an auction room and a draft room that run live against AI managers, with pick trades on draft day (yours, or calls from teams that want to move up).</li>' +
        '<li>Play out the rest of the season from the model: every matchup, the playoff bracket, a champion and the draft order that follows.</li>' +
        '<li>Commissioner console: settings, trade review, waivers, a health check, export/import.</li></ul></div>';
      h += '<div class="card"><h2>What going live would take</h2><ol class="small">' +
        '<li><b>Sign-in</b> so each manager controls only their team (email link or Google sign-in).</li>' +
        '<li><b>A shared database</b> for rosters, lineups, trades, bids and picks, with live updates so the auction and draft rooms move for everyone at once (a free-tier hosted database such as Supabase or Firebase would do; the app stays on GitHub Pages).</li>' +
        '<li><b>Server-side rules</b>: lineup locks at the real puck drop, waiver runs on a schedule, auction clocks that keep running when nobody has the page open.</li>' +
        '<li><b>Stats</b>: the nightly NHL pipeline already exists; add a game-night job writing live totals to the database.</li>' +
        '<li><b>The switch</b>: import the final Fantrax rosters and the contract sheet (already automated), run one offseason in parallel (auction + draft here, results checked against the sheet), then the season.</li>' +
        '<li><b>Backups</b>: a nightly export to the repository, so the league never depends on one service.</li></ol>' +
        '<p class="small"><b>Suggested path (opinion):</b> use the auction and draft rooms for real next summer while Fantrax keeps scoring the season; move scoring only once the rooms have proven themselves.</p></div></div>';
      h += '<div class="card" style="margin-top:14px"><h2>Try it</h2><div class="fxtry">' + [['app', '🏟️', 'League home'], ['app-team', '🧢', 'Set your lineup'], ['app-players', '📋', 'Add a free agent'], ['app-trades', '🔁', 'Make a trade'], ['app-off', '📅', 'Make your offseason calls'], ['app-auction', '🔨', 'Run the auction'], ['app-draft', '🎯', 'Run the prospect draft'], ['app-commish', '🧑‍⚖️', 'Commissioner tools']].map(function (x) { return '<a class="fxtryl" href="#/' + x[0] + '"><span aria-hidden="true">' + x[1] + '</span>' + esc(x[2]) + '</a>'; }).join('') + '</div></div>';
      el.innerHTML = h + FX.sandboxNote(); FX.wire(el);
    }
  };
})();
