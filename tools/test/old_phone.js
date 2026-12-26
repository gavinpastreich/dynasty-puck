// An older phone, for the checks: what an iPhone on iOS 15.0 / Chrome 95 ('old') or an iPhone on iOS 15.8 to 16.1 ('mid') doesn't
// know is taken away from this machine's Chromium. In the style sheet and the scripts such a name is spelled wrong, which a
// browser treats just like one it has never heard of (a rule with an unknown selector goes, a color-mix() with a variable in it
// empties the property, @supports says no); a script's missing objects are deleted before the page loads.
//   await old(context, 'old')       before the first page of a context is opened, on pages served over http
// Which browser knows what: MDN's browser-compat-data 8.1.14, read on December 23, 2026 (docs/BUILD_NOTES.md, "Older phones").
'use strict';
const cp = require('child_process'), path = require('path'), ROOT = path.join(__dirname, '..', '..');
// [what, how it is spelled instead, known on iOS from, in Chrome from]
const CSS = [
  [/color-mix\(/g, 'x-mix(', 16.2, 111], [/:has\(/g, ':x-has(', 15.4, 105], [/:focus-visible/g, ':x-focus-visible', 15.4, 86], [/::backdrop/g, '::x-backdrop', 15.4, 32], [/:fullscreen/g, ':x-fullscreen', 99, 71],
  [/@container/g, '@x-container', 16, 105], [/container-type:/g, 'x-container-type:', 16, 105], [/(\d)cq(w|i|h|b)\b/g, '$1xq$2', 16, 105], [/(\d)([dsl])vh\b/g, '$1x$2vh', 15.4, 108], [/(\d)lh\b/g, '$1xlh', 16.4, 109], [/@layer/g, '@x-layer', 15.4, 99],
  [/text-wrap:/g, 'x-text-wrap:', 17.4, 114], [/field-sizing:/g, 'x-field-sizing:', 26.2, 123], [/(overflow(?:-[xy])?:\s*)clip/g, '$1x-clip', 16, 90], [/overflow-wrap:\s*anywhere/g, 'overflow-wrap: x-anywhere', 15.4, 80], [/accent-color:/g, 'x-accent-color:', 15.4, 93],
  [/(^|[;{\s])(appearance|mask|mask-image|print-color-adjust):/g, '$1x-$2:', 15.4, 120], [/(^|[;{\s])(backdrop-filter|user-select|line-clamp):/g, '$1x-$2:', 18, 0], [/scrollbar-width:/g, 'x-scrollbar-width:', 18.2, 121], [/overscroll-behavior/g, 'x-overscroll-behavior', 16, 63],
  [/([;{\s])(rotate|scale|translate):/g, '$1x-$2:', 14.1, 104], [/@starting-style/g, '@x-starting-style', 17.5, 117], [/light-dark\(/g, 'x-light-dark(', 17.5, 123],
];
const JS = `(() => {
  const gone = (o, ks) => ks.split(' ').forEach((k) => { try { if (o) delete o[k]; } catch (e) { /* not here */ } });
  const mid = MID;
  gone(window, 'CompressionStream DecompressionStream PushManager Notification requestIdleCallback cancelIdleCallback OffscreenCanvas startViewTransition scheduler Iterator WakeLock CloseWatcher Navigation navigation URLPattern CSSContainerRule ToggleEvent showOpenFilePicker showSaveFilePicker');
  gone(Navigator.prototype, 'wakeLock vibrate setAppBadge clearAppBadge connection userActivation userAgentData scheduling deviceMemory permissions' + (mid ? '' : ' locks'));
  gone(ServiceWorkerRegistration.prototype, 'pushManager showNotification sync periodicSync');
  gone(Array.prototype, 'toSorted toReversed toSpliced with'); gone(Object, 'groupBy'); gone(Map, 'groupBy'); gone(Array, 'fromAsync'); gone(Promise, 'withResolvers try'); gone(String.prototype, 'isWellFormed toWellFormed'); gone(URL, 'canParse parse');
  gone(Set.prototype, 'union intersection difference symmetricDifference isSubsetOf isSupersetOf isDisjointFrom'); gone(AbortSignal, 'any timeout');
  gone(Element.prototype, 'requestFullscreen checkVisibility getHTML setHTMLUnsafe'); gone(Document.prototype, 'exitFullscreen fullscreenElement fullscreenEnabled startViewTransition'); gone(HTMLElement.prototype, 'showPopover hidePopover togglePopover popover');
  gone(HTMLInputElement.prototype, 'showPicker'); gone(HTMLSelectElement.prototype, 'showPicker'); gone(CanvasRenderingContext2D.prototype, 'letterSpacing wordSpacing fontKerning reset createConicGradient filter roundRect');
  if (!mid) {
    gone(window, 'structuredClone BroadcastChannel HTMLDialogElement'); gone(Array.prototype, 'at findLast findLastIndex'); gone(String.prototype, 'at'); gone(Object.getPrototypeOf(Int8Array.prototype), 'at findLast findLastIndex'); gone(Object, 'hasOwn');
    gone(Crypto.prototype, 'randomUUID'); gone(HTMLFormElement.prototype, 'requestSubmit'); gone(HTMLElement.prototype, 'inert'); gone(Intl, 'supportedValuesOf');
    const make = document.createElement; Document.prototype.createElement = function (n, o) { return make.call(this, /^dialog$/i.test(n) ? 'x-dialog' : n, o); };   // (an element like any other there)
  }
})();`;
function css(text, as) { const L = as === 'mid' ? [15.8, 0] : [15.0, 95]; return CSS.reduce((t, x) => L[0] < x[2] || L[1] && L[1] < x[3] ? t.replace(x[0], x[1]) : t, text); }
// the style sheet as it is published (tools/old_css.py)
let made = null; const sheet = () => made || (made = cp.execFileSync('python3', [path.join(ROOT, 'tools/old_css.py'), path.join(ROOT, 'assets/app.css')], { encoding: 'utf8', maxBuffer: 1 << 26 }));
module.exports = async function (ctx, as) {
  const sheet0 = sheet(); await ctx.route(/\/assets\/app\.css/, (r) => r.fulfill({ contentType: 'text/css', body: as === 'now' ? sheet0 : css(sheet0, as) })); if (as === 'now') return;
  await ctx.route(/\/assets\/js\/[^?]+\.js|\/index\.html|\/(\?[^#]*)?$/, async (r) => { const a = await r.fetch(); return r.fulfill({ response: a, body: (await a.text()).replace(/color-mix\(/g, 'x-mix(').replace(/:has\(/g, ':x-has(').replace(/selector\(:/g, 'selector(:x-') }); });
  await ctx.addInitScript(JS.replace('MID', as === 'mid'));
};
module.exports.css = css; module.exports.sheet = sheet;
