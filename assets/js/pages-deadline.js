/* Dynasty Puck HQ - the Trade Deadline page (#/deadline). Playoff odds and matchup win chances come from pages-season.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};

  // ------------------------------------------------------------ Trade deadline hub
  // what a player's 10% hometown discount would be worth at the 2027 auction, on the model's price (bid sets the term)
  DP.htdValue = function (p) {
    var E = DP.E, A = E.auctionPrice(p, 1); if (!A) return null;
    var pctOff = E.RULES.htdPct || 0, yrs = A.term || 1;
    return { price: A.mid, lo: A.lo, hi: A.hi, term: yrs, perYr: A.mid * pctOff, total: A.mid * pctOff * yrs };
  };
  DP.pages.deadline = {
    title: 'Trade Deadline',
    render: function (el, hsh) {
      var E = DP.E, me = DP.state.team, TS = DP.teamSummary(), C = E.contention();
      var dl = E.RULES.tradeDeadline ? new Date(E.RULES.tradeDeadline) : null, cd = dl && !isNaN(dl) ? DP.countdown(dl) : null;
      // shut: past the deadline with the season still on (no deal can be made); past: the deadline is behind us either way
      var shut = E.tradesClosed(), past = E.nextOnly(), P = function (r) { return past ? r.c.at(1) : { tier: r.c.tier, odds: r.c.champ, k: r.c.k[0] }; }, due = DP.early(past ? 1 : 0);
      var h = '<div class="page-head"><h1>' + ui.icon('deadline') + 'Trade Deadline</h1><p class="sub">' + (past ? 'What the deadline settled: who carries a hometown discount to the ' + DP.yr(1) + ' auction, and where every team stands for ' + DP.sy(1) + '.' : 'Who is buying, who is selling, the rentals on the market and what the hometown discount is worth.') + (due ? ' Auction' : ' Status and odds come from the season sim; auction') + ' prices are the Offseason Planner\'s estimates.</p></div>';
      // on the last day: hours and minutes ("0 days 0 hours" at 11:30 PM said nothing)
      var cdBox = function (n, l) { return '<div><div class="cd-n num">' + n + '</div><div class="cd-l">' + l + '</div></div>'; };
      if (cd) h += '<div class="countdown">' + (cd.d ? cdBox(cd.d, cd.d === 1 ? 'day' : 'days') + cdBox(cd.h, cd.h === 1 ? 'hour' : 'hours') : cdBox(cd.h, cd.h === 1 ? 'hour' : 'hours') + cdBox(cd.m, cd.m === 1 ? 'minute' : 'minutes')) + '<div class="cd-t">until the deadline: <b>' + esc(E.deadlineText()) + '</b>. ' +
        'Trades made after it wait for the offseason, and a player traded after it brings his new team no hometown discount at the ' + DP.yr(1) + ' auction.</div></div>';
      else h += DP.deadlineNote ? DP.deadlineNote() : '<div class="callout warn">The trade deadline has passed.</div>';
      var mt = me && C[me] && !past ? C[me].tier : '', st = mt ? DP.strategy(me) : {};   // your own side of the market before everybody's
      if (me && DP.dealSearchUi && !shut) h += '<div class="u-mb card"><h2>Deals worth a call</h2>' + (mt ? '<p>' + U.teamChip(me, { b: 1 }) + ' ' + DP.tierBadge(me) + (due ? ' <b>' : ' ' + DP.poPct(C[me].champ, 1) + ' title odds: <b>') + esc(st.short) + '</b>. <a href="' + U.hash('team', me, { view: 'strat', at: 'tj-strat' }) + '">' + (mt === 'contender' || st.key === 'in' || st.lean === 'buy' ? 'Who to buy, and from whom' : mt === 'out' || st.lean === 'sell' ? 'Who to sell, and to whom' : 'Who to buy or sell') + ' →</a></p>' : '') + '<p>The Trade Finder can search all ' + (E.teams.length - 1) + ' other teams for deals that are fair, fit both caps and help both sides' + (past || due ? '' : ', with your playoff odds after each') + '.</p><p><a class="btn" href="#/finder?mode=all">Search every team</a></p></div>';
      var mineCard = me ? '<div class="u-mt card flush"' + (past ? '' : ' data-fold="What each would cost you at the ' + DP.yr(1) + ' auction, and what the discount saves"') + '><h2>Your pending free agents</h2><div class="hint">' + (cd ? 'Keep them past the deadline and you pay ' + U.rule('htd') + ' less than your winning bid at the ' + DP.yr(1) + ' auction. Trade one away and his new team gets that discount instead, if the deal is done before the deadline.' : 'The deadline has passed: a player you have held since then, and still hold when he becomes a free agent, costs you ' + U.rule('htd') + ' less than your winning bid at the ' + DP.yr(1) + ' auction (the bid still sets the term). One picked up after the deadline doesn\'t qualify, and one traded away in the offseason gets no team the discount.') + '</div><div id="dl-mine" class="u-pad u-padb"></div></div>' : '';
      // before an auction nobody is a buyer or a seller yet: the teams' cap space and what they have signed
      if (due && !past) h += '<div class="card flush"><h2>Where every team stands</h2><div class="hint">' + esc(DP.earlyText(0, me)) + ' Buyers, sellers and rentals show up here once the lineups are set.</div><div id="dl-teams" class="u-pad u-padb"></div></div>' + mineCard;
      else if (past) h += mineCard + '<div class="u-mt card flush"><h2>Where every team stands for ' + DP.sy(1) + '</h2><div class="hint">' + (due ? esc(DP.earlyText(1, me)) + ' ' : 'Title share = how the players already under contract for ' + DP.sy(1) + ' compare with the other teams\' (an even share is ' + U.pct(1 / E.teams.length, 1) + '; the auction and the draft still change it). ') + (E.seasonOver() ? 'Cap space is ' + DP.sy(1) + '\'s, with the contracts already signed for it; the <a href="#/offseason">Offseason Planner</a> counts this summer\'s contract calls too.' : 'Cap space is this season\'s; the <a href="#/offseason">Offseason Planner</a> has next season\'s.') + '</div><div id="dl-teams" class="u-pad u-padb"></div></div>';
      else h += '<div class="card flush"><h2>Buyers and sellers</h2><div class="hint">Status goes by title odds. Cap space is today\'s; under it, what is left once the injured players due back this season count again. Weakest categories are for the rest of the season (three at most, only those in the bottom half of ' + E.teams.length + '). Sellers\' chips = their best players on deals that end within two seasons, without those who are probably not for sale. ' + DP.leanRule() + '</div><div id="dl-teams" class="u-pad u-padb"></div></div>';
      if (past) h += '<div class="u-mt card flush"><h2>The other teams\' pending free agents</h2><div class="hint">Contracts that end after this season with no re-sign rights: they go to the ' + DP.yr(1) + ' auction. "Hometown discount" = what his team saves there (' + U.rule('htd') + ' of the model\'s price, every year of the term the price sets) if it has held him since the deadline and still does when he becomes a free agent; everyone else pays the full bid. RFAs and ELCs aren\'t here: their team can re-sign them.</div><div id="dl-rent" class="u-pad u-padb"></div></div>';
      else if (!due) h += '<div class="u-mt card flush"><h2>Rentals: pending free agents on teams not contending</h2><div class="hint">Their contracts end after this season with no re-sign rights: they go to the ' + DP.yr(1) + ' auction. RFAs and ELCs aren\'t here: their team can re-sign them. "Hometown discount" = what the team that holds him from the deadline on saves there (' + U.rule('htd') + ' of the model\'s price, every year of the term).</div><div id="dl-rent" class="u-pad u-padb"></div></div>';
      if (!past && !due) h += mineCard;
      if (DP.pathCard && !due && (!past || shut)) h += '<div class="u-mt card" id="dl-path" data-fold="Try every realistic addition against your title odds"></div>';
      el.innerHTML = h;
      if (U.qs('#dl-path', el)) DP.pathCard(U.qs('#dl-path', el), (hsh && hsh.q) || {});
      var weak = function (t) { return DP.weakCats(TS[t], 3).map(function (c) { return E.CATS[c].l; }); };
      var fresh = [], chips = function (t) {   // (not one who came by trade days ago, notes.js: the line under the table names them)
        return E.rosters[t].filter(function (p) { return p.ct !== 'MNR' && p.r && p.yStatus && (p.yStatus[1] === 'UFA' || p.yStatus[2] === 'UFA'); }).sort(U.by(function (p) { return p.WAR; }, true))
          .filter(function (p) { return !DP.core || !DP.core(p) || DP.justGot(p); })   // (nor one his team is built around, or sent a haul for this season)
          .filter(function (p, i) { var x = DP.justGot(p); if (x && i < 2 && fresh.indexOf(p) < 0) fresh.push(p); return !x; }).slice(0, 2);
      };
      var over = E.seasonOver() && E.YEARS[1];   // next season's cap in the summer: this season's is spent
      var rows = E.teams.map(function (t) { return { t: t, c: C[t], s: TS[t], sp: E.teamCap(t)[over ? 1 : 0].space, ir: over ? null : E.capWithIR(t) }; });
      // (on a phone the status stands under the team's name: as a column of its own it was cut off at the edge)
      var ph = DP.C.phone(), win = function (r) { var x = P(r).tier; return past ? '<span class="badge ' + (x === 'contender' ? 'good' : x === 'bubble' ? 'warn' : 'info') + '">' + esc(E.TIER[x]) + '</span>' : DP.tierBadge(r.t); };
      ui.table(U.qs('#dl-teams', el), {
        rows: rows, sort: due ? 'sg' : 'champ', csv: 'deadline-buyers-sellers.csv', rowCls: function (r) { return r.t === me ? 'mine' : ''; },
        cols: [
          { k: 't', l: 'Team', v: function (r) { return U.teamName(r.t); }, f: function (r) { return U.teamChip(r.t, { link: 1, b: 1 }) + (ph && !due ? '<br>' + win(r) : ''); } },
          due ? { k: 'sg', ph: 1, l: 'Starters signed', cls: 'num', title: 'Starting places with a player signed for ' + DP.sy(due.y), v: function (r) { return due.by[r.t]; }, f: function (r) { return due.by[r.t] + ' of ' + due.one; } } : null,
          due || ph ? null : { k: 'tier', l: past ? 'Window ' + DP.sy(1) : 'Title window', title: 'Contender / in the mix / not contending, from ' + (past ? 'the projected title share' : 'the title odds') + ' (Power Rankings, This year or later)', v: function (r) { return P(r).k; }, f: win },
          due ? null : { k: 'champ', ph: 1, l: past ? 'Title share' : 'Title', cls: 'num', v: function (r) { return P(r).odds; }, f: function (r) { return DP.poPct(P(r).odds, 1); } },
          past || due ? null : { k: 'po', l: 'Playoffs', cls: 'num', v: function (r) { return r.c.po; }, f: function (r) { return DP.poPct(r.c.po); } },
          { k: 'sp', ph: 1, l: 'Cap space' + (over ? ' ' + DP.sy(1) : ''), cls: 'num', v: function (r) { return r.sp; }, f: function (r) { return '<span class="' + (r.sp < 1 ? 'bad' : '') + '">' + U.m(r.sp) + '</span>' + (r.ir ? DP.irBackNote(r.ir) : ''); } },
          past || due ? null : { k: 'weak', l: 'Weakest cats', cls: 'fa-nw', v: null, f: function (r) { return '<span class="small">' + weak(r.t).map(esc).join(', ') + '</span>'; } },
          past || due ? null : { k: 'chips', l: 'Sellers\' chips', cls: 'cw-l', title: 'A non-contender\'s two best players whose deals end within two seasons (then UFA), with projected ' + DP.sy(0) + ' WAR', v: null, f: function (r) { return r.c.tier === 'out' ? '<span class="small">' + chips(r.t).map(function (p) { return ui.plink(p) + ui.injBadge(p) + ' <span class="faint nw">' + U.fmt(p.WAR, 1) + ' WAR</span>'; }).join(', ') + '</span>' : '<span class="faint small">' + DP.laneText(r.t) + '</span>'; } },
          { k: 'go', l: '', v: null, f: function (r) { return r.t === me ? '' : '<a class="btn sm" href="' + U.hash('trade', null, { t: me ? me + ',' + r.t : r.t }) + '" aria-label="' + (E.tradesClosed() ? 'Plan an offseason trade with ' : 'Build a trade with ') + esc(U.teamName(r.t)) + '">' + (E.tradesClosed() ? 'Plan an offseason trade' : 'Build a trade') + '</a>'; }, csv: false }
        ].filter(Boolean)
      });
      var rent = due && !past ? [] : E.P.filter(function (p) { return p.gm && p.r && DP.pendingUFA(p) && C[p.gm] && (past ? p.gm !== me : C[p.gm].tier === 'out'); }).sort(U.by(function (p) { return p.WAR; }, true));
      if (!past && !due) E.teams.forEach(function (t) { if (C[t].tier === 'out') chips(t); });
      if (fresh.length) U.qs('#dl-teams', el).insertAdjacentHTML('afterend', '<p class="u-pad u-padb">' + DP.leftNew(fresh, 0, 'Left out of the chips: ') + '</p>');
      var contenders = E.teams.filter(function (t) { return C[t].tier !== 'out'; });
      // once the deadline is behind us: only a player his team has held since then carries the discount (he was counted whoever had him)
      var held = function (p) { return !past || E.htdTeam(p) === p.gm; };
      var htdCols = function (extra) {
        return [
          { k: 'n', l: 'Player', v: function (p) { return p.n; }, f: function (p) { return ui.pcell(p, { pos: 1 }); } },
          { k: 'gm', ph: 1, l: 'Owner', v: function (p) { return p.gm; }, f: function (p) { return U.teamLabel(p.gm); } },
          { k: 'sal', l: 'Salary', cls: 'num', v: function (p) { return p.sal26; }, f: function (p) { return U.sal(p.sal26); } },
          { k: 'war', ph: 1, l: ph ? 'WAR' : 'WAR ' + DP.sy(0).slice(2), cls: 'num', v: function (p) { return p.WAR; }, f: function (p) { return ui.warCell(p.WAR, p); }, title: 'Projected ' + DP.sy(0) + ' WAR (model)' },
          { k: 'price', ph: 1, l: ph ? 'Price' : DP.yr(1) + ' price', cls: 'num', v: function (p) { var x = DP.htdValue(p); return x ? x.price : null; }, f: function (p) { var x = DP.htdValue(p); return x ? U.m(x.price, 1) + (ph ? '<br>' : ' ') + '<span class="faint small">' + x.term + 'y</span>' : '–'; }, title: 'Model estimate of his ' + DP.yr(1) + ' auction price (middle) and the term that price sets' },
          { k: 'htd', ph: 1, l: 'Hometown discount', cls: 'num', v: function (p) { var x = DP.htdValue(p); return x ? held(p) ? x.total : 0 : null; }, f: function (p) { var x = DP.htdValue(p); return x && !held(p) ? '<span class="faint small" title="His team got him after the deadline">none: not held since the deadline</span>' : x ? '<b>' + U.m(x.total, 2) + '</b>' + (x.term > 1 ? ' <span class="faint small">' + U.m(x.perYr, 2) + '/yr × ' + x.term + '</span>' : '') + (past ? U.htdQ(p) : '') : '–'; } }
        ].concat(extra || []);
      };
      // buyers with the cap room for him: a column only when it differs between rentals (it read 9 on all 40, since every
      // rental fit the tightest buyer. HQ usability test); otherwise one line under the table
      // (with their own injured players back, as the Trade Finder counts it: it said a rental fit a team that had $0.00M left by then)
      var roomOf = {}; contenders.forEach(function (t) { roomOf[t] = E.capWithIR(t).low; });
      var fitN = function (p) { return contenders.filter(function (t) { return roomOf[t] >= p.sal26 - 0.0005; }).length; };
      var fitAll = !past && rent.length && rent.every(function (p) { return fitN(p) === contenders.length; });
      var fitCol = fitAll || past ? [] : [{ k: 'fit', l: 'Buyers with room', cls: 'num', v: fitN, title: 'Contenders and teams in the mix with at least his salary in cap space, their injured players back from IR included. Salary going back makes room too' }];
      if (U.qs('#dl-rent', el)) ui.table(U.qs('#dl-rent', el), {
        rows: rent, page: 20, phPage: 8, sort: past ? 'price' : 'war', csv: 'deadline-rentals.csv', empty: past ? 'No pending free agents on the other teams.' : 'No pending free agents on non-contending teams.',
        cols: htdCols(fitCol.concat(past ? [] : [
          { k: 'go', l: '', v: null, csv: false, f: function (p) { return '<a class="btn sm" href="' + U.hash('finder', null, { mode: 'get', p: p.id }) + '">What would it take?</a>'; } }]))
      });
      if (fitAll) U.qs('#dl-rent', el).insertAdjacentHTML('afterend', '<p class="u-pad u-padb small muted">Every rental here fits under the cap of all ' + contenders.length + ' contenders and teams in the mix, their injured players back from IR included.</p>');
      if (me) {
        var mine = E.rosters[me].filter(function (p) { return p.r && DP.pendingUFA(p); }).sort(U.by(function (p) { return p.WAR; }, true));
        ui.table(U.qs('#dl-mine', el), { rows: mine, sort: 'htd', empty: 'None of your players\' contracts end after this season.', cols: htdCols().filter(function (c) { return c.k !== 'gm'; }) });
      }
    }
  };
})();
