/* Dynasty Puck HQ - development curve for young skaters (player pages): each season's scoring translated to the NHL
   (NHLe: points per game x the league factor x 82) and the age-adjusted peak estimate the prospect model draws from it
   (NHLe x the age factor E.NHLE_AGE: 1 + 0.6 per year under 22 for junior, college and European lines, 1 + 0.08 per year under 25
   for NHL lines; the same factors as E.nhleBlend). A player whose age-adjusted estimate climbs from one season to the
   next is developing faster than the age curve expects: "ahead of the curve". From the NHL API career lines (p.car). */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, esc = U.esc;

  // Career lines before 2023-24 are in data/career.js (DP.careerOld, by player id), not league.js: the value model reads
  // only the recent seasons, and the old lines were almost half of league.js. mergeCareer puts them back in front of
  // p.car (once; a line is added only if it is older than the player's first line already there, so a full-career
  // league.js never doubles). withCareer(done) loads the file the first time and calls done either way.
  DP.mergeCareer = function () {
    var O = DP.careerOld;
    if (DP.careerMerged || !O) return !!DP.careerMerged;
    DP.careerMerged = true;
    (DP.players || []).forEach(function (p) {
      var old = O[p.id]; if (!old) return;
      var first = p.car && p.car.length ? p.car[0][0] : Infinity, add = old.filter(function (s) { return s[0] < first; });
      if (add.length) p.car = add.concat(p.car || []);
    });
    return true;
  };
  var careerWait = null;
  DP.withCareer = function (done) {
    if (DP.careerMerged) return done();
    if (DP.partDue && DP.partDue('more')) { DP.loadPart('more', function () { DP.withCareer(done); }); return; }   // the recent lines first
    if (DP.mergeCareer()) return done();
    if (careerWait) { careerWait.push(done); return; }
    careerWait = [done];
    var end = function () { DP.mergeCareer(); var w = careerWait || []; careerWait = null; w.forEach(function (f) { f(); }); };
    var s = document.createElement('script');
    s.src = 'data/career.js?v=' + encodeURIComponent((DP.meta && DP.meta.built) || '');
    s.onload = end; s.onerror = function () { DP.careerMerged = true; end(); };   // offline without it: show the recent lines
    document.head.appendChild(s);
  };

  function ageOn(dob, iso) { return dob ? (Date.parse(iso + 'T00:00:00Z') - Date.parse(dob + 'T00:00:00Z')) / (365.25 * 864e5) : null; }
  DP.devCurve = function (p) {
    var E = DP.E; if (!p || p.G || !p.car || !p.car.length) return null;
    var by = {};
    p.car.forEach(function (s) {
      var f = E.nhleFactor(s[1]); if (f === null || f === undefined || !(s[3] > 0)) return;
      var o = by[s[0]] || (by[s[0]] = { season: s[0], gp: 0, np: 0, lg: [], nhlGp: 0 });
      o.gp += s[3]; o.np += s[6] * f; if (o.lg.indexOf(s[1]) < 0) o.lg.push(s[1]); if (s[1] === 'NHL') o.nhlGp += s[3];
    });
    var rows = Object.keys(by).map(function (k) { return by[k]; }).filter(function (o) { return o.gp >= 10; }).sort(function (a, b) { return a.season - b.season; });
    rows.forEach(function (o) {
      o.pace = o.np / o.gp * 82;
      var age = ageOn(p.dob, String(Math.floor(o.season / 10000)) + '-12-31'); o.age = age === null ? null : age;
      var nhl = o.nhlGp >= o.gp / 2, a = o.age === null ? 22 : o.age; o.nhl = nhl;
      var A = DP.E.NHLE_AGE; o.mult = nhl ? Math.min(A.nhlCap, 1 + A.nhlSlope * Math.max(0, 25 - a)) : Math.min(A.cap, 1 + A.slope * Math.max(0, 22 - a));
      o.adj = o.pace * o.mult;
    });
    rows = rows.slice(-6);
    if (rows.length < 2) return rows.length ? { rows: rows, trend: null } : null;
    // ahead / behind only between two seasons at the same level: the age factors for NHL and non-NHL lines differ, so a
    // jump to the NHL is its own milestone
    var b = rows[rows.length - 1], a = null;
    for (var i = rows.length - 2; i >= 0; i--) if (rows[i].nhl === b.nhl) { a = rows[i]; break; }
    var jump = !rows[rows.length - 2].nhl && b.nhl ? rows[rows.length - 2] : null;
    if (!a) return { rows: rows, trend: jump ? { label: 'jump', from: jump, to: b } : null };
    var d = b.adj - a.adj, rel = a.adj > 1 ? d / a.adj : 0;
    var label = rel >= 0.15 ? 'ahead' : rel <= -0.15 ? 'behind' : 'on';
    return { rows: rows, trend: { from: a, to: b, d: d, rel: rel, label: label, jump: jump } };
  };
  // every skater 25 or under (owned, or a free agent the model values) whose age-adjusted estimate rose 15%+ from his
  // last season at the same level, with 20+ GP in the newer season and an estimate of 10+ before (a jump from almost
  // nothing is noise); biggest gain in points per 82 first. Prospects in junior, college or Europe included
  DP.devLeaders = function () {
    return DP.E.P.filter(function (p) { return !p.G && p.age && p.age <= 25.99 && p.car && (p.gm || (p.DV || 0) > 0.5); }).map(function (p) { return { p: p, d: DP.devCurve(p) }; })
      .filter(function (x) { return x.d && x.d.trend && x.d.trend.label === 'ahead' && x.d.trend.to.gp >= 20 && x.d.trend.from.adj >= 10; })
      .sort(function (a, b) { return b.d.trend.d - a.d.trend.d; });
  };
  // full = his own page, not the quick look: a phone starts it closed for a player who is past being a prospect, and the
  // seasons (most of them are in Career by league as well) stand behind a line
  DP.devCurveCard = function (p, full) {
    var D = DP.devCurve(p); if (!D || !D.rows.length || (p.age || 30) > 25.99) return '';
    var C = DP.C, labs = D.rows.map(function (o) { return U.season(o.season); });
    var T = D.trend, ln = !T ? 'Scoring by season, adjusted for age' : (T.label === 'jump' ? 'Made the jump' : T.label === 'ahead' ? 'Ahead of the curve' : T.label === 'behind' ? 'Behind the curve' : 'On the curve') + ', ' + U.season(T.from.season) + ' to ' + U.season(T.to.season);
    var h = '<div class="card"' + (full && !p._pros ? ' data-fold="' + esc(ln) + '"' : '') + '><h3>Development curve</h3><div class="hint">Scoring translated to the NHL (NHLe, points per 82 games) and the age-adjusted peak estimate the prospect model reads from it. An estimate that climbs season over season = developing faster than his age alone would explain.</div>';
    if (C && C.lines && D.rows.length >= 2) h += C.lines(labs, [{ name: 'NHLe pts/82', values: D.rows.map(function (o) { return +o.pace.toFixed(1); }) }, { name: 'Age-adjusted peak estimate', values: D.rows.map(function (o) { return +o.adj.toFixed(1); }), color: 'var(--s3)' }], { height: 160, title: 'Development curve' });
    if (D.trend) {
      var t = D.trend;
      if (t.label === 'jump') h += '<p class="small" style="margin:6px 0"><span class="badge good">Made the jump</span> ' + U.fmt(t.to.pace, 0) + ' NHLe pts/82 in the NHL in ' + esc(U.season(t.to.season)) + (t.to.age ? ' at ' + Math.floor(t.to.age) : '') + ', after ' + U.fmt(t.from.pace, 0) + ' in ' + esc(t.from.lg.join(' + ')) + '. Junior and pro lines use different age factors, so the two estimates aren\'t compared.</p>';
      else h += '<p class="small" style="margin:6px 0">' + (t.label === 'ahead' ? '<span class="badge good">Ahead of the curve</span> ' : t.label === 'behind' ? '<span class="badge warn">Behind the curve</span> ' : '<span class="badge info">On the curve</span> ') +
        'Age-adjusted estimate ' + U.fmt(t.from.adj, 0) + ' → <b>' + U.fmt(t.to.adj, 0) + '</b> pts/82 from ' + esc(U.season(t.from.season)) + ' to ' + esc(U.season(t.to.season)) + ' (' + (t.d >= 0 ? '+' : '') + Math.round(t.rel * 100) + '%), ' + esc(t.to.lg.join(' + ')) + ', ' + t.to.gp + ' GP' + (t.to.gp < 30 ? ' <span class="muted">(a small sample so far: treat it as a first sign)</span>' : '') + '.' + (t.jump ? ' He has since made the jump to the NHL.' : '') + '</p>';
    }
    h += (full ? '<details class="fine"><summary>Season by season, with the age factor</summary>' : '') + '<div class="tbl-wrap"><table class="t small"><thead><tr><th>Season</th><th class="num">Age</th><th>Leagues</th><th class="num">GP</th><th class="num">NHLe</th><th class="num">× age</th><th class="num">Estimate</th></tr></thead><tbody>' + D.rows.map(function (o) {
      return '<tr><td class="nw">' + esc(U.season(o.season)) + '</td><td class="num">' + (o.age === null ? '–' : U.fmt(o.age, 1)) + '</td><td class="small">' + esc(o.lg.join(', ')) + '</td><td class="num">' + o.gp + '</td><td class="num">' + U.fmt(o.pace, 1) + '</td><td class="num">' + U.fmt(o.mult, 2) + '</td><td class="num"><b>' + U.fmt(o.adj, 0) + '</b></td></tr>';
    }).join('') + '</tbody></table></div>' + (full ? '</details>' : '') + '</div>';
    return h;
  };
})();
