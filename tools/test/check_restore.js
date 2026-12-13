// Restore drill for the league server (staging app prototype): going back to an earlier copy of the league.
// From the commissioner's 💾 Backups card (/api/backups, /api/restore with the setup key) while the server runs, and with
// the server stopped (--restore <backup | latest | path to a saved copy>), including a league.json that can't be read.
// The drill (2026-12-13) found that copying a backup over league.json by hand is undone at the next start (the change
// log is played over it), and that an open app ahead of the restored league got no reload.
//   node tools/test/check_restore.js        (PORT_RESTORE=8870 by default)
const path = require('path'), fs = require('fs'), os = require('os'), { spawn, spawnSync } = require('child_process');
const ROOT = process.env.DP_ROOT || path.join(__dirname, '..', '..');
const C = require(path.join(ROOT, 'tools', 'app-server', 'clock.js'));
const SRV = path.join(ROOT, 'tools', 'app-server', 'server.js');
const PORT = +(process.env.PORT_RESTORE || 8870), B = 'http://localhost:' + PORT;
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } else if (process.env.VERBOSE) console.log('ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const procs = [];
process.on('exit', () => procs.forEach((p) => { try { p.kill('SIGTERM'); } catch (e) { /* gone */ } }));

async function start(dir, extra) {
  const p = spawn(process.execPath, [SRV, '--port', String(PORT), '--dir', dir, '--root', ROOT, '--clock-due', '1500'].concat(extra || []), { stdio: ['ignore', 'pipe', 'pipe'] });
  procs.push(p);
  let out = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  const exited = new Promise((r) => p.on('exit', (code) => r(code)));
  for (let i = 0; i < 100 && !/league server on/.test(out); i++) { await sleep(100); if (p.exitCode !== null) break; }
  return { p, out: () => out, exited, key: (out.match(/setup key: (\S+)/) || [])[1] };
}
const stop = async (S) => { S.p.kill('SIGTERM'); await S.exited; };
const cli = (dir, more) => spawnSync(process.execPath, [SRV, '--port', String(PORT), '--dir', dir, '--root', ROOT].concat(more), { encoding: 'utf8', timeout: 60000 });
const req = (method, route, body, tok) => fetch(B + '/api/' + route, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: body ? JSON.stringify(body) : undefined })
  .then((r) => r.json().then((j) => ({ s: r.status, b: j }), () => ({ s: r.status, b: null })));
function manager(team, tok) {
  const sb = C.make(ROOT, { team, commish: team === 'ROO' }), DP = sb.app(), FX = DP.FX, SY = DP.FXSYNC;
  let v = 0;
  return {
    DP, FX,
    async pull() { const r = await req('GET', 'doc', null, tok); v = r.b.v; FX._set(SY.clone(r.b.doc)); return r.b; },
    async act(fn, label) {
      await this.pull(); const before = sb.strip(SY.clone(FX.st())); fn(FX, DP);
      const ops = SY.diff(before, sb.strip(FX.st()));
      return ops.length ? req('POST', 'commit', { base: v, ops, label: label || team }, tok) : { s: 0 };
    },
    v: () => v
  };
}

(async () => {
  const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-restore-')), OFF = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-restore-off-'));
  let S = await start(DIR);
  if (!S.key) { console.log('FAIL the league server did not start\n' + S.out()); process.exit(1); }
  const boot = C.make(ROOT, { team: 'ROO', commish: true }).app();
  const doc = (() => { const d = boot.FXSYNC.clone(boot.FX.freshDoc()); ['n', 'watch', 'seen', 'msgN'].forEach((k) => delete d[k]); return d; })();
  const teams = boot.E.teams.slice(), KEY = S.key;
  let r = await req('POST', 'setup', { key: KEY, doc, teams, commish: 'ROO', name: 'Restore drill' });
  ok(r.s === 200 && r.b.codes, 'setup');
  const tok = {};
  for (const t of ['ROO', 'SPG']) tok[t] = (await req('POST', 'join', { code: r.b.codes[t], device: 'drill' })).b.token;
  const ROO = manager('ROO', tok.ROO), SPG = manager('SPG', tok.SPG);
  await SPG.pull();
  const X = SPG.DP.E.P.find((x) => x.gm === 'SPG' && !x.G && SPG.FX.slot(x) !== 'MIN' && SPG.FX.slot(x) !== 'IR');
  r = await SPG.act((FX) => FX.drop(X), 'drop');
  ok(r.s === 200, 'SPG drops ' + X.n + ' (' + r.s + ')');
  const vDrop = (await SPG.pull()).v;
  ok(SPG.FX.owner(SPG.DP.E.byId[X.id]) !== 'SPG', '... and he is off SPG');

  // ---- the commissioner's list of backups
  ok((await req('GET', 'backups', null, tok.SPG)).s === 403, 'a manager can\'t list the backups');
  const bl = await req('GET', 'backups', null, tok.ROO);
  const first = bl.b && bl.b.list && bl.b.list[bl.b.list.length - 1];
  ok(bl.s === 200 && bl.b.list.length === 1 && /^league-v1-/.test(first.file) && first.v === 1 && first.kb >= 1 && !first.before, 'the commissioner sees the setup backup (' + JSON.stringify(bl.b && bl.b.list).slice(0, 140) + ')');

  // an app listening live, at the version before the restore
  const tk = (await req('POST', 'ticket', null, tok.SPG)).b.ticket; let got = ''; const ac = new AbortController();
  const sr = await fetch(B + '/api/events?since=' + vDrop + '&ticket=' + tk, { signal: ac.signal }), rd = sr.body.getReader();
  const pump = (async () => { try { for (;;) { const x = await rd.read(); if (x.done) break; got += Buffer.from(x.value).toString('utf8'); } } catch (e) { /* closed */ } })();
  await sleep(300);

  // ---- refusals
  ok((await req('POST', 'restore', { key: KEY, file: first.file }, tok.SPG)).s === 403, 'a manager can\'t restore, even with the setup key');
  ok((await req('POST', 'restore', { key: 'nope', file: first.file }, tok.ROO)).s === 403, 'the commissioner needs the setup key');
  ok((await req('POST', 'restore', { key: KEY, file: '../league.json' }, tok.ROO)).s === 404, 'only a file the backups folder lists (no paths)');
  ok((await req('POST', 'restore', { key: KEY, file: 'league-v9-nope.json' }, tok.ROO)).s === 404, 'an unknown backup: 404');
  fs.writeFileSync(path.join(DIR, 'backups', 'league-v0-junk.json'), '{"v":0}');
  r = await req('POST', 'restore', { key: KEY, file: 'league-v0-junk.json' }, tok.ROO);
  ok(r.s === 400 && /not a copy of a league/.test(r.b.error), 'a file that isn\'t a league is refused (' + r.s + ')');
  fs.unlinkSync(path.join(DIR, 'backups', 'league-v0-junk.json'));

  // ---- go back to the setup backup
  r = await req('POST', 'restore', { key: KEY, file: first.file }, tok.ROO);
  ok(r.s === 200 && r.b.from === 1 && r.b.v === vDrop + 1, 'the commissioner goes back to version 1: the league is now version ' + (r.b && r.b.v) + ' (above every app\'s)');
  await sleep(400); ac.abort(); await pump;
  ok(/"reset":true/.test(got), 'the open app is told to take the whole league again');
  const d1 = await SPG.pull();
  ok(d1.v === vDrop + 1 && SPG.FX.owner(SPG.DP.E.byId[X.id]) === 'SPG' && !(d1.doc.wv || {})[X.id], X.n + ' is back on SPG and off waivers');
  ok(/🛟 The commissioner took the league back to an earlier copy \(version 1/.test((d1.doc.board || []).slice(-1)[0].t), 'the board says what happened');
  ok((await req('GET', 'me', null, tok.SPG)).s === 200, 'everyone stays signed in (codes and devices are kept)');
  r = await req('POST', 'commit', { base: vDrop, ops: [{ o: 'set', p: ['tm', 'SPG', 'nm'], v: 'x' }], label: 'stale' }, tok.SPG);
  ok(r.s === 409 && r.b.resync, 'a move from an app still on the old league is sent back to reload (' + r.s + ')');
  const bl2 = (await req('GET', 'backups', null, tok.ROO)).b;
  ok(bl2.restored && bl2.restored.v === 1 && bl2.list.some((x) => x.before && x.v === vDrop), 'the league as it was before (version ' + vDrop + ') is kept in the backups');
  ok(bl2.list[0].v === vDrop + 1 && !bl2.list[0].before, 'the restored league is the newest backup (what "latest" means from now on)');
  ok(fs.readdirSync(path.join(DIR, 'backups')).some((f) => f.startsWith('changes-to-v' + vDrop + '-') && f.endsWith('.jsonl')), '... with the change log it came from');
  r = await SPG.act((FX) => FX.drop(SPG.DP.E.byId[X.id]), 'drop again');
  ok(r.s === 200, 'moves go on from the restored league (' + r.s + ')');
  const sec = (await req('GET', 'security', null, tok.ROO)).b;
  ok(sec.log.some((x) => x.ev === 'league restored' && x.from === 1 && x.team === 'ROO'), 'the sign-in record notes the restore');
  ok(sec.log.some((x) => x.ev === 'restore failed'), '... and the attempt with a wrong key');

  // ---- a restart keeps the restored league (the change log isn't played over it)
  const vNow = (await SPG.pull()).v;
  await stop(S); S = await start(DIR);
  const d2 = await SPG.pull();
  ok(d2.v === vNow && SPG.FX.owner(SPG.DP.E.byId[X.id]) !== 'SPG', 'after a restart the league is where it was (version ' + d2.v + ')');

  // ---- with the server stopped: --restore
  let c = cli(DIR, ['--restore', 'latest']);
  ok(c.status === 1 && /Port \d+ is in use/.test(c.stderr), '--restore refuses while a server runs on the port');
  // the auction running when the commissioner downloads a copy: restored, it starts paused at the copy's clock
  r = await ROO.act((FX) => { FX.st().set.clock = 2; FX._room.startAuction(); }, 'auction');
  ok(r.s === 200 && (await ROO.pull()).doc.au.run, 'the commissioner opens the auction');
  const ex = await req('GET', 'export', null, tok.ROO);
  const SAVED = path.join(OFF, 'dynasty-puck-league-v' + ex.b.v + '.json'); fs.writeFileSync(SAVED, JSON.stringify(ex.b));
  r = await SPG.act((FX) => FX.drop(SPG.DP.E.P.find((x) => SPG.FX.owner(x) === 'SPG' && !x.G && SPG.FX.slot(x) !== 'MIN' && SPG.FX.slot(x) !== 'IR' && x.id !== X.id)), 'another drop');
  await stop(S);
  const vBefore = JSON.parse(fs.readFileSync(path.join(DIR, 'league.json'), 'utf8')).v;   // the clock may have moved it
  c = cli(DIR, ['--restore', 'no-such-backup']);
  ok(c.status === 1 && /No backup "no-such-backup"/.test(c.stderr) && /league-v/.test(c.stderr), 'an unknown backup: refused, with the list of backups');
  c = cli(DIR, ['--restore', SAVED]);
  ok(c.status === 0 && /Restored .* as version \d+/.test(c.stdout) && /downloaded copy/.test(c.stdout) && /auction starts paused/.test(c.stdout), '--restore from a downloaded copy kept elsewhere (' + (c.stdout || c.stderr).trim().split('\n')[0].slice(0, 120) + ')');
  S = await start(DIR);
  const d3 = await ROO.pull();
  ok(d3.v === vBefore + 1 && d3.doc.au && !d3.doc.au.run && d3.doc.au.pausedAt === Date.parse(ex.b.at), 'the server starts with it: version ' + d3.v + ', the auction paused at the copy\'s time');
  ok((await req('GET', 'me', null, tok.SPG)).s === 200, 'the managers\' devices still work after a --restore');
  ok(/The auction starts paused/.test((d3.doc.board || []).slice(-1)[0].t), 'the board says the auction starts paused');

  // ---- a league.json that can't be read
  await stop(S);
  fs.writeFileSync(path.join(DIR, 'league.json'), '{"v": 12, "doc": {');
  S = await start(DIR);
  const code = await S.exited;
  ok(code === 1 && /can't be read/.test(S.out()) && /--restore latest/.test(S.out()), 'a broken league.json: the server says how to go back to the newest backup');
  c = cli(DIR, ['--restore', 'latest']);
  ok(c.status === 0 && /couldn't be read/.test(c.stdout) && fs.readdirSync(path.join(DIR, 'backups')).some((f) => /^league-unreadable-.*\.json\.bad$/.test(f)), '--restore latest goes back to it and keeps the broken file');
  S = await start(DIR);
  const d4 = await ROO.pull();
  ok(d4.v > d3.v && d4.doc && d4.doc.slot, 'the server starts again (version ' + d4.v + ', above every version the apps saw)');
  await stop(S);

  // ---- a new machine with only a saved copy: no codes to keep, so --restore says to set the league up from it instead
  const NEW = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-restore-new-'));
  c = cli(NEW, ['--restore', SAVED]);
  ok(c.status === 1 && /no join codes yet/.test(c.stderr), 'a new machine: --restore points to setting the league up from the copy');

  console.log((fails ? 'FAILED ' + fails + ' of ' : 'passed ') + n + ' checks (restore drill)');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.stack); process.exit(1); });
