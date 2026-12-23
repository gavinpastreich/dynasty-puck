#!/usr/bin/env node
/* The auction room's own-goal checks: what one team could learn about another's private moves, act as somebody else, or
   break for everyone (tools/auction-server/server.js, assets/js/auction-core.js, assets/js/pages-auctionroom.js). Everything
   runs against servers this script starts on this machine. Each part is a hole that was found and closed.
   Usage: node tools/test/check_auction_security.js [first port, default 8960]   (about half a minute) */
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process'), os = require('os'), http = require('http');
const A = require(path.join(__dirname, '..', '..', 'assets', 'js', 'auction-core.js'));
const SERVER = path.join(__dirname, '..', 'auction-server', 'server.js');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-aucsec-')), DIR = path.join(TMP, 'data');
const PORT = +process.argv[2] || 8960, URL0 = 'http://127.0.0.1:' + PORT;
let pass = 0, fail = 0, proc = null, out = '';
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function start(extra, pre) {
  out = '';
  proc = cp.spawn(process.execPath, (pre || []).concat([SERVER, '--port', String(PORT), '--dir', DIR, '--tick-ms', '200', '--site', '--trust-proxy']).concat(extra || []), { stdio: ['ignore', 'pipe', 'pipe'] });
  proc.stdout.on('data', (d) => { out += d; }); proc.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(URL0 + '/api/status')).ok) return; } catch (e) { /* not yet */ } await sleep(100); }
  throw new Error('server did not start: ' + out);
}
const kill = (sig) => new Promise((r) => { if (!proc || proc.exitCode !== null || proc.signalCode) return r(); proc.once('exit', r); proc.kill(sig || 'SIGTERM'); });
async function call(method, p, tok, bodyObj, ip) {
  const h = {}; if (tok) h.Authorization = 'Bearer ' + tok; if (ip) h['X-Forwarded-For'] = ip;
  const r = await fetch(URL0 + p, { method, headers: h, body: bodyObj ? JSON.stringify(bodyObj) : undefined });
  const text = await r.text(); let j; try { j = JSON.parse(text); } catch (e) { j = {}; }
  return { code: r.status, j, text };
}
const act = (tok, a) => call('POST', '/api/act', tok, { a });

const TEAMS = ['ROO', 'SPG', 'T3', 'T4'];
const setupDoc = () => ({ id: 'sec', settings: { name: 'Security test', openSecs: 600, extSecs: 120, nomPerTeam: 3, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } },
  teams: TEAMS.map((t) => ({ t, name: 'Team ' + t, abbr: t, color: '#2255aa', budget: 5000, spots: 8 })),
  pool: Array.from({ length: 110 }, (x, i) => ({ id: 'p' + (i + 1), n: 'Player ' + (i + 1), pos: 'C', nhl: 'TOR', age: 25, v: 500 })) });

(async function main() {
  await start();
  const key = (/SETUP KEY: (\S+)/.exec(out) || [])[1];
  const su = (await call('POST', '/api/setup', null, { key, setup: setupDoc(), commishPassword: 'commish-secret-1' })).j, CM = su.token, tok = {};
  for (const t of TEAMS) tok[t] = (await call('POST', '/api/login', null, { team: t, password: su.passwords[t] })).j.token;
  ok(CM && TEAMS.every((t) => tok[t]), 'set up, everyone signed in');
  ok((await act(CM, { type: 'cm.start' })).code === 200, 'started');
  ok((await act(tok.ROO, { type: 'nominate', pid: 'p1', amt: 100 })).code === 200, 'a lot is up');

  // ---- a private move (a max on someone not up yet) leaves no trace in anything another team, or anybody at all, can read
  {
    const pub = async () => { const s = (await call('GET', '/api/status')).j, b = (await call('GET', '/api/backups', CM)).j; return JSON.stringify([s.records, b.records]); };
    const n0 = await pub();
    for (let i = 0; i < 3; i++) await act(tok.SPG, { type: 'max', pid: 'p9', amt: 700 + 10 * i });
    ok((await pub()) === n0, 'three private max bids: no count anyone can read moved (' + n0 + ' -> ' + (await pub()) + ')');
    await act(tok.ROO, { type: 'nominate', pid: 'p2', amt: 100 });
    const lg = (await call('GET', '/api/log?after=0', tok.T3)).text, ex = (await call('GET', '/api/export', CM)).text;
    const tk = (await call('POST', '/api/ticket', tok.T3)).j.ticket, ctl = new AbortController(), r = await fetch(URL0 + '/api/events?ticket=' + tk, { signal: ctl.signal }), rd = r.body.getReader();
    let ev = ''; while (!/"log":\[.*\n\n/.test(ev)) ev += new TextDecoder().decode((await rd.read()).value); ctl.abort();
    // (g numbered every change, private ones too: a gap between two bids said how many max bids were set in between)
    ok(/"k":"open"/.test(lg) && !/"g":/.test(lg), 'the history has no move numbers in it'); ok(/"k":"open"/.test(ev) && !/"g":/.test(ev), '... nor the live stream'); ok(!/"(g|nq)":|"ng":[1-9]/.test(ex), '... nor the commissioner\'s download');
    ok(ex.indexOf('720') < 0, '... which has no max bid in it');
  }

  // ---- password guessing: an IPv6 visitor has a whole /64 of addresses to pick from, so they count as one
  {
    let last = 0; for (let i = 0; i < 12; i++) last = (await call('POST', '/api/login', null, { team: 'T4', password: 'guess' + i }, '2001:db8:7:9::' + (i + 1).toString(16))).code;
    ok(last === 429, 'wrong passwords from 12 addresses of one IPv6 network: limited (' + last + ')');
    ok((await call('POST', '/api/login', null, { team: 'T4', password: su.passwords.T4 }, '2001:db8:7:a::1')).code === 200, '... and the network next door isn\'t');
    ok((await call('GET', '/api/status', null, null, '2001:db8:7:9::5')).j.ip === '2001:db8:7:9::5', '/api/status still shows the whole address');
    // signing in costs the server a slow password check each time, the right password included
    let n = 0; for (let i = 0; i < 70; i++) if ((await call('POST', '/api/login', null, { team: 'T4', password: su.passwords.T4 }, '198.51.100.7')).code === 200) n++;
    ok(n >= 40 && n <= 60, 'signing in over and over with the right password: limited too (' + n + ' in a minute)');
  }

  await kill();
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log((fail ? '❌' : '✅') + ' auction security: ' + pass + ' checks passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e.stack || e); console.error(out.slice(-2000)); await kill('SIGKILL'); process.exit(1); });
