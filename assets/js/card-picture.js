/* Dynasty Puck HQ - a player's card as a picture for the group chat: "Save as a picture" under every look of the card (quick.js).
   It is the Hat trick card without its tabs: the club's stripes, team, contract, the two values, what he costs each season, his season
   with the bars, and the day and the site's address in small print. Drawn on a canvas in the reader's own colors (dark or light, and the
   color schemes); preview, Download, Share and Copy as text are share.js's.
   No number is made here: the pieces (DP.CARD_PARTS) are asked for as on the card, and what they say is read and drawn.
   No photo: the NHL's picture server doesn't allow other sites to draw its pictures into one of their own (no Access-Control-Allow-Origin,
   checked in Chromium on December 25, 2026: the picture could be seen but not saved), so his initials stand there, as on the site without a photo.
   Test: tools/test/card_picture_check.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, B = DP.cardBits, W = 390, OUT = 1080, M = 16, IN = W - 2 * M, HALF = 174;   // (laid out in the card's own pixels on a phone, saved 1080 wide)
  var ctx, ops, words, face, col, y, tall;   // while one is being made: ops draw later, when its height is known; words = every text on it, with its box
  var txt = function (n) { return n ? n.textContent.replace(/\s+/g, ' ').trim() : ''; }, all = function (n, s) { return [].slice.call(n.querySelectorAll(s)); };

  function wide(t, w, px) { ctx.font = w + ' ' + px + 'px ' + face; return ctx.measureText(t).width; }
  // one text from x on ('r': up to x, 'c': around x), its foot at y; how far it reaches
  function say(t, x, at, w, px, c, side) {
    var n = wide(t, w, px), a = side === 'r' ? x - n : side === 'c' ? x - n / 2 : x; if (!t) return x;
    ops.push(function (g) { g.font = w + ' ' + px + 'px ' + face; g.fillStyle = c; g.fillText(t, a, at); }); words.push({ t: t, x: a, y: at - 0.75 * px, w: n, h: 0.95 * px }); return a + n;
  }
  function box(x, at, w, h, r, c, line, dash) { ops.push(function (g) { DP.draw.rr(g, x, at, w, h, Math.min(r, w / 2, h / 2)); if (c) { g.fillStyle = c; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = 1.25; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); } }); }
  function rows(t, w, px, room) { ctx.font = w + ' ' + px + 'px ' + face; return DP.draw.wrap(ctx, t, room); }
  function para(t, x, w, px, c, room, lh) { rows(t, w, px, room).forEach(function (l) { say(l, x, y, w, px, c); y += lh; }); }
  // the size at which a text has room, from px down
  function size(t, w, px, room) { while (px > 9 && wide(t, w, px) > room) px -= 0.5; return px; }
  function rule(gap) { y += gap; var at = y; ops.push(function (g) { g.fillStyle = col.line2; g.fillRect(M, at, IN, 1); }); }
  function head(h) { var s = all(h, 'span'); rule(14); y += 20; if (s[1]) say(txt(s[1]), W - M, y, 500, 13, col.muted, 'r'); para(txt(s[0]), M, 700, 13, col.ink, IN - (s[1] ? wide(txt(s[1]), 500, 13) + 12 : 0), 17); y -= 17; }   // ("Sno-King Jr. Thunderbirds 18U AA (NWAHL 18U)" takes two lines)

  // the colors as they are on this page right now, whatever the scheme writes them as
  function colors() {
    var i = document.createElement('i'), o = {}; i.style.display = 'none'; document.body.appendChild(i);
    var of = function (cls, c) { i.className = cls; i.style.color = c || ''; var s = getComputedStyle(i); return [s.color, s.backgroundColor]; };
    'bg card2 line line2 ink ink2 muted accent good warn bad'.split(' ').forEach(function (k) { o[k] = of('', 'var(--' + k + ')')[0]; });
    ['BID', 'RFA1', 'ELC1', 'MNR', 'FA', 'W'].forEach(function (k) { o['pill ' + k] = of('pill ' + k); });
    i.remove(); return o;
  }

  // ------------------------------------------------------------ the pieces
  // the club's stripes, his name on the first color and his initials on the second: as .co-str in app.css (room: up to the first stripe, which leans in towards the foot)
  function top(p) {
    var C = {}, X = document.createElement('i'), PW = 188, b = W - PW, room = 138, n = p.n.split(' '), last = n.slice(1).join(' ') || n[0]; X.style.cssText = B.club(p); ['ca', 'cb', 'ci', 'cj'].forEach(function (k) { C[k] = X.style.getPropertyValue('--' + k).trim(); });
    var L = last.replace(/-/g, '- ').split(' '), px = 38; L.forEach(function (w) { px = Math.min(px, size(w, 800, px, room)); });
    var lines = []; L.forEach(function (w) { var l = lines[lines.length - 1], t = l && l + (/-$/.test(l) ? '' : ' ') + w; if (l && wide(t, 800, px) <= room) lines[lines.length - 1] = t; else lines.push(w); });
    var H = Math.max(PW, 78 + lines.length * px + (n.length > 1 ? 22 : 0)), slant = Math.tan(14 * Math.PI / 180) * H / 2;
    ops.push(function (g) {
      g.save(); g.beginPath(); g.rect(0, 0, W, Math.round(H * OUT / W) * W / OUT); g.clip(); g.fillStyle = C.ca; g.fillRect(0, 0, W, H + 1); g.fillStyle = C.cb;   // (cut at a whole pixel: the first color showed as a hairline under the second)
      var h = H + 1, t = slant - 2 * slant * h / H;
      [[-25.4, -19], [-9.4, 4], [13.6, PW + 60]].forEach(function (s) { g.beginPath(); g.moveTo(b + s[0] + slant, 0); g.lineTo(b + s[1] + slant, 0); g.lineTo(b + s[1] + t, h); g.lineTo(b + s[0] + t, h); g.closePath(); g.fill(); }); g.restore();
    });
    say(DP.cardClub(p).toUpperCase(), M, 28, 700, size(DP.cardClub(p).toUpperCase(), 700, 12, room), C.ci);
    say(DP.initials(p.n), b + 13.6 + (PW - 13.6) / 2, H / 2 + 28, 800, 80, C.cj, 'c');
    var t = [p.fd ? 'F and D' : B.one[p.slot].charAt(0).toUpperCase() + B.one[p.slot].slice(1), p.age ? 'age ' + U.fmt(U.ageNow(p), 1) : ''].filter(Boolean).join(', '); say(t, M, H - 18, 400, size(t, 400, 13, room), C.ci);
    lines.forEach(function (l, i) { say(l, M, H - 42 - (lines.length - 1 - i) * px, 800, px, C.ci); }); if (n.length > 1) say(n[0], M, H - 46 - lines.length * px, 600, size(n[0], 600, 17, room), C.ci);
    y = tall = H;
  }
  // half a row: the word (with his contract's tag beside it), what it says, a line more. Two of them stand side by side; how far down they reach
  function half(c, x, from, p) {
    var dt = c.querySelector('dt'), dd = c.querySelector('dd'), sm = dd.querySelector('small'), big = c.classList.contains('v'), at = from + 15, e;
    e = say(txt(dt.firstChild), x, at, 500, 12, col.muted);
    all(dt, 'span').forEach(function (s) { var t = txt(s), pill = col[s.className], n = wide(t, 600, 11); e += 6; box(e, at - 12.5, n + 12, 17, 6, pill && pill[1], pill ? '' : col.line); say(t, e + 6, at, 600, 11, pill ? pill[0] : col.muted); e += n + 12; });
    if (big) { say(txt(dd.firstChild), x - 1, at + 32, 700, 31, col.ink); at += 32; rows(txt(sm), 500, 12, HALF).forEach(function (l) { at += 17; say(l, x, at, 500, 12, col.muted); }); return at; }
    var chip = dd.querySelector('.teamchip'), run = [].slice.call((dd.querySelector('a') || (chip && chip.querySelector('.tn')) || dd).childNodes).map(function (q) { return [q.textContent.replace(/\s+/g, ' '), q.nodeType === 1 ? 700 : 400]; });
    at += 23; e = x; if (chip) { ops.push(function (g) { DP.draw.badge(g, p.gm, x, at - 14.5, 19); }); e += 25; }
    var px = 14.5, long = function () { return run.reduce(function (s, r) { return s + wide(r[0], r[1], px); }, e - x); }; while (px > 9 && long() > HALF) px -= 0.5;
    var z = run[run.length - 1]; while (long() > HALF && z[0].length > 3) z[0] = z[0].slice(0, -2).trim() + '…';   // (a team's name in 30 capitals ran into the salary beside it)
    run.forEach(function (r) { var n = wide(r[0], r[1], px); say(r[0].trim(), e + (r[0][0] === ' ' ? wide(' ', r[1], px) : 0), at, r[1], px, col.ink); e += n; }); return at;
  }
  function halves(a, b, p) { y = Math.max(half(a, M, y, p), half(b, M + HALF + 10, y, p)); }
  // what he costs each season, and what he's worth: a column for each of the seven
  function years(q) {
    var L = all(q, 'li').slice(1), kw = 56, w = (IN - kw) / 7, H = 74, foot; head(q.querySelector('h3')); y += 12; foot = y + H;
    L.forEach(function (li, i) {
      var x = M + kw + i * w + 2, n = w - 4, g = li.className === 'g', bar = li.querySelector('.yb i'), u = li.querySelector('.yb u'), em = li.querySelector('.yb em'), h = bar && Math.max(1.5, parseFloat(bar.style.height) / 100 * H);
      box(x, foot - H, n, H, 5, '', col.line2); if (bar) box(x + 3, foot - h, n - 6, h, 4, g ? '' : col.accent, g ? col.accent : '', [3, 2.5]);
      if (u) { var uy = foot - parseFloat(u.style.bottom) / 100 * H - 1.5; box(x - 2.5, uy - 1.5, n + 5, 6, 3, col.bg); box(x - 1, uy, n + 2, 3, 1.5, col.ink); }   // (a rim, as on the card: in some schemes the bar is as dark as the line)
      if (em) { var t = txt(em), ew = wide(t, 700, 10) + 8; box(x + n / 2 - ew / 2, foot - 19, ew, 15, 5, col.card2); say(t, x + n / 2, foot - 8, 700, 10, col.ink2, 'c'); }
      say(txt(li.querySelector('b')), x + n / 2, foot + 16, 700, 11.5, g || li.className === 'no' ? col.muted : col.ink, 'c'); say(txt(li.querySelector('.yw')).replace(/^worth\s*/, ''), x + n / 2, foot + 32, 400, 11.5, col.ink2, 'c'); say(txt(li.querySelector('small')), x + n / 2, foot + 47, 500, 10.5, col.muted, 'c');
    });
    box(M, foot + 7.5, 9, 9, 3, col.accent); say('costs', M + 14, foot + 16, 500, 11.5, col.muted); box(M, foot + 26.5, 9, 3, 1.5, col.ink); say('worth', M + 14, foot + 32, 500, 11.5, col.muted); y = foot + 47;
    var k = q.querySelector('p.cp-key'); if (k) { y += 19; box(M, y - 9, 9, 9, 3, '', col.accent, [2, 2]); say(txt(k), M + 14, y, 500, 11.5, col.muted); }
  }
  // no contract: what he'd cost, and what he's worth
  function cost(q) {
    rule(14); y += 26; say(txt(q.querySelector('h3')), M, y, 700, size(txt(q.querySelector('h3')), 700, 20, IN), col.ink); y += 19; para(txt(q.querySelector('p')), M, 500, 12, col.muted, IN, 17); y += 4;
    all(q, 'section > div').forEach(function (d) { var i = d.querySelector('i i'), n = parseFloat(i.style.width) / 100 * 190; say(txt(d.querySelector('span')), M, y + 13, 400, 13, col.ink2); box(M + 84, y, 190, 18, 4, col.line2); box(M + 84, y, Math.max(3, n), 18, 4, i.className ? col.accent : col.muted); say(txt(d.querySelector('b')), W - M, y + 14, 700, 15, col.ink, 'r'); y += 27; }); y -= 8;
  }
  // numbers four in a line
  function four(q) { var L = all(q, 'dl > div'); L.forEach(function (c, i) { var x = M + (i % 4) * (IN + 10) / 4, at = y + Math.floor(i / 4) * 41; say(txt(c.querySelector('dt')), x, at + 20, 500, 12, col.muted); say(txt(c.querySelector('dd')), x, at + 40, 700, 18, col.ink); }); y += Math.ceil(L.length / 4) * 41 + 3; }
  function bars(q) {
    head(q.querySelector('h3')); y += 7;
    all(q, '.cl-bars > div').forEach(function (d) { var s = d.children, i = s[2].firstChild, x = M + 100, n = 196; y += 21; say(txt(s[0]), M, y, 400, 13, col.ink); say(txt(s[1]), M + 88, y, 700, 13, col.ink, 'r'); box(x, y - 9.5, n, 10, 5, col.line2); box(x, y - 9.5, Math.max(4, parseFloat(i.style.width) / 100 * n), 10, 5, { hi: col.good, lo: col.bad }[i.className] || col.warn); say(txt(s[3]), W - M, y, 400, 13, col.ink, 'r'); });
    y += 21; para(txt(q.querySelector('p')), M, 400, 11.5, col.muted, IN, 16); y -= 14;
  }
  function table(q) {
    head(q.querySelector('h3')); var n = q.querySelector('tr').children.length, at = function (i) { return i < 2 ? M + i * 62 : W - M - (n - 1 - i) * 50; };
    all(q, 'tr').forEach(function (tr) { var h = tr.parentNode.tagName === 'THEAD'; y += 21; [].forEach.call(tr.children, function (c, i) { say(txt(c), at(i), y, h ? 600 : 400, 13, h ? col.muted : col.ink, i < 2 ? '' : 'r'); }); if (tr.nextElementSibling || h) { var r = y + 6; ops.push(function (g) { g.fillStyle = col.line2; g.fillRect(M, r, IN, 1); }); } });
  }

  // his card as a canvas; .words: every text on it, and where; .top: how high the stripes are (for the check)
  DP.cardPicture = function (p) {
    var X = DP.cardKit(p), S = X[1], keys = DP.CARD_STARTS[0][3], o = { parts: keys, faces: true }, of = {};
    DP.CARD_PARTS.forEach(function (k) { of[k[0]] = function () { var t = document.createElement('template'); t.innerHTML = k[4](p, X[0], S, o) || ''; return t.content.firstChild ? t.content : null; }; });
    ctx = document.createElement('canvas').getContext('2d'); ops = []; words = []; face = getComputedStyle(document.body).fontFamily; col = colors();
    top(p); y += 12;
    var q, L, hurt = document.createElement('template'); hurt.innerHTML = X[0].inj || ''; if (hurt.content.firstChild) { y += 17; say('Injury', M, y, 500, 12, col.muted); q = hurt.content.querySelector('.faint'); var src = txt(q); if (q) q.remove(); q = hurt.content.querySelector('.badge'); var st = txt(q); if (q) q.remove();
      var tx = say(st, M + 72, y, 700, 13, col.bad) + 5; L = rows(txt(hurt.content), 500, 13, W - M - tx); L.forEach(function (l, i) { if (i) y += 18; say(l, tx, y, 500, 13, col.ink2); }); if (src) { y += 16; say(src, M + 72, y, 500, 11.5, col.muted); } y += 12; }
    halves(of.team().firstChild, of.contract().firstChild, p); y += 10; halves(of.dv().firstChild, of.war().firstChild, p);
    q = of.years(); if (q) years(q); else if ((q = of.cost())) cost(q);
    var b = of.bars(), t = of.tot(); if (b) { if (t) { rule(14); four(t); } bars(b); } else { q = of.season(); head(q.querySelector('h3')); if (q.querySelector('dl')) four(q); else { y += 20; para(txt(q.querySelector('p')), M, 400, 13, col.ink2, IN, 18); y -= 14; } }
    if ((q = of.past())) table(q);
    // the small print: the site and the day
    rule(14); y += 19; say(((DP.meta.alerts || {}).siteUrl || 'Dynasty Puck HQ').replace(/^https?:\/\/|\/$/g, ''), M, y, 500, 11, col.muted); say(DP.E.now().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' }), W - M, y, 500, 11, col.muted, 'r'); y += 14;
    var cv = document.createElement('canvas'), g = cv.getContext('2d'), k = OUT / W; cv.width = OUT; cv.height = Math.round(y * k); g.scale(k, k); g.fillStyle = col.bg; g.fillRect(0, 0, W, y + 1); ops.forEach(function (f) { f(g); });
    cv.words = words; cv.top = tall; ctx = ops = words = col = null; return cv;
  };

  // the button beside "Copy for the chat"; '' where the browser can't make a picture
  DP.picBtn = function (p, label) { return DP.canDraw() ? '<button type="button" class="btn sm" data-cardpic="' + U.esc(p.id) + '">' + DP.ui.icon('image') + label + '</button>' : ''; };
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-cardpic]'), p = b && DP.E.byId[b.dataset.cardpic]; if (!p) return;
    var go = function () { DP.shareCard({ title: p.n, draw: function () { return DP.cardPicture(p); }, chat: DP.chat.player(p) }, 'dynasty-puck-' + p.n.normalize('NFD').replace(/[^A-Za-z0-9 -]/g, '').trim().replace(/ +/g, '-').toLowerCase() + '.png'); };
    if (!(DP.waitParts && DP.waitParts(['more'], go))) go();   // (the seasons before this one come a second after the first page)
  });
})();
