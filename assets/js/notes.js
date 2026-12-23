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
      var g = N.tag(p), t = N.text(p), own = mine(p);
      return '<div class="nbox" data-nbox="' + esc(p.id) + '"><div class="nb-r" role="group" aria-label="Your tag for ' + esc(p.n) + '">' + Object.keys(TAGS).filter(function (k) { return TAGS[k].own === own; }).map(function (k) {
        return '<button type="button" class="chip' + (g === k ? ' on' : '') + '" data-ntag="' + k + '" aria-pressed="' + (g === k) + '" title="' + esc(TAGS[k].l + ': ' + TAGS[k].say) + '">' + ui.icon(TAGS[k].ic) + ' ' + TAGS[k].l + '</button>';
      }).join('') + (t ? '' : '<button type="button" class="chip" data-nadd="1">' + ui.icon('note') + ' Note</button>') + '</div>' +
        '<div class="nb-t"' + (t ? '' : ' hidden') + '><textarea rows="2" maxlength="' + MAX + '" aria-label="Your private note on ' + esc(p.n) + '" placeholder="A private note">' + esc(t) + '</textarea><p class="small faint u-m0">Only on this device. Nobody else sees it.</p></div></div>';
    },
    // "Left out: your 2 untouchables": what the trade tools say when tags changed their answer
    leftOut: function (n, what) { return n ? '<span class="small muted">' + ui.icon('lock') + ' ' + n + ' ' + what + (n === 1 ? '' : 's') + ' left out, by your own tags. <a href="#/radar?tab=watch&at=my-notes">See them</a></span>' : ''; },
    // the filter for tables of players, once there is something to filter on
    filter: function () {
      if (!N.any()) return [];
      return [{ l: 'My tags', opts: [['', 'All'], ['any', 'Tagged or noted']].concat(Object.keys(TAGS).map(function (k) { return [k, TAGS[k].l]; }), [['t', 'With a note']]),
        fn: function (p, v) { return v === 'any' ? !!(N.tag(p) || N.text(p)) : v === 't' ? !!N.text(p) : N.tag(p) === v; } }];
    }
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
    U.qsa('[data-nbox]').forEach(function (x) { if (x.dataset.nbox === id) U.qsa('[data-ntag]', x).forEach(function (y) { var z = on && y.dataset.ntag === k; y.classList.toggle('on', z); y.setAttribute('aria-pressed', String(z)); }); });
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
