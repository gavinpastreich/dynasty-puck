// The rule-guard regression scripts' harness (tools/test/check_guard.js runs them): start a league server on localhost
// with a fresh data folder (in the system's temp folder, removed at exit), set a league up, join every team, and act as
// managers through the real /api/commit. Every server started here is stopped by its PID when the script exits.
// Each script ends with one line: "NOT REPRODUCED: ..." (the server refused the move, as it should) or "REPRODUCED: ..."
// (the hole is open again). Written for the rules audit of December 2026 (tools/app-server/guard.js).
'use strict';
const path = require('path'), fs = require('fs'), os = require('os'), { spawn } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const C = require(path.join(ROOT, 'tools', 'app-server', 'clock.js'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const procs = [], dirs = [];
const killAll = () => {
  procs.forEach((p) => { try { if (p.exitCode === null) process.kill(p.pid, 'SIGTERM'); } catch (e) { /* gone */ } });
};
const cleanDirs = () => dirs.forEach((d) => { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { /* in use */ } });
process.on('exit', () => { killAll(); cleanDirs(); });
['SIGINT', 'SIGTERM'].forEach((s) => process.on(s, () => { killAll(); process.exit(1); }));

async function start(port, extra) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-guard-' + port + '-'));
  dirs.push(dir);
  const p = spawn(process.execPath, [path.join(ROOT, 'tools', 'app-server', 'server.js'), '--port', String(port), '--dir', dir, '--root', ROOT].concat(extra || []), { stdio: ['ignore', 'pipe', 'pipe'] });
  procs.push(p);
  let out = '', err = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
  for (let i = 0; i < 300 && !/setup key: (\S+)/.test(out); i++) await sleep(100);
  const key = (out.match(/setup key: (\S+)/) || [])[1];
  if (!key) throw new Error('server did not start: ' + out + err);
  return { p, dir, key, out: () => out, err: () => err, stop: () => { try { process.kill(p.pid, 'SIGTERM'); } catch (e) { /* gone */ } } };
}
function api(base) {
  return (method, route, body, tok) => fetch(base + '/api/' + route, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: body ? JSON.stringify(body) : undefined })
    .then((r) => r.json().then((j) => ({ s: r.status, b: j }), () => ({ s: r.status, b: null })));
}
// a whole league: server, setup (commissioner ROO), every team joined. opts.set: league settings the commissioner
// starts with (merged into the fresh doc's set); opts.doc(d): edit the fresh doc before setup
async function league(port, opts) {
  opts = opts || {};
  const S = await start(port, ['--clock-due', String(opts.due || 1500)].concat(opts.extra || []));
  const req = api('http://localhost:' + port);
  const boot = C.make(ROOT, { team: 'ROO', commish: true }).app();
  const doc = boot.FXSYNC.clone(boot.FX.freshDoc()); ['n', 'watch', 'seen', 'msgN'].forEach((k) => delete doc[k]);
  if (opts.set) Object.assign(doc.set, opts.set);
  if (opts.doc) opts.doc(doc, boot);
  const teams = boot.E.teams.slice();
  const r = await req('POST', 'setup', { key: S.key, doc, teams, commish: 'ROO', name: 'Guard test league' });
  if (r.s !== 200) throw new Error('setup failed ' + r.s + ' ' + JSON.stringify(r.b));
  const tok = {};
  for (const t of teams) { const j = await req('POST', 'join', { code: r.b.codes[t], device: 'guard test' }); tok[t] = j.b.token; }
  const M = {};
  const manager = (team) => {
    if (M[team]) return M[team];
    const sb = C.make(ROOT, { team, commish: team === 'ROO' }), DP = sb.app(), FX = DP.FX, SY = DP.FXSYNC;
    let v = 0;
    const m = {
      team, DP, FX, E: DP.E, SY,
      async pull() { const x = await req('GET', 'doc', null, tok[team]); v = x.b.v; FX._set(SY.clone(x.b.doc)); return x.b; },
      // act(fn): on the latest league, run fn, send what changed as the app would
      async act(fn) {
        await this.pull(); const before = sb.strip(SY.clone(FX.st())); const why = fn(FX, DP);
        const ops = SY.diff(before, sb.strip(FX.st()));
        if (!ops.length) return { s: 0, why };
        const x = await req('POST', 'commit', { base: v, ops, label: team }, tok[team]); x.why = why; x.ops = ops; return x;
      },
      async raw(ops, base) { if (base === undefined) await this.pull(); return req('POST', 'commit', { base: base === undefined ? v : base, ops, label: team }, tok[team]); },
      v: () => v
    };
    M[team] = m; return m;
  };
  return { S, req, tok, teams, manager, boot };
}
const until = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < (ms || 8000)) { if (await fn()) return true; await sleep(250); } return false; };
const show = (r) => r.s + (r.b && r.b.error ? ' ' + r.b.error : '');
// the verdict line every script prints, then the exit
function verdict(ok, detail) {
  console.log((ok ? 'REPRODUCED' : 'NOT REPRODUCED') + (detail ? ': ' + detail : ''));
  killAll();
  setTimeout(() => process.exit(0), 300);
}
async function main(fn) {
  try { await fn(); } catch (e) { console.log('NOT REPRODUCED: error ' + (e.stack || e)); killAll(); setTimeout(() => process.exit(1), 300); }
}
module.exports = { ROOT, C, sleep, start, api, league, until, show, verdict, main, killAll };
