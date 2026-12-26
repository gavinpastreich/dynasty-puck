#!/usr/bin/env node
/* Dynasty Puck HQ opt-in alerts. Run every hour by .github/workflows/alerts.yml (GitHub Actions, no Claude involved).
 *  lock   - a few hours before every lineup lock: each team's Fantrax lineup check -> that team's ntfy topic
 *  daily  - once a day (after the nightly data refresh): roster moves, new injuries and line/PP moves -> team topics;
 *           trades -> league topic
 *  deadline - the day before the trade deadline: a reminder to every team topic and the league topic
 *  dates  - the day before one of the league's own dates (`dates` in config/league.json): to <prefix>-dates, for whoever added it
 *  weekly - Monday morning: writes tools/out/digest.{txt,html} + subject.txt for tools/alerts_email.py to email
 * Topics: <alerts.ntfyPrefix>-<team code letters> (e.g. dynastypuck-7q2-MM), the same with -lock at the end for whoever wants only the
 *           lineup and deadline reminders (Alerts page), and <prefix>-league.
 * Usage: node tools/alerts.js [--dry] [--force lock|daily|deadline|dates|weekly] [--now 2026-10-05T20:30:00Z] [--send]
 * It writes to every team's phone, so it sends only on GitHub or with --send; anywhere else it's a dry run. An argument it
 * doesn't know stops it (--help did a live run on Dec 23, 2026; only the day's message already being there kept it silent).
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'league.json'), 'utf8'));
const A = CFG.alerts || {};
const args = process.argv.slice(2), arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const FORCE = arg('--force'), NOW = arg('--now');
{ const odd = args.filter((a, i) => !['--dry', '--send', '--force', '--now'].includes(a) && !['--force', '--now'].includes(args[i - 1]));
  if (odd.length || (args.includes('--force') && !['lock', 'daily', 'deadline', 'dates', 'weekly'].includes(FORCE)) || (args.includes('--now') && isNaN(Date.parse(NOW)))) {
    console.error('Nothing was sent. node tools/alerts.js [--dry] [--force lock|daily|deadline|dates|weekly] [--now 2026-10-05T20:30:00Z] [--send]' + (odd.length ? '\nNot known: ' + odd.join(' ') : '')); process.exit(2);
  } }
const DRY = args.includes('--dry') || !(process.env.GITHUB_ACTIONS === 'true' || args.includes('--send'));

global.window = global; global.self = global;
for (const f of ['data/league.js', 'data/prospects.js', 'data/research.js', 'assets/js/util.js', 'assets/js/engine.js', 'assets/js/live.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
}
const DP = global.DP, E = DP.E, U = DP.U;
try { vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'data', 'depthlog.js'), 'utf8'), { filename: 'data/depthlog.js' }); } catch (e) { /* no line changes in the alerts */ }
try { vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'data', 'nhlmoves.js'), 'utf8'), { filename: 'data/nhlmoves.js' }); } catch (e) { /* no NHL roster moves in the alerts */ }
if (NOW) DP.nowOverride = NOW;
const SITE = A.siteUrl || '', PREFIX = A.ntfyPrefix || 'dynastypuck';
const topicOf = (code) => PREFIX + '-' + String(code).replace(/[^A-Za-z0-9]/g, ''), LOCK = '-lock';
const now = () => E.now();
const et = (d, o) => d.toLocaleString('en-US', Object.assign({ timeZone: 'America/New_York' }, o));
const lockLabel = (wi) => et(E.lockTime(wi), { weekday: 'short', hour: 'numeric', minute: '2-digit' }) + ' ET';
const weekLabel = (wi) => { const w = E.weeks[wi]; return w.po ? 'Playoffs round ' + w.po : 'Week ' + w.n; };
const tm = (c) => (c && E.teamName[c]) || c || 'the league';   // names, never the sheet's team codes
// what a move was: "South Philly Gravy added X (FA $1.00M)", "2028 R2 pick (Beginner's Luck): Beginner's Luck → Wags8210"
const what = (x) => x.type === 'add' ? `${tm(x.to)} added ${x.n} (${x.ct}${x.ct === 'MNR' ? '' : ' ' + m(x.sal / 1e6)})` : x.type === 'drop' ? `${tm(x.from)} dropped ${x.n}`
  : x.type === 'move' || x.type === 'pick' || x.type === 'cap' ? `${x.type === 'pick' ? x.n.replace(/\(([^)]+)\)$/, (a, c) => '(' + tm(c) + ')') : x.n}: ${tm(x.from)} → ${tm(x.to)}` : `${x.n} (${tm(x.to)}): now ${x.ct} ${m(x.sal / 1e6)}`;
// the moves as lines: a trade is one line, whole, not one for every player and pick in it
const pickText = (s) => s.replace(/\(([^)]+)\)$/, (a, c) => '(' + tm(c) + ')').replace(/^(\d{4} R\d)(?! pick)/, '$1 pick');
const tradeText = (tr) => 'Trade: ' + tr.teams.map((t) => tm(t) + ' got ' + (tr.moves.filter((x) => x.to === t).map((x) => x.kind === 'cap' ? m(x.amt) + ' of cap space' : x.kind === 'pick' ? pickText(x.label) : x.label).join(', ') || 'nothing listed')).join('; ');
const lines = (moves) => {
  const told = [], out = [];
  moves.forEach((x) => { const tr = E.tradeOf(x); if (!tr) out.push([x, what(x)]); else if (told.indexOf(tr) < 0) { told.push(tr); out.push([tr, tradeText(tr)]); } });
  return out;
};
// moves the site first had after `from` (a time): by the time they were seen, older entries without one by their day
const movesSince = (from) => (DP.league.moves || []).filter((x) => { const s = Date.parse(x.seen); return isNaN(s) ? x.d >= new Date(from).toISOString().slice(0, 10) : s > from; });
// The run that sent the last morning message, {at, sha}: a day's first from 11:00 UTC on (one a little earlier may have started
// late: better told twice than not at all) in which the sending worked. In season the live scoreboard starts these runs every
// hour, so that is nearly always one of its runs, not one of GitHub's timer (2026-12-22: sent at 11:15; the timer's first run was at
// 16:56, after two more data refreshes, and what was new in those was taken for told). Runs a person started say nothing.
// A run that missed one team counts as failed, but the others have their message from it and get no second one that day: the
// day's first run that sent anything counts then, as long as one of the day's runs got through to everybody.
async function toldBy(gh, ago) {
  const all = ((await gh(`workflows/alerts.yml/runs?status=completed&per_page=100&created=${ago(3)}..${ago(1)}`)).workflow_runs || [])
    .filter((x) => (x.event === 'schedule' || (x.actor || {}).type === 'Bot') && x.created_at.slice(0, 10) < ago(0) && x.created_at.slice(11, 16) >= '10:50' && x.created_at.slice(11, 13) < '22')
    .sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
  for (const day of [ago(1), ago(2), ago(3)]) {
    let first = null;
    for (const x of all.filter((y) => y.created_at.slice(0, 10) === day).slice(0, 6)) {
      const steps = [].concat(...((await gh(`runs/${x.id}/jobs`)).jobs || []).map((j) => j.steps || []));
      const did = steps.filter((t) => /^Push alerts/.test(t.name)).map((t) => t.conclusion);
      if (did.some((c) => c === 'success' || c === 'failure')) first = first || { at: x.created_at, sha: x.head_sha };
      if (did.includes('success')) return first;
    }
  }
  return null;
}
// What the last morning message was built from: the data files as they stood in the commit its run used. Everything that
// was in them has been told. (Injuries, lines and NHL roster moves carry a day but no time: by day alone each was in two
// messages running, and what a late chart dated two days back was in none.) A day without a run is made up by the next one.
// null = not known (a run by hand, GitHub not answering): then by day, as before.
async function lastDaily(d) {
  const read = (get) => {
    const o = {}; o.window = o; vm.createContext(o);
    ['league', 'depthlog', 'nhlmoves'].forEach((f) => { try { vm.runInContext(get(f), o, { filename: f + '.js' }); } catch (e) { if (f === 'league') throw e; } });
    return o.DP;
  };
  try {
    let old, day;
    if (process.env.DP_HAD) { day = path.basename(process.env.DP_HAD); old = read((f) => fs.readFileSync(path.join(process.env.DP_HAD, f + '.js'), 'utf8')); }   // for the checks
    else {
      const repo = process.env.GITHUB_REPOSITORY, tok = process.env.GH_TOKEN; if (!repo || NOW) return null;
      const ago = (n) => new Date(d - n * 864e5).toISOString().slice(0, 10);
      const gh = async (q) => {
        const r = await fetch(`https://api.github.com/repos/${repo}/actions/${q}`, { signal: AbortSignal.timeout(30000), headers: Object.assign({ Accept: 'application/vnd.github+json', 'User-Agent': 'DynastyPuckHQ' }, tok ? { Authorization: 'Bearer ' + tok } : {}) });
        if (!r.ok) throw new Error('GitHub: ' + r.status);
        return r.json();
      };
      const run = await toldBy(gh, ago), txt = {}; if (!run) return null;
      day = run.at.slice(0, 10);
      for (const f of ['league', 'depthlog', 'nhlmoves']) { const q = await fetch(`https://raw.githubusercontent.com/${repo}/${run.sha}/data/${f}.js`); if (q.ok) txt[f] = await q.text(); }
      old = read((f) => txt[f]); console.log(`last morning message: ${run.at}, built from ${run.sha.slice(0, 7)}`);
    }
    const S = (l, k) => new Set((l || []).map(k)), key = { move: (x) => [x.type, x.id || x.n, x.from, x.to, x.d].join('|'), inj: (p) => [p.id].concat(p.inj.slice(0, 3)).join('|'), line: (e) => [e.d, e.t, e.n, e.k, e.from, e.to].join('|'), nhl: (e) => e.slice(0, 6).join('|'), grad: (p) => p.id + '|' + p.cgp };
    const had = { move: S(old.league.moves, key.move), inj: S(old.players.filter((p) => p.inj), key.inj), line: S(old.depthLog && old.depthLog.events, key.line), nhl: S(old.nhlmoves && old.nhlmoves.ev, key.nhl), grad: S(old.players, key.grad) };
    const from = new Date(Date.parse(day + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
    return { isNew: (kind, x, on) => on >= from && !had[kind].has(key[kind](x)) };
  } catch (e) { console.log('last morning message not known (' + e.message + '): by day'); return null; }
}
const shortDay = (iso) => new Date(iso + 'T12:00:00Z').toLocaleString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
const m = (x) => '$' + (Math.round(x * 100) / 100).toFixed(2) + 'M';

let missed = 0;   // messages ntfy didn't take: the run counts as failed, and the next one sends them
/** A request to ntfy, tried three times (it answers 429 when a machine asks too much, and GitHub's machines are shared). Once
 * three have failed each of the rest gets one try: with ntfy hanging, 78 seconds a team took the job past its ten minutes, and a
 * run stopped for that counts as cancelled, which tools/run_watch.py doesn't count as failed. */
async function ask(url, opt) {
  let why = '';
  for (let i = 0, tries = missed > 2 ? 1 : 3; i < tries; i++) {
    if (i) await new Promise((f) => setTimeout(f, (process.env.DP_ALERT_WAIT ? +process.env.DP_ALERT_WAIT : 6000) * i));
    try {
      const r = await fetch(url, Object.assign({ signal: AbortSignal.timeout(20000) }, opt));
      if (r.ok) return r;
      why = 'HTTP ' + r.status; if (r.status !== 429 && r.status < 500) break;
    } catch (e) { why = e.message; }
  }
  throw new Error('ntfy: ' + why);
}
async function ntfy(topic, title, message, click, lock) {   // lock: also to the topic of those who want nothing but reminders
  if (DRY) { console.log(`[dry] ${topic}${lock ? ' + ' + LOCK : ''} | ${title}\n${message}\n`); return; }
  const post = async (to) => { const r = await ask('https://ntfy.sh/', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topic: to, title, message, click, tags: ['ice_hockey'] }) }); console.log(`sent ${to}: ${title} (${r.status})`); };
  try { await post(topic); }
  catch (e) { missed++; console.log(`  ! not sent to ${topic}: ${title} (${e.message})`); return; }   // the other teams still get theirs
  // after the team's own, which says whether a reminder went out (alreadySent): with ntfy down it costs no time, and a reminder that failed here isn't sent twice there
  if (lock) try { await post(topic + LOCK); } catch (e) { console.log(`  ! not sent to ${topic + LOCK}: ${title} (${e.message})`); }
}
// dedupe without keeping state: ask ntfy whether a message with this title went to the topic recently. null = it can't be asked:
// news waits for the next run then (missed), a lock reminder goes out all the same (twice is better than never)
async function alreadySent(topic, title, since) {
  if (DRY) return false;
  try {
    const r = await ask(`https://ntfy.sh/${topic}/json?poll=1&since=${since || '24h'}`);
    return (await r.text()).split('\n').filter(Boolean).some((l) => { try { return JSON.parse(l).title === title; } catch (e) { return false; } });
  } catch (e) { missed++; console.log(`  ! ${topic}: can't see what was sent (${e.message})`); return null; }
}

async function syncFantrax(period) { // same live overlay the website applies on load; true when Fantrax answered
  const FX = DP.league.fantrax; if (!FX) return false;
  if (!process.env.FANTRAX_API_KEY) { console.log('Fantrax: no API key, using the nightly data'); return false; }   // it refuses anyone without one
  try {
    // Fantrax needs an API key since Dec 16, 2026 (tools/fantrax_api.py); without one it refuses and DP.live.apply throws
    const key = process.env.FANTRAX_API_KEY || '', kp = process.env.FANTRAX_KEY_PARAM || 'apiKey', kh = process.env.FANTRAX_KEY_HEADER || 'X-API-Key';
    const r = await fetch(`https://www.fantrax.com/fxea/general/getTeamRosters?leagueId=${FX.id}&period=${period}` + (key ? `&${kp}=${encodeURIComponent(key)}` : ''), { signal: AbortSignal.timeout(40000), headers: Object.assign({ 'User-Agent': 'DynastyPuckHQ/1.0 (lineup alerts; github.com/gavinpastreich/dynasty-puck)', Accept: 'application/json' }, key ? { [kh]: key } : {}) });
    const res = DP.live.apply(await r.json());
    if (res.changes.length) E.init();
    console.log(`Fantrax: ${res.changes.length} roster changes, ${res.slots} lineup-slot changes since the nightly build`);
    return true;
  } catch (e) { console.log('Fantrax sync failed, using the nightly data:', e.message); return false; }
}
// the lineups here are Fantrax's as of the last snapshot; when that is more than a day behind the build (no API key,
// Fantrax down) and the live read failed too, a lineup check would judge an old lineup: say so instead (U.fxStale)
const lineupsStale = (synced) => !synced && U.fxStale();

// ------------------------------------------------------------------ lineup-lock reminders
function lockMessage(team, wi, stale) {
  if (stale) return { title: `${weekLabel(wi)} locks ${lockLabel(wi)}`, message: `Set your 12 F / 6 D / 2 G in Fantrax before the lock. The site's Fantrax data is from ${U.fxText()} (Fantrax hasn't answered since), so it can't check the lineup you've set this time.` };
  const c = DP.lineupChk(team, wi), lines = [];
  if (!c) return { title: `${weekLabel(wi)} locks ${lockLabel(wi)}`, message: 'No lineup set in Fantrax yet. Set your 12 F / 6 D / 2 G before puck drop.' };
  const gap = c.eOpt - c.eSet, d = c.eSet.toFixed(1) === c.eOpt.toFixed(1) ? 2 : 1;   // ("projects 7.6 (optimal 7.6)" and a change to make)
  lines.push((c.opp ? `vs ${E.teamName[c.opp]} · ` : '') + `your Fantrax lineup projects ${c.eSet.toFixed(d)} of 15 cats` + (gap >= 0.05 ? ` (optimal ${c.eOpt.toFixed(d)}).` : ', and no change is worth making. ✓'));
  // where he is now, and that he is on the injury list (a day-to-day player counts as healthy until the lock: "Start: Zach
  // Hyman (IR)" didn't say he was still listed)
  const slot = (p) => { const x = [p.fs && p.fs !== 'A' ? DP.SLOT_NAME[p.fs] + (p.fs === 'IR' ? ' slot' : '') : '', p.inj ? p.inj[0] + ': check the news' : ''].filter(Boolean); return x.length ? ` (${x.join(', ')})` : ''; };
  const shape = DP.lineupShape(team); if (shape) lines.push(`It doesn't fit its spots: ${shape}. Set it again before the lock.`);
  if (c.start.length) lines.push('Start: ' + c.start.map((x) => x.p.n + slot(x.p)).join(', ') + '.');
  if (c.sit.length) lines.push('Sit: ' + c.sit.map((x) => x.p.n).join(', ') + '.');
  const idle = c.hurt.concat(c.dead).filter((p, i, a) => a.indexOf(p) === i && !c.sit.some((x) => x.p === p));
  if (idle.length) lines.push('Active but not expected to play: ' + idle.map((p) => p.n + (p.inj ? ` (${p.inj[0]})` : '')).join(', ') + '.');
  // the players who have to leave Active + Bench for the ones brought in, cheapest way first (DP.roomText says it on the site):
  // "Start: Tippett (IR)" was a change Fantrax refuses with 23 of 23 on the roster
  const dead = (p) => { const v = E.deadCap(p).filter((d) => d > 0); return v.length ? ` ($${E.sum(v).toFixed(2)}M dead cap${v.length > 1 ? ` over ${v.length} seasons` : ''})` : ''; };   // what the drop costs, as on the Team Hub
  if (c.room) lines.push(`Making room (${c.room.lim} at most on Active + Bench): ` + c.room.moves.map((x) => (x.how === 'IR' ? `move ${x.p.n} to IR` : x.how === 'minors' ? `move ${x.p.n} to a Minors slot` : `drop ${x.p.n}${dead(x.p)}`))
    .concat(c.room.short ? `${c.room.short} more ${c.room.short > 1 ? 'have' : 'has'} to go, with no free way to do it` : []).join(', ') + '.');   // (everybody else starts, or has graduated)
  if (c.gradRisk && c.gradRisk.length) lines.push('Graduation watch: ' + c.gradRisk.map((x) => `${x.p.n} ${x.g.cgp}/${x.g.thr} GP`).join(', ') + '. A player on the active roster when he graduates can\'t go back to the minors.');
  if (c.irCap) lines.push(`Moving the suggested starters up from IR or the minors adds $${c.irCap.sal.toFixed(2)}M back to your cap (space after: $${c.irCap.space.toFixed(2)}M${c.irCap.space < 0 ? ', does not fit' : ''}).`);
  if (c.gFailSet > 0.12) lines.push(`Goalie minimum: ${Math.round(c.gFailSet * 100)}% chance of fewer than ${E.RULES.goalieMinGP} goalie GP.`);
  return { title: `${weekLabel(wi)} locks ${lockLabel(wi)}`, message: lines.join('\n') };
}
async function doLock() {
  const wi = E.lockWeek(); if (wi === null) return;
  // GitHub starts this job hours apart (not hourly), so the reminder goes out on the first run inside the window
  // instead of at an exact hour: the configured lead time, stretched to 8 hours so a run always lands in it. A second
  // "last call" goes out in the final 90 minutes only to teams whose lineup still has something to fix.
  const hrs = (E.lockTime(wi) - now()) / 36e5, H = Math.max(A.lockReminderHours || 3, 8);   // (pages-alerts.js says these hours)
  if (FORCE !== 'lock' && !(hrs <= H && hrs > 0.05)) return;
  const stale = lineupsStale(await syncFantrax(wi + 1));
  const last = hrs <= 1.5 && !stale;   // no "last call" built on an old lineup
  for (const t of E.teams.filter((x) => !E.poOut(x))) {   // a team out of the playoffs has no lineup left to set
    const msg = lockMessage(t, wi, stale), topic = topicOf(t);
    if (FORCE !== 'lock' && !await alreadySent(topic, msg.title, '12h')) { await ntfy(topic, msg.title, msg.message, SITE + '#/team/' + encodeURIComponent(t), 1); continue; }
    if (FORCE === 'lock') { await ntfy(topic, msg.title, msg.message, SITE + '#/team/' + encodeURIComponent(t), 1); continue; }
    const c = DP.lineupChk(t, wi), fix = c && (c.eOpt - c.eSet >= 0.3 || c.hurt.length || c.dead.length || c.gFailSet > 0.25 || DP.lineupShape(t));
    const t2 = 'Last call: ' + msg.title;
    if (last && fix && !await alreadySent(topic, t2, '12h')) await ntfy(topic, t2, msg.message, SITE + '#/team/' + encodeURIComponent(t), 1);
  }
}

// ------------------------------------------------------------------ daily news
async function doDaily() {
  const d = now(), hourUTC = d.getUTCHours();
  // once a day, on the first run from 11:00 UTC (after the nightly refresh) to 22:00 UTC; ntfy remembers 12 hours of
  // messages, which is what stops a second send
  if (FORCE !== 'daily' && !(hourUTC >= 11 && hourUTC < 22)) return;
  const today = d.toISOString().slice(0, 10), yday = new Date(d - 864e5).toISOString().slice(0, 10);
  // what yesterday's message couldn't have: it goes out from 11:00 UTC on, after the 10:17 UTC refresh (by day alone, every
  // move was in two messages running)
  const had = await lastDaily(d), fresh = (kind, x, on) => (had ? had.isNew(kind, x, on) : on >= yday) && on <= today;
  const moves = had ? (DP.league.moves || []).filter((x) => had.isNew('move', x, x.d)) : movesSince(Date.parse(yday + 'T10:45:00Z'));
  const title = 'Dynasty Puck update ' + et(d, { month: 'short', day: 'numeric' });
  for (const t of E.teams) {
    const list = lines(moves.filter((x) => x.from === t || x.to === t)).map((y) => y[1] + (U.moveSpan(y[0]) ? ` (some time ${U.moveDate(y[0])})` : ''));
    E.rosters[t].filter((p) => p.inj && p.r && fresh('inj', p, p.inj[3])).forEach((p) => list.push(`Injury: ${p.n} ${p.inj[0]}${p.inj[1] ? ' (' + p.inj[1] + ')' : ''}${p.inj[2] && !(p.inj[0] === 'DTD' && p.inj[2] === 'Day-to-day') ? ', ' + p.inj[2] : ''}`));
    // line and power-play moves for this roster since yesterday (Daily Faceoff depth charts, data/depthlog.js)
    const kind = { line: 'line', pp: 'power play', g: 'net' };
    // (one line per player and kind: where he was and where he is now, not every step in between)
    const net = {}, rank = (x) => (/\d/.test(x || '') ? +x.replace(/\D/g, '') : 99);
    ((DP.depthLog && DP.depthLog.events) || []).filter((ev) => fresh('line', ev, ev.d) && (DP.lineWho(ev.n, ev.t, ev) || {}).gm === t)
      .forEach((ev) => { const k = ev.n + '|' + ev.k; if (net[k]) net[k].to = ev.to; else net[k] = Object.assign({}, ev); });
    Object.values(net).filter((ev) => (ev.from || '') !== (ev.to || '')).forEach((ev) => list.push(`${rank(ev.to) < rank(ev.from) ? 'Up' : 'Down'}: ${ev.n} ${kind[ev.k] || ev.k} ${ev.from || 'out'} → ${ev.to || 'out'}`));
    // NHL roster moves for this roster since yesterday (data/nhlmoves.js): called up, sent down, traded or claimed
    ((DP.nhlmoves && DP.nhlmoves.ev) || []).filter((mv) => fresh('nhl', mv, mv[0]) && E.rosters[t].some((p) => p.id === mv[6]))
      .forEach((mv) => list.push(mv[4] && mv[5] ? `NHL: ${mv[2]} ${mv[4]} → ${mv[5]} (traded or claimed)` : mv[5] ? `NHL: ${mv[2]} added to ${mv[5]}'s roster (called up, claimed or signed)` : `NHL: ${mv[2]} off ${mv[4]}'s roster (sent down, waived or released)`));
    E.rosters[t].filter((p) => p.ct === 'MNR').forEach((p) => {
      const g = E.graduation(p);
      // news when he has played since the last message. (It went out every morning, also for somebody who had stopped playing: two
      // teams would have had the same line on their phones each day from April to October)
      if (g.status !== 'graduated' && g.need > 0 && g.need <= 3 && (had ? had.isNew('grad', p, today) : !E.seasonOver())) list.push(`Graduation watch: ${p.n} is ${g.need} NHL GP from ${g.thr}.`);
    });
    if (!list.length) continue;
    const topic = topicOf(t);
    if (FORCE !== 'daily' && await alreadySent(topic, title, '12h') !== false) continue;
    await ntfy(topic, title, list.join('\n'), SITE + '#/team/' + encodeURIComponent(t));
  }
  const trades = moves.filter((x) => x.type === 'move' || x.type === 'pick' || x.type === 'cap');
  if (trades.length) {
    const topic = topicOf('league');
    if (FORCE === 'daily' || await alreadySent(topic, title, '12h') === false) await ntfy(topic, title, lines(trades).map((y) => y[1]).join('\n'), SITE + '#/history');
  }
  console.log('daily done', today);
}

// ------------------------------------------------------------------ trade-deadline reminder (the day before)
async function doDeadline() {
  const dl = E.RULES.tradeDeadline ? new Date(E.RULES.tradeDeadline) : null;
  if (!dl || isNaN(dl)) return;
  const hrs = (dl - now()) / 36e5;
  if (FORCE !== 'deadline' && !(hrs <= 24 && hrs > 13)) return;   // first run in the 11 hours after "one day to go"
  const title = 'Trade deadline: ' + E.deadlineText();   // no "tomorrow": the first run in the window is nearly always on the day itself
  const msg = 'After that, no trades until the offseason. Players you hold from the deadline until they become free agents get the ' +
    Math.round((E.RULES.htdPct || 0.1) * 100) + '% hometown discount at the auction. Trade Finder and Trade Machine: ' + SITE + '#/finder';
  for (const t of E.teams.concat(['league'])) {
    const topic = topicOf(t);
    if (FORCE !== 'deadline' && await alreadySent(topic, title, '12h') !== false) continue;
    await ntfy(topic, title, msg, SITE + '#/finder', t !== 'league');
  }
}

// ------------------------------------------------------------------ the league's own dates (the day before)
// To a topic of its own (the Alerts page gives it once there is a date): who hasn't added it gets nothing. On the first run
// from 9 AM to 8 PM Eastern on the day before: ntfy remembers 12 hours of messages, so a longer day would send it a second time at night
async function doDates() {
  const ymd = (d) => d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), next = ymd(new Date(+now() + 864e5)), L = (DP.meta.dates || []).filter((x) => x.date > ymd(now()));
  const h = +et(now(), { hour: 'numeric', hourCycle: 'h23' }); if (FORCE !== 'dates' && (h < 9 || h > 19)) return;
  for (const x of L.filter((y) => y.date === (FORCE === 'dates' ? L[0].date : next))) {
    const day = x.at ? et(new Date(x.at), { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET' : shortDay(x.date), topic = PREFIX + '-dates', title = `${x.name}: ${day}`;
    if (FORCE !== 'dates' && await alreadySent(topic, title, '12h') !== false) continue;
    await ntfy(topic, title, (x.date === next ? 'Tomorrow. ' : '') + (x.note ? x.note.replace(/([^.!?])$/, '$1.') + ' ' : '') + 'All the league\'s dates: ' + SITE + '#/calendar?at=league-dates', SITE + '#/calendar?at=league-dates');
  }
}

// ------------------------------------------------------------------ weekly digest (emailed by tools/alerts_email.py)
async function doWeekly() {
  const d = now(), day = et(d, { weekday: 'long' }), hour = +et(d, { hour: 'numeric', hour12: false });
  // the first run on digest day from the configured hour on, as long as the week it previews hasn't locked yet
  // (tools/alerts_email.py checks the mailbox's Sent folder so the same digest never goes out twice)
  if (FORCE !== 'weekly' && !(day === (A.weeklyDigestDay || 'Monday') && hour >= (A.weeklyDigestHourET || 9))) return;
  const wi = E.lockWeek(); if (wi === null) return;
  if (FORCE !== 'weekly' && (E.lockTime(wi) - d) / 36e5 > 40) return;   // this week already locked: nothing to preview today
  require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
  require('fs').writeFileSync(require('path').join(__dirname, 'out', 'exact.txt'), hour === (A.weeklyDigestHourET || 9) ? 'yes' : 'no');
  await syncFantrax(wi + 1);
  const w = E.weeks[wi], txt = [], html = [];
  const H = (s) => html.push(s), T = (s) => txt.push(s), esc = U.esc;
  const subject = `Dynasty Puck: ${weekLabel(wi)} preview (locks ${lockLabel(wi)})`;
  H(`<div style="font-family:system-ui,Segoe UI,Arial,sans-serif;max-width:640px;margin:auto;color:#1f2328">`);
  H(`<h2 style="margin:0 0 4px">🏒 Dynasty Puck: ${esc(weekLabel(wi))}</h2><p style="color:#59636e;margin:0 0 14px">${esc(shortDay(w.start))} to ${esc(shortDay(w.end))} · lineups lock ${esc(lockLabel(wi))} · <a href="${SITE}">open Dynasty Puck HQ</a></p>`);
  T(subject, ''); T(SITE, '');
  const act = E.actual();
  if (act && !act.odd) {
    const st = act.list.slice().sort((a, b) => (b.W + b.T / 2) / Math.max(1, b.W + b.L + b.T) - (a.W + a.T / 2) / Math.max(1, a.W + a.L + a.T));
    H('<h3>Standings</h3><table cellpadding="4" style="border-collapse:collapse;font-size:14px">' + st.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(E.teamName[r.t])}</td><td style="text-align:right">${r.W}-${r.L}-${r.T}</td></tr>`).join('') + '</table>');
    T('STANDINGS'); st.forEach((r, i) => T(`${i + 1}. ${E.teamName[r.t]} ${r.W}-${r.L}-${r.T}`)); T('');
  }
  const weekGames = E.weekGames(w.n);   // a playoff week: the bracket's pairs (none until they are settled)
  if (weekGames.length) {
    const by = `Win chances with the lineups ${U.fxStale() ? 'last seen in Fantrax (' + U.fxText() + ')' : 'set in Fantrax now'}. The site's preview uses each team's best lineup.`;
    H(`<h3>This week's matchups</h3><p style="color:#59636e;margin:0">${esc(by)}</p><ul style="padding-left:18px">`); T('MATCHUPS'); T(by);
    weekGames.forEach((g, gi) => {
      const opt = (t) => { const s = E.setLineupIds(t); return E.teamWeek(E.rosters[t], wi, s ? { only: s, injuries: true } : { injuries: true }); };
      const mc = E.simWeek(opt(g[1]), opt(g[2]), 3000, w.n * 97 + gi);
      const fav = mc.win >= mc.loss ? g[1] : g[2], p = Math.max(mc.win, mc.loss);
      const line = `${E.teamName[g[1]]} ${w.po ? 'vs' : 'at'} ${E.teamName[g[2]]}: ${Math.abs(mc.win - mc.loss) < 0.1 ? 'coin flip' : E.teamName[fav] + ' ' + Math.round(p * 100) + '%'}`;   // (as the preview on the site: 61% was a favorite there, a coin flip here)
      H(`<li>${esc(line)}</li>`); T('- ' + line);
    });
    H('</ul>'); T('');
  }
  // lineups as set in Fantrax: only when the site's copy is current (the digest goes out before the live read)
  const watch = U.fxStale() ? [] : E.teams.filter((t) => !E.poOut(t)).map((t) => ({ t, c: DP.lineupChk(t, wi) })).filter((x) => x.c && x.c.eOpt - x.c.eSet >= 0.1);
  if (watch.length) {
    H('<h3>Lineup watch</h3><p style="color:#59636e;margin:0">Lineups as set in Fantrax right now vs the best possible lineup.</p><ul style="padding-left:18px">'); T('LINEUP WATCH');
    watch.sort((a, b) => (b.c.eOpt - b.c.eSet) - (a.c.eOpt - a.c.eSet)).forEach((x) => {
      const line = `${E.teamName[x.t]}: ${DP.lineupGain(x.c).toFixed(2)} cats on the table. Start ${x.c.start.slice(0, 3).map((y) => y.p.n + (y.p.inj ? ` (${y.p.inj[0]})` : '')).join(', ')}`;
      H(`<li>${esc(line)}</li>`); T('- ' + line);
    });
    H('</ul>'); T('');
  } else if (U.fxStale()) {
    const why = `Lineup watch is off this week: the site's Fantrax data is from ${U.fxText()} (Fantrax hasn't answered since), so it can't see the lineups you've set.`;
    H(`<h3>Lineup watch</h3><p style="color:#59636e;margin:0">${esc(why)}</p>`); T('LINEUP WATCH\n' + why + '\n');
  }
  const grads = E.P.filter((p) => p.gm && p.ct === 'MNR').map((p) => [p, E.graduation(p)]).filter((x) => x[1].week !== null && x[1].week <= wi + 1 && x[1].status !== 'graduated');
  if (grads.length) {
    H('<h3>Graduation watch</h3><ul style="padding-left:18px">' + grads.map((x) => `<li>${esc(x[0].n)} (${esc(tm(x[0].gm))}): ${x[1].cgp}/${x[1].thr} NHL GP</li>`).join('') + '</ul>');
    T('GRADUATION WATCH'); grads.forEach((x) => T(`- ${x[0].n} (${tm(x[0].gm)}): ${x[1].cgp}/${x[1].thr} NHL GP`)); T('');
  }
  // since last week's email (it goes out from 9 AM ET on: a move in the Monday morning refresh was in both)
  const mv = lines(movesSince(Date.parse(new Date(d - 7 * 864e5).toISOString().slice(0, 10) + 'T10:45:00Z')));
  if (mv.length) {
    H('<h3>Roster moves this week</h3><ul style="padding-left:18px">' + mv.map((y) => `<li>${esc(U.moveDate(y[0]))}: ${esc(y[1])}</li>`).join('') + '</ul>');
    T('ROSTER MOVES'); mv.forEach((y) => T(`- ${U.moveDate(y[0])}: ${y[1]}`)); T('');
  }
  const unsub = A.emailAddress ? `mailto:${A.emailAddress}?subject=${encodeURIComponent('Dynasty Puck HQ: unsubscribe')}` : SITE + '#/alerts';
  H(`<p style="color:#818b98;font-size:12px;margin-top:20px">Projections are model estimates. You get this because you signed up on Dynasty Puck HQ. <a href="${unsub}">Unsubscribe</a> (or reply with "unsubscribe").</p></div>`);
  T('Projections are model estimates. To unsubscribe, reply with "unsubscribe".');
  const out = path.join(ROOT, 'tools', 'out');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'digest.html'), html.join('\n'));
  fs.writeFileSync(path.join(out, 'digest.txt'), txt.join('\n'));
  fs.writeFileSync(path.join(out, 'subject.txt'), subject);
  console.log('weekly digest written:', subject);
}

(async () => {
  E.init();
  const which = FORCE ? [FORCE] : ['lock', 'daily', 'deadline', 'dates', 'weekly'];
  for (const k of which) {
    try { await ({ lock: doLock, daily: doDaily, deadline: doDeadline, dates: doDates, weekly: doWeekly })[k](); } catch (e) { console.error(k, 'failed:', e); process.exitCode = 1; }
  }
  if (missed) { console.log(missed + ' request' + (missed > 1 ? 's' : '') + ' ntfy didn\'t answer: the next run sends what is missing'); process.exitCode = 1; }
})();
