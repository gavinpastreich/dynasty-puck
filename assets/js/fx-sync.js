/* Dynasty Puck HQ - shared-league sync: the change records the app and the league server exchange.
 * Every save in the app is turned into a short list of operations on the league's state (one JSON document):
 *   { o: 'set', p: path, v: value }      replace the value at path (creating parents)
 *   { o: 'del', p: path }                remove the key at path
 *   { o: 'push', p: path, v: [items], cut: m }      append items to the array at path (then drop m from the front)
 *   { o: 'unshift', p: path, v: [items], n: len }   put items at the front of the array (then cut it to len, when n is given)
 * The server applies each team's operations in order and refuses an operation that touches what another team changed
 * since that app last heard from the server (two teams claiming the same player, two bids on the same lot), so nobody's
 * move silently overwrites someone else's. Plain functions, no page access: the same file runs in the browser
 * (DP.FXSYNC) and in the server (require). */
(function (root) {
  'use strict';
  var isObj = function (x) { return x !== null && typeof x === 'object' && !Array.isArray(x); };
  function eq(a, b) {
    if (a === b) return true;
    if (typeof a === 'number' && typeof b === 'number') return a !== a && b !== b;   // NaN
    if (Array.isArray(a)) {
      if (!Array.isArray(b) || a.length !== b.length) return false;
      for (var i = 0; i < a.length; i++) if (!eq(a[i], b[i])) return false;
      return true;
    }
    if (isObj(a) && isObj(b)) {
      var ka = Object.keys(a).filter(function (k) { return a[k] !== undefined; }), kb = Object.keys(b).filter(function (k) { return b[k] !== undefined; });
      if (ka.length !== kb.length) return false;
      for (var j = 0; j < ka.length; j++) if (!(ka[j] in b) || !eq(a[ka[j]], b[ka[j]])) return false;
      return true;
    }
    return false;
  }
  var clone = function (x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); };
  // b[from .. from+len) equals a[at .. at+len)
  function same(a, at, b, from, len) { for (var i = 0; i < len; i++) if (!eq(a[at + i], b[from + i])) return false; return true; }
  function diffArr(a, b, path, out) {
    if (eq(a, b)) return;
    var i, k, m;
    // new items at the end (and maybe a few dropped from the front: a message board that keeps the last 300)
    for (m = 0; m <= Math.min(10, a.length - 1) || (m === 0 && !a.length); m++) {
      var keep = a.length - m;
      if (b.length > keep && same(a, m, b, 0, keep)) { out.push({ o: 'push', p: path, v: clone(b.slice(keep)), cut: m }); return; }
    }
    // new items at the front (and maybe cut at the end: the newest-first league log that keeps 400)
    for (k = 1; k <= Math.min(20, b.length - 1); k++) {
      var rest = b.length - k;
      // n (the length to cut to) only when the app did cut: the server may hold lines the app hasn't seen yet (the
      // league clock's), and cutting to the app's own length would drop them (found by the soak test, December 2026)
      if (rest <= a.length && same(a, 0, b, k, rest)) { var op = { o: 'unshift', p: path, v: clone(b.slice(0, k)) }; if (rest < a.length) op.n = b.length; out.push(op); return; }
    }
    // same length: element by element, unless most of it changed
    if (a.length === b.length) {
      var sub = [];
      for (i = 0; i < a.length; i++) { diff(a[i], b[i], path.concat([i]), sub); if (sub.length > 24) break; }
      if (sub.length <= 24) { Array.prototype.push.apply(out, sub); return; }
    }
    out.push({ o: 'set', p: path, v: clone(b) });
  }
  function diff(a, b, path, out) {
    path = path || []; out = out || [];
    if (a === b) return out;
    if (isObj(a) && isObj(b)) {
      Object.keys(a).forEach(function (k) { if (a[k] !== undefined && (!(k in b) || b[k] === undefined)) out.push({ o: 'del', p: path.concat([k]) }); });
      Object.keys(b).forEach(function (k) {
        if (b[k] === undefined) return;
        if (!(k in a) || a[k] === undefined) out.push({ o: 'set', p: path.concat([k]), v: clone(b[k]) });
        else diff(a[k], b[k], path.concat([k]), out);
      });
      return out;
    }
    if (Array.isArray(a) && Array.isArray(b)) { diffArr(a, b, path, out); return out; }
    if (!eq(a, b)) out.push({ o: 'set', p: path, v: clone(b) });
    return out;
  }
  // apply operations to a document in place (returns the document: a 'set' at the root replaces it)
  // a path may only name plain keys and array positions: never an object's built-in parts (a crafted change could
  // otherwise reach every object in the server)
  var BAD = ['__proto__', 'constructor', 'prototype'];
  function okOp(op) {
    if (!op || typeof op !== 'object' || ['set', 'del', 'push', 'unshift'].indexOf(op.o) < 0 || !Array.isArray(op.p)) return false;
    for (var i = 0; i < op.p.length; i++) { var k = op.p[i]; if (typeof k === 'number' ? !(k >= 0 && k % 1 === 0) : typeof k !== 'string' || BAD.indexOf(k) >= 0) return false; }
    if ((op.o === 'push' || op.o === 'unshift') && !Array.isArray(op.v)) return false;
    return true;
  }
  function apply(doc, ops) {
    ops.forEach(function (op) {
      if (!okOp(op)) return;
      var p = op.p || [];
      if (!p.length) { if (op.o === 'set') doc = clone(op.v); return; }
      var par = doc;
      for (var i = 0; i < p.length - 1; i++) {
        if (par[p[i]] === null || typeof par[p[i]] !== 'object') { if (op.o === 'del') return; par[p[i]] = typeof p[i + 1] === 'number' ? [] : {}; }
        par = par[p[i]];
      }
      var last = p[p.length - 1];
      if (op.o === 'set') par[last] = clone(op.v);
      else if (op.o === 'del') { if (Array.isArray(par) && typeof last === 'number') par.splice(last, 1); else delete par[last]; }
      else {
        if (!Array.isArray(par[last])) par[last] = [];
        var arr = par[last];
        if (op.o === 'push') { Array.prototype.push.apply(arr, clone(op.v)); if (op.cut) arr.splice(0, op.cut); }
        else if (op.o === 'unshift') { Array.prototype.unshift.apply(arr, clone(op.v)); if (op.n !== undefined && arr.length > op.n) arr.length = op.n; }
      }
    });
    return doc;
  }
  // how an operation touches the state: w = rewrites that part, a = appends (positions stay), u = shifts positions
  var mode = function (op) { return op.o === 'push' ? (op.cut ? 'u' : 'a') : op.o === 'unshift' ? 'u' : 'w'; };
  var under = function (p, q) { if (p.length > q.length) return false; for (var i = 0; i < p.length; i++) if (String(p[i]) !== String(q[i])) return false; return true; };   // p is q or above it
  function clash(x, y) {
    var mx = mode(x), my = mode(y), px = x.p || [], py = y.p || [];
    if (!under(px, py) && !under(py, px)) return false;
    if (mx === 'w' && my === 'w') return true;
    if (mx !== 'w' && my !== 'w') { if (under(px, py) && under(py, px)) return false; return under(px, py) ? mx === 'u' : my === 'u'; }
    var w = mx === 'w' ? px : py, ar = mx === 'w' ? py : px, am = mx === 'w' ? my : mx;
    return am === 'u' ? true : under(w, ar);   // appending: only a rewrite of the array (or above it) clashes
  }
  function conflicts(ops, others) {
    for (var i = 0; i < ops.length; i++) for (var j = 0; j < others.length; j++) if (clash(ops[i], others[j])) return { mine: ops[i].p, theirs: others[j].p };
    return null;
  }
  var api = { eq: eq, okOp: okOp, clone: clone, diff: diff, apply: apply, conflicts: conflicts, clash: clash, mode: mode };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.DP = root.DP || {}; root.DP.FXSYNC = api; }
})(typeof window !== 'undefined' ? window : this);
