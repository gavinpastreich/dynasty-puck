/* The prospective fantasy app (assets/js/fx-*.js) is hidden from the site since 2026-12-22: the league is staying with
 * Fantrax for now. Nothing was deleted. index.html just doesn't load the app's scripts, and the menu, search and page
 * links follow (assets/js/app.js shows the section when DP.FX exists). This file knows the scripts and where they go:
 *   node tools/app-server/apppage.js --show    put them back into index.html (the app's section returns on the next deploy)
 *   node tools/app-server/apppage.js --hide    take them out again
 * (its home-screen shortcuts in manifest.json were taken out too: git show 49ca4b1 -- manifest.json has them)
 * The league server (server.js) and the app's own tests always run with the app on, through withApp() and appOn(). */
'use strict';
const fs = require('fs'), path = require('path'), url = require('url');
const FILES = ['fx-core', 'fx-pages', 'fx-trade', 'fx-off', 'fx-admin', 'fx-card', 'fx-season', 'fx-score', 'fx-news', 'fx-lab', 'fx-sched', 'fx-cmtools', 'fx-roll', 'fx-sync', 'fx-net'];
const MARK = '  <!-- fantasy-app: hidden since 2026-12-22 (tools/app-server/apppage.js puts it back) -->\n';
const TAGS = FILES.map((f) => '  <script src="assets/js/' + f + '.js"></script>\n').join('');
const withApp = (html) => String(html).replace(MARK, () => TAGS);
const withoutApp = (html) => String(html).replace(TAGS, () => MARK);
// a Playwright context in which the site is opened with the app on (a local address, or index.html straight from disk)
const appOn = (ctx) => ctx.route((u) => /(^|\/)(index\.html)?$/.test(u.pathname) && (u.protocol === 'file:' || /^(localhost|127\.0\.0\.1)$/.test(u.hostname)), async (r) => {
  if (r.request().resourceType() !== 'document') return r.fallback();
  const u = r.request().url();
  if (/^file:/.test(u)) return r.fulfill({ contentType: 'text/html; charset=utf-8', body: withApp(fs.readFileSync(url.fileURLToPath(u.split(/[?#]/)[0]), 'utf8')) });
  const res = await r.fetch(); return r.fulfill({ response: res, body: withApp(await res.text()) });
});
module.exports = { FILES, withApp, withoutApp, appOn };
if (require.main === module) {
  const f = path.join(__dirname, '..', '..', 'index.html'), was = fs.readFileSync(f, 'utf8'), a = process.argv[2];
  if (a !== '--show' && a !== '--hide') { console.log('node tools/app-server/apppage.js --show | --hide'); process.exit(1); }
  const now = a === '--show' ? withApp(was) : withoutApp(was);
  if (now !== was) fs.writeFileSync(f, now);
  const on = now.indexOf(TAGS) >= 0; console.log('index.html: the fantasy app is ' + (on ? 'shown' : 'hidden') + (now === was ? ' (no change)' : ''));
  if (on !== (a === '--show')) { console.error('index.html has neither the marker nor the app\'s scripts in order: edit it by hand'); process.exit(1); }
}
