// Notifications from the league server (Web Push), with the app closed. The Shared league page registers this with a
// scope of its own (assets/push/, where there are no pages), so it never handles the site's pages or requests: the
// offline copy (sw.js) and the league server's /api are untouched. It only shows what the server sends and opens the
// app on a tap. The server sends { title, body, url: '#/...', tag } (tools/app-server/server.js, wpMsg).
// The auction room registers the same file under another scope (assets/aupush/), for the auction server's alerts
// (tools/auction-server/alerts.js): a scope holds one subscription, and each server signs with its own key.
var ROOT = new URL('../', self.location.href).href;   // the app: this file is in its assets/ folder
var page = function (u) { return ROOT + (/^#\/[\w\-./?=&%+~,:]*$/.test(String(u || '')) ? u : '#/app'); };

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('push', function (e) {
  var m = {};
  try { m = e.data ? e.data.json() : {}; } catch (x) { m = { body: e.data ? e.data.text() : '' }; }
  var tag = /^[A-Za-z0-9_-]{1,40}$/.test(String(m.tag || '')) ? m.tag : '';
  var o = { body: String(m.body || '').slice(0, 900), icon: new URL('icon-192.png', self.location.href).href, data: { url: page(m.url), n: m.n } }, reg = self.registration;
  if (tag) { o.tag = tag; o.renotify = true; }   // the same alert again (outbid again) replaces the old one and buzzes
  var show = function (l) {
    // n: the very same message (a server that stopped before it knew this one had arrived sends it again): it stays, with no second buzz
    if (m.n && (l || []).some(function (x) { return x.data && x.data.n === m.n; })) o.renotify = false;
    return reg.showNotification(String(m.title || 'Dynasty Puck').slice(0, 120), o);
  };
  e.waitUntil(tag && m.n && reg.getNotifications ? reg.getNotifications({ tag: tag }).then(show, function () { return show(); }) : show());
});
// a tap: the app's window if one is open (told which page to show), else a new one
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || ROOT + '#/app';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    var c = cs.filter(function (x) { return x.url.indexOf(ROOT) === 0 && !/\/assets\//.test(x.url.slice(ROOT.length)); })[0];
    if (c) { c.postMessage({ dpOpen: url.slice(url.indexOf('#')) }); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
