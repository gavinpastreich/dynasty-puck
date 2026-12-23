/* Dynasty Puck HQ - Prospects & MNR (graduation tracker, team pipelines). The Draft Center and Mock Draft are in pages-draft.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};

  function tabs(cur, list, route, q) {
    return '<div class="tabs" role="tablist">' + list.map(function (t) {
      return '<button role="tab" aria-selected="' + (t[0] === cur) + '" class="' + (t[0] === cur ? 'on' : '') + '" data-tab="' + t[0] + '">' + esc(t[1]) + '</button>';
    }).join('') + '</div>';
  }
  function wireTabs(el, route, q) {
    U.qsa('[data-tab]', el).forEach(function (b) { b.addEventListener('click', function () { DP.go(route, null, Object.assign({}, q, { tab: b.dataset.tab })); }); });
  }

  // what a prospect brings in our categories: from projections if any, else from the scoring profile of his best line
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

  // ------------------------------------------------------------ Prospects & MNR
  DP.pages.prospects = {
    title: 'Prospects & MNR',
    render: function (el, hsh) {
      var E = DP.E, q = hsh.q, tab = q.tab || 'grad', me = DP.state.team, ft = q.team || '';
      if (tab === 'rank') { location.replace(U.hash('radar', null, { tab: 'rank', scope: ft })); return; }   // the rankings live on the Radar now
      var mnr = E.P.filter(function (p) { return p.gm && p.ct === 'MNR'; });
      var h = '<div class="page-head"><h1>' + ui.icon('prospects') + 'Prospects & MNR</h1><p class="sub">' + mnr.length + ' rostered MNR players. <b>Graduation rule:</b> an MNR player graduates at <b>' + E.RULES.gradSkater + ' career NHL regular-season GP (skaters)</b> or <b>' + E.RULES.gradGoalie + ' (goalies)</b>, counted from the NHL API\'s career totals (all past seasons, not just last year, and goalies included). A player who graduates during the season <b>stays at $0 for the rest of it</b> and signs his ELC (' + U.rule('elc') + ') in the offseason (or is dropped). If he is on your <b>active roster</b> when he graduates he has to stay there; if he is in the minors he can stay down, but once promoted he can\'t be sent back. One who hasn\'t graduated by the end of the NHL\'s regular season stays at $0. MNR players can be started in your weekly lineup.</p></div>';
      h += tabs(tab, [['grad', 'Graduation tracker'], ['pipes', 'Team pipelines'], ['rank', 'Rankings & news: Prospect Radar →']]);
      h += '<div id="pr-body"></div>';
      el.innerHTML = h;
      wireTabs(el, 'prospects', q);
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
        // your own players first on a phone, the league's totals under them
        body.innerHTML = (late ? '' : league) + (mine ? '<h2 class="lab' + (late ? '' : ' u-mt') + '">Your team first <span class="muted">(pick All under Team for everyone)</span></h2>' : '') + '<div id="gt"></div>' + (late ? league : '');
        ui.table(U.qs('#gt', body), {
          rows: rows, sort: 'wk', desc: false, csv: 'mnr-graduation-tracker.csv', search: function (x) { return x.p.n + ' ' + x.p.gm; }, filters: [teamF,
            { l: 'Status', opts: [['', 'All'], ['proj', 'Projected to graduate'], ['stay', 'Stays MNR'], ['none', 'No NHL projection'], ['done', 'Graduated']], fn: function (x, v) { return v === 'proj' ? x.g.week !== null : v === 'done' ? x.g.status === 'graduated' : v === 'stay' ? x.g.status === 'stays MNR' : x.g.status === 'not projected'; } },
            { l: 'NHL', opts: [['', 'All'], ['now', 'Played in the NHL, last 14 days'], ['minors', '… and sitting in a Minors slot']], def: hsh.q.nhl || '', fn: function (x, v) { return nhlNow(x) && (v === 'now' || x.p.fs === 'M'); } }],
          rowCls: function (x) { return x.p.gm === me ? 'mine' : ''; },
          cols: [{ k: 'n', l: 'Player', v: function (x) { return x.p.n; }, f: function (x) { return ui.pcell(x.p); } }, { k: 'pos', l: 'Pos', v: function (x) { return x.p.slot; }, f: function (x) { return ui.pos(x.p); } }, { k: 'gm', l: 'GM', v: function (x) { return x.p.gm; }, f: function (x) { return U.teamLabel(x.p.gm); } },
            { k: 'fs', l: 'Slot', title: 'Where he is in Fantrax: starting, on the bench, in the minors or in an IR slot', v: function (x) { return SLOT[x.p.fs] || x.p.fs || ''; }, f: function (x) { var s = SLOT[x.p.fs] || x.p.fs || '–'; return x.p.fs === 'M' && nhlNow(x) ? '<span class="badge warn" title="Playing NHL games but in a Minors slot: MNR players can be started">' + esc(s) + '</span>' : '<span class="small">' + esc(s) + '</span>'; } },
            { k: 'l14', l: 'Last 14 days', csv: function (x) { var l = x.p.l14; return !l || !l[0] ? '' : l[0] + ' GP, ' + (x.p.G ? l[1] + ' W, ' + U.rate(l[3]) : l[2] + ' G, ' + l[3] + ' A'); }, v: function (x) { return x.p.l14 ? x.p.l14[0] : 0; }, f: function (x) { var l = x.p.l14; if (!l || !l[0]) return '<span class="faint">–</span>'; return '<span class="small nw">' + l[0] + ' GP · ' + (x.p.G ? l[1] + ' W, ' + U.rate(l[3]) : l[2] + ' G, ' + l[3] + ' A') + '</span>'; } },
            { k: 'wk', ph: 1, l: 'Proj. graduation', cls: 'num', v: function (x) { return x.g.status === 'graduated' ? 98 : x.g.week !== null ? x.g.week : x.g.status === 'stays MNR' ? 99 : 100; }, f: function (x) { return x.g.week === null ? '<span class="faint">' + esc(x.g.status) + '</span>' : '<b class="nw">Wk ' + (x.g.week + 1) + '</b> <span class="small muted nw">' + U.date(x.g.date) + '</span>' + (x.p.inj ? '<br><span class="badge warn" title="Currently injured or holding out: graduation likely delayed">delay?</span>' : ''); } },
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
          return '<div class="card' + (tm === me ? '" style="border-color:var(--accent)' : '') + '"><h3>' + U.teamBadge(tm) + ' ' + esc(U.teamName(tm)) + ' <span class="badge info">' + TS[tm].prosGrade + '</span> <span class="faint small">#' + TS[tm].prosRank + ' · ' + list.length + ' MNR · value ' + U.fmt(TS[tm].pros, 1) + ' · ' + grads + ' graduating</span></h3><ul class="list-plain">' +
            list.slice(0, 5).map(function (p, i) { return '<li' + (i >= 3 ? ' class="xrowm"' : '') + '>' + ui.pcell(p, { pos: 1 }) + '<span class="u-right small muted">' + DP.prospectCats(p).slice(0, 3).map(esc).join(', ') + '</span><span class="num" style="width:44px">' + U.fmt(p.DV, 1) + '</span></li>'; }).join('') +
            '</ul><p class="small"><a href="' + U.hash('prospects', null, { tab: 'rank', team: tm }) + '">All ' + list.length + ' →</a></p></div>';
        }).join('') + '</div>';
      }
    }
  };

})();
