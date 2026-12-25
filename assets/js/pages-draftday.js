/* Dynasty Puck HQ - Draft day: the companion to the league's prospect draft, a tab of the Draft Center (#/draft?tab=day).
   The draft itself is run on Fantrax. Here each manager follows it on their own device: tap who was taken and the player goes
   to the team on the clock; skipped, forfeited and traded picks, the results for the group chat, a board for a TV.
     store  dp_draftday_<year> = { y: draft year,
              o: null until something is entered or set (the order is then today's projection), else every pick in order:
                 [{ r: round, f: the team it was, t: the team that has it, h: 1 (moved by hand), x: 1 skipped | 2 forfeited,
                    p: { k: key, n: name, g: F/D/G, m: club, v: value when picked } }],
              on: day the order was kept, fin: day the order was set by hand, rm: 1 it came from the draft room, s: when this pick came up (ms), lim: minutes a pick,
              u: the way back, newest last [{ c: [[index, pick as it was]], s, n: what it was }] }
   The order, the players and the "still there" odds are the Mock Draft's (pages-draft.js, DP._mock), the queue too (mockq_<team>).
   Test: tools/test/draftday_check.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  var POS = { F: 'Forwards', D: 'Defense', G: 'Goalies' }, POS1 = { F: 'Forward', D: 'Defense', G: 'Goalie' }, KEEP = 100;
  function FIRST() { return U.vw() > 860 ? 24 : 12; }
  var look = { q: '', pos: '', n: FIRST(), to: null, me: null, by: 'pick', rd: '' };   // what this visit chose: search, position, rows shown, the pick being entered

  // the next draft: the summer after this season, or this summer's when HQ has moved to the new season before it was held
  // (not in the league's drafts on file yet, its picks still on Fantrax's list, week 1 not started)
  function year() {
    var E = DP.E, y = E.Y0, on = ((DP.league || {}).drafts || {})[y], w = E.weeks && E.weeks[0];
    return !(on && on.picks && on.picks.length) && w && E.now() < new Date(w.start + 'T00:00:00Z') && (DP.league.picks || []).some(function (p) { return p.year === y; }) ? y : y + 1;
  }
  function moved() { return year() === DP.E.Y0; }
  function over() { return moved() || DP.E.seasonOver(); }
  function key() { return 'draftday_' + year(); }
  function today() { return DP.E.now().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }); }   // the league's day: an evening's draft isn't tomorrow's
  function dayText(d) { return U.date(new Date(d + 'T12:00:00Z')); }
  function many(n, a, b) { return n + ' ' + (n === 1 ? a : b || a + 's'); }
  function team(c) { return typeof c === 'string' && DP.E.teams.indexOf(c) >= 0; }

  // ------------------------------------------------------------ the picks
  // the order as it stands: projected (or real, once the season is over) finish, reversed, each pick with its owner on Fantrax.
  // On the new season last season's finish is gone: any order, for the commissioner to set
  function projected() {
    var E = DP.E, n = E.teams.length, R = DP.league.rounds || 3, o = moved() ? [] : DP._mock.order(), out = [];
    if (o.length === n * R) return o.map(function (s) { return { r: s.r, f: s.orig, t: s.owner }; });
    var own = owners(), slot = {}; E.teams.forEach(function (t, i) { slot[t] = moved() ? i : E.expSlot(t, year()); });   // a pick missing on Fantrax's list is its own team's
    var ts = E.teams.slice().sort(function (a, b) { return slot[a] - slot[b]; });
    for (var r = 1; r <= R; r++) ts.forEach(function (t) { out.push({ r: r, f: t, t: own[r + '-' + t] || t }); });
    return out;
  }
  function owners() { var o = {}; (DP.league.picks || []).forEach(function (p) { if (p.year === year()) o[p.round + '-' + p.orig] = p.owner; }); return o; }
  function word(s, n) { return typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : ''; }
  // only what looks like a board (it can come from another device's setup code, or be damaged); undefined when it isn't one
  function clean(v) {
    if (!v || typeof v !== 'object' || !(v.y > 2000 && v.y < 3000)) return undefined;
    var date = function (d) { return /^\d{4}-\d\d-\d\d$/.test(d) ? d : undefined; }, o = { y: v.y, o: null }, seen = {};
    if (Array.isArray(v.o)) {
      o.o = v.o.slice(0, 400).map(function (s) {
        if (!s || !(s.r >= 1 && s.r <= 40) || s.r % 1 || !team(s.f) || !team(s.t) || seen[s.r + s.f]) return null;
        seen[s.r + s.f] = 1;
        var y = { r: s.r, f: s.f, t: s.t }, p = s.p, n = p && word(p.n, 60);
        if (s.h) y.h = 1; if (s.x === 1 || s.x === 2) y.x = s.x;
        if (n) { y.p = { k: word(p.k, 80) || 'x:' + DP.draftKey(n), n: n, g: /^[FDG]$/.test(p.g) ? p.g : 'F', m: word(p.m, 80) }; if (typeof p.v === 'number' && isFinite(p.v)) y.p.v = p.v; delete y.x; }
        return y;
      }).filter(Boolean);
      if (o.o.length < DP.E.teams.length) o.o = null;
    }
    if (o.o) { o.on = date(v.on) || ''; if (date(v.fin)) o.fin = v.fin; if (v.rm) o.rm = 1; if (v.s > 0) o.s = +v.s; }
    if (v.lim >= 1 && v.lim <= 10080) o.lim = Math.round(v.lim);
    if (o.o && Array.isArray(v.u)) o.u = v.u.slice(-KEEP).filter(function (x) { return x && Array.isArray(x.c) && x.c.every(function (c) { return Array.isArray(c) && o.o[c[0]] && c[1] && c[1].f === o.o[c[0]].f && c[1].r === o.o[c[0]].r; }); });
    return o;
  }
  // the board now: { o: picks, live: true while nothing is entered and the order still moves, ... }
  function board() {
    var s = clean(U.store.get(key(), null)); if (!s || s.y !== year()) s = { y: year(), o: null };
    if (!s.o) { s.o = projected(); s.live = true; }
    s.u = s.u || [];
    return s;
  }
  function save(s) { var ok = U.store.set(key(), s); if (!ok) U.toast('This browser won\'t keep it: its storage is full or switched off', 6000); return ok; }
  // whose turn: the first pick not made, skipped or forfeited; with only skipped ones left, the first of those; -1 = all done
  function clockAt(o) {
    for (var i = 0; i < o.length; i++) if (!o[i].p && !o[i].x) return i;
    for (i = 0; i < o.length; i++) if (!o[i].p && o[i].x === 1) return i;
    return -1;
  }
  // one change: c = [[index, function (pick) {...}]], n = its name on the Undo button, msg = what to say (with an Undo of its own)
  function change(c, n, msg) {
    var s = board(), was = U.store.raw(key()), at = clockAt(s.o);
    if (s.live) { delete s.live; s.on = today(); }
    s.u.push({ c: c.map(function (x) { return [x[0], JSON.parse(JSON.stringify(s.o[x[0]]))]; }), s: s.s || 0, n: n });
    c.forEach(function (x) { x[1](s.o[x[0]]); });
    s.u = s.u.slice(-KEEP);
    if (clockAt(s.o) !== at) s.s = Date.now();
    save(s); redraw();
    if (msg) U.undo(msg, function () { U.store.put(key(), was); redraw(); });
  }
  function untouched(o) { return !o.some(function (x) { return x.p || x.x || x.h; }); }
  function undoLast() {
    var s = board(), x = s.u.pop(); if (!x) return;
    x.c.forEach(function (c) { s.o[c[0]] = c[1]; }); s.s = x.s; if (!s.s) delete s.s;
    if (!s.u.length && !s.fin && untouched(s.o)) s.o = null;   // nothing left of it: the order moves with the projection again
    save(s); redraw(); U.toast('Undone: ' + x.n);
  }
  // the first round's teams in a new order, the same in every round; a pick keeps what is entered for it
  function reorder(ts, by) {
    var s = board(), was = U.store.raw(key()), out = [], R = s.o.reduce(function (m, x) { return Math.max(m, x.r); }, 0);
    for (var r = 1; r <= R; r++) {
      var L = s.o.filter(function (x) { return x.r === r; });
      out = out.concat(L.slice().sort(function (a, b) { var i = ts.indexOf(a.f), j = ts.indexOf(b.f); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || L.indexOf(a) - L.indexOf(b); }));
    }
    s.o = out; s.u = []; delete s.live; s.on = today(); if (by) s.fin = today(); else delete s.fin; delete s.rm;   // (the way back counts in places, which have moved)
    save(s); redraw();
    U.undo(by ? 'The order is set' : 'The order is today\'s projection', function () { U.store.put(key(), was); redraw(); });
  }
  // the way to the draft room, for whoever may know of it (DP.draftQuiet in util.js), and on a device that is signed in there the way to have its picks here
  function roomLine(v) {
    var c = U.store.get('dr_conn', null), on = v !== 'tv' && !!(c && c.url && c.token); if (v === 'tv' || DP.draftQuiet() && !on) return '';
    return '<div class="controls"><a class="btn sm" id="dd-room" href="#/draft-room">' + (on ? 'To the draft room' : 'Draft room (try it)') + '</a>' + (on ? '<button type="button" class="btn sm" id="dd-take">Take over the picks from the draft room</button><span class="small muted">Its order, trades and picks take the place of what stands here</span>' : '') + '</div>';
  }
  // the board as a draft room has it (v: its draft, pages-draftroom.js), for a device that is signed in there: order, trades and picks take
  // the place of what stands here. Answers how many picks, or a sentence that says why not
  function fromRoom(v) {
    if (v.settings.year !== year()) return 'The draft room holds the draft of ' + v.settings.year + ', and this tab is for ' + year();
    if (!v.order.every(function (x) { return team(x.f) && team(x.t); })) return 'The draft room has other teams than this site';
    var s = board(), was = U.store.raw(key()), own = owners(), P = pool().L, by = Object.create(null), n = 0; P.forEach(function (x) { by[(x.nk || (x.nk = DP.draftKey(x.name))) + ' ' + x.pos] = x; });
    s.o = v.order.map(function (x) {
      var y = { r: x.r, f: x.f, t: x.t }, p; if (x.t !== (own[x.r + '-' + x.f] || x.f)) y.h = 1; if (!x.p) { if (x.x) y.x = x.x; return y; }
      p = by[DP.draftKey(x.n) + ' ' + x.g]; y.p = p ? { k: p.key, n: x.n, g: x.g, m: p.team || '' } : { k: 'x:' + DP.draftKey(x.n), n: x.n, g: x.g, m: '' }; if (p && p.v !== undefined) y.p.v = +(+p.v).toFixed(2); n++; return y;
    });
    s.u = []; delete s.live; s.on = s.fin = today(); s.rm = 1; if (v.turn) s.s = v.turn.at; else delete s.s; save(s); redraw();
    U.undo((n ? many(n, 'pick') + ' taken over' : 'The order is taken over, no pick is made yet') + (v.settings.test ? ', from a try-out' : ''), function () { U.store.put(key(), was); redraw(); });
    return n;
  }
  // where a player went, by his key or (his key changes once Fantrax adds him) his name and position: taken(o)(x) = place in the order, or -1
  function taken(o) {
    var at = Object.create(null);
    o.forEach(function (s, i) { if (s.p) { at['k ' + s.p.k] = i; at[DP.draftKey(s.p.n) + ' ' + s.p.g] = i; } });
    return function (x) { var i = at['k ' + x.key]; if (i === undefined) i = at[(x.nk || (x.nk = DP.draftKey(x.name))) + ' ' + x.pos]; return i === undefined ? -1 : i; };
  }
  function enter(i, x) {
    var s = board(); if (!s.o[i]) return;
    var had = taken(s.o)(x), L = lab(i), t = s.o[i].t;
    if (had >= 0 && had !== i) { U.toast(x.name + ' already went at ' + lab(had) + ', to ' + U.teamName(s.o[had].t), 5000); return; }
    var p = { k: x.key, n: x.name, g: x.pos, m: x.team || '' }; if (x.v !== undefined) p.v = +(+x.v).toFixed(2);
    look.to = null; look.q = ''; look.n = FIRST();
    change([[i, function (y) { y.p = p; delete y.x; }]], L + ' ' + x.name, L + ': ' + x.name + ' to ' + U.teamName(t));
  }

  // ------------------------------------------------------------ the players
  var cache = null;
  function pool() {
    var E = DP.E; if (cache && cache.v === E.version && cache.D === DP.draft) return cache;
    var L = DP._mock.pool().filter(function (x) { return !moved() || x.key.slice(0, 2) !== 'c:'; }), by = {};   // (moved: the followed class is next summer's)
    L.forEach(function (x, i) { x.rk = i + 1; by[x.key] = x; });
    return (cache = { v: E.version, D: DP.draft, L: L, by: by, need: DP._mock.needs() });
  }
  function watched(L) { return DP.watch ? L.filter(function (x) { var p = siteP(x); return DP.watch.has(x.key) || (p && DP.watchKey && DP.watch.has(DP.watchKey(p))); }) : []; }
  function siteP(x) { return x.p || (x.x && x.x.p) || null; }
  function words(q) { return String(q || '').split(/\s+/).map(DP.draftKey).filter(Boolean); }
  // free agents of Fantrax's whole pool, and players who can't be picked because a team has them, by name
  function others(q, L) {
    var w = words(q), out = [], own = []; if (w.join('').length < 3) return { free: out, own: own };
    var on = {}; L.forEach(function (x) { on[DP.draftKey(x.name)] = 1; });
    DP.E.P.forEach(function (p) {
      var k = DP.draftKey(p.n); if (on[k] || !w.every(function (y) { return k.indexOf(y) >= 0; })) return;
      if (p.gm) own.push(p); else out.push({ key: p.nhl ? 'n' + p.nhl : p.id, name: p.n, pos: p.G ? 'G' : p.D ? 'D' : 'F', team: p.t, src: 'free agent' + (p.age ? ', ' + Math.floor(U.ageNow ? U.ageNow(p) : p.age) : ''), p: p, href: '#/player/' + encodeURIComponent(p.id) });
    });
    var best = function (a, b) { return (b.DV || (b.p && b.p.DV) || 0) - (a.DV || (a.p && a.p.DV) || 0); };
    return { free: out.sort(best).slice(0, 8), own: own.sort(best).slice(0, 4) };
  }
  function href(p) { var k = p.k || '', y; if (k.slice(0, 2) === 'c:') return DP._mock.href(k.slice(2)); y = DP.E.prospectPool().by[k]; return y ? U.hash('radar', null, { p: y.key }) : DP.E.byId[k] ? '#/player/' + encodeURIComponent(k) : ''; }
  function nameOf(p) { var h = href(p); return (h ? '<a class="plink" href="' + esc(h) + '">' + esc(p.n) + '</a>' : '<b>' + esc(p.n) + '</b>') + ' <span class="faint small">' + p.g + '</span>'; }

  // each team's prospects at each position, today's picks counted: how many, their value together and its place in the league
  function depth(o) {
    var E = DP.E, T = {}, on = {};
    E.teams.forEach(function (t) { T[t] = { F: { n: 0, v: 0 }, D: { n: 0, v: 0 }, G: { n: 0, v: 0 } }; });
    var add = function (t, g, v) { var c = T[t] && T[t][g]; if (c) { c.n++; c.v += Math.max(0, v || 0); } };
    E.prospectPool().forEach(function (y) { if (y.owned) { add(y.p.gm, y.p.G ? 'G' : y.p.D ? 'D' : 'F', y.stock); on[DP.draftKey(y.p.n)] = 1; } });
    o.forEach(function (s) { if (s.p && !on[DP.draftKey(s.p.n)]) add(s.t, s.p.g, s.p.v); });
    ['F', 'D', 'G'].forEach(function (g) {
      E.teams.slice().sort(function (a, b) { return T[b][g].v - T[a][g].v; }).forEach(function (t, i) { T[t][g].at = i + 1; });
      E.teams.forEach(function (t) { var c = T[t][g]; c.thin = !c.n || c.at > E.teams.length * 2 / 3; });
    });
    return T;
  }
  function depthHtml(T, t, own) {
    var d = T[t], n = DP.E.teams.length, thin = ['F', 'D', 'G'].filter(function (g) { return d[g].thin; });
    return '<p class="small muted dd-dep">' + (own ? 'Your prospects' : 'Their prospects') + ': ' + [['F', 'forward', 'forwards'], ['D', 'defenseman', 'defensemen'], ['G', 'goalie', 'goalies']].map(function (x) {
      return '<span class="nw" title="Place among the ' + n + ' teams, by the value of these prospects">' + many(d[x[0]].n, x[1], x[2]) + (d[x[0]].n ? ' (' + U.ord(d[x[0]].at) + ' of ' + n + ')' : '') + '</span>'; }).join(', ') +
      (thin.length ? '. <b class="dd-thin">Thin: ' + thin.map(function (g) { return POS[g].toLowerCase(); }).join(', ') + '</b>' : '') + '</p>';
  }

  // ------------------------------------------------------------ small pieces
  function lab(i) { return DP.pickLabel(i + 1); }
  // while the order is a projection: the place the other pages give this pick, when it isn't the one it has in line here
  function avg(s, i) { var a = s.live && !over() ? DP.pickAvg(s.o[i].f, i) : ''; return a ? ' <span class="faint small nw">(' + a + ')</span>' : ''; }
  function from(s) { return s.t !== s.f ? ' <span class="faint small">from ' + esc(U.teamName(s.f)) + '</span>' : ''; }
  function dur(ms) {
    var s = Math.max(0, Math.floor(ms / 1000)), m = Math.floor(s / 60), h = Math.floor(m / 60);
    return h >= 48 ? Math.floor(h / 24) + ' days' : h ? h + ' h ' + ('0' + m % 60).slice(-2) + ' min' : m + ':' + ('0' + s % 60).slice(-2);
  }
  // this pick's time: what is left of the time set, else how long it has been up (a day-old one says nothing)
  function clockText(s) {
    if (!s.s) return ''; var gone = Date.now() - s.s;
    if (s.lim) { var left = s.lim * 6e4 - gone; return left > 0 ? '<span' + (left < 3e4 ? ' class="bad"' : '') + '>' + dur(left + 999) + ' left</span>' : '<span class="bad">time is up' + (gone < 864e5 ? ', ' + dur(-left) + ' over' : '') + '</span>'; }
    return gone < 432e5 ? dur(gone) + ' so far' : '';
  }
  // "You pick 9th, in 4 picks"
  function mineHtml(s, me, at) {
    var o = s.o; if (!me) return '';
    var had = o.filter(function (x) { return x.t === me; }), L = [], h = ''; o.forEach(function (x, i) { if (x.t === me && !x.p && x.x !== 2) L.push(i); });
    var late = function (i) { return o[i].x === 1 && i !== at; }, skip = L.filter(late), next = L.filter(function (i) { return !late(i); });
    if (!had.length) h = 'You have no picks in this draft.';
    else if (!L.length) h = 'You have made your picks.';
    else if (next.length) {
      var i0 = next[0], n = 0; for (var j = at; j < i0; j++) if (!o[j].p && !o[j].x) n++;
      h = (i0 === at ? '<b>You\'re on the clock</b> with ' + lab(i0) : 'You pick <b>' + U.ord(i0 + 1) + '</b>, in ' + many(n, 'pick') + ' <span class="muted">(' + lab(i0) + (s.live && !over() && DP.pickAvg(o[i0].f, i0) ? ', ' + DP.pickAvg(o[i0].f, i0) : '') + ')</span>') + (next.length > 1 ? '. <span class="muted">After that ' + next.slice(1).map(lab).join(', ') + '.</span>' : '.');
    }
    if (skip.length) h += ' <span class="warn">Still to make: ' + skip.map(lab).join(', ') + ' (skipped).</span>';
    return '<p class="dd-mine' + (next[0] === at && at >= 0 ? ' on' : '') + '">' + h + '</p>';
  }

  // ------------------------------------------------------------ the page
  var page = null;   // { el, q, draw }: what is on screen, redrawn after every change
  function redraw() { if (page && document.body.contains(page.el)) page.draw(); }
  window.addEventListener('storage', function (e) { if (!e.key || /_draftday_\d+$/.test(e.key) || /_mockq_/.test(e.key)) redraw(); });   // entered in another window: the TV follows
  setInterval(function () { if (document.hidden) return; var c = U.qsa('[data-ddclk]'); if (c.length) { var s = board(); c.forEach(function (x) { var t = clockText(s); if (x.innerHTML !== t) x.innerHTML = t; }); } }, 1000);

  function render(el, q) {
    var v = q.v === 'results' || q.v === 'tv' ? q.v : '';
    look.me = q.team === 'none' ? null : team(q.team) ? q.team : DP.state.team || null;
    el.innerHTML = ui.moreRow('<div class="seg tviews" role="group" aria-label="Draft day views">' + [['', 'Draft'], ['results', 'Results'], ['tv', 'Board for a TV']].map(function (x) {
      return '<button type="button" data-ddv="' + x[0] + '" aria-pressed="' + (x[0] === v) + '" class="' + (x[0] === v ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>') + roomLine(v) + '<div id="dd"></div>';
    var tk = U.qs('#dd-take', el); if (tk) tk.onclick = function take() {
      if (DP.waitParts(['draftroom'], take)) return; if (!DP.draftRoom) { U.toast('The draft room\'s code couldn\'t be loaded. Try again in a moment', 6000); return; }
      tk.disabled = true; DP.draftRoom.picks().then(function (r) { tk.disabled = false; var x = r && r.ok ? fromRoom(r.v) : (r && r.err) || 'Sign in to the draft room first'; if (typeof x === 'string') U.toast(x, 6000); });
    };
    U.qsa('[data-ddv]', el).forEach(function (b) { b.addEventListener('click', function () { DP.go('draft', null, { tab: 'day', v: b.dataset.ddv || undefined, team: q.team }); }); });
    var box = U.qs('#dd', el);
    page = { el: box, draw: null };
    (v === 'results' ? results : v === 'tv' ? tv : room)(box, q);
  }

  // ------------------------------------------------------------ entering the picks
  function statusHtml(s) {
    var E = DP.E, end = over(), made = s.o.some(function (x) { return x.p || x.x; }), day = end ? '' : DP.leagueDay('draft'), b = function (a, l) { return ' <button type="button" class="btn sm" data-dd="' + a + '">' + l + '</button>'; }, h = '';
    if (s.live && moved()) h = 'The site is on the new season and no longer has last season\'s finish, so this isn\'t the order yet.' + b('order', 'Set the order');
    else if (s.live) h = end ? 'The order comes from the final standings and playoffs as this site has them. Check it with the commissioner\'s.' + b('order', 'Set the order') : '<span><b>The draft is ' + (day ? esc(day) : 'in the summer, after the season') + '</b>' + (day ? '' : ' (no day set yet)') + '. Until then this page is a try-out: the order is a projection until the season is over (the simulated standings, worst team first) and moves every night.</span>' + b('order', 'Set the final order') + ' <a class="btn sm" href="#/mock">' + ui.icon('mock') + ' Try a mock draft</a>';
    else if (end && !moved() && (s.fin || s.on || '') < E.seasonEnd().toISOString().slice(0, 10)) return '<div class="callout warn dd-st">' + ui.icon('alert') + ' This board was started on ' + esc(dayText(s.on || s.fin)) + ', before the season was over.' + b('clear', 'Start over') + b('order', 'Keep it and set the order') + '</div>';
    else if (s.fin) h = (s.rm ? 'From the draft room, ' : 'Order set by hand on ') + esc(dayText(s.fin)) + '.' + b('order', 'Change it');
    else h = (end ? 'The order is the one this site had on ' : 'A try-out: the draft is ' + (day ? esc(day) : 'in the summer, after the season') + '. The order is the projection of ') + esc(dayText(s.on || today())) + '.' + b('order', 'Set the order') + (made ? '' : b('fresh', 'Use today\'s'));
    h = '<div class="' + (s.fin ? 'small muted dd-st' : 'callout dd-st') + '">' + h + '</div>';
    if (!s.live) {   // Fantrax's owners, once this order is kept
      var own = owners(), diff = []; s.o.forEach(function (x, i) { var t = own[x.r + '-' + x.f]; if (t && t !== x.t && !x.h && !x.p && team(t)) diff.push([i, t]); });
      if (diff.length) h += '<div class="callout warn">' + ui.icon('swap') + ' Traded on Fantrax: ' + diff.slice(0, 6).map(function (d) { return '<b>' + lab(d[0]) + '</b> to ' + esc(U.teamName(d[1])); }).join(', ') + (diff.length > 6 ? ' and ' + (diff.length - 6) + ' more' : '') + '.' + b('fx', 'Bring it in') + '</div>';
    }
    return h;
  }
  function room(box, q) {
    box.innerHTML = '<div id="dd-st"></div><div class="dd-2"><div><section class="card dd-top" id="dd-top" aria-label="On the clock"></section>' +
      '<section class="card" aria-labelledby="dd-avh"><h2 id="dd-avh"></h2><div class="controls dd-find"><input type="search" id="dd-q" placeholder="Any player\'s name" aria-label="Find a player" autocomplete="off" enterkeyhint="search"><div class="seg" id="dd-pos" role="group" aria-label="Which players"></div></div><div id="dd-av"></div></section></div>' +
      '<section class="card" aria-labelledby="dd-orh"><h2 id="dd-orh">Every pick</h2><div id="dd-or"></div></section></div>' +
      '<details class="fine"><summary>How this page works</summary><p>The draft itself is on Fantrax. This is your own copy to follow it: tap <b>Pick</b> beside a player and he goes to the team on the clock. It stays on this device, and nobody else sees it. A second window of the same browser (the board for a TV, say) follows along. Any earlier pick can be changed with the pen beside it.</p><p>The players are ' + (moved() ? '' : 'the Draft Center\'s ' + year() + ' class and ') + 'unowned prospects, best value first (the Mock Draft\'s model). ' +
      'Stars and their order are the <a href="#/mock">Mock Draft</a>\'s queue. "Thin" means bottom third of the league by the value of a team\'s prospects at that position, picks made here included. "Still there" is the share of simulated drafts from this point in which he lasts to your next pick.</p></details>';
    var st = U.qs('#dd-st', box), top = U.qs('#dd-top', box), av = U.qs('#dd-av', box), or = U.qs('#dd-or', box), qi = U.qs('#dd-q', box), ps = U.qs('#dd-pos', box), odds = null;
    qi.value = look.q;
    var queue = function () { return look.me ? U.store.get('mockq_' + look.me, []) || [] : []; };
    var spot = function (s) { var i = look.to; return i !== null && s.o[i] ? i : clockAt(s.o); };

    function drawTop(s, at, T) {
      var o = s.o, n = o.length, done = o.filter(function (x) { return x.p; }).length, me = look.me, h = '';
      if (at < 0) h = '<h2>' + ui.icon('trophy') + 'The draft is over</h2><p>' + many(done, 'player') + ' picked. <a href="' + U.hash('draft', null, { tab: 'day', v: 'results', team: q.team }) + '">See the results</a></p>';
      else {
        var x = o[at], nx = []; for (var j = at + 1; j < n && nx.length < 4; j++) if (!o[j].p && !o[j].x) nx.push(j);
        h = '<p class="dd-k">On the clock' + (over() ? '' : ' in this try-out') + ' <span>Pick ' + (at + 1) + ' of ' + n + '</span></p><div class="dd-now">' + U.teamBadge(x.t, 'lg') + '<div><b>' + esc(U.teamName(x.t)) + '</b><span class="small muted">' + lab(at) + (x.t !== x.f ? ', from ' + esc(U.teamName(x.f)) : '') + (x.x === 1 ? ', skipped earlier' : '') + '<span class="num dd-clk" data-ddclk="1">' + clockText(s) + '</span></span></div></div>' +
          depthHtml(T, x.t, x.t === me) + (nx.length ? '<p class="small dd-nx"><span class="muted">Next:</span> ' + nx.map(function (i) { return '<span class="nw' + (o[i].t === me ? ' dd-me' : '') + '">' + lab(i) + ' ' + esc(U.teamName(o[i].t)) + '</span>'; }).join(' · ') + '</p>' : '');
      }
      var u = s.u[s.u.length - 1];
      h += mineHtml(s, me, at) + (me && !(at >= 0 && o[at].t === me) ? depthHtml(T, me, true) : '') +
        '<div class="controls dd-act">' + (u ? '<button type="button" class="btn" data-dd="undo" title="' + esc('Undo: ' + u.n) + '">' + ui.icon('refresh') + 'Undo ' + esc(u.n) + '</button>' : '') +
        (at >= 0 && o[at].x !== 1 ? '<button type="button" class="btn" data-dd="skip">Skip ' + lab(at) + '</button>' : '') + (at >= 0 ? '<button type="button" class="btn" data-dd="trade">' + ui.icon('swap') + 'Trade picks</button>' : '') + '</div>' +
        '<details class="fine dd-more"' + (look.more ? ' open' : '') + '><summary>My team, time per pick, start over</summary><div class="controls"><label>My team ' + ui.teamSelect('dd-me', me, 'Nobody') + '</label><label>Time per pick <select id="dd-lim">' +
        [['', 'Not set'], [1, '1 minute'], [2, '2 minutes'], [3, '3 minutes'], [5, '5 minutes'], [10, '10 minutes'], [30, '30 minutes'], [60, '1 hour'], [240, '4 hours'], [480, '8 hours'], [720, '12 hours'], [1440, '24 hours']].map(function (l) { return '<option value="' + l[0] + '"' + (String(s.lim || '') === String(l[0]) ? ' selected' : '') + '>' + l[1] + '</option>'; }).join('') +
        '</select></label>' + (s.s && at >= 0 ? '<button type="button" class="btn" data-dd="clk">Restart this pick\'s clock</button>' : '') + (s.live ? '' : '<button type="button" class="btn ghost" data-dd="clear">Start over</button>') + '</div><p>The time only shows here: when it runs out, nothing happens by itself. The clock starts with each pick you enter.</p></details>';
      top.innerHTML = h; top.classList.toggle('dd-you', at >= 0 && o[at].t === me);
    }
    function row(x, s, to, T, i) {
      var me = look.me, own = me || (to >= 0 ? s.o[to].t : null), sp = siteP(x), y = x.x, inQ = queue().indexOf(x.key) >= 0, od = odds && odds.by[x.key], b = [];
      if (y && y.s) b.push(esc(DP._mock.line(y.s)));
      return '<li data-k="' + esc(x.key) + '"><span class="dd-n num">' + (i || '') + '</span><div class="dd-p"><div>' + (sp && DP.E.byId[sp.id] ? ui.plink(sp, x.name) : x.href ? '<a class="plink" href="' + esc(x.href) + '">' + esc(x.name) + '</a>' : '<b>' + esc(x.name) + '</b>') + ' <span class="faint small">' + x.pos + '</span>' + (sp && DP.notes ? DP.notes.mark(sp) : '') + (watched([x]).length ? ' <span class="dd-w8" title="On your watchlist">' + ui.icon('eye') + '<span class="sr-only">(on your watchlist)</span></span>' : '') +
        (own && T[own][x.pos].thin ? ' <span class="badge info" title="' + esc(U.teamName(own) + ': thin at this position') + '">' + (me ? 'you need' : 'they need') + '</span>' : '') + '</div><div class="small muted">' + [esc(x.team || '')].concat(b).filter(Boolean).join(' · ') + '</div><div class="small dd-s"><span>' + esc(x.src) + (y && y.m.pre.dr !== 0 ? ' ' + DP._mock.move(y.m.pre) : '') + '</span>' + (y && y.css ? '<span>Central Scouting #' + y.css.rank + '</span>' : '') +
        (od !== undefined && od !== null ? '<span class="nw ' + (od >= 0.6 ? 'good' : od < 0.2 ? 'bad' : '') + '">' + U.pct(od) + ' still there at ' + lab(odds.at) + '</span>' : '') + '</div></div>' +
        (me ? '<button type="button" class="btn ghost dd-star" data-star="' + esc(x.key) + '" aria-pressed="' + inQ + '" aria-label="' + esc((inQ ? 'In your queue: ' : 'Add to your queue: ') + x.name) + '">' + (inQ ? '★' : '☆') + '</button>' : '') +
        (to >= 0 ? '<button type="button" class="btn' + (i === 1 ? ' primary' : '') + ' dd-pick" data-pick="' + esc(x.key) + '" aria-label="' + esc('Pick ' + x.name + ' for ' + U.teamName(s.o[to].t) + ' at ' + lab(to)) + '">Pick</button>' : '') + '</li>';
    }
    var extra = {};   // players found outside the list, by key
    function drawAv(s, at, T) {
      var P = pool(), to = spot(s), me = look.me, Q = queue(), h = '', w = words(look.q);
      var gone1 = taken(s.o), open = function (x) { return gone1(x) < 0; }, free = P.L.filter(open);
      U.qs('#dd-avh', box).innerHTML = to < 0 ? 'Best available' : look.to !== null ? lab(to) + ': who did ' + esc(U.teamName(s.o[to].t)) + ' take? <button type="button" class="btn sm u-right" data-dd="back">Never mind</button>' : 'Who ' + (over() ? 'did ' : 'would ') + esc(U.teamName(s.o[to].t)) + ' take?';
      if (look.pos === 'Q' && !me) look.pos = '';
      ps.innerHTML = [['', 'All'], ['F', 'F'], ['D', 'D'], ['G', 'G']].concat(me ? [['Q', '★ Mine' + (Q.length ? ' (' + Q.length + ')' : '')]] : []).map(function (x) { return '<button type="button" data-pos="' + x[0] + '" aria-pressed="' + (look.pos === x[0]) + '" class="' + (look.pos === x[0] ? 'on' : '') + '"' + (POS[x[0]] ? ' aria-label="' + POS[x[0]] + '"' : '') + '>' + x[1] + '</button>'; }).join('');
      var L = look.pos === 'Q' ? Q.map(function (k) { return free.filter(function (x) { return x.key === k; })[0]; }).filter(Boolean) : free.filter(function (x) { return !look.pos || x.pos === look.pos; });
      if (w.length) L = L.filter(function (x) { var k = DP.draftKey(x.name + ' ' + (x.team || '')); return w.every(function (y) { return k.indexOf(y) >= 0; }); });
      var gone = look.pos === 'Q' ? Q.length - L.length : 0, shown = L.slice(0, look.n);
      h = shown.length ? '<ol class="dd-l">' + shown.map(function (x, i) { return row(x, s, to, T, look.pos === 'Q' ? i + 1 : x.rk); }).join('') + '</ol>' : w.length ? '' : '<p class="small muted">' + (look.pos === 'Q' ? (gone ? 'Everyone in your queue is gone.' : 'Your queue is empty. Tap ☆ beside a player to add him.' + (watched(free).length ? ' <button type="button" class="btn sm" data-dd="watch">Start with my watchlist (' + watched(free).length + ')</button>' : '')) : 'Nobody left on the list. Type a name to enter someone else.') + '</p>';
      if (L.length > shown.length) h += '<div class="tbl-more"><button type="button" class="btn sm" data-dd="more">Show more (' + (L.length - shown.length) + ' left)</button></div>';
      if (look.pos === 'Q' && gone && L.length) h += '<p class="small muted">' + many(gone, 'other') + ' in your queue ' + (gone === 1 ? 'is' : 'are') + ' gone.</p>';
      if (look.pos === 'Q' && Q.length > 1) h += '<p class="small muted">In your own order. Change the order on the <a href="#/mock' + (me !== DP.state.team ? '?team=' + encodeURIComponent(me) : '') + '">Mock Draft</a>.</p>';
      if (w.length) {
        var O = others(look.q, P.L), typed = word(look.q.replace(/\s+/g, ' '), 60), k = DP.draftKey(typed), F = O.free.filter(open);
        extra = {}; F.forEach(function (x) { extra[x.key] = x; });
        if (F.length) h += '<h3 class="dd-h3">Other free agents</h3><ul class="dd-l">' + F.map(function (x) { return row(x, s, to, T); }).join('') + '</ul>';
        var went = s.o.map(function (x, i) { return x.p && w.every(function (y) { return DP.draftKey(x.p.n).indexOf(y) >= 0; }) ? esc(x.p.n) + ' went at ' + lab(i) + ' to ' + esc(U.teamName(x.t)) : ''; }).filter(Boolean);
        if (went.length) h += '<p class="small muted">' + went.slice(0, 4).join('. ') + '.</p>';
        if (O.own.length) h += '<p class="small muted">On a roster already: ' + O.own.map(function (p) { return esc(p.n) + ' (' + esc(U.teamName(p.gm)) + ')'; }).join(', ') + '.</p>';
        // someone the site doesn't know: offered once nobody fits, or a full name is typed that isn't one of these
        var exact = L.concat(F).map(function (x) { return x.name; }).concat(O.own.map(function (p) { return p.n; }), s.o.map(function (x) { return x.p ? x.p.n : ''; })).some(function (n) { return DP.draftKey(n) === k; });
        if (to >= 0 && k.length > 2 && !exact && (w.length > 1 || !(L.length + F.length + went.length + O.own.length))) h += '<div class="dd-add"><p class="small u-m0">Not on the list? Enter <b>' + esc(typed) + '</b> as</p><div class="controls u-mb0">' + [['F', 'Forward'], ['D', 'Defense'], ['G', 'Goalie']].map(function (g) { return '<button type="button" class="btn" data-add="' + g[0] + '">' + g[1] + '</button>'; }).join('') + '</div></div>';
      }
      av.innerHTML = h;
    }
    function drawOr(s, at) {
      var h = '', r = 0, me = look.me;
      s.o.forEach(function (x, i) {
        if (x.r !== r) { h += (r ? '</ol>' : '') + '<h3 class="dd-h3">Round ' + x.r + '</h3><ol class="dd-or">'; r = x.r; }
        h += '<li class="' + (x.t === me ? 'mine' : '') + (i === at ? ' now' : '') + '"' + (i === at ? ' aria-current="step"' : '') + '><span class="num dd-i">' + lab(i) + '</span><div class="dd-w"><span class="dd-t">' + U.teamBadge(x.t, 'sm') + ' ' + esc(U.teamName(x.t)) + from(x) + avg(s, i) + '</span>' +
          (x.p ? '<span class="dd-g">' + nameOf(x.p) + (x.p.m ? ' <span class="faint small">' + esc(x.p.m) + '</span>' : '') + '</span>' : i === at ? '<b class="dd-g">On the clock</b>' : x.x ? '<span class="dd-g muted">' + (x.x === 1 ? 'Skipped, still to pick' : 'Forfeited') + '</span>' : '') + '</div>' +
          '<button type="button" class="btn ghost dd-ed" data-ed="' + i + '" aria-label="Change pick ' + lab(i) + '">' + ui.icon('pen') + '</button></li>';
      });
      or.innerHTML = h + '</ol>';
    }
    // how often each player lasts to my next pick, in simulated drafts from here; a moment after the page is drawn
    var oddsRun = 0;
    function drawOdds(s, at) {
      var me = look.me, o = s.o, run = ++oddsRun, next = -1; odds = null;
      if (!me || at < 0) return;
      for (var i = at + 1; i < o.length; i++) if (o[i].t === me && !o[i].p && !o[i].x) { next = i; break; }
      if (next < 0) return;
      setTimeout(function () {
        if (run !== oddsRun || !document.body.contains(box)) return;
        var P = pool(), t1 = taken(o), left = P.L.filter(function (x) { return t1(x) < 0; }).slice(0, 70), ord = [];
        for (var i = at; i <= next; i++) if (i === at || (!o[i].p && !o[i].x)) ord.push({ r: o[i].r, orig: o[i].f, owner: o[i].t });
        var R = DP._mock.odds({ me: me, order: ord, pool: left, need: P.need, taken: {}, i: 0 }, 150), by = {};
        left.forEach(function (x) { by[x.key] = (R.cnt[0][x.key] || 0) / R.N; }); odds = { at: next, by: by };
        var s2 = board(); drawAv(s2, clockAt(s2.o), depth(s2.o));
      }, 60);
    }
    page.draw = function () {
      var s = board(), at = clockAt(s.o), T = depth(s.o); if (look.to !== null && !s.o[look.to]) look.to = null;
      st.innerHTML = statusHtml(s); if (qi.value !== look.q) qi.value = look.q;
      drawTop(s, at, T); drawAv(s, at, T); drawOr(s, at); drawOdds(s, at);
    };
    var list = function () { var s = board(); drawAv(s, clockAt(s.o), depth(s.o)); };
    if (DP.notes) DP.notes.watch(function () { if (!document.body.contains(box)) return false; list(); });
    // Enter: on to the first player found (Enter again picks him), then back here for the next pick
    qi.addEventListener('keydown', function (e) { if (e.key !== 'Enter' || !look.q) return; var f = U.qs('[data-pick], [data-add]', av); if (f) { e.preventDefault(); f.focus(); } });
    qi.addEventListener('input', function () { look.q = qi.value; look.n = FIRST(); list(); });
    box.addEventListener('toggle', function (e) { if (e.target.classList.contains('dd-more')) look.more = e.target.open; }, true);
    box.addEventListener('change', function (e) {
      if (e.target.id === 'dd-me') DP.go('draft', null, { tab: 'day', team: e.target.value || 'none' });
      if (e.target.id === 'dd-lim') { var s = board(); if (s.live) { delete s.live; s.o = null; } if (e.target.value) s.lim = +e.target.value; else delete s.lim; save(s); redraw(); }
    });
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var d = b.dataset, s = board(), at = clockAt(s.o), key1 = !e.detail;
      if (d.pick || d.add) {
        var to = spot(s), x = d.add ? { key: 'x:' + DP.draftKey(look.q), name: word(look.q.replace(/\s+/g, ' '), 60), pos: d.add } : pool().by[d.pick] || extra[d.pick];
        if (x && to >= 0) { enter(to, x); if (key1) qi.focus(); }
      } else if (d.star) {
        var q0 = queue(), i = q0.indexOf(d.star); if (i >= 0) q0.splice(i, 1); else q0.push(d.star);
        U.store.set('mockq_' + look.me, q0); redraw(); var g = U.qsa('[data-star]', av).filter(function (y) { return y.dataset.star === d.star; })[0]; if (g && key1) g.focus();
      } else if (d.pos !== undefined) { look.pos = d.pos; look.n = FIRST(); list(); if (key1) U.qsa('[data-pos]', ps).forEach(function (y) { if (y.dataset.pos === d.pos) y.focus(); }); }
      else if (d.ed) editPick(+d.ed);
      else if (d.dd === 'more') { look.n += 24; list(); }
      else if (d.dd === 'back') { look.to = null; look.q = ''; redraw(); }
      else if (d.dd === 'watch') { var t2 = taken(s.o); U.store.set('mockq_' + look.me, watched(pool().L.filter(function (y) { return t2(y) < 0; })).map(function (y) { return y.key; })); redraw(); }
      else if (d.dd === 'undo') undoLast();
      else if (d.dd === 'skip' && at >= 0) skip(at);
      else if (d.dd === 'trade') tradePicks(at);
      else if (d.dd === 'order') setOrder();
      else if (d.dd === 'fresh' && untouched(s.o)) { U.store.del(key()); redraw(); } else if (d.dd === 'fresh') reorder(projected().filter(function (y) { return y.r === 1; }).map(function (y) { return y.f; }), false);
      else if (d.dd === 'clk') { s.s = Date.now(); save(s); redraw(); }
      else if (d.dd === 'fx') { var own = owners(), c = []; s.o.forEach(function (y, j) { var t = own[y.r + '-' + y.f]; if (t && t !== y.t && !y.h && !y.p && team(t)) c.push([j, function (z) { z.t = t; }]); }); if (c.length) change(c, 'Fantrax\'s trades', 'Fantrax\'s owners are in'); }
      else if (d.dd === 'clear') {
        var n = s.o.filter(function (y) { return y.p; }).length;
        ui.ask('Start over? ' + (n ? many(n, 'pick') + ' entered here ' + (n === 1 ? 'goes' : 'go') + ', and' : 'Trades of picks and') + ' the order goes back to the projection.', 'Start over', { careful: true }).then(function (yes) {
          if (!yes) return; var was = U.store.raw(key()); U.store.del(key()); look.to = null; redraw(); U.undo('The board is empty again', function () { U.store.put(key(), was); redraw(); });
        });
      }
    });
    page.draw();
  }
  function skip(i) { change([[i, function (y) { y.x = 1; }]], 'skip of ' + lab(i), lab(i) + ' is skipped. It can still be made later'); }

  // ------------------------------------------------------------ one pick: who, whose, skipped, forfeited
  function editPick(i) {
    var s = board(), x = s.o[i]; if (!x) return;
    var b = function (a, l, c) { return '<button type="button" class="btn' + (c || '') + '" data-a="' + a + '">' + l + '</button>'; };
    var m = ui.modal('<h2>Pick ' + lab(i) + '</h2><p>' + U.teamChip(x.t, { b: 1 }) + from(x) + (x.p ? '<br>' + nameOf(x.p) + (x.p.m ? ' <span class="small muted">' + esc(x.p.m) + '</span>' : '') : x.x ? '<br><span class="muted">' + (x.x === 1 ? 'Skipped, still to pick' : 'Forfeited') + '</span>' : '') + '</p>' +
      '<div class="controls">' + (x.p ? b('who', 'Change the player', ' primary') + b('empty', 'Take the player off') : (x.x === 2 ? '' : b('who', 'Enter this pick', ' primary')) + (x.x ? b('open', x.x === 1 ? 'Not skipped' : 'Not forfeited') : b('skip', 'Skip for now') + b('gone', 'Forfeited'))) + '</div>' +
      '<div class="controls u-mb0"><label>Traded? The pick belongs to ' + ui.teamSelect('dd-own', x.t) + '</label></div>');
    U.qs('#dd-own', m).addEventListener('change', function (e) { var t = e.target.value; if (!team(t)) return; ui.closeModal(); change([[i, function (y) { y.t = t; y.h = 1; }]], 'trade of ' + lab(i), lab(i) + ' now belongs to ' + U.teamName(t)); });
    m.onclick = function (e) {
      var a = e.target.closest('[data-a]'); if (!a) return; a = a.dataset.a; m.onclick = null; ui.closeModal();
      if (a === 'who') { look.to = i; look.q = ''; redraw(); setTimeout(function () { DP.goAt('dd-avh'); }, 60); }   // (after the dialog has put the page back where it was)
      else if (a === 'skip') skip(i);
      else if (a === 'gone') change([[i, function (y) { y.x = 2; }]], 'forfeit of ' + lab(i), lab(i) + ' is forfeited');
      else if (a === 'open') change([[i, function (y) { delete y.x; }]], 'change to ' + lab(i), lab(i) + ' is open again');
      else if (a === 'empty') change([[i, function (y) { delete y.p; }]], 'change to ' + lab(i), x.p.n + ' is off ' + lab(i));
    };
  }

  // ------------------------------------------------------------ picks traded during the draft
  function tradePicks(at) {
    var s = board(), A = look.me || (at >= 0 ? s.o[at].t : DP.E.teams[0]), B = at >= 0 && s.o[at].t !== A ? s.o[at].t : '', on = {};
    var m = ui.modal('<h2>Trade picks</h2><p class="small muted">Tick the picks that change hands. Players in the same trade are Fantrax\'s business.</p><div class="dd-tr"></div><div class="controls u-mb0"><button type="button" class="btn primary" id="dd-do">Trade them</button></div>'), box = U.qs('.dd-tr', m);
    var side = function (w, t) {
      var L = []; s.o.forEach(function (x, i) { if (x.t === t && !x.p && x.x !== 2) L.push(i); });
      return '<div><label>' + (w === 'A' ? 'This team gives' : 'This team gives back') + ' ' + ui.teamSelect('dd-' + w, t, w === 'B' ? 'Pick a team' : '') + '</label>' + (t ? L.length ? L.map(function (i) { return '<label class="tog"><input type="checkbox" value="' + i + '"' + (on[i] ? ' checked' : '') + '>' + lab(i) + from(s.o[i]) + '</label>'; }).join('') : '<p class="small muted">No picks left to trade.</p>' : '') + '</div>';
    };
    var draw = function () { box.innerHTML = side('A', A) + side('B', B); };
    draw();
    box.onchange = function (e) { var id = e.target.id; if (id === 'dd-A') { A = e.target.value; on = {}; } else if (id === 'dd-B') { B = e.target.value; on = {}; } else { on[e.target.value] = e.target.checked; return; } draw(); U.qs('#' + id, box).focus(); };
    U.qs('#dd-do', m).onclick = function () {
      var L = Object.keys(on).filter(function (i) { return on[i]; }).map(Number);
      if (!B || A === B) { U.toast('Pick two teams'); return; } if (!L.length) { U.toast('Tick at least one pick'); return; }
      ui.closeModal();
      change(L.map(function (i) { return [i, function (y) { y.t = y.t === A ? B : A; y.h = 1; }]; }), 'the trade', L.map(function (i) { return lab(i) + ' to ' + U.teamName(s.o[i].t === A ? B : A); }).join(', '));
    };
  }

  // ------------------------------------------------------------ the order by hand
  function setOrder() {
    var s = board(), ts = s.o.filter(function (x) { return x.r === 1; }).map(function (x) { return x.f; }), n = ts.length, any = s.o.some(function (x) { return x.p; });
    var m = ui.modal('<h2>The draft order</h2><p class="small muted">Who picks first in each round, by the team the pick belonged to at first (a traded pick keeps its place).' + (any ? ' Picks already entered move with their place.' : '') + '</p><ol class="dd-set"></ol><div class="controls u-mb0"><button type="button" class="btn primary" id="dd-ok">Use this order</button></div>'), box = U.qs('.dd-set', m);
    var draw = function () {
      box.innerHTML = ts.map(function (t, i) {
        return '<li data-t="' + esc(t) + '"><select aria-label="Place of ' + esc(U.teamName(t)) + '">' + ts.map(function (_, j) { return '<option value="' + j + '"' + (i === j ? ' selected' : '') + '>' + (j + 1) + '</option>'; }).join('') + '</select>' + U.teamChip(t) +
          '<button type="button" class="btn ghost" data-mv="-1" aria-label="' + esc(U.teamName(t)) + ' up"' + (i ? '' : ' disabled') + '>↑</button><button type="button" class="btn ghost" data-mv="1" aria-label="' + esc(U.teamName(t)) + ' down"' + (i < n - 1 ? '' : ' disabled') + '>↓</button></li>'; }).join('');
    };
    var move = function (t, to, sel) { ts.splice(ts.indexOf(t), 1); ts.splice(to, 0, t); draw(); var li = U.qsa('li', box)[to], f = li && U.qs(sel, li); if (f && f.disabled) f = U.qs('[data-mv]:not([disabled])', li); if (f) f.focus(); };
    draw();
    box.onchange = function (e) { move(e.target.closest('li').dataset.t, +e.target.value, 'select'); };
    box.onclick = function (e) { var b = e.target.closest('[data-mv]'); if (!b) return; var t = b.closest('li').dataset.t; move(t, ts.indexOf(t) + (+b.dataset.mv), '[data-mv="' + b.dataset.mv + '"]'); };
    U.qs('#dd-ok', m).onclick = function () { ui.closeModal(); reorder(ts, true); };
  }

  // ------------------------------------------------------------ results: by pick, by team, as text, picture and file
  function said(x) { return x.p ? x.p.n : x.x === 1 ? 'skipped' : x.x === 2 ? 'forfeited' : ''; }
  // a team's picks: what they were worth when made (HQ's estimate) against what the same places brought in the league's last draft
  function byTeam(s) {
    var c = DP.E.pickCurve(), T = {}, out = [];
    s.o.forEach(function (x, i) {
      if (look.rd && x.r !== +look.rd || !x.p) return;
      var o = T[x.t]; if (!o) { o = T[x.t] = { t: x.t, L: [], v: 0, d: 0, nv: 0 }; out.push(o); }
      o.L.push(i); if (x.p.v !== undefined) { o.v += x.p.v; o.d += x.p.v - c[Math.min(c.length - 1, i)]; o.nv++; }
    });
    return out.sort(function (a, b) { return (b.nv ? b.d : -99) - (a.nv ? a.d : -99); });
  }
  function shareOf(s) {
    var o = s.o, n = 0, all = 0, url = ((DP.meta.alerts || {}).siteUrl || '') , head = 'Dynasty Puck ' + year() + ' prospect draft', L = [], R = [], by = look.by === 'team', gone = 0;
    o.forEach(function (x) { if (look.rd && x.r !== +look.rd) return; all++; if (x.p) n++; if (x.x === 2) gone++; });
    var sub = (look.rd ? 'Round ' + look.rd : 'All rounds') + (n + gone < all ? ', ' + n + ' of ' + many(all, 'pick') + ' so far' : '') + (!over() && !s.fin ? ' (a trial, on the projected order)' : '');
    if (by) byTeam(s).forEach(function (t) {
      var w = t.L.map(function (i) { return lab(i) + ' ' + o[i].p.n + ' (' + o[i].p.g + ')'; }).join(', ');
      L.push(U.teamName(t.t) + ': ' + w); R.push({ kind: 'team', t: t.t, text: U.teamName(t.t), right: many(t.L.length, 'pick') }, { kind: 'text', text: w, muted: true });
    });
    else {
      var r = 0; o.forEach(function (x, i) {
        if (look.rd && x.r !== +look.rd || !said(x)) return;
        if (x.r !== r) { r = x.r; if (!look.rd) { L.push('', 'Round ' + r); R.push({ kind: 'head', text: 'Round ' + r }); } }
        L.push(lab(i) + ' ' + U.teamName(x.t) + (x.t !== x.f ? ' (from ' + U.teamName(x.f) + ')' : '') + ': ' + said(x) + (x.p ? ', ' + x.p.g + (x.p.m ? ', ' + x.p.m : '') : ''));
        R.push({ kind: 'team', t: x.t, text: lab(i) + '  ' + U.teamName(x.t) + ': ' + said(x), right: x.p ? x.p.g : '' });
      });
    }
    return { text: [head, sub].concat(by || look.rd ? [''] : [], L, ['', 'From Dynasty Puck HQ: ' + url]).join('\n'), card: { title: year() + ' prospect draft', sub: sub, rows: R, foot: url }, n: n };
  }
  function results(box, q) {
    page.draw = function () {
      var s = board(), o = s.o, R = o.reduce(function (m, x) { return Math.max(m, x.r); }, 0), any = o.some(said), h = '';
      if (!any) { box.innerHTML = '<div class="card"><p class="muted">No picks yet. The ones you enter under <a href="' + U.hash('draft', null, { tab: 'day', team: q.team }) + '">Draft</a> show here, ready to copy for the group chat.</p></div>'; return; }
      h = '<div class="controls"><div class="seg" role="group" aria-label="Sorted">' + [['pick', 'By pick'], ['team', 'By team']].map(function (x) { return '<button type="button" data-by="' + x[0] + '" aria-pressed="' + (look.by === x[0]) + '" class="' + (look.by === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div><label>Round <select id="dd-rd"><option value="">All</option>';
      for (var r = 1; r <= R; r++) h += '<option value="' + r + '"' + (String(r) === look.rd ? ' selected' : '') + '>Round ' + r + '</option>';
      h += '</select></label><button type="button" class="btn" data-do="copy">' + ui.icon('copy') + 'Copy as text</button>' + (DP.shareCard ? '<button type="button" class="btn" data-do="img">' + ui.icon('image') + 'Share as image</button>' : '') + '<button type="button" class="btn" data-do="csv">' + ui.icon('download') + 'CSV</button></div>';
      if (look.by === 'team') {
        var T = byTeam(s);
        h += (T.length ? '<div class="dd-teams">' + T.map(function (t) {
          return '<section class="card' + (t.t === look.me ? ' dd-you' : '') + '" aria-label="' + esc(U.teamName(t.t)) + '"><h3>' + U.teamChip(t.t, { b: 1 }) + '</h3><ol class="dd-tl">' + t.L.map(function (i) { return '<li><span class="num muted">' + lab(i) + '</span> ' + nameOf(o[i].p) + '</li>'; }).join('') + '</ol>' +
            (t.nv ? '<p class="small muted">Value ' + U.fmt(t.v, 1) + ', ' + ui.delta(t.d, 1) + ' against the slots' + (t.nv < t.L.length ? ' (' + many(t.L.length - t.nv, 'player') + ' without a value left out)' : '') + '</p>' : '') + '</section>'; }).join('') + '</div>' : '<p class="muted">Nobody has a player in this round yet.</p>') +
          '<details class="fine"><summary>What the value means</summary><p>HQ\'s own estimate, not a fact: a player\'s value to a dynasty team when he was picked, on the scale of the Mock Draft. Slot value is what the same places brought in the league\'s ' + DP.E.curveYear() + ' draft. Best first. A name added by hand has no value.</p></details>';
      } else {
        h += '<div class="card flush"><div class="tbl-wrap"><table class="t" id="dd-rt"><thead><tr><th class="num">Pick</th><th>Team</th><th>Player</th><th class="no-ph">Club</th></tr></thead><tbody>' + o.map(function (x, i) {
          if (look.rd && x.r !== +look.rd || !said(x)) return '';
          return '<tr class="' + (x.t === look.me ? 'mine' : '') + '"><td class="num">' + lab(i) + '</td><td>' + U.teamChip(x.t) + (x.t !== x.f ? '<br><span class="small faint">from ' + esc(U.teamName(x.f)) + '</span>' : '') + '</td><td>' + (x.p ? nameOf(x.p) : '<span class="muted">' + said(x) + '</span>') + '</td><td class="small muted no-ph">' + esc(x.p ? x.p.m : '') + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
      }
      box.innerHTML = h;
    };
    box.addEventListener('change', function (e) { if (e.target.id === 'dd-rd') { look.rd = e.target.value; page.draw(); U.qs('#dd-rd', box).focus(); } });
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return; var s = board();
      if (b.dataset.by) { look.by = b.dataset.by; page.draw(); U.qs('[data-by="' + look.by + '"]', box).focus({ preventScroll: true }); return; }
      if (b.dataset.do === 'copy') U.copy(shareOf(s).text, 'Copied for the group chat');
      if (b.dataset.do === 'img') DP.shareCard(shareOf(s).card, 'dynasty-puck-draft-' + year() + (look.rd ? '-round-' + look.rd : '') + (look.by === 'team' ? '-teams' : '') + '.png');
      if (b.dataset.do === 'csv') U.download('dynasty-puck-draft-' + year() + '.csv', U.csv(s.o.map(function (x, i) { return { i: i, x: x }; }), [
        { l: 'Pick', v: function (y) { return lab(y.i); } }, { l: 'Overall', v: function (y) { return y.i + 1; } }, { l: 'Round', v: function (y) { return y.x.r; } }, { l: 'Team', v: function (y) { return U.teamName(y.x.t); } }, { l: 'From', v: function (y) { return y.x.t !== y.x.f ? U.teamName(y.x.f) : ''; } },
        { l: 'Player', v: function (y) { return y.x.p ? y.x.p.n : ''; } }, { l: 'Position', v: function (y) { return y.x.p ? y.x.p.g : ''; } }, { l: 'Club', v: function (y) { return y.x.p ? y.x.p.m : ''; } }, { l: 'Status', v: function (y) { return y.x.p ? 'picked' : said(y.x) || 'open'; } }]));
    });
    page.draw();
  }

  // ------------------------------------------------------------ the board for a TV: on the clock, last picks, next up
  function tv(box) {
    box.innerHTML = '<p class="controls"><button type="button" class="btn" id="dd-fs">' + ui.icon('screen') + 'Full screen</button><span class="small muted">Enter the picks in another window of this browser: this one follows.</span></p><div class="aur-board dd-tv" id="dd-tv"></div>';
    var bd = U.qs('#dd-tv', box), lock = null;
    page.draw = function () {
      var s = board(), o = s.o, at = clockAt(o), n = o.length, h = '', made = [], next = [], x = o[at];
      o.forEach(function (y, i) { if (y.p) made.push(i); else if (i > at && !y.x && next.length < 7) next.push(i); });
      h = '<div class="bd-top"><b>Dynasty Puck ' + year() + ' prospect draft</b><span class="bd-st">' + (at < 0 ? 'Over' : 'Round ' + x.r + ', pick ' + (at + 1) + ' of ' + n) + '</span><span class="bd-n">' + (s.live || (!s.fin && !over()) ? 'Projected order' : many(made.length, 'pick') + ' made') + '</span></div>';
      if (at < 0) {   // the whole draft, a column for each round
        var R = {}; o.forEach(function (y, i) { (R[y.r] = R[y.r] || []).push(i); });
        h += '<div class="dd-tva" style="--n:' + Object.keys(R).length + '">' + Object.keys(R).map(function (r) { return '<div><h2>Round ' + r + '</h2><ol>' + R[r].map(function (i) { return '<li>' + U.teamBadge(o[i].t) + '<b>' + esc(said(o[i])) + '</b></li>'; }).join('') + '</ol></div>'; }).join('') + '</div>';
      } else {
        // the last ones entered, newest first (a skipped pick made late comes when it is made)
        var seen = {}, last = []; s.u.slice().reverse().forEach(function (u) { u.c.forEach(function (c) { if (o[c[0]].p && !seen[c[0]]) { seen[c[0]] = 1; last.push(c[0]); } }); });
        made.reverse().forEach(function (i) { if (!seen[i]) last.push(i); });
        h += '<div class="dd-tvm"><div><section class="dd-tvc" style="--tc:' + esc(U.teamColor(x.t)) + '"><p>On the clock</p><div>' + U.teamBadge(x.t) + '<b>' + esc(U.teamName(x.t)) + '</b></div><p><b>' + lab(at) + '</b>' + (x.t !== x.f ? ' from ' + esc(U.teamName(x.f)) : '') + (x.x === 1 ? ', skipped earlier' : '') + '<span class="num dd-clk" data-ddclk="1">' + clockText(s) + '</span></p></section>' +
          (next.length ? '<h2>Next up</h2><ol class="dd-tvn">' + next.map(function (i) { return '<li><span class="num">' + lab(i) + '</span>' + U.teamBadge(o[i].t) + '<b>' + esc(U.teamName(o[i].t)) + '</b></li>'; }).join('') + '</ol>' : '') + '</div>' +
          '<div><h2>Last picks</h2>' + (last.length ? '<ol class="dd-tvl">' + last.slice(0, 7).map(function (i) { var p = o[i].p; return '<li style="--tc:' + esc(U.teamColor(o[i].t)) + '"><span class="num">' + lab(i) + '</span><div><b>' + esc(p.n) + '</b><span>' + [U.teamName(o[i].t), POS1[p.g], p.m].filter(Boolean).map(esc).join(' · ') + '</span></div>' + U.teamBadge(o[i].t) + '</li>'; }).join('') + '</ol>' : '<p class="muted">Nobody yet.</p>') + '</div></div>';
      }
      bd.innerHTML = h;
    };
    // the screen stays on while the board fills it (where the browser can), as on the auction's board
    function awake() { if (document.fullscreenElement === bd && navigator.wakeLock && !lock) navigator.wakeLock.request('screen').then(function (l) { lock = l; l.addEventListener('release', function () { lock = null; }); }, function () { /* not allowed: the TV's own setting decides */ }); else if (document.fullscreenElement !== bd && lock) { lock.release(); lock = null; } }
    U.qs('#dd-fs', box).addEventListener('click', function () { if (bd.requestFullscreen) bd.requestFullscreen().then(awake, function () { U.toast('This browser won\'t go full screen from here: use its own full screen'); }); else U.toast('This browser has no full screen for pages'); });
    bd.addEventListener('fullscreenchange', awake);
    page.draw();
  }

  DP.draftDay = { render: render, clean: clean, board: board, clockAt: clockAt, key: key, year: year, moved: moved, fromRoom: fromRoom };
})();
