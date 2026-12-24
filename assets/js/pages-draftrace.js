/* Dynasty Puck HQ - the race for the top of the next league draft. The league draft runs in reverse order of
   finish (non-playoff teams worst record first, then playoff teams by the round they went out, the champion last), so the
   season simulation's draft-slot odds (E.baseSim, 1,500 seasons) give every team's chance at each pick. A pick's value
   = the slot odds x the pick curve (dynasty value of the league's last draft by slot), the same formula as E.pickValue
   (model lens). It was a page of its own, the Draft Race; the table is the first card of Draft Picks now. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, esc = U.esc;
  var YEAR = DP.E.Y0 + 1;

  // value of a YEAR pick of `round` whose original team has draft-slot odds d (same as E.pickValue, model lens)
  DP.slotPickValue = function (d, round) {
    var E = DP.E, c = E.pickCurve(), n = E.teams.length, L = E.LENS_MODEL, v = 0;
    for (var k = 0; k < n; k++) v += (d ? d[k] : 1 / n) * c[Math.max(0, Math.min(c.length - 1, (round - 1) * n + k))];
    return v * Math.pow(L.disc, Math.max(0, YEAR - DP.E.Y0)) * L.pick;
  };
  var expSlot = function (d) { return d.reduce(function (a, x, k) { return a + x * (k + 1); }, 0); };

  DP.draftRaceData = function (sim) {
    var E = DP.E, picks = (DP.league.picks || []).filter(function (p) { return p.year === YEAR; }), act = E.actual();
    var rows = sim.map(function (r) {
      var own = picks.filter(function (p) { return p.orig === r.t; }).sort(function (a, b) { return a.round - b.round; });
      var vals = own.map(function (p) { return { pk: p, v: DP.slotPickValue(r.slot, p.round) }; });
      return { t: r.t, slot: r.slot, exp: expSlot(r.slot), p1: r.slot[0], top3: r.slot[0] + r.slot[1] + r.slot[2], po: r.po, champ: r.champ,
        rec: act && !act.odd && act.rec[r.t] ? act.rec[r.t] : null, own: vals, r1: vals.filter(function (x) { return x.pk.round === 1; })[0] || null,
        tot: E.sum(vals.map(function (x) { return x.v; })) };
    }).sort(function (a, b) { return a.exp - b.exp; });
    // who holds the tickets: every YEAR pick's value, by its current owner
    var hold = {};
    E.teams.forEach(function (t) { hold[t] = { t: t, v: 0, picks: [] }; });
    var by = {}; rows.forEach(function (r) { by[r.t] = r; });
    picks.forEach(function (p) { if (!hold[p.owner] || !by[p.orig]) return; var v = DP.slotPickValue(by[p.orig].slot, p.round); hold[p.owner].v += v; hold[p.owner].picks.push({ pk: p, v: v, exp: by[p.orig].exp }); });
    var holders = Object.keys(hold).map(function (k) { var o = hold[k]; o.picks.sort(function (a, b) { return a.pk.round - b.pk.round || a.exp - b.exp; }); return o; }).sort(function (a, b) { return b.v - a.v; });
    return { rows: rows, by: by, holders: holders };
  };

  var heat = function (d) {
    return '<span class="dr-heat" aria-hidden="true">' + d.map(function (x, k) { return '<i style="--v:' + Math.min(1, x * 2.2).toFixed(2) + '" title="Pick ' + (k + 1) + ': ' + U.pct(x, 1) + '"></i>'; }).join('') + '</span>';
  };

  // the first card of the Draft Picks page: every team's chance at each pick of the next draft
  DP.pickRaceHtml = function (sim) {
    var me = DP.state.team, D = DP.draftRaceData(sim);
    return '<div class="tbl-wrap"><table class="t dr-t"><thead><tr><th class="num" title="Expected spot in the draft">Exp.</th><th>Team</th><th class="num">#1 pick</th><th class="num">Top 3</th><th>Pick 1 → ' + DP.E.teams.length + '</th><th class="num">Record</th><th class="num">Playoffs</th><th class="num" title="Model value of the team\'s own ' + YEAR + ' picks, all rounds, wherever they are now (Trade Values shows the same values rescaled to 100)">Picks value, R1–' + (DP.league.rounds || 3) + '</th><th>' + YEAR + ' 1st owned by</th></tr></thead><tbody>' +
      D.rows.map(function (r) {
        var o1 = r.r1 ? r.r1.pk.owner : null;
        return '<tr class="' + (r.t === me ? 'mine' : o1 === me ? 'opp' : '') + '"><td class="num"><b>' + U.fmt(r.exp, 1) + '</b></td><td class="nw">' + U.teamChip(r.t, { link: 1 }) + '</td><td class="num">' + DP.poPct(r.p1, 1) + '</td><td class="num">' + DP.poPct(r.top3) + '</td><td>' + heat(r.slot) + '</td><td class="num">' + (r.rec ? r.rec.W + '-' + r.rec.L + '-' + r.rec.T : '–') + '</td><td class="num">' + DP.poPct(r.po) + '</td><td class="num"><b>' + U.fmt(r.tot, 1) + '</b></td><td class="nw">' +
          (o1 ? (o1 === r.t ? '<span class="muted small">own pick</span>' : U.teamChip(o1, { link: 1 }) + ' <span class="badge info">traded</span>') + ' <span class="faint small">' + U.fmt(r.r1.v, 1) + '</span>' : '<span class="faint">–</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div><p class="small muted">' + (DP.C.phone() ? 'Swipe the table sideways for every pick: each' : 'Each') + ' square is one pick, first to last, darker = likelier. The value counts every round, on the same scale as players.' + (me ? ' A colored edge marks a team whose ' + YEAR + ' 1st you own.' : '') + '</p>';
  };

  // My Page widget: the top of the draft race
  (DP.regWidget || function (k, s) { (DP._wq = DP._wq || []).push([k, s]); })('draftrace', { name: 'Draft race', ic: '🏁', cat: 'prospects', ns: [4, 6, 14], n: 5, desc: 'The teams heading for the top ' + YEAR + ' picks: expected slot, the chance at #1 and who owns the 1st.', link: function () { return '#/picks'; },
    render: function (box, o) {
      var H = DP.myWidgetHelpers;
      if (DP.early(0)) { box.innerHTML = '<p class="small muted">' + esc(DP.earlyText(0)) + '</p>'; return; }
      DP.getSim(function (sim) {
        var D = DP.draftRaceData(sim);
        box.innerHTML = H.list(D.rows.slice(0, o.n || 5).map(function (r) { var o1 = r.r1 ? r.r1.pk.owner : null; return H.li(U.teamChip(r.t, { link: 1 }) + (o1 && o1 !== r.t ? ' <span class="faint small">→ ' + esc(U.teamAbbr(o1)) + '</span>' : ''), '~' + U.fmt(r.exp, 1) + ' <span class="faint small">#1 ' + DP.poPct(r.p1, 0) + '</span>'); }));
      });
    } });
})();
