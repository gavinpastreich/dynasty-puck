/* Dynasty Puck HQ - Buy Low / Sell High: who is scoring (or stopping pucks) above or below his own normal rate this
 * season, the classic regression signal for trades and pickups.
 *   Skaters: goals vs expected goals = this season's shots x his normal shooting % (his last three NHL seasons, shrunk
 *     toward the league rate for his position with LUCK.shPrior (300) shots of weight).
 *   Goalies: goals saved vs his normal save % (last three seasons, shrunk toward the league with 1,500 shots) on an
 *     this season's real shots against (p.sa from the build; before 2026-12-19 an estimate, GAA x games / (1 - SV%), that ran
 *     up to 34% high for goalies pulled or in relief and made 3 of 73 flags; ninth data audit).
 * Only facts go in (NHL stats); the "normal" rate and the flags are a documented model, shown as such. The table also shows
 * what MoneyPuck's shot model makes of the same shots (pages-shots.js); the flags don't read it. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  // shPrior: shots of league rate in his normal shooting %, the same as SH_PRIOR in the build (300 from 2026-12-12)
  var LUCK = { shPrior: 300, svPrior: 1500, minSOG: 15, minGP: 4, sk: { goals: 3, z: 1.5 }, g: { goals: 6, z: 1.5 } };
  DP.LUCK = LUCK;

  var cache = null;
  DP.luck = function () {
    var E = DP.E;
    if (cache && cache.v === E.version) return cache;
    var cur = DP.meta.seasonId, prev = cur - 10001, first = cur - 3 * 10001;
    var agg = { F: [0, 0], D: [0, 0] }, gsa = 0, gsv = 0;
    E.P.forEach(function (p) {
      (p.h || []).forEach(function (r) {
        if (r[0] !== prev) return;
        if (p.G) { gsa += r[6] || 0; gsv += (r[6] || 0) * r[4]; } else { var k = p.D ? 'D' : 'F'; agg[k][0] += r[2]; agg[k][1] += r[5]; }
      });
    });
    var lg = { F: agg.F[1] ? agg.F[0] / agg.F[1] : 0.11, D: agg.D[1] ? agg.D[0] / agg.D[1] : 0.055, G: gsa ? gsv / gsa : 0.9 };
    var rows = [];
    E.P.forEach(function (p) {
      var y = p.ytd; if (!y) return;
      var hist = (p.h || []).filter(function (r) { return r[0] >= first && r[0] <= prev; });
      if (!p.G) {
        var S = y[5], G = y[2]; if (!(S >= LUCK.minSOG)) return;
        var G0 = E.sum(hist.map(function (r) { return r[2]; })), S0 = E.sum(hist.map(function (r) { return r[5]; }));
        var base = (G0 + lg[p.D ? 'D' : 'F'] * LUCK.shPrior) / (S0 + LUCK.shPrior), xg = S * base, d = G - xg, z = d / Math.sqrt(S * base * (1 - base));
        // the shooting % the projection assumes from here: its rest-of-season goals a game over its shots a game (none with
        // no games left). Not p.p26 less what he has: p26 is a whole season at those rates (until 2026-12-23 Luke Hughes, 14
        // goals on 93 shots, showed 1.4% where the projection has him at 8.4%)
        rows.push({ p: p, kind: 'S', gp: y[0], G: G, S: S, sh: G / S, base: base, S0: S0, xg: xg, d: d, z: z, ros: p.r && p.r.SOG > 0 && E.remGP(p) > 0 ? p.r.G / p.r.SOG : null,
          sig: d >= LUCK.sk.goals && z >= LUCK.sk.z ? 'sell' : d <= -LUCK.sk.goals && z <= -LUCK.sk.z ? 'buy' : null });
      } else {
        var gp = y[0], gaa = y[2], sv = y[3]; if (!(gp >= LUCK.minGP) || !(sv > 0 && sv < 1)) return;
        var SA0 = E.sum(hist.map(function (r) { return r[6] || 0; })), SV0 = E.sum(hist.map(function (r) { return (r[6] || 0) * r[4]; }));
        var gb = (SV0 + lg.G * LUCK.svPrior) / (SA0 + LUCK.svPrior), saReal = p.sa > 0, sa = saReal ? p.sa : gaa * gp / (1 - sv), gd = sa * (sv - gb), gz = gd / Math.sqrt(sa * gb * (1 - gb));
        rows.push({ p: p, kind: 'G', gp: gp, sv: sv, base: gb, S0: SA0, sa: sa, saReal: saReal, d: gd, z: gz,
          sig: gd >= LUCK.g.goals && gz >= LUCK.g.z ? 'sell' : gd <= -LUCK.g.goals && gz <= -LUCK.g.z ? 'buy' : null });
      }
    });
    var by = {}; rows.forEach(function (r) { by[r.p.id] = r; });
    return (cache = { v: E.version, rows: rows, by: by, lg: lg });
  };
  // the flag says what is happening; "sell high" is only said of your own players and "buy low" of the others: the Team Hub may
  // have a hot player of another team on your list to buy
  function sigBadge(r) {
    if (!r.sig) return '<span class="faint small">–</span>';
    var me = DP.state.team, own = !!me && r.p.gm === me;
    return r.sig === 'sell' ? '<span class="badge warn" title="Well above his normal rate: likely to cool off">' + (own ? 'sell high' : 'running hot') + '</span>' : '<span class="badge good" title="Well below his normal rate: likely to pick up">' + (own ? 'running cold' : 'buy low') + '</span>';
  }
  DP.luckBadge = sigBadge;
  function howTxt(r) { var a = Math.abs(r.z); return a >= 3 ? 'extreme' : a >= 2 ? 'strong' : a >= 1.5 ? 'clear' : a >= 1 ? 'mild' : 'normal'; }
  function why(r) {
    if (r.kind === 'S') return r.G + (r.G === 1 ? ' goal on ' : ' goals on ') + r.S + ' shots (' + U.pct(r.sh, 1) + ') vs his normal ' + U.pct(r.base, 1) + ': ' + (r.d > 0 ? '+' : '') + U.fmt(r.d, 1) + ' goals vs expected' + (r.ros !== null ? '; projected at ' + U.pct(r.ros, 1) + ' from here' : '');
    return U.rate(r.sv) + ' save % vs his normal ' + U.rate(r.base) + ' on ' + (r.saReal ? '' : '~') + Math.round(r.sa) + ' shots: ' + (r.d > 0 ? '+' : '') + U.fmt(r.d, 1) + ' goals saved vs his norm';
  }
  DP.luckWhy = why;

  DP.pages.luck = {
    title: 'Buy or Sell',
    render: function (el, hsh) {
      var q = hsh.q, me = DP.state.team, L = DP.luck(), kind = q.k === 'G' ? 'G' : 'S';
      var owner = q.owner || '', sig = q.sig !== undefined ? q.sig : 'flag';
      var go = function (o) { DP.go('luck', null, Object.assign({ k: kind === 'G' ? 'G' : undefined, owner: owner || undefined, sig: sig === 'flag' ? undefined : sig || 'all' }, o)); };
      var h = '<div class="page-head"><h1>' + DP.pageHead('luck') + '</h1><p class="sub">Who is scoring or stopping pucks well above or below his normal rate. That tends to drift back: a hot shooter is a sell-high candidate, a cold one a buy-low target. ' +
        'Normal rate = his last three NHL seasons, pulled toward the league\'s (' + U.pct(L.lg.F, 1) + ' for forwards, ' + U.pct(L.lg.D, 1) + ' for D, ' + U.rate(L.lg.G) + ' save %) when he has few shots. A model read, not a forecast.</p></div>';
      if (me) {
        var mineSell = L.rows.filter(function (r) { return r.p.gm === me && r.sig === 'sell'; }).sort(function (a, b) { return b.z - a.z; }), isNew = function (r) { return !!DP.justGot(r.p); };
        var fresh = mineSell.slice(0, 5).filter(isNew).map(function (r) { return r.p; }); mineSell = mineSell.filter(function (r) { return !isNew(r); }).slice(0, 5);   // (nobody who came by trade days ago: notes.js)
        var tgt = L.rows.filter(function (r) { return r.p.gm && r.p.gm !== me && r.sig === 'buy' && !DP.notFor(r.p, me); }).sort(function (a, b) { return b.p.DV - a.p.DV; });
        var fa = L.rows.filter(function (r) { return !r.p.gm && r.sig === 'buy' && r.p.WAR > 0; }).sort(function (a, b) { return b.p.WAR - a.p.WAR; }).slice(0, 5);
        // on a wide screen the targets stand beside the other two lists: as many as those have together, or the shorter side ends in
        // an empty half card (everybody flagged is in the table below)
        tgt = tgt.slice(0, Math.max(3, Math.min(8, mineSell.length + fa.length)));
        var card = function (title, list, act, empty, more) {
          return '<div class="card"><h2>' + title + '</h2>' + (list.length ? '<ul class="list-plain">' + list.map(function (r, i) {
            return '<li' + (i > 2 ? ' class="xrowm"' : '') + '>' + ui.pcell(r.p, { pos: 1, more: (r.p.gm && r.p.gm !== me ? U.teamChip(r.p.gm) + '<br>' : '') + esc(why(r)) + (act ? '<span class="pm-act">' + act(r) + '</span>' : '') }) + '</li>';
          }).join('') + '</ul>' + ui.xmore(list.length, 3) : '<p class="small muted">' + empty + '</p>') + (more || '') + '</div>';
        };
        h += '<div class="grid g2 tallr lk-cards">' +
          card('Sell high on your roster', mineSell, function (r) { return '<a class="btn sm" href="' + U.hash('finder', null, { mode: 'give', p: r.p.id }) + '" aria-label="Find deals for ' + esc(r.p.n) + '">Find deals</a>'; }, 'Nobody on your roster is running far above his normal rate.', fresh.length ? '<p>' + DP.leftNew(fresh) + '</p>' : '') +
          card('Buy-low targets', tgt, function (r) { return '<a class="btn sm" href="' + U.hash('finder', null, { mode: 'get', p: r.p.id }) + '" aria-label="Find deals for ' + esc(r.p.n) + '" title="What would it take to get this player?">Find deals</a>'; }, 'No rostered player elsewhere is running far below his normal rate.') +
          card('Cold free agents', fa, null, 'No free agent with a positive projection is running far below his normal rate.') + '</div>';
      }
      h += '<div class="u-mt controls">' + ui.choice('lk-k', 'Show', [['S', 'Skaters: shooting'], ['G', 'Goalies: save %']], kind) +
        '<label>Owner <select id="lk-owner"><option value="">Everyone</option>' + (me ? '<option value="mine"' + (owner === 'mine' ? ' selected' : '') + '>My team</option><option value="others"' + (owner === 'others' ? ' selected' : '') + '>Other teams</option>' : '') + '<option value="fa"' + (owner === 'fa' ? ' selected' : '') + '>Free agents</option>' + DP.meta.gms.map(function (g) { return '<option value="' + esc(g.code) + '"' + (owner === g.code ? ' selected' : '') + '>' + esc(g.name) + '</option>'; }).join('') + '</select></label>' +
        '<label>Signal <select id="lk-sig"><option value="flag"' + (sig === 'flag' ? ' selected' : '') + '>Flagged only</option><option value="sell"' + (sig === 'sell' ? ' selected' : '') + '>Running hot</option><option value="buy"' + (sig === 'buy' ? ' selected' : '') + '>Running cold</option><option value="all"' + (sig === 'all' ? ' selected' : '') + '>Everyone (' + (kind === 'S' ? LUCK.minSOG + '+ shots' : LUCK.minGP + '+ GP') + ')</option></select></label></div><div id="lk-t"></div>';
      h += '<details class="fine"><summary>What gets a flag, and what the columns mean</summary><p>Flag: ' + (kind === 'S' ? 'at least ' + LUCK.sk.goals + ' goals away from expected' : 'at least ' + LUCK.g.goals + ' goals saved away from his norm') + ' and at least ' + LUCK.sk.z + ' standard deviations from it (about a 1-in-15 swing by chance alone). ' +
        (kind === 'S' ? '<b>Projection assumes</b> = the shooting % the site\'s rest-of-season projection implies from here (it blends this season into the preseason projection), so you can see whether his value already expects him to cool off.' : 'Shots against are the NHL\'s count for this season (a ~ marks an estimate from GAA × games ÷ (1 − SV%), used only until the nightly build has the real count).') + '</p><p id="lk-mpx"></p></details><p class="small muted" id="lk-mp"></p>';
      el.innerHTML = h;
      U.qs('#lk-k', el).addEventListener('change', function (e) { go({ k: e.target.value === 'G' ? 'G' : undefined }); });
      U.qs('#lk-owner', el).addEventListener('change', function (e) { owner = e.target.value; go({}); });
      U.qs('#lk-sig', el).addEventListener('change', function (e) { sig = e.target.value; go({}); });
      var draw = function () {
        var rows = L.rows.filter(function (r) {
          if (r.kind !== kind) return false;
          if (owner === 'mine' && r.p.gm !== me) return false;
          if (owner === 'others' && (!r.p.gm || r.p.gm === me)) return false;
          if (owner === 'fa' && r.p.gm) return false;
          if (owner && !/^(mine|others|fa)$/.test(owner) && r.p.gm !== owner) return false;
          return sig === 'all' ? true : sig === 'flag' ? !!r.sig : r.sig === sig;
        });
        var cols = kind === 'S' ? [
          { k: 'n', l: 'Player', v: function (r) { return r.p.n; }, f: function (r) { return ui.pcell(r.p); } },
          { k: 'gm', l: 'Owner', v: function (r) { return r.p.gm || 'zz'; }, f: function (r) { return ui.owner(r.p); } },
          { k: 'sig', ph: 1, l: 'Signal', title: 'Running hot (your own: sell high): well above his normal rate, so likely to cool off. Running cold (other teams: buy low): well below it, so likely to pick up', v: function (r) { return r.z; }, f: sigBadge },
          { k: 'gp', l: 'GP', cls: 'num' },
          { k: 'G', l: 'G', cls: 'num' }, { k: 'S', l: 'SOG', cls: 'num' },
          { k: 'sh', l: 'Sh%', cls: 'num', v: function (r) { return r.sh; }, f: function (r) { return U.pct(r.sh, 1); } },
          { k: 'base', l: 'Normal', cls: 'num', title: 'His normal shooting %: last three seasons, pulled toward the league with ' + LUCK.shPrior + ' shots', v: function (r) { return r.base; }, f: function (r) { return U.pct(r.base, 1) + ' <span class="faint small">' + r.S0 + ' sh</span>'; } },
          { k: 'd', l: 'Goals vs expected', cls: 'num', v: function (r) { return r.d; }, f: function (r) { return ui.delta(r.d, 1); } },
          { k: 'z', l: 'How unusual', cls: 'num', title: 'How far he is from his own normal rate: normal, mild, clear, strong or extreme', v: function (r) { return Math.abs(r.z); }, f: function (r) { return '<span title="' + U.fmt(r.z, 2) + ' standard deviations">' + howTxt(r) + '</span>'; } },
          { k: 'ros', l: 'Projection assumes', cls: 'num', v: function (r) { return r.ros; }, f: function (r) { return r.ros === null ? '–' : U.pct(r.ros, 1); } },
          { k: 'dv', l: 'Value', cls: 'num', v: function (r) { return r.p.DV; }, f: function (r) { return U.fmt(r.p.DV, 1); } }
        ] : [
          { k: 'n', l: 'Goalie', v: function (r) { return r.p.n; }, f: function (r) { return ui.pcell(r.p); } },
          { k: 'gm', l: 'Owner', v: function (r) { return r.p.gm || 'zz'; }, f: function (r) { return ui.owner(r.p); } },
          { k: 'sig', ph: 1, l: 'Signal', title: 'Running hot (your own: sell high): well above his normal rate, so likely to cool off. Running cold (other teams: buy low): well below it, so likely to pick up', v: function (r) { return r.z; }, f: sigBadge },
          { k: 'gp', l: 'GP', cls: 'num' },
          { k: 'sv', l: 'SV%', cls: 'num', v: function (r) { return r.sv; }, f: function (r) { return U.rate(r.sv); } },
          { k: 'base', l: 'Normal', cls: 'num', v: function (r) { return r.base; }, f: function (r) { return U.rate(r.base) + ' <span class="faint small">' + r.S0 + ' sh</span>'; } },
          { k: 'sa', l: 'Shots ≈', cls: 'num', v: function (r) { return r.sa; }, f: function (r) { return U.fmt(r.sa, 0); } },
          { k: 'd', l: 'Saved vs norm', cls: 'num', v: function (r) { return r.d; }, f: function (r) { return ui.delta(r.d, 1); } },
          { k: 'z', l: 'How unusual', cls: 'num', title: 'How far he is from his own normal rate: normal, mild, clear, strong or extreme', v: function (r) { return Math.abs(r.z); }, f: function (r) { return '<span title="' + U.fmt(r.z, 2) + ' standard deviations">' + howTxt(r) + '</span>'; } },
          { k: 'dv', l: 'Value', cls: 'num', v: function (r) { return r.p.DV; }, f: function (r) { return U.fmt(r.p.DV, 1); } }
        ];
        // two more views of the same question from MoneyPuck's shot model (where each shot came from), when the file is in
        var MR = DP.mpRows && DP.mpRows(), mp = function (r) { return MR && MR.byId[r.p.id]; }, dash = '<span class="faint">–</span>';
        if (MR) cols.splice(cols.length - 1, 0, kind === 'S' ?
          { k: 'xg', l: 'Chances', cls: 'num', title: 'Expected goals from where and how he shot this season, whoever is shooting (MoneyPuck.com)', v: function (r) { var x = mp(r); return x ? x.xg : null; }, f: function (r) { var x = mp(r); return x ? U.fmt(x.xg, 1) : dash; } } :
          { k: 'gsax', l: 'vs shots faced', cls: 'num', title: 'Goals saved above expected: what the shots he faced were worth, from where they came (MoneyPuck.com), minus the goals he allowed', v: function (r) { var x = mp(r); return x ? x.gsax : null; }, f: function (r) { var x = mp(r); return x ? ui.delta(x.gsax, 1) : dash; } });
        if (MR && kind === 'S') cols.splice(cols.length - 1, 0, { k: 'dxg', l: 'vs chances', cls: 'num', title: 'His goals minus what his chances were worth (MoneyPuck.com). Elite shooters stay above it year after year', v: function (r) { var x = mp(r); return x ? x.d : null; }, f: function (r) { var x = mp(r); return x ? ui.delta(x.d, 1) : dash; } });
        U.qs('#lk-mpx', el).innerHTML = MR ? (kind === 'S' ? '<b>Chances</b> = the goals his shots were worth, by where and how he took them. <b>vs chances</b> = his goals minus that; the best shooters stay above it every year.' : '<b>vs shots faced</b> = the goals he saved, with the quality of the shots taken into account. One season of it says little about the next.') + ' The flags don\'t use it.' : '';
        U.qs('#lk-mp', el).innerHTML = MR ? DP.mpCredit + DP.mpAsOf() : '';
        ui.table(U.qs('#lk-t', el), { rows: rows, sort: 'z', cols: cols, variant: kind === 'G' ? 'G' : '', csv: 'buy-low-sell-high.csv', page: 50, phPage: 12, search: function (r) { return r.p.n + ' ' + (r.p.gm || 'FA') + ' ' + (r.p.t || ''); }, rowCls: function (r) { return r.p.gm && r.p.gm === me ? 'mine' : ''; }, empty: 'Nobody matches this filter.' });
      };
      draw();
      if (!DP.mp && DP.loadMP) DP.loadMP(function (M) { if (M && document.body.contains(U.qs('#lk-mp', el))) draw(); });
    }
  };
})();
