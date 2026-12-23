// Runs the browser checks in Safari's or Firefox's engine instead of Chrome's, without changing them:
//   DP_BROWSER=webkit NODE_OPTIONS="-r ./tools/test/other_browser.js" node tools/test/auction_manager_browser_check.js
//   node tools/test/all.js room --browser=webkit        (does the same for a whole group)
// The engines have to be installed (npx playwright install webkit firefox): GitHub does that in .github/workflows/site-checks.yml.
// What those two can't do is left out of a check's wishes: Firefox has no phone mode (it keeps the size and the touch), and
// neither knows Chrome's clipboard permissions (Firefox gets a stand-in clipboard, so a copied text can still be read back).
// Checks that open the site as a file (file://.../index.html) get it from a small web server here instead: these two don't let
// a check stand in for a file (page.route), and refuse a file's page nearly every request. A route's pattern still sees file://.
//   DP_BROWSER=http: Chrome, with only that web server in between (to try this file where the other two aren't installed)
'use strict';
const Module = require('module'), want = process.env.DP_BROWSER;
if (want && want !== 'chromium') {
  const load = Module._load, made = new Map();
  const perms = (p) => want === 'http' ? p : want === 'webkit' ? (p || []).filter((x) => x === 'clipboard-read') : [];
  const opts = (o) => { const x = Object.assign({}, o); if (want === 'firefox') delete x.isMobile; if (x.permissions) { x.permissions = perms(x.permissions); if (!x.permissions.length) delete x.permissions; } return x; };
  // (runs in the page) a clipboard that remembers, for the page and the check
  const board = () => { let t = ''; try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (s) => { t = String(s); return Promise.resolve(); }, readText: () => Promise.resolve(t) } }); } catch (e) { /* its own, then */ } };
  const http = require('http'), fs = require('fs'), path = require('path');
  const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
  let base = null;
  const web = () => base || (base = new Promise((done) => { const s = http.createServer((q, r) => { const f = path.normalize(decodeURIComponent(q.url.split('?')[0]));
    fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(b); }); }).listen(0, '127.0.0.1', () => { s.unref(); done(web.at = 'http://127.0.0.1:' + s.address().port); }); }));
  const asFile = (u) => web.at && u.startsWith(web.at + '/') ? 'file://' + u.slice(web.at.length) : null;
  const routes = (x) => { const r = x.route.bind(x); x.route = (pat, h, o) => r(pat, (rt, q) => { const f = asFile(rt.request().url()); if (f && (pat instanceof RegExp ? !new RegExp(pat.source, pat.flags.replace('g', '')).test(f) : typeof pat === 'string' && /^https?:/.test(pat))) return rt.fallback(); return h(rt, q); }, o); };
  // what these two write in the console when a page is left, or a stream cut, in the middle of a request: nobody's mistake
  const NOISE = want === 'webkit' ? /due to access control checks/ : want === 'http' ? /blocked by CORS policy/ : /Cross-Origin Request Blocked.*CORS request did not succeed/s;
  const page = (p) => { const on = p.on.bind(p), go = p.goto.bind(p); routes(p); p.goto = async (u, o) => go(/^file:/.test(u) ? await web() + u.slice(7) : u, o); p.on = (e, f) => on(e, e === 'pageerror' ? (x) => { if (!NOISE.test(x.message)) f(x); } : e === 'console' ? (m) => { if (!NOISE.test(m.text())) f(m); } : f); return p; };
  const context = async (ctx) => { routes(ctx); const np = ctx.newPage.bind(ctx); ctx.newPage = async () => page(await np()); const g = ctx.grantPermissions.bind(ctx); ctx.grantPermissions = (p, o) => { const k = perms(p); return k.length ? g(k, o) : Promise.resolve(); }; if (want === 'firefox') await ctx.addInitScript(board); return ctx; };
  const wrap = (pw) => {
    if (made.has(pw)) return made.get(pw);
    const engine = pw[want === 'http' ? 'chromium' : want], as = { launch: async (o) => {
      const l = Object.assign({}, o); (want === 'http' ? [] : ['args', 'executablePath', 'channel']).forEach((k) => delete l[k]);   // Chrome's own
      const b = await engine.launch(l), nc = b.newContext.bind(b);
      b.newContext = async (x) => context(await nc(opts(x)));
      b.newPage = async (x) => { const c = await b.newContext(x), p = await c.newPage(); p.once('close', () => c.close().catch(() => {})); return p; };
      return b;
    } };
    const out = new Proxy(pw, { get: (t, k) => k === 'chromium' ? as : t[k] }); made.set(pw, out); return out;
  };
  Module._load = function (id) { const m = load.apply(this, arguments); return (id === 'playwright' || id === process.env.PW_PATH) && m && (m[want] || want === 'http') ? wrap(m) : m; };
}
