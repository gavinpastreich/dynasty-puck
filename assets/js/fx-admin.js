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
    return '<span class="small fxvote" title="' + (v.real ? 'Votes cast by the managers of the other teams (' + (v.ok || []).length + ' let it through so far); a majority of them vetoes' : 'AI managers veto when the HQ model has one side ahead by more than about 30% of the value changing hands (model gap here: ' + Math.round(v.lop * 100) + '%)') + '">🗳️ ' + v.veto.length + ' of ' + v.voters.length + ' to veto' + (v.veto.length ? ' <span class="faint">(' + v.veto.map(function (x) { return esc(U.teamAbbr(x)); }).join(', ') + ')</span>' : '') + '</span>' +
      '<button class="btn sm ' + (v.pass ? 'primary' : '') + '" type="button" data-' + (v.pass ? 'ok' : 'veto') + '="' + t.id + '"' + (v.pass ? '' : ' data-vote="' + v.veto.length + ' of ' + v.voters.length + '"') + '>Close the vote: ' + (v.pass ? 'it passes' : 'vetoed') + '</button>';
  }
  // the commissioner's week on one card: the lock, what waits on them, and the teams to chase (with a reminder that
  // lands in that team's notifications)
  function weekly(review) {
    var E = DP.E, s = FX.st(), set = s.set, wk = FX.week(), wi = wk.lock !== null ? wk.lock : wk.cur, li = [];
    li.push('🔒 ' + (wk.lockAt ? 'Week ' + (wk.lock + 1) + ' lineups lock <b>' + esc(FX.etTime(wk.lockAt)) + '</b> (in ' + FX.until(wk.lockAt) + ')' + (FX.weekNote(wk.lock) ? '; ' + esc(FX.weekNote(wk.lock)) : '') : 'No lineup lock left this season'));
    li.push('⚖️ ' + (review.length ? '<b>' + review.length + ' trade' + (review.length > 1 ? 's' : '') + ' waiting for review</b> (below)' : 'No trades waiting for review') + (set.tradeReview === 'vote' ? ' · reviews are a league vote' : set.tradeReview === 'none' ? ' · trade review is off' : ''));
    var wvN = Object.keys(s.wv || {}).length;
    li.push('⏳ ' + s.claims.length + ' waiver claim' + (s.claims.length === 1 ? '' : 's') + ' pending, ' + wvN + ' player' + (wvN === 1 ? '' : 's') + ' dropped here on waivers' + (set.autoRun === false ? (s.claims.length || wvN ? ' · <b>the league clock is off: run waivers</b> (Waivers, below)' : ' · the league clock is off') : ' · claims settle on their own'));
    var polls = s.board.filter(function (b) { return b.poll && !b.poll.closed; }).length;
    if (polls) li.push('📊 ' + polls + ' poll' + (polls > 1 ? 's' : '') + ' open on the message board');
    var grads = []; E.teams.forEach(function (t) { FX.roster(t).forEach(function (p) { if (FX.graduated(p) && FX.slot(p) !== 'MIN') grads.push(p); }); });
    if (grads.length) li.push('🌱 ' + grads.length + ' MNR player' + (grads.length > 1 ? 's' : '') + ' past the graduation line ' + (grads.length > 1 ? 'are' : 'is') + ' on an active roster (they stay at $0 this season and can\'t be sent back down): ' + grads.slice(0, 4).map(function (p) { return esc(p.n) + ' (' + esc(U.teamAbbr(FX.owner(p))) + ')'; }).join(', ') + (grads.length > 4 ? ' +' + (grads.length - 4) : ''));
    if (FX.stale()) li.push('🔄 The real league has newer data (' + esc(U.builtText()) + '): re-sync rosters (top of the page)');
    var nud = s.nudged || {}, chase = E.teams.map(function (t) { return { t: t, iss: FX.issues(t).filter(function (x) { return x.lvl !== 'info'; }) }; }).filter(function (x) { return x.iss.length; });
    var rowsA = chase.map(function (x) {
      var sent = nud[x.t] === wi;
      return '<li><span class="fxch-t">' + FX.chip(x.t) + ' <span class="small">' + x.iss.slice(0, 2).map(function (i) { return i.t.replace(/: players listed that way.*$/, ''); }).join(' · ') + (x.iss.length > 2 ? ' · +' + (x.iss.length - 2) + ' more' : '') + '</span></span><span class="grow"></span>' +
        (sent ? '<span class="small good">✓ Notified</span>' : '<button class="btn sm" type="button" data-nudge="' + esc(x.t) + '" aria-label="Notify ' + esc(U.teamName(x.t)) + '">📣 Notify</button>') + '</li>';
    });
    // the first five teams show; the rest open under them (a long list pushed the trade review off a phone screen)
    var rows = rowsA.slice(0, 5).join('') + (rowsA.length > 5 ? '</ul><details class="fxchase-more"><summary class="small">' + (rowsA.length - 5) + ' more team' + (rowsA.length > 6 ? 's' : '') + '</summary><ul class="list-plain fxchase">' + rowsA.slice(5).join('') : '');
    return '<div class="card fxweekly"><h2>📋 This week</h2><ul class="list-plain fxwk-list">' + li.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' +
      '<h3 class="small" style="margin:10px 0 4px">Lineups to chase before the lock</h3>' + (rows ? '<ul class="list-plain fxchase">' + rows + '</ul>' + (rowsA.length > 5 ? '</details>' : '') + '<p class="small faint">📣 Notify puts a reminder with the problem in that team\'s 🔔 notifications' + (FX.shared() ? '.' : '; in this sandbox an AI-run team then fixes what it can from its bench.') + '</p>' : '<p class="small muted">Every lineup is legal, with no injured starters.</p>') + '</div>';
  }
  DP.pages['app-commish'] = {
    title: 'Commissioner · app prototype',
    render: function (el) {
      var E = DP.E, s = FX.st(), set = s.set, R = E.RULES;
      var h = FX.head('🧑‍⚖️ Commissioner', 'League settings, trade review, waivers and a health check of every roster. ' + FX.sb('In a real version only the commissioner sees this page and every change is logged for the league.', 'Only the commissioner sees this page; every change is logged for the league.'));
      if (FX.me()) h += '<p><button class="btn" type="button" id="cm-ann" title="Pinned at the top of League home, posted on the board, and every team gets a notification">📌 Announce to the league</button></p>';
      h += '<p class="small"><a href="#/app-lab">🧪 Rules lab</a>: this season\'s real results under other categories, formats or playoff sizes, before a rule change goes to a vote. · <a href="#/app-sched">📅 Schedule maker</a>: draw next season\'s head-to-head schedule and check it. · <a href="#/app-cmtools">🛠️ Commissioner tools</a>: put a player on any team, change a contract, add or waive a penalty, move a pick, or reverse a manager\'s add, drop, claim or trade (logged, with undo).</p>';
      var review = s.trades.filter(function (t) { return t.status === 'review'; });
      h += weekly(review);
      h += '<div class="grid g2"><div class="card"><h2>Trades waiting for review</h2>' + (review.length ? '<ul class="list-plain fxrv">' + review.map(function (t) {
        var lb = function (ks) { return ks.map(function (k) { return esc(FX.assetLabel(k)); }).join(', '); };
        var who = t.legs ? FX.parties(t).map(function (x) { return U.teamBadge(x, 'sm') + ' <b>' + esc(U.teamName(x)) + '</b> gets ' + FX.legs(t).filter(function (l) { return l.t === x; }).map(function (l) { return esc(FX.assetLabel(l.k)) + ' <span class="faint">from ' + esc(U.teamAbbr(l.f)) + '</span>'; }).join(', '); }).join('<br>')
          : U.teamBadge(t.from, 'sm') + ' <b>' + esc(U.teamName(t.from)) + '</b> gives ' + lb(t.give) + '<br>' + U.teamBadge(t.to, 'sm') + ' <b>' + esc(U.teamName(t.to)) + '</b> gives ' + lb(t.get);
        var end = t.reviewUntil && set.autoRun !== false ? '<div class="small faint">' + (set.tradeReview === 'vote' ? 'The vote closes' : 'Goes through on its own') + ' in ' + FX.until(new Date(t.reviewUntil)) + (set.tradeReview === 'vote' ? '' : ' unless you veto it') + '.</div>' : '';
        var own = FX.shared() && FX.me() && FX.parties(t).indexOf(FX.me()) >= 0 ? '<div class="small" style="color:var(--warn,#b45309)">⚠️ Your own team is in this trade. Approving your own deal is allowed, but the league sees it: a vote, or another manager looking first, is fairer.</div>' : '';
        var drp = FX.dropText(t) ? '<div class="small fxtrdrop">✂️ To make room if it goes through: ' + esc(FX.dropText(t)) + '</div>' : '';
        return '<li><span class="small">' + who + drp + FX.tradeLine(t) + end + own + '</span><span class="grow"></span><span class="fxrv-act">' + (set.tradeReview === 'vote' ? voteHtml(t) : '<button class="btn sm primary" type="button" data-ok="' + t.id + '">Approve</button><button class="btn sm" type="button" data-veto="' + t.id + '">Veto</button>') + '</span></li>';
      }).join('') + '</ul>' : '<p class="small muted">Nothing to review.</p>') + '</div>';
      h += '<div class="card"><h2>Waivers</h2><p class="small">' + s.claims.length + ' claim' + (s.claims.length === 1 ? '' : 's') + ' pending. Priority: ' + FX.priority().map(function (t) { return esc(U.teamAbbr(t)); }).join(' › ') + ' (' + (set.waivers === 'rolling' ? 'rolling: a winning claim sends the team to the back' : 'reverse standings, reset weekly') + ').</p><button class="btn" type="button" id="cm-wv">' + (set.autoRun === false ? 'Run waivers now' : 'End every waiver period now') + '</button><p class="small faint">' + (set.autoRun === false ? 'The league clock is off: claims wait for this run, which also makes every unclaimed player on waivers a free agent.' : 'The league clock settles each player\'s claims when his own waiver period ends. This button ends every waiver period at once: claims are settled now and everyone else on waivers becomes a free agent.') + '</p></div></div>';
      // settings
      var f = function (id, label, input, note) { return '<div class="fxset"><label for="' + id + '">' + label + '</label>' + input + (note ? '<div class="small faint">' + note + '</div>' : '') + '</div>'; };
      var num = function (id, v, step, min, max) { return '<input id="' + id + '" type="number" value="' + v + '" step="' + (step || 1) + '" min="' + (min || 0) + '"' + (max ? ' max="' + max + '"' : '') + '>'; };
      // the deadline's day in Eastern time: a date stored as UTC ("…-30T04:59Z") is still Jan 29 at 11:59 PM ET (the
      // settings said Jan 30 where the Trades page said Jan 29: tenth usability test)
      var dlDay = function (iso) { if (!iso) return ''; var d = new Date(iso); if (isNaN(d)) return String(iso).slice(0, 10); try { return d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' }); } catch (e) { return String(iso).slice(0, 10); } };
      var selc = function (id, v, opts) { return '<select id="' + id + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (String(v) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>'; };
      h += '<div class="card" style="margin-top:14px"><h2>League settings</h2><div class="hint">The league\'s real rules come from its settings file, which the commissioner edits (shown for reference); the app settings below change ' + FX.sb('this sandbox', 'the shared league, for everyone') + '.</div><div class="fxsets">' +
        f('cm-ros', 'Active roster + bench', num('cm-ros', set.rosterMax, 1, 18, 30), 'Fantrax: ' + (((DP.league.fantrax || {}).roster || {}).maxTotalPlayers || 23)) +
        f('cm-bn', 'Bench slots', num('cm-bn', set.lineup.BN, 1, 0, 8), 'Lineup: ' + set.lineup.F + ' F / ' + set.lineup.D + ' D / ' + set.lineup.G + ' G') +
        f('cm-wvt', 'Waivers', selc('cm-wvt', set.waivers, [['rolling', 'Rolling priority'], ['reverse', 'Reverse standings']])) +
        f('cm-wvh', 'Waiver period (hours)', num('cm-wvh', set.waiverHours, 'any', 0, 96)) +
        f('cm-tr', 'Trade review', selc('cm-tr', set.tradeReview, [['commish', 'Commissioner approves'], ['vote', 'League vote (veto by majority)'], ['none', 'None: trades go through at once']])) +
        f('cm-trh', 'Review period (hours)', num('cm-trh', set.reviewHours, 'any', 0, 72)) +
        f('cm-offh', 'Offers expire after (hours)', num('cm-offh', set.offerHours, 'any', 0, 336), '0 = offers stay open until answered') +
        f('cm-auto', 'League clock', selc('cm-auto', set.autoRun === false ? 'off' : 'on', [['on', 'On: waivers, reviews and expiries settle on their own'], ['off', 'Off: the commissioner runs them']])) +
        (FX.shared() ? '' : f('cm-aitr', 'AI trade offers', selc('cm-aitr', set.aiTrades === false ? 'off' : 'on', [['on', 'On: now and then an AI team makes you an offer'], ['off', 'Off: only when you ask']]), 'Sandbox only: about one every day or two, for a player of yours that team would use')) +
        f('cm-dl', 'Trade deadline', selc('cm-dl', set.deadline === false ? 'off' : 'on', [['on', 'Enforced'], ['off', FX.sb('Off (this device only)', 'Off (for the whole league)')]]), E.deadlineText() ? 'League setting: ' + esc(E.deadlineText()) : 'No deadline in the league settings') +
        f('cm-dld', 'Deadline date', '<input id="cm-dld" type="date" value="' + esc(dlDay(set.deadlineAt || R.tradeDeadline)) + '">', set.deadlineAt ? 'Sandbox date (league: ' + esc(dlDay(R.tradeDeadline) || 'none') + ')' : 'Same time of day as the league\'s (ET)') +
        f('cm-fa', 'FA contract salary ($M)', num('cm-fa', set.faSalary, 0.1, 0.5, 5), 'League minimum: ' + U.m(R.minSalary, 1)) +
        f('cm-lots', 'Auction: players up at once', num('cm-lots', set.lots, 1, 1, 8), 'CouchManagers leagues often run 3-10') +
        // a shared league's auction runs for real: its bid clock from seconds (a live night) to a day (a slow auction);
        // its draft's pick clock is chosen when the commissioner opens the draft, and it has no AI teams
        (FX.shared() ? f('cm-clock', 'Auction bid clock', selc('cm-clock', String(set.clock), [[20, '20 s (everyone online)'], [60, '1 min'], [300, '5 min'], [3600, '1 hour'], [28800, '8 hours'], [86400, '24 hours (a slow auction over days)']].map(function (x) { return [String(x[0]), x[1]]; }).concat([20, 60, 300, 3600, 28800, 86400].indexOf(+set.clock) < 0 ? [[String(set.clock), set.clock + ' s']] : [])), 'Each bid resets a player\'s clock to this; he is sold when it runs out') :
          f('cm-clock', 'Auction clock (seconds, practice)', num('cm-clock', set.clock, 1, 5, 120), 'A real slow auction: 8-24 hours per bid')) +
        (FX.shared() ? f('cm-nom', 'Auction: time to nominate', selc('cm-nom', String(Math.max(60, set.nomSeconds || 0)), [[60, '1 min'], [300, '5 min'], [900, '15 min'], [3600, '1 hour'], [28800, '8 hours'], [86400, '24 hours (a slow auction)']].map(function (x) { return [String(x[0]), x[1]]; }).concat([60, 300, 900, 3600, 28800, 86400].indexOf(Math.max(60, +set.nomSeconds || 0)) < 0 ? [[String(set.nomSeconds), set.nomSeconds + ' s']] : [])), 'Then the turn passes to the next team') :
          f('cm-nom', 'Auction: seconds before the room nominates for you (practice)', num('cm-nom', set.nomSeconds, 1, 5, 120))) +
        f('cm-step', 'Auction bid step ($M)', num('cm-step', set.bidStep, 0.05, 0.05, 1)) +
        (FX.shared() ? '' : f('cm-pace', 'AI bidding pace', selc('cm-pace', set.aiPace, [[0.5, 'Calm'], [1, 'Normal'], [2, 'Frantic']]))) +
        (FX.shared() ? '<div class="fxset"><span class="small"><b>Draft pick clock</b></span><div class="small faint">Chosen when you open the draft (2 minutes to 8 hours a pick)</div></div>' : f('cm-pick', 'Draft pick clock (seconds, practice)', num('cm-pick', set.pickClock, 1, 5, 300))) +
        '</div><button class="btn primary" type="button" id="cm-save">Save settings</button> <button class="btn ghost" type="button" id="cm-def">Back to defaults</button></div>';
      // league rules reference
      h += '<div class="card" style="margin-top:14px"><h2>League rules in force</h2><ul class="small fxrules">' +
        '<li><b>Categories:</b> ' + E.CATS.map(function (c) { return esc(c.l); }).join(', ') + ' (GAA: lower wins). Weekly head to head; standings = category W-L-T.</li>' +
        '<li><b>Lineups:</b> ' + R.lineup.F + ' F / ' + R.lineup.D + ' D / ' + R.lineup.G + ' G + ' + R.lineup.bench + ' bench, locked weekly. Goalie minimum: ' + R.goalieMinGP + ' GP or ' + esc(DP.E.gMinLabel()) + (DP.E.nGMIN === 1 ? ' is' : ' are') + ' lost.</li>' +
        '<li><b>Cap:</b> ' + E.YEARS.slice(0, 3).map(function (y, i) { return esc(y) + ' ' + U.m(E.capY(i), 1); }).join(' · ') + '. IR and Minors slots are off the current season\'s cap.</li>' +
        '<li><b>Dead cap:</b> ' + Math.round(R.deadCapPct * 100) + '% of every remaining year when a ' + (R.deadCapContracts || []).join('/') + ' contract is dropped.</li>' +
        '<li><b>MNR graduation:</b> ' + R.gradSkater + ' career NHL GP (skaters) / ' + R.gradGoalie + ' (goalies). ' + esc(R.gradNote || '') + '</li>' +
        '<li><b>ELC:</b> ' + U.m(R.elcSalary, 1) + ' for 1 or 2 years. <b>Hometown discount:</b> ' + Math.round((R.htdPct || 0) * 100) + '% off the winning bid (not below the ' + U.m(R.minSalary, 1) + ' minimum).</li></ul><p class="small"><a href="#/rules">Full rules and methods in HQ →</a></p></div>';
      // health check
      h += '<div class="card" style="margin-top:14px"><h2>Roster health check</h2><div class="tbl-wrap"><table class="t fxhealth stackm"><thead><tr><th>Team</th><th class="num">Roster</th><th class="num">Cap space</th><th>Issues</th></tr></thead><tbody>' + E.teams.map(function (t) {
        var iss = FX.issues(t).filter(function (x) { return x.lvl !== 'info'; }), c = FX.cap(t);
        return '<tr><td>' + FX.chip(t) + '</td><td class="num" data-l="Roster">' + FX.nonMinors(t) + '/' + set.rosterMax + '</td><td class="num ' + (c.space < 0 ? 'bad' : '') + '" data-l="Cap space">' + U.m(c.space, 2) + '</td><td class="small">' + (iss.length ? iss.map(function (x) { return '<span class="' + (x.lvl === 'bad' ? 'bad' : 'warn') + '">' + x.t + '</span>'; }).join('<br>') : '<span class="good">OK</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div><p class="small faint">Uses the lineups in this app. The real Fantrax lineups are checked nightly on <a href="#/commish">Commissioner Checks</a> in HQ.</p></div>';
      // sandbox tools
      if (FX.shared()) h += '<div class="card" style="margin-top:14px"><h2>🌐 Shared league</h2><p class="small">This league lives on the league server (' + s.log.length + ' moves, ' + s.trades.length + ' trades, ' + s.board.length + ' posts so far). Starting it over, or from the real league\'s latest rosters, is on the <a href="#/app-net">Shared league</a> page; any one move can be reversed from Commissioner tools.</p></div>';
      else h += '<div class="card" style="margin-top:14px"><h2>Sandbox</h2><p class="small">Saved on this device: ' + s.log.length + ' moves, ' + s.trades.length + ' trades, ' + s.board.length + ' posts' + (s.au ? ', an auction' : '') + (s.dr ? ', a draft' : '') + '. Started ' + esc(FX.ago(s.at)) + ' from data of ' + esc(s.built ? FX.etTime(new Date(String(s.built).slice(0, 16) + ':00Z')) || String(s.built).replace('T', ' ') : '?') + '.</p><div class="controls"><button class="btn" type="button" id="cm-sync">Re-sync rosters with the real league</button><button class="btn" type="button" id="cm-exp">⬇ Export (JSON)</button><label class="btn" for="cm-imp">⬆ Import</label><input id="cm-imp" type="file" accept="application/json" class="sr-only"><button class="btn ghost" type="button" id="cm-reset">Start over</button></div></div>';
      h += FX.sandboxNote();
      el.innerHTML = h; FX.wire(el);
      var cma = U.qs('#cm-ann', el); if (cma) cma.addEventListener('click', function () { if (FX.announce) FX.announce(FX.me()); });
      var on = function (id, fn) { var b = U.qs(id, el); if (b) b.addEventListener('click', fn); };
      el.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        if (b.dataset.nudge) {
          var nt = b.dataset.nudge, wk = FX.week(), wi = wk.lock !== null ? wk.lock : wk.cur, iss = FX.issues(nt).filter(function (x) { return x.lvl !== 'info'; });
          FX.log('nudge', nt, 'Commissioner: please fix your lineup' + (wk.lockAt ? ' before the week ' + (wk.lock + 1) + ' lock (' + FX.etTime(wk.lockAt) + ')' : '') + ': ' + iss.map(function (x) { return x.t.replace(/<[^>]+>/g, '').replace(/: players listed that way.*$/, '').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'); }).join('; '), { priv: 1 });
          s.nudged = s.nudged || {}; s.nudged[nt] = wi;
          var fixed = FX.ai(nt) && wk.lock !== null ? FX.aiLineups(wk.lock, nt) : 0;
          FX.save(); FX.toast('Reminder sent to ' + U.teamName(nt) + (FX.ai(nt) ? (fixed ? '. Its AI manager benched ' + fixed + ' injured starter' + (fixed > 1 ? 's' : '') + ' for a healthy player' : '. Its AI manager left the lineup as it is (no healthy bench player projects more)') : '')); FX.rerender(); return;
        }
        var t = b.dataset.ok ? b.dataset.ok : b.dataset.veto; if (!t) return;
        var tr = s.trades.filter(function (x) { return x.id === t; })[0]; if (!tr) return;
        var nm = FX.parties(tr).map(U.teamAbbr).join('–');
        var drT = FX.dropText(tr) ? '<p class="small fxtrdrop">✂️ To make room: ' + esc(FX.dropText(tr)) + ' (dropped onto waivers when it goes through).</p>' : '';
        if (b.dataset.ok && FX.shared() && !b.dataset.sure) {
          FX.ask('Approve the ' + nm + ' trade?', '<p class="small">' + esc(FX.tradeSummary(tr)) + '</p>' + drT + '<p class="small">It goes through at once and is posted for the league.' + (FX.parties(tr).indexOf(FX.me()) >= 0 ? ' Your own team is in it: the board will say the commissioner approved it.' : '') + '</p>', 'Approve', function () { b.dataset.sure = 1; b.click(); delete b.dataset.sure; });
          return;
        }
        if (b.dataset.ok) { tr.okBy = 'commish'; var er = FX.execTrade(tr); if (er) delete tr.okBy; if (!er && FX.shared() && FX.parties(tr).indexOf(FX.me()) >= 0) { FX.post('', '🛠️ The commissioner approved the ' + nm + ' trade, which includes their own team.', 1); FX.save(); } FX.toast(er ? 'Could not go through: ' + er : 'Approved: the ' + nm + ' trade is done and posted for the league', er ? null : 'See it', function () { DP.go('app-moves', null, { k: 'trade' }); }, 6000); } else {
          // a veto ends a deal two teams agreed to: confirm, with a reason the league sees (a closed vote gives its own)
          var veto = function (why) {
            if (tr.status !== 'review') { FX.toast('That trade is no longer under review'); FX.rerender(); return; }
            tr.status = 'vetoed'; tr.vetoWhy = why;
            FX.log('trade', FX.parties(tr).slice(), (b.dataset.vote ? 'The league vetoed' : 'The commissioner vetoed') + ' the ' + nm + ' trade (' + FX.tradeSummary(tr) + '). Reason: ' + why, {});
            FX.post('', (b.dataset.vote ? '🗳️ The league vetoed' : '🛠️ The commissioner vetoed') + ' a trade between ' + FX.partyNames(tr) + '. Reason: ' + why, 1);
            FX.save(); FX.toast('Vetoed: the ' + nm + ' trade is off and ' + (tr.legs ? 'all ' + FX.parties(tr).length + ' teams were' : 'both teams were') + ' told'); FX.rerender();
          };
          if (b.dataset.vote) veto('league vote, ' + b.dataset.vote + ' teams to veto');
          else FX.askReason('Veto this trade?', '<p>' + esc(FX.tradeSummary(tr)) + '</p>' + drT.replace('(dropped onto waivers when it goes through)', '(nobody is dropped if you veto it)') + '<p class="small muted">The trade is called off: its players and picks stay where they are, and other offers can include them again. Both teams and the league see your reason.</p>', 'Veto it', veto, 'e.g. one side gets far too little, collusion');
          return;
        }
        FX.rerender();
      });
      on('#cm-wv', function () { FX.runWaiversAsk(); });
      // settings changes: each one listed, a reason asked, logged for the league and undoable from the commissioner log
      var LBL = { rosterMax: 'roster size', 'lineup.BN': 'bench spots', waivers: 'waiver type', waiverHours: 'waiver hours', tradeReview: 'trade review', reviewHours: 'review hours', offerHours: 'offer expiry in hours', autoRun: 'league clock', aiTrades: 'AI trade offers', faSalary: 'FA salary in $M', lots: 'auction lots at once', clock: 'auction bid clock in seconds', bidStep: 'bid step in $M', nomSeconds: 'time to nominate in seconds', aiPace: 'AI pace', pickClock: 'draft pick clock in seconds', deadline: 'trade deadline', deadlineAt: 'trade deadline date' };
      var flat = function (o) { var f = {}; Object.keys(LBL).forEach(function (k) { f[k] = k === 'lineup.BN' ? (o.lineup || {}).BN : o[k]; }); return f; };
      var applySet = function (next, what) {
        var a = flat(s.set), b = flat(next), ch = Object.keys(LBL).filter(function (k) { return JSON.stringify(a[k]) !== JSON.stringify(b[k]); });
        if (!ch.length) { FX.toast('No settings changed'); return; }
        var word = function (k, v) { return k === 'autoRun' || k === 'aiTrades' ? (v === false ? 'Off' : 'On') : k === 'deadline' ? (v === false ? 'Off' : 'Enforced') : k === 'deadlineAt' ? (v ? dlDay(v) : 'the league\'s (' + dlDay(DP.E.RULES.tradeDeadline) + ')') : k === 'tradeReview' ? ({ commish: 'commissioner approves', vote: 'league vote', none: 'none' }[v] || v) : v; };
        var list = ch.map(function (k) { return LBL[k] + ': ' + word(k, a[k]) + ' → ' + word(k, b[k]); }).join('; ');
        var keepN = ch.indexOf('waiverHours') >= 0 && Object.keys(s.wv || {}).length ? '<p class="small">Players already on waivers keep the end time they got when dropped; the new period counts for drops from now on.</p>' : '';
        keepN += ch.indexOf('reviewHours') >= 0 && s.trades.some(function (x) { return x.status === 'review'; }) ? '<p class="small">Deals already under review keep their review end time; the new period counts for deals accepted from now on.</p>' : '';
        FX.askReason(what, '<p class="small">' + esc(list) + '</p>' + keepN + '<p class="small muted">Posted for the league with your reason; you can undo it from the commissioner log.</p>', 'Save', function (why) {
          var before = JSON.parse(JSON.stringify(s.set));
          s.set = next;
          if (FX.cmRecord) FX.cmRecord([], 'changed the settings: ' + list, why, { type: 'set', before: before, after: JSON.parse(JSON.stringify(next)) });
          else { FX.post('', 'The commissioner updated the league settings: ' + list + '. Reason: ' + why, 1); FX.save(); }
          FX.toast('Settings saved and posted for the league'); DP.render();
        });
      };
      on('#cm-save', function () {
        var v = function (id) { return U.qs('#' + id, el).value; }, n = JSON.parse(JSON.stringify(set));
        n.rosterMax = +v('cm-ros'); n.lineup.BN = +v('cm-bn'); n.waivers = v('cm-wvt'); n.waiverHours = +v('cm-wvh'); n.tradeReview = v('cm-tr'); n.reviewHours = +v('cm-trh'); n.offerHours = Math.max(0, +v('cm-offh') || 0); n.autoRun = v('cm-auto') !== 'off'; if (U.qs('#cm-aitr', el)) n.aiTrades = v('cm-aitr') !== 'off';
        n.faSalary = +v('cm-fa'); n.lots = Math.max(1, +v('cm-lots')); n.clock = Math.max(5, +v('cm-clock')); n.bidStep = Math.max(0.05, +v('cm-step')); n.nomSeconds = Math.max(5, +v('cm-nom') || 20); if (U.qs('#cm-pace', el)) n.aiPace = +v('cm-pace'); if (U.qs('#cm-pick', el)) n.pickClock = Math.max(5, +v('cm-pick')); n.deadline = v('cm-dl') !== 'off';
        var dd = v('cm-dld'); n.deadlineAt = dd && dd !== dlDay(R.tradeDeadline) ? dd + (R.tradeDeadline ? String(R.tradeDeadline).slice(10) : 'T23:59:00-05:00') : '';
        if (!n.deadlineAt) delete n.deadlineAt;
        applySet(n, 'Save these settings?');
      });
      on('#cm-def', function () { applySet(FX.defaults(), 'Back to the default settings?'); });
      if (!FX.shared()) on('#cm-sync', function () { FX.ask('Re-sync with the real league?', '<p>Rosters, slots and contracts go back to the real league\'s. Sandbox moves and trades are cleared; settings, the board and offseason work stay.</p>', 'Re-sync', function () { FX.resync(); DP.render(); }, { danger: 1 }); });
      if (!FX.shared()) on('#cm-exp', function () { U.download('dynasty-puck-app-sandbox.json', JSON.stringify(s), 'application/json'); });
      if (!FX.shared()) on('#cm-reset', function () { FX.ask('Start the sandbox over?', '<p>It starts again from the real league. Everything here is cleared.</p>', 'Start over', function () { FX.reset(); DP.render(); }, { danger: 1 }); });
      var imp = U.qs('#cm-imp', el);
      if (imp) imp.addEventListener('change', function () {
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
        ['Live scoring', '✅ Real time, every stat', '🟡 The app keeps score itself: it locks every lineup at the weekly lock and scores the week from the NHL game logs (nightly; checked against Fantrax\'s real weeks), with the live job every few minutes on game nights; a real version would poll the NHL feeds continuously', 'Fantrax'],
        ['Phone app & push alerts', '✅ Native apps', '🟡 Works on phones (installable web app); notifications from the league server with the app closed: the browser\'s own (no app to install; on an iPhone, from the home-screen app), the free ntfy app, or email (offers, outbid, on the clock, waiver results)', 'Fantrax'],
        ['Lineups, adds, drops, waivers', '✅ Automatic, enforced', '✅ Enforced for everyone in a shared league: the league server locks lineups at the weekly lock, runs waivers on its own clock and checks every move against the rules', 'Even'],
        ['Contracts & salary cap', '❌ Salary field only; terms, bands and dead cap live in the contract sheet', '✅ Built in: every contract type, term, band, dead cap, IR/minors cap rules, future seasons', 'Ours'],
        ['MNR graduation', '❌ Tracked by hand', '✅ Career GP counted nightly; graduated players can\'t be sent down', 'Ours'],
        ['Offseason decisions', '❌ Spreadsheet and messages', '✅ RFA/ELC prices from the league formulas, model calls, one place to lock them in', 'Ours'],
        ['Free-agent auction', '❌ Run on CouchManagers, results typed back in', '✅ Auction room with our budgets, bands, hometown discount and max bids; results land on next season\'s rosters (Offseason Center, Team page). League night mode runs the real one today from one shared screen (every team\'s bids, undo, CSV for the sheet), no server needed', 'Ours'],
        ['Commissioner fixes', '🟡 Roster edits in Fantrax; contracts and penalties in the sheet, by hand', '✅ One screen for rosters, contracts, penalties and picks; every change needs a reason, is posted for the league and can be undone', 'Ours'],
        ['Schedule', '✅ Drawn automatically (random)', '✅ Drawn here, this season\'s format or more division games, with a fairness check on strength of schedule', 'Even'],
        ['Prospect draft', '🟡 Fantrax draft tool, separate from contracts', '✅ Draft room with the real pick order, queue, clock, board and prospect rankings. League night mode runs the real draft today from one shared screen (write-ins, pick trades, undo, CSV)', 'Ours'],
        ['Trades', '✅ Proposals, review', '✅ Plus cap and roster checks for both sides, model values, AI offers in the sandbox', 'Ours'],
        ['Analysis (odds, sims, values, prospects)', '🟡 Basic player rankings', '✅ Everything in HQ: matchup odds, season sims, trade values, aging, prospect model', 'Ours'],
        ['Reliability & support', '✅ Their servers, their staff', '🟡 Ours to run: the site is free static hosting; the league server is one small program that has to stay up (daily backups, copied off the machine)', 'Fantrax'],
        ['Cost', '✅ Free for us', '🟡 The site is free (GitHub Pages); the league server needs a small always-on host, a few dollars a month at most (estimate: check current prices)', 'Fantrax']
      ];
      h += '<div class="card"><h2>Side by side</h2><div class="tbl-wrap"><table class="t fxcmp stackm"><thead><tr><th>What</th><th>Fantrax today</th><th>Our app (this prototype)</th><th>Edge</th></tr></thead><tbody>' + rows.map(function (r) { return '<tr><td><b>' + esc(r[0]) + '</b></td><td class="small" data-l="Fantrax">' + esc(r[1]) + '</td><td class="small" data-l="Our app">' + esc(r[2]) + '</td><td><span class="badge ' + (r[3] === 'Ours' ? 'good' : r[3] === 'Fantrax' ? 'info' : '') + '">' + esc(r[3]) + '</span></td></tr>'; }).join('') + '</tbody></table></div><p class="small faint">Edge = our read, not a measurement.</p></div>';
      h += '<div class="grid g2" style="margin-top:14px"><div class="card"><h2>What the prototype already does</h2><ul class="small">' +
        '<li>Starts from the real league every night: Fantrax rosters and slots, the contract sheet, picks, the schedule, NHL stats.</li>' +
        '<li>League home with live matchups, standings, moves and a message board (polls, league votes, and commissioner announcements pinned at the top that notify every team).</li>' +
        '<li>Lineup editor with the league\'s slot rules, cap checks, MNR graduation lock, IR eligibility and a one-tap optimizer.</li>' +
        '<li>Matchups: live, final or projected, category by category, with win odds. The app keeps score itself: it locks every lineup at the weekly lock and scores the week from the NHL game logs.</li>' +
        '<li>News: injuries, line and power-play moves, headlines, hot and cold streaks and value swings for your players, your watch list or free agents, with a lineup check for the week.</li>' +
        '<li>Free agents: adds with roster and cap checks, waiver claims in priority order, drops with dead cap.</li>' +
        '<li>Trades with players, picks and cap space, with one or two other teams: both teams\' cap and roster after the deal, model values, AI answers and counters, “What would it take?”, counter-offers that start from the offer, messages with offers, a trading block with “looking for” notes, and AI teams that now and then make you an offer.</li>' +
        '<li>A league clock (waivers, review windows and unanswered offers settle on their own), notifications, and browser alerts on a device for what needs you.</li>' +
        '<li>A shared league for all 14 managers: one league server everyone joins with a code (and an optional team PIN), every move checked against the rules on the server, private max bids, claims and offers, private messages between managers, phone alerts with the app closed, and daily backups.</li>' +
        '<li>Offseason Center: decisions at the formula prices, an auction room and a draft room that run live against AI managers, with pick trades on draft day (yours, or calls from teams that want to move up).</li>' +
        '<li>Play out the rest of the season from the model: every matchup, the playoff bracket, a champion and the draft order that follows.</li>' +
        '<li>Commissioner console: settings, trade review, waivers, a health check, export/import, a rules lab that replays this season\'s real results under other categories, formats or playoff sizes, a schedule maker that draws next season\'s matchups and checks them for fairness, and commissioner tools for overrides (rosters, contracts, penalties, picks) with a public log and undo.</li></ul></div>';
      h += '<div class="card"><h2>What going live would take</h2><p class="small">Built since the first version of this page (December 2026): a <b>league server</b> that keeps the one shared copy of the league (<a href="#/app-net">Shared league</a>), join codes with optional team PINs, passkeys and sign-in by email link, every move checked against the rules on the server, clocks that run with nobody online, private max bids and claims, private messages between managers, alerts as the browser\'s own notifications, in the ntfy phone app or by email (each team picks what reaches it), week scoring that follows tonight\'s games from the live scoreboard feed, and daily backups copied off the machine. Still to do:</p><ol class="small">' +
        '<li><b>A mail account</b> for the sign-in and alert emails (an app password on a league Gmail, or any mail service): sign-in by email link, passkeys and email alerts are built; the server only needs somewhere to send from.</li>' +
        '<li><b>A host</b> for the league server that stays up, with HTTPS (a small always-on server or container host; the site stays on GitHub Pages). The league decides which. The server comes packed as a container image that keeps its own data current, tested in a run here, so on a container host it is one image and one disk.</li>' +
        '<li><b>A second pair of eyes</b> from outside the league before real money or prizes ride on it. Done so far (December 2026): an independent audit tried 28 ways a manager could get a change past the server\'s rule checks by sending a hand-made change instead of using the app (another team\'s dead cap or players, a bid for someone else, an early pick, fake trade lines in the log, floods of posts or claims). All 28 are now refused, and a test replays every one before each update. The restore drill is done too: the commissioner can go back to any of the server\'s backups from the app, or with the server stopped. A second review of the email alerts found six problems (an inbox could be flooded with sign-in alerts, a refused email was lost), all fixed and tested. A third, of the notifications on the device itself, found nothing serious and eight smaller things (a manager could buzz another team\'s phone with twenty offers in a row; a later sign-in alert could hide an earlier one), all fixed and tested.</li>' +
        '<li><b>The switch</b>: import the final Fantrax rosters and the contract sheet (already automated), run one offseason in parallel (auction + draft here, results checked against the sheet), then the season.</li></ol>' +
        '<p class="small"><b>Suggested path (opinion):</b> use the auction and draft rooms for real next summer while Fantrax keeps scoring the season; move scoring only once the rooms have proven themselves. The rooms\' <b>league night</b> mode already allows that without any of the above: one screen shared on a video call enters every team\'s bids and picks, and the results download for the contract sheet.</p></div></div>';
      h += '<div class="card" style="margin-top:14px"><h2>Try it</h2><div class="fxtry">' + [['app', '🏟️', 'League home'], ['app-rules', '📜', 'Read the rulebook'], ['app-team', '🧢', 'Set your lineup'], ['app-players', '📋', 'Add a free agent'], ['app-trades', '🔁', 'Make a trade'], ['app-off', '📅', 'Make your offseason calls'], ['app-auction', '🔨', 'Run the auction'], ['app-draft', '🎯', 'Run the prospect draft'], ['app-commish', '🧑‍⚖️', 'Commissioner tools'], ['app-lab', '🧪', 'Try a rule change'], ['app-sched', '📅', 'Draw next season\'s schedule']].map(function (x) { return '<a class="fxtryl" href="#/' + x[0] + '"><span aria-hidden="true">' + x[1] + '</span>' + esc(x[2]) + '</a>'; }).join('') + '</div></div>';
      el.innerHTML = h + FX.sandboxNote(); FX.wire(el);
    }
  };

  // ------------------------------------------------------------------ the rulebook: every rule from config/league.json
  DP.pages['app-rules'] = {
    title: 'Rulebook · app prototype',
    render: function (el, hsh) {
      var E = DP.E, R = E.RULES, M = DP.meta, s = FX.st(), set = s.set, PO = M.playoffs || {}, q = (hsh.q.q || '').toLowerCase();
      var reg = E.weeks.filter(function (w) { return !w.po; }), po = E.weeks.filter(function (w) { return w.po; });
      var dt = function (iso) { var d = new Date(iso); return isNaN(d) ? esc(iso) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };
      var dtt = function (iso) { var d = new Date(iso); return isNaN(d) ? esc(iso) : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) + ' ET'; };
      var src = function (t) { return t ? ' <span class="faint small">(' + esc(t) + ')</span>' : ''; };
      var app = ' <span class="badge" title="A setting of this app the commissioner can change">app setting</span>';
      var pct = function (x) { return Math.round(x * 100) + '%'; };
      var band = function (b) { return U.m(b[0], 1) + (b[1] === null ? ' and up' : '–' + U.m(b[1], 2)); };
      var bandSets = Object.keys(R.bands || {}).sort();
      var curBands = bandSets.length ? R.bands[bandSets[bandSets.length - 1]] : null;
      // the trade deadline as this app applies it: the commissioner's own date or "off" (app settings), else the league's
      var dlT = set.deadline === false ? 'off in this app (app setting; the league\'s is ' + dtt(R.tradeDeadline) + ')' : set.deadlineAt ? dtt(set.deadlineAt) + ' (the commissioner\'s date in this app; the league\'s is ' + dtt(R.tradeDeadline) + ')' : dtt(R.tradeDeadline);
      var sections = [
        ['scoring', '🏒 Scoring', [
          'Head to head every week in ' + E.NC + ' categories: ' + E.CATS.map(function (c) { return '<b>' + esc(c.l) + '</b> (' + esc(c.name) + ')'; }).join(', ') + '.',
          'Each category is a win, loss or tie for the week. Season standings are total category wins, losses and ties (' + E.NC + ' a week).',
          'GAA: lower wins. SV% and GAA are the team\'s totals for the week (all its goalies\' goals, shots and minutes).',
          'Goalie minimum: a team with fewer than ' + R.goalieMinGP + ' goalie games played in a week loses ' + esc(DP.E.gMinLabel()) + ' (' + esc(DP.E.gMinWhy()) + ').' + src(R.goalieMinNote && R.goalieMinNote.split(':')[0]),
          'Cor = shot attempts for minus against while he is on the ice (5 on 5), summed over his games.'
        ]],
        ['lineups', '🧢 Rosters and lineups', [
          'Starters: ' + R.lineup.F + ' forwards, ' + R.lineup.D + ' defensemen, ' + R.lineup.G + ' goalies, plus ' + R.lineup.bench + ' bench spots. Players eligible at F and D can fill either.',
          'Lineups lock once a week, at the first puck drop of the fantasy week (Monday). Whoever is in a starting slot then counts for the whole week; nobody can be swapped in or out until next week.',
          'Active roster and bench: at most ' + set.rosterMax + ' players.' + app + ' Injured reserve and Minors slots are on top of that.',
          'MNR (minor-league contract) players can be started like anyone else.',
          'Free agents sign for ' + U.m(set.faSalary, 1) + ' (the league minimum).' + app + ' Waivers last ' + set.waiverHours + ' hours and claims go ' + FX.wvOrder() + '. ' + (set.autoRun === false ? 'Claims are settled when the commissioner runs waivers.' : 'Claims on a player settle on their own when his waiver period ends, in waiver order.') + app,
          'A dropped player goes on waivers for ' + set.waiverHours + ' hours' + (set.autoRun === false ? ' (or until the next waiver run)' : '') + ': other teams can claim him, nobody can sign him outright, and the team that dropped him can\'t take him back.' + app,
          'Minors slots are for players under the MNR games line (' + R.gradSkater + ' career NHL games for skaters, ' + R.gradGoalie + ' for goalies), so a veteran can\'t be parked there to get his salary off this season\'s cap. The commissioner can make an exception.' + app,
          'Adding a player while dropping one: the dropped player\'s salary comes off and his dead cap goes on, and the new contract has to fit in what is left.'
        ]],
        ['calendar', '📅 Season calendar', [
          'Regular season: ' + reg.length + ' weeks, ' + dt(reg[0].start + 'T12:00:00') + ' to ' + dt(reg[reg.length - 1].end + 'T12:00:00') + '. ' + (M.h2h || []).length + ' scheduled matchups (each team plays ' + Math.round((M.h2h || []).length * 2 / E.teams.length) + ').',
          'Trade deadline: ' + dlT + '. After it, trades wait for the offseason.',
          'Playoffs: ' + (PO.teams || 8) + ' teams over ' + po.length + ' weeks (' + po.map(function (w) { return 'week ' + w.n + ', ' + dt(w.start + 'T12:00:00'); }).join('; ') + '). First round: ' + (PO.bracket || []).map(function (b) { return b[0] + ' v ' + b[1]; }).join(', ') + '. ' + (PO.divisionWinnersTopSeeds ? 'Division winners are seeds 1 and 2; everyone else by category win %.' : '') + src(PO.note && /commissioner [0-9-]+/.test(PO.note) ? PO.note.match(/commissioner [0-9-]+/)[0] : '')
        ]],
        ['cap', '💰 Salary cap', [
          'The cap follows the NHL\'s: ' + E.YEARS.slice(0, 3).map(function (y, i) { return esc(y) + ' <b>' + U.m(E.capY(i), 1) + '</b>'; }).join(', ') + ' (later seasons held at the last figure until the NHL sets them).' + src(M.capNote ? M.capNote.split('. ')[0] : ''),
          (R.irCapExempt ? 'Players in an injured-reserve slot don\'t count against this season\'s cap (future seasons still do). Moving one back to the active roster adds his salary back. ' : '') + (R.minorsCapExempt ? 'Only the active roster and bench count against this season\'s cap; a salaried player in a Minors slot doesn\'t.' : ''),
          'Minimum salary: ' + U.m(R.minSalary, 1) + '.',
          'Dead cap: dropping a ' + (R.deadCapContracts || []).join(', ') + ' contract keeps ' + pct(R.deadCapPct) + ' of its salary on the cap for every remaining year. Dropping an FA or MNR contract costs nothing.' + src('commissioner 2026-09-25/26'),
          'Cap space can be traded. It counts for the current season only: the team that sends it has that much less room this season and the team that gets it that much more (last season\'s cap trades didn\'t carry into this one in Fantrax). In this app a trade can carry one cap amount from each team to each other team, during the season only.' + app
        ]],
        ['contracts', '📝 Contracts', [
          '<b>BID</b>: won at the auction. The winning bid sets the length (table below).',
          '<b>ELC1</b>: entry-level, ' + U.m(R.elcSalary, 1) + ' a year for 1 or 2 years (team\'s choice). When it ends: re-sign ' + Object.keys(R.elcMenu || {}).map(function (y) { return y + ' years at ' + U.m(R.elcMenu[y], 1); }).join(', ') + ', or one more year at ' + U.m(R.elcExt, 2) + ' (then he is a free agent), or release him.',
          '<b>RFA1</b>: re-signed restricted free agent. A player whose contract ends before he turns ' + R.rfaAge + ' (on June 30) can be re-signed for 2-6 years at his base salary × ' + (R.rfaPrem || []).slice(1).map(function (x, i) { return (i + 2) + 'y ' + x + '×'; }).join(', ') + '; the base can\'t go down. ' + R.rfaAge + ' or older: unrestricted, back to the auction.',
          'Contracts that trace back to an auction bid (BID, and RFA1 deals signed off them) use the formula multiplier × salary + add-on instead, for 1 to 6 years: ' + (DP.E.initFormula() ? (DP.E.initFormula().mult || []).map(function (m, i) { return (i + 1) + 'y ' + m + '× + ' + U.m(DP.E.initFormula().base[i] || 0, (DP.E.initFormula().base[i] || 0) % 1 ? 2 : 0); }).join(', ') : '') + ' (the formula from the 2026 contract sheet, as the commissioner ruled on 2026-09-26).',
          '<b>MNR</b>: minor-league contract at $0 until he graduates (next section). <b>FA</b>: signed in season as a free agent.',
          'Hometown discount: the team that had a player on its roster continuously from the trade deadline until he became a free agent pays ' + pct(R.htdPct) + ' less than its winning bid when it wins him back at the auction (the bid still sets the length). The app doesn\'t take a salary below the league minimum (' + U.m(R.minSalary, 1) + '): the rules don\'t say, so a minimum bid stays at the minimum.'
        ]],
        ['grad', '🎓 MNR graduation', [
          'An MNR player graduates at <b>' + R.gradSkater + '</b> career NHL games (skaters) or <b>' + R.gradGoalie + '</b> (goalies).' + src('commissioner 2026-09-26'),
          esc(R.gradNote || ''),
          'One who hasn\'t graduated by the end of the regular season can stay at $0.'
        ]],
        ['auction', '🔨 The auction', [
          'Every offseason, unrestricted free agents and released players go to a slow auction. Teams bid against their cap space for next season.',
          'The winning bid sets the contract length' + (curBands ? ' (' + bandSets[bandSets.length - 1] + ' bands, ' + U.m(curBands.cap, 1) + ' cap)' : '') + ':' + (curBands ? '<div class="tbl-wrap" style="margin-top:6px"><table class="t"><thead><tr><th>Winning bid</th><th class="num">Years</th></tr></thead><tbody>' + curBands.bands.map(function (b) { return '<tr><td>' + band(b) + '</td><td class="num">' + b[2] + '</td></tr>'; }).join('') + '</tbody></table></div>' : ''),
          'Bid step ' + U.m(set.bidStep, 2) + '.' + app,
          'Max bid: the most a team can bid on a player is its cap space left minus the minimum salary (' + U.m(R.minSalary, 1) + ') for every other open roster spot it still has to fill, so it can always fill its roster.' + app,
          'Auto-bid max: a team can set the most it will pay for a player in advance; the room then bids for it one step at a time, up to that amount, only when someone outbids it.' + app
        ]],
        ['draft', '🎯 The prospect draft', [
          (DP.league.rounds || set.draftRounds) + ' rounds of the minor-league (prospect) draft each offseason, in reverse order of the standings: the worst record picks first, the champion last. Picks can be traded' + ((DP.league.pickYears || []).length ? ' (' + DP.league.pickYears.join(', ') + ' picks are tracked)' : '') + '.',
          'Drafted players sign MNR contracts.'
        ]],
        ['trades', '🔁 Trades', [
          'Trades can include players, draft picks and cap space, between two or three teams (this app allows at most three' + app + '; every team in the deal must say yes). After the trade every team must be under the current season\'s cap, or at least no further over it than it was before (a team already over can still make a trade that brings it closer).',
          'No team can end a trade over the active-roster limit (' + set.rosterMax + '), or further over it than it already was. Players coming in go to the bench (prospects on MNR deals to the minors, players listed on injured reserve to IR).' + app,
          'Review: ' + (set.tradeReview === 'commish' ? 'the commissioner approves' : set.tradeReview === 'vote' || set.tradeReview === 'league' ? 'the league votes (a majority vetoes)' : 'none, trades go through at once') + (set.tradeReview === 'none' ? '.' : ' within ' + set.reviewHours + ' hours. Any team in the deal can back out until then. ' + (set.autoRun === false ? 'The commissioner closes each review.' : set.tradeReview === 'vote' ? 'When the window ends the vote decides: the trade goes through unless a majority vetoed it.' : 'When the window ends without a veto, the trade goes through on its own.')) + app,
          'An offer nobody answers ' + (+set.offerHours > 0 && set.autoRun !== false ? 'expires after ' + set.offerHours + ' hours.' : 'stays open until it is answered or withdrawn.') + ' A manager can add a message to an offer and say what they are looking for on the trading block.' + app,
          'Once a trade is accepted, its players and picks are spoken for: other open offers that include them close, and they can\'t go in another trade until this one is approved or vetoed.' + app,
          'No trades from the deadline (' + dlT + ') to the end of the season.'
        ]],
        ['words', '📖 Words used in the app', [
          '<b>WAR</b>: the HQ model\'s projected category wins above replacement for ' + esc(E.YEARS[0]) + ': how many more of the 15 weekly categories over a season he wins you than a player anyone could pick up. Below 0 means a free agent would do better this season.',
          '<b>Dynasty value</b>: the HQ model\'s wins over the next seven seasons (with aging, discounted for later years) minus what his contract costs. A star on a big contract can be below 0 when his salary is worth more than his wins.',
          '<b>UFA</b> (unrestricted free agent): his contract ends and he goes to the auction. <b>RFA</b> (restricted free agent): his contract ends before he turns ' + (R.rfaAge || 27) + ', so his team can re-sign him first (Contracts above).',
          '<b>BID, ELC1, RFA1, MNR, FA</b>: the contract types (Contracts above). <b>grad</b>: an MNR player past the graduation line (MNR graduation above).',
          '<b>Dead cap</b>: salary that stays on your cap after you drop a BID, RFA1 or ELC contract (Salary cap above). <b>🏠</b>: the hometown discount at the auction.',
          '<b>Slots</b>: F, D, G = starting lineup; BN = bench; IR = injured reserve; MIN = minors.',
          '<b>Price level</b> (auction room): money left in the room compared with the value of the players left, against the start. Above ×1 the players left are getting dearer than the model\'s prices, below ×1 cheaper.',
          '<b>Max bid</b>: the most a team can bid now (its budget minus the minimum for its other open spots). <b>Auto-bid max</b>: the most you\'ve told the room to bid for you.',
          '<b>Waiver priority</b>: who gets a player when two teams claim him (Rosters and lineups above).'
        ]]
      ];
      var h = FX.head('📜 Rulebook', 'Every rule of the league in one place, read from the league\'s settings file (the commissioner edits it on GitHub), so it changes when the rules do. Items marked "app setting" are this app\'s own and the commissioner can change them.');
      h += '<div class="card"><div class="controls"><label class="sr-only" for="rb-q">Search the rulebook</label><input id="rb-q" type="search" placeholder="Search: cap, ELC, goalie, deadline…" value="' + esc(q) + '" style="flex:1;min-width:0" aria-describedby="rb-count"></div><p class="small faint sr-only" id="rb-count" role="status" aria-live="polite"></p>' +
        '<nav class="fxtoc small" aria-label="Rulebook sections">' + sections.map(function (x) { return '<a href="#rb-' + x[0] + '" data-jump="' + x[0] + '">' + x[1] + '</a>'; }).join(' · ') + '</nav></div>';
      h += sections.map(function (x) { return '<div class="card rb-sec" id="rb-' + x[0] + '" style="margin-top:14px"><h2>' + x[1] + '</h2><ul class="fxrules">' + x[2].filter(Boolean).map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul></div>'; }).join('') +
        '<div class="card" id="rb-none" style="margin-top:14px" hidden><p class="muted">Nothing matches.</p></div>';
      h += '<p class="small faint" style="margin-top:10px">Source: the league\'s settings file and the commissioner\'s notes in it (dates in brackets). Methods behind every projection: <a href="#/rules">HQ How it works</a>.</p>';
      el.innerHTML = h + FX.sandboxNote(); FX.wire(el);
      // search: hide the rules (and sections) that don't mention it; a section's title matching keeps all of it
      // words match at the start of a word ("IR" finds IR, not "first"); every word has to be there; a few common
      // words also find the rulebook's own wording ("term" finds the contract length)
      var SYN = { term: ['term', 'length', 'years'], terms: ['term', 'length', 'years'], length: ['length', 'term'], ir: ['ir', 'injured reserve'], max: ['max', 'most'], maximum: ['max', 'most'], minors: ['minors', 'minor-league', 'mnr'], minor: ['minor', 'mnr'], htd: ['hometown'], salary: ['salary', 'cap'], dead: ['dead cap', 'dead'], waiver: ['waiver'], waivers: ['waiver'], keeper: ['contract', 'keep'], playoff: ['playoff'], playoffs: ['playoff'] };
      var reEsc = function (x) { return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
      var matcher = function (v) {
        var words = v.split(/\s+/).filter(Boolean);
        var res = words.map(function (w) { return new RegExp('(^|[^a-z0-9])(' + (SYN[w] || [w]).map(reEsc).join('|') + ')', 'i'); });
        return function (txt) { return res.every(function (r) { return r.test(txt); }); };
      };
      var filter = function (v) {
        v = (v || '').trim().toLowerCase(); var any = false, m = matcher(v);
        U.qsa('.rb-sec', el).forEach(function (c) {
          var head = !!v && m(c.querySelector('h2').textContent), n = 0;
          U.qsa('li', c).forEach(function (li) { var on = !v || head || m(li.textContent); li.hidden = !on; n += on; });
          c.hidden = !n; any = any || n > 0;
        });
        U.qs('#rb-none', el).hidden = any;
        // screen readers hear how many rules match (the list itself changes silently)
        var cnt = U.qs('#rb-count', el), nr = U.qsa('.rb-sec li:not([hidden])', el).filter(function (li) { return !li.closest('.rb-sec').hidden; }).length;
        if (cnt) cnt.textContent = !v ? '' : nr ? nr + (nr === 1 ? ' rule matches' : ' rules match') + ' “' + v + '”' : 'Nothing matches “' + v + '”';
      };
      var inp = U.qs('#rb-q', el);
      if (inp) { inp.addEventListener('input', function () { filter(inp.value); }); if (q) filter(q); }
      U.qsa('[data-jump]', el).forEach(function (a) { a.addEventListener('click', function (e) { var x = U.qs('#rb-' + a.dataset.jump, el); if (x) { e.preventDefault(); x.scrollIntoView({ behavior: U.glide(), block: 'start' }); } }); });
    }
  };
})();
