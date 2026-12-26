#!/usr/bin/env node
/* The league's own alerts (tools/alerts.js): every message written out, none sent (--dry), read like a manager would.
   Every kind on ordinary days, the deadline's eve, a league date's eve, a playoff week and with old Fantrax lineups: no team codes, no bare
   dates, no undefined, nobody told twice about one player, and every address opens a page.   node tools/test/check_alerts.js */
'use strict';
const cp = require('child_process'), fs = require('fs'), path = require('path'), vm = require('vm'), ROOT = path.join(__dirname, '..', '..');
let n = 0, bad = 0; const ok = (c, m, more) => { n++; if (!c) { bad++; console.log('  ✗ ' + m + (more ? ': ' + JSON.stringify(more).slice(0, 400) : '')); } };
global.window = global; for (const f of ['data/league.js', 'assets/js/util.js', 'assets/js/engine.js']) vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
const E = DP.E; E.init(); const codes = E.teams.filter((t) => E.teamName[t] !== t && t.length > 2), ISO = /\b20\d\d-\d\d-\d\d\b/, Y = E.Y0;
const all = fs.readdirSync(path.join(ROOT, 'assets/js')).filter((f) => /\.js$/.test(f)).map((f) => fs.readFileSync(path.join(ROOT, 'assets/js', f), 'utf8')).join('\n');
const isPage = (r) => new RegExp('(DP\\.pages|\\bP)(\\.' + r + "|\\['" + r + "'\\])\\s*=").test(all) || new RegExp("^\\s*'?" + r + "'?:", 'm').test((/DP\.MOVED = \{([^]*?)\n\s*\};/.exec(all) || ['', ''])[1]);   // there, or forwarded
const run = (k, now) => cp.spawnSync(process.execPath, [path.join(ROOT, 'tools/alerts.js'), '--dry', '--force', k].concat(now ? ['--now', now] : []), { encoding: 'utf8', env: Object.assign({}, process.env, { FANTRAX_API_KEY: '' }) });
const read = (what, t) => {
  const hit = codes.filter((c) => new RegExp('(^|[\\s(])' + c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[\\s):,])', 'm').test(t)); ok(!hit.length, what + ': team codes instead of names', hit);
  ok(!ISO.test(t), what + ': a bare date', (ISO.exec(t) || [])[0]); ok(!/undefined|NaN|null|\[object|needs a key/.test(t), what + ': something odd', (/.{0,40}(undefined|NaN|null|\[object|needs a key).{0,40}/.exec(t) || [])[0]);
};
const poWeek = E.weeks.find((w) => w.po), times = [null, (Y + 1) + '-01-28T15:00:00Z', (Y + 1) + '-02-20T15:00:00Z'].concat(poWeek ? [new Date(new Date(poWeek.start + 'T15:00:00Z') - 864e5).toISOString()] : []);
let msgs = 0;
for (const now of times) for (const k of ['lock', 'daily', 'deadline', 'weekly']) {
  const r = run(k, now), at = k + (now ? ' ' + now.slice(0, 10) : ''); ok(r.status === 0 && !/failed:/.test(r.stderr), at + ': stopped with an error', r.stderr.slice(-300));
  r.stdout.replace(/^(daily done|Fantrax|weekly digest).*$/gm, '').split('[dry] ').slice(1).forEach((x) => {
    const L = x.trim().split('\n'), topic = L[0].split(' | ')[0]; msgs++; read(at + ', ' + topic, L[0].split(' | ').slice(1).join(' ') + '\n' + L.slice(1).join('\n')); ok(L.length > 1 && x.length < 4000, at + ': empty or too long for one notification', x.slice(0, 120));
    const who = L.map((l) => /^(?:Up|Down): (.+) (line|power play|net) /.exec(l)).filter(Boolean).map((m) => m[1] + m[2]); ok(new Set(who).size === who.length, at + ', ' + topic + ': one player twice', who);
  });
  if (k === 'weekly' && fs.existsSync(path.join(ROOT, 'tools/out/digest.txt'))) { read(at + ' email', fs.readFileSync(path.join(ROOT, 'tools/out/digest.txt'), 'utf8').replace(/https?:\S+/g, '')); read(at + ' email (html)', fs.readFileSync(path.join(ROOT, 'tools/out/digest.html'), 'utf8').replace(/<[^>]+>/g, ' ')); }
}
// the lock message names the players who have to leave Active + Bench for the ones it brings in (it said only "Start: Tippett (IR)")
{ const r = run('lock'), M = r.stdout.split('[dry] ').slice(1), wi = E.lockWeek(); let n = 0;
  if (wi !== null) E.teams.forEach((t) => { const c = DP.lineupChk(t, wi), m = M.find((x) => x.split(' ')[0].endsWith('-' + t.replace(/[^A-Za-z0-9]/g, ''))); ok(m || E.poOut(t), t + ': no lock message'); if (!c || !m || /doesn't|can't check/.test(m)) return; if (c.room) n++;
    ok(c.room ? /Making room/.test(m) && c.room.moves.every((x) => m.split('Making room')[1].includes(x.p.n)) : !/Making room/.test(m), t + ': the lock message says who has to go');
    if (c.room) c.room.moves.filter((x) => x.how !== 'IR' && x.how !== 'minors').forEach((x) => { const v = E.deadCap(x.p).filter((d) => d > 0); ok(!v.length || m.includes(`drop ${x.p.n} ($${E.sum(v).toFixed(2)}M dead cap`), t + ': dropping ' + x.p.n + ' costs dead cap, the message says how much', m.slice(-300)); }); });
  console.log('     lock messages with somebody who has to go: ' + n); }
// a change to make never stands beside two equal numbers ("projects 7.6 of 15 cats (optimal 7.6)"), a player to start who is on the
// injury list is named as such, and the email calls a matchup a coin flip where the site's preview would (61% was one)
{ const r = run('lock'), M = r.stdout.split('[dry] ').slice(1), wi = E.lockWeek();
  if (wi !== null) E.teams.forEach((t) => { const m = M.find((x) => x.split(' ')[0].endsWith('-' + t.replace(/[^A-Za-z0-9]/g, ''))) || '', x = /projects ([\d.]+) of 15 cats \(optimal ([\d.]+)\)/.exec(m), c = E.lineupCheck(t, wi);
    ok(!x || x[1] !== x[2], t + ': the best lineup shown as better than the one set', x && x[0]); if (c && /^Start: /m.test(m)) c.start.filter((y) => y.p.inj).forEach((y) => ok(new RegExp(y.p.n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\([^)]*' + y.p.inj[0]).test(m), t + ': ' + y.p.n + ' is to start and ' + y.p.inj[0] + ', the message says so', m.slice(0, 300))); });
  // ... nor in the sample on the Alerts page, which is that message shortened
  DP.ui = DP.ui || {}; DP.lockText = DP.lockText || (() => ''); DP.SLOT_NAME = DP.SLOT_NAME || {}; vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'assets/js/pages-alerts.js'), 'utf8'), { filename: 'assets/js/pages-alerts.js' });
  if (wi !== null) E.teams.forEach((t) => { const m = M.find((x) => x.split(' ')[0].endsWith('-' + t.replace(/[^A-Za-z0-9]/g, ''))) || '', L = (s) => (/^.*your Fantrax lineup projects .*$/m.exec(s) || [''])[0]; if (L(m)) ok(L(DP.lockSample(t, wi)) === L(m), t + ': the sample on the Alerts page has the message\'s numbers', [L(DP.lockSample(t, wi)), L(m)]); });
  run('weekly'); const d = fs.readFileSync(path.join(ROOT, 'tools/out/digest.txt'), 'utf8'), g = [...d.matchAll(/^- .+ (?:at|vs) .+: (coin flip|.+ (\d+)%)$/gm)];
  if (/^MATCHUPS$/m.test(d)) ok(g.length > 0 && /Win chances with the lineups/.test(d) && g.every((x) => !x[2] || +x[2] >= 50), 'the email says whose lineups its win chances are for', g.map((x) => x[0]));
  ok(!/p < 0\.6 \? 'coin flip'/.test(fs.readFileSync(path.join(ROOT, 'tools/alerts.js'), 'utf8')), 'the email: a coin flip is a gap under 10 points, as in the preview'); }
// ... and when nobody can go for free (the whole bench has graduated), how many it is about: it ended in "on Active + Bench): ."
// (with rosters read tonight: with Fantrax silent for a day the message is another one, and this failed on December 21, 2026)
{ const d = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dp-room-')), w = {}, L = E.RULES.lineup; w.window = w; vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'data/league.js'), 'utf8'), w); const D = w.DP, t = E.teams[0];
  ['tools', 'data'].forEach((f) => fs.mkdirSync(path.join(d, f))); ['assets', 'config', 'data/prospects.js', 'data/research.js'].forEach((f) => fs.symlinkSync(path.join(ROOT, f), path.join(d, f))); fs.copyFileSync(path.join(ROOT, 'tools/alerts.js'), path.join(d, 'tools/alerts.js'));
  D.players.forEach((p) => { if (p.gm === t && (p.fs === 'A' || p.fs === 'R')) { p.ct = 'MNR'; p.cgp = 500; p.inj = null; } }); D.league.fantrax = Object.assign({}, D.league.fantrax, { fetched: D.meta.built + 'Z', roster: Object.assign({}, D.league.fantrax.roster, { maxTotalPlayers: L.F + L.D + L.G - 1 }) });
  fs.writeFileSync(path.join(d, 'data/league.js'), 'window.DP=window.DP||{};' + Object.keys(D).map((k) => 'DP.' + k + '=' + JSON.stringify(D[k]) + ';').join('\n'));
  if (E.lockWeek() !== null) { const r = cp.spawnSync(process.execPath, [path.join(d, 'tools/alerts.js'), '--dry', '--force', 'lock'], { encoding: 'utf8', env: Object.assign({}, process.env, { FANTRAX_API_KEY: '' }) }), l = (/Making room.*/.exec(r.stdout.split('[dry] ')[1]) || [''])[0];
    ok(/: \d+ more ha(s|ve) to go, with no free way to do it\.$/.test(l), 'nobody can leave for free: the message says how many have to', l || r.stdout.slice(0, 200) + r.stderr.slice(-200)); }
  fs.rmSync(d, { recursive: true }); }
// the league's own dates: the day before from 9 AM to 8 PM Eastern (within the 12 hours ntfy remembers), one message, only to the topic of whoever asked for them; the days around it nothing
{ const d = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dp-dates-')), src = fs.readFileSync(path.join(ROOT, 'data/league.js'), 'utf8'), D = [{ date: (Y + 1) + '-06-15', name: 'Contract calls due', note: 'Send them to the group chat' }, { date: (Y + 1) + '-07-10', at: (Y + 1) + '-07-10T19:00:00-04:00', name: 'Rookie draft' }];
  ['tools', 'data'].forEach((f) => fs.mkdirSync(path.join(d, f))); ['assets', 'config', 'data/prospects.js', 'data/research.js'].forEach((f) => fs.symlinkSync(path.join(ROOT, f), path.join(d, f))); fs.copyFileSync(path.join(ROOT, 'tools/alerts.js'), path.join(d, 'tools/alerts.js')); fs.writeFileSync(path.join(d, 'data/league.js'), src + '\nDP.meta.dates=' + JSON.stringify(D) + ';');
  const at = (now, k) => { const r = cp.spawnSync(process.execPath, [path.join(d, 'tools/alerts.js'), '--dry', '--now', now].concat(k ? ['--force', k] : []), { encoding: 'utf8', env: Object.assign({}, process.env, { FANTRAX_API_KEY: '' }) }); return r.stdout.split('[dry] ').slice(1).filter((x) => D.some((y) => x.includes(y.name))); };
  const J = (Y + 1) + '-06-', a = at(J + '14T13:20:00Z'), b = at((Y + 1) + '-07-09T14:00:00Z'), no = [J + '14T12:40:00Z', J + '13T15:00:00Z', J + '15T15:00:00Z', J + '15T00:10:00Z', J + '14T23:50:00Z'].map((t) => at(t).length); a.concat(b).forEach((x) => read('a league date', x.replace(/^\S+ \| /, '')));
  ok(a.length === 1 && /^\S+-dates \| Contract calls due: Jun 15\nTomorrow\. Send them to the group chat\. /.test(a[0]) && b.length === 1 && /-dates \| Rookie draft: .*Jul 10.* 7:00 PM ET\n/.test(b[0]), 'the day before a league date, to its own topic', a.concat(b));
  ok(no.join() === '0,0,0,0,1', 'not before 9 AM, not two days before, not on the day, not late in the evening (at 7:50 PM still)', no); ok(!run('dates').stdout.includes('[dry]') || (DP.meta.dates || []).length, 'no dates written, no message'); fs.rmSync(d, { recursive: true }); }
// what the last morning message was built from has been told; everything else since is new, a day without a run included
const built = DP.meta.built.slice(0, 10), noon = built + 'T12:00:00Z', back = (k) => new Date(Date.parse(noon) - k * 864e5).toISOString().slice(0, 10);
for (const f of ['data/depthlog.js', 'data/nhlmoves.js']) if (fs.existsSync(path.join(ROOT, f))) vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
// line changes find their player whatever Daily Faceoff calls him (accents, Matthew for Matt): owners got no word of theirs
{ const ev = (DP.depthLog && DP.depthLog.events) || [], ln = (x) => x.normalize('NFD').replace(/[^A-Za-z ]/g, '').split(' ').pop().toLowerCase(), own = E.P.filter((p) => p.gm);
  const lost = ev.filter((x) => !DP.lineWho(x.n, x.t, x) && own.filter((p) => (p.nt || p.t) === x.t && ln(p.n) === ln(x.n) && p.n[0] === x.n[0]).length === 1), other = ev.filter((x) => { const p = E.P.find((q) => q.n === x.n && (q.nt || q.t) === x.t); return p && DP.lineWho(x.n, x.t, x) !== p; });
  ok(!lost.length && !other.length, 'a line change of an owned player finds him', lost.concat(other).slice(0, 5));
  // namesakes: on the right team, else of the right position, else nobody
  const same = {}; E.P.forEach((p) => { const k = ln(p.n) + p.n[0] + '|' + p.n; (same[k] = same[k] || []).push(p); }); const two = Object.values(same).filter((L) => L.length > 1);
  const wrong = two.flatMap((L) => L.map((p) => { const w = DP.lineWho(p.n, p.nt || p.t, { k: p.G ? 'g' : 'line', from: p.pos === 'D' ? 'D2' : 'F2' }), rivals = L.filter((q) => (q.nt || q.t) === (p.nt || p.t) && !!q.G === !!p.G && (q.pos === 'D') === (p.pos === 'D')); return rivals.length === 1 && w !== p ? p.n + ' ' + p.pos : null; })).filter(Boolean);
  const guess = two.filter((L) => L.every((p) => !p.G) && L.filter((p) => p.pos === 'D').length !== 1 && DP.lineWho(L[0].n, 'XXX', { k: 'line', from: 'D1' })).map((L) => L[0].n);
  ok(two.length > 0 && !wrong.length && !guess.length, 'of two players with one name, the one it is (' + two.map((L) => L[0].n).join(', ') + ')', [wrong, guess]); }
const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dp-had-')), had = path.join(tmp, back(10)); fs.mkdirSync(had);
const morning = (cut) => {   // yesterday's files = today's without what cut() takes out
  const c = JSON.parse(JSON.stringify({ moves: DP.league.moves, players: DP.players.map((p) => ({ id: p.id, n: p.n, inj: p.inj, cgp: p.cgp })), events: (DP.depthLog || {}).events || [], ev: (DP.nhlmoves || {}).ev || [] })); cut(c);
  fs.writeFileSync(path.join(had, 'league.js'), 'window.DP=window.DP||{};DP.league=' + JSON.stringify({ moves: c.moves }) + ';DP.players=' + JSON.stringify(c.players));
  fs.writeFileSync(path.join(had, 'depthlog.js'), 'window.DP=window.DP||{};DP.depthLog=' + JSON.stringify({ events: c.events })); fs.writeFileSync(path.join(had, 'nhlmoves.js'), 'window.DP=window.DP||{};DP.nhlmoves=' + JSON.stringify({ ev: c.ev }));
  const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools/alerts.js'), '--dry', '--force', 'daily', '--now', noon], { encoding: 'utf8', env: Object.assign({}, process.env, { FANTRAX_API_KEY: '', DP_HAD: had }) });
  ok(r.status === 0 && !/not known/.test(r.stdout), 'the morning message against yesterday\'s files: stopped', (r.stderr + r.stdout).slice(-300)); return r.stdout.split('\n').filter((l) => l && !/^(\[dry\]|daily done)/.test(l));
};
const same = morning(() => {}); ok(!same.length, 'told yesterday, told again', same.slice(0, 4));
const mine = (id) => E.byId[id] && E.byId[id].gm && E.rosters[E.byId[id].gm], near = (day) => day >= back(9) && day <= built;
const inj = DP.players.filter((p) => p.inj && p.r && mine(p.id) && near(p.inj[3]))[0], mv = DP.league.moves.filter((x) => (x.type === 'add' || x.type === 'drop') && near(x.d))[0], nm = ((DP.nhlmoves || {}).ev || []).filter((x) => mine(x[6]) && near(x[0]))[0];
if (inj) { const g = morning((c) => { c.players.forEach((p) => { if (p.id === inj.id) p.inj = null; }); }); ok(g.length === 1 && g[0].indexOf('Injury: ' + inj.n) === 0, 'a new injury, whatever its day: told once', g); const h = morning((c) => { c.players.forEach((p) => { if (p.id === inj.id) p.inj[0] = 'Better'; }); }); ok(h.length === 1, 'an injury that changed: told', h); }
if (mv) { const g = morning((c) => { c.moves = c.moves.filter((x) => !(x.id === mv.id && x.d === mv.d && x.type === mv.type)); }); ok(g.length >= 1 && g.every((l) => l.indexOf(mv.n) >= 0), 'a new roster move: told', g); }
if (nm) { const g = morning((c) => { c.ev = c.ev.filter((x) => x[1] !== nm[1] || x[0] !== nm[0]); }); ok(g.length >= 1 && g.every((l) => l.indexOf(nm[2]) >= 0), 'a new NHL roster move: told', g); }
// a prospect close to graduating is told when he has played, not every morning, and not at all in the summer
const gw = E.P.filter((p) => p.gm && p.ct === 'MNR' && ((g) => g.status !== 'graduated' && g.need > 0 && g.need <= 3)(E.graduation(p)))[0];
if (gw) { const g = morning((c) => { c.players.forEach((p) => { if (p.id === gw.id) p.cgp--; }); }); ok(g.length === 1 && g[0].indexOf('Graduation watch: ' + gw.n) === 0, 'a game closer to graduating: told once', g); }
ok(!/Graduation watch/.test(run('daily', (Y + 1) + '-06-15T15:00:00Z').stdout), 'no graduation watch in the summer');
fs.rmSync(tmp, { recursive: true });
const src = fs.readFileSync(path.join(ROOT, 'tools/alerts.js'), 'utf8'), to = [...new Set([...src.matchAll(/#\/([a-z-]+)/g)].map((m) => m[1]))]; ok(to.length >= 4 && to.every(isPage) && !isPage('nosuchpage'), 'a link to a page there isn\'t', to.filter((r) => !isPage(r)));
ok(!/eSet\)\.toFixed/.test(src), 'the lineup watch says what the site says for the same lineup (DP.lineupGain)');
// ---- really sending, with a stand-in for ntfy, GitHub and Fantrax (nothing leaves this machine): SCENE says what goes wrong
const stub = path.join(require('os').tmpdir(), 'dp-stub-' + process.pid + '.js');
fs.writeFileSync(stub, `const fs = require('fs'), S = JSON.parse(process.env.SCENE), n = {};
global.fetch = async (u, o) => { u = String(u); const R = (status, x) => ({ ok: status < 300, status, text: async () => (typeof x === 'string' ? x : JSON.stringify(x || '')), json: async () => x });
  if (/ntfy\\.sh\\/$/.test(u)) { const b = JSON.parse(o.body), k = b.topic; n[k] = (n[k] || 0) + 1; const st = S.post && b.topic.endsWith(S.post[0]) && n[k] <= S.post[2] ? S.post[1] : 200; console.log('POST ' + st + ' ' + k); return R(st, {}); }
  if (/ntfy\\.sh/.test(u)) { if (S.poll) throw new Error('ntfy down'); return R(200, ''); }
  if (/alerts\\.yml\\/runs/.test(u)) return R(200, { workflow_runs: S.runs }); if (/runs\\/(\\d+)\\/jobs/.test(u)) return R(200, { jobs: [{ steps: [{ name: 'Push alerts (ntfy)', conclusion: S.runs.find((x) => u.includes('/' + x.id + '/')).step }] }] });
  if (/raw\\.githubusercontent/.test(u)) return R(200, fs.readFileSync(${JSON.stringify(ROOT)} + '/data/' + u.split('/').pop(), 'utf8')); throw new Error('no stand-in for ' + u); };`);
const send = (scene, args, how) => { const r = cp.spawnSync(process.execPath, ['-r', stub, path.join(ROOT, 'tools/alerts.js')].concat(args, how || '--send'), { encoding: 'utf8', env: Object.assign({}, process.env, { GITHUB_ACTIONS: '', FANTRAX_API_KEY: '', GITHUB_REPOSITORY: 'x/y', GH_TOKEN: '', DP_ALERT_WAIT: '1', SCENE: JSON.stringify(scene) }) }); return { code: r.status, out: r.stdout + r.stderr, sent: (r.stdout.match(/^sent /gm) || []).length }; };
const one = (/POST 200 (\S+)/.exec(send({}, ['--force', 'lock']).out) || [])[1] || '', all14 = send({}, ['--force', 'lock']);
ok(one && all14.code === 0 && all14.sent > 20, 'reminders with ntfy answering', [all14.code, all14.sent]);
// every reminder goes to the team's topic and to the one of whoever wants only those; the morning news to the first alone
{ const to = [...all14.out.matchAll(/POST 200 (\S+)/g)].map((m) => m[1]), full = to.filter((t) => !/-lock$/.test(t)), news = send({ runs: [] }, ['--force', 'daily']).out, dl = [...send({}, ['--force', 'deadline']).out.matchAll(/POST 200 (\S+)/g)].map((m) => m[1]);
  ok(full.length * 2 === to.length && full.every((t) => to.includes(t + '-lock')), 'a reminder goes to both topics of a team', to); ok(/POST/.test(news) && !/POST.*-lock/.test(news), 'the morning news stays off the reminders-only topics');
  ok(dl.filter((t) => /-lock$/.test(t)).length === E.teams.length && !dl.includes(one.replace(/[^-]+$/, 'league-lock')), 'the deadline reminder too', dl); }
// it writes to fourteen phones: by hand it only shows the messages, and an argument it doesn't know stops it (--help did a live run once)
{ const dry = send({}, ['--force', 'lock'], []), odd = [['--help'], ['--dryrun'], ['--force', 'locks'], ['--force'], ['--now', 'today']].map((x) => send({}, x));
  ok(dry.code === 0 && !dry.sent && /\[dry\]/.test(dry.out) && !/^POST/m.test(dry.out) && odd.every((x) => x.code === 2 && !/^POST/m.test(x.out) && /Nothing was sent/.test(x.out)), 'started by hand without --send, or with a word it doesn\'t know: nothing goes out', [dry.code, dry.sent, odd.map((x) => x.code)]); }
let r1 = send({ post: [one, 429, 1] }, ['--force', 'lock']); ok(r1.code === 0 && r1.sent === all14.sent, 'ntfy busy once: asked again, everybody told', [r1.code, r1.sent]);
r1 = send({ post: [one, 500, 99] }, ['--force', 'lock']); ok(r1.code === 1 && r1.sent === all14.sent - 2 && /not sent to/.test(r1.out), 'ntfy refusing one message: the other teams get theirs, and the run says it failed (it used to say "sent")', [r1.code, r1.sent, all14.sent]);
r1 = send({ post: ['', 503, 99] }, ['--force', 'lock']); { const asked = (r1.out.match(/^POST 503/gm) || []).length; ok(r1.code === 1 && r1.sent === 0 && asked === all14.sent / 2 + 6 && 3 * 78 + (asked - 9) * 20 < 540, 'ntfy down: three tries for the first three teams, one for the rest, done within the job\'s ten minutes', [r1.code, r1.sent, asked]); }
const wk = E.weeks.find((w) => !w.po && Date.parse(w.start) > Date.parse(DP.meta.built)), soon = wk && new Date(E.lockTime(E.weeks.indexOf(wk)) - 2 * 36e5).toISOString();
if (soon) { r1 = send({ poll: 1 }, ['--now', soon]); ok(r1.code === 1 && r1.sent >= all14.sent - 4, 'ntfy can\'t say what was sent: the lock reminder goes out all the same', [r1.code, r1.sent]); }
// the live scoreboard starts most runs of the alerts job: its run at 11:15 told, GitHub's own at 16:56 came after two more refreshes
const yd = new Date(Date.now() - 864e5).toISOString().slice(0, 10), bot = { type: 'Bot' }, man = { type: 'User' };
const R0 = [{ id: 1, created_at: yd + 'T09:15:00Z', event: 'workflow_dispatch', actor: bot, head_sha: 'early00', step: 'success' }, { id: 2, created_at: yd + 'T11:05:00Z', event: 'workflow_dispatch', actor: man, head_sha: 'byhand0', step: 'success' },
  { id: 3, created_at: yd + 'T11:10:00Z', event: 'workflow_dispatch', actor: bot, head_sha: 'failed0', step: 'failure' }, { id: 4, created_at: yd + 'T11:15:00Z', event: 'workflow_dispatch', actor: bot, head_sha: 'botrun0', step: 'success' }, { id: 5, created_at: yd + 'T16:56:00Z', event: 'schedule', actor: man, head_sha: 'timer00', step: 'success' }];
const from = (runs) => (/built from (\S+)/.exec(send({ runs }, ['--force', 'daily']).out) || [])[1];
ok(from(R0) === 'failed0', 'the last morning message: the first run that sent it, whoever started it, also when it missed a team (the others got no second one that day, so what was new in between was told to nobody)', from(R0)); ok(from(R0.slice(3)) === 'botrun0', '... a live run before GitHub\'s own', from(R0.slice(3)));
ok(from(R0.slice(2, 3)) === undefined && from([Object.assign({}, R0[2], { step: 'skipped' })].concat(R0.slice(3))) === 'botrun0', '... not a day on which every run failed, nor a run that never got to it');
ok(from(R0.slice(4)) === 'timer00', '... GitHub\'s own when that was the only one', from(R0.slice(4)));
fs.unlinkSync(stub);
ok(msgs > 30, 'only ' + msgs + ' messages written');
console.log((n - bad) + '/' + n + ' checks of ' + msgs + ' alerts passed'); process.exit(bad ? 1 : 0);
