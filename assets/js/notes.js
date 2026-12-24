/* Dynasty Puck HQ - your own tags and notes on players (plan 9.4). Kept on this device only: nothing here is ever sent.
   A tag is about a player being yours or not, so it only counts while that holds: "Untouchable" and "Would trade" for your
   own team's players, "Target" and "Not interested" for everyone else's. One you tagged as a target and then traded for
   isn't a target any more; the note stays.
     store  dp_notes = { site id: { g: tag, t: note, d: day of the last change, n: name } }
     DP.notes.tag(p) / text(p)      what counts now
     DP.notes.off(p)                leave this player out of trade ideas and pickups: an untouchable of yours, or not interested
     DP.notes.last(moves, team)     ways to free a spot (E.roomMoves): dropping an untouchable of yours comes after everybody else
     DP.notes.mark(p)               the small sign beside a name (ui.pcell)
     DP.notes.box(p)                the buttons and the note, for the quick view and the player page
     DP.notes.watch(fn)             runs after every change; false stops it
     DP.justGot(p), DP.notFor(p, team)   came by trade in the last three weeks; not one to name for that team (they are below)
   Used by the Trade Finder, "Search every team", the Team Hub's buy and sell lists, and wherever the site names somebody to
   drop or to pick up (Pickup Planner, Dashboard, lineup check, IR card, Trade Machine, Try a lineup). Test: tools/test/notes_check.js */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, MAX = 400;
  var TAGS = {
    keep: { own: true, l: 'Untouchable', ic: 'lock', say: 'left out of what trade ideas offer, and the last one named to drop' },
    shop: { own: true, l: 'Would trade', ic: 'swap', say: 'first in the Trade Finder\'s list' },
    want: { own: false, l: 'Target', ic: 'target', say: 'first in the Trade Finder\'s list' },
    no: { own: false, l: 'Not interested', ic: 'ban', say: 'left out of trade ideas and best pickups' }
  };
  var MEM = null, watching = [];
  // read once, keeping only what looks like a tag or a note (a broken or hand-made store never stops a page)
  function all() {
    return MEM || (MEM = clean(U.store.get('notes', {})));
  }
  function clean(x) {
    var o = Object.create(null);
    if (x && typeof x === 'object') Object.keys(x).slice(0, 1500).forEach(function (id) {
      var r = x[id]; if (!r || typeof r !== 'object' || id === '__proto__' || id.length > 40) return;
      var g = typeof r.g === 'string' && has(TAGS, r.g) ? r.g : '', t = typeof r.t === 'string' ? r.t.slice(0, MAX) : '';
      if (g || t) { o[id] = { d: /^\d{4}-\d\d-\d\d$/.test(r.d) ? r.d : '', n: String(r.n || '').slice(0, 80) }; if (g) o[id].g = g; if (t) o[id].t = t; }
    });
    return o;
  }
  // another setup, or an undo, puts its own in place (pages-settings.js)
  ['set', 'put', 'del'].forEach(function (f) { var was = U.store[f]; U.store[f] = function (k, v) { if (k === 'notes') MEM = null; return was(k, v); }; });
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function by(id) { return has(DP.E.byId, id) ? DP.E.byId[id] : null; }
  function mine(p) { return !!p.gm && p.gm === DP.state.team; }
  function rec(p) { return (p && all()[p.id]) || null; }
  function change(id, f) {
    var A = all(), p = by(id), r = Object.assign({}, A[id]); f(r);
    if (!r.g) delete r.g; if (!r.t) delete r.t;
    if (r.g || r.t) { r.d = U.today(); r.n = p ? p.n : r.n; A[id] = r; } else delete A[id];
    if (!U.store.set('notes', A)) U.toast('This browser won\'t keep it: its storage is full or switched off', 6000);
    marks(id); tell(id);
  }
  function tell(id) { watching = watching.filter(function (fn) { return fn(id) !== false; }); }
  // changed in another tab
  window.addEventListener('storage', function (e) { if (!e.key || /notes$/.test(e.key)) { MEM = null; tell(); } });

  var N = DP.notes = {
    TAGS: TAGS, all: all, clean: clean,
    tag: function (p) { var r = rec(p), g = r && r.g; return g && TAGS[g] && TAGS[g].own === mine(p) ? g : ''; },
    text: function (p) { var r = rec(p); return (r && r.t) || ''; },
    off: function (p) { var g = N.tag(p); return g === 'keep' || g === 'no'; },
    first: function (p) { var g = N.tag(p); return g === 'shop' || g === 'want'; },
    last: function (L, team) {
      if (team !== DP.state.team || !N.any()) return L;
      var keep = function (x) { return x.how === 'drop' && N.tag(x.p) === 'keep'; };
      return L.filter(function (x) { return !keep(x); }).concat(L.filter(keep));
    },
    any: function () { return Object.keys(all()).length > 0; },
    set: function (id, g) { change(id, function (r) { r.g = g; }); },
    note: function (id, t) { change(id, function (r) { r.t = String(t || '').slice(0, MAX).trim(); }); },
    del: function (id) { change(id, function (r) { r.g = r.t = ''; }); },
    watch: function (fn) { watching.push(fn); },
    mark: function (p) {
      var g = N.tag(p), t = N.text(p); if (!g && !t) return '';
      var say = [g ? TAGS[g].l : '', t ? 'Your note: ' + t : ''].filter(Boolean).join('. ');
      return ' <span class="nmk" data-nmk="' + esc(p.id) + '" title="' + esc(say) + '">' + (g ? ui.icon(TAGS[g].ic, 'n-' + g) : '') + (t ? ui.icon('note', 'n-t') : '') + '<span class="sr-only">(' + esc(g ? TAGS[g].l.toLowerCase() + (t ? ', with a note' : '') : 'with a note') + ')</span></span>';
    },
    box: function (p) {
      var g = N.tag(p), t = N.text(p), own = mine(p), why = own && !g && DP.core && DP.holdSay && DP.core(p) ? DP.holdSay(p) : '';
      return '<div class="nbox" data-nbox="' + esc(p.id) + '"><div class="nb-r" role="group" aria-label="Your tag for ' + esc(p.n) + '">' + Object.keys(TAGS).filter(function (k) { return TAGS[k].own === own; }).map(function (k) {
        return '<button type="button" class="chip' + (g === k ? ' on' : '') + '" data-ntag="' + k + '" aria-pressed="' + (g === k) + '" title="' + esc(TAGS[k].l + ': ' + TAGS[k].say) + '">' + ui.icon(TAGS[k].ic) + ' ' + TAGS[k].l + '</button>';
      }).join('') + (t ? '' : '<button type="button" class="chip" data-nadd="1">' + ui.icon('note') + ' Note</button>') + '</div>' + (why ? '<p class="small faint nb-a u-m0">Trade ideas name him last: ' + why + '. Would trade puts him with the others, Untouchable takes him out.</p>' : '') +
        '<div class="nb-t"' + (t ? '' : ' hidden') + '><textarea rows="2" maxlength="' + MAX + '" aria-label="Your private note on ' + esc(p.n) + '" placeholder="A private note">' + esc(t) + '</textarea><p class="small faint u-m0">Only on this device. Nobody else sees it.</p></div></div>';
    },
    // "Left out: your 2 untouchables": what the trade tools say when tags changed their answer
    leftOut: function (n, what) {
      return n ? '<span class="small muted">' + ui.icon('lock') + ' ' + n + ' ' + what + (n === 1 ? '' : 's') + ' left out, by your own tags. <a href="#/radar?tab=watch&at=my-notes">See them</a></span>' : '';
    },
    // the filter for tables of players, once there is something to filter on
    filter: function () {
      if (!N.any()) return [];
      return [{ l: 'My tags', opts: [['', 'All'], ['any', 'Tagged or noted']].concat(Object.keys(TAGS).map(function (k) { return [k, TAGS[k].l]; }), [['t', 'With a note']]),
        fn: function (p, v) { return v === 'any' ? !!(N.tag(p) || N.text(p)) : v === 't' ? !!N.text(p) : N.tag(p) === v; } }];
    }
  };

  // ---- who just came by trade. Nobody offers a player again days after getting him, least of all to the team that sent him: the Trade Finder's
  // first three deals for a team gave up the star it had got that morning, one of them back to where he came from. So for GOT_DAYS after a trade
  // no page names him by itself as somebody to trade, and the same season never back to that team. A search that names him works, and says when he came.
  // Of the ten players traded twice since November 2025, two were passed on within three days, the others went after 27 days or more.
  // From the trade list, which holds the trades seen since the nightly too (live.js)
  DP.GOT_DAYS = 21;
  var GOT = {};
  // a: a player or a pick. The last trade that brought him to the team he is on, {d: '2026-12-24', from: team}, or null
  DP.cameBy = function (a) {
    var T = (DP.league && DP.league.trades) || [], t = a.gm || a.owner;
    if (GOT.T !== T || GOT.n !== T.length) {
      GOT = { T: T, n: T.length, by: {} };
      T.forEach(function (x) { x.moves.forEach(function (m) { if (m.kind === 'cap') return; var k = m.kind === 'pick' ? DP.E.pickKey(m) : m.id; (GOT.by[k] = GOT.by[k] || []).push({ d: x.date, from: m.from, to: m.to }); }); });
    }
    var x = (has(GOT.by, a.id || DP.E.pickKey(a)) ? GOT.by[a.id || DP.E.pickKey(a)] : []).filter(function (x) { return x.to === t; }).sort(function (x, y) { return x.d < y.d ? 1 : x.d > y.d ? -1 : 0; })[0];
    // (dropped since, and claimed again: he didn't come by that trade any more)
    return x && !(a.id && (DP.league.moves || []).some(function (m) { return m.type === 'drop' && m.id === a.id && m.from === t && m.d >= x.d; })) ? x : null;
  };
  // ... in the last GOT_DAYS days. One of yours you marked "Would trade" is on offer all the same
  DP.justGot = function (p) {
    var x = p.gm ? DP.cameBy(p) : null, n = x ? Math.round((Date.parse(U.today()) - Date.parse(x.d)) / 864e5) : 99;
    return n < DP.GOT_DAYS && N.tag(p) !== 'shop' ? x : null;
  };
  // would he (or the pick) go back to the team that sent him, days after it or in the same season
  DP.sentBack = function (a, to) { var x = DP.cameBy(a); return !!x && x.from === to && (x.d >= DP.E.Y0 + '-07-01' || !!DP.justGot(a)); };
  // may a page name him by itself as somebody for that team
  DP.notFor = function (p, to) { return !!DP.justGot(p) || DP.sentBack(p, to); };
  function day(d) { return new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }); }
  // "Left out: Brandon Hagel and Philip Broberg, who came by trade on December 24." others: how many players of other teams, too
  // what: the words before the names. A <span>, as leftOut above
  DP.leftNew = function (L, others, what) {
    var X = L.map(function (p) { return { p: p, d: (DP.cameBy(p) || {}).d }; }), one = U.uniq(X.map(function (x) { return x.d; })).length === 1, n = X.map(function (x) { return ui.plink(x.p) + (one ? '' : ' (' + day(x.d) + ')'); });
    var o = others ? others + ' player' + (others > 1 ? 's' : '') + ' other teams got by trade in the last three weeks' : '';
    return !L.length && !others ? '' : '<span class="small muted left-new">' + (what || 'Left out: ') + (L.length ? (n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' : '') + n[n.length - 1] + ', who came by trade ' + (one ? 'on ' + day(X[0].d) : 'in the last three weeks') : '') + (L.length && o ? ', and ' : '') + o + '.</span>';
  };
  // on a search that names him: when he came and from whom
  DP.cameText = function (p) {
    var x = DP.justGot(p) || (DP.cameBy(p) && DP.sentBack(p, DP.cameBy(p).from) ? DP.cameBy(p) : null), own = mine(p); if (!x) return '';
    return esc(p.n) + ' came by trade on ' + day(x.d) + ', from ' + (x.from === DP.state.team ? 'you' : esc(U.teamName(x.from))) + (own ? ', so no deal here sends him back there' : '') + '.';
  };

  // the signs beside this player's name on the page now
  function marks(id) {
    var p = by(id); if (!p) return;
    U.qsa('#main .nmk[data-nmk="' + id.replace(/["\\]/g, '\\$&') + '"]').forEach(function (x) { x.remove(); });
    var m = N.mark(p); if (!m) return;
    U.qsa('#main .psub').forEach(function (s) { var a = s.parentNode.querySelector('a.plink[data-pid]'); if (a && a.dataset.pid === id) a.insertAdjacentHTML('afterend', m); });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-ntag], [data-nadd], [data-ndel]'); if (!b) return;
    var box = b.closest('[data-nbox]'), id = box ? box.dataset.nbox : b.dataset.ndel;
    if (b.dataset.nadd) { b.hidden = true; var t = U.qs('.nb-t', box); t.hidden = false; U.qs('textarea', t).focus(); return; }
    if (b.dataset.ndel) {
      var was = all()[id], nm = (was || {}).n || 'this player'; N.del(id);
      // (his alone: another player's note may have been written since)
      U.undo('Your tag and note on ' + nm + ' are gone', function () { var A = all(); if (was) A[id] = was; U.store.set('notes', A); marks(id); tell(id); }); return;
    }
    var on = b.getAttribute('aria-pressed') !== 'true', k = b.dataset.ntag; N.set(id, on ? k : '');
    U.qsa('[data-nbox]').forEach(function (x) { if (x.dataset.nbox !== id) return; var a = U.qs('.nb-a', x); if (a) a.hidden = on; U.qsa('[data-ntag]', x).forEach(function (y) { var z = on && y.dataset.ntag === k; y.classList.toggle('on', z); y.setAttribute('aria-pressed', String(z)); }); });
    U.toast(on ? TAGS[k].l + ': ' + TAGS[k].say : 'Tag taken off');
  });
  // the note saves itself: a moment after the last key, and on leaving the field or the page
  var due = null;
  function save() { if (!due) return; clearTimeout(due.tm); var d = due; due = null; if (N.text({ id: d.id }) !== d.t.value.slice(0, MAX).trim()) N.note(d.id, d.t.value); }
  document.addEventListener('input', function (e) {
    var b = e.target.closest && e.target.closest('[data-nbox]'); if (!b || e.target.tagName !== 'TEXTAREA') return;
    if (due) clearTimeout(due.tm); due = { id: b.dataset.nbox, t: e.target, tm: setTimeout(save, 500) };
  });
  document.addEventListener('focusout', function (e) { if (due && e.target === due.t) save(); });
  window.addEventListener('pagehide', save); window.addEventListener('hashchange', save);

  // every tag and note in one table: Prospect Radar > Watchlist, and a card for My Page
  DP.notesList = function (el, o) {
    var draw = function () {
      if (!document.body.contains(el)) return false;
      var A = all(), rows = Object.keys(A).map(function (id) { return { id: id, r: A[id], p: by(id) }; });
      if (!rows.length) { el.innerHTML = '<p class="small muted">Nothing yet. Tap a player\'s name and mark him: untouchable or would trade for your own, target or not interested for the others, with a private note if you like.</p>'; return; }
      ui.table(el, { rows: rows, sort: 'd', csv: 'my-player-notes.csv', page: (o && o.page) || 25, cols: [
        { k: 'n', l: 'Player', asc: true, v: function (x) { return x.r.n || ''; }, f: function (x) { return x.p ? ui.pcell(x.p, { pos: 1 }) : esc(x.r.n || x.id) + ' <span class="faint small">no longer in the pool</span>'; } },
        { k: 'own', l: 'Owner', v: function (x) { return (x.p && x.p.gm) || 'zz'; }, f: function (x) { return x.p && x.p.gm ? U.teamLabel(x.p.gm) : '<span class="muted">' + (x.p ? 'free agent' : '–') + '</span>'; } },
        { k: 'g', ph: 1, l: 'Tag', v: function (x) { return x.r.g ? TAGS[x.r.g] ? TAGS[x.r.g].l : '' : ''; }, f: function (x) { var g = x.r.g; if (!TAGS[g]) return '–'; var on = x.p && N.tag(x.p) === g; return '<span class="' + (on ? '' : 'faint ') + 'nw">' + ui.icon(TAGS[g].ic, 'n-' + g) + ' ' + TAGS[g].l + (on || !x.p ? '' : TAGS[g].own ? ' <span class="small">(not yours now)</span>' : ' <span class="small">(yours now)</span>') + '</span>'; } },
        { k: 't', ph: 1, l: 'Note', cls: 'cw-m', v: function (x) { return x.r.t || ''; }, f: function (x) { return x.r.t ? '<span class="small">' + esc(x.r.t) + '</span>' : '–'; } },
        { k: 'dv', l: 'Dynasty', cls: 'num', v: function (x) { return x.p ? x.p.DV : null; }, f: function (x) { return x.p ? U.fmt(x.p.DV, 1) : '–'; } },
        { k: 'd', l: 'Changed', v: function (x) { return x.r.d || ''; }, f: function (x) { return x.r.d ? '<span class="small">' + esc(U.date(new Date(x.r.d + 'T12:00:00Z'))) + '</span>' : '–'; } },
        { k: 'x', l: '', v: null, csv: false, f: function (x) { return '<button type="button" class="btn sm ghost" data-ndel="' + esc(x.id) + '" aria-label="Remove your tag and note on ' + esc(x.r.n || 'this player') + '">Remove</button>'; } }] });
    };
    if (draw() !== false) N.watch(draw);
  };
})();
