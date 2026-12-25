// Every name the code uses exists: a helper that stayed behind when a page moved to a file of its own, a misspelled DP.…,
// a variable nothing reads any more, two functions with one name in one place. A page that uses one only on some days is found here, not by its first visitor.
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
  BroadcastChannel PublicKeyCredential clients registration skipWaiting DPA DPD`);
const MORE = words(`DOMParser confirm prompt NodeFilter SVGElement DP StorageEvent PushManager DOMException EventTarget Navigator Document PerformanceObserver Storage
  axe scrollBy HTMLAnchorElement HTMLInputElement HashChangeEvent MessageChannel PointerEvent Touch TouchEvent _t`);   // (only the app that is put away asks with the browser's own boxes; the checks' page functions)
const NODE = words(`require module exports process console Buffer __dirname __filename global globalThis setTimeout clearTimeout setInterval clearInterval setImmediate URL URLSearchParams fetch
  AbortController TextEncoder TextDecoder performance structuredClone crypto queueMicrotask Response Blob FormData WebSocket AbortSignal`);
const rules = (unused) => ({ 'no-undef': 2, 'no-unused-vars': unused ? [2, { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' }] : 0, 'no-dupe-keys': 2, 'no-dupe-args': 2, 'no-duplicate-case': 2, 'no-unreachable': 2, 'no-func-assign': 2,
  'no-const-assign': 2, 'no-self-assign': 2, 'no-dupe-else-if': 2, 'valid-typeof': 2, 'use-isnan': 2, 'no-unsafe-negation': 2, 'no-compare-neg-zero': 2, 'no-sparse-arrays': 2, 'no-redeclare': [2, { builtinGlobals: false }] });
const lint = (files, globals, unused, sourceType) => files.forEach((f) => {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/^#!.*/, ''); n++;
  new Linter().verify(src, [{ files: ['**/*.js'], languageOptions: { ecmaVersion: 2024, sourceType: sourceType || 'script', globals: Object.assign({}, globals, words([...new Set((sourceType ? src.match(/\b__[A-Za-z]\w*/g) || [] : []).concat('Object'))].join(' '))) }, linterOptions: { reportUnusedDisableDirectives: 'off' }, rules: rules(unused) }], { filename: 'x.js' })
    // (two functions of one name in one place: the later one is used everywhere, also by the code written for the first. A `var` said twice is fine)
    .filter((m) => m.ruleId === 'no-redeclare' ? /\bfunction $/.test(src.split('\n')[m.line - 1].slice(0, m.column - 1)) : m.ruleId || m.fatal).forEach((m) => fail(f + ':' + m.line + '  ' + m.message));
});
const APP = /\/parked\/|\/fx[-\w]*\.js$|\/pages-fantasy/, site = list('assets/js', true), both = site.filter((f) => /auction-(core|bots)\.js$|draft-core\.js$|\/(paint|badge)\.js$|fx-/.test(f));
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
// The Dashboard is drawn before the code of the other pages is there (index.html's `part:` blocks). What a first-page file takes from a later one it has to
// ask for first (DP.x && …, DP.x ? … : …, if (!DP.x) …): on 2026-12-24 five teams' Dashboard was without "What needs me today", which called two of them
{
  const part = {}, FIRST = [], from = {}; let cur = '';
  fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').split('\n').forEach((l) => { const p = /<!-- part:(\w+)/.exec(l), f = /<script src="(assets\/js\/[\w-]+\.js)"/.exec(l); if (p) cur = p[1]; if (/<!-- \/part:/.test(l)) cur = ''; if (f) part[f[1]] = cur; });
  // used only once the rest is there: a page of its own (Pickup Planner, Injuries & Lines), a deal typed, kept or opened (deals.js waits for it), the search box's own list
  const OK = { callUp: 'jump.js', yourPicks: 'jump.js', iceView: 'pages-lines.js', noOppText: 'pages-pickup.js', lenses: 'deals.js', tradeCode: 'deals.js jump.js', summerStep: 'needs.js' };
  const mine = code.filter(([f]) => f in part), key = (k, x) => k + '.' + x;
  mine.forEach(([f, s]) => ['DP', 'U', 'E', 'ui'].forEach((k) => { for (const m of s.matchAll(new RegExp('(?<![\\w$.])' + OF[k] + '\\.(\\w+)\\s*=(?!=)', 'g'))) (from[key(k, m[1])] = from[key(k, m[1])] || new Set()).add(part[f]); }));
  mine.filter(([f]) => !part[f]).forEach(([f, s]) => { FIRST.push(f); ['DP', 'U', 'E', 'ui'].forEach((k) => { for (const m of s.matchAll(new RegExp('(?<![\\w$.])' + OF[k] + '\\.(\\w+)', 'g'))) {
    const x = m[1], d = from[key(k, x)]; if (!d || d.has('') || Object.keys(own[k]).includes(x) && k !== 'DP' || (OK[x] || '').includes(path.basename(f))) continue;
    const before = s.slice(Math.max(0, m.index - 600), m.index), after = s.slice(m.index + m[0].length); if (/^\s*(&&|\|\||\?|\)|=[^=])/.test(after) || new RegExp('\\.' + x + '\\b(?!\\()').test(before)) continue;
    fail(f + ':' + s.slice(0, m.index).split('\n').length + '  ' + key(k, x) + ' comes with a later part (' + [...d].join(', ') + '): ask if it is there first');
  } }); });
  if (FIRST.length < 20 || Object.values(part).filter((p) => p === 'rest').length < 30) fail('index.html: its parts could not be read');
}
// A page with a <style> of its own (a string in its file: '.rm-card{…}') has its class names for itself: app.css is on every page, so a rule in it for
// the same name draws on that page too (2026-12-24: the pieces of a player's card and the pieces of an auction room were both .pz)
{
  const css = fs.readFileSync(path.join(ROOT, 'assets/app.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{[^{}]*\}/g, '{}'), has1 = new Set([...css.matchAll(/[.#][a-zA-Z][\w-]*/g)].map((m) => m[0])); let own1 = 0;
  code.filter(([f]) => !APP.test(f)).forEach(([f, s]) => new Set([...s.matchAll(/['"`}]([.#][a-z][\w-]*)\{[a-z-]+:/g)].map((m) => m[1])).forEach((c) => { own1++; if (has1.has(c)) fail(f + '  ' + c + ' is in the page\'s own <style> and in assets/app.css: give one of them another name'); }));
  if (has1.size < 1000 || own1 < 50) fail('app.css or the pages\' own styles could not be read');
}
// A tap that the whole document listens for goes by a mark on the button (data-…). The same mark written by another file sets it off as well: on
// 2026-12-24 "your turn" in the auction room (data-turn) also turned over a player's card that wasn't there. Marks used from several files on purpose:
{
  const SHARED = ['data-myteam', 'data-act', 'data-pid', 'data-remind', 'data-spot', 'data-report', 'data-flowbtn', 'data-watch', 'data-cmp', 'data-wrong', 'data-tip', 'data-words'], live = code.filter(([f]) => !APP.test(f)); let marks = 0;
  live.forEach(([f, s]) => { for (const m of s.matchAll(/document\.addEventListener\('(?:click|change|input|pointerdown|keydown|submit)', function \(\w*\) \{([\s\S]*?)\n {2}\}/g)) new Set([...m[1].matchAll(/(?:closest|matches)\('\[(data-[\w-]+)\]'\)/g)].map((x) => x[1])).forEach((d) => {
    marks++; if (!SHARED.includes(d)) live.filter(([g, t]) => g !== f && new RegExp('[ \'"]' + d + '(?:=|")').test(t)).forEach(([g]) => fail(g + '  writes ' + d + ', which ' + f + ' listens for on the whole page: give it another name'));
  }); });
  if (marks < 12) fail('the marks the document listens for could not be read');
}
// One name on DP is made in one file. Made anew in a second one, the later one is there for both: on 2026-12-25 the search box's list of cards was
// DP.CARDS, as the looks of a player's card, and after one search every player had the classic card again. (DP.x = DP.x || …, and a wrap of the first, are fine)
{
  const made = {}; code.filter(([f]) => !APP.test(f)).forEach(([f, s]) => { for (const m of s.matchAll(/(?<![\w$.])(?:window\.)?DP\.(\w+) = (?=\[|\{|function)([^;]*)/g)) if (!m[2].includes('DP.' + m[1])) (made[m[1]] = made[m[1]] || new Set()).add(f); });
  if (Object.keys(made).length < 300) fail('what the files make on DP could not be read');
  Object.keys(made).forEach((x) => { if (made[x].size > 1) fail('DP.' + x + ' is made in ' + [...made[x]].join(' and in ') + ': the later one is there for both'); });
}
console.log(bad ? '❌ ' + bad + ' names or statements to fix (' + n + ' files read)' : '✅ ' + n + ' files: every name they use exists, ' + used + ' uses of DP, U, E and ui among them');
process.exit(bad ? 1 : 0);
