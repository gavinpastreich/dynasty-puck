/* Dynasty Puck HQ - a QR code drawn on this device: DP.qr(text) -> SVG text, or null when the text is too long for one a phone
   can read off a screen (over 1,732 bytes: version 30, 137 squares a side). Bytes, error level L, the mask with the lowest
   penalty, as ISO/IEC 18004 has it. Nothing is loaded or sent anywhere. Checked against a reader (docs/BUILD_NOTES.md) and,
   by the fingerprints of three codes, in tools/test/settings_check.js. */
(function () {
  'use strict';
  var DP = window.DP = window.DP || {}, MAX = 30;
  // error correction bytes per block, and blocks, for level L, versions 1 to 30
  var EC = [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30], BL = [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15];
  function aligns(v) { if (v < 2) return []; var n = Math.floor(v / 7) + 2, step = Math.floor((v * 4 + n * 2 + 1) / (n * 2 - 2)) * 2, r = [6], a = []; for (var i = 0, p = v * 4 + 10; i < n - 1; i++, p -= step) a.unshift(p); return r.concat(a); }
  function room(v) { var r = (16 * v + 128) * v + 64, n; if (v > 1) { n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v > 6) r -= 36; } return r >> 3; }   // bytes a version holds, error correction included
  function mul(x, y) { var z = 0; for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z; }
  function gen(n) { var g = [], i, j, root = 1; for (i = 0; i < n; i++) g.push(i === n - 1 ? 1 : 0); for (i = 0; i < n; i++) { for (j = 0; j < n; j++) { g[j] = mul(g[j], root); if (j + 1 < n) g[j] ^= g[j + 1]; } root = mul(root, 2); } return g; }
  function rest(data, g) { var r = g.map(function () { return 0; }); data.forEach(function (b) { var f = b ^ r.shift(); r.push(0); g.forEach(function (c, i) { r[i] ^= mul(c, f); }); }); return r; }

  // the text as the code's bytes, blocks interleaved
  function bytes(text, v) {
    var s = unescape(encodeURIComponent(text)), cap = room(v) - EC[v - 1] * BL[v - 1], bits = [], put = function (x, n) { for (var i = n - 1; i >= 0; i--) bits.push((x >>> i) & 1); };
    put(4, 4); put(s.length, v < 10 ? 8 : 16); for (var i = 0; i < s.length; i++) put(s.charCodeAt(i), 8);
    put(0, Math.min(4, cap * 8 - bits.length)); while (bits.length % 8) bits.push(0);
    var d = []; for (i = 0; i < bits.length; i += 8) d.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (i = 0; d.length < cap; i++) d.push(i % 2 ? 0x11 : 0xEC);
    var nb = BL[v - 1], all = room(v), short = nb - all % nb, len = Math.floor(all / nb) - EC[v - 1], g = gen(EC[v - 1]), D = [], C = [], out = [], at = 0;
    for (i = 0; i < nb; i++) { var b = d.slice(at, at += len + (i < short ? 0 : 1)); D.push(b); C.push(rest(b, g)); }
    for (i = 0; i <= len; i++) D.forEach(function (x) { if (i < x.length) out.push(x[i]); });
    for (i = 0; i < g.length; i++) C.forEach(function (x) { out.push(x[i]); });
    return out;
  }
  var MASK = [function (x, y) { return (x + y) % 2; }, function (x, y) { return y % 2; }, function (x) { return x % 3; }, function (x, y) { return (x + y) % 3; }, function (x, y) { return (Math.floor(x / 3) + Math.floor(y / 2)) % 2; },
    function (x, y) { return x * y % 2 + x * y % 3; }, function (x, y) { return (x * y % 2 + x * y % 3) % 2; }, function (x, y) { return ((x + y) % 2 + x * y % 3) % 2; }];

  // the squares: [row][column] = 1 dark, 0 light
  function grid(text) {
    var need = unescape(encodeURIComponent(text)).length, v = 1; while (v <= MAX && need + (v < 10 ? 2 : 3) > room(v) - EC[v - 1] * BL[v - 1]) v++;
    if (v > MAX) return null;
    var n = v * 4 + 17, M = [], F = [], x, y, i, j; for (y = 0; y < n; y++) { M.push(new Uint8Array(n)); F.push(new Uint8Array(n)); }
    var fix = function (cx, cy, on) { if (cx < 0 || cy < 0 || cx >= n || cy >= n) return; M[cy][cx] = on ? 1 : 0; F[cy][cx] = 1; };
    for (i = 0; i < n; i++) { fix(6, i, i % 2 === 0); fix(i, 6, i % 2 === 0); }
    [[3, 3], [n - 4, 3], [3, n - 4]].forEach(function (c) { for (i = -4; i <= 4; i++) for (j = -4; j <= 4; j++) { var d = Math.max(Math.abs(i), Math.abs(j)); fix(c[0] + i, c[1] + j, d !== 2 && d !== 4); } });
    var A = aligns(v); A.forEach(function (ax, a) { A.forEach(function (ay, b) { if ((!a && !b) || (!a && b === A.length - 1) || (a === A.length - 1 && !b)) return; for (i = -2; i <= 2; i++) for (j = -2; j <= 2; j++) fix(ax + i, ay + j, Math.max(Math.abs(i), Math.abs(j)) !== 1); }); });
    var format = function (mask) {   // level L is 01
      var d = 8 | mask, r = d; for (i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      var f = (d << 10 | r) ^ 0x5412, b = function (k) { return (f >>> k) & 1; };
      for (i = 0; i <= 5; i++) fix(8, i, b(i)); fix(8, 7, b(6)); fix(8, 8, b(7)); fix(7, 8, b(8)); for (i = 9; i < 15; i++) fix(14 - i, 8, b(i));
      for (i = 0; i < 8; i++) fix(n - 1 - i, 8, b(i)); for (i = 8; i < 15; i++) fix(8, n - 15 + i, b(i)); fix(8, n - 8, 1);
    };
    format(0);
    if (v > 6) { var r = v; for (i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25); var f = v << 12 | r; for (i = 0; i < 18; i++) { fix(n - 11 + i % 3, Math.floor(i / 3), (f >>> i) & 1); fix(Math.floor(i / 3), n - 11 + i % 3, (f >>> i) & 1); } }
    var B = bytes(text, v), k = 0;
    for (var right = n - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (i = 0; i < n; i++) for (j = 0; j < 2; j++) { x = right - j; y = (right + 1) & 2 ? i : n - 1 - i; if (!F[y][x] && k < B.length * 8) { M[y][x] = (B[k >> 3] >>> (7 - (k & 7))) & 1; k++; } } }
    var flip = function (m) { for (y = 0; y < n; y++) for (x = 0; x < n; x++) if (!F[y][x] && !MASK[m](x, y)) M[y][x] ^= 1; };
    var cost = function () {
      var p = 0, dark = 0, line = function (get) {
        var run = 0, c = -1, h = 0; for (var q = 0; q < n; q++) {
          var s = get(q); if (s === c) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else { c = s; run = 1; }
          h = ((h << 1) | s) & 0x7FF; if (q >= 10 && (h === 0x5D0 || h === 0x05D)) p += 40;
        }
      };
      for (y = 0; y < n; y++) { line(function (q) { return M[y][q]; }); line(function (q) { return M[q][y]; }); for (x = 0; x < n; x++) { dark += M[y][x]; if (x && y && M[y][x] === M[y - 1][x] && M[y][x] === M[y][x - 1] && M[y][x] === M[y - 1][x - 1]) p += 3; } }
      return p + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
    };
    var best = 0, low = Infinity; for (var m = 0; m < 8; m++) { flip(m); format(m); var c = cost(); if (c < low) { low = c; best = m; } flip(m); }
    flip(best); format(best); return M;
  }
  DP.qrGrid = grid;
  DP.qr = function (text) {
    var M = grid(text); if (!M) return null;
    var n = M.length, d = ''; M.forEach(function (row, y) { for (var x = 0; x < n; x++) if (row[x]) { var w = 1; while (row[x + w]) w++; d += 'M' + (x + 4) + ' ' + (y + 4) + 'h' + w + 'v1h-' + w + 'z'; x += w; } });
    return '<svg class="qr" viewBox="0 0 ' + (n + 8) + ' ' + (n + 8) + '" role="img" aria-label="QR code" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h' + (n + 8) + 'v' + (n + 8) + 'H0z"/><path fill="#000" d="' + d + '"/></svg>';
  };
})();
