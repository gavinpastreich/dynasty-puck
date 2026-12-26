/* Dynasty Puck HQ - "Potential fantasy app replacement": the season handover.
 * When the offseason is over (contract decisions, the auction, the prospect draft), the commissioner freezes next
 * season's opening rosters: every team's players and contracts as the offseason leaves them (FX.next27: contracts that
 * run on, the decisions, the auction wins, the drafted prospects), its dead cap and who holds each pick still to come.
 * Everyone sees them and can download them for the contract sheet (CSV). When the site's data moves to that season
 * (DP.E.YEARS[0], before opening night), the commissioner starts the new season from them: owners, contracts and
 * starting slots from the frozen rosters, this season's standings kept in the league's history, the offseason's work and
 * this season's moves cleared. Stored in the league as s.roll and s.hist (commissioner only: the league server refuses
 * both from a manager, tools/app-server/guard.js). */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, esc = U.esc, FX = DP.FX;
  if (!FX || !FX.next27) return;

  // '2027-28' -> ['2027-28', '2028-29', ...] (seven seasons, the length of a contract array)
  function seasonsFrom(season) { var y = +String(season).slice(0, 4), out = []; for (var i = 0; i < 7; i++) out.push((y + i) + '-' + String(y + i + 1).slice(2)); return out; }
  function pad7(a) { a = (a || []).slice(0, 7); while (a.length < 7) a.push(null); return a; }
  // what a deal of L seasons from next season leaves behind: an RFA if he is under the league's RFA age on June 30
  // after it (E.ageJune30, the HQ rule), else a UFA
  function endMark(p, L) { var R = DP.E.RULES; return p && !p.stub && DP.E.ageJune30(p, 1 + L) < (R.rfaAge || 27) ? 'RFA' : 'UFA'; }
  function deal(price, L, mark) { var a = []; for (var i = 0; i < L; i++) a.push(price); a.push(mark); return pad7(a); }

  // one team's opening roster: each player with his contract from next season on (cy[0] = next season)
  function rowsOf(t) {
    var E = DP.E, s = FX.st(), N = FX.next27(t), dec = {};
    FX.decisionsOf(t).forEach(function (x) { dec[x.p.id] = x; });
    var rows = N.rows.map(function (r) {
      var p = r.p, out = { id: p.stub ? null : p.id, n: p.n, pos: p.pos || '', nt: p.stub ? (p.team || '') : (p.t || ''), how: r.how, war: p.yWar ? Math.round((p.yWar[1] || 0) * 100) / 100 : 0 };
      if (r.mnr) { out.ct = 'MNR'; out.cy = pad7([0]); return out; }
      if (r.au) { out.ct = 'BID'; out.cy = deal(r.sal, r.thru || 1, endMark(p, r.thru || 1)); return out; }
      if (r.how === 'ELC') { out.ct = 'ELC1'; out.cy = deal(r.sal, r.thru || 1, 'RFA'); return out; }
      if (/re-sign/.test(r.how)) {
        var x = dec[p.id], c = FX.decOf(p) || (x && x.d && x.d.model ? { L: x.d.model.L } : {}), o = x && x.d ? x.d.opts.filter(function (q) { return q.L === c.L; })[0] : null;
        var ext = o && o.next === 'ufa';   // the one-year ELC extension, then a UFA
        out.ct = ext ? 'ELC1' : 'RFA1'; out.cy = deal(r.sal, r.thru || 1, ext ? 'UFA' : endMark(p, r.thru || 1)); return out;
      }
      // a contract that runs on: as it stands in the app (a commissioner's change included), from next season on
      var k = FX.k(p); out.ct = k.ct; out.cy = pad7((k.cy || []).slice(1)); return out;
    });
    var dead = [];
    E.penaltiesOf(t).forEach(function (d) { var a = pad7((d.amt || []).slice(1)); if (a.some(function (v) { return v > 0; })) dead.push({ n: d.n, amt: a, src: 'league' }); });
    (s.dead[t] || []).forEach(function (d) { var a = pad7((d.amt || []).slice(1)); if (a.some(function (v) { return v > 0; })) dead.push({ n: d.n, amt: a }); });
    return { rows: rows, dead: dead, pay: Math.round(N.pay * 1000) / 1000, deadSum: Math.round(N.dead * 1000) / 1000, cap: N.cap, space: Math.round(N.space * 1000) / 1000, n: N.n, mnr: N.mnr, gone: N.gone.map(function (g) { return { n: g.p.n, why: g.why }; }) };
  }
  function sig(T) { return T.rows.map(function (r) { return (r.id || r.n) + ':' + r.ct + ':' + r.cy.join('/'); }).sort().join('|') + '#' + T.dead.map(function (d) { return d.n + ':' + d.amt.join('/'); }).join('|'); }

  // the plan as things stand: every team, the picks still to come, this season's standings
  FX.rollPlan = function () {
    var E = DP.E, s = FX.st(), next = E.YEARS[1], y0 = +String(next).slice(0, 4), teams = {}, picks = {};
    E.teams.forEach(function (t) { teams[t] = rowsOf(t); });
    (DP.league.picks || []).forEach(function (pk) { if (pk.year > y0) picks[E.pickKey(pk)] = FX.pickOwner(pk); });
    var st = FX.ownStandings ? FX.ownStandings(E.REG_WEEKS - 1).rows.map(function (r) { return { t: r.t, W: r.W, L: r.L, T: r.T }; }) : [];
    var PO = FX.ownPlayoffs ? FX.ownPlayoffs() : null;
    var d = s.dr, draft = d && d.picks ? d.picks.map(function (x) { return { i: x.i, t: x.owner, n: x.name, pos: x.pos }; }) : [];
    // the champion: as this app scored the playoffs, else the commissioner's played-out season (one simulated draw,
    // labelled as such in the history; it used to be lost. Eleventh usability test)
    var sim = !(PO && PO.champ) && s.season && s.season.champ ? s.season.champ : null;
    // this summer's picks that no draft used: they don't carry into the new season
    var nNow = (DP.league.picks || []).filter(function (pk) { return pk.year === y0; }).length;
    return { season: next, from: E.YEARS[0], seasons: seasonsFrom(next), teams: teams, picks: picks, standings: st, champ: (PO && PO.champ) || sim || null, champSim: sim ? 1 : 0, draft: draft, unusedPicks: Math.max(0, nNow - draft.length) };
  };
  // teams whose opening roster isn't what was frozen any more (a decision, a sale or a pick changed since)
  FX.rollChanged = function () {
    var R = FX.st().roll; if (!R) return [];
    var P = FX.rollPlan();
    return DP.E.teams.filter(function (t) { return !R.teams[t] || sig(R.teams[t]) !== sig(P.teams[t]); });
  };
  // what is still open in the offseason (a warning, not a block: the commissioner decides)
  FX.rollOpen = function () {
    var E = DP.E, s = FX.st(), out = [], max = s.set.rosterMax;
    if (!s.off.locked) out.push('contract decisions are still open');
    if (!s.au) out.push('the auction hasn\'t started'); else if (!s.au.done) out.push('the auction isn\'t finished');
    if (!s.dr) out.push('the prospect draft hasn\'t started'); else if (!s.dr.done) out.push('the prospect draft isn\'t finished');
    var P = FX.rollPlan(), over = E.teams.filter(function (t) { return P.teams[t].space < -0.0005; }), big = E.teams.filter(function (t) { return P.teams[t].n > max; });
    if (over.length) out.push(over.map(U.teamAbbr).join(', ') + (over.length === 1 ? ' is' : ' are') + ' over the ' + P.season + ' cap');
    if (big.length) out.push(big.map(U.teamAbbr).join(', ') + (big.length === 1 ? ' has' : ' have') + ' more than ' + max + ' players outside the minors');
    return out;
  };
  FX.rollFreeze = function () {
    var s = FX.st(), P = FX.rollPlan(), again = !!s.roll, chg = again && FX.rollChanged ? FX.rollChanged() : [];
    P.at = new Date(Date.now() + ((FX.net && FX.net.skew) || 0)).toISOString();
    P.open = FX.rollOpen();   // what was still open when it was frozen: shown again when the season starts
    s.roll = P;
    FX.post('', '🧊 The commissioner froze the ' + P.season + ' opening rosters' + (again ? ' again' + (chg.length ? ' (changed since the last freeze: ' + chg.map(U.teamAbbr).join(', ') + ')' : ' (no team had changed)') : '') + ': every team\'s players and contracts as the offseason leaves them, in the Offseason Center. The new season starts from them' + (P.open && P.open.length ? '; still open: ' + P.open.join('; ') : '') + '.', 1);
    FX.save();
    return P;
  };
  FX.rollUnfreeze = function () {
    var s = FX.st(), R = s.roll; if (!R) return;
    delete s.roll;
    FX.post('', '🧊 The commissioner unfroze the ' + R.season + ' opening rosters (the offseason isn\'t over).', 1);
    FX.save();
  };
  // the frozen rosters for the contract sheet: one row a player (and a row for each piece of dead cap)
  FX.rollCsv = function (R) {
    R = R || FX.st().roll; if (!R) return '';
    var rows = [];
    DP.E.teams.forEach(function (t) {
      var T = R.teams[t]; if (!T) return;
      T.rows.slice().sort(function (a, b) { return (a.ct === 'MNR') - (b.ct === 'MNR') || (b.cy[0] || 0) - (a.cy[0] || 0) || a.n.localeCompare(b.n); }).forEach(function (r) { rows.push({ t: t, r: r }); });
      T.dead.forEach(function (d) { rows.push({ t: t, r: { n: 'Dead cap: ' + d.n, pos: '', nt: '', ct: 'Dead cap', cy: d.amt, how: d.src === 'league' ? 'contract sheet' : 'dropped in the app' } }); });
    });
    var cols = [{ l: 'Fantasy team', v: function (x) { return U.teamName(x.t); } }, { l: 'Player', v: function (x) { return x.r.n; } }, { l: 'Pos', v: function (x) { return x.r.pos; } },
      { l: 'NHL team', v: function (x) { return x.r.nt; } }, { l: 'Contract', v: function (x) { return x.r.ct; } }];
    R.seasons.forEach(function (yr, i) { cols.push({ l: yr + ' ($M)', v: function (x) { var v = x.r.cy[i]; return v === null || v === undefined ? '' : v; } }); });
    cols.push({ l: 'How', v: function (x) { return x.r.how; } }, { l: 'Player id', v: function (x) { return x.r.id || ''; } });
    return U.csv(rows, cols);
  };

  // ------------------------------------------------------------------ the new season
  function norm(n) { return String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, ''); }
  // the new season's league: a fresh start from the site's data (FX.freshDoc), then owners, contracts, dead cap and pick
  // owners from the frozen rosters. Kept: settings, the board, watch lists, the trading block, next season's schedule.
  // A drafted prospect is found by his name (the new data has his page by then); anyone not found is listed for the
  // commissioner to add by hand (Roster & contract editor).
  FX.rollStart = function () {
    var E = DP.E, old = FX.st(), R = old.roll;
    if (!R) return { err: 'Freeze the opening rosters first' };
    if (R.season !== E.YEARS[0]) return { err: 'The site\'s data is still ' + E.YEARS[0] + ': the ' + R.season + ' season starts once it moves to ' + R.season };
    var s = FX.freshDoc(), byName = {}, own = {}, k = {}, missing = [], L = s.set.lineup;
    ['set', 'board', 'watch', 'block', 'msgN'].forEach(function (x) { if (old[x] !== undefined) s[x] = old[x]; });
    // the schedule maker's saved schedule for this season becomes the season's schedule (FX.useSched)
    var NS = old.nextSched;
    if (NS && NS.season === R.season && NS.weeks && NS.weeks.length) s.sched = { season: NS.season, label: NS.label, at: NS.at, weeks: NS.weeks };
    else if (NS) s.nextSched = NS;
    E.P.forEach(function (p) { var m = norm(p.n); (byName[m] = byName[m] || []).push(p); });
    var find = function (r) {
      if (r.id && E.byId[r.id]) return E.byId[r.id];
      var c = (byName[norm(r.n)] || []).filter(function (p) { return !own[p.id]; });
      if (c.length > 1) c = c.filter(function (p) { return !r.pos || (r.pos === 'G') === !!p.G; });
      return c.length === 1 ? c[0] : null;
    };
    E.teams.forEach(function (t) {
      var T = R.teams[t]; if (!T) return;
      T.rows.forEach(function (r) {
        var p = find(r);
        if (!p) { missing.push({ t: t, n: r.n, pos: r.pos, ct: r.ct }); return; }
        own[p.id] = t; k[p.id] = { ct: r.ct, cy: r.cy.slice() };
      });
      // dead cap the new data doesn't carry already (the league's own list comes with the data)
      var have = {}; E.penaltiesOf(t).forEach(function (d) { have[norm(d.n)] = 1; });
      var dd = T.dead.filter(function (d) { return d.src !== 'league' || !have[norm(d.n)]; }).map(function (d) { return { n: d.n, amt: d.amt.slice(), d: R.at }; });
      if (dd.length) s.dead[t] = dd;
    });
    s.own = {}; s.k = k; s.slot = {};
    E.P.forEach(function (p) { var o = own[p.id] || null; if ((p.gm || null) !== o) s.own[p.id] = o; });
    // starting slots: the minors for MNR contracts, then the best players by projected value into the lineup, the
    // rest on the bench (the manager sets his own lineup before the first lock)
    E.teams.forEach(function (t) {
      var n = { F: 0, D: 0, G: 0 };
      E.P.filter(function (p) { return own[p.id] === t; }).sort(function (a, b) { return (b.yWar ? b.yWar[0] || 0 : 0) - (a.yWar ? a.yWar[0] || 0 : 0); }).forEach(function (p) {
        if (k[p.id].ct === 'MNR') { s.slot[p.id] = 'MIN'; return; }
        var g = p.G ? 'G' : p.D ? 'D' : 'F';
        if (n[g] < L[g]) { n[g]++; s.slot[p.id] = g; } else s.slot[p.id] = 'BN';
      });
    });
    s.pk = {};
    Object.keys(R.picks || {}).forEach(function (key) { var pk = E.pickByKey(key); if (pk && pk.owner !== R.picks[key]) s.pk[key] = R.picks[key]; });
    s.hist = (old.hist || []).concat([{ season: R.from, at: R.at, standings: R.standings, champ: R.champ || null, champSim: R.champSim || 0, draft: R.draft }]);
    s.board = (s.board || []).concat([{ id: 'b' + Date.now().toString(36), d: new Date().toISOString(), who: '', sys: 1, t: '🏁 The ' + R.season + ' season starts: every roster and contract comes from the opening rosters the commissioner froze. ' + R.from + ' is in the league\'s history.' + (s.sched ? ' The matchups follow the schedule the commissioner saved (' + s.sched.label + ').' : '') + (missing.length ? ' Not found in the new data yet: ' + missing.map(function (m) { return m.n + ' (' + U.teamAbbr(m.t) + ')'; }).join(', ') + '.' : '') }]);
    FX._set(s); FX.save();
    return { missing: missing };
  };

  // the season's matchups from the league's own schedule: a season started from the handover with the schedule maker's
  // saved schedule for it plays that schedule (DP.meta.h2h, which every matchup, standings and projection page reads,
  // HQ's included) instead of the data's (Fantrax's). The data's own stays in DP.meta.h2hData and comes back when the
  // league has no schedule for the data's season (another league loaded, a restore).
  FX.useSched = function (s) {
    var E = DP.E, S = s && s.sched, h2h = null;
    // (regular-season weeks only: a saved schedule longer than the season's regular weeks stops at the playoffs)
    if (S && S.season === E.YEARS[0] && S.weeks && S.weeks.length) { h2h = []; S.weeks.slice(0, E.REG_WEEKS).forEach(function (wk, i) { (wk || []).forEach(function (m) { h2h.push([i + 1, m[0], m[1]]); }); }); }
    else if (DP.meta.h2hData) h2h = DP.meta.h2hData;
    if (!h2h || JSON.stringify(h2h) === JSON.stringify(DP.meta.h2h || [])) return false;
    if (!DP.meta.h2hData) DP.meta.h2hData = DP.meta.h2h;
    DP.meta.h2h = h2h;
    if (h2h === DP.meta.h2hData) delete DP.meta.h2hData;
    E.version = (E.version || 0) + 1;   // the engine's caches (standings, odds) recompute from the new schedule
    return true;
  };
  var set0 = FX._set;
  FX._set = function (doc) { var r = set0.apply(this, arguments); try { FX.useSched(r); } catch (e) { /* the data's schedule stays */ } return r; };
  // at start-up, once the engine has the data (app.js boot runs DP.applyOverrides right after DP.E.init)
  var ao = DP.applyOverrides;
  DP.applyOverrides = function () { var r = ao ? ao.apply(this, arguments) : undefined; try { FX.useSched(FX.st()); } catch (e) { /* the data's schedule stays */ } return r; };

  // ------------------------------------------------------------------ the Offseason Center card
  // past seasons kept by each new start: the standings when the rosters were frozen, and the prospect draft
  function histHtml() {
    var H = FX.st().hist || []; if (!H.length) return '';
    return '<details style="margin-top:10px"><summary>📜 Past seasons (' + H.length + ')</summary>' + H.slice().reverse().map(function (x) {
      return '<h3 class="small" style="margin:10px 0 4px">' + esc(x.season) + (x.champ ? ' · 🏆 ' + esc(U.teamName(x.champ)) + (x.champSim ? ' (played out)' : '') : '') + '</h3><div class="tbl-wrap"><table class="t"><thead><tr><th class="num">#</th><th>Team</th><th class="num">W-L-T</th></tr></thead><tbody>' +
        (x.standings || []).map(function (r, i) { return '<tr><td class="num">' + (i + 1) + '</td><td>' + FX.chip(r.t, { resp: 1 }) + '</td><td class="num">' + r.W + '-' + r.L + '-' + r.T + '</td></tr>'; }).join('') + '</tbody></table></div>' +
        (x.draft && x.draft.length ? '<p class="small">Prospect draft: ' + x.draft.slice(0, 14).map(function (d) { return esc(DP.pickLabel(d.i + 1)) + ' ' + esc(d.n) + ' (' + esc(U.teamAbbr(d.t)) + ')'; }).join(', ') + (x.draft.length > 14 ? ', and ' + (x.draft.length - 14) + ' more' : '') + '.</p>' : '') +
        '<p class="small faint">Regular-season standings' + (x.champ ? (x.champSim ? ' and the champion from the commissioner\'s played-out season (one simulated draw, not real games)' : ' and the champion as this app scored the playoffs') : '') + ', as of ' + esc(FX.ago(x.at)) + ' (when the next season\'s rosters were frozen).</p>';
    }).join('') + '</details>';
  }
  function card() {
    var E = DP.E, s = FX.st(), R = s.roll, cm = FX.isCommish(), next = E.YEARS[1];
    var h = '<div class="card" id="fx-roll" style="margin-top:14px"><h2>🏁 Opening night: the ' + esc(R ? R.season : next) + ' rosters</h2>';
    if (R && R.season === E.YEARS[0]) {
      h += '<p>The site\'s data is ' + esc(E.YEARS[0]) + ' now. ' + (cm ? 'Start the season from the rosters frozen ' + esc(FX.ago(R.at)) + '.' : 'The commissioner starts the season from the rosters frozen ' + esc(FX.ago(R.at)) + '.') + '</p>' + (cm ? '<button class="btn primary" type="button" id="fxr-start">Start the ' + esc(R.season) + ' season</button>' : '') + histHtml() + '</div>';
      return h;
    }
    if (!R) {
      var open = FX.rollOpen();
      h += '<div class="hint">When the offseason is over, the commissioner freezes every team\'s ' + esc(next) + ' roster as the offseason leaves it: contracts that run on, the contract decisions, the auction\'s signings and the drafted prospects, with dead cap and the picks still to come. Everyone can download them for the contract sheet, and the new season starts from them once the site\'s data moves to ' + esc(next) + '.</div>';
      h += open.length ? '<p class="small"><b>Still open:</b> ' + esc(open.join('; ')) + '.</p>' : '<p class="small">✓ Decisions closed, the auction and the draft finished, every team under the cap.</p>';
      h += cm ? '<button class="btn primary" type="button" id="fxr-freeze">Freeze the ' + esc(next) + ' rosters</button>' : '<p class="small muted">The commissioner freezes them when the offseason is over.</p>';
      return h + histHtml() + '</div>';
    }
    var ch = FX.rollChanged();
    h += '<p class="small">🧊 Frozen ' + esc(FX.ago(R.at)) + ' by the commissioner. The season starts from these rosters when the site\'s data moves to ' + esc(R.season) + '.</p>';
    if (ch.length) h += '<div class="callout warn small">' + ch.length + ' team' + (ch.length === 1 ? '\'s roster has' : 's\' rosters have') + ' changed since: ' + ch.map(function (t) { return esc(U.teamAbbr(t)); }).join(', ') + '. ' + (cm ? 'Freeze again to take the changes.' : 'The commissioner can freeze again.') + '</div>';
    h += '<div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th class="num" title="Players outside the minors">Roster</th><th class="num">Minors</th><th class="num fx-wide">Payroll</th><th class="num fx-wide">Dead cap</th><th class="num">Space</th></tr></thead><tbody>' +
      E.teams.map(function (t) { var T = R.teams[t] || { n: 0, mnr: 0, pay: 0, deadSum: 0, space: 0 }; return '<tr class="' + (t === FX.me() ? 'mine' : '') + '"><td>' + FX.chip(t, { resp: 1 }) + '</td><td class="num">' + T.n + '</td><td class="num">' + T.mnr + '</td><td class="num fx-wide">' + U.m(T.pay, 1) + '</td><td class="num fx-wide">' + U.m(T.deadSum, 2) + '</td><td class="num' + (T.space < 0 ? ' bad' : '') + '">' + U.m(T.space, 1) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    h += '<div class="controls"><button class="btn" type="button" id="fxr-csv">⬇️ Download for the contract sheet (CSV)</button>' + (cm ? '<button class="btn" type="button" id="fxr-freeze">Freeze again</button><button class="btn ghost" type="button" id="fxr-unfreeze">Unfreeze</button>' : '') + '</div>';
    h += '<p class="small faint">Contract codes: BID (auction), RFA1 (an RFA re-signing), ELC1 (an entry-level deal or the one-year ELC extension), MNR ($0 in the minors). A season after a deal ends says RFA or UFA by the league\'s age rule (under ' + (E.RULES.rfaAge || 27) + ' on June 30 = RFA).</p>';
    return h + histHtml() + '</div>';
  }
  function wire(el) {
    var E = DP.E, on = function (sel, fn) { var b = U.qs(sel, el); if (b) b.addEventListener('click', fn); };
    on('#fxr-freeze', function () {
      var open = FX.rollOpen(), again = !!FX.st().roll;
      FX.ask('Freeze the ' + E.YEARS[1] + ' opening rosters' + (again ? ' again?' : '?'), '<p class="small">Every team\'s players and contracts as the offseason leaves them now' + (again ? ' replace the ones frozen before' : '') + '. The new season starts from them once the site\'s data moves to ' + esc(E.YEARS[1]) + '; until then you can freeze again or unfreeze.</p>' + (open.length ? '<p class="small"><b>Still open:</b> ' + esc(open.join('; ')) + '.</p>' : ''), again ? 'Freeze again' : 'Freeze the rosters', function () {
        FX.rollFreeze(); FX.toast('The ' + E.YEARS[1] + ' opening rosters are frozen (posted on the board)'); DP.render();
      });
    });
    on('#fxr-unfreeze', function () { FX.ask('Unfreeze the opening rosters?', '<p class="small">The frozen copy is removed; freeze again when the offseason is over.</p>', 'Unfreeze', function () { FX.rollUnfreeze(); FX.toast('Unfrozen'); DP.render(); }); });
    on('#fxr-csv', function () { var R = FX.st().roll; if (R) U.download('dynasty-puck-opening-rosters-' + R.season + '.csv', FX.rollCsv(R)); });
    on('#fxr-start', function () {
      var R = FX.st().roll;
      // what the start leaves behind, before it's too late: what was open when the rosters were frozen, this summer's
      // picks no draft used, the champion going into the history (eleventh usability test: none of it was said)
      var notes = [];
      if (R.open && R.open.length) notes.push('<b>Still open when the rosters were frozen:</b> ' + esc(R.open.join('; ')) + '.');
      if (R.unusedPicks) notes.push(R.unusedPicks + ' of this summer\'s draft picks weren\'t used in the prospect draft; they don\'t carry into the new season.');
      notes.push(R.champ ? 'Champion in the history: ' + esc(U.teamName(R.champ)) + (R.champSim ? ' (from the played-out season, a simulated draw)' : '') + '.' : 'No champion goes into the history: the playoffs weren\'t scored or played out.');
      FX.ask('Start the ' + R.season + ' season?', '<p class="small">Every team\'s roster and contracts become the frozen opening rosters. This season\'s moves, trades, claims and the offseason rooms are cleared; the standings go into the league\'s history. Settings, the board and next season\'s schedule stay. This can\'t be undone (download a copy of the league first).</p><ul class="small">' + notes.map(function (n) { return '<li>' + n + '</li>'; }).join('') + '</ul>', 'Start the season', function () {
        var r = FX.rollStart();
        if (r.err) { FX.toast(r.err); return; }
        FX.toast('🏁 The ' + R.season + ' season has started' + (r.missing.length ? ': ' + r.missing.length + ' player' + (r.missing.length === 1 ? '' : 's') + ' not found (see the board)' : ''), null, null, 8000);
        DP.go('app');
      }, { danger: true });
    });
  }
  var pg = DP.pages && DP.pages['app-off'];
  if (pg) {
    var orig = pg.render;
    pg.render = function (el) {
      var r = orig.apply(this, arguments);
      if (!FX.me() && !FX.isCommish()) return r;
      var box = document.createElement('div'); box.innerHTML = card();
      var note = el.querySelector('.fxnote');
      el.insertBefore(box.firstChild, note && note.parentNode === el ? note : null);
      wire(el);
      return r;
    };
  }
})();
