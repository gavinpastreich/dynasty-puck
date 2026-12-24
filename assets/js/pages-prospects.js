/* Dynasty Puck HQ - Prospects: Graduation (call-ups and the graduation tracker) and Teams (every team's pipeline), two of its buttons
 * (HUBS in app.js); the others are in pages-radar.js. The Draft Center and Mock Draft are in pages-draft.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};

  // what a prospect brings in our categories: from projections if any, else from the scoring profile of his best line
  DP.gradSay = function (g) { return g.status !== 'stays MNR' ? g.status : DP.E.seasonOver() ? 'didn\'t graduate this season' : 'won\'t graduate this season'; };   // E.graduation's word, for people
  DP.prospectCats = function (p) {
    var E = DP.E;
    if (p.r && p.projGP >= 20 && !p.G) {
      var keys = ['PtD', 'G', 'A', 'PIM', 'SOG', 'STP', 'Hit', 'Blk', 'Tk', 'Cor'];
      var labs = { PtD: 'Pt-D', G: 'G', A: 'A', PIM: 'PIM', SOG: 'SOG', STP: 'STP', Hit: 'Hit', Blk: 'Blk', Tk: 'Tk', Cor: 'Cor' };
      return keys.filter(function (k) { return p.war && p.war[k] > 0.3; }).sort(function (a, b) { return p.war[b] - p.war[a]; }).slice(0, 4).map(function (k) { return labs[k]; });
    }
    if (p.G) return ['W', 'SV%', 'GAA'];
    var line = E.nhle(p.car, p.dob), out = [];
    if (!line) return p.D ? ['Pt-D', 'Blk'] : [];
    var s = (p.car || []).find(function (x) { return x[0] === line.season && x[1] === line.lg; });
    if (!s) return [];
    var gp = s[3] || 1, g = s[4] / gp, a = s[5] / gp, pim = s[7] / gp;
    if (p.D) { out.push('Pt-D'); if (a > 0.5) out.push('A', 'STP'); out.push('Blk'); }
    else { if (g >= 0.4) out.push('G', 'SOG'); if (a >= 0.6) out.push('A'); if ((g + a) >= 1.1) out.push('STP'); }
    if (pim >= 1.2) out.push('PIM', 'Hit');
    return U.uniq(out).slice(0, 4);
  };

  // ------------------------------------------------------------ Graduation, Teams
  DP.pages.prospects = {
    title: 'Prospects',
    render: function (el, hsh) {
      var E = DP.E, q = hsh.q, tab = q.tab || 'grad', me = DP.state.team, ft = q.team || '';
      var mnr = E.P.filter(function (p) { return p.gm && p.ct === 'MNR'; });
      var h = '<div class="page-head"><h1>' + DP.pageHead('prospects') + '</h1><p class="sub">' + (tab !== 'grad' ? 'Every team\'s prospects side by side, the best group first. Graduating = projected to reach ' + E.RULES.gradSkater + ' career NHL games (goalies ' + E.RULES.gradGoalie + ') this season.</p></div>' :
        'Which prospects are about to graduate, and what to do about yours. ' + mnr.length + ' MNR players are on our rosters. <b>Graduation rule:</b> <b>' + E.RULES.gradSkater + ' career NHL regular-season games (skaters)</b> or <b>' + E.RULES.gradGoalie + ' (goalies)</b>. He <b>stays at $0 for the rest of that season</b>, then signs his ELC (' + U.rule('elc') + ') or is dropped. On your <b>active roster</b> when he graduates, he has to stay there; in the minors he can stay down, but once called up he can\'t be sent back. An MNR player can start in your lineup.</p></div>');
      h += '<div id="pr-body"></div>';
      el.innerHTML = h;
      var body = U.qs('#pr-body', el);
      // opens on your own team (all 295 of the league's were too many to find yours in); "All" is one choice away
      var own = ft || (q.team === undefined && me && mnr.some(function (p) { return p.gm === me; }) ? me : '');
      var teamF = { l: 'Team', opts: [['', 'All']].concat(DP.meta.gms.map(function (g) { return [g.code, g.name]; })), def: own, fn: function (p, v) { return (p.p || p).gm === v; } };
      if (tab === 'grad') {
        var rows = mnr.map(function (p) { return { p: p, g: E.graduation(p) }; });
        var nhlNow = function (x) { return !!(x.p.l14 && x.p.l14[0] > 0); }, SLOT = { A: 'Active', R: 'Bench', M: 'Minors', IR: 'IR' };
        var cw = Math.max(0, E.nowWeek()), soon = rows.filter(function (x) { return x.g.week !== null && x.g.week <= cw + 3; }).length;
        var mine = own === me && !!me, late = mine && DP.C.phone(), league = '<h2 class="lab' + (late ? ' u-mt' : '') + '">Whole league</h2><div class="stats">' + (E.seasonOver() ? DP.statTile('Graduated by the end of ' + DP.sy(0), String(rows.filter(function (x) { return x.g.status === 'graduated'; }).length), 'of ' + mnr.length + ' MNR: an ELC to sign this summer, or dropped') : DP.statTile('Still to graduate in ' + DP.sy(0), String(rows.filter(function (x) { return x.g.week !== null; }).length), 'projected, of ' + mnr.length + ' MNR · ' + rows.filter(function (x) { return x.g.status === 'graduated'; }).length + ' already have') + DP.statTile('In the next 4 weeks', String(soon), cw + 1 < E.NW ? 'weeks ' + (cw + 1) + '–' + Math.min(E.NW, cw + 4) : 'week ' + E.NW + ', the last one')) +   // (the summer read "weeks 27–26")
          DP.statTile('Within 10 GP of the line', String(rows.filter(function (x) { return x.g.need > 0 && x.g.need <= 10; }).length), 'career GP') + DP.statTile('ELC cap impact', U.m(rows.filter(function (x) { return x.g.status === 'graduated' || x.g.week !== null; }).length * (E.RULES.elcSalary || 1.5)), 'next season, if all ' + rows.filter(function (x) { return x.g.status === 'graduated' || x.g.week !== null; }).length + ' graduated or projected are signed') +
          DP.statTile('In the NHL now', String(rows.filter(nhlNow).length), 'NHL games in the last ' + (((DP.league || {}).form || {}).days || 14) + ' days · ' + rows.filter(function (x) { return nhlNow(x) && x.p.fs === 'M'; }).length + ' in a Minors slot') + '</div>';
        // the ones with no NHL games in sight (two thirds of a roster's prospects, a row of dashes each) start out of the table: a line has them
        var none = function (x) { return x.g.status === 'not projected'; }, seen = rows.filter(function (x) { return !own || x.p.gm === own; }), away = seen.filter(none).sort(U.by(function (x) { return x.p.DV; }, true)), sight = away.length < seen.length && away.length > 0;
        var far = !sight ? '' : own ? '<details class="small u-mts" id="gt-far"><summary>' + away.length + ' more ' + (mine ? 'of yours' : 'of ' + esc(U.teamName(own))) + ' with no NHL games in sight this season</summary><p>' + away.map(function (x) { return ui.plink(x.p) + ' <span class="faint nw">' + esc(x.p.slot) + (x.g.cgp ? ' · ' + x.g.cgp + '/' + x.g.thr + ' GP' : '') + '</span>'; }).join(', ') + '. For their rows, choose All under Status.</p></details>' :
          '<p class="small muted u-mts" id="gt-far">' + away.length + ' more have no NHL games in sight this season: choose All under Status for them.</p>';
        // your own players first on a phone, the league's totals under them
        body.innerHTML = (own ? DP.callUp.html(own) : '') + (late ? '' : league) + (mine ? '<h2 class="lab' + (late ? '' : ' u-mt') + '">Your team first <span class="muted">(pick All under Team for everyone)</span></h2>' : '') + '<div id="gt"></div>' + far + (late ? league : '');
        if (own) DP.callUp.run(U.qs('#callup', body), own);
        ui.table(U.qs('#gt', body), {
          rows: rows, sort: 'wk', desc: false, csv: 'mnr-graduation.csv', search: function (x) { return x.p.n + ' ' + x.p.gm; }, filters: [teamF,
            { l: 'Status', def: sight ? 'sight' : '', opts: [['', 'All'], ['sight', 'NHL games in sight'], ['proj', 'Projected to graduate'], ['stay', 'Won\'t graduate this season'], ['none', 'No NHL projection'], ['done', 'Graduated']], fn: function (x, v) { return v === 'sight' ? !none(x) : v === 'proj' ? x.g.week !== null : v === 'done' ? x.g.status === 'graduated' : v === 'stay' ? x.g.status === 'stays MNR' : x.g.status === 'not projected'; } },
            { l: 'NHL', opts: [['', 'All'], ['now', 'Played in the NHL, last 14 days'], ['minors', '… and sitting in a Minors slot']], def: hsh.q.nhl || '', fn: function (x, v) { return nhlNow(x) && (v === 'now' || x.p.fs === 'M'); } }],
          rowCls: function (x) { return x.p.gm === me ? 'mine' : ''; },
          cols: [{ k: 'n', l: 'Player', v: function (x) { return x.p.n; }, f: function (x) { return ui.pcell(x.p); } }, { k: 'pos', l: 'Pos', v: function (x) { return x.p.slot; }, f: function (x) { return ui.pos(x.p); } }, { k: 'gm', l: 'GM', v: function (x) { return x.p.gm; }, f: function (x) { return U.teamLabel(x.p.gm); } },
            { k: 'fs', l: 'Slot', title: 'Where he is in Fantrax: starting, on the bench, in the minors or in an IR slot', v: function (x) { return SLOT[x.p.fs] || x.p.fs || ''; }, f: function (x) { var s = SLOT[x.p.fs] || x.p.fs || '–'; return x.p.fs === 'M' && nhlNow(x) ? '<span class="badge warn" title="Playing NHL games but in a Minors slot: MNR players can be started">' + esc(s) + '</span>' : '<span class="small">' + esc(s) + '</span>'; } },
            { k: 'l14', l: 'Last 14 days', csv: function (x) { var l = x.p.l14; return !l || !l[0] ? '' : l[0] + ' GP, ' + (x.p.G ? l[1] + ' W, ' + U.rate(l[3]) : l[2] + ' G, ' + l[3] + ' A'); }, v: function (x) { return x.p.l14 ? x.p.l14[0] : 0; }, f: function (x) { var l = x.p.l14; if (!l || !l[0]) return '<span class="faint">–</span>'; return '<span class="small nw">' + l[0] + ' GP · ' + (x.p.G ? l[1] + ' W, ' + U.rate(l[3]) : l[2] + ' G, ' + l[3] + ' A') + '</span>'; } },
            { k: 'wk', ph: 1, l: 'Proj. graduation', cls: 'num', v: function (x) { return x.g.status === 'graduated' ? 98 : x.g.week !== null ? x.g.week : x.g.status === 'stays MNR' ? 99 : 100; }, f: function (x) { return x.g.week === null ? '<span class="faint">' + esc(DP.gradSay(x.g)) + '</span>' : '<b class="nw">Wk ' + (x.g.week + 1) + '</b> <span class="small muted nw">' + U.date(x.g.date) + '</span>' + (x.p.inj ? '<br><span class="badge warn" title="Currently injured or holding out: graduation likely delayed">delay?</span>' : ''); } },
            { k: 'cgp', ph: 1, l: 'Career GP', v: function (x) { return x.g.cgp / x.g.thr; }, f: function (x) { var fr = x.g.cgp / x.g.thr; return '<div class="pbar sh" title="' + x.g.cgp + ' of ' + x.g.thr + '">' + ui.meter(fr, fr >= 0.9 ? 'bad' : fr >= 0.6 ? 'warn' : '') + '<span class="num small" style="width:52px">' + x.g.cgp + '/' + x.g.thr + '</span></div>'; } },
            { k: 'need', l: 'Needs', cls: 'num', v: function (x) { return Math.max(0, x.g.need); }, f: function (x) { return x.g.need > 0 ? String(x.g.need) : '<span class="faint">–</span>'; } },
            { k: 'proj', l: 'Proj GP ' + DP.sy(0).slice(2), cls: 'num', v: function (x) { return x.p.projGP; }, f: function (x) { return U.fmt(x.p.projGP, 0); } },
            { k: 'prob', l: 'Chance to graduate', cls: 'num', title: 'The chance that he passes the graduation line this season', v: function (x) { return x.g.prob; }, f: function (x) { return U.pct(x.g.prob); } },
            { k: 'war', l: 'WAR', cls: 'num', v: function (x) { return x.p.r ? x.p.WAR : null; }, f: function (x) { return x.p.r ? ui.warCell(x.p.WAR, x.p) : '–'; } },
            { k: 'dv', l: 'Dynasty', cls: 'num', v: function (x) { return x.p.DV; }, f: function (x) { return U.fmt(x.p.DV, 1); } }]
        });
      } else {
        var TS = DP.teamSummary();
        body.innerHTML = '<div class="grid g2">' + E.teams.slice().sort(function (a, b) { return TS[b].pros - TS[a].pros; }).map(function (tm) {
          var list = mnr.filter(function (p) { return p.gm === tm; }).sort(U.by(function (p) { return p.DV; }, true));
          var grads = list.filter(function (p) { return E.graduation(p).week !== null; }).length;
          return '<div id="pp-' + esc(tm) + '" class="card' + (tm === me ? '" style="border-color:var(--accent)' : '') + '"><h2>' + U.teamBadge(tm) + ' ' + esc(U.teamName(tm)) + ' <span class="badge info">' + TS[tm].prosGrade + '</span> <span class="faint small">#' + TS[tm].prosRank + ' · ' + list.length + ' MNR · value ' + U.fmt(TS[tm].pros, 1) + ' · ' + grads + ' graduating</span></h2>' + (!list.length ? '<p class="small muted u-m0">No minor leaguers.</p></div>' : '<ul class="list-plain">' +
            list.slice(0, 5).map(function (p, i) { return '<li' + (i >= 3 ? ' class="xrowm"' : '') + '>' + ui.pcell(p, { pos: 1 }) + '<span class="u-right small muted">' + DP.prospectCats(p).slice(0, 3).map(esc).join(', ') + '</span><span class="num" style="width:44px">' + U.fmt(p.DV, 1) + '</span></li>'; }).join('') +
            '</ul><p class="small"><a href="' + U.hash('radar', null, { tab: 'rank', scope: tm }) + '" aria-label="' + (list.length > 1 ? 'All ' + list.length + ' prospects of ' : 'More on the one prospect of ') + esc(U.teamName(tm)) + '">' + (list.length > 1 ? 'All ' + list.length : 'More') + ' →</a></p></div>');
        }).join('') + '</div>';
      }
    }
  };

})();
