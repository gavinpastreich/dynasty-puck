// A page left open against a page just opened: nothing the site has worked out once may outlive what it was worked out from.
//   node tools/test/check_warm.js                  every change below, no browser, about half a minute
//   node tools/test/check_warm.js slots lock       only these are compared (the ones before them still happen)
//   node tools/test/check_warm.js --show           the first difference of each function in full
// One process is the tab left open. It loads the site in the published order (tools/bundle_site.py: the Dashboard's code, then the rest),
// calls every function of DP and E that takes nothing, a team, a player or a week (found in the source: a new one is in at once), and
// keeps what they say. Then something changes, the way it does on the site (newer Fantrax rosters through DP.live.start(), a score through
// DP.scoreFeed.pull(), the clock, a setting), and all of them are asked again. For each change a second process starts with the changed
// data and is asked the same. Every answer has to be the same; what may differ is in MAY, with the reason. PLANT is a value kept too
// long on purpose: the check fails when it isn't found.
// How it is built and what it has found: docs/BUILD_NOTES.md "A tab left open".
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..'), SRC = path.join(ROOT, 'assets/js'), H = 36e5, DAY = 24 * H;

// [functions, changes (or null: all), why they may differ]
const MAY = [
  [/^(E\.dvRange|E\.dvRangeWith|teamRange|playerHtml)$/, ['lock', 'deadline'], 'a player\'s range takes the part of the season that is left when it is first asked for, his value when the page was opened (E.init)'],
  [/^(ourPrices|pickPremium|E\.fitLeagueLens)$/, ['lock', 'deadline'], 'what our trades paid is worked out once, with the part of the season left at that moment'],
  [/^(core|holdSay|pathCandidates)$/, ['lock', 'deadline'], 'whose team would hardly part with him is a line at a trade value (DP.HOLD, DP.HOLD_C), and that value is the one from when the page was opened: Kantserov stood at 10.06 with the line at 10']
];
// never called: they draw into the page, load a file, or change something
const SKIP = /^(setTeam|go|render\w*|openP\w+|quickView|shareCard|saveFile|setTabs|setFavs|jumpInit|printPage|starPanel|clearCmp|noteVisit|noteOld|unfold|twoTabs|keepPage|closePicker|offlineOn|applyOverrides|noteRecent|E\.init|E\.simSeason|E\.setSeason|(live|scoreFeed|AU|FX|chat|ask)\..*|\w*\.?(load|warm|fill|save|start|open|run|toggle|flip|draw|wire)[A-Z]?\w*)$/;

// ------------------------------------------------------------------------------------------------ what both processes share
// the site without a browser, at a clock that stands still. Data files a page asks for itself come from the checkout (or `over`)
function site(o) {
  let now = o.clock; const D0 = Date, F = class extends D0 { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } };
  global.Date = F; global.window = global; global.self = global;
  const store = Object.assign({}, o.store), none = () => null, el = (tag) => ({ tagName: String(tag).toUpperCase(), style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, getContext: none, appendChild() {}, setAttribute() {}, getAttribute: none, addEventListener() {}, querySelector: none, querySelectorAll: () => [], remove() {}, focus() {} });
  global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; }, key: (i) => Object.keys(store)[i], get length() { return Object.keys(store).length; } };
  global.sessionStorage = { getItem: none, setItem() {}, removeItem() {} };
  global.location = { hash: '#/home', search: '', pathname: '/', href: 'http://site/', origin: 'http://site', reload() {} }; global.history = { state: null, replaceState() {}, pushState() {} };
  for (const f of ['addEventListener', 'removeEventListener', 'scrollTo']) global[f] = () => {}; global.matchMedia = () => ({ matches: false, addEventListener() {} }); global.innerWidth = 1200; global.setInterval = () => 0;
  const run = (f) => vm.runInThisContext(fs.readFileSync(f, 'utf8'), { filename: f }), at = (src) => { const f = String(src).replace(/\?.*$/, ''); return [path.join(o.dir, f), path.join(ROOT, f)].find((x) => fs.existsSync(x)); };
  global.document = { readyState: 'loading', addEventListener() {}, querySelector: none, querySelectorAll: () => [], getElementById: none, createElement: el, createTextNode: el, body: el('body'), documentElement: el('html'),
    head: { appendChild(s) { const f = s.src && at(s.src); if (f) run(f); const g = f ? s.onload : s.onerror; if (g) g(); } } };
  let seed = 1; Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  console.error = () => {}; console.warn = () => {};
  return { store, run, file: at, clock: (t) => { now = t; }, now: () => now, reseed: () => { seed = 7; } };
}
// what the page itself loads. The season is simulated 200 times instead of 1,500: how often is not the question here, and it is half the time
function first(W) {
  W.run(W.file('data/start.js')); W.run(W.file('assets/app.min.js')); DP.simPre = null;
  const E = DP.E, sim = E.simSeason; E.simSeason = (o) => sim.call(E, Object.assign({}, o, { n: Math.min((o && o.n) || 200, 200) }));
}
// what comes after the Dashboard: the other pages' code, the rest of the data, and the files single pages ask for
function later(W) {
  ['assets/rest.min.js', 'assets/about.min.js', 'data/more.js'].forEach((f) => W.run(W.file(f)));
  Object.keys(DP).filter((k) => /^load(QC|Aging|Comps|Pcomps|Gcomps|DepthLog|Moves|Values|NhlTeams|Seasons|Streaks|MP|Edge|WjcLog)$/.test(k)).forEach((k) => DP[k](() => {}));
}
let NAMES = null, SEEN = 0;   // (asked for again when more of the site's code has come)
function names() {
  const have = Object.keys(DP).length + Object.keys(DP.E).length; if (NAMES && SEEN === have) return NAMES; SEEN = have;
  const sig = { PLANT: [] }; for (const f of fs.readdirSync(SRC)) if (/\.js$/.test(f) && !/auction|^fx-/.test(f)) for (const m of fs.readFileSync(path.join(SRC, f), 'utf8').matchAll(/(?:DP|DP\.(\w+)|\bE)\.(\w+) = (?:DP\.\w+ = )?function \(([^)]*)\)/g)) sig[(/^E\./.test(m[0]) ? 'E.' : m[1] ? m[1] + '.' : '') + m[2]] = m[3].split(',').map((x) => x.trim()).filter(Boolean);
  const kind = (a) => (/^(t|tm|team|me|code)$/.test(a) ? 't' : /^(p|pl|player)$/.test(a) ? 'p' : a === 'wi' ? 'w' : a === 'y' ? 'y' : a === 'pk' ? 'k' : a === 'a' ? 'a' : ''), L = [];
  for (const n of Object.keys(sig)) { const s = sig[n], k = s.length ? kind(s[0]) : '-'; if (!SKIP.test(n) && k && (k !== 'a' || s[1] === 'b')) L.push({ n, k, more: s.slice(1), f: () => n.split('.').reduce((o, x) => o && o[x], DP) }); }
  return (NAMES = L.filter((x) => typeof x.f() === 'function'));
}
const text = (r) => {
  if (typeof r === 'string') return r;
  const up = []; try { return JSON.stringify(r, function (k, v) {
    if (k[0] === '_' || k === 'v' || k === 'ver') return undefined; if (k === 'z' && Array.isArray(v) && this.w !== undefined && this.p) return undefined;   // (the number a kept answer is stamped with; a goalie's shutout draws, filled in as they are asked for)
    if (typeof v === 'number') return Math.round(v * 1e6) / 1e6; if (!v || typeof v !== 'object') return v;
    if (v.id && v.n && v.pos !== undefined && 'ct' in v) return 'player ' + v.n;
    while (up.length && up[up.length - 1] !== this) up.pop(); if (up.includes(v)) return '~'; up.push(v); return v;
  }) || ''; } catch (e) { return 'too deep: ' + e.message.slice(0, 40); }
};
// everything asked once: { 'name|with what': 'the answer' }
function ask(W, S) {
  const E = DP.E, R = {}, P = S.ask.p.map((id) => E.byId[id]).filter(Boolean), wi = E.lockWeek();
  DP.state.team = S.me; E.baseSim(); const sc = DP.league.score; if (sc && sc.teams) E.weekGames(sc.week).forEach((m) => DP.liveOdds(m[1], m[2]));   // (some answers say more once the odds are there)
  const T = S.ask.t, two = E.weekGames(wi === null ? E.NW : wi + 1).filter((m) => T.includes(m[1]) || T.includes(m[2])).map((m) => [m[1], m[2]]), first = { '-': [[]], t: T.map((t) => [t]), p: P.map((p) => [p]), w: wi === null ? [] : [[wi]], y: [[0], [1], [2]], a: two.length ? two : [[T[0], T[1]]], k: (DP.league.picks || []).filter((k) => T.includes(k.orig)).slice(0, 8).map((k) => [k]) };
  // the arguments after the first, by their names; one that isn't here is left out
  const more = { wi: () => wi, p: () => P[2], other: (a) => T.find((t) => t !== a), y: () => 1, since: () => W.now() - 5 * DAY, t: () => S.me, me: () => S.me, sim: () => E.baseSim() };
  for (const x of names()) for (const one of first[x.k]) {
    const a = one.slice(), id = x.n + '|' + a.map((v) => (v && v.n) || (v && v.orig ? v.year + '-' + v.round + '-' + v.orig : v)).join(); x.more.forEach((q, i) => { if (more[q] && a[i + 1] === undefined) a[i + 1] = more[q](a[0]); });
    W.reseed(); DP.state.team = S.me; try { R[id] = text(x.f().apply(DP, a)); } catch (e) { R[id] = 'stops: ' + e.message; }
  }
  return R;
}
const RAW = ['gm', 'ct', 'sal', 'fs', 'c', 'wv'], KEYS = ['trades', 'moves', 'picks', 'capAdj', 'penalties', 'standings', 'score'];
const plain = (x) => JSON.parse(JSON.stringify(x === undefined ? null : x, (k, v) => (k[0] === '_' ? undefined : v)));

// ------------------------------------------------------------------------------------------------ the tab left open
async function tab(o) {
  const W = site(o), S = { me: o.teams[0], clock: o.clock, files: [], fx: null }; first(W);
  const E = DP.E, U = DP.U; DP.state = DP.state || {}; DP.state.team = S.me; E.init(); DP.league.fantrax.keyed = true;
  const [A, B, C] = o.teams, of = (t) => DP.players.filter((p) => p.gm === t).sort((a, b) => b.sal - a.sal || (a.id < b.id ? -1 : 1)), paid = (t, i) => of(t).filter((p) => p.ct === 'BID' && p.fs !== 'IR')[i];
  { let pl; const old = of(A)[0]; DP.PLANT = function () { return pl || (pl = E.teams.map((t) => +E.teamCap(t)[0].space.toFixed(3))); }; S.ask = { t: o.teams, p: [paid(A, 0), paid(A, 1), paid(B, 0), paid(B, 2), of(C).find((p) => p.ct === 'MNR'), of(A).find((p) => p.fs === 'IR') || old].map((p) => p.id) }; }
  const wait = (f, what) => new Promise((ok, no) => { let n = 0; const go = () => (f() ? ok() : ++n > 2000 ? no(new Error(what)) : setTimeout(go, 5)); go(); });
  // Fantrax as the live job reads it: the rosters as they are now, changed by f(p) => { gm, ct, sal, fs } or null (nobody's)
  const tid = {}, SL = { A: 'ACTIVE', R: 'RESERVE', M: 'MINORS', IR: 'INJURED_RESERVE' }; Object.keys(DP.league.fantrax.teamIds).forEach((k) => { tid[DP.league.fantrax.teamIds[k]] = k; });
  const fantrax = async (f, more) => {
    more = more || {}; const ros = {}, cap = Object.assign({}, more.cap); E.teams.forEach((t) => { ros[tid[t]] = { teamName: '', salaryCap: 1e8 + 1e6 * (((DP.league.capAdj || {})[t] || [])[0] || 0) + 1e6 * (cap[t] || 0), rosterItems: [] }; });
    DP.players.forEach((p) => { const x = Object.assign({ gm: p.gm, ct: p.ct, sal: p.sal, fs: p.fs || 'R' }, f(p)); if (x.gm) ros[tid[x.gm]].rosterItems.push({ id: String(p.id).replace(/\*/g, ''), position: p.pos, status: SL[x.fs] || 'RESERVE', salary: x.sal, contract: { name: x.ct } }); });
    const lw = E.lockWeek(), Y = DP.league.picks.filter((k) => k.year > E.Y0), own = Object.assign({}, more.picks);
    const fx = { at: new Date().toISOString(), period: lw === null ? E.NW : lw + 1, rosters: ros, standings: more.standings || null, picks: { rounds: [...new Set(Y.map((k) => k.year + '-' + k.round))], moved: Y.map((k) => [k.year, k.round, tid[k.orig], tid[own[k.year + '-' + k.round + '-' + k.orig] || k.owner]]).filter((x) => x[2] !== x[3]) } };
    let drawn = false; DP.renderSoon = () => { drawn = true; }; global.fetch = async () => ({ ok: true, status: 200, json: async () => plain(fx) }); const n = DP.live.changes.length;
    DP.live.start(true); await wait(() => DP.live.state !== 'loading', 'the rosters were never read'); if (DP.live.state !== 'ok') throw new Error('the rosters were not taken: ' + DP.live.state + ' ' + (DP.live.why || ''));
    await wait(() => drawn, 'the page was not drawn again after the change'); return DP.live.changes.length - n;
  };
  const tick = (ms) => { S.clock += ms; W.clock(S.clock); }, trade = {}, home = {};
  const DO = {
    later: async () => { later(W); },
    team: async () => { S.me = B; U.store.set('team', B); },
    trade: async () => { const x = paid(A, 0), y = paid(A, 1), z = paid(B, 0), k = DP.league.picks.find((q) => q.year === E.Y0 + 1 && q.round === 1 && q.owner === A); [x, y, z].forEach((p) => { home[p.id] = p.gm; }); trade[x.id] = B; trade[y.id] = B; trade[z.id] = A; S.pick = [k.year + '-' + k.round + '-' + k.orig, A];
      return fantrax((p) => (trade[p.id] ? { gm: trade[p.id] } : null), { cap: { [A]: 1.5, [B]: -1.5 }, picks: { [S.pick[0]]: B } }); },
    second: async () => { const x = paid(A, 0), y = paid(C, 0), d = paid(B, 2); [x, y].forEach((p) => { home[p.id] = home[p.id] || p.gm; }); S.drop = d.id; return fantrax((p) => (p === x ? { gm: C } : p === y ? { gm: A } : p === d ? { gm: null } : null)); },
    back: async () => { S.me = A; return fantrax((p) => (home[p.id] ? { gm: home[p.id] } : p.id === S.drop ? { gm: C, ct: 'FA', sal: 1e6, fs: 'A' } : null), { cap: { [A]: -1.5, [B]: 1.5 }, picks: { [S.pick[0]]: A } }); },
    slots: async () => { const to = {}; E.teams.forEach((t) => { const L = of(t), one = (f, s) => { const p = L.find((q) => f(q) && !to[q.id]); if (p) to[p.id] = s; }; one((p) => p.fs === 'IR', 'R'); one((p) => p.fs === 'A' && p.sal > 2e6, 'IR'); one((p) => p.fs === 'M', 'R'); one((p) => p.fs === 'R', 'M'); }); return fantrax((p) => (to[p.id] ? { fs: to[p.id] } : null)); },
    contracts: async () => { const m = of(A).find((p) => p.ct === 'MNR' && p.fs !== 'M') || of(A).find((p) => p.ct === 'MNR'), b = paid(B, 0), st = DP.league.standings.map((r, i) => ({ teamId: tid[r.t], teamName: '', rank: r.rank, points: [r.W + (r.t === A ? 9 : 0), r.L + (r.t === B ? 9 : 0), r.T].join('-'), gamesBack: r.gb, winPercentage: r.pct }));
      return fantrax((p) => (p === m ? { ct: 'ELC1', sal: 1.5e6, fs: 'A' } : p === b ? { sal: b.sal + 5e5 } : null), { standings: st }); },
    score: async () => { const sc = plain(DP.league.score); sc.asOf = new Date().toISOString(); [A, B].forEach((t, i) => { const T = sc.teams[t].tot; T.G += 3 + i; T.SOG += 11; T.Hit += 5; T.W += 1; }); global.fetch = async () => ({ ok: true, status: 200, json: async () => plain(sc) }); let got; DP.scoreFeed.pull((x) => { got = [x]; }); await wait(() => got, 'the score was never read'); if (!got[0]) throw new Error('the newer score was not taken'); },
    settings: async () => { const L = of(A), x = paid(B, 1), w = DP.radarView().rows.find((r) => !r.x.owned); DP.mycats.set(A, ['PIM', 'Hit']); U.store.put('notes', JSON.stringify({ [L[0].id]: { g: 'keep', d: U.today(), n: L[0].n }, [L[3].id]: { g: 'shop', t: 'ask for a pick', d: U.today(), n: L[3].n }, [x.id]: { g: 'want', d: U.today(), n: x.n } })); DP.watch.toggle(w.key); },
    undone: async () => { DP.mycats.set(A, []); U.store.del('notes'); U.store.del('watch'); },
    lock: async () => { const w = E.weeks[E.lockWeek()]; tick(Date.parse(w.lock) + H - S.clock); },
    deadline: async () => { tick(Date.parse(E.RULES.tradeDeadline) + H - S.clock); },
    // the site itself never does this (it says "There are newer numbers" and opens again); whatever took them in place would call E.init()
    nightly: async () => replace('nightly'),
    draft: async () => replace('draft'),
    season: async () => replace('season')
  };
  const replace = (k) => { const f = path.join(o.dir, k + '.js'), t = JSON.parse(fs.readFileSync(f + 'on', 'utf8')).at; S.files = S.files.concat(f); W.clock(S.clock = t); W.run(f); Object.assign(DP.live, { state: 'nightly', why: 'none', changes: [], unknown: [], standings: null, at: null, fxAt: null }); E.init(); DP._ts = null; };
  const say = (k, R) => {   // the change as data, for a process that starts with it
    const f = path.join(o.dir, 'tab-' + k + '.json'), LV = DP.live, live = { state: LV.state, why: LV.why, at: LV.at && +LV.at, fxAt: LV.fxAt && +LV.fxAt, period: LV.period, standings: LV.standings, unknown: LV.unknown, changes: LV.changes.map((c) => Object.assign({}, c, { p: c.p && c.p.id, pk: c.pk && [c.pk.year, c.pk.round, c.pk.orig] })) };
    const raw = S.files.length ? null : { players: DP.players.map((p) => [p.id].concat(RAW.map((q) => p[q]))), league: Object.assign({}, ...KEYS.map((q) => ({ [q]: DP.league[q] }))) };
    fs.writeFileSync(f, JSON.stringify(Object.assign(plain({ me: S.me, clock: S.clock, open: S.open, files: S.files, ask: S.ask, store: W.store, raw, live, feed: { state: DP.scoreFeed.state, at: DP.scoreFeed.at && +DP.scoreFeed.at, via: DP.scoreFeed.via } }), { R }))); process.send({ k, f });
  };
  S.open = S.clock; ask(W, S);
  for (const k of o.steps) {
    if (!/^(later|team)$/.test(k)) tick(6e4);
    const t0 = process.hrtime.bigint(); await DO[k](); if (!/^(lock|deadline|settings|undone|team|later)$/.test(k)) S.open = S.clock;   // (S.open: when the numbers were last worked out as a whole)
    say(k, ask(W, S)); process.send({ k, ms: Number(process.hrtime.bigint() - t0) / 1e6 });
  }
  process.send({ end: 1 });
}

// ------------------------------------------------------------------------------------------------ a fresh start with the changed data
function fresh(o) {
  const S = JSON.parse(fs.readFileSync(o.file, 'utf8')), W = site(Object.assign({}, o, { clock: S.open, store: S.store }));
  first(W); later(W); S.files.forEach(W.run); const E = DP.E, L = DP.league, byId = {}; DP.players.forEach((p) => { byId[p.id] = p; });
  if (S.raw) { S.raw.players.forEach((r) => { const p = byId[r[0]]; RAW.forEach((q, i) => { if (r[i + 1] !== null) p[q] = r[i + 1]; else if (p[q] !== undefined) p[q] = null; }); }); KEYS.forEach((q) => { L[q] = S.raw.league[q]; }); L.fantrax.keyed = true; }
  Object.assign(DP.live, S.live, { at: S.live.at && new Date(S.live.at), fxAt: S.live.fxAt && new Date(S.live.fxAt), changes: S.live.changes.map((c) => { const x = Object.assign({}, c); if (c.p) x.p = byId[c.p]; else delete x.p; if (c.pk) x.pk = L.picks.find((q) => q.year === c.pk[0] && q.round === c.pk[1] && q.orig === c.pk[2]); else delete x.pk; return x; }) });
  Object.assign(DP.scoreFeed, S.feed, { at: S.feed.at && new Date(S.feed.at) });
  DP.state = DP.state || {}; DP.state.team = S.me; E.init(); W.clock(S.clock);
  DP.PLANT = () => E.teams.map((t) => +E.teamCap(t)[0].space.toFixed(3));
  const R = ask(W, S), D = {}, ids = (x) => (typeof x === 'string' ? x.replace(/\bfc\d+-/g, 'fc-') : x); let n = 0;   // (ids: a card's tabs are numbered as they are drawn)
  for (const k of new Set(Object.keys(R).concat(Object.keys(S.R)))) { n++; const a = ids(R[k]), b = ids(S.R[k]); if (a === b) continue; const f = k.split('|')[0]; if (!D[f]) { let i = 0; const x = String(a), y = String(b); while (i < x.length && x[i] === y[i]) i++; const cut = (s) => s.slice(Math.max(0, i - 80), i + 140).replace(/\s+/g, ' '); D[f] = { n: 0, k, open: cut(y), fresh: cut(x) }; } D[f].n++; }
  process.send({ n, fns: new Set(Object.keys(R).map((k) => k.split('|')[0])).size, stopped: [...new Set(Object.keys(R).filter((k) => /^stops: /.test(R[k])).map((k) => k.split('|')[0]))], D });
}

if (process.argv[2] === '--child') process.once('message', (o) => { (o.file ? Promise.resolve().then(() => fresh(o)) : tab(o)).then(() => setTimeout(() => process.exit(0), 20), (e) => { process.send({ err: e.stack }); setTimeout(() => process.exit(1), 20); }); });
else (async () => {
  const T0 = Date.now(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-warm-')), SHOW = process.argv.includes('--show'), only = process.argv.slice(2).filter((a) => !/^--/.test(a));
  // [change, what happens]
  const STEPS = [['later', 'the other pages\' code and the rest of the data come after the Dashboard'], ['team', 'another team chosen'], ['trade', 'a trade of three players, a pick and cap space'], ['second', 'a second trade, and a player dropped'],
    ['back', 'both trades taken back, the dropped player picked up by another team'], ['slots', 'only roster slots: IR, minors, bench'], ['contracts', 'a contract signed, a salary changed, newer standings'], ['score', 'a newer score of the week'],
    ['settings', 'two categories given up, tags on players, a star'], ['undone', 'all of that taken back'], ['lock', 'the lineups lock'], ['deadline', 'the trade deadline passes'], ['nightly', 'the numbers of another night'], ['draft', 'summer, the rookie draft done'], ['season', 'the next season\'s first day']];
  let bad = 0; const fail = (m) => { bad++; console.log('FAIL ' + m); };
  try {
    fs.mkdirSync(path.join(dir, 'data')); fs.mkdirSync(path.join(dir, 'assets')); ['index.html', 'assets/app.css'].forEach((f) => fs.copyFileSync(path.join(ROOT, f), path.join(dir, f))); fs.cpSync(SRC, path.join(dir, 'assets/js'), { recursive: true });
    fs.readdirSync(path.join(ROOT, 'data')).filter((f) => /\.js$/.test(f)).forEach((f) => fs.copyFileSync(path.join(ROOT, 'data', f), path.join(dir, 'data', f)));
    const b = cp.spawnSync('python3', [path.join(ROOT, 'tools/bundle_site.py'), dir, '--plain'], { encoding: 'utf8' }); if (!fs.existsSync(path.join(dir, 'data/more.js'))) throw new Error('tools/bundle_site.py: ' + b.stdout + b.stderr);
    // the data of other days (day_kit.js): a week on; a summer with this year's draft on file; the next season on its first day
    const K = require('./day_kit.js'), M = K.loadData().DP.meta, built = Date.parse(M.built + 'Z'), Y1 = +M.season.slice(0, 4) + 1, put = (k, at, F) => { fs.writeFileSync(path.join(dir, k + '.js'), Object.keys(F).filter((f) => F[f] && !/weeks\//.test(f)).map((f) => F[f]).join('\n;\n') + '\n;' + (F['data/sim.js'] === null ? 'DP.simPre=null;' : '')); fs.writeFileSync(path.join(dir, k + '.json'), JSON.stringify({ at })); };
    const n1 = built + 8 * DAY + 3 * H; put('nightly', n1, K.movedFiles(new Date(n1).toISOString()).files);
    const league = (DP) => 'window.DP=Object.assign(window.DP||{},' + JSON.stringify({ meta: DP.meta, nhl: DP.nhl, offseason: DP.offseason, league: DP.league, players: DP.players }) + ');';
    const drafted = (DP) => { const L = DP.league, had = new Set(DP.players.filter((p) => p.gm).map((p) => p.id)), pool = DP.players.filter((p) => !had.has(p.id) && p.dr && !p.cgp).slice(0, 3 * DP.meta.gms.length), pk = L.picks.filter((x) => x.year === Y1).sort((a, c) => a.round - c.round);
      L.drafts = Object.assign({}, L.drafts, { [Y1]: { name: Y1 + ' Rookie Draft', rounds: 3, picks: pk.slice(0, pool.length).map((x, i) => { Object.assign(pool[i], { gm: x.owner, ct: 'MNR', sal: 0, fs: 'M' }); return { ov: i + 1, rd: x.round, orig: x.orig, owner: x.owner, n: pool[i].n, id: pool[i].id }; }) } }); L.picks = L.picks.filter((x) => x.year > Y1); };
    const s1 = Date.parse(Y1 + '-07-20T17:00:00Z'), a = K.newSeason(new Date(s1).toISOString()); drafted(a.DP); put('draft', s1, Object.assign({}, a.files, { 'data/league.js': league(a.DP) }));
    const s2 = Date.parse(K.addDays(M.weeks[0].start, 364) + 'T16:00:00Z'), c = K.newSeason(new Date(s2).toISOString()); drafted(c.DP); put('season', s2, Object.assign({}, c.files, { 'data/league.js': league(c.DP) }));

    const last = only.length ? Math.max(...only.map((k) => STEPS.findIndex((x) => x[0] === k))) : STEPS.length - 1; if (only.some((k) => !STEPS.some((x) => x[0] === k))) throw new Error('the changes: ' + STEPS.map((x) => x[0]).join(' '));
    const codes = M.gms.map((g) => g.code), o = { dir, clock: built + 40 * 6e4, teams: [codes[0], codes[Math.floor(codes.length / 3)], codes[Math.floor(2 * codes.length / 3)]], steps: STEPS.slice(0, last + 1).map((x) => x[0]) }, out = {}, wait = [], used = MAY.map(() => 0); let on = 0, fin; const end = new Promise((r) => { fin = r; });
    const child = (m, got) => { const p = cp.fork(__filename, ['--child'], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }); p.on('message', got); p.send(m); return p; };
    const next = () => { while (on < 3 && wait.length) { const x = wait.shift(); on++; child(Object.assign({ file: x.f }, o), (m) => { out[x.k] = m; }).on('exit', () => { on--; if (!out[x.k]) out[x.k] = { err: 'stopped without an answer' }; fs.unlinkSync(x.f); next(); }); } if (!on && !wait.length && tabEnd) fin(); };
    let tabEnd = false; child(Object.assign({ store: {} }, o), (m) => { if (m.f && (!only.length || only.includes(m.k))) { wait.push(m); next(); } if (m.err) fail('the open tab: ' + m.err); }).on('exit', () => { tabEnd = true; next(); }); await end;

    for (const [k, what] of STEPS) {
      if (only.length ? !only.includes(k) : false) continue; const r = out[k]; if (r && r.stopped && SHOW && k === 'team') console.log('  can\'t be asked this way: ' + r.stopped.join(' ')); if (!r || r.err) { fail(k + ' (' + what + '): ' + ((r && r.err) || 'not reached')); continue; }
      const D = r.D, bads = [], may = []; if (/^(trade|second|slots|contracts|season)$/.test(k)) { if (!D.PLANT) fail(k + ': the value kept too long on purpose was not found'); } delete D.PLANT;
      for (const f in D) { const i = MAY.findIndex((m) => m[0].test(f) && (!m[1] || m[1].includes(k))); if (i < 0) bads.push(f); else { used[i] = 1; may.push(f); } }
      console.log((bads.length ? '✗ ' : '✓ ') + k + ': ' + what + '. ' + r.n + ' answers of ' + r.fns + ' functions' + (may.length ? ', may differ: ' + may.join(', ') : ''));
      bads.forEach((f) => { bad++; console.log('    ' + f + ' (' + D[f].n + ') ' + D[f].k + (SHOW || bads.length < 6 ? '\n      open  ' + D[f].open + '\n      fresh ' + D[f].fresh : '')); });
    }
    if (!only.length) MAY.forEach((m, i) => { if (!used[i]) console.log('  (nothing differs any more for ' + m[0] + ': take it out of MAY)'); });
  } catch (e) { fail(e.stack); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  console.log((bad ? '❌ ' + bad + ' answers outlive a change' : '✅ a tab left open says what a fresh start says') + ' (' + Math.round((Date.now() - T0) / 1000) + ' s)'); process.exit(bad ? 1 : 0);
})();
