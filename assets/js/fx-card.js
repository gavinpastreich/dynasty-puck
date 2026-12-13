/* Dynasty Puck HQ - "Potential fantasy app replacement": the pieces every app page shares beyond fx-core.js:
 *  - the player card (a tap on any player in the app: his line, contract, games, and what you can do with him),
 *  - the notification center (the bell in the app bar),
 *  - the league activity feed (route app-moves),
 *  - the tab bar along the bottom on a phone. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var FX = DP.FX;

  // ------------------------------------------------------------------ the player card
  function seasonLine(p) {
    var y = p.ytd; if (!y) return null;
    return p.G ? y[0] + ' GP · ' + y[1] + ' W · ' + U.rate(y[3]) + (y[2] ? ' · ' + (+y[2]).toFixed(2) + ' GAA' : '') : y[0] + ' GP · ' + y[2] + ' G · ' + y[3] + ' A · ' + (y[2] + y[3]) + ' P';
  }
  // this season in the league's own categories, each total colored by his per-game rank among players at his position
  // (10+ GP): top quarter green, bottom quarter faint
  var rankCache = {};
  function catRates(slot, i, G) {
    var key = slot + i; if (rankCache[key] && rankCache[key].v === DP.E.version) return rankCache[key].r;
    var r = DP.E.P.filter(function (q) { return q.slot === slot && q.ytd && q.ytd[0] >= 10; }).map(function (q) { return G && i !== 1 && i !== 4 ? q.ytd[i] : q.ytd[i] / q.ytd[0]; }).sort(function (a, b) { return a - b; });
    rankCache[key] = { v: DP.E.version, r: r }; return r;
  }
  function catStrip(p) {
    var y = p.ytd; if (!y || !y[0]) return '';
    var L = p.G ? [['W', 1], ['GAA', 2], ['SV%', 3], ['SHO', 4]] : [['Pt-D', 1], ['G', 2], ['A', 3], ['PIM', 4], ['SOG', 5], ['STP', 6], ['Hit', 7], ['Blk', 8], ['Tk', 9], ['Cor', 10]];
    if (!p.G && !p.D && !p.fd) L.shift();
    var cells = L.map(function (c) {
      var i = c[1], v = y[i], rate = p.G && i !== 1 && i !== 4 ? v : v / y[0], R = catRates(p.slot, i, p.G), cls = '';
      if (R.length >= 20 && y[0] >= 10 && v !== null && v !== undefined) {
        var below = 0; for (var j = 0; j < R.length && R[j] < rate; j++) below++;
        var pc = below / R.length; if (c[0] === 'GAA') pc = 1 - pc;
        cls = pc >= 0.75 ? 'good' : pc < 0.25 ? 'faint' : '';
      }
      var txt = v === null || v === undefined ? '–' : c[0] === 'GAA' ? (+v).toFixed(2) : c[0] === 'SV%' ? U.rate(v) : U.fmt(v, 0);
      return '<div><span class="faint">' + esc(c[0]) + '</span><b class="num ' + cls + '">' + txt + '</b></div>';
    });
    if (!p.G) cells.splice(p.G || !(p.D || p.fd) ? 2 : 3, 0, '<div><span class="faint">2G+A</span><b class="num">' + (2 * y[2] + y[3]) + '</b></div>');
    return '<div class="fxcstrip" title="This season in the league categories; green = top quarter per game at his position, faint = bottom quarter (10+ GP)">' + cells.join('') + '</div>';
  }
  // his last five NHL games from the game-log files (data/gl/<NHL team>.js, loaded on demand by player.js)
  function lastGames(p) {
    var box = U.qs('[data-fxgl]'); if (!box || !DP.loadGameLog) return;
    var team = String(p.nt || (/^[A-Z]+$/.test(p.t || '') ? p.t : '') || 'FA');
    DP.loadGameLog(team, function (G) {
      var rows = G && G.p && G.p[p.id];
      if (!rows || !rows.length || !document.body.contains(box)) return;
      var d0 = Date.parse(G.day0 + 'T12:00:00Z'), L = rows.slice(-5).reverse();
      var date = function (d) { return new Date(d0 + d * 864e5).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }); };
      var line = function (r) {
        if (p.G) return (r[5] ? '<b>W</b> · ' : '') + r[6] + ' GA on ' + r[7] + ' shots' + (r[7] ? ' (' + U.rate((r[10] != null ? r[10] : r[7] - r[6]) / r[7]) + ')' : '') + (r[8] ? ' · <b>shutout</b>' : '');
        var bits = [r[4] + 'G ' + r[5] + 'A', r[7] + ' SOG', r[9] + ' Hit', r[10] + ' Blk'];
        if (r[6]) bits.push(r[6] + ' PIM'); if (r[8]) bits.push(r[8] + ' STP'); if (r[11]) bits.push(r[11] + ' Tk');
        return bits.map(function (x) { return x.replace(/ /g, '\u00a0'); }).join(' · ');
      };
      box.innerHTML = '<h3 class="small" style="margin:10px 0 4px">Last ' + L.length + ' games</h3><ul class="list-plain fxgl-l">' + L.map(function (r) {
        return '<li><span class="faint nowrap">' + esc(date(r[0])) + ' ' + (r[3] ? 'vs' : '@') + ' ' + esc(r[2]) + '</span><span>' + line(r) + '</span></li>';
      }).join('') + '</ul>';
      // his streak (point streak / goalie quality starts) from data/streaks.js, the same line as on HQ player pages
      if (DP.loadStreaks && DP.streakLine) DP.loadStreaks(function (S) {
        var st = S && DP.streakLine(p, S);
        if (st && document.body.contains(box)) box.insertAdjacentHTML('beforeend', '<p class="small fxst">' + st + '</p>');
      });
    });
  }
  // role: tonight's Daily Faceoff deployment, ice time and the share of games he has played lately
  function roleLine(p) {
    var bits = [], d = p.dep || {}, I = p.ice;
    if (d.ln) bits.push(d.ln.replace('F', 'Line ').replace(/^D(\d)/, 'Pair $1'));
    if (d.pp) bits.push('PP' + d.pp);
    if (d.pk) bits.push('PK' + d.pk);
    if (d.g) bits.push(d.g === 1 ? 'Starter in net' : 'Backup in net');
    if (bits.length) bits[bits.length - 1] += ' (Daily Faceoff)';
    if (!p.G && I && I[0] && DP.mmss) bits.push(DP.mmss(I[0]) + ' a game' + (I[1] ? ' (' + DP.mmss(I[1]) + ' PP)' : ''));
    if (typeof p.av === 'number' && p.av < 0.95) bits.push((p.G ? 'in net for ' : 'playing ') + U.pct(p.av) + ' of games lately');
    return bits.length ? '<p class="small fxrole"><b>Role</b> ' + esc(bits.join(' · ')) + '</p>' : '';
  }
  function l14Line(p) { var l = p.l14; if (!l) return null; return p.G ? l[0] + ' GP · ' + l[1] + ' W' : l[0] + ' GP · ' + (l[2] + l[3]) + ' P'; }
  function contractRows(p) {
    var E = DP.E, k = FX.k(p), mine = FX.st().k[p.id];   // a sandbox signing replaces the real contract
    return E.YEARS.slice(0, 5).map(function (yr, i) {
      var v = k.cy[i], st = !mine && p.yStatus ? p.yStatus[i] : null, txt;
      if (typeof v === 'number') txt = k.ct === 'MNR' && !v ? '$0 (MNR)' : U.m(v, 2);
      // the contract sheet's own word for a year (RFA / UFA), as the team's Contracts tab shows it, then what the model
      // expects there: re-signed at a price, let go (re-signing costs more than he's worth), or a UFA by age
      else if (typeof v === 'string' && v) {
        var dec = mine ? null : (p.yDec || []).filter(function (d) { return d.y === i; })[0], note = '';
        if (v === 'RFA' && dec && dec.why === 'age') note = ' · UFA by age (27+ on June 30)';
        else if (v === 'RFA' && st === 'UFA') note = ' · model: let him go';
        else if (v === 'RFA' && st && /^(RFA|ELC ext)/.test(st) && p.yCost && typeof p.yCost[i] === 'number') note = ' · model: re-sign ' + U.m(p.yCost[i], 1) + (st === 'ELC ext' ? ' (ELC ext)' : '');
        txt = '<span class="faint">' + esc(v) + note + '</span>';
      }
      else if (st) txt = '<span class="faint">' + esc(st) + (p.yCost && typeof p.yCost[i] === 'number' && st !== 'UFA' ? ' · model ' + U.m(p.yCost[i], 1) : '') + '</span>';
      else txt = '<span class="faint">–</span>';
      return '<tr><td>' + esc(yr) + '</td><td class="num">' + txt + '</td></tr>';
    }).join('');
  }
  // the app's own yes/no dialog (instead of the browser's): fn(text) on yes; o.input = a label for an optional text
  // box (o.ph its placeholder), o.danger for a red button
  FX.ask = function (title, html, go, fn, o) {
    o = o || {};
    var body = ui.modal('<h2>' + esc(title) + '</h2>' + (html || '') + (o.input ? '<label class="small" for="fxq-in">' + esc(o.input) + '</label><input id="fxq-in" type="text" maxlength="200" style="width:100%" placeholder="' + esc(o.ph || '') + '">' : '') +
      '<p style="margin-top:12px"><button class="btn ' + (o.danger ? 'danger' : 'primary') + '" type="button" id="fxq-go">' + esc(go) + '</button> <button class="btn ghost" type="button" id="fxq-no">' + esc(o.cancel || 'Cancel') + '</button></p>');
    var inp = U.qs('#fxq-in', body), goB = U.qs('#fxq-go', body);
    // the modal focuses its close button first; a dialog that can't be undone starts on Cancel, so Enter doesn't do it
    setTimeout(function () { var f = inp || (o.danger ? U.qs('#fxq-no', body) : goB); if (f && document.activeElement !== f) f.focus(); }, 60);
    U.qs('#fxq-no', body).addEventListener('click', function () { ui.closeModal(); });
    var done = function () { var v = inp ? inp.value.trim().slice(0, 200) : ''; ui.closeModal(); fn(v); };
    goB.addEventListener('click', done);
    if (inp) inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); done(); } });
  };
  FX.card = function (id) {
    var E = DP.E, p = E.byId[id]; if (!p) return;
    var me = FX.me(), o = FX.owner(p), sl = FX.slot(p), s = FX.st(), wk = FX.week(), wi = wk.lock !== null ? wk.lock : wk.cur, k = FX.k(p);
    var g0 = E.games(p, wk.cur).N, g1 = wk.lock !== null ? E.games(p, wk.lock).N : null;
    var h = '<div class="fxcard"><div class="fxcard-h">' + ui.pos(p) + '<div><h2 style="margin:0">' + esc(p.n) + (p.inj ? ' ' + ui.injBadge(p) : '') + '</h2><div class="small muted">' + esc([p.t || 'no NHL team', p.pos, p.age ? 'age ' + U.fmt(p.age, 1) : ''].filter(Boolean).join(' · ')) + '</div></div><span class="grow"></span>' +
      (o ? FX.chip(o) + (sl ? ' <span class="fxslot s-' + sl + '">' + FX.SLOT_SHORT[sl] + '</span>' : '') : FX.onWaivers(p) ? '<span class="badge warn"' + (FX.waiverText(p) ? ' title="' + esc(FX.waiverText(p)) + '"' : '') + '>On waivers</span>' + (FX.waiverText(p) ? ' <span class="small muted">' + esc(FX.waiverText(p)) + '</span>' : '') : '<span class="badge good">Free agent</span>') + '</div>';
    if (p.inj) h += '<div class="callout warn small">' + esc(p.inj[0]) + (p.inj[1] ? ': ' + esc(p.inj[1]) : '') + '</div>';
    h += '<div class="stats fxcard-st">' +
      DP.statTile('This season', seasonLine(p) || '–', 'NHL') +
      DP.statTile('Last 14 days', l14Line(p) || '–', '') +
      DP.statTile('Games', 'Wk ' + (wk.cur + 1) + ': ' + g0 + (g1 !== null && wk.lock !== wk.cur ? ' · Wk ' + (wk.lock + 1) + ': ' + g1 : ''), 'NHL games in the fantasy week') +
      DP.statTile('Value', U.fmt(p.WAR || 0, 1) + ' WAR', 'rest of season · dynasty ' + U.fmt(p.DV || 0, 1) + ' (HQ models)') + '</div>';
    h += catStrip(p) + roleLine(p) + (p.nhl && p.ytd && DP.loadGameLog ? '<div class="fxgl small" data-fxgl="' + esc(p.id) + '"></div>' : '');
    if (DP.fillShots) h += '<div class="small pc-shots" data-shots="' + esc(p.id) + '"></div>';
    if (DP.fillEdge) h += '<div class="small pc-shots" data-edge="' + esc(p.id) + '"></div>';
    if (k.ct === 'MNR') {
      var thr = p.G ? E.RULES.gradGoalie : E.RULES.gradSkater, gy = E.gradYear ? E.gradYear(p) : null;
      h += '<p class="small">🌱 MNR: ' + (p.cgp || 0) + ' of ' + thr + ' career NHL games' + (FX.graduated(p) ? ' · <b>graduated</b> (signs his ELC or is released in the offseason)' : gy !== null && gy !== undefined ? ' · projected to graduate in ' + esc(E.YEARS[gy]) : '') + '.</p>';
    }
    h += '<div class="grid g2" style="margin-top:10px"><div><h3 class="small">Contract</h3><div class="tbl-wrap"><table class="t compact"><tbody><tr><td>Type</td><td class="num">' + ui.pill(k.ct) + '</td></tr>' + contractRows(p) + '</tbody></table></div>' +
      (o && FX.deadOf(p).some(function (v) { return v > 0; }) ? '<p class="small faint">Dropping him leaves dead cap: ' + FX.deadOf(p).map(function (v, i) { return v > 0 ? U.m(v, 2) + ' in ' + E.YEARS[i] : ''; }).filter(Boolean).join(', ') + '.</p>' : '') + '</div>';
    // what you can do
    var acts = [];
    if (me && o === me) {
      var legal = ['F', 'D', 'G', 'BN', 'IR', 'MIN'].filter(function (x) { return x !== sl && !FX.canSlot(p, x); });
      acts.push('<label class="small">Move to <select id="fxc-mv" aria-label="Move to slot"><option value="">…</option>' + legal.map(function (x) { return '<option value="' + x + '">' + FX.SLOT_NAME[x] + '</option>'; }).join('') + '</select></label>');
      // in IR or the minors with a full roster: say so and offer the swaps that work (the Move list would only fail)
      var rm = FX.roomFor(p);
      if (rm) acts.push('<div class="callout small" style="flex-basis:100%">Your roster is full (' + rm.n + ' of ' + rm.max + '), so bringing him up needs a spot. ' +
        (rm.swaps.length ? 'Swap him with a player who can take his ' + FX.SLOT_NAME[rm.from].toLowerCase() + ' spot:<div class="controls" style="margin-top:6px">' + rm.swaps.slice(0, 4).map(function (q) { return '<button class="btn sm" type="button" data-cswap="' + esc(q.id) + '">⇄ ' + esc(q.n) + ' (' + FX.SLOT_SHORT[FX.slot(q)] + ')</button>'; }).join('') + '</div>' :
          'Nobody on your active roster can take his ' + FX.SLOT_NAME[rm.from].toLowerCase() + ' spot' + (rm.from === 'MIN' ? ' (minors slots are for players under the career-games line)' : ' (IR is for injured players)') + '. ') +
        (rm.toIR.length ? ' Or move an injured player to IR: ' + rm.toIR.slice(0, 3).map(function (q) { return esc(q.n); }).join(', ') + '.' : '') + ' Or drop someone first on <a href="#/app-team">My team</a>.</div>');
      acts.push('<button class="btn sm" type="button" id="fxc-blk">' + (s.block[p.id] ? '✓ On the trading block' : '📣 Put on the trading block') + '</button>');
      acts.push('<button class="btn sm ghost" type="button" id="fxc-drop">Drop</button>');
    } else if (me && !o) {
      acts.push('<button class="btn sm primary" type="button" id="fxc-add">' + (FX.onWaivers(p) ? 'Put in a claim' : '+ Add') + '</button>');
    } else if (me && o) {
      acts.push('<a class="btn sm primary" href="' + U.hash('app-trades', null, { with: o, get: p.id }) + '">🔁 Propose a trade</a>');
    }
    if (me) acts.push('<button class="btn sm ghost" type="button" id="fxc-watch" aria-pressed="' + !!s.watch[p.id] + '">' + (s.watch[p.id] ? '★ Watching' : '☆ Watch') + '</button>');
    acts.push('<a class="btn sm ghost" href="#/player/' + encodeURIComponent(p.id) + '">Full player page →</a>');
    if (FX.isCommish()) acts.push('<a class="btn sm ghost" href="' + U.hash('app-cmtools', null, { p: p.id }) + '" title="Commissioner override: team, slot or contract">🛠️ Commissioner edit</a>');
    var hist = s.log.filter(function (e) { return e.id === p.id && !e.priv; }).slice(0, 3).map(function (e) { return '<li><span class="faint nowrap">' + esc(FX.ago(e.d)) + '</span> <span class="badge warn">' + FX.sb('sandbox', 'app') + '</span> ' + esc(e.t) + '</li>'; });
    var real = DP.playerMoves ? DP.playerMoves(p).slice(-3).reverse().map(function (m) { return '<li><span class="faint nowrap">' + esc(m.d) + '</span> ' + esc(m.k === 'trade' ? 'Traded ' + (m.from ? 'from ' + U.teamAbbr(m.from) + ' ' : '') + 'to ' + U.teamAbbr(m.to) : m.k === 'add' ? 'Added by ' + U.teamName(m.to) : 'Dropped by ' + U.teamName(m.from)) + '</li>'; }) : [];
    h += '<div><h3 class="small">Actions</h3><div class="fxcard-acts">' + acts.join('') + '</div>' + (hist.length || real.length ? '<h3 class="small">Moves</h3><ul class="list-plain small">' + hist.concat(real).join('') + '</ul>' : '') + '</div></div></div>';
    ui.modal(h);
    if (DP.fillShots) DP.fillShots(document.getElementById('modal-bg'));
    if (DP.fillEdge) DP.fillEdge(document.getElementById('modal-bg'));
    lastGames(p);
    var mv = U.qs('#fxc-mv'); if (mv) mv.addEventListener('change', function () {
      if (!mv.value) return;
      var full = FX.inSlot(o, mv.value).length >= (s.set.lineup[mv.value] || 1e9);
      if (full) { ui.closeModal(); DP.go('app-team'); U.toast('Those slots are full: tap Move on ' + p.n + ' and pick who to swap with'); return; }
      var err = FX.move(p, mv.value); ui.closeModal(); U.toast(err ? err.replace(/<[^>]+>/g, '') : p.n + ' moved to ' + FX.SLOT_NAME[mv.value]); DP.render();
    });
    var bk = U.qs('#fxc-blk'); if (bk) bk.addEventListener('click', function () { if (s.block[p.id]) delete s.block[p.id]; else s.block[p.id] = { d: new Date().toISOString() }; FX.save(); ui.closeModal(); U.toast(s.block[p.id] ? p.n + ' is on the trading block (see Trades → Trading block for offers)' : p.n + ' is off the block'); DP.render(); });
    var dr = U.qs('#fxc-drop'); if (dr) dr.addEventListener('click', function () { FX.dropDialog(p); });   // in place of the card: closing it first let its history step close the new dialog (14th usability test)
    U.qsa('[data-cswap]').forEach(function (b) { b.addEventListener('click', function () {
      var q = DP.E.byId[b.dataset.cswap], to = FX.slot(q), err = FX.move(p, to, q); ui.closeModal();
      U.toast(err ? err.replace(/<[^>]+>/g, '') : p.n + ' → ' + FX.SLOT_NAME[to] + ', ' + q.n + ' → ' + FX.SLOT_NAME[FX.slot(q)]); DP.render();
    }); });
    var ad = U.qs('#fxc-add'); if (ad) ad.addEventListener('click', function () { FX.addDialog(me, p, FX.onWaivers(p)); });
    var wt = U.qs('#fxc-watch'); if (wt) wt.addEventListener('click', function () { FX.watchToggle(p.id); });
  };

  // ------------------------------------------------------------------ notifications
  // [{k: stable key, ic, t: html, href, now: 1 if it needs action or is news worth an alert, fyi: 1 if it's news,
  // not something to do (listed under Recent, not Needs you: tenth usability test)}] newest first
  FX.notes = function (me) {
    if (!me) return [];
    var E = DP.E, s = FX.st(), out = [], wk = FX.week(), wi = wk.lock !== null ? wk.lock : wk.cur;
    // needs action
    s.trades.filter(function (x) { return FX.tradeAwaits(x, me); }).forEach(function (x) { out.push({ k: 'to:' + x.id, ic: '🔁', t: (x.legs ? FX.parties(x).length + '-team trade offer from <b>' : 'Trade offer from <b>') + esc(U.teamName(x.from)) + '</b>' + (x.legs ? ' (with ' + esc(FX.partyNames(x, [me, x.from])) + ')' : '') + (x.note ? ': ' + esc(x.note) : '') + (x.msg ? ' 💬 “' + esc(x.msg.length > 60 ? x.msg.slice(0, 57) + '…' : x.msg) + '”' : ''), href: U.hash('app-trades', null, { tab: 'inbox' }), now: 1, d: x.d }); });
    // accepted deals waiting on the commissioner (review) or on this team's vote
    var rv = s.set.tradeReview;
    s.trades.filter(function (x) { return x.status === 'review'; }).forEach(function (x) {
      var nm = FX.parties(x).map(U.teamAbbr).join('–'), ru = x.reviewUntil ? FX.until(x.reviewUntil) : '', left = ru ? ' (goes through on its own ' + (ru === 'now' ? 'any moment now' : 'in ' + ru) + ' unless ' + (rv === 'vote' ? 'the league votes it down' : 'vetoed') + ')' : '';
      if (rv === 'commish' && FX.isCommish() && FX.shared()) out.push({ k: 'rv:' + x.id, ic: '⚖️', t: '<b>Trade to review:</b> ' + esc(nm) + left, href: '#/app-commish', now: 1 });
      else if (rv === 'vote' && FX.shared() && !FX.tradeIn(x, me) && !(x.votes || {})[me]) out.push({ k: 'vt:' + x.id, ic: '🗳️', t: '<b>League vote:</b> the ' + esc(nm) + ' trade' + left, href: '#/app-trades', now: 1 });
    });
    FX.issues(me).filter(function (x) { return x.lvl === 'bad'; }).forEach(function (x) { out.push({ k: 'iss:' + x.t, ic: '🔴', t: 'Lineup: ' + x.t, href: '#/app-team', now: 1 }); });
    var zero = FX.roster(me).filter(function (p) { var sl = FX.slot(p); return (sl === 'F' || sl === 'D' || sl === 'G') && !E.games(p, wi).N; });
    if (zero.length) out.push({ k: 'zero:' + wi + ':' + zero.map(function (p) { return p.id; }).join(','), ic: '📅', t: zero.length + ' starter' + (zero.length > 1 ? 's have' : ' has') + ' no games in week ' + (wi + 1) + ': ' + zero.slice(0, 3).map(function (p) { return esc(p.n); }).join(', ') + (zero.length > 3 ? ' +' + (zero.length - 3) : ''), href: '#/app-team', now: 1 });
    var hurt = FX.roster(me).filter(function (p) { var sl = FX.slot(p); return (sl === 'F' || sl === 'D' || sl === 'G') && p.inj && /IR|O/.test(p.inj[0] || ''); });
    if (hurt.length) out.push({ k: 'hurt:' + hurt.map(function (p) { return p.id; }).join(','), ic: '🩹', t: 'Injured starter' + (hurt.length > 1 ? 's' : '') + ': ' + hurt.map(function (p) { return esc(p.n) + ' (' + esc(p.inj[0]) + ')'; }).join(', '), href: '#/app-team', now: 1 });
    var a = s.au;
    if (a && a.run) {
      // lots I bid on or set a max on that another team now leads (in a shared league my max bids are a.mxT[me])
      var myMx = FX.shared() ? ((a.mxT || {})[me] || {}) : (a.mx || {});
      var mx = a.lots.filter(function (l) { return l.by !== me && (myMx[l.id] || (l.hist || []).some(function (x) { return x[0] === me; })); });
      if (mx.length) out.push({ k: 'au-out:' + mx.map(function (l) { return l.id + l.bid; }).join(','), ic: '🔨', t: 'Outbid in the auction on ' + mx.map(function (l) { return esc(E.byId[l.id].n) + ' (' + esc(U.teamAbbr(l.by)) + ' ' + U.m(l.bid, 1) + ')'; }).join(', '), href: '#/app-auction', now: 1 });
      if (a.order[a.nom % a.order.length] === me && a.lots.length < ((s.set || {}).lots || 1)) out.push({ k: 'au-nom:' + a.sold.length + ':' + (a.nomAt || 0), ic: '🔨', t: 'Your turn to nominate in the auction', href: '#/app-auction', now: 1 });
      // turns to nominate that passed while I wasn't there (the room moves on after the nomination clock)
      var sk = (a.skips || {})[me]; if (sk) out.push({ k: 'au-skip:' + sk, ic: '⏭', t: 'Your time to nominate ran out ' + (sk > 1 ? sk + ' times' : 'once') + ': the turn passed to the next team (you can still bid on every player)', href: '#/app-auction', now: 1 });
    }
    // a player I bid on (or set a max on) and another team won: the last day's, newest first (private to my team)
    if (a && a.lostT && a.lostT[me]) a.lostT[me].filter(function (x) { return x.at && Date.now() - x.at < 864e5 && E.byId[x.id]; }).slice(0, 4).forEach(function (x) {
      out.push({ k: 'au-lost:' + x.id + ':' + x.at, ic: '🔨', t: '<b>' + esc(U.teamName(x.by)) + '</b> won ' + esc(E.byId[x.id].n) + ' for ' + U.m(x.price, 1) + ' (your top bid or max: ' + U.m(x.mx, 1) + ')', href: '#/app-auction', now: Date.now() - x.at < 6e5 ? 1 : 0, fyi: 1, d: new Date(x.at).toISOString() });
    });
    // a player won in the last 10 minutes (a max bid can win him while you're on another page, or away)
    if (a && a.sold) a.sold.filter(function (x) { return x.t === me && x.at && Date.now() - x.at < 6e5 && E.byId[x.id]; }).slice(0, 3).forEach(function (x) {
      out.push({ k: 'au-won:' + x.id, ic: '🔨', t: 'You won ' + esc(E.byId[x.id].n) + ' in the auction for ' + U.m(x.price, 1) + ' (' + x.term + ' yr' + (x.term > 1 ? 's' : '') + (x.htd ? ', you pay ' + U.m(x.pay, 2) + ' with the hometown discount' : '') + ')', href: '#/app-auction', now: 1, fyi: 1, d: new Date(x.at).toISOString() });
    });
    // the commissioner closed (or reopened) the offseason decisions: every team hears it once (eleventh usability test)
    var OF = FX.isCommish() ? {} : s.off || {};   // (the commissioner did it)
    if (OF.locked && OF.lockedAt) out.push({ k: 'off-closed:' + OF.lockedAt, ic: '🔒', t: 'The commissioner closed contract decisions for ' + esc(E.YEARS[1]) + ': yours stand as they are in the Offseason Center', href: '#/app-off', d: OF.lockedAt });
    else if (!OF.locked && OF.openedAt && Date.now() - Date.parse(OF.openedAt) < 7 * 864e5) out.push({ k: 'off-open:' + OF.openedAt, ic: '🔓', t: 'The commissioner reopened contract decisions for ' + esc(E.YEARS[1]) + ': you can change yours again', href: '#/app-off', d: OF.openedAt });
    var dr = s.dr;
    if (dr && dr.run && dr.order && dr.order[dr.i] && dr.order[dr.i].owner === me) out.push({ k: 'dr:' + dr.i, ic: '🎯', t: 'You are on the clock in the prospect draft (pick ' + esc(DP.pickLabel ? DP.pickLabel(dr.i + 1) : '#' + (dr.i + 1)) + ')', href: '#/app-draft', now: 1 });
    // prospects in my queue that other teams took: the last 3 (my queue is my own; nobody else sees it)
    var myQ = dr ? (FX.shared() ? ((dr.qT || {})[me] || []) : (dr.q || [])) : [];
    if (dr && dr.picks && myQ.length) dr.picks.filter(function (x) { return x.owner !== me && myQ.indexOf(x.key) >= 0; }).slice(-3).reverse().forEach(function (x) {
      out.push({ k: 'drq:' + x.i, ic: '🎯', t: '<b>' + esc(U.teamName(x.owner)) + '</b> took ' + esc(x.name) + ' from your queue (pick ' + esc(DP.pickLabel ? DP.pickLabel(x.i + 1) : '#' + (x.i + 1)) + ')', href: '#/app-draft', d: x.at ? new Date(x.at).toISOString() : undefined });
    });
    // a pick the room made for me (auto-draft on, or my clock ran out): I may not have been there to see it
    if (dr && dr.picks) dr.picks.filter(function (x) { return x.owner === me && x.by; }).slice(-3).reverse().forEach(function (x) {
      out.push({ k: 'drp:' + x.i, ic: '🎯', t: (x.by === 'auto' ? 'Auto-draft took ' : x.by === 'cm' ? 'The commissioner picked ' : 'Your clock ran out: the room took ') + esc(x.name) + ' for you at ' + esc(DP.pickLabel ? DP.pickLabel(x.i + 1) : '#' + (x.i + 1)) + (x.fq === 1 ? ' (from your queue)' : x.fq === 0 ? ' (best available: nobody in your queue was left)' : ''), href: '#/app-draft', now: x.at && Date.now() - x.at < 6e5 ? 1 : 0, fyi: 1, d: x.at ? new Date(x.at).toISOString() : undefined });
    });
    // the near-graduation watch: MNR players within 5 games of the line
    FX.roster(me).forEach(function (p) {
      if (FX.k(p).ct !== 'MNR' || FX.graduated(p)) return;
      var thr = p.G ? E.RULES.gradGoalie : E.RULES.gradSkater, left = thr - (p.cgp || 0);
      if (left > 0 && left <= 5) out.push({ k: 'grad:' + p.id + ':' + left, ic: '🌱', t: esc(p.n) + ' is ' + left + ' NHL game' + (left > 1 ? 's' : '') + ' from graduating (' + thr + ')' + (FX.slot(p) !== 'MIN' ? '. On the active roster he can\'t be sent down after that.' : ''), href: '#/app-team' });
    });
    // activity that involves me
    // one note per event: a trade shows once (not also from the activity log and the board), and an add that dropped
    // someone shows once (not also as the drop)
    var shownT = {}, tms = [], nT = 0, nA = 0, ms = function (d) { return new Date(d).getTime() || 0; };
    var near = function (d) { var t = ms(d); return tms.some(function (x) { return Math.abs(x - t) < 5000; }); };
    // what happened to my offers (not what I did myself: withdrawing my own offer, or backing out of it, needs no bell)
    // (x.at: when the trade last changed status; offers from before it was kept show their sent time)
    s.trades.filter(function (x) { return x.status === 'withdrawn' && x.wdBy && x.wdBy !== me && FX.tradeIn(x, me); }).slice(0, 4).forEach(function (x) {
      shownT[x.id] = 1;
      var nm = esc(FX.parties(x).map(U.teamAbbr).join('–'));
      out.push({ k: 'wd:' + x.id, ic: '❌', t: '<b>' + esc(U.teamName(x.wdBy)) + '</b> ' + (x.reply ? 'backed out of the ' + nm + ' trade' + (/during review/.test(x.reply) ? ' during review' : '') : 'withdrew its offer (the ' + nm + ' trade)'), href: U.hash('app-trades', null, { tab: 'hist' }), d: x.at || x.d });
    });
    // the commissioner: a deal under review that a team backed out of (nothing left to review)
    if (FX.shared() && FX.isCommish() && (s.set || {}).tradeReview === 'commish') s.trades.filter(function (x) { return x.status === 'withdrawn' && x.wdBy && /during review/.test(x.reply || '') && !FX.tradeIn(x, me); }).slice(0, 3).forEach(function (x) {
      out.push({ k: 'wdr:' + x.id, ic: '⚖️', t: '<b>' + esc(U.teamName(x.wdBy)) + '</b> backed out of the ' + esc(FX.parties(x).map(U.teamAbbr).join('–')) + ' trade during review: nothing left to review', href: '#/app-commish', d: x.at || x.d });
    });
    // (a veto is in the league's log below, with its reason)
    // what my team gets and gives in a deal, in words ("you get A for B, C")
    var mySide = function (x) {
      var L = FX.legs(x), lb = function (l) { return esc(FX.assetLabel(l.k)); }, get = L.filter(function (l) { return l.t === me; }).map(lb), give = L.filter(function (l) { return l.f === me; }).map(lb);
      return get.length ? 'you get ' + get.join(', ') + (give.length ? ' for ' + give.join(', ') : '') : give.length ? 'you give ' + give.join(', ') : '';
    };
    var revW = (s.set || {}).tradeReview === 'vote' ? 'the league vote' : 'commissioner review';
    s.trades.filter(function (x) { return x.from === me && x.status !== 'pending' && !(x.status === 'withdrawn' && (x.wdBy === me || !x.wdBy || shownT[x.id])) && x.status !== 'vetoed'; }).slice(0, 8).forEach(function (x) {
      shownT[x.id] = 1;
      var how = x.status === 'done' ? (x.okBy === 'commish' ? 'The commissioner approved your trade with ' : x.auto ? 'Your trade with ' : '') : '';
      var t = x.status === 'done' && how ? how + esc(FX.partyNames(x, me)) + (x.auto ? ' went through (its review ended with no veto)' : '') :
        esc(FX.partyNames(x, me)) + ' ' + ({ done: 'accepted your trade: it\'s done', review: 'accepted your trade: it now waits on ' + revW, countered: 'countered your offer', declined: 'declined your offer', withdrawn: 'offer withdrawn', failed: 'trade could not go through', expired: /^No answer/.test(x.reply || '') ? 'didn\'t answer your offer in time: it expired' : 'offer closed: ' + esc(x.reply || 'part of it went in another deal') }[x.status] || x.status);
      var side = x.status === 'done' || x.status === 'review' ? mySide(x) : '';
      out.push({ k: 'tr:' + x.id + ':' + x.status, ic: x.status === 'done' ? '✅' : x.status === 'review' ? '⚖️' : x.status === 'countered' ? '↩️' : x.status === 'expired' ? '⌛' : '❌', t: t + (side ? ' (' + side + ')' : '') + (x.reply && x.status !== 'expired' ? ': “' + esc(x.reply) + '”' : ''), href: U.hash('app-trades', null, { tab: 'hist' }), d: x.at || x.d });
    });
    // a deal I accepted (not mine to start) that went through after its review: approved, or no veto in time
    s.trades.filter(function (x) { return x.from !== me && x.status === 'done' && (x.okBy === 'commish' || x.auto) && FX.tradeIn(x, me) && !shownT[x.id]; }).slice(0, 4).forEach(function (x) {
      shownT[x.id] = 1;
      var side = mySide(x);
      out.push({ k: 'tr:' + x.id + ':done', ic: '✅', t: (x.okBy === 'commish' ? 'The commissioner approved your trade with ' + esc(FX.partyNames(x, me)) : 'Your trade with ' + esc(FX.partyNames(x, me)) + ' went through (its review ended with no veto)') + (side ? ' (' + side + ')' : ''), href: U.hash('app-trades', null, { tab: 'hist' }), d: x.at || x.done || x.d });
    });
    // offers to me that ran out of time before I answered
    s.trades.filter(function (x) { return x.status === 'expired' && x.from !== me && FX.tradeIn(x, me) && /^No answer/.test(x.reply || ''); }).slice(0, 3).forEach(function (x) { out.push({ k: 'tx:' + x.id, ic: '⌛', t: 'An offer from <b>' + esc(U.teamName(x.from)) + '</b> expired before you answered', href: U.hash('app-trades', null, { tab: 'hist' }), d: x.at || x.d }); });
    var mine = s.log.filter(function (e) { return !e.priv && (Array.isArray(e.team) ? e.team.indexOf(me) >= 0 : e.team === me) && (e.kind === 'add' || e.kind === 'claim' || e.kind === 'drop' || e.kind === 'trade'); });
    mine.filter(function (e) {
      if (e.kind === 'trade' && e.tid && shownT[e.tid]) { tms.push(ms(e.d)); return false; }
      if (e.kind === 'drop') return !mine.some(function (x) { return (x.kind === 'add' || x.kind === 'claim') && x.team === e.team && Math.abs(ms(x.d) - ms(e.d)) < 5000 && / and dropped /.test(x.t); });
      return true;
    }).filter(function (e) {   // the 5 latest adds and drops, and the 4 latest trades counted apart (a busy week of
      return e.kind === 'trade' ? ++nT <= 4 : ++nA <= 5;   // adds had pushed a finished trade off the list)
    }).forEach(function (e) { tms.push(ms(e.d)); out.push({ k: 'log:' + e.d + ':' + e.kind, ic: { add: '➕', claim: '➕', drop: '➖', trade: '🔁' }[e.kind], t: esc(e.t), href: '#/app-moves', d: e.d }); });
    s.trades.forEach(function (x) { if (shownT[x.id] && x.status === 'done') { var e = s.log.filter(function (y) { return y.tid === x.id; })[0]; if (e) tms.push(ms(e.d)); } });
    // my watch list: a watched player another team dropped in the last 3 days who is still free (on waivers: claim him;
    // else a free agent: add him). The watch list is kept for the team by the league server, so this buzzes the team's
    // phones too (server.js, kind 'watch').
    var wl = s.watch || {}, wlSeen = {};
    if (me) s.log.filter(function (e) { return e.kind === 'drop' && e.id && wl[e.id] && e.team !== me && Date.now() - ms(e.d) < 3 * 864e5; }).forEach(function (e) {
      var p = E.byId[e.id]; if (!p || wlSeen[e.id] || FX.owner(p)) return; wlSeen[e.id] = 1;
      var wv = FX.onWaivers(p), wt = wv && FX.waiverText ? FX.waiverText(p).replace(/; dropped by .*$/, '') : '';
      var fa = FX.freeAct(p, me);   // the link opens his claim/add dialog; once the claim is in it says so and stops needing you
      out.push({ k: 'wl:' + e.id + ':' + e.d + (fa.done ? ':in' : ''), ic: '⭐', t: '<b>' + esc(p.n) + '</b> (on your watch list) was dropped by ' + esc(U.teamName(e.team)) + (fa.done ? ': on waivers, and your claim is in' : wv ? ': on waivers' + (wt ? ', ' + esc(wt) : '') + '. Put in a claim' : ' and is a free agent: add him'), href: fa.href, d: e.d, now: fa.done ? 0 : 1 });   // a claim or an add to make: under "Needs you" (13th usability test)
    });
    // ... and a watched player another team put on its trading block in the last 7 days (a mark without a date: while he's on it)
    if (me) Object.keys(s.block || {}).forEach(function (id) {
      var p = wl[id] && E.byId[id], t = p && FX.owner(p), b = s.block[id], bd = b && b.d; if (!p || !t || t === me || (bd && Date.now() - ms(bd) > 7 * 864e5)) return;
      out.push({ k: 'wl:b:' + id + ':' + (bd || ''), ic: '⭐', t: '<b>' + esc(p.n) + '</b> (on your watch list) is on ' + esc(U.poss(U.teamName(t))) + ' trading block: make an offer', href: U.hash('app-trades', null, { with: t, get: id }), d: bd || undefined });
    });
    // NHL roster moves (data/nhlmoves.js, nightly) in the last 3 days: one of my players, or a watched player, called up,
    // sent down (or waived, released) or traded. The league server buzzes them like the rest: mine as lineup news
    // ('mv:'), the watch list's as watch-list news ('wl:mv:'). A browser loads the file once, after the app opens.
    var M = DP.nhlmoves;
    if (!M && DP.loadMoves && !FX.serverSide && !FX._mvAsked) { FX._mvAsked = 1; DP.loadMoves(function (x) { if (x) bellCount(); }); }
    if (me && M && M.ev) {
      var cut = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10), mine0 = {}, mvSeen = {};
      FX.roster(me).forEach(function (p) { mine0[p.id] = p; });
      M.ev.forEach(function (m) {
        if (!m || m[0] < cut || !m[6]) return;
        var id = m[6], p = mine0[id] || (wl[id] ? E.byId[id] : null), own = !!mine0[id];
        if (!p || mvSeen[id + m[0]]) return; mvSeen[id + m[0]] = 1;
        var nm = '<b>' + esc(p.n) + '</b>' + (own ? '' : ' (on your watch list)'), sl = own ? FX.slot(p) : '', where = sl === 'MIN' ? ' (in your minors)' : sl === 'F' || sl === 'D' || sl === 'G' ? ' (in your lineup)' : '';
        var club = function (c) { return esc(FX.nhlName ? FX.nhlName(c) : c); };   // "Minnesota Wild": "MIN" reads like the minors slot
        var t = m[4] && m[5] ? nm + where + ' moved from the ' + club(m[4]) + ' to the ' + club(m[5]) + ' (traded or claimed)'
          : m[5] ? nm + where + ' was added to the ' + club(m[5]) + ' roster (called up, claimed or signed)'
          : nm + where + ' is off the ' + club(m[4]) + ' roster (sent down, waived or released)' + (where === ' (in your lineup)' ? ': check your lineup' : '');
        out.push({ k: (own ? 'mv:' : 'wl:mv:') + id + ':' + m[0] + ':' + (m[4] || '') + '>' + (m[5] || ''), ic: '🚌', t: t, href: own ? '#/app-news?k=nhl' : '#/app-news?s=watch&k=nhl', d: m[0] + 'T12:00:00Z' });
      });
    }
    // the board: open polls I haven't voted in, replies to my posts
    s.board.slice(-60).forEach(function (b) {
      if (b.poll && !b.poll.closed && !Object.prototype.hasOwnProperty.call(b.poll.votes || {}, me)) out.push({ k: 'poll:' + (b.id || b.d), ic: '📊', t: 'Poll: ' + esc(b.poll.q) + ' (your vote)', href: '#/app', now: 1, d: b.d });
      if (b.who === me && b.re) b.re.forEach(function (r) { if (r.who !== me) out.push({ k: 're:' + r.d + r.who, ic: '💬', t: esc(U.teamName(r.who)) + ' replied: ' + esc(r.t.slice(0, 90)), href: '#/app', d: r.d }); });
    });
    // the commissioner's pinned announcements from the last 30 days (not for the team that posted it)
    s.board.slice(-60).forEach(function (b) { if (b.cm && b.ann && !b.poll && b.who !== me && Date.now() - Date.parse(b.d) < 30 * 864e5) out.push({ k: 'ann:' + (b.id || b.d), ic: '📌', t: '<b>Commissioner:</b> ' + esc(String(b.t).slice(0, 140)) + (String(b.t).length > 140 ? '…' : ''), href: '#/app', now: 1, d: b.d }); });
    // the commissioner's reminders to this team (Commissioner → This week → Notify)
    s.log.filter(function (e) { return e.kind === 'nudge' && e.team === me; }).slice(0, 3).forEach(function (e) { out.push({ k: 'ng:' + e.d, ic: '📣', t: esc(e.t), href: '#/app-team', d: e.d, now: Date.now() - Date.parse(e.d) < 2 * 864e5 ? 1 : 0 }); });
    s.log.filter(function (e) { return e.kind === 'claimlost' && e.team === me; }).slice(0, 3).forEach(function (e) { out.push({ k: 'cl:' + e.d + e.t.length, ic: '⏳', t: esc(e.t), href: '#/app-players', d: e.d }); });
    // the commissioner's changes to my team, and league-wide ones (settings: no team)
    s.log.filter(function (e) { return e.kind === 'commish' && (Array.isArray(e.team) ? e.team.indexOf(me) >= 0 : e.team === me || e.team === ''); }).slice(0, 5).forEach(function (e) { out.push({ k: 'cm:' + e.d, ic: '🛠️', t: esc(e.t), href: '#/app-moves?k=commish', d: e.d }); });
    // (a back-out during review is the ❌ note above, not again from the board)
    s.board.filter(function (b) { return b.sys && b.t.indexOf(U.teamName(me)) >= 0 && b.t.indexOf('🛠️ Commissioner') !== 0 && !/ backed out of a trade with /.test(b.t) && !near(b.d); }).slice(-4).reverse().forEach(function (b) { out.push({ k: 'b:' + b.d, ic: '📣', t: esc(b.t), href: '#/app', d: b.d }); });
    return out;
  };
  FX.unseen = function (me) { var seen = FX.st().seen || {}; return FX.notes(me).filter(function (n) { return !seen[n.k]; }).length; };
  // the bell's count, in place (a data file that arrives after the page was drawn: NHL roster moves)
  function bellCount() {
    var me = FX.me(), btn = U.qs('.fxbell'); if (!me || !btn) return;
    var n = FX.unseen(me), b = U.qs('b', btn);
    if (n) { if (!b) { b = document.createElement('b'); btn.appendChild(b); } b.textContent = n; } else if (b) b.remove();
    btn.setAttribute('aria-label', 'Notifications' + (n ? ', ' + n + ' new' : ''));
  }
  FX.openNotes = function () {
    var me = FX.me(), s = FX.st(), ns = FX.notes(me), seen = s.seen || {};
    var row = function (n) { return '<li class="' + (seen[n.k] ? '' : 'fxunseen') + '"><span aria-hidden="true">' + n.ic + '</span><a href="' + esc(n.href || '#/app') + '">' + n.t + '</a>' + (n.d ? '<span class="faint small nowrap">' + esc(FX.ago(n.d)) + '</span>' : '') + '</li>'; };
    // newest first (the ones without a time, like a near-graduation watch, are about now)
    var act = ns.filter(function (n) { return n.now && !n.fyi; }), rest = ns.filter(function (n) { return !n.now || n.fyi; }).sort(function (a, b) { var x = a.d || '9', y = b.d || '9'; return x < y ? 1 : x > y ? -1 : 0; });
    var h = '<h2>🔔 Notifications</h2>' + (!me ? '<p class="muted">Pick your team to get notifications.</p>' :
      (act.length ? '<h3 class="small">Needs you</h3><ul class="list-plain fxnotes">' + act.map(row).join('') + '</ul>' : '<p class="small muted">Nothing needs you right now.</p>') +
      (rest.length ? '<h3 class="small">Recent</h3><ul class="list-plain fxnotes">' + rest.map(row).join('') + '</ul>' : '') +
      // what the league server already does, not what "a real version would" (it sends phone alerts: tenth usability test)
      '<details class="small" style="margin-top:10px"><summary>Alerts on your phone</summary><p>' + (FX.shared() ? 'With the app closed, the league server can send what needs your team (trade offers and answers, reviews and votes, outbids, your turn in the auction and draft, waiver results, lineup problems, NHL call-ups, send-downs and trades of your players, news of a player on your watch list) as this device\'s own notifications, through the free ntfy app, or by email: choose under <a href="#/app-net?go=alerts">Shared league → 📲 Phone and email alerts</a>.' : 'In a shared league the league server can send what needs your team (trade offers and answers, outbids, your turn in the auction and draft, waiver results, lineup problems, NHL call-ups, send-downs and trades of your players, news of a player on your watch list) to your phone or by email, with the app closed.') + '</p></details>');
    var can = 'Notification' in window;
    if (me) h += '<div class="fxalrow small"><button class="btn sm" type="button" id="fxal-tog" aria-pressed="' + FX.alertsOn() + '"' + (can ? '' : ' disabled') + '>' + (FX.alertsOn() ? '🔔 Pop-ups while the app is open: on' : '🔕 Pop-ups while the app is open: off') + '</button> <span class="muted">' + (can ? 'On this device, while the app is open but not in front (you are in another tab, window or app), trade offers, answers to your offers, outbids, your turn in the auction or draft and new polls pop up as notifications. A phone pauses a page it isn\'t showing, so on a phone use the alerts that come with the app closed. ' + FX.sb('Phone push for the real league today: <a href="#/alerts">HQ Alerts</a>.', 'With the app closed: <a href="#/app-net">phone alerts</a> on the Shared league page.') : 'This browser can\'t show notifications (on an iPhone, add the site to the Home Screen first).') + '</span></div>';
    if (me && FX.shared() && FX.netReq) h += '<p class="small" id="fxal-ph" style="margin:6px 0 0"></p>';
    var body = ui.modal(h);
    var ph = U.qs('#fxal-ph', body);
    if (ph) FX.netReq('GET', '/api/alerts').then(function (r) { if (r.s !== 200 || !r.b || !r.b.avail) return; ph.innerHTML = r.b.on ? '📲 Phone alerts (app closed): <b>on</b> for your team' : '📲 Phone alerts (app closed): off · <a href="#/app-net">turn them on</a>'; }, function () { /* offline */ });
    var tg = U.qs('#fxal-tog', body);
    if (tg) tg.addEventListener('click', function () { FX.alertsToggle(function (on) { tg.textContent = on ? '🔔 Pop-ups while the app is open: on' : '🔕 Pop-ups while the app is open: off'; tg.setAttribute('aria-pressed', on); tg.focus(); }); });
    s.seen = s.seen || {}; ns.forEach(function (n) { s.seen[n.k] = 1; }); FX.save();
    var b = U.qs('.fxbell b'); if (b) b.remove();
  };

  // ------------------------------------------------------------------ browser alerts (this device)
  // Switched on per device. While the app is open in a background tab, what needs you (and answers to your offers)
  // pops up as a system notification; a real version would also send push notifications from its server. Checked
  // every 15 s and right after a shared league's update arrives. What was already there when alerts started, or
  // came while the page was in front, doesn't pop up.
  var ALK = 'fxalerts', alerted = null;
  FX.alertsOn = function () { try { return !!U.store.get(ALK, false) && 'Notification' in window && Notification.permission === 'granted'; } catch (e) { return false; } };
  FX.alertsToggle = function (cb) {
    var fin = function (on) { if (cb) cb(on); };
    if (!('Notification' in window)) { U.toast('This browser can\'t show notifications'); fin(false); return; }
    if (FX.alertsOn()) { try { U.store.set(ALK, 0); } catch (e) { /* storage off */ } U.toast('Alerts off on this device'); fin(false); return; }
    var done = false, got = function (r) {
      if (done) return; done = true;
      if (r === 'granted') { try { U.store.set(ALK, 1); } catch (e) { /* storage off */ } alerted = null; FX.checkAlerts(); U.toast('Alerts on: they pop up while the app is open in another tab'); fin(true); }
      else { U.toast(r === 'denied' ? 'Notifications are blocked for this site: allow them in the browser\'s site settings' : 'Alerts stay off'); fin(false); }
    };
    try { var pr = Notification.requestPermission(got); if (pr && pr.then) pr.then(got); } catch (e) { got('default'); }
  };
  var plain = function (html) { try { return new DOMParser().parseFromString('<p>' + html + '</p>', 'text/html').body.textContent; } catch (e) { return String(html).replace(/<[^>]+>/g, ''); } };
  // something new that needs you: a browser notification while the app is in another tab (alerts on), and a message
  // on screen while you're in the app on another page (a manager on the Team page missed his turn to nominate: eighth
  // usability test)
  FX.checkAlerts = function () {
    var me = FX.me(); if (!me) return 0;
    // what needs you, plus news about your deals and claims: an offer withdrawn or backed out of, one that ran out,
    // a waiver claim won or lost (no pop-up for waiver results: tenth usability test)
    var ns = FX.notes(me).filter(function (n) { return n.now || /^(to|tr|wd|wdr|tx|cl):/.test(n.k) || /^log:.*:claim$/.test(n.k); }), seen = FX.st().seen || {};
    // what was already there when the app opened isn't news, except a turn that is yours now (to nominate, on the clock)
    if (!alerted || alerted._me !== me) { alerted = { _me: me }; ns.forEach(function (n) { if (!/^(au-nom|dr):/.test(n.k)) alerted[n.k] = 1; }); }
    var fresh = ns.filter(function (n) { return !alerted[n.k] && !seen[n.k]; });
    fresh.forEach(function (n) { alerted[n.k] = 1; });
    if (!fresh.length) return 0;
    if (!document.hidden) {
      // on another page of the app, with Open. In a shared league also on the page it belongs to (a manager on the
      // Trades page building a deal on a phone didn't see the offer arrive: tenth usability test), Open only when it
      // leads elsewhere; the auction and draft rooms tell their own news
      var r = U.parseHash().route || '', room = r === 'app-auction' || r === 'app-draft';
      var here = /^app/.test(r) ? fresh.filter(function (n) { return (n.href || '').replace(/^#\//, '').split('?')[0] !== r || (FX.shared() && !room); })[0] : null;
      if (here && FX.toast) {
        var cur = (here.href || '#/app') === location.hash, msg = '🔔 ' + plain(here.t) + (fresh.length > 1 ? ' (+' + (fresh.length - 1) + ' more in 🔔)' : '');
        if (cur) FX.toast(msg, null, null, 9000); else FX.toast(msg, 'Open', function () { location.hash = here.href || '#/app'; }, 9000);
      }
      return fresh.length;
    }
    if (!FX.alertsOn()) return 0;
    fresh.slice(0, 3).forEach(function (n) {
      try {
        var nt = new Notification('Dynasty Puck · ' + U.teamAbbr(me), { body: plain(n.t), tag: n.k });
        nt.onclick = function () { try { window.focus(); } catch (e) { /* ok */ } location.hash = n.href || '#/app'; if (nt.close) nt.close(); };
      } catch (e) { /* the browser refused (e.g. a phone that only allows them from an installed app) */ }
    });
    return fresh.length;
  };
  setInterval(function () { try { if (FX.me() && (FX.shared() || FX.alertsOn())) FX.checkAlerts(); } catch (e) { /* never break the page */ } }, 15000);

  // ------------------------------------------------------------------ the phone tab bar
  FX.tabbar = function () {
    var cur = DP._navCur || 'app', it = [['app', '🏠', 'Home'], ['app-team', '🧢', 'Team'], ['app-match', '🥊', 'Matchup'], ['app-players', '📋', 'Players'], ['app-trades', '🔁', 'Trades'], ['app-off', '📅', 'Offseason']];
    var off = ['app-off', 'app-auction', 'app-draft'];
    // the app's own bottom bar replaces HQ's on app pages (CSS hides #tabbar while this one is on the page)
    return '<nav class="tabbar fxtabbar" aria-label="App sections">' + it.map(function (x) { var on = x[0] === cur || (x[0] === 'app-off' && off.indexOf(cur) >= 0); return '<a href="#/' + x[0] + '"' + (on ? ' aria-current="page" class="on"' : '') + '><span class="i" aria-hidden="true">' + x[1] + '</span>' + x[2] + '</a>'; }).join('') +
      '<button type="button" data-act="fxmenu" aria-label="More app pages"><span class="i" aria-hidden="true">☰</span>More</button></nav>';
  };
  // the app's own menu (its pages only, like a fantasy app's "More" tab); Dynasty Puck HQ is one link away
  var MENU = [['League', [['app', '🏠', 'League home'], ['app-news', '📰', 'News'], ['app-league', '📊', 'Standings & schedule'], ['app-season', '🏆', 'Season & playoffs'], ['app-moves', '🧾', 'League activity'], ['app-msgs', '💬', 'Messages'], ['app-rules', '📜', 'Rulebook']]],
    ['My team', [['app-team', '🧢', 'Lineup & roster'], ['app-match', '🥊', 'Matchup'], ['app-players', '📋', 'Players & free agents'], ['app-trades', '🔁', 'Trades']]],
    ['Offseason', [['app-off', '📅', 'Offseason Center'], ['app-auction', '🔨', 'Auction room'], ['app-draft', '🎯', 'Prospect draft room']]],
    ['Commissioner', [['app-commish', '🧑‍⚖️', 'Settings, review, waivers'], ['app-cmtools', '🛠️', 'Commissioner tools'], ['app-lab', '🧪', 'Rules lab'], ['app-sched', '📅', 'Schedule maker']]]];
  FX.openMenu = function () {
    var cur = DP._navCur;
    // a manager in a shared league can't use the commissioner's pages: only the Rules lab (read-only) stays, under League
    var menu = FX.shared() && !FX.isCommish() ? MENU.filter(function (g) { return g[0] !== 'Commissioner'; }).map(function (g) { return g[0] === 'League' ? [g[0], g[1].concat([['app-lab', '🧪', 'Rules lab']])] : g; }) : MENU;
    var body = ui.modal('<h2 style="margin-top:0">🏟️ Fantasy app</h2><div class="fxmenu">' + menu.map(function (g) {
      return '<div><h3 class="small muted">' + esc(g[0]) + '</h3><ul class="list-plain">' + g[1].map(function (x) { return '<li><a href="#/' + x[0] + '"' + (x[0] === cur ? ' aria-current="page" class="on"' : '') + '><span aria-hidden="true">' + x[1] + '</span> ' + esc(x[2]) + '</a></li>'; }).join('') + '</ul></div>';
    }).join('') + '</div><p class="small" style="margin-top:12px"><a href="#/app-plan">How this app compares with Fantrax</a> · <button class="btn sm ghost" type="button" data-fx="notes">🔔 Notifications</button></p>' +
      '<p><a class="btn" href="#/home">📊 Dynasty Puck HQ (stats, models, tools) →</a></p>');
    FX.wire(body);
    U.qsa('a[href^="#/"]', body).forEach(function (a) { a.addEventListener('click', function () { ui.closeModal(); }); });
  };
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-act="fxmenu"]'); if (b) { e.preventDefault(); FX.openMenu(); } });

  // ------------------------------------------------------------------ league activity
  DP.pages['app-moves'] = {
    title: 'Activity · app prototype',
    render: function (el, hsh) {
      var E = DP.E, s = FX.st(), q = hsh.q, kind = q.k || '', team = q.t || '';
      var rows = [];
      FX.logPublic().forEach(function (e) { rows.push({ d: e.d, k: e.kind === 'claim' ? 'add' : e.kind, k2: ((e.kind === 'add' || e.kind === 'claim') && / and dropped /.test(e.t)) || (e.kind === 'trade' && /To make room: /.test(e.t)) ? 'drop' : '', t: e.team, sb: 1, html: esc(e.t) + (e.rev && e.rev.done ? ' <span class="badge">reversed by the commissioner</span>' : '') }); });
      (DP.league.moves || []).forEach(function (m) {
        if (m.type !== 'add' && m.type !== 'drop' && m.type !== 'claim') return;
        var p = E.byId[m.id], tm = m.to || m.from;
        rows.push({ d: m.d + 'T12:00:00Z', k: m.type === 'drop' ? 'drop' : 'add', t: tm, html: esc(U.teamName(tm)) + ' ' + (m.type === 'drop' ? 'dropped' : m.type === 'claim' ? 'claimed' : 'added') + ' ' + (p ? ui.plink(p) : esc(m.n || '')) });
      });
      (DP.league.trades || []).forEach(function (tr) {
        var side = {}; tr.moves.forEach(function (m) { (side[m.to] = side[m.to] || []).push(m.kind === 'player' && E.byId[m.id] ? ui.plink(E.byId[m.id]) : esc(m.label)); });
        rows.push({ d: tr.date + 'T12:00:00Z', k: 'trade', t: tr.teams, html: 'Trade: ' + tr.teams.map(function (t) { return '<b>' + esc(U.teamAbbr(t)) + '</b> gets ' + (side[t] || []).join(', '); }).join(' · ') });
      });
      // the offseason's signings and draft picks belong in the league's record too (eleventh usability test)
      var S0 = FX.st();
      ((S0.au && S0.au.sold) || []).forEach(function (x) {
        var p = E.byId[x.id]; if (!p || !x.t) return;
        rows.push({ d: new Date(x.at || S0.au.at || Date.now()).toISOString(), k: 'off', t: x.t, sb: 1, html: esc(U.teamName(x.t)) + ' won ' + ui.plink(p) + ' at the auction: ' + U.m(x.price, 1) + ', ' + x.term + ' yr' + (x.term > 1 ? 's' : '') + (x.htd ? ' (pays ' + U.m(x.pay, 2) + ' with the hometown discount)' : '') });
      });
      ((S0.dr && S0.dr.picks) || []).forEach(function (x) {
        var p = x.pid ? E.byId[x.pid] : null;
        rows.push({ d: new Date(x.at || S0.dr.at || Date.now()).toISOString(), k: 'off', ic: '🎯', t: x.owner, sb: 1, html: esc(U.teamName(x.owner)) + ' drafted ' + (p ? ui.plink(p) : esc(x.name)) + ' (' + esc(DP.pickLabel ? DP.pickLabel(x.i + 1) : '#' + (x.i + 1)) + (x.by ? ', ' + ({ auto: 'auto-draft', time: 'time ran out', cm: 'picked by the commissioner' }[x.by] || 'the room') : '') + ')' });
      });
      rows = rows.filter(function (r) { return (!kind || r.k === kind || r.k2 === kind) && (!team || (Array.isArray(r.t) ? r.t.indexOf(team) >= 0 : r.t === team)); }).sort(function (a, b) { return a.d < b.d ? 1 : -1; });
      var h = FX.head('🧾 League activity', 'Every add, drop, claim and trade: the real league\'s this season (Fantrax) and ' + FX.sb('what happened in this sandbox (marked). In a real version this is the league\'s single record of every transaction.', 'every move in the shared league (marked “app”).'));
      h += '<div class="controls"><label>Type <select id="fxa-k"><option value="">All</option>' + [['add', 'Adds & claims'], ['drop', 'Drops'], ['trade', 'Trades'], ['off', 'Auction & draft'], ['commish', 'Commissioner']].map(function (x) { return '<option value="' + x[0] + '"' + (kind === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label>' +
        '<label>Team <select id="fxa-t"><option value="">All teams</option>' + E.teams.map(function (t) { return '<option value="' + esc(t) + '"' + (team === t ? ' selected' : '') + '>' + esc(U.teamName(t)) + '</option>'; }).join('') + '</select></label><span class="small muted">' + rows.length + ' moves</span></div>';
      // the latest 60 first (a phone screen of moves is long): "Show more" adds 100 at a time
      var lim = Math.max(60, Math.min(rows.length, +q.n || 60)), byDay = {}, days = [];
      rows.slice(0, lim).forEach(function (r) { var d = r.d.slice(0, 10); if (!byDay[d]) { byDay[d] = []; days.push(d); } byDay[d].push(r); });
      h += '<div class="card">' + (days.length ? days.map(function (d) {
        return '<h3 class="small fxday">' + esc(new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })) + '</h3><ul class="list-plain small fxact">' + byDay[d].map(function (r) {
          var t = Array.isArray(r.t) ? r.t[0] : r.t;
          return '<li><span class="fxact-ic" aria-hidden="true">' + (r.ic || { add: '➕', claim: '➕', drop: '➖', trade: '🔁', commish: '🛠️', off: '🔨' }[r.k] || '•') + '</span>' + (t ? U.teamBadge(t, 'sm') : '') + '<span>' + (r.sb ? '<span class="badge warn" title="' + FX.sb('Made in this sandbox', 'Made in the shared league') + '">' + FX.sb('sandbox', 'app') + '</span> ' : '') + r.html + '</span></li>';
        }).join('') + '</ul>';
      }).join('') : '<p class="muted">No moves match.</p>') + (rows.length > lim ? '<p class="small faint">Showing the latest ' + lim + ' of ' + rows.length + '. <button class="btn sm" type="button" id="fxa-more">Show ' + Math.min(100, rows.length - lim) + ' more</button></p>' : '') + '</div>' + FX.sandboxNote();
      el.innerHTML = h; FX.wire(el);
      var go = function () { DP.go('app-moves', null, { k: U.qs('#fxa-k', el).value || undefined, t: U.qs('#fxa-t', el).value || undefined }); };
      U.qs('#fxa-k', el).addEventListener('change', go); U.qs('#fxa-t', el).addEventListener('change', go);
      var mb = U.qs('#fxa-more', el); if (mb) mb.addEventListener('click', function () { DP.go('app-moves', null, { k: kind || undefined, t: team || undefined, n: lim + 100 }); });
    }
  };
})();
