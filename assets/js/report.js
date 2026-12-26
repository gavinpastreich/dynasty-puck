/* Report a problem with a page: the link at the bottom of every page and "Report a problem" in "Jump to". It writes a message
   with the page's address, the date of the data, the device and any error of the page, to copy or share into the league's
   chat. The site sends nothing itself. The auction room has its own, to the commissioner (pages-auctiontest.js). */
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
  DP.reportText = function (said) {
    var r = U.parseHash().route, i = DP.pageInfo && DP.pageInfo(r), h = U.qs('#main h1');
    return ['Dynasty Puck HQ' + (DP.STAGING ? ' (preview)' : '') + ', problem on ' + ((i && i[2]) || (h && h.innerText.trim()) || r) + ':', (said || '').trim(), '', location.href,
      (DP.state.team ? U.teamName(DP.state.team) + ' · ' : '') + 'data from ' + U.builtText(), device()].concat(errs.length ? 'Error: ' + errs.join(' | ') : []).join('\n');
  };
  DP.report = function () {
    ui.modal('<h2>Report a problem</h2><p class="small muted">Say what looks wrong and what you expected. You get a message with the page, the date of the data and your device in it, to paste into the league\'s chat or send to the commissioner. The site sends nothing itself.</p>' +
      '<form id="rep-f"><label for="rep-t">What looks wrong?</label><textarea id="rep-t" class="rep-t" rows="4" maxlength="1500" required></textarea><p class="controls"><button class="btn primary">' + ui.icon('copy') + ' Copy the message</button>' +
      (navigator.share ? '<button type="button" class="btn" id="rep-s">Share it</button>' : '') + '</p></form>');
    var f = U.qs('#rep-f'), t = U.qs('#rep-t'), s = U.qs('#rep-s'); t.focus();
    f.addEventListener('submit', function (e) { e.preventDefault(); if (!t.value.trim()) return; var x = DP.reportText(t.value); ui.closeModal(); U.copy(x, 'Copied. Paste it into the chat'); });
    if (s) s.addEventListener('click', function () { if (!f.reportValidity()) return; navigator.share({ text: DP.reportText(t.value) }).then(function () { ui.closeModal(); }, function () { /* closed again: the text stays */ }); });
  };
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-wrong]')) DP.report(); });
})();
