/* Dynasty Puck HQ - "Potential fantasy app replacement": the Offseason Center.
 *   app-off      : the offseason timeline and each team's contract decisions (RFA / ELC re-signings, MNR graduates)
 *   app-auction  : the free-agent auction room, CouchManagers style: several players up at once, a clock that resets
 *                  on every bid, proxy (max) bids, the contract term set by the winning bid's band, the hometown
 *                  discount, budgets and max bids from 2027-28 cap space
 *   app-draft    : the minor-league prospect draft room: the real 2027 pick order, a pick clock, your queue, the board
 * In the sandbox the other 13 teams bid and draft with the HQ models (auction prices calibrated on the 2026 auction,
 * the Mock Draft's pool and pick logic).
 * League night (both rooms): one shared screen, e.g. the commissioner's on a video call, enters every team's bids or
 * picks as the managers call them out. No AI, the clock optional (Sold / the next pick by hand), undo, players or
 * prospects from outside the pool, budgets the commissioner can correct, pick trades. Usable for the real offseason
 * without a server: the results download as CSV for the contract sheet. */
(function () {
  'use strict';
  // the room's clock: in a shared league every app keeps the league server's time, so a lot closes at the same moment
  // on every screen (one device's clock running fast must not sell a player early)
  function nowMs() { return Date.now() + ((DP.FX && DP.FX.net && DP.FX.net.skew) || 0); }
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var FX = DP.FX;

  // ------------------------------------------------------------------ decisions (summer 2027)
  // a contract changed in the app (a pickup, a drop and re-sign, the commissioner's editor) governs instead of the
  // Fantrax data's: its RFA / ELC call no longer applies (eleventh usability test)
  function appContract(p) {
    var a = FX.st().k[p.id]; if (!a) return false;
    var cy0 = p.cy || [p.sal / 1e6], cy1 = a.cy || [];
    return a.ct !== p.ct || cy1.length !== cy0.length || cy1.some(function (v, i) { return typeof v === 'number' && typeof cy0[i] === 'number' ? Math.abs(v - cy0[i]) > 0.005 : v !== cy0[i]; });
  }
  function decisionsOf(t) {
    var E = DP.E;
    return FX.roster(t).map(function (p) {
      var own = appContract(p), d = own ? null : E.nextDecision(p);
      if (d && d.y === 1) return { p: p, kind: d.kind === 'elcUp' ? 'elc' : 'rfa', d: d };
      if (own && FX.k(p).ct !== 'MNR') return typeof FX.k(p).cy[0] === 'number' && typeof FX.k(p).cy[1] !== 'number' ? { p: p, kind: 'ufa' } : null;   // his app deal ends: a free agent
      // MNR graduates: past the line already, or projected to reach it by season's end (proj: he stays at $0 if he doesn't)
      if (FX.k(p).ct === 'MNR' && E.gradYear(p) === 0) return { p: p, kind: 'grad', proj: !FX.overLine(p) };
      if (p.yStatus && p.yStatus[1] === 'UFA' && typeof FX.k(p).cy[0] === 'number' && typeof FX.k(p).cy[1] !== 'number' && FX.k(p).ct !== 'MNR') return { p: p, kind: 'ufa' };
      return null;
    }).filter(Boolean);
  }
  FX.decisionsOf = decisionsOf;
  // before the trade deadline the hometown team is only who would hold it if nothing changes
  FX.htdWord = function () { var dl = FX.deadlineDate(); return dl && !isNaN(dl) && nowMs() < dl.getTime() ? 'you\'re on track for the hometown discount (if he\'s still yours after the ' + dl.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' }) + ' deadline)' : 'you hold the hometown discount'; };
  // a decision's 2027-28 cost: the team's choice, else the model's call
  // a team's own call on a player: one made by the team that held him before a trade doesn't bind his new team
  FX.decOf = function (p) {
    var c = (FX.st().off.dec || {})[p.id];
    return c && (!c.t || c.t === FX.owner(p)) ? c : null;
  };
  function choiceOf(x) {
    var c = FX.decOf(x.p);
    if (c) return c;
    if (x.kind === 'grad') return { elc: DP.E.RULES.elcYears || 2, model: 1 };
    if (x.kind === 'ufa') return { walk: 1, model: 1 };
    return x.d.model ? { L: x.d.model.L, price: x.d.model.price, model: 1 } : { walk: 1, model: 1 };
  }
  function cost27(x, c) { c = c || choiceOf(x); if (c.walk || c.release) return 0; if (c.elc) return DP.E.RULES.elcSalary || 1.5; return c.price || 0; }
  // 2027-28 auction budget: the sandbox roster's 2027-28 cap space (contracts that run on, dead cap and the
  // commissioner's penalties, moves made here) less what this team's offseason decisions cost (its own calls, else
  // the model's)
  FX.budget27 = function (t) {
    var base = FX.cap(t, 1).space;
    decisionsOf(t).forEach(function (x) { base -= cost27(x); });
    return base;
  };
  // the hometown team: HQ's rule (on his roster continuously from the trade deadline until he became a free agent,
  // E.htdTeam), as long as that team
  // still has him in the sandbox. A player dropped or traded here has none (a sandbox trade made before the deadline
  // is not tracked, so it loses the discount too).
  // the hometown discount goes to the team holding the player continuously from the trade deadline until free agency. A trade
  // made in this app before the deadline moves it to the new team; one after the deadline voids it (E.htdTeam reads the
  // real Fantrax moves; FX.lastMove the app's own)
  function htdOf(p) {
    var t = DP.E.htdTeam(p), own = FX.owner(p), m = FX.lastMove(p.id);
    if (!own) return null;
    if (!m) return own === t ? t : null;
    var dl = FX.deadlineDate();
    return dl && new Date(m) <= dl ? own : null;
  }
  FX.htdOf = htdOf;
  // the practice auction's sale of this player (next season's contract), or null
  FX.auWon = function (p) { var a = FX.st().au; if (!a || !p) return null; for (var i = 0; i < a.sold.length; i++) if (a.sold[i].id === p.id && a.sold[i].t) return a.sold[i]; return null; };
  FX.auTag = function (p) {
    var z = FX.auWon(p); if (!z) return '';
    return ' <span class="badge info" title="Won at the ' + FX.sb('practice auction', 'auction') + ' for ' + esc(DP.E.YEARS[1]) + ': ' + esc(U.teamName(z.t)) + ', ' + U.m(z.price, 1) + ' bid' + (z.htd ? ' (pays ' + U.m(z.pay, 2) + ' with the hometown discount)' : '') + ', ' + z.term + 'y. Next season\'s contract; this season he is still where he is.">🔨 ' + esc(U.teamAbbr(z.t)) + ' ' + esc(DP.E.YEARS[1].slice(2)) + '</span>';
  };
  // which bid bands this offseason's auction uses: the newest set the league has written down for it (config/league.json)
  FX.bandsLabel = function () {
    var B = DP.E.RULES.bands || {}, y = 2027, ks = Object.keys(B).map(Number).filter(function (k) { return k <= y; }).sort();
    var k = ks.length ? ks[ks.length - 1] : null;
    return k === null ? 'one-year deals' : k + ' bands' + (k < y ? ', the newest the league has set' : '');
  };
  // when the app last moved this player between teams (a trade, add or claim), or null
  FX.lastMove = function (id) {
    var L = FX.st().log || [];
    for (var i = 0; i < L.length; i++) {
      var e = L[i];
      if ((e.kind === 'trade' || e.kind === 'add' || e.kind === 'claim' || e.kind === 'drop') && e.rev && e.rev.ps && e.rev.ps.some(function (x) { return x.id === id; })) return e.d;
      // the commissioner putting him on another team (not undone)
      var c = e.kind === 'commish' && e.cm;
      if (c && c.type === 'p' && c.id === id && !c.undone && c.before && c.after && c.before.own !== c.after.own) return e.d;
    }
    return null;
  };
  FX.htdOf = htdOf;
  function count27(t) {
    var n = 0;
    FX.roster(t).forEach(function (p) {
      var x = decisionsOf(t).filter(function (y) { return y.p === p; })[0];
      if (x) { if (cost27(x) > 0) n++; return; }
      if (p.yCost && typeof p.yCost[1] === 'number' && p.yStatus[1] !== 'MNR') n++;
    });
    return n;
  }

  // ------------------------------------------------------------------ next season: the roster the offseason leaves
  // every player a team carries into 2027-28: contracts that run on, its decisions (or the model's), its auction wins
  // (the bid sets salary and term; the hometown discount cuts the salary), drafted prospects (MNR, on the roster already)
  function lastYear(cy) { var l = -1; (cy || []).forEach(function (v, i) { if (typeof v === 'number') l = i; }); return l; }
  FX.next27 = function (t) {
    var E = DP.E, s = FX.st(), rows = [], gone = [], dec = {}, a = s.au, won = {};
    decisionsOf(t).forEach(function (x) { dec[x.p.id] = x; });
    if (a) a.sold.forEach(function (z) { if (z.t) won[z.id] = z; });
    FX.roster(t).forEach(function (p) {
      var x = dec[p.id], sb = s.k[p.id], w = won[p.id];
      // sold at the auction: his new contract comes from the auction rows below (his own team re-signing him included)
      if (w) { if (w.t !== t) gone.push({ p: p, why: 'signed with ' + U.teamAbbr(w.t) + ' at the auction' }); return; }
      if (x) {
        var c = choiceOf(x), cost = cost27(x, c);
        if (!cost) { gone.push({ p: p, why: x.kind === 'grad' ? 'released' : x.kind === 'ufa' ? 'contract ends' : 'not re-signed' }); return; }
        rows.push({ p: p, how: c.elc ? 'ELC' : x.kind === 'elc' ? 'ELC re-sign' : 'RFA re-sign', sal: cost, thru: c.elc ? c.elc : c.L || 1, model: !!c.model });
        return;
      }
      if (sb && sb.ct === 'FA') { gone.push({ p: p, why: 'FA contract ends' }); return; }
      // a contract the commissioner changed here (sb) is read as it now stands, not the real one
      if (sb ? sb.ct === 'MNR' : FX.k(p).ct === 'MNR' || (p.yStatus && p.yStatus[1] === 'MNR')) { rows.push({ p: p, how: 'MNR', sal: 0, thru: null, mnr: 1 }); return; }
      var v = sb ? sb.cy[1] : p.yCost && p.yCost[1];
      if (typeof v === 'number' && (sb || (p.yStatus && p.yStatus[1] !== 'UFA'))) rows.push({ p: p, how: 'Under contract', sal: v, thru: lastYear(sb ? sb.cy : p.cy) });
      else gone.push({ p: p, why: 'contract ends' });
    });
    if (a) a.sold.filter(function (z) { return z.t === t; }).forEach(function (z) { var p = E.byId[z.id]; if (!p) return; rows.push({ p: p, how: 'Auction' + (z.htd ? ' 🏠' : ''), sal: z.pay !== undefined && z.pay !== null ? z.pay : z.price, thru: z.term, au: 1 }); });
    // drafted prospects with no player page in HQ (most of a draft class): MNR rows by name
    if (s.dr) s.dr.picks.filter(function (x) { return x.owner === t && !x.pid; }).forEach(function (x) {
      rows.push({ p: { id: 'dr:' + x.key, n: x.name, pos: x.pos, G: x.pos === 'G', D: /^(D|LD|RD)$/.test(x.pos || ''), stub: 1, team: x.team }, how: 'Drafted ' + DP.pickLabel(x.i + 1), sal: 0, thru: null, mnr: 1 });
    });
    var dead = 0; E.penaltiesOf(t).forEach(function (d) { dead += (d.amt || [])[1] || 0; }); (s.dead[t] || []).forEach(function (d) { dead += d.amt[1] || 0; });
    var act = rows.filter(function (r) { return !r.mnr; }), pay = E.sum(act.map(function (r) { return r.sal; }));
    // projected strength: the best 12 F / 6 D / 2 G by 2027-28 WAR among the players kept (HQ projections)
    var war = function (p) { return p.yWar ? p.yWar[1] || 0 : 0; }, pool = rows.map(function (r) { return r.p; }).sort(function (x, y) { return war(y) - war(x); }), L = E.RULES.lineup, n = { F: 0, D: 0, G: 0 }, top = 0;
    pool.forEach(function (p) { var k = p.G ? 'G' : p.D ? 'D' : 'F'; if (n[k] < L[k]) { n[k]++; top += war(p); } });
    return { rows: rows, gone: gone, pay: pay, dead: dead, cap: E.capY(1), space: E.capY(1) - pay - dead, n: act.length, mnr: rows.length - act.length, war: top };
  };
  function nextHtml(me) {
    var E = DP.E, N = FX.next27(me), yr = E.YEARS[1], s = FX.st();
    var grp = [['F', 'Forwards'], ['D', 'Defense'], ['G', 'Goalies'], ['M', 'Minors (MNR, $0)']];
    var key = function (r) { return r.mnr ? 'M' : r.p.G ? 'G' : r.p.D ? 'D' : 'F'; };
    var h = '<div class="card" style="margin-top:14px"><h2>🔮 Your ' + esc(yr) + ' roster</h2><div class="hint">What this offseason leaves you: contracts that run on, your decisions above' + (s.au ? ', your auction wins' : '') + (s.dr ? ', your drafted prospects' : '') + '. Salaries are ' + esc(yr) + ' cap hits; WAR is the HQ projection for ' + esc(yr) + '.' + (s.au ? '' : ' Run the <a href="#/app-auction">auction</a> to fill the open spots.') + '</div>';
    h += '<div class="stats">' + DP.statTile('Payroll', U.m(N.pay, 1), (N.dead ? 'dead cap ' + U.m(N.dead, 2) + ' · ' : '') + 'cap ' + U.m(N.cap, 1)) + DP.statTile('Cap space', U.m(N.space, 1), N.space < 0 ? 'over the cap' : 'left') + DP.statTile('Roster', N.n + ' / ' + s.set.rosterMax, N.mnr + ' in the minors') + DP.statTile('Projected lineup', U.fmt(N.war, 1) + ' WAR', 'best 12 F / 6 D / 2 G (HQ model)') + '</div>';
    h += '<div class="tbl-wrap"><table class="t fxnext"><thead><tr><th>Player</th><th class="fx-wide">How</th><th class="num">' + esc(yr) + '</th><th class="num fx-wide">Through</th><th class="num">WAR</th></tr></thead><tbody>';
    grp.forEach(function (g) {
      var rs = N.rows.filter(function (r) { return key(r) === g[0]; }).sort(function (a, b) { return (b.p.yWar ? b.p.yWar[1] : 0) - (a.p.yWar ? a.p.yWar[1] : 0); });
      if (!rs.length) return;
      h += '<tr class="fxgrp"><th colspan="5">' + g[1] + ' <span class="faint small">' + rs.length + '</span></th></tr>';
      rs.forEach(function (r) {
        var how = esc(r.how) + (r.model ? ' <span class="faint">(model call)</span>' : ''), thru = r.thru !== null && r.thru !== undefined && E.YEARS[r.thru] ? esc(E.YEARS[r.thru]) : '–';
        h += '<tr><td>' + (r.p.stub ? '<b>' + esc(r.p.n) + '</b> <span class="faint small">' + esc(r.p.pos || '') + (r.p.team ? ' · ' + esc(r.p.team) : '') + '</span>' : ui.pcell(r.p, { pos: true })) + '<div class="fx-narrow small faint">' + how + (thru !== '–' ? ' · through ' + thru : '') + '</div></td><td class="small fx-wide">' + how + '</td><td class="num">' + (r.mnr ? '$0' : U.m(r.sal, 2)) + '</td><td class="num small fx-wide">' + thru + '</td><td class="num">' + U.fmt(r.p.yWar ? r.p.yWar[1] : 0, 1) + '</td></tr>';
      });
    });
    h += '</tbody></table></div>';
    if (N.gone.length) h += '<p class="small"><b>Leaving:</b> ' + N.gone.map(function (g) { return esc(g.p.n) + ' <span class="faint">(' + esc(g.why) + ')</span>'; }).join(', ') + '</p>';
    // the league after the offseason
    var L = E.teams.map(function (t) { var x = FX.next27(t); return { t: t, x: x }; }).sort(function (a, b) { return b.x.war - a.x.war; });
    h += '<h3 class="small" style="margin-top:14px">The league in ' + esc(yr) + ' after this offseason</h3><div class="tbl-wrap"><table class="t"><thead><tr><th class="num">#</th><th>Team</th><th class="num" title="Best 12 F / 6 D / 2 G by projected WAR">Lineup WAR</th><th class="num fx-wide">Payroll</th><th class="num">Space</th><th class="num">Roster</th></tr></thead><tbody>' +
      L.map(function (r, i) { return '<tr class="' + (r.t === me ? 'mine' : '') + '"><td class="num">' + (i + 1) + '</td><td>' + FX.chip(r.t, { resp: 1 }) + '</td><td class="num">' + U.fmt(r.x.war, 1) + '</td><td class="num fx-wide">' + U.m(r.x.pay, 1) + '</td><td class="num ' + (r.x.space < 0 ? 'bad' : '') + '">' + U.m(r.x.space, 1) + '</td><td class="num">' + r.x.n + '</td></tr>'; }).join('') +
      '</tbody></table></div><p class="small faint">Other teams: ' + FX.sb('the HQ model\'s decisions plus what they won in this sandbox\'s auction', 'their own decisions where their managers made them (else the HQ model\'s call) plus what they won in the auction') + '. A projection, not a prediction of anyone\'s real moves.</p></div>';
    return h;
  }

  // a team's contract decisions are locked: by the team itself (off.lk) or for every team by the commissioner (off.locked)
  FX.offLocked = function (t) { var o = FX.st().off || {}; return !!(o.locked || (o.lk || {})[t]); };
  function offCommish() {
    var s = FX.st(), E = DP.E, nL = E.teams.filter(function (t) { return (s.off.lk || {})[t]; }).length;
    return '<div class="callout small" style="margin:8px 0">🛠️ <b>Commissioner:</b> ' + (s.off.locked ? 'contract decisions are closed for every team. <button class="btn sm" type="button" id="fxo-reopen">Reopen them</button>' :
      nL + ' of ' + E.teams.length + ' teams ' + (nL === 1 ? 'has' : 'have') + ' locked in. <button class="btn sm primary" type="button" id="fxo-close">Close decisions for every team</button>') + '</div>';
  }
  DP.pages['app-off'] = {
    title: 'Offseason Center · app prototype',
    render: function (el) {
      var E = DP.E, me = FX.me(), s = FX.st(), P = DP.meta.playoffs || {}, wks = E.weeks, lastReg = wks[E.REG_WEEKS - 1], fin = wks[wks.length - 1];
      var h = FX.head('📅 Offseason Center', 'Everything between the final and opening night, in one place: contract decisions, the free-agent auction and the prospect draft. ' + FX.sb('In a real version each step opens and closes on the commissioner\'s dates; here every room is open for practice.', 'The commissioner opens and closes each step.'));
      var d = function (iso) { return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }); };
      var steps = [
        ['🏁', 'Regular season ends', lastReg ? d(lastReg.end) : '', 'Standings final. The hometown-discount teams are the ones still holding a player they had continuously since the trade deadline when he becomes a free agent.'],
        ['🏆', 'Playoffs', fin ? 'through ' + d(fin.end) : '', (P.teams || 8) + ' teams, weeks ' + (P.weeks || []).join('-') + '.'],
        // where each step stands now, not only its proposed date (eleventh usability test: the dates read as fixed)
        ['✍️', 'Contract decisions', s.off && s.off.locked ? 'closed by the commissioner' + (s.off.lockedAt ? ' ' + FX.ago(s.off.lockedAt) : '') : 'open now (proposed close: 7 days after the final)', 'RFA and ELC re-signings at the sheet prices, MNR graduates sign their ELC or are released. Everyone not kept goes to the auction.'],
        ['🔨', 'Free-agent auction', s.au ? (s.au.done ? 'finished: ' + s.au.sold.filter(function (z) { return z.t; }).length + ' signed' : s.au.run ? 'open now' : 'paused') : 'not open yet (proposed: early July)', 'CouchManagers-style slow auction: each team nominates in turn, the clock resets on every bid, the bid sets the term.'],
        ['🎯', 'Prospect draft', s.dr ? (s.dr.done ? 'finished: ' + s.dr.picks.length + ' picks' : s.dr.run ? 'open now: pick ' + (s.dr.i + 1) + ' of ' + s.dr.order.length : 'paused') : 'not open yet (proposed: after the NHL draft)', DP.league.rounds + ' rounds, order from the final standings (non-playoff teams first), traded picks go to their owners.'],
        ['🥅', 'Opening night', s.roll ? 'rosters frozen ' + FX.ago(s.roll.at) : 'October', 'The commissioner freezes every team\'s opening roster from the offseason\'s results (bottom of this page) and starts the new season from them once the site\'s data moves to ' + E.YEARS[1] + '. Rosters and lineups lock for week 1.']
      ];
      h += '<div class="card"><h2>The offseason, step by step</h2><ol class="fxtl">' + steps.map(function (x, i) { return '<li><span class="fxtl-i" aria-hidden="true">' + x[0] + '</span><div><b>' + x[1] + '</b> <span class="small muted">' + esc(x[2]) + '</span><div class="small">' + esc(x[3]) + '</div>' + (i === 3 ? '<a class="btn sm primary" href="#/app-auction">Enter the auction room</a>' : i === 4 ? '<a class="btn sm primary" href="#/app-draft">Enter the draft room</a>' : '') + '</div></li>'; }).join('') + '</ol><p class="small faint">Dates marked proposed are the app\'s defaults, not league rules: the commissioner sets them.</p></div>';
      if (!me) { h += '<div class="card" style="margin-top:14px"><h2>Your decisions</h2><p class="muted">Pick your team to make your contract decisions.</p><button class="btn primary" type="button" data-fx="pick">Pick your team</button></div>'; el.innerHTML = h; FX.wire(el); return; }
      var xs = decisionsOf(me), bud = FX.budget27(me), lkMe = FX.offLocked(me);
      h += '<div class="card" style="margin-top:14px"><h2>✍️ Your decisions for ' + E.YEARS[1] + '</h2><div class="hint">Prices are the league\'s formulas (ELC menu, RFA premiums, the sheet formula for auction contracts). <b>Model</b> = the HQ call (the option with the best value over its term, or let him go). Your choices set your auction budget below; each one is saved as you pick it.' + (s.off.locked ? ' <b>The commissioner has closed contract decisions.</b>' : lkMe ? ' <b>Locked in.</b>' : '') + '</div>';
      if (!xs.length) h += '<p class="muted">No contract decisions for you next summer.</p>';
      else {
        if (xs.some(function (x) { return x.kind === 'ufa' && htdOf(x.p) === me; })) h += '<p class="small">🏠 = ' + esc(FX.htdWord()) + ': you pay 10% less than your winning bid (the bid still sets the term).</p>';
        h += '<div class="tbl-wrap"><table class="t fxdec stackm"><thead><tr><th>Player</th><th>Now</th><th>Decision</th><th>Your call</th><th class="num">' + E.YEARS[1] + '</th></tr></thead><tbody>';
        var auOver = !!(s.au && s.au.done);
        xs.forEach(function (x) {
          var p = x.p, c = choiceOf(x), opts = '';
          if (x.kind === 'rfa' || x.kind === 'elc') {
            opts = '<select data-dec="' + esc(p.id) + '" aria-label="Decision for ' + esc(p.n) + '"' + (lkMe ? ' disabled' : '') + '><option value="walk"' + (c.walk ? ' selected' : '') + '>' + (auOver ? 'Let him go (a free agent: the auction is over)' : 'Let him go (to the auction)') + '</option>' + x.d.opts.map(function (o) { return '<option value="' + o.L + '"' + (c.L === o.L ? ' selected' : '') + '>' + esc(o.label) + ' · ' + U.m(o.price, 2) + (x.d.model && x.d.model.L === o.L ? ' (model)' : '') + '</option>'; }).join('') + '</select>';
          } else if (x.kind === 'grad') {
            opts = '<select data-dec="' + esc(p.id) + '" aria-label="Decision for ' + esc(p.n) + '"' + (lkMe ? ' disabled' : '') + '><option value="elc2"' + (c.elc === 2 ? ' selected' : '') + '>Sign ELC, 2 years · ' + U.m(E.RULES.elcSalary, 1) + '</option><option value="elc1"' + (c.elc === 1 ? ' selected' : '') + '>Sign ELC, 1 year · ' + U.m(E.RULES.elcSalary, 1) + '</option><option value="release"' + (c.release ? ' selected' : '') + '>Release him</option></select>';
          } else opts = '<span class="small">' + (auOver ? 'A free agent (the auction is over)' : 'Goes to the auction') + (!auOver && htdOf(p) === me ? ' · <b title="' + esc(FX.htdWord()) + '">🏠 hometown discount</b>' : '') + '</span>';
          var line = p.G ? E.RULES.gradGoalie : E.RULES.gradSkater;
          var kindTxt = x.kind === 'grad' && x.proj ? 'Projected MNR graduate<br><span class="faint">' + (p.cgp || 0) + ' of ' + line + ' NHL GP now; if he stays under ' + line + ' he stays at $0 and this goes away</span>' : { rfa: 'RFA re-sign', elc: 'ELC is up', grad: 'MNR graduate', ufa: 'Contract ends (UFA)' }[x.kind];
          h += '<tr><td>' + ui.pcell(p, { pos: true }) + '</td><td>' + FX.kTxt(p) + '</td><td class="small">' + kindTxt + (x.d && x.d.model ? '<br><span class="faint">model: ' + x.d.model.L + 'y @ ' + U.m(x.d.model.price, 2) + '</span>' : x.d ? '<br><span class="faint">model: let go</span>' : '') + '</td><td>' + opts + '</td><td class="num" data-l="' + esc(E.YEARS[1]) + ' cap hit">' + (cost27(x) ? U.m(cost27(x), 2) : '<span class="faint">–</span>') + '</td></tr>';
        });
        h += '</tbody></table></div>';
      }
      var open = Math.max(0, s.set.rosterMax - count27(me)), maxBid = Math.max(0, bud - Math.max(0, open - 1) * E.RULES.minSalary);
      h += '<div class="stats" style="margin-top:12px">' + DP.statTile('Auction budget ' + E.YEARS[1], U.m(bud, 1), 'cap ' + U.m(E.capY(1), 1) + ' minus what you keep') + DP.statTile('Open roster spots', open, 'of ' + s.set.rosterMax) + DP.statTile('Max bid', U.m(maxBid, 1), 'budget minus ' + U.m(E.RULES.minSalary, 0) + ' per other open spot') + '</div>';
      h += '<div class="controls">' + (s.off.locked ? '<span class="badge good">🔒 Closed by the commissioner</span>' : lkMe ? '<span class="badge good">🔒 Locked in ✓</span> <button class="btn" type="button" id="fxo-unlock">Unlock my decisions</button>' : '<button class="btn primary" type="button" id="fxo-lock">Lock in my decisions</button>') + '<a class="btn" href="#/app-auction">Auction room</a><a class="btn ghost" href="#/offseason">Offseason Planner in HQ</a></div></div>';
      h += nextHtml(me);
      // league progress
      h += '<div class="card" style="margin-top:14px"><h2>Around the league</h2><div class="hint">' + FX.sb('Other teams\' decisions follow the HQ model calls (in a real league each manager makes them).', 'Each team\'s own decisions; where a manager hasn\'t picked one yet, the HQ model call stands in.') + '</div>' + (FX.isCommish() ? offCommish() : '') + '<div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th class="num" title="Locked in">🔒</th><th class="num" title="Players kept of the team\'s contract decisions">Kept</th><th class="num">To auction</th><th class="num">Budget</th><th class="num" title="Open roster spots">Open</th></tr></thead><tbody>' +
        E.teams.map(function (t) { var a = decisionsOf(t), kept = a.filter(function (x) { return cost27(x) > 0; }).length; return '<tr class="' + (t === me ? 'mine' : '') + '"><td>' + FX.chip(t, { resp: 1 }) + '</td><td class="num">' + (FX.offLocked(t) ? '<span title="Locked in">✓</span>' : '<span class="faint">–</span>') + '</td><td class="num nowrap">' + kept + ' <span class="faint">of ' + a.length + '</span></td><td class="num">' + (a.length - kept) + '</td><td class="num">' + U.m(FX.budget27(t), 1) + '</td><td class="num">' + Math.max(0, s.set.rosterMax - count27(t)) + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
      h += FX.sandboxNote();
      el.innerHTML = h; FX.wire(el);
      // arrow keys on a closed select fire a change on every step: save once the choice settles (or on leaving it), not
      // each option passed through, and keep the focus on it (eleventh usability test)
      var decT = {};
      U.qsa('select[data-dec]', el).forEach(function (sl) {
        var commit = function () {
          var id = sl.dataset.dec; if (!decT[id]) return; clearTimeout(decT[id]); decT[id] = 0;
          var had = document.activeElement === sl;
          save1();
          if (had) setTimeout(function () { var n = U.qs('select[data-dec="' + id + '"]'); if (n) n.focus(); }, 0);
        };
        sl.addEventListener('change', function () { clearTimeout(decT[sl.dataset.dec]); decT[sl.dataset.dec] = setTimeout(commit, 800); });
        sl.addEventListener('blur', commit);
        var save1 = function () {
          // the league as it is now (a sync from the league server may have replaced it while the choice settled)
          var v = sl.value, id = sl.dataset.dec, x = xs.filter(function (y) { return y.p.id === id; })[0], S = FX.st(), D = (S.off = S.off || { dec: {} }).dec = S.off.dec || {};
          if (S.off.locked || FX.offLocked(me)) { FX.toast('Not saved: decisions are locked'); DP.render(); return; }
          if (v === 'walk') D[id] = { walk: 1 }; else if (v === 'release') D[id] = { release: 1 }; else if (/^elc/.test(v)) D[id] = { elc: +v.slice(3) };
          else { var o = x.d.opts.filter(function (q) { return q.L === +v; })[0]; D[id] = { L: o.L, price: o.price }; }
          D[id].t = me;   // whose call it is (a trade hands the player's decision to his new team)
          FX.save(); FX.toast('Saved: ' + x.p.n + ' · ' + sl.selectedOptions[0].textContent); DP.render();
        };
      });
      // lock in: asked first (it's posted for the league), then the focus goes to Unlock (eleventh usability test)
      var lk = U.qs('#fxo-lock', el); if (lk) lk.addEventListener('click', function () {
        var nMine = decisionsOf(me).length;
        FX.ask('Lock in your decisions for ' + E.YEARS[1] + '?', '<p class="small">' + (nMine ? 'Your ' + nMine + ' decision' + (nMine === 1 ? '' : 's') + ' stand as shown' : 'You have no decisions to make') + ', and the league sees on the board that you\'re done. You can unlock them until the commissioner closes decisions for every team.</p>', 'Lock in', function () {
          (s.off.lk = s.off.lk || {})[me] = 1; FX.post(me, 'Locked in our contract decisions for ' + E.YEARS[1] + '.'); FX.save(); FX.toast('Your decisions are locked in for ' + E.YEARS[1] + ' (posted on the board)'); DP.render();
          setTimeout(function () { var u = U.qs('#fxo-unlock'); if (u) u.focus(); }, 60);
        });
      });
      var ul = U.qs('#fxo-unlock', el); if (ul) ul.addEventListener('click', function () { if (s.off.lk) delete s.off.lk[me]; FX.save(); FX.toast('Unlocked: you can change your decisions again'); DP.render(); setTimeout(function () { var l2 = U.qs('#fxo-lock'); if (l2) l2.focus(); }, 60); });
      var cc = U.qs('#fxo-close', el); if (cc) cc.addEventListener('click', function () {
        var nL = E.teams.filter(function (t) { return FX.offLocked(t); }).length;
        FX.ask('Close contract decisions for every team?', '<p class="small">' + nL + ' of ' + E.teams.length + ' teams ' + (nL === 1 ? 'has' : 'have') + ' locked in. Every team\'s decisions stand as they are now (the HQ model call for any player a manager left alone), and nobody can change them until you reopen them.</p>' + FX.seasonLeftWarn('decisions'), 'Close decisions', function () {
          s.off.locked = 1; s.off.lockedAt = new Date().toISOString(); FX.post('', '🛠️ The commissioner closed contract decisions for ' + E.YEARS[1] + ' (' + nL + ' of ' + E.teams.length + ' teams had locked in).', 1); FX.save(); FX.toast('Contract decisions closed for every team'); DP.render();
        });
      });
      var co = U.qs('#fxo-reopen', el); if (co) co.addEventListener('click', function () {
        // a reopened decision moves budgets: say so when the auction has already begun (eleventh usability test)
        var late = s.au && s.au.done ? 'The auction is already over: a player let go now becomes a free agent, not an auction lot, and a re-signing now has to fit next season\'s cap as the auction left it.' : s.au ? 'The auction has started: changing a decision now moves that team\'s budget in the middle of it.' : '';
        FX.ask('Reopen contract decisions for every team?', '<p class="small">Every team can change its decisions again until you close them; teams that locked in stay locked until they unlock.</p>' + (late ? '<p class="small"><b>' + esc(late) + '</b></p>' : ''), 'Reopen', function () {
          s.off.locked = 0; s.off.openedAt = new Date().toISOString(); FX.post('', '🛠️ The commissioner reopened contract decisions for ' + E.YEARS[1] + '.', 1); FX.save(); FX.toast('Contract decisions reopened'); DP.render();
        });
      });
    }
  };

  // ------------------------------------------------------------------ the auction
  // AI valuations: a scale on the model price and the +/- log spread of each team's taste. The winner pays about the
  // runner-up's valuation, the highest of 12 draws, so the scale sits well below 1. Sim-to-the-end check in the sandbox
  // (2026-12-12, 106 players sold): the 20 priciest went at a median 1.04x the model, all of them at 1.11x
  // (quartiles 1.00-1.18; the $1 floor and $0.1 steps lift the cheap ones), total spend 1.06x the model's.
  FX.AU = { scale: 0.58, spread: 0.22 };
  function hashStr(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }
  function auPool() {
    var E = DP.E, out = [], seen = {};
    E.teams.forEach(function (t) {
      decisionsOf(t).forEach(function (x) { var c = choiceOf(x); if (c.walk || c.release) { out.push(x.p); seen[x.p.id] = 1; } });
    });
    E.P.forEach(function (p) {
      if (seen[p.id]) return;
      if (FX.owner(p)) return;
      if (p.r && E.auctionValue(p, 1) > 1) { out.push(p); seen[p.id] = 1; }
    });
    return out;
  }
  function au() { return FX.st().au; }
  // the offseason opened while the season is still being played (eleventh usability test): one warning line for the
  // commissioner's open / close dialogs ('' once the last playoff week has ended, Eastern time)
  FX.seasonLeftWarn = function (what) {
    var E = DP.E, w = E.weeks && E.weeks[E.NW - 1], today = E.now().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
    if (!w || !w.end || today > w.end) return '';
    var end = new Date(w.end + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    return '<p class="small">⚠️ The ' + esc(E.YEARS[0]) + ' season isn\'t over: the playoffs end ' + esc(end) + '. ' + (what === 'draft'
      ? 'The draft order now is ' + (FX.st().season && FX.st().season.draft ? 'the played-out season\'s' : 'the HQ season sim\'s expected order') + ', not the final standings.'
      : what === 'auction' ? 'Rosters can still change, and the hometown discount (the team that holds a player continuously from the trade deadline until he becomes a free agent) isn\'t settled until then.'
      : 'Trades and drops can still move players whose decisions are made.') + '</p>';
  };
  // a team's standing max bids (lot id -> $M) and its maxes set before a player is nominated (targets). In the sandbox
  // only your team has them (a.mx, a.tg); in a shared league every team does (a.mxT[team], a.tgT[team]), and any app
  // answers a bid with the other teams' standing maxes, like a proxy bid on an auction site.
  function mxGet(t) { var a = au(); if (!a || !t) return {}; return FX.shared() ? ((a.mxT || {})[t] || {}) : (t === FX.me() ? a.mx || {} : {}); }
  function tgGet(t) { var a = au(); if (!a || !t) return {}; return FX.shared() ? ((a.tgT || {})[t] || {}) : (t === FX.me() ? a.tg || {} : {}); }
  // in a shared league a max bid also keeps when it was set (a.mxAtT[team][lot id], private too): of two equal maxes
  // the earlier one wins, as on an auction site
  function mxSet(t, id, v) {
    var a = au();
    if (FX.shared()) {
      a.mxT = a.mxT || {}; a.mxT[t] = a.mxT[t] || {}; a.mxAtT = a.mxAtT || {}; a.mxAtT[t] = a.mxAtT[t] || {};
      if (v > 0) { if (a.mxT[t][id] !== v) a.mxAtT[t][id] = nowMs(); a.mxT[t][id] = v; } else { delete a.mxT[t][id]; delete a.mxAtT[t][id]; }
    } else { a.mx = a.mx || {}; if (v > 0) a.mx[id] = v; else delete a.mx[id]; }
  }
  function mxAt(t, id) { var a = au(); return ((a.mxAtT || {})[t] || {})[id] || 0; }
  // the standing max bids answer the leading bid (a proxy bid): the best other max (the earlier of two equal ones) bids
  // one step over the leader's own max, or all of its own max when that isn't enough, and the leader's max answers
  // that in turn; of two equal maxes the earlier one leads at that amount. Sandbox: only your own max answers.
  function answer(lot) {
    var a = au(); if (!a || a.live || (lot.n || 0) >= 600) return;
    var t = lot.by, amt = lot.bid, nx = rnd(amt + step()), best = null, bm = 0;
    (FX.shared() ? DP.E.teams : [FX.me()]).forEach(function (u) {
      if (!u || u === t) return;
      var m = Math.min(mxGet(u)[lot.id] || 0, maxBid(u, lot));
      if (m < nx - 1e-9) return;
      if (!best || m > bm + 1e-9 || (Math.abs(m - bm) < 1e-9 && mxAt(u, lot.id) < mxAt(best, lot.id))) { best = u; bm = m; }
    });
    if (!best) return;
    var mt = t ? Math.max(amt, Math.min(mxGet(t)[lot.id] || 0, maxBid(t, lot))) : amt;
    if (bm > mt + 1e-9) { bid(lot, best, Math.min(bm, rnd(mt + step())), true); return; }   // it beats the leader's max
    if (bm < mt - 1e-9) {   // all of its max, and the leader's max answers that (less than a step over it: the leader's whole max)
      if (rnd(bm + step()) <= mt + 1e-9) bid(lot, best, bm, true); else bid(lot, t, mt, true);
      return;
    }
    // equal maxes: the earlier one leads at that amount (a max with no time was set before times were kept: earliest)
    if (mxAt(best, lot.id) < mxAt(t, lot.id)) bid(lot, best, bm, true); else if (mt > amt + 1e-9) bid(lot, t, mt, true);
  }
  function tgSet(t, id, v) { var a = au(); if (FX.shared()) { a.tgT = a.tgT || {}; a.tgT[t] = a.tgT[t] || {}; if (v > 0) a.tgT[t][id] = v; else delete a.tgT[t][id]; } else { a.tg = a.tg || {}; if (v > 0) a.tg[id] = v; else delete a.tg[id]; } }
  // the big-screen view is this device's choice in a shared league
  function bigOf(x) { return FX.shared() ? !!U.store.get('fxbig', 0) : !!(x && x.big); }
  function bigFlip(x) { if (FX.shared()) U.store.set('fxbig', U.store.get('fxbig', 0) ? 0 : 1); else { x.big = x.big ? 0 : 1; FX.save(); } }
  var quiet = function () { if (FX.saveQuiet) FX.saveQuiet(); else FX.save(); };   // the room's own clock: no message if another app got there first
  // league night: players up at once and the clock (0 = none: the screen closes each player with Sold)
  function nLots() { var a = au(); return a && a.live ? a.lotsN || 1 : FX.st().set.lots; }
  function clockS() { var a = au(); return a && a.live ? a.clock || 0 : FX.st().set.clock; }
  // undo on league night: a copy of the room before each bid, sale, nomination or budget fix (the last 25)
  function snap() {
    var a = au(); if (!a || !a.live) return;
    a.undo = a.undo || [];
    a.undo.push(JSON.stringify({ lots: a.lots, sold: a.sold, nom: a.nom, log: a.log, pool: a.pool, bud: a.bud, open: a.open, done: a.done || 0, run: a.run }));
    if (a.undo.length > 25) a.undo.shift();
  }
  function undoAu() {
    var a = au(); if (!a || !a.undo || !a.undo.length) return false;
    var o = JSON.parse(a.undo.pop());
    Object.keys(o).forEach(function (k) { a[k] = o[k]; });
    a.lots.forEach(function (l) { if (!l.noclk) l.ends = Math.max(l.ends, nowMs() + clockS() * 1000); });
    a.last = nowMs(); FX.save(); return true;
  }
  function startAuction(live) {
    var E = DP.E, s = FX.st(), order = FX.priority().slice();   // worst team nominates first
    var bud = {}, open = {};
    E.teams.forEach(function (t) { bud[t] = FX.budget27(t); open[t] = Math.max(0, s.set.rosterMax - count27(t)); });
    s.au = { at: nowMs(), order: order, nom: 0, lots: [], sold: [], mx: {}, bud: bud, open: open, pool: auPool().map(function (p) { return p.id; }), last: nowMs(), run: 1, seq: 0, log: [] };
    if (live) { s.au.live = 1; s.au.lotsN = live.lots || 1; s.au.clock = live.clock || 0; s.au.undo = []; s.au.sel = {}; }
    FX.post('', '🔨 The ' + E.YEARS[1] + ' free-agent auction is open (' + s.au.pool.length + ' players' + (live ? ', league night: one screen enters every team\'s bids' : '') + '). ' + U.teamName(order[0]) + ' nominates first.', 1);
    FX.save();
  }
  // results for the commissioner (the contract sheet, the league chat): every sale or pick as a CSV file
  function exportAuction() {
    var E = DP.E, a = au(); if (!a || !a.sold.length) return;
    var rows = a.sold.slice().reverse().map(function (x, i) { var p = E.byId[x.id]; return { i: i + 1, p: p, x: x }; });
    U.download('dynasty-puck-auction-' + E.YEARS[1] + '.csv', U.csv(rows, [
      { l: 'Sale', v: function (r) { return r.i; } }, { l: 'Player', v: function (r) { return r.p.n; } }, { l: 'Pos', v: function (r) { return r.p.pos; } },
      { l: 'NHL team', v: function (r) { return r.p.t || ''; } }, { l: 'Fantasy team', v: function (r) { return U.teamName(r.x.t); } },
      { l: 'Winning bid ($M)', v: function (r) { return r.x.price; } }, { l: 'Hometown discount', v: function (r) { return r.x.htd ? 'yes' : ''; } },
      { l: 'Pays ($M)', v: function (r) { return r.x.pay; } }, { l: 'Years', v: function (r) { return r.x.term; } }, { l: 'Contract', v: function () { return 'BID'; } },
      { l: 'First season', v: function () { return E.YEARS[1]; } }, { l: 'Last season', v: function (r) { return E.YEARS[Math.min(E.YEARS.length - 1, r.x.term)]; } }
    ]));
  }
  function exportDraft() {
    var d = dr(); if (!d || !d.picks.length) return;
    U.download('dynasty-puck-prospect-draft-2027.csv', U.csv(d.picks, [
      { l: 'Pick', v: function (x) { return DP.pickLabel(x.i + 1); } }, { l: 'Overall', v: function (x) { return x.i + 1; } },
      { l: 'Team', v: function (x) { return U.teamName(x.owner); } }, { l: 'Pick from', v: function (x) { var o = d.order[x.i]; return o && o.orig && o.orig !== x.owner ? U.teamName(o.orig) : ''; } },
      { l: 'Player', v: function (x) { return x.name; } }, { l: 'Pos', v: function (x) { return x.pos; } }, { l: 'Team / league', v: function (x) { return x.team || ''; } }
    ]));
  }
  // what a team pays for a player it won: the bid, less the hometown discount
  // the discounted salary, never below the league minimum (a $1.0M bid would pay $0.90M, less than any contract can be;
  // the rules don't say, so the app keeps the minimum: eleventh usability test). The bid still sets the term.
  FX.htdPay = function (bid) { var E = DP.E, mn = E.RULES.minSalary || 0, v = Math.round(bid * (1 - (E.RULES.htdPct || 0)) * 100) / 100; return bid >= mn ? Math.max(mn, v) : v; };
  function payOf(x) { return x.pay !== undefined && x.pay !== null ? x.pay : x.price; }
  function spent(t) { var a = au(); return a.sold.filter(function (x) { return x.t === t; }).reduce(function (s, x) { return s + payOf(x); }, 0) + a.lots.filter(function (l) { return l.by === t; }).reduce(function (s, l) { return s + l.bid; }, 0); }
  function won(t) { return au().sold.filter(function (x) { return x.t === t; }).length; }
  function room(t) { var a = au(); return a.open[t] - won(t) - a.lots.filter(function (l) { return l.by === t; }).length; }
  function maxBid(t, lot) { // budget left minus the minimum for every other open spot (the lot itself freed if he leads it)
    var a = au(), lead = lot && lot.by === t ? lot.bid : 0, r = room(t) + (lead ? 1 : 0);
    if (r <= 0) return 0;
    return Math.max(0, a.bud[t] - spent(t) + lead - (r - 1) * DP.E.RULES.minSalary);
  }
  function level() { // live price level: money left vs value left, relative to the start
    var a = au(), E = DP.E;
    if (!a.sold.length) return 1;
    var all = a.pool.map(function (id) { return E.byId[id]; }), left = all.filter(function (p) { return !a.sold.some(function (x) { return x.id === p.id; }); });
    var v0 = E.sum(all.map(function (p) { return E.auctionValue(p, 1); })), v1 = E.sum(left.map(function (p) { return E.auctionValue(p, 1); }));
    var m0 = E.sum(E.teams.map(function (t) { return Math.max(0, a.bud[t]); })), m1 = E.sum(E.teams.map(function (t) { return Math.max(0, a.bud[t] - spent(t)); }));
    return Math.max(0.6, Math.min(1.6, (m1 / Math.max(1, m0)) / Math.max(0.05, v1 / Math.max(1, v0))));
  }
  function price(p) { var ap = DP.E.auctionPrice(p, 1); return ap ? ap.mid : 1; }
  // an AI team's top price for a player: the model price x the live level x its need at his position x its own taste
  function aiValue(t, p) {
    var E = DP.E, base = price(p) * level() * FX.AU.scale;
    var pos = p.G ? 'G' : p.D ? 'D' : 'F', have = FX.roster(t).filter(function (q) { return q.slot === pos && q.yCost && typeof q.yCost[1] === 'number' && q.yStatus[1] !== 'MNR'; }).length + au().sold.filter(function (x) { return x.t === t && E.byId[x.id].slot === pos; }).length;
    var want = { F: 12, D: 6, G: 2 }[pos], need = have < want ? 1.12 : have > want + 2 ? 0.8 : 1;
    var taste = Math.exp(FX.AU.spread * (hashStr(t + '|' + p.id) * 2 - 1));
    var htd = htdOf(p) === t ? 1 / (1 - (E.RULES.htdPct || 0)) : 1;
    return base * need * taste * htd;
  }
  function step() { return FX.st().set.bidStep || 0.1; }
  // the lot clock in words: the sandbox's short practice clock stands for hours in a real league; a shared league's is its own
  function clockWords() { var c = clockS(); return c >= 3600 ? U.fmt(c / 3600, c % 3600 ? 1 : 0) + ' h' : c >= 120 ? Math.round(c / 60) + ' min' : c + ' s' + (FX.shared() ? '' : ' (hours in a real league)'); }
  function rnd(x) { return Math.round(x * 10) / 10; }
  function bid(lot, t, amt, quiet) {
    var a = au(), s = FX.st();
    if (!a.run && !a.done) return FX.shared() && !FX.isCommish() ? 'The commissioner has paused the room: bidding opens again when it resumes' : 'The room is paused: resume it to take bids';
    amt = rnd(amt);
    if (amt < rnd(lot.bid + step()) && lot.by) return 'Bid at least ' + U.m(lot.bid + step(), 1);
    if (amt > maxBid(t, lot) + 1e-9) return 'Above ' + U.teamAbbr(t) + '\'s max bid (' + U.m(maxBid(t, lot), 1) + ')';
    lot.bid = amt; lot.by = t; lot.n = (lot.n || 0) + 1;
    if (!lot.noclk) lot.ends = Math.max(lot.ends, nowMs() + clockS() * 1000);
    lot.hist.unshift([t, amt]); if (lot.hist.length > 12) lot.hist.length = 12;
    // proxy bids: the other side's standing max answers at once
    answer(lot);
    if (!quiet) FX.save();
    return '';
  }
  function nominate(t, p, open) {
    var a = au(), s = FX.st();
    if (a.lots.some(function (l) { return l.id === p.id; }) || a.sold.some(function (x) { return x.id === p.id; })) return 'Already nominated';
    var minB = DP.E.RULES.minSalary || 1;
    if (open && open < minB) return 'The opening bid is at least ' + U.m(minB, 1) + ' (the league minimum salary)';
    // bids are in tenths: the opening bid is rounded first, then held to the max bid (a $1.25M max can't open at $1.3M)
    var ob = rnd(open || minB);
    if (ob < minB - 1e-9) ob = minB;
    if (maxBid(t) < ob - 1e-9) return 'No room to bid that' + (maxBid(t) >= minB ? ': ' + U.teamAbbr(t) + '\'s max bid is ' + U.m(maxBid(t), 2) + ' and bids go in steps of $0.1M' : '');
    var lot = { id: p.id, bid: ob, by: t, nomBy: t, ends: nowMs() + clockS() * 1000 + 4000, hist: [[t, ob]], n: 0 };
    if (a.live && !a.clock) lot.noclk = 1;
    if (typeof a.gap === 'number' && a.gap >= 0 && a.gap <= a.lots.length) a.lots.splice(a.gap, 0, lot); else a.lots.push(lot);
    a.gap = -1;
    a.nom = (a.nom + 1) % a.order.length; a.nomAt = nowMs();
    // a target set before he came up: the room bids for that team right away (and answers every bid up to it)
    if (!a.live) {
      (FX.shared() ? DP.E.teams : [FX.me()]).forEach(function (u) { var tg = u && tgGet(u)[p.id]; if (tg) mxSet(u, p.id, Math.max(mxGet(u)[p.id] || 0, tg)); });
      answer(lot);
    }
    FX.save();
    return '';
  }
  function sell(lot) {
    var E = DP.E, a = au(), p = E.byId[lot.id], htd = htdOf(p) === lot.by, pay = htd ? FX.htdPay(lot.bid) : lot.bid;
    var term = E.bandTerm(lot.bid, 1);
    a.sold.unshift({ id: lot.id, t: lot.by, price: lot.bid, pay: pay, term: term, htd: htd ? 1 : 0, n: lot.n, at: nowMs() });
    var at = a.lots.indexOf(lot); a.lots.splice(at, 1); a.gap = at;   // the next nomination takes his place on screen
    // who else wanted him (a max bid or a bid of their own) hears that they lost him, and to whom: a private note for
    // each team (a.lostT[team], the newest first), since a max bid can lose while its manager is away
    var lost = {};
    lot.hist.forEach(function (x) { if (x[0] !== lot.by) lost[x[0]] = Math.max(lost[x[0]] || 0, x[1]); });
    if (FX.shared()) Object.keys(a.mxT || {}).forEach(function (u) { var m = a.mxT[u][lot.id]; if (m && u !== lot.by) lost[u] = Math.max(lost[u] || 0, m); });
    else if (a.mx && a.mx[lot.id] && FX.me() && FX.me() !== lot.by) lost[FX.me()] = Math.max(lost[FX.me()] || 0, a.mx[lot.id]);
    Object.keys(lost).forEach(function (u) {
      if (!FX.shared() && u !== FX.me()) return;   // the sandbox's AI teams need no notes
      a.lostT = a.lostT || {}; var L = a.lostT[u] = (a.lostT[u] || []).slice(0, 11);
      L.unshift({ id: lot.id, by: lot.by, price: lot.bid, mx: rnd(lost[u]), at: nowMs() });
    });
    if (a.mx) delete a.mx[lot.id];
    Object.keys(a.mxT || {}).forEach(function (u) { if (a.mxT[u][lot.id] !== undefined) delete a.mxT[u][lot.id]; });
    Object.keys(a.mxAtT || {}).forEach(function (u) { if (a.mxAtT[u][lot.id] !== undefined) delete a.mxAtT[u][lot.id]; });
    a.log.unshift(U.teamAbbr(lot.by) + ' won ' + p.n + ' for ' + U.m(lot.bid, 1) + ' (' + term + ' yr' + (term > 1 ? 's' : '') + (htd ? ', pays ' + U.m(pay, 2) + ' with the hometown discount' : '') + ')');
    if (lot.by === FX.me()) FX.toast('🔨 You won ' + p.n + ' for ' + U.m(lot.bid, 1) + ' (' + term + ' yr' + (term > 1 ? 's' : '') + ')');
    else if (FX.me() && lost[FX.me()]) FX.toast('🔨 ' + U.teamAbbr(lot.by) + ' won ' + p.n + ' for ' + U.m(lot.bid, 1) + ' (your top bid or max: ' + U.m(lost[FX.me()], 1) + ')');
  }
  function poolLeft() { var a = au(), E = DP.E, busy = {}; a.lots.forEach(function (l) { busy[l.id] = 1; }); a.sold.forEach(function (x) { busy[x.id] = 1; }); return a.pool.filter(function (id) { return !busy[id]; }).map(function (id) { return E.byId[id]; }); }
  function aiNominate(t) {
    var left = poolLeft(); if (!left.length) return;
    // put up a player others will pay for: the pricier players it values less than the room does
    var cand = left.map(function (p) { return { p: p, pr: price(p), mine: aiValue(t, p) }; }).sort(function (a, b) { return b.pr - a.pr; }).slice(0, 25);
    var rnd2 = Math.random(), pick = cand.filter(function (x) { return x.mine < x.pr * 1.05; })[Math.floor(rnd2 * 4)] || cand[0];
    nominate(t, pick.p, 1);
  }
  // one pass of the room: sales, AI bids, the next nomination
  function tick() {
    var a = au(); if (!a || !a.run || !FX.clockHere()) return false;
    var E = DP.E, now = nowMs(), me = FX.me(), changed = false, s = FX.st();
    a.lots.slice().forEach(function (l) { if (!l.noclk && l.ends <= now) { if (a.live) snap(); sell(l); changed = true; } });
    if (!a.live) a.lots.forEach(function (l) {
      var p = E.byId[l.id], left = (l.ends - now) / 1000, clock = s.set.clock;
      // AI teams that value him above the next bid; one of them bids, more eagerly as the clock runs down
      var want = E.teams.filter(function (t) { return t !== l.by && FX.ai(t) && room(t) > 0 && aiValue(t, p) >= l.bid + step() && maxBid(t, l) >= l.bid + step(); });
      if (!want.length) return;
      var urge = Math.min(0.9, (left < clock * 0.35 ? 0.7 : 0.35) * (s.set.aiPace || 1));
      if (Math.random() > urge) return;
      var t = want[Math.floor(Math.random() * want.length)], v = Math.min(aiValue(t, p), maxBid(t, l)), gap = v - l.bid;
      // far below what it would pay: a jump bid (part of the gap), so prices find their level in a minute or two
      var amt = gap > 1 && Math.random() < 0.6 ? l.bid + Math.max(step(), rnd(gap * (0.15 + Math.random() * 0.35))) : l.bid + step();
      if (amt > v) amt = l.bid + step();
      if (!bid(l, t, amt, true)) changed = true;
    });
    if (!a.live && a.lots.length < s.set.lots && poolLeft().length) {
      var t = a.order[a.nom % a.order.length];
      // a person nominates; when their time runs out the turn passes to the next team. (The room used to put up a
      // player for them, with their opening bid on him: a team that wasn't there got Svechnikov or Seth Jones at the
      // minimum when nobody else was bidding either. Eighth usability test.)
      if (FX.shared()) {
        var lim = nomLim() * 1000;
        if (!a.nomAt) { a.nomAt = now; changed = true; }
        else if (now - a.nomAt > lim) {
          a.nom = (a.nom + 1) % a.order.length; a.nomAt = now;
          a.log.unshift(U.teamAbbr(t) + '\'s time to nominate ran out: the turn passes to ' + U.teamAbbr(a.order[a.nom]));
          a.skips = a.skips || {}; a.skips[t] = (a.skips[t] || 0) + 1;
          changed = true;
        }
      } else if (t === me) { if (!a.waitMe) { a.waitMe = now; changed = true; } if (now - a.waitMe > s.set.nomSeconds * 1000) { a.waitMe = 0; aiNominate(me); changed = true; } }
      else if (!a.lastNom || now - a.lastNom > 1500) { a.waitMe = 0; aiNominate(t); a.lastNom = now; changed = true; }
    }
    if (!a.live && !a.lots.length && !poolLeft().length) { a.run = 0; a.done = now; FX.post('', '🔨 The auction is over: ' + a.sold.length + ' players signed for ' + U.m(a.sold.reduce(function (x, y) { return x + payOf(y); }, 0), 1) + '.', 1); changed = true; }
    if (!FX.shared()) a.last = now;
    if (changed) quiet();
    return changed;
  }
  // resolve the rest at once: each player to the team valuing him most, at the runner-up's price. Your team bids only
  // its max bids, unless `auto` (then it bids like the AI teams for its open spots too)
  function simToEnd(auto) {
    var a = au(), E = DP.E, me = FX.me(), guard = 0;
    while ((a.lots.length || poolLeft().length) && guard++ < 2000) {
      if (!a.lots.length) { var nx = poolLeft().sort(function (x, y) { return price(y) - price(x); })[0]; a.lots.push({ id: nx.id, bid: 1, by: null, nomBy: null, ends: 0, hist: [], n: 0 }); }
      var l = a.lots[0], p = E.byId[l.id];
      var vals = E.teams.filter(function (t) { return room(t) > 0 || l.by === t; }).map(function (t) { var v = t === me ? Math.min(Math.max(a.mx[l.id] || (a.tg || {})[l.id] || (l.by === me ? l.bid : 0), auto ? aiValue(t, p) : 0), maxBid(t, l)) : Math.min(aiValue(t, p), maxBid(t, l)); return { t: t, v: v }; }).sort(function (x, y) { return y.v - x.v; });
      if (!vals.length || vals[0].v < 1) { a.lots.shift(); a.pool.splice(a.pool.indexOf(l.id), 1); continue; }
      l.by = vals[0].t; l.bid = rnd(Math.max(l.bid, Math.min(vals[0].v, (vals[1] ? vals[1].v : 1) + step())));
      sell(l);
    }
    a.run = 0; a.done = nowMs();
    FX.post('', '🔨 The auction is over (simulated to the end): ' + a.sold.length + ' players signed.', 1);
    FX.save();
  }

  var timer = null;
  DP.pages['app-auction'] = {
    title: 'Auction room · app prototype',
    render: function (el) {
      var E = DP.E, s = FX.st(), me = FX.me(), a = au();
      FX.repaint = null;
      var h = a && a.live ? FX.head('🔨 Free-agent auction room · league night', 'The real auction, run from this screen: every team nominates in turn (in waiver order, worst team first), ' + nLots() + ' player' + (nLots() > 1 ? 's' : '') + ' up at once, ' + (a.clock ? 'a ' + a.clock + ' s clock that every bid resets' : 'each player closed with Sold') + ', and the winning bid sets the contract term (' + FX.bandsLabel() + '). Budgets are ' + E.YEARS[1] + ' cap space after the contract decisions (correct any with ✎); max bid keeps ' + U.m(E.RULES.minSalary, 0) + ' for every other open spot. The team that held a player from the deadline pays ' + Math.round((1 - (E.RULES.htdPct || 0)) * 100) + '% of its winning bid.') : FX.head('🔨 Free-agent auction room', 'Modeled on CouchManagers: every team nominates in turn (in waiver order, worst team first), ' + s.set.lots + ' players are up at once, each bid resets the clock to ' + clockWords() + ', and the winning bid sets the contract term (' + FX.bandsLabel() + '). A max bid answers each bid with one step (' + U.m(step(), 1) + ') more, up to the max, so a bid equal to someone\'s max takes the lead from it. Budgets are ' + E.YEARS[1] + ' cap space after the contract decisions; max bid keeps ' + U.m(E.RULES.minSalary, 0) + ' for every other open spot. The team that held a player from the deadline pays ' + Math.round((1 - (E.RULES.htdPct || 0)) * 100) + '% of its winning bid.');
      if (!a && FX.shared()) {   // a shared league: the commissioner opens one room and every manager bids from their own app
        var poolS = auPool();
        h += '<div class="card fxempty"><h2>The room is closed</h2><p>' + poolS.length + ' players would be in this auction: the ' + E.YEARS[0] + ' contracts that end, the RFAs and ELCs their teams let go in the <a href="#/app-off">Offseason Center</a>, and unowned players worth more than the minimum. In a shared league every manager bids for their own team, from their own app; nominations go in turn (worst team first), and a max bid set ahead of time bids for you while you\'re away.</p>' +
          (FX.isCommish() ? '<div class="controls"><button class="btn primary" type="button" id="au-openroom">Open the room for the league</button><span class="small muted">Every manager sees it open at once.</span></div>' : '<p class="small muted">⏳ Waiting for the commissioner to open the room. Set your contract decisions in the <a href="#/app-off">Offseason Center</a> first.</p>') + '</div>';
        el.innerHTML = h + FX.sandboxNote(); FX.wire(el);
        var ob = U.qs('#au-openroom', el); if (ob) ob.addEventListener('click', function () { FX.ask('Open the auction room for the whole league now?', '<p class="small">Every manager sees it open at once, and nominations start with the first team in the order.</p>' + FX.seasonLeftWarn('auction'), 'Open the room', function () { startAuction(); DP.render(); }); });
        return;
      }
      if (!a) {
        var pool = auPool();
        h += '<div class="card fxempty"><h2>The room is closed</h2><p>' + pool.length + ' players would be in this auction: the ' + E.YEARS[0] + ' contracts that end, the RFAs and ELCs their teams let go (your decisions in the <a href="#/app-off">Offseason Center</a>, the model\'s for the others), and unowned players worth more than the minimum. ' + (E.auction.none ? E.auctionOff() + ' Practice against AI managers opens once there are prices for them to bid by.' : 'The other 13 teams bid with the HQ auction model (calibrated on the ' + (E.auction.y || E.Y0) + ' auction, ' + E.auction.n + ' contracts), each with its own needs and taste.') + '</p><div class="controls"><button class="btn primary" type="button" id="au-start"' + (E.auction.none ? ' disabled' : '') + '>Practice against AI managers</button>' + (me ? '' : '<span class="small muted">Pick your team first to bid.</span>') + '</div></div>' +
          '<div class="card" style="margin-top:12px"><h2>🎙️ League night: run the real auction here</h2><p class="small">For the offseason itself, with everyone on a video call: this screen (the commissioner\'s, shared) is the auction. The team in turn names a player, the managers call out their bids and the screen enters them for each team, checking every team\'s budget and max bid; bids start at ' + U.m(E.RULES.minSalary, 0) + ' and go up by ' + U.m(step(), 1) + ' or more, the bid band sets the term, the hometown discount applies. No AI teams. Undo takes back the last bid or sale. Budgets start from each team\'s ' + esc(E.YEARS[1]) + ' cap space after the contract decisions in the <a href="#/app-off">Offseason Center</a>, and the screen can correct any of them. When it\'s over, the results download for the contract sheet.</p>' +
          '<div class="controls"><label class="small">Players up at once <select id="au-ln">' + [1, 2, 3].map(function (n) { return '<option value="' + n + '">' + n + '</option>'; }).join('') + '</select></label><label class="small">Clock <select id="au-lc"><option value="0">None: close each player with Sold</option><option value="30">30 s, resets on every bid</option><option value="60">60 s, resets on every bid</option><option value="120">2 min, resets on every bid</option></select></label><button class="btn" type="button" id="au-live">🎙️ Start league night</button></div></div>';
        el.innerHTML = h + FX.sandboxNote(); FX.wire(el);
        U.qs('#au-start', el).addEventListener('click', function () { startAuction(); DP.render(); });
        U.qs('#au-live', el).addEventListener('click', function () { startAuction({ lots: +U.qs('#au-ln', el).value, clock: +U.qs('#au-lc', el).value }); DP.render(); });
        return;
      }
      // the room was left alone: pause the clocks for the time away
      var gap = nowMs() - (a.last || nowMs()); if (!FX.shared() && a.run && gap > 2500) { a.lots.forEach(function (l) { l.ends += gap; }); a.last = nowMs(); FX.save(); }
      var cm = FX.isCommish();   // in a shared league only the commissioner pauses, closes or resets the room
      h += '<div class="controls fxau-ctl"><span class="badge ' + (a.run ? 'good' : '') + '" id="au-runb">' + runWord(a) + '</span> <span class="small muted" id="au-status"></span><span class="grow"></span>' +
        (a.live ? '<button class="btn sm" type="button" id="au-undo"' + (a.undo && a.undo.length ? '' : ' disabled') + ' title="Take back the last bid, sale, nomination or budget fix">↩ Undo</button>' : '') +
        (a.done || !cm ? '' : '<button class="btn sm" type="button" id="au-pause">' + (a.run ? '⏸ Pause' : '▶ Resume') + '</button>' + (a.live || FX.shared() ? '<button class="btn sm" type="button" id="au-close" title="End the auction: players still up go unsold">🏁 Close the auction</button>' : '<button class="btn sm" type="button" id="au-sim" title="Resolve every remaining player at once">⏭ Sim to the end</button>')) +
        '<button class="btn sm ghost" type="button" id="au-big" aria-pressed="' + bigOf(a) + '" title="Bigger bids and clocks, for sharing the screen">📺 Big screen</button>' + (cm ? '<button class="btn sm ghost" type="button" id="au-reset">Reset auction</button>' : '') + '</div>';
      if (FX.shared()) h += '<p class="small muted">🌐 Shared league: every manager bids for their own team from their own app; a max bid answers for you while you\'re away' + (FX.clockHere() ? ' (as long as someone has the room open)' : '. 🔒 Max bids are private: only the league server sees them; it bids for you up to your max the moment someone outbids you, and closes each lot when its clock runs out, room open or not') + '. Of two equal max bids, the one set first wins' + '. Each team gets ' + Math.max(60, s.set.nomSeconds || 0) + ' s to nominate; a team whose time runs out loses that turn.</p>';
      if (a.live) h += '<p class="small muted">🎙️ League night' + (a.clock ? ' · ' + a.clock + ' s clock, reset by every bid' : ' · no clock: 🔨 Sold closes a player') + ' · ' + nLots() + ' up at once · every team\'s bids entered on this screen.</p>';
      h += '<div class="fxau' + (bigOf(a) ? ' fxbig' : '') + '"><div class="fxau-main"><div id="au-lots"></div><div class="card" style="margin-top:12px"><h2>Player pool</h2><div id="au-pool"></div></div></div><div class="fxau-side" tabindex="0" role="region" aria-label="Side panel"><div class="card" id="au-me"></div><div class="card" style="margin-top:12px"><h2>Teams</h2><div id="au-teams"></div></div><div class="card" style="margin-top:12px" id="au-soldc"><h2>Sold</h2><div id="au-sold"></div></div></div></div>';
      el.innerHTML = h + FX.sandboxNote(); FX.wire(el);
      var ctl = function (id, fn) { var b = U.qs(id, el); if (b) b.addEventListener('click', fn); };
      ctl('#au-soldc', function (e) { if (e.target.closest('[data-export]')) exportAuction(); });
      ctl('#au-pause', function () {   // the clocks stand still while the room is paused
        var now = nowMs();
        if (a.run) a.pausedAt = now; else { var held = now - (a.pausedAt || now); a.lots.forEach(function (l) { if (!l.noclk) l.ends += held; }); a.pausedAt = 0; }
        a.run = a.run ? 0 : 1; if (!FX.shared()) a.last = now; FX.save(); DP.render();
      });
      ctl('#au-sim', function () {
        var open = me ? room(me) : 0, nmx = me ? Object.keys(a.mx || {}).concat(Object.keys(a.tg || {})).filter(function (id, i, L) { return L.indexOf(id) === i && !a.sold.some(function (x) { return x.id === id; }); }).length : 0;
        var M = ui.modal('<h2>Sim the rest of the auction?</h2><p>Every player still in the pool is resolved now: each goes to the team that values him most, at the runner-up\'s price.</p>' +
          (me && open ? '<p class="small"><b>' + esc(U.teamName(me)) + ' has ' + open + ' open roster spot' + (open > 1 ? 's' : '') + '</b> and max bids on ' + nmx + ' player' + (nmx === 1 ? '' : 's') + ' still to go. Only your max bids bid for you unless you let the sim fill your spots like an AI team would.</p>' : '') +
          '<p>' + (me && open ? '<button class="btn primary" type="button" id="aus-auto">Sim, and fill my spots too</button> <button class="btn" type="button" id="aus-mine">Sim, my max bids only</button>' : '<button class="btn primary" type="button" id="aus-mine">Sim to the end</button>') + ' <button class="btn ghost" type="button" id="aus-no">Cancel</button></p>');
        var go = function (auto) { ui.closeModal(); simToEnd(auto); var left = me ? room(me) : 0; FX.toast('Auction over' + (me ? ': ' + U.teamName(me) + (left ? ' still has ' + left + ' open spot' + (left > 1 ? 's' : '') + ' (sign free agents in-season)' : '\'s roster is full') : ''), null, null, 6000); DP.render(); };
        U.qs('#aus-no', M).addEventListener('click', function () { ui.closeModal(); });
        U.qs('#aus-mine', M).addEventListener('click', function () { go(false); });
        var ab = U.qs('#aus-auto', M); if (ab) ab.addEventListener('click', function () { go(true); });
      });
      ctl('#au-reset', function () {
        var nS = a.sold.length, sh2 = FX.shared();
        FX.ask('Reset the auction?', '<p>' + (nS ? 'All ' + nS + ' sale' + (nS > 1 ? 's' : '') + ' in it are taken back and every budget is restored' + (sh2 ? '; the winning teams are told and the board says so' : '') + '.' : 'Nothing has sold yet.') + ' Players up now go back to the pool. This can\'t be undone.</p>', 'Reset the auction', function () {
          if (sh2) {
            var by = {}; a.sold.forEach(function (x) { var p = DP.E.byId[x.id]; if (x.t && p) (by[x.t] = by[x.t] || []).push(p.n + ' (' + U.m(x.price, 1) + ')'); });
            Object.keys(by).forEach(function (t) { FX.log('commish', t, 'The commissioner reset the auction: your win' + (by[t].length > 1 ? 's' : '') + ' (' + by[t].join(', ') + ') ' + (by[t].length > 1 ? 'were' : 'was') + ' taken back', {}); });
            FX.post('', '🛠️ The commissioner reset the auction' + (nS ? ': all ' + nS + ' sale' + (nS > 1 ? 's were' : ' was') + ' taken back' + (a.done ? ', so the auction is no longer over' : '') + '. It starts again from the beginning.' : '.'), 1);
          }
          s.au = null; FX.save(); DP.render(); U.toast('Auction reset');
        }, { danger: 1 });
      });
      ctl('#au-undo', function () { if (undoAu()) { U.toast('Undone'); DP.render(); } });
      ctl('#au-big', function () { bigFlip(a); DP.render(); });
      ctl('#au-close', function () {
        var nL = a.lots.length;
        FX.ask('Close the auction?', '<p>' + (nL ? nL + ' player' + (nL > 1 ? 's' : '') + ' still up go' + (nL > 1 ? '' : 'es') + ' unsold. ' : '') + 'Nobody can nominate or bid after this' + (a.live ? '; Undo brings the auction back.' : '.') + '</p>', 'Close the auction', function () { snap(); a.lots = []; a.run = 0; a.done = nowMs(); FX.post('', '🔨 The auction is over: ' + a.sold.length + ' players signed for ' + U.m(a.sold.reduce(function (x, y) { return x + payOf(y); }, 0), 1) + '.', 1); FX.save(); DP.render(); }, { danger: 1 });
      });
      paintAll(el);
      // another manager's move arrived (shared league): repaint the room, and say so when it touches my team
      FX.repaint = function () {
        if (au() !== a || !document.body.contains(el)) { DP.render(); return; }
        if (me && seenAu) {
          a.sold.forEach(function (x) { if (!seenAu.sold[x.id] && x.t === me) FX.toast('🔨 You won ' + E.byId[x.id].n + ' for ' + U.m(x.price, 1) + (x.htd ? ' (hometown discount: you pay ' + U.m(payOf(x), 2) + ')' : '') + ' (' + x.term + ' yr' + (x.term > 1 ? 's' : '') + ')'); });
          ((a.lostT || {})[me] || []).forEach(function (x) { if (!seenAu.sold[x.id] && E.byId[x.id]) FX.toast('🔨 ' + U.teamAbbr(x.by) + ' won ' + E.byId[x.id].n + ' for ' + U.m(x.price, 1) + ' (your top bid or max: ' + U.m(x.mx, 1) + ')'); });
          a.lots.forEach(function (l) { if (seenAu.lead[l.id] && l.by !== me) U.toast('Outbid: ' + U.teamAbbr(l.by) + ' bid ' + U.m(l.bid, 1) + ' on ' + E.byId[l.id].n); });
        }
        paintAll(el, true);
      };
      clearInterval(timer);
      var ticks = 0;
      timer = setInterval(function () {
        if (U.parseHash().route !== 'app-auction' || !document.body.contains(el)) { clearInterval(timer); timer = null; return; }
        if (!au()) { clearInterval(timer); timer = null; DP.render(); return; }   // the auction was reset
        var ch = tick(); ticks++;
        if (ch) paintAll(el, true); else paintClocks(el);
      }, 400);
      el.addEventListener('change', function (e) {
        var ls = e.target.closest('[data-lsel]'); if (ls) { a.sel = a.sel || {}; a.sel[ls.dataset.lsel] = ls.value; return; }
        var inp = e.target.closest('[data-tg]'); if (!inp || !me) return;
        var v = parseFloat(inp.value), id = inp.dataset.tg;
        if (v > 0) { tgSet(me, id, rnd(v)); var lot = a.lots.filter(function (l) { return l.id === id; })[0]; if (lot) { mxSet(me, id, rnd(v)); if (lot.by !== me && v >= lot.bid + step()) bid(lot, me, lot.bid + step(), true); } U.toast('Max for ' + E.byId[id].n + ': ' + U.m(v, 1)); }
        else { tgSet(me, id, 0); mxSet(me, id, 0); }
        FX.save(); paintAll(el, true);
      });
      // Enter in a lot's amount box bids it, like the Bid button next to it (eleventh usability test: it did nothing)
      el.addEventListener('keydown', function (e) {
        var inp = e.key === 'Enter' && e.target.closest && e.target.closest('[data-amt]'); if (!inp) return;
        var bb = U.qs('[data-lot="' + inp.dataset.amt + '"][data-custom], [data-lot="' + inp.dataset.amt + '"][data-lbid]', el); if (bb) { e.preventDefault(); bb.click(); }
      });
      el.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b || !el.contains(b)) return;
        if (a.live) { liveClick(b, el); return; }
        if (!me) return;
        var lot = b.dataset.lot ? a.lots.filter(function (l) { return l.id === b.dataset.lot; })[0] : null;
        if (b.dataset.inc && lot) { var r = bid(lot, me, lot.bid + (+b.dataset.inc)); if (r) U.toast(r); paintAll(el, true); return; }
        if (b.dataset.custom && lot) { var inp = U.qs('[data-amt="' + lot.id + '"]', el), v = parseFloat(inp && inp.value); if (!(v > 0)) { U.toast('Enter an amount in $M'); return; } var r2 = bid(lot, me, v); if (r2) U.toast(r2); else inp.value = ''; paintAll(el, true); return; }
        if (b.dataset.max && lot) { var inp2 = U.qs('[data-amt="' + lot.id + '"]', el), v2 = parseFloat(inp2 && inp2.value); if (!(v2 > 0)) { U.toast('Type your auto-bid max in $M in the box first'); var ib = U.qs('[data-amt="' + lot.id + '"]', el); if (ib) ib.focus(); return; } mxSet(me, lot.id, rnd(v2)); if (lot.by !== me && v2 >= lot.bid + step()) bid(lot, me, lot.bid + step()); FX.save(); U.toast('Max bid set: ' + U.m(v2, 1) + '. The room bids for you up to it.'); paintAll(el, true); return; }
        if (b.dataset.skipnom !== undefined && FX.isCommish()) { var sk = a.order[a.nom % a.order.length]; FX.ask('Skip ' + U.poss(U.teamName(sk)) + ' turn to nominate?', '<p class="small">The turn passes to ' + esc(U.teamName(a.order[(a.nom + 1) % a.order.length])) + '. Posted in the room\'s log.</p>', 'Skip the turn', function () { var a2 = au(); if (!a2 || a2.order[a2.nom % a2.order.length] !== sk) return; a2.nom = (a2.nom + 1) % a2.order.length; a2.nomAt = nowMs(); a2.log.unshift('The commissioner passed ' + U.poss(U.teamAbbr(sk)) + ' turn to nominate on to ' + U.teamAbbr(a2.order[a2.nom])); FX._cmNom = null; FX.save(); paintAll(el); }); return; }
        if (b.dataset.cmnom !== undefined && FX.isCommish()) { FX._cmNom = b.dataset.cmnom || null; paintAll(el); var po = U.qs('#au-open', el); if (po) po.focus(); return; }
        if (b.dataset.nom && FX.isCommish() && FX._cmNom && FX._cmNom === a.order[a.nom % a.order.length] && FX._cmNom !== me) { var cp = E.byId[b.dataset.nom], ct = FX._cmNom, cop = parseFloat((U.qs('#au-open', el) || {}).value) || 1, cr = nominate(ct, cp, cop); if (cr) U.toast(cr); else { a.log.unshift('The commissioner nominated ' + cp.n + ' for ' + U.teamAbbr(ct)); FX._cmNom = null; FX.save(); } paintAll(el); return; }
        if (b.dataset.nom) { var p = E.byId[b.dataset.nom], t = a.order[a.nom % a.order.length]; if (t !== me) { U.toast('It\'s ' + U.poss(U.teamName(t)) + ' turn to nominate'); return; } var op = parseFloat((U.qs('#au-open', el) || {}).value) || 1; var r3 = nominate(me, p, op); if (r3) U.toast(r3); else if (!FX.shared()) a.waitMe = 0; paintAll(el, true); }
      });
    }
  };
  // league night: the screen bids, sells and nominates for any team
  function liveClick(b, el) {
    var E = DP.E, a = au(), lot = b.dataset.lot ? a.lots.filter(function (l) { return l.id === b.dataset.lot; })[0] : null;
    var team = function () { var sl = lot && U.qs('[data-lsel="' + lot.id + '"]', el); return sl ? sl.value : ''; };
    var go = function (t, amt) { if (!t) { U.toast('Pick the team that bid'); return; } snap(); var r = bid(lot, t, amt); if (r) { a.undo.pop(); U.toast(r); } else { a.sel[lot.id] = t; FX.save(); } paintAll(el, true); };
    if (lot && b.dataset.linc) return go(team(), lot.bid + (+b.dataset.linc));
    if (lot && b.dataset.lbid) { var inp = U.qs('[data-amt="' + lot.id + '"]', el), v = parseFloat(inp && inp.value); if (!(v > 0)) { U.toast('Enter the bid in $M'); return; } return go(team(), v); }
    if (lot && b.dataset.sold) { if (!lot.by) return; snap(); sell(lot); FX.save(); paintAll(el); return; }
    if (b.dataset.nom) { var nt = a.order[a.nom % a.order.length], op = parseFloat((U.qs('#au-open', el) || {}).value) || 1; snap(); var r3 = nominate(nt, E.byId[b.dataset.nom], op); if (r3) { a.undo.pop(); U.toast(r3); } paintAll(el, true); return; }
    if (b.dataset.skipnom !== undefined) { snap(); a.nom = (a.nom + 1) % a.order.length; FX.save(); paintAll(el, true); return; }
    if (b.dataset.addp !== undefined) { addPlayerDialog(el); return; }
    if (b.dataset.bud) { budDialog(b.dataset.bud, el); return; }
  }
  var normS = function (x) { return String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };
  function addPlayerDialog(el) {
    var E = DP.E, a = au(), nt = a.order[a.nom % a.order.length], inPool = {};
    a.pool.forEach(function (id) { inPool[id] = 1; });
    var M = ui.modal('<h2 style="margin-top:0">➕ Someone not in the pool</h2><p class="small muted">Any player no team holds. ' + U.teamBadge(nt, 'sm') + ' ' + esc(U.teamName(nt)) + ' nominates him at the opening bid on the screen.</p><label class="small" for="ap-q">Player name</label><input id="ap-q" type="search" autocomplete="off" style="width:100%;padding:6px 8px"><div id="ap-res" style="margin-top:8px"></div>');
    var q = M.querySelector('#ap-q'), res = M.querySelector('#ap-res');
    q.addEventListener('input', function () {
      var v = normS(q.value.trim()); if (v.length < 3) { res.innerHTML = ''; return; }
      var hits = E.P.filter(function (p) { return !FX.owner(p) && normS(p.n).indexOf(v) >= 0; }).slice(0, 10);
      res.innerHTML = hits.length ? '<ul class="list-plain small">' + hits.map(function (p) { return '<li>' + ui.pos(p) + '<span>' + esc(p.n) + ' <span class="faint">' + esc(p.t || '') + (p.age ? ' · ' + Math.floor(p.age) : '') + (inPool[p.id] ? ' · in the pool' : '') + '</span></span><span class="grow"></span><button class="btn sm primary" type="button" data-apid="' + esc(p.id) + '" aria-label="Nominate ' + esc(p.n) + '">Nominate</button></li>'; }).join('') + '</ul>' : '<p class="small muted">No unowned player by that name.</p>';
    });
    res.addEventListener('click', function (e) {
      var bb = e.target.closest('[data-apid]'); if (!bb) return;
      var p = E.byId[bb.dataset.apid], op = parseFloat((U.qs('#au-open', el) || {}).value) || 1;
      snap(); if (!inPool[p.id]) a.pool.push(p.id);
      var r = nominate(nt, p, op); if (r) { var o = JSON.parse(a.undo.pop()); a.pool = o.pool; U.toast(r); return; }
      ui.closeModal(); paintAll(el);
    });
    setTimeout(function () { q.focus(); }, 60);
  }
  function budDialog(t, el) {
    var a = au();
    var M = ui.modal('<h2 style="margin-top:0">' + U.teamBadge(t, 'sm') + ' ' + esc(U.teamName(t)) + '</h2><p class="small muted">Correct this team\'s starting budget or open roster spots (from its real contract decisions). Max bids follow.</p><div class="fxsets"><div class="fxset"><label for="bd-b">Starting budget ($M)</label><input id="bd-b" type="number" step="0.01" value="' + U.fmt(a.bud[t], 2) + '"></div><div class="fxset"><label for="bd-o">Open roster spots at the start</label><input id="bd-o" type="number" min="0" step="1" value="' + a.open[t] + '"></div></div><div class="controls"><button class="btn primary" type="button" id="bd-save">Save</button></div>');
    M.querySelector('#bd-save').addEventListener('click', function () {
      var bv = parseFloat(M.querySelector('#bd-b').value), ov = parseInt(M.querySelector('#bd-o').value, 10);
      if (!(bv >= 0) || !(ov >= 0)) { U.toast('Enter a budget and a number of spots'); return; }
      snap(); a.bud[t] = Math.round(bv * 100) / 100; a.open[t] = ov; a.log.unshift(U.teamAbbr(t) + ': budget set to ' + U.m(a.bud[t], 2) + ', ' + ov + ' open spots');
      FX.save(); ui.closeModal(); paintAll(el);
    });
  }
  // the room's state in a word, kept current every second (another manager's screen doesn't redraw its controls when
  // the commissioner pauses: it kept saying "● Live", eighth usability test)
  function runWord(a) { return a.run ? '● Live' : a.done ? 'Finished' : FX.shared() && !FX.isCommish() ? '⏸ Paused by the commissioner' : '⏸ Paused'; }
  // a shared league's time to nominate: the commissioner's setting, at least a minute (eleventh usability test: was a
  // fixed 60 s whatever the setting); a slow auction gives hours
  function nomLim() { return Math.max(60, FX.st().set.nomSeconds || 0); }
  function nomLeft() { var a = au(); return a && a.nomAt ? a.nomAt + nomLim() * 1000 - (a.run ? nowMs() : (a.pausedAt || nowMs())) : nomLim() * 1000; }
  function limTxt(sec) { return sec >= 3600 ? (sec / 3600) + ' hour' + (sec === 3600 ? '' : 's') : sec >= 120 ? Math.round(sec / 60) + ' minutes' : sec + ' s'; }
  function clockTxt(ms) { var s = Math.max(0, Math.ceil(ms / 1000)); return s >= 3600 ? Math.floor(s / 3600) + ':' + ('0' + Math.floor(s % 3600 / 60)).slice(-2) + ':' + ('0' + (s % 60)).slice(-2) : (s >= 60 ? Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2) : s + 's'); }
  function paintClocks(el) {
    var a = au(); if (!a) return;
    var now = a.run ? nowMs() : (a.pausedAt || nowMs()), clock = FX.st().set.clock;   // paused: the clocks stand still
    clock = clockS() || 1;
    // a new lot's few extra seconds (so everyone sees it first) show as the full clock, not 1:04 on a 60 s clock (tenth
    // usability test)
    U.qsa('[data-clock]', el).forEach(function (c) { var l = a.lots.filter(function (x) { return x.id === c.dataset.clock; })[0]; if (!l) return; if (l.noclk) { c.textContent = 'open'; return; } var ms = l.ends - now; c.textContent = clockTxt(Math.min(ms, clock * 1000)); c.classList.toggle('low', ms < clock * 300); var ring = c.parentNode.querySelector('.fxring i'); if (ring) ring.style.width = Math.max(0, Math.min(100, ms / (clock * 10))) + '%'; });
    U.qsa('[data-nomclock]', el).forEach(function (c) { var ms = nomLeft(); c.textContent = clockTxt(ms); c.classList.toggle('low', ms < nomLim() * 200); });
    var rb = U.qs('#au-runb', el); if (rb && rb.textContent !== runWord(a)) { rb.textContent = runWord(a); rb.className = 'badge' + (a.run ? ' good' : ' bad'); }
    var st = U.qs('#au-status', el); if (st) { var t = a.order[a.nom % a.order.length]; st.textContent = a.sold.length + ' sold · ' + poolLeft().length + ' left · price level ×' + level().toFixed(2) + (a.run && a.lots.length < nLots() && (a.live || poolLeft().length) ? ' · ' + (!a.live && t === FX.me() ? 'your turn to nominate' : U.teamName(t) + ' to nominate') : ''); }
  }
  function liveAct(l) {
    var E = DP.E, a = au(), sel = (a.sel || {})[l.id] || '', nx = rnd(l.bid + step());
    return '<div class="fxlot-act fxlive"><div class="fxbtns"><label class="sr-only" for="lt-' + esc(l.id) + '">Team bidding</label><select id="lt-' + esc(l.id) + '" data-lsel="' + esc(l.id) + '"><option value="">Team that bid…</option>' + E.teams.map(function (t) { var mb = maxBid(t, l), ok = t === l.by || mb >= nx; return '<option value="' + esc(t) + '"' + (t === sel ? ' selected' : '') + (ok ? '' : ' disabled') + '>' + esc(U.teamAbbr(t)) + ' · max ' + U.m(mb, 1) + (t === l.by ? ' (leads)' : '') + '</option>'; }).join('') + '</select></div>' +
      '<div class="fxbtns"><button class="btn sm" type="button" data-lot="' + esc(l.id) + '" data-linc="0.1" aria-label="Raise the bid on ' + esc(DP.E.byId[l.id].n) + ' by $0.1M">+0.1</button><button class="btn sm" type="button" data-lot="' + esc(l.id) + '" data-linc="0.5" aria-label="Raise the bid on ' + esc(DP.E.byId[l.id].n) + ' by $0.5M">+0.5</button><button class="btn sm" type="button" data-lot="' + esc(l.id) + '" data-linc="1" aria-label="Raise the bid on ' + esc(DP.E.byId[l.id].n) + ' by $1M">+1</button></div>' +
      '<div class="fxbtns"><label class="sr-only" for="amt-' + esc(l.id) + '">Bid amount on ' + esc(DP.E.byId[l.id].n) + ' ($M)</label><input id="amt-' + esc(l.id) + '" data-amt="' + esc(l.id) + '" type="number" min="1" step="0.1" placeholder="' + U.fmt(nx, 1) + '"><button class="btn sm" type="button" data-lot="' + esc(l.id) + '" data-lbid="1" aria-label="Bid the typed amount on ' + esc(DP.E.byId[l.id].n) + '">Bid</button></div>' +
      '<div class="fxbtns"><button class="btn sm primary" type="button" data-lot="' + esc(l.id) + '" data-sold="1"' + (l.by ? '' : ' disabled') + '>🔨 Sold to ' + esc(U.teamAbbr(l.by || '')) + '</button></div></div>';
  }
  var poolN = '';   // what the pool table showed when it was last drawn (this screen only)
  // what this screen last showed: players sold, lots my team led (to tell me when another manager's move outbids me)
  var seenAu = null;
  function markAu() { var a = au(), me = FX.me(); if (!a) return; seenAu = { sold: {}, lead: {} }; a.sold.forEach(function (x) { seenAu.sold[x.id] = 1; }); a.lots.forEach(function (l) { if (me && l.by === me) seenAu.lead[l.id] = 1; }); }
  function paintAll(el, keepPool) {
    // amounts typed in the lots' boxes but not yet bid stay when the room redraws (an AI bid, another manager's move)
    var typed = {}; U.qsa('[data-amt]', el).forEach(function (i) { if (i.value) typed[i.dataset.amt] = i.value; });
    DP.keepFocus(el, function () { paintAll0(el, keepPool); });
    U.qsa('[data-amt]', el).forEach(function (i) { var v = typed[i.dataset.amt]; if (v && i.value !== v && document.activeElement !== i) i.value = v; });
    markAu();
  }
  // why your max isn't leading (tenth usability test: an equal max lost with no word why)
  function maxNote(l) {
    var m = mxGet(FX.me())[l.id] || 0; if (!m || m > l.bid + 1e-9) return '';
    return '<p class="small muted fxmaxnote">' + (Math.abs(m - l.bid) < 1e-9 ? 'Your max (' + U.m(m, 1) + ') equals the lead: a bid equal to a max takes the lead from it, and of two equal maxes the one set first leads. Raise your max to get back in.' : 'Your max (' + U.m(m, 1) + ') has been passed.') + '</p>';
  }
  function paintAll0(el, keepPool) {
    var E = DP.E, a = au(), me = FX.me(), s = FX.st(), nomT = a.order[a.nom % a.order.length];
    if (me && FX.shared() && a.run && !a.live && nomT === me && a.lots.length < s.set.lots && poolLeft().length) tellTurn('nom:' + a.sold.length + ':' + (a.nomAt || 0), '🔨 Your turn to nominate: you have ' + limTxt(nomLim()));
    if (me && !a.live) {
      var led = FX._auLed || {}, now = {}, out = [];
      a.lots.forEach(function (l) { if (l.by === me) now[l.id] = 1; else if (led[l.id]) out.push(l); });
      FX._auLed = now;
      if (out.length) FX.toast('Outbid on ' + out.map(function (l) { return E.byId[l.id].n + ' (' + U.m(l.bid, 1) + ', ' + U.teamAbbr(l.by) + (l.noclk ? '' : ', ' + clockTxt(Math.min(l.ends - nowMs(), (clockS() || 1) * 1000)) + ' left') + ')'; }).join(', '), 'Show', function () { var c = U.qs('[data-lot="' + out[0].id + '"]'); if (c) c.closest('.fxlot').scrollIntoView({ block: 'center' }); });
    }
    // lots
    var lots = a.lots.map(function (l) {
      var p = E.byId[l.id], term = E.bandTerm(l.bid, 1), htdT = htdOf(p), mine = l.by === me, pr = price(p) * level();
      return '<div class="fxlot' + (mine ? ' lead' : '') + '" style="--tc:' + (l.by ? U.teamColor(l.by) : 'var(--line)') + '"><div class="fxlot-h">' + ui.pcell(p, { pos: true }) + '<span class="grow"></span><span class="fxclock"><span data-clock="' + esc(l.id) + '">' + (l.noclk ? 'open' : clockTxt(Math.min(l.ends - nowMs(), (clockS() || 1) * 1000))) + '</span><span class="fxring"><i></i></span></span></div>' +
        '<div class="fxlot-b"><div><div class="fxbid">' + U.m(l.bid, 1) + '</div><div class="small">' + (l.by ? U.teamBadge(l.by, 'sm') + ' ' + esc(U.teamName(l.by)) : '') + ' · ' + term + ' yr' + (term > 1 ? 's' : '') + (htdT ? ' · <span title="Hometown discount: the team that held him from the trade deadline to season\'s end pays ' + Math.round((E.RULES.htdPct || 0) * 100) + '% less if it wins him (the bid still sets the term)">🏠 if ' + esc(U.teamAbbr(htdT)) + ' wins, it pays ' + U.m(FX.htdPay(l.bid), 2) + '</span>' : '') + '</div><div class="small faint">model ~' + U.m(pr, 1) + ' · ' + U.fmt(p.yWar ? p.yWar[1] : 0, 1) + ' WAR next season · nominated by ' + esc(U.teamAbbr(l.nomBy || '')) + '</div></div>' +
        (a.live ? liveAct(l) : me ? '<div class="fxlot-act">' + (mine ? '<span class="badge good">You lead</span>' : maxNote(l)) + '<div class="fxbtns"><button class="btn sm" type="button" data-lot="' + esc(l.id) + '" data-inc="0.1" aria-label="Bid $0.1M more on ' + esc(DP.E.byId[l.id].n) + '">+0.1</button><button class="btn sm" type="button" data-lot="' + esc(l.id) + '" data-inc="0.5" aria-label="Bid $0.5M more on ' + esc(DP.E.byId[l.id].n) + '">+0.5</button><button class="btn sm" type="button" data-lot="' + esc(l.id) + '" data-inc="1" aria-label="Bid $1M more on ' + esc(DP.E.byId[l.id].n) + '">+1</button></div><div class="fxbtns"><label class="sr-only" for="amt-' + esc(l.id) + '">Amount</label><input id="amt-' + esc(l.id) + '" data-amt="' + esc(l.id) + '" type="number" min="1" step="0.1" placeholder="$M" value="' + (mxGet(me)[l.id] || '') + '"><button class="btn sm" type="button" data-lot="' + esc(l.id) + '" data-custom="1" aria-label="Bid the typed amount on ' + esc(DP.E.byId[l.id].n) + '">Bid</button><button class="btn sm ghost" type="button" data-lot="' + esc(l.id) + '" data-max="1" aria-label="Set the typed amount as your auto-bid max on ' + esc(DP.E.byId[l.id].n) + '" title="Type an amount first: the room bids for you, one step at a time, up to it">Set auto-bid max</button></div>' + (a.mx[l.id] ? '<div class="small faint">your max ' + U.m(a.mx[l.id], 1) + '</div>' : '') + '</div>' : '') + '</div>' +
        '<div class="fxlot-h2 small faint">' + l.hist.slice(0, 5).map(function (x) { return esc(U.teamAbbr(x[0])) + ' ' + U.m(x[1], 1); }).join(' ← ') + '</div></div>';
    }).join('');
    var nomBox = '';
    if (a.live) { if (a.run && a.lots.length < nLots()) nomBox = '<div class="callout good"><b>' + U.teamBadge(nomT, 'sm') + ' ' + esc(U.teamName(nomT)) + ' to nominate.</b> Pick their player in the pool below (opening bid <label class="sr-only" for="au-open">Opening bid</label><input id="au-open" type="number" min="1" step="0.1" value="1" style="width:70px"> $M). <button class="btn sm" type="button" data-addp>➕ Someone not in the pool</button> <button class="btn sm ghost" type="button" data-skipnom>Skip their turn</button></div>'; }
    else if (a.run && a.lots.length < s.set.lots && poolLeft().length) nomBox = nomT === me ? '<div class="callout good"><b>Your turn to nominate.</b> Pick a player in the pool below (opening bid <label class="sr-only" for="au-open">Opening bid</label><input id="au-open" type="number" min="1" step="0.1" value="1" style="width:70px"> $M). ' + (FX.shared() ? '<b data-nomclock>' + clockTxt(nomLeft()) + '</b> left (of ' + limTxt(nomLim()) + '); then your turn passes to the next team.' : 'If you wait ' + s.set.nomSeconds + ' s the room nominates for you.') + '</div>' : '<div class="callout small">' + U.teamBadge(nomT, 'sm') + ' ' + esc(U.teamName(nomT)) + ' is nominating…' + (FX.shared() ? ' <span class="faint">(<span data-nomclock>' + clockTxt(nomLeft()) + '</span> left)</span>' : '') +
      // the commissioner can pass a turn on, or nominate for a team that's away (eleventh usability test)
      (FX.shared() && FX.isCommish() ? (FX._cmNom === nomT ? ' <b>Pick their player in the pool below</b> (opening bid <label class="sr-only" for="au-open">Opening bid</label><input id="au-open" type="number" min="1" step="0.1" value="1" style="width:70px"> $M). <button class="btn sm ghost" type="button" data-cmnom="">Cancel</button>' : ' <button class="btn sm" type="button" data-cmnom="' + esc(nomT) + '">Nominate for them</button> <button class="btn sm ghost" type="button" data-skipnom>Skip their turn</button>') : '') + '</div>';
    U.qs('#au-lots', el).innerHTML = nomBox + (lots ? '<div class="fxlots">' + lots + '</div>' : a.done ? '<div class="card"><h2>Auction finished</h2><p>' + a.sold.length + ' players signed for ' + U.m(a.sold.reduce(function (x, y) { return x + payOf(y); }, 0), 1) + '.</p></div>' + reportHtml() : '<p class="muted">Waiting for a nomination…</p>');
    // my panel (league night: how the screen works, and the log)
    if (a.live) {
      U.qs('#au-me', el).innerHTML = '<h2>🎙️ League night</h2><p class="small">Each player up: pick the team that bid, then +0.1 / +0.5 / +1 or type the amount and Bid. Every bid is checked against that team\'s budget and max bid. ' + (a.clock ? 'The clock closes a player ' + a.clock + ' s after the last bid; 🔨 Sold closes him now.' : '🔨 Sold closes a player to the high bid.') + ' ↩ Undo takes back the last bid, sale, nomination or budget fix. Click ✎ by a team to correct its budget.</p>' +
        (a.log.length ? '<h3 class="small">Latest</h3><ul class="list-plain small">' + a.log.slice(0, 6).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '');
    } else if (me) {
      var mb = maxBid(me), mine = a.sold.filter(function (x) { return x.t === me; });
      U.qs('#au-me', el).innerHTML = '<h2>' + U.teamBadge(me, 'sm') + ' Your room</h2><div class="stats fxau-st">' + DP.statTile('Budget left', U.m(a.bud[me] - spent(me), 1), 'of ' + U.m(a.bud[me], 1)) + (a.done ? DP.statTile('Open spots', room(me), room(me) ? 'fill them with free agents in-season' : 'roster full') : DP.statTile('Max bid', U.m(mb, 1), room(me) + ' open spot' + (room(me) === 1 ? '' : 's'))) + '</div>' +
        (mine.length ? '<ul class="list-plain small">' + mine.map(function (x) { var p = E.byId[x.id]; return '<li>' + ui.pos(p) + '<span>' + esc(p.n) + '</span><span class="grow"></span><span class="num"' + (x.htd ? ' title="Hometown discount: the bid (' + U.m(x.price, 2) + ') set the term; you pay 10% less"' : '') + '>' + (x.htd ? '🏠 pays ' + U.m(payOf(x), 2) : U.m(x.price, 1)) + ' · ' + x.term + 'y' + '</span></li>'; }).join('') + '</ul>' : '<p class="small muted">No players yet.</p>') + (a.done ? '' : targetsHtml(me));
    } else U.qs('#au-me', el).innerHTML = '<h2>Your room</h2><p class="small muted">Pick your team to bid.</p><button class="btn sm primary" type="button" data-fx="pick">Pick your team</button>';
    // teams
    U.qs('#au-teams', el).innerHTML = '<div class="tbl-wrap" tabindex="0" role="region" aria-label="Teams in the auction"><table class="t"><thead><tr><th>Team</th><th class="num">Left</th><th class="num">Max</th><th class="num">Spots</th><th class="num">Won</th></tr></thead><tbody>' + DP.E.teams.slice().sort(function (x, y) { return maxBid(y) - maxBid(x); }).map(function (t) { return '<tr class="' + (t === me ? 'mine' : '') + '"><td class="nowrap">' + U.teamBadge(t, 'sm') + ' ' + esc(U.teamAbbr(t)) + '</td><td class="num nowrap">' + U.m(a.bud[t] - spent(t), 1) + (a.live ? ' <button class="btn sm ghost" type="button" data-bud="' + esc(t) + '" aria-label="Correct ' + esc(U.poss(U.teamName(t))) + ' budget" title="Correct the budget or open spots">✎</button>' : '') + '</td><td class="num">' + U.m(maxBid(t), 1) + '</td><td class="num">' + room(t) + '</td><td class="num">' + won(t) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    // sold
    U.qs('#au-sold', el).innerHTML = a.sold.length ? '<ul class="list-plain small fxsold">' + a.sold.slice(0, 40).map(function (x) { var p = E.byId[x.id]; return '<li>' + U.teamBadge(x.t, 'sm') + '<span>' + esc(p.n) + '<br><span class="faint">' + esc(U.teamAbbr(x.t)) + ' · ' + x.term + 'y' + (x.htd ? ' · pays ' + U.m(x.pay, 2) : '') + '</span></span><span class="grow"></span><b class="num">' + U.m(x.price, 1) + '</b></li>'; }).join('') + '</ul>' + (a.sold.length > 40 ? '<p class="small faint">Latest 40 of ' + a.sold.length + '.</p>' : '') + '<p class="small"><button class="btn sm" type="button" data-export="au" title="Every sale: player, team, bid, hometown discount, years. For the contract sheet.">⬇ Results (CSV)</button></p>' : '<p class="small muted">Nothing sold yet.</p>';
    var ub = U.qs('#au-undo', el); if (ub) ub.disabled = !(a.undo && a.undo.length);
    // the pool table only redraws when what it shows changes: sales, players up, whose turn it is, paused or not
    var pk = a.sold.length + '|' + a.lots.length + '|' + nomT + '|' + a.run + '|' + me;
    if (!keepPool || !U.qs('#au-pool table', el) || poolN !== pk) { poolN = pk; paintPool(el); }
    paintClocks(el);
    FX.wire(U.qs('#au-me', el));
  }
  function targetsHtml(me) {
    var E = DP.E, a = au(), tg = tgGet(me), ids = Object.keys(tg).filter(function (id) { return tg[id] > 0; });
    if (!ids.length) return '<p class="small faint">🎯 Set a max on any player in the pool (“My max”) and the room bids for you when he comes up.</p>';
    return '<h3 class="small">🎯 My targets</h3><ul class="list-plain small fxtgs">' + ids.map(function (id) {
      var p = E.byId[id], sold = a.sold.filter(function (x) { return x.id === id; })[0], lot = a.lots.filter(function (l) { return l.id === id; })[0];
      var st = sold ? (sold.t === me ? '<span class="badge good">won ' + U.m(sold.price, 1) + '</span>' : '<span class="badge">' + esc(U.teamAbbr(sold.t)) + ' ' + U.m(sold.price, 1) + '</span>') : lot ? '<span class="badge ' + (lot.by === me ? 'good' : 'warn') + '">up · ' + U.m(lot.bid, 1) + '</span>' : '<span class="faint">waiting</span>';
      return '<li>' + ui.pos(p) + '<span>' + esc(p.n) + ' <span class="faint">max ' + U.m(tg[id], 1) + '</span></span><span class="grow"></span>' + st + '</li>';
    }).join('') + '</ul>';
  }
  // after the room closes: each team's haul against the model's prices (an estimate, labeled as one)
  function reportHtml() {
    var E = DP.E, a = au(), me = FX.me(), mp = function (id) { var ap = E.auctionPrice(E.byId[id], 1); return ap ? ap.mid : 1; };
    var rows = E.teams.map(function (t) {
      var won = a.sold.filter(function (x) { return x.t === t; }), paid = E.sum(won.map(payOf)), model = E.sum(won.map(function (x) { return mp(x.id); }));
      var war = E.sum(won.map(function (x) { var p = E.byId[x.id]; return p.yWar ? p.yWar[1] || 0 : 0; }));
      var big = won.slice().sort(function (x, y) { return y.price - x.price; })[0];
      return { t: t, n: won.length, paid: paid, model: model, gain: model - paid, war: war, left: a.bud[t] - paid, open: a.open[t] - won.length, big: big };
    }).sort(function (x, y) { return y.gain - x.gain; });
    var deals = a.sold.filter(function (x) { return mp(x.id) >= 2; }).map(function (x) { return { x: x, r: x.price / mp(x.id) }; });
    var steals = deals.slice().sort(function (p, q) { return p.r - q.r; }).slice(0, 5), over = deals.slice().sort(function (p, q) { return q.r - p.r; }).slice(0, 5);
    var li = function (d) { var p = E.byId[d.x.id]; return '<li>' + U.teamBadge(d.x.t, 'sm') + '<span>' + esc(p.n) + ' <span class="faint">' + esc(U.teamAbbr(d.x.t)) + '</span></span><span class="grow"></span><span class="num">' + U.m(d.x.price, 1) + ' <span class="faint">vs ' + U.m(mp(d.x.id), 1) + '</span></span></li>'; };
    return '<div class="card" style="margin-top:12px"><h2>📋 Auction report card</h2><div class="hint">Each team\'s haul next to the HQ auction model\'s prices (calibrated on the ' + (E.auction.y || E.Y0) + ' auction). “Under model” = the model\'s price for what it won minus what it paid: an estimate, not a grade from the league.</div><div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th class="num">Won</th><th class="num" title="What it pays: winning bids less the hometown discount">Paid</th><th class="num" title="HQ auction model price of the same players">Model</th><th class="num">Under model</th><th class="num" title="Projected WAR in ' + esc(E.YEARS[1]) + ' (HQ model)">WAR ' + esc(E.YEARS[1].slice(2)) + '</th><th class="num">Left</th><th>Biggest buy</th></tr></thead><tbody>' +
      rows.map(function (r) { return '<tr class="' + (r.t === me ? 'mine' : '') + '"><td class="nowrap">' + U.teamBadge(r.t, 'sm') + ' ' + esc(U.teamAbbr(r.t)) + '</td><td class="num">' + r.n + '</td><td class="num">' + U.m(r.paid, 1) + '</td><td class="num">' + U.m(r.model, 1) + '</td><td class="num ' + (r.gain > 0.05 ? 'good' : r.gain < -0.05 ? 'bad' : '') + '">' + (r.gain >= 0 ? '+' : '') + U.fmt(r.gain, 1) + '</td><td class="num">' + U.fmt(r.war, 1) + '</td><td class="num">' + U.m(r.left, 1) + (r.open > 0 ? ' <span class="faint small">' + r.open + ' spot' + (r.open > 1 ? 's' : '') + '</span>' : '') + '</td><td class="small">' + (r.big ? esc(E.byId[r.big.id].n) + ' ' + U.m(r.big.price, 1) : '–') + '</td></tr>'; }).join('') +
      '</tbody></table></div><div class="grid g2" style="margin-top:10px"><div><h3 class="small">Best prices vs the model</h3><ul class="list-plain small">' + steals.map(li).join('') + '</ul></div><div><h3 class="small">Paid the most over the model</h3><ul class="list-plain small">' + over.map(li).join('') + '</ul></div></div><p class="small faint">Players the model prices at $2M or more.</p></div>';
  }
  function paintPool(el) {
    var E = DP.E, a = au(), me = FX.me(), nomT = a.order[a.nom % a.order.length];
    var busy = {}; a.lots.forEach(function (l) { busy[l.id] = 'up'; }); a.sold.forEach(function (x) { busy[x.id] = 'sold'; });
    var rows = a.pool.map(function (id) { return E.byId[id]; });
    ui.table(U.qs('#au-pool', el), {
      rows: rows, sort: 'pr', page: 40, search: function (p) { return p.n + ' ' + (p.t || ''); }, maxH: 620,
      rowCls: function (p) { return busy[p.id] === 'sold' ? 'faint' : busy[p.id] ? 'mine' : ''; },
      filters: [{ l: 'Show', def: 'open', opts: [['open', 'Still available'], ['', 'Everyone']], fn: function (p, v) { return !busy[p.id]; } }, { l: 'Pos', opts: [['', 'All'], ['F', 'F'], ['D', 'D'], ['G', 'G']], fn: function (p, v) { return p.slot === v; } }],
      cols: [{ k: 'n', l: 'Player', v: function (p) { return p.n; }, f: function (p) { var nb = !busy[p.id] && (a.live ? a.run && a.lots.length < nLots() : a.run && (me && nomT === me || FX.isCommish() && FX._cmNom === nomT)); return '<div class="fxpn">' + (nb ? '<button class="btn sm primary" type="button" data-nom="' + esc(p.id) + '" aria-label="Nominate ' + esc(p.n) + '"' + (a.live ? ' title="' + esc(U.teamName(nomT)) + ' nominates him"' : '') + '>Nominate</button>' : '') + ui.pcell(p, { pos: true }) + (htdOf(p) ? '<span class="fx-narrow" title="Hometown discount: ' + esc(U.teamName(htdOf(p))) + '"> 🏠</span>' : '') + '</div>'; } },
        { k: 'from', l: 'Last team', cls: 'fxc-ph', v: function (p) { return FX.owner(p) || p.gm || ''; }, f: function (p) { var h = htdOf(p), lt = FX.owner(p) || p.gm; return lt ? U.teamBadge(lt, 'sm') + ' ' + esc(U.teamAbbr(lt)) + (h ? ' <span title="Hometown discount: ' + esc(U.teamName(h)) + '">🏠</span>' : '') : '<span class="faint">FA</span>'; } },
        { k: 'age', l: 'Age', cls: 'num fxc-ph', v: function (p) { return p.age || 0; }, f: function (p) { return p.age ? Math.floor(p.age) : ''; } },
        { k: 'war', l: 'WAR ' + E.YEARS[1].slice(2), cls: 'num fxc-ph', title: 'Projected wins above replacement next season (HQ model)', v: function (p) { return p.yWar ? p.yWar[1] : 0; }, f: function (p) { return U.fmt(p.yWar ? p.yWar[1] : 0, 1); } },
        { k: 'pr', l: 'Model price', cls: 'num', title: 'HQ auction model x the live price level', v: function (p) { return price(p); }, f: function (p) { var v = price(p) * level(); return U.m(v, 1) + ' <span class="faint small fxpr-y">' + E.bandTerm(v, 1) + 'y</span>'; } },
        a.live ? null : { k: 'tg', l: 'My max', cls: 'num', title: 'Set a max bid before he is nominated: the room bids for you up to it, even when you are away', v: function (p) { return tgGet(me)[p.id] || 0; }, f: function (p) { if (busy[p.id] === 'sold' || !me || a.live) return ''; var v = tgGet(me)[p.id]; return '<label class="sr-only" for="tg-' + esc(p.id) + '">My max for ' + esc(p.n) + ' ($M)</label><input class="fxtg" id="tg-' + esc(p.id) + '" data-tg="' + esc(p.id) + '" type="number" min="0" step="0.1" placeholder="–" value="' + (v ? v : '') + '">'; } },
        { k: 'st', l: '', v: null, f: function (p) { var b = busy[p.id]; if (b === 'sold') { var x = a.sold.filter(function (y) { return y.id === p.id; })[0]; return '<span class="small">' + esc(U.teamAbbr(x.t)) + ' ' + U.m(x.price, 1) + '</span>'; } if (b) return '<span class="badge info">on the block</span>'; return ''; } }].filter(Boolean)
    });
  }

  // ------------------------------------------------------------------ the prospect draft room
  var dtimer = null;
  function dr() { return FX.st().dr; }
  function drOrder() {
    var M = DP._mock, ord = M.order(), S = FX.st().season;
    // after "Play out the season": that playout's order (non-playoff teams worst first, then by playoff exit), else the
    // HQ season sim's expected slots
    if (S && S.draft && S.draft.length) { var at = {}; S.draft.forEach(function (t, i) { at[t] = i; }); ord = ord.slice().sort(function (x, y) { return x.r - y.r || (at[x.orig] === undefined ? 99 : at[x.orig]) - (at[y.orig] === undefined ? 99 : at[y.orig]); }); }
    return ord.map(function (o, i) { var pk = (DP.league.picks || []).filter(function (x) { return x.year === 2027 && x.round === o.r && x.orig === o.orig; })[0]; return { i: i, r: o.r, orig: o.orig, owner: pk ? FX.pickOwner(pk) : o.owner }; });
  }
  // league night: the pick clock (0 = none) is the room's own; no AI picks, no calls from AI teams
  // how much of a team's queue is still there (players drafted by others stayed in it, unmarked: eighth usability test)
  function qLeftNote(q) {
    var d = dr(), pk = d ? d.picks : [], left = q.filter(function (k) { return !pk.some(function (y) { return y.key === k; }); }).length;
    return left === q.length ? '' : '<p class="small ' + (left ? 'muted' : 'bad') + '">' + (left ? left + ' of ' + q.length + ' in your queue still there' : 'Everyone in your queue has been taken: when your clock runs out the room takes the best available. Star more players in the pool.') + '</p>';
  }
  // your queue, in order, with players taken since struck through
  function qListHtml(myQ) {
    var d = dr(), picks = d ? d.picks : [];
    return myQ.length ? qLeftNote(myQ) + '<ol class="small fxq">' + myQ.map(function (k, i) { var x = dpool().filter(function (y) { return y.key === k; })[0]; if (!x) return ''; var gone = picks.filter(function (y) { return y.key === k; })[0]; return '<li class="' + (gone ? 'faint' : '') + '"><span>' + (gone ? '<s>' + esc(x.name) + '</s> <span class="badge">taken ' + DP.pickLabel(gone.i + 1) + ' by ' + esc(U.teamAbbr(gone.owner)) + '</span>' : esc(x.name) + ' <span class="faint">' + esc(x.pos) + '</span>') + '</span><span class="grow"></span><button class="btn sm ghost" type="button" data-up="' + esc(k) + '" aria-label="Move ' + esc(x.name) + ' up"' + (i ? '' : ' disabled') + '>↑</button><button class="btn sm ghost" type="button" data-down="' + esc(k) + '" aria-label="Move ' + esc(x.name) + ' down"' + (i < myQ.length - 1 ? '' : ' disabled') + '>↓</button><button class="btn sm ghost" type="button" data-dq="' + esc(k) + '" aria-label="Take ' + esc(x.name) + ' out of your queue">✕</button></li>'; }).join('') + '</ol>' : '<p class="small muted">Star players in the pool to line them up. When your clock runs out (or auto-draft is on) the room takes the first one still there.</p>';
  }
  // the room is closed: line up your queue for when it opens (the pool and your queue, no Draft buttons)
  function preCard() {
    if (!FX.me()) return '';
    return '<div class="card" style="margin-top:12px" id="dr-pre"><h2>⭐ Line up your queue</h2><p class="small muted">Star prospects now, before the room opens. Once it does, when your clock runs out (or auto-draft is on) the room takes the first one still there' + (FX.shared() ? (FX.clockHere() ? '' : '. 🔒 Only your team sees your queue') : '. Practice against AI managers starts with it; on league night the room doesn\'t use queues') + '.</p><div class="fxau"><div class="fxau-main"><div id="dr-pool"></div></div><div class="fxau-side"><h3 style="margin:0 0 6px">Your queue</h3><div id="dr-q"></div></div></div></div>';
  }
  function paintPre(el) {
    var pe = U.qs('#dr-pool', el); if (!pe) return;
    var myQ = qOf(FX.me()), qs = {}; myQ.forEach(function (k) { qs[k] = 1; });
    ui.table(pe, {
      rows: avail(), sort: 'v', page: 30, maxH: 480, search: function (x) { return x.name + ' ' + x.team; },
      filters: [{ l: 'Pos', opts: [['', 'All'], ['F', 'F'], ['D', 'D'], ['G', 'G']], fn: function (x, v) { return x.pos === v; } }],
      cols: [{ k: 'q', l: '', v: null, f: function (x) { return '<button class="btn sm ghost" type="button" data-dq="' + esc(x.key) + '" aria-pressed="' + !!qs[x.key] + '" aria-label="Queue ' + esc(x.name) + '" title="Your queue (in it when filled)">' + (qs[x.key] ? '★' : '☆') + '</button>'; } },
        { k: 'name', l: 'Prospect', v: function (x) { return x.name; }, f: function (x) { return '<a href="' + x.href + '">' + esc(x.name) + '</a> <span class="faint small">' + esc(x.pos) + ' · ' + esc(x.team || '') + '</span>'; } },
        { k: 'src', l: 'Ranking', v: function (x) { return x.rank || 999; }, f: function (x) { return '<span class="small">' + esc(x.src) + '</span>'; } },
        { k: 'v', l: 'Value', cls: 'num', title: 'Value on the league\'s draft curve (HQ model)', v: function (x) { return x.v; }, f: function (x) { return U.fmt(x.v, 2); } }]
    });
    U.qs('#dr-q', el).innerHTML = qListHtml(myQ);
  }
  function wirePre(el) {
    if (!U.qs('#dr-pre', el)) return;
    paintPre(el);
    U.qs('#dr-pre', el).addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || dr()) return;
      var k = b.dataset.dq || b.dataset.up || b.dataset.down; if (!k) return;
      var mq = qMine(), j = mq.indexOf(k), box = b.closest('#dr-q') ? '#dr-q' : '#dr-pool', att = b.dataset.dq ? 'dq' : b.dataset.up ? 'up' : 'down';
      if (b.dataset.dq) { if (j >= 0) mq.splice(j, 1); else mq.push(k); }
      else { var to = j + (b.dataset.up ? -1 : 1); if (j < 0 || to < 0 || to >= mq.length) return; mq.splice(j, 1); mq.splice(to, 0, k); }
      FX.save(); paintPre(el);
      // focus back on the same button (the list was drawn again), or the next one along when it went away
      var f = U.qs('[data-' + att + '="' + (window.CSS && CSS.escape ? CSS.escape(k) : k) + '"]', U.qs(box, el));
      if (!f || f.disabled) f = U.qs(box === '#dr-q' ? '#dr-q button:not([disabled])' : '#dr-pool [data-dq]', el);
      if (f) f.focus();
    });
  }
  function pclock() { var d = dr(); return d && d.live ? d.clock || 0 : d && d.pc ? d.pc : FX.st().set.pickClock; }
  // a team's queue: in the sandbox only yours (d.q); in a shared league every team's own (d.qT[team]), and auto-draft
  // is each team's choice too (d.autoT[team])
  // A queue can be lined up before the room opens (s.dq.qT[team], private to the team on the league server like the
  // room's own): the room goes by it until the team changes its queue there (tenth usability test)
  function preQ(t) { return ((FX.st().dq || {}).qT || {})[t] || []; }
  function preMine() { var s = FX.st(), me = FX.me(); s.dq = s.dq || {}; s.dq.qT = s.dq.qT || {}; s.dq.qT[me] = s.dq.qT[me] || []; return s.dq.qT[me]; }
  function qOf(t) { var d = dr(); if (!t) return []; if (!d) return preQ(t); return FX.shared() ? ((d.qT || {})[t] || preQ(t)) : (t === FX.me() ? d.q : []); }
  function qMine() { var d = dr(), me = FX.me(); if (!d) return preMine(); if (!FX.shared()) return d.q; d.qT = d.qT || {}; d.qT[me] = d.qT[me] || preQ(me).slice(); return d.qT[me]; }
  function autoOf(t) { var d = dr(); return FX.shared() ? !!(d.autoT || {})[t] : t === FX.me() && !!d.auto; }
  function bigD(d) { return FX.shared() ? !!U.store.get('fxbigd', 0) : !!d.big; }
  function startDraft(live) {
    var s = FX.st(), M = DP._mock;
    s.dr = { at: nowMs(), order: drOrder(), src: s.season && s.season.draft ? 'season' : '', i: 0, picks: [], run: 1, ends: nowMs() + (live ? live.clock || 0 : s.set.pickClock) * 1000, q: (s.dr && s.dr.q) || (FX.shared() ? [] : preQ(FX.me()).slice()), auto: 0, last: nowMs(), seed: Math.floor(Math.random() * 1e6) };
    if (live) { s.dr.live = 1; s.dr.clock = live.clock || 0; }
    FX.post('', '🎯 The ' + 2027 + ' prospect draft is open: ' + s.dr.order.length + ' picks. ' + U.teamName(s.dr.order[0].owner) + ' is on the clock.', 1);
    FX.save();
  }
  var poolCache = null;
  function dpool() { if (!poolCache || poolCache.v !== DP.E.version) poolCache = { v: DP.E.version, list: DP._mock.pool() }; return poolCache.list; }
  // on the clock: your top choice (first in your queue still there, else the best available by value) with its own
  // Draft button in the clock card, so it is on screen without scrolling to the list (on a phone the list starts below
  // the fold)
  function quickPick(o) {
    var d = dr(), me = FX.me();
    if (!me || !o || o.owner !== me || d.live || d.over) return '';
    var av = avail(), byKey = {}; av.forEach(function (x) { byKey[x.key] = x; });
    var q = qMine().filter(function (k) { return byKey[k]; })[0], x = q ? byKey[q] : av.slice().sort(function (a, b) { return (b.v || 0) - (a.v || 0); })[0];
    if (!x) return '';
    return '<div class="fxqpick small">' + (q ? 'Top of your queue' : 'Best available (value)') + ': <b>' + esc(x.name) + '</b> <span class="faint">' + esc(x.pos || '') + (x.team ? ' · ' + esc(x.team) : '') + '</span> <button class="btn sm primary" type="button" data-dpick="' + esc(x.key) + '" aria-label="Draft ' + esc(x.name) + ' now">Draft him</button></div>';
  }
  // the board's cells are narrow: the last name (a whole word), the full name in the tooltip and for screen readers
  function lastName(n) { var w = String(n || '').trim().split(/\s+/); return w.length > 1 ? w.slice(1).join(' ') : w[0] || ''; }
  function avail() { var d = dr(), t = {}; (d ? d.picks : []).forEach(function (x) { t[x.key] = 1; }); return dpool().filter(function (x) { return !t[x.key] && !(x.p && FX.overLine(x.p)); }); }
  function makePick(x, by, fq) {   // by: 'auto' / 'time' when the room picks for a team; fq: from its queue
    var d = dr(), o = d.order[d.i], s = FX.st();
    // the draft hands out MNR contracts: a player already past the MNR games line can't be drafted
    if (x.p && FX.overLine(x.p)) return x.p.n + ' has ' + (x.p.cgp || 0) + ' career NHL games, past the MNR line: he can\'t be drafted onto an MNR contract';
    var pk = { i: d.i, owner: o.owner, key: x.key, name: x.name, pos: x.pos, team: x.team, v: x.v, src: x.src, pid: x.p ? x.p.id : null, at: nowMs() };
    if (by) { pk.by = by; if (by !== 'cm') pk.fq = fq ? 1 : 0; }
    d.picks.push(pk);
    if (x.p && !FX.owner(x.p)) { s.own[x.p.id] = o.owner; s.slot[x.p.id] = 'MIN'; s.k[x.p.id] = { ct: 'MNR', cy: [0] }; }
    if (FX.shared()) { var oq = (d.qT || {})[o.owner]; if (oq && oq.indexOf(x.key) >= 0) d.qT[o.owner] = oq.filter(function (k) { return k !== x.key; }); }
    else d.q = d.q.filter(function (k) { return k !== x.key; });
    d.i++; d.ends = nowMs() + pclock() * 1000; d.over = 0; if (FX.shared()) d.otcAt = nowMs();
    // the room's own picks (auto-draft, time ran out) aren't posted one by one (they flooded the board in a slow draft with
    // teams away: eleventh usability test); the draft board marks them, the team's bell says so, and the summary counts them
    if (d.i >= d.order.length) { var nBy = d.picks.filter(function (y) { return y.by && y.by !== 'cm'; }).length; d.run = 0; d.done = nowMs(); FX.post('', '🎯 The prospect draft is complete' + (nBy ? ' (' + nBy + ' of the ' + d.picks.length + ' picks made by the room: auto-draft or time ran out)' : '') + '.', 1); }
    FX.save();
  }
  function aiPickNow(by) {
    var d = dr(), o = d.order[d.i], M = DP._mock, need = M.needs(), me = FX.me(), av = avail();
    if (!av.length) { d.run = 0; d.done = nowMs(); FX.save(); return; }
    var x = null;
    var q = qOf(o.owner); for (var i = 0; i < q.length && !x; i++) x = av.filter(function (y) { return y.key === q[i]; })[0] || null;
    var fq = !!x;
    if (!x) x = M.aiPick(av, need[o.owner] || {}, Math.random);
    makePick(x, by, fq);
  }
  function dtick() {
    var d = dr(); if (!d || !d.run || !FX.clockHere()) return false;
    var o = d.order[d.i], me = FX.me(), now = nowMs();
    if (!o) return false;
    if (d.live) { if (d.clock && now >= d.ends && !d.over) { d.over = 1; return true; } return false; }
    if (FX.shared()) {   // people pick; any open app makes the pick for a team on auto-draft or whose clock ran out
      var auto = autoOf(o.owner);
      if ((auto && now - (d.otcAt || 0) > 2000) || now >= d.ends) {
        var who = o.owner, n0 = d.picks.length; FX._quiet = true;
        try { aiPickNow(auto ? 'auto' : 'time'); } finally { FX._quiet = false; }
        if (d.picks.length > n0) { var x = d.picks[d.picks.length - 1]; d.otcAt = now; FX.saveQuiet(); if (who === me) U.toast((auto ? 'Auto-draft' : 'Your clock ran out') + ': you took ' + x.name + (x.fq ? ' (from your queue)' : ' (best available)')); }
        return true;
      }
      return false;
    }
    if (o.owner !== me || d.auto) { if (now - (d.lastAi || 0) > (o.owner === me ? 600 : 1100)) { d.lastAi = now; aiPickNow(); return true; } return false; }
    if (now >= d.ends) { aiPickNow(); U.toast('Your clock ran out: the room picked from your queue'); return true; }
    return false;
  }
  // max bids on the league server (tools/app-server/clock.js), which knows every team's max bids and targets (in a
  // server-run league an app sees only its own): a target on a player who came up becomes that team's max bid, and the
  // best standing max on each lot answers the leading bid at once (bid() lets the leader's own max answer in turn)
  FX.auProxy = function () {
    var a = au(); if (!a || !a.run || a.live) return false;
    var was = JSON.stringify([a.lots, a.mxT || {}, a.mxAtT || {}]);
    a.lots.slice().forEach(function (l) {
      DP.E.teams.forEach(function (u) { var tg = tgGet(u)[l.id]; if (tg && tg > (mxGet(u)[l.id] || 0)) mxSet(u, l.id, tg); });
      answer(l);
    });
    var changed = JSON.stringify([a.lots, a.mxT || {}, a.mxAtT || {}]) !== was;
    if (changed) quiet();
    return changed;
  };
  // the rooms' clocks for the league server (tools/app-server/clock.js), which runs them when nobody has a room open
  FX.auTick = tick; FX.drTick = dtick;
  // the rooms' parts for the league server's rule checks (tools/app-server/guard.js) and tools/test/check_server.js
  FX._room = { startAuction: startAuction, startDraft: startDraft, bid: bid, nominate: nominate, makePick: makePick, maxBid: function (t, lot) { return maxBid(t, lot); }, avail: function () { return avail(); } };
  DP.pages['app-draft'] = {
    title: 'Draft room · app prototype',
    render: function (el) {
      var E = DP.E, s = FX.st(), me = FX.me(), d = dr();
      FX.repaint = null;
      var h = d && d.live ? FX.head('🎯 Prospect draft room · league night', 'The real draft, run from this screen: ' + DP.league.rounds + ' rounds in the 2027 order (reverse of the standings; traded picks with their owners). The team on the clock names its pick: from the pool (the 2027 NHL draft class on Tankathon\'s board plus unowned prospects, valued on the league\'s own draft curve) or written in. ' + (d.clock ? 'Each pick has ' + Math.round(d.clock / 60 * 10) / 10 + ' min; the screen waits when it runs out.' : 'No pick clock.')) : FX.head('🎯 Prospect draft room', DP.league.rounds + ' rounds in ' + ((d ? d.src : s.season && s.season.draft) ? 'the 2027 order from your season playout (non-playoff teams worst first, then by playoff exit' : 'the expected 2027 order (each team\'s average draft slot in the HQ season sim; play out the season for a final order') + '; traded picks with their owners). The pool is the 2027 NHL draft class on Tankathon\'s board plus unowned prospects (Prospect Radar), valued on the league\'s own draft curve. ' + (FX.shared() && !d ? 'Each pick gets the clock the commissioner chooses when opening the room (2 minutes to 8 hours)' : 'Each pick has a ' + (function (c) { return c >= 3600 ? U.fmt(c / 3600, c % 3600 ? 1 : 0) + ' h' : c >= 120 ? Math.round(c / 60) + ' min' : c + ' s'; })(pclock()) + ' clock' + (FX.shared() ? '' : ' here (hours in a real league)')) + '; when yours runs out, the room takes the first player in your queue.');
      if (!d && FX.shared()) {
        var ordS = drOrder(), mineS = me ? ordS.filter(function (o) { return o.owner === me; }) : [];
        h += '<div class="card fxempty"><h2>The room is closed</h2><p>' + ordS.length + ' picks, ' + dpool().length + ' prospects in the pool. Your picks: ' + (mineS.length ? mineS.map(function (o) { return DP.pickLabel(o.i + 1); }).join(', ') : 'none') + '. In a shared league every manager makes their own picks from their own app; when a team\'s clock runs out the room takes the first prospect still in its queue (else the best available), and a team can turn on auto-draft.</p>' +
          (FX.isCommish() ? '<div class="controls"><label class="small">Pick clock <select id="dr-pc"><option value="120">2 min</option><option value="300">5 min</option><option value="900" selected>15 min</option><option value="3600">1 hour</option><option value="28800">8 hours (a slow draft over days)</option></select></label><button class="btn primary" type="button" id="dr-openroom">Open the draft for the league</button></div>' : '<p class="small muted">⏳ Waiting for the commissioner to open the draft.</p>') + '</div>';
        el.innerHTML = h + preCard() + FX.sandboxNote(); FX.wire(el); wirePre(el);
        var ob = U.qs('#dr-openroom', el); if (ob) ob.addEventListener('click', function () { var pc = +U.qs('#dr-pc', el).value || 900; FX.ask('Open the prospect draft for the whole league now?', '<p class="small">The first pick goes on the clock at once (' + esc(U.qs('#dr-pc', el).selectedOptions[0].textContent) + ' a pick).</p>' + FX.seasonLeftWarn('draft'), 'Open the draft', function () { startDraft(); var d2 = dr(); d2.pc = pc; d2.q = []; d2.ends = nowMs() + pc * 1000; d2.otcAt = nowMs(); FX.save(); DP.render(); }); });
        return;
      }
      if (!d) {
        var ord = drOrder(), mine = me ? ord.filter(function (o) { return o.owner === me; }) : [];
        h += '<div class="card fxempty"><h2>The room is closed</h2><p>' + ord.length + ' picks, ' + dpool().length + ' prospects in the pool.' + (me ? ' Your picks: ' + (mine.length ? mine.map(function (o) { return DP.pickLabel(o.i + 1); }).join(', ') : 'none') + '.' : '') + '</p><div class="controls"><button class="btn primary" type="button" id="dr-start">Practice against AI managers</button><a class="btn ghost" href="#/draft">2027 class in HQ</a></div></div>' +
          '<div class="card" style="margin-top:12px"><h2>🎙️ League night: run the real draft here</h2><p class="small">For the draft itself, with everyone on a video call: this screen (the commissioner\'s, shared) is the draft. The team on the clock says its pick and the screen takes it, from the pool or written in (any prospect, ranked or not). Pick trades made on the call move the pick on the screen; undo takes back the last pick. No AI teams. The board and the results (CSV) are there for the contract sheet when it\'s done.</p>' +
          '<div class="controls"><label class="small">Pick clock <select id="dr-lc"><option value="0">None</option><option value="60">1 min</option><option value="120">2 min</option><option value="300">5 min</option></select></label><button class="btn" type="button" id="dr-live">🎙️ Start league night</button></div></div>';
        el.innerHTML = h + preCard() + FX.sandboxNote(); FX.wire(el); wirePre(el);
        U.qs('#dr-start', el).addEventListener('click', function () { startDraft(); DP.render(); });
        U.qs('#dr-live', el).addEventListener('click', function () { startDraft({ clock: +U.qs('#dr-lc', el).value }); DP.render(); });
        return;
      }
      var gap = nowMs() - (d.last || nowMs()); if (!FX.shared() && d.run && gap > 2500) { d.ends += gap; d.last = nowMs(); FX.save(); }
      var cm = FX.isCommish(), sh = FX.shared();
      h += '<div class="controls"><span class="badge ' + (d.run ? 'good' : '') + '" id="dr-runb">' + runWord(d) + '</span><span class="grow"></span>' + (d.live ? '<button class="btn sm" type="button" id="dr-undo"' + (d.picks.length ? '' : ' disabled') + ' title="Take back the last pick">↩ Undo last pick</button>' : '') +
        (d.done ? '' : (cm ? '<button class="btn sm" type="button" id="dr-pause">' + (d.run ? '⏸ Pause' : '▶ Resume') + '</button>' : '') + (sh ? (me ? '<label class="small"><input type="checkbox" id="dr-auto"' + (autoOf(me) ? ' checked' : '') + '> Auto-draft for me</label>' : '') : d.live ? '<button class="btn sm" type="button" id="dr-write" title="A prospect who isn\'t in the pool">✍️ Write in a pick</button><button class="btn sm" type="button" id="dr-move" title="The pick on the clock was traded on the call">🔁 Pick traded</button>' : '<label class="small"><input type="checkbox" id="dr-auto"' + (d.auto ? ' checked' : '') + '> Auto-draft for me</label><button class="btn sm" type="button" id="dr-sim">⏭ Sim to my next pick</button>' + (me ? '<button class="btn sm" type="button" id="dr-trade">📞 Trade picks</button>' : ''))) +
        '<button class="btn sm ghost" type="button" id="dr-big" aria-pressed="' + bigD(d) + '" title="A bigger board and clock, for sharing the screen">📺 Big screen</button>' + (cm ? '<button class="btn sm ghost" type="button" id="dr-reset">Reset draft</button>' : '') + '</div>';
      if (sh) h += '<p class="small muted">🌐 Shared league: every manager picks for their own team. ' + Math.round(pclock() / 60 * 10) / 10 + ' min a pick; when time runs out the room takes the first prospect still in that team\'s queue, else the best available.' + (FX.clockHere() ? '' : ' 🔒 Queues are private (only the league server sees them), and it makes the pick at the buzzer, room open or not.') + '</p>';
      if (d.live) h += '<p class="small muted">🎙️ League night' + (d.clock ? ' · ' + Math.round(d.clock / 60 * 10) / 10 + ' min a pick (the screen waits when it runs out)' : ' · no pick clock') + ' · every team\'s picks entered on this screen.</p>';
      h += '<div class="' + (bigD(d) ? 'fxbig' : '') + '"><div id="dr-clock"></div><div class="fxau"><div class="fxau-main"><div class="card"><h2>Best available</h2><div id="dr-pool"></div></div><div class="card" style="margin-top:12px"><h2>Draft board</h2><div id="dr-board"></div></div></div><div class="fxau-side" tabindex="0" role="region" aria-label="Side panel"><div class="card"><h2>' + (d.live ? '🎙️ League night' : 'Your queue') + '</h2><div id="dr-q"></div></div><div class="card" style="margin-top:12px" id="dr-lastc"><h2>Latest picks</h2><div id="dr-last"></div></div></div></div></div>';
      el.innerHTML = h + FX.sandboxNote(); FX.wire(el);
      var ctl = function (id, ev, fn) { var b = U.qs(id, el); if (b) b.addEventListener(ev, fn); };
      ctl('#dr-pause', 'click', function () { d.run = d.run ? 0 : 1; d.ends = nowMs() + pclock() * 1000; d.over = 0; if (!sh) d.last = nowMs(); FX.save(); DP.render(); });
      ctl('#dr-big', 'click', function () { if (sh) U.store.set('fxbigd', U.store.get('fxbigd', 0) ? 0 : 1); else { d.big = d.big ? 0 : 1; FX.save(); } DP.render(); });
      ctl('#dr-undo', 'click', function () { var x = d.picks[d.picks.length - 1]; if (x) FX.ask('Take back pick ' + DP.pickLabel(x.i + 1) + '?', '<p>' + esc(x.name) + ' goes back to the pool and ' + esc(U.teamName(x.owner)) + ' is on the clock again.</p>', 'Take it back', function () { undoPick(); DP.render(); }); });
      ctl('#dr-write', 'click', function () { writeInDialog(el); });
      ctl('#dr-move', 'click', function () { movePickDialog(el); });
      ctl('#dr-auto', 'change', function (e) { if (sh) { d.autoT = d.autoT || {}; if (e.target.checked) d.autoT[me] = 1; else delete d.autoT[me]; } else d.auto = e.target.checked ? 1 : 0; FX.save(); });
      ctl('#dr-trade', 'click', function () { tradeDialog(el); });
      ctl('#dr-lastc', 'click', function (e) { if (e.target.closest('[data-export]')) exportDraft(); });
      ctl('#dr-sim', 'click', function () {
        if (d.order[d.i] && d.order[d.i].owner === me) { U.toast('You\'re on the clock now: make your pick'); return; }
        var guard = 0, n0 = d.picks.length; while (!d.done && d.order[d.i] && d.order[d.i].owner !== me && guard++ < 400) aiPickNow();
        d.ends = nowMs() + pclock() * 1000; FX.save();
        U.toast((d.picks.length - n0) + ' pick' + (d.picks.length - n0 === 1 ? '' : 's') + ' made' + (d.done ? ': the draft is complete' : d.order[d.i] ? ': you\'re on the clock' : ''));
        paintDraft(el);
      });
      ctl('#dr-reset', 'click', function () {
        FX.ask(FX.sb('Reset the draft?', 'Reset the draft for the whole league?'), '<p>' + FX.sb('Players drafted here go back to the pool.', 'Every pick (' + d.picks.length + ') is undone, drafted players go back to the pool, and the league is told.') + ' This can\'t be undone.</p>', 'Reset the draft', resetDr, { danger: 1 });
      });
      var resetDr = function () {
        d.picks.forEach(function (x) { if (x.pid && s.own[x.pid] === x.owner) { delete s.own[x.pid]; delete s.slot[x.pid]; delete s.k[x.pid]; } });
        var nP = d.picks.length; s.dr = null;
        if (FX.shared()) { FX.post('', '🛠️ The commissioner reset the prospect draft' + (nP ? ': all ' + nP + ' picks were undone and those players are back in the pool.' : '.'), 1); FX.log('commish', '', 'Commissioner reset the prospect draft (' + nP + ' picks undone)', {}); }
        FX.save(); DP.render();
      };
      paintDraft(el);
      FX.repaint = function () {   // another manager's pick arrived (shared league)
        if (dr() !== d || !document.body.contains(el)) { DP.render(); return; }
        paintDraft(el);
      };
      clearInterval(dtimer);
      dtimer = setInterval(function () {
        if (U.parseHash().route !== 'app-draft' || !document.body.contains(el)) { clearInterval(dtimer); dtimer = null; return; }
        // the draft was reset (the sandbox, or the commissioner in a shared league): draw the room again from scratch
        if (!dr()) { clearInterval(dtimer); dtimer = null; DP.render(); return; }
        if (!sh) d.last = nowMs();
        if (dtick()) paintDraft(el); else paintDClock(el);
      }, 300);
      el.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b || !el.contains(b)) return;
        // the commissioner picks for a team that's away (eleventh usability test)
        if (b.dataset.cmpick !== undefined && FX.isCommish()) { FX._cmPick = b.dataset.cmpick === '' ? null : +b.dataset.cmpick; paintDraft(el); return; }
        if (b.dataset.dpick && FX.shared() && FX.isCommish() && FX._cmPick === d.i && d.order[d.i] && d.order[d.i].owner !== me) {
          var co = d.order[d.i], cx = avail().filter(function (y) { return y.key === b.dataset.dpick; })[0]; if (!cx) return;
          FX.ask('Pick ' + cx.name + ' for ' + U.teamName(co.owner) + '?', '<p class="small">Pick ' + esc(DP.pickLabel(d.i + 1)) + '. The pick is marked as made by the commissioner, and ' + esc(U.teamName(co.owner)) + ' is told.</p>', 'Make the pick', function () {
            var d2 = dr(); if (!d2 || !d2.run || d2.i !== co.i) { U.toast('The pick already went in'); paintDraft(el); return; }
            var cw = makePick(cx, 'cm', 0); FX._cmPick = null;
            if (cw) U.toast(cw); else FX.toast('Pick ' + DP.pickLabel(co.i + 1) + ': ' + U.teamAbbr(co.owner) + ' took ' + cx.name + ' (picked by the commissioner)');
            paintDraft(el); afterPick(el);
          });
          return;
        }
        if (b.dataset.dpick) { var o = d.order[d.i]; if (!o || (!d.live && o.owner !== me)) { U.toast('You\'re not on the clock'); return; } var x = avail().filter(function (y) { return y.key === b.dataset.dpick; })[0]; if (x) { var pn = DP.pickLabel(d.i + 1), why = makePick(x); FX.toast(why || 'Pick ' + pn + ': ' + (d.live ? U.teamAbbr(o.owner) + ' took ' : 'you took ') + x.name + (x.p ? ' (MNR, to the minors)' : '')); paintDraft(el); afterPick(el); } return; }
        if (b.dataset.doff) { answerOffer(b.dataset.doff === 'yes'); paintDraft(el); return; }
        if (b.dataset.dq) { var mq = qMine(), k = b.dataset.dq, i = mq.indexOf(k); if (i >= 0) mq.splice(i, 1); else mq.push(k); FX.save(); paintDraft(el); return; }
        if (b.dataset.up || b.dataset.down) { var mq2 = qMine(), k2 = b.dataset.up || b.dataset.down, j = mq2.indexOf(k2), to = j + (b.dataset.up ? -1 : 1); if (j >= 0 && to >= 0 && to < mq2.length) { mq2.splice(j, 1); mq2.splice(to, 0, k2); FX.save(); paintDraft(el); } }
      });
    }
  };
  function paintDClock(el) {
    var d = dr(), rb = U.qs('#dr-runb', el); if (d && rb && rb.textContent !== runWord(d)) { rb.textContent = runWord(d); rb.className = 'badge' + (d.run ? ' good' : ' bad'); }
    var c = U.qs('#dr-left', el); if (!c) return;
    if (d.live && !d.clock) { c.textContent = '–'; return; }
    var ms = d.ends - nowMs(); c.textContent = d.over ? 'Time' : clockTxt(ms); c.classList.toggle('low', d.over || ms < pclock() * 300);
  }
  // the Draft button just pressed left with its player: the keyboard goes on from the pool (the next team's Draft, or
  // a queue star), not from the top of the page (tenth usability test)
  function afterPick(el) {
    var a = document.activeElement; if (a && a !== document.body && el.contains(a)) return;
    var f = U.qsa('#dr-pool button', el).filter(function (b) { return !b.disabled && b.offsetParent !== null; })[0];
    if (!f) { f = U.qs('#dr-clock', el); if (f) f.setAttribute('tabindex', '-1'); }
    if (f) { try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } }
  }
  var seenOtc = -1;   // the pick this screen last showed on the clock
  // a turn (to nominate, or on the clock) is told once on this screen, whatever page it opened on: the room opening
  // with you first in line used to show nothing (ninth usability test)
  var told = {};
  function tellTurn(k, msg) { if (told[k]) return; told[k] = 1; FX.toast(msg, null, null, 9000); }
  function paintDraft(el) {
    var d = dr(), me = FX.me();
    if (d && me && FX.shared()) {
      var o = d.order[d.i]; if (o && o.owner === me && d.run && !d.done) tellTurn('otc:' + d.i + ':' + (d.otcAt || ''), '🎯 You\'re on the clock: pick ' + DP.pickLabel(d.i + 1));
      // another team took a prospect who was in my queue
      var q = qOf(me), gone = q.length ? d.picks.filter(function (x) { return x.owner !== me && q.indexOf(x.key) >= 0 && x.i >= seenOtc && seenOtc >= 0; }) : [];
      gone.forEach(function (x) { tellTurn('qgone:' + x.i, '🎯 ' + U.teamAbbr(x.owner) + ' took ' + x.name + ', who was in your queue'); });
    }
    DP.keepFocus(el, function () { paintDraft0(el); }); seenOtc = d ? d.i : -1;
  }
  function paintDraft0(el) {
    var E = DP.E, d = dr(), me = FX.me(), o = d.order[d.i], n = E.teams.length;
    // the last pick just went in: redraw the whole room so the live controls (pause, sim, trade picks) go away
    if (d.done && U.qs('#dr-pause', el)) { DP.render(); return; }
    var nextMine = me ? d.order.slice(d.i).filter(function (x) { return x.owner === me; })[0] : null;
    U.qs('#dr-clock', el).innerHTML = o ? '<div class="card fxotc" style="--tc:' + U.teamColor(o.owner) + '"><div>' + U.teamBadge(o.owner, 'lg') + '</div><div><div class="small muted">On the clock · pick ' + DP.pickLabel(d.i + 1) + ' (' + (d.i + 1) + ' of ' + d.order.length + ')' + (o.orig !== o.owner ? ' · from ' + esc(U.teamName(o.orig)) : '') + '</div><b class="fxotc-t">' + esc(U.teamName(o.owner)) + (o.owner === me ? ' · you' : '') + '</b><div class="small">' + (nextMine && nextMine !== o ? 'Your next pick: ' + DP.pickLabel(nextMine.i + 1) + ' (' + (nextMine.i - d.i) + (nextMine.i - d.i === 1 ? ' pick' : ' picks') + ' away)' : '') + '</div></div><span class="grow"></span><span class="fxclock big"><span id="dr-left">' + (d.live && !d.clock ? '–' : d.over ? 'Time' : clockTxt(d.ends - nowMs())) + '</span></span>' + quickPick(o) + (FX.shared() && FX.isCommish() && o.owner !== me && d.run && !d.live ? (FX._cmPick === d.i ? '<div class="small"><b>Pick for ' + esc(U.teamAbbr(o.owner)) + ' in the pool below</b> <button class="btn sm ghost" type="button" data-cmpick="">Cancel</button></div>' : '<button class="btn sm" type="button" data-cmpick="' + d.i + '" title="For a team that\'s away: the pick is marked as the commissioner\'s">Pick for them</button>') : '') + '</div>' : '<div class="card"><h2>The draft is complete</h2>' + gradeHtml() + '</div>';
    var ub = U.qs('#dr-undo', el); if (ub) ub.disabled = !d.picks.length;
    // you can pick on your turn even while the room is paused (pausing stops the clock, not you)
    var myTurn = o && o.owner === me && d.run && !d.live, canPick = o && !d.done && (d.live || o.owner === me || (FX.shared() && FX.isCommish() && FX._cmPick === d.i && d.run));
    if (myTurn && !FX.shared()) { makeOffer(); if (d.offer && d.offer.i === d.i) U.qs('#dr-clock', el).insertAdjacentHTML('beforeend', offerHtml(d.offer)); }
    var av = avail(), qs = {}, myQ = qOf(me); myQ.forEach(function (k) { qs[k] = 1; });
    ui.table(U.qs('#dr-pool', el), {
      rows: av, sort: 'v', page: 30, maxH: 560, search: function (x) { return x.name + ' ' + x.team; },
      filters: [{ l: 'Pos', opts: [['', 'All'], ['F', 'F'], ['D', 'D'], ['G', 'G']], fn: function (x, v) { return x.pos === v; } }],
      cols: [{ k: 'q', l: '', v: null, f: function (x) { return me ? '<button class="btn sm ghost" type="button" data-dq="' + esc(x.key) + '" aria-pressed="' + !!qs[x.key] + '" aria-label="Queue ' + esc(x.name) + '" title="Your queue (in it when filled)">' + (qs[x.key] ? '★' : '☆') + '</button>' : ''; } },
        { k: 'name', l: 'Prospect', v: function (x) { return x.name; }, f: function (x) { return '<div class="fxpn">' + (canPick ? '<button class="btn sm primary" type="button" data-dpick="' + esc(x.key) + '" aria-label="Draft ' + esc(x.name) + '"' + (d.live ? ' title="' + esc(U.teamName(o.owner)) + ' take him"' : '') + '>Draft</button>' : '') + '<span><a href="' + x.href + '">' + esc(x.name) + '</a> <span class="faint small">' + esc(x.pos) + ' · ' + esc(x.team || '') + '</span></span></div>'; } },
        { k: 'src', l: 'Ranking', v: function (x) { return x.rank || 999; }, f: function (x) { return '<span class="small">' + esc(x.src) + '</span>'; } },
        { k: 'v', l: 'Value', cls: 'num', title: 'Value on the league\'s draft curve (HQ model)', v: function (x) { return x.v; }, f: function (x) { return U.fmt(x.v, 2); } },
        ]
    });
    U.qs('#dr-q', el).innerHTML = d.live ? '<p class="small">The team on the clock names its pick: Draft it in the pool, or ✍️ Write in a pick for anyone else (search first so a known player keeps his page). 🔁 Pick traded moves the pick on the clock to the team that got it. ↩ Undo takes back the last pick. Picks land on the rosters as MNR; ⬇ Picks (CSV) has them all for the contract sheet.</p>' : me ? qListHtml(myQ) : '<p class="small muted">Pick your team to draft.</p>';
    U.qs('#dr-last', el).innerHTML = d.picks.length ? '<ul class="list-plain small">' + d.picks.slice(-10).reverse().map(function (x) { return '<li><span class="faint num">' + DP.pickLabel(x.i + 1) + '</span>' + U.teamBadge(x.owner, 'sm') + '<span>' + esc(x.name) + ' <span class="faint">' + esc(x.pos) + '</span></span></li>'; }).join('') + '</ul><p class="small"><button class="btn sm" type="button" data-export="dr" title="Every pick: number, team, from whom if traded, player">⬇ Picks (CSV)</button></p>' : '<p class="small muted">No picks yet.</p>';
    // board: rounds x slots
    var rounds = Math.ceil(d.order.length / n), bh = '<div class="tbl-wrap" tabindex="0" role="region" aria-label="Draft board"><table class="t fxboard"><thead><tr><th>Rd</th>' + Array.apply(null, Array(n)).map(function (_, j) { return '<th>' + (j + 1) + '</th>'; }).join('') + '</tr></thead><tbody>';
    for (var r = 0; r < rounds; r++) {
      bh += '<tr><th>' + (r + 1) + '</th>';
      for (var j = 0; j < n; j++) {
        var i = r * n + j, slot = d.order[i]; if (!slot) { bh += '<td></td>'; continue; }
        var pk = d.picks.filter(function (x) { return x.i === i; })[0];
        bh += '<td class="' + (i === d.i ? 'otc ' : '') + (slot.owner === me ? 'mine' : '') + '" style="--tc:' + U.teamColor(slot.owner) + '"><span class="fxbd-t">' + esc(U.teamAbbr(slot.owner)) + '</span>' + (pk ? '<span class="fxbd-n" title="' + esc(pk.name + (pk.by ? ' (' + ({ auto: 'auto-draft', time: 'time ran out: the room picked', cm: 'picked by the commissioner' }[pk.by] || 'the room picked') + (pk.fq === 1 ? ', from the queue' : '') + ')' : '')) + '"><span aria-hidden="true">' + (pk.by ? ({ auto: '🤖', time: '⏰', cm: '🛠️' }[pk.by] || '') + ' ' : '') + esc(lastName(pk.name)) + '</span><span class="sr-only">' + esc(pk.name) + (pk.by ? ' (' + ({ auto: 'auto-draft', time: 'time ran out', cm: 'picked by the commissioner' }[pk.by] || '') + ')' : '') + '</span></span><span class="fxbd-p">' + esc(pk.pos) + '</span>' : '') + '</td>';
      }
      bh += '</tr>';
    }
    U.qs('#dr-board', el).innerHTML = bh + '</tbody></table></div>';
  }
  // ---- league night: take back a pick, write one in, move the pick on the clock
  function undoPick() {
    var d = dr(), s = FX.st(), x = d.picks.pop(); if (!x) return;
    if (x.pid && s.own[x.pid] === x.owner) { delete s.own[x.pid]; delete s.slot[x.pid]; delete s.k[x.pid]; }
    d.i = x.i; d.done = 0; d.run = 1; d.over = 0; d.ends = nowMs() + pclock() * 1000;
    FX.post('', '↩ Pick ' + DP.pickLabel(x.i + 1) + ' (' + x.name + ') was taken back.', 1);
    FX.save();
  }
  function writeInDialog(el) {
    var E = DP.E, d = dr(), o = d.order[d.i]; if (!o || !d.run) { U.toast('Nobody is on the clock'); return; }
    var nm = function (x) { return String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };
    var M = ui.modal('<h2 style="margin-top:0">✍️ Write in pick ' + DP.pickLabel(d.i + 1) + '</h2><p class="small muted">' + U.teamBadge(o.owner, 'sm') + ' ' + esc(U.teamName(o.owner)) + ' take a prospect who isn\'t in the pool. Search first: a player the site knows keeps his page and stats. Written-in names count 0 in the draft grades (no model value).</p>' +
      '<label class="small" for="wi-q">Name</label><input id="wi-q" type="search" autocomplete="off" style="width:100%;padding:6px 8px"><div id="wi-res" style="margin-top:8px"></div>' +
      '<div class="fxsets" style="margin-top:10px"><div class="fxset"><label for="wi-pos">Position</label><select id="wi-pos"><option>F</option><option>D</option><option>G</option></select></div><div class="fxset"><label for="wi-team">Team / league (optional)</label><input id="wi-team" type="text" autocomplete="off"></div></div><div class="controls"><button class="btn" type="button" id="wi-add">Take him as written</button></div>');
    var q = M.querySelector('#wi-q'), res = M.querySelector('#wi-res'), taken = {};
    d.picks.forEach(function (x) { taken[x.key] = 1; if (x.pid) taken['p:' + x.pid] = 1; });
    var done = function (x) { if (d.order[d.i] !== o) { U.toast('That pick has been made'); ui.closeModal(); return; } var why = makePick(x); if (why) { U.toast(why); return; } ui.closeModal(); paintDraft(el); };
    q.addEventListener('input', function () {
      var v = nm(q.value.trim()); if (v.length < 3) { res.innerHTML = ''; return; }
      var inPool = avail().filter(function (x) { return nm(x.name).indexOf(v) >= 0; }).slice(0, 5);
      var poolIds = {}; inPool.forEach(function (x) { if (x.p) poolIds[x.p.id] = 1; });
      var known = E.P.filter(function (p) { return !FX.owner(p) && !poolIds[p.id] && !taken['p:' + p.id] && nm(p.n).indexOf(v) >= 0; }).slice(0, 8);
      res.innerHTML = (inPool.length || known.length) ? '<ul class="list-plain small">' + inPool.map(function (x) { return '<li><span>' + esc(x.name) + ' <span class="faint">' + esc(x.pos) + ' · ' + esc(x.team || '') + ' · in the pool</span></span><span class="grow"></span><button class="btn sm primary" type="button" data-wk="' + esc(x.key) + '">Take</button></li>'; }).join('') +
        known.map(function (p) { return '<li>' + ui.pos(p) + '<span>' + esc(p.n) + ' <span class="faint">' + esc(p.t || '') + (p.age ? ' · ' + Math.floor(p.age) : '') + '</span></span><span class="grow"></span>' + (FX.overLine(p) ? '<span class="faint">' + (p.cgp || 0) + ' NHL games: past the MNR line</span>' : '<button class="btn sm primary" type="button" data-wp="' + esc(p.id) + '">Take</button>') + '</li>'; }).join('') + '</ul>' : '<p class="small muted">Not found: fill in the position (and team) below and take him as written.</p>';
    });
    res.addEventListener('click', function (e) {
      var bk = e.target.closest('[data-wk]'), bp = e.target.closest('[data-wp]');
      if (bk) { var x = avail().filter(function (y) { return y.key === bk.dataset.wk; })[0]; if (x) done(x); return; }
      if (bp) { var p = E.byId[bp.dataset.wp]; done({ key: 'p:' + p.id, name: p.n, pos: p.G ? 'G' : p.D ? 'D' : 'F', team: p.t || '', v: 0, src: 'written in', p: p }); }
    });
    M.querySelector('#wi-add').addEventListener('click', function () {
      var name = q.value.trim(); if (name.length < 3) { U.toast('Type his name'); q.focus(); return; }
      done({ key: 'w:' + nm(name).replace(/[^a-z0-9]+/g, '-') + ':' + d.i, name: name, pos: M.querySelector('#wi-pos').value, team: M.querySelector('#wi-team').value.trim(), v: 0, src: 'written in' });
    });
    setTimeout(function () { q.focus(); }, 60);
  }
  function movePickDialog(el) {
    var d = dr(), o = d.order[d.i]; if (!o || !d.run) { U.toast('Nobody is on the clock'); return; }
    var M = ui.modal('<h2 style="margin-top:0">🔁 Pick ' + DP.pickLabel(d.i + 1) + ' was traded</h2><p class="small muted">Now ' + esc(U.poss(U.teamName(o.owner))) + '. Move it to the team that got it on the call (what went back, e.g. a later pick, can be moved the same way when it comes up, or in <a href="#/app-cmtools">Commissioner tools</a>).</p><div class="controls"><label class="small">To <select id="mp-t">' + DP.E.teams.filter(function (t) { return t !== o.owner; }).map(function (t) { return '<option value="' + esc(t) + '">' + esc(U.teamName(t)) + '</option>'; }).join('') + '</select></label><button class="btn primary" type="button" id="mp-go">Move the pick</button></div>');
    M.querySelector('#mp-go').addEventListener('click', function () {
      var t = M.querySelector('#mp-t').value, from = o.owner;
      if (d.order[d.i] !== o) { U.toast('That pick has been made'); ui.closeModal(); return; }
      moveAsset({ i: d.i }, t);
      var txt = 'Pick ' + DP.pickLabel(d.i + 1) + ' moves from ' + U.teamName(from) + ' to ' + U.teamName(t) + ' (traded on draft night).';
      FX.post('', '📞 ' + txt, 1); FX.log('trade', t, txt); FX.save(); ui.closeModal(); U.toast(txt); paintDraft(el);
    });
  }
  // ---- draft-day pick trades (sandbox). A pick in this draft is worth the league curve's value at that exact slot
  // (E.pickCurve, what the 2026 draft produced by slot); a later year's pick its HQ pick value (E.pickValue). An AI team
  // takes a deal worth DT_EDGE more to it than what it gives up; when you are on the clock, a team behind you may call
  // to move up (it pays up to DT_UP over the value of your slot).
  var DT_EDGE = 1.05, DT_UP = 1.12;
  function slotVal(i) { var c = DP.E.pickCurve(); return c[Math.min(c.length - 1, i)]; }
  function assetsOf(t) {
    var d = dr(), E = DP.E;
    return d.order.filter(function (o) { return o.i >= d.i && o.owner === t; }).map(function (o) { return { k: 's' + o.i, l: 'Pick ' + DP.pickLabel(o.i + 1) + (o.orig !== t ? ' (' + U.teamAbbr(o.orig) + ')' : ''), v: slotVal(o.i), i: o.i }; })
      .concat(FX.picksOf(t).filter(function (pk) { return pk.year >= 2028; }).map(function (pk) { return { k: 'f' + E.pickKey(pk), l: pk.year + ' round ' + pk.round + (pk.orig !== t ? ' (' + U.teamAbbr(pk.orig) + ')' : ''), v: E.pickValue(pk), pk: pk }; }));
  }
  function byKey(t, keys) { var A = assetsOf(t); return keys.map(function (k) { return A.filter(function (a) { return a.k === k; })[0]; }); }
  function sumV(A) { return A.reduce(function (x, a) { return x + (a ? a.v : 0); }, 0); }
  function moveAsset(a, to) {
    var d = dr(), s = FX.st(), E = DP.E; s.pk = s.pk || {};
    if (a.i !== undefined) { var o = d.order[a.i]; o.owner = to; s.pk[E.pickKey({ year: 2027, round: o.r, orig: o.orig })] = to; }
    else s.pk[E.pickKey(a.pk)] = to;
  }
  function doTrade(me, them, give, get) {
    give.forEach(function (a) { moveAsset(a, them); }); get.forEach(function (a) { moveAsset(a, me); });
    var txt = 'Draft-day trade: ' + U.teamName(me) + ' get ' + get.map(function (a) { return a.l; }).join(' + ') + ' from ' + U.teamName(them) + ' for ' + give.map(function (a) { return a.l; }).join(' + ') + '.';
    FX.post('', '📞 ' + txt, 1); FX.log('trade', me, txt); FX.save();
    return txt;
  }
  function makeOffer() {
    var d = dr(), me = FX.me(); if (!me || d.offerAt === d.i) return;
    d.offerAt = d.i; d.offer = null;
    var rand = DP.E.rng(d.seed + d.i * 31), mine = slotVal(d.i), best = null;
    if (rand() > 0.6) { FX.save(); return; }   // not every pick draws a call
    DP.E.teams.forEach(function (t) {
      if (t === me) return;
      var A = assetsOf(t), slots = A.filter(function (a) { return a.i !== undefined; }); if (!slots.length) return;
      var first = slots[0], gap = mine - first.v; if (gap <= 0) return;
      // the smallest extra pick that covers the gap (a later slot or a future pick), within DT_UP
      var extra = A.filter(function (a) { return a !== first && a.v >= gap; }).sort(function (x, y) { return x.v - y.v; })[0];
      if (!extra) return;
      var tot = first.v + extra.v; if (tot > mine * DT_UP) return;
      var score = tot / mine + rand() * 0.05;
      if (!best || score > best.score) best = { score: score, from: t, give: [first.k, extra.k], tot: tot };
    });
    if (best) { d.offer = { i: d.i, from: best.from, give: best.give }; FX.post('', '📞 ' + U.teamName(best.from) + ' called ' + U.teamName(me) + ' about pick ' + DP.pickLabel(d.i + 1) + '.', 1); }
    FX.save();
  }
  function offerHtml(of) {
    var me = FX.me(), give = byKey(of.from, of.give), mine = slotVal(of.i);
    if (give.some(function (a) { return !a; })) return '';
    return '<div class="callout fxoffer"><b>📞 ' + esc(U.teamName(of.from)) + '</b> want to move up: they offer <b>' + give.map(function (a) { return esc(a.l); }).join(' + ') + '</b> for your pick ' + DP.pickLabel(of.i + 1) + '. <span class="small muted">Model value ' + U.fmt(sumV(give), 2) + ' for your ' + U.fmt(mine, 2) + '.</span> ' +
      '<button class="btn sm primary" type="button" data-doff="yes">Accept</button> <button class="btn sm ghost" type="button" data-doff="no">No thanks</button></div>';
  }
  function answerOffer(yes) {
    var d = dr(), me = FX.me(), of = d.offer; if (!of) return;
    d.offer = null;
    if (!yes) { FX.save(); return; }
    if (d.i !== of.i || d.order[of.i].owner !== me) { U.toast('That pick has been made'); FX.save(); return; }
    var give = byKey(of.from, of.give); if (give.some(function (a) { return !a; })) { U.toast('The offer is no longer valid'); FX.save(); return; }
    var mineA = byKey(me, ['s' + of.i]);
    U.toast(doTrade(me, of.from, mineA, give));
    d.ends = nowMs() + pclock() * 1000; FX.save();
  }
  function tradeDialog(el) {
    var d = dr(), me = FX.me(), teams = DP.E.teams.filter(function (t) { return t !== me && assetsOf(t).length; });
    if (!teams.length) { U.toast('No other team has picks left'); return; }
    var box = function (A, side) { return A.length ? A.map(function (a) { return '<label class="fxdt-a"><input type="checkbox" data-side="' + side + '" value="' + esc(a.k) + '"> ' + esc(a.l) + ' <span class="faint">' + U.fmt(a.v, 2) + '</span></label>'; }).join('') : '<p class="small faint">No picks left.</p>'; };
    var paint = function (t) {
      return '<div class="grid g2"><div><h3 class="small">You give</h3>' + box(assetsOf(me), 'g') + '</div><div><h3 class="small">You get from ' + esc(U.teamName(t)) + '</h3>' + box(assetsOf(t), 't') + '</div></div>';
    };
    ui.modal('<div id="dt-box"><h2 style="margin-top:0">📞 Trade picks</h2><p class="small muted">Picks in this draft at the value of that exact slot on the league\'s draft curve; later years\' picks at their HQ value. AI teams accept a deal worth ' + Math.round((DT_EDGE - 1) * 100) + '% more to them than what they give. The draft keeps going while you talk.</p>' +
      '<div class="controls"><label>Team <select id="dt-team">' + teams.map(function (t) { return '<option value="' + esc(t) + '">' + esc(U.teamName(t)) + '</option>'; }).join('') + '</select></label></div><div id="dt-sides">' + paint(teams[0]) + '</div><p id="dt-sum" class="small"></p><div class="controls"><button class="btn primary" type="button" id="dt-send">Propose</button></div><div id="dt-res" role="status"></div></div>');
    var M = document.getElementById('dt-box'), q = function (sel) { return M.querySelector(sel); };
    var picked = function (side) { return [].slice.call(M.querySelectorAll('input[data-side="' + side + '"]:checked')).map(function (x) { return x.value; }); };
    var sum = function () { var t = q('#dt-team').value, g = byKey(me, picked('g')), r = byKey(t, picked('t')); q('#dt-sum').innerHTML = 'You give <b>' + U.fmt(sumV(g), 2) + '</b> · you get <b>' + U.fmt(sumV(r), 2) + '</b> (model value)'; };
    q('#dt-team').addEventListener('change', function () { q('#dt-sides').innerHTML = paint(this.value); q('#dt-res').innerHTML = ''; sum(); });
    M.addEventListener('change', function (e) { if (e.target.dataset && e.target.dataset.side) sum(); });
    sum();
    q('#dt-send').addEventListener('click', function () {
      var t = q('#dt-team').value, g = byKey(me, picked('g')), r = byKey(t, picked('t'));
      if (!g.length || !r.length) { q('#dt-res').innerHTML = '<p class="callout warn small">Pick at least one on each side.</p>'; return; }
      if (g.concat(r).some(function (a) { return !a; })) { q('#dt-res').innerHTML = '<p class="callout warn small">One of those picks was just used. Pick again.</p>'; q('#dt-sides').innerHTML = paint(t); sum(); return; }
      var need = sumV(r) * DT_EDGE - sumV(g);
      if (need > 0) {
        var add = assetsOf(me).filter(function (a) { return picked('g').indexOf(a.k) < 0 && a.v >= need; }).sort(function (x, y) { return x.v - y.v; })[0];
        q('#dt-res').innerHTML = '<p class="callout small">' + esc(U.teamName(t)) + ' pass: they want about <b>' + U.fmt(need, 2) + '</b> more value.' + (add ? ' Adding <b>' + esc(add.l) + '</b> would do it.' : '') + '</p>';
        return;
      }
      var txt = doTrade(me, t, g, r); ui.closeModal ? ui.closeModal() : M.remove(); U.toast(txt); paintDraft(el);
    });
  }
  function gradeHtml() {
    var E = DP.E, d = dr(), c = E.pickCurve(), by = {};
    d.picks.forEach(function (x) { var b = by[x.owner] = by[x.owner] || { v: 0, exp: 0, n: 0 }; b.v += x.v; b.exp += c[Math.min(c.length - 1, x.i)]; b.n++; });
    var rows = Object.keys(by).map(function (t) { return { t: t, d: by[t].v - by[t].exp, n: by[t].n, v: by[t].v }; }).sort(function (a, b) { return b.d - a.d; });
    return '<div class="hint">Value drafted minus the curve\'s value of the slots each team picked at (HQ model).</div><div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th class="num">Picks</th><th class="num">Value</th><th class="num">vs slot</th></tr></thead><tbody>' + rows.map(function (r) { return '<tr class="' + (r.t === FX.me() ? 'mine' : '') + '"><td>' + FX.chip(r.t) + '</td><td class="num">' + r.n + '</td><td class="num">' + U.fmt(r.v, 2) + '</td><td class="num">' + ui.delta(r.d, 2) + '</td></tr>'; }).join('') + '</tbody></table></div>';
  }
})();
