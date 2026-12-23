// Runs the browser checks in Safari's or Firefox's engine instead of Chrome's, without changing them:
//   DP_BROWSER=webkit NODE_OPTIONS="-r ./tools/test/other_browser.js" node tools/test/auction_manager_browser_check.js
//   node tools/test/all.js room --browser=webkit        (does the same for a whole group)
// The engines have to be installed (npx playwright install webkit firefox): GitHub does that in .github/workflows/site-checks.yml.
// What those two can't do is left out of a check's wishes: Firefox has no phone mode (it keeps the size and the touch), and
// neither knows Chrome's clipboard permissions (Firefox gets a stand-in clipboard, so a copied text can still be read back).
'use strict';
const Module = require('module'), want = process.env.DP_BROWSER;
if (want && want !== 'chromium') {
  const load = Module._load, made = new Map();
  const perms = (p) => want === 'webkit' ? (p || []).filter((x) => x === 'clipboard-read') : [];
  const opts = (o) => { const x = Object.assign({}, o); if (want === 'firefox') delete x.isMobile; if (x.permissions) { x.permissions = perms(x.permissions); if (!x.permissions.length) delete x.permissions; } return x; };
  // (runs in the page) a clipboard that remembers, for the page and the check
  const board = () => { let t = ''; try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (s) => { t = String(s); return Promise.resolve(); }, readText: () => Promise.resolve(t) } }); } catch (e) { /* its own, then */ } };
  // what these two write in the console when a page is left, or a stream cut, in the middle of a request: nobody's mistake
  const NOISE = want === 'webkit' ? /due to access control checks/ : /Cross-Origin Request Blocked.*CORS request did not succeed/s;
  const page = (p) => { const on = p.on.bind(p); p.on = (e, f) => on(e, e === 'pageerror' ? (x) => { if (!NOISE.test(x.message)) f(x); } : e === 'console' ? (m) => { if (!NOISE.test(m.text())) f(m); } : f); return p; };
  const context = async (ctx) => { const np = ctx.newPage.bind(ctx); ctx.newPage = async () => page(await np()); const g = ctx.grantPermissions.bind(ctx); ctx.grantPermissions = (p, o) => { const k = perms(p); return k.length ? g(k, o) : Promise.resolve(); }; if (want === 'firefox') await ctx.addInitScript(board); return ctx; };
  const wrap = (pw) => {
    if (made.has(pw)) return made.get(pw);
    const engine = pw[want], as = { launch: async (o) => {
      const l = Object.assign({}, o); ['args', 'executablePath', 'channel'].forEach((k) => delete l[k]);   // Chrome's own
      const b = await engine.launch(l), nc = b.newContext.bind(b);
      b.newContext = async (x) => context(await nc(opts(x)));
      b.newPage = async (x) => { const c = await b.newContext(x), p = await c.newPage(); p.once('close', () => c.close().catch(() => {})); return p; };
      return b;
    } };
    const out = new Proxy(pw, { get: (t, k) => k === 'chromium' ? as : t[k] }); made.set(pw, out); return out;
  };
  Module._load = function (id) { const m = load.apply(this, arguments); return (id === 'playwright' || id === process.env.PW_PATH) && m && m[want] ? wrap(m) : m; };
}
