/* Dynasty Puck HQ - Who could want a player, and why a deal could or couldn't work (the owner, 2026-12-24: "I really want different things to be
   considered on why could certain things work"; "I have a few potential suitors for Timo Meier and it only recommends one team").
   DP.fitSay(t, gets, gives, u, from)   the reasons for team t to do it and what stands in the way, from what the site knows: the categories it is weak in,
                                  the lineup and who is hurt, the race it is in, contracts and team control, both seasons' cap. u: its use value (E.useValue).
                                  from: the team that sends him, when it could add cap space
   DP.suitors(p, me, o)           every other team, best first: {t, u, pro, con, deals, tier: 'yes' | 'maybe' | 'no'}. o.deals: what the Trade Finder found
   DP.suitorsHtml(L, p, me)       the card on "Trade away"
   DP.partSay(t, p, u)            the other side of it: why t might let p go, and why not. u: what t loses with him (E.useValue(t, [], [p]))
   DP.getHtml(p, me, o)           the card on "Acquire": would his team part with him, and what he would do for you
   Test: tools/test/check_suitors.js, tradepages_check.js */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  var WEAK = 8, CAT = 0.15, POS = { F: 'forward', D: 'defenseman', G: 'goalie' }, ALL = { F: 'forwards', D: 'defensemen', G: 'goalies' };
  // "goals-against average", without "(lower wins)"; an abbreviation as it is
  function name(c) { var n = c.name.replace(/ \([^)]*\)/, ''); return /^\d/.test(n) ? n.toLowerCase() : /^(?!Corsi)[A-Z][a-z]/.test(n) ? n.charAt(0).toLowerCase() + n.slice(1) : n; }
  function and(l) { return l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l.join(''); }

  // where he would stand among a team's healthy players at his position this season: 1 = its best
  // where he stands on a depth chart goes by his value when he plays: the games he already missed don't count against him (with p.WAR, a No. 2
  // defenseman back from a long injury was the eighth)
  function W(p) { return DP.E.seasonWar(p); }
  function place(t, p, gives) {
    var E = DP.E, lw = E.lockWeek(), out = {}; gives.forEach(function (x) { out[x.id] = 1; });
    return 1 + E.rosters[t].filter(function (q) { return q !== p && q.r && q.slot === p.slot && !out[q.id] && W(q) > W(p) && !(lw !== null && E.injuredOut(q, lw + 1)); }).length;
  }

  // his team's past next season as well: a minors contract, signed that far, or its to sign again when the contract ends (a 24-year-old whose
  // contract runs one more season and then goes back to the auction was "theirs for years")
  function years(p) { var d = DP.E.nextDecision(p); return p.ct === 'MNR' || typeof (p.cy || [])[2] === 'number' || !!d && d.why !== 'age'; }

  DP.fitSay = function (t, gets, gives, u, from) {
    var own = t === DP.state.team, they = own ? 'you' : 'they', their = own ? 'your' : 'their', them = own ? 'you' : 'them', E = DP.E, late = E.nextOnly(), y = late && E.YEARS[1] ? 1 : 0, C = E.contention()[t].at(y), pro = [], con = [], rank = DP.teamSummary()[t].rank, lw = E.lockWeek();
    // (somebody still in the minors, or projected for next to nothing, is no reason for this season either way)
    var main = gets.filter(function (p) { return p.r && W(p) > 0; }).sort(function (a, b) { return W(b) - W(a); })[0], start = E.RULES.lineup || { F: 12, D: 6, G: 2 }, he = main && gets.length > 1 ? esc(main.n) : 'He';
    // 1. the categories, this season: what he adds where the team is weak; else where he adds most
    if (!late && u.by0 && main) {
      // (only a category one of them plays in: a goalie "helped" with Corsi, because the defenseman who left for him cost some)
      var can = function (c) { return gets.some(function (p) { return p.r && (c.grp === 'G' ? p.slot === 'G' : c.k === 'PtD' ? p.slot === 'D' : p.slot !== 'G'); }); };
      var by = E.CATS.map(function (c, i) { return { l: name(c), g: u.by0[i], r: rank[i], can: can(c) }; }).filter(function (x) { return x.can && x.g >= CAT; }).sort(function (a, b) { return b.g - a.g; }), weak = by.filter(function (x) { return x.r >= WEAK; }).slice(0, 2);
      if (weak.length) pro.push('Helps where ' + they + ' are weak: ' + and(weak.map(function (x) { return esc(x.l) + ' (' + U.ord(x.r) + ')'; })));
      else if (by.length) pro.push('Adds most in ' + and(by.slice(0, 2).map(function (x) { return esc(x.l) + ' (' + U.ord(x.r) + ' now)'; })));
    }
    // 2. the lineup
    if (!late && main) {
      var n = place(t, main, gives), S = start[main.slot] || 1, hurt = E.rosters[t].filter(function (q) { return q.r && q.slot === main.slot && gives.indexOf(q) < 0 && W(q) > 0 && lw !== null && E.injuredOut(q, lw + 1); });
      // a hole he would fill: fewer healthy ones better than a free agent (W above 0) than spots, by a sixth of them (2 forwards, a defenseman, a goalie), on a
      // team that can still make the playoffs, and the deal takes none of them away for him. Three buyers of this season had one such position each, and each bought there (docs/BUILD_NOTES.md)
      var able = function (l) { return l.filter(function (q) { return q.r && q.slot === main.slot && W(q) > 0 && !(lw !== null && E.injuredOut(q, lw + 1)); }).length; }, fit = able(E.rosters[t]), hole = S - fit >= S / 6 && able(gets) > able(gives) && E.contention()[t].po >= 0.1;
      var good = '<span title="Healthy, and projected better than a free agent">worth starting</span>';
      // (one who is out: from when he is back, and nothing when that isn't this season: "would start for them" stood beside "is out hurt, for months")
      var off = lw !== null && E.injuredOut(main, lw + 1), back = off ? ' once he is back' : '', gone = off && main.inj[2] === 'Season';
      if (gone) hole = false;
      else if (n <= Math.ceil(S / 2)) pro.push(he + ' would be ' + their + ' No. ' + n + ' ' + POS[main.slot] + back + (!hole ? '' : fit ? ', with only ' + fit + ' ' + good + ' for ' + S + ' spots' : ', with none ' + good + ' now'));
      else if (n <= S) pro.push(hole ? he + ' would fill a hole: only ' + fit + ' ' + (fit === 1 ? POS : ALL)[main.slot] + ' ' + good + ' for ' + S + ' spots' : he + ' would start for ' + them + ' (No. ' + n + ' of ' + S + ' ' + ALL[main.slot] + ')' + back);
      // (never beside a gain for this season: "he wouldn't start for you" stood under Barkov's +2.3 category wins to Book Hockey HC's lineups)
      else if (gets.length > 1 || u.g0 < 0.3) con.push(he + ' wouldn\'t start for ' + them + ': ' + (n - 1) + ' better ' + ALL[main.slot] + ', ' + S + ' spots');
      if (hurt.length) pro.push(hurt.length === 1 ? esc(hurt[0].n) + ' is out' : hurt.length + ' of ' + their + ' ' + ALL[main.slot] + ' are out');
    }
    // (who would come hurt: the cards beside the deal have his badge, the reasons said nothing about it)
    if (!late && lw !== null) gets.filter(function (p) { return p.r && E.injuredOut(p, lw + 1); }).forEach(function (p) {
      con.push((gets.length > 1 ? esc(p.n) : 'He') + (p.inj[4] ? ' is holding out for a contract' : ' is out hurt' + ({ Season: ', for the season', Months: ', for months', 'Week-to-week': ', week to week' }[p.inj[2]] || '')));
    });
    // 3. what the team is playing for
    // "too early": only when most of what they are projected to give comes this season and the next (it stood beside +20 category wins for them: Cale Makar, 28, signed for years)
    var give = function (n) { return E.sum(gets.map(function (p) { return E.sum((p.yVal || []).slice(y, n).map(function (v) { return Math.max(0, v); })); })); };
    var old = gets.length && gets.every(function (p) { return p.age && U.ageNow(p) >= 28; }) && 2 * give(y + 2) >= give(), kid = gets.filter(DP.HOLD_AGE ? function (p) { return p.age && U.ageNow(p) < DP.HOLD_AGE && !DP.pendingUFA(p) && years(p); } : Boolean)[0];
    if (C.tier === 'contender') { if (!late && u.g0 >= 0.3) pro.push('In the title race, so this season counts most for ' + them); else if (y && gets.length && u.total >= DP.DEAL_MIN) pro.push('In the title race for ' + DP.sy(1) + ' as projected today, so that season counts most for ' + them); }
    else if (C.tier === 'bubble') { if (!late && u.g0 >= 0.3) { var po = E.contention()[t].po; pro.push((po >= DP.PO_IN ? 'Likely to make the playoffs (' : 'Fighting for a playoff spot (') + DP.poPct(po, 0) + ')'); } }
    // (first: a deal's card shows two reasons a side, and "Ryan Hartman would start for them" hid the 20-year-old who came with him)
    else if (C.tier === 'out') { if (kid) pro.unshift('Building for later, and ' + (gets.length > 1 ? esc(kid.n) : 'he') + ' is ' + Math.floor(U.ageNow(kid)) + ' and ' + (own ? 'yours' : 'theirs') + ' for years'); else if (old) con.push('Not contending: ' + (gets.length > 1 ? 'they are ' + gets.map(function (p) { return Math.floor(U.ageNow(p)); }).join(' and ') : 'he is ' + Math.floor(U.ageNow(gets[0]))) + ', and most of what ' + (gets.length > 1 ? 'they give' : 'he gives') + ' comes too early for ' + them); }
    // 4. the contract
    var ends = !late && gets.filter(DP.pendingUFA)[0], next = gets.filter(function (p) { return p.cy && typeof p.cy[1] === 'number' && p.ct !== 'MNR'; })[0];
    if (ends && C.tier !== 'contender') con.push(gets.length > 1 ? esc(ends.n) + '\'s contract ends this season' : 'His contract ends this season');
    else if (next && next === main && next.surplus > 1) pro.push('A good contract: ' + U.sal(next.sal26) + ', and the market would pay ' + U.m(next.sal26 + next.surplus, 1));
    // 5. the cap, this season and next
    // (what the rules ask for on the day, as the lists say beside a deal ("they $3.0M over cap"); what it takes once their injured are back after it: "No cap
    // room: $9.50M has to come back" stood over a team with $8.5M of room)
    var c = DP.tradeCap(t, gets, gives), today = -c.space, back = -c.low, hurtBack = ' once ' + their + ' injured are back';
    // (or the other team sends that much cap space with him, when it has that much left once its own injured are back: four of this season's first five trades had cap space in them)
    var f = !c.ok && from && !y ? DP.tradeCap(from, gives, gets) : null, send = f && Math.min(f.space, f.low) >= Math.ceil(Math.max(today, back) * 10 - 1e-6) / 10 ? (from === DP.state.team ? 'you' : 'they') + ' send cap space' : '';
    if (!c.ok) con.push(today < 0.0005 ? 'Cap room today, but ' + U.m(back) + ' over' + hurtBack + (send && ', unless ' + send) : 'No cap room: ' + U.m(today) + ' has to ' + (own ? 'go' : 'come back') + (back - today > 0.005 ? ', ' + U.m(back) + hurtBack : '') + (send && ', or ' + send));
    if (!y && E.YEARS[1]) {
      var out = {}, s1; gives.forEach(function (p) { out[p.id] = 1; }); s1 = E.teamCap(t, E.rosters[t].filter(function (p) { return !out[p.id]; }).concat(gets))[1];
      if (s1.space < -0.0005 && gets.some(function (p) { return p.cy && p.cy[1] > 0; })) con.push(U.m(-s1.space) + ' over the ' + DP.sy(1) + ' cap with ' + (gets.length > 1 ? 'them' : 'him'));
    }
    // (a team that wants somebody young for later only: "+2.7 for them" stood over an empty card)
    if (!pro.length && !y && E.YEARS[1] && u.total >= DP.DEAL_MIN && u.later >= 0.7 * u.total) pro.push((gets.length > 1 ? 'They' : 'He') + ' would help ' + them + ' most from ' + DP.sy(1) + ' on');
    // (after the trade deadline and in the summer nothing about this season is said, and half the teams stood there without a word why)
    if (y && !pro.length && gets.length && u.total >= DP.DEAL_MIN) pro.push(c.ok && !c.still ? 'Cap room for ' + (gets.length > 1 ? 'them' : 'him') + ' in ' + DP.sy(1) + ': ' + U.m(Math.max(0, c.space)) + ' left after it' : (gets.length > 1 ? 'They' : 'He') + ' would help ' + them + ' from ' + DP.sy(1) + ' on');
    return { pro: pro, con: con, cap: c };
  };

  // Would his team let him go: from the same facts as above. A reason to keep him that DP.core knows (young and theirs for years, or a haul paid) comes with its words
  DP.partSay = function (t, p, u) {
    var E = DP.E, late = E.nextOnly(), y = late && E.YEARS[1] ? 1 : 0, C = E.contention()[t].at(y), pro = [], con = [], age = p.age ? Math.floor(U.ageNow(p)) : 0, start = E.RULES.lineup || { F: 12, D: 6, G: 2 }, own = t === DP.state.team;
    var their = own ? 'your' : 'their', them = own ? 'you' : 'them', core = DP.core(p), came = DP.justGot(p), ends = !late && DP.pendingUFA(p), n = p.r && W(p) > 0 ? place(t, p, []) : 0, S = start[p.slot] || 1, reg = !late && n && n <= S;   // (n 0: in the minors, or no better than a free agent)
    // for it
    if (C.tier === 'out' && !core) { if (ends) pro.push('Not contending, and his contract ends this season: after it he can go to anybody'); else if (age >= 28) pro.push('Not contending, and he is ' + age); }
    else if (ends && C.tier === 'bubble') pro.push('His contract ends this season: after it he can go to anybody');
    var s1 = !y && E.YEARS[1] ? E.teamCap(t)[1].space : 0, next = p.cy && typeof p.cy[1] === 'number' ? p.cy[1] : 0;
    if (s1 < -0.0005 && next > 0.0005) pro.push('Over the ' + DP.sy(1) + ' cap by ' + U.m(-s1) + ' as it stands; he counts ' + U.m(next));
    if (p.surplus < -1 && p.ct !== 'MNR') pro.push('He costs more than the market would pay: ' + U.sal(p.sal26) + ' against ' + U.m(Math.max(0, p.sal26 + p.surplus), 1));
    if (!late && C.tier === 'contender' && (n > S || !n) && u.g0 > -0.1) pro.push('In the title race, and he ' + (n ? 'isn\'t in ' + their + ' best lineup (' + (n - 1) + ' better ' + ALL[p.slot] + ', ' + S + ' spots)' : 'doesn\'t help ' + them + ' this season'));
    else if (!late && n > S && u.g0 > -0.3) pro.push('He isn\'t in ' + their + ' best lineup: ' + (n - 1) + ' better ' + ALL[p.slot] + ', ' + S + ' spots');
    else if (!core && !reg && u.total > -DP.DEAL_MIN) pro.push('He adds little to ' + their + ' lineups');
    // against it
    if (core) con.push(DP.holdSay(p).replace(/^\d/, function (x) { return 'He is ' + x; }).replace(/^[yt](?=ou |hey )/, function (x) { return x.toUpperCase(); }));
    if (came && !(core && DP.holdPaid(p))) con.push((own ? 'You' : 'They') + ' only got him on ' + new Date(came.d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }));
    if (reg && u.g0 <= -0.3 && C.tier === 'contender') con.push('In the title race, and he is ' + their + ' No. ' + n + ' ' + POS[p.slot]);
    else if (reg && C.tier === 'bubble' && u.g0 <= -1) con.push('In the playoff race, and he ' + (n <= Math.ceil(S / 2) ? 'is ' + their + ' No. ' + n + ' ' + POS[p.slot] : 'starts for ' + them + ' (No. ' + n + ' of ' + S + ' ' + ALL[p.slot] + ')'));
    else if (reg && n <= Math.ceil(S / 2)) con.push('He is ' + their + ' No. ' + n + ' ' + POS[p.slot]);
    if (!core && p.ct === 'MNR' && u.total <= -2) con.push('He counts $0 against ' + their + ' cap on his minors contract');
    if (!core && p.surplus > 1 && p.ct !== 'MNR' && next > 0.0005) con.push('A good contract for ' + them + ': ' + U.sal(p.sal26) + ', and the market would pay ' + U.m(p.sal26 + p.surplus, 1));
    return { pro: pro, con: con };
  };

  // the card on "Acquire": both halves of the question, side by side
  DP.getHtml = function (p, me, o) {
    var E = DP.E, t = p.gm, a = DP.partSay(t, p, E.useValue(t, [], [p], o.L)), u = E.useValue(me, [p], [], o.L, o.punt), b = DP.fitSay(me, [p], [], u, t);
    var half = function (h, x, none) { return '<div class="su"><div class="su-h"><b>' + h + '</b></div>' + list(x) + (x.pro.length || x.con.length ? '' : '<p class="small muted">' + none + '</p>') + '</div>'; };
    return '<div class="card su-c"><h2>Could it work?</h2><p class="small muted">Reasons from the site\'s projections, contracts and cap. What the manager thinks of him you have to ask.</p><div class="su-g2">' +
      half('Would ' + U.teamChip(t, { link: 1 }) + ' let him go?', a, 'Nothing in the numbers speaks for it or against it.') + half('What he would do for you', b, 'He would add little to your lineups.') + '</div></div>';
  };

  function legal(x) { return x.fit.mine.ok && x.fit.theirs.ok; }
  // how far over the cap a deal leaves a side ($M), and that in words, as the list below has it: today, or once the injured are back
  function short(c) { return c.ok ? 0 : c.space < -0.0005 ? -c.space : -c.low; }
  function needs(x) { return [['you', x.fit.mine], ['they', x.fit.theirs]].filter(function (y) { return !y[1].ok; }).map(function (y, i) { var v = short(y[1]); return y[0] + ' need ' + U.m(v, v < 0.095 ? 2 : 1) + (i ? '' : ' cap space') + (y[1].space < -0.0005 ? '' : ' with IR back'); }).join(', '); }
  // deals: {team: [{mine, theirs, score, ...}]}, the returns the Trade Finder found, best for both first
  DP.suitors = function (p, me, o) {
    var E = DP.E, L = o.L, D = o.deals || {};
    return E.teams.filter(function (t) { return t !== me && !DP.sentBack(p, t); }).map(function (t) {
      var u = o.use ? o.use(t) : E.useValue(t, [p], [], L), f = DP.fitSay(t, [p], [], u, me), d = (D[t] || []).filter(function (x) { return x.mine > 0 && x.theirs > -0.3; });
      // (what fits both caps first; one that doesn't says so on its button: a team short of room is still a team that wants him;
      // and first what they would send: somebody "hard to get" (built: pages-trade.js give) after the others, and his button says it, as in the list below)
      var at = function (x) { return (x.built ? 2 : 0) + (legal(x) ? 0 : 1); }; d = [0, 1, 2, 3].reduce(function (l, k) { return l.concat(d.filter(function (x) { return at(x) === k; })); }, []);
      // (none that fits: beside the best one the one that comes closest to it, when that saves half. "$3.32M has to come back" stood over two $0 prospects)
      if (d.length > 2 && at(d[0]) === 1) { var gap = function (x) { return short(x.fit.mine) + short(x.fit.theirs); }, near = d.filter(function (x) { return at(x) === 1; }).sort(function (a, b) { return gap(a) - gap(b); })[0]; if (near !== d[0] && gap(near) <= gap(d[0]) / 2) d = [d[0], near]; }
      // a team that wants him and has something that helps you; one that would take him; one that has little use for him
      var tier = u.total < DP.DEAL_MIN ? 'no' : d.length ? 'yes' : 'maybe';
      if (!d.length && tier !== 'no') f.con.push('No return of about his value helps both of you');
      return { t: t, u: u, pro: f.pro, con: f.con, cap: f.cap, deals: d.slice(0, 2), tier: tier };
    }).sort(function (a, b) { var k = { yes: 0, maybe: 1, no: 2 }; return k[a.tier] - k[b.tier] || b.u.total - a.u.total; });
  };

  function li(x, how) { return '<li class="' + how + '">' + ui.icon(how === 'pro' ? 'tick' : 'alert') + '<span>' + x + '</span></li>'; }
  function list(x) { return '<ul class="su-l small">' + x.pro.slice(0, 4).map(function (s) { return li(s, 'pro'); }).join('') + x.con.slice(0, 3).map(function (s) { return li(s, 'con'); }).join('') + '</ul>'; }
  DP.suitorsHtml = function (L, p, me, o) {
    var yes = L.filter(function (x) { return x.tier === 'yes'; }), may = L.filter(function (x) { return x.tier === 'maybe'; }), no = L.filter(function (x) { return x.tier === 'no'; });
    var row = function (x) {
      return '<div class="su"><div class="su-h">' + U.teamChip(x.t, { link: 1, b: 1 }) + ' ' + DP.tierBadge(x.t, 1) + '<span class="su-g" title="What he is worth to them over all seasons, in category wins (use value)">' + ui.delta(x.u.total, 1) + ' <span class="muted small">for them</span></span></div>' +
        list(x) +
        (x.deals.length ? '<div class="su-d small"><span class="muted">Could send</span> ' + x.deals.map(function (d) { return '<a class="btn sm" href="' + o.link(d) + '">' + o.name(d) + (d.built || !legal(d) ? ' <span class="su-x">' + [d.built ? 'hard to get' : '', legal(d) ? '' : needs(d)].filter(Boolean).join(', ') + '</span>' : '') + '</a>'; }).join(' ') + '</div>' : '') + '</div>';
    };
    var first = yes.concat(may), more = first.slice(6);
    return '<div class="card su-c"><h2>Who could want ' + esc(p.n) + '</h2><p class="small muted">Every other team, by how much he would do for it' + (yes.length && may.length ? '; the ones with something that helps you come first' : '') + '. Reasons from the site\'s projections, contracts and cap; what a manager thinks of him you have to ask.</p>' +
      (first.length ? '<div class="su-g2">' + first.slice(0, 6).map(row).join('') + '</div>' : '<p class="muted">No team gets much out of him right now.</p>') +
      (more.length ? '<details class="fine"><summary>' + (more.length === 1 ? 'One more team' : more.length + ' more teams') + ' that could use him</summary><div class="su-g2">' + more.map(row).join('') + '</div></details>' : '') +
      (no.length ? '<details class="fine"><summary>' + (no.length === 1 ? 'One team' : no.length + ' teams') + ' with little use for him</summary><ul class="list-plain small su-n">' + no.map(function (x) { return '<li>' + U.teamChip(x.t, { link: 1 }) + ' ' + DP.tierBadge(x.t, 1) + ' <span class="muted">' + (x.con[0] || 'He adds little to their lineups') + '</span></li>'; }).join('') + '</ul></details>' : '') + '</div>';
  };
})();
