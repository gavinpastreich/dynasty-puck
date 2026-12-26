/* In front of each separate script the published site keeps (tools/bundle_site.py): only a page from before the bundle asks for those. A browser keeps a
   file for ten minutes, each file its own ten, so right after a release such a page can get some scripts new and some old. util.js sees that when it is
   a new one itself (DP.oldShell); with an old util.js the page said "Loading" for good. The first new script does the same here: fetch the page
   that belongs to it, then open that. On a page that has the mark (window.dpShell) it does nothing. Test: tools/test/switch_check.js, 4 */
(function () {
  var m = document.getElementById('main'), left = 8; if (window.dpShell >= 1 || window.dpGet || !m || !document.getElementById('modal-bg')) return;
  window.dpGet = 1; m.innerHTML = '<p>Getting the new version of the site…</p>';
  (function look() {
    fetch(location.pathname + location.search, { cache: 'reload' }).then(function (r) { return r.ok ? r.text() : ''; }, function () { return ''; }).then(function (t) {
      if (/dpShell/.test(t)) location.reload(); else if (--left > 0) setTimeout(look, 1500);
      else m.innerHTML = '<p>There is a new version of the site, and this page couldn\'t get it yet. Check your connection, then <a href="" onclick="location.reload();return false">try again</a>.</p>';
    });
  })();
})();
