/* Dynasty Puck HQ - Draft Center and Mock Draft.
 *   Draft Center: the 2027 NHL draft class followed through the season (Tankathon's live board, NHL Central Scouting
 *     once it publishes, this season's stats, risers and fallers, headlines, a report per player); a draft news wire;
 *     the 2026 NHL draft class this season; the league's own rookie drafts; early 2028 and 2029 boards.
 *   Mock Draft: the 2027 league draft with your own queue, the odds a player is still there at your picks, team
 *     needs and grades.
 * Data: data/draft.js (tools/research/draft_tracker.py, nightly), DP.prospects.boards (curated profiles, opinions),
 * E.prospectPool() and DP.radar (the Prospect Radar) for players already in the league's player pool. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};

  var ALIAS = { shaeffgordoncarroll: 'shaeffergordoncarroll', johnnymclaughlin: 'johnmclaughlin' };
  // the name key shared with tools/research/draft_tracker.py key(): letters only, accents dropped
  DP.draftKey = function (name) {
    var s = String(name || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
    return ALIAS[s] || s;
  };
  var TAGCLS = { 'call-up': 'good', hot: 'good', honor: 'info', contract: 'info', trade: 'info', 'sent down': 'warn', injury: 'bad' };
  var WIN = [['pre', 'Since September'], ['30', '30 days'], ['up', 'Last update']];
  var CHL = { OHL: 1, WHL: 1, QMJHL: 1 };
  // "Tri-City (WHL)" already says its league: there are two Tri-Citys
  function inLg(x) { var t = x.team || ''; return t + (x.lg && t.indexOf('(' + x.lg + ')') < 0 ? ' (' + x.lg + ')' : ''); }
  function day(d) { return U.date(new Date(d + 'T12:00:00Z')); }
  function addDays(d, n) { var t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  function tagHtml(k) { return '<span class="badge ' + (TAGCLS[k] || 'info') + '">' + esc(k) + '</span>'; }
  function posGroup(pos) { pos = String(pos || '').toUpperCase(); return pos === 'G' ? 'G' : /^(LD|RD|D)$/.test(pos) ? 'D' : 'F'; }
  function lgGroup(lg) { return !lg ? 'Other' : CHL[lg] ? 'CHL' : lg === 'NCAA' || lg === 'USHL' ? lg : /U20|J20|MHL|KHL|VHL|SHL|HA|NL|DEL|Czech|Slovak|Liiga|SM/.test(lg) ? 'Europe' : 'Other'; }
  // rank on a date from a [[date, rank]] history: undefined = not tracked yet, null = off the board then
  function rankAt(r, date) { var v; for (var i = 0; i < (r || []).length; i++) { if (r[i][0] <= date) v = r[i][1]; else break; } return v; }
  function line(s) { return s && s.gp !== undefined ? s.gp + ' GP, ' + s.g + '-' + s.a + '-' + s.pts : ''; }
  function ppg(s) { return s && s.gp ? s.pts / s.gp : null; }
  function ageOn(dob, on) { if (!dob) return null; var a = dob.split('-'); var d = new Date(Date.UTC(+a[0], (+a[1] || 7) - 1, 15)); return (new Date(on + 'T12:00:00Z') - d) / (365.2425 * 864e5); }

  // ---------------------------------------------------------------- the 2027 class (cached per data + engine version)
  var cache = null;
  DP.draftView = function () {
    var E = DP.E, D = DP.draft || null, B = ((DP.prospects || {}).boards || {}), day = E.now().toISOString().slice(0, 10);
    if (cache && cache.v === E.version && cache.D === D && cache.day === day) return cache;   // (the day: "30 days" counts back from it)
    var cur = {}; ((B[DP.yr(1)] || {}).players || []).forEach(function (b) { cur[DP.draftKey(b.name)] = b; });
    var last = D ? (D.tkUpdated || (D.built || '').slice(0, 10)) : null, prev = D ? D.seeded : null;
    var rows = [];
    if (D) {
      D.rows.forEach(function (r) { r.r.forEach(function (e) { if (e[0] < last && (!prev || e[0] > prev)) prev = e[0]; }); });
      rows = D.rows.map(function (r) {
        var b = cur[r.k] || null, p = r.fid && E.byId[r.fid];
        return { k: r.k, n: r.n, rk: r.rk, pre: r.pre, r: r.r, s: r.s, ls: r.ls || null, sh: r.sh || [], css: r.css, pos: r.pos || (b && b.pos), g: posGroup(r.pos || (b && b.pos)),
          nat: r.nat || (b && b.nat), dob: r.dob || (b && b.dob), ht: r.ht || (b && b.height), wt: r.wt || (b && b.weight), lg: r.lg || (b && b.league), team: r.team || (b && b.team),
          slug: r.slug, b: b, p: p || null, gm: r.gm || null, news: (D.news && D.news['d' + DP.yr(1).slice(2) + ':' + r.k]) || [], grp: lgGroup(r.lg || (b && b.league)), age: ageOn(r.dob || (b && b.dob), DP.yr(1) + '-09-15') };
      });
    }
    // "Last 30 days" counts back from today, not from the board's last update (fifth data audit: from the update it
    // reached back before the November board and matched "Since September")
    var refs = { pre: D ? D.seeded : null, '30': last ? addDays(day, -30) : null, up: prev };
    rows.forEach(function (x) {
      x.m = {};
      Object.keys(refs).forEach(function (w) {
        var then = refs[w] ? rankAt(x.r, refs[w]) : undefined;
        x.m[w] = x.rk === null || x.rk === undefined ? { off: !!D.tkUpdated, then: then } : then === undefined ? { isNew: true } : then === null ? { back: true } : { dr: then - x.rk, then: then };
      });
      x.p0 = ppg(x.b && x.b.last_season); if (x.p0 === null) x.p0 = ppg(x.ls); x.p1 = ppg(x.s);
      // production since a date, from the nightly snapshots of games and points
      x.since = function (date) {
        var a = null; x.sh.forEach(function (e) { if (e[0] <= date) a = e; });
        var z = x.sh[x.sh.length - 1];
        return a && z && z[1] > a[1] ? { gp: z[1] - a[1], g: z[2] - a[2], a: z[3] - a[3], pts: z[4] - a[4], from: a[0] } : null;
      };
    });
    var by = {}; rows.forEach(function (x) { by[x.k] = x; });
    return (cache = { v: E.version, D: D, day: day, own: !!D && D.ranked === false, rows: rows, by: by, last: last, refs: refs });
  };
  // the names on the World Juniors rosters no NHL club has drafted yet: next summer's class (the tracker) and the boards of the years after: for the World Juniors page (pages-season.js)
  DP.wjcClass = function (W) {
    if (!W) return [];
    var V = DP.draftView(), B = (DP.prospects || {}).boards || {}, by = {}, y0 = DP.yr(1), out = [];
    Object.keys(B).sort().reverse().forEach(function (y) { if (y < y0) return; B[y].players.forEach(function (b) { by[DP.draftKey(b.name)] = { y: y, rk: b.rank || null, pos: b.pos, lg: b.league, team: b.team, k: DP.draftKey(b.name) }; }); });
    V.rows.forEach(function (r) { by[r.k] = { y: y0, rk: r.rk || null, pos: r.pos, lg: r.lg, team: r.team, s: r.s, k: r.k, gm: r.gm }; });
    Object.keys(W.rosters || {}).forEach(function (c) { (W.rosters[c] || []).forEach(function (n) { var x = by[DP.draftKey((W.aliases || {})[n] || n)] || by[DP.draftKey(n)]; if (x) out.push(Object.assign({ n: n, c: c }, x)); }); });
    return out.sort(function (a, b) { return a.y - b.y || (a.rk || 999) - (b.rk || 999) || (a.n < b.n ? -1 : 1); });
  };
  function moveHtml(m) {
    if (!m) return '';
    if (m.off) return '<span class="bad" title="No longer on Tankathon\'s board">off</span>';
    if (m.isNew) return '<span class="badge info" title="Not on the board at the start of this window">new</span>';
    if (m.back) return '<span class="good" title="Back on the board">back</span>';
    return m.dr > 0 ? '<span class="good">▲' + m.dr + '</span>' : m.dr < 0 ? '<span class="bad">▼' + (-m.dr) + '</span>' : '<span class="faint">–</span>';
  }
  function reportHref(k, y) { var l = y && y !== DP.E.Y0 + 1; return U.hash('draft', null, { tab: l ? 'later' : undefined, p: k, y: l ? y : undefined }); }
  function nameHtml(x) { return '<a class="plink" href="' + reportHref(x.k) + '">' + esc(x.n) + '</a>' + (x.gm ? ' <span class="badge info" title="' + esc('On ' + U.poss(U.teamName(x.gm)) + ' roster') + '">' + esc(U.teamAbbr(x.gm)) + '</span>' : x.p ? ' <span class="badge" title="In Fantrax\'s player pool already">in Fantrax</span>' : ''); }
  function bioTxt(x) { return [x.pos, x.nat, x.dob ? 'b. ' + new Date(x.dob + '-15T12:00:00Z').toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : '', [x.ht, x.wt ? x.wt + ' lb' : ''].filter(Boolean).join(' · ')].filter(Boolean).map(function (y) { return y.replace(/ /g, '\u00a0'); }).join(' · '); }   // (the month with its year, 6'0" with his weight)
  function noLone(s) { return String(s).replace(/ (\S{1,3})$/, '\u00a0$1'); }   // ("1st-line agitator W": no letter alone on the last line)
  function newsLi(it, who) {
    return '<li class="newsitem"><span class="faint small nd">' + esc(day(it.d)) + '</span><div><a href="' + esc(it.u) + '" target="_blank" rel="noopener">' + esc(it.t) + '</a> ' + (it.k || []).map(tagHtml).join(' ') +
      '<div class="small faint">' + esc(it.s) + (who ? ' · ' + who : '') + '</div></div></li>';
  }
  // last season's league from the board that has the line (one known only from Tankathon has none)
  function lastLg(x) { return (x.b && x.b.last_season && x.b.last_season.league) || ''; }
  function why(x, w) {
    var m = x.m[w], bits = [];
    if (m && m.dr !== undefined && m.dr !== 0) bits.push('#' + m.then + ' → #' + x.rk + ' on Tankathon\'s board');
    if (x.s && x.s.gp) bits.push(line(x.s) + ' (' + U.fmt(x.p1, 2) + ' P/GP) with ' + esc(inLg(x) || '?') + (x.s.nhle !== undefined ? ', NHLe ' + U.fmt(x.s.nhle, 1) : ''));
    if (x.p0 !== null && x.p1 !== null && x.s.gp >= 5) bits.push((x.p1 >= x.p0 ? 'up from ' : 'down from ') + U.fmt(x.p0, 2) + ' P/GP last season' + (lastLg(x) ? ' (' + esc(lastLg(x)) + ')' : ''));
    return bits.join('; ');
  }

  // ---------------------------------------------------------------- page
  DP.pages.draft = {
    title: 'Draft Center',
    render: function (el, hsh) {
      var q = hsh.q, V = DP.draftView(), D = V.D;
      if (q.p) { report(el, V, q.p, +q.y || DP.E.Y0 + 1); return; }
      // its five buttons are in the row under the tabs (HUBS in app.js); "Past drafts" is our own and the NHL's last one (d=nhl), "Later classes" the two after the next (y=)
      var tab = q.tab || '';
      var h = '<div class="page-head"><h1>' + DP.pageHead('draft') + '</h1><p class="sub">' + (tab === 'day' ? 'The league\'s ' + DP.draftDay.year() + ' prospect draft, pick by pick: who is on the clock, who is left, and who took whom. The draft itself runs on Fantrax.</p></div>' : tab === 'news' ? 'Headlines about the ' + DP.yr(1) + ' NHL draft class, the two after it and the ' + DP.yr(0) + ' draftees.</p></div>' :
        tab === 'league' ? 'How our own prospect drafts turned out so far, pick by pick, and how the ' + DP.yr(0) + ' NHL draft class is doing.</p></div>' : tab === 'later' ? 'The names to know for the ' + DP.yr(2) + ' and ' + DP.yr(3) + ' NHL drafts, long before anyone can pick them.</p></div>' : 'The ' + DP.yr(1) + ' NHL draft class followed all season: Tankathon\'s live board' + (D && D.tkUpdated ? ' (updated ' + esc(day(D.tkUpdated)) + ')' : '') + ', this season\'s stats, and who is rising and falling.</p></div>');
      el.innerHTML = h + '<div id="dc-body"></div>';
      var body = U.qs('#dc-body', el);
      if (tab === 'day') DP.draftDay.render(body, q);   // pages-draftday.js
      else if (tab === 'news') newsTab(body, V, q);
      else if (tab === 'league') pastDrafts(body, q);
      else if (tab === 'later') laterClasses(body, +q.y === DP.E.Y0 + 3 ? +q.y : DP.E.Y0 + 2);
      else classTab(body, V, q);
    }
  };

  // ---------------------------------------------------------------- 2027 class
  function classTab(box, V, q) {
    var D = V.D, me = DP.state.team, w = q.w && V.refs[q.w] ? q.w : 'pre';
    if (!D || !V.rows.length) { box.innerHTML = '<div class="callout warn">The ' + DP.yr(1) + ' class (data/draft.js) didn\'t load. It is refreshed every night.</div>'; return; }
    var rows = V.rows, on = rows.filter(function (x) { return x.rk; }), css = (D.status.css || []), cssN = css.reduce(function (s, c) { return s + (c.n || 0); }, 0);
    var mv = function (x) { var m = x.m[w]; return m && m.dr !== undefined ? m.dr : null; };
    var risers = on.filter(function (x) { return mv(x) > 0; }).sort(function (a, b) { return mv(b) - mv(a) || a.rk - b.rk; }).slice(0, 8);
    var fallers = rows.filter(function (x) { return mv(x) < 0; }).sort(function (a, b) { return mv(a) - mv(b); }).slice(0, 8);
    // (a tester who came for a mock draft never found it: the link was the last words of the cut-off text at the top)
    // (tiles for the biggest riser and faller, the top scorer and a count of headlines stood here: all in the lists, the table and the News wire)
    var h = (me ? DP.yourPicks.html(me) : '<p class="small muted"><a class="btn sm" id="dc-mock" href="#/mock">' + ui.icon('mock') + ' Try a mock draft</a> Our ' + DP.yr(1) + ' draft, you against the other ' + (DP.E.teams.length - 1) + ' teams.</p>') +
      (!on.length ? '<p class="small muted"><a href="' + esc(D.status.tk.url) + '" target="_blank" rel="noopener">Tankathon\'s</a> ' + DP.yr(1) + ' board isn\'t in yet: its page turns to a new class after the June draft, and it is asked every night. Until then, these are the players of our own early list, in its order.</p>' :
        D.status.tk.ok ? '' : '<p class="small bad">Tankathon could not be read last night; showing the last good board.</p>') + '<details class="fine"><summary>What the columns mean</summary><p>' +
      (on.length ? on.length + ' players on <a href="' + esc(D.status.tk.url) + '" target="_blank" rel="noopener">Tankathon\'s ' + DP.yr(1) + ' big board</a>, checked every night since ' + esc(day(D.seeded)) + '. ' : '') + 'Rank and this season\'s stats are Tankathon\'s; <b>NHLe</b> is Tankathon\'s NHL-equivalent points over 82 games at this season\'s pace. ' +
      (cssN ? 'NHL Central Scouting\'s list is in (' + css.map(function (c) { return c.cat + ' ' + c.n; }).join(', ') + ').' : 'NHL Central Scouting hasn\'t published its ' + DP.yr(1) + ' list yet (its midterm ranking usually comes out in January); it appears here the night it does.') +
      ' <b>Preseason</b> = ' + (V.own ? 'our own early order of the class' : 'the September consensus of four boards') + '. Style, ceiling and notes are Dynasty Puck HQ\'s fantasy read, not facts.</p></details>';
    if (on.length) h += '<div class="controls"><div class="seg">' + WIN.map(function (x) { return '<button data-w="' + x[0] + '" class="' + (x[0] === w ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div><span class="small muted">' +
      (w === 'pre' ? 'vs Tankathon\'s board on ' + day(D.seeded) : w === '30' ? 'vs Tankathon\'s board on ' + day(V.refs['30']) : 'vs Tankathon\'s board before its ' + day(V.last) + ' update (' + day(V.refs.up) + ')') + '</span></div>';
    var card = function (title, list, up) {
      return '<div class="card"><h2>' + title + '</h2>' + (list.length ? '<ul class="list-plain mvlist">' + list.map(function (x, i) {
        return '<li class="' + ui.xm(i, 4) + '"><b>' + (up ? '<span class="good">▲' + mv(x) + '</span>' : '<span class="bad">▼' + (-mv(x)) + '</span>') + '</b> ' + (x.rk ? '#' + x.rk + ' ' : '') + nameHtml(x) + ' <span class="faint small">' + esc((x.pos || '') + ' · ' + inLg(x)) + '</span><br><span class="small muted">' + why(x, w) + '</span></li>';
      }).join('') + '</ul>' + ui.xmore(list.length, 4) : '<p class="small muted">No moves in this window yet. The board history starts ' + esc(day(D.seeded)) + ' and grows every time Tankathon re-ranks.</p>') + '</div>';
    };
    if (on.length) h += '<div class="grid g2">' + card('Risers', risers, true) + card('Fallers', fallers, false) + '</div>';
    h += '<div class="u-mt card flush"><h2>The class</h2><div id="c27" class="u-pad u-padb"></div></div>';
    box.innerHTML = h;
    U.qsa('[data-w]', box).forEach(function (b) { b.addEventListener('click', function () { DP.go('draft', null, { w: b.dataset.w === 'pre' ? undefined : b.dataset.w }); }); });
    // the League pick column fills in once its 300 mock drafts are run (a slice at a time; kept after the first time)
    var proj = DP.mockProjectionReady() ? DP.mockProjection() : null, tbl;
    tbl = ui.table(U.qs('#c27', box), {
      rows: rows, sort: on.length ? 'rk' : 'pre', desc: false, page: 50, phPage: 15, csv: 'draft-' + DP.yr(1) + '-class.csv', search: function (x) { return x.n + ' ' + (x.team || '') + ' ' + (x.lg || '') + ' ' + (x.nat || ''); },
      filters: [{ l: 'Pos', opts: [['', 'All'], ['F', 'Forwards'], ['D', 'Defense'], ['G', 'Goalies']], fn: function (x, v) { return x.g === v; } },
        { l: 'League', opts: [['', 'All'], ['CHL', 'CHL'], ['USHL', 'USHL'], ['NCAA', 'NCAA'], ['Europe', 'Europe'], ['Other', 'Other']], fn: function (x, v) { return x.grp === v; } },
        { l: 'Move', opts: [['', 'All'], ['up', 'Rising'], ['down', 'Falling'], ['new', 'New to the board']], fn: function (x, v) { var m = x.m[w]; return v === 'up' ? m.dr > 0 : v === 'down' ? m.dr < 0 || m.off : m.isNew; } }],
      rowCls: function (x) { return x.gm && x.gm === me ? 'mine' : ''; },
      cols: [{ k: 'rk', l: '#', title: 'Rank', cls: 'num', asc: true, v: function (x) { return x.rk || 999; }, f: function (x) { return x.rk ? x.rk : '<span class="faint">–</span>'; }, csv: function (x) { return x.rk || ''; } },
        { k: 'n', l: 'Player', cls: 'cw-n', v: function (x) { return x.n; }, f: function (x) { return nameHtml(x) + '<br><span class="faint small">' + esc(bioTxt(x)) + '</span>'; } },
        { k: 'mv', l: 'Move', cls: 'num', v: function (x) { return mv(x) === null ? (x.m[w].isNew ? 0.5 : -999) : mv(x); }, f: function (x) { return moveHtml(x.m[w]); }, csv: function (x) { return mv(x); } },
        { k: 'team', l: 'Team', v: function (x) { return (x.lg || '') + ' ' + (x.team || ''); }, f: function (x) { return '<span class="small">' + esc(x.team || '') + (x.lg ? ' <span class="faint">(' + esc(x.lg) + ')</span>' : '') + '</span>'; } },
        { k: 'line', l: 'This season', v: function (x) { return x.s ? x.s.pts : null; }, f: function (x) { return x.s ? '<span class="small nw">' + esc(line(x.s)) + '</span>' : x.ls ? '<span class="faint small" title="' + esc(x.ls.season + ': ' + line(x.ls)) + '">no games yet</span>' : x.g === 'G' ? '<span class="faint small">no goalie stats</span>' : '<span class="faint small">–</span>'; }, csv: function (x) { return line(x.s); } },
        { k: 'ppg', l: 'P/GP', cls: 'num', v: function (x) { return x.p1; }, f: function (x) { return x.p1 === null ? '–' : U.fmt(x.p1, 2) + (x.p0 !== null && x.s.gp >= 5 ? ' <span class="small ' + (x.p1 >= x.p0 ? 'good' : 'bad') + '" title="' + esc('Last season ' + U.fmt(x.p0, 2) + (lastLg(x) ? ' in the ' + lastLg(x) : '')) + '">' + (x.p1 >= x.p0 ? '▲' : '▼') + '</span>' : ''); } },
        { k: 'nhle', l: 'NHLe', cls: 'num', title: 'Tankathon\'s NHL equivalency: NHL points over 82 games at this season\'s pace and league', v: function (x) { return x.s && x.s.nhle !== undefined ? x.s.nhle : null; }, f: function (x) { return x.s && x.s.nhle !== undefined ? U.fmt(x.s.nhle, 1) : '–'; } },
        { k: 'pre', l: 'Preseason', cls: 'num', title: V.own ? 'Our own early order of the class' : 'September consensus rank of four public boards', v: function (x) { return x.pre || null; }, f: function (x) { return x.pre ? '#' + x.pre : '<span class="faint">–</span>'; } },
        { k: 'css', l: 'Central Scouting', v: function (x) { return x.css ? x.css.rank : null; }, f: function (x) { return x.css ? '#' + x.css.rank + ' <span class="faint small">' + esc(['', 'NA', 'Intl', 'NA G', 'Intl G'][x.css.cat]) + '</span>' : '<span class="faint small">' + (cssN ? '–' : 'Jan') + '</span>'; } },
        { k: 'proj', l: 'League pick', cls: 'num', title: 'Where he goes in 300 simulated ' + DP.yr(1) + ' league drafts (Mock Draft model): median pick, and the share of mocks he is taken in round 1', v: function (x) { var p = proj && proj.by['c:' + x.k]; return p && p.med ? p.med : 99; }, f: function (x) { if (!proj) return '<span class="faint small">…</span>'; var p = proj.by['c:' + x.k]; return p && p.med ? '<span class="nw">' + DP.pickLabel(p.med) + '</span> <span class="faint small">' + U.odds(p.r1) + ' R1</span>' : '<span class="faint small">' + (x.gm ? 'owned' : 'undrafted') + '</span>'; }, csv: function (x) { var p = proj && proj.by['c:' + x.k]; return p && p.med ? p.med : ''; } },
        { k: 'prof', l: 'Profile', cls: 'cw-m', v: function (x) { return x.b ? x.b.ceiling || '' : ''; }, f: function (x) { return x.b && x.b.ceiling && x.b.ceiling !== 'TBD' ? '<span class="small">' + esc(noLone(x.b.style || '')) + '<br><span class="faint">Ceiling: ' + esc(noLone(x.b.ceiling)) + '</span></span>' : '<span class="faint small">–</span>'; } },
        { k: 'news', l: 'News', cls: 'num', title: 'Headlines in the last 45 days', v: function (x) { return x.news.length; }, f: function (x) { return x.news.length ? '<a href="' + reportHref(x.k) + '">' + x.news.length + '</a>' : ''; } }]
        .filter(function (c) { return cssN || c.k !== 'css'; }) // no Central Scouting column until its first list is out
    });
    var alive = function () { return document.body.contains(box); };
    if (proj) DP.yourPicks.fill(box, proj);
    else setTimeout(function () { if (alive()) DP.mockProjection(function (P) { proj = P; DP.yourPicks.fill(box, P); tbl.update(); }, alive); }, 0);
  }

  // ---------------------------------------------------------------- one player's report
  function rankChart(r, D) {
    var pts = (r || []).filter(function (e) { return e[1] !== null; });
    if (pts.length < 2) return '';
    var W = 320, H = 90, d0 = new Date(pts[0][0] + 'T12:00:00Z'), d1 = new Date((D.tkUpdated > pts[pts.length - 1][0] ? D.tkUpdated : pts[pts.length - 1][0]) + 'T12:00:00Z');
    var lo = Math.min.apply(null, pts.map(function (e) { return e[1]; })), hi = Math.max.apply(null, pts.map(function (e) { return e[1]; }));
    if (hi - lo < 6) { lo = Math.max(1, lo - 3); hi = lo + 6; }
    var sx = function (d) { return 30 + (new Date(d + 'T12:00:00Z') - d0) / Math.max(1, d1 - d0) * (W - 44); }, sy = function (v) { return 10 + (v - lo) / (hi - lo) * (H - 28); };
    var path = '', prev = null;
    pts.forEach(function (e) { var x = sx(e[0]).toFixed(1), y = sy(e[1]).toFixed(1); path += prev === null ? 'M' + x + ',' + y : 'H' + x + 'V' + y; prev = y; });
    path += 'H' + (W - 14);
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" style="max-width:420px" role="img" aria-label="Tankathon rank over time"><text x="2" y="' + (sy(lo) + 4) + '" class="ax">#' + lo + '</text><text x="2" y="' + (sy(hi) + 4) + '" class="ax">#' + hi + '</text>' +
      '<path d="' + path + '" fill="none" stroke="var(--accent)" stroke-width="2"/>' + pts.map(function (e) { return '<circle cx="' + sx(e[0]).toFixed(1) + '" cy="' + sy(e[1]).toFixed(1) + '" r="3" fill="var(--accent)"><title>' + esc(day(e[0]) + ': #' + e[1]) + '</title></circle>'; }).join('') +
      '<text x="30" y="' + (H - 4) + '" class="ax">' + esc(day(pts[0][0])) + '</text><text x="' + (W - 14) + '" y="' + (H - 4) + '" class="ax" text-anchor="end">' + esc(day(D.tkUpdated)) + '</text></svg>';
  }
  // a draft-class prospect's tiles, on his page and in the quick view (p: his line in the mock's projection; null = leave it out; mini: the season is in the line below)
  function tilesHtml(V, x, m, p, mini) {
    var D = V.D;
    return '<div class="stats">' +
      DP.statTile('Tankathon rank', x.rk ? '#' + x.rk : D.tkUpdated ? 'off the board' : '–', !D.tkUpdated ? 'its ' + DP.yr(1) + ' board isn\'t in yet' : m.dr !== undefined ? (m.dr ? (m.dr > 0 ? '▲' : '▼') + Math.abs(m.dr) + ' since ' + day(D.seeded) + ' (#' + m.then + ')' : 'same as ' + day(D.seeded)) : m.isNew ? 'new since ' + day(D.seeded) : '') +
      DP.statTile(V.own ? 'Preseason' : 'Preseason consensus', x.pre ? '#' + x.pre : '–', V.own ? 'our own early order' : 'four boards, September') +
      DP.statTile('Central Scouting', x.css ? '#' + x.css.rank : '–', x.css ? ['', 'North American skaters', 'International skaters', 'North American goalies', 'International goalies'][x.css.cat] + ', ' + x.css.kind : 'first list due in January') +
      (mini ? '' : DP.statTile('This season', x.s ? x.s.pts + ' pts' : '–', x.s ? line(x.s) + (x.s.nhle !== undefined ? ' · NHLe ' + U.fmt(x.s.nhle, 1) : '') : x.ls ? 'no games yet this season' : x.g === 'G' ? 'Tankathon shows no goalie stats' : '')) +
      (p === null ? '' : DP.statTile('League pick (mock model)', p && p.med ? DP.pickLabel(p.med) : x.gm ? 'owned' : 'undrafted', p && p.med ? 'range ' + DP.pickLabel(p.p10) + ' to ' + DP.pickLabel(p.p90) + ' · round 1 in ' + U.pct(p.r1) + ' of mocks' : p ? 'taken in ' + U.pct(p.any) + ' of mocks' : '')) + '</div>';
  }
  // the quick view of a name in the draft class (quick.js)
  DP.quickFor = DP.quickFor || {};
  DP.quickFor.draft = function (k, nameOnly) {
    var V = DP.draftView(), x = V.by[k]; if (!x) return null;
    var o = { id: 'draft:' + k, n: x.n, href: reportHref(k) }; if (nameOnly) return o;
    var me = DP.state.team, ready = DP.mockProjectionReady(), b = x.b, L = b && b.last_season && b.last_season.gp ? b.last_season : null, s = x.s, star = 'c:' + k, on = me && queueOf(me).indexOf(star) >= 0;
    var cells = function (s) { return DP.quickCells([['GP', s.gp], ['G', s.g], ['A', s.a], ['P', s.pts], ['P/GP', s.gp ? U.fmt(s.pts / s.gp, 2) : '–']]); };
    o.html = '<div class="phead"><div><h2>' + esc(x.n) + '</h2><div class="muted small">' + esc(DP.yr(1) + ' NHL draft class · ' + bioTxt(x)) + '</div></div></div><div class="qv-c">' +
      (x.gm ? U.teamChip(x.gm, { b: 1 }) : '<span class="badge info">' + (x.p ? 'In Fantrax, unowned' : 'Not in Fantrax yet') + '</span>') + (x.team || x.lg ? ' <span class="small">' + esc(inLg(x)) + '</span>' : '') + '</div>' +
      tilesHtml(V, x, x.m.pre, ready ? DP.mockProjection().by[star] : null, true) +
      (s && s.gp ? '<h3 class="lab">' + DP.sy(0) + ' so far' + (s.nhle !== undefined ? ' · NHLe ' + U.fmt(s.nhle, 1) : '') + '</h3>' + cells(s) : '') + (L ? '<h3 class="lab">' + esc(L.season) + ', ' + esc(L.league || L.team || '') + '</h3>' + cells(L) : '') +
      (b && b.style ? '<p class="small"><b>' + esc(b.style) + '</b>' + (b.cats && b.cats.length ? ' · helps ' + b.cats.map(esc).join(', ') : '') + ' <span class="badge">opinion</span></p>' : '') +
      (x.news.length ? '<ul class="list-plain small">' + newsLi(x.news[0]) + '</ul>' : '') +
      '<div class="qv-b"><a class="btn primary" href="' + o.href + '">Full report</a>' + (me && !x.gm ? '<button type="button" class="btn star' + (on ? ' on' : '') + '" data-dq="' + esc(star) + '" aria-pressed="' + !!on + '">' + (on ? '★ On your draft list' : '☆ Draft list') + '</button>' : '') + '</div>';
    return o;
  };
  // his star is the one on the Mock Draft and Draft day pages
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-dq]'), me = DP.state.team; if (!b || !me) return;
    var q = queueOf(me).slice(), i = q.indexOf(b.dataset.dq), on = i < 0; if (on) q.push(b.dataset.dq); else q.splice(i, 1);
    U.store.set('mockq_' + me, q); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.textContent = on ? '★ On your draft list' : '☆ Draft list';
    U.toast(on ? 'On your list for the Mock Draft and Draft day' : 'Off your draft list');
  });
  function report(el, V, k, y) {
    var D = V.D, x = y === DP.E.Y0 + 1 ? V.by[k] : null, B = ((DP.prospects || {}).boards || {})[y] || {}, b = x ? x.b : (B.players || []).filter(function (r) { return DP.draftKey(r.name) === k; })[0];
    if (!x && !b) { el.innerHTML = '<p><a href="#/draft">← Draft Center</a></p><div class="callout bad">That player isn\'t on the ' + y + ' board.</div>'; return; }
    var name = x ? x.n : b.name, news = x ? x.news : ((D && D.news && D.news['d' + (y % 100) + ':' + k]) || []);
    document.title = name + ' · Draft Center · Dynasty Puck HQ';
    var h = '<p><a href="' + U.hash('draft', null, y === DP.E.Y0 + 1 ? {} : { tab: 'later', y: y }) + '">← ' + (y === DP.E.Y0 + 1 ? DP.yr(1) + ' class' : y + ' watch list') + '</a></p>' + (x && DP.trailBar ? DP.trailBar({ id: 'draft:' + k }) : '') + '<div class="page-head"><h1>' + esc(name) + '</h1><p class="sub">' + esc(y + ' NHL draft class') +
      (x ? ' · ' + esc(bioTxt(x)) + ' · ' + esc(inLg(x)) : ' · ' + esc([b.pos, b.team, b.league].filter(Boolean).join(' · '))) +
      (x && x.gm ? ' · <span class="badge info">on ' + esc(U.teamName(x.gm)) + '</span>' : x && x.p ? ' · already in Fantrax\'s player pool' : '') + '</p></div>';
    if (x) {
      var p = DP.mockProjection().by['c:' + k], m = x.m.pre, sn = x.since(addDays(V.last, -14));
      h += tilesHtml(V, x, m, p);
      h += '<div class="grid g2"><div class="card"><h2>Rank on Tankathon\'s board</h2>' + (rankChart(x.r, D) || '<p class="small muted">One board so far' + (x.rk ? ' (#' + x.rk + ')' : '') + '. The line fills in each time Tankathon re-ranks.</p>') +
        '<p class="small muted">' + x.r.map(function (e) { return esc(day(e[0])) + ': ' + (e[1] === null ? 'off' : '#' + e[1]); }).join(' · ') + '</p></div>';
      h += '<div class="card"><h2>Production</h2><div class="tbl-wrap"><table class="t"><thead><tr><th>Season</th><th>Team</th><th class="num">GP</th><th class="num">G</th><th class="num">A</th><th class="num">P</th><th class="num">P/GP</th></tr></thead><tbody>' +
        (x.s ? '<tr><td>' + DP.sy(0) + '</td><td>' + esc(inLg(x)) + '</td><td class="num">' + x.s.gp + '</td><td class="num">' + x.s.g + '</td><td class="num">' + x.s.a + '</td><td class="num"><b>' + x.s.pts + '</b></td><td class="num">' + U.fmt(x.p1, 2) + '</td></tr>' : '') +
        (!(x.b && x.b.last_season && x.b.last_season.gp) && x.ls ? '<tr><td>' + esc(x.ls.season) + '</td><td class="faint">(Tankathon)</td><td class="num">' + x.ls.gp + '</td><td class="num">' + x.ls.g + '</td><td class="num">' + x.ls.a + '</td><td class="num">' + x.ls.pts + '</td><td class="num">' + U.fmt(x.ls.pts / x.ls.gp, 2) + '</td></tr>' : '') +
        (x.b && x.b.last_season && x.b.last_season.gp ? (function (s) { return '<tr><td>' + esc(s.season) + '</td><td>' + esc((s.team || '') + ' (' + (s.league || '') + ')') + '</td><td class="num">' + s.gp + '</td><td class="num">' + s.g + '</td><td class="num">' + s.a + '</td><td class="num">' + s.pts + '</td><td class="num">' + U.fmt(s.pts / s.gp, 2) + '</td></tr>'; })(x.b.last_season) : '') +
        '</tbody></table></div><p class="small muted">' + (sn ? 'Since ' + esc(day(sn.from)) + ': ' + sn.gp + ' GP, ' + sn.g + '-' + sn.a + '-' + sn.pts + '. ' : '') + 'This season from Tankathon (one league per season); last season from the September board' + (x.slug ? ' · <a href="https://www.tankathon.com/nhl/players/' + esc(x.slug) + '" target="_blank" rel="noopener">Tankathon page ↗</a>' : '') + '.</p></div></div>';
    }
    if (b) {
      h += '<div class="u-mt card"><h2>Fantasy profile <span class="badge">opinion</span></h2><p><b>' + esc(b.style || '') + '</b>' + (b.cats && b.cats.length ? ' · helps ' + b.cats.map(esc).join(', ') : '') + (b.ceiling ? ' · ceiling: ' + esc(b.ceiling) : '') + (b.comp ? ' · comparison: ' + esc(b.comp) : '') + '</p>' +
        (b.note ? '<p class="small">' + esc(b.note) + '</p>' : '') + (b.tags && b.tags.length ? '<p>' + b.tags.map(function (t) { return '<span class="chip">' + esc(t) + '</span>'; }).join(' ') + '</p>' : '') +
        '<p class="small muted">September sources: ' + (b.sources || []).map(function (s) { var n = esc(s.name + (s.rank ? ' #' + s.rank : '')); return s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + n + '</a>' : n; }).join(' · ') + '. The profile is Dynasty Puck HQ\'s read of those write-ups for our categories, not a fact.</p></div>';
    }
    h += '<div class="u-mt card"><h2>Headlines</h2>' + (news.length ? '<ul class="list-plain">' + news.map(function (it) { return newsLi(it); }).join('') + '</ul>' : '<p class="small muted">No headlines in the last 45 days. The news scraper checks ' + (D ? D.sources.length : 'about 50') + ' public sources every night for his full name.</p>') + '</div>';
    el.innerHTML = h;
  }

  // ---------------------------------------------------------------- news wire
  function newsTab(box, V, q) {
    var D = V.D, R = DP.radar, E = DP.E, cls = q.cls || '', tag = q.tag || '', byU = {}, list = [];
    var add = function (it, who, c) { var g = byU[it.u]; if (!g) { g = byU[it.u] = { it: it, who: [], cls: {}, w: 0 }; list.push(g); } if (g.who.indexOf(who) < 0) g.who.push(who); g.cls[c] = 1; g.w = Math.max(g.w, it.w || 1); };
    V.rows.forEach(function (x) { x.news.forEach(function (it) { add(it, nameHtml(x), DP.yr(1)); }); });
    [DP.E.Y0 + 2, DP.E.Y0 + 3].forEach(function (y) {
      (((DP.prospects || {}).boards || {})[y] || { players: [] }).players.forEach(function (b) {
        var k = DP.draftKey(b.name); ((D && D.news && D.news['d' + (y % 100) + ':' + k]) || []).forEach(function (it) { add(it, '<a class="plink" href="' + reportHref(k, y) + '">' + esc(b.name) + '</a> <span class="faint">(' + y + ')</span>', String(y)); });
      });
    });
    if (R) { // the 2026 class: the Prospect Radar's headlines
      var RV = DP.radarView();
      ((DP.prospects || {})['draft' + DP.yr(0)] || []).forEach(function (r) {
        var row = RV.by[r.fid] || RV.by['n' + r.nhl]; if (!row) return;
        row.news.forEach(function (it) { add(it, '<a class="plink" href="' + U.hash('radar', null, { p: row.key }) + '">' + esc(row.p.n) + '</a> <span class="faint">(' + DP.yr(0) + ' #' + r.ov + ')</span>', DP.yr(0)); });
      });
    }
    list.sort(function (a, b) { return a.it.d < b.it.d ? 1 : a.it.d > b.it.d ? -1 : b.w - a.w; });
    var tags = {}; list.forEach(function (g) { (g.it.k || []).forEach(function (t) { tags[t] = (tags[t] || 0) + 1; }); });
    var shown = list.filter(function (g) { return (!cls || g.cls[cls]) && (!tag || (g.it.k || []).indexOf(tag) >= 0); });
    var set = function (o) { DP.go('draft', null, Object.assign({ tab: 'news', cls: cls || undefined, tag: tag || undefined }, o)); };
    var h = '<p class="small muted">From NHL.com and ' + (D ? D.sources.length - 1 : 'about 50') + ' public feeds (league sites, junior and college hockey, scouting services, team blogs), checked every night' + (D && D.newsAsOf ? ', last ' + esc(U.date(new Date(D.newsAsOf))) : '') + '. A headline counts when the player\'s full name is in it, or in the summary under a headline about prospects or the draft. Only the headline and link are kept, and headlines never change a ranking. Kept for 45 days.</p>';
    h += '<div class="controls"><div class="seg">' + [['', 'All'], [DP.yr(1), DP.yr(1)], [DP.yr(2), DP.yr(2)], [DP.yr(3), DP.yr(3)], [DP.yr(0), DP.yr(0) + ' draftees']].map(function (c) { return '<button data-cls="' + c[0] + '" class="' + (c[0] === cls ? 'on' : '') + '">' + c[1] + '</button>'; }).join('') + '</div>' +
      (Object.keys(tags).length ? '<label>Tag <select id="nw-tag"><option value="">All</option>' + Object.keys(tags).sort().map(function (t) { return '<option value="' + esc(t) + '"' + (t === tag ? ' selected' : '') + '>' + esc(t) + ' (' + tags[t] + ')</option>'; }).join('') + '</select></label>' : '') + '</div>';
    h += '<div class="card">' + (shown.length ? '<ul class="list-plain">' + shown.slice(0, 120).map(function (g, i) { return newsLi(g.it, g.who.join(', ')).replace('<li class="newsitem', '<li class="newsitem' + ui.xm2(i, 20, 50)); }).join('') + '</ul>' + ui.xmore2(Math.min(shown.length, 120), 20, 50, 'headlines') : '<p class="muted">No headlines for this filter in the last 45 days.</p>') + '</div>';
    box.innerHTML = h;
    U.qsa('[data-cls]', box).forEach(function (b) { b.addEventListener('click', function () { set({ cls: b.dataset.cls || undefined }); }); });
    var ts = U.qs('#nw-tag', box); if (ts) ts.addEventListener('change', function () { set({ tag: ts.value || undefined }); });
    void E;
  }

  // ---------------------------------------------------------------- past drafts: our own, newest first, and the NHL's last one
  function pick1(box, label, id, opts, cur, go) {   // one choice on top of a view, and the box under it
    box.innerHTML = '<div class="controls"><label>' + label + ' <select id="' + id + '">' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === cur ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label></div><div id="' + id + '-in"></div>';
    U.qs('#' + id, box).addEventListener('change', function (e) { go(e.target.value); });
    return U.qs('#' + id + '-in', box);
  }
  function pastDrafts(box, q) {
    var D = (DP.league && DP.league.drafts) || {}, L = Object.keys(D).sort().reverse(), nhl = q.d === 'nhl', which = q.d && D[q.d] ? q.d : D[DP.yr(0)] ? DP.yr(0) : String(DP.E.curveYear());
    var b = pick1(box, 'Draft', 'pd-w', L.map(function (k) { return [k, D[k].name]; }).concat([['nhl', DP.yr(0) + ' NHL draft']]), nhl ? 'nhl' : which, function (v) { DP.go('draft', null, { tab: 'league', d: v }); });
    if (nhl) nhl26Tab(b); else leagueDrafts(b, which);
  }
  function laterClasses(box, y) {
    boardTab(pick1(box, 'Class', 'lc-y', [2, 3].map(function (k) { return [DP.yr(k), DP.yr(k) + ' NHL draft']; }), String(y), function (v) { DP.go('draft', null, { tab: 'later', y: v }); }), y);
  }

  // ---------------------------------------------------------------- 2026 NHL draft: the class this season
  function nhl26Tab(box) {
    var E = DP.E, PR = DP.prospects || {}, me = DP.state.team, picks = PR['draft' + DP.yr(0)] || [], RV = DP.radar ? DP.radarView() : null;
    var rowOf = function (r) { return RV ? RV.by[r.fid] || RV.by['n' + r.nhl] || null : null; };
    var lineTxt = function (row) { var l = row && row.lines[0]; if (!l) return ''; return row.p.slot === 'G' ? l[0] + ' ' + l[2] + ' GP, ' + l[3] + ' W, ' + U.rate(l[5]) : l[0] + ' ' + l[2] + ' GP, ' + l[3] + '-' + l[4] + '-' + l[5]; };
    if (!picks.length) { box.innerHTML = '<div class="callout">The ' + DP.yr(0) + ' NHL Draft\'s picks aren\'t in the data yet. They come with a nightly update after the draft.</div>'; return; }
    box.innerHTML = '<p class="small muted">' + picks.length + ' picks (NHL API). "League" = the Dynasty Puck team that owns him now. <b>This season</b> and <b>Rank</b> are the ones under Prospects (scored again every night; ▲▼ = rank change over 30 days). Scouting notes, styles and risers/fallers are the pre-draft notes from the old Prospect app.</p><div id="d26"></div>';
    ui.table(U.qs('#d26', box), {
      rows: picks, sort: 'ov', desc: false, csv: 'nhl-draft-' + DP.yr(0) + '.csv', page: 64, search: function (r) { return r.n + ' ' + r.team + ' ' + (r.club || '') + ' ' + (r.gm || ''); },
      filters: [{ l: 'Round', opts: [['', 'All'], ['1', '1'], ['2', '2'], ['3', '3'], ['4+', '4+']], fn: function (r, v) { return v === '4+' ? r.rd >= 4 : r.rd === +v; } },
        { l: 'League status', opts: [['', 'All'], ['owned', 'Owned in league'], ['avail', 'Unowned']], fn: function (r, v) { return v === 'owned' ? !!r.gm : !r.gm; } }],
      rowCls: function (r) { return r.gm && r.gm === me ? 'mine' : ''; },
      cols: [{ k: 'ov', l: '#', title: 'Pick number', cls: 'num', v: function (r) { return r.ov; } },
        { k: 'n', l: 'Player', v: function (r) { return r.n; }, f: function (r) { var p = r.fid && E.byId[r.fid], row = rowOf(r); return (p ? ui.plink(p) : row ? '<a class="plink" href="' + U.hash('radar', null, { p: row.key }) + '">' + esc(r.n) + '</a>' : '<b>' + esc(r.n) + '</b>') + ' <span class="faint small">' + esc((r.pos || '') + ' · ' + (r.nat || '') + ' · ' + r.team) + '</span>'; } },
        { k: 'gm', l: 'League', v: function (r) { return r.gm || 'zz'; }, f: function (r) { return r.gm ? U.teamLabel(r.gm) : '<span class="faint">unowned</span>'; } },
        { k: 'now', l: 'This season', v: function (r) { var row = rowOf(r), l = row && row.lines[0]; return l ? l[5] : null; }, f: function (r) { var t = lineTxt(rowOf(r)); return t ? '<span class="small nw">' + esc(t) + '</span>' : '<span class="faint small">–</span>'; }, csv: function (r) { return lineTxt(rowOf(r)); } },
        { k: 'radar', l: 'Rank', cls: 'num', title: 'Rank among all prospects, as under Prospects, and its change over 30 days', v: function (r) { var row = rowOf(r); return row ? row.rank : null; }, f: function (r) { var row = rowOf(r); if (!row) return '–'; var d = row.d['30']; return '<a href="' + U.hash('radar', null, { p: row.key }) + '">#' + row.rank + '</a>' + (d && d.dr ? ' <span class="small ' + (d.dr > 0 ? 'good' : 'bad') + '">' + (d.dr > 0 ? '▲' : '▼') + Math.abs(d.dr) + '</span>' : ''); } },
        { k: 'stock', l: 'Prospect value', cls: 'num hw1', title: 'His dynasty value as a prospect on a $0 minors contract, with a whole season counted: one scale for every prospect, owned or not', v: function (r) { var row = rowOf(r); return row ? row.stock : null; }, f: function (r) { var row = rowOf(r); return row ? U.fmt(row.stock, 1) : '–'; } },
        { k: 'pre', l: 'Pre-draft rank', cls: 'num', v: function (r) { return r.pre ? r.pre.rank : null; }, f: function (r) { return r.pre ? r.pre.rank + (r.pre.rank - r.ov >= 10 ? ' <span class="badge good" title="Went earlier than the pre-draft rank">↑</span>' : r.ov - r.pre.rank >= 10 ? ' <span class="badge warn" title="Slid past the pre-draft rank">↓</span>' : '') : '–'; } },
        { k: 'style', l: 'Style', cls: 'nw', v: function (r) { return r.pre ? r.pre.style : ''; }, f: function (r) { return r.pre ? '<span class="small">' + esc(r.pre.style) + '</span>' : ''; } },
        { k: 'note', l: 'Scouting note', cls: 'cw-l', v: null, f: function (r) { return r.pre ? ui.clampTxt(esc(r.pre.note) + (r.pre.stock ? ' <i class="muted">' + esc(r.pre.stock) + '</i>' : ''), 'small') : ''; } }]
    });
  }

  // ---------------------------------------------------------------- 2028 / 2029 watch lists
  function boardTab(box, y) {
    var D = DP.draft, b = ((DP.prospects || {}).boards || {})[y];
    if (!b || !b.players || !b.players.length) { box.innerHTML = '<div class="callout warn">The ' + y + ' board will appear here after the next data build.</div>'; return; }
    var news = function (r) { return (D && D.news && D.news['d' + (y % 100) + ':' + DP.draftKey(r.name)]) || []; };
    box.innerHTML = '<p class="small muted">' + esc(b.note || '') + ' Updated ' + esc(b.updated || '') + '. Sources: ' + (b.sources || []).map(function (s) { return '<a target="_blank" rel="noopener" href="' + esc(s.url) + '">' + esc(s.name) + '</a>'; }).join(', ') + '. Stats are from the listed sources; style, categories, ceiling, comparison and notes are fantasy-focused analysis, not facts. News = headlines in the last 45 days.</p><div id="bd"></div>';
    ui.table(U.qs('#bd', box), {
      rows: b.players, sort: 'rank', desc: false, csv: 'draft-board-' + y + '.csv', page: 80, search: function (r) { return r.name + ' ' + (r.team || '') + ' ' + (r.league || ''); },
      filters: [{ l: 'Pos', opts: [['', 'All'], ['F', 'Forwards'], ['D', 'Defense'], ['G', 'Goalies']], fn: function (r, v) { return posGroup(r.pos) === v; } }],
      cols: [{ k: 'rank', l: '#', title: 'Rank', cls: 'num', v: function (r) { return r.rank; } },
        { k: 'name', l: 'Player', v: function (r) { return r.name; }, f: function (r) {
          return '<a class="plink" href="' + reportHref(DP.draftKey(r.name), y) + '">' + esc(r.name) + '</a>' + (r.gm ? ' <span class="badge info" title="Already owned in the league: ' + esc(U.teamName(r.gm)) + '">' + esc(U.teamAbbr(r.gm)) + '</span>' : '') +
            '<br><span class="faint small">' + esc([r.pos, r.team, r.league].filter(Boolean).join(' · ')) + '</span>' + (r.tags && r.tags.length ? '<br>' + r.tags.map(function (t) { return '<span class="chip">' + esc(t) + '</span>'; }).join(' ') : ''); } },
        { k: 'last', l: 'Last season', v: function (r) { return r.last_season ? r.last_season.pts : null; }, f: function (r) { var s = r.last_season; return s && (s.gp || s.pts) ? '<span class="small">' + esc((s.season || '') + ' ' + (s.league || '')) + ' ' + (s.gp ? s.gp + 'GP ' : '') + (s.g !== undefined && s.g !== null ? s.g + '-' + s.a + '-' + s.pts : s.pts + ' pts') + '</span>' : ''; } },
        { k: 'style', l: 'Profile', cls: 'cw-l', v: function (r) { return r.ceiling || ''; }, f: function (r) { return '<span class="small"><b>' + esc(r.style || '') + '</b><br>Helps: ' + esc((r.cats || []).join(', ')) + '<br>Ceiling: ' + esc(r.ceiling || '–') + (r.comp ? '<br>Comp: ' + esc(r.comp) : '') + '</span>'; } },
        { k: 'note', l: 'Fantasy note', v: null, f: function (r) { return '<div style="min-width:240px;max-width:460px">' + ui.clampTxt(esc(r.note || ''), 'small') + '</div>'; } },
        { k: 'news', l: 'News', cls: 'num', v: function (r) { return news(r).length; }, f: function (r) { var n = news(r).length; return n ? '<a href="' + reportHref(DP.draftKey(r.name), y) + '">' + n + '</a>' : ''; } }]
    });
  }

  // ---------------------------------------------------------------- the league's own rookie drafts
  function leagueDrafts(body, which) {
    var E = DP.E, D = (DP.league && DP.league.drafts) || {}, me = DP.state.team, RV = DP.radar ? DP.radarView() : null, d = D[which], h = '';
    if (!d) { body.innerHTML = h + '<p class="muted">No league draft data.</p>'; return; }
    var rows = d.picks.map(function (pk) { var p = pk.id && E.byId[pk.id], rr = p && RV ? RV.by[p.id] : null; return { pk: pk, p: p, v: p ? p.DV : 0, rr: rr }; });
    var byV = rows.slice().sort(function (a, b) { return b.v - a.v; });
    byV.forEach(function (r, i) { r.mrank = i + 1; });
    var grade = {};
    rows.forEach(function (r) { var t = r.pk.owner; if (!t) return; grade[t] = grade[t] || { t: t, n: 0, v: 0, best: null, up: 0 }; grade[t].n++; grade[t].v += Math.max(0, r.v); if (r.rr && r.rr.d.s) grade[t].up += r.rr.d.s.dv; if (!grade[t].best || r.v > grade[t].best.v) grade[t].best = r; });
    var gl = Object.keys(grade).map(function (k) { return grade[k]; }).sort(function (a, b) { return b.v - a.v; });
    gl.forEach(function (g, i) { g.grade = ui.gradeOf(1 - i / Math.max(1, gl.length - 1)); });
    var since = RV && RV.R ? day(RV.R.dates[RV.R.ref[4]]) : 'the start of the season';
    h += '<div class="grid g2"><div class="card span2"><h2>' + esc(d.name) + '</h2><div class="hint">' + d.picks.length + ' picks, ' + d.rounds + ' rounds' + (d.snake ? ' (snake)' : ' (straight order, reverse standings)') + '. Value = each player\'s dynasty value today. <b>Prospect value since ' + esc(since) + '</b> = how his value as a prospect has changed since then. <b>Steal</b> = the model ranks him 8+ spots above where he went; <b>reach</b> = 8+ below. ' + (which === E.curveYear() ? 'This draft sets the pick-value curve used for future picks.' : !d.snake ? '' : 'Picks are credited to today\'s team. Three 2025 franchises have since changed hands (now Beginner\'s Luck, Colganites and Bethesda Bullies), inferred from where their picks sit today.') + '</div><div id="ld"></div></div>';
    h += '<div class="card span2"><h2>Draft grades (by value drafted)</h2><div id="lg"></div></div></div>';
    body.innerHTML = h;
    ui.table(U.qs('#ld', body), {
      rows: rows, sort: 'ov', desc: false, page: 60, csv: 'league-draft-' + which + '.csv', search: function (r) { return r.pk.n + ' ' + (r.pk.owner || '') + ' ' + (r.pk.orig || ''); },
      filters: [{ l: 'Team', opts: [['', 'All']].concat(DP.meta.gms.map(function (g) { return [g.code, g.name]; })), fn: function (r, v) { return r.pk.owner === v || r.pk.orig === v; } },
        { l: 'Round', opts: [['', 'All']].concat(Array.apply(null, Array(d.rounds)).map(function (_, i) { return [String(i + 1), 'R' + (i + 1)]; })), fn: function (r, v) { return r.pk.rd === +v; } }],
      rowCls: function (r) { return r.pk.owner === me ? 'mine' : ''; },
      cols: [{ k: 'ov', l: 'Pick', cls: 'num', v: function (r) { return r.pk.ov; } }, { k: 'rd', l: 'Rd', cls: 'num', v: function (r) { return r.pk.rd; } },
        { k: 'owner', l: 'Made by', v: function (r) { return r.pk.owner || ''; }, f: function (r) { return (r.pk.owner ? U.teamChip(r.pk.owner, { b: 1 }) : '<b>?</b>') + (r.pk.orig !== r.pk.owner ? ' <span class="small muted">(' + esc(U.poss(U.teamName(r.pk.orig || '?'))) + ' pick)</span>' : ''); } },
        { k: 'n', l: 'Player', v: function (r) { return r.pk.n; }, f: function (r) { return r.p ? ui.plink(r.p) + ' <span class="faint small">' + esc(r.p.slot + ' · ' + (r.p.dr ? 'NHL ' + r.p.dr[0] + ' #' + r.p.dr[2] : '')) + '</span>' : esc(r.pk.n); } },
        { k: 'now', l: 'Now with', v: function (r) { return r.p ? (r.p.gm || 'FA') : ''; }, f: function (r) { return r.p ? ui.owner(r.p) : ''; } },
        { k: 'line', l: 'This season', v: function (r) { var l = r.rr && r.rr.lines[0]; return l ? l[5] : null; }, f: function (r) { var l = r.rr && r.rr.lines[0]; return l ? '<span class="small nw">' + esc(r.p.slot === 'G' ? l[0] + ' ' + l[2] + ' GP, ' + U.rate(l[5]) : l[0] + ' ' + l[2] + ' GP, ' + l[3] + '-' + l[4] + '-' + l[5]) + '</span>' : ''; } },
        { k: 'v', l: 'Value today', cls: 'num', v: function (r) { return r.v; }, f: function (r) { return '<b>' + U.fmt(r.v, 1) + '</b>'; } },
        { k: 'up', l: 'Prospect value since ' + since, cls: 'num', title: 'Change in his value as a prospect since the start of the season', v: function (r) { return r.rr && r.rr.d.s ? r.rr.d.s.dv : null; }, f: function (r) { return r.rr && r.rr.d.s ? ui.delta(r.rr.d.s.dv, 1) : '<span class="faint">–</span>'; } },
        { k: 'mr', l: 'Model rank', cls: 'num', v: function (r) { return r.mrank; }, f: function (r) { var d2 = r.pk.ov - r.mrank; return r.mrank + (d2 >= 8 ? ' <span class="badge good">steal</span>' : d2 <= -8 ? ' <span class="badge warn">reach</span>' : ''); } }]
    });
    ui.table(U.qs('#lg', body), {
      rows: gl, sort: 'v', rowCls: function (g) { return g.t === me ? 'mine' : ''; },
      cols: [{ k: 't', l: 'Team', v: function (g) { return U.teamName(g.t); }, f: function (g) { return U.teamChip(g.t, { b: 1 }); } }, { k: 'grade', l: 'Grade', v: function (g) { return g.v; }, f: function (g) { return '<b>' + g.grade + '</b>'; } },
        { k: 'n', l: 'Picks made', cls: 'num' }, { k: 'v', l: 'Value drafted', cls: 'num', v: function (g) { return g.v; }, f: function (g) { return U.fmt(g.v, 1); } },
        { k: 'up', l: 'Prospect value since ' + since, cls: 'num', title: 'Total change in the prospect value of the players picked, since the start of the season', v: function (g) { return g.up; }, f: function (g) { return ui.delta(g.up, 1); } },
        { k: 'best', l: 'Best pick', v: null, f: function (g) { return g.best && g.best.p ? ui.plink(g.best.p) + ' <span class="small muted">#' + g.best.pk.ov + '</span>' : ''; } }]
    });
  }

  // ================================================================== Mock Draft (2027 league draft)
  // pool: the 2027 class on the live board (not on a league roster) valued on the league's own rookie-draft curve at
  // its Tankathon rank, plus unowned prospects valued as MNR assets (the Prospect Radar's stock)
  function mockPool() {
    var E = DP.E, c = E.pickCurve(), V = DP.draftView(), out = [], seen = {}, live = V.rows.some(function (x) { return x.rk; });
    var curve = function (rank) { return c[Math.min(c.length - 1, rank - 1)] * 0.97 + 0.3 * Math.pow(0.97, rank); }; // rank breaks the curve's flat steps
    V.rows.forEach(function (x) {
      if (x.gm) return;
      var rank = x.rk || (x.pre ? x.pre + (live ? 15 : 0) : 99);   // fell off Tankathon's board: behind where September had him (the board not in yet: our early order)
      seen[x.k] = 1;
      out.push({ key: 'c:' + x.k, name: x.n, pos: x.g, team: inLg(x), src: x.rk ? 'Tankathon #' + x.rk : !live ? 'our early list' + (x.pre ? ' #' + x.pre : '') : 'off Tankathon\'s board' + (x.pre ? ' (Sep consensus #' + x.pre + ')' : ''), rank: rank, v: curve(rank), x: x, href: reportHref(x.k) });
    });
    E.prospectPool().filter(function (y) { return !y.owned && y.stock > 0.15 && !seen[DP.draftKey(y.p.n)]; }).forEach(function (y) {
      out.push({ key: y.key, name: y.p.n, pos: y.p.slot, team: y.p.t, src: y.inPool ? 'unowned prospect (ranked #' + y.rank + ')' : DP.yr(0) + ' NHL draft #' + y.p.dr[2] + ', not in Fantrax yet', v: y.stock, p: y.inPool ? y.p : null, href: U.hash('radar', null, { p: y.key }) });
    });
    return out.sort(function (a, b) { return b.v - a.v; });
  }
  function mockOrder() {
    var E = DP.E, picks = (DP.league.picks || []).filter(function (p) { return p.year === E.Y0 + 1; }), order = [];
    var slot = {}; E.teams.forEach(function (t) { slot[t] = E.expSlot(t, E.Y0 + 1); });
    for (var r = 1; r <= (DP.league.rounds || 3); r++) {
      picks.filter(function (p) { return p.round === r; }).sort(function (a, b) { return slot[a.orig] - slot[b.orig]; }).forEach(function (p) { order.push({ r: r, orig: p.orig, owner: p.owner }); });
    }
    return order;
  }
  DP.pickLabel = function (ov) { var n = DP.E.teams.length; ov = Math.round(ov); return Math.ceil(ov / n) + '.' + ('0' + ((ov - 1) % n + 1)).slice(-2); };
  // place i (from 0) of the projected order of the next draft, where the teams stand in line (the 6th worst picks 6th), and where the pick lands on
  // average, as every other page has it (DP.pickAt), when that is another place; '' when it isn't
  DP.pickAvg = function (orig, i) { var n = DP.E.teams.length, a = DP.pickAt({ year: DP.E.Y0 + 1, round: Math.floor(i / n) + 1, orig: orig }); return a === DP.pickLabel(i + 1) ? '' : a + ' on average'; };
  // positional need from each team's MNR pipeline (thin at D or G: those count a little more)
  function needs() {
    var E = DP.E, out = {};
    E.teams.forEach(function (t) {
      var mnr = E.rosters[t].filter(function (p) { return p.ct === 'MNR'; });
      out[t] = { F: 1, D: mnr.filter(function (p) { return p.D; }).length < 5 ? 1.08 : 1, G: mnr.filter(function (p) { return p.G; }).length < 2 ? 1.12 : 0.9 };
    });
    return out;
  }
  function aiPick(avail, need, rand) {
    var best = null, bs = -1;
    for (var i = 0; i < avail.length; i++) { var x = avail[i], s = x.v * (need[x.pos] || 1) * Math.exp(0.18 * (rand() * 2 - 1)); if (s > bs) { bs = s; best = x; } }
    return best;
  }
  function queueOf(me) { return me ? U.store.get('mockq_' + me, []) : []; }
  // your pick: the first player in your queue who is still on the board, else the model's best value
  function pickFor(st, owner, avail, taken, rand) {
    if (owner === st.me) {
      var q = queueOf(st.me);
      for (var i = 0; i < q.length; i++) { if (taken[q[i]]) continue; for (var j = 0; j < avail.length; j++) if (avail[j].key === q[i]) return avail[j]; }
    }
    return aiPick(avail, st.need[owner], rand);
  }
  function mockRun(st) {
    while (st.i < st.order.length) {
      var slot = st.order[st.i];
      if (slot.owner === st.me && !st.auto) return;
      var avail = st.pool.filter(function (x) { return !st.taken[x.key]; });
      var x = pickFor(st, slot.owner, avail, st.taken, st.rand); if (!x) break;
      st.taken[x.key] = 1; st.log.push({ slot: slot, x: x }); st.i++;
    }
  }
  // N mock drafts from the current state: for each of `me`'s picks after this one, how often each player was still there
  // (on the clock, the question is whether he will still be there next time if you pass on him now)
  function oddsFrom(st, N) {
    var mine = []; for (var j = st.i + 1; j < st.order.length; j++) if (st.order[j].owner === st.me) mine.push(j);
    var cnt = mine.map(function () { return {}; }), E = DP.E, start = st.pool.filter(function (x) { return !st.taken[x.key]; });
    for (var s = 0; s < N; s++) {
      var rand = E.rng(5150 + s), taken = {}, avail = start.slice(), mi = 0;
      for (var j2 = st.i; j2 < st.order.length && mi < mine.length; j2++) {
        if (j2 === mine[mi]) { for (var a = 0; a < avail.length; a++) cnt[mi][avail[a].key] = (cnt[mi][avail[a].key] || 0) + 1; mi++; }
        var x = pickFor(st, st.order[j2].owner, avail, taken, rand); if (!x) break;
        taken[x.key] = 1; avail.splice(avail.indexOf(x), 1);
      }
    }
    return { picks: mine, cnt: cnt, N: N, at: st.i };
  }
  // where each player goes across many all-AI mocks (Draft Center's "League pick")
  var projCache = null;
  // done(projection), alive(): the mocks a slice at a time (in one go they froze a phone for 0.4 s), then done; without
  // done, in one go and returned. Each mock has its own seed, so the same answer either way
  DP.mockProjection = function (done, alive) {
    var E = DP.E;
    if (projCache && projCache.v === E.version && projCache.D === DP.draft) { if (done) done(projCache); return projCache; }
    var N = 300, pool = mockPool(), order = mockOrder(), need = needs(), at = {}, sims = [];
    for (var s0 = 0; s0 < N; s0++) sims.push(s0);
    var one = function (s) {
      var rand = E.rng(31337 + s), avail = pool.slice();
      for (var j = 0; j < order.length; j++) {
        var x = aiPick(avail, need[order[j].owner], rand); if (!x) break;
        (at[x.key] = at[x.key] || []).push(j + 1); avail.splice(avail.indexOf(x), 1);
      }
    };
    var fin = function () {
      var by = {};
      pool.forEach(function (x) {
        var a = (at[x.key] || []).sort(function (p, q) { return p - q; }), n = a.length, qt = function (f) { return a[Math.min(n - 1, Math.floor(f * n))]; };
        by[x.key] = { at: a, n: n, any: n / N, med: n >= N / 2 ? qt(0.5) : null, p10: n ? qt(0.1) : null, p90: n ? qt(0.9) : null, r1: a.filter(function (v) { return v <= E.teams.length; }).length / N };
      });
      return (projCache = { v: E.version, D: DP.draft, by: by, N: N, pool: pool });
    };
    if (!done) { sims.forEach(one); return fin(); }
    setTimeout(function () { U.inTurns(sims, one, function () { done(fin()); }, alive); }, 0); // (the pool itself took a turn)
    return null;
  };
  DP.mockProjectionReady = function () { return !!(projCache && projCache.v === DP.E.version && projCache.D === DP.draft); };

  DP._mock = { pool: mockPool, order: mockOrder, needs: needs, aiPick: aiPick, pickFor: pickFor, run: mockRun, odds: oddsFrom, href: reportHref, line: line, move: moveHtml }; // for tools/test/check_draft.js and Draft day (pages-draftday.js)

  var mockState = null;
  DP.pages.mock = {
    title: 'Mock Draft',
    render: function (el, hsh) {
      var E = DP.E, qt = hsh.q.team, me = qt === 'none' ? null : qt && E.rosters[qt] ? qt : DP.state.team || null;
      if (!mockState || mockState.me !== me || mockState.v !== E.version || mockState.D !== DP.draft) {
        var seed = mockState ? mockState.seed + 1 : 1;
        mockState = { me: me, v: E.version, D: DP.draft, order: mockOrder(), pool: mockPool(), need: needs(), taken: {}, log: [], i: 0, auto: !me, seed: seed, rand: E.rng(20270 + seed), odds: null };
        mockRun(mockState);
      }
      var st = mockState, onClock = st.order[st.i], done = !onClock, queue = queueOf(me), qset = {}; queue.forEach(function (k) { qset[k] = 1; });
      var odds = st.odds && st.odds.at === st.i ? st.odds : null, oNext = odds && odds.picks.length ? odds.cnt[0] : null;
      var h = '<div class="page-head"><h1>' + ui.icon('mock') + '' + DP.yr(1) + ' League Mock Draft</h1><p class="sub">Practice our next prospect draft: you pick for your team, the site for the others. ' + (DP.league.rounds || 3) + ' rounds in projected order, traded picks with their owners. The pool: the ' + DP.yr(1) + ' NHL draft class (Tankathon\'s live board) plus unowned prospects, valued on the league\'s own ' + E.curveYear() + ' rookie draft. The other GMs take the best value, with a little chance in it. ★ players go in your queue: auto-pick takes them first.</p></div>';
      h += '<div class="controls"><label>I\'m drafting for ' + ui.teamSelect('mk-team', me, 'Nobody (watch only)') + '</label><button class="btn" id="mk-new">↻ New mock</button>' +
        (me && !done ? '<button class="btn ghost" id="mk-auto">Auto-pick the rest</button><button class="btn ghost" id="mk-odds">' + ui.icon('dice') + 'Odds at my picks</button>' : '') + (done ? '<button class="btn ghost" id="mk-copy">' + ui.icon('copy') + 'Copy results</button>' : '') + '<span id="mk-msg" class="small muted"></span></div>';
      if (me) h += picksCard(st, me, odds);
      h += '<div class="grid g2"><div class="card"><h2>' + (done ? 'Draft complete' : onClock.owner === me ? 'You\'re on the clock: pick ' + DP.pickLabel(st.i + 1) : 'Pick ' + DP.pickLabel(st.i + 1) + ' · ' + esc(U.teamName(onClock.owner))) + '</h2>' + (done ? gradesHtml(st, me) : '<div id="mk-avail"></div>') + '</div>';
      h += '<div class="card"><h2>Draft board</h2><div id="mk-log"></div></div></div>';
      if (me) h += '<div class="u-mt card"><h2>My queue</h2><div class="hint">Your own order. When you auto-pick (or run the odds), your pick is the first player in the queue who is still there; with none left, the model takes the best value for you. Saved on this device.</div>' +
        (queue.length ? '<ol class="small" style="margin:0;padding-left:20px">' + queue.map(function (k, i) {
          var x = st.pool.filter(function (y) { return y.key === k; })[0]; if (!x) return '';
          return '<li' + (st.taken[k] ? ' class="faint"' : '') + '><a class="plink" href="' + esc(x.href) + '">' + esc(x.name) + '</a> <span class="faint">' + esc(x.pos + ' · ' + x.src) + '</span>' + (st.taken[k] ? ' <i>taken</i>' : '') +
            ' <button class="btn sm ghost" data-qmove="' + i + '" data-dir="-1" aria-label="Move up">↑</button><button class="btn sm ghost" data-qmove="' + i + '" data-dir="1" aria-label="Move down">↓</button><button class="btn sm ghost" data-star="' + esc(k) + '" aria-label="Remove">✕</button></li>';
        }).join('') + '</ol>' : '<p class="small muted">Empty. Star (☆) players in the list to add them.</p>') + '</div>';
      el.innerHTML = h;

      if (!done) {
        var avail = st.pool.filter(function (x) { return !st.taken[x.key]; });
        ui.table(U.qs('#mk-avail', el), {
          rows: avail, sort: 'v', page: 40, search: function (x) { return x.name + ' ' + x.team; }, maxH: 560,
          filters: [{ l: 'Pos', opts: [['', 'All'], ['F', 'F'], ['D', 'D'], ['G', 'G']], fn: function (x, v) { return x.pos === v; } }],
          cols: [{ k: 'q', l: '', v: null, f: function (x) { return me ? '<button class="btn sm ghost" data-star="' + esc(x.key) + '" title="' + (qset[x.key] ? 'In your queue: click to remove' : 'Add to your queue') + '" aria-label="' + (qset[x.key] ? 'Take ' + esc(x.name) + ' off' : 'Put ' + esc(x.name) + ' in') + ' your queue">' + (qset[x.key] ? '★' : '☆') + '</button>' : ''; } },
            { k: 'name', l: 'Player', v: function (x) { return x.name; }, f: function (x) {
              var y = x.x, mv = y ? moveHtml(y.m.pre) : '';
              return '<a class="plink" href="' + esc(x.href) + '">' + esc(x.name) + '</a> <span class="faint small">' + esc(x.pos) + '</span>' + (y && y.news.length ? ' <span title="' + y.news.length + ' headline' + (y.news.length === 1 ? '' : 's') + '">' + ui.icon('news') + ' </span>' : '') +
                '<br><span class="faint small">' + esc(x.team || '') + (y && y.s ? ' · <span class="nw">' + esc(line(y.s)) + '</span>' : '') + '</span>' + (y ? '<br><span class="small">' + esc(x.src) + ' ' + mv + '</span>' : '<br><span class="small muted">' + esc(x.src) + '</span>'); } },
            { k: 'v', l: 'Value', cls: 'num', v: function (x) { return x.v; }, f: function (x) { return U.fmt(x.v, 1); } },
            oNext ? { k: 'o', l: 'Still there at ' + DP.pickLabel(odds.picks[0] + 1), cls: 'num', title: 'Share of ' + odds.N + ' simulated drafts in which he is still there at your next pick (if you pass on him now)', v: function (x) { return (oNext[x.key] || 0) / odds.N; }, f: function (x) { var p = (oNext[x.key] || 0) / odds.N; return '<span class="' + (p >= 0.6 ? 'good' : p < 0.2 ? 'bad' : '') + '">' + U.odds(p) + '</span>'; } } : null,
            { k: 'go', l: '', v: null, f: function (x) { return onClock.owner === me ? '<button class="btn sm primary" data-draft="' + esc(x.key) + '" aria-label="Draft ' + esc(x.name) + '">Draft</button>' : ''; } }]
        });
      }
      U.qs('#mk-log', el).innerHTML = '<div class="tbl-wrap" style="max-height:560px;overflow:auto"><table class="t"><thead><tr><th class="num">Pick</th><th>Team</th><th>Player</th><th class="num">Value</th></tr></thead><tbody>' + st.order.map(function (o, i) {
        var l = st.log[i], mine = o.owner === me;
        return '<tr class="' + (mine ? 'mine' : '') + '"><td class="num">' + DP.pickLabel(i + 1) + '</td><td>' + U.teamLabel(o.owner) + ' <span class="no-ph" aria-hidden="true">' + esc(U.teamName(o.owner)) + '</span>' + (o.orig !== o.owner ? ' <span class="faint small">(from ' + esc(U.teamName(o.orig)) + ')</span>' : '') + '</td><td>' + (l ? '<a class="plink" href="' + esc(l.x.href) + '">' + esc(l.x.name) + '</a> <span class="faint small">' + esc(l.x.pos) + '</span>' : (i === st.i ? '<b>on the clock</b>' : '')) + '</td><td class="num">' + (l ? U.fmt(l.x.v, 1) : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';

      U.qs('#mk-team', el).addEventListener('change', function (e) { DP.go('mock', null, { team: e.target.value || 'none' }); });
      U.qs('#mk-new', el).addEventListener('click', function () { mockState.v = -1; DP.render(); });
      var au = U.qs('#mk-auto', el); if (au) au.addEventListener('click', function () { st.auto = true; mockRun(st); DP.render(); });
      var od = U.qs('#mk-odds', el); if (od) od.addEventListener('click', function () {
        U.qs('#mk-msg', el).textContent = 'Simulating 500 drafts…';
        setTimeout(function () { st.odds = oddsFrom(st, 500); DP.render(); }, 30);
      });
      var cp = U.qs('#mk-copy', el); if (cp) cp.addEventListener('click', function () { U.copy(shareText(st, me), 'Mock results copied. Paste them in the league chat.'); });
      el.addEventListener('click', function (e) {
        var s = e.target.closest('[data-star]');
        if (s && me) { var q = queueOf(me), k = s.dataset.star, i = q.indexOf(k); if (i >= 0) q.splice(i, 1); else q.push(k); U.store.set('mockq_' + me, q); st.odds = null; DP.render(); return; }
        var mvb = e.target.closest('[data-qmove]');
        if (mvb && me) { var q2 = queueOf(me), a = +mvb.dataset.qmove, b = a + (+mvb.dataset.dir); if (b >= 0 && b < q2.length) { var t = q2[a]; q2[a] = q2[b]; q2[b] = t; U.store.set('mockq_' + me, q2); st.odds = null; DP.render(); } return; }
        var d = e.target.closest('[data-draft]'); if (!d) return;
        var x = st.pool.filter(function (y) { return y.key === d.dataset.draft; })[0]; if (!x || st.taken[x.key] || !st.order[st.i]) return;
        st.taken[x.key] = 1; st.log.push({ slot: st.order[st.i], x: x }); st.i++; st.odds = null; mockRun(st); DP.render();
      });
    }
  };
  // your picks: projected slot range, and (after "Odds at my picks") who is likely still there at each
  function picksCard(st, me, odds) {
    var E = DP.E, mine = [], mnr = E.rosters[me] ? E.rosters[me].filter(function (p) { return p.ct === 'MNR'; }) : [];
    st.order.forEach(function (o, i) { if (o.owner === me) mine.push(i); });
    var cnt = { F: 0, D: 0, G: 0 }; mnr.forEach(function (p) { cnt[p.slot] = (cnt[p.slot] || 0) + 1; });
    var range = function (orig, i) {
      var d = E.slotDist(orig); if (!d) return '';
      var c = 0, lo = null, hi = null; d.forEach(function (p, k) { c += p; if (lo === null && c >= 0.1) lo = k + 1; if (hi === null && c >= 0.9) hi = k + 1; });
      var avg = DP.pickAvg(orig, i);
      return lo === hi ? '' : ' <span class="faint small">(' + (avg ? avg + ', ' : '') + 'slot ' + lo + '–' + hi + ' in 80% of season sims)</span>';
    };
    var h = '<div class="u-mb card"><h2>' + U.teamBadge(me) + ' ' + esc(U.teamName(me)) + ': picks and needs</h2><p class="small">' + (mine.length ? mine.map(function (i) {
      var o = st.order[i], l = st.log[i];
      return '<b>' + DP.pickLabel(i + 1) + '</b>' + (o.orig !== me ? ' <span class="faint">(' + esc(U.poss(U.teamName(o.orig))) + ')</span>' : '') + range(o.orig, i) + (l ? ' → <a class="plink" href="' + esc(l.x.href) + '">' + esc(l.x.name) + '</a>' : '');
    }).join(' · ') : 'No ' + DP.yr(1) + ' picks (traded away).') + '</p><p class="small muted">MNR pipeline: ' + cnt.F + ' F · ' + cnt.D + ' D · ' + cnt.G + ' G. The model\'s GMs lean toward D with fewer than 5 and G with fewer than 2 in the pipeline.</p>';
    if (odds && !odds.picks.length) h += '<p class="small muted">No more picks after this one.</p>';
    if (odds && odds.picks.length) {
      h += '<div class="grid g' + Math.min(3, odds.picks.length) + '">' + odds.picks.slice(0, 3).map(function (j, mi) {
        var c = odds.cnt[mi], list = st.pool.filter(function (x) { return !st.taken[x.key] && (c[x.key] || 0) / odds.N >= 0.25; }).slice(0, 6);
        var gone = st.pool.filter(function (x) { return !st.taken[x.key] && (c[x.key] || 0) / odds.N < 0.1; }).slice(0, 3);
        return '<div><h3 class="small">At ' + DP.pickLabel(j + 1) + '</h3><ul class="list-plain small">' + (list.map(function (x) { return '<li><a class="plink" href="' + esc(x.href) + '">' + esc(x.name) + '</a> <span class="faint">' + esc(x.pos) + '</span> <b>' + U.odds((c[x.key] || 0) / odds.N) + '</b></li>'; }).join('') || '<li class="muted">nobody above 25%</li>') + '</ul>' +
          (gone.length ? '<p class="small faint">Likely gone: ' + gone.map(function (x) { return esc(x.name); }).join(', ') + '</p>' : '') + '</div>';
      }).join('') + '</div><p class="small muted">' + odds.N + ' simulated drafts from this point, in the order above: the share in which each player is still there at each of your next picks' + (st.order[st.i] && st.order[st.i].owner === me ? ' if you pass on him now' : '') + ' (your own picks follow your queue, then best value).</p>';
    }
    return h + '</div>';
  }
  // grades: value drafted vs the curve's value of the slots each team picked at
  function gradesHtml(st, me) {
    var E = DP.E, c = E.pickCurve(), g = {};
    st.log.forEach(function (l, i) { var t = l.slot.owner, o = g[t] = g[t] || { t: t, v: 0, exp: 0, list: [] }; o.v += l.x.v; o.exp += c[Math.min(c.length - 1, i)]; o.list.push(l); });
    var rows = Object.keys(g).map(function (k) { var o = g[k]; o.d = o.v - o.exp; return o; }).sort(function (a, b) { return b.d - a.d; });
    rows.forEach(function (o, i) { o.grade = ui.gradeOf(1 - i / Math.max(1, rows.length - 1)); });
    var mine = g[me];
    return (mine ? '<p>Your haul: ' + mine.list.map(function (l) { return '<b>' + DP.pickLabel(st.log.indexOf(l) + 1) + '</b> <a class="plink" href="' + esc(l.x.href) + '">' + esc(l.x.name) + '</a> <span class="faint small">' + esc(l.x.pos) + '</span>'; }).join(' · ') + '</p>' : '') +
      '<div class="tbl-wrap"><table class="t"><thead><tr><th>Team</th><th>Grade</th><th class="num">Value drafted</th><th class="num">vs slot value</th><th>Picks</th></tr></thead><tbody>' + rows.map(function (o) {
        return '<tr class="' + (o.t === me ? 'mine' : '') + '"><td>' + U.teamChip(o.t, { b: 1 }) + '</td><td><b>' + o.grade + '</b></td><td class="num">' + U.fmt(o.v, 1) + '</td><td class="num">' + ui.delta(o.d, 1) + '</td><td class="small">' + o.list.map(function (l) { return esc(l.x.name); }).join(', ') + '</td></tr>';
      }).join('') + '</tbody></table></div><p class="small muted">Grade = value drafted minus what the league\'s ' + DP.E.curveYear() + ' rookie-draft curve says those slots are worth, ranked across teams.</p>';
  }
  function shareText(st, me) {
    var out = ['Dynasty Puck ' + DP.yr(1) + ' mock draft (' + U.date(new Date(U.today() + 'T00:00:00Z')) + ', Dynasty Puck HQ)'];
    st.log.forEach(function (l, i) { out.push(DP.pickLabel(i + 1) + ' ' + U.teamName(l.slot.owner) + (l.slot.orig !== l.slot.owner ? ' (from ' + U.teamName(l.slot.orig) + ')' : '') + ': ' + l.x.name + ' (' + l.x.pos + (l.x.team ? ', ' + l.x.team : '') + ')' + (l.slot.owner === me ? '  <- mine' : '')); });
    return out.join('\n');
  }
})();
