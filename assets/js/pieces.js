/* Dynasty Puck HQ - DP.pieces: a page somebody puts together from pieces. It knows nothing about what is in them (first used by "Build your
   room", rooms-build.js).
   A layout is a tree. A group puts its parts side by side ({d: 'R', k: [parts]}) or under each other (d: 'C'); a leaf is one piece
   ({i: its id, p: which piece, s: which style, c: how many side by side in it, t: a name of one's own}). w = the share of the room each has in its group, in percent. So
   there are never holes, nothing lies on top of anything, and the whole always fills the window. p '_' = an empty place.
   First half: the tree, without a page (norm, add, take, swap, share, place, spotAt, code, read, words, format).
   Second half: DP.pieces.board, the same with the mouse, a finger and the keyboard. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, P = DP.pieces = {}, EMPTY = '_', OLD = '\u0000old', MAX = 35;   // (MAX pieces: what one digit of the code can count)
  var copy = function (t) { return t ? JSON.parse(JSON.stringify(t)) : null; }, clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  P.copy = copy;

  // every piece, in reading order; f(leaf, its group, its place in there)
  P.each = function (t, f, up, n) { if (!t) return; if (t.k) t.k.slice().forEach(function (x, i) { P.each(x, f, t, i); }); else f(t, up || null, n || 0); };
  P.leaves = function (t) { var a = []; P.each(t, function (l) { a.push(l); }); return a; };
  P.find = function (t, i) { var r = null; P.each(t, function (l, up, n) { if (l.i === i) r = { l: l, up: up, n: n }; }); return r; };
  // groups of one or none go, a group in a group of the same kind joins it, and shares add up to 100
  P.norm = function (t) {
    if (!t || !t.k) return t || null; var K = [];
    t.k.map(function (x) { var w = x.w || 1, y = P.norm(x); if (y) y.w = w; return y; }).forEach(function (x) {
      if (!x) return; if (x.k && x.d === t.d) { var s = sum(x); x.k.forEach(function (y) { y.w = x.w * y.w / s; K.push(y); }); } else K.push(x);
    });
    if (!K.length) return null; if (K.length === 1) return K[0];
    t.k = K; var a = sum(t); K.forEach(function (x) { x.w = 100 * x.w / a; }); return t;
  };
  function sum(t) { return t.k.reduce(function (a, x) { return a + (x.w || 1); }, 0) || 1; }
  function at(t, path) { return path.reduce(function (g, n) { return g && g.k ? g.k[n] : null; }, t); }

  // A piece goes in. spot: { i, side } at the left, right, top or bottom ('l', 'r', 't', 'b') of a piece; { path, n } between two parts of a
  // group; { edge } along a whole side. want: the share it would like, [of the width, of the height] of the whole. Or a function that says so for
  // every piece: then the new one gets its place by what all of them like (a line of numbers over the players doesn't take half of theirs)
  P.add = function (t, leaf, spot, want) {
    t = copy(t); leaf = copy(leaf); var likes = typeof want === 'function' ? want : null; want = (likes ? likes(leaf) : want) || [0.25, 0.3]; if (!t) return leaf; var d = 'lr'.indexOf(spot.side || spot.edge) >= 0 ? 'R' : 'C', first = /[lt]/.test(spot.side || spot.edge || '');
    if (spot.path) { var g = at(t, spot.path); if (!g || !g.k) return t; if (likes) return enter(t, g, spot.n, leaf, likes); leaf.w = sum(g) * clamp(want[g.d === 'R' ? 0 : 1], 0.08, 0.6); g.k.splice(spot.n, 0, leaf); return P.norm(t); }
    if (spot.edge && likes) { if (t.d !== d) t = { d: d, k: [t] }; return enter(t, t, first ? 0 : t.k.length, leaf, likes); }
    if (spot.edge) { leaf.w = 100 * clamp(want[d === 'R' ? 0 : 1], 0.08, 0.5); t.w = 100 - leaf.w; return P.norm({ d: d, k: first ? [leaf, t] : [t, leaf] }); }
    var f = P.find(t, spot.i); if (!f) return t;
    if (f.l.p === EMPTY) { leaf.w = f.l.w; if (f.up) f.up.k[f.n] = leaf; else t = leaf; return P.norm(t); }
    if (likes) { var q = f.up; if (!q || q.d !== d) { q = { d: d, w: f.l.w, k: [f.l] }; if (f.up) f.up.k[f.n] = q; else t = q; } return enter(t, q, q.k.indexOf(f.l) + (first ? 0 : 1), leaf, likes); }
    if (f.up && f.up.d === d) { leaf.w = f.l.w / 2; f.l.w /= 2; f.up.k.splice(f.n + (first ? 0 : 1), 0, leaf); return P.norm(t); }
    var pair = { d: d, w: f.l.w, k: first ? [leaf, f.l] : [f.l, leaf] }; leaf.w = f.l.w = 50; if (f.up) f.up.k[f.n] = pair; else t = pair; return P.norm(t);
  };
  // a piece comes into group g as its part n. Who has more than it likes gives first, and only when that isn't enough everybody does
  function enter(t, g, n, leaf, likes) {
    var R = g.d === 'R' ? 0 : 1, like = function (x) { return !x.k ? likes(x)[R] : x.k.map(like).reduce(function (a, b) { return x.d === g.d ? a + b : Math.max(a, b); }, 0); }, all = 1;
    (function go(x) { return x === g || !!x.k && x.k.some(function (y) { if (!go(y)) return false; if (x.d === g.d) all *= (y.w || 1) / sum(x); return true; }); })(t);   // (how much of the whole window the group has)
    var W = sum(g), S = g.k.map(function (x) { return (x.w || 1) / W * all; }), L = g.k.map(like), a = likes(leaf)[R], more = S.map(function (v, i) { return Math.max(0, v - L[i]); }), E = more.reduce(add, 0), mine = all * clamp(a / (a + L.reduce(add, 0)), 0.06, 0.94), from = Math.min(mine, E);
    S = S.map(function (v, i) { return v - (E ? from * more[i] / E : 0); }); var left = S.reduce(add, 0); g.k.forEach(function (x, i) { x.w = 100 * S[i] * (1 - (mine - from) / left) / all; }); leaf.w = 100 * mine / all; g.k.splice(n, 0, leaf); return P.norm(t);
  }
  function add(a, b) { return a + b; }
  P.take = function (t, i) { t = copy(t); var f = P.find(t, i); if (!f) return t; if (!f.up) return null; f.up.k.splice(f.n, 1); return P.norm(t); };
  // two pieces change places; each keeps the place's size
  P.swap = function (t, i, j) { t = copy(t); var a = P.find(t, i), b = P.find(t, j), k; if (!a || !b || i === j) return t; var A = Object.assign({}, a.l), B = Object.assign({}, b.l); for (k in a.l) if (k !== 'w') delete a.l[k]; for (k in b.l) if (k !== 'w') delete b.l[k]; for (k in B) if (k !== 'w') a.l[k] = B[k]; for (k in A) if (k !== 'w') b.l[k] = A[k]; return t; };
  // an existing piece to another spot
  P.move = function (t, i, spot, want) { var f = P.find(t, i); if (!f || spot.i === i) return copy(t); if (spot.side === 'x') return P.swap(t, i, spot.i); var l = copy(f.l), q = copy(t); P.find(q, i).l.i = OLD; return P.take(P.add(q, l, spot, typeof want === 'function' ? function (x) { return x.i === OLD ? [0.001, 0.001] : want(x); } : want), OLD); };
  // the line between parts n-1 and n of a group: by this many percent of the group
  P.share = function (t, path, n, by) { t = copy(t); var g = at(t, path), a = g && g.k && g.k[n - 1], b = a && g.k[n]; if (!b) return t; by = clamp(by, 3 - a.w, b.w - 3); a.w += by; b.w -= by; return t; };
  // bigger or smaller, in its own group and in the one around it
  P.grow = function (t, i, f) {
    t = copy(t); var up = null, path = []; (function go(x, p) { if (x.k) x.k.some(function (y, n) { return go(y, p.concat([[x, n]])); }); else if (x.i === i) { path = p; return up = x; } return up; })(t, []);
    path.slice(-2).reverse().forEach(function (q, n) { var x = q[0].k[q[1]]; if (q[0].k.length > 1) x.w = clamp(x.w * (n ? 1 + (f - 1) / 2 : f), 4, 88 * sum(q[0]) / Math.max(1, sum(q[0]) - x.w + x.w * f)); }); return P.norm(t);
  };

  // Where everything stands in a window of w x h, with g pixels between: { L: {id: {x, y, w, h}}, B: the lines that can be pulled }.
  // min(leaf) = [width, height] it can't go under while there's room for all
  P.place = function (t, w, h, g, min) {
    var o = { L: {}, B: [] }; if (!t) return o;
    var need = function (x) { if (!x.k) return min ? min(x) : [40, 40]; return x.k.reduce(function (a, y) { var m = need(y), r = x.d === 'R'; return r ? [a[0] + m[0], Math.max(a[1], m[1])] : [Math.max(a[0], m[0]), a[1] + m[1]]; }, x.d === 'R' ? [g * (x.k.length - 1), 0] : [0, g * (x.k.length - 1)]); };
    (function go(x, X, Y, W, H, path) {
      if (!x.k) { o.L[x.i] = { x: X, y: Y, w: W, h: H, l: x }; return; }
      var R = x.d === 'R', all = (R ? W : H) - g * (x.k.length - 1), M = x.k.map(function (y) { return need(y)[R ? 0 : 1]; }), S = fit(x.k.map(function (y) { return y.w; }), M, all), p = R ? X : Y;
      x.k.forEach(function (y, n) {
        if (n) o.B.push(R ? { path: path, n: n, d: 'R', x: p - g, y: Y, w: g, h: H, all: all } : { path: path, n: n, d: 'C', x: X, y: p - g, w: W, h: g, all: all });
        if (R) go(y, p, Y, S[n], H, path.concat(n)); else go(y, X, p, W, S[n], path.concat(n)); p += S[n] + g;
      });
    })(t, 0, 0, w, h, []);
    return o;
  };
  // shares of a length, nobody under the least they need (when it isn't enough for all: by need)
  function fit(W, M, all) {
    var need = M.reduce(function (a, b) { return a + b; }, 0), one = M.reduce(function (a, b) { return a + (b > 80 ? 0 : b); }, 0), r1 = (all - one) / ((need - one) || 1);
    // (a piece of one line keeps its line, the others give: "My money" stood there cut in half)
    if (need >= all) return M.map(function (m) { return need > one && r1 > 0.4 ? (m > 80 ? r1 * m : m) : all * m / need; });
    var low = {}, again = true, S;
    while (again) { again = false; var s = 0, r = all; W.forEach(function (w, i) { if (low[i]) r -= M[i]; else s += w; }); S = W.map(function (w, i) { return low[i] ? M[i] : r * w / s; }); S.forEach(function (v, i) { if (!low[i] && v < M[i] - 0.01) { low[i] = 1; again = true; } }); }
    return S;
  }
  // which spot the pointer means, on a board that stands as o (place) says. swap: the middle of a piece means "change places"
  P.spotAt = function (o, x, y, w, h, swap) {
    var e = 12, b, i, r; if (x < e) return { edge: 'l' }; if (x > w - e) return { edge: 'r' }; if (y < e) return { edge: 't' }; if (y > h - e) return { edge: 'b' };
    b = o.B.filter(function (q) { return x >= q.x - 5 && x <= q.x + q.w + 5 && y >= q.y - 5 && y <= q.y + q.h + 5; }).sort(function (p, q) { return p.path.length - q.path.length; })[0]; if (b) return { path: b.path, n: b.n };
    for (i in o.L) { r = o.L[i]; if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) { var X = (x - r.x) / r.w, Y = (y - r.y) / r.h, D = [['l', X], ['r', 1 - X], ['t', Y], ['b', 1 - Y]].sort(function (p, q) { return p[1] - q[1]; })[0]; return { i: i, side: r.l.p === EMPTY || swap && D[1] > 0.3 ? 'x' : D[0] }; } }
    return null;
  };
  // the next spot in a direction, for the arrow keys: S = spots (as in add), n = the one it's on (-1: none yet, then from the middle). The same one when there's none
  P.toward = function (o, S, n, dir, w, h) {
    var F = { l: [0, 0.5], r: [1, 0.5], t: [0.5, 0], b: [0.5, 1], x: [0.5, 0.5] }, H = { l: [0.2, 0.5], r: [0.8, 0.5], t: [0.5, 0.2], b: [0.5, 0.8], x: [0.5, 0.5] }, pos = function (s) { var r = s.edge ? { x: 0, y: 0, w: w, h: h } : o.L[s.i], f = s.edge ? F[s.edge] : H[s.side]; return [r.x + r.w * f[0], r.y + r.h * f[1]]; };
    var p = S[n] ? pos(S[n]) : [w / 2, h / 2], best = n, m = 1e9; S.forEach(function (s, i) { if (i === n) return; var q = pos(s), dx = q[0] - p[0], dy = q[1] - p[1], on = dir === 'l' ? -dx : dir === 'r' ? dx : dir === 't' ? -dy : dy, off = Math.abs(dir === 'l' || dir === 'r' ? dy : dx); if (on > 1 && on + 2 * off < m) { m = on + 2 * off; best = i; } }); return best;
  };
  // the nearest piece in a direction
  P.near = function (o, i, dir) {
    var a = o.L[i], best = null, s = 1e9; if (!a) return null;
    Object.keys(o.L).forEach(function (j) { if (j === i) return; var b = o.L[j], dx = b.x + b.w / 2 - a.x - a.w / 2, dy = b.y + b.h / 2 - a.y - a.h / 2, over = 'lr'.indexOf(dir) >= 0 ? Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) : Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), far = dir === 'l' ? a.x - b.x - b.w : dir === 'r' ? b.x - a.x - a.w : dir === 't' ? a.y - b.y - b.h : b.y - a.y - a.h, side = 'lr'.indexOf(dir) >= 0 ? Math.abs(dy) : Math.abs(dx); if (over <= 0 || far < -1) return; if (far * 4 + side < s) { s = far * 4 + side; best = j; } });
    return best;
  };

  // ---- as text: a short code (letters, digits: safe in an address) and a line to read
  // R or C, how many, then for each its share in two digits and itself; a piece is its letter and the number of its style,
  // and w6 when it shows six side by side (nothing: as many as fit)
  P.code = function (t) { if (!t) return ''; if (!t.k) return t.p + (t.s || 0) + (t.c ? 'w' + t.c.toString(36) : ''); var W = whole(t.k.map(function (x) { return x.w; })); return t.d + t.k.length.toString(36) + t.k.map(function (x, i) { return ('0' + W[i]).slice(-2) + P.code(x); }).join(''); };
  function whole(W) { var s = W.reduce(function (a, b) { return a + b; }, 0) || 1, R = W.map(function (w) { return clamp(Math.round(100 * w / s), 1, 99); }); var d = 100 - R.reduce(function (a, b) { return a + b; }, 0), m = R.indexOf(Math.max.apply(null, R)); R[m] = clamp(R[m] + d, 1, 99); return R; }
  // back again, or null when it isn't one. known: { letter: { styles: [...], many: true } }; texts: the names given to pieces that take one, in order
  P.read = function (s, known, texts) {
    s = String(s || ''); var p = 0, had = {}, n = 0, bad = false; texts = (texts || []).slice();
    var t = (function go(deep) {
      var a = s.charAt(p); if (deep > MAX || bad) { bad = true; return null; }
      if (a === 'R' || a === 'C') { var c = parseInt(s.charAt(p + 1), 36), g = { d: a, k: [] }; p += 2; if (!(c >= 2 && c <= MAX)) { bad = true; return null; } for (var i = 0; i < c && !bad; i++) { var w = s.substr(p, 2); if (!/^\d\d$/.test(w)) { bad = true; return null; } p += 2; var x = go(deep + 1); if (x) { x.w = Math.max(1, +w); g.k.push(x); } } return g; }
      var m = /^([a-z_])(\d)$/.exec(s.substr(p, 2)); p += 2; if (!m || ++n > MAX) { bad = true; return null; } var wide = /^w([0-9a-z])/.exec(s.substr(p, 2)); if (wide) p += 2;
      if (m[1] === EMPTY) return { i: EMPTY + n, p: EMPTY, s: 0 }; var K = known[m[1]]; if (!K || had[m[1]] && !K.many) return null;   // (a piece that is gone, or twice: the rest still stands)
      had[m[1]] = (had[m[1]] || 0) + 1; var l = { i: K.many ? m[1] + had[m[1]] : m[1], p: m[1], s: +m[2] < (K.styles || [0]).length ? +m[2] : 0 }; if (wide && P.across(K, l.s).indexOf(parseInt(wide[1], 36)) >= 0) l.c = parseInt(wide[1], 36); if (K.many) l.t = String(texts.shift() || '').slice(0, 60); return l;
    })(0);
    return bad || p !== s.length ? null : P.norm(t);
  };
  // how many side by side one can choose in this style of a piece (across: { style: [3, 4, 5] })
  P.across = function (K, s) { return K && K.across && K.across[s] || []; };
  // "Three columns · left 16%: 11 Nominations left · middle 62%: 6 My money, 1 Players up · right 22%: ...". name(leaf)
  var NUM = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
  P.words = function (t, name) {
    var one = function (x) { return !x.k ? x.p === EMPTY ? 'empty' : name(x) : x.d === 'R' ? '[' + x.k.map(one).join(' | ') + ']' : x.k.map(one).join(', '); };
    if (!t) return 'Empty'; if (!t.k) return 'One piece · ' + one(t);
    var n = t.k.length, R = t.d === 'R', W = whole(t.k.map(function (x) { return x.w; })), H = R ? n === 2 ? ['left', 'right'] : n === 3 ? ['left', 'middle', 'right'] : null : n === 2 ? ['top', 'bottom'] : n === 3 ? ['top', 'middle', 'bottom'] : null;
    return (NUM[n] || n) + (R ? ' columns' : ' rows') + ' · ' + t.k.map(function (x, i) { return (H ? H[i] : (R ? 'column ' : 'row ') + (i + 1)) + ' ' + W[i] + '%: ' + one(x); }).join(' · ');
  };

  // Another frame for the same pieces. frame: a tree with places instead of pieces ({ to: 'main' | 'side' | 'strip', row: side by side in there }); kind(leaf) says where a
  // piece is at home, tall(leaf) how high it likes to be. Places nobody is left for stay as empty ones
  P.format = function (t, frame, kind, tall) {
    var L = P.leaves(t).filter(function (l) { return l.p !== EMPTY; }).map(copy), Z = [], q = copy(frame), n = 0; if (!q) return null;
    P.each(q, function (z) { z.in = []; z.sum = 0; Z.push(z); });
    var put = function (l, to) { var A = Z.filter(function (z) { return z.to === to; }); if (!A.length) A = Z.filter(function (z) { return z.to === (to === 'strip' ? 'main' : 'side'); }); if (!A.length) A = Z; var z = A.sort(function (a, b) { return a.sum - b.sum; })[0]; z.in.push(l); z.sum += tall(l) * (z.row ? 0.45 : 1); };
    L.forEach(function (l) { put(l, kind(l)); });
    // (a big place left empty while pieces stand on top of each other beside it: the first of the fullest pile goes there)
    Z.forEach(function (z) { var y = z.in.length || z.to === 'strip' ? null : Z.filter(function (q) { return !q.row && q.to !== 'strip' && q.in.length > 1; }).sort(function (a, b) { return b.sum - a.sum; })[0]; if (y) { var l = y.in.shift(); y.sum -= tall(l); z.in.push(l); z.sum = tall(l); } });
    return P.norm((function go(x) {
      if (x.k) { x.k = x.k.map(go); return x; }
      if (!x.in.length) return { i: EMPTY + (++n), p: EMPTY, s: 0, w: x.w };
      if (x.in.length === 1) { x.in[0].w = x.w; return x.in[0]; }
      return { d: x.to === 'strip' || x.row ? 'R' : 'C', w: x.w, k: x.in.map(function (l) { l.w = x.to === 'strip' || x.row ? 50 : tall(l); return l; }) };
    })(q));
  };

  // ================================================================== the board: the same with the mouse, a finger, the keyboard
  // o: { pieces: { letter: { n, name, styles, across: { style: [how many side by side] }, min: [w, h], want: [w, h], many, free } }, tree, shelf: an element for what isn't on the board,
  //      paint(leaf, body, w, h): fills a piece, change(tree): after every step, say(text): what just happened, press: what to say when somebody presses what is in a piece while building, narrow: under this width
  //      the pieces simply stand under each other }
  P.board = function (host, o) {
    var esc = U.esc, B = { tree: copy(o.tree), build: true, el: host }, G = 10, El = {}, back = [], fwd = [], arm = null, drag = null, seen = null, ghost, layer;
    var K = function (l) { return o.pieces[l.p] || {}; }, name = B.name = function (l) { return l.p === EMPTY ? 'Empty place' : (K(l).n + (K(l).many ? String.fromCharCode(64 + (+l.i.slice(1) || 1)) : '')) + ' ' + (l.t || K(l).name); }, say = o.say || function () {};
    host.classList.add('pz-board'); css();
    ghost = document.createElement('div'); ghost.className = 'pz-ghost'; ghost.hidden = true; layer = document.createElement('div'); layer.className = 'pz-bars'; host.appendChild(ghost); host.appendChild(layer);
    var min = function (l) { var m = K(l).min; return l.p === EMPTY ? [90, 60] : typeof m === 'function' ? m(l) : m || [150, 90]; }, want = function (l) { var w = K(l).want || [260, 220]; if (typeof w === 'function') w = w(l); return [w[0] / Math.max(1, host.clientWidth), w[1] / Math.max(1, host.clientHeight)]; };
    B.flat = function () { return host.clientWidth < (o.narrow || 700); };
    // while it's used, empty places are no places
    B.shown = function () { var t = copy(B.tree); if (!B.build) P.leaves(t).forEach(function (l) { if (l.p === EMPTY) t = P.take(t, l.i); }); return t; };

    // everything to its place. t: a tree to show for now (a preview), or the real one
    function lay(t) {
      t = t || B.shown(); var flat = B.flat(), O = flat ? null : P.place(t, host.clientWidth, host.clientHeight, G, min), ids = {}, order = P.leaves(t); host.classList.toggle('pz-flat', flat); host.classList.toggle('pz-build', B.build); host.classList.toggle('pz-void', !order.length);
      order.forEach(function (l, n) {
        ids[l.i] = 1; var e = El[l.i] || (El[l.i] = piece(l)), r = O && O.L[l.i], id = [l.p, l.s, l.c, l.t].join(); if (e.id !== id) { e.id = id; delete e.typed; head(e, l); e.html = null; } e.l = l;
        if (flat) { e.el.style.cssText = ''; if (host.children[n + 2] !== e.el) host.insertBefore(e.el, host.children[n + 2] || null); }
        else if (!drag || drag.i !== l.i) { e.el.style.cssText = 'left:' + r.x + 'px;top:' + r.y + 'px;width:' + r.w + 'px;height:' + r.h + 'px'; }
        var w = flat ? host.clientWidth : r.w; e.w = w; e.h = flat ? 0 : r.h; e.el.classList.toggle('pz-s', w < 330); e.el.classList.toggle('pz-m', w >= 330 && w < 620);
      });
      Object.keys(El).forEach(function (i) { if (!ids[i] && !(drag && drag.i === i)) { El[i].el.remove(); delete El[i]; } });
      return O;
    }
    function piece(l) { var s = document.createElement('section'); s.className = 'pz'; s.dataset.i = l.i; s.innerHTML = '<div class="pz-h"></div><div class="pz-b"></div>'; host.appendChild(s); return { el: s, bar: s.firstChild, b: s.lastChild }; }
    function head(e, l) {
      var k = K(l), nm = esc(name(l)); e.el.classList.toggle('pz-none', l.p === EMPTY); e.el.classList.toggle('pz-bare', !!k.bare); e.el.setAttribute('aria-label', name(l));
      e.bar.innerHTML = l.p === EMPTY ? '<button type="button" class="pz-n" data-pz="here">Drop a piece here</button><button type="button" class="pz-t" data-pz="off" aria-label="Take this empty place away">×</button>'
        : '<h2><button type="button" class="pz-n" data-pz="hold" title="Drag it. Or: arrow keys change places, Enter picks it up, + and − size, Delete takes it off"><b>' + (k.free ? nm.split(' ')[0] + '</b>' : nm.replace(' ', '</b> ')) + '</button></h2>' + (k.free ? '<input class="pz-in" data-pz="name" maxlength="60" aria-label="What it is" placeholder="Say what it is" value="' + esc(l.t || '') + '">' : '') +
          (k.styles && k.styles.length > 1 ? '<select data-pz="style" aria-label="How ' + nm + ' looks">' + k.styles.map(function (x, i) { return '<option value="' + i + '"' + (i === l.s ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>' : '') +
          (P.across(k, l.s).length ? '<select data-pz="across" aria-label="How many side by side in ' + nm + '"><option value="">auto</option>' + P.across(k, l.s).map(function (x) { return '<option value="' + x + '"' + (x === l.c ? ' selected' : '') + '>' + x + ' wide</option>'; }).join('') + '</select>' : '') +
          '<span class="pz-ts"><button type="button" class="pz-t pz-mv" data-pz="up" aria-label="' + nm + ' up">↑</button><button type="button" class="pz-t pz-mv" data-pz="down" aria-label="' + nm + ' down">↓</button><button type="button" class="pz-t pz-sz" data-pz="less" aria-label="' + nm + ' smaller">−</button><button type="button" class="pz-t pz-sz" data-pz="more" aria-label="' + nm + ' bigger">+</button><button type="button" class="pz-t" data-pz="off" aria-label="Take ' + nm + ' off">×</button></span>';
    }
    function lines(O) {
      if (!B.build || !O) { layer.innerHTML = ''; return; }
      var f = document.activeElement && document.activeElement.dataset.bar; layer.innerHTML = O.B.map(function (b, n) { return '<div class="pz-bar pz-' + b.d + '" role="separator" tabindex="0" aria-orientation="' + (b.d === 'R' ? 'vertical' : 'horizontal') + '" aria-label="Pull to change the size, or use the arrow keys" data-bar="' + n + '" style="left:' + b.x + 'px;top:' + b.y + 'px;width:' + b.w + 'px;height:' + b.h + 'px"></div>'; }).join(''); B.O = O;
      if (f && layer.children[f]) layer.children[f].focus({ preventScroll: true });
    }
    B.fill = function () { P.leaves(B.shown()).forEach(function (l) { var e = El[l.i]; if (e && l.p !== EMPTY) o.paint(e.typed === undefined ? l : Object.assign({}, l, { t: e.typed }), e.b, e.w, e.h, e); }); };
    // the tree with a name as it stands while it's typed (the tree itself has it once the box is left)
    B.now = function () { var t = copy(B.tree); P.leaves(t).forEach(function (l) { var e = El[l.i]; if (e && e.typed !== undefined) l.t = e.typed; }); return t; };
    B.show = function () { B.O = lay(); lines(B.O); shelf(); B.fill(); };
    // a step: the tree is another one from now on, and undo takes it back
    B.to = function (t, what) { var a = P.code(B.tree) + names(B.tree), b = P.code(t) + names(t); if (a === b) { B.show(); return false; } back.push(B.tree); if (back.length > 100) back.shift(); fwd = []; B.tree = t; B.show(); if (what) say(what); if (o.change) o.change(B.tree); return true; };
    function names(t) { return P.leaves(t).map(function (l) { return l.t || ''; }).join('~'); }
    B.undo = function () { if (!back.length) return false; fwd.push(B.tree); B.tree = back.pop(); B.show(); say('Undone'); if (o.change) o.change(B.tree); return true; };
    B.redo = function () { if (!fwd.length) return false; back.push(B.tree); B.tree = fwd.pop(); B.show(); say('Done again'); if (o.change) o.change(B.tree); return true; };
    B.can = function () { return [back.length, fwd.length]; };
    B.mode = function (build) { disarm(); B.build = build; B.show(); };
    B.has = function (p) { return P.leaves(B.shown()).filter(function (l) { return l.p === p; })[0] || null; };
    B.flash = function (i) { var e = El[i]; if (!e) return; e.el.classList.remove('pz-flash'); void e.el.offsetWidth; e.el.classList.add('pz-flash'); e.el.scrollIntoView({ block: 'nearest' }); var b = U.qs('.pz-n', e.el); if (b && B.build) b.focus({ preventScroll: true }); };
    // your own idea has landed: what it is can be typed at once
    function write(l) { var e = K(l).free && !B.flat() && El[l.i], i = e && U.qs('.pz-in', e.el); if (i) i.focus({ preventScroll: true }); }
    function fresh(p) { var n = 1, l = { p: p, s: 0 }; if (o.pieces[p].many) { while (P.find(B.tree, p + n)) n++; l.i = p + n; l.t = ''; } else l.i = p; return l; }

    // ---- what isn't on the board
    function shelf() {
      if (!o.shelf) return; var on = {}; P.leaves(B.tree).forEach(function (l) { on[l.p] = l.i; });
      var h = Object.keys(o.pieces).map(function (p) { var k = o.pieces[p], u = on[p] && !k.many; return '<li><button type="button" class="pz-chip' + (u ? ' on' : '') + (arm && arm.l.p === p && !arm.on ? ' armed' : '') + '" data-chip="' + p + '" title="' + esc(k.what || '') + '"><b>' + k.n + '</b> <span>' + esc(k.name) + '</span>' + (u ? '<i aria-label="on the board">✓</i>' : '') + '</button></li>'; }).join('');
      if (o.shelf.pzHtml !== h) { var f = document.activeElement && o.shelf.contains(document.activeElement) && document.activeElement.dataset.chip; o.shelf.innerHTML = o.shelf.pzHtml = h; if (f) { var b = U.qs('[data-chip="' + f + '"]', o.shelf); if (b) b.focus({ preventScroll: true }); } }
    }

    // ---- a preview: where it would land, the others already making room
    function preview(spot, l, on) {
      var t = !spot ? null : on ? P.move(B.tree, l.i, spot, want) : P.add(B.tree, l, spot, want), key = JSON.stringify(spot); if (key === seen) return t; seen = key; host.classList.add('pz-live');
      var O = lay(t || undefined), r = t && O && O.L[l.i]; ghost.hidden = !r; if (r) ghost.style.cssText = 'left:' + r.x + 'px;top:' + r.y + 'px;width:' + r.w + 'px;height:' + r.h + 'px'; return t;
    }
    function calm() { ghost.hidden = true; seen = null; host.classList.remove('pz-live'); }
    function local(e) { var r = host.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, r.width, r.height]; }
    function inside(q) { return q[0] >= -6 && q[1] >= -6 && q[0] <= q[2] + 6 && q[1] <= q[3] + 6; }

    // ---- dragging, with the mouse or a finger. The real piece is under the pointer, not a gray box
    function start(e, l, on, src) {
      if (e.button) return; var x0 = e.clientX, y0 = e.clientY, touch = e.pointerType === 'touch', go = null, base = B.O, spot = null, w, h, dx, dy, t = null;
      var mv = function (ev) {
        if (!go) {
          if (Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) < 6) return; if (B.flat()) { end(); return; }
          disarm(); drag = { i: l.i }; var q = host.getBoundingClientRect(), r = on ? base.L[l.i] : null, k = want(l); w = r ? Math.min(r.w, 420) : Math.min(420, Math.max(min(l)[0], k[0] * q.width)); h = r ? Math.min(r.h, 300) : Math.min(300, Math.max(min(l)[1], k[1] * q.height));
          dx = r ? clamp((x0 - q.left - r.x) * w / r.w, 10, w - 10) : w / 2; dy = r ? clamp((y0 - q.top - r.y) * h / r.h, 8, h - 8) : 14;
          if (!on) { El[l.i] = piece(l); El[l.i].l = l; head(El[l.i], l); El[l.i].id = [l.p, l.s, l.c, l.t].join(); } go = El[l.i]; go.el.classList.add('pz-drag'); document.body.classList.add('pz-dragging'); go.w = w; go.h = h; go.el.classList.toggle('pz-s', w < 330); if (!on) o.paint(l, go.b, w, h, go);
        }
        var c = local(ev); go.el.style.cssText = 'left:0;top:0;width:' + w + 'px;height:' + h + 'px;transform:translate(' + (c[0] - dx) + 'px,' + (c[1] - dy) + 'px)';
        var out = !inside(c); spot = out ? null : base && Object.keys(base.L).length ? P.spotAt(base, c[0], c[1], c[2], c[3], on) : { edge: 'l' }; if (on && spot && spot.i === l.i) spot = null; if (!on && spot && spot.side === 'x' && base.L[spot.i].l.p !== EMPTY) spot.side = 't';
        go.el.classList.toggle('pz-out', out && on); if (o.shelf) o.shelf.classList.toggle('pz-bin', out && on); t = preview(spot, l, on); drag.off = out && on;
        ev.preventDefault();
      }, end = function () {
        window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', no); window.removeEventListener('keydown', key, true); window.removeEventListener('touchmove', hold);
        if (!go) return; document.body.classList.remove('pz-dragging'); if (o.shelf) o.shelf.classList.remove('pz-bin'); var g = go; go = null; drag = null; g.el.classList.remove('pz-drag', 'pz-out'); g.el.classList.add('pz-land'); setTimeout(function () { g.el.classList.remove('pz-land'); }, 260); calm();
        var kill = function (ev) { ev.stopPropagation(); ev.preventDefault(); }; window.addEventListener('click', kill, true); setTimeout(function () { window.removeEventListener('click', kill, true); }, 30);
      }, up = function () { var was = go, off = drag && drag.off, T = t, s = spot; end(); if (!was) { if (src && src.click) src.click(); else if (on && !B.flat() && o.press) say(o.press); return; } if (off) B.to(P.take(B.tree, l.i), name(l) + ' taken off'); else if (T && s) { B.to(T, name(l) + ' is in its place'); if (!on) write(l); } else B.show(); },
        no = function () { end(); B.show(); }, key = function (ev) { if (ev.key === 'Escape') { ev.stopPropagation(); no(); } }, hold = function (ev) { if (go) ev.preventDefault(); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', no); window.addEventListener('keydown', key, true); if (touch) window.addEventListener('touchmove', hold, { passive: false });
    }

    // ---- without dragging: pick it, then the spot, by tap or with the arrow keys
    function spots() {
      if (!B.tree) return [{ edge: 'l' }]; var S = []; P.each(B.tree, function (l) { if (arm.on && l.i === arm.l.i) return; if (l.p === EMPTY) S.push({ i: l.i, side: 'x' }); else (B.flat() ? ['t', 'b'] : ['l', 't', 'r', 'b']).forEach(function (s) { S.push({ i: l.i, side: s }); }); });
      if (!B.flat()) ['l', 't', 'r', 'b'].forEach(function (s) { S.push({ edge: s }); }); return S;
    }
    function where(s) { var S = { l: 'left of ', r: 'right of ', t: 'above ', b: 'under ', x: 'in the place of ' }, E = { l: 'the whole left side', r: 'the whole right side', t: 'all along the top', b: 'all along the bottom' }; return s.edge ? E[s.edge] : S[s.side] + name(P.find(B.tree, s.i).l); }
    B.arm = function (l, on) { arm = { l: l, on: on, at: -1 }; host.classList.add('pz-arming'); shelf(); say('Where should ' + name(l) + ' go? ' + (B.flat() ? 'Tap "Put it here" where you want it.' : 'Tap a spot, or use the arrows'), true); if (B.flat()) gaps(); else host.focus({ preventScroll: true }); };
    function disarm() { if (!arm) return; arm = null; host.classList.remove('pz-arming'); U.qsa('.pz-gap', host).forEach(function (e) { e.remove(); }); calm(); shelf(); }
    function land(s) { var a = arm; if (!a || !s) return; var t = a.on ? P.move(B.tree, a.l.i, s, want) : P.add(B.tree, a.l, s, want); disarm(); B.to(t, name(a.l) + ' is in its place'); B.flash(a.l.i); if (!a.on) write(a.l); }
    // on a phone: a button between every two pieces
    function gaps() { var b = function (s, before) { var g = document.createElement('button'); g.type = 'button'; g.className = 'pz-gap'; g.textContent = 'Put it here'; g.onclick = function (e) { e.stopPropagation(); land(s); }; host.insertBefore(g, before); }; var L = P.leaves(B.tree); if (!L.length) { b({ edge: 't' }, null); return; } L.forEach(function (l) { b({ i: l.i, side: l.p === EMPTY ? 'x' : 't' }, El[l.i].el); }); b({ i: L[L.length - 1].i, side: 'b' }, null); }
    host.tabIndex = -1;
    host.addEventListener('pointermove', function (e) { if (!arm || B.flat() || e.pointerType === 'touch') return; var c = local(e), s = B.O && Object.keys(B.O.L).length ? P.spotAt(B.O, c[0], c[1], c[2], c[3], arm.on) : { edge: 'l' }; if (arm.on && s && s.i === arm.l.i) s = null; preview(s, arm.l, arm.on); });
    host.addEventListener('keydown', function (e) {
      if (!B.build) return; var k = e.key, a = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 't', ArrowDown: 'b' }[k], bar = e.target.dataset.bar, hold = e.target.dataset.pz === 'hold' && e.target.closest('.pz').dataset.i;
      if (arm) { var S = spots(); if (a) { if (!B.flat() && B.tree) { arm.at = P.toward(B.O, S, arm.at, a, host.clientWidth, host.clientHeight); if (arm.at < 0) arm.at = 0; } else arm.at = (arm.at + (a === 'r' || a === 'b' ? 1 : S.length - 1 + (arm.at < 0 ? 1 : 0))) % S.length; if (!B.flat()) preview(S[arm.at], arm.l, arm.on); say(where(S[arm.at]) + '. Enter: here. Esc: leave it', true); } else if (k === 'Enter' && arm.at >= 0) land(S[arm.at]); else if (k === 'Escape') { disarm(); B.show(); say('Left as it was'); } else return; e.preventDefault(); e.stopPropagation(); return; }
      if (bar !== undefined && a) { var b = B.O.B[bar]; if ((b.d === 'R') === (a === 'l' || a === 'r')) { B.to(P.share(B.tree, b.path, b.n, a === 'l' || a === 't' ? -2 : 2)); e.preventDefault(); } return; }
      if (!hold) return;
      if (a) { var j = B.flat() ? null : P.near(B.O, hold, a); if (B.flat()) step(hold, a === 'l' || a === 't' ? -1 : 1); else if (j) { B.to(P.swap(B.tree, hold, j), 'Changed places with ' + name(P.find(B.tree, j).l)); B.flash(hold); } else say('Nothing on that side'); }
      else if (k === 'Enter' || k === ' ') B.arm(P.find(B.tree, hold).l, true); else if (k === '+' || k === '=') { B.to(P.grow(B.tree, hold, 1.25)); B.flash(hold); } else if (k === '-') { B.to(P.grow(B.tree, hold, 0.8)); B.flash(hold); } else if (k === 'Delete' || k === 'Backspace') off(hold); else return;
      e.preventDefault(); e.stopPropagation();
    });
    function off(i) { var l = P.find(B.tree, i).l; B.to(P.take(B.tree, i), name(l) + ' taken off'); var n = U.qs('.pz-n', host) || o.shelf && U.qs('[data-chip="' + l.p + '"]', o.shelf); if (n) n.focus({ preventScroll: true }); }
    // one up or down in the reading order (a phone)
    function step(i, by) { var L = P.leaves(B.tree), n = L.findIndex(function (l) { return l.i === i; }), m = L[n + by]; if (m) { B.to(P.swap(B.tree, i, m.i)); B.flash(i); } }
    host.addEventListener('pointerdown', function (e) {
      if (!B.build) return; var bar = e.target.closest('.pz-bar'), s = e.target.closest('.pz'); if (arm) return;
      if (bar) { pull(e, B.O.B[+bar.dataset.bar]); return; }
      if (!s || e.target.closest('input,select,.pz-t')) return; var l = P.find(B.tree, s.dataset.i); if (!l || l.l.p === EMPTY) return; if (e.pointerType !== 'touch') e.preventDefault(); if (e.pointerType !== 'touch' || e.target.closest('.pz-h')) start(e, l.l, true, null); var nb = U.qs('.pz-n', s); if (nb) nb.focus({ preventScroll: true });
    });
    host.addEventListener('click', function (e) {
      if (!B.build) return; if (arm && !B.flat()) { var c = local(e), sp = B.O && Object.keys(B.O.L).length ? P.spotAt(B.O, c[0], c[1], c[2], c[3], arm.on) : { edge: 'l' }; if (sp && !arm.on && sp.side === 'x' && P.find(B.tree, sp.i).l.p !== EMPTY) sp.side = 't'; e.preventDefault(); e.stopPropagation(); if (sp && !(arm.on && sp.i === arm.l.i)) land(sp); return; }
      var b = e.target.closest('[data-pz]'), s = e.target.closest('.pz'); if (!b || !s) return; var i = s.dataset.i, k = b.dataset.pz;
      if (k === 'off') off(i); else if (k === 'more' || k === 'less') { B.to(P.grow(B.tree, i, k === 'more' ? 1.25 : 0.8)); } else if (k === 'up' || k === 'down') step(i, k === 'up' ? -1 : 1); else if (k === 'here') say('Take a piece from the shelf and put it here', true);
    });
    host.addEventListener('dblclick', function (e) { var s = B.build && !arm && e.target.closest('.pz'); if (s && s.dataset.i && !s.classList.contains('pz-none') && !e.target.closest('input,select,.pz-t')) B.arm(P.find(B.tree, s.dataset.i).l, true); });
    host.addEventListener('change', function (e) { var k = e.target.dataset.pz, s = e.target.closest('.pz'); if (!B.build || !s || ['style', 'across', 'name'].indexOf(k) < 0) return; var t = copy(B.tree), l = P.find(t, s.dataset.i).l; if (k === 'style') { l.s = +e.target.value; if (P.across(K(l), l.s).indexOf(l.c) < 0) delete l.c; } else if (k === 'across') { if (e.target.value) l.c = +e.target.value; else delete l.c; } else { var E = El[l.i], was = name(l); l.t = e.target.value.trim(); delete E.typed; E.id = [l.p, l.s, l.c, l.t].join(); [E.el].concat(U.qsa('[aria-label]', E.bar)).forEach(function (x) { x.setAttribute('aria-label', x.getAttribute('aria-label').replace(was, name(l))); }); } B.to(t); });
    host.addEventListener('input', function (e) { var s = e.target.dataset.pz === 'name' && e.target.closest('.pz'), E = s && El[s.dataset.i]; if (E) { E.typed = e.target.value.trim(); B.fill(); if (o.typing) o.typing(); } });
    // what is in a piece can be looked at with the wheel while it can't be pressed
    host.addEventListener('wheel', function (e) { var s = B.build && !B.flat() && e.target.closest('.pz'); if (!s) return; var b = s.lastChild, c = [b].concat(U.qsa('*', b)).filter(function (x) { return x.scrollHeight > x.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(x).overflowY); })[0]; if (c) c.scrollTop += e.deltaY; }, { passive: true });
    // the line between two parts
    function pull(e, b) {
      if (!b) return; e.preventDefault(); var x0 = e.clientX, y0 = e.clientY, was = B.tree, t = was; host.classList.add('pz-pull'); document.body.classList.add(b.d === 'R' ? 'pz-ew' : 'pz-ns');
      // (from the sizes as they stand, which the least a piece needs may have changed)
      var g = at(copy(was), b.path), real = copy(was), O = B.O, box = at(real, b.path); if (g && box) { var size = function (x) { var L = P.leaves(x).map(function (l) { return O.L[l.i]; }), a = Math.min.apply(null, L.map(function (r) { return b.d === 'R' ? r.x : r.y; })), z = Math.max.apply(null, L.map(function (r) { return b.d === 'R' ? r.x + r.w : r.y + r.h; })); return z - a; }; box.k.forEach(function (x) { x.w = 100 * size(x) / b.all; }); }
      var mv = function (ev) { t = P.share(real, b.path, b.n, 100 * (b.d === 'R' ? ev.clientX - x0 : ev.clientY - y0) / b.all); var o2 = lay(t); U.qsa('.pz-bar', layer).forEach(function (q, n) { var r = o2.B[n]; if (r) q.style.cssText = 'left:' + r.x + 'px;top:' + r.y + 'px;width:' + r.w + 'px;height:' + r.h + 'px'; }); },
        up = function () { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); host.classList.remove('pz-pull'); document.body.classList.remove('pz-ew', 'pz-ns'); B.to(t); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    }
    if (o.shelf) {
      var pick = function (p) { var k = o.pieces[p], on = !k.many && B.has(p); if (on) { B.flash(on.i); say(name(on) + ' is on the board: drag it, or press × to take it off'); return; } if (arm && arm.l.p === p) { disarm(); B.show(); return; } if (!B.tree) { var l = fresh(p); B.to(l, name(l) + ' is in its place'); write(l); return; } B.arm(fresh(p), false); };
      o.shelf.addEventListener('pointerdown', function (e) { var b = e.target.closest('[data-chip]'); if (!b || !B.build || B.flat()) return; var p = b.dataset.chip, on = !o.pieces[p].many && P.leaves(B.tree).filter(function (l) { return l.p === p; })[0]; if (e.pointerType !== 'touch') e.preventDefault(); b.focus({ preventScroll: true }); var got = 0; start(e, on || fresh(p), !!on, { click: function () { if (!got++) { skip = Date.now(); pick(p); } } }); });
      var skip = 0; o.shelf.addEventListener('click', function (e) { var b = e.target.closest('[data-chip]'); if (b && Date.now() - skip > 400) pick(b.dataset.chip); });
      o.shelf.addEventListener('keydown', function (e) { if (arm && (/^Arrow/.test(e.key) || e.key === 'Escape' || e.key === 'Enter' && arm.at >= 0)) { host.focus({ preventScroll: true }); host.dispatchEvent(new KeyboardEvent('keydown', { key: e.key, bubbles: true })); e.preventDefault(); } });
    }
    if (window.ResizeObserver) { var W = 0, H = 0; B.ro = new ResizeObserver(function () { if (!host.isConnected) { B.ro.disconnect(); return; } if (host.clientWidth === W && (B.flat() || host.clientHeight === H) || drag) return; W = host.clientWidth; H = host.clientHeight; host.classList.add('pz-pull'); B.show(); setTimeout(function () { host.classList.remove('pz-pull'); }, 60); }); B.ro.observe(host); }
    B.show(); return B;
  };

  function css() {
    if (document.getElementById('pz-css')) return; var s = document.createElement('style'); s.id = 'pz-css'; s.textContent =
      '.pz-board{position:relative;outline:0}.pz{position:absolute;display:flex;flex-direction:column;min-width:0;background:var(--card);border:1px solid var(--line);border-radius:10px;overflow:hidden;contain:layout paint;transition:left .16s,top .16s,width .16s,height .16s;box-sizing:border-box}.pz-pull .pz{transition:none}@media (prefers-reduced-motion:reduce){.pz{transition:none}}' +
      '.pz-h{align-items:center;gap:4px;flex:0 0 auto;padding:2px 3px 2px 0;background:var(--card2);border-bottom:1px solid var(--line);font-size:var(--fs-sm);min-height:25px}.pz>.pz-h{display:flex}.pz-board:not(.pz-build) .pz-bare>.pz-h{display:none}.pz-board:not(.pz-build) :is(.pz-ts,.pz-h select,.pz-in,.pz-n b){display:none}.pz-board:not(.pz-build) .pz-h{background:none;border:0;min-height:22px;padding-top:5px}.pz-board:not(.pz-build) .pz-n{cursor:default;pointer-events:none;padding-left:10px}.pz-h h2{display:flex;flex:1 1 auto;min-width:0;margin:0;font-size:inherit}.pz-h h2:has(+.pz-in){flex:0 0 auto}.pz-n{flex:1 1 auto;min-width:0;border:0;background:none;color:inherit;font:inherit;font-weight:600;text-align:left;padding:2px 4px 2px 7px;cursor:grab;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pz-n b{display:inline-block;min-width:1.5em;text-align:center;background:var(--accent);color:var(--on-accent);border-radius:5px;padding:0 4px;margin-right:3px;font-weight:700}' +
      '.pz-t{border:0;background:none;color:var(--muted);font:inherit;font-weight:700;width:21px;height:21px;padding:0;border-radius:5px;cursor:pointer;line-height:1}.pz-t:hover{background:var(--line);color:var(--ink)}.pz-ts{display:flex;flex:0 0 auto}.pz-mv{display:none}.pz-board:not(.pz-flat)>.pz{container-type:inline-size}@container (max-width:215px){.pz-sz{display:none}.pz-h:not(:has(select,.pz-in)) .pz-n{white-space:normal;line-height:1.15}}.pz-h select{flex:0 1 auto;min-width:0;max-width:92px;height:21px;min-height:0;padding:0 2px;font-size:var(--fs-xs)}.pz-in{flex:9 1 70px;min-width:0;height:21px;padding:0 6px;border:1px solid var(--line);border-radius:5px;background:var(--bg);color:inherit;font:inherit;font-size:var(--fs-sm)}' +
      '.pz-b{flex:1 1 auto;min-height:0;overflow:auto;padding:8px 10px;overscroll-behavior:contain}.pz-build:not(.pz-flat)>.pz>.pz-b{pointer-events:none}.pz-build>.pz{cursor:grab}.pz-build>.pz:hover,.pz-build>.pz:focus-within{border-color:var(--accent)}' +
      '.pz-void.pz-build:not(.pz-flat)::before{content:"Drop a piece here";position:absolute;inset:0;display:grid;place-items:center;border:1px dashed var(--axis);border-radius:10px;color:var(--muted);font-size:var(--fs-sm);font-weight:500}.pz-none{border-style:dashed;background:none}.pz-none .pz-b{display:none}.pz-none>.pz-h{flex:1;background:none;border:0}.pz-none .pz-n{text-align:center;color:var(--muted);font-weight:500;cursor:default}' +
      '.pz-ghost{position:absolute;z-index:4;border:2px dashed var(--accent);border-radius:10px;background:var(--info-bg);pointer-events:none;transition:left .12s,top .12s,width .12s,height .12s;box-sizing:border-box}.pz-arming,.pz-arming .pz,.pz-arming .pz-n{cursor:copy}.pz-arming .pz-bars{pointer-events:none}' +
      '.pz.pz-drag{z-index:9;transition:none;opacity:.94;box-shadow:0 14px 34px rgba(0,0,0,.5);border-color:var(--accent);cursor:grabbing;pointer-events:none}.pz.pz-out{opacity:.5}.pz.pz-land{z-index:8}.pz-dragging,.pz-dragging *{cursor:grabbing !important;user-select:none;-webkit-user-select:none}.pz-ew,.pz-ew *{cursor:col-resize !important;user-select:none}.pz-ns,.pz-ns *{cursor:row-resize !important;user-select:none}.pz-bin{outline:2px dashed var(--bad);outline-offset:-2px}' +
      '.pz-bar{position:absolute;z-index:3;touch-action:none}.pz-bar::after{content:"";position:absolute;border-radius:3px;background:var(--axis);opacity:.55}.pz-R{cursor:col-resize}.pz-C{cursor:row-resize}.pz-R::after{left:3px;right:3px;top:calc(50% - 16px);height:32px}.pz-C::after{top:3px;bottom:3px;left:calc(50% - 16px);width:32px}.pz-bar:hover::after,.pz-bar:focus-visible::after{background:var(--accent);opacity:1}.pz-R:hover::after{top:0;height:100%}.pz-C:hover::after{left:0;width:100%}.pz-live .pz-bar{visibility:hidden}' +
      '.pz-build:not(.pz-flat) .pz-h{touch-action:none}@keyframes pzflash{30%{box-shadow:0 0 0 4px var(--accent)}}.pz-flash{animation:pzflash .7s}' +
      '.pz-chip{display:flex;gap:6px;align-items:center;width:100%;white-space:nowrap;min-height:0;line-height:1.35;border:1px solid var(--line);border-radius:8px;background:var(--card);color:inherit;font:inherit;font-size:var(--fs-sm);padding:2px 5px;text-align:left;cursor:grab;touch-action:none}.pz-strip .pz-chip{padding:2px 0;justify-content:center}.pz-strip .pz-chip span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.pz-strip .pz-chip i{right:0;top:-3px}.pz-chip b{min-width:1.4em;text-align:center;background:var(--accent);color:var(--on-accent);border-radius:5px;padding:0 3px}.pz-chip span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}.pz-chip{position:relative}.pz-chip i{position:absolute;right:3px;top:1px;color:var(--good);font-style:normal;font-size:.7rem;font-weight:700}.pz-chip.on span{color:var(--muted)}.pz-chip.on b{background:var(--line);color:var(--ink)}.pz-chip.armed{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent)}.pz-chip:hover{border-color:var(--accent)}' +
      '.pz-flat .pz{position:static;margin:0 0 10px;transition:none}.pz-flat .pz-b{max-height:62vh}.pz-flat .pz-mv{display:block}.pz-flat .pz-sz,.pz-flat .pz-bars,.pz-flat .pz-ghost{display:none}.pz-flat .pz-h{min-height:42px}.pz-flat .pz-t{width:38px;height:38px}.pz-flat .pz-n{min-height:38px}.pz-flat .pz-h select,.pz-flat .pz-in{height:36px}@media (max-width:480px){.pz-flat .pz-h:has(select~select){flex-wrap:wrap;padding-left:6px}.pz-flat .pz-h select:has(~select),.pz-flat .pz-h select~select{order:2;flex:1 1 40%;max-width:none}}.pz-gap{display:block;width:100%;min-height:44px;margin:0 0 10px;border:2px dashed var(--accent);border-radius:10px;background:var(--info-bg);color:inherit;font:inherit}';
    document.head.appendChild(s);
  }
})();
