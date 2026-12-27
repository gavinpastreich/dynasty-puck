// Do the pages agree with each other? Reads the same fact off every page that shows it, from the page as drawn (never
// from the data), for all 14 teams and about 60 players (stars, injured, goalies, minor leaguers, prospects, traded,
// free agents), and reports every fact two pages show differently beyond rounding: records, places, playoff and title
// odds, cap and space (this season and next), win chances and expected categories of a matchup, category lines, dynasty
// value, WAR, age, position, contract, owner, injury tag, games this week, pick owners and values, and dates.
//   node tools/test/agree_check.js              (about two minutes; exit 1 when two pages disagree)
//   node tools/test/agree_check.js --rounding   also lists the same number shown at two roundings
//   node tools/test/agree_check.js --where      which pages each kind of fact was read on (after a redesign: is a reader blind?)
//   node tools/test/agree_check.js --all        prints every fact read, with its pages
// A number agrees with another when both can be the same value rounded ($8.75M and $8.8M do, 38% and 40% don't).
const K = require('./page_kit.js');
const has = (f) => process.argv.includes(f);
// this season and the next, as the cap page heads its columns
const SY = [0, 1].map((k) => { const y = +require(K.ROOT + '/config/league.json').season.slice(0, 4) + k; return y + '-' + String(y + 1).slice(2); });
const FACTS = {};   // key -> [{ page, s (as shown), lo, hi (the range it can stand for), d (decimals) }]
let nRead = 0;

// Fantrax's table a week behind the calendar (Fantrax out of reach, December 16 to 22, 2026): Power Rankings and Weekly Results count the week
// that is over themselves, as they say, the standings and the pages that go by them wait for Fantrax: two facts then, not one shown in two ways
let behind = false;
const OWN = ' (with the week Fantrax\'s table lacks)';
// what a shown value can stand for: "8.75" is 8.745-8.755, "28y" (whole years so far) 28-29, words compare as text
function add(page, key, s, kind) {
  if (behind && /^(power|weekly)$/.test(page) && /\| (record|win %|place)$/.test(key)) key += OWN;
  if (s === null || s === undefined) return;
  s = String(s).replace(/[\u2212\u2013](?=[\d$.])/g, '-').replace(/\s+/g, ' ').trim();
  if (!s || /^[–—-]$/.test(s) || s === '…') return;
  const f = { page, s }; nRead++;
  if (kind !== 'text') {
    const m = s.replace(/,/g, '').match(/^([<>~+]*)\s*(-?)\$?(-?)(\d*\.?\d+)/);
    if (!m) { (FACTS['(unreadable) ' + key] = FACTS['(unreadable) ' + key] || []).push(f); return; }
    const v = (m[2] || m[3] ? -1 : 1) * +m[4], d = (m[4].split('.')[1] || '').length, h = 0.5 * Math.pow(10, -d) + 1e-9;
    f.d = d; f.v = v;
    if (kind === 'floor') { f.lo = v; f.hi = v + 1; } else if (/</.test(m[1])) { f.lo = -Infinity; f.hi = v; } else if (/>/.test(m[1])) { f.lo = v; f.hi = Infinity; } else { f.lo = v - h; f.hi = v + h; }
  }
  (FACTS[key] = FACTS[key] || []).push(f);
}

// ---------------------------------------------------------------- read in the page
// tables: page -> [[a header that marks the table, 'team' | 'player' (whose row it is), { header: spec }]]
// spec: 'fact' | ['fact', regex (first group) , kind] | an array of those
const T = {
  home: [],
  standings: [['GB', 'team', { 'W-L-T': ['record', null, 'text'], 'Win%': 'win %', 'Proj final': ['projected record', null, 'text'], 'Avg seed': 'average seed', Playoffs: 'playoff odds', Title: 'title odds', '#1 pick': 'odds of the first pick', Div: ['division', null, 'text'] }],
    ['Proj final', 'team', { 'W-L-T': ['record', null, 'text'], 'Proj final': ['projected record', null, 'text'], Playoffs: 'playoff odds' }]],
  playoffs: [['Avg seed', 'team', { Div: ['division', null, 'text'], 'W-L-T': ['record', null, 'text'], 'Avg seed': 'average seed', Playoffs: 'playoff odds', 'Round 2': 'odds of round 2', Final: 'odds of the final', Title: 'title odds', Last: 'odds of the first pick' }],
    ['If win / lose', 'team', { 'Chance to win': 'live win chance', 'Playoff odds': [['playoff odds'], ['playoff odds with the live score', /(\S+) with the score/]], 'If win / lose': [['playoff odds with a win this week', /^(\S+)/], ['playoff odds with a loss this week', /\/ (\S+)/]] }],
    ['Round 1 (wk 25)', 'team', { 'Round 1 (wk 25)': 'skater games week 25', 'Round 2 (wk 26)': 'skater games week 26', 'Final (wk 27)': 'skater games week 27' }]],
  power: [['Consensus', 'team', { Standings: [['place', /^(\d+)/], ['record', /(\d+-\d+-\d+)/, 'text']], Power: 'weekly power place', Playoffs: ['playoff odds', /(\S+%)/], Title: ['title odds', /(\S+%)/], 'Report card': ['report card', /([A-D][+-]?)$/, 'text'], Luck: ['schedule luck', /^\d+ (\S+)/], 'Easiest left': ['schedule left', /(\d+%)/] }],
    ['Got', 'team', { Luck: 'schedule luck' }]],
  grades: [['GM', 'team', { Overall: ['report card', /^([A-D][+-]?)/, 'text'], '🏒 Results': ['record', /(\d+-\d+-\d+)/, 'text'], '🤝 Trades': [] }]],
  windows: [['Win-now weight', 'team', { Team: ['title window', /(Contender|In the mix|Not contending)$/, 'text'], 'Title odds': 'title odds' }]],
  picks: [['Picks value, R1–3', 'team', { 'Exp.': 'draft slot', '#1 pick': 'odds of the first pick', Record: ['record', null, 'text'], Playoffs: 'playoff odds' }]],
  deadline: [["Sellers' chips", 'team', { 'Title window': ['title window', null, 'text'], Title: 'title odds', Playoffs: 'playoff odds', 'Cap space': 'cap space' }],
    ['Buyers with room', 'player', { Salary: 'salary', 'WAR 26-27': 'WAR' }], ['Hometown discount', 'player', { Salary: 'salary', 'WAR 26-27': 'WAR' }]],
  weekly: [['This week', 'team', { '#': 'place', 'W-L-T': ['record', null, 'text'], 'Win %': 'win %' }]],
  movers: [],   // (lists, no table: read below)
  cap: [['Players', 'team', { [SY[0]]: [['cap hit'], ['cap space', /(-?\$\S+M) left/], ['cap space', /(\$\S+M) over/, 'over']], [SY[1]]: [['committed next season'], ['space next season', /(-?\$\S+M) left/]], Players: 'roster size' }],
    ['Last season', 'player', { Contract: ['contract', null, 'text'], Salary: 'salary', WAR: 'WAR', Dynasty: 'dynasty value' }], ['WAR 27-28', 'player', { Contract: ['contract', null, 'text'], Salary: 'salary' }]],
  commish: [['Counted', 'team', { Counted: 'cap hit', Space: 'cap space', 'Off cap: IR': 'on IR, off the cap', 'Dead cap': 'dead cap', 'Active+Bench': ['active and bench players', /^(\d+)/], Roster: 'roster size' }]],
  preview: [['Optimal', 'team', { Set: 'lineup as set, expected cats', Optimal: 'best lineup, expected cats' }]],
  matchup: [],
  players: [['Worth $', 'player', { Pos: ['position', null, 'text'], Age: 'age', Contract: ['contract', null, 'text'], Salary: 'salary', Thru: ['contract through', /^(\d+)/], GP: 'projected GP', WAR: 'WAR', 'Worth $': 'worth in $', Surplus: 'surplus', Dynasty: 'dynasty value', 'Career GP': 'career GP' }]],
  fa: [['Proj GP', 'player', { Pos: ['position', null, 'text'], WAR: 'WAR', 'Last 14 days': ['last 14 days', /([+-]?\d+%)/], 'Proj GP': 'projected GP', Age: 'age', 'Auction estimate': 'worth in $' }]],
  rater: [['vs preseason', 'player', { GP: 'GP so far', 'Proj. WAR': 'WAR', Dynasty: 'dynasty value' }]],
  breakout: [['30-day moves', 'player', { Age: ['age', null, 'floor'], 'Last 14 d': ['last 14 days', /([+-]?\d+%)/], Dynasty: 'dynasty value' }]],
  luck: [['Normal', 'player', { GP: 'GP so far', G: 'goals so far', SOG: 'shots so far', Value: 'dynasty value' }]],
  usage: [['P/60', 'player', { GP: 'GP so far', Dynasty: 'dynasty value' }]],
  form: [['Form', 'player', { 'vs proj': ['last 14 days', /([+-]?\d+%)/] }]],
  prospects: [['Chance to graduate', 'player', { Pos: ['position', null, 'text'], 'Career GP': ['career GP', /^(\d+)/], 'Proj GP 26-27': 'projected GP', WAR: 'WAR', Dynasty: 'dynasty value' }]],
  injuries: [['Team space if activated', 'player', { Salary: 'salary' }], ['Expected return', 'player', { WAR: 'WAR' }]],
  lines: [['Moves', 'player', { WAR: 'WAR' }]],
  moves: [['Value then → now', 'player', { 'Value then → now': ['dynasty value', /→ (\S+)/] }]],
  pickup: [['Replaces', 'player', { Salary: 'salary now', 'Season WAR': 'WAR' }]],
  values: [['Tier', 'player', { Contract: [['contract', /^([A-Z0-9]+)/, 'text'], ['salary', /(\$\S+M)/]], Age: 'age', Value: 'dynasty value' }]],
  finder: [['Good for both', 'player', { 'Trade value': 'dynasty value', WAR: 'WAR', Salary: 'salary' }]],
  signing: [], trade: [], compare: [],
  team: [['Career GP', 'player', { Pos: ['position', null, 'text'], Age: 'age', Contract: ['contract', null, 'text'], Salary: 'salary', Thru: ['contract through', /^(\d+)/], GP: 'projected GP', WAR: 'WAR', 'Worth $': 'worth in $', Surplus: 'surplus', Dynasty: 'dynasty value', 'Career GP': 'career GP' }],
    ['Space if activated', 'player', { Salary: 'salary' }]],
  offseason: [], auction: [['Max bid', 'team', { Space: 'space for the auction', 'Open spots': 'open spots', 'Max bid': 'max auction bid' }]],
  wjc: [], radar: [], draft: [], scorecard: [], fixtures: [], calendar: [], cats: [], records: [], rivals: [], history: [], feed: [], live: [], mypage: [], schedule: [], race: [], mock: []
};

// runs in the page: helpers used by every reader below
function install() {
  const A = window.__AG = {};
  const abbr = {}; DP.meta.gms.forEach((g) => { abbr[DP.U.teamAbbr(g.code)] = g.code; }); const byName = {}; DP.meta.gms.forEach((g) => { byName[g.name] = g.code; });
  A.abbr = abbr; A.byName = byName; A.names = Object.keys(byName).sort((a, b) => b.length - a.length);
  // an element's text with a space between its pieces ("TG TommyG1095", not "TGTommyG1095")
  A.txt = (e) => { if (!e) return ''; const o = [], w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const s = w.currentNode.nodeValue; if (s.trim()) o.push(s.trim()); } return o.join(' ').replace(/\s+/g, ' ').trim(); };
  A.team = (e) => { const b = e && (e.matches('.tbadge') ? e : e.querySelector('.tbadge')); return b ? abbr[b.textContent.trim()] || null : null; };
  A.pid = (e) => { const a = e && (e.matches('[data-pid]') ? e : e.querySelector('[data-pid]')); return a ? a.dataset.pid : null; };
  A.tables = (spec) => {
    const out = [];
    document.querySelectorAll('#main table').forEach((t) => {
      const ths = [...t.querySelectorAll('thead tr:last-child th')], hs = ths.map((h) => A.txt(h).replace(/\s*[▾▴]\s*$/, '').replace(/^(20\d\d-\d\d) · \$\S+M$/, '$1'));   // (the cap page's columns name the cap: "2026-27 · $104M")
      const sp = spec.find((x) => hs.includes(x[0])); if (!sp) return;
      t.querySelectorAll('tbody tr').forEach((r) => {
        const cells = [...r.cells]; if (cells.length < 2 || cells.length !== hs.length) return;
        const isP = sp[1] === 'player', pc = isP ? cells.find((c) => A.pid(c)) : cells.find((c) => A.team(c)), id = pc && (isP ? A.pid(pc) : A.team(pc));
        if (!id) return;
        out.push({ who: sp[1], id, name: isP ? A.txt(pc) : null, owner: isP ? (() => { const i = hs.findIndex((h) => /^(Owner|GM|Team|From)$/.test(h)); return i >= 0 ? A.team(cells[i]) || (/^(FA|Waivers|waivers)/.test(A.txt(cells[i])) ? 'free agent' : null) : null; })() : null,
          v: Object.keys(sp[2]).map((h) => [h, hs.indexOf(h)]).filter((x) => x[1] >= 0).map((x) => [x[0], A.txt(cells[x[1]])]) });
      });
    });
    return out;
  };
  // each player shown with his line under the name: "Evan Bouchard EDM · 27y", with IR / OUT / DTD beside it
  A.pcells = () => [...document.querySelectorAll('#main .pc')].map((c) => ({ id: A.pid(c), pos: A.txt(c.querySelector('.pos')), t: A.txt(c), inj: (() => { const b = [...c.querySelectorAll('.badge, .inj')].map((x) => A.txt(x)).find((s) => /^(IR|OUT|DTD|HOLD)$/.test(s)); return b || ''; })() })).filter((x) => x.id);
  A.more = () => { document.querySelectorAll('#main [data-more="all"], #main [data-more="page"]').forEach((b) => { if (b.dataset.more === 'all' || !b.parentNode.querySelector('[data-more="all"]')) b.click(); }); document.querySelectorAll('#main [data-xrows]').forEach((b) => b.click()); };
  A.tiles = () => [...document.querySelectorAll('#main .stat')].map((s) => [A.txt(s.querySelector('.l')), A.txt(s.querySelector('.v')), A.txt(s.querySelector('.d'))]);
  A.main = () => A.txt(document.getElementById('main'));
}

// ---------------------------------------------------------------- the driver
(async () => {
  const t0 = Date.now(), S = await K.open({ team: null }), page = S.page, stuck = [];
  await page.evaluate(install);
  const go = async (r) => { const s = await K.go(page, r); if (s) stuck.push(r + ': ' + s); if (S.errs.length) stuck.push(r + ': ' + S.errs.splice(0).join(' | ')); };
  const text = () => page.evaluate(() => __AG.main());
  const as = (t) => page.evaluate((c) => { DP.state.team = c; DP.U.store.set('team', c); }, t);
  const L = await page.evaluate(() => ({ teams: DP.meta.gms.map((g) => [g.code, g.name, DP.U.teamAbbr(g.code)]), lock: DP.E.lockWeek() === null ? null : DP.E.lockWeek() + 1, cats: DP.E.CATS.map((c) => c.l), behind: !!DP.E.actual() && DP.E.actual().done < DP.E.history().weeks.filter((w) => w.games && w.games.length).length }));
  behind = L.behind; if (behind) console.log('–  Fantrax\'s table is behind: Power Rankings and Weekly Results compared with each other only');
  const NAME = {}, AB = {}; L.teams.forEach((t) => { NAME[t[1]] = t[0]; AB[t[2]] = t[0]; });
  const names = Object.keys(NAME).sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const re = (s, f) => new RegExp(s.replace(/TEAM/g, '(' + names + ')'), f || '');
  const one = (pg, key, s, rx, kind, g) => { const m = s.match(rx); if (m) add(pg, key, m[g || 1], kind); return m; };

  // the tables and the player cells of the page on screen
  const readTables = async (pg, spec) => {
    const rows = await page.evaluate((sp) => __AG.tables(sp), spec || T[pg] || []);
    rows.forEach((r) => {
      const tab = (T[pg] || []).concat(spec || []).filter((x) => x[1] === r.who);
      r.v.forEach(([h, s]) => {
        let sp = null; tab.forEach((x) => { if (!sp && x[2][h]) sp = x[2][h]; }); if (!sp) return;
        (typeof sp === 'string' ? [[sp]] : Array.isArray(sp[0]) ? sp : [sp]).forEach(([k, rx, kind]) => {
          if (!k) return;
          let v = s; if (rx) { const m = s.match(rx); if (!m) return; v = m[1]; }
          if (kind === 'over') { v = '-' + v; kind = null; }
          if (k === 'contract') v = v.replace(/\s.*$/, '');
          if (k === 'position') v = v.replace('F/D', 'D');   // a dual F/D player reads F/D beside his name
          if (k === 'WAR' || k === 'dynasty value') v = v.replace(/[†*].*$/, '');
          add(pg, r.who + ' ' + r.id + ' | ' + k, v, kind);
        });
      });
      if (r.who === 'player' && r.owner && pg !== 'moves') add(pg, 'player ' + r.id + ' | owner', r.owner, 'text');
    });
    (await page.evaluate(() => __AG.pcells())).forEach((c) => {
      const m = c.t.match(/([A-Z]{2,3}) · (\d+)y/);
      if (m) { add(pg, 'player ' + c.id + ' | NHL team', m[1], 'text'); add(pg, 'player ' + c.id + ' | age', m[2], 'floor'); }
      if (c.pos) add(pg, 'player ' + c.id + ' | position', c.pos.replace('F/D', 'D'), 'text');
      if (m) add(pg, 'player ' + c.id + ' | injury tag', c.inj || 'none', 'text');
    });
  };
  // any small line about one player, in a list or a card: "21.0 WAR", "dynasty value 27.6", "DV 41.5", "$2.90M BID"
  const readLines = async (pg) => { (await page.evaluate(() => { const o = [], seen = new Set(); document.querySelectorAll('#main [data-pid]').forEach((a) => { if (a.closest('table')) return; let e = a, b = null; while ((e = e.parentElement) && e.id !== 'main') { if (new Set([...e.querySelectorAll('[data-pid]')].map((x) => x.dataset.pid)).size > 1 || (e.textContent || '').length > 420) break; b = e; } if (b && !seen.has(b)) { seen.add(b); o.push([a.dataset.pid, __AG.txt(b)]); } }); return o; })).forEach(([id, s]) => {
    const k = 'player ' + id + ' | '; let m;
    if (pg !== 'movers' && (m = s.match(/(?:^|[^+\d.] )(-?\d+\.\d)(?: ?†)? WAR/))) add(pg, k + 'WAR', m[1]);   // the movers' WAR is a change
    if ((m = s.match(/(?:dynasty value|\bDV) (-?\d+\.\d)/))) add(pg, k + 'dynasty value', m[1]);
    if (pg !== 'history' && !/ dropped /.test(s) && ((m = s.match(/(\$\d+\.\d+M) (BID|RFA1|ELC1|MNR|FA)\b/)) || (m = s.match(/\b(BID|RFA1|ELC1|MNR|FA) (\$\d+\.\d+M)/)))) {   // (the history's moves carry the contract of that day, and so does the Dashboard's league activity: "dropped Tyson Hinds (BID $1.00M)", a free agent since)
      const c = /^\$/.test(m[1]) ? [m[2], m[1]] : [m[1], m[2]]; add(pg, k + 'contract', c[0], 'text'); add(pg, k + 'salary', c[1]); }
    if ((m = s.match(/(\d+)\/(?:84|42) GP/))) add(pg, k + 'career GP', m[1]);
  }); };
  // dates and the like that several pages mention in their text
  const readDates = (pg, s) => {
    (s.match(/deadline[^.;]{0,60}?\b(?:Jan|Feb|Mar|Apr) \d+/gi) || []).forEach((x) => add(pg, 'league | trade deadline', x.match(/(?:Jan|Feb|Mar|Apr) \d+$/i)[0], 'text'));
    let m; const lk = /Week (\d+)[^.;()]{0,40}? locks ((?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), \w{3} \d+, \d+:\d+\s[AP]M\sET)/g; while ((m = lk.exec(s))) add(pg, 'league | week ' + m[1] + ' lock', m[2], 'text');
  };
  const live = (pg, a, b, sa, sb, tied) => { add(pg, 'team ' + a + ' | this week, categories won so far', sa); add(pg, 'team ' + b + ' | this week, categories won so far', sb); if (tied !== undefined) { add(pg, 'team ' + a + ' | this week, tied so far', tied); add(pg, 'team ' + b + ' | this week, tied so far', tied); } };
  const wk = (t, w, k) => 'team ' + t + ', week ' + w + ' | ' + k;

  const MU = {};   // Matchup page: each team's chance in each category

  // ------ the league pages, once
  await as(L.teams[0][0]);
  const AT = { auction: 'offseason?tab=auction', signing: 'offseason?tab=try', preview: 'weekly?w=next', moves: 'feed?view=moves', usage: 'lines?view=ice', lines: 'lines?view=moves', feed: 'feed?view=all', form: 'form?tv=fm-t~s.extra.1', fa: 'fa?tv=fa-t~x.WAR', pickup: 'pickup?tv=pk-t~x.war' };   // a view of another page, or with its closed table open
  for (const pg of Object.keys(T)) {
    await go(AT[pg] || pg);
    if (pg === 'form') { await page.evaluate(() => { const d = document.querySelector('#fm-all'); if (d) d.open = true; }); await K.settle(page); }   // "Everyone" is a closed card
    await page.evaluate(() => __AG.more()); await K.settle(page);
    await readTables(pg); await readLines(pg);
    const s = await text(); readDates(pg, s);
    if (pg === 'live') (await page.evaluate(() => [...document.querySelectorAll('#main .lv-card h2')].map((h) => __AG.txt(h)))).forEach((h) => {
      const m = h.match(/^(\S+) .*? (\d+) – (\d+) .*? (\S+) \((\d+) tied\)(.*)$/); if (!m || !AB[m[1]] || !AB[m[4]]) return;
      live(pg, AB[m[1]], AB[m[4]], m[2], m[3], m[5]); const o = m[6].match(re('TEAM (\\S+%) to win')); if (o) add(pg, 'team ' + NAME[o[1]] + ' | live win chance', o[2]);
    });
    if (pg === 'home') (await page.evaluate(() => [...document.querySelectorAll('#main .mini-board .mg')].map((a) => [a.dataset.mg, [...a.querySelectorAll('b.num')].map((x) => x.textContent), __AG.txt(a.querySelector('.mp'))]))).forEach(([k, n, t]) => {
      const [a, b] = k.split('|'); live(pg, a, b, n[0], n[1], (t.match(/(\d+) tied/) || [])[1]); const m = t.match(re('TEAM (\\S+%) to win')); if (m) add(pg, 'team ' + NAME[m[1]] + ' | live win chance', m[2]);
    });
    if (pg === 'power') (await page.evaluate(() => [...document.querySelectorAll('#main .pwlist li')].map((l) => [__AG.team(l), __AG.txt(l)]))).forEach(([t, x], i) => { add(pg, 'team ' + t + ' | weekly power place', (x.match(/^(\d+)/) || [])[1]); one(pg, 'team ' + t + ' | record', x, /(\d+-\d+-\d+)/, 'text'); const m = x.match(/Playoff odds \S+ → (\S+%)/); if (m) add(pg, 'team ' + t + ' | playoff odds after the last week', m[1]); });
    if (pg === 'movers') (await page.evaluate(() => [...document.querySelectorAll('#main .fmlist li')].map((l) => [__AG.pid(l), l.querySelector('.fmd')]).filter((x) => x[0] && x[1]).map(([id, d]) => [id, __AG.txt(d.querySelector('b')), __AG.team(d) || (/· FA\b/.test(d.textContent) ? 'free agent' : null)]))).forEach(([id, v, o]) => { add(pg, 'player ' + id + ' | dynasty value', v); if (o) add(pg, 'player ' + id + ' | owner', o, 'text'); });
    if (pg === 'race') { await page.evaluate(() => { const d = document.querySelector('#rc-whatif'); if (d) d.open = true; }); await page.waitForFunction(() => !document.querySelector('#rc-whatif') || document.querySelector('#rc-whatif .scn'), null, { timeout: 15000 }).catch(() => {}); }   // closed, and worked out when it is opened
    if (pg === 'race') (await page.evaluate(() => [...document.querySelectorAll('#rc-whatif .scn')].map((c) => __AG.txt(c.previousElementSibling) + ' ' + __AG.txt(c)))).forEach((x) => { let m; const h = x.match(/^Week (\d+)/); if (!h) return; const isLive = /being played/.test(x), r = re('(?:^| )\\S+ TEAM (\\S+%) no pick \\S+ TEAM (\\S+%)', 'g'); while ((m = r.exec(x))) { [[m[1], m[2]], [m[3], m[4]]].forEach(([n, v]) => add(pg, isLive ? 'team ' + NAME[n] + ' | live win chance' : wk(NAME[n], h[1], 'win chance, both best lineups'), v)); } });
    if (pg === 'preview') (await page.evaluate(() => [...document.querySelectorAll('#main .pv-c')].map((c) => { const u = new URLSearchParams(c.querySelector('a[href*="matchup?"]').getAttribute('href').split('?')[1]); return { a: u.get('a'), b: u.get('b'), fav: __AG.txt(c.querySelector('.pv-t .badge')), s: __AG.txt(c) }; }))).forEach((c) => {
      let m = c.fav.match(re('^TEAM (\\S+%)$')); if (m) add(pg, wk(NAME[m[1]], L.lock, 'win chance, both best lineups'), m[2]);
      if ((m = c.s.match(/Categories expected: ([\d.]+) to ([\d.]+)\./))) { add(pg, wk(c.a, L.lock, 'expected cats, both best lineups'), m[1]); add(pg, wk(c.b, L.lock, 'expected cats, both best lineups'), m[2]); }
      if ((m = c.s.match(/Skater games: (\d+) vs (\d+)/))) { add(pg, wk(c.a, L.lock, 'skater games, best lineup'), m[1]); add(pg, wk(c.b, L.lock, 'skater games, best lineup'), m[2]); }
    });
    if (pg === 'fixtures') (await page.evaluate(() => { const t = document.querySelector('#main table'), hs = [...t.querySelectorAll('thead th')].map((h) => __AG.txt(h)); return [...t.querySelectorAll('tbody tr')].map((r) => { const c = [...r.cells]; return { t: __AG.team(c[0]), rec: __AG.txt(c[1]), left: __AG.txt(c[2]), w: c.slice(3).map((x, i) => [hs[i + 3], __AG.txt(x)]) }; }); })).forEach((r) => {
      add(pg, 'team ' + r.t + ' | matchup record', r.rec, 'text'); add(pg, 'team ' + r.t + ' | schedule left', r.left);
      r.w.forEach(([w, x]) => { const p = x.match(/^(\S+) (\d+%)$/), g = x.match(/^(\S+) (\d+)-(\d+)( ●)?$/); if (p) { add(pg, wk(r.t, w, 'win chance, both best lineups'), p[2]); add(pg, wk(r.t, w, 'opponent'), AB[p[1]], 'text'); } if (g && g[4]) { add(pg, 'team ' + r.t + ' | this week, categories won so far', g[2]); } if (g && !g[4]) add(pg, wk(r.t, w, 'score'), g[2] + '-' + g[3], 'text'); });
    });
    if (pg === 'picks') (await page.evaluate(() => { const t = [...document.querySelectorAll('#main table')].find((x) => /^\s*Original team/.test(x.textContent)); return [...t.querySelectorAll('[data-tip]')].map((c) => { const d = document.createElement('div'); d.innerHTML = c.dataset.tip; return __AG.txt(d); }); })).forEach((x) => { const m = x.match(re('^(\\S+) value (20\\d\\d R\\d) of TEAM · ~#(\\d+) · owner TEAM$')); if (!m) return; const k = 'pick ' + m[2] + ' of ' + NAME[m[3]]; add(pg, k + ' | value', m[1]); add(pg, k + ' | slot', m[4]); add(pg, k + ' | owner', NAME[m[5]], 'text'); });
    if (pg === 'picks') {
      (await page.evaluate(() => { const t = [...document.querySelectorAll('#main table')].find((x) => /#1 pick/.test(x.textContent)); return [...t.querySelectorAll('tbody tr')].map((r) => [__AG.team(r.cells[1]), __AG.team(r.cells[r.cells.length - 1]), __AG.txt(r.cells[r.cells.length - 1])]); })).forEach(([t, o, x]) => { const y = s.match(/(20\d\d) 1st owned by/); if (!y) return; add(pg, 'pick ' + y[1] + ' R1 of ' + t + ' | owner', o || t, 'text'); add(pg, 'pick ' + y[1] + ' R1 of ' + t + ' | value', (x.match(/([\d.]+)$/) || [])[1]); });
    }
    if (pg === 'wjc' || pg === 'radar') { /* their own numbers; the player cells are read above */ }
    
  }

  // ------ the pages that follow your team, for each team
  for (const [t, name] of L.teams) {
    await as(t); const T0 = 'team ' + t + ' | ';
    await go('home');
    let s = await text(), h = await page.evaluate(() => __AG.txt(document.querySelector('#main .yw')));
    let m = h.match(/(\d+-\d+-\d+) · (\d+)\w\w of 14/); if (m) { add('home', T0 + 'record', m[1], 'text'); add('home', T0 + 'place', m[2]); }
    if ((m = h.match(re('(?:·|Week \\d+) vs TEAM \\(expected ([\\d.]+) of 15')))) { add('home', wk(t, L.lock, 'opponent'), NAME[m[1]], 'text'); add('home', wk(t, L.lock, 'expected cats, both best lineups'), m[2]); }
    one('home', T0 + 'live win chance', h, /(\S+%) to win the week/);
    if ((m = h.match(/Stakes: win → (\S+%) playoff odds, lose → (\S+%)/))) { add('home', T0 + 'playoff odds with a win this week', m[1]); add('home', T0 + 'playoff odds with a loss this week', m[2]); }
    if ((m = h.match(/worth \+([\d.]+) expected cats \(([\d.]+) → ([\d.]+) vs/))) { add('home', T0 + 'expected cats the lineup fix adds', m[1]); add('home', T0 + 'lineup as set, expected cats', m[2]); add('home', T0 + 'best lineup, expected cats', m[3]); }
    const tiles = async (pg) => { (await page.evaluate(() => __AG.tiles())).forEach(([l, v, d]) => {
      if (/^Dynasty power$/.test(l)) add(pg, T0 + 'dynasty power place', v.replace('#', ''));
      if (/^Projected finish$/.test(l)) { add(pg, T0 + 'projected finish', v); one(pg, T0 + 'projected record', d, /(\d+-\d+-\d+)/, 'text'); }
      if (/^Playoff odds$/.test(l)) { add(pg, T0 + 'playoff odds', v); one(pg, T0 + 'playoff odds with the live score', d, /(\S+%) with week/); one(pg, T0 + 'title odds', d, /title odds (\S+%)/); one(pg, T0 + 'average seed', d, /avg seed ([\d.]+)/); }
      if (/^Cap space$/.test(l)) { one(pg, T0 + 'cap space', v, /^(-?\$[\d.]+M)/); one(pg, T0 + 'cap space with IR back', v, /(-?\$[\d.]+M) with IR back/); one(pg, T0 + 'cap hit', d, /(?:payroll )?(\$[\d.]+M)/); one(pg, T0 + 'on IR, off the cap', d, /(\$[\d.]+M) on IR/); one(pg, T0 + 'dead cap', d, /incl\. (\$[\d.]+M) dead/); }
      if (/^Dynasty value$/.test(l)) { add(pg, T0 + 'team dynasty value', v); one(pg, T0 + 'dynasty value place', d, /^(\d+)\w\w in league/); }
      if (/^Prospect pool$/.test(l)) { add(pg, T0 + 'prospect pool grade', v, 'text'); one(pg, T0 + 'prospect pool place', d, /#(\d+)/); one(pg, T0 + 'MNR players', d, /(\d+) MNR/); }
    }); };
    await tiles('home');
    readDates('home', s);

    await go('team/' + encodeURIComponent(t)); await page.evaluate(() => document.querySelectorAll('#main [data-tview]').forEach((b) => b.click())); await K.settle(page, 15000);   // (its views are built when their tab is opened)
    s = await text(); await tiles('team'); await readTables('team'); await readLines('team'); readDates('team', s);
    if ((m = s.match(/(\w+) division · (\d+) players \((\d+) MNR\) · dynasty power #(\d+)/))) { add('team', T0 + 'division', m[1], 'text'); add('team', T0 + 'roster size', m[2]); add('team', T0 + 'MNR players', m[3]); add('team', T0 + 'dynasty power place', m[4]); }
    if ((m = s.match(/(\d+-\d+-\d+) (\d+)\w\w of 14 · \d+ weeks/))) { add('team', T0 + 'record', m[1], 'text'); add('team', T0 + 'place', m[2]); }
    if ((m = s.match(/As set in Fantrax ([\d.]+) expected cats of 15 Optimal ([\d.]+) .*?Left on the table ([\d.]+)/))) { add('team', T0 + 'lineup as set, expected cats', m[1]); add('team', T0 + 'best lineup, expected cats', m[2]); add('team', T0 + 'expected cats the lineup fix adds', m[3]); }
    if ((m = s.match(re('Week (\\d+) · vs TEAM')))) add('team', wk(t, m[1], 'opponent'), NAME[m[2]], 'text');
    if ((m = s.match(/GM report card: ([A-D][+-]?) \((\d+)\w\w of 14\) · Results ([A-D][+-]?)/))) add('team', T0 + 'report card', m[1], 'text');
    one('team', T0 + 'matchup record', s, /Matchups (\d+-\d+-\d+) ·/, 'text');
    if ((m = s.match(/Cap space now (-?\$[\d.]+M)/))) add('team', T0 + 'cap space', m[1]);
    // the contract notes and the Offseason Planner: next season's space with the calls and without them, and how many calls
    if ((m = s.match(/20\d\d-\d\d cap space: (-?\$[\d.]+M) with (?:the site's|your)/))) add('team', T0 + 'space for the auction', m[1]);
    one('team', T0 + 'space next season, signed today', s, /With only the contracts signed today it is (-?\$[\d.]+M)/); one('team', T0 + 'contract calls', s, /(\d+) contract calls? (?:next|this) summer/);
    if ((m = s.match(/Roster: (\d+) of 23 Active \+ Bench/))) add('team', T0 + 'active and bench players', m[1]);
    if ((m = s.match(/Committed (\$\S+M) (\$\S+M).*? Space (-?\$\S+M) (-?\$\S+M)/))) { add('team', T0 + 'cap hit', m[1]); add('team', T0 + 'committed next season', m[2]); add('team', T0 + 'cap space', m[3]); add('team', T0 + 'space next season', m[4]); }
    if ((m = s.match(/Trade strategy .*?([<\d.]+%) title odds/))) add('team', T0 + 'title odds', m[1]);   // (contender, on the edge or out of it: each sentence has them)
    const picksOf = (pg, x) => { const y0 = x.match(/Draft picks owned: (.*?)(?:Own picks traded away|All picks|Who owns|$)/); if (!y0) return; y0[1].split(/ (?=20\d\d )/).forEach((seg) => { const y = seg.match(/^\s*(20\d\d) /); if (!y) return; let r; const rr = re('R(\\d)(?: \\(from TEAM\\))?', 'g'); while ((r = rr.exec(seg))) add(pg, 'pick ' + y[1] + ' R' + r[1] + ' of ' + (r[2] ? NAME[r[2]] : t) + ' | owner', t, 'text'); }); };
    picksOf('team', s);
    // each starter's games in the lineup for the next lock
    const slotGames = async (pg, sel) => { (await page.evaluate((q) => [...document.querySelectorAll('#main .slot')].map((x) => [__AG.pid(x), __AG.txt(x.querySelector('.gms'))]), sel)).forEach(([id, g]) => { if (id && /^\d+G$/.test(g)) add(pg, 'player ' + id + ', week ' + L.lock + ' | NHL games', g.replace('G', '')); }); };
    await slotGames('team');

    await go('matchup'); await slotGames('matchup'); s = await text();
    if ((m = s.match(re('TEAM wins the week (\\S+%) ([\\d.]+) of 15 categories expected TEAM wins the week (\\S+%) ([\\d.]+) of 15')))) { add('matchup', wk(NAME[m[1]], L.lock, 'win chance, both best lineups'), m[2]); add('matchup', wk(NAME[m[1]], L.lock, 'expected cats, both best lineups'), m[3]); add('matchup', wk(NAME[m[4]], L.lock, 'win chance, both best lineups'), m[5]); add('matchup', wk(NAME[m[4]], L.lock, 'expected cats, both best lineups'), m[6]); add('matchup', wk(t, L.lock, 'opponent'), NAME[m[1]] === t ? NAME[m[4]] : NAME[m[1]], 'text'); }
    if ((m = s.match(re('Goalie minimum risk: TEAM (\\S+%) · TEAM (\\S+%)')))) { add('matchup', wk(NAME[m[1]], L.lock, 'goalie-minimum risk, best lineup'), m[2]); add('matchup', wk(NAME[m[3]], L.lock, 'goalie-minimum risk, best lineup'), m[4]); }
    const mine1 = m && NAME[m[1]] === t; MU[t] = {};
    (await page.evaluate(() => [...document.querySelectorAll('#main .probrow')].map((r) => { const d = document.createElement('div'); d.innerHTML = r.dataset.tip || ''; return [__AG.txt(r.querySelector('b')), __AG.txt(d)]; }))).forEach(([c, tip]) => { const x = tip.match(re('^TEAM (\\d+)% · tie (\\d+)% · TEAM (\\d+)%.*?: (\\S+) vs (\\S+)$')); if (!x) return; MU[t][c] = { p: +(mine1 ? x[2] : x[5]) + x[3] / 2 }; add('matchup', wk(NAME[x[1]], L.lock, c + ' chance'), x[2]); add('matchup', wk(NAME[x[4]], L.lock, c + ' chance'), x[5]); add('matchup', wk(NAME[x[1]], L.lock, c + ' projected'), x[6].replace(/^\./, '0.')); add('matchup', wk(NAME[x[4]], L.lock, c + ' projected'), x[7].replace(/^\./, '0.')); });

    if ((m = s.match(/(\S+%) with (?:your best|that) lineup against their Fantrax/))) add('matchup', wk(t, L.lock, 'win chance, your best against their set lineup'), m[1]);
    if ((m = s.match(/it is worth ([\d.]+) of 15 categories(?:, ([\d.]+) with the best lineup against the whole league)?(?:\. The one set in Fantrax now: ([\d.]+)|, (about the same))?/))) { add('matchup', T0 + 'best lineup, expected cats', m[1]); if (m[2]) add('matchup', T0 + 'best lineup against the league, expected cats', m[2]); if (m[3] || m[4]) add('matchup', T0 + 'lineup as set, expected cats', m[3] || m[1]); }
    { const o = await page.evaluate(() => { const e = document.querySelector('#m-them .card h2'); return e ? __AG.team(e) : null; }), x = s.slice(s.indexOf('season so far Rank of'));
      if (o && o !== t) { if ((m = x.match(/ (\d+-\d+-\d+) · (Contender|In the mix|Not contending) ·/))) { add('matchup', 'team ' + o + ' | record', m[1], 'text'); add('matchup', 'team ' + o + ' | title window', m[2], 'text'); }
        L.cats.forEach((c) => { const q = x.match(new RegExp('(?:^|[\\d.] )' + c.replace(/[+%]/g, '\\$&') + ' (\\d+)\\w\\w (\\d+-\\d+(?:-\\d+)?)(?= |$)')); if (q) { add('matchup', 'team ' + o + ' | ' + c + ' rank so far', q[1]); add('matchup', 'team ' + o + ' | ' + c + ' record', q[2].replace(/^(\d+-\d+)$/, '$1-0'), 'text'); } }); } }

    await go('cats?view=mine'); (await page.evaluate(() => { const x = [...document.querySelectorAll('#main table')].find((q) => /All-play/.test(q.textContent) && /So far/.test(q.textContent)); return x ? [...x.querySelectorAll('tbody tr')].map((r) => [...r.cells].map((c) => __AG.txt(c))) : []; })).forEach((r) => { const c = L.cats.find((k) => r[0].indexOf(k + ' ') === 0); if (!c) return; const k = T0 + c; add('cats', k + ' per week so far', r[2].replace(/^\./, '0.')); add('cats', k + ' rank so far', r[3]); add('cats', k + ' record', r[4].replace(/^(\d+-\d+)$/, '$1-0'), 'text'); add('cats', k + ' per week, rest of season', r[6].replace(/^\./, '0.')); add('cats', k + ' rank, rest of season', r[7]); });

    const foe = L.teams[(L.teams.findIndex((x) => x[0] === t) + 1) % L.teams.length][0];
    await go('rivals?a=' + encodeURIComponent(t) + '&b=' + encodeURIComponent(foe)); s = await text();
    { const x = s.slice(s.indexOf('Category by category'));
      if ((m = s.match(/(\d+-\d+-\d+) (\d+)\w\w Category record (\d+-\d+-\d+) (\d+)\w\w/))) { add('rivals', T0 + 'record', m[1], 'text'); add('rivals', T0 + 'place', m[2]); add('rivals', 'team ' + foe + ' | record', m[3], 'text'); add('rivals', 'team ' + foe + ' | place', m[4]); }
      [['Playoff odds', '(\\S+%)', 'playoff odds'], ['Title odds', '(\\S+%)', 'title odds'], ['Dynasty power rank', '(\\d+)\\w\\w', 'dynasty power place'], ['Dynasty value \\(roster\\)', '(\\d+)', 'team dynasty value'], ['Cap space 20\\d\\d-\\d\\d', '(-?\\$[\\d.]+M)', 'cap space'], ['Roster', '(\\d+) players', 'roster size'], ['Avg starter age', '([\\d.]+)', 'average starter age'], ["Starters' 20\\d\\d-\\d\\d WAR", '([\\d.]+)', 'starters WAR']].forEach(([lab, v, k]) => { const q = s.match(new RegExp(v + ' ' + lab + ' ' + v)); if (q) { add('rivals', T0 + k, q[1]); add('rivals', 'team ' + foe + ' | ' + k, q[2]); } });
      if ((m = s.match(/(\$[\d.]+M) (-?\$[\d.]+M) free Committed 20\d\d-\d\d (\$[\d.]+M) (-?\$[\d.]+M) free/))) { add('rivals', T0 + 'committed next season', m[1]); add('rivals', T0 + 'space next season', m[2]); add('rivals', 'team ' + foe + ' | committed next season', m[3]); add('rivals', 'team ' + foe + ' | space next season', m[4]); }
      if ((m = s.match(/(\d+)\w\w ([\d.]+)% Projected finish (\d+)\w\w ([\d.]+)%/))) { add('rivals', T0 + 'projected finish', m[1]); add('rivals', 'team ' + foe + ' | projected finish', m[3]); }
      if ((m = s.match(/#?(\d+)\w\w · (\d+) MNR Prospect pool \S+ (\d+)\w\w · (\d+) MNR/))) { add('rivals', T0 + 'prospect pool place', m[1]); add('rivals', T0 + 'MNR players', m[2]); add('rivals', 'team ' + foe + ' | prospect pool place', m[3]); add('rivals', 'team ' + foe + ' | MNR players', m[4]); }
      L.cats.forEach((c) => { const q = x.match(new RegExp('(\\S+) (\\d+)\\w\\w ' + c.replace(/[+%]/g, '\\$&') + ' (\\d+)\\w\\w (\\S+)')) || (0 && 1), z = q || x.match(new RegExp('(\\d+)\\w\\w (\\S+) ' + c.replace(/[+%]/g, '\\$&') + ' (\\S+) (\\d+)\\w\\w')); if (!q) { void z; return; } add('rivals', T0 + c + ' per week, rest of season', q[1].replace(/^\./, '0.')); add('rivals', T0 + c + ' rank, rest of season', q[2]); add('rivals', 'team ' + foe + ' | ' + c + ' rank, rest of season', q[3]); add('rivals', 'team ' + foe + ' | ' + c + ' per week, rest of season', q[4].replace(/^\./, '0.')); });
      const lv = s.match(re('This week, being played: Week \\d+ (\\S+%) TEAM · \\S+ tie · (\\S+%) TEAM')); if (lv) { add('rivals', 'team ' + NAME[lv[2]] + ' | live win chance', lv[1]); add('rivals', 'team ' + NAME[lv[4]] + ' | live win chance', lv[3]); }
      const nx = s.match(re('Next: Week (\\d+).*? (\\S+%) TEAM .*?(\\S+%) TEAM')); if (nx) { add('rivals', wk(NAME[nx[3]], nx[1], 'win chance, both best lineups'), nx[2]); add('rivals', wk(NAME[nx[5]], nx[1], 'win chance, both best lineups'), nx[4]); }
    }

    await go('cats?v=next'); s = await text(); const OL = {}; { const x = (s.match(/the closest are (.*?)\. /) || [])[1]; if (x) x.split(', ').forEach((y) => { const q = y.match(/^(\S+) (\d+)%$/); if (q) OL[q[1]] = q[2]; }); one('cats', wk(t, L.lock, 'expected cats, both best lineups'), s, /Against [^:]*: ([\d.]+) expected/); Object.keys(OL).forEach((c) => { const x = (MU[t] || {})[c]; if (x) { const k = wk(t, L.lock, c + ' expected result'); nRead += 2; (FACTS[k] = FACTS[k] || []).push({ page: 'cats', s: OL[c] + '%', lo: +OL[c] - 0.5, hi: +OL[c] + 0.5, d: 0 }, { page: 'matchup', s: 'win + half of tie ' + x.p + '%', lo: x.p - 0.76, hi: x.p + 0.76, d: 0 }); } }); }

    await go('pickup'); s = await text();
    if ((m = s.match(/([\d.]+) expected cats now/))) add('pickup', T0 + 'best lineup, expected cats', m[1]);
    one('pickup', wk(t, L.lock, 'win chance, your best against their set lineup'), s, /expected cats now · (\S+%) to win the week vs their Fantrax/);
    one('pickup', wk(t, L.lock, 'win chance, your best against their set lineup'), s, /win (\S+%) → \S+%/);
    one('pickup', wk(t, L.lock, 'win chance, both best lineups'), s, /Weekly Matchup → (\S+%) with both teams' best/);
    one('pickup', T0 + 'cap space', s, /Cap space now (-?\$[\d.]+M)/); one('pickup', T0 + 'active and bench players', s, /Active \+ Bench is full \((\d+) of/);


    await go('mypage'); s = await text();
    one('mypage', T0 + 'live win chance', s, /(\S+%) to win the week/);
    if ((m = s.match(/you project ([\d.]+) cats, the best lineup ([\d.]*\d)/))) { add('mypage', T0 + 'lineup as set, expected cats', m[1]); add('mypage', T0 + 'best lineup, expected cats', m[2]); }
    await go('offseason?team=' + encodeURIComponent(t)); (await page.evaluate(() => __AG.tiles())).forEach(([l, v]) => { if (/^Cap space 20/.test(l)) add('offseason', T0 + 'space for the auction', v); if (/^Most on one player/.test(l)) add('offseason', T0 + 'max auction bid', v); if (/^Open spots/.test(l) && /^\d+$/.test(v)) add('offseason', T0 + 'open spots', v); }); s = await text();
    one('offseason', T0 + 'space next season, signed today', s, /With only the contracts signed today it is (-?\$[\d.]+M)/); one('offseason', T0 + 'contract calls', s, /\d+ of (\d+) decided/);
    await go('trade?t=' + encodeURIComponent(t)); (await page.evaluate(() => { const o = []; document.querySelectorAll('#main select').forEach((x) => { if ([...x.options].some((q) => /· value/.test(q.textContent))) o.push([...x.options].map((q) => [q.value, q.textContent])); }); return o[0] || []; })).forEach(([v, x]) => {
      let q = x.match(re('^(20\\d\\d R\\d)(?: \\(TEAM\\))? · ~#(\\d+) · value (-?[\\d.]+)')); if (q) { const k = 'pick ' + q[1] + ' of ' + (q[2] ? NAME[q[2]] : t); add('trade', k + ' | owner', t, 'text'); add('trade', k + ' | slot', q[3]); add('trade', k + ' | value', q[4]); return; }
      const id = (v.match(/\*[a-z0-9]+\*/) || [])[0]; q = x.match(/ · ([A-Z/]+) · (\w+) (\$[\d.]+M) · value (-?[\d.]+)/); if (!id || !q) return;
      const k = 'player ' + id + ' | '; add('trade', k + 'position', q[1].replace('F/D', 'D'), 'text'); add('trade', k + 'contract', q[2], 'text'); add('trade', k + 'salary', q[3]); add('trade', k + 'dynasty value', q[4]); add('trade', k + 'owner', t, 'text');
    });
    if ((m = (await text()).match(/set the amount \((-?\$[\d.]+M) free now\)/))) add('trade', T0 + 'cap space', m[1]);
    void name;
  }

  // ------ about 60 players: his page and Compare against the tables
  const ids = await page.evaluate(() => {
    const E = DP.E, P = E.P.filter((p) => p.gm || p.WAR > 1), out = {}, take = (f, n) => P.filter(f).sort((a, b) => b.dv - a.dv).filter((p) => !out[p.id]).slice(0, n).forEach((p) => { out[p.id] = 1; });
    const moved = {}; (DP.league.trades || []).forEach((t) => (t.moves || []).forEach((m) => { if (m.id) moved[m.id] = 1; }));
    take((p) => p.gm && !p.inj, 10); take((p) => p.inj && p.gm, 10); take((p) => p.pos === 'G' && p.gm, 8); take((p) => p.ct === 'MNR' && p.fs === 'M', 8); take((p) => p.fs === 'IR', 5); take((p) => moved[p.id], 8); take((p) => p.fd, 3); take((p) => !p.gm, 6);
    P.filter((p) => p.gm && !out[p.id]).sort((a, b) => a.dv - b.dv).slice(0, 4).forEach((p) => { out[p.id] = 1; });   // the worst contracts
    return Object.keys(out);
  });
  for (const id of ids) {
    await go('player/' + encodeURIComponent(id)); const s = await text(), k = 'player ' + id + ' | ', pg = 'player';
    (await page.evaluate(() => __AG.tiles())).forEach(([l, v, d]) => {
      if (/^Season value/.test(l)) add(pg, k + 'WAR', v.replace(/[†*].*$/, '')); if (/^Market value/.test(l)) add(pg, k + 'worth in $', v); if (/^Contract surplus/.test(l)) add(pg, k + 'surplus', v.replace(/^\+/, '')); if (/^Dynasty value/.test(l)) add(pg, k + 'dynasty value', v); if (/^Career NHL GP/.test(l)) add(pg, k + 'career GP', v.replace(/[^\d,].*$/, '')); void d;
    });
    const head = await page.evaluate(() => { const h1 = document.querySelector('#main h1'); return [__AG.txt(h1), __AG.txt(h1 && h1.parentNode)]; });
    let m = head[1].match(/([A-Z]{2,3}) · Age ([\d.]+)/); if (m) { add(pg, k + 'NHL team', m[1], 'text'); add(pg, k + 'age', m[2]); }
    m = s.match(re('Owned by \\S+ TEAM (BID|RFA1|ELC1|MNR|FA) (\\$[\\d.]+M)')); if (m) { add(pg, k + 'owner', NAME[m[1]], 'text'); add(pg, k + 'contract', m[2], 'text'); add(pg, k + 'salary', m[3]); }
    m = s.match(/Cat [\d-]+ So far Preseason Final proj WAR Percentile (?:Pct )?GP (?:\S+ )?(\d+) \S+ (\d+) /); if (m) { add(pg, k + 'GP so far', m[1]); add(pg, k + 'projected GP', m[2]); }
    m = s.match(/ G \d+ (\d+) \S+ \d+ [+-]/); if (m) add(pg, k + 'goals so far', m[1]); m = s.match(/ SOG \d+ (\d+) \S+ \d+ [+-]/); if (m) add(pg, k + 'shots so far', m[1]);
    m = s.match(/Last 14 days \([^)]*\): .*? · ([+-−]?\d+%) vs his projection/); if (m) add(pg, k + 'last 14 days', m[1]);
  }
  for (let i = 0; i < ids.length; i += 4) {
    const four = ids.slice(i, i + 4); await go('compare?ids=' + four.join(','));
    (await page.evaluate(() => { const t = [...document.querySelectorAll('#main table')].find((x) => /Career NHL GP/.test(x.textContent)); return t ? [...t.rows].map((r) => [...r.cells].map((c) => __AG.txt(c))) : []; })).forEach((r) => {
      const map = { Age: 'age', 'Market value $M': 'worth in $', 'Surplus $M': 'surplus', 'Dynasty value': 'dynasty value', 'Career NHL GP': 'career GP', 'Proj GP': 'projected GP' }, f = map[r[0]] || (/^WAR/.test(r[0]) ? 'WAR' : r[0] === 'Contract' ? 'contract' : null); if (!f) return;
      four.forEach((id, j) => { const v = r[j + 1]; if (v === undefined) return; if (f === 'contract') { const c = v.match(/^(\w+) (\$\S+M)/); if (c) { add('compare', 'player ' + id + ' | contract', c[1], 'text'); add('compare', 'player ' + id + ' | salary', c[2]); } } else add('compare', 'player ' + id + ' | ' + f, v.replace(/[†*].*$/, '').replace(/^\+/, '')); });
    });
  }
  // a player's games in the week of the next lock, night by night
  for (const [t] of L.teams.slice(0, 5)) { await go('calendar?team=' + encodeURIComponent(t) + '&w=' + L.lock); (await page.evaluate(() => { const x = [...document.querySelectorAll('#main table')].find((q) => /GP/.test(q.tHead ? q.tHead.textContent : '')); return x ? [...x.querySelectorAll('tbody tr')].map((r) => [__AG.pid(r), __AG.txt(r.cells[1])]) : []; })).forEach(([id, g]) => { if (id && /^\d+$/.test(g)) add('calendar', 'player ' + id + ', week ' + L.lock + ' | NHL games', g); }); }
  const pname = await page.evaluate(() => { const o = {}; DP.E.P.forEach((p) => { o[p.id] = p.n; }); return o; });
  await S.browser.close();

  // ---------------------------------------------------------------- compare
  const nice = (k) => k.replace(/player (\*[^* ]+\*)/, (a, id) => (pname[id] || id) + ' ' + id).replace(/(team|of) (\S+?)(,| \||$)/, (a, w, c, e) => { const t = L.teams.find((x) => x[0] === c); return (w === 'of' ? 'of ' : '') + (t ? t[1] : c) + e; });
  // numbers a manager acts on to the last digit: shown alike everywhere ($8.75M here and $8.8M there is a finding)
  const SAME = /\| (cap space|space next season|salary|expected cats the lineup fix adds)$/;
  const bad = [], soft = [], alone = {}; let shared = 0;
  Object.keys(FACTS).forEach((k) => {
    const F = FACTS[k], pages = [...new Set(F.map((f) => f.page))];
    if (/^\(unreadable\)/.test(k)) { bad.push([k, F]); return; }
    if (pages.length < 2 && F.length < 2) { alone[k.replace(/^[^|]*\| /, '')] = (alone[k.replace(/^[^|]*\| /, '')] || 0) + 1; return; }
    shared++;
    if (F[0].lo === undefined) { if (new Set(F.map((f) => f.s)).size > 1) bad.push([k, F]); return; }
    // the same number of decimals and another number is a disagreement too, even when both round one value (18.5 and 18.6)
    const byD = {}; F.forEach((f) => { (byD[f.d] = byD[f.d] || new Set()).add(f.v); });
    if (Math.max(...F.map((f) => f.lo)) > Math.min(...F.map((f) => f.hi)) || Object.values(byD).some((x) => x.size > 1)) { bad.push([k, F]); return; }
    if (new Set(F.map((f) => f.d)).size > 1) (SAME.test(k) ? bad : soft).push([k, F]);
  });
  // on how many pages each of these is read: fewer means a page dropped it or was rebuilt so that its reader here is blind
  // (update the reader, or the number when a page no longer shows it). In season only: some facts need weeks to play. (The Dashboard has a contract
  // only while somebody was just added: not counted)
  const MUST = { record: 8, place: 5, 'playoff odds': 8, 'title odds': 7, 'cap space': 8, 'cap hit': 4, 'space next season': 2, 'space for the auction': 2, 'space next season, signed today': 2, 'contract calls': 2, 'team dynasty value': 3, 'win chance, both best lineups': 5, 'expected cats, both best lineups': 4, 'best lineup, expected cats': 5, opponent: 4, 'dynasty value': 12, WAR: 11, contract: 8, salary: 10, owner: 16, position: 23, age: 25, 'NHL team': 24, 'injury tag': 20, 'career GP': 6, 'projected GP': 6, value: 2, slot: 2, 'G record': 2, 'G rank so far': 2, 'G rank, rest of season': 2, 'report card': 3 };
  if (L.lock) { const on = {}; Object.keys(FACTS).forEach((k) => { const f = k.replace(/^.*\| /, '').replace(OWN, ''); if (MUST[f]) FACTS[k].forEach((x) => { (on[f] = on[f] || new Set()).add(x.page); }); }); Object.keys(MUST).forEach((f) => { const n = on[f] ? on[f].size : 0; if (n < MUST[f]) stuck.push('"' + f + '" was read on ' + n + ' pages, not ' + MUST[f] + ': ' + [...(on[f] || [])].join(', ')); }); }
  const show = (F) => { const by = {}; F.forEach((f) => { (by[f.s] = by[f.s] || new Set()).add(f.page); }); return Object.keys(by).map((s) => s + ' (' + [...by[s]].join(', ') + ')').join('  vs  '); };
  const group = (list, max) => { const by = {}; list.forEach(([k, F]) => { const f = k.replace(/^.*\| /, ''); (by[f] = by[f] || []).push([k, F]); }); Object.keys(by).forEach((f) => { console.log('  ' + f + ': ' + by[f].length); by[f].slice(0, max).forEach(([k, F]) => console.log('     ' + nice(k) + ': ' + show(F))); }); };
  if (has('--all')) Object.keys(FACTS).sort().forEach((k) => console.log(nice(k) + ': ' + show(FACTS[k])));
  if (has('--where')) { const w = {}; Object.keys(FACTS).forEach((k) => { const f = k.replace(/^.*\| /, ''); FACTS[k].forEach((x) => { (w[f] = w[f] || {})[x.page] = (w[f][x.page] || 0) + 1; }); }); Object.keys(w).sort().forEach((f) => console.log(f + ': ' + Object.keys(w[f]).map((p) => p + ' ' + w[f][p]).join(', '))); }
  if (has('--alone')) console.log('Read on one page only:', alone);
  if (has('--rounding')) { console.log('The same number at two roundings:'); group(soft, 2); }
  stuck.forEach((x) => console.log('✗ ' + x));
  if (bad.length) { console.log('✗ Pages that disagree:'); group(bad, 8); }
  console.log(`${bad.length || stuck.length ? '✗' : '✓'} ${nRead} values read, ${shared} facts on two or more pages, ${bad.length} disagree, ${stuck.length} page errors or blind readers (${Math.round((Date.now() - t0) / 1000)} s)`);
  process.exit(bad.length || stuck.length ? 1 : 0);
})();
