/* Dynasty Puck auction room: "Enter a trade", one closed line in the Teams card of the Commissioner page. Two teams trade while
   the auction is on: contracts from the cap sheets, players from the auction and cap space move at once (cm.trade in
   auction-core.js; the rule is in docs/AUCTION_ROOM.md, "A trade while the auction is on"). Both teams' cap space and open spots,
   now and after, are shown before the button; the trades entered are listed below it, each with "Take it back". */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, AU = DP.AU, A = window.DPA, esc = U.esc, h = AU.h, fm = A.fmtM;
  function blank() { return { t: ['', ''], pids: [[], []], cap: [[['', 0]], [['', 0]]], note: '' }; }   // cap: [what is typed, season] a side
  var F = blank();
  var arrow = function (a) { return fm(a[0]) + (a[1] === a[0] ? '' : ' → <b class="' + (a[1] < 0 ? 'bad' : '') + '">' + fm(a[1]) + '</b>'); };

  // what the form says, as the move the server gets: {err} when an amount can't be read
  function ask() {
    var err = '';
    var sides = [0, 1].map(function (i) {
      var cap = [];
      F.cap[i].forEach(function (c) { if (!String(c[0]).trim()) return; var m = h.parseM(c[0]); if (!(m >= 0)) { err = 'Can\'t read "' + String(c[0]).trim().slice(0, 20) + '": type the cap space in $M, like 1.5'; return; } while (cap.length <= c[1]) cap.push(0); cap[c[1]] += m; });
      return { t: F.t[i], pids: F.pids[i].slice(), cap: cap };
    });
    return err ? { err: err } : { a: { type: 'cm.trade', sides: sides, note: F.note.trim() } };
  }
  function started(q) { return q.a && q.a.sides.some(function (s) { return s.pids.length || s.cap.some(function (v) { return v; }); }); }
  // "$5.0M through 2029-30"; a prospect in the minors: "$0, $1.5M in 2028-29". The cap sheet goes on after a contract with what his next one
  // may cost (from season ek on): that is no contract, so it isn't in the years, and a player whose next one isn't signed yet has none
  function deal(S, x, t) {
    var T = A.team(S, t), r = x.w ? null : ((T && T.cap && T.cap.sheet) || []).filter(function (y) { return y.id === x.p; })[0], ek = r && r.est && r.ek != null ? r.ek : x.c.length;
    if (x.a && !ek) return 'contract not signed yet';
    var last = (x.a ? ek : x.c.length) - 1; while (last > 0 && !x.c[last]) last--;
    var k = 0; while (k < last && !x.c[k]) k++;
    return x.a ? fm(x.a) + ' through ' + A.season(S, last) : '$0' + (x.c[k] ? ', ' + fm(x.c[k]) + ' in ' + A.season(S, k) : '');
  }
  function sideHtml(S, i) {
    var t = F.t[i], caps = A.capsOn(S) ? S.settings.caps.length : 1, own = t ? A.tradable(S, t) : [], left = own.filter(function (x) { return F.pids[i].indexOf(x.p) < 0; });
    var grp = function (fn, name) { var L = left.filter(fn); return L.length ? '<optgroup label="' + name + '">' + L.map(function (x) { return '<option value="' + esc(x.p) + '">' + esc(x.n + ' · ' + deal(S, x, t)) + '</option>'; }).join('') + '</optgroup>' : ''; };
    var o = '<fieldset class="aur-trs"><legend>' + (i ? 'The other team' : 'One team') + '</legend><label>Team <select data-tr="t" data-i="' + i + '"><option value="">Pick a team</option>' +
      S.teams.map(function (x) { return x.t === F.t[1 - i] ? '' : '<option value="' + esc(x.t) + '"' + (x.t === t ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></label>';
    if (!t) return o + '</fieldset>';
    o += '<label>Gives <select data-tr="p" data-i="' + i + '"><option value="">' + (own.length ? 'Add a player' : 'No contracts here') + '</option>' + grp(function (x) { return x.w; }, 'From this auction') + grp(function (x) { return !x.w && x.sp; }, 'On the cap sheet') + grp(function (x) { return !x.sp; }, 'Taking no roster spot') + '</select></label>';
    if (F.pids[i].length) o += '<ul class="aur-trl">' + F.pids[i].map(function (p) {
      var x = own.filter(function (y) { return y.p === p; })[0];
      return '<li><span><b>' + esc(x ? x.n : h.pn(p)) + '</b> <span class="small muted">' + (x ? esc(deal(S, x, t)) + (x.sp ? '' : ', takes no roster spot') : 'not this team\'s any more') + '</span></span><button type="button" class="btn sm ghost" data-tr="x" data-i="' + i + '" data-p="' + esc(p) + '" aria-label="Take ' + esc(x ? x.n : p) + ' out">✕</button></li>';
    }).join('') + '</ul>';
    F.cap[i].forEach(function (c, j) {
      o += '<div class="aur-trc"><label>' + (A.capsOn(S) ? 'Cap space' : 'Budget') + ' ($M) <input type="text" inputmode="decimal" autocomplete="off" placeholder="none" data-tr="c" data-i="' + i + '" data-j="' + j + '" value="' + esc(c[0]) + '"></label>' +
        (caps > 1 ? '<label>in <select data-tr="k" data-i="' + i + '" data-j="' + j + '">' + S.settings.caps.map(function (_, k) { return '<option value="' + k + '"' + (k === c[1] ? ' selected' : '') + '>' + esc(A.season(S, k)) + '</option>'; }).join('') + '</select></label>' : '') + '</div>';
    });
    if (F.cap[i].length < caps) o += '<button type="button" class="btn sm ghost" data-tr="more" data-i="' + i + '">Another season\'s cap space</button>';
    return o + '</fieldset>';
  }
  function formHtml(S) {
    return '<form id="aur-trf" class="aur-form"><div class="grid g2">' + sideHtml(S, 0) + sideHtml(S, 1) + '</div>' +
      '<label>Picks in it, in words <input type="text" maxlength="120" data-tr="n" value="' + esc(F.note) + '" placeholder="a ' + DP.yr(2) + ' 2nd"></label><p class="small muted">For the history: picks don\'t touch the cap.</p>' +
      '<div id="aur-trp"></div><div id="aur-trs" role="status"></div><p class="controls"><button class="btn primary" id="aur-trk">Enter the trade</button><button type="button" class="btn ghost" data-tr="clear">Clear</button></p></form>';
  }
  // a later season it would leave a team over, or further over: said in words, where the settings allow that with a warning
  // (refused there: it is in L.short, and the button asks)
  function laterTxt(S, L) {
    if (!A.capsOn(S) || S.settings.futureCap !== 'warn') return '';
    return L.teams.map(function (x) {
      var o = x.seasons.map(function (s, k) { return k && s[1] != null && s[1] < 0 && s[1] < s[0] ? fm(-s[1]) + ' over the ' + A.season(S, k) + ' cap' : ''; }).filter(Boolean);
      return o.length ? h.tname(x.t) + ' would then be ' + o.join(' and ') + '.' : '';
    }).filter(Boolean).join(' ');
  }
  // both teams now and after, before the button: [the table, what stands in the way]
  function lookHtml(S) {
    var bad = function (t) { return ['', '<p class="small bad">' + ui.icon('alert') + ' ' + esc(t) + '</p>']; }, q = ask(); if (q.err) return bad(q.err);
    if (!F.t[0] || !F.t[1] || !started(q)) return ['', '<p class="small muted">Pick both teams and what each one gives: what it does to their cap space and open spots shows here first.</p>'];
    var L = A.tradeLook(S, q.a); if (L.err) return bad(L.err);
    var later = laterTxt(S, L), caps = A.capsOn(S), row = function (name, f) { return '<tr><td>' + name + '</td>' + L.teams.map(function (x) { return '<td class="num">' + f(x) + '</td>'; }).join('') + '</tr>'; };
    var o = '<p class="small"><b>' + esc(L.x) + '</b></p><div class="tbl-wrap"><table class="t aur-trt"><thead><tr><th>Now → after</th>' + L.teams.map(function (x) { return '<th class="num">' + esc(h.tname(x.t)) + '</th>'; }).join('') + '</tr></thead><tbody>';
    L.teams[0].seasons.forEach(function (_, k) {
      if (k && !L.teams.some(function (x) { return x.seasons[k] && x.seasons[k][0] !== x.seasons[k][1]; })) return;   // (a later season nothing moves in)
      o += row(caps ? esc(A.season(S, k)) + ' cap space' : 'Money left', function (x) { return x.seasons[k] && x.seasons[k][0] != null ? arrow(x.seasons[k]) : '–'; });
    });
    o += row('Open spots', function (x) { return x.spots[0] + (x.spots[1] === x.spots[0] ? '' : ' → <b class="' + (x.spots[1] < 0 ? 'bad' : '') + '">' + x.spots[1] + '</b>'); });
    return [o + '</tbody></table></div><p class="small muted">What is left after the players each team has from the auction and the ones it leads.</p>', L.short ? '<p class="callout warn small">' + ui.icon('alert') + ' ' + esc(L.short) + '. You can enter it anyway.</p>' : later ? '<p class="callout warn small">' + ui.icon('alert') + ' ' + esc(later) + ' That is allowed here: it has to clear the room before then.</p>' : ''];
  }
  function listHtml(S) {
    var L = A.tradesOn(S).slice().reverse();
    return L.length ? '<h3 class="aur-h3">Entered</h3><ul class="aur-adm">' + L.map(function (x) {
      return '<li><div class="small">' + esc(A.tradeTxt(S, x)) + ' <span class="faint">' + esc(h.when(x.at)) + '</span></div><div class="controls"><button type="button" class="btn sm" data-trback="' + esc(x.id) + '">Take it back</button></div></li>';
    }).join('') + '</ul>' : '';
  }
  // the form is only drawn again when its lists change (a sale, a trade): what's typed in it stays
  function draw(d, again) {
    var S = AU.state(), box = U.qs('#aur-tr', d); if (!S || !box) return;
    if (F.id !== S.id) { F = blank(); F.id = S.id; }   // another auction in the room: its teams aren't the ones picked
    // a trade that got no answer, and is there after all: a second tap would move the cap space twice
    if (F.sent && (S.trades || []).slice(F.sent.n).some(function (x) { return A.tradeTxt(S, x) === F.sent.x; }) && JSON.stringify(ask().a) === F.sent.a) { F = blank(); F.id = S.id; again = true; }
    var n = A.tradesOn(S).length; h.paint(U.qs('#aur-trn', d), n ? n + ' so far' : 'both teams\' cap space and spots move at once');
    if (!d.open) return;
    if (S.status === 'setup') {
      d._k = ''; h.paint(box, '<p class="small">The auction isn\'t open yet. Make the trade on Fantrax: once HQ has read it (it does every night), <b>Bring in HQ\'s changes</b> puts it here. Entered by hand as well, it would count twice.</p><p><button type="button" class="btn sm" data-cm="sync">Bring in HQ\'s changes</button></p>'); return;
    }
    var k = [S.id, S.settings.caps.length, S.teams.map(function (x) { return x.name; }).join()].concat(F.t.map(function (t) { return t ? A.tradable(S, t).map(function (x) { return x.p + x.a; }).join() : ''; })).join('|');
    if (again || d._k !== k || !U.qs('#aur-trf', box)) {
      d._k = k;
      DP.keepFocus(box, function () { box.innerHTML = formHtml(S) + '<div id="aur-trh"></div>'; });
    }
    var L = lookHtml(S); h.paint(U.qs('#aur-trp', box), L[0]); h.paint(U.qs('#aur-trs', box), L[1]); h.paint(U.qs('#aur-trh', box), listHtml(S));
  }
  AU.tradeBox = function () { return '<details class="aur-sec" id="aur-trd"><summary><b>Enter a trade</b> <span class="small muted" id="aur-trn"></span></summary><div id="aur-tr"></div></details>'; };
  AU.tradeDraw = draw;
  function box() { return U.qs('#aur-trd'); }
  function focus(sel) { var x = U.qs(sel, box()); if (x) x.focus({ preventScroll: true }); }

  document.addEventListener('toggle', function (e) { if (e.target.id === 'aur-trd') draw(e.target); }, true);
  document.addEventListener('input', function (e) {
    var x = e.target, d = x.dataset || {}; if (!d.tr || !box() || !box().contains(x)) return;
    if (d.tr === 'n') F.note = x.value; else if (d.tr === 'c') F.cap[+d.i][+d.j][0] = x.value; else return;
    draw(box());
  });
  document.addEventListener('change', function (e) {
    var x = e.target, d = x.dataset || {}, i = +d.i; if (!d.tr || !box() || !box().contains(x)) return;
    if (d.tr === 't') { F.t[i] = x.value; F.pids[i] = []; }
    else if (d.tr === 'p') { if (x.value) F.pids[i].push(x.value); }
    else if (d.tr === 'k') { F.cap[i][+d.j][1] = +x.value; draw(box()); return; }
    else return;
    draw(box(), true); focus('[data-tr="' + (d.tr === 't' && x.value ? 'p' : d.tr) + '"][data-i="' + i + '"]');
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button[data-tr]'), d, i; if (!b || !box() || !box().contains(b)) return;
    d = b.dataset; i = +d.i;
    if (d.tr === 'x') F.pids[i] = F.pids[i].filter(function (p) { return p !== d.p; });
    else if (d.tr === 'more') { var used = F.cap[i].map(function (c) { return c[1]; }), k = 0; while (used.indexOf(k) >= 0) k++; F.cap[i].push(['', k]); }
    else if (d.tr === 'clear') F = blank();
    draw(box(), true); focus(d.tr === 'more' ? '[data-tr="c"][data-i="' + i + '"][data-j="' + (F.cap[i].length - 1) + '"]' : d.tr === 'x' ? '[data-tr="p"][data-i="' + i + '"]' : '[data-tr="t"]');
  });
  function anyway(err) { return 'Do it anyway? ' + err.replace(/\. (Change the trade|Leave the trade as it is), or do it anyway$/, '.'); }
  // the same cap space between the same teams, entered already (in the commissioner's other window, say): a player can't go twice, cap space could
  function twin(S, a) {
    var key = function (L) { return L.map(function (x) { return x[0] + ':' + (x[1] || []).join().replace(/(^0|,0)+$/, ''); }).sort().join('|'); };
    if (a.sides.some(function (s) { return s.pids.length; })) return null;
    var k = key(a.sides.map(function (s) { return [s.t, s.cap]; }));
    return A.tradesOn(S).filter(function (x) { return !x.mv[0].length && !x.mv[1].length && key([[x.t[0], x.cap[0]], [x.t[1], x.cap[1]]]) === k; }).pop() || null;
  }
  document.addEventListener('submit', function (e) {
    if (e.target.id !== 'aur-trf') return; e.preventDefault();
    var q = ask(), S = AU.state(), b = U.qs('#aur-trk'); if (!S) return;
    if (q.err) { U.toast(q.err, 5000); return; }
    var L = A.tradeLook(S, q.a); if (L.err) { U.toast(L.err, 6000); return; }
    var sent = { n: (S.trades || []).length, x: L.x, a: JSON.stringify(q.a) };
    var send = function (force) {
      if (force) q.a.force = true;
      h.act(q.a, 'Trade entered: both teams\' cap space and spots have moved', b, true).then(function (r) {
        if (r.ok) { F = blank(); if (box()) { draw(box(), true); focus('summary'); } }
        else if (!force && /do it anyway$/.test(r.err || '')) h.sure(anyway(r.err), 'Do it anyway', function () { send(true); }, { careful: 'anyway' });
        else if (/isn't sure/.test(r.err || '')) { F.sent = sent; if (box()) draw(box()); }
      });
    };
    var go = function () { if (L.short) h.sure(anyway(L.short + '.'), 'Do it anyway', function () { send(true); }, { careful: 'anyway' }); else send(); }, was = twin(S, q.a);
    if (was) h.sure('This is entered already (' + h.when(was.at) + '):\n\n' + A.tradeTxt(S, was) + '.\n\nMove the same cap space a second time?', 'Enter it again', go, { careful: true }); else go();
  });
  // what a team has left once a trade is undone, in every season it changes: "$26.45M in 2028-29"
  function moneyTxt(S, x) {
    var L = []; if (!A.capsOn(S)) return fm(x.money[1]);
    x.seasons.forEach(function (s, k) { if (s && s[1] != null && s[0] !== s[1]) L.push(fm(s[1]) + ' in ' + A.season(S, k)); });
    if (!L.length) L.push(fm(x.money[1]) + ' in ' + A.season(S, 0));
    return L.length > 2 ? L.slice(0, -1).join(', ') + ', ' + L[L.length - 1] : L.join(', ');
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-trback]'), S = AU.state(); if (!b || !S) return;
    var L = A.tradeBack(S, b.dataset.trback); if (L.err) { U.toast(L.err, 7000); return; }
    var said = L.teams.map(function (x) { return h.tname(x.t) + ' then has ' + moneyTxt(S, x) + ' and ' + x.spots[1] + ' open spot' + (x.spots[1] === 1 ? '' : 's') + ' left'; }).join('.\n');
    h.sure('Take this trade back?\n\n' + L.x + '.\n\n' + said + '.' + (L.short ? ' ' + L.short + '.' : ''), L.short ? 'Take it back anyway' : 'Take it back', function (why) {
      h.act({ type: 'cm.undo', trade: b.dataset.trback, why: why === true ? '' : why, force: L.short ? true : undefined }, 'Trade taken back', b);
    }, { input: '', label: 'Reason, for the history (you can leave it empty)', opt: true, careful: L.short ? 'anyway' : false });
  });
})();
