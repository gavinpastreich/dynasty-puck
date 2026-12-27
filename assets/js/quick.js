/* Dynasty Puck HQ - player quick view: tapping a player's name opens a small panel (a bottom sheet on phones, a side
   panel on wider screens) with the main facts and buttons. Every number comes from the functions the player page uses
   (DP.seasonLine, DP.dvRankText, DP.formLine, DP.nextGames, DP.injLine in player.js and pages-form.js).
   Names stay ordinary links: ctrl/cmd/middle click and "open in new tab" go to the full page. It is a class on the
   site's own dialog (ui.modal), so Escape, Back, the focus trap and screen-reader handling are the dialog's.
   Settings, kept on this device: dp_quick = 'panel' (default) | 'card' (the full card in a window, as before) | 'page',
   dp_quickEnter = true: the Enter key on a name opens the full page. Test: tools/test/quick_check.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  var bg = function () { return document.getElementById('modal-bg'); };
  var MODES = [['panel', 'Quick view (a small panel)'], ['card', 'Full card in a window'], ['page', 'The full player page']];
  DP.quickMode = function () { var m = U.store.get('quick', 'panel'); return MODES.some(function (x) { return x[0] === m; }) ? m : 'panel'; };

  // every other dialog goes through ui.modal: it drops the panel look first
  var base = ui.modal;
  ui.modal = function (html) { unpanel(); return base(html); };
  function unpanel() { var b = bg(); if (b) b.classList.remove('qv', 'pal'); var m = b && b.querySelector('.modal'); if (m) { m.style.transform = ''; m.style.transition = ''; } }

  // the watchlist key: a prospect on the Radar by the Radar's key (E.prospectPool's rule), anyone else by the site's id
  DP.radarKey = function (p) {
    if (!(p.gm && p.ct === 'MNR') && !(!p.gm && (p.age || 30) <= 22 && (p.cgp || 0) < 82)) return null;
    return p.nhl ? 'n' + p.nhl : p.id;
  };
  // (a prospect who signs his ELC, or gets his NHL id, changes names on the Radar: the one he was starred under stays his)
  DP.watchKey = function (p) {
    var k = DP.radarKey(p) || p.id, W = DP.watch ? DP.watch.all() : {};
    return [k, 'n' + p.nhl, p.id].filter(function (x) { return W[x]; })[0] || k;
  };

  // the last season under the current contract, from the same cap hits as the player page's contract path
  function thru(p) { if (!p.gm || !p.cy || p.ct === 'MNR') return ''; var i = p.cy.map(function (x) { return typeof x === 'number'; }).lastIndexOf(true); return i >= 0 ? ' through ' + DP.sy(i) : ''; }

  DP.quickCells = cells;
  function cells(L) { return '<dl class="qv-s">' + L.map(function (x) { return '<div><dt>' + esc(x[0]) + '</dt><dd>' + x[1] + '</dd></div>'; }).join('') + '</dl>'; }

  // the card's parts, and his season as [label, value] pairs (null without an NHL game)
  DP.cardKit = function (p) {
    var E = DP.E, page = '#/player/' + encodeURIComponent(p.id), S = DP.seasonLine(p), key = DP.watchKey(p), g = ui.ct(p) === 'MNR' ? E.graduation(p) : null;
    // (put together below as the classic card; card-looks.js and card-parts.js have the other looks)
    var C = { grab: '<div class="qv-grab" aria-hidden="true"></div>' }, h;
    C.head = '<div class="phead">' + DP.headshot(p, 56) + '<div><h2>' + esc(p.n) + ' ' + ui.pos(p) + '</h2><div class="muted small">' + esc(p.t || 'No NHL team') + (p.nt && p.nt !== p.t ? ' (NHL: ' + esc(p.nt) + ')' : '') + (p.age ? ' · Age ' + U.fmt(U.ageNow(p), 1) : '') + '</div></div></div>';
    C.own = '<div class="qv-c">' + (p.gm ? U.teamChip(p.gm, { b: 1 }) + ' ' : p.wv ? '<span class="pill W">On waivers</span> ' : '<span class="badge info">Free agent</span> ') + ui.pill(ui.ct(p)) + (!p.gm ? '' : thru(p) ? ' <a href="' + U.hash('player', p.id, { at: 'pc-cy' }) + '" title="What he costs each season"><b>' + U.sal(p.sal26) + '</b>' + thru(p) + '</a>' : ' <b>' + U.sal(p.sal26) + '</b>') + (DP.fsTag && p.gm ? ' ' + DP.fsTag(p) : '') + '</div>';
    C.inj = DP.injLine(p);
    C.tiles = '<div class="stats">' + DP.statTile('Dynasty value', U.fmt(p.DV, 1), DP.dvRankText(p) || DP.dvAfter(p) || 'over 7 seasons') +
      (p.r ? DP.statTile('Season value (WAR)', U.fmt(p.WAR, 1), U.ord(p.posRank) + ' among ' + DP.slotText(p)) : g ? DP.statTile('Career NHL games', (p.cgp || 0) + ' / ' + g.thr, g.status === 'graduated' ? 'already graduated' : 'graduation limit') : DP.statTile('Season value (WAR)', '–', 'no ' + DP.sy(0) + ' NHL projection')) + '</div>';
    C.why = DP.whySlot ? DP.whySlot(p.id) : '';   // why his value moved
    h = '';
    if (S) h += '<h3 class="lab">' + DP.sy(0) + ' so far</h3>' + cells(S);
    else {
      // no NHL games this season: the line from the club played for, as on the player page's Career by league
      var c = DP.clubNow ? DP.clubNow(p) : null;
      if (c) h += '<h3 class="lab">' + DP.sy(0) + ' so far, ' + esc(c[2]) + ' (' + esc(c[1]) + ')</h3>' + cells(p.G ? [['GP', c[3]], ['W', c[4]], ['GAA', c[5] ? c[5].toFixed(2) : '–'], ['SV%', c[6] ? U.rate(c[6]) : '–'], ['SO', c[7]]] : [['GP', c[3]], ['G', c[4]], ['A', c[5]], ['P', c[6]], ['PIM', c[7]]]);
      else h += '<p class="small muted">No NHL games in ' + DP.sy(0) + ' yet.</p>';
    }
    C.season = h; C.form = DP.formLine ? DP.formLine(p) : ''; C.games = DP.nextGames ? DP.nextGames(p) : '';
    C.btns = '<div class="qv-b"><a class="btn primary" href="' + page + '">Full page</a><button type="button" class="btn" data-cmp="' + esc(p.id) + '">＋ Compare</button>' + (DP.watch ? DP.watch.btn(key).replace('btn sm star', 'btn star') : '') +
      DP.tradeBtn(p) + '</div>';
    C.notes = (DP.notes ? DP.notes.box(p) : '') + '<div class="controls u-mts u-mb0">' + DP.chat.btn('player', p.id) + (DP.picBtn ? DP.picBtn(p, 'Save as a picture') : '') + (DP.tryLu ? DP.tryLu.link(p) : '') + '</div>';
    C.set = '<details class="fine qv-set"><summary>Another look for this card</summary>' + DP.quickSettingsHtml(p) + '</details>'; C.foot = C.notes + C.set;
    return [C, S];
  };
  // k: another look than the one chosen
  DP.quickHtml = function (p, k) {
    var X = DP.cardKit(p), C = X[0], look = DP.CARDS && DP.CARDS[k || DP.cardLook()];
    return look ? look(p, C, X[1]) : C.grab + C.head + C.own + C.inj + C.tiles + C.why + C.season + C.form + C.games + C.btns + C.foot;
  };

  // how the card looks: one of card-looks.js or card-parts.js, or 'classic' as built here; kept on this device (dp_cardLook). Who never chose one gets the
  // first (until December 24, 2026 that was the classic one, kept as '' by those who had gone back to it: it stays theirs; the hockey card for a day after that)
  var LOOKS = DP.CARD_LOOKS = [['hat', 'Hat trick'], ['hockey', 'Hockey card'], ['mix', 'Hockey card with bars'], ['classic', 'Classic'], ['bars', 'Strengths first'], ['plain', 'Straight answers'], ['sheet', 'Stat sheet'], ['card', 'Trading card'], ['deal', 'Contract first'], ['team', 'For my team'], ['board', 'Scoreboard'], ['glance', 'One glance'], ['own', 'My own card']];
  if (U.store.get('cardLook', null) === '') U.store.set('cardLook', 'classic');
  DP.cardLook = function () { var k = U.store.get('cardLook', ''); return LOOKS.some(function (x) { return x[0] === k; }) ? k : LOOKS[0][0]; };
  DP.quickSettingsHtml = function (p) {   // p: the player whose card it is on (none in Settings)
    var m = DP.quickMode(), lk = DP.cardLook();
    return '<div class="qset small"><label>The quick view looks like <select data-qset="look">' + LOOKS.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === lk ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label><a href="' + U.hash('try-cards', null, p ? { p: p.id } : null) + '">See them all, or build your own</a>' +
      '<label>Tapping a player\'s name opens <select data-qset="mode">' + MODES.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === m ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label>' +
      '<label><input type="checkbox" data-qset="enter"' + (U.store.get('quickEnter', false) ? ' checked' : '') + '> The Enter key on a name always opens the full page</label></div>';
  };
  document.addEventListener('change', function (e) {
    var c = e.target.closest && e.target.closest('[data-qset]'); if (!c) return;
    if (c.dataset.qset === 'look') {
      if (!U.store.set('cardLook', c.value)) return U.notKept(); var b = bg();
      if (cur && b.classList.contains('open') && b.classList.contains('qv') && b.contains(c)) {   // the card from its top, and the choice at the bottom of it for the next one
        DP.quickView(cur); var d = U.qs('.qv-set', b); if (d) { d.open = true; d.classList.add('stick'); var q = U.qs('[data-qset=look]', d); if (q) q.focus({ preventScroll: true }); } return; }
      return U.toast('The quick view: ' + LOOKS.filter(function (x) { return x[0] === c.value; })[0][1]);
    }
    if (c.dataset.qset === 'mode') { if (!U.store.set('quick', c.value)) return U.notKept(); U.toast({ panel: 'Names open the quick view', card: 'Names open the full card', page: 'Names open the full player page' }[c.value] + ' on this device. Change it any time in Settings.'); }
    else { if (!U.store.set('quickEnter', c.checked)) return U.notKept(); U.toast(c.checked ? 'Enter on a name opens the full page' : 'Enter on a name does the same as a tap'); }
  });

  function show(html, cls) {
    var b = bg(), m = b.querySelector('.modal'), was = b.classList.contains('qv') && b.classList.contains('open');
    unpanel(); b.classList.add('qv'); if (cls) b.classList.add(cls); b.classList.toggle('qv-in', !was);
    swipe(m); base(html); m.scrollTop = 0;
    return m;
  }
  // anything else in the same panel (tables.js: a table's columns, a saved view); returns the panel's body. cls: a look of its own ('pal': the colors)
  DP.sidePanel = function (html, cls) { show(html, cls); return U.qs('#modal-body'); };
  var cur = null;   // whose card is open
  DP.quickView = function (id, k) {   // (k: another look than the one chosen, to see it: pages-trycards.js)
    cur = null; if (id.indexOf(':') > 0) return prosView(id);
    var p = DP.E.byId[id]; if (!p) return;
    if (DP.waitParts && DP.waitParts(['rest'], function () { DP.quickView(id, k); })) return;   // why his value moved, his form and ice time: a second after the Dashboard, at most
    cur = id; var m = show(DP.quickHtml(p, k) + (DP.trailBar ? DP.trailBar(p) : ''));
    if (DP.fillWhy) DP.fillWhy(m);
    if (DP.fillCard) DP.fillCard(m);
    if (DP.noteRecent) DP.noteRecent(p.id);
  };
  // a prospect's name leads to his report on the Radar (#/radar?p=...) or in the Draft Center (#/draft?p=...): the same panel,
  // with what a prospect is judged on (DP.quickFor.radar in pages-radar.js, .draft in pages-draft.js)
  DP.prosId = function (a) {
    var m = /^#\/(radar|draft)\?p=([^&]+)$/.exec((a && a.classList.contains('plink') && a.getAttribute('href')) || '');
    return m && DP.quickFor && DP.quickFor[m[1]] ? m[1] + ':' + decodeURIComponent(m[2]) : null;
  };
  DP.quickPros = function (id, nameOnly) { var i = id.indexOf(':'), f = i > 0 && DP.quickFor && DP.quickFor[id.slice(0, i)]; return f ? f(id.slice(i + 1), nameOnly) : null; };
  function prosView(id) {
    if (DP.waitParts && DP.waitParts(['rest', 'more'], function () { if (!prosView(id)) location.hash = '#/' + id.replace(':', '?p='); })) return true;   // the Radar's and the draft's data is a second away
    var x = DP.quickPros(id); if (!x) return false;
    show('<div class="qv-grab" aria-hidden="true"></div>' + x.html + '<details class="fine qv-set"><summary>What tapping a name does</summary>' + DP.quickSettingsHtml() + '</details>' + (DP.trailBar ? DP.trailBar(x) : ''));
    return true;
  }
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a.plink'), id = a && DP.prosId(a); if (!id) return;
    if (DP.quickMode() === 'page' || (Date.now() - enterAt < 800 && U.store.get('quickEnter', false))) return;   // the link itself
    if (prosView(id)) e.preventDefault();
  });

  // what a tap (or the Enter key) on a player's name opens; ev = the click, when there is one
  var enterAt = 0;
  document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.closest && e.target.closest('[data-pid], a.plink')) enterAt = Date.now(); }, true);
  document.addEventListener('pointerdown', function () { enterAt = 0; }, true);   // a click by hand after all (the click Enter makes has no detail in Chrome, but one in Firefox)
  DP.quickOpen = function (id, ev) {
    var m = DP.quickMode(), key = !!ev && (ev.key === 'Enter' || Date.now() - enterAt < 800);   // {key: 'Enter'}: picked in the search box
    if (m === 'page' || (key && U.store.get('quickEnter', false))) DP.go('player', id);
    else if (m === 'card') DP.openPlayer(id);
    else DP.quickView(id);
  };

  // the fold at a card's bottom opens in sight, not below the panel's edge (.stick: opened by itself, after a choice, in sight already)
  document.addEventListener('toggle', function (e) { var d = e.target, m = d.open && d.matches('.qv-set:not(.stick)') && d.closest('.modal'); if (m) m.scrollTop = m.scrollHeight; }, true);

  // on a wide screen a click on another name beside the panel shows that player, without closing it first
  document.addEventListener('click', function (e) {
    var b = bg(); if (e.target !== b || !b.classList.contains('qv') || U.vw() <= 700) return;
    var off = U.qsa('[data-m-inert]'); off.forEach(function (x) { x.removeAttribute('inert'); }); b.style.pointerEvents = 'none';
    var at = document.elementFromPoint(e.clientX, e.clientY), a = at && at.closest('[data-pid], a.plink'), id = a && (a.dataset.pid || DP.prosId(a));
    b.style.pointerEvents = ''; off.forEach(function (x) { x.setAttribute('inert', ''); });
    if (id && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.stopPropagation(); DP.quickView(id); }
  }, true);

  // swipe the sheet down to close it (phones): from anywhere while it's scrolled to its top. On the dialog only: a
  // touchmove listener that can cancel would slow every page's scrolling if it sat on the document
  var sw = null;
  function swipe(m) {
    if (m.dataset.swipe) return; m.dataset.swipe = '1';
    m.addEventListener('touchstart', function (e) {
      sw = bg().classList.contains('qv') && U.vw() <= 700 && m.scrollTop <= 0 && e.touches.length === 1 && !e.target.closest('select, input, .tc-h') ? { y: e.touches[0].clientY, x: e.touches[0].clientX, d: 0, t: Date.now() } : null;
    }, { passive: true });
    m.addEventListener('touchmove', function (e) {
      if (!sw) return;
      var dy = e.touches[0].clientY - sw.y, dx = Math.abs(e.touches[0].clientX - sw.x);
      if (!sw.on) { if (dy < 8 || dx > dy) { if (dy < -8 || dx > 12) sw = null; return; } if (m.scrollTop > 0) { sw = null; return; } sw.on = 1; m.style.transition = 'none'; }
      sw.d = Math.max(0, dy); m.style.transform = 'translateY(' + sw.d + 'px)';
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    var end = function (e) {
      if (!sw || !sw.on) { sw = null; return; }
      var s = sw, fast = s.d > 40 && s.d / Math.max(1, Date.now() - s.t) > 0.5; sw = null;
      if (e.type === 'touchend' && (s.d > 110 || fast)) { ui.closeModal(); m.style.transform = ''; m.style.transition = ''; }
      else { m.style.transition = 'transform .15s'; m.style.transform = ''; setTimeout(function () { m.style.transition = ''; }, 170); }
    };
    m.addEventListener('touchend', end, { passive: true }); m.addEventListener('touchcancel', end, { passive: true });
  }

  // the first panel is made ahead of time, unseen: the ranking is worked out and the code is warm before the first tap
  var warm = function () { if (DP.waitParts && DP.waitParts(['rest'], warm, true)) return; try { var P = DP.E && DP.E.P, p = P && P.filter(function (q) { return q.gm && q.ytd; })[0]; if (p) document.createElement('div').innerHTML = DP.quickHtml(p).replace(/<img[^>]*>/g, ''); } catch (e) { /* the first tap does it then */ } };
  window.addEventListener('load', function () { setTimeout(function () { if (window.requestIdleCallback) requestIdleCallback(warm, { timeout: 4000 }); else warm(); }, 1500); });
})();
