// The league server's rule checks against the holes a rules audit found in December 2026 (tools/app-server/guard.js):
// a manager's hand-made change that the server saved although the league's rules say no. Each script in
// tools/test/guard/ starts its own league server on localhost (fresh data folder, removed at exit), sets up a 14-team
// league and tries one of them through the real /api/commit; it ends with "NOT REPRODUCED: ..." when the server refused
// (good) or "REPRODUCED: ..." when the hole is open again. r90 is a sweep of 61 other moves the server must refuse.
// The scripts' notes cite guard.js as it was when the audit found each hole (commit 76eaeb7).
//
//   node tools/test/check_guard.js [--lanes 5] [--port 8880] [r10 r12 ...]   (ports port .. port+lanes-1)
'use strict';
const path = require('path'), fs = require('fs'), { spawn } = require('child_process');
const DIR = path.join(__dirname, 'guard');
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv.splice(i, 2)[1] : d; };
const LANES = Math.max(1, Math.min(10, +opt('--lanes', 5))), PORT = +opt('--port', 8880);
const pick = argv.filter((a) => !a.startsWith('--'));
const all = fs.readdirSync(DIR).filter((f) => /^r\d+\w*\.js$/.test(f)).sort();
const files = pick.length ? all.filter((f) => pick.some((p) => f.startsWith(p))) : all;
if (!files.length) { console.log('no scripts match'); process.exit(1); }

function run(f, port) {
  return new Promise((res) => {
    const t0 = Date.now(), p = spawn(process.execPath, [path.join(DIR, f), String(port)], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
    const kill = setTimeout(() => { try { process.kill(p.pid, 'SIGTERM'); } catch (e) { /* gone */ } }, 300e3);
    p.on('exit', (code) => {
      clearTimeout(kill);
      const v = out.split('\n').filter((l) => /^(NOT )?REPRODUCED/.test(l)).pop() || '';
      const ok = /^NOT REPRODUCED: /.test(v) && !/^NOT REPRODUCED: error/.test(v);
      res({ f, ok, v: v || '(no verdict, exit ' + code + ')', out, s: Math.round((Date.now() - t0) / 1000) });
    });
  });
}
(async () => {
  const q = files.slice(), res = [];
  console.log('Rule guard: ' + files.length + ' scripts, ' + LANES + ' at a time (ports ' + PORT + '-' + (PORT + LANES - 1) + ')');
  await Promise.all(Array.from({ length: LANES }, async (_, i) => {
    while (q.length) {
      const f = q.shift(); let r = await run(f, PORT + i);
      // a server that didn't come up while several start at once (not a rule): once more, on its own
      if (!r.ok && /server did not start|fetch failed|ECONNREFUSED/.test(r.v)) r = await run(f, PORT + i);
      res.push(r);
      console.log((r.ok ? 'ok    ' : 'FAIL  ') + f.replace(/\.js$/, '') + ' (' + r.s + ' s): ' + r.v.replace(/^NOT REPRODUCED: /, 'refused: ').slice(0, 200));
      if (!r.ok) console.log(r.out.split('\n').slice(-25).map((l) => '      | ' + l).join('\n'));
    }
  }));
  const bad = res.filter((r) => !r.ok);
  console.log((bad.length ? 'FAILED ' + bad.length + ' of ' : 'All ') + res.length + ' rule-guard checks' + (bad.length ? ': ' + bad.map((r) => r.f).join(', ') : ' refused, as they should be'));
  process.exit(bad.length ? 1 : 0);
})();
