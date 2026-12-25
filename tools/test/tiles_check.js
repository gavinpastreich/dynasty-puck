// The number on a tile stands where the tile leads: every tile with an arrow on the Dashboard and the Team Hub, for all 14 teams,
// on a phone. Reads the number off the tile and then off the page it opens (never from the data): it has to be there, in the
// line, column or box of that team, and on the first screen without a scroll.
//   node tools/test/tiles_check.js            under a minute, in all.js's "pages" group
//   node tools/test/tiles_check.js ROO BHHC   only these teams;  --all prints every tile and where its number was found
//   --desk     on a computer's screen;  --at=2027-04-01T17:00:00Z   on that day of the season (day_kit.js: made-up results; --next: after the switch
//              to the next season)
// (December 24: "Starters 117.0 WAR" opened a list with no such number, and "Cap space $8.75M" a table that began with another one.)
'use strict';
const K = require('./page_kit.js');
const arg = process.argv.slice(2), ALL = arg.includes('--all'), DESK = arg.includes('--desk'), AT = (arg.find((a) => /^--at=/.test(a)) || '').slice(5);
let n = 0, bad = 0;

// the tiles of the page on screen, once none of them is still counting
const tiles = (page) => page.waitForFunction(() => { const v = [...document.querySelectorAll('#main a.stat')]; return v.length && !v.some((a) => /…/.test(a.querySelector('.v').innerText + a.querySelector('.d').innerText)); }, null, { timeout: 15000 }).catch(() => {})
  .then(() => page.evaluate(() => [...document.querySelectorAll('#main a.stat')].filter((a) => a.getClientRects().length).map((a) => ({ l: a.querySelector('.l').innerText.trim(), v: a.querySelector('.v').innerText.replace(/\s+/g, ' ').trim(), h: a.getAttribute('href') }))));

// the line under the Dashboard's title says what the week's card says: the score, the opponent, the chance to win
const scoreLine = async (page, t) => {
  const read = () => page.evaluate(() => { const a = document.querySelector('#home-score'), b = document.querySelector('#main .yw-live'), x = (e) => e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; return { a: x(a), b: x(b), s: b ? [...b.querySelectorAll('.yw-score b')].map((e) => e.innerText).join('–') : '', o: b ? DP.U.teamName(DP.E.weekGames(DP.league.score.week).filter((g) => g[1] === DP.state.team || g[2] === DP.state.team).map((g) => g[1] === DP.state.team ? g[2] : g[1])[0]) : '' }; });
  const done = /\bfinal\b|\bis over\b|last score seen/i;   // no chance to win any more (the card says WEEK 12 FINAL, in capitals: every Monday until the lock this check was red for all 14 teams)
  let r; for (let i = 0; i < 40; i++) { r = await read(); if (!r.b || done.test(r.b) || /to win/.test(r.a)) break; await page.waitForTimeout(150); }
  if (!r.b) return;   // no score this week: no line either
  const od = (r.a.match(/([<>]?\d+%) to win/) || [])[1]; n++;
  if (r.a.indexOf(r.s + ' vs ' + r.o) < 0 || (done.test(r.b) ? !!od || !done.test(r.a) : !od || r.b.indexOf(od) < 0)) { bad++; console.log('❌ ' + t + ': under the title "' + r.a + '", on the card "' + r.b.slice(0, 160) + '"'); }
};

// where the page shows each of these values for this team: 'on screen', 'off screen' (the team's own part, further down or to the side), or 'missing'
function look(o) {
  const nameOf = DP.U.teamName(o.t), main = document.querySelector('#main'), W = document.documentElement.clientWidth, H = innerHeight, top = (document.querySelector('.topbar, header') || main).getBoundingClientRect().bottom;
  const clean = (s) => String(s).replace(/\s+/g, ' ').replace(/[−–](?=[\d$.])/g, '-').trim();
  // a box that is about this team: its row or line, a card that says its name, or one marked as yours; the Team Hub and the Offseason Planner are all about one
  const ONE = /^(team|offseason)$/.test(o.r), own = (e) => { if (ONE) return true; for (let x = e; x && x !== main; x = x.parentElement) if (x.matches('tr, li, .callout, .stat, details, .card')) return x.classList.contains('mine') || x.innerText.indexOf(nameOf) >= 0 || [...x.querySelectorAll('select')].some((y) => (y.selectedOptions[0] || {}).text === nameOf); return false; };   // (or a team chosen in its list: only Chromium has a list's words in innerText)
  const seen = (r, e) => { let q = { l: 0, t: Math.max(0, top), r: W, b: H }; for (let x = e; x && x !== document.body; x = x.parentElement) { const c = getComputedStyle(x); if (/auto|scroll|hidden|clip/.test(c.overflowX + c.overflowY)) { const b = x.getBoundingClientRect(); q = { l: Math.max(q.l, b.left), t: Math.max(q.t, b.top), r: Math.min(q.r, b.right), b: Math.min(q.b, b.bottom) }; } } const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2; return cx > q.l && cx < q.r && cy > q.t && cy < q.b; };
  return o.v.map((v) => {
    // ("-$2.30M" is "$2.30M over" in a sentence)
    const want = clean(v), esc = (x) => x.replace(/^[#~]/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), re = new RegExp('(^|[\\s(:·>])(#?' + esc(want) + '(?=$|[\\s),:·]|\\.(\\s|$))' + (/^-\$/.test(want) ? '|' + esc(want.slice(1)) + ' over' : '') + ')'), w = document.createTreeWalker(main, 4); let x, best = 'missing', where = '';
    while ((x = w.nextNode())) {
      const m = clean(x.data).match(re); if (!m || !x.parentElement.getClientRects().length || !own(x.parentElement)) continue;
      const g = document.createRange(); g.selectNodeContents(x); const r = g.getBoundingClientRect(); if (!r.width) continue;
      const s = seen(r, x.parentElement); if (s) { best = 'on screen'; where = clean((x.parentElement.closest('tr, li, .callout, .card') || x.parentElement).innerText).slice(0, 90); break; }
      if (best === 'missing') { best = 'off screen'; where = Math.round(r.left) + ',' + Math.round(r.top) + ' px: ' + clean((x.parentElement.closest('tr, li, .callout, .card') || x.parentElement).innerText).slice(0, 90); }
    }
    return { v, best, where };
  });
}

(async () => {
  const day = AT && require('./day_kit.js'), srv = day && await day.serve((arg.includes('--next') ? day.newSeason(AT) : day.movedFiles(AT)).files);
  const S = day ? await day.open({ url: srv.url, at: AT, team: 'ROO', phone: !DESK }) : await K.open({ team: 'ROO', phone: !DESK, first: 'home' }), page = S.page, t0 = Date.now();
  await page.waitForFunction(() => DP.pages.standings && DP.pages.playoffs, null, { timeout: 20000 });
  const teams = arg.filter((a) => !/^--/.test(a)), all = teams.length ? teams : await page.evaluate(() => DP.E.teams.slice());
  const fail = {};
  // each team on its own two pages, then the Team Hub of a few others: their tiles lead to that team's line, not to yours
  const jobs = all.map((t) => [t, t]).concat((teams.length ? all : all.slice(0, 1).concat(all.slice(-4))).filter((t) => t !== all[0]).map((t) => [all[0], t]));
  for (const [me, t] of jobs) {   // (the Team Hub opens on the view it was left on, and the tiles are on the first one)
    await page.evaluate((x) => { if (DP.state.team !== x) DP.setTeam(x); Object.keys(localStorage).filter((k) => /teamView/.test(k)).forEach((k) => localStorage.removeItem(k)); }, me);
    const L = [];
    for (const r of me === t ? ['home', 'team'] : ['team']) { await K.go(page, r === 'team' ? 'team/' + t : r); if (r === 'home') await scoreLine(page, me); (await tiles(page)).forEach((x) => L.push(Object.assign(x, { p: r === 'home' ? 'Dashboard' : me === t ? 'Team Hub' : 'Team Hub, seen by another team' }))); }
    if (L.length < 4 * (me === t ? 2 : 1)) { bad++; console.log('❌ ' + t + ': only ' + L.length + ' tiles with an arrow'); }
    for (const h of L.map((x) => x.h).filter((x, i, a) => a.indexOf(x) === i)) {
      const mine = L.filter((x) => x.h === h);
      // "$22.7M today $0.00M with IR back" is two numbers
      const vs = mine.map((x) => (x.v.match(/[#~<>]?-?\$?\d[\d.]*(?:M|%|st|nd|rd|th)?/g) || [x.v]));
      await K.go(page, h.replace(/^#\//, ''));
      let R = null; for (let i = 0; i < 8; i++) { R = await page.evaluate(look, { t, v: [].concat(...vs), r: h.replace(/^#\/(\w+).*/, '$1') }); if (R.every((x) => x.best === 'on screen')) break; await page.waitForTimeout(100); }   // (a table still sliding its column in)
      let k = 0; mine.forEach((x, i) => vs[i].forEach(() => { const r = R[k++]; n++; if (r.best !== 'on screen') { bad++; const key = x.l.replace(/\d+/g, 'N') + ' | ' + h.replace(/team\/\w+/, 'team/…') + ' | ' + r.best; (fail[key] = fail[key] || []).push(t + ' ' + x.p + ' "' + x.v + '"' + (r.where ? ' at ' + r.where : '')); } if (ALL) console.log((r.best === 'on screen' ? '✓ ' : '✗ ') + [t, x.p, x.l, x.v, r.v, h, r.best, r.where].join(' | ')); }));
    }
  }
  Object.keys(fail).forEach((k) => { console.log('❌ ' + k + ': ' + fail[k].length + '\n     ' + fail[k].slice(0, 3).join('\n     ')); });
  (S.errs || []).forEach((e) => { bad++; console.log('❌ ' + e); });
  console.log((bad ? '❌ ' + bad + ' problem' + (bad === 1 ? '' : 's') : '✅ every number stands where its tile leads') + ' (' + n + ' numbers on tiles, ' + all.length + ' teams, ' + Math.round((Date.now() - t0) / 1000) + ' s)');
  await S.browser.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('❌ ' + (e.stack || e)); process.exit(1); });
