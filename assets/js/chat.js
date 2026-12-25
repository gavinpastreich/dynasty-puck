/* Dynasty Puck HQ - the same thing as a few clean lines of text for the group chat: a matchup, a lineup, a trade or a
   player. Every picture made by share.js can be copied as text too. Nothing is sent: the text goes to the clipboard.
     DP.chat.player(p)  DP.chat.lineup(team, lu, wi, how)  DP.chat.matchup(o)  DP.chat.trade(teams, moves)
     DP.chat.card(spec)   a picture's own rows as text (share.js)
     DP.chat.btn(kind, arg, label, cls, full)   (full: its whole name when the label is one of many "Copy") a button that copies; pages hand in the text with DP.chat.make[kind] */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, esc = U.esc;
  var day = function (s) { return U.date(new Date(s + 'T12:00:00Z')).replace(/,.*/, ''); };
  function week(wi) { var w = DP.E.weeks[wi]; return U.wk(w) + (w.end ? ' (' + day(w.start) + ' – ' + day(w.end) + ')' : ''); }
  // a link that works for whoever gets it: this site's own address, or the league site when opened from a file
  // (a chat reads *…* as bold: U.noStars)
  function link(hash) { return (/^https?:/.test(location.protocol) ? location.href.split('#')[0] : (DP.meta.alerts || {}).siteUrl || '') + U.noStars(hash); }
  function pos(p) { return p.fd ? 'F/D' : p.pos; }
  function nhl(p) { return p.nt || p.t || ''; }
  // the last season of the current deal, from the same cap hits as the player page
  function thru(p) { if (!p.gm || !p.cy || p.ct === 'MNR') return ''; var i = p.cy.map(function (x) { return typeof x === 'number'; }).lastIndexOf(true); return i > 0 ? ' through ' + DP.sy(i) : i === 0 ? ', last season of the deal' : ''; }
  function hurt(p) { var w = DP.ui.injWord(p); return w ? ' (' + w + ')' : ''; }
  function deal(p) { return p.ct + (p.ct === 'MNR' ? '' : ' ' + U.sal(p.sal26)) + thru(p); }

  var K = DP.chat = { link: link, week: week, make: {} };

  K.player = function (p) {
    var S = DP.seasonLine(p), r = DP.dvRankText(p) || DP.dvAfter(p), c = S ? null : DP.clubNow(p), out = [p.n + ', ' + [pos(p), nhl(p), p.age ? 'age ' + Math.floor(U.ageNow(p)) : ''].filter(Boolean).join(', ') + hurt(p)];
    out.push(p.gm ? U.teamName(p.gm) + ', ' + deal(p) : p.wv ? 'On waivers' : 'Free agent');
    if (S) out.push(DP.sy(0) + ': ' + S.map(function (x) { return x[1] + ' ' + x[0]; }).join(', '));
    // no NHL games: his season where he plays, as on his card (it said nothing of it)
    if (c) out.push(DP.sy(0) + ', ' + c[2] + ' (' + c[1] + '): ' + (p.G ? [[c[3], 'GP'], [c[4], 'W'], [c[5] ? c[5].toFixed(2) : '–', 'GAA'], [c[6] ? U.rate(c[6]) : '–', 'SV%'], [c[7], 'SO']] : [[c[3], 'GP'], [c[4], 'G'], [c[5], 'A'], [c[6], 'P'], [c[7], 'PIM']]).map(function (x) { return x.join(' '); }).join(', '));
    if (typeof p.DV === 'number') out.push('Dynasty value ' + U.fmt(p.DV, 1) + (r ? ' (' + r + ')' : ''));
    out.push(link('#/player/' + encodeURIComponent(p.id)));
    return out.join('\n');
  };

  // lu: { F, D, G, bench? } of { p }; how: one line on what this lineup is
  K.lineup = function (team, lu, wi, how) {
    var E = DP.E, one = function (x) { return x.p.n + ' ' + (E.games(x.p, wi).N || 0); }, out = [U.teamName(team) + ', ' + week(wi)];
    if (how) out.push(how + '. The number is NHL games that week.');
    [['F', lu.F], ['D', lu.D], ['G', lu.G], ['Bench', lu.bench]].forEach(function (x) { if (x[1] && x[1].length) out.push(x[0] + ': ' + x[1].map(one).join(', ')); });
    return out.join('\n');
  };

  // o: { w, a, b, mc: { win, tie, loss }, pr, how, hash }
  K.matchup = function (o) {
    var E = DP.E, na = U.teamName(o.a), nb = U.teamName(o.b), mine = [], close = [], theirs = [];
    o.pr.forEach(function (x, c) { var p = x.w + x.t / 2; (p >= 0.6 ? mine : p > 0.4 ? close : theirs).push(E.CATS[c].l); });
    var out = [week(o.w - 1) + ': ' + na + ' vs ' + nb, na + ' ' + U.odds(o.mc.win) + ', ' + nb + ' ' + U.odds(o.mc.loss) + ', level ' + U.odds(o.mc.tie)];
    if (mine.length) out.push(na + ' ahead: ' + mine.join(', '));
    if (close.length) out.push('Up for grabs: ' + close.join(', '));
    if (theirs.length) out.push(nb + ' ahead: ' + theirs.join(', '));
    out.push('Projected by Dynasty Puck HQ, ' + o.how, link(o.hash));
    return out.join('\n');
  };

  // moves as the Trade Machine has them: { from, to, asset: { kind: 'player' | 'pick' | 'cap', ... } }
  K.trade = function (teams, moves, url) {
    var E = DP.E, out = ['Trade idea'];
    teams.forEach(function (t) {
      var got = moves.filter(function (m) { return m.to === t; }); if (!got.length) return;
      out.push('', U.teamName(t) + ' gets' + (teams.length > 2 ? '' : ' from ' + U.teamName(teams[0] === t ? teams[1] : teams[0])) + ':');
      got.forEach(function (m) {
        var a = m.asset;
        out.push('- ' + (a.kind === 'player' ? a.p.n + ', ' + [pos(a.p), nhl(a.p)].filter(Boolean).join(', ') + hurt(a.p) + ', ' + deal(a.p)
          : a.kind === 'pick' ? a.pk.year + ' round ' + a.pk.round + ' pick' + (a.pk.orig === m.from ? '' : ' (' + U.poss(U.teamName(a.pk.orig)) + ')') + ', about #' + E.pickOverall(a.pk) + ' overall'
          : U.m(a.amt, 1) + ' of ' + DP.sy(0) + ' cap space') + (teams.length > 2 ? ' (from ' + U.teamName(m.from) + ')' : ''));
      });
    });
    out.push('', U.noStars(url || link(location.hash)));
    return out.join('\n');
  };

  // a picture's rows as text
  K.card = function (spec) {
    var out = [spec.title + (spec.sub ? ' · ' + spec.sub : '')];
    spec.rows.forEach(function (r) {
      if (r.kind === 'head') out.push('', r.text + ':');
      else if (r.kind === 'game') out.push(U.teamName(r.a) + ' ' + r.sa + '–' + r.sb + ' ' + U.teamName(r.b) + (r.note ? ' (' + r.note + ')' : ''));
      else if (r.kind === 'lead' || r.kind === 'item') out.push(r.top + ': ' + r.text + (r.sub ? '. ' + r.sub : ''));
      else if (r.kind === 'nums') out.push(r.list.map(function (x) { return x[0] + ' ' + x[1].charAt(0).toLowerCase() + x[1].slice(1); }).join(', '));
      else if (r.kind === 'bars') r.list.forEach(function (x) { out.push(U.teamName(x.t) + ': ' + x.s); });
      else if (r.kind === 'path') out.push(r.title + ': ' + r.list.map(function (x) { return U.ord(x.p); }).join(', '));
      else out.push(r.text + (r.right ? ': ' + r.right : ''));
    });
    var f = spec.link ? link(spec.link) : spec.foot || link('');
    return out.concat('', /^https?:/.test(f) ? f : link('')).join('\n');
  };

  K.copy = function (text) { U.copy(text, 'Copied. Paste it in the group chat.'); };
  K.btn = function (kind, arg, label, cls, full) { return '<button type="button" class="btn' + (cls === undefined ? ' sm' : cls) + '" data-chat="' + esc(kind + ':' + arg) + '"' + (full ? ' aria-label="' + esc(full) + '"' : '') + '>' + DP.ui.icon('copy') + esc(label || 'Copy for the chat') + '</button>'; };
  K.make.player = function (id) { var p = DP.E.byId[id]; return p ? K.player(p) : ''; };
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-chat]'); if (!b) return;
    var i = b.dataset.chat.indexOf(':'), f = K.make[b.dataset.chat.slice(0, i)], t = f && f(b.dataset.chat.slice(i + 1));
    if (t) K.copy(t);
  });
})();
