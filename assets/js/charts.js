/* Dynasty Puck HQ - small SVG charts (no library). Every mark carries a tooltip via [data-tip]. */
(function () {
  'use strict';
  var DP = window.DP = window.DP || {};
  var U = DP.U, esc = U.esc;
  var vw = U.vw || function () { return window.innerWidth || 1200; };   // (a slow connection can get an older util.js from the saved copy)
  var C = DP.C = {};
  // a chart is drawn at the width it will be shown at: on a phone its own card's width, so the 11 px labels stay 11 px
  // (a 560-wide drawing squeezed into 324 px had 6 px labels)
  C.w = function (w) { var v = vw(); return v <= 700 ? Math.min(w, Math.max(270, v - 66)) : w; };
  // the room in a card as wide as the page (the side menu, page and card margins): a chart that fills it, drawn 1:1
  C.full = function () { var v = vw(); return v <= 700 ? C.w(760) : Math.max(600, v - (v >= 1280 ? 242 : v >= 1100 ? 236 : v > 860 ? 214 : 0) - 80); };
  // and in one of two cards side by side (they stand under each other below 861 px)
  C.half = function () { var v = vw(); return v <= 700 ? C.w(560) : v <= 860 ? C.full() : (C.full() - 48) / 2; };
  C.phone = function () { return vw() <= 700; };
  C.SERIES = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)', 'var(--s7)', 'var(--s8)'];
  // money charts: a contract type has the hue of its pill and of the planner's cells (BID blue, ELC green, RFA gold, dead cap red)
  C.CT = { BID: 'var(--s1)', RFA1: 'var(--s4)', ELC1: 'var(--s3)', FA: 'var(--muted)', MNR: 'var(--s7)', Dead: 'var(--s8)', signed: 'var(--s1)', elc: 'var(--s3)', re: 'var(--s4)', auc: 'var(--s7)', dead: 'var(--s8)' };

  function niceTicks(min, max, n) {
    if (max === min) { max = min + 1; }
    var span = max - min, step = Math.pow(10, Math.floor(Math.log10(span / n))), err = n / span * step;
    if (err <= 0.15) step *= 10; else if (err <= 0.35) step *= 5; else if (err <= 0.75) step *= 2;
    var lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step, out = [];
    for (var v = lo; v <= hi + step / 2; v += step) out.push(+v.toFixed(10));
    return out;
  }
  C.niceTicks = niceTicks;
  function roundedBar(x, y, w, h, r, up) { // 4px rounded data end, square at baseline
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h));
    if (h <= 0 || w <= 0) return '';
    if (up) return 'M' + x + ',' + (y + h) + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y + 'H' + (x + w - r) + 'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) + 'V' + (y + h) + 'Z';
    return 'M' + x + ',' + (y + h) + 'V' + (y + h - r) + 'Q' + x + ',' + (y + h) + ' ' + (x + r) + ',' + (y + h) + 'Z';
  }
  function hbarPath(x0, y, len, h, r) { // horizontal bar from x0, rounded at the far end (len may be negative)
    if (Math.abs(len) < 0.5) return '';
    r = Math.min(r, h / 2, Math.abs(len));
    if (len > 0) return 'M' + x0 + ',' + y + 'H' + (x0 + len - r) + 'Q' + (x0 + len) + ',' + y + ' ' + (x0 + len) + ',' + (y + r) + 'V' + (y + h - r) + 'Q' + (x0 + len) + ',' + (y + h) + ' ' + (x0 + len - r) + ',' + (y + h) + 'H' + x0 + 'Z';
    var e = x0 + len;
    return 'M' + x0 + ',' + y + 'H' + (e + r) + 'Q' + e + ',' + y + ' ' + e + ',' + (y + r) + 'V' + (y + h - r) + 'Q' + e + ',' + (y + h) + ' ' + (e + r) + ',' + (y + h) + 'H' + x0 + 'Z';
  }

  // Horizontal bars (supports negatives, diverging from 0). data: [{label, value, tip, hl, color}]
  C.hbars = function (data, o) {
    o = o || {};
    var W0 = o.width || 560, W = C.w(W0), rowH = o.rowH || 24, barH = Math.min(o.barH || 14, 24), lab = Math.min(o.labelW || 130, W * 0.37), valW = Math.min(o.valW || 58, W < 400 ? 48 : 99), labN = Math.max(8, Math.floor((lab - 8) / 6.4));
    var H = data.length * rowH + 22, min = Math.min(0, d3min(data)), max = Math.max(0, d3max(data));
    if (o.min !== undefined) min = o.min; if (o.max !== undefined) max = o.max;
    var ticks = niceTicks(min, max, W < 400 ? 3 : 4), lo = ticks[0], hi = ticks[ticks.length - 1];
    var px = function (v) { return lab + (v - lo) / (hi - lo) * (W - lab - valW); };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="max-width:' + W0 + 'px" role="img" aria-label="' + esc(o.title || 'bar chart') + '">';
    ticks.forEach(function (t) { s += '<line class="gridl" x1="' + px(t) + '" x2="' + px(t) + '" y1="0" y2="' + (H - 18) + '"/><text class="axis" x="' + px(t) + '" y="' + (H - 4) + '" text-anchor="middle">' + esc(o.tickFmt ? o.tickFmt(t) : U.fmt(t, Math.abs(hi - lo) < 5 ? 1 : 0)) + '</text>'; });
    s += '<line class="base" x1="' + px(0) + '" x2="' + px(0) + '" y1="0" y2="' + (H - 18) + '"/>';
    data.forEach(function (d, i) {
      var y = i * rowH + (rowH - barH) / 2, x0 = px(0), len = px(d.value) - x0;
      var col = d.color || (d.hl ? 'var(--accent)' : (d.value < 0 && o.divergent ? 'var(--s8)' : 'var(--s1)'));
      var tip = d.tip || ui_tip(o.fmt ? o.fmt(d.value) : U.fmt(d.value, 1), esc(d.label));
      s += '<text x="' + (lab - 8) + '" y="' + (y + barH / 2 + 4) + '" text-anchor="end" style="fill:var(' + (d.hl ? '--ink' : '--ink2') + ');font-size:12px;' + (d.hl ? 'font-weight:700' : '') + '">' + esc(trunc(d.label, Math.min(20, labN))) + '</text>';
      s += '<g data-tip="' + esc(tip) + '"><rect class="hit" x="' + lab + '" y="' + (i * rowH) + '" width="' + (W - lab) + '" height="' + rowH + '"/>';
      s += '<path class="mark" d="' + hbarPath(x0, y, len, barH, 4) + '" fill="' + col + '"/></g>';
      var tx = len >= 0 ? px(d.value) + 5 : px(d.value) - 5;
      s += '<text x="' + tx + '" y="' + (y + barH / 2 + 4) + '" text-anchor="' + (len >= 0 ? 'start' : 'end') + '" style="fill:var(--muted);font-size:11px">' + esc(o.fmt ? o.fmt(d.value) : U.fmt(d.value, 1)) + '</text>';
    });
    return '<div class="chart">' + s + '</svg></div>';
  };
  function d3min(d) { return Math.min.apply(null, d.map(function (x) { return x.value; })); }
  function d3max(d) { return Math.max.apply(null, d.map(function (x) { return x.value; })); }
  function trunc(s, n) { s = String(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function ui_tip(v, l) { return '<div class="tv">' + esc(v) + '</div><div class="tl">' + l + '</div>'; }

  // Vertical stacked columns. cats: labels; series: [{name, values, color}]; line: optional [{name, value}] (cap line)
  C.stacked = function (cats, series, o) {
    o = o || {};
    var W0 = o.width || 560, W = C.w(W0), H = o.height || 240, padL = W < 400 ? 38 : 44, padB = 26, padT = 14;
    var totals = cats.map(function (_, i) { return series.reduce(function (a, s) { return a + Math.max(0, s.values[i] || 0); }, 0); });
    var refArr = Array.isArray(o.refLine) ? o.refLine : null;
    var max = Math.max(o.max || 0, Math.max.apply(null, totals), refArr ? Math.max.apply(null, refArr) : (o.refLine || 0)) * 1.05;
    var ticks = niceTicks(0, max, 4), hi = ticks[ticks.length - 1];
    var py = function (v) { return padT + (1 - v / hi) * (H - padT - padB); };
    var band = (W - padL) / cats.length, bw = Math.min(o.barW || 30, band * 0.62);
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="max-width:' + W0 + 'px" role="img" aria-label="' + esc(o.title || 'stacked columns') + '">';
    ticks.forEach(function (t) { s += '<line class="gridl" x1="' + padL + '" x2="' + W + '" y1="' + py(t) + '" y2="' + py(t) + '"/><text class="axis" x="' + (padL - 6) + '" y="' + (py(t) + 4) + '" text-anchor="end">' + esc(o.tickFmt ? o.tickFmt(t) : U.fmt(t)) + '</text>'; });
    cats.forEach(function (c, i) {
      var x = padL + i * band + (band - bw) / 2, acc = 0, segs = [];
      series.forEach(function (sr, k) { var v = Math.max(0, sr.values[i] || 0); if (v > 0) segs.push({ v: v, k: k, sr: sr }); });
      var tip = '<div class="tv">' + esc(o.fmt ? o.fmt(totals[i]) : U.fmt(totals[i], 1)) + '</div><div class="tl">' + esc(c) + '</div>' +
        segs.map(function (g) { return '<div class="row"><span class="key" style="background:' + (g.sr.color || C.SERIES[g.k]) + '"></span>' + esc(g.sr.name) + ': ' + esc(o.fmt ? o.fmt(g.v) : U.fmt(g.v, 1)) + '</div>'; }).join('');
      s += '<g data-tip="' + esc(tip) + '"><rect class="hit" x="' + (padL + i * band) + '" y="' + padT + '" width="' + band + '" height="' + (H - padT - padB) + '"/>';
      segs.forEach(function (g, j) {
        var y1 = py(acc + g.v), y0 = py(acc), top = j === segs.length - 1;
        var h = j > 0 ? Math.max(2, y0 - y1 - 2) : y0 - y1;   // 2px between two parts, and a part too small for that is still a line ($1.25M of dead cap was in the legend and not in the bar)
        s += top ? '<path class="mark" d="' + roundedBar(x, y1, bw, h, 4, true) + '" fill="' + (g.sr.color || C.SERIES[g.k]) + '"/>'
          : '<rect class="mark" x="' + x + '" y="' + y1 + '" width="' + bw + '" height="' + h + '" fill="' + (g.sr.color || C.SERIES[g.k]) + '"/>';
        acc += g.v;
      });
      s += '</g><text class="axis" x="' + (x + bw / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(c) + '</text>';
    });
    s += '<line class="base" x1="' + padL + '" x2="' + W + '" y1="' + py(0) + '" y2="' + py(0) + '"/>';
    if (refArr) { // one cap per column (step line)
      var d = '';
      refArr.forEach(function (v, i) { var x0 = padL + i * band, x1 = x0 + band; d += (i ? 'L' : 'M') + x0 + ' ' + py(v) + 'L' + x1 + ' ' + py(v); });
      s += '<path d="' + d + '" fill="none" stroke="var(--ink2)" stroke-width="1.5" stroke-dasharray="5 4"/><text x="' + (W - 2) + '" y="' + (py(refArr[refArr.length - 1]) - 5) + '" text-anchor="end" style="fill:var(--ink2);font-size:11px">' + esc(o.refLabel || '') + '</text>';
    } else if (o.refLine) {
      s += '<line x1="' + padL + '" x2="' + W + '" y1="' + py(o.refLine) + '" y2="' + py(o.refLine) + '" stroke="var(--ink2)" stroke-width="1.5" stroke-dasharray="5 4"/>' +
        '<text x="' + (W - 2) + '" y="' + (py(o.refLine) - 5) + '" text-anchor="end" style="fill:var(--ink2);font-size:11px">' + esc(o.refLabel || '') + '</text>';
    }
    s += '</svg>';
    var legend = '<div class="legend">' + series.map(function (sr, k) { return '<span><span class="k" style="background:' + (sr.color || C.SERIES[k]) + '"></span>' + esc(sr.name) + '</span>'; }).join('') + '</div>';
    return '<div class="chart">' + (series.length > 1 ? legend : '') + s + '</div>';
  };

  // Line chart with crosshair tooltip. x: labels; series: [{name, values (null gaps), color, dash (true, or a pattern)}]. o.ends: each line's name (or its `end`)
  // stands at its right end instead of in a legend, so nobody needs the colors to tell them apart
  C.lines = function (x, series, o) {
    o = o || {};
    var W0 = o.width || 560, W = C.w(W0), H = o.height || 220, padL = W < 400 ? 38 : 44, padR = o.padR || (o.ends ? 16 + 6.4 * Math.max.apply(null, series.map(function (s) { return (s.end || s.name).length; })) : 12), padB = 26, padT = 12;
    var all = []; series.forEach(function (s) { s.values.forEach(function (v) { if (v !== null && v !== undefined && !isNaN(v)) all.push(v); }); });
    if (!all.length) return '<p class="muted small">No data.</p>';
    var mn = o.min !== undefined ? o.min : Math.min.apply(null, all), mx = o.max !== undefined ? o.max : Math.max.apply(null, all);
    if (o.zero !== false) mn = Math.min(0, mn);
    var ticks = niceTicks(mn, mx, 4), lo = ticks[0], hi = ticks[ticks.length - 1];
    var n = x.length, px = function (i) { return padL + (n === 1 ? (W - padL - padR) / 2 : i / (n - 1) * (W - padL - padR)); };
    var py = function (v) { return padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB); };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="max-width:' + W0 + 'px" role="img" aria-label="' + esc((o.title || 'line chart') + (o.ends ? ': ' + series.map(function (s) { return s.name; }).join(', ') : '')) + '">';
    ticks.forEach(function (t) { s += '<line class="gridl" x1="' + padL + '" x2="' + (W - padR) + '" y1="' + py(t) + '" y2="' + py(t) + '"/><text class="axis" x="' + (padL - 6) + '" y="' + (py(t) + 4) + '" text-anchor="end">' + esc(o.tickFmt ? o.tickFmt(t) : U.fmt(t, Math.abs(hi - lo) < 3 ? 1 : 0)) + '</text>'; });
    var every = Math.max(1, Math.ceil(n / Math.min(o.maxLabels || 8, W < 400 ? 5 : 99)));
    // (under its point; the last one ends with the picture where it would run out of it)
    x.forEach(function (l, i) { var end = px(i) + String(l).length * 3.7 > W; if ((i % every === 0 && n - 1 - i >= every * 0.6) || i === n - 1) s += '<text class="axis" x="' + (end ? W : px(i)) + '" y="' + (H - 8) + '" text-anchor="' + (end ? 'end' : 'middle') + '">' + esc(l) + '</text>'; });
    series.forEach(function (sr, k) {
      var col = sr.color || C.SERIES[k], d = '', pen = false, fill = '', from = 0, base = py(Math.max(lo, 0));
      // (the shade under a line with a gap is one piece for each part of it: in one, it ran slantwise from the last part to the first day)
      var shut = function (i) { if (pen) fill += 'L' + px(i) + ',' + base + 'L' + px(from) + ',' + base + 'Z'; };
      sr.values.forEach(function (v, i) {
        if (v === null || v === undefined || isNaN(v)) { shut(i - 1); pen = false; return; }
        var to = (pen ? 'L' : 'M') + px(i).toFixed(1) + ',' + py(v).toFixed(1); if (!pen) from = i; d += to; fill += to; pen = true;
      });
      shut(sr.values.length - 1);
      if (sr.area) s += '<path d="' + fill + '" fill="' + col + '" opacity=".1"/>';
      s += '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"' + (sr.dash ? ' stroke-dasharray="' + (sr.dash === true ? '5 4' : sr.dash) + '"' : '') + '/>';
      sr.values.forEach(function (v, i) {
        if (v === null || v === undefined || isNaN(v)) return;
        if (sr.dots !== false && (n <= 12 || i === n - 1)) s += '<circle cx="' + px(i) + '" cy="' + py(v) + '" r="4" fill="' + col + '" stroke="var(--card)" stroke-width="2"/>';
      });
    });
    if (o.ends) s += endNames(series, px, py, H - padB, W - padR);
    // crosshair columns
    x.forEach(function (l, i) {
      var tip = '<div class="tl">' + esc(l) + '</div>' + series.map(function (sr, k) {
        var v = sr.values[i];
        return '<div class="row"><span class="key" style="background:' + (sr.color || C.SERIES[k]) + '"></span><b>' + esc(v === null || v === undefined || isNaN(v) ? '–' : (o.fmt ? o.fmt(v) : U.fmt(v, 1))) + '</b> <span class="tl">' + esc(sr.name) + '</span></div>';
      }).join('');
      var bw = (W - padL - padR) / Math.max(1, n - 1);
      s += '<g class="xh" data-tip="' + esc(tip) + '"><rect class="hit" x="' + (px(i) - bw / 2) + '" y="' + padT + '" width="' + bw + '" height="' + (H - padT - padB) + '"/><line x1="' + px(i) + '" x2="' + px(i) + '" y1="' + padT + '" y2="' + (H - padB) + '" stroke="var(--axis)" stroke-width="1" opacity="0" class="xhl"/></g>';
    });
    s += '</svg>';
    var legend = series.length > 1 && !o.ends ? '<div class="legend">' + series.map(function (sr, k) { return '<span><span class="k line" style="background:' + (sr.color || C.SERIES[k]) + '"></span>' + esc(sr.name) + '</span>'; }).join('') + '</div>' : '';
    return '<div class="chart lines">' + legend + s + '</div>';
  };

  // the names at the ends of the lines, in the lines' own order, 13 px apart at least; one that had to move has a thin line to its end
  function endNames(series, px, py, low, right) {
    var L = series.map(function (sr, k) {
      var i = sr.values.length - 1; while (i >= 0 && (sr.values[i] === null || sr.values[i] === undefined || isNaN(sr.values[i]))) i--;
      return i < 0 ? null : { t: sr.end || sr.name, c: sr.color || C.SERIES[k], x: px(i), y: py(sr.values[i]), s: i ? sr.values[i] - (sr.values[i - 1] || 0) : 0 };
    }).filter(Boolean).sort(function (a, b) { return a.y - b.y || b.s - a.s; });
    L.forEach(function (e, i) { e.to = i ? Math.max(e.y, L[i - 1].to + 13) : e.y; });
    for (var j = L.length - 1, max = low - 2; j >= 0; j--) { L[j].to = Math.min(L[j].to, max); max = L[j].to - 13; }
    return L.map(function (e) {
      return '<path d="M' + (e.x + 2).toFixed(1) + ',' + e.y.toFixed(1) + 'L' + (right + 9) + ',' + e.to.toFixed(1) + '" fill="none" stroke="' + e.c + '" stroke-width="1"/>' +
        '<text x="' + (right + 12) + '" y="' + (e.to + 4).toFixed(1) + '" style="fill:var(--ink2);font-size:11px">' + esc(e.t) + '</text>';
    }).join('');
  }

  // sequential heat colour for a value in [0,1] (single blue hue)
  C.heat = function (t) {
    t = U.clamp(t, 0, 1);
    var steps = ['var(--seq0)', 'var(--seq1)', 'var(--seq2)', 'var(--seq3)', 'var(--seq4)', 'var(--seq5)'];
    return steps[Math.round(t * (steps.length - 1))];
  };
  C.heatInk = function (t) { var k = Math.round(U.clamp(t, 0, 1) * 5); return k >= 4 ? 'var(--seqk4)' : k === 3 ? 'var(--seqk3)' : 'var(--ink)'; };

  // category profile: diverging bars for z-scores by category (team strengths/weaknesses)
  C.catProfile = function (z, ranks, o) {
    o = o || {};
    var E = DP.E, h = '';
    E.CATS.forEach(function (cat, c) {
      var v = U.clamp(z[c], -2.5, 2.5), w = Math.abs(v) / 2.5 * 50;
      var col = v >= 0 ? 'var(--s1)' : 'var(--s2)';
      var tip = '<div class="tv">' + (ranks ? U.ord(ranks[c]) + ' of ' + E.teams.length : U.sgn(z[c], 2)) + '</div><div class="tl">' + esc(cat.name) + (ranks ? ' · z ' + U.sgn(z[c], 2) : '') + '</div>';
      h += '<div class="catbar" data-tip="' + esc(tip) + '"><b>' + esc(cat.l) + '</b><div class="track"><div class="mid"></div><span style="background:' + col + ';' + (v >= 0 ? 'left:50%' : 'right:50%') + ';width:' + w.toFixed(1) + '%"></span></div><span class="num muted">' + (ranks ? U.ord(ranks[c]) : U.sgn(z[c], 1)) + '</span></div>';
    });
    return '<div>' + h + '<div class="legend small"><span><span class="k" style="background:var(--s1)"></span>stronger than league average</span><span><span class="k" style="background:var(--s2)"></span>weaker</span></div></div>';
  };
})();
