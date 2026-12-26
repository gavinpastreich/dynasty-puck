// Three cards in a browser: "Make room" (Contracts & Cap, pages-makeroom.js), "Call him up or keep him down?" (Prospects,
// pages-callup.js) and "Your picks" (Draft Center, pages-yourpicks.js): what they answer, that nothing is worked out before it is
// looked at, the links that lead there, no team picked, a phone. Their numbers: check_season.js, check_draft.js. About 25 seconds.
//   node tools/test/makeroom_check.js
const K = require('./page_kit.js');
let bad = 0, n = 0; const t0 = Date.now();
const ok = (c, m, x) => { n++; if (!c) bad++; if (!c || process.env.VERBOSE) console.log((c ? '✓ ' : '✗ ') + m + (c || x === undefined ? '' : ': ' + JSON.stringify(x).slice(0, 400))); };
const text = (P, s) => P.evaluate((s) => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ') : null; }, s);

(async () => {
  const B = await K.chromium.launch(), S = await K.open({ browser: B, team: 'M.M' }), P = S.page, errs = [S.errs]; P.setDefaultTimeout(8000); let r, c;
  const locks = await P.evaluate(() => DP.E.lockWeek() !== null && !DP.early(0));   // (after the last lock, and before the auction, the cards say so instead)

  // ---- Make room
  await P.evaluate(() => { window.__n = 0; const f = DP.makeRoom.steps; DP.makeRoom.steps = function () { __n++; return f.apply(this, arguments); }; });
  await K.go(P, 'cap?view=cap'); ok(await P.evaluate(() => __n === 0 && !document.querySelector('#cap-room')), 'make room: nothing worked out while another button is open');
  await P.click('[data-tview=room]'); await K.settle(P, 20000); r = await text(P, '#cap-room'); ok(/You (have|are) \$?[\d.]+/.test(r) && /(cheapest way|Two moves together|moves together|That is enough|Not without trading somebody good)/.test(r), 'make room: opened, it has an answer for the first amount', r);
  const S0 = await P.evaluate(() => { const s = DP.makeRoom.seasons('M.M'); return s.map((x) => [x.k, x.have]); });
  for (const [k, have] of S0) for (const add of [2, 9]) {
    const need = Math.ceil(have + add); await K.go(P, 'cap?view=room&for=' + k + '&need=' + need, 20000);
    r = await P.evaluate(([k, need]) => { const s = DP.makeRoom.seasons('M.M').find((x) => x.k === k), L = [...document.querySelectorAll('#mr-out li')].map((li) => { const f = li.querySelector('.mr-t'); return f ? [f.textContent] : [...li.querySelectorAll('.mr-f')].map((x) => x.textContent); }).flat().map((t) => +t.match(/\$([\d.]+)M/)[1]); return { for: document.querySelector('#mr-for').value, need: +document.querySelector('#mr-need').value, least: Math.min(...L), n: L.length, short: need - s.have }; }, [k, need]);
    ok(r.for === k && r.need === need && (!r.n || r.least >= r.short - 0.051), 'make room: a link opens on its season and amount, and every way listed is enough (' + k + ', ' + need + ')', r);
  }
  await K.go(P, 'cap?view=room&for=1&need=20', 20000); await P.fill('#mr-need', '16'); await P.press('#mr-need', 'Enter'); await P.waitForFunction(() => /need=16/.test(location.hash)); await K.settle(P, 20000);
  ok(/view=room/.test(await P.evaluate(() => location.hash)) && await P.evaluate(() => document.querySelector('#mr-need').value === '16' && document.activeElement.id === 'mr-need'), 'make room: a typed amount is in the address, and the field keeps the focus');
  // more than everybody they could let go frees: no list with a star in it, but who would have to be traded, whose salaries make up what is missing, and nobody who is
  // probably not for sale as long as the others earn enough
  { await K.go(P, 'cap?view=room&for=1&need=' + await P.evaluate(() => Math.ceil(DP.makeRoom.seasons('M.M').find((s) => s.k === '1').have + 38)), 20000);
    const Z = await P.evaluate(() => { const E = DP.E, o = document.querySelector('#mr-out'), c = [...o.querySelectorAll('.callout')].find((x) => /^Not without trading somebody good/.test(x.textContent)), l = c ? [...c.querySelectorAll('a')].map((a) => E.byId[DP.U.parseHash ? decodeURIComponent(/p=([^&]+)/.exec(a.getAttribute('href'))[1]) : '']) : [], s = (p) => p.cy[1] || 1.5, m = c && /\$([\d.]+)M too little/.exec(c.textContent), st = DP.makeRoom.steps('M.M', DP.makeRoom.seasons('M.M').find((x) => x.k === '1')).filter(DP.makeRoom.dear);
      return { t: c && c.textContent, li: o.querySelectorAll('li .mr-t').length, sal: l.map(s), gap: m && +m[1], core: l.filter(DP.core).length, sale: E.sum(st.filter((x) => !DP.core(x.p)).map((x) => s(x.p))), top: Math.max(...st.map((x) => s(x.p))) }; });
    ok(Z.t && !Z.li && Z.sal.length > 0 && Z.gap > 0 && (Z.sal.every((v) => v >= Z.gap - 0.01) === /A trade for players who earn less does it/.test(Z.t)) && (Z.sal.every((v) => v >= Z.gap - 0.01) || Z.sal.every((v, i) => !i || v <= Z.sal[i - 1])) && (!Z.core || Z.sale < Z.gap + 0.01), 'make room: too much for the ones they could let go, who would have to be traded', Z); await K.go(P, 'cap?view=room', 20000); }
  // "No single move frees that much" while dropping somebody good would: it says so; and an amount all their contracts together don't free is no matter of trading two of them
  { const L = await P.evaluate(() => { const E = DP.E, M = DP.makeRoom, s = M.seasons('M.M').find((x) => x.k === 'now' || x.k === '1'), st = M.steps('M.M', s), big = st.filter(M.dear).sort((a, b) => b.free - a.free)[0]; return big && { k: s.k, need: Math.floor((s.have + big.free) * 2) / 2 }; });
    if (L) { await K.go(P, 'cap?view=room&for=' + L.k + '&need=' + L.need, 20000); r = await text(P, '#mr-out'); ok(!/No single move frees that much\./.test(r), 'make room: no "no single move" where dropping somebody good would do', r.slice(0, 300)); } }
  await K.go(P, 'cap?view=room&for=1&need=200', 20000); r = await text(P, '#mr-out'); ok(/Every contract you have together frees less than that/.test(r) && !/trades of more than one/.test(r), 'make room: more than all contracts together', r.slice(0, 300)); await K.go(P, 'cap?view=room', 20000);
  await P.selectOption('#mr-team', 'ROO'); await K.settle(P, 20000); r = await text(P, '#cap-room'); ok(/How much cap space does this team want/.test(r) && !/\byou\b/i.test(r.replace(/How this is worked out.*/, '')), 'make room: another team is called by its name', r);
  await P.reload(); await P.waitForFunction(() => window.DP && document.querySelector('#mr-out li, #mr-out p')); await K.settle(P, 20000); ok(await P.evaluate(() => document.querySelector('#mr-team').value === 'ROO'), 'make room: the address opens the same again');
  await K.go(P, 'cap?view=room&need=1&for=1', 20000); ok(/That is enough|Nothing has to go/.test(await text(P, '#mr-out')) === (await P.evaluate(() => DP.makeRoom.seasons('M.M').find((s) => s.k === '1').have >= 1)), 'make room: enough already is said in a line');
  if (S0[0][0] === 'back') {
    await P.evaluate(() => { DP.makeRoom.run(document.createElement('div'), 'M.M', { s: DP.makeRoom.seasons('M.M')[0], need: 5 }, true); }); await K.go(P, 'cap?view=room&for=back&need=' + Math.ceil(S0[0][1] + 1), 20000);
    r = await P.evaluate(() => { const b = document.querySelector('[data-mrnow]'); if (b) b.click(); return !!b; }); if (r) { await K.settle(P, 20000); ok(await P.evaluate(() => document.querySelector('#mr-for').value === 'now' && /for=now/.test(location.hash)), 'make room: "Count today only" goes to today\'s cap'); }
  }
  // "clear room first" elsewhere leads here, with the amount that is missing
  r = await P.evaluate(() => { const E = DP.E, h = DP.makeRoom.href('ROO', 2.345), q = new URLSearchParams(h.split('?')[1]); return [h, +q.get('need') - E.teamCap('ROO')[0].space]; }); ok(/^#\/cap\?view=room&for=now&need=[\d.]+&team=ROO$/.test(r[0]) && r[1] >= 2.345 - 1e-6 && r[1] < 2.3551, 'make room: a link asks for what is missing', r);
  c = await P.evaluate(() => { const x = DP.E.teams.map((t) => [t, DP.irCheck(t).rows.find((r) => r.after < -0.0005)]).find((x) => x[1]); return x && x[0]; });
  if (c) { await K.go(P, 'team/' + c + '?view=week', 20000); r = await P.evaluate(() => { const a = document.querySelector('#tj-ir a[href*="view=room"]'); return a && a.getAttribute('href').slice(2); }); ok(!!r, 'make room: the IR card links to it when a player can\'t come back', c); if (r) { await K.go(P, r, 20000); ok(/more gets/.test(await text(P, '#mr-out')) && !/nothing has to go/i.test(await text(P, '#mr-out')), '... and it opens on what is missing', await text(P, '#mr-out')); } }

  // ---- Call him up or keep him down?
  await K.go(P, 'prospects', 20000); r = await text(P, '#callup'); ok(locks ? /(Call up|Nobody to call up)/.test(r) : /(nobody left to call up|Too early)/.test(r), 'call him up: an answer on top', r);
  if (locks) {
    r = await P.evaluate(() => { const L = DP.callUp.list('M.M'); return { say: [...document.querySelectorAll('#callup li .badge.good, #callup li .badge.warn, #callup li .mr-x > .badge')].length, want: L.rows.length, up: [...document.querySelectorAll('#callup li')].filter((l) => l.querySelector('.mr-x > .badge').textContent === 'Call him up').length, chk: L.chk ? L.chk.start.filter((x) => x.p.ct === 'MNR' && x.p.fs === 'M').length : 0 }; });
    ok(r.want > 0 && r.say >= r.want && r.up === r.chk, 'call him up: a verdict for each, the ones to call up are the lineup check\'s', r);
  }
  await K.go(P, 'prospects?team=ROO', 20000); r = await text(P, '#callup'); ok(/^Call him up or keep him down\? .*\'s minor leaguers/.test(r), 'call him up: another team by its name', r);
  r = await P.evaluate(() => { const h = DP.E.teams.map((t) => DP.needs(t).items.find((x) => x.k === 'grad')).find(Boolean); return h ? h.href : null; }); ok(!r || /at=callup/.test(r), 'call him up: "What needs me today" opens it', r);

  // ---- Your picks
  await K.go(P, 'draft', 20000); await P.waitForFunction(() => { const c = document.querySelector('#dc-mine'); return c && !/Running the mock/.test(c.textContent); }, null, { timeout: 40000 }).catch(() => {});   // (the 300 drafts run in turns)
  r = await text(P, '#dc-mine'); c = await P.evaluate(() => DP.yourPicks.list('M.M').length);
  ok(/^Your picks/.test(r) && await P.evaluate(() => document.querySelectorAll('#dc-mine li').length) === c && !/Running the mock/.test(r), 'your picks: a line for each, the names filled in', r);
  ok(!c || !(await P.evaluate(() => !!DP.E.slotDist('M.M'))) || /Likely still there: /.test(r), 'your picks: who is likely still there', r);

  await B.close(); ok(!errs.flat().length, 'no errors', errs.flat().slice(0, 3));
  // ---- nobody's team picked, on a phone; then somebody's
  const B2 = await K.chromium.launch(), S2 = await K.open({ browser: B2, phone: true }), Q = S2.page; errs.push(S2.errs); Q.setDefaultTimeout(8000);
  await K.go(Q, 'cap?view=room'); ok(/Which team is yours/.test(await text(Q, '#cap-room-box')), 'make room: without a team it asks for one'); await Q.tap('#cap-room-box [data-myteam="ROO"]'); await Q.waitForFunction(() => document.querySelector('#mr-out li, #mr-out .callout')); await K.settle(Q, 20000);
  ok((await Q.evaluate(K.tooWide)).over <= 1, 'make room: fits a phone'); r = await Q.evaluate(() => [...document.querySelectorAll('#cap-room button, #cap-room select, #cap-room input')].filter((e) => e.offsetHeight && e.offsetHeight < 32).map((e) => e.outerHTML.slice(0, 80))); ok(!r.length, 'make room: nothing too small to tap', r);
  await K.go(Q, 'draft', 20000); ok((await Q.evaluate(K.tooWide)).over <= 1 && /^Your picks/.test(await text(Q, '#dc-mine')), 'your picks: fits a phone');
  await K.go(Q, 'prospects', 20000); ok((await Q.evaluate(K.tooWide)).over <= 1 && !!(await text(Q, '#callup')), 'call him up: fits a phone');
  await B2.close(); ok(!errs.flat().length, 'no errors on a phone', errs.flat().slice(0, 3));
  console.log((bad ? bad + ' of ' + n + ' checks failed' : 'Make room, call-ups and your picks: all ' + n + ' checks passed') + ', ' + Math.round((Date.now() - t0) / 1000) + ' s'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
