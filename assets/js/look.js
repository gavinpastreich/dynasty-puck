/* Dynasty Puck HQ - the look of the site as it was chosen on the Settings page (pages-settings.js), for every page from the
   first one on: the accent in your team's color, and what follows the device or another tab. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, S = U.store;

  // ------------------------------------------------------------ the accent in your team's color
  // The team colors are made for a badge with white letters. As text and thin lines on the site's own backgrounds a color
  // needs 4.5:1 against the least helpful of them, so it is made lighter (dark theme) or darker (light theme) until it has it.
  var GROUND = { d: ['#0d1117', '#161b22', '#1c2330'], l: ['#f6f8fa', '#ffffff', '#f3f4f6'] };   // --bg, --card, --card2
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
  function lum(c) { var a = c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; }
  DP.contrast = function (a, b) { var x = lum(rgb(a)), y = lum(rgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  DP.tint = function (color) {
    var hex = /^#[0-9a-f]{3}$/i.test(color) ? color.replace(/[0-9a-f]/gi, '$&$&') : color.slice(0, 7), out = {};
    ['d', 'l'].forEach(function (th) {
      var to = th === 'd' ? 255 : 0, c = rgb(hex), h = hex;
      for (var k = 0; k <= 100; k++) {
        h = '#' + c.map(function (v) { return ('0' + Math.round(v + (to - v) * k / 100).toString(16)).slice(-2); }).join('');
        if (GROUND[th].every(function (g) { return DP.contrast(h, g) >= 4.6; })) break;
      }
      out[th] = h;
    });
    return out;
  };
  DP.applyLook = function () {
    var L = S.get('look', {}) || {}, t = L.accent === 'team' && DP.state.team, now = t ? DP.tint(U.teamColor(t)) : null, was = S.get('tint', null);
    if (JSON.stringify(now) !== JSON.stringify(was)) S.set('tint', now);
    if (window.dpLook) window.dpLook();
  };
  // the device changes between day and night, or another tab changed the look
  if (window.matchMedia) { try { matchMedia('(prefers-color-scheme: light)').addEventListener('change', function () { if (S.get('theme', null) === 'auto') { window.dpLook(); DP.renderSoon(); } }); } catch (e) { /* old browser: at the next visit */ } }
  window.addEventListener('storage', function (e) { if (/^dps?_(theme|look|tint)$/.test(e.key || '') && window.dpLook) window.dpLook(); });
})();
