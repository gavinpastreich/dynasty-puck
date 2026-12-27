/* Dynasty Puck HQ - "Which one player would help most?" on the Trade Deadline (it was the Title Path page): which
   player would raise a team's title odds the most? Each candidate (the best
   free agents and the best players on other teams by projected 2026-27 WAR) is added to the team's roster for the rest
   of the season, every week still to lock is re-built with the optimal lineup (E.weeksFor), and the season is
   re-simulated with the same random numbers as the baseline (common seed), so the difference is the player's effect.
   For a player on another team, his old team's odds without him come from the same simulation. What the team would
   give up is not counted: the Trade Machine prices a full deal. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var SEED = 7331;

  // nCheap: also the best players on other teams whose salary fits the team's cap space this season, when not already in
  // (eighth HQ usability test: the top 24 by WAR were all big contracts, so an affordable rental was never checked)
  // Not the ones who are probably not for sale (DP.core): Celebrini, Schaefer and both Hutsons stood near the top for every team, and not one of the rentals the
  // same page lists. The affordable ones come from teams that aren't contending first. left: takes the ones left out, best first
  DP.pathCandidates = function (t, nFA, nOwned, nCheap, left) {
    var E = DP.E, ok = function (p) { return p.r && (p.WAR || 0) > 0 && !(p.inj && /OUT|IR/i.test(p.inj[0] || '') && /season/i.test(String(p.inj[1] || ''))); };
    var fa = E.P.filter(function (p) { return !p.gm && ok(p); }).sort(function (a, b) { return b.WAR - a.WAR; }).slice(0, nFA);
    var core = function (p) { return !!DP.core && DP.core(p); }, by = E.P.filter(function (p) { return p.gm && p.gm !== t && ok(p); }).sort(function (a, b) { return b.WAR - a.WAR; }), others = by.filter(function (p) { return !core(p); });
    var own = others.slice(0, nOwned), last = own[own.length - 1], space = nCheap && E.rosters[t] ? E.teamCap(t)[0].space : null, C = DP.early && DP.early(0) ? {} : E.contention(), sells = function (p) { return C[p.gm] && C[p.gm].tier === 'out' ? 1 : 0; };
    if (left && last) by.forEach(function (p) { if (p.WAR >= last.WAR && core(p)) left.push(p); });
    var cheap = space === null ? [] : others.slice(nOwned).filter(function (p) { return (p.sal26 || 0) <= space + 1e-9; }).sort(function (a, b) { return sells(b) - sells(a) || b.WAR - a.WAR; }).slice(0, nCheap);
    return fa.concat(own, cheap);
  };
  // one candidate: { p, po, ch, dPo, dCh, from: {t, dPo, dCh} }
  // done given (both): the season is simulated a slice at a time, so a phone keeps responding (one candidate in one go
  // froze a phone-speed CPU for over a second; the numbers are the same); alive() false stops it
  DP.pathEval = function (t, p, base, n, done, alive) {
    var E = DP.E, R = {}, teams = [t];
    R[t] = E.rosters[t].concat([p]);
    if (p.gm && p.gm !== t) { R[p.gm] = E.rosters[p.gm].filter(function (q) { return q.id !== p.id; }); teams.push(p.gm); }
    var fin = function (res) {
      var by = {};
      res.forEach(function (r) { by[r.t] = r; });
      var out = { p: p, po: by[t].po, ch: by[t].champ, dPo: by[t].po - base[t].po, dCh: by[t].champ - base[t].champ };
      if (teams[1]) out.from = { t: teams[1], dPo: by[teams[1]].po - base[teams[1]].po, dCh: by[teams[1]].champ - base[teams[1]].champ };
      return out;
    };
    var o = { n: n, seed: SEED, weeks: E.weeksFor(R, teams) };
    if (!done) return fin(E.simSeason(o));
    o.alive = alive; o.then = function (res) { done(fin(res)); }; E.simSeason(o);
  };
  DP.pathBase = function (n, done, alive) {
    var fin = function (res) { var by = {}; res.forEach(function (r) { by[r.t] = r; }); return by; }, o = { n: n, seed: SEED };
    if (!done) return fin(DP.E.simSeason(o));
    o.alive = alive; o.then = function (res) { done(fin(res)); }; DP.E.simSeason(o);
  };

  // a card of the Trade Deadline page: runs when asked (about 20 seconds)
  DP.pathCard = function (card, q) {
    var E = DP.E, t = E.rosters[q.team] ? q.team : DP.state.team, n = +q.n || 1000, el = card;
    var h = '<h2>' + ui.icon('path') + 'Which one player would help most?</h2><div class="hint">Adds one player at a time to a team, picks its best lineup again for every week still to lock and plays the season out, with and without him. A model estimate, and what you would give up for him isn\'t counted: price the whole deal in the Trade Machine.</div>';
    // after the trade deadline only free agents can still be added; with no lineup left to lock there is nothing to search
    var shut = E.tradesClosed(), none = E.lockWeek() === null || (t && E.poOut(t));
    if (DP.early(0)) { el.innerHTML = h + DP.earlyHtml(0, t); return; }
    if (none) h += '<div class="callout">' + (E.lockWeek() === null ? 'No lineup locks left this season, so no player can change it.' : esc(U.teamName(t)) + ' has no matchup left this season.') + ' The <a href="#/offseason">Offseason Planner</a> is for what comes next.</div>';
    h += '<div class="controls"><label>Team ' + ui.teamSelect('pt-team', t, 'Choose a team…') + '</label><label>Seasons per player <select id="pt-n">' + [500, 1000, 2000].map(function (x) { return '<option value="' + x + '"' + (x === n ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label><button class="btn" id="pt-go"' + (t && !none ? '' : ' disabled') + '>▶ Run the search</button></div>';
    h += '<div id="pt-out">' + (none ? '' : t ? '<p class="small muted">Checks the ' + (shut ? '30 best free agents (trades are closed since the deadline' : '12 best free agents, the 24 best players on other teams (the ones probably not for sale left out) and the 8 best others whose salary fits ' + esc(U.poss(U.teamName(t))) + ' cap space, from teams that aren\'t contending first (') + (shut ? '; ' : '') + 'by projected ' + DP.sy(0) + ' WAR): about ' + Math.max(5, Math.round((shut ? 30 : 44) * n / 2000)) + ' seconds at ' + n + ' seasons each. Your device does the work; nothing leaves it.</p>' : '<div class="callout">Pick a team.</div>') + '</div>';
    el.innerHTML = h;
    // another team or number of seasons draws the card again, not the page; the address keeps them
    var again = function (o) { U.setQuery({ team: o.team === DP.state.team ? '' : o.team, n: +o.n === 1000 ? '' : o.n }); DP.pathCard(card, o); };
    U.qs('#pt-team', el).addEventListener('change', function (e) { again({ team: e.target.value, n: n }); });
    U.qs('#pt-n', el).addEventListener('change', function (e) { again({ team: t, n: e.target.value }); });
    var go = U.qs('#pt-go', el);
    go.addEventListener('click', function () {
      go.disabled = true;
      var out = U.qs('#pt-out', el), left = [], C = shut ? DP.pathCandidates(t, 30, 0, 0) : DP.pathCandidates(t, 12, 24, 8, left), rows = [], i = 0, base = null, site = null;
      // (with its own injured players back, as the rentals' "Buyers with room" above: a player "fit" the $22.7M of a team that has none left once they are)
      var ir = E.capWithIR(t), space = ir.low, back = ir.back.length > 0 && ir.low < ir.space - 0.0005, room = (space < 0 ? 'cap, which it is ' + U.m(-space) + ' over' : U.m(space) + ' of cap space') + (back ? ' once its injured players are back (' + (ir.space < 0 ? U.m(-ir.space) + ' over' : U.m(ir.space) + ' of space') + ' today)' : '');
      // the odds shown are the site's own (E.baseSim: 1,500 seasons, what every page shows) plus each player's change,
      // which is measured on this page's own run with and without him on the same random draws (seventh HQ usability
      // test: the baseline read 5.5% / 34% here and 5.3% / 36% everywhere else)
      var byT = function (res) { var by = {}; res.forEach(function (r) { by[r.t] = r; }); return by; };
      var cl = function (x) { return Math.max(0, Math.min(1, x)); };
      var baseTxt = function () { return 'Baseline: ' + esc(U.teamName(t)) + ' ' + DP.poPct(site[t].champ, 1) + ' title, ' + DP.poPct(site[t].po) + ' playoffs (the season odds every page shows). '; };
      out.innerHTML = '<p class="small muted" id="pt-prog" data-simrun="#pt-go">Simulating the baseline…</p><div class="tbl-wrap"><table class="t" id="pt-tab"><thead><tr><th>Player</th><th class="num">Title odds</th><th>Owner</th><th class="num" title="This season\'s salary (a free agent\'s: what Fantrax lists for him)">Salary</th><th title="Against ' + esc(U.poss(U.teamName(t)) + ' ' + room) + ': over = salary you\'d have to send back in the deal">Cap fit</th><th class="num">WAR</th><th class="num">Value</th><th class="num">Playoffs</th><th>His old team</th><th class="num">Title pts per value</th></tr></thead><tbody></tbody></table></div>';
      var draw = function () {
        var s = rows.slice().sort(function (a, b) { return b.dCh - a.dCh || b.dPo - a.dPo; }), tb = U.qs('#pt-tab tbody', out); if (!tb) return;
        tb.innerHTML = s.map(function (r) {
          var v = r.p.DV || 0;
          var sal = r.p.gm ? r.p.sal26 || 0 : DP.faSalary(r.p), over = sal - space;
          // a change under half a point reads as no change, not "0 → 100%" (eighth HQ usability test)
          var chg = function (d, base, dig) { return Math.abs(d) < 0.005 ? '<span class="faint">' + DP.poPct(cl(base + d), dig) + ', no change</span>' : '<b>' + ui.delta(d * 100, dig) + '</b> <span class="faint">→ ' + DP.poPct(cl(base + d), dig) + '</span>'; };
          return '<tr><td>' + ui.pcell(r.p, { pos: 1 }) + '</td><td class="num nowrap">' + chg(r.dCh, site[t].champ, 1) + '</td><td>' + ui.owner(r.p) + '</td>' +
            '<td class="num">' + (r.p.gm ? U.sal(sal) : '<span class="faint">' + U.m(sal) + '</span>') + '</td><td class="small nowrap">' + (over <= 1e-9 ? '<span class="good">fits</span>' : back && sal <= ir.space + 1e-9 ? '<span class="warn">fits today, ' + U.m(over) + ' over with IR back</span>' : '<span class="bad">' + U.m(over) + ' over</span>') + '</td>' +
            '<td class="num">' + U.fmt(r.p.WAR, 1) + '</td><td class="num">' + U.fmt(v, 1) + '</td><td class="num nowrap">' + chg(r.dPo, site[t].po, 0).replace('<b>', '').replace('</b>', '') + '</td>' +
            '<td class="small">' + (r.from ? ui.delta(r.from.dCh * 100, 1) + ' title' : '<span class="faint">free agent</span>') + '</td><td class="num">' + (v > 0.5 && r.dCh > 0 ? U.fmt(r.dCh * 100 / v, 2) : '–') + '</td></tr>';
        }).join('');
      };
      // one simulated season a slice at a time (a candidate in one go froze a phone-speed CPU for over a second)
      var alive = function () { return document.body.contains(out); };
      var step = function () {
        if (!alive()) return;
        if (!site) {
          if (E._bsim && E._bsim.v === E.version) site = byT(E._bsim.res);
          else return E.simSeason({ n: 1500, alive: alive, then: function (b) { if (!E._bsim || E._bsim.v !== E.version) E._bsim = { v: E.version, n: 1500, res: b }; site = byT(b); setTimeout(step, 20); } });
        }
        if (!base) return DP.pathBase(n, function (b) { base = b; var pr = U.qs('#pt-prog', out); if (pr) pr.innerHTML = baseTxt() + 'Checking players: 0 of ' + C.length + '…'; return setTimeout(step, 20); }, alive);
        if (i < C.length) {
          return DP.pathEval(t, C[i], base, n, function (r) {
            rows.push(r); i++;
            var pr2 = U.qs('#pt-prog', out); if (pr2) pr2.innerHTML = baseTxt() + (i < C.length ? 'Checking players: ' + i + ' of ' + C.length + '…' : 'Done: ' + C.length + ' players, ' + n + ' seasons each.');
            draw(); setTimeout(step, 20);
          }, alive);
        }
        go.disabled = false; var pr3 = U.qs('#pt-prog', out); if (pr3) delete pr3.dataset.simrun;
        out.insertAdjacentHTML('beforeend', '<p class="small muted">Title odds and playoffs: the change in ' + esc(U.poss(U.teamName(t))) + ' odds with him added (percentage points), measured on this page\'s own ' + n + ' simulated seasons with and without him on the same simulated luck (so small differences are noise), and added to the baseline above. Salary is this season\'s (a free agent\'s is what Fantrax lists for him, usually ' + U.m(E.RULES.minSalary) + '); cap fit is against ' + esc(U.poss(U.teamName(t)) + ' ' + room) + ', and "over" is salary that would have to go back the other way. His old team: the change in their title odds without him. Title pts per value: title-odds points per point of his dynasty value, a rough "bang for the buck" for a win-now move. The Trade Machine runs its own 1,500 seasons on different random numbers, so the same player can read a point or two apart there; trust the difference between rows here, and the full deal there.' + (left.length ? ' Left out, probably not for sale: ' + left.slice(0, 5).map(function (p) { return esc(p.n); }).join(', ') + (left.length > 5 ? ' and ' + (left.length - 5) + ' more' : '') + '.' : '') + '</p>');
      };
      setTimeout(step, 30);
    });
  };
})();
