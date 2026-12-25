/* Dynasty Puck HQ - Player cards (#/try-cards): every look of a player's card side by side, for any player, to pick one and to say what
   one thinks of it; and "Build your own" (?view=build): the card on one side, its pieces (DP.CARD_PARTS, card-parts.js) on the other,
   put together like a puzzle, with buttons, the keyboard or by dragging. In no menu: the card itself and Settings lead here.
   ?p= the player. ?card= a card somebody sent: top.rows.lines.piece-piece-piece (.tabs: the larger ones behind tabs), made safe by DP.cardOwnClean.
   Kept on this device: dp_cardOwn and dp_cardLook as everywhere, dp_cardSay = { look: { v: 'up' | 'down', t: note } }.
   Pictures of all of them for GitHub: tools/guide/card_pictures.js. Test: tools/test/cards_check.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, S = U.store;
  // the designs by letter (A to E are the letters of the decisions folder of December 24, 2026): [look, letter, what for, what it gives up, new].
  // L is the owner's "F, with the best of B and my own card" (December 25): the one everybody starts with, so it stands first
  var ALL = DP.CARD_DESIGNS = [
    ['hat', 'L', 'The card everybody starts with. Bars from F, club colors and plain numbers from B, the big picture and the contract by season from “My own card”.', 'His season, his contract and his last two weeks at one glance.', 1],
    ['classic', 'A', 'The facts from top to bottom, with nothing around them.', 'A big picture, and his club\'s colors.'],
    ['hockey', 'B', 'Who he is at a glance, then his season in full lines.', 'How he compares with others.'],
    ['bars', 'C', 'What he\'s good at: a bar for each category.', 'A big picture.'],
    ['plain', 'D', 'Answers in sentences, for whoever doesn\'t like tables.', 'Most of the numbers.'],
    ['sheet', 'E', 'Every number: so far, per game, and against others.', 'Anything to look at besides numbers.'],
    ['mix', 'F', 'The hockey card, with how he compares.', 'His season as plain numbers.'],
    ['card', 'G', 'The fun of a printed card: a big picture, and a back with his seasons.', 'His next games and his last two weeks.'],
    ['deal', 'H', 'Is he worth his money, for how long, and what comes after.', 'His season numbers.'],
    ['team', 'I', 'Would he start for you, whom he\'d replace, and where he helps.', 'His season numbers. It has to know which team is yours.'],
    ['board', 'J', 'His season in big numbers, dark in both themes.', 'Reasons and comparisons.'],
    ['glance', 'K', 'Whose he is, what he costs, who\'s next. Fits above your thumb.', 'Everything else, until you unfold it.']
  ], KEYS = ALL.map(function (d) { return d[0]; });
  var nameOf = function (k) { return (DP.CARD_LOOKS.filter(function (x) { return x[0] === k; })[0] || [])[1]; }, letter = function (k) { return ALL[KEYS.indexOf(k)][1]; };
  var many = DP.cardBits.many, part = function (k) { return DP.CARD_PARTS.filter(function (x) { return x[0] === k; })[0]; };

  // one of each kind, the best there is: what the looks have to cope with
  function kinds() {
    var P = DP.E.P, f = function (t) { return P.filter(t).sort(function (a, b) { return (b.DV || 0) - (a.DV || 0); })[0]; }, gp = function (p) { return p.ytd ? p.ytd[0] : 0; };
    return [['Forward', f(function (p) { return p.slot === 'F' && p.gm && p.ct !== 'MNR' && gp(p) > 14; })], ['Defenseman', f(function (p) { return p.slot === 'D' && p.gm && gp(p) > 14; })], ['Goalie', f(function (p) { return p.slot === 'G' && p.gm && gp(p) > 7; })],
      ['Prospect in the minors', f(function (p) { return p.ct === 'MNR' && p.gm && !p.ytd; })], ['Hurt', f(function (p) { return p.inj && p.gm; })], ['Free agent', f(function (p) { return !p.gm && !p.wv && gp(p) > 14; })]].filter(function (x) { return x[1]; });
  }
  DP.cardKinds = kinds;
  var frame = function (h) { return '<div class="cf qv">' + h + '</div>'; };
  // a card on the page: without the chooser at its foot, which is this page, and its buttons only to look at: a dozen times "Compare" and
  // "Note" would be a long way for the keyboard and a screen reader
  function draw(box, h, p) { box.innerHTML = h; U.qsa('.qv-set', box).forEach(function (x) { x.remove(); }); U.qsa('.qv-b, .nbox, .nbox ~ .controls', box).forEach(function (x) { x.inert = true; }); if (DP.fillWhy) DP.fillWhy(box); DP.fillCard(box); box.dataset.p = p.id; }

  // ------------------------------------------------------------ whose card
  function picker(p) {
    return '<div class="lk-who"><span class="lab" id="lk-wl">Whose card</span><div class="lk-kinds" role="group" aria-labelledby="lk-wl">' + kinds().map(function (x) { return '<button type="button" class="chip" data-who="' + esc(x[1].id) + '" aria-pressed="' + (x[1] === p) + '">' + x[0] + '</button>'; }).join('') + '</div>' +
      '<label class="lk-q"><span class="sr-only">Any player</span><input type="search" id="lk-q" list="lk-list" placeholder="Any player…" autocomplete="off"></label><datalist id="lk-list"></datalist></div>';
  }
  function pickOn(el, go) {
    var i = U.qs('#lk-q', el), L = U.qs('#lk-list', el);
    i.addEventListener('focus', function () { if (!L.children.length) L.innerHTML = DP.E.P.slice().sort(U.by(function (p) { return p.DV; }, true)).slice(0, 900).map(function (p) { return '<option value="' + esc(p.n) + '">' + esc(p.t || '') + '</option>'; }).join(''); });
    var find = function (all) {
      var q = DP.jumpNorm(i.value).trim(); if (q.length < 3) return; var P = DP.E.P, is = P.filter(function (p) { return DP.jumpNorm(p.n) === q; }), near = is.length || !all ? is : P.filter(function (p) { return DP.jumpNorm(p.n).indexOf(q) >= 0; });
      near.sort(U.by(function (p) { return p.DV; }, true)); if (near[0]) { i.value = ''; go(near[0]); } else if (all) U.toast('Nobody by that name');
    };
    i.addEventListener('input', function () { find(false); }); i.addEventListener('change', function () { find(true); });
    U.qs('.lk-kinds', el).addEventListener('click', function (e) { var b = e.target.closest('[data-who]'); if (b) go(DP.E.byId[b.dataset.who]); });
  }
  // the way to the other view, with the player who is on the cards now
  var to = function (v, p) { return U.hash('try-cards', null, { view: v || undefined, p: p.id }); };
  function mark(el, p) { U.qsa('[data-who]', el).forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.who === p.id)); }); U.setQuery({ p: p.id }); U.say(p.n); var n = U.qs('#lk-n', el); if (n) n.textContent = p.n; U.qsa('[data-lkv]', el).forEach(function (a) { a.href = to(a.dataset.lkv, p); }); }

  // the look a tap opens, '' for who has names open something else (Settings: the full card in a window, or the page). "Use this one" said "Tap a player's
  // name anywhere: Stat sheet" to them, and the next tap opened the full card again
  var inUse = function () { return DP.quickMode() === 'panel' ? DP.cardLook() : ''; }, instead = function () { return DP.quickMode() === 'page' ? 'the full player page' : 'the full card in a window'; };
  // ------------------------------------------------------------ side by side
  var say = function () { var v = S.get('cardSay', {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
  function text() {   // what a person thinks, as Markdown: for the group chat or for GitHub
    var M = say(), L = ALL.concat([['own', '']]).filter(function (d) { var m = M[d[0]]; return m && (m.v || m.t); }), now = inUse(), o = DP.cardOwn();
    return '**Player cards: what I think**\n' + L.map(function (d) { var m = M[d[0]]; return '- ' + (m.v === 'up' ? '👍 ' : m.v === 'down' ? '👎 ' : '') + '**' + (d[1] ? d[1] + ' ' : '') + nameOf(d[0]) + '**' + (m.t ? ': ' + String(m.t).replace(/\s+/g, ' ').trim() : ''); }).join('\n') + (L.length ? '\n' : '') +
      '- The one I use: ' + (!now ? instead() : now === 'own' ? 'my own (' + o.parts.map(function (k) { return part(k)[1]; }).join(', ') + ')' : letter(now) + ' ' + nameOf(now));
  }
  var useIt = function (on) { return on ? '✓ You use this one' : 'Use this one'; };
  function compare(el, p) {
    var now = inUse(), M = say();
    var one = function (d) {
      var k = d[0], m = M[k] || {}, id = 'lk-' + k; return '<section class="lk" id="' + id + '" data-k="' + k + '" aria-labelledby="' + id + '-h"><div class="lk-h"><h2 id="' + id + '-h">' + (d[1] ? '<span class="lk-l">' + d[1] + '</span> ' : '') + esc(nameOf(k)) + (d[4] ? ' <span class="badge info">new</span>' : '') + '</h2><p>' + d[2] + '</p><p class="small muted">' + (d[1] ? 'Gives up: ' : '') + d[3] + '</p></div>' +
        '<div class="lk-b"><button type="button" class="btn sm' + (k === now ? ' on' : '') + '" data-use="' + k + '" aria-pressed="' + (k === now) + '" aria-label="' + useIt(k === now) + ': ' + esc(nameOf(k)) + '">' + useIt(k === now) + '</button>' + (d[1] ? '' : '<a class="btn sm" data-lkv="build" href="' + to('build', p) + '">' + ui.icon('sliders') + 'Build it</a>') +
        '<span class="lk-t"><button type="button" class="btn sm" data-v="up" aria-pressed="' + (m.v === 'up') + '" aria-label="I like ' + esc(nameOf(k)) + '">👍</button><button type="button" class="btn sm" data-v="down" aria-pressed="' + (m.v === 'down') + '" aria-label="I don\'t like ' + esc(nameOf(k)) + '">👎</button></span></div>' +
        '<input type="text" class="lk-note" maxlength="300" placeholder="A note, if you like" aria-label="Your note on ' + esc(nameOf(k)) + '" value="' + esc(m.t || '') + '"><div class="lk-c">' + frame('') + '</div></section>';
    };
    var own = ['own', '', 'Put together from ' + DP.CARD_PARTS.length + ' pieces, in the order you like.', S.get('cardOwn', null) ? 'This is yours as it is now.' : 'It starts as Hat trick, for you to change.'];
    el.innerHTML = '<div class="page-head"><h1>' + DP.pageHead('try-cards') + '</h1><p class="sub">What opens when you tap a player\'s name' + (now ? '' : ', once you use one of these (now it\'s ' + instead() + ')') + '. Every design shows the same player, <b id="lk-n">' + esc(p.n) + '</b>: pick the one you like, or build your own. The buttons on these cards are only to look at.</p></div>' + tabs('', p) + picker(p) +
      '<nav class="lk-j" aria-label="Go to a design">' + ALL.concat([own]).map(function (d) { return '<button type="button" data-to="' + d[0] + '" aria-label="' + (d[1] ? d[1] + ', ' : '') + esc(nameOf(d[0])) + '">' + (d[1] || 'Own') + '</button>'; }).join('') + '</nav>' +
      '<div class="lk-all">' + ALL.concat([own]).map(one).join('') + '</div>' +
      '<div class="card" id="lk-mine"><h2>' + ui.icon('note') + 'My notes</h2><p class="small muted">Your thumbs and notes stay on this device until you copy them: into the group chat, or into a file on GitHub.</p><pre class="lk-txt" id="lk-txt"></pre><button type="button" class="btn primary" id="lk-copy">' + ui.icon('copy') + 'Copy my notes</button></div>';
    // those on the screen at once, the rest one after the other: a dozen cards in one go would hold up a phone for half a second
    var all = U.qs('.lk-all', el), turn = 0, oneCard = function (s) { draw(U.qs('.cf', s), DP.quickHtml(p, s.dataset.k), p); var c = U.qs('.lk-c', s); c.classList.remove('all'); var b = U.qs('.lk-more', s); if (b) b.remove(); fit(s); };
    var show = function () {
      var me = ++turn, L = U.qsa('.lk', el).map(function (s) { return [s, s.getBoundingClientRect()]; }), on = function (x) { return x[1].bottom > 0 && x[1].top < window.innerHeight; }, R = L.filter(function (x) { return !on(x); });
      all.removeAttribute('data-done'); L.filter(on).forEach(function (x) { oneCard(x[0]); });
      var next = function () { if (me !== turn || !el.contains(all)) return; var x = R.shift(); if (x) { oneCard(x[0]); setTimeout(next, 0); } else all.dataset.done = p.id; }; setTimeout(next, 30);
    }, tx = function () { U.qs('#lk-txt', el).textContent = text(); };
    // a long card is cut at the height of the others, so that the rows of designs line up; a button opens it
    var fit = function (s) { var c = U.qs('.lk-c', s), d = U.qs('.cf', c).offsetHeight - c.clientHeight; if (d > 100) c.insertAdjacentHTML('afterend', '<button type="button" class="linkbtn lk-more" aria-expanded="false">Show all of this card</button>'); c.classList.toggle('cut', d > 100); c.classList.toggle('all', d > 0 && d <= 100); };
    show(); tx(); pickOn(el, function (q) { p = q; show(); mark(el, p); });
    var put = function (k, o) { var A = say(), m = Object.assign({}, A[k], o); if (!m.v && !m.t) delete A[k]; else A[k] = m; if (!S.set('cardSay', A)) U.notKept(); tx(); };
    U.qs('.lk-all', el).addEventListener('click', function (e) {
      var s = e.target.closest('.lk'), b = e.target.closest('[data-use], [data-v], .lk-more'); if (!b || b.closest('.cf')) return; var k = s.dataset.k;
      if (b.dataset.use) { use(k); U.qsa('[data-use]', el).forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); x.textContent = useIt(on); x.setAttribute('aria-label', useIt(on) + ': ' + nameOf(x.dataset.use)); }); tx(); }
      else if (b.dataset.v) { var on = b.getAttribute('aria-pressed') !== 'true'; U.qsa('[data-v]', s).forEach(function (x) { x.setAttribute('aria-pressed', String(on && x === b)); }); put(k, { v: on ? b.dataset.v : '' }); }
      else { var c = U.qs('.lk-c', s); c.classList.add('all'); c.classList.remove('cut'); b.remove(); }
    });
    U.qs('.lk-all', el).addEventListener('input', function (e) { if (e.target.matches('.lk-note')) put(e.target.closest('.lk').dataset.k, { t: e.target.value.trim() }); });
    U.qs('.lk-j', el).addEventListener('click', function (e) { var b = e.target.closest('[data-to]'), s = b && U.qs('#lk-' + b.dataset.to, el); if (!s) return; s.scrollIntoView({ block: 'start' }); var h = U.qs('h2', s); h.tabIndex = -1; h.focus({ preventScroll: true }); });
    U.qs('#lk-copy', el).addEventListener('click', function () { U.copy(text(), 'Your notes are copied'); });
  }
  function use(k) { var was = DP.cardLook(), mode = DP.quickMode(), other = mode !== 'panel'; if (!S.set('cardLook', k) || other && !S.set('quick', 'panel')) return U.notKept(); if (k !== was || other) U.undo('Tap a player\'s name: ' + (k === 'own' ? 'your own card' : nameOf(k)) + '. Only the Prospects pages keep their own', function () { S.set('cardLook', was); if (other) S.set('quick', mode); DP.render(); }); }
  var tabs = function (v, p) { return '<div class="seg lk-tabs"><a data-lkv="" href="' + to('', p) + '"' + (v ? ' class="off"' : ' class="on" aria-current="page"') + '>Side by side</a><a data-lkv="build" href="' + to('build', p) + '"' + (v ? ' class="on" aria-current="page"' : ' class="off"') + '>Build your own</a></div>'; };

  // ------------------------------------------------------------ build your own
  var code = function (o) { return [o.top, o.rows, o.lines ? 1 : 0, o.parts.join('-')].concat(o.faces ? 'tabs' : []).join('.'); };
  function read(s) { var a = String(s || '').split('.'); return a.length === 4 || a.length === 5 ? DP.cardOwnClean({ top: a[0], rows: a[1], lines: a[2] !== '0', parts: a[3].split('-'), faces: a[4] === 'tabs' }) : undefined; }
  function words(o) {   // the card in words, and a link that opens it
    return 'My player card (Dynasty Puck)\nTop: ' + DP.CARD_TOPS.filter(function (t) { return t[0] === o.top; })[0][1] + '. Rows: ' + (o.rows === 't' ? 'close together' : 'normal') + '. Lines: ' + (o.lines ? 'yes' : 'no') + '.' + (o.faces ? ' The larger pieces: behind tabs.' : '') + '\n' + o.parts.map(function (k, i) { return (i + 1) + '. ' + part(k)[1]; }).join('\n') + '\nSee it: ' + location.href.split('#')[0] + U.hash('try-cards', null, { card: code(o) });
  }
  function build(el, p, sent) {
    var o = sent || DP.cardOwn(), back = function (was) { if (was) S.set('cardOwn', was); else S.del('cardOwn'); DP.render(); };
    var opt = function (k, L, label) { return '<div class="cz-o"><span class="lab" id="cz-' + k + '">' + label + '</span><div class="seg" role="group" aria-labelledby="cz-' + k + '">' + L.map(function (x) { return '<button type="button" data-' + k + '="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div></div>'; };
    el.innerHTML = '<div class="page-head"><h1>' + DP.pageHead('try-cards') + '</h1><p class="sub">' + (sent ? 'A card somebody sent you, shown with <b id="lk-n">' + esc(p.n) + '</b>.' : 'Put a card together from ' + DP.CARD_PARTS.length + ' pieces. It shows <b id="lk-n">' + esc(p.n) + '</b> while you build, and it stays on this device.') + '</p></div>' + tabs('build', p) + picker(p) +
      '<div class="cz-g"><div class="cz-c" tabindex="0" role="region" aria-label="The card as it is now">' + frame('') + '</div><div class="cz-p">' + (sent
        ? '<div class="callout" id="cz-sent"><b>Do you want this card?</b><p>' + o.parts.map(function (k) { return esc(part(k)[1]); }).join(', ') + '.</p><p class="lk-b"><button type="button" class="btn primary" id="cz-take">Take it as mine</button><a class="btn" data-lkv="build" href="' + to('build', p) + '">No, show me mine</a></p></div>'
        : '<div class="cz-a"><button type="button" class="btn" id="cz-use"></button><button type="button" class="btn" id="cz-see">' + ui.icon('eye') + 'See it</button><button type="button" class="btn" id="cz-copy">' + ui.icon('copy') + 'Copy it</button></div>' +
          '<div class="cz-o"><span class="lab" id="cz-st">Start from</span><div class="lk-kinds" role="group" aria-labelledby="cz-st">' + DP.CARD_STARTS.map(function (s) { return '<button type="button" class="chip" data-start="' + s[0] + '">' + esc(s[1]) + '</button>'; }).join('') + '</div></div>' +
          opt('top', DP.CARD_TOPS, 'Top') + '<div class="cz-2">' + opt('rows', [['n', 'Normal'], ['t', 'Closer']], 'Rows') + opt('lines', [['1', 'Yes'], ['0', 'No']], 'Lines between') + opt('faces', [['1', 'Behind tabs'], ['0', 'One after the other']], 'Larger pieces') + '</div>' +
          '<h2 class="cz-h">On your card <span class="muted small" id="cz-n"></span></h2><p class="small muted" id="cz-hint">Drag a piece by its dots, or use its arrows. Two small pieces next to each other share a row.<span id="cz-tabs"> With tabs the small pieces stay on top, and each of the others goes behind the tab of its subject.</span></p><ul class="cz" data-xy="1" aria-describedby="cz-hint"></ul>' +
          '<h2 class="cz-h">More pieces</h2><p class="small muted">As they look for <span id="cz-pn">' + esc(p.n) + '</span>. Tap one to put it on the card.</p><ul class="cz-t"></ul>') + '</div></div><p class="sr-only" aria-live="polite" id="cz-say"></p>';
    var box = U.qs('.cz-c .cf', el), ul = U.qs('.cz', el), tray = U.qs('.cz-t', el), tell = function (t) { U.qs('#cz-say', el).textContent = t; };
    // the card, with the piece that was moved in sight
    var show = function (k) {
      draw(box, DP.cardOwnHtml(p, o, true), p); if (sent) return;
      var c = box.parentNode, e = k && U.qs('[data-pc="' + k + '"]', box), f = e && e.closest('.fcs-p:not(.on)'); if (f) U.qs('[data-face="' + f.dataset.fp + '"]', box).click(); if (e) { if (c.scrollHeight > c.clientHeight + 4) c.scrollTop = Math.max(0, e.getBoundingClientRect().top - box.getBoundingClientRect().top - c.clientHeight / 3); e.classList.add('cz-new'); }
      var used = inUse() === 'own', b = U.qs('#cz-use', el); b.innerHTML = used ? '✓ You use it' : 'Use it'; b.classList.toggle('primary', !used); b.setAttribute('aria-pressed', String(used)); U.qs('#cz-n', el).textContent = many(o.parts.length, 'piece');
      U.qs('#cz-tabs', el).hidden = !o.faces;
      [['top', o.top], ['rows', o.rows], ['lines', o.lines ? '1' : '0'], ['faces', o.faces ? '1' : '0']].forEach(function (x) { U.qsa('.cz-o [data-' + x[0] + ']', el).forEach(function (q) { var on = q.dataset[x[0]] === x[1]; q.classList.toggle('on', on); q.setAttribute('aria-pressed', String(on)); }); });
      U.qsa('li', ul).forEach(function (l) { var none = !U.qs('[data-pc="' + l.dataset.k + '"]', box), F = o.faces && DP.CARD_FACE[l.dataset.k]; l.classList.toggle('none', none); U.qs('small', l).textContent = none ? 'Nothing for him' : F ? 'Tab: ' + F[1] : ''; });
    };
    if (sent) {
      show(); pickOn(el, function (q) { p = q; show(); mark(el, p); });
      U.qs('#cz-take', el).addEventListener('click', function () { var was = S.get('cardOwn', null); if (!S.set('cardOwn', o)) return U.notKept(); DP.go('try-cards', null, { view: 'build', p: p.id }); U.undo('It is your own card now', function () { back(was); }); });
      return;
    }
    var keep = function (k) { if (!S.set('cardOwn', o)) U.notKept(); show(k); };
    var tile = function (k) {
      var x = part(k), n = esc(x[1]);
      return '<li class="cz-' + x[3] + '" data-k="' + k + '"><span class="tc-h" aria-hidden="true" title="Drag to move">⠿</span><span class="cz-nm">' + n + '<small></small></span><span class="cz-m"><button type="button" class="btn sm ghost" data-mv="-1" aria-label="Move ' + n + ' up">↑</button><button type="button" class="btn sm ghost" data-mv="1" aria-label="Move ' + n + ' down">↓</button>' +
        (k === 'btns' ? '' : '<button type="button" class="btn sm ghost" data-off="' + k + '" aria-label="Take ' + n + ' off the card">✕</button>') + '</span></li>';
    };
    // the pieces that aren't on the card, as they look for this player
    // (each is drawn once: a piece that goes on or comes off is the only one that changes)
    var made = {}, piece = function (x) {
      var l = document.createElement('li'), k = x[0]; l.className = 'cz-' + x[3]; l.dataset.add = k;
      l.innerHTML = '<button type="button" class="cz-add" data-k="' + k + '"><b>' + esc(x[1]) + '</b><small>' + esc(x[2]) + '</small></button><div class="cz-pv" inert aria-hidden="true">' + DP.cardPiece(p, k) + '</div>';
      if (DP.fillWhy) DP.fillWhy(l); DP.fillCard(l); return l;
    };
    var more = function (all) {
      if (all) { made = {}; tray.innerHTML = ''; } var at = 0, rest = DP.CARD_PARTS.filter(function (x) { return o.parts.indexOf(x[0]) < 0; });
      U.qsa('.cz-t > li', el).forEach(function (l) { if (!l.dataset.add || o.parts.indexOf(l.dataset.add) >= 0) l.remove(); });
      rest.forEach(function (x) { var l = made[x[0]] || (made[x[0]] = piece(x)); if (tray.children[at] !== l) tray.insertBefore(l, tray.children[at] || null); at++; });
      if (!rest.length) tray.innerHTML = '<li class="muted small">Every piece is on your card.</li>';
    };
    ul.innerHTML = o.parts.map(tile).join(''); setTimeout(function () { if (el.contains(tray)) more(); }, 0);   // (the card first)
    var again = DP.tset.sorter(ul, function (li) { o.parts = U.qsa('li', ul).map(function (l) { return l.dataset.k; }); keep(li.dataset.k); tell(part(li.dataset.k)[1] + ' is number ' + (o.parts.indexOf(li.dataset.k) + 1) + ' of ' + o.parts.length); });
    var lists = function () { ul.innerHTML = o.parts.map(tile).join(''); again(); more(); };
    show(); pickOn(el, function (q) { p = q; show(); more(true); U.qs('#cz-pn', el).textContent = p.n; mark(el, p); });
    ul.addEventListener('click', function (e) {
      var b = e.target.closest('[data-off]'); if (!b) return; var k = b.dataset.off, i = o.parts.indexOf(k); o.parts.splice(i, 1); lists(); keep(); tell(part(k)[1] + ' is off the card');
      var L = U.qsa('li', ul), to = L[Math.min(i, L.length - 1)]; (U.qs('[data-off]', to) || U.qs('[data-mv]:not([disabled])', to) || U.qs('.cz-add', tray)).focus({ preventScroll: true });
    });
    tray.addEventListener('click', function (e) {
      var b = e.target.closest('[data-add]'); if (!b) return; var k = b.dataset.add, at = U.qsa('[data-add]', tray).indexOf(b), n = o.parts.length, i = o.parts[n - 1] === 'btns' ? n - 1 : n;   // (above the buttons when they are last)
      o.parts.splice(i, 0, k); var y = b.getBoundingClientRect().top; lists(); keep(k); tell(part(k)[1] + ' is on the card, number ' + (i + 1) + ' of ' + (n + 1)); if (!wide()) U.toast(part(k)[1] + ' is on your card');
      var L = U.qsa('.cz-add', tray), to = L[Math.min(at, L.length - 1)]; if (to) { window.scrollBy(0, to.closest('li').getBoundingClientRect().top - y); to.focus({ preventScroll: true }); }   // (the list above grew: the next piece stands where this one was)
    });
    U.qs('.cz-p', el).addEventListener('click', function (e) {
      var b = e.target.closest('[data-start], .cz-o [data-top], .cz-o [data-rows], .cz-o [data-lines], .cz-o [data-faces]'); if (!b) return; var d = b.dataset;
      if (d.start) { var was = S.get('cardOwn', null); o = DP.cardStart(d.start); lists(); keep(); U.undo('Your card starts from: ' + b.textContent, function () { back(was); }); return; }
      if (d.top) o.top = d.top; else if (d.rows) o.rows = d.rows; else if (d.faces) { if (d.faces === '1') o.faces = true; else delete o.faces; } else o.lines = d.lines === '1'; keep(); if (d.top) box.parentNode.scrollTop = 0;
    });
    U.qs('#cz-use', el).addEventListener('click', function () { if (!S.set('cardOwn', o)) return U.notKept(); use('own'); show(); });
    U.qs('#cz-see', el).addEventListener('click', function () { if (!S.set('cardOwn', o)) U.notKept(); DP.quickView(p.id, 'own'); });
    U.qs('#cz-copy', el).addEventListener('click', function () { U.copy(words(o), 'Your card is copied, with a link that shows it'); });
  }
  var wide = function () { return window.matchMedia('(min-width: 1000px)').matches; };   // the card stands beside its pieces (app.css .cz-g)

  DP.pages['try-cards'] = {
    title: 'Player cards',
    render: function (el, hsh) {
      var q = hsh.q || {}, p = DP.E.byId[q.p] || kinds()[0][1], sent = q.card ? read(q.card) : null; if (q.card && !sent) U.toast('That isn\'t a card from this site');
      if (sent || q.view === 'build' || q.card) build(el, p, sent); else compare(el, p);
    }
  };
})();
