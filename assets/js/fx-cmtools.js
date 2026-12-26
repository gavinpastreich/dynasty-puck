/* Dynasty Puck HQ - "Potential fantasy app replacement": commissioner tools. The fixes a commissioner makes by hand
   today in Fantrax and the contract sheet: put a player on any team or release him, set his slot, change his contract,
   add or waive a cap penalty, move a draft pick. Every change needs a reason, is posted for the league (League activity,
   the message board and the teams' notifications) and can be undone as long as nothing has touched the same player,
   penalty or pick since. Saved in the sandbox only. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  var FX = DP.FX;
  var CTS = [['BID', 'BID: auction contract'], ['RFA1', 'RFA1: re-signed RFA'], ['ELC1', 'ELC1: entry-level'], ['MNR', 'MNR: minor-league ($0)'], ['FA', 'FA: free-agent signing']];
  var norm = function (x) { return String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); };
  var clone = function (o) { return o === undefined || o === null ? o : JSON.parse(JSON.stringify(o)); };
  var same = function (a, b) { return JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b); };
  var isNum = function (v) { return typeof v === 'number' && isFinite(v); };
  var nowIso = function () { return new Date().toISOString(); };
  var cid = function () { return 'C' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); };

  // the sandbox state of one player (undefined = as in the real league): FX.pState / FX.pRestore in fx-core.js
  var pState = function (id) { return FX.pState(id); }, pRestore = function (id, st) { FX.pRestore(id, st); };
  function deadFind(t, id) { var L = FX.st().dead[t] || []; for (var i = 0; i < L.length; i++) if (L[i].cm === id) return i; return -1; }
  function deadDrop(t, id) { var i = deadFind(t, id); if (i >= 0) FX.st().dead[t].splice(i, 1); }

  // a contract in words: "BID $3.25M × 3y, then RFA"
  function kStr(k) {
    if (!k) return 'no contract';
    var nums = (k.cy || []).filter(isNum), aft = (k.cy || []).filter(function (v) { return typeof v === 'string'; })[0];
    var flat = nums.every(function (v) { return v === nums[0]; });
    var amt = !nums.length ? 'no salary' : k.ct === 'MNR' && !nums[0] ? '$0' : flat ? U.m(nums[0], 2) : nums.map(function (v) { return U.m(v, 2); }).join(' / ');
    return k.ct + ' ' + amt + (nums.length > 1 ? ' × ' + nums.length + 'y' : '') + (aft ? ', then ' + aft : '');
  }
  FX.cmKStr = kStr;

  // a commissioner change: logged for the league (activity, board, notifications) with what's needed to undo it
  function record(teams, text, why, cm, id) {
    teams = teams.filter(function (t, i) { return t && teams.indexOf(t) === i; });
    cm.cid = cm.cid || cid(); cm.why = why;
    FX.log('commish', teams.length > 1 ? teams : teams[0] || '', 'Commissioner: ' + text + '. Reason: ' + why, Object.assign({ cm: cm }, id ? { id: id } : {}));
    FX.post('', '🛠️ Commissioner: ' + text + '. Reason: ' + why, true);
    FX.save();
    return cm.cid;
  }

  FX.cmRecord = record;
  // ask the commissioner for a reason (the league sees it with the change); fn(reason) runs on confirm
  FX.askReason = function (title, html, go, fn, ph) {
    var body = ui.modal('<h2>' + esc(title) + '</h2>' + (html || '') + '<label class="small" for="cmq-why">Reason (shown to the league)</label><input id="cmq-why" type="text" maxlength="160" style="width:100%" placeholder="' + esc(ph || 'e.g. agreed at the league meeting') + '" aria-describedby="cmq-msg"><p class="small bad" id="cmq-msg" role="alert"></p><p><button class="btn primary" type="button" id="cmq-go">' + esc(go) + '</button> <button class="btn ghost" type="button" id="cmq-no">Cancel</button></p>');
    var inp = U.qs('#cmq-why', body); if (inp) { inp.focus(); setTimeout(function () { if (document.activeElement !== inp) inp.focus(); }, 60); }   // the modal focuses its close button first
    U.qs('#cmq-no', body).addEventListener('click', function () { ui.closeModal(); });
    U.qs('#cmq-go', body).addEventListener('click', function () {
      var r = inp.value.trim(); if (r.length < 3) { U.qs('#cmq-msg', body).textContent = 'Give a reason (at least 3 letters): the league sees it.'; inp.setAttribute('aria-invalid', 'true'); inp.focus(); return; }
      ui.closeModal(); fn(r);
    });
  };
  // can this change still be undone? (nothing has touched the same player, penalty or pick since)
  function undoable(e) {
    var c = e.cm, s = FX.st();
    if (!c || c.undone) return false;
    if (c.type === 'set') return same(s.set, c.after);
    if (c.type === 'p') return same(pState(c.id), c.after) && (!c.dead || deadFind(c.dead.t, c.dead.id) >= 0);
    if (c.type === 'pen') return deadFind(c.t, c.cid) >= 0;
    if (c.type === 'waive') return true;
    if (c.type === 'pick') return same((s.pk || {})[c.key], c.after) && !(c.pk && FX.pickUsed(c.pk));
    return false;
  }
  function undo(e) {
    var c = e.cm, s = FX.st();
    if (!undoable(e)) return 'It changed since: undo the later changes first, or make a new change';
    if (c.type === 'p') { pRestore(c.id, c.before); if (c.dead) deadDrop(c.dead.t, c.dead.id); }
    if (c.type === 'pen') deadDrop(c.t, c.cid);
    if (c.type === 'waive') { var L = s.dead[c.t] = s.dead[c.t] || []; L.splice(Math.min(c.at, L.length), 0, clone(c.entry)); }
    if (c.type === 'pick') { s.pk = s.pk || {}; if (c.pk) FX.setPickOwner(c.pk, c.before); else if (c.before === undefined) delete s.pk[c.key]; else s.pk[c.key] = c.before; }
    if (c.type === 'set') s.set = clone(c.before);
    c.undone = nowIso();
    var teams = Array.isArray(e.team) ? e.team : [e.team];
    FX.log('commish', teams.length > 1 ? teams : teams[0] || '', 'Commissioner undid: ' + e.t.replace(/^Commissioner: /, '').replace(/\. Reason: .*$/, ''), c.id ? { id: c.id } : {});
    FX.post('', '🛠️ Commissioner undid an earlier change: ' + e.t.replace(/^Commissioner: /, '').replace(/\. Reason: .*$/, ''), true);
    FX.save();
    return '';
  }
  FX.cmUndo = function (cidv) { var e = FX.st().log.filter(function (x) { return x.cm && x.cm.cid === cidv; })[0]; return e ? undo(e) : 'Not found'; };

  // the player edit: team, slot and contract in one change
  FX.cmEdit = function (p, o) {
    var E = DP.E, s = FX.st(), R = E.RULES;
    var oldT = FX.owner(p), oldK = clone(FX.k(p)), oldSlot = FX.slot(p), before = pState(p.id);
    var newT = o.team || null, parts = [], dead = null;
    if (newT && !E.rosters[newT]) return 'Unknown team';
    if (newT) {
      if (!o.k || !o.k.ct) return 'Pick a contract type';
      if (!isNum(o.k.cy[0])) return 'Give him a ' + E.YEARS[0] + ' salary (0 for an MNR contract): a rostered player has to have one';
      var sl = o.slot || 'BN';
      if (sl === 'F' || sl === 'D' || sl === 'G') { var why = FX.canSlot(p, sl); if (why) return why; }
    }
    // release with dead cap (the league's rule: BID / ELC1 / RFA1 drops leave a share of every remaining year)
    if (oldT && !newT && o.dead) {
      var amt = E.deadCapCounts({ ct: oldK.ct }) ? oldK.cy.map(function (v) { return isNum(v) && v > 0 ? v * R.deadCapPct : 0; }) : [];
      if (amt.some(function (v) { return v > 0; })) { var did = cid(); (s.dead[oldT] = s.dead[oldT] || []).push({ n: p.n, amt: amt, d: nowIso(), cm: did }); dead = { t: oldT, id: did, amt0: amt[0] }; }
    }
    if (newT) {
      s.own[p.id] = newT; s.slot[p.id] = o.slot || 'BN';
      if (s.wv) delete s.wv[p.id];   // off waivers once he's on a team
      if (oldT !== newT && s.block) delete s.block[p.id];   // his new team didn't put him on the block
      var kNew = { ct: o.k.ct, cy: o.k.cy.slice() };
      if (!same(kNew, oldK)) s.k[p.id] = kNew;
      if (oldT !== newT) parts.push(oldT ? 'moved ' + p.n + ' from ' + U.teamName(oldT) + ' to ' + U.teamName(newT) : 'put ' + p.n + ' on ' + U.teamName(newT));
      if (oldT === newT && oldSlot !== s.slot[p.id]) parts.push('moved ' + p.n + ' to ' + FX.SLOT_NAME[s.slot[p.id]]);
      if (!same(kNew, oldK)) parts.push((parts.length ? 'contract ' : 'changed ' + p.n + '\'s contract: ') + kStr(oldK) + ' → ' + kStr(kNew));
      else if (oldT !== newT) parts.push('on his ' + kStr(oldK));
    } else if (oldT) {
      s.own[p.id] = null; delete s.slot[p.id]; delete s.k[p.id]; if (s.block) delete s.block[p.id];
      // a release is a drop: waivers as in FX.drop, unless the commissioner unticks it
      var wvH = o.waivers !== false ? s.set.waiverHours : 0;
      if (wvH > 0) (s.wv = s.wv || {})[p.id] = { until: new Date(Date.now() + wvH * 3600e3).toISOString(), from: oldT };
      else if (s.wv) delete s.wv[p.id];
      parts.push('released ' + p.n + ' from ' + U.teamName(oldT) + (dead ? ' (dead cap ' + U.m(dead.amt0, 2) + ' this season)' : o.dead === false && E.deadCapCounts({ ct: oldK.ct }) ? ' (dead cap waived)' : '') +
        (wvH > 0 ? ', on waivers for ' + wvH + ' hours' : ', straight to free agency (no waivers)'));
    }
    if (!parts.length) return 'Nothing changed';
    var after = pState(p.id);
    if (same(before, after) && !dead) return 'Nothing changed';
    record([oldT, newT], parts.join('; '), o.why, { type: 'p', id: p.id, before: before, after: after, dead: dead }, p.id);
    return '';
  };
  FX.cmPenalty = function (t, amt, why) {
    var s = FX.st(), id = cid();
    if (!amt.some(function (v) { return v > 0; })) return 'Enter an amount for at least one season';
    (s.dead[t] = s.dead[t] || []).push({ n: 'Penalty: ' + why, amt: amt, d: nowIso(), cm: id });
    var yrs = amt.map(function (v, y) { return v > 0 ? U.m(v, 2) + ' in ' + DP.E.YEARS[y] : null; }).filter(Boolean);
    record([t], 'cap penalty for ' + U.teamName(t) + ': ' + yrs.join(', '), why, { type: 'pen', t: t, cid: id });
    return '';
  };
  FX.cmWaive = function (t, i, why) {
    var s = FX.st(), L = s.dead[t] || [], x = L[i]; if (!x) return 'Not found';
    L.splice(i, 1);
    record([t], 'waived ' + U.poss(U.teamName(t)) + ' dead cap for ' + x.n.replace(/^Penalty: /, 'the penalty "') + (x.n.indexOf('Penalty: ') === 0 ? '"' : '') + ' (' + U.m(x.amt[0] || 0, 2) + ' this season)', why, { type: 'waive', t: t, at: i, entry: clone(x) });
    return '';
  };
  FX.cmPick = function (pk, to, why) {
    var E = DP.E, s = FX.st(); s.pk = s.pk || {};
    var key = E.pickKey(pk), from = FX.pickOwner(pk), before = s.pk[key];
    if (from === to) return 'He already owns it';
    if (FX.pickUsed(pk)) return 'That pick was already used in the draft';
    FX.setPickOwner(pk, to);
    record([from, to], 'moved the ' + pk.year + ' round ' + pk.round + ' pick (' + U.poss(U.teamName(pk.orig)) + ') from ' + U.teamName(from) + ' to ' + U.teamName(to), why, { type: 'pick', key: key, before: before, after: to, pk: { year: pk.year, round: pk.round, orig: pk.orig } });
    return '';
  };

  // ------------------------------------------------------------------ page
  DP.pages['app-cmtools'] = {
    title: 'Commissioner tools · app prototype',
    render: function (el, hsh) {
      var E = DP.E, s = FX.st(), R = E.RULES, q = hsh.q, p = q.p ? E.byId[q.p] : null;
      var sel = function (id, v, opts, attrs) { return '<select id="' + id + '"' + (attrs || '') + '>' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(v) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>'; };
      var f = function (id, label, input, note) { return '<div class="fxset"><label for="' + id + '">' + label + '</label>' + input + (note ? '<div class="small faint">' + note + '</div>' : '') + '</div>'; };
      var teamOpts = E.teams.map(function (t) { return [t, U.teamName(t)]; });
      var h = FX.head('🛠️ Commissioner tools', 'The fixes a commissioner makes by hand today: put a player on any team or release him, change his slot or contract, add or waive a cap penalty, move a draft pick. The rules don\'t block these (it\'s an override), but every change needs a reason, is posted for the whole league and can be undone.');
      h += '<p class="small"><a href="#/app-commish">← Commissioner</a></p>';
      if (FX._cmMsg) { h += '<div class="callout ' + (FX._cmMsg.bad ? 'warn' : 'good') + ' small" role="status">' + FX._cmMsg.html + '</div>'; FX._cmMsg = null; }

      // --- player
      h += '<div class="card"><h2>Player</h2><label class="small" for="cmt-q">Find a player (any team, or a free agent)</label><input id="cmt-q" type="search" autocomplete="off" placeholder="Name…" value="' + esc(p ? p.n : '') + '" style="width:100%;max-width:420px"><ul class="list-plain fxcm-res" id="cmt-res" aria-live="polite"></ul>';
      var recent = []; s.log.forEach(function (e) { if (e.kind === 'commish' && e.id && recent.indexOf(e.id) < 0 && E.byId[e.id]) recent.push(e.id); });
      if (recent.length && !p) h += '<p class="small faint">Changed lately: ' + recent.slice(0, 8).map(function (id) { return '<a href="' + U.hash('app-cmtools', null, { p: id }) + '">' + esc(E.byId[id].n) + '</a>'; }).join(' · ') + '</p>';
      if (p) {
        var o = FX.owner(p), k = FX.k(p), sl = FX.slot(p), real = { ct: p.ct, cy: p.cy };
        var after = (k.cy || []).filter(function (v) { return typeof v === 'string'; })[0] || '';
        var mnr = (p.ct === 'MNR' || k.ct === 'MNR') && !FX.graduated(p);
        h += '<div class="fxcm-cur"><div><b>' + ui.plink(p) + '</b> ' + ui.pos(p) + ' <span class="small muted">' + esc(p.t || p.nt || 'no NHL team') + (p.age ? ' · ' + Math.floor(p.age) + ' yrs' : '') + ' · ' + (p.cgp || 0) + ' career NHL GP' + (p.ct === 'MNR' ? ' (MNR line ' + p.gradThr + ')' : '') + '</span></div>' +
          '<div class="small">Now: ' + (o ? FX.chip(o) + ' · ' + esc(FX.SLOT_NAME[sl] || sl || '–') + ' · ' + esc(kStr(k)) : 'Free agent') + '</div>' +
          '<div class="small faint">Real league: ' + (p.gm ? esc(U.teamName(p.gm)) + ' · ' + esc(kStr(real)) : 'not rostered') + (s.k[p.id] || Object.prototype.hasOwnProperty.call(s.own, p.id) ? ' <span class="badge warn">' + FX.sb('changed here', 'changed in this league') + '</span>' : '') + '</div></div>';
        h += '<div class="fxsets fxcm-f">' +
          f('cmt-team', 'Team', sel('cmt-team', o || '', [['', 'Free agent (release)']].concat(teamOpts))) +
          f('cmt-slot', 'Slot', sel('cmt-slot', sl || (mnr ? 'MIN' : 'BN'), FX.SLOTS.map(function (x) { return [x, FX.SLOT_NAME[x]]; })), 'Injured reserve and Minors are off this season\'s cap') +
          f('cmt-ct', 'Contract type', sel('cmt-ct', k.ct || 'FA', CTS)) +
          f('cmt-after', 'When it ends', sel('cmt-after', after, [['', '–'], ['RFA', 'RFA'], ['UFA', 'UFA']])) + '</div>';
        h += '<fieldset class="fxcm-yrs"><legend class="small">Salary by season ($M; blank = no contract that season)</legend>' + E.YEARS.map(function (y, i) {
          var v = (k.cy || [])[i];
          return '<label><span class="small">' + esc(y) + '</span><input type="number" inputmode="decimal" step="0.05" min="0" max="40" id="cmt-y' + i + '" value="' + (isNum(v) ? v : '') + '"></label>';
        }).join('') + '</fieldset>';
        // presets from the league's rules
        h += '<div class="fxcm-pre"><span class="small muted">Fill in:</span> ' +
          '<button class="btn sm" type="button" data-pre="elc2">ELC ' + U.m(R.elcSalary, 1) + ' × 2</button> <button class="btn sm" type="button" data-pre="elc1">ELC × 1</button> ' +
          '<button class="btn sm" type="button" data-pre="mnr">MNR $0</button> <button class="btn sm" type="button" data-pre="fa">FA ' + U.m(s.set.faSalary, 1) + '</button> ' +
          (p.gm ? '<button class="btn sm ghost" type="button" data-pre="real">Real league\'s contract</button>' : '') +
          '<span class="fxcm-bid"><label class="small" for="cmt-bid">Auction win $M</label><input id="cmt-bid" type="number" inputmode="decimal" step="0.1" min="1" max="40" value="' + (isNum(k.cy[0]) && k.cy[0] >= 1 ? k.cy[0] : '') + '"> <label class="small" for="cmt-bs">from</label>' + sel('cmt-bs', '0', E.YEARS.slice(0, 3).map(function (y, i) { return [i, y]; })) + ' <button class="btn sm" type="button" data-pre="bid">Term from the bands</button></span></div>';
        var counts = o && E.deadCapCounts({ ct: k.ct });
        h += (o && s.set.waiverHours > 0 ? '<label class="small fxcm-dead"><input type="checkbox" id="cmt-wv" checked> If he\'s released: put him on waivers for ' + s.set.waiverHours + ' hours like any drop (' + esc(U.teamName(o)) + ' can\'t claim him back)</label>' : '') +
          (o ? '<label class="small fxcm-dead"><input type="checkbox" id="cmt-dead"' + (counts ? ' checked' : '') + '> If he\'s released: charge dead cap (' + Math.round(R.deadCapPct * 100) + '% of every remaining year, the rule for ' + (R.deadCapContracts || []).join('/') + ' contracts' + (counts ? ': ' + U.m(FX.deadOf(p)[0] || 0, 2) + ' this season' : '; his ' + esc(k.ct) + ' contract has none') + ')</label>' : '') +
          f('cmt-why', 'Reason (shown to the league)', '<input id="cmt-why" type="text" maxlength="160" placeholder="e.g. Fantrax sync error, trade approved by vote, ELC signed" style="width:100%">') +
          '<button class="btn primary" type="button" id="cmt-save">Save the change</button> <a class="btn ghost" href="#/app-cmtools">Clear</a>';
      }
      h += '</div>';

      // --- cap penalties
      var deadRows = [];
      E.teams.forEach(function (t) { (s.dead[t] || []).forEach(function (x, i) { deadRows.push({ t: t, i: i, x: x }); }); });
      h += '<div class="grid g2" style="margin-top:14px"><div class="card"><h2>Cap penalties</h2><p class="small muted">Dead cap made ' + FX.sb('here', 'in this league') + ' (drops and penalties). Real penalties come from the contract sheet and the league\'s records.</p>' +
        (deadRows.length ? '<ul class="list-plain small fxcm-dl">' + deadRows.map(function (r) {
          return '<li>' + FX.chip(r.t, { short: 1 }) + ' <span class="grow">' + esc(r.x.n) + ': ' + r.x.amt.map(function (v, y) { return v > 0 ? U.m(v, 2) + ' ' + E.YEARS[y].slice(2) : null; }).filter(Boolean).join(', ') + '</span> <button class="btn sm ghost" type="button" data-waive="' + esc(r.t) + '|' + r.i + '">Waive</button></li>';
        }).join('') + '</ul>' : '<p class="small faint">None ' + FX.sb('here', 'in this league') + '.</p>') +
        '<h3 class="small">Add a penalty</h3><div class="fxsets">' + f('cmt-pt', 'Team', sel('cmt-pt', FX.me() || E.teams[0], teamOpts)) + '</div>' +
        '<fieldset class="fxcm-yrs"><legend class="small">Amount by season ($M)</legend>' + E.YEARS.slice(0, 4).map(function (y, i) { return '<label><span class="small">' + esc(y) + '</span><input type="number" inputmode="decimal" step="0.05" min="0" max="40" id="cmt-p' + i + '"></label>'; }).join('') + '</fieldset>' +
        f('cmt-pwhy', 'Reason', '<input id="cmt-pwhy" type="text" maxlength="160" placeholder="e.g. late lineup fee, illegal roster for a week" style="width:100%">') +
        '<button class="btn" type="button" id="cmt-padd">Add the penalty</button>' +
        (function () { var rp = (DP.league.penalties || []); return rp.length ? '<details class="small" style="margin-top:8px"><summary>Real penalties on record (' + rp.length + ')</summary><ul class="list-plain">' + rp.map(function (x) { return '<li>' + FX.chip(x.gm, { short: 1 }) + ' ' + esc(x.n || x.label || '') + ': ' + (x.amt || []).map(function (v, y) { return v > 0 ? U.m(v, 2) + ' ' + E.YEARS[y].slice(2) : null; }).filter(Boolean).join(', ') + '</li>'; }).join('') + '</ul></details>' : ''; })() + '</div>';

      // --- draft picks
      var picks = (DP.league.picks || []).filter(function (pk) { return pk.year >= 2027; });
      h += '<div class="card"><h2>Draft picks</h2><p class="small muted">Move a pick to another team (a trade made outside the app, a forfeited pick, a fix).</p><div class="fxsets">' +
        f('cmt-pk', 'Pick', sel('cmt-pk', '', [['', 'Pick one…']].concat(picks.map(function (pk) { var ow = FX.pickOwner(pk); return [E.pickKey(pk), pk.year + ' round ' + pk.round + ' · ' + U.teamAbbr(pk.orig) + '\'s' + (ow !== pk.orig ? ' (now ' + U.teamAbbr(ow) + ')' : '')]; })))) +
        f('cmt-pkto', 'New owner', sel('cmt-pkto', '', [['', 'Pick a team…']].concat(teamOpts))) + '</div>' +
        f('cmt-pkwhy', 'Reason', '<input id="cmt-pkwhy" type="text" maxlength="160" placeholder="e.g. pick forfeited for a roster violation" style="width:100%">') +
        '<button class="btn" type="button" id="cmt-pkgo">Move the pick</button></div></div>';

      // --- the commissioner's log
      var mine = s.log.filter(function (e) { return e.kind === 'commish'; });
      h += '<div class="card" style="margin-top:14px"><h2>Commissioner log</h2><p class="small muted">Every change made here, newest first. Also in <a href="' + U.hash('app-moves', null, { k: 'commish' }) + '">League activity</a>, on the message board and in each team\'s notifications.</p>' +
        (mine.length ? '<ul class="list-plain small fxcm-log">' + mine.slice(0, 60).map(function (e) {
          var can = e.cm && undoable(e);
          return '<li><span class="faint nowrap">' + esc(FX.ago(e.d)) + '</span> <span class="grow">' + esc(e.t) + (e.cm && e.cm.undone ? ' <span class="badge">undone</span>' : '') + '</span>' +
            (e.cm && !e.cm.undone ? (can ? '<button class="btn sm ghost" type="button" data-undo="' + esc(e.cm.cid) + '">Undo</button>' : '<span class="faint small" title="The same player, penalty or pick changed after this">changed since</span>') : '') + '</li>';
        }).join('') + '</ul>' : '<p class="small faint">No changes yet.</p>') + '</div>';
      // --- managers' moves: the commissioner can reverse an add, drop, waiver claim or trade made in the app
      var mv = s.log.filter(function (e) { return e.rev && (e.kind === 'add' || e.kind === 'drop' || e.kind === 'claim' || e.kind === 'trade'); });
      h += '<div class="card" style="margin-top:14px"><h2>Reverse a manager\'s move</h2><p class="small muted">An add, drop, waiver claim or trade made in the app, newest first. Reversing puts every player, pick and dead-cap charge in it back how it was and is posted for the league with your reason. It works as long as nothing in it has changed since (otherwise reverse the later move first).</p>' +
        (mv.length ? '<ul class="list-plain small fxcm-log">' + mv.slice(0, 40).map(function (e, i) {
          var ok = FX.revOk(e);
          return '<li><span class="faint nowrap">' + esc(FX.ago(e.d)) + '</span> <span class="grow">' + esc(e.t) + (e.rev.done ? ' <span class="badge">reversed</span>' : '') + '</span>' +
            (e.rev.done ? '' : ok ? '<button class="btn sm ghost" type="button" data-rev="' + i + '">Reverse</button>' : '<span class="faint small">changed since</span>') + '</li>';
        }).join('') + '</ul>' : '<p class="small faint">No moves made in the app yet.</p>') + '</div>';
      el.innerHTML = h + FX.sandboxNote(); FX.wire(el);
      U.qsa('[data-rev]', el).forEach(function (b) {
        b.addEventListener('click', function () {
          var e = mv[+b.getAttribute('data-rev')]; if (!e) return;
          var body = ui.modal('<h2>Reverse this move?</h2><p>' + esc(e.t) + '</p><p class="small muted">Everything in it goes back how it was before. The league sees the reversal and your reason.</p><label class="small" for="cmr-why">Reason (shown to the league)</label><input id="cmr-why" type="text" maxlength="160" style="width:100%" placeholder="e.g. made by mistake, broke a league rule"><p><button class="btn primary" type="button" id="cmr-go">Reverse it</button> <button class="btn ghost" type="button" id="cmr-no">Cancel</button></p>');
          U.qs('#cmr-no', body).addEventListener('click', function () { ui.closeModal(); });
          U.qs('#cmr-go', body).addEventListener('click', function () {
            var r = U.qs('#cmr-why', body).value.trim(); if (r.length < 3) { U.toast('Give a reason: the league sees it'); return; }
            ui.closeModal();
            var tms = Array.isArray(e.team) ? e.team : [e.team];
            if (done(FX.reverse(e, r), tms, 'Reversed and posted for the league.')) { U.toast('Reversed and posted for the league'); DP.render(); }
          });
        });
      });

      // --- wiring
      var res = U.qs('#cmt-res', el), qi = U.qs('#cmt-q', el);
      var search = function () {
        var t = norm(qi.value.trim());
        if (t.length < 2 || (p && qi.value === p.n)) { res.innerHTML = ''; return; }
        var hits = E.P.filter(function (x) { return norm(x.n).indexOf(t) >= 0; }).sort(function (a, b) {
          var as = norm(a.n).indexOf(t) === 0 || norm(a.n).indexOf(' ' + t) >= 0 ? 0 : 1, bs = norm(b.n).indexOf(t) === 0 || norm(b.n).indexOf(' ' + t) >= 0 ? 0 : 1;
          return as - bs || (FX.owner(b) ? 1 : 0) - (FX.owner(a) ? 1 : 0) || (b.WAR || 0) - (a.WAR || 0);
        }).slice(0, 10);
        res.innerHTML = hits.length ? hits.map(function (x) { var ow = FX.owner(x); return '<li><a href="' + U.hash('app-cmtools', null, { p: x.id }) + '">' + ui.pos(x) + ' <b>' + esc(x.n) + '</b> <span class="faint">' + esc(x.t || '') + '</span></a> <span class="small">' + (ow ? esc(U.teamAbbr(ow)) + ' · ' + esc(kStr(FX.k(x))) : 'FA') + '</span></li>'; }).join('') : '<li class="small faint">No player by that name.</li>';
      };
      qi.addEventListener('input', search);
      var done = function (msg, teams, lead) {
        if (msg) { U.toast(msg); return false; }
        var iss = [];
        FX._idx = null;   // the roster index is rebuilt on save; the check below needs the new rosters
        (teams || []).forEach(function (t, i) { if (t && teams.indexOf(t) === i) FX.issues(t).filter(function (x) { return x.lvl === 'bad'; }).forEach(function (x) { iss.push('<b>' + esc(U.teamAbbr(t)) + '</b>: ' + x.t); }); });
        FX._cmMsg = { bad: iss.length, html: (lead || 'Saved and posted for the league.') + (iss.length ? ' Now out of line (the commissioner can fix it, or the team gets the notice): ' + iss.join('; ') : '') };
        if (!lead) U.toast('Saved and posted for the league' + (iss.length ? ': ' + iss.length + ' team' + (iss.length > 1 ? 's are' : ' is') + ' now out of line (see the note above)' : ''));   // (callers with their own words toast them)
        return true;
      };
      var why = function (id) { var v = U.qs('#' + id, el).value.trim(); if (v.length < 3) { U.toast('Give a reason: the league sees it with the change'); U.qs('#' + id, el).focus(); return null; } return v; };
      if (p) {
        var tSel = U.qs('#cmt-team', el), sSel = U.qs('#cmt-slot', el), o0 = FX.owner(p);
        var syncSlot = function () {
          sSel.disabled = !tSel.value;
          if (tSel.value && tSel.value !== o0) sSel.value = (p.ct === 'MNR' && !FX.graduated(p)) ? 'MIN' : 'BN';
        };
        tSel.addEventListener('change', syncSlot); sSel.disabled = !tSel.value;
        var fill = function (ct, cy) {
          U.qs('#cmt-ct', el).value = ct;
          E.YEARS.forEach(function (_, i) { U.qs('#cmt-y' + i, el).value = isNum(cy[i]) ? cy[i] : ''; });
          U.qs('#cmt-after', el).value = cy.filter(function (v) { return typeof v === 'string'; })[0] || '';
        };
        var start = function () { return +U.qs('#cmt-bs', el).value || 0; };
        var ageEnd = function (endY) { // age on June 30 of the year the contract ends (RFA if under 27: the league's rule)
          if (!p.dob) return null;
          var d = new Date(p.dob + 'T12:00:00Z'), j = new Date(Date.UTC(2027 + endY, 5, 30));
          return (j - d) / (365.25 * 864e5);
        };
        U.qsa('[data-pre]', el).forEach(function (b) {
          b.addEventListener('click', function () {
            var k = b.getAttribute('data-pre'), y0 = start(), cy = E.YEARS.map(function () { return null; });
            if (k === 'elc1' || k === 'elc2') { var n = k === 'elc2' ? 2 : 1; for (var i = 0; i < n && y0 + i < 7; i++) cy[y0 + i] = R.elcSalary; if (y0 + n < 7) cy[y0 + n] = 'RFA'; fill('ELC1', cy); }
            else if (k === 'mnr') { cy[0] = 0; fill('MNR', cy); sSel.value = 'MIN'; }
            else if (k === 'fa') { cy[0] = s.set.faSalary; fill('FA', cy); }
            else if (k === 'real') fill(p.ct, p.cy);
            else if (k === 'bid') {
              var price = +U.qs('#cmt-bid', el).value;
              if (!(price >= 1)) { U.toast('Enter the winning bid ($1M or more)'); return; }
              var term = E.bandTerm(price, y0);
              for (var j = 0; j < term && y0 + j < 7; j++) cy[y0 + j] = price;
              var a = ageEnd(y0 + term - 1);
              if (y0 + term < 7 && a !== null) cy[y0 + term] = a < 27 ? 'RFA' : 'UFA';
              fill('BID', cy);
              U.toast(U.m(price, 2) + ' → ' + term + ' year' + (term > 1 ? 's' : '') + ' (the ' + E.YEARS[y0] + ' bands)' + (a !== null ? ', then ' + (a < 27 ? 'RFA' : 'UFA') + ' (' + Math.floor(a) + ' on June 30)' : ''));
            }
          });
        });
        U.qs('#cmt-save', el).addEventListener('click', function () {
          var r = why('cmt-why'); if (!r) return;
          var cy = [], last = -1, gap = false;
          E.YEARS.forEach(function (_, i) { var v = U.qs('#cmt-y' + i, el).value; cy[i] = v === '' ? null : Math.max(0, +v); if (cy[i] !== null) { if (last >= 0 && last < i - 1) gap = true; last = i; } });
          if (gap) { U.toast('Salaries have to be in back-to-back seasons'); return; }
          var aft = U.qs('#cmt-after', el).value; if (aft && last + 1 < 7) cy[last + 1] = aft;
          var dc = U.qs('#cmt-dead', el), wvc = U.qs('#cmt-wv', el);
          var t = tSel.value, prev = FX.owner(p);
          var msg = FX.cmEdit(p, { team: t, slot: sSel.value, k: { ct: U.qs('#cmt-ct', el).value, cy: cy }, dead: dc ? dc.checked : false, waivers: wvc ? wvc.checked : true, why: r });
          if (done(msg, [prev, t])) DP.render();
        });
      }
      U.qsa('[data-waive]', el).forEach(function (b) {
        b.addEventListener('click', function () {
          var a = b.getAttribute('data-waive').split('|'), x = (s.dead[a[0]] || [])[+a[1]]; if (!x) return;
          var body = ui.modal('<h2>Waive this dead cap?</h2><p>' + esc(U.teamName(a[0])) + ': ' + esc(x.n) + ' (' + U.m(x.amt[0] || 0, 2) + ' this season).</p><label class="small" for="cmw-why">Reason (shown to the league)</label><input id="cmw-why" type="text" maxlength="160" style="width:100%"><p><button class="btn primary" type="button" id="cmw-go">Waive it</button> <button class="btn ghost" type="button" id="cmw-no">Cancel</button></p>');
          U.qs('#cmw-no', body).addEventListener('click', function () { ui.closeModal(); });
          U.qs('#cmw-go', body).addEventListener('click', function () {
            var r = U.qs('#cmw-why', body).value.trim(); if (r.length < 3) { U.toast('Give a reason'); return; }
            ui.closeModal(); if (done(FX.cmWaive(a[0], +a[1], r), [a[0]])) DP.render();
          });
        });
      });
      U.qs('#cmt-padd', el).addEventListener('click', function () {
        var r = why('cmt-pwhy'); if (!r) return;
        var amt = E.YEARS.map(function (_, i) { var x = i < 4 ? U.qs('#cmt-p' + i, el) : null; return x && x.value !== '' ? Math.max(0, +x.value) : 0; });
        var t = U.qs('#cmt-pt', el).value;
        if (done(FX.cmPenalty(t, amt, r), [t])) DP.render();
      });
      U.qs('#cmt-pkgo', el).addEventListener('click', function () {
        var key = U.qs('#cmt-pk', el).value, to = U.qs('#cmt-pkto', el).value;
        if (!key || !to) { U.toast('Pick a pick and its new owner'); return; }
        var r = why('cmt-pkwhy'); if (!r) return;
        var pk = picks.filter(function (x) { return E.pickKey(x) === key; })[0], from = pk && FX.pickOwner(pk);
        if (done(pk ? FX.cmPick(pk, to, r) : 'Not found', [from, to])) DP.render();
      });
      U.qsa('[data-undo]', el).forEach(function (b) {
        b.addEventListener('click', function () {
          var c = b.getAttribute('data-undo'), e = s.log.filter(function (x) { return x.cm && x.cm.cid === c; })[0];
          var tms = e ? (Array.isArray(e.team) ? e.team : [e.team]) : [];
          // an undo puts things back without the checks a new change gets, so say if a team ends up over a limit
          if (done(FX.cmUndo(c), tms, 'Undone and posted for the league.')) { U.toast('Undone and posted for the league'); DP.render(); }
        });
      });
    }
  };
})();
