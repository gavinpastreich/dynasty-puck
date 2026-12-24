// Every name the code uses exists: a helper that stayed behind when a page moved to a file of its own, a misspelled DP.…,
// a variable nothing reads any more. A page that uses one only on some days is found here, not by its first visitor.
//   node tools/test/check_names.js          (10 s; needs ESLint: npm i -g eslint. Without it: not run, exit 77)
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..', '..');
let Linter; try { Linter = require('eslint').Linter; } catch (e) { try { Linter = require(path.join(require('child_process').execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim(), 'eslint')).Linter; } catch (e2) { console.log('not run: ESLint is not installed here (npm i -g eslint)'); process.exit(77); } }
let n = 0, bad = 0; const fail = (m) => { bad++; if (bad <= 60) console.log('  ✗ ' + m); };
const list = (d, sub) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? (sub && f.name !== 'node_modules' ? list(d + '/' + f.name, sub) : []) : /\.js$/.test(f.name) && !/\.min\.js$/.test(f.name) ? [d + '/' + f.name] : []));
const words = (s) => Object.fromEntries(s.trim().split(/\s+/).map((x) => [x, 'readonly']));
const PAGE = words(`window document localStorage sessionStorage navigator location history setTimeout clearTimeout setInterval clearInterval requestAnimationFrame
  cancelAnimationFrame requestIdleCallback getComputedStyle matchMedia fetch URL URLSearchParams Blob File FileReader Image CustomEvent Event KeyboardEvent MouseEvent MutationObserver History
  IntersectionObserver ResizeObserver performance console innerWidth innerHeight scrollY scrollX scrollTo addEventListener removeEventListener Notification caches self crypto btoa atob TextEncoder
  TextDecoder EventSource AbortController Response Request Headers CSS Element HTMLElement Node screen visualViewport CompressionStream DecompressionStream queueMicrotask ClipboardItem getSelection
  BroadcastChannel PublicKeyCredential clients registration skipWaiting DPA`);
const MORE = words(`DOMParser confirm prompt NodeFilter SVGElement DP StorageEvent PushManager DOMException EventTarget Navigator Document PerformanceObserver Storage
  axe scrollBy HTMLAnchorElement HTMLInputElement HashChangeEvent MessageChannel PointerEvent Touch TouchEvent _t`);   // (only the app that is put away asks with the browser's own boxes; the checks' page functions)
const NODE = words(`require module exports process console Buffer __dirname __filename global globalThis setTimeout clearTimeout setInterval clearInterval setImmediate URL URLSearchParams fetch
  AbortController TextEncoder TextDecoder performance structuredClone crypto queueMicrotask Response Blob FormData WebSocket AbortSignal`);
const rules = (unused) => ({ 'no-undef': 2, 'no-unused-vars': unused ? [2, { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' }] : 0, 'no-dupe-keys': 2, 'no-dupe-args': 2, 'no-duplicate-case': 2, 'no-unreachable': 2, 'no-func-assign': 2,
  'no-const-assign': 2, 'no-self-assign': 2, 'no-dupe-else-if': 2, 'valid-typeof': 2, 'use-isnan': 2, 'no-unsafe-negation': 2, 'no-compare-neg-zero': 2, 'no-sparse-arrays': 2 });
const lint = (files, globals, unused, sourceType) => files.forEach((f) => {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/^#!.*/, ''); n++;
  new Linter().verify(src, [{ files: ['**/*.js'], languageOptions: { ecmaVersion: 2024, sourceType: sourceType || 'script', globals: Object.assign({}, globals, words([...new Set((sourceType ? src.match(/\b__[A-Za-z]\w*/g) || [] : []).concat('Object'))].join(' '))) }, linterOptions: { reportUnusedDisableDirectives: 'off' }, rules: rules(unused) }], { filename: 'x.js' })
    .filter((m) => m.ruleId || m.fatal).forEach((m) => fail(f + ':' + m.line + '  ' + m.message));
});
const APP = /\/parked\/|\/fx[-\w]*\.js$|\/pages-fantasy/, site = list('assets/js', true), both = site.filter((f) => /auction-(core|bots)\.js$|fx-/.test(f));
lint(site.filter((f) => !APP.test(f) && !both.includes(f)).concat('sw.js'), PAGE, true);
lint(both, Object.assign({}, PAGE, NODE, MORE), false); lint(site.filter((f) => APP.test(f) && !both.includes(f)), Object.assign({}, PAGE, MORE), false);   // (used by the server too; the app that is put away)
const tools = list('tools', true); lint(tools, Object.assign({}, PAGE, NODE, MORE), false, 'commonjs');   // (a browser check's page functions use the page's names)

// DP.…, U.…, E.… and ui.…: something, somewhere, defines each one that is used
const code = site.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')]), 
  // (set by files that load later or only some days: this season's game logs, the tournament's, finished seasons, a finished auction's; and by the checks: another day)
  LATER = ['gl', 'wjcLog', 'seasons', 'seasonBook', 'auctionRec', 'nowOverride'], has = { DP: new Set(LATER), U: new Set(), E: new Set(), ui: new Set() };
const OF = { DP: 'DP', U: '(?:DP\\.)?U', E: '(?:DP\\.)?E', ui: '(?:DP\\.)?ui' };
code.concat(list('data').map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8').slice(0, 4000)])).forEach(([, s]) => Object.keys(OF).forEach((k) => { for (const m of s.matchAll(new RegExp('(?<![\\w$.])' + '(?:window\\.)?' + OF[k] + '\\.(\\w+)\\s*(?:=(?!=)|\\+\\+|\\|\\|=)', 'g'))) has[k].add(m[1]); }));
global.document = { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, createElement() { return { getContext() { return null; } }; }, head: { appendChild() {} }, documentElement: { dataset: {} } }; global.addEventListener = () => {};
require('./load.js')(['data/league.js', 'data/prospects.js', 'assets/js/util.js', 'assets/js/engine.js', 'assets/js/ui.js', 'assets/js/charts.js']);
const own = { DP: global.DP, U: global.DP.U, E: global.DP.E, ui: global.DP.ui }; Object.keys(own).forEach((k) => Object.keys(own[k]).forEach((x) => has[k].add(x)));
let used = 0;
code.filter(([f]) => !APP.test(f)).forEach(([f, s]) => Object.keys(OF).forEach((k) => {
  if (k !== 'DP' && new RegExp('(?:function \\w*\\([^)]*\\b|, |var )' + k + '\\b(?= = (?!DP\\.|window\\.DP\\.)|[,)])').test(s) && !new RegExp('\\b' + k + ' = (?:window\\.)?DP\\.' + k + '\\b').test(s)) return;   // (the file's own name of that spelling)
  const seen = new Set(); for (const m of s.matchAll(new RegExp('(?<![\\w$.])' + '(?:window\\.)?' + OF[k] + '\\.(\\w+)', 'g'))) { const x = m[1]; if (seen.has(x)) continue; seen.add(x); used++; if (!has[k].has(x)) fail(f + '  ' + k + '.' + x + ' is used, and nothing defines it'); }
}));
console.log(bad ? '❌ ' + bad + ' names or statements to fix (' + n + ' files read)' : '✅ ' + n + ' files: every name they use exists, ' + used + ' uses of DP, U, E and ui among them');
process.exit(bad ? 1 : 0);
