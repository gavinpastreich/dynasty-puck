/* Dynasty Puck HQ - a player in short, for every page: photo, season line, injury, dynasty rank, next games, the compare list.
   His page and card are in player-page.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};

  var SKL = ['GP', 'Pt-D', 'G', 'A', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor'];
  var GKL = ['GP', 'W', 'GAA', 'SV%', 'SHO'];
  DP.lineCats = { F: SKL, G: GKL };

  // NHL.com headshot (assets.nhle.com). Small ones (lists) are round avatars; a player with no NHL id gets his initials.
  // no photo of him: the NHL's blank silhouette; not that either (offline): his initials, not a broken picture
  DP.noImg = function (im, fb, init) {
    if (!im.dataset.f) { im.dataset.f = '1'; im.src = fb; return; }
    im.onerror = null; var av = im.parentNode, d;
    if (av && av.classList.contains('av')) { av.classList.add('noimg'); av.textContent = init; return; }
    d = document.createElement('div'); d.className = 'noimg'; d.style.cssText = im.style.cssText; d.textContent = init; im.replaceWith(d);
  };
  DP.initials = function (n) { return n.split(' ').map(function (w) { return w[0]; }).join('').replace(/[^A-Za-zÀ-ž]/g, '').slice(0, 2); };
  // Settings, Player pictures: 'i' = initials everywhere (nothing is fetched), 'n' = names only in lists
  DP.headshot = function (p, size) {
    var team = p.nt || p.t, s = size || 92, small = s <= 40, pics = document.documentElement.dataset.pics;
    if (pics === 'n' && small) return '';
    var init = esc(DP.initials(p.n));
    if (pics || !p.nhl) return small ? '<span class="av noimg" style="width:' + s + 'px;height:' + s + 'px" aria-hidden="true">' + init + '</span>' : '<div class="noimg" style="width:' + s + 'px;height:' + s + 'px">' + init + '</div>';
    var src = 'https://assets.nhle.com/mugs/nhl/' + DP.meta.seasonId + '/' + encodeURIComponent(team || 'NHL') + '/' + p.nhl + '.png';
    var fb = 'https://assets.nhle.com/mugs/nhl/default-' + (p.pos === 'G' ? 'goalie' : 'skater') + '.png';
    var img = '<img loading="lazy" decoding="async" alt="' + (small ? '' : esc(p.n) + ' headshot') + '" src="' + src + '" width="' + s + '" height="' + s + '"' + (small ? '' : ' style="width:' + s + 'px;height:' + s + 'px"') + ' onerror="DP.noImg(this,\'' + fb + '\',\'' + init + '\')">';
    return small ? '<span class="av" style="width:' + s + 'px;height:' + s + 'px" aria-hidden="true">' + img + '</span>' : img;
  };

  // where a player's season ends up, category i of p26: what he has so far plus his projected games left at the
  // rest-of-season rates. The one projected season total every page shows: p.p26 is a whole season at those rates (its GP =
  // games so far + games left), so on its own it is neither his season total nor what is left (tools/test/check_proj.js).
  // GAA and SV%: the goals against, minutes and shots he has (p.sa = the NHL's shot count), plus the games left at his rates
  DP.finProj = function (p, i) {
    var t = p.p26 ? p.p26[i] : null, Y = p.ytd;
    if (t === null || t === undefined || !Y || i === 0 || !(p.p26[0] > 0)) return t;
    var left = Math.max(0, p.p26[0] - (Y[0] || 0));
    if (p.G && (i === 2 || i === 3)) {
      var sa = p.sa > 0 ? p.sa : Y[3] > 0 && Y[3] < 1 ? Y[2] * Y[0] / (1 - Y[3]) : 0, ga = Math.round(sa * (1 - Y[3]));
      var hrs = ga > 0 && Y[2] > 0 ? ga / Y[2] : Y[0] || 0;   // 60-minute games so far
      return i === 2 ? (ga + left * p.r.gaa) / Math.max(1e-9, hrs + left) : 1 - (ga + left * p.r.gaa) / Math.max(1e-9, sa + left * p.r.sa);
    }
    return (Y[i] || 0) + t / p.p26[0] * left;
  };
  // ---- shared with the quick view (quick.js), so its numbers are the player page's own
  // one category total as the player page shows it
  DP.catFmt = function (l, v) { return l === 'GAA' ? (v ? v.toFixed(2) : '–') : l === 'SV%' ? (v ? U.rate(v > 1 ? v / 1000 : v) : '–') : U.fmt(v, 0); };
  // this season so far, category by category: [[label, text], ...], null with no NHL games yet
  DP.seasonLine = function (p) {
    var Y = p.ytd, out = []; if (!Y) return null;
    (p.G ? GKL : SKL).forEach(function (l, i) {
      if (l === 'Pt-D' && !p.D && !p.fd) return;
      out.push([l, DP.catFmt(l, Y[i])]);
      if (l === 'A' && !p.G) out.push(['2G+A', U.fmt(2 * Y[2] + Y[3])]);
    });
    return out;
  };
  // the injury report's line for a player ('' when not on it)
  DP.injLine = function (p) {
    if (!p.inj) return '';
    var st = p.inj[4] ? 'Contract holdout' : /^(IR|OUT|DTD|day.to.day)$/i.test(p.inj[0]) ? '' : p.inj[0];   // the badge says IR, OUT or DTD already
    return '<div class="u-mts small pinj">' + ui.injBadge(p) + ' ' + esc([st && p.inj[1] ? st + ' (' + p.inj[1] + ')' : st || p.inj[1], p.inj[2]].filter(Boolean).join(' · ')) + ' <span class="faint">Daily Faceoff, ' + esc(U.date(new Date(p.inj[3] + 'T12:00:00Z'))) + '</span></div>';
  };
  // place in dynasty value among every player on the site, free agents included, and among the same position (as p.slot).
  // null for a value that shows as 0.0 or less: hundreds of players share it
  var dvr = null;
  DP.dvRank = function (p) {
    var E = DP.E;
    if (!dvr || dvr.v !== E.version) {
      dvr = { v: E.version, by: {} }; var n = {}, last = {}, all = 0, prev = null, at = 0;
      E.P.slice().sort(function (a, b) { return (b.DV || 0) - (a.DV || 0); }).forEach(function (q) {
        var d = q.DV || 0, L = last[q.slot] || (last[q.slot] = {}); all++; n[q.slot] = (n[q.slot] || 0) + 1;
        if (d !== prev) { at = all; prev = d; }
        if (d !== L.d) { L.d = d; L.at = n[q.slot]; }
        dvr.by[q.id] = { all: at, pos: L.at };
      });
    }
    return p.DV >= 0.05 ? dvr.by[p.id] || null : null;
  };
  DP.slotText = function (p) { return { F: 'forwards', D: 'defensemen', G: 'goalies' }[p.slot] || p.slot; };
  // under a dynasty value: his rank, and where the salary makes it negative, that it does (a new owner read a star's -11.0 as
  // "worthless"; it is his wins less what his cap money would buy)
  DP.dvAfter = function (p) { return p.gm && p.DV < 0 && p.sal26 > 1 && !DP.dvRank(p) ? 'wins over 7 seasons, less his ' + U.sal(p.sal26) + ' salary' : ''; };
  DP.dvRankText = function (p, end) { var r = DP.dvRank(p); return r ? U.ord(r.all) + ' overall, ' + U.ord(r.pos) + ' among ' + DP.slotText(p) + (end || '') : ''; };
  // href: the page behind the number; the whole tile is a link to it then. va: attributes for the number's box ('id="t-po"').
  // d: { h: … } is HTML
  function stat(l, v, d, title, href, va) {
    var t = href ? 'a' : 'div', b = href ? 'span' : 'div';
    return '<' + t + ' class="stat' + (href ? ' go" href="' + esc(href) : '') + '"' + (title ? ' title="' + esc(title) + '"' : '') + '><' + b + ' class="l">' + esc(l) + '</' + b + '><' + b + ' class="v"' + (va ? ' ' + va : '') + '>' + v + '</' + b + '><' + b + ' class="d">' + (d && d.h !== undefined ? d.h : esc(d || '')) + '</' + b + '></' + t + '>';
  }
  DP.statTile = stat;

  // his NHL team's games in the next 7 days (Eastern dates), back-to-backs marked
  // on no NHL roster now: the nightly snapshot of the 32 current rosters (p.nros, as of meta.nrosDate), then any NHL
  // roster move seen after it (data/nhlmoves.js). null when there's no snapshot to go by
  DP.offNhl = function (p) {
    var nd = DP.meta.nrosDate, off = !!p.nros, mv = DP.nhlmoves;
    if (!nd || !p.nhl) return null;
    if (mv && mv.ev) mv.ev.forEach(function (e) { if (e[1] === p.nhl && e[0] > nd) off = !e[5]; });
    return off;
  };
  // his club this season outside the NHL (the last such line on his NHL.com page; tournaments left out)
  DP.clubNow = function (p) {
    var sid = DP.meta.seasonId, c = null;
    (p.car || []).forEach(function (s) { if (s[0] === sid && s[1] !== 'NHL' && !/Champions HL|WJC|Hlinka|Prospects|Olympic|Spengler/i.test(s[1])) c = s; });
    return c;
  };
  // hurt or away too long to play this week: his club's games are then not his (a manager read "Next game vs CBJ, Saturday" on a player in an IR slot)
  DP.outNow = function (p) { var E = DP.E; return !!(p.inj && !E.seasonOver() && E.injuredOut(p, Math.max(0, E.nowWeek()))); };
  // how easy that day's opponent is for him: 1 = as usual, more is easier; null without a game
  DP.dayEase = function (p, d) {
    var od = DP.E.omDay && DP.E.omDay[p.nt26], m = od && od[d]; if (!m) return null;
    return p.G ? (DP.gOpp ? DP.gOpp(m) : 2 - m.GF) : (m.SOG + m.Hit + m.Blk + 2 * m.G) / 5;
  };
  DP.nextGames = function (p) {
    var E = DP.E, sc = p.nt26 && DP.nhl.sched[p.nt26]; if (!sc) return '';
    // a junior, college or AHL player: his NHL club's games aren't his (sixth HQ usability test: Chase Reid, at Michigan
    // State, listed Seattle's week)
    if (DP.offNhl(p)) {
      var cl = DP.clubNow(p);
      return '<div class="pc-next small"><span class="pct-k">' + ui.icon('plan') + ' Next 7 days</span><span class="muted">Not on ' + esc(U.poss(p.nt26)) + ' NHL roster' +
        (cl ? ': playing for ' + esc(cl[2]) + ' (' + esc(cl[1]) + ')' : '') + ', so no NHL games until a call-up.</span> <span class="faint" title="The NHL\'s current team rosters, checked nightly, and the roster moves seen since">(NHL rosters, ' + esc(U.date(new Date(DP.meta.nrosDate + 'T12:00:00Z'))) + ')</span></div>';
    }
    var today = E.dayIndex(E.now().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }));
    var g = sc.filter(function (r) { return r[0] >= today && r[0] < today + 7; });
    var day = function (d) { var t = new Date(E.seasonStart + d * 864e5); return t.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }) + ' ' + (t.getUTCMonth() + 1) + '/' + t.getUTCDate(); };
    var has = {}; sc.forEach(function (r) { has[r[0]] = 1; });
    // opponents vs his team's usual schedule (the multipliers the weekly projections use; Schedule Tools -> Opponents)
    var mix = DP.oppMix ? DP.oppMix(p.nt26, g.map(function (r) { return r[0]; })) : null;
    var oppTxt = !mix ? '' : '<div class="small pc-opp"><span class="pct-k">Opponents</span> vs his usual schedule: ' + (p.G
      ? 'shots faced ' + DP.oppPct(mix.SF, true) + ', goals against ' + DP.oppPct(mix.GF, true) + (DP.oppHasW && DP.oppHasW() ? ', wins ' + DP.oppPct(mix.W) : '')
      : 'shots ' + DP.oppPct(mix.SOG) + ', scoring ' + DP.oppPct(mix.G) + ', hits ' + DP.oppPct(mix.Hit) + ', blocks ' + DP.oppPct(mix.Blk)) +
      ' · <a href="' + U.hash('schedule', null, { tab: 'opp' }) + '">all teams</a></div>';
    return '<div class="pc-next small"><span class="pct-k">' + ui.icon('plan') + ' Next 7 days</span>' + (g.length ? g.map(function (r) {
      var o = DP.dayEase(p, r[0]), tag = o === null || Math.abs(o - 1) < 0.03 ? '' : o > 1 ? ' <span class="good" title="Soft matchup for him">▲</span>' : ' <span class="bad" title="Tough matchup for him">▼</span>';
      return '<span class="pc-g' + (has[r[0] - 1] ? ' b2b' : '') + '" title="' + (has[r[0] - 1] ? 'Second night of a back-to-back' : '') + '">' + esc(day(r[0])) + ' ' + (r[2] ? 'vs' : '@') + ' <b>' + esc(r[1]) + '</b>' + tag + (has[r[0] - 1] ? ' <span class="faint">B2B</span>' : '') + '</span>';
    }).join('') + (DP.outNow(p) ? '<span class="muted">(his club\'s games: he\'s out for now)</span>' : '') : '<span class="muted">no games</span>') + wkGames(sc) + '</div>' + oppTxt;
  };
  // the fantasy week being planned (the next lock) can straddle "the next 7 days" (on a Sunday it starts tomorrow)
  function wkGames(sc) {
    var E = DP.E, wi = DP.planWeek ? DP.planWeek() - 1 : -1, w = E.weeks[wi]; if (!w || !w.start || !w.end || E.seasonOver()) return '';
    var a = E.dayIndex(w.start), b = E.dayIndex(w.end), n = sc.filter(function (r) { return r[0] >= a && r[0] <= b; }).length;
    var md = function (iso) { var t = new Date(iso + 'T12:00:00Z'); return (t.getUTCMonth() + 1) + '/' + t.getUTCDate(); };
    return ' <span class="faint" title="Games in the fantasy week being planned (the next lineup lock)">' + U.wk(w, 'sh') + ' (' + md(w.start) + '–' + md(w.end) + '): <b>' + n + '</b> game' + (n === 1 ? '' : 's') + '</span>';
  }
  // the card (player-page.js) before its code has come: once it has, that one is here instead
  DP.openPlayer = function (id) { if (!(DP.waitParts && DP.waitParts(['rest', 'more'], function () { DP.openPlayer(id); }))) DP.go('player', id); };

  // compare list (shared with the Compare page)
  DP.cmp = [].concat(U.store.get('cmp', []) || []).filter(function (x) { return typeof x === 'string'; });
  DP.clearCmp = function () {
    var was = DP.cmp, set = function (a) { DP.cmp = a; U.store.set('cmp', a); if (DP._navCur === 'compare') { DP.go('compare'); DP.render(); } };
    set([]); if (was.length) U.undo('Compare list cleared', function () { set(was); });
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-cmp]');
    if (!b) return;
    var id = b.dataset.cmp;
    var out = null; if (DP.cmp.indexOf(id) < 0) DP.cmp.push(id);
    if (DP.cmp.length > 4) out = DP.E.byId[DP.cmp.shift()];   // (it holds four: the first one added makes way, and the message says who)
    U.store.set('cmp', DP.cmp);
    U.toastLink('Added to Compare (' + DP.cmp.length + ' of 4)' + (out ? ', ' + out.n + ' is off it' : '') + '.', 'Compare now', '#/compare');
  });

  // every add, drop and trade involving a player in this league (Fantrax moves log this season, trade log since 2025-26)
})();
