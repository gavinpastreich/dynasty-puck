/* Dynasty Puck HQ - share a recap, a scoreboard or a trade as a picture for the group chat. Drawn on a canvas in the
   browser (no library, nothing uploaded): a preview opens with Download and, on phones, Share. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, esc = U.esc;
  var W = 1080, PAD = 56, FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function badge(ctx, code, x, y, s) {
    var own = window.Path2D && U.badgeOf(code); if (own) { window.BADGE.paint(ctx, own, x, y, s, s <= 50); return; }   // (a team's own badge: badge.js)
    ctx.fillStyle = U.teamColor(code); rr(ctx, x, y, s, s, s * 0.26); ctx.fill();
    var ab = U.teamAbbr(code); ctx.fillStyle = '#fff'; ctx.font = '800 ' + Math.round(s * (ab.length > 2 ? 0.34 : 0.42)) + 'px ' + FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(ab, x + s / 2, y + s / 2 + 1); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }
  function fit(ctx, text, max) { text = String(text); if (ctx.measureText(text).width <= max) return text; while (text.length > 1 && ctx.measureText(text + '…').width > max) text = text.slice(0, -1); return text + '…'; }
  // spec: { title, sub, accent, rows: [{ kind: 'head', text } | { kind: 'game', a, b, sa, sb, win, note } | { kind: 'team', t, text, right } | { kind: 'text', text, muted }], foot }
  // and, for the season review: { kind: 'lead', t, top, text, sub } (the card's big line), { kind: 'nums', per, list: [[number, label]] },
  // { kind: 'item', t, top, text, sub }, { kind: 'bars', list: [{ t, v, s }] } (from 0, both ways), { kind: 'path', list: [{ n, p, r }], of, line, title }
  function wrap(ctx, text, max) { // words onto lines no wider than max
    var out = [], line = '';
    String(text).split(/\s+/).forEach(function (w) { var t = line ? line + ' ' + w : w; if (line && ctx.measureText(t).width > max) { out.push(line); line = w; } else line = t; });
    if (line) out.push(line);
    return out;
  }
  // the review's rows: how tall each is (its lines are wrapped here), and how it is drawn from y down
  function font(ctx, w, px, col) { ctx.font = w + ' ' + px + 'px ' + FONT; if (col) ctx.fillStyle = col; }
  function lines(ctx, w, px, text, max, most) { font(ctx, w, px); var L = wrap(ctx, text || '', max); if (L.length > most) { L = L.slice(0, most); L[most - 1] = fit(ctx, L[most - 1] + ' …', max); } return L; }
  function put(ctx, L, x, y, lh) { L.forEach(function (l, i) { ctx.fillText(l, x, y + i * lh); }); return y + L.length * lh; }
  var IN = W - 2 * PAD, TALL = {
    lead: function (r, c) { r._a = lines(c, 800, 58, r.text, IN - 124, 3); r._b = lines(c, 400, 29, r.sub, IN, 4); return 62 + Math.max(96, 34 + r._a.length * 64) + r._b.length * 40; },
    nums: function (r) { return 24 + Math.ceil(r.list.length / (r.per || 2)) * 132; },
    item: function (r, c) { r._x = r.t ? 72 : 0; r._a = lines(c, 700, 33, r.text, IN - r._x, 3); r._b = lines(c, 400, 26, r.sub, IN - r._x, 6); return 56 + r._a.length * 42 + r._b.length * 36; },
    bars: function (r) { return 26 + r.list.length * 46; },
    path: function () { return 356; }
  };
  var DRAW = {
    lead: function (ctx, r, y) {
      badge(ctx, r.t, PAD, y + 34, 96); font(ctx, 700, 25, '#8b949e'); ctx.fillText(r.top, PAD + 124, y + 56);
      font(ctx, 800, 58, '#e6edf3'); var e = put(ctx, r._a, PAD + 124, y + 116, 64) - 64; font(ctx, 400, 29, '#b1bac4'); put(ctx, r._b, PAD, Math.max(y + 130, e) + 52, 40);
    },
    nums: function (ctx, r, y) {
      var per = r.per || 2, w = (IN - (per - 1) * 16) / per;
      r.list.forEach(function (x, i) {
        var a = PAD + (i % per) * (w + 16), b = y + 24 + Math.floor(i / per) * 132, v = typeof x[0] === 'number' ? U.fmt(x[0]) : x[0], px = 48;
        ctx.fillStyle = 'rgba(255,255,255,0.055)'; rr(ctx, a, b, w, 116, 16); ctx.fill();
        font(ctx, 800, px, '#e6edf3'); while (px > 30 && ctx.measureText(v).width > w - 36) font(ctx, 800, --px);
        ctx.fillText(v, a + 18, b + 56); font(ctx, 400, 23, '#b1bac4'); var L = lines(ctx, 400, 23, x[1], w - 30, 2); if (L.length > 1) L = lines(ctx, 400, 20, x[1], w - 30, 2);
        put(ctx, L, a + 18, b + (L.length > 1 ? 82 : 92), 23);
      });
    },
    item: function (ctx, r, y) {
      if (r.t) badge(ctx, r.t, PAD, y + 26, 50);
      var x = PAD + r._x; font(ctx, 700, 23, '#8b949e'); ctx.fillText(r.top, x, y + 36);
      font(ctx, 700, 33, '#e6edf3'); var e = put(ctx, r._a, x, y + 76, 42); font(ctx, 400, 26, '#b1bac4'); put(ctx, r._b, x, e - 4, 36);
    },
    bars: function (ctx, r, y) {
      var mx = Math.max.apply(null, r.list.map(function (x) { return Math.abs(x.v); })) || 1, x0 = PAD + 660, half = 210;
      r.list.forEach(function (x, i) {
        var t = y + 26 + i * 46, w = Math.max(2, Math.abs(x.v) / mx * half), up = x.v >= 0;
        badge(ctx, x.t, PAD, t, 34); ctx.textBaseline = 'middle'; font(ctx, 400, 26, '#e6edf3'); ctx.fillText(fit(ctx, U.teamName(x.t), 310), PAD + 48, t + 18);
        ctx.fillStyle = up ? '#3987e5' : '#e66767'; ctx.fillRect(up ? x0 : x0 - w, t + 6, w, 24);
        font(ctx, 700, 23, '#b1bac4'); ctx.textAlign = up ? 'left' : 'right'; ctx.fillText(x.s, up ? x0 + w + 10 : x0 - w - 10, t + 18); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      });
      ctx.fillStyle = '#484f58'; ctx.fillRect(x0 - 1, y + 22, 2, r.list.length * 46 - 4);
    },
    path: function (ctx, r, y) {
      var n = r.list.length, L = PAD + 66, R = W - PAD - 14, T = y + 84, B = y + 300, px = function (i) { return L + i / Math.max(1, n - 1) * (R - L); }, py = function (p) { return T + (p - 1) / (r.of - 1) * (B - T); }, hue = U.hue('green red').split(' '), col = { W: { green: '#3fb950', blue: '#35bdf2', teal: '#2fe6cf' }[hue[0]], L: hue[1] === 'orange' ? '#f07b28' : '#ff6b63', T: '#868f9b' };
      font(ctx, 700, 23, '#8b949e'); ctx.fillText(r.title, PAD, y + 44);
      [1, r.line, r.of].forEach(function (p) { ctx.strokeStyle = '#30363d'; ctx.lineWidth = 2; ctx.setLineDash(p === r.line ? [12, 10] : []); ctx.beginPath(); ctx.moveTo(L, py(p)); ctx.lineTo(R, py(p)); ctx.stroke(); font(ctx, 400, 22, '#8b949e'); ctx.textAlign = 'right'; ctx.fillText(U.ord(p), L - 14, py(p) + 8); ctx.textAlign = 'left'; });
      ctx.setLineDash([]); ctx.strokeStyle = '#b1bac4'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.beginPath(); r.list.forEach(function (x, i) { ctx[i ? 'lineTo' : 'moveTo'](px(i), py(x.p)); }); ctx.stroke();
      r.list.forEach(function (x, i) { ctx.fillStyle = col[x.r]; ctx.beginPath(); ctx.arc(px(i), py(x.p), n > 18 ? 9 : 12, 0, 7); ctx.fill(); });
      font(ctx, 400, 21, '#8b949e'); ctx.fillText('Week ' + r.list[0].n, L, y + 342); ctx.textAlign = 'right'; ctx.fillText('Week ' + r.list[n - 1].n, R, y + 342);
      ctx.textAlign = 'center'; ctx.fillText(U.hue('green') + ' won, ' + U.hue('red') + ' lost; dashed: the last playoff place', (L + R) / 2, y + 342); ctx.textAlign = 'left';
    }
  };
  DP.draw = { rr: rr, badge: badge, wrap: wrap };   // (card-picture.js draws with them too)
  // can this browser make a picture at all? Some block it, or hand out noise instead of what was drawn (Firefox with "resist fingerprinting"): no button there
  var able = null;
  DP.canDraw = function () {
    if (able === null) try { var c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 4; x.fillStyle = '#c81e5a'; x.fillRect(0, 0, 4, 4); var d = x.getImageData(1, 1, 1, 1).data; able = d[0] === 200 && d[1] === 30 && d[2] === 90 && /^data:image\/png/.test(c.toDataURL('image/png')); } catch (e) { able = false; }
    return able;
  };
  // a team's name beside the score: how wide it may be, and whether the small line under the score reaches below it ("1 tied · Beginner's Luck
  // 69% to win" lay against Kalamazoo Kangaroo): then the names stand on the score's own line, in the whole picture
  function nameRoom(ctx, r) { ctx.font = '800 34px ' + FONT; return Math.min(340, W / 2 - PAD - 56 - 16 - ctx.measureText(r.sa + ' – ' + r.sb).width / 2); }
  function under(ctx, r) {
    if (r.kind !== 'game' || !r.note) return false; var room = nameRoom(ctx, r); ctx.font = '700 29px ' + FONT; var n = Math.min(room, Math.max(ctx.measureText(U.teamName(r.a)).width, ctx.measureText(U.teamName(r.b)).width));
    ctx.font = '400 19px ' + FONT; return PAD + 56 + n + 12 > W / 2 - ctx.measureText(r.note).width / 2;
  }
  DP.drawCard = function (spec) {
    var H = { head: 66, game: 74, team: 60, text: 40 }, h = PAD + 118 + (spec.sub ? 34 : 0);
    var mctx = document.createElement('canvas').getContext('2d'); mctx.font = '400 27px ' + FONT;
    spec.rows.forEach(function (r) { if (r.kind === 'text') r._lines = wrap(mctx, r.text, W - 2 * PAD).slice(0, 3); });
    spec.rows.forEach(function (r) { h += r.kind === 'text' ? 40 * r._lines.length + 6 : TALL[r.kind] ? (r._h = TALL[r.kind](r, mctx)) : H[r.kind] || 44; });
    h += 96; var up = spec.rows.some(function (r) { return under(mctx, r); });
    var cv = document.createElement('canvas'); cv.width = W; cv.height = h;
    var ctx = cv.getContext('2d'), acc = spec.accent || '#f0883e';
    var g = ctx.createLinearGradient(0, 0, W, h); g.addColorStop(0, '#161b22'); g.addColorStop(1, '#0d1117');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, h);
    var g2 = ctx.createLinearGradient(0, 0, W, 0); g2.addColorStop(0, acc); g2.addColorStop(1, '#a371f7');
    ctx.fillStyle = g2; ctx.fillRect(0, 0, W, 10);
    var y = PAD + 30;
    ctx.fillStyle = '#8b949e'; ctx.font = '700 24px ' + FONT; ctx.fillText('DYNASTY PUCK HQ', PAD, y);
    y += 56; ctx.fillStyle = '#e6edf3'; ctx.font = '800 50px ' + FONT; ctx.fillText(fit(ctx, spec.title, W - 2 * PAD), PAD, y);
    if (spec.sub) { y += 40; ctx.fillStyle = '#b1bac4'; ctx.font = '400 27px ' + FONT; ctx.fillText(fit(ctx, spec.sub, W - 2 * PAD), PAD, y); }
    y += 32;
    spec.rows.forEach(function (r) {
      if (DRAW[r.kind]) { DRAW[r.kind](ctx, r, y); y += r._h; return; }
      if (r.kind === 'head') {
        y += 50; ctx.fillStyle = acc; ctx.font = '700 25px ' + FONT; ctx.fillText(String(r.text).toUpperCase(), PAD, y); y += 16; return;
      }
      if (r.kind === 'game') {
        var top = y + 8; ctx.fillStyle = 'rgba(255,255,255,0.045)'; rr(ctx, PAD - 12, top, W - 2 * PAD + 24, 62, 14); ctx.fill();
        var mid = top + 31, s = 40;
        badge(ctx, r.a, PAD, mid - s / 2, s); badge(ctx, r.b, W - PAD - s, mid - s / 2, s);
        var at = mid - (up && r.note ? 8 : 0), room = nameRoom(ctx, r); ctx.font = (r.win === r.a ? '700 ' : '400 ') + '29px ' + FONT; ctx.fillStyle = r.win === r.a ? '#e6edf3' : '#b1bac4'; ctx.textBaseline = 'middle';
        ctx.fillText(fit(ctx, U.teamName(r.a), room), PAD + s + 16, at);
        ctx.font = (r.win === r.b ? '700 ' : '400 ') + '29px ' + FONT; ctx.fillStyle = r.win === r.b ? '#e6edf3' : '#b1bac4'; ctx.textAlign = 'right';
        ctx.fillText(fit(ctx, U.teamName(r.b), room), W - PAD - s - 16, at);
        ctx.textAlign = 'center'; ctx.font = '800 34px ' + FONT; ctx.fillStyle = '#e6edf3'; ctx.fillText(r.sa + ' – ' + r.sb, W / 2, mid - (r.note ? 7 : 0));
        if (r.note) { ctx.font = '400 19px ' + FONT; ctx.fillStyle = '#8b949e'; ctx.fillText(r.note, W / 2, mid + 21); }
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        y += H.game; return;
      }
      if (r.kind === 'team') {
        var m2 = y + 30; badge(ctx, r.t, PAD, m2 - 18, 36);
        ctx.textBaseline = 'middle'; ctx.font = '400 28px ' + FONT; ctx.fillStyle = '#e6edf3'; ctx.fillText(fit(ctx, r.text, W - 2 * PAD - 230), PAD + 52, m2);
        if (r.right) { ctx.textAlign = 'right'; ctx.font = '700 28px ' + FONT; ctx.fillStyle = r.rightColor || '#e6edf3'; ctx.fillText(r.right, W - PAD, m2); ctx.textAlign = 'left'; }
        ctx.textBaseline = 'alphabetic'; y += H.team; return;
      }
      ctx.font = '400 27px ' + FONT; ctx.fillStyle = r.muted ? '#8b949e' : '#e6edf3';
      r._lines.forEach(function (ln, i) { y += 40; ctx.fillText(i === 2 && r._lines.length === 3 ? fit(ctx, ln, W - 2 * PAD) : ln, PAD + (i && !r.flat ? 22 : 0), y - 10); });
      y += 6;
    });
    ctx.fillStyle = '#6e7681'; ctx.font = '400 21px ' + FONT;
    ctx.fillText(fit(ctx, spec.foot || ((DP.meta.alerts || {}).siteUrl || 'Dynasty Puck HQ'), W - 2 * PAD), PAD, h - 40);
    return cv;
  };
  // preview in a card, then Download (and Share where the phone supports sharing files). spec.draw: a picture of its own instead of rows (card-picture.js):
  // it is tall, so it is shown whole above the buttons
  DP.shareCard = function (spec, filename) {
    var cv;
    try { cv = spec.draw ? spec.draw() : DP.drawCard(spec); } catch (e) { U.toast('Couldn\'t draw the picture on this browser'); return; }
    var url = cv.toDataURL('image/png'), canFiles = !!(navigator.canShare && window.File);
    var body = DP.ui.modal('<h2>' + esc(spec.title) + '</h2><p class="small muted">A picture for the group chat. Nothing is uploaded: it\'s drawn here in your browser.</p>' +
      '<img src="' + url + '" alt="' + esc(spec.title) + '" style="' + (spec.draw ? 'max-width:100%;max-height:max(300px, calc(100vh - 270px))' : 'width:100%;max-width:540px') + ';border-radius:12px;border:1px solid var(--line);display:block;margin:10px 0">' +
      '<div class="controls"><a class="btn primary" download="' + esc(filename) + '" href="' + url + '">' + DP.ui.icon('download') + 'Download PNG</a>' + (canFiles ? '<button class="btn" id="sh-share">' + DP.ui.icon('swap') + 'Share</button>' : '') +
      '<button type="button" class="btn" id="sh-text">' + DP.ui.icon('copy') + 'Copy as text</button></div>');
    U.qs('#sh-text', body).addEventListener('click', function () { DP.chat.copy(spec.chat || DP.chat.card(spec)); });
    var sb = U.qs('#sh-share', body);
    if (sb) sb.addEventListener('click', function () {
      cv.toBlob(function (b) {
        var f = new File([b], filename, { type: 'image/png' });
        if (navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: spec.title }).catch(function () {});
        else U.toast('Sharing pictures isn\'t supported here: use Download');
      }, 'image/png');
    });
  };
})();
