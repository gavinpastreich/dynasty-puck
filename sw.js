// Dynasty Puck HQ offline copy. Network first for every file on this site, so the nightly data and new code show up
// right away; the copy saved on the device is used only when the network fails or takes more than 4 seconds (a rink
// with bad signal). Other sites (NHL headshots, Fantrax, the live score file) are never touched.
var CACHE = 'dp-v1';
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (/\/staging\//.test(new URL(req.url).pathname)) return; // the preview copy is always fetched fresh
  if (/^\?look=/.test(new URL(req.url).search)) return;   // is there a newer version of the site? (app.js, lookNewer). Not by req.cache: Firefox can say 'no-store' for the page itself
  if (/\.mp4$/.test(new URL(req.url).pathname)) return;   // a film comes in pieces, which can't be kept, and is too big for the offline copy
  if (/\/api\//.test(new URL(req.url).pathname)) return; // a server's live data (the auction room's stream) is never saved
  // a part of the site asked for once more after it failed (&try=2: app.js, loadPart) is the same file: kept under its own name,
  // the only one the next visit asks for
  var key = /&try=\d+$/.test(req.url) ? req.url.replace(/&try=\d+$/, '') : req;
  e.respondWith(caches.open(CACHE).catch(function () { return null; }).then(function (cache) {
    if (!cache) return fetch(req);   // the browser can't open its saved files (a full or broken disk): the site still works
    var net = fetch(req).then(function (res) {
      if (res && res.ok && res.type === 'basic') {
        var kept = cache.put(key, res.clone()).then(function () { return prune(cache, req.url); }).catch(function () {});
        // the browser waits until the file is saved: Safari stops this worker soon after the last page of the site is closed, and a file half saved by
        // then was missing from the next visit without a connection. (Too late to ask once the page has its answer: then as before)
        try { e.waitUntil(kept); } catch (x) {}
      }
      // a versioned file that is gone from the site (it went a version back, and this page is still the newer one): the copy
      // on this device is exactly the one the page asks for
      if (res && res.status === 404 && /[?&]v=/.test(req.url)) return cache.match(key).then(function (r) { return r || res; });
      // the site itself is out of order (GitHub's "503"): the copy on this device, when there is one
      if (res && res.status >= 500) return cache.match(key).then(function (r) { return r || res; });
      return res;
    });
    return new Promise(function (resolve, reject) {
      var done = false, fin = function (r) { if (!done && r) { done = true; resolve(r); } };
      var timer = setTimeout(function () { cache.match(key).then(fin); }, 4000);
      net.then(function (r) { clearTimeout(timer); fin(r); }, function (err) {
        clearTimeout(timer);
        cache.match(key).then(function (r) { if (r) fin(r); else if (!done) { done = true; reject(err); } });
      });
    });
  }));
});
// a versioned file (name?v=<hash>, e.g. a minified app bundle) replaces its older copies, so the saved copy doesn't grow
// with every release. The bundle also replaces the separate scripts and the plain style sheet kept from before there was one
function prune(cache, url) {
  var u = new URL(url.replace(/&try=\d+$/, '')), all = /\/assets\/app\.min\.js$/.test(u.pathname), at = u.pathname.replace(/app\.min\.js$/, '');
  if (!/[?&]v=/.test(u.search)) return;
  return cache.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) {
      var o = new URL(k.url); if (o.pathname === u.pathname) return o.search !== u.search;
      return all && !o.search && (o.pathname === at + 'app.css' || o.pathname.indexOf(at + 'js/') === 0);
    }).map(function (k) { return cache.delete(k); }));
  });
}
