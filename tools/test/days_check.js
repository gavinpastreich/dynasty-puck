// The site on the days ahead: the browser's clock moved to that day and the data files changed to what the refresh before it
// would have left (tools/test/day_kit.js; weeks not played yet are copies of played ones). A phone with a team chosen opens
// the pages that matter that day; each has to draw without errors, count down to the right moment, and give no advice that is
// impossible by then (a trade after the deadline, a lineup for a finished season).
//   node tools/test/days_check.js                  every day ahead, about 4 minutes; days already past are skipped
//   node tools/test/days_check.js lock deadline    only these: lock, nogames, newyear, break, deadline, nextday, lastweek,
//                                                  between, playoffs, after, draft, summer, newseason, clocks, zones
//   node tools/test/days_check.js after --all      every page of the menu
//   node tools/test/days_check.js after --save=dir the text of every page, to read
// Each part takes 10 to 60 s. Needs Playwright (NODE_PATH=$(npm root -g)); DAY_PORT=9510 sets the first port to try.
const fs = require('fs'), path = require('path');
const K = require('./day_kit.js'), { go, JUNK } = require('./page_kit.js');
const args = process.argv.slice(2), ALL = args.includes('--all'), want = args.filter((a) => !/^--/.test(a)), SAVE = (args.find((a) => /^--save=/.test(a)) || '').slice(7);
const D = K.loadData().DP, M = D.meta, W = M.weeks, H = 36e5, DAY = 24 * H, ME = 'ROO', SK = 'player/*04dwk*', GO = 'player/*02nom*';
const built = Date.parse(M.built + ':00Z'), iso = (t) => new Date(t).toISOString(), Y1 = +M.season.slice(0, 4) + 1, L = (w) => Date.parse(w.lock), noon = (d) => Date.parse(d + 'T17:00:00Z');
const reg = W.filter((w) => !w.po), po = W.filter((w) => w.po), next = W.find((w) => L(w) > built), later = W.find((w) => L(w) - 3 * DAY > built) || next, dl = Date.parse(M.rules.tradeDeadline), end = Date.parse(K.addDays(W[W.length - 1].end, 1) + 'T04:00:00Z');
// NHL game days: day numbers count from the first week's Monday or Tuesday (nhl.sched)
const has = new Set(); Object.values(D.nhl.sched).forEach((g) => g.forEach((x) => has.add(K.addDays(W[0].start, x[0]))));
const days = []; for (let d = K.addDays(K.etDay(built), 1); d <= reg[reg.length - 1].end; d = K.addDays(d, 1)) days.push(d);
const off = days.filter((d) => !has.has(d)), brk = off.find((d, i) => off[i + 1] === K.addDays(d, 1) && off[i + 2] === K.addDays(d, 2) && d > (M.rules.christmasBreak || Y1 + '-01-10'));
const sun2 = (() => { const d = new Date(Date.UTC(Y1, 2, 1)); return Y1 + '-03-' + String(8 + (7 - d.getUTCDay()) % 7).padStart(2, '0'); })();   // clocks go forward: the second Sunday of March

const BASE = ['home', 'team', 'live', 'weekly?w=next', 'matchup', 'matchup?view=try', 'pickup', 'standings', 'playoffs', 'race', 'deadline', 'trade', 'finder', 'offseason', 'fa', 'calendar', 'mypage', SK, GO];
// what must not be said (no) and what must be (yes) in each state; by page, or on every page
const BUY = /Trade deadline (in|today)|trade deadline is (in|today|tomorrow)|who to sell|Buyers and sellers|Rentals: pending free agents|until the deadline/, SET = /\d+ lineup changes? for|locks \w{3}, \w{3} \d/;
const CLOSED = { deadline: /has passed/, trade: /has passed/ }, OVER = { home: /season over[^]*(contract calls?|Pick who to go after|auction)[^]*Trades are open again[^]*Cap space \d{4}-\d\d/, team: /(won the title|went out in|finished \d+\w\w and missed)[^]*Cap space \d{4}-\d\d[^]*Trade strategy/i };
// an auction still to come (next season's in the summer, this season's in September): one sentence in the place of the odds
const EARLY = /Too early for odds or projected standings: the \d{4}-\d\d auction is still to come/, SOON = /Too early to buy or sell on title odds/;
const ODDS = /(?<!\d)(?:[<>]?\d+(?:\.\d+)?%)\s+(?:to make the playoffs|playoffs?\b|title\b(?! share on this roster))|(?:Playoff|Title) odds\s*\n\s*[<>]?\d|title odds [<>]?\d|Projected finish\s*\n?\s*\d/i;
const DEAL = (() => { const own = (t) => D.players.find((p) => p.gm === t && p.sal > 2e6), u = D.players.find((p) => p.gm && p.gm !== ME && own(p.gm)).gm; return 'trade?t=' + ME + ',' + u + '&a=p:' + own(ME).id + '>' + u + '|p:' + own(u).id + '>' + ME; })();
const TAPE = (() => { const g = M.h2h.find((x) => x[0] === W.indexOf(later) && x.includes(ME)); return g ? 'tape?a=' + ME + '&b=' + (g[1] === ME ? g[2] : g[1]) : 'tape'; })();   // my opponent of the week the copy knows
const DAYS = {
  lock: [{ n: 'an hour before the lineups lock', at: L(next) - H, yes: { home: /locks .*\(in (1h 0m|59m)\)/ } },
    { n: 'an hour after they locked', at: L(next) + H, opts: { feedScore: true, st: 'live' }, yes: { live: /in progress/ } },
    // the first score of the new week isn't there yet; and nothing came in at all since the day before the lock
    { n: 'the lineups have locked, no score yet', at: L(next) + H, pages: ['home', 'team', 'live'], yes: { home: /Week \d+ final[^]*Week \d+ vs [^\n]+ is under way, its scores aren't in yet/ } },
    { n: 'two nights without a refresh, over the lock', at: L(next) + 26 * H, opts: { build: iso(L(next) - 31 * H) }, pages: ['home', 'team', 'live', 'finder', 'finder?mode=give', 'trade'], yes: { home: /These numbers are from[^]*, last score seen[^]*is under way, its scores aren't in yet/, live: /Week \d+[^\n]* · last score seen/ }, no: { home: /Week \d+ so far|\d% to win/, live: /\d% to win|Tie odds|Up for grabs|wins cat|Games left this week|Goalie minimum watch/ } },
    // a copy two weeks old: the week it knows is long over, so there are no odds for it. (Made three days before a lock that is still that far off: on a Monday
    // morning the week this one's data know is final already, and a copy of the Friday before would know too much)
    { n: 'a copy two weeks old', at: L(later) + 11 * DAY, opts: { build: iso(L(later) - 3 * DAY) }, pages: ['home', 'team', 'live', 'mypage', 'race', TAPE], yes: { race: /is over, but its last days aren't in here yet/, [TAPE]: /last score seen/, live: /The rest of the week isn't in here yet, so its odds are left out[^]*Score through/ }, no: { race: /in progress/, [TAPE]: /being played/, home: /Week \d+ so far|\d% to win/, team: /Week \d+ so far|\d% to win/, live: /\d% to win|Tie odds|Up for grabs|wins cat|Games left this week|Goalie minimum watch/ } }],
  nogames: [{ n: 'a day without NHL games', at: off[0] && noon(off[0]), no: { home: /Today: [1-9]\d* of your starting/ } }],
  newyear: [{ n: 'January 1', at: noon(Y1 + '-01-01') }],
  break: [{ n: 'the break in the NHL schedule', at: brk && noon(K.addDays(brk, 1)), no: { home: /Today: [1-9]\d* of your starting/ } }],
  deadline: [{ n: 'an hour before the trade deadline', at: dl - H, opts: { feedScore: true, st: 'live' }, yes: { deadline: /until the deadline/ }, no: { trade: /has passed/ } },
    { n: 'an hour after it', at: dl + H, opts: { build: iso(dl - H / 2), st: 'final' }, no: BUY, yes: CLOSED }],
  // (a deal built then is next season's: its cap space is, too)
  nextday: [{ n: 'the day after the deadline', at: dl + 12 * H, no: BUY, yes: Object.assign({ [DEAL]: new RegExp('In short[^]*Cap space ' + Y1 + '-\\d\\d') }, CLOSED), more: [DEAL] }],
  lastweek: [{ n: 'the last regular week', at: noon(K.addDays(reg[reg.length - 1].start, 2)), no: new RegExp(BUY.source + '|weeks still to come|first (clinch|elimination)'), yes: CLOSED }],
  between: [{ n: 'between the last regular week and the playoffs', at: L(po[0]) - 5 * H, no: BUY, yes: { home: /playoffs round 1 is next[^]*Final standing/, standings: /Still in[^]*Missed/, playoffs: /Seeds from the final standings/, race: /regular season is over/, live: /final/, 'cats?view=drill&cat=4': /Every team in PIM[^]*Projected \/wk/i }, more: ['cats?view=drill&cat=4'] }].concat(po.slice(1).map((w, i) => ({ n: 'the Monday between playoff rounds ' + (i + 1) + ' and ' + (i + 2), at: L(w) - 5 * H, no: BUY, yes: { home: i + 2 < po.length ? new RegExp('playoffs round ' + (i + 2) + ' is next') : /the playoff final is next/, standings: /Still in[^]*Out in round 1/, playoffs: /final score/i, live: /final/ } }))),
  playoffs: po.map((w, i) => ({ n: 'playoffs round ' + (i + 1), at: noon(K.addDays(w.start, 3)), no: BUY, yes: { home: /Final standing/, live: new RegExp((i < po.length - 1 ? 'Playoffs round ' + (i + 1) : 'Playoff final') + ' .*in progress'), playoffs: /being played[^]*start from its score so far/i, standings: /Still in[^]*Missed/, fa: /still in the playoffs|no games left this season/, power: /What counts now is the bracket/, tape: /Final standing/, settings: i < po.length - 1 ? new RegExp('Playoffs? (?:round ' + (i + 2) + '|final) locks') : /The trade deadline: / }, more: ['power', 'tape', 'settings', 'try-cards?view=build'],
    // (a round is called by its name: the player card said "in week 26", and in the week of the final the Team Hub offered "the best lineup for Week 1")
    none: /of your \d+ \w+ (?:are worth more )?in week \d|lineup for week \d/i })),
  after: [{ n: 'the day after the final', at: end + 12 * H, no: new RegExp(SET.source + '|weeks still to come'), yes: Object.assign({ standings: /Champions[^]*Missed/, fa: /The season is over, so they are ranked by next season/, playoffs: /How every team finished[^]*Champions/i, power: /season in review/, tape: /Final standing/ }, OVER), more: ['power', 'tape'] }],
  draft: [{ n: 'NHL draft week', at: noon(Y1 + '-06-24'), no: SET, yes: Object.assign({ 'draft-room': /in the order it would have today/ }, OVER), more: ['draft', 'mock', 'picks', 'offseason?tab=try', 'cap', 'draft-room'] }],
  summer: [{ n: 'summer, before the new contract sheet', at: noon(Y1 + '-07-20'), no: new RegExp(SET.source + '|is under way'), yes: Object.assign({}, OVER, { team: new RegExp(OVER.team.source + '[^]*' + SOON.source, 'i'), windows: EARLY, cap: new RegExp(': -?\\$[\\d.]+M left in ' + Y1 + '-\\d\\d') }), none: /title share \d|[<>]?\d%? title share/i, more: ['windows', 'offseason?tab=try', 'cap', 'offseason?tab=auction'] }],
  newseason: [{ n: 'after the switch to the next season', at: noon(Y1 + '-09-10'), next: true, more: ['windows', 'team?view=strat', 'fixtures', 'cats', 'cap', 'mock', 'picks', 'prospects', 'rules', 'power?at=pw-all', 'draft-room'], yes: { 'draft-room': /in no real order \(the site no longer has last season's finish/, 'power?at=pw-all': /Dynasty power[^]*Dynasty value[^]*Prospects/i, home: new RegExp('(?:season not started|preseason|Week 1 locks)[^]*M of \\$' + String(M.capByYear[1]).replace('.', '\\.') + 'M', 'i'), standings: EARLY, playoffs: EARLY, race: EARLY, windows: EARLY, picks: EARLY, team: /odds and projected standings come after the auction/, 'team?view=strat': SOON, matchup: /players signed so far/ }, none: ODDS, no: { home: /Final standing|season over|expected [\d.]+ of 15|Best pickup for|starting spots? (?:is|are) empty/i } }],
  clocks: [{ n: 'the night the clocks go forward, before 2 AM', at: Date.parse(sun2 + 'T06:30:00Z') }, { n: 'the same night, after 3 AM', at: Date.parse(sun2 + 'T07:30:00Z') }],
  zones: [{ n: 'an hour before the lock, in three time zones', at: L(next) - H }, { n: 'the evening before the deadline', at: dl - 25 * H }, { n: 'the night the clocks go forward', at: Date.parse(sun2 + 'T07:30:00Z') }].map((d) => Object.assign(d, { tz: ['America/Los_Angeles', 'America/New_York', 'Europe/Stockholm'], pages: ['home', 'team', 'weekly?w=next', 'pickup', 'deadline', 'calendar', 'mypage', 'alerts'] })),
};

let bad = 0, done = 0;
const say = (c, m) => { bad++; console.log('  ✗ ' + c + ': ' + m); };
// every "locks Mon, Dec 28, 2:00 PM ET (in 5d 15h)" on the page against the calendar
function countdowns(t, at, weeks, tz) {
  const out = []; let n = 0;
  for (const m of t.matchAll(/locks (\w{3}, \w{3} \d+, \d+:\d\d\s[AP]M)\sET(?:, ([^()\n]*?)\syour\stime)?(?: \(in (?:(\d+)d )?(?:(\d+)h)? ?(?:(\d+)m)?\))?/g)) {
    const w = weeks.find((x) => new Date(x.lock).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) === m[1].replace(/\s/g, ' ')); n++;
    if (!w) { out.push('no lock is at ' + m[1]); continue; }
    const real = L(w) - at, said = (+m[3] || 0) * DAY + (+m[4] || 0) * H + (+m[5] || 0) * 6e4;
    // on another clock than Eastern the same moment is there on the reader's own
    const mine = (z) => new Date(L(w)).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: z }), et = mine('America/New_York'), own = mine(tz || 'America/New_York'), want = own === et ? undefined : own.split(' ')[0] === et.split(' ')[0] ? own.slice(own.indexOf(' ') + 1) : own;
    if ((m[2] && m[2].replace(/\s/g, ' ')) !== want) out.push('"' + m[0] + '" should have ' + (want || 'no time of the reader\'s own'));
    if (/\(in/.test(m[0]) && Math.abs(real - said) > (m[3] ? H : 6e4) * 1.5 + 6e4) out.push('"' + m[0] + '" is ' + Math.round((real - said) / 6e4) + ' minutes off');
  }
  return { out, n };
}
async function run(key, c, browser) {
  if (!c.at || !(c.at > built)) { console.log('- ' + c.n + ': ' + (c.at ? 'already past' : 'none ahead')); return; }
  const n0 = bad, at = iso(c.at), o = c.opts || {}, X = c.next ? K.newSeason(at) : K.movedFiles(at, o), weeks = X.DP.meta.weeks;
  const feeds = o.feedScore ? { 'score.json': JSON.stringify(K.movedFiles(at, Object.assign({}, o, { live: true })).DP.league.score) } : {};
  const S = await K.serve(X.files), texts = {}; let cds = 0;
  for (const tz of c.tz || ['America/New_York']) {
    const P = await K.open({ url: S.url, at, tz, team: ME, feeds, browser, first: o.feedScore ? 'live' : 'rules' });
    if (!P.ready) { say(c.n, 'the site did not start: ' + P.errs.join(' | ').slice(0, 200)); await P.ctx.close(); continue; }
    if (o.feedScore) await P.page.waitForTimeout(1500);
    const list = ALL ? (await P.page.evaluate(() => [].concat(...DP.NAV.map((g) => g[1].map((x) => x[0]))).filter((r, i, a) => !/^auction-/.test(r) && a.indexOf(r) === i))).concat([SK, GO]) : (c.pages || BASE).concat(c.more || []);
    for (const r of list) {
      if (r === 'draft-room') await P.page.evaluate(() => DP.U.store.set('dr_link', 1));   // (or the site opens anew: DP.draftQuiet)
      const stuck = await go(P.page, r, 15000), t = await P.page.evaluate(() => { const m = document.getElementById('main'); return m.innerText + [...m.querySelectorAll('select')].map((x) => '\n' + ((x.selectedOptions[0] || {}).text || '')).concat([...m.querySelectorAll('[data-fold]')].map((x) => '\n' + x.dataset.fold)).join(''); }), where = c.n + ' · ' + r + (c.tz ? ' (' + tz + ')' : ''); done++;
      if (SAVE) { const f = path.join(SAVE, (c.n + (c.tz ? ' ' + tz : '')).replace(/[^\w]+/g, '_')); fs.mkdirSync(f, { recursive: true }); fs.writeFileSync(path.join(f, r.replace(/[^\w]+/g, '_') + '.txt'), t); }
      if (stuck) say(where, 'still says "' + stuck + '"');
      if (/Something went wrong/.test(t)) say(where, 'the page broke');
      P.errs.splice(0).forEach((e) => say(where, e.slice(0, 200)));
      const j = t.match(new RegExp('.{0,40}(?:' + JUNK.source + ').{0,40}')) || t.match(/.{0,40}(?:^|[\s(+$])[-−]\$?0(?:\.0+)?(?![\d.,:]).{0,30}/m); if (j) say(where, 'shows "' + j[0].trim() + '"');
      if (!/^(rules|alerts|tour|player)/.test(r)) { const cd = countdowns(t, c.at, weeks, tz); cds += cd.n; cd.out.forEach((x) => say(where, x)); }
      const no = c.no instanceof RegExp ? (/^(rules|alerts|tour|player)/.test(r) ? null : c.no) : (c.no || {})[r], yes = (c.yes || {})[r];
      if (no && no.test(t)) say(where, 'says "' + t.match(no)[0].slice(0, 100) + '"');
      if (yes && !yes.test(t)) say(where, 'does not say ' + yes);
      // a round being played: the chance to go through in the bracket is the one in the table under it, by its own name there
      if (r === 'playoffs' && /being played/i.test(t)) {
        const off = await P.page.evaluate(() => { const C = [...document.querySelectorAll('#po-br .bcol')], k = C.findIndex((x) => /being played/.test(x.querySelector('.bh').textContent)), T = document.querySelector('#po-tbl table'), hd = [...T.rows[0].cells].findIndex((x) => x.textContent.indexOf(['Round 2', 'Final', 'Title'][k]) === 0), R = [...T.querySelectorAll('tbody tr')];
          return [...C[k].querySelectorAll('.bt')].map((x) => { const n = x.querySelector('.chip, a').textContent.trim(), row = R.find((y) => y.textContent.indexOf(n) >= 0), v = (z) => parseFloat(z.replace(/[<>]/g, '')); return [n, x.querySelector('.num').textContent, row ? row.cells[hd].textContent.trim() : 'no row', v]; }).filter((x) => !(Math.abs(x[3](x[1]) - x[3](x[2])) <= 1.01)).map((x) => x.slice(0, 3).join(' ')); });
        if (off.length) say(where, 'the bracket and the table under it have two chances for one matchup: ' + off.join(', '));
      }
      // the list of teams works on a page with nothing else to say too (the last weeks, nobody to play yet)
      if (r === 'pickup' && await P.page.$('#pk-team') && !await P.page.evaluate((me) => { const x = document.getElementById('pk-team'), o = [...x.options].find((k) => k.value && k.value !== me).value; x.value = o; x.dispatchEvent(new Event('change', { bubbles: true })); return location.hash.includes('team=' + o); }, ME)) say(where, 'its list of teams does nothing');
      if (c.none && !/^(rules|alerts|tour|whatsnew|player)/.test(r) && c.none.test(t)) say(where, 'says something that is wrong on that day: "' + t.match(c.none)[0].replace(/\s+/g, ' ').slice(0, 100) + '"');
      // the same countdowns whatever the time zone (clock times without "ET" are the reader's own, so only these are compared)
      if (c.tz) { const k = (t.match(/\(in [\ddhm ]+\)|Trade deadline (?:in \d+ days?|today)|\d+\s*(?:days?|hours?|minutes?)\s*\d*\s*(?:hours?|minutes?)?\s*until the deadline/g) || []).join(' · ').replace(/\d+m\b/g, 'm').replace(/\d+\s*minutes?/g, 'm'); texts[r] = texts[r] === undefined ? k : texts[r] === k ? k : (say(where, 'counts "' + k.slice(0, 120) + '", another time zone "' + texts[r].slice(0, 120) + '"'), texts[r]); }
    }
    await P.ctx.close();
  }
  await S.close();
  console.log((bad === n0 ? '✓ ' : '✗ ') + c.n + ' (' + new Date(c.at).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) + ' ET, ' + cds + ' countdowns)');
}
(async () => {
  const t0 = Date.now(), parts = want.length ? want : Object.keys(DAYS), browser = await K.chromium.launch();
  for (const p of parts) { if (!DAYS[p]) { console.error('no day called ' + p + ' (' + Object.keys(DAYS).join(', ') + ')'); process.exit(2); } for (const c of DAYS[p]) await run(p, c, browser); }
  await browser.close();
  console.log((bad ? bad + ' problem' + (bad > 1 ? 's' : '') : 'all good') + ': ' + done + ' pages in ' + Math.round((Date.now() - t0) / 1000) + ' s (' + parts.join(', ') + ')');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
