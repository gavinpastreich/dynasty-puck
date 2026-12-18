/* The auction server's host setup run for real (tools/auction-server/deploy): docker-compose.yml with Caddy in front,
   over HTTPS. Needs Docker, the image (docker build -f tools/auction-server/Dockerfile -t dynasty-puck-auction .) and
   the caddy:2.11-alpine / rclone/rclone:1.76 images.

     node tools/test/check_auction_https.js           (HTTPS_PORT=8943 HTTP_PORT=8980 by default)

   The real compose file and Caddyfile, with only the published ports moved and the image prebuilt. The domain is
   auction.localhost, which Caddy certifies from its own local authority (on a real host it is Let's Encrypt); the test
   trusts that authority and nothing else. Checks: the certificate, HTTP -> HTTPS, HSTS, the setup key, sign-in,
   CORS for the site, the visitor's address as the server sees it (a forged X-Forwarded-For is ignored), the
   password lockout per address, the live stream through the proxy (a bid reaches another room within a second, not
   compressed or held back), compressed JSON, a restart of the server behind the proxy, a clean stop and start, and
   the off-machine copy (the offsite profile) of a backup. */
'use strict';
const { execFileSync } = require('child_process');
const https = require('https'), http = require('http'), zlib = require('zlib');
const fs = require('fs'), os = require('os'), path = require('path');

const ROOT = path.join(__dirname, '..', '..'), DEPLOY = path.join(ROOT, 'tools', 'auction-server', 'deploy');
const P443 = +(process.env.HTTPS_PORT || 8943), P80 = +(process.env.HTTP_PORT || 8980);
const HOST = 'auction.localhost', SITE = 'https://gavinpastreich.github.io';
const PROJ = 'dpauc-https-' + process.pid, TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-auc-https-'));
const OFF = path.join(TMP, 'offsite'); fs.mkdirSync(OFF);
const OVR = path.join(TMP, 'override.yml');
fs.writeFileSync(OVR, [
  'services:',
  '  auction:',
  '    image: ' + (process.env.AUCTION_IMAGE || 'dynasty-puck-auction'),
  '    pull_policy: never',
  '  caddy:',
  '    pull_policy: never',
  '    ports: !override',
  '      - "127.0.0.1:' + P443 + ':443"',
  '      - "127.0.0.1:' + P80 + ':80"',
  '  offsite:',
  '    pull_policy: never',
  '    volumes: !override',
  '      - auction:/auction:ro',
  '      - ' + OFF + ':/offsite',
  ''].join('\n'));
// the alert settings as .env would hold them (a mail server that isn't there: only the settings are checked here)
const ENV = Object.assign({}, process.env, { AUCTION_DOMAIN: HOST, AUCTION_ORIGIN: SITE, RCLONE_DEST: '/offsite',
  AUCTION_SITE_URL: 'https://site.example/dp/staging/', AUCTION_SMTP: 'smtp://auction%40league.test:pw@127.0.0.1:2', AUCTION_MAIL_FROM: 'auction@league.test' });
const dc = (...a) => execFileSync('docker', ['compose', '-p', PROJ, '-f', path.join(DEPLOY, 'docker-compose.yml'), '-f', OVR, ...a], { encoding: 'utf8', env: ENV, stdio: ['ignore', 'pipe', 'pipe'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };

let CA = null;
const lookup = (h, o, cb) => { if (typeof o === 'function') cb = o; if (o && o.all) cb(null, [{ address: '127.0.0.1', family: 4 }]); else cb(null, '127.0.0.1', 4); };
function req(method, p, o) {
  o = o || {};
  return new Promise((resolve, reject) => {
    const h = Object.assign({}, o.headers || {});
    if (o.tok) h.Authorization = 'Bearer ' + o.tok;
    const data = o.body ? JSON.stringify(o.body) : null;
    if (data) { h['Content-Type'] = 'application/json'; h['Content-Length'] = Buffer.byteLength(data); }
    const r = https.request({ host: HOST, port: P443, path: p, method, headers: h, ca: CA, servername: HOST, lookup, agent: false, timeout: 15000 }, (res) => {
      const parts = []; res.on('data', (d) => parts.push(d));
      res.on('end', () => {
        let buf = Buffer.concat(parts); const enc = res.headers['content-encoding'];
        try { if (enc === 'gzip') buf = zlib.gunzipSync(buf); else if (enc === 'zstd' && zlib.zstdDecompressSync) buf = zlib.zstdDecompressSync(buf); } catch (e) { /* left as is */ }
        const txt = buf.toString('utf8'); let j; try { j = JSON.parse(txt); } catch (e) { j = { raw: txt }; }
        resolve({ status: res.statusCode, headers: res.headers, j, cert: res.socket && res.socket.getPeerCertificate ? null : null });
      });
    });
    r.on('error', reject); r.on('timeout', () => r.destroy(new Error('timeout')));
    if (data) r.write(data); r.end();
  });
}
const api = async (method, p, tok, body) => (await req(method, p, { tok, body })).j;
// a live stream: resolves each event's parsed data into `events`
function stream(ticket) {
  const S = { events: [], times: [], headers: null, closed: false };
  S.req = https.request({ host: HOST, port: P443, path: '/api/events?ticket=' + ticket, method: 'GET', headers: { Accept: 'text/event-stream', 'Accept-Encoding': 'gzip, zstd' }, ca: CA, servername: HOST, lookup, agent: false }, (res) => {
    S.headers = res.headers; let buf = '';
    res.setEncoding('utf8');
    res.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n\n')) >= 0) { const blk = buf.slice(0, i); buf = buf.slice(i + 2); const m = /^data: (.*)$/m.exec(blk); if (m && !/^event: hb$/m.test(blk)) { try { S.events.push(JSON.parse(m[1])); S.times.push(Date.now()); } catch (e) { /* not JSON */ } } else if (m) S.hb = (S.hb || 0) + 1; } });
    res.on('end', () => { S.closed = true; }); res.on('error', () => { S.closed = true; });
  });
  S.req.on('error', () => { S.closed = true; }); S.req.end();
  return S;
}
async function waitFor(fn, ms, step) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = await fn(); if (v) return v; } catch (e) { /* not yet */ } await sleep(step || 250); } return null; }

const TEAMS = ['A', 'B', 'C', 'D'];
const setupDoc = () => ({ id: 'https-test', settings: { name: 'HTTPS test', openSecs: 3600, extSecs: 60, nomPerTeam: 2, sleep: { on: false, from: 0, to: 480, tz: 'America/New_York' } },
  teams: TEAMS.map((t) => ({ t, name: 'Team ' + t, budget: 2000, spots: 5 })),
  pool: Array.from({ length: 20 }, (_, i) => ({ id: 'p' + i, n: 'Player ' + i, pos: 'C', nhl: 'TOR', age: 25, v: 100 + i * 10 })) });

(async () => {
  try {
    dc('up', '-d');
    // Caddy's local authority (on a real host: Let's Encrypt, trusted by every browser)
    const pem = await waitFor(() => { try { return dc('exec', '-T', 'caddy', 'cat', '/data/caddy/pki/authorities/local/root.crt'); } catch (e) { return null; } }, 30000, 500);
    ok(!!pem && /BEGIN CERTIFICATE/.test(pem), "Caddy's certificate authority is up");
    CA = pem;
    const st0 = await waitFor(async () => { const r = await req('GET', '/api/status'); return r.status === 200 ? r : null; }, 40000, 400);
    ok(!!st0 && st0.j.ok && st0.j.status === 'none', 'HTTPS to the server through Caddy, certificate checked (status before setup)');
    // the certificate is for the domain, and nothing else is accepted
    let wrongName = false;
    await new Promise((res) => { const r = https.request({ host: HOST, port: P443, path: '/api/status', ca: CA, servername: 'other.localhost', lookup, agent: false }, () => res()); r.on('error', () => { wrongName = true; res(); }); r.end(); });
    ok(wrongName, 'no certificate for another name');
    ok(/max-age=31536000/.test(st0.headers['strict-transport-security'] || ''), 'HSTS header');
    ok(!st0.headers.server, 'no Server header');
    // plain HTTP is sent to HTTPS
    const r80 = await new Promise((res, rej) => { const r = http.request({ host: '127.0.0.1', port: P80, path: '/api/status', headers: { Host: HOST } }, res); r.on('error', rej); r.end(); });
    ok((r80.statusCode === 308 || r80.statusCode === 301) && /^https:\/\/auction\.localhost/.test(r80.headers.location || ''), `plain HTTP redirects to HTTPS (${r80.statusCode} ${r80.headers.location})`);
    // the visitor's address: the connection Caddy saw, never a header the visitor sent
    const caddyIp = dc('exec', '-T', 'caddy', 'sh', '-c', "hostname -i").trim().split(/\s+/)[0];
    const seen = (await req('GET', '/api/status')).j.ip, forged = (await req('GET', '/api/status', { headers: { 'X-Forwarded-For': '203.0.113.9' } })).j.ip;
    ok(seen && seen !== caddyIp, `the server sees the visitor (${seen}), not Caddy (${caddyIp})`);
    ok(forged === seen, `a forged X-Forwarded-For is ignored (${forged})`);
    // set up with the key from the log
    const key = (/SETUP KEY: (\S+)/.exec(dc('logs', 'auction')) || [])[1];
    ok(!!key, 'the setup key is in `docker compose logs auction`');
    ok(/Visitor addresses: X-Forwarded-For, 1 from the right/.test(dc('logs', 'auction')), 'the log says where visitor addresses come from');
    const alLine = (/Alerts with the room closed: .*/.exec(dc('logs', 'auction')) || [''])[0];
    ok(/notifications on \(sender https:\/\/site\.example\), email on \(from auction@league\.test\), room at https:\/\/site\.example\/dp\/staging\//.test(alLine) && !/pw@/.test(dc('logs', 'auction')),
      'the compose file passes the alert settings from .env (and the log never shows the mail password): ' + alLine.slice(0, 140));
    const su = await api('POST', '/api/setup', null, { key, setup: setupDoc(), commishPassword: 'commish-secret-1' });
    ok(su.ok && Object.keys(su.passwords).length === 4, 'set up over HTTPS');
    const CM = su.token;
    ok((await api('POST', '/api/act', CM, { a: { type: 'cm.start' } })).ok, 'started');
    // CORS for the site
    const pre = await req('OPTIONS', '/api/act', { headers: { Origin: SITE, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization, content-type' } });
    ok(pre.status === 204 && pre.headers['access-control-allow-origin'] === SITE, 'CORS preflight from the site passes through Caddy');
    const other = await req('GET', '/api/hello', { headers: { Origin: 'https://evil.example' } });
    ok(other.headers['access-control-allow-origin'] === SITE, 'another site gets no CORS pass (the header names only the league site)');
    const A = (await api('POST', '/api/login', null, { team: 'A', password: su.passwords.A })).token;
    const B = (await api('POST', '/api/login', null, { team: 'B', password: su.passwords.B })).token;
    ok(A && B, 'two teams sign in');
    // compressed JSON for big answers
    const big = await req('GET', '/api/state', { tok: A, headers: { 'Accept-Encoding': 'gzip' } });
    ok(big.status === 200 && big.headers['content-encoding'] === 'gzip' && big.j.ok, 'the room state comes compressed (gzip)');
    // the live stream through the proxy
    const tk = (await api('POST', '/api/ticket', B)).ticket;
    const sB = stream(tk);
    ok(await waitFor(() => sB.events.length >= 1, 5000, 50), 'the live stream opens through Caddy (first event)');
    ok(/text\/event-stream/.test((sB.headers || {})['content-type'] || '') && !(sB.headers || {})['content-encoding'], 'the stream is text/event-stream, not compressed');
    const before = sB.events.length, t0 = Date.now();
    ok((await api('POST', '/api/act', A, { a: { type: 'nominate', pid: 'p3', amt: 100 } })).ok, 'A nominates');
    const got = await waitFor(() => sB.events.length > before && sB.times[sB.times.length - 1], 3000, 20);
    ok(got && got - t0 < 1000, `B's room gets the nomination within a second through the proxy (${got ? got - t0 : '-'} ms)`);
    const lot = (await api('GET', '/api/state', B)).view.lots[0];
    const b2 = sB.events.length, t1 = Date.now();
    ok((await api('POST', '/api/act', B, { a: { type: 'bid', lot: lot.id, amt: 150 } })).ok, 'B bids');
    const got2 = await waitFor(() => sB.events.length > b2 && sB.times[sB.times.length - 1], 3000, 20);
    ok(got2 && got2 - t1 < 1000, `and its own bid comes back on the stream (${got2 ? got2 - t1 : '-'} ms)`);
    // password lockout per address, through the proxy
    let codes = [];
    for (let i = 0; i < 9; i++) codes.push((await req('POST', '/api/login', { body: { team: 'C', password: 'wrong-' + i } })).status);
    ok(codes.slice(0, 8).every((c) => c === 403) && codes[8] === 429, 'eight wrong passwords from one address, then a wait (' + codes.join(',') + ')');
    const okC = await req('POST', '/api/login', { body: { team: 'D', password: su.passwords.D } });
    ok(okC.status === 200, 'another team from the same address still signs in');
    // a restart of the server behind the proxy: the stream ends, a new one picks up, nothing is lost
    const v1 = (await api('GET', '/api/state', CM)).view.v;
    dc('restart', 'auction');
    ok(await waitFor(() => sB.closed, 15000, 100), 'the restart ends the open stream (the browser reconnects by itself)');
    const back = await waitFor(async () => { const r = await req('GET', '/api/status'); return r.status === 200 && r.j.status === 'live'; }, 30000, 300);
    ok(back, 'the server is back behind Caddy after a restart');
    const v2 = (await api('GET', '/api/state', B)).view;
    ok(v2 && v2.v >= v1 && v2.lots[0].bid === 150 && v2.lots[0].by === 'B' && !v2.paused, 'after the restart: the bid, the leader and the sign-in are there, not paused');
    const sB2 = stream((await api('POST', '/api/ticket', B)).ticket);
    ok(await waitFor(() => sB2.events.length >= 1, 5000, 50), 'a new stream opens after the restart');
    const b3 = sB2.events.length;
    ok((await api('POST', '/api/act', A, { a: { type: 'bid', lot: lot.id, amt: 200 } })).ok, 'A bids after the restart');
    ok(await waitFor(() => sB2.events.length > b3, 3000, 20), "and B's new stream gets it");
    sB2.req.destroy();
    // off-machine copies: the offsite profile copies the backups folder
    const bk = await api('POST', '/api/backup-now', CM);
    ok(bk.ok && /\.json$/.test(bk.file), 'a backup on demand: ' + bk.file);
    dc('--profile', 'offsite', 'up', '-d', 'offsite');
    const copied = await waitFor(() => fs.readdirSync(OFF).indexOf(bk.file) >= 0, 30000, 500);
    ok(copied, 'the offsite copier put the backup in the other place');
    if (copied) { const B0 = JSON.parse(fs.readFileSync(path.join(OFF, bk.file), 'utf8')); ok(B0.settings && B0.settings.name === 'HTTPS test' && B0.lots.length === 1, 'and the copy is a whole auction'); }
    // a clean stop of everything, then up again: same auction, same certificate authority
    const t2 = Date.now(); dc('stop');
    ok(Date.now() - t2 < 25000, `docker compose stop is clean (${((Date.now() - t2) / 1000).toFixed(1)} s)`);
    dc('up', '-d', 'auction', 'caddy');
    const up2 = await waitFor(async () => { const r = await req('GET', '/api/status'); return r.status === 200 ? r : null; }, 40000, 400);
    ok(!!up2 && up2.j.status === 'live', 'up again after a stop, same certificate');
    const v3 = (await api('GET', '/api/state', A)).view;
    ok(v3 && v3.lots[0].bid === 200 && v3.lots[0].by === 'A', 'and the same auction');
    const res = await req('GET', '/api/results.csv', { tok: CM });
    ok(res.status === 200 && /text\/csv/.test(res.headers['content-type'] || ''), 'the results file downloads over HTTPS');
  } catch (e) {
    fails++; console.log('FAIL', e.stack || e.message);
  } finally {
    try { dc('--profile', 'offsite', 'down', '-v', '--remove-orphans'); } catch (e) { console.log('cleanup:', e.message); }
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* owned by the container */ }
  }
  console.log(`${n - fails}/${n} HTTPS host checks passed`);
  process.exit(fails ? 1 : 0);
})();
