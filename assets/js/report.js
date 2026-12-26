/* Report a problem with a page: the link at the bottom of every page and "Report a problem" in "Jump to". It writes a message
   with the page's address, the date of the data, the device and any error of the page, to copy or share into the league's
   chat. The site sends nothing itself. An auction on a server has its own, to the commissioner
   (pages-auctiontest.js); one on this device has this one, with where that auction stands. */
(function () {
  var DP = window.DP, U = DP.U, ui = DP.ui, errs = [];
  var err = function (m) { m = String(m || '').split('\n')[0].slice(0, 160); if (m && errs.indexOf(m) < 0) errs = errs.concat(m).slice(-3); };
  window.addEventListener('error', function (e) { if (e.message) err(e.message + (e.filename ? ' (' + e.filename.replace(/^.*\/|\?.*$/g, '') + ':' + e.lineno + ')' : '')); });
  window.addEventListener('unhandledrejection', function (e) { err(e.reason && e.reason.message || e.reason); });
  function device() {
    var ua = navigator.userAgent, D = document.documentElement.dataset, on = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac OS/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'computer';
    var br = /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Edg/.test(ua) ? 'Edge' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '';
    return [on + (br ? ', ' + br : ''), window.innerWidth + ' × ' + window.innerHeight, D.theme + ' mode', D.text ? (D.text === 'xl' ? 'largest' : 'larger') + ' text' : '', navigator.onLine === false ? 'offline' : ''].filter(Boolean).join(' · ');
  }
  // where the auction on this device stands: "Practice auction from Dec 26, 9:05 AM: 23 sold, 12 up, paused"
  function room() {
    if (!DP.AU) return ''; var P = DP.AU.P, c = DP.AU.conn; if (!P || !c || c.mode !== 'practice') return '';
    return 'Practice auction' + (P.created ? ' from ' + new Date(P.created).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '') + ': ' + P.done.filter(function (d) { return !d.ret && !d.void; }).length + ' sold, ' + P.lots.length + ' up' + (P.status === 'setup' ? ', not open yet' : P.status === 'done' ? ', over' : P.paused ? ', paused' : '');
  }
  DP.reportText = function (said) {
    var r = U.parseHash().route, i = DP.pageInfo && DP.pageInfo(r), h = U.qs('#main h1');
    return ['Dynasty Puck HQ' + (DP.STAGING ? ' (preview)' : '') + ', problem on ' + (/^auction-/.test(r) ? 'Auction, ' : '') + ((i && i[2]) || (h && h.innerText.trim()) || r) + ':', (said || '').trim(), '', location.href,
      /^auction-/.test(r) ? room() : '',
      (DP.state.team ? U.teamName(DP.state.team) + ' · ' : '') + 'data from ' + U.builtText(), device()].filter(function (x, i) { return x || i < 3; }).concat(errs.length ? 'Error: ' + errs.join(' | ') : []).join('\n');
  };
  DP.report = function () {
    ui.modal('<h2>Report a problem</h2><p class="small muted">Say what looks wrong and what you expected. You get a message with the page, the date of the data and your device in it, to ' + (/^auction-/.test(U.parseHash().route) && (DP.meta || {}).auctionRoom !== 'menu' ? 'send to whoever gave you the link to the auction room' : 'paste into the league\'s chat or send to the commissioner') + '. The site sends nothing itself.</p>' +
      '<form id="rep-f"><label for="rep-t">What looks wrong?</label><textarea id="rep-t" class="rep-t" rows="4" maxlength="1500" required></textarea><p class="controls"><button class="btn primary">' + ui.icon('copy') + ' Copy the message</button>' +
      (navigator.share ? '<button type="button" class="btn" id="rep-s">Share it</button>' : '') + '</p></form>');
    var f = U.qs('#rep-f'), t = U.qs('#rep-t'), s = U.qs('#rep-s'); t.focus();
    f.addEventListener('submit', function (e) { e.preventDefault(); if (!t.value.trim()) return; var x = DP.reportText(t.value); ui.closeModal(); U.copy(x, 'Copied. Paste it into a message'); });
    if (s) s.addEventListener('click', function () { if (!f.reportValidity()) return; navigator.share({ text: DP.reportText(t.value) }).then(function () { ui.closeModal(); }, function () { /* closed again: the text stays */ }); });
  };
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-wrong]')) DP.report(); });
})();
