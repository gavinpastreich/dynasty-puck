/* Dynasty Puck league server: the league clock, run by the server itself (staging prototype).
 *
 * The app's own league code (assets/js/fx-core.js, fx-off.js, engine.js ...) is loaded once into a sandbox with no
 * page, and the server calls it on a timer:
 *   due    every 30 s: waiver periods that ended, trade review windows that closed, offers with no answer in time
 *          (FX.runDue, the same function the app runs once a minute)
 *   rooms  every second while the auction or the prospect draft is running: lots whose clock ran out, a team whose
 *          time to nominate ran out, a pick at the buzzer or on auto-draft (the rooms' own tick)
 *   proxy  right after a manager's change to the auction: every team's standing max bids and targets answer (FX.auProxy;
 *          only the server knows them all, each app sees its own)
 *   clash  right after a trade is accepted: other open offers with the same players or picks close
 * notes(view, team) is a team's bell (FX.notes) on its own view of the league, for phone alerts.
 * Each run starts from a copy of the league, and what changed comes back as the same short list of operations a
 * manager's app sends (assets/js/fx-sync.js), which the server saves as a change by "clock". So the league keeps moving
 * with nobody online, and the apps stop running these clocks themselves (they are told by /api/doc: clock "server").
 * The data files are read again when they change (the nightly build), so the clock uses the same players as the site. */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');

const DATA = ['data/league.js', 'data/prospects.js', 'data/radar.js', 'data/draft.js',
  'data/nhlmoves.js'];   // NHL call-ups, send-downs and trades (nightly): the bell's roster-move notes
const CODE = ['assets/js/util.js', 'assets/js/engine.js', 'assets/js/ui.js', 'assets/js/pages-radar.js', 'assets/js/pages-draft.js',
  'assets/js/fx-core.js', 'assets/js/fx-trade.js', 'assets/js/fx-off.js', 'assets/js/fx-season.js', 'assets/js/fx-sync.js',
  'assets/js/fx-card.js',    // the bell (FX.notes), for phone alerts
  'assets/js/fx-score.js',   // the lineups locked at each weekly lock, and the week scored from the NHL game logs
  'assets/js/fx-roll.js'];   // a season started from the handover plays the schedule the commissioner saved for it
const PERSONAL = { n: 1, watch: 1, seen: 1, msgN: 1 };   // kept on each device, never part of the league (fx-net.js)
const strip = (d) => { const o = {}; Object.keys(d || {}).forEach((k) => { if (!PERSONAL[k]) o[k] = d[k]; }); return o; };

// opts.team / opts.commish: whom the sandbox acts as (the server: "clock", no team; tools/test/check_server.js also
// makes managers' apps this way)
function make(ROOT, opts) {
  opts = opts || {};
  let ctx = null, stamp = '', FX = null, SY = null, boots = 0;
  // the NHL game logs (data/gl/<NHL team>.js, nightly): the league's own scoring reads them (fx-score.js)
  const glFiles = () => { try { return fs.readdirSync(path.join(ROOT, 'data', 'gl')).filter((f) => /^[A-Z]{2,3}\.js$/.test(f)).sort().map((f) => 'data/gl/' + f); } catch (e) { return []; } };
  const stampNow = () => DATA.concat(glFiles(), CODE).map((f) => { try { return fs.statSync(path.join(ROOT, f)).mtimeMs; } catch (e) { return 0; } }).join(',');
  function boot() {
    const el = () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, setAttribute() {}, getAttribute() { return null; }, addEventListener() {}, removeEventListener() {}, appendChild() {}, insertAdjacentHTML() {}, querySelector() { return null; }, querySelectorAll() { return []; }, closest() { return null; }, contains() { return false; }, innerHTML: '', textContent: '' });
    const doc = Object.assign(el(), { body: el(), documentElement: el(), head: el(), createElement: el, getElementById() { return null; }, readyState: 'complete', hidden: true, title: '' });
    const c = { console, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, Date, Math, JSON, Intl,
      document: doc, navigator: { userAgent: 'league-server' }, location: { hash: '', href: 'http://league/', search: '', pathname: '/' },
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
      requestAnimationFrame: () => 0, performance: { now: () => Date.now() }, fetch: () => Promise.reject(new Error('no network in the clock')) };
    c.window = c; c.self = c; vm.createContext(c);
    DATA.forEach((f, i) => {
      const p = path.join(ROOT, f);
      if (!fs.existsSync(p)) { if (i === 0) throw new Error('missing ' + f + ' (run the data build)'); return; }
      vm.runInContext(fs.readFileSync(p, 'utf8'), c, { filename: f });
    });
    glFiles().forEach((f) => { try { vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), c, { filename: f }); } catch (e) { console.error('game log ' + f + ': ' + e.message); } });
    CODE.forEach((f) => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), c, { filename: f }));
    const DP = c.DP; DP.E.init();
    DP.state = DP.state || {}; DP.state.team = null; DP.render = () => {};
    DP.U.toast = () => {}; DP.U.store.set = () => true; DP.U.store.get = (k, d) => d;   // no page, no device storage
    FX = DP.FX; SY = DP.FXSYNC;
    FX.toast = () => {}; FX.rerender = () => {};
    // the server is a member of the league with no team: "clock". It runs the league's clocks (FX.clockHere) and no
    // AI managers (FX.shared() is true, so every team is a person)
    FX.net = { on: true, team: opts.team || 'clock', commish: !!opts.commish, srvClock: true, skew: 0 };
    FX.serverSide = !opts.team;
    if (typeof FX.auTick !== 'function' || typeof FX.drTick !== 'function' || typeof FX.runDue !== 'function') throw new Error('this version of the app has no clocks to run');
    ctx = c; boots++;
  }
  function ensure() { const s = stampNow(); if (!ctx || s !== stamp) { ctx = null; boot(); stamp = s; } }
  // one run on a copy of the league: what it did, in words, and the operations that make it so (null: nothing to do)
  // what: 'due' (waivers, review windows, offer expiry), 'rooms' (auction and draft clocks), 'proxy' (max bids answer a
  // new bid), 'clash' (ids: deals just accepted or done close every other open offer with one of their players or picks:
  // the manager who accepted can't see other teams' offers, so the server closes them)
  function run(doc, what, ids) {
    ensure();
    const before = strip(SY.clone(doc));
    FX._set(SY.clone(doc));
    let did = [];
    if (what === 'due') did = (FX.runDue(true) || []).slice();
    else if (what === 'clash') {
      let n = 0;
      (FX.st().trades || []).forEach((tr) => { if ((ids || []).indexOf(tr.id) >= 0 && FX.expireClashes) n += FX.expireClashes(tr); });
      if (n) did.push(n + ' open offer' + (n > 1 ? 's' : '') + ' closed (a player or pick went in another deal)');
    } else {
      if (doc.au && doc.au.run && FX.auProxy && FX.auProxy()) did.push('max bids answered');
      if (what === 'rooms' && doc.au && doc.au.run && FX.auTick()) did.push('auction room');
      if (what === 'rooms' && doc.dr && doc.dr.run && FX.drTick()) did.push('draft room');
    }
    if (!did.length) return null;
    if (FX.stampTrades) FX.stampTrades();   // when each trade it changed did so (the bell's times)
    const ops = SY.diff(before, strip(FX.st()));
    return ops.length ? { ops, did } : null;
  }
  // a team's notifications (the app's bell, FX.notes) on the league as that team's app sees it: the server sends the new
  // ones to the team's phone (server.js, phone alerts). The sandbox acts as that team for the call, then as the clock again.
  function notes(view, team, commish) {
    ensure();
    const was = FX.net;
    FX.net = Object.assign({}, was, { team, commish: !!commish });
    try {
      FX._set(SY.clone(view));
      return (FX.notes(team) || []).map((n) => ({ k: n.k, ic: n.ic || '', t: n.t || '', href: n.href || '', now: n.now ? 1 : 0, fyi: n.fyi ? 1 : 0 }));
    } finally { FX.net = was; }
  }
  return { run, notes, warm: ensure, app: () => { ensure(); return ctx.DP; }, strip, info: () => ({ boots, players: ctx ? ctx.DP.E.P.length : 0, built: ctx && ctx.DP.meta ? ctx.DP.meta.built : '' }) };
}
module.exports = { make };
