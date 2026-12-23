#!/usr/bin/env node
/* The league's own alerts (tools/alerts.js): every message written out, none sent (--dry), read like a manager would.
   Every kind on ordinary days, the deadline's eve, a playoff week and with old Fantrax lineups: no team codes, no bare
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
const src = fs.readFileSync(path.join(ROOT, 'tools/alerts.js'), 'utf8'), to = [...new Set([...src.matchAll(/#\/([a-z-]+)/g)].map((m) => m[1]))]; ok(to.length >= 4 && to.every(isPage) && !isPage('nosuchpage'), 'a link to a page there isn\'t', to.filter((r) => !isPage(r)));
ok(msgs > 30, 'only ' + msgs + ' messages written');
console.log((n - bad) + '/' + n + ' checks of ' + msgs + ' alerts passed'); process.exit(bad ? 1 : 0);
