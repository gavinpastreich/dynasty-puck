// The league's rules in the pages' sentences follow config/league.json (U.rule in assets/js/util.js), about 2 minutes:
//   node tools/test/rulewords_check.js     needs Playwright
// Every setting a commissioner can change is changed in a copy of the data, then every page and tab, a player of each kind, the
// contract badges and the word list are read for the old numbers. SAY=1 prints where each new number was found.
const kit = require('./day_kit.js'), K = require('./page_kit.js');
let n = 0, bad = 0;
const ok = (c, what, got) => { n++; if (!c) { bad++; console.log('  ✗ ' + what + (got === undefined ? '' : ' | ' + JSON.stringify(got, null, 1).slice(0, 6000))); } else console.log('  ok ' + what); };
const RULES = { htdPct: 0.15, deadCapPct: 0.4, elcSalary: 1.25, elcExt: 2.1, elcMenu: { 2: 3.1, 3: 4.2, 4: 5.7, 5: 7.3, 6: 9.9 }, rfaPrem: [1, 1.4, 1.4, 1.4, 1.4, 1.8], rfaAge: 26, gradSkater: 90, gradGoalie: 45, minSalary: 0.8, goalieMinGP: 3, lineup: { F: 11, D: 7, G: 2, bench: 4 } };
// [setting, the old words, the new ones: on some page]
const W = [
  ['the hometown discount', /\b10% ?(less|of the (model|Offseason)|hometown|off\b)/, /\b15% ?(less|of the (model|Offseason)|hometown)/],
  ['dead cap', /\b50%[^.|]{0,50}(dead cap|of (each|the) remaining|remaining|every season left)|(dead cap|keeps?|costs?):? 50%|half of his salary|50% of (a BID|the salary|his salary)/i, /keeps 40%/],
  ['the ELC salary', /(ELC|entry-level)[^.|]{0,30}\$1\.5M|\$1\.5M[^.|]{0,20}(ELC|entry)|at \$1\.5M in/, /\$1\.25M[^.|]{0,20}ELC/],
  ['one more ELC year', /ELC year at \$1\.75M|\$1\.75M[^.|]{0,20}(ELC|then UFA)/, /ELC year at \$2\.1M/],
  ['the re-sign prices', /2y \$2\.5|3y \$4\.0|\b1\.7?5x\b/, /2y \$3\.1M/],
  ['the age limit', /\b27\+|\b27 (or|and) older|[Uu]nder 27 on/, /\b26 or older/],
  ['graduation', /\b84\b[^.|]{0,20}(career|GP skaters|games skaters)|\b42 (goalies|for goalies)|goalies 42|graduates at 84/, /90 career/],
  ['the smallest salary', /\$1M\b(?! BID signings| version|\))/, /\$0\.8M/],
  ['the lineup', /\b12 ?F\b[^|]{0,6}6 ?D|\b3 bench\b/, /11F \/ 7D \/ 2G/],
  ['the roster limit', /\b23 (Active|spots|players)|max 23|all 23/, /all 24 Active/],
  ['the goalie minimum', /fewer than 2 goalie|2-start|below 2 goalie/, /fewer than 3 goalie/],
  ['the draft\'s rounds', /\b3 rounds(?! \()|[Tt]hree rounds|R1–3|1 to 42|1–42\b/, /4 rounds/],
  ['the playoff seeds', /(?<!taking )seeds? 1(-|–| and )2\b|seeded 1-2/, /They are seeded by/],
];
(async () => {
  const S = await kit.serve({ 'data/league.js': (t) => t + '\n;Object.assign(DP.meta.rules, ' + JSON.stringify(RULES) + '); DP.meta.playoffs.divisionWinnersTopSeeds = false; DP.meta.playoffs.note = ""; DP.league.rounds = 4; if ((DP.league.fantrax || {}).roster) DP.league.fantrax.roster.maxTotalPlayers = 24;\n' });
  const o = await kit.open({ url: S.url, team: 'ROO', first: 'rules', wait: 60000, link: true }), page = o.page, seen = {}, hits = {}, news = {};
  const read = async (where) => {
    const T = await page.evaluate(() => {
      const out = [], box = document.querySelector('#modal-bg.open') ? document.getElementById('modal-body') : document.getElementById('main');
      box.querySelectorAll('h1,h2,h3,p,li,td,th,summary,label,option,button,.hint,.callout,.v,.d,.small,.stat').forEach((e) => { if (e.children.length < 40) out.push(e.textContent); });
      box.querySelectorAll('[title],[data-tip],[data-fold],[aria-label]').forEach((e) => ['title', 'data-tip', 'data-fold', 'aria-label'].forEach((a) => { const v = e.getAttribute(a); if (v) out.push(v); }));
      return [...new Set(out.map((x) => x.replace(/\s+/g, ' ')))].filter((x) => x.length < 9000);
    });
    look(where, T);
  };
  const look = (where, T) => T.forEach((x) => W.forEach((w) => {
    const m = w[1].exec(x), g = w[2].exec(x); if (g) (news[w[0]] = news[w[0]] || new Set()).add(where);
    if (m) { const k = w[0] + x.slice(Math.max(0, m.index - 30), m.index + 40); if (!seen[k]) { seen[k] = 1; (hits[w[0]] = hits[w[0]] || []).push(where + ': …' + x.slice(Math.max(0, m.index - 60), m.index + 60)); } }
  }));
  const R = (await K.routes(page)).filter((r) => !/^(whatsnew|news|report|updates)$/.test(r)); let tabs = 0;
  for (const r of R) {
    await K.go(page, r, 15000); await read(r);
    if (/\?/.test(r)) continue;
    const l = await page.$$eval('#main [role=tablist] [data-tab]', (b) => b.map((x) => x.dataset.tab)).catch(() => []);
    for (const t of [...new Set(l)].slice(0, 9)) { await K.go(page, r + '?tab=' + encodeURIComponent(t), 15000); tabs++; await read(r + '?tab=' + t); }
  }
  // a player of each kind: his page and his full card
  const P = await page.evaluate(() => {
    const E = DP.E, one = (f) => (E.P.filter((p) => p.r && f(p)).sort((a, b) => b.DV - a.DV)[0] || {}).id, d = (p) => p.gm && E.nextDecision(p);
    return [one((p) => p.ct === 'BID'), one((p) => p.ct === 'RFA1'), one((p) => p.ct === 'ELC1'), one((p) => p.ct === 'MNR'), one((p) => p.ct === 'FA'), one((p) => !p.gm), one((p) => p.G && p.gm), one((p) => (d(p) || {}).why === 'age'), one((p) => (d(p) || {}).kind === 'rfa'), one((p) => (d(p) || {}).kind === 'rfaInit'),
      one((p) => p.ct === 'MNR' && E.graduation(p).status === 'graduated'), one((p) => p.gm && p.yStatus && p.yStatus[1] === 'UFA')].filter((x, i, a) => x && a.indexOf(x) === i);
  });
  for (const id of P) { await K.go(page, 'player/' + encodeURIComponent(id), 15000); await read('player/' + id); await page.evaluate((x) => { DP.quickView(x); }, id); await K.settle(page, 8000); await read('quick view ' + id); await page.evaluate(() => DP.ui.closeModal(true)); }
  look('badges and words', await page.evaluate(() => ['BID', 'RFA1', 'ELC1', 'MNR', 'FA'].map((k) => DP.ui.pill(k)).concat(DP.WORDS().map((w) => w.w + ': ' + w.m))));
  ok(R.length > 50 && P.length > 7, R.length + ' pages, ' + tabs + ' tabs and ' + P.length + ' players read with the league\'s rules changed');
  W.forEach((w) => { ok(!hits[w[0]], w[0] + ': the old number is nowhere', hits[w[0]]); ok(news[w[0]], w[0] + ': the new one is on ' + (news[w[0]] ? news[w[0]].size : 0) + ' of them', String(w[2])); if (process.env.SAY && news[w[0]]) console.log('     ' + [...news[w[0]]].join(', ').slice(0, 300)); });
  ok(!o.errs.length, 'no errors', o.errs); await o.browser.close(); await S.close();
  console.log((bad ? '✗ ' : '✅ ') + (n - bad) + '/' + n + ' checks: the rules in the pages\' sentences follow the settings'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('✗ ' + (e && e.stack || e)); process.exit(1); });
