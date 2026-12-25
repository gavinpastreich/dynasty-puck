/* Dynasty Puck HQ - "Make it yours": the small panel behind the palette button at the top right (DP.colorPanel), and the page with
   all of it (#/yours). DP.lookUi is what they and Settings (pages-settings.js) share: what is chosen, choosing, one step back, and
   the pieces to choose with. The colors themselves: look.js, paint.js. Every tile is the site in small, in the scheme's own colors.
   How it works: docs/BUILD_NOTES.md "Make it yours". Test: tools/test/yours_check.js */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, S = U.store, P = window.PAINT, LK = DP.lookUi = {}, HEX = /^#[0-9a-f]{6}$/i;
  var many = function () { return LK.groups().reduce(function (a, g) { return a + g[2].length; }, 0) - (DP.schemeOk('team') ? 1 : 0); };   // (the ones everybody has)

  // ------------------------------------------------------------ what is chosen, and choosing
  // (a scheme this version doesn't know, from an older or a newer one, is none: "On now" stood there without a name, and a tile without one in the panel)
  LK.now = function () { var L = S.get('look', {}) || {}; if (L.scheme && !(typeof L.scheme === 'string' && DP.schemeOk(L.scheme))) { L = Object.assign({}, L); delete L.scheme; } return L; };
  LK.theme = function () { var t = S.get('theme', null); return t === 'light' || t === 'auto' ? t : 'dark'; };
  // (your team's own, when it has a color: the second of the first group)
  LK.groups = function () { return [['', 'Classic', DP.schemeOk('team') ? DP.SCHEMES.slice(0, 1).concat([['team', P.PRESETS.team[0]]], DP.SCHEMES.slice(1)) : DP.SCHEMES]].concat(DP.LOOKS, [['clear', 'Easier to tell apart', DP.CLEAR]]); };
  LK.count = many;
  // the group a scheme is in, of the three with the many more ('' for a classic one)
  LK.inGroup = function (k) { var g = DP.LOOKS.filter(function (x) { return x[2].some(function (y) { return y[0] === k; }); })[0]; return g ? g[0] : ''; };
  LK.name = function (k) { var n = ''; LK.groups().forEach(function (g) { g[2].forEach(function (x) { if (x[0] === (k || '')) n = x[1]; }); }); return n; };
  LK.own = function (L) { return ['page', 'menu', 'accent'].some(function (p) { return !!L[p]; }); };
  // one step back, on the page and in the panel, for this visit: the colors that were on before each choice, the newest last
  var COLORS = ['scheme', 'accent', 'page', 'menu', 'gb'], past = [];
  function put(L, theme) { var a = L ? S.set('look', L) : true, b = theme ? S.set('theme', theme) : true, c = DP.applyLook(); if (a === false || b === false || c === false) U.notKept(); }
  function step(L, theme) { var L0 = LK.now(); past = past.slice(-29).concat([[COLORS.map(function (k) { return L0[k]; }), LK.theme()]]); put(L, theme); }
  LK.can = function () { return past.length > 0; };
  LK.depth = function () { return past.length; };
  LK.undo = function (to) { while (to !== undefined && past.length > to + 1) past.pop(); var x = past.pop(), L = Object.assign({}, LK.now()); if (!x) return; COLORS.forEach(function (k, i) { if (x[0][i]) L[k] = x[0][i]; else delete L[k]; }); put(L, x[1]); };
  // one choice (k: theme, scheme, accent, page, menu, gb, text …; v: '' is how it comes). A scheme is a whole look: a color of your
  // own over it would hide it, so those go off. true: some did
  LK.set = function (k, v) {
    if (k === 'theme') { step(null, v); return false; }
    var L = Object.assign({}, LK.now()), off = false; if (v) L[k] = v; else delete L[k];
    if (k === 'scheme') ['page', 'menu', 'accent'].forEach(function (p) { if (/^#/.test(L[p] || '') || (L[p] && (LK.inGroup(v) || v === 'team'))) { delete L[p]; off = true; } });
    if (COLORS.indexOf(k) < 0) put(L); else step(L); return off;
  };
  LK.any = function () {   // "Surprise me": one of the others, but for the four made for a reason
    var A = DP.LOOKS.reduce(function (a, g) { return a.concat(g[2]); }, DP.SCHEMES).filter(function (x) { return x[0] !== (LK.now().scheme || ''); }), x = A[Math.floor(Math.random() * A.length)], L = Object.assign({}, LK.now());
    ['page', 'menu', 'accent', 'scheme'].forEach(function (p) { delete L[p]; }); if (x[0]) L.scheme = x[0]; step(L); return x[1];
  };
  LK.plain = function () { var L = Object.assign({}, LK.now()); COLORS.forEach(function (p) { delete L[p]; }); step(L); };   // the site's own colors (dark or light stays: its buttons are next to it)
  LK.isPlain = function () { var L = LK.now(); return !L.scheme && !L.gb && !LK.own(L); };

  // ------------------------------------------------------------ the pieces to choose with
  LK.seg = function (key, cur, L, label) { return '<div class="seg" role="group" aria-label="' + esc(label) + '">' + L.map(function (x) { return '<button type="button" data-set="' + key + '" data-v="' + x[0] + '" aria-pressed="' + (x[0] === cur) + '"' + (x[0] === cur ? ' class="on"' : '') + (x[2] ? ' disabled' : '') + '>' + x[1] + '</button>'; }).join('') + '</div>'; };
  LK.themeSeg = function () { return LK.seg('theme', LK.theme(), [['dark', 'Dark'], ['light', 'Light'], ['auto', 'Same as device']], 'Dark or light'); };
  // The site in small: its bar and menu, a card with a title, a row with a good and a bad number, a button. A scheme of the style
  // sheet needs only its name on it; one that is worked out (look.js) takes 2 to 3 ms, so those are filled in a few at a time
  var pics = {}, pk = function (k, th) { return k + '|' + th + (k === 'team' ? P.PRESETS.team : ''); };   // (another team, another picture)
  function pic(k, th) {
    var c = pk(k, th), M, mb, a; if (pics[c] !== undefined) return pics[c];
    M = DP.lookPic(k, th); if (!M) return (pics[c] = '');
    mb = M['--m-bg']; if (mb) { a = P.PRESETS[k][P.polar(mb)[0] < 0.64 ? 2 : 3] || P.PRESETS[k][2]; M['--mb'] = mb; M['--mi'] = P.contrast('#ffffff', mb) > P.contrast('#0d1117', mb) ? '#ffffff' : '#0d1117'; M['--ma'] = P.contrast(a, mb) >= 3 ? a : M['--mi']; delete M['--m-bg']; }
    return (pics[c] = Object.keys(M).map(function (v) { return v + ':' + M[v]; }).join(';'));
  }
  var made = function (k) { return !!k && !!P.PRESETS[k] && Object.prototype.hasOwnProperty.call(P.PRESETS, k); };
  LK.mini = function (k, th) {
    var css = made(k) ? pics[pk(k, th)] : '';
    return '<span class="mz" data-theme="' + th + '"' + (!made(k) ? (k ? ' data-scheme="' + k + '"' : '') : css ? ' style="' + css + '"' : ' data-k="' + k + '"') + '><i></i><i></i><b>+2</b><b>-1</b><i></i></span>';
  };
  LK.fill = function (box) {
    (function go() {
      var t = performance.now(), n; while ((n = box.querySelector('.mz[data-k]')) && performance.now() - t < 7) { n.setAttribute('style', pic(n.dataset.k, n.dataset.theme)); n.removeAttribute('data-k'); }
      if (n && box.isConnected) requestAnimationFrame(go);
    })();
  };
  // tiles of schemes. both: its dark and its light side, else the one the page has now
  LK.tiles = function (list, cur, name, both, cls) {
    var th = document.documentElement.dataset.theme === 'light' ? ['light'] : ['dark'];
    return '<div class="sch-g' + (cls ? ' ' + cls : '') + '" role="group" aria-label="' + esc(name) + '">' + list.map(function (x) {
      return '<button type="button" class="sch" data-set="scheme" data-v="' + x[0] + '" aria-pressed="' + (x[0] === cur) + '"><span class="sch-p" aria-hidden="true">' + (both ? ['dark', 'light'] : th).map(function (t) { return LK.mini(x[0], t); }).join('') + '</span><span class="sch-n">' + esc(x[1]) + '</span></button>';
    }).join('') + '</div>';
  };
  // the four that are easier to tell apart, by name, with their good, careful and bad
  LK.dots = function (cur) {
    var th = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
    return '<div class="sch-g four" role="group" aria-label="Schemes that are easier to tell apart">' + DP.CLEAR.map(function (x) { return '<button type="button" class="sch sch-d" data-set="scheme" data-v="' + x[0] + '" aria-pressed="' + (x[0] === cur) + '"><span class="sch-3" aria-hidden="true" data-theme="' + th + '" data-scheme="' + x[0] + '"><i></i><i></i><i></i></span><span class="sch-n">' + esc(x[1]) + '</span></button>'; }).join('') + '</div>';
  };
  // a part of the colors: as the scheme has it, or a color of your own (k: page, menu, accent)
  LK.part = function (k, L, opts, name) {
    var v = L[k] || '', own = HEX.test(v), css = getComputedStyle(document.documentElement), now = own ? v : css.getPropertyValue({ page: '--bg', menu: '--card2', accent: '--accent' }[k]).trim();
    return '<div class="sch-m">' + LK.seg(k, own ? '#' : v, opts, name) + '<label class="cpick' + (own ? ' on' : '') + '"><input type="color" data-own="' + k + '" value="' + esc(HEX.test(now) ? now : '#808080') + '" aria-label="' + name + ': a color of your own' + (own ? ', chosen' : '') + '">Your own</label></div>';
  };
  // "good" in green or in blue; the four that are easier to tell apart have their own
  LK.gb = function (L) {
    var c = DP.CLEAR.filter(function (x) { return x[0] === L.scheme; })[0], ex = '<b class="good">+2.4</b> <b class="bad">-1.8</b>';
    return c ? '<span class="small">' + esc(c[1]) + ' has its own: ' + ex + '</span>' : LK.seg('gb', L.gb === 'b' ? 'b' : '', [['', 'Green and red'], ['b', 'Blue and red']], 'Colors for good and bad');
  };
  // the tiles show the side that is on now (was: the one they show)
  LK.side = function (box, was) {
    var th = document.documentElement.dataset.theme; if (th === was) return; U.qsa('.sch-3', box).forEach(function (x) { x.dataset.theme = th; });
    U.qsa('.sch-p', box).forEach(function (x) { if (x.children.length === 1) x.innerHTML = LK.mini(x.parentNode.dataset.v, th); });
  };
  // marks what is on now, without drawing anything again: the keyboard and the page stay where they are
  function mark(box) {
    var L = LK.now(), on = { theme: LK.theme(), scheme: L.scheme || '', gb: L.gb === 'b' ? 'b' : '' };
    U.qsa('[data-set]', box).forEach(function (b) { var k = b.dataset.set; if (!(k in on)) return; var y = b.dataset.v === on[k]; b.setAttribute('aria-pressed', y); if (b.parentNode.classList.contains('seg')) b.classList.toggle('on', y); });
  }
  // for a screen reader: what is on now
  function said(k) { var t = document.documentElement.dataset.theme === 'light' ? 'Light colors' : 'Dark colors', n = LK.name(LK.now().scheme); return k === 'theme' ? t : k === 'scheme' ? n : n + ', ' + t.toLowerCase(); }
  // the page behind the panel, or the one the choice was made on, follows. Colors do so by themselves; charts, and words like "green", are drawn
  // again, once the choosing pauses
  var again = 0;
  function follow() {
    if (DP.pages.yours && DP.pages.yours.fresh && DP._route === 'yours') { DP.pages.yours.fresh(); return; }
    clearTimeout(again); var here = location.hash; again = setTimeout(function () {
      if (location.hash !== here) return;   // (something typed there and not sent yet, a chat message, is worth more than a chart's colors: that page is drawn again later)
      if (U.qsa('textarea, input', U.qs('#main')).some(function (x) { return x._typed && x.value && !x.closest('.tbl-tools'); })) DP.renderSoon(); else DP.render();
    }, 250);
  }

  // chosen in another tab: the colors are here already (look.js), so what says which ones are on follows
  window.addEventListener('storage', function (e) {
    if (!/^dps?_(theme|look)$/.test(e.key || '')) return; var b = U.qs('#modal-bg.open.pal .pal-b');
    if (b) { mark(b); LK.side(b); LK.fill(b); } if (DP._route === 'yours' && DP.pages.yours.fresh) DP.pages.yours.fresh();
  });

  // ------------------------------------------------------------ the panel: under the button, on a phone from below
  // (of the 90: a few from every group, as different as they come)
  var FEW = ['', 'midnight', 'pine', 'graphite', 'eggplant', 'bluesky', 'mint', 'butter', 'goallight', 'twilight', 'tor', 'pit'];
  function panelHtml() {
    var cur = LK.now().scheme || '', few = FEW.slice(); if (DP.schemeOk('team')) { few.splice(few.indexOf('tor'), 1); few.splice(1, 0, 'team'); } if (few.indexOf(cur) < 0 && !DP.CLEAR.some(function (x) { return x[0] === cur; })) few[few.length - 1] = cur;
    var L = few.map(function (k) { return [k, k === 'team' ? 'Your team' : LK.name(k)]; });
    return '<div class="qv-grab" aria-hidden="true"></div><div class="pal-b"><h2>Colors</h2>' + LK.themeSeg() +
      LK.tiles(L, cur, 'Color schemes') + '<h3>Easier to tell apart</h3>' + LK.dots(cur) +
      '<p class="pal-e"><a class="btn primary" href="#/yours">All ' + many() + ', and more to change</a><button type="button" class="btn" data-lk="undo"' + (LK.can() ? '' : ' disabled') + '>Undo</button></p></div>';
  }
  DP.colorPanel = function () {
    var b = DP.sidePanel(panelHtml(), 'pal'), box = U.qs('.pal-b', b); LK.fill(b);
    b.onclick = function (e) {
      var x = e.target.closest('[data-set], [data-lk]'); if (!x || !box.isConnected) return; var th = document.documentElement.dataset.theme;
      if (x.dataset.set) { if (x.getAttribute('aria-pressed') === 'true') return; LK.set(x.dataset.set, x.dataset.v); } else LK.undo();
      mark(box); var u = U.qs('[data-lk=undo]', box); if (!LK.can() && document.activeElement === u) U.qs('.sch[aria-pressed=true], .seg .on', box).focus({ preventScroll: true }); u.disabled = !LK.can();
      LK.side(box, th); LK.fill(box); U.say(said(x.dataset.set)); follow();
    };
  };

  // ------------------------------------------------------------ the page
  // The team's average week against the league's, as a small table and chart: real numbers in the colors for good, careful and bad.
  // null before the first week is over
  function facts(t) {
    var E = DP.E, H = E.history(); t = t || DP.state.team || E.teams[0]; if (!H.nReg || !H.avg[t] || !H.z[t]) return null;
    var all = E.CATS.map(function (c, i) {
      var m = E.teams.reduce(function (a, g) { return a + H.avg[g][i]; }, 0) / E.teams.length, d = c.k === 'SV' ? 3 : c.k === 'GAA' || c.k === 'W' || c.k === 'SHO' ? 2 : 1, z = H.z[t][i];
      return { l: c.l, v: H.avg[t][i], d: H.avg[t][i] - m, dp: d, z: z, c: z > 0.12 ? 'good' : z < -0.12 ? 'bad' : 'warn' };
    }), by = all.slice().sort(function (a, b) { return b.z - a.z; }), mid = by.slice().sort(function (a, b) { return Math.abs(a.z) - Math.abs(b.z); })[0], L = [by[0], by[1], mid, by[by.length - 2], by[by.length - 1]].filter(function (x, i, a) { return a.indexOf(x) === i; });
    return { t: t, all: all, rows: L };
  }
  // the same for a before and after: it needs a good and a bad number, and a team can be ahead (or behind) in everything. Then the first that has both
  LK.facts = both;   // (tools/test/yours_check.js)
  function both() {
    var has = function (F) { return F && ['good', 'bad'].every(function (c) { return F.rows.some(function (x) { return x.c === c; }); }); }, F = facts();
    return !F || has(F) ? F : DP.E.teams.map(function (t) { return facts(t); }).filter(has)[0] || F;
  }
  var num = function (x, d) { return d === 3 ? U.rate(x) : U.fmt(x, d); }, sgn = function (x, d) { return d === 3 ? (x > 0 ? '+' : x < 0 ? '-' : '') + U.rate(Math.abs(x)) : U.sgn(x, d); };
  function table(F) {
    return F ? '<table class="yo-t"><tbody>' + F.rows.map(function (x) { return '<tr><td>' + esc(x.l) + '</td><td class="num">' + num(x.v, x.dp) + '</td><td class="num ' + x.c + '"><b>' + sgn(x.d, x.dp) + '</b></td></tr>'; }).join('') + '</tbody></table>' :
      '<p class="yo-w"><b class="good">Good</b> <b class="warn">Careful</b> <b class="bad">Bad</b></p>';
  }
  function chart(F) {   // a bar for each category, up or down from the league's average
    if (!F) return ''; var top = Math.max.apply(null, F.all.map(function (x) { return Math.abs(x.z); })) || 1;
    return '<div class="yo-ch">' + F.all.map(function (x) { var h = Math.max(6, Math.abs(x.z) / top * 50); return '<i class="b-' + x.c + '" style="height:' + h.toFixed(0) + '%;' + (x.z < 0 ? 'top:50%' : 'bottom:50%') + '"></i>'; }).join('').replace(/<i /g, '<span><i ').replace(/<\/i>/g, '</i></span>') + '</div>';
  }
  var pills = function () { return '<p class="yo-pl">' + ['BID', 'RFA1', 'ELC1', 'MNR'].map(function (c) { return ui.pill(c); }).join(' ') + '</p>'; };
  var side = function (k, F, word) { return '<div class="yo-s"><p class="lab">' + word + '</p><div class="yo-d" data-theme="' + document.documentElement.dataset.theme + '"' + (k ? ' data-scheme="' + k + '"' : '') + '>' + table(F) + chart(F) + pills() + '</div></div>'; };
  var CLEAR = {
    rg: 'Good is blue and bad is orange instead of green and red, careful is pale yellow. For the two most common kinds (deutan and protan).',
    by: 'Good is teal, bad is red, careful is yellow. For the kind that mixes up blue with green and yellow with pink (tritan).',
    any: 'Good and bad are also light and dark, so they differ even for somebody who sees no colors at all.',
    high: 'Black or white behind everything, stronger lines, and no gray that is hard to read. For bright sun, small print and tired eyes.'
  };
  var EYE = { rg: 'deutan', by: 'tritan', any: 'none' }, eyes = false;   // what "as they see it" shows each pair through (paint.js has the same numbers for its own tests)
  function eyeSvg() {
    return '<svg width="0" height="0" class="yo-f" aria-hidden="true" focusable="false">' + Object.keys(EYE).map(function (k) {
      return '<filter id="yo-' + k + '" x="0" y="0" width="100%" height="100%"><feColorMatrix type="matrix" values="' + P.EYES[EYE[k]].map(function (r) { return r.join(' ') + ' 0 0'; }).join(' ') + ' 0 0 0 1 0"/></filter>';
    }).join('') + '</svg>';
  }
  function clearHtml(cur) {
    var F = both();
    return '<div class="card" id="yo-clear"><h2>' + ui.icon('eye') + 'Easier to tell apart</h2><p class="hint">Green and red look much the same to about one man in twelve. Each of these four changes the numbers, the charts, the contracts and the words for them, on every page.' + (F ? ' The example is real: ' + esc(U.teamName(F.t)) + ', an average week against the league’s.' : '') + '</p>' +
      '<div class="sch-t"><div class="seg" role="group" aria-label="How the examples are shown"><button type="button" data-eyes="" aria-pressed="' + !eyes + '"' + (eyes ? '' : ' class="on"') + '>In full color</button><button type="button" data-eyes="1" aria-pressed="' + eyes + '"' + (eyes ? ' class="on"' : '') + '>As a color-blind eye sees them</button></div></div>' + eyeSvg() +
      '<div class="yo-4' + (eyes ? ' eyes' : '') + '">' + DP.CLEAR.map(function (x) {
        return '<section class="yo-c" data-eye="' + x[0] + '"><h3>' + esc(x[1]) + '</h3><p class="small">' + CLEAR[x[0]] + '</p><div class="yo-2" aria-hidden="true">' + side('', F, 'Before') + side(x[0], F, 'After') + '</div>' +
          '<button type="button" class="btn yo-use" data-set="scheme" data-v="' + x[0] + '" aria-pressed="' + (x[0] === cur) + '" aria-label="Use ' + esc(x[1]) + '"><span class="n">Use it</span><span class="y">✓ On now</span></button></section>';
      }).join('') + '</div></div>';
  }
  // the ones of a group; the group with the one that is on, or the one just opened
  var at = null;
  function colorsHtml(cur) {
    var G = LK.groups(), g0 = DP.CLEAR.some(function (x) { return x[0] === cur; }) ? 'clear' : LK.inGroup(cur), g = G.filter(function (x) { return x[0] === (at === null ? g0 : at); })[0] || G[0];
    G = G.slice(-1).concat(G.slice(0, -1));
    return '<div class="sch-t"><div class="seg tviews" role="group" aria-label="Groups of color schemes">' + G.map(function (x) { return '<button type="button" data-schg="' + x[0] + '" aria-pressed="' + (x === g) + '"' + (x === g ? ' class="on"' : '') + '>' + x[1] + ' <span class="muted">' + x[2].length + '</span></button>'; }).join('') + '</div>' +
      '<button type="button" class="btn" id="sch-any" title="One of all ' + many() + '">Surprise me</button></div>' + LK.tiles(g[2], cur, 'Color schemes: ' + g[1], true, 'two');
  }
  function ownHtml() {
    var L = LK.now(), me = DP.state.team, line = function (n, ctl, note) { return '<div class="set-l"><span class="set-n">' + n + '</span><span class="set-c">' + ctl + '</span>' + (note ? '<span class="set-x small muted">' + note + '</span>' : '') + '</div>'; };
    // what one wouldn't expect of a color of one's own: a light one on a dark page (and the other way round), an accent like a good or a bad number
    var css = getComputedStyle(document.documentElement), col = function (v) { return css.getPropertyValue('--' + v).trim(); }, like = function (v) { return L.accent && HEX.test(col('accent')) && HEX.test(col(v)) && P.far(col('accent'), col(v)) < 10; };
    var dark = document.documentElement.dataset.theme !== 'light', lum = HEX.test(L.page || '') ? P.polar(L.page)[0] : null, turned = lum !== null && (dark ? lum > 0.55 : lum < 0.6);
    var alike = like('good') ? 'It looks like the color for good numbers, so your rows and buttons may read as good news.' : like('bad') ? 'It looks like the color for bad numbers, so your rows and buttons may read as bad news.' : '';
    return line('Accent', LK.part('accent', L, [['', 'The scheme\'s'], ['team', me ? 'Your team\'s color' : 'Your team\'s color (pick a team first)', !me]], 'Accent color'), 'For what is selected, the main buttons and your team\'s rows. ' + U.hue('Green, red and yellow') + ', the categories and the teams keep their own colors.' + (alike ? ' <b class="yo-say">' + alike + '</b>' : '')) +
      line('Background', LK.part('page', L, [['', 'The scheme\'s']], 'Background'), turned ? '<b class="yo-say">' + (dark ? 'The dark side is on, so this is a dark version of it. For a light page choose Light at the top.' : 'The light side is on, so this is a light version of it. For a dark page choose Dark at the top.') + '</b>' : '') +
      line('Menu and bars', LK.part('menu', L, [['', P.PRESETS[L.scheme] && P.PRESETS[L.scheme][1] ? 'The scheme\'s' : 'Like the page'], ['s', 'In color']], 'Menu and bars'), '') +
      line('Good and bad', LK.gb(L), DP.CLEAR.some(function (x) { return x[0] === L.scheme; }) ? '' : '<b class="good">+2.4</b> <b class="bad">-1.8</b> Hard to tell apart? <a href="#/yours?at=yo-clear">These four</a> change more than the two words.');
  }
  // what stays in sight: which one is on, one step back, and all the way back. On a wide screen with the site in small under it
  function nowHtml() {
    var F = facts(), nav = [['home', 'Home'], ['myteam', 'My Team'], ['week', 'This Week'], ['players', 'Players'], ['trades', 'Trades'], ['league', 'League']];
    return '<div class="yo-n"><p class="yo-on" aria-live="polite"><span class="muted small">On now</span> <b data-on></b></p><button type="button" class="btn sm" data-lk="undo">Undo</button><button type="button" class="btn sm" data-lk="plain">Back to normal</button></div>' +
      '<div class="yo-x" aria-hidden="true"><div class="ye-top ye-m"><b><span>Dynasty Puck</span> HQ</b>' + ui.icon('palette') + '</div><div class="ye-b"><div class="ye-nav ye-m">' + nav.map(function (x, i) { return '<span' + (i ? '' : ' class="on"') + '>' + ui.icon(x[0]) + x[1] + '</span>'; }).join('') + '</div>' +
      '<div class="ye-c"><div class="card"><p class="ye-h">' + (F ? esc(U.teamName(F.t)) : 'Your team') + '</p><p class="small muted">An average week against the league’s</p>' + table(F) + chart(F) + pills() + '<div class="controls"><span class="btn primary sm">Set lineup</span><span class="btn sm">Compare</span></div><p class="small u-mb0"><span class="ye-a">A link</span> · <span class="badge warn">Careful</span></p></div></div></div></div>';
  }

  // the other things to change, each as a small picture of how it is now
  function more() {
    var me = DP.state.team, M = DP.menuNow(), D = DP.dash.pages, home = D.filter(function (x) { return x.route === 'home'; })[0], team = D.filter(function (x) { return x.route === 'team'; })[0], own = DP.inSeason('mypage'), st = DP.starItem(DP.startStar());
    var name = function (Pg, k, v) { return Pg.cardName(k, v); }, blocks = function (Pg, v) { return Pg.order(v, me).map(function (k, i) { return '<span class="yb' + (Pg.on(k, v) ? '' : ' off') + (i ? '' : ' big') + '">' + esc(name(Pg, k, v)) + '</span>'; }).join(''); };
    var W = DP.MYPAGE_WIDGETS || {}, my = DP.myLayout ? DP.myLayout().w.slice(0, 7) : [], p = (me ? DP.E.rosters[me] : DP.E.P).filter(function (x) { return x.r && !x.G; }).sort(U.by(function (x) { return x.DV; }, true))[0];
    var card = function (id, pic, h, say, btn) { return '<section class="card yo-m" id="' + id + '"><div class="yp ' + id + '" aria-hidden="true" inert>' + pic + '</div><h3>' + h + '</h3><p class="small">' + say + '</p>' + btn + '</section>'; };
    var go = function (href, t) { return '<a class="btn" href="' + href + '">' + t + '</a>'; }, hid = DP.menuHidden().length;
    return '<h2 class="yo-h" id="yo-more">More than colors</h2><p class="hint">Each picture shows it as you have it now.</p><div class="yo-g">' +
      card('yo-menu', '<div class="ye-m">' + M.hubs.slice(0, 8).map(function (h) { return '<span' + (M.hide['h:' + h[0]] ? ' class="off"' : '') + '>' + ui.icon(h[0]) + esc(h[2]) + '</span>'; }).join('') + '</div>', 'The menu', 'Hide pages you never open, put its sections in your order, and your favorites on top.' + (hid ? ' Hidden now: ' + hid + '.' : ''), '<button type="button" class="btn" data-act="menu-edit">Change the menu</button>') +
      card('yo-home', blocks(home, ''), 'The Dashboard', 'Move its cards, or hide the ones you never read.', go(home.href, 'Arrange the Dashboard')) +
      card('yo-team', '<span class="yo-tb">' + team.views.map(function (v, i) { return '<b' + (i ? '' : ' class="on"') + '>' + esc(v[1]) + '</b>'; }).join('') + '</span>' + blocks(team, team.views[0][0]), 'The Team Hub', 'The same for the cards of its four views.', me ? go(team.href, 'Arrange the Team Hub') : '<button type="button" class="btn" data-act="pick-team">Pick your team first</button>') +
      card('yo-card', '<div class="cf qv">' + DP.quickHtml(p) + '</div>', 'The player card', 'What opens when you tap a name: ' + DP.CARD_LOOKS.length + ' looks, one of them put together by you.', go('#/try-cards', 'Choose a card')) +
      card('yo-my', '<div class="yo-w2">' + my.map(function (x) { return W[x.k] ? '<span class="yb' + (x.s === 2 ? ' two' : '') + '">' + ui.em(W[x.k].ic) + ' ' + esc(W[x.k].name) + '</span>' : ''; }).join('') + '</div>', 'My Page', own ? 'Your own page of small cards. It is in the menu under Home.' : 'A page of your own from small cards: your matchup, your watchlist, a rival, the standings.', go('#/mypage' + (own ? '' : '?edit=1'), own ? 'Open My Page' : 'Build My Page')) +
      card('yo-first', '<div class="yo-br"><i></i><i></i><i></i></div><div class="yo-op">' + ui.icon(st.r) + '<b>' + esc(st.n) + '</b></div>', 'The first page', 'What the site opens on: any page, or a view you starred.', go('#/settings?at=set-first', 'Choose the first page')) +
      card('yo-tabs', LK.bar(), 'The tabs on a phone', 'The four places at the bottom of the screen, one thumb away.', go('#/settings?at=set-tabs', 'Choose the tabs')) +
      card('yo-text', '<div class="yo-aa"><b>Aa</b><b>Aa</b><b>Aa</b></div><div class="yo-ro"><i></i><i></i><i></i><i></i></div>', 'Text, rows and pictures', 'Larger letters, tighter tables, initials instead of photos, less motion.', go('#/settings?at=set-text', 'Text, rows and pictures')) + '</div>' +
      '<p>Also for your phone: <a href="#/alerts">a reminder before lineups lock, or an email every Monday</a>, and <a href="#/tour?at=tour-install">the site on your home screen</a>, where it opens like an app.</p>' +
      '<p class="small muted">Everything here is kept on this device. <a href="#/settings?at=set-move">Take it to your phone or another computer</a> · <a href="#/settings">All settings</a></p>';
  }
  LK.bar = function () {   // the picture of a phone's tabs (without the number on My team: in the picture it landed at the top of the page)
    return '<span class="set-bar" aria-hidden="true">' + ((U.qs('#tabbar') || {}).innerHTML || '').replace(/<span class="tab-n">.*?<\/span><\/span>/g, '').replace(/<(a|button)\b[^>]*>/g, '<span>').replace(/<\/(a|button)>/g, '</span>') + '</span>';
  };

  DP.pages = DP.pages || {};
  DP.pages.yours = {
    title: 'Make it yours',
    render: function (el) {
      var L = LK.now(), box = function (id) { return U.qs('#' + id, el); };
      at = null;
      el.innerHTML = '<div class="page-head"><h1>' + DP.pageHead('yours') + '</h1><p class="sub">Tap a color scheme and the whole site changes at once. Only you see it' + (DP.STAGING ? ', in this preview only' : ', on this device') + '.</p></div>' +
        '<nav class="pjump" aria-label="On this page">' + [['yo-colors', 'Colors'], ['yo-clear', 'Easier to tell apart'], ['yo-own', 'Your own colors'], ['yo-more', 'Menu, pages, player card']].map(function (x) { return '<a class="chip" href="#/yours?at=' + x[0] + '">' + x[1] + '</a>'; }).join('') + '</nav>' +
        '<div class="yo"><aside class="yo-now" aria-label="The colors that are on">' + nowHtml() + '</aside><div class="yo-l">' +
        '<div class="card" id="yo-colors"><h2>' + ui.icon('palette') + many() + ' color schemes</h2><div class="yo-th">' + LK.themeSeg() + '</div><div id="yo-sch">' + colorsHtml(L.scheme || '') + '</div><p class="small muted u-mb0">Left is its dark side, right its light one.</p></div>' +
        clearHtml(L.scheme || '') + '<div class="card" id="yo-own"><h2>' + ui.icon('pen') + 'Your own colors</h2><p class="hint">They go on top of the scheme. A color you mixed yourself goes off again when you choose another scheme. One that would make words hard to read is made lighter or darker.</p><div id="yo-o">' + ownHtml() + '</div></div></div></div>' + more();
      LK.fill(el);
      // follows a choice in place: what is on is marked, what depends on it is drawn again, and the keyboard stays where it is
      var fresh = DP.pages.yours.fresh = function () {
        if (!el.isConnected) { DP.pages.yours.fresh = null; return; }
        var now = LK.now(), a = document.activeElement, d = a && box('yo-o').contains(a) ? a.dataset : null, name = LK.name(now.scheme) + (LK.own(now) ? ', with your own colors' : now.gb === 'b' ? ', good in blue' : '');
        U.qsa('.yo-d', el).forEach(function (x) { x.dataset.theme = document.documentElement.dataset.theme; });
        box('yo-o').innerHTML = ownHtml(); mark(el);
        if (d) { var f = U.qs(d.own ? '[data-own="' + d.own + '"]' : '[data-set="' + d.set + '"][data-v="' + d.v + '"]', box('yo-o')) || U.qs('button', box('yo-o')); f.focus({ preventScroll: true }); }
        U.qs('[data-on]', el).textContent = name;
        [['undo', !LK.can()], ['plain', LK.isPlain()]].forEach(function (x) { var b = U.qs('[data-lk=' + x[0] + ']', el); if (x[1] && b === document.activeElement) U.qs('.yo-th .on', el).focus({ preventScroll: true }); b.disabled = x[1]; });
      };
      fresh();
      var draw = function (focus) { box('yo-sch').innerHTML = colorsHtml(LK.now().scheme || ''); LK.fill(el); var b = U.qs(focus, el); if (b) b.focus({ preventScroll: true }); };
      el.addEventListener('click', function (e) {
        var x = e.target.closest('[data-set], [data-lk], [data-schg], [data-eyes], #sch-any'), d = x && x.dataset; if (!x) return;
        if (d.schg !== undefined) { at = d.schg; draw('[data-schg="' + at + '"]'); if (DP.rowFade) DP.rowFade(U.qs('.tviews', el)); return; }
        if (d.eyes !== undefined) { eyes = !!d.eyes; U.qs('.yo-4', el).classList.toggle('eyes', eyes); U.qsa('[data-eyes]', el).forEach(function (b) { var y = b === x; b.setAttribute('aria-pressed', y); b.classList.toggle('on', y); }); return; }
        if (d.set) { if (x.getAttribute('aria-pressed') === 'true' && d.v !== '#') return; LK.set(d.set, d.v); }
        else if (d.lk === 'undo') LK.undo(); else if (d.lk === 'plain') LK.plain(); else { LK.any(); at = null; draw('#sch-any'); }
        fresh();
      });
      // a color of your own: seen at once while it is being picked, kept when the picker is closed
      el.addEventListener('input', function (e) { var k = e.target.dataset.own; if (!k) return; var X = Object.assign({}, LK.now()); X[k] = e.target.value; DP.applyLook(X); });
      el.addEventListener('change', function (e) { var k = e.target.dataset.own; if (k) { LK.set(k, e.target.value); fresh(); } });
    }
  };
})();
