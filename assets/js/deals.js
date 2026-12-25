/* Dynasty Puck HQ - deals you're working on: trades kept on this device (dp_deals), listed on the Trade Machine with what each
   is worth to you now and when you kept it, and what has happened to it since: gone through, a player on another team,
   dropped or hurt. "Keep this deal" stands under a deal's short answer.
   The deal last put together and not kept (dp_tradeLast, one of the same entries) is offered again on the empty Trade Machine.
   An entry: { a: the assets as the page's address writes them, t: its teams, o: who had each one, d: the day it was kept,
   m: your team then, v: what it was worth to you }. Nothing is sent anywhere. Test: tools/test/deals_check.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, MAX = 20, D = DP.deals = {}, seen = {};
  // an entry made safe (also one from a setup taken along), or null
  D.clean = function (x) {
    if (!x || typeof x !== 'object' || typeof x.a !== 'string' || !x.a || x.a.length > 1200 || typeof x.t !== 'string' || x.t.length > 120 || !/^\d{4}-\d\d-\d\d$/.test(x.d) || isNaN(Date.parse(x.d))) return null;
    var o = { a: x.a, t: x.t, o: typeof x.o === 'string' ? x.o.slice(0, 600) : '', d: x.d };
    if (typeof x.m === 'string' && DP.E.rosters[x.m] && typeof x.v === 'number' && isFinite(x.v)) { o.m = x.m; o.v = x.v; }
    return o;
  };
  D.cleanList = function (v) { var had = {}; return (Array.isArray(v) ? v : []).map(D.clean).filter(function (x) { if (!x || had[' ' + same(x.a)]) return false; return (had[' ' + same(x.a)] = 1); }).slice(0, MAX); };
  D.list = function () { return D.cleanList(U.store.get('deals', [])); };
  // the same deal whatever order its pieces were added in
  function same(a) { return a.split('|').sort().join('|'); }
  var find = function (a) { a = same(a); return D.list().filter(function (x) { return same(x.a) === a; })[0] || null; };
  var href = function (x) { return U.hash('trade', null, { t: x.t, a: x.a }); };
  function save(L) { if (U.store.set('deals', L) === false) { U.toast('This browser isn\'t keeping anything (a private window, or it\'s out of room)'); return false; } return true; }
  var worth = function (moves, t) {   // to one team, with its roster and window: "Worth to the team" in the short answer
    var k = DP.E.version + ' ' + t + ' ' + D.encode(moves); if (!(k in seen)) { var u = DP.E.tradeUse(moves, DP.lenses({}, true).model)[t]; seen[k] = u ? u.total : null; } return seen[k];
  };
  D.encode = function (m) { return DP.tradeCode.encode(m); };

  // the button under the short answer
  D.button = function (moves) { var on = find(D.encode(moves)); return '<button class="btn sm" id="tr-keep" aria-pressed="' + !!on + '">' + ui.icon(on ? 'check' : 'star') + (on ? 'Kept' : 'Keep this deal') + '</button>'; };
  D.wire = function (box, teams, moves) {
    var b = U.qs('#tr-keep', box); if (!b) return; b._mv = moves; remember(teams, moves);
    b.addEventListener('click', function () {
      var a = D.encode(moves), on = find(a), me = DP.state.team, L = D.list();
      if (on) { drop(on); return; }
      if (L.length >= MAX) { U.toast('That\'s ' + MAX + ' deals: remove one below first'); return; }
      var T = teams.filter(function (t) { return moves.some(function (m) { return m.from === t || m.to === t; }); });   // (not one chosen on the page that has no part in it yet)
      var x = { a: a, t: T.join(','), o: moves.map(function (m) { return m.from; }).join(','), d: U.today() };
      if (me && T.indexOf(me) >= 0) { x.m = me; x.v = +worth(moves, me).toFixed(2); }
      if (!save([x].concat(L))) return;
      U.toast('Kept. It\'s in "Deals you\'re working on", here on the Trade Machine.', 4000); draw(b);
    });
  };
  function draw(b) {   // the button and the list again, without the page: an answer with odds in it stays as it is
    var k = b || U.qs('#tr-keep'), moves = k && k._mv, box = U.qs('#tr-deals');   // (the deal the button is for: the address of "Trade for" on a player doesn't spell it out)
    if (moves) { var n = document.createElement('div'); n.innerHTML = D.button(moves); n = n.firstChild; k.innerHTML = n.innerHTML; k.setAttribute('aria-pressed', n.getAttribute('aria-pressed')); }
    if (box) D.fill(box, !!moves);
  }
  // somebody looks up a player in the middle of a deal and comes back by the tab "Trade": the page is empty, the deal one tap away.
  // Not one that is kept (it stands in the list below), nor one that can't be made any more. Clear, or its last piece taken out, forgets it
  function remember(teams, moves) {
    var x = { a: D.encode(moves), t: teams.join(','), o: moves.map(function (m) { return m.from; }).join(','), d: U.today() }, was = U.store.get('tradeLast', '');
    if (!was || was.a !== x.a || was.t !== x.t) U.store.set('tradeLast', x);
  }
  D.forget = function () { if (U.store.get('tradeLast', '')) U.store.set('tradeLast', ''); };
  D.again = function () {
    var x = D.clean(U.store.get('tradeLast', '')), N = x && !find(x.a) && D.now(x); if (!N || !N.moves.length || N.done.length || N.lost.length || N.moved.length || N.used.length) return '';
    return '<div class="callout" id="tr-again"><b>Your last deal here</b>' + say(N).map(function (s) { return '<div>' + s + '</div>'; }).join('') + '<p class="controls u-mts u-mb0"><a class="btn sm" href="' + href(x) + '">Open it again</a></p></div>';
  };
  function drop(x) {
    var was = D.list(); if (!save(was.filter(function (y) { return same(y.a) !== same(x.a); }))) return;
    U.undo('Deal removed', function () { save(D.cleanList(was)); draw(); }); draw();
  }

  // what a kept deal is now: { moves (still to be made), lost, done, moved, used }
  D.now = function (x) {
    var lost = [], done = [], all = DP.tradeCode.decode(x.a, lost, done), own = x.o.split(','), raw = x.a.split('|'), T = x.t.split(',');
    var from = {}; raw.forEach(function (s, i) { from[s.split('>')[0].replace(/^c:[\d.]+:/, 'c:')] = own[i]; });
    var moved = all.filter(function (m) { var o = from[DP.tradeCode.key(m)]; return m.asset.kind !== 'cap' && (o ? m.from !== o : T.indexOf(m.from) < 0); });
    // a pick of a draft that has been held, and a player the site doesn't list any more: without a word the rest read as the whole deal
    var used = [], old = function (m) { return m.asset.kind === 'pick' && m.asset.pk.year <= DP.E.Y0; };
    all.filter(old).forEach(function (m) { used.push(DP.E.pickLabel(m.asset.pk)); });
    raw.forEach(function (s) {
      var id = s.split('>')[0], k = /^k:((\d{4})-(\d)-.+)/.exec(id);
      if (k && !DP.E.pickByKey(k[1])) used.push(k[2] + ' R' + k[3]); else if (/^p:/.test(id) && !DP.E.byId[id.slice(2)]) lost.push('A player no longer listed here');
    });
    var live = function (m) { return !old(m); };
    return { moves: all.filter(live), lost: lost, done: done, moved: moved.filter(live), used: used };
  };
  var what = function (a) { return a.kind === 'player' ? ui.plink(a.p) + ui.injBadge(a.p) : a.kind === 'pick' ? esc(DP.E.pickLabel(a.pk)) : U.m(a.amt, 1) + ' of cap space'; };
  var names = function (l) { return l.map(function (n) { return '<b>' + esc(n) + '</b>'; }).join(', ').replace(/, ([^,]*)$/, ' and $1'); };
  var inIt = function (N) { return U.uniq(N.moves.map(function (m) { return m.to; }).concat(N.moves.map(function (m) { return m.from; }))); };
  function say(N) {   // who gets what, a line each
    var me = DP.state.team, T = inIt(N), them = T.filter(function (t) { return t !== me; })[0], get = function (t) { return N.moves.filter(function (m) { return m.to === t; }).map(function (m) { return what(m.asset); }).join(', '); };
    return me && T.indexOf(me) >= 0 && T.length === 2 ? ['<b>You get</b> ' + (get(me) || 'nothing'), '<b>You give</b> ' + (get(them) || 'nothing')] : T.filter(get).map(function (t) { return '<b>' + (t === me ? 'You get' : esc(U.teamName(t)) + ' gets') + '</b> ' + get(t); });
  }
  function row(x, i) {
    var me = DP.state.team, N = D.now(x), mine = me && inIt(N).indexOf(me) >= 0, other = x.t.split(',').filter(function (t) { return t !== me && DP.E.teams.indexOf(t) >= 0; });
    // (its name for a screen reader: two deals with the same team sounded the same)
    var first = N.moves.filter(function (m) { return m.asset.kind !== 'cap'; })[0], called = 'with ' + other.map(U.teamName).join(' and ') + (first ? ', ' + (first.asset.p ? first.asset.p.n : DP.E.pickLabel(first.asset.pk)) + (N.moves.length > 1 ? ' and ' + (N.moves.length - 1) + ' more' : '') : ', kept ' + U.date(new Date(x.d + 'T00:00:00Z')));
    var st = [];
    if (N.done.length) st.push('<span>' + (N.moves.some(function (m) { return m.asset.kind !== 'cap'; }) || N.lost.length ? 'Part of it has gone through' : 'It has gone through') + '</span>: ' + names(N.done) + (N.done.length > 1 ? ' have' : ' has') + ' changed teams.');
    if (N.lost.length) st.push(names(N.lost) + (N.lost.length > 1 ? ' aren\'t' : ' isn\'t') + ' on a team any more.');
    if (N.used.length) st.push(names(N.used) + (N.used.length > 1 ? ' have' : ' has') + ' been used.');
    if (N.moved.length) st.push(N.moved.map(function (m) { return '<b>' + esc(m.asset.p ? m.asset.p.n : DP.E.pickLabel(m.asset.pk)) + '</b> is with ' + esc(U.teamName(m.from)) + ' now'; }).join(', ') + '.');
    var whole = !st.length;
    return '<li data-deal="' + i + '"><div class="dl-h">' + other.map(function (t) { return U.teamChip(t, { b: 1 }); }).join(' ') + '<span class="u-right nw"><a class="btn sm" href="' + href(x) + '" aria-label="Open the deal ' + esc(called) + '">Open</a> <button class="btn sm ghost" data-ddrop="' + i + '" aria-label="Remove the deal ' + esc(called) + '">✕</button></span></div>' +
      say(N).map(function (s) { return '<div>' + s + '</div>'; }).join('') + (st.length ? '<div class="small warn">' + st.join(' ') + '</div>' : '') +
      '<div class="small muted">' + (whole && mine ? '<span data-dworth="' + i + '">Working out what it\'s worth now…</span> ' : '') + '<span class="faint nw">(kept ' + esc(U.date(new Date(x.d + 'T00:00:00Z'))) + ')</span></div></li>';
  }
  var line = function (v, was, them) {
    var w = function (n) { return '<b class="' + (n >= 0.05 ? 'good' : n <= -0.05 ? 'bad' : '') + '">' + U.sgn(n, 1) + '</b>'; };
    return 'Worth ' + w(v) + ' to you' + (typeof was === 'number' ? (Math.abs(v - was) < 0.05 ? ', the same as when you kept it' : ' now, ' + U.sgn(was, 1) + ' when you kept it') : '') + (them === null ? '' : ' · ' + w(them) + ' to them') + '.';
  };
  // the card: open while no deal is being built, folded under one that is
  D.fill = function (box, busy) {
    var L = box._L = D.list(); if (!L.length) { box.innerHTML = ''; return; }
    var was = U.qs('details', box), open = was ? was.open : !busy;
    box.innerHTML = '<details class="card fold u-mt"' + (open ? ' open' : '') + '><summary><h2>Deals you\'re working on <span class="faint small">' + L.length + '</span></h2></summary><ul class="list-plain deals">' + L.map(row).join('') + '</ul><p class="small muted">Kept on this device only. Worth = what the deal does for that team, with its roster and window. <a href="#/history">Past trades →</a></p></details>';
    var i = 0, me = DP.state.team, alive = function () { return document.body.contains(box) && U.qs('.deals', box); }, ul = U.qs('.deals', box);
    (function next() {   // one deal at a time, so a phone stays quick
      if (!alive() || U.qs('.deals', box) !== ul) return;
      while (i < L.length && !U.qs('[data-dworth="' + i + '"]', box)) i++;
      if (i >= L.length) return;
      var x = L[i], e = U.qs('[data-dworth="' + i + '"]', box), mv = D.now(x).moves, T = U.uniq(mv.map(function (m) { return m.to; }).concat(mv.map(function (m) { return m.from; }))), o = T.filter(function (t) { return t !== me; });
      e.innerHTML = line(worth(mv, me), x.m === me ? x.v : null, o.length === 1 ? worth(mv, o[0]) : null); i++; setTimeout(next, 0);
    })();
  };
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-ddrop]'); if (b) { var x = (b.closest('#tr-deals')._L || [])[+b.dataset.ddrop]; if (x) drop(x); } });   // (the one on this line: another tab can have changed the list since)
  window.addEventListener('storage', function (e) { if (!e.key || /^dps?_deals$/.test(e.key)) draw(); });   // kept or removed in another tab

  // for "What needs me today": kept deals of yours that can't be made as they were kept, in a line each
  D.news = function (me) {
    if (!DP.tradeCode) return [];   // (the Trade Machine's code couldn't be fetched: app.js homeRest)
    return D.list().filter(function (x) { return x.t.split(',').indexOf(me) >= 0; }).map(function (x) {
      var N = D.now(x), who = x.t.split(',').filter(function (t) { return t !== me; }).map(U.teamName).join(' and ');
      if (N.done.length || !(N.lost.length || N.moved.length || N.used.length)) return null;
      return { href: href(x), html: 'A deal you kept, with ' + esc(who) + ', can\'t be made any more: ' + (N.moved.length ? (N.moved[0].asset.p ? ui.plink(N.moved[0].asset.p) : esc(DP.E.pickLabel(N.moved[0].asset.pk))) + ' is with ' + esc(U.teamName(N.moved[0].from)) + ' now.' : N.lost.length ? esc(N.lost[0]) + ' isn\'t on a team any more.' : esc(N.used[0]) + ' has been used.') };
    }).filter(Boolean);
  };
})();
