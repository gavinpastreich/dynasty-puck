/* Dynasty Puck HQ - Trade Values, "What moved" (it was the page Market Movers): every player's dynasty value night by night (data/values.js from
   tools/value_history.js, every night re-scored with today's engine), the biggest risers and fallers with the reason,
   and which teams gained or lost the most value. data/values.js is loaded only when needed. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var WIN = [['1', '1 day', 1], ['7', '7 days', 2], ['30', '30 days', 3], ['s', 'The season', 4]];
  var WHOSE = [['', 'Whole league'], ['mine', 'My team'], ['fa', 'Free agents']];

  DP.loadValues = function (done) {
    if (DP.values) return done(DP.values);
    U.dataFile('data/values.js', function () { done(DP.values || null); });
  };
  function day(d) { return U.date(new Date(d + 'T12:00:00Z')); }
  // how far back window j really reaches: the history keeps every night for three weeks, then Mondays only, and a night
  // whose build failed is missing, so "30 days" can start 32 days back and "1 day" 3 days back. Labels say what it is.
  DP.valueDays = function (j) { var V = DP.values; if (!V) return null; return Math.round((Date.parse(V.dates[V.dates.length - 1] + 'T12:00:00Z') - Date.parse(V.dates[V.ref[j]] + 'T12:00:00Z')) / 864e5); };
  DP.valueWin = function (j, short) { var d = DP.valueDays(j); return d === null ? '' : short ? d + 'd' : d === 1 ? '1 day' : d + ' days'; };
  // a player's value on the last night on file. The file keeps two decimals, and 4.345 kept as 4.35 then read 4.4 here
  // and 4.3 on every other page: when that night is this build, his value itself
  DP.valueNow = function (id) {
    var V = DP.values, o = V && V.p[id]; if (!o) return null;
    var v = o.v[V.dates.length - 1], p = DP.E.byId[id];
    return typeof v === 'number' && p && typeof p.DV === 'number' && Math.abs(p.DV - v) < 0.0051 ? p.DV : v;
  };
  // On the preview the saved values are the live site's (main's data files, scored with main's engine), so they can end off the
  // value beside them. One line says so, only where it is so: this build's own night on file, no lineup lock since (that moves
  // the value of everybody with a season to play), and more than 1 in 20 players a visible 0.05 off. With an id: only if he is
  var OFF = {};
  DP.valuesOff = function (id) {
    var E = DP.E, V = DP.values, B = DP.meta.built; if (!DP.STAGING || !V || V.dates[V.dates.length - 1] !== B.slice(0, 10)) return '';
    var n = V.dates.length - 1, off = function (k) { var p = E.byId[k], v = V.p[k] && V.p[k].v[n]; return p && typeof p.DV === 'number' && typeof v === 'number' ? Math.abs(p.DV - v) >= 0.05 ? 1 : 0 : null; };
    if (OFF.V !== V || OFF.v !== E.version) {
      var t0 = Date.parse(B + ':00Z'), now = E.now().getTime(), all = Object.keys(V.p).map(off).filter(function (x) { return x !== null; });
      OFF = { V: V, v: E.version, is: !E.weeks.some(function (w, i) { var t = E.lockTime(i).getTime(); return t > t0 && t <= now; }) && E.sum(all) > 0.05 * all.length };
    }
    return OFF.is && (id === undefined || off(id)) ? '<p class="small muted v-off">Saved with the live site\'s formulas; this preview\'s model changes move some values a little.</p>' : '';
  };
  // projection updates in the days compared (tools/model_breaks.js), one block a night: that values were worked out another way since, whom it moved
  // most, and what is new, folded. V.breaks = changes of the build's projections (that night's step is left out of every change, its games with it),
  // V.rules = changes of the formulas (every night was scored again: in no change either). pros: the Radar's file, which names nobody
  DP.updateNotes = function (V, from, to, pros) {
    var N = {}, E = DP.E, me = DP.state && DP.state.team, add = function (k) { return function (b) {
      if (!(b.date > from && b.date <= to)) return; var d = N[b.date] = N[b.date] || { says: [] };
      d[k] = b; d.says = d.says.concat(b.note.replace(/^Projection update: /, '').split('; '));
    }; };
    (V.breaks || []).forEach(add('b')); (V.rules || []).forEach(add('r'));
    var who = function (x) { var p = E.byId[x[0]]; return '<span class="nw">' + esc(p.n) + ' ' + U.fmt(x[1], 1) + ' → ' + U.fmt(Math.abs(p.DV - x[2]) < 0.0051 ? p.DV : x[2], 1) + '</span>'; };
    return Object.keys(N).sort().map(function (d) {
      var x = N[d], L = (x.r && x.r.moved || []).filter(function (m) { return E.byId[m[0]]; }), top = L.slice(0, 4), mine = me ? L.slice(4).filter(function (m) { return E.byId[m[0]].gm === me; }) : [];
      return '<div class="small muted upd"><b>' + esc(day(d)) + ': projection update.</b> ' + (pros ? 'Prospect values' : 'Values') + ' are worked out in a new way since that night, so a player can stand somewhere else than you remember without any news. The changes below leave that out' + (x.b ? ', and that night\'s games with it' : '') + '.' +
        (top.length ? ' Moved most, ' + (x.r.from ? esc(day(x.r.from)) + ' → ' + esc(day(d)) + ' (that night\'s games are in it)' : 'tonight\'s value without it and with it') + ': ' + top.map(who).join(', ') + '.' : '') +
        (mine.length ? ' On your roster' + (top.some(function (m) { return E.byId[m[0]].gm === me; }) ? ' also' : '') + ': ' + mine.slice(0, 4).map(who).join(', ') + (mine.length > 4 ? ', ' + (mine.length - 4) + ' more by a point or more' : '') + '.' : '') +
        (pros && x.r ? ' <a href="' + U.hash('movers') + '">What moved</a> names the players it moved most.' : '') +
        '<details class="fine"><summary>What is new (' + x.says.length + ')</summary><ul>' + x.says.map(function (t) { return '<li>' + esc(t.charAt(0).toUpperCase() + t.slice(1)) + '</li>'; }).join('') + '</ul></details></div>';
    }).join('');
  };
  // the formulas changed and the nightly ran out of time re-scoring the nights before (tools/value_history.js): they are missing for now
  DP.valuesHalf = function () {
    var V = DP.values; return V && V.half ? '<div class="callout info small v-half">The formulas behind the values changed. The nights before ' + esc(day(V.dates[0])) + ' are being worked out again and come back with the next updates.</div>' : '';
  };
  // ---- why a value moved (V.p[id].y from tools/value_why.js): per window [production, games, contract, record, calendar in
  // hundredths, then the numbers behind the first, second and fourth, and his old NHL team]. docs/BUILD_NOTES.md "Why a value moved"
  var MORE = { p: 'points', g: 'goals', a: 'assists', s: 'shots', h: 'hits', b: 'blocks', i: 'penalty minutes', t: 'takeaways', w: 'wins', o: 'shutouts' }, RATE = { c: 'Corsi', v: 'save percentage' };
  var ONE = { p: 'point', g: 'goal', a: 'assist', s: 'shot', h: 'hit', b: 'block', i: 'penalty minute', t: 'takeaway', w: 'win', o: 'shutout' };
  function n1(n, one, many) { return n + ' ' + (n === 1 ? one : many || one + 's'); }
  function gms(n) { return n1(n, 'game'); }
  function some(k, n) { return (n === 0 ? 'no ' + (k === 'o' ? 'shutout' : MORE[k]) : n1(n, ONE[k], MORE[k])); }
  function per(x) { return U.fmt(x, 1).replace(/^-(0(\.0)?)$/, '$1'); }
  // "more points and shots", "fewer hits and worse Corsi"
  function prodWords(codes, up) {
    var A = codes.split('').filter(function (k) { return MORE[k]; }), B = codes.split('').filter(function (k) { return RATE[k]; }), out = [];
    if (A.length) out.push((up ? 'more ' : 'fewer ') + A.map(function (k) { return MORE[k]; }).join(' and '));
    if (B.length) out.push((up ? 'better ' : 'worse ') + B.map(function (k) { return RATE[k]; }).join(' and '));
    if (codes.length > 1 && RATE[codes[0]] && out.length > 1) out.reverse();
    return out.join(' and ');
  }
  function prodFact(f) {
    var k = f[0][0], sv = k === 'v', was = f[4] === 'j' ? 'projected' : 'before';
    if (f.length < 4) return '';
    if (f[1] === 'r') return sv ? 'projected ' + U.rate(+f[3]) + ', ' + U.rate(+f[2]) + ' before' : 'projected for ' + U.fmt(+f[3], 2) + ' a game, ' + U.fmt(+f[2], 2) + ' before';
    if (f[1] === 's') return U.rate(+f[2]) + ' this season, ' + U.rate(+f[3]) + ' before';
    if (sv) return U.rate(+f[2]) + ' in ' + gms(+f[1]) + ', ' + U.rate(+f[3]) + ' ' + was;
    if (k === 'w') return some(k, +f[2]) + ' in ' + gms(+f[1]) + ', ' + Math.round(100 * f[3]) + (f[4] === 'j' ? '% projected' : '% won before');
    if (k === 'o') return some(k, +f[2]) + ' in ' + gms(+f[1]);
    return (k === 'c' ? U.sgn(+f[2], 0) + ' Corsi' : some(k, +f[2]) + (k === 'g' && f[5] ? ' on ' + n1(+f[5], 'shot') : '')) + ' in ' + gms(+f[1]) + ', ' + per(+f[3]) + ' a game ' + was;
  }
  // his last move on or off an NHL roster since the window began (data/nhlmoves.js, on every page)
  function rosterMove(p, from, up) {
    var ev = ((DP.nhlmoves || {}).ev || []).filter(function (m) { return m[6] === p.id && m[0] > from; }).pop();
    if (!ev || (up ? !ev[5] || ev[4] : !ev[4] || ev[5])) return '';
    return (up ? 'joining ' + U.poss(ev[5]) : 'leaving ' + U.poss(ev[4])) + ' NHL roster on ' + day(ev[0]).replace(/,.*/, '');
  }
  function gamesWords(p, f, up, from) {
    var g = p.G ? 'starts' : 'games', inj = p.inj && p.inj[1] && p.inj[1] !== 'undisclosed' ? ' (' + p.inj[1].replace(/-/g, ' ') + ')' : '', b = +f[2], fact = f[1] === '-' ? gms(b) + ' this season' : +f[1] !== b ? gms(b) + ' this season, ' + f[1] + ' before' : '', t;
    if (f[0] === 'h') t = 'going on the injury list' + inj;
    else if (f[0] === 's') t = 'still being on the injury list' + inj;
    else if (f[0] === 'b') t = 'his return from injury';
    else if (f[0] === 'i') t = 'his return from illness';
    else if (f[0] === 'o') t = 'coming off the injury list';
    else if (f[0] === 'c') t = 'a nearer return from injury';
    else {
      // (by the games, not by the change in value: fewer starts are a gain for a goalie projected under a free agent, and "+0.2 from more starts expected (50 games this season, 57 before)" stood on his card)
      var more = f[1] === '-' || +f[1] === b ? up : b > +f[1];
      t = rosterMove(p, from, more) || (f[0] === 'm' ? 'missing ' + (f[3] === f[4] ? 'all ' + f[4] + ' of his team\'s games' : f[3] + ' of his team\'s ' + f[4] + ' games') : (more ? 'more ' : 'fewer ') + g + ' expected');
    }
    return [t, fact];
  }
  function recordWords(r, up) {
    if (r === '150') return ['passing 150 NHL games', 'his draft and junior years no longer count'];
    var t = (up ? 'better' : 'weaker') + ' prospect numbers', f = String(r || '').split('|');
    if (f.length < 3) return [t, ''];
    if (f[1] === 'g') return [t, U.rate(+f[3]) + ' in the ' + f[0] + (f[2] ? ', ' + U.rate(+f[2]) + ' before' : '')];
    return [t, some('p', +f[2]) + ' in ' + n1(+f[1], f[0] + ' game') + (f[3] ? ', ' + per(+f[3]) + ' a game before' : '')];
  }
  // the parts of a player's change over window j, biggest first: [{ v (one decimal), t (words), f (the numbers behind it) }].
  // They add up to the change shown. Named: 0.3 and up (V.why.min) and at least a tenth of the change, at most `max`;
  // the rest in one line. [] = too small to call a change; null = no reasons on file for this window
  DP.whyParts = function (id, j, max) {
    var V = DP.values, W = V && V.why, o = V && V.p[id], p = DP.E.byId[id]; if (!W || !o || !p || !W.j || W.j.indexOf(j) < 0) return null;
    var v0 = o.v[V.ref[j]], v1 = DP.valueNow(id); if (v0 === null || v0 === undefined || v1 === null || v1 === undefined) return null;
    var d = v1 - v0, y = o.y && o.y[j - 1], from = V.dates[V.ref[j]], r1 = function (x) { return Math.round(x * 10) / 10; };
    if (!y) return Math.abs(d) < W.min + 0.005 ? [] : null;
    var x = y.slice(0, 5).map(function (c) { return c / 100; }), L = [], pf = y[5] ? String(y[5]).split(' ') : null, gf = y[6] ? String(y[6]).split(' ') : null, m0 = o.m[j], m1 = o.m[0];
    // a rookie's own NHL games move his projection and his prospect numbers: one reason, not two
    if (/^NHL\|/.test(y[7] || '') && x[0] * x[3] > 0) { var k = pf ? 0 : 3; x[k] = x[0] + x[3]; x[3 - k] = 0; }
    if (x[0]) L.push({ v: x[0], t: pf ? prodWords(pf[0], x[0] > 0) : (x[0] > 0 ? 'a higher' : 'a lower') + ' projection', f: pf ? prodFact(pf) : '' });
    if (x[1]) { var g = gf ? gamesWords(p, gf, x[1] > 0, from) : [(x[1] > 0 ? 'more' : 'fewer') + ' games expected', '']; L.push({ v: x[1], t: g[0], f: g[1] }); }
    if (x[2]) L.push({ v: x[2], t: dealPart(m0, m1), f: '' });
    if (x[3]) { var r = recordWords(y[7], x[3] > 0); L.push({ v: x[3], t: r[0], f: r[1] }); }
    if (x[4]) L.push({ v: x[4], t: 'less of the season left', f: '' });
    var rest = d - DP.E.sum(x); if (rest) L.push({ v: rest, t: 'other players getting ' + (rest < 0 ? 'better' : 'worse'), f: '' });   // ("the rest of the league" told nobody anything)
    L.sort(function (a, b) { return Math.abs(b.v) - Math.abs(a.v); });
    var top = L.filter(function (q, i) { return !i || (i < (max || 9) && Math.abs(q.v) >= Math.max(W.min - 0.005, 0.1 * Math.abs(d))); });
    top.forEach(function (q) { q.v = r1(q.v); });
    var left = r1(r1(d) - DP.E.sum(top.map(function (q) { return q.v; })));
    if (Math.abs(left) > 0.15) top.push({ v: left, t: 'other things', f: '' });   // 0.1 is the rounding
    return top;
  };
  function dealWords(m0, m1) {
    if (!m0 || !m1) return '';
    if (m0[1] !== m1[1]) return !m0[1] ? 'picked up by ' + U.teamName(m1[1]) : !m1[1] ? 'dropped by ' + U.teamName(m0[1]) : 'moved ' + U.teamName(m0[1]) + ' → ' + U.teamName(m1[1]);
    return m0[2] !== m1[2] ? 'contract ' + (m0[2] || '–') + ' → ' + (m1[2] || '–') : '';
  }
  function dealPart(m0, m1) {
    var w = dealWords(m0, m1), c = function (x) { return x ? x.replace(/ ([\d.]+)$/, ' $$$1M') : 'none'; };
    return /^(picked|dropped)/.test(w) ? 'being ' + w : m0 && m1 && m0[2] !== m1[2] ? 'a new contract (' + c(m0[2]) + ' → ' + c(m1[2]) + ')' : 'his contract';
  }
  // one line: "+2.4 from more points (7 points in 3 games, 0.9 a game before), -0.3 from less of the season left" ("+2.4 more
  // points" would read as 2.4 points). facts: how many of the parts carry their numbers (default all)
  DP.whyText = function (parts, facts) {
    return parts.map(function (q, i) { return U.sgn(q.v, 1) + ' from ' + q.t + (q.f && i < (facts === undefined ? 9 : facts) ? ' (' + q.f + ')' : ''); }).join(', ');
  };
  // a whole sentence: "Up 3.1 in 7 days: +2.4 from more points (...), ..."; '' when no reasons are on file for the window
  DP.whyLine = function (id, j, max, facts) {
    var q = DP.whyParts(id, j, max), V = DP.values; if (!q) return '';
    var w = j === V.ref.length - 1 ? 'since ' + day(V.dates[V.ref[j]]).replace(/,.*/, '') : 'in ' + DP.valueWin(j);
    if (!q.length) return 'No real change ' + w;
    var d = DP.valueNow(id) - V.p[id].v[V.ref[j]];
    return (d > 0 ? 'Up ' : 'Down ') + U.fmt(Math.abs(d), 1) + ' ' + w + ': ' + DP.whyText(q, facts);
  };
  // one line for the quick view: the week, or the month when nothing happened this week
  DP.whyBrief = function (id) { var wk = DP.whyParts(id, 2); return wk ? DP.whyLine(id, wk.length ? 2 : 3, 2, 0) : ''; };
  // its place in the panel: the words when the value history is loaded, else two lines kept free until it is, so nothing
  // under it moves
  DP.whySlot = function (id) {
    var V = DP.values, t = V ? DP.whyBrief(id) : ''; if (V && !t) return '';
    return '<p class="small qv-why' + (V ? '' : ' wait') + '" data-whyl="' + esc(id) + '">' + esc(t) + '</p>';
  };
  DP.fillWhy = function (root) {
    var b = root && U.qs('.qv-why.wait', root); if (!b) return;
    DP.loadValues(function (V) { var t = V ? DP.whyBrief(b.dataset.whyl) : ''; if (t) { b.textContent = t; b.classList.remove('wait'); } else (b.closest('.hc-r') || b).remove(); });   // (no reasons on file: no gap either)
  };
  // <button data-whyb="ID">why</button>: opens and closes the week's reasons right after itself (Trade Machine)
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-whyb]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var open = b.getAttribute('aria-expanded') !== 'true', x = b.nextElementSibling;
    b.setAttribute('aria-expanded', String(open)); if (x) { x.hidden = !open; if (open && !x.textContent) x.textContent = DP.whyLine(b.dataset.whyb, 2, 3); }
  }, true);
  // value change of one player over a window, with what changed: the parts of the change where they are on file (whyParts),
  // else owner, contract, this-season projection and injury
  DP.moverRow = function (id, j) {
    var V = DP.values, o = V && V.p[id], E = DP.E; if (!o) return null;
    var i0 = V.ref[j], n = V.dates.length - 1, v0 = o.v[i0], v1 = DP.valueNow(id); if (i0 === n) v0 = v1;
    if (v0 === null || v1 === null || v0 === undefined || v1 === undefined) return null;
    var m0 = o.m[j], m1 = o.m[0], p = E.byId[id], why = [], parts = DP.whyParts(id, j, 3), deal = dealWords(m0, m1), nt = o.y && o.y[j - 1] && o.y[j - 1][8];
    if (parts) {
      why.push(parts.length ? DP.whyText(parts, 1) : 'no real change');
      if (deal && !parts.some(function (q) { return q.t.indexOf(deal) >= 0; })) why.push(deal);
      if (nt && p) why.push('now with ' + p.t + ' (was ' + nt + ')');
    } else {
      if (deal) why.push(deal);
      if (m0 && m1 && Math.abs(m1[0] - m0[0]) >= 0.3) why.push(DP.sy(0) + ' projection ' + U.sgn(m1[0] - m0[0], 1) + ' WAR');
      if (p && p.inj && /OUT|IR/i.test(p.inj[0])) why.push('on the injury report (' + p.inj[0] + ')');
    }
    return { id: id, p: p, v0: v0, v1: v1, d: v1 - v0, pct: v0 > 0.5 ? v1 / v0 - 1 : null, why: why, parts: parts, own0: m0 && m0[1], own1: m1 && m1[1] };
  };
  // from (a night's index): the nights before it are drawn grey and only the window since then in color (a riser of the
  // week had a red line, because its color said how the whole season went)
  function spark(v, w, h, fixLo, fixHi, from) {
    w = w || 90; h = h || 22;
    var pts = []; (v || []).forEach(function (x, i) { if (x !== null) pts.push([i, x]); });
    if (pts.length < 2) return '';
    var lo = fixLo !== undefined ? fixLo : Math.min.apply(null, pts.map(function (q) { return q[1]; })), hi = fixHi !== undefined ? fixHi : Math.max.apply(null, pts.map(function (q) { return q[1]; })), n = v.length - 1;
    var line = function (ps) { return ps.map(function (q, k) { return (k ? 'L' : 'M') + (q[0] / n * (w - 2) + 1).toFixed(1) + ',' + (h - 2 - (q[1] - lo) / (hi - lo || 1) * (h - 4)).toFixed(1); }).join(''); };
    var win = from ? pts.filter(function (q) { return q[0] >= from; }) : pts; if (win.length < 2) win = pts;
    var up = win[win.length - 1][1] >= win[0][1];
    return '<svg class="spark" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true">' + (win === pts ? '' : '<path d="' + line(pts) + '" fill="none" stroke="var(--faint)" stroke-width="1.2"/>') + '<path d="' + line(win) + '" fill="none" stroke="var(--' + (up ? 'good' : 'bad') + ')" stroke-width="1.6"/></svg>';
  }
  // one line per team over the nights on file (team colors; hover a line to pick it out). series = {team: [values]},
  // opts: { me, fmt(v) for labels and tips, end(v) for the labels at the end of the lines when not fmt, step (gridline step), lo, hi, label(t, v) }
  DP.teamLinesChart = function (dates, series, opts) {
    opts = opts || {};
    var E = DP.E, me = opts.me, T = E.teams.filter(function (t) { return series[t]; }), n = dates.length; if (n < 2 || !T.length) return '';
    var fmt = opts.fmt || function (v) { return String(Math.round(v)); }, all = [];
    T.forEach(function (t) { series[t].forEach(function (v) { if (v !== null && v !== undefined) all.push(v); }); });
    var step = opts.step || (Math.max.apply(null, all) - Math.min.apply(null, all) > 160 ? 50 : 25);
    var lo = opts.lo !== undefined ? opts.lo : Math.floor(Math.min.apply(null, all) / step) * step, hi = opts.hi !== undefined ? opts.hi : Math.ceil(Math.max.apply(null, all) / step) * step;
    var W = opts.w ? Math.max(270, Math.round(opts.w)) : DP.C.full(), ph = W < 400, H = ph ? 300 : 400, padL = ph ? 34 : 42, padR = ph ? 72 : 184, padT = 12, padB = 26;
    var t0 = Date.parse(dates[0] + 'T12:00:00Z'), t1 = Date.parse(dates[n - 1] + 'T12:00:00Z');
    var px = function (i) { return padL + (Date.parse(dates[i] + 'T12:00:00Z') - t0) / Math.max(1, t1 - t0) * (W - padL - padR); };
    var py = function (v) { return padT + (1 - (v - lo) / Math.max(1e-9, hi - lo)) * (H - padT - padB); };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="bump" role="img" aria-label="' + esc(opts.title || 'Every team, night by night') + '">';
    for (var g = lo; g <= hi + 1e-9; g += step) s += '<line class="gridl" x1="' + padL + '" x2="' + (W - padR) + '" y1="' + py(g).toFixed(1) + '" y2="' + py(g).toFixed(1) + '"/><text class="axis" x="' + (padL - 6) + '" y="' + (py(g) + 4).toFixed(1) + '" text-anchor="end">' + esc(fmt(g)) + '</text>';
    var lastLab = -1;
    dates.forEach(function (d, i) { var x = px(i); if (i === 0 || i === n - 1 || x - lastLab > (ph ? 60 : 70)) { if (i === n - 1 && x - lastLab < 50 && lastLab >= 0) return; s += '<text class="axis" x="' + x.toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(day(d).replace(/,.*/, '')) + '</text>'; lastLab = x; } });
    var lastOf = function (t) { var v = series[t]; for (var k = v.length - 1; k >= 0; k--) if (v[k] !== null && v[k] !== undefined) return v[k]; return lo; };
    var ends = T.map(function (t) { return { t: t, y: py(lastOf(t)) }; }).sort(function (a, b) { return a.y - b.y; });
    for (var k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 13) ends[k].y = ends[k - 1].y + 13;
    // labels pushed past the bottom: pull the stack back up so every label stays on the chart
    var floorY = H - padB + 2;
    if (ends.length && ends[ends.length - 1].y > floorY) { ends[ends.length - 1].y = floorY; for (k = ends.length - 2; k >= 0; k--) if (ends[k + 1].y - ends[k].y < 13) ends[k].y = ends[k + 1].y - 13; }
    var labY = {}; ends.forEach(function (e) { labY[e.t] = e.y; });
    T.slice().sort(function (a, b) { return (a === me) - (b === me); }).forEach(function (t) {
      var col = U.teamColor(t), v = series[t], pen = false, d = '';
      v.forEach(function (x, i) { if (x === null || x === undefined) { pen = false; return; } d += (pen ? 'L' : 'M') + px(i).toFixed(1) + ',' + py(x).toFixed(1); pen = true; });
      var tip = '<div class="tv">' + esc(U.teamName(t)) + '</div><div class="tl">' + esc(opts.tip ? opts.tip(t, v) : fmt(lastOf(t)) + ' now') + '</div>';
      s += '<g class="bl' + (t === me ? ' me' : '') + '" data-tip="' + esc(tip) + '"><path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + (t === me ? 3.5 : 2) + '" stroke-linejoin="round" stroke-linecap="round"/>' +
        '<rect x="' + (W - padR + 6) + '" y="' + (labY[t] - 5).toFixed(1) + '" width="3" height="10" rx="1" fill="' + col + '"/><text class="bl-l" x="' + (W - padR + 13) + '" y="' + (labY[t] + 4).toFixed(1) + '">' + esc((opts.end || fmt)(lastOf(t))) + ' ' + esc(ph ? U.teamAbbr(t) : U.teamName(t).length > 22 ? U.teamName(t).slice(0, 21) + '…' : U.teamName(t)) + '</text></g>';
    });
    return '<div class="chart">' + s + '</svg></div>';
  };
  // every team's total dynasty value on each night on file
  DP.teamValueChart = function (me) {
    var V = DP.values; if (!V || !V.teams || V.dates.length < 2) return '';
    var j30 = V.ref[3];
    return DP.teamLinesChart(V.dates, V.teams, { me: me, title: 'Total dynasty value of every team, night by night', tip: function (t, v) { var n = v.length - 1; return Math.round(v[n]) + ' now · ' + U.sgn(v[n] - v[j30], 1) + ' in ' + DP.valueWin(3) + ' · ' + U.sgn(v[n] - v[0], 1) + ' since ' + day(V.dates[0]); } });
  };
  // playoff odds of every team on the nights nearest two dates (from the odds history): {team: {a, b, d}}
  // fromAfter: start from the first night on or after `from` (a week's Monday: the nightly runs before that day's games, after
  // the week before is booked) instead of the last night on or before it (Sunday's run comes before that week is booked)
  DP.oddsBetween = function (from, to, fromAfter) {
    var V = DP.values; if (!V || !V.odds || (V.half && from < V.dates[0])) return null;
    var at = function (d, after) { var k = -1; V.dates.forEach(function (x, i) { if (after ? (k < 0 && x >= d) : x <= d) k = i; }); return k; };
    var i0 = at(from, !!fromAfter), i1 = at(to, true); if (i0 < 0) { if (fromAfter) return null; i0 = 0; } if (i1 < 0) i1 = V.dates.length - 1;
    if (i1 <= i0) return null;
    var out = {}; Object.keys(V.odds).forEach(function (t) { var a = V.odds[t].po[i0], b = V.odds[t].po[i1]; if (a !== null && b !== null) out[t] = { a: a, b: b, d: b - a }; });
    out._from = V.dates[i0]; out._to = V.dates[i1];
    return out;
  };
  // every team's playoff odds on each night on file (season sim with that night's standings and rosters). w = the room it has;
  // sim = the season sim the tables beside it show: the line ends on the same number (last night's on file can be a point off by day)
  DP.oddsChart = function (me, key, w, sim) {
    var V = DP.values; if (!V || !V.odds || V.dates.length < 2) return '';
    var pc = function (v) { return DP.poPct(v / 100); };   // ">99%" while it isn't settled, as in the tables above it
    var ser = {}; Object.keys(V.odds).forEach(function (t) { ser[t] = V.odds[t][key || 'po'].map(function (x) { return x === null ? null : x * 100; }); });
    (sim || []).forEach(function (r) { var x = r[key === 'ch' ? 'champ' : 'po']; if (ser[r.t] && typeof x === 'number') ser[r.t][V.dates.length - 1] = x * 100; });
    return DP.teamLinesChart(V.dates, ser, { me: me, w: w, lo: 0, hi: 100, step: 25, title: 'Playoff odds of every team, night by night', fmt: function (v) { return Math.round(v) + '%'; }, end: pc,
      tip: function (t, v) { var n = v.length - 1, j = V.ref[3]; return pc(v[n]) + ' now' + (v[j] !== null ? ' · ' + pc(v[j]) + ' ' + DP.valueWin(3) + ' ago' : '') + (v[0] !== null ? ' · ' + pc(v[0]) + ' on ' + day(V.dates[0]) : ''); } });
  };
  // fills the Team Hub's dynasty value tile with the change since the night nearest 30 days back
  DP.teamValueTrend = function (t, box) {
    DP.loadValues(function (V) {
      if (!V || !V.teams || !V.teams[t] || !box || !document.body.contains(box)) return;
      var v = V.teams[t], n = v.length - 1, j = V.ref[3];
      var x = DP.valueWin(3) + ' ' + ui.delta(v[n] - v[j], 1);   // (no link inside a tile that is one: DP.statTile)
      box.innerHTML = '<br>' + (box.closest('a') ? x : '<a href="#/movers?w=30">' + x + '</a>') + ' ' + spark(v, 64, 16);
    });
  };
  // player card / page: value trend (data/values.js) and recent line moves (data/depthlog.js), both loaded on demand
  DP.fillTrends = function (root) {
    if (!root) return;
    U.qsa('[data-trend]', root).forEach(function (box) {
      var id = box.dataset.trend, p = DP.E.byId[id]; if (!p || box.dataset.done) return; box.dataset.done = '1';
      var parts = { v: '', l: '' }, show = function () { box.innerHTML = parts.v + parts.l; box.classList.toggle('on', !!(parts.v || parts.l)); };
      DP.loadValues(function (V) {
        var o = V && V.p[id]; if (!o) return;
        var now = DP.valueNow(id), at = function (j) { var x = o.v[V.ref[j]]; return now === null || x === null || x === undefined ? null : now - x; };
        // why, for the week, the month and the season, each where he really moved; the plain change for the others
        var why = [2, 3, 4].map(function (j) { var q = DP.whyParts(id, j); return q && q.length ? DP.whyLine(id, j, 5) : ''; });
        var bits = [[2, DP.valueWin(2)], [3, DP.valueWin(3)], [4, 'since ' + day(V.dates[0]).replace(/,.*/, '')]].map(function (b) { if (why[b[0] - 2]) return ''; var d = at(b[0]); return d === null ? '' : esc(b[1]) + ' ' + ui.delta(d, 1); }).filter(Boolean);
        parts.v = '<div class="pct-row"><span class="pct-k">' + ui.icon('up') + ' Value</span><b class="num">' + U.fmt(now === null ? p.DV : now, 1) + '</b> ' + spark(o.v, 96, 20) + ' <span class="small">' + bits.join(' · ') + '</span> <a class="small" href="#/movers">What moved</a></div>' + DP.valuesOff(id);
        why = why.filter(function (t, i) { return t && why.indexOf(t) === i; });
        if (why.length) parts.v += '<ul class="pct-why small">' + why.map(function (t) { var k = t.indexOf(': '); return '<li><b>' + esc(t.slice(0, k + 1)) + '</b>' + esc(t.slice(k + 1)) + '</li>'; }).join('') + '</ul>';
        show();
      });
      DP.loadDepthLog(function (L) {
        if (!L) return;
        var ev = DP.lineEvents(L, 30).filter(function (e) { return e.p === p; }).reverse().slice(0, 4);
        if (!ev.length) return;
        parts.l = '<div class="pct-row"><span class="pct-k">' + ui.icon('shuffle') + ' Lines</span>' + ev.map(function (e) { return '<span class="nw">' + lineChip(e) + ' <span class="faint small">' + esc(day(e.d).replace(/,.*/, '')) + '</span></span>'; }).join(' ') + ' <a class="small" href="#/lines?days=30">Line changes</a></div>';
        show();
      });
    });
  };
  function lineChip(e) {
    var lab = function (x) { return x || (e.k === 'line' ? 'out' : e.k === 'pp' ? 'no PP' : '–'); };
    return '<span class="lchip ' + (e.up ? 'up' : 'dn') + '">' + esc(lab(e.from)) + ' → <b>' + esc(lab(e.to)) + '</b></span>';
  }
  var WHY_BIG = 1;   // a change this big in a week gets its "why" next to the player in a trade
  // fills <span data-vt="ID"> with the player's 30-day value change (Trade Machine)
  DP.fillValueTrends = function (root) {
    if (!root || !U.qs('[data-vt]', root)) return;
    DP.loadValues(function (V) {
      if (!V) return;
      var j = V.ref[3], ph = DP.C.phone(), mv = function (x) { return ph ? (x > 0 ? '▲' : '▼') + U.fmt(Math.abs(x), 1) : U.sgn(x, 1); };   // (a phone: an arrow for the sign, so it fits the line)
      U.qsa('[data-vt]', root).forEach(function (b) {
        var o = V.p[b.dataset.vt], now = DP.valueNow(b.dataset.vt); if (!o || o.v[j] === null || now === null) return;
        var d = now - o.v[j];
        if (Math.abs(d) < 0.1) { b.innerHTML = '· <span class="faint">steady over ' + DP.valueWin(3) + '</span>'; return; }
        b.innerHTML = '· <span class="' + (d > 0 ? 'good' : 'bad') + (ph ? ' nw' : '') + '" title="Dynasty value ' + U.fmt(o.v[j], 1) + ' → ' + U.fmt(now, 1) + ' over ' + DP.valueWin(3) + '">' + (ph ? '' : 'value ') + mv(d) + ' in ' + DP.valueWin(3, ph) + '</span>';   // ("31d -1.4" read like a minus on the days)
        // a big move this week: its reasons, one tap away
        var w = DP.whyParts(b.dataset.vt, 2, 3), d7 = now - o.v[V.ref[2]];
        if (w && w.length && Math.abs(d7) >= WHY_BIG) b.innerHTML += ' · <span class="nw"><span class="' + (d7 > 0 ? 'good' : 'bad') + '">' + mv(d7) + '</span> in ' + DP.valueWin(2, ph) + ' <button type="button" class="linkbtn" data-whyb="' + esc(b.dataset.vt) + '" aria-expanded="false" aria-label="Why ' + esc(DP.E.byId[b.dataset.vt] ? U.poss(DP.E.byId[b.dataset.vt].n) : 'his') + ' value moved this week">why</button><span class="vt-why" hidden></span></span>';
      });
    });
  };
  // a team's playoff odds over the last `days` nights on file, as a sparkline
  DP.oddsSpark = function (t, days, w, h) {
    var V = DP.values, o = V && V.odds && V.odds[t]; if (!o) return '';
    var lastT = Date.parse(V.dates[V.dates.length - 1] + 'T12:00:00Z'), v = o.po.filter(function (_, i) { return lastT - Date.parse(V.dates[i] + 'T12:00:00Z') <= (days || 30) * 864e5; });
    return spark(v.map(function (x) { return x === null ? null : x * 100; }), w, h, 0, 100);
  };
  DP.valueSpark = function (id, w, h, from) { var o = DP.values && DP.values.p[id]; return o ? spark(o.v, w, h, undefined, undefined, from) : ''; };

  DP.pages.movers = {
    title: 'What moved',
    render: function (el, hsh) {
      var q = hsh.q, me = DP.state.team;
      var h = '<div class="page-head"><h1>' + DP.pageHead('movers') + '</h1><p class="sub">Every player\'s dynasty value, night by night: who is rising, who is falling and why, and which teams gained or lost the most. Values are model estimates.</p></div>';
      el.innerHTML = h + '<div class="lz"><p class="muted small">Loading the value history…</p></div>';
      DP.loadValues(function (V) {
        var box = U.qs('.lz', el); if (!box) return;
        if (!V) { box.innerHTML = '<div class="callout">The value history (data/values.js) isn\'t built yet. It comes with the nightly refresh.</div>'; return; }
        var wk = WIN.filter(function (x) { return x[0] === q.w; })[0] || WIN[1], j = wk[2];
        var from = V.dates[V.ref[j]], to = V.dates[V.dates.length - 1];
        var who = q.who === 'fa' || (q.who === 'mine' && me) ? q.who : '';
        var rows = Object.keys(V.p).map(function (id) { return DP.moverRow(id, j); }).filter(function (r) { return r && r.p && (!who || (who === 'fa' ? !r.own1 : r.own1 === me)); });
        var hh = (V.stale ? '<div class="callout warn">The valuation changed since this history was scored; older nights may not compare exactly until it is re-scored.</div>' : '') + DP.valuesHalf() + DP.valuesOff();
        hh += DP.updateNotes(V, from, to);
        hh += '<div class="controls"><label>Over <select id="mv-w">' + WIN.map(function (x) { return '<option value="' + x[0] + '"' + (x === wk ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label><label>Whose <select id="mv-o">' + WHOSE.filter(function (x) { return x[0] !== 'mine' || me; }).map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === who ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label><span class="small muted">' + esc(day(from)) + ' → ' + esc(day(to)) + ' · ' + V.dates.length + (V.dates.length === 1 ? ' night' : ' nights') + ' on file since <span class="nw">' + esc(day(V.dates[0])) + '</span></span></div>';
        var li = function (r, i) {
          return '<li class="' + ui.xm(i, 5) + '"><div class="fml">' + ui.pcell(r.p, { pos: 1 }) + '<div class="fmd small muted">' + U.fmt(r.v0, 1) + ' → <b>' + U.fmt(r.v1, 1) + '</b>' + (r.own1 ? ' · ' + U.teamLabel(r.own1) : ' · FA') + (r.why.length && !r.parts ? ' · ' + esc(r.why.join('; ')) : '') + '</div>' + (r.parts ? '<div class="fmd small">' + esc(r.why.join('; ')) + '</div>' : '') + '</div><span class="fmr">' + DP.valueSpark(r.id, 70, 20, V.ref[j]) + '<br><b class="' + (r.d > 0 ? 'good' : 'bad') + '">' + U.sgn(r.d, 1) + '</b></span></li>';
        };
        var up = rows.filter(function (r) { return r.d > 0.05; }).sort(function (a, b) { return b.d - a.d; });
        var dn = rows.filter(function (r) { return r.d < -0.05; }).sort(function (a, b) { return a.d - b.d; });
        var none = '<li class="small muted">Nobody moved this way in these days.</li>';
        hh += '<div class="grid g2"><div class="card"><h2>Risers</h2><div class="hint">Biggest gains in dynasty value. The line is the whole season; the colored end is the days picked above.</div><ul class="list-plain fmlist">' + (up.length ? up.slice(0, 12).map(li).join('') : none) + '</ul>' + ui.xmore(Math.min(12, up.length), 5) + '</div>' +
          '<div class="card"><h2>Fallers</h2><div class="hint">Biggest drops.</div><ul class="list-plain fmlist">' + (dn.length ? dn.slice(0, 12).map(li).join('') : none) + '</ul>' + ui.xmore(Math.min(12, dn.length), 5) + '</div></div>';
        if (V.teams) hh += '<div class="u-mt card" data-fold="Every team\'s total dynasty value, night by night"><h2>Team value through the season</h2><div class="hint">Each team\'s total dynasty value on every night on file (every player it owned that night, scored with today\'s model). Point at or tap a line to pick a team out' + (me ? '; yours is the thick one' : '') + '.</div>' + DP.teamValueChart(me) + '</div>';
        if (V.why && V.why.j.indexOf(j) >= 0) hh += '<details class="fine u-mt"><summary>How the reasons are worked out</summary><p class="small">His own numbers from ' + esc(day(from)) + ' go back into tonight\'s model one kind at a time: what he does per game, how many games he plays, his contract, what a prospect did in every league, and how much of this season is left to play. What that doesn\'t explain is everybody else: when other players\' numbers go up, and with them what a free agent gives you for free, he is worth less without having changed himself, and the other way round. The parts add up to the change. Numbers in brackets are his own, from the NHL and league stats of the two nights, or the site\'s projection where it says so. Under ' + V.why.min + ' is called no real change.</p></details>';
        box.innerHTML = hh;
        var go = function () { var w = U.qs('#mv-w', el).value, o = U.qs('#mv-o', el).value; DP.go('movers', null, { w: w === '7' ? undefined : w, who: o || undefined }); };
        U.qs('#mv-w', el).addEventListener('change', go); U.qs('#mv-o', el).addEventListener('change', go);
      });
    }
  };
})();
