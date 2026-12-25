/* Dynasty Puck HQ - Settings: every choice about the site in one place (team, look, how it works), and "take it with you", one
   code or link that carries the whole setup to another device. Every choice acts at once and is kept on this device; the places
   that offered it before (the ☾ button, My Page → Customize, the quick view, the Data page) read the same keys.
   The look itself is set by window.dpLook in index.html, before the first paint. Keys: 'theme' dark | light | auto,
   'look' { text: l | xl, rows: c | r, calm: 1, scheme: DP.SCHEMES, DP.LOOKS or DP.CLEAR, accent: team | #hex, page: #hex, menu: s | #hex }, 'paint' the
   colors worked out from those (look.js), 'menu' what the menu shows (menu.js), 'zone' own.
   What a code may carry is the list DP.SETUP below and nothing else: a new feature that keeps something worth taking along
   adds its key there, with a check of its value. Test: tools/test/settings_check.js. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, S = U.store;
  var DAY = 864e5, PREV = 'setup_prev', KEEP_DAYS = 14;

  // ------------------------------------------------------------ what belongs to a setup
  // each: k = the key, or a pattern for one per team; g = its group; d = the value a fresh device has; say(v, k) = its name in
  // the question before a code is used; ok(v, k) = the value made safe, or undefined when it isn't one (a code comes from outside)
  var team = function (c) { return typeof c === 'string' && DP.meta.gms.some(function (g) { return g.code === c; }); };
  var word = function (s, n) { return typeof s === 'string' && s.length > 0 && s.length <= (n || 60) && !/[<>"&`\\\u0000-\u001f]/.test(s) && s.slice(0, 2) !== '__'; };
  var num = function (x) { return typeof x === 'number' && isFinite(x) && Math.abs(x) < 1e6; };
  var obj = function (x) { return !!x && typeof x === 'object' && !Array.isArray(x); };
  var one = function (L) { return function (v) { return L.indexOf(v) >= 0 ? v : undefined; }; };
  var yes = function (v) { return v === true || v === false ? v : undefined; };
  var list = function (test, max) { return function (v) { return Array.isArray(v) ? v.filter(function (x) { return test(x); }).slice(0, max) : undefined; }; };
  var pageOk = function (r) { return word(r) && !!DP.pageInfo(DP.routeNow(r)); };
  var stars = function (v, n) { return Array.isArray(v) ? v.slice(0, 200).map(function (x) { return typeof x === 'string' ? (pageOk(x) ? x : null) : DP.starClean(x); }).filter(Boolean).slice(0, n) : undefined; };   // pages, and views of them (stars.js)
  var ofTeam = function (k) { return team(k.slice(k.search(/[_:]/) + 1)); };
  var many = function (n, a, b) { return n + ' ' + (n === 1 ? a : b); };
  var whose = function (k) { var t = k.slice(k.search(/[_:]/) + 1); return t === DP.state.team ? '' : ' (' + U.teamName(t) + ')'; };
  DP.SETUP = [
    { k: 'team', g: 'you', d: null, say: function (v) { return 'your team (' + U.teamName(v) + ')'; }, ok: function (v) { return team(v) ? v : undefined; } },
    { k: 'mycats', g: 'you', d: {}, say: function (v) { return 'the categories you\'re giving up (' + Object.keys(v).map(function (t) { return DP.mycats.names(v[t]) + (t === DP.state.team ? '' : ' for ' + U.teamName(t)); }).join('; ') + ')'; }, ok: function (v) { return obj(v) && DP.mycats ? DP.mycats.clean(v) : undefined; } },
    { k: 'startPage', g: 'you', d: '', say: function () { return 'the page the site opens on'; }, ok: function (v) { return v === '' || pageOk(v) ? v : obj(v) && DP.starClean(v) || undefined; } },   // a page, or a starred view of one
    { k: 'favs', g: 'you', d: [], say: function (v) { return many(v.length, 'favorite', 'favorites'); }, ok: function (v) { return stars(v, 40); } },
    // the pages arranged (dash.js), one key each
    { k: /^dash(_[a-z]+)?$/, g: 'you', d: {}, say: function (v, k) { return 'how your ' + DP.dash.byKey(k).name + ' is arranged'; }, ok: function (v, k) { var P = DP.dash.byKey(k); return P && obj(v) ? P.clean(v) : undefined; } },
    { k: 'tabs', g: 'you', d: null, say: function () { return 'the tabs at the bottom of a phone'; }, ok: function (v) { var a = stars(v, 4); return a && a.length === 4 ? a : undefined; } },
    { k: 'navOpen', g: 'you', d: {}, say: function () { return 'the open parts of the menu'; }, ok: function (v) { if (!obj(v)) return undefined; var o = {}; DP.HUBS.forEach(function (h) { if (v[h[0]] === true) o[h[0]] = true; }); return o; } },
    { k: 'menu', g: 'you', d: {}, say: function () { return 'the menu as you changed it'; }, ok: function (v) { return obj(v) ? DP.menuClean(v) : undefined; } },
    { k: 'theme', g: 'look', d: null, say: function (v) { return { dark: 'dark mode', light: 'light mode', auto: 'dark or light like the device' }[v]; }, ok: one(['dark', 'light', 'auto']) },
    { k: 'look', g: 'look', d: {}, say: function () { return 'text size, rows, pictures, motion and colors'; }, ok: function (v) {
      if (!obj(v)) return undefined; var o = {};
      if (/^(l|xl)$/.test(v.text)) o.text = v.text; if (/^[cr]$/.test(v.rows)) o.rows = v.rows; if (v.calm) o.calm = 1; if (v.gb === 'b') o.gb = 'b'; if (/^[in]$/.test(v.pics)) o.pics = v.pics; var hex = function (c) { return /^#[0-9a-f]{6}$/i.test(c); }; if (v.accent === 'team' || hex(v.accent)) o.accent = v.accent; if (hex(v.page)) o.page = v.page; if (v.menu === 's' || hex(v.menu)) o.menu = v.menu; if (DP.schemeOk(v.scheme)) o.scheme = v.scheme; return o; } },
    { k: 'quick', g: 'how', d: 'panel', say: function () { return 'what tapping a name does'; }, ok: one(['panel', 'card', 'page']) },
    { k: 'cardLook', g: 'look', d: 'hockey', say: function () { return 'how a player\'s card looks'; }, ok: one(DP.CARD_LOOKS.map(function (x) { return x[0]; })) },
    { k: 'cardOwn', g: 'look', d: null, say: function (v) { return 'the card you put together (' + many(v.parts.length, 'piece', 'pieces') + ')'; }, ok: function (v) { return DP.cardOwnClean(v); } },
    { k: 'quickEnter', g: 'how', d: false, say: function () { return 'what the Enter key on a name does'; }, ok: yes },
    { k: 'liveOff', g: 'how', d: false, say: function (v) { return 'live rosters ' + (v ? 'off' : 'on'); }, ok: yes },
    { k: 'zone', g: 'how', d: '', say: function () { return 'the time zone'; }, ok: one(['', 'own']) },
    { k: 'mypage', g: 'mine', d: null, say: function (v) { return 'My Page (' + many(v.w.length, 'widget', 'widgets') + ')'; }, ok: function (v) {
      if (!obj(v) || !Array.isArray(v.w)) return undefined; var W = DP.MYPAGE_WIDGETS || {};
      return { v: 1, w: v.w.filter(function (x) { return obj(x) && word(x.k) && Object.prototype.hasOwnProperty.call(W, x.k); }).slice(0, 80).map(function (x) {
        var a = obj(x.o) ? x.o : {}, o = {};
        if (a.team === '*' || team(a.team)) o.team = a.team; if (num(a.n) && a.n > 0) o.n = Math.min(100, Math.round(a.n));
        if (typeof a.text === 'string' && a.text) o.text = a.text.slice(0, 2000); if (Array.isArray(a.ids)) o.ids = list(word, 30)(a.ids); if (Array.isArray(a.pages)) o.pages = list(pageOk, 60)(a.pages);
        return { k: x.k, s: x.s === 2 ? 2 : 1, o: o }; }) }; } },
    // joined with the list that is there, not put in its place
    { k: 'watch', g: 'mine', d: {}, join: true, say: function (v) { return many(Object.keys(v).length, 'player', 'players') + ' on your watchlist'; }, ok: function (v) {
      if (!obj(v)) return undefined; var o = {};
      Object.keys(v).slice(0, 400).forEach(function (k) {
        var x = v[k], y = {}; if (!word(k, 40) || !obj(x) || !/^\d{4}-\d\d-\d\d$/.test(x.d)) return;
        ['s', 'r', 'dv'].forEach(function (f) { if (num(x[f])) y[f] = x[f]; else if (x[f] === null) y[f] = null; }); y.d = x.d; y.n = word(x.n) ? x.n : k; o[k] = y; });
      return o; } },
    { k: 'notes', g: 'mine', d: {}, join: true, say: function (v) { return 'your tags and notes on ' + many(Object.keys(v).length, 'player', 'players'); }, ok: function (v) { return obj(v) && DP.notes ? Object.assign({}, DP.notes.clean(v)) : undefined; } },
    { k: 'tcols', g: 'how', d: {}, join: true, say: function (v) { return 'your own columns on ' + many(Object.keys(v).length, 'table', 'tables'); }, ok: function (v) { return obj(v) ? DP.tset.cleanCols(v) : undefined; } },
    { k: 'tviews', g: 'mine', d: {}, join: true, say: function (v) { return 'your saved views on ' + many(Object.keys(v).length, 'table', 'tables'); }, ok: function (v) { return obj(v) ? DP.tset.cleanViews(v) : undefined; } },
    { k: 'deals', g: 'mine', d: [], more: function (now, v) { return DP.deals.cleanList(now.concat(v)); }, say: function (v) { return many(v.length, 'deal', 'deals') + ' you\'re working on'; }, ok: function (v) { return Array.isArray(v) ? DP.deals.cleanList(v) : undefined; } },
    { k: 'folds', g: 'how', d: [], say: function (v) { return many(v.length, 'card', 'cards') + ' kept open on a phone'; }, ok: function (v) { return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string' && /^[a-z-]{1,30}\|[^<>]{1,80}$/.test(x); }).slice(-40) : undefined; } },
    { k: 'cmp', g: 'mine', d: [], say: function (v) { return many(v.length, 'player', 'players') + ' to compare'; }, ok: list(word, 4) },
    { k: /^sign_/, g: 'mine', d: { adds: [], drops: [] }, say: function (v, k) { return 'the Signing Sim plan' + whose(k); }, ok: function (v, k) {
      if (!ofTeam(k) || !obj(v)) return undefined;
      return { adds: (Array.isArray(v.adds) ? v.adds : []).filter(function (a) { return obj(a) && word(a.id) && num(a.sal) && /^(fa|own)$/.test(a.kind); }).slice(0, 60).map(function (a) { return { id: a.id, sal: a.sal, kind: a.kind }; }), drops: list(word, 60)(v.drops) || [] }; } },
    { k: /^plan_/, g: 'mine', d: {}, say: function (v, k) { return 'the offseason plan' + whose(k) + ', ' + many(Object.keys(v).filter(function (x) { return x !== '_s'; }).length, 'change', 'changes'); }, ok: function (v, k) {
      if (!ofTeam(k) || !obj(v)) return undefined; var o = {}; if (/^\d{4}-\d\d$/.test(v._s)) o._s = v._s;   // the season these calls are for
      Object.keys(v).slice(0, 80).forEach(function (id) {
        var x = v[id]; if (!word(id, 40) || !obj(x)) return;
        if (num(x.elc)) o[id] = { elc: x.elc }; else if (x.rebuy) o[id] = { rebuy: 1 };
        else if (obj(x.dec)) { var d = {}; Object.keys(x.dec).forEach(function (y) { if (/^\d{1,2}$/.test(y) && num(x.dec[y])) d[y] = x.dec[y]; }); o[id] = { dec: d }; } });
      return o; } },
    { k: /^mockq_/, g: 'mine', d: [], say: function (v, k) { return 'the mock draft queue' + whose(k) + ', ' + many(v.length, 'player', 'players'); }, ok: function (v, k) { return ofTeam(k) ? list(word, 200)(v) : undefined; } },
    { k: /^draftday_\d{4}$/, g: 'mine', d: {}, say: function (v, k) { return 'the ' + k.slice(-4) + ' draft day board, ' + many((v.o || []).filter(function (x) { return x.p; }).length, 'pick', 'picks'); }, ok: function (v) { var b = DP.draftDay && DP.draftDay.clean(v); if (b) delete b.u; return b && b.o ? b : undefined; } },
    { k: /^dealkeep:/, g: 'mine', d: [], say: function (v, k) { return many(v.length, 'player or pick', 'players or picks') + ' you won\'t offer' + whose(k); }, ok: function (v, k) { return ofTeam(k) ? list(word, 80)(v) : undefined; } },
    { k: 'tradeWith', g: 'mine', d: '', say: function (v) { return 'the team you last built a trade with (' + U.teamName(v) + ')'; }, ok: function (v) { return team(v) ? v : undefined; } },
    { k: 'radarShow', g: 'how', d: '', say: function () { return 'whose prospects Stock watch and News show'; }, ok: function (v) { return DP.radarShowOk && DP.radarShowOk(v) ? v : undefined; } },
    { k: /^finder_(give|get)$/, g: 'mine', d: '', say: function () { return 'the last player in the Trade Finder'; }, ok: function (v) { return word(v) ? v : undefined; } }
  ];
  var spec = function (k) { return DP.SETUP.filter(function (x) { return typeof x.k === 'string' ? x.k === k : x.k.test(k); })[0] || null; };
  var flat = function (v) { return JSON.stringify(v, function (_, x) { if (!obj(x)) return x; var o = {}; Object.keys(x).sort().forEach(function (k) { o[k] = x[k]; }); return o; }); };
  var here = function (k) { var s = spec(k), v = s ? S.get(k, null) : null; return v === null || v === undefined ? undefined : s.ok(v, k); };   // what this device has under a key, or undefined
  var bare = function (k, v) { return v === undefined || flat(v) === flat(spec(k).d) || (Array.isArray(v) && !v.length) || (obj(v) && !Object.keys(v).length) || v === ''; };   // the same as a fresh device

  // this device's setup: { key: value }, without what is as a fresh device has it
  DP.setupNow = function () { var o = {}; S.keys().filter(spec).sort().forEach(function (k) { var v = here(k); if (!bare(k, v)) o[k] = v; }); return o; };

  // ------------------------------------------------------------ the code: "DP1z" + squeezed (or "DP1j" + plain) + "." + a checksum
  var b64 = function (bin) { return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  var unb64 = function (s) { return atob(s.replace(/-/g, '+').replace(/_/g, '/')); };
  var bin = function (u8) { var s = ''; for (var i = 0; i < u8.length; i += 4096) s += String.fromCharCode.apply(null, u8.subarray(i, i + 4096)); return s; };
  var u8 = function (s) { var a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
  var sum = function (s) { var h = 0x811c9dc5; for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return ('0000000' + (h >>> 0).toString(16)).slice(-8); };
  var MAXLEN = 1e6;
  function through(kind, bytes) {   // CompressionStream / DecompressionStream; stops at MAXLEN, so a small code can't unfold into a huge one
    var T = new window[kind]('deflate-raw'), w = T.writable.getWriter(), r = T.readable.getReader(), out = [], n = 0;
    w.write(bytes).catch(function () {}); w.close().catch(function () {});
    return (function next() { return r.read().then(function (x) { if (x.done) return out.join(''); n += x.value.length; if (n > MAXLEN) { r.cancel().catch(function () {}); throw new Error('big'); } out.push(bin(x.value)); return next(); }); })();
  }
  DP.setupCode = function (o) {
    var raw = unescape(encodeURIComponent(JSON.stringify({ v: 1, k: o }))), plain = 'DP1j' + b64(raw);
    var done = function (z) { var c = z !== null && z.length < plain.length ? z : plain; return c + '.' + sum(c); };
    return (window.CompressionStream ? through('CompressionStream', u8(raw)).then(function (z) { return 'DP1z' + b64(z); }) : Promise.resolve(null)).then(done, function () { return done(null); });
  };
  // reads a code, a link with one, or a saved file: { ok: { key: value }, left: how many things in it aren't part of a setup }.
  // Rejects with a sentence for the reader
  DP.readSetup = function (text) {
    var say = function (s) { return Promise.reject(new Error(s)); }, t = String(text || '').trim(), file = t.charAt(0) === '{';
    if (!t) return say('Paste a code or a link first.');
    if (t.length > MAXLEN) return say('That is too long to be a setup.');
    var take = function (json) {
      var j = null; try { j = JSON.parse(json); } catch (e) { return say('That isn\'t a setup from this site.'); }
      if (!obj(j) || !obj(j.k)) return say('That isn\'t a setup from this site.');
      var ok = {}, left = 0;
      Object.keys(j.k).forEach(function (k) { var s = spec(k), v = s ? s.ok(j.k[k], k) : undefined; if (v === undefined) left++; else if (!bare(k, v)) ok[k] = v; });
      return Promise.resolve({ ok: ok, left: left });
    };
    if (file) return take(t);
    var m = /DP1([zj])([\w-]*)(?:\.([0-9a-f]{8})(?![0-9a-f]))?/.exec(t.replace(/\s+/g, ''));
    if (!m) return say('That isn\'t a setup code. It starts with DP1.');
    if (!m[3] || sum('DP1' + m[1] + m[2]) !== m[3]) return say('This code was cut off or changed on the way. Copy it again, or use the file.');
    var text8 = function (b) { try { return take(decodeURIComponent(escape(b))); } catch (e) { return say('That isn\'t a setup from this site.'); } };
    try { var body = unb64(m[2]); } catch (e) { return say('This code was cut off or changed on the way. Copy it again, or use the file.'); }
    if (m[1] === 'j') return text8(body);
    if (!window.DecompressionStream) return say('This browser is too old for the short code. On the other device use “Save as a file” and open that file here.');
    return through('DecompressionStream', u8(body)).then(text8, function (e) { return say(e && e.message === 'big' ? 'That is too long to be a setup.' : 'That isn\'t a setup from this site.'); });
  };

  // what using it would change here: put = what is written, swap / add = the words for each
  DP.setupDiff = function (ok) {
    var D = { put: {}, swap: [], add: [] };
    Object.keys(ok).forEach(function (k) {
      var s = spec(k), v = ok[k], now = here(k);
      if (s.more && !bare(k, now)) { var L = s.more(now, v); if (L.length <= now.length) return; D.put[k] = L; D.add.push(s.say(L.slice(now.length), k)); return; }   // (a list: yours first, then the ones you didn't have)
      if (s.join && !bare(k, now)) { var o = Object.assign({}, v, now), extra = {}; Object.keys(v).forEach(function (x) { if (!Object.prototype.hasOwnProperty.call(now, x)) extra[x] = v[x]; }); if (!Object.keys(extra).length) return; D.put[k] = o; D.add.push(s.say(extra, k)); return; }
      if (now !== undefined && flat(now) === flat(v)) return;
      D.put[k] = v; (bare(k, now) ? D.add : D.swap).push(s.say(v, k));
    });
    return D;
  };

  // ------------------------------------------------------------ changing many keys at once, with a way back
  function sync() {   // everything on the site that read a key before it changed
    var t = S.get('team', null); DP.state.team = team(t) ? t : null;
    DP.cmp = S.get('cmp', []) || []; if (DP.menuAgain) DP.menuAgain(); DP.teamBtn(); DP.applyLook();
    if (DP.live && DP.live.start && (DP.live.state === 'off') !== !!S.get('liveOff', false)) DP.live.start();
    DP.render();
  }
  function restore(was) { Object.keys(was).forEach(function (k) { S.put(k, was[k]); }); sync(); }
  // change = { key: value, or undefined for "as on a fresh device" }; long: the way back stays on this page for two weeks
  function change(set, msg, long) {
    var was = {}, full = false; Object.keys(set).forEach(function (k) { was[k] = S.raw(k); });
    Object.keys(set).forEach(function (k) {
      if (set[k] !== undefined) { if (!S.set(k, set[k])) full = true; return; }
      S.del(k); if (DP.STAGING) S.set(k, spec(k).d);   // the preview falls back to the live site's choice: say it out loud
    });
    if (full) { restore(was); U.toast('This browser is out of room, so nothing was changed.', 6000); return; }
    if (long) S.set(PREV, { at: Date.now(), was: was });
    sync(); U.undo(msg, function () { if (long) S.del(PREV); restore(was); });
  }
  function reset(groups, msg, long) {
    var set = {}; S.keys().forEach(function (k) { var s = spec(k); if (s && k !== 'team' && groups.indexOf(s.g) >= 0 && !bare(k, S.get(k, undefined))) set[k] = undefined; });
    if (!Object.keys(set).length) { U.toast('That is how it comes already'); return; }
    change(set, msg, long);
  }
  function offer(text) {
    return DP.readSetup(text).then(function (r) {
      var D = DP.setupDiff(r.ok), n = Object.keys(D.put).length, left = r.left ? '\n' + many(r.left, 'thing', 'things') + ' in it that no setup has ' + (r.left === 1 ? 'is' : 'are') + ' left out.' : '';
      if (!n) { U.toast(Object.keys(r.ok).length ? 'This device has all of it already' : 'There is nothing in it to use', 5000); return; }
      return ui.ask('Use this setup on this device?\n' + (D.swap.length ? 'Replaced: ' + D.swap.join(', ') + '.\n' : '') + (D.add.length ? 'Added: ' + D.add.join(', ') + '.\n' : '') + 'Everything else stays as it is, and you can undo it.' + left, 'Use it', { no: 'Not now' })
        .then(function (y) { if (y) change(D.put, 'Your setup is here', true); });
    }, function (e) { U.toast(e.message, 7000); });
  }

  // ------------------------------------------------------------ the page
  var seg = function (key, cur, L, label) { return '<div class="seg" role="group" aria-label="' + esc(label) + '">' + L.map(function (x) { return '<button type="button" data-set="' + key + '" data-v="' + x[0] + '" aria-pressed="' + (x[0] === cur) + '"' + (x[0] === cur ? ' class="on"' : '') + (x[2] ? ' disabled' : '') + '>' + x[1] + '</button>'; }).join('') + '</div>'; };
  // the schemes in small, each in its own colors (dark or light as the page is now)
  // the ready-made schemes, each shown in its own colors; the ones that are easier to tell apart with their good, careful and bad
  var schemes = function (list, cur, name, clear) {
    var th = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
    return '<div class="sch-g' + (clear ? ' four' : '') + '" role="group" aria-label="' + name + '">' + list.map(function (x) { var M = DP.lookPic(x[0], th); return '<button type="button" class="sch" data-set="scheme" data-v="' + x[0] + '" aria-pressed="' + (x[0] === cur) + '"><span class="sch-p' + (clear ? ' sch-c' : '') + (M && M['--m-bg'] ? ' sch-n' : '') + '" aria-hidden="true" data-theme="' + th + '"' + (M ? ' style="' + Object.keys(M).map(function (v) { return v + ':' + M[v]; }).join(';') + '"' : x[0] ? ' data-scheme="' + x[0] + '"' : '') + '><i></i><i></i><i></i></span>' + esc(x[1]) + '</button>'; }).join('') + '</div>';
  };
  // all of them in groups, one group on the screen: the one with the scheme that is on, or the one just opened
  var schAt = null, inGroup = function (k) { var g = DP.LOOKS.filter(function (x) { return x[2].some(function (y) { return y[0] === k; }); })[0]; return g ? g[0] : ''; };
  function looks(L) {
    var cur = L.scheme || '', at = schAt === null ? inGroup(cur) : schAt, G = [['', 'Classic', DP.SCHEMES]].concat(DP.LOOKS), g = G.filter(function (x) { return x[0] === at; })[0] || G[0], n = G.reduce(function (a, x) { return a + x[2].length; }, DP.CLEAR.length);
    return '<div class="sch-t"><div class="seg tviews" role="group" aria-label="Groups of color schemes">' + G.map(function (x) { return '<button type="button" data-schg="' + x[0] + '" aria-pressed="' + (x === g) + '"' + (x === g ? ' class="on"' : '') + '>' + x[1] + ' <span class="muted">' + x[2].length + '</span></button>'; }).join('') + '</div>' +
      '<button type="button" class="btn" id="sch-any" title="One of all ' + n + '">Surprise me</button></div>' + schemes(g[2], cur, 'Color scheme: ' + g[1]);
  }
  // a part of the colors: as the scheme has it, or a color of your own (k: page, menu, accent)
  var part = function (k, L, opts, name) {
    var v = L[k] || '', own = /^#[0-9a-f]{6}$/i.test(v), css = getComputedStyle(document.documentElement), now = own ? v : css.getPropertyValue({ page: '--bg', menu: '--card2', accent: '--accent' }[k]).trim();
    return '<div class="sch-m">' + seg(k, own ? '#' : v, opts, name) + '<label class="cpick' + (own ? ' on' : '') + '"><input type="color" data-own="' + k + '" value="' + esc(/^#[0-9a-f]{6}$/i.test(now) ? now : '#808080') + '" aria-label="' + name + ': a color of your own' + (own ? ', chosen' : '') + '">Your own</label></div>';
  };
  var line = function (name, ctl, note, id) { return '<div class="set-l"' + (id ? ' id="' + id + '"' : '') + '><span class="set-n">' + name + '</span><span class="set-c">' + ctl + '</span>' + (note ? '<span class="set-x small muted">' + note + '</span>' : '') + '</div>'; };
  var back = function (g) { return '<button type="button" class="btn sm ghost u-right" data-reset="' + g + '" aria-label="Back to normal: ' + { you: 'You', look: 'Look', how: 'How it works' }[g] + '">Back to normal</button>'; };
  var pages = function (sel) { return DP.NAV_PICK.map(function (g) { return '<optgroup label="' + esc(g[0]) + '">' + g[1].map(function (p) { return '<option value="' + esc(p[0]) + '"' + (p[0] === sel ? ' selected' : '') + '>' + esc(p[2]) + '</option>'; }).join('') + '</optgroup>'; }).join(''); };
  var size = function (n) { return n < 1000 ? n + ' characters' : U.fmt(n / 1000, 1) + ' thousand characters'; };
  var link = function (code) { return location.href.split('#')[0] + '#/settings?c=' + code; };
  var qrOpen = false;

  function you() {
    var bar = ((U.qs('#tabbar') || {}).innerHTML || '').replace(/<span class="tab-n">.*?<\/span><\/span>/g, ''), me = DP.state.team;   // (without the number on My team: in the picture it landed at the top of the page)
    return '<div class="card"><h2 aria-label="You">' + ui.icon('jersey') + 'You' + back('you') + '</h2>' +
      line('<label for="set-team">Your team</label>', ui.teamSelect('set-team', DP.state.team, 'None: just browsing'), DP.state.team ? 'Your lineup, needs, matchups and cap follow ' + U.teamChip(DP.state.team) : 'Pick one and the site shows its lineup, needs, matchups and cap.') +
      line('Your categories', DP.state.team ? DP.mycats.line(DP.state.team, { always: true, bare: true }) : '<span class="small muted">Pick a team first.</span>', 'Giving some up on purpose? Pickups and trade ideas then go by the others.') +
      line('<label for="set-start">The site opens on</label>', '<select id="set-start">' + DP.tabOpts(DP.startStar()) + '</select>', 'When you open it without a link to a page. A view you starred can be the one.') +
      line('Tabs on a phone', '<span class="set-tabs">' + DP.tabList().map(function (x, i) { return '<select data-bar="' + i + '" aria-label="Tab ' + (i + 1) + ' at the bottom of a phone">' + DP.tabOpts(x) + '</select>'; }).join('') + '</span>', '<span class="set-bar" aria-hidden="true">' + bar.replace(/<(a|button)\b[^>]*>/g, '<span>').replace(/<\/(a|button)>/g, '</span>') + '</span>') +
      DP.dash.pages.map(function (P) {
        var off = P.hiddenNames(me), hub = P.route === 'team';
        return line(P.name, (hub && !me ? '<span class="small muted">Pick a team first.</span>' : '<a class="btn" href="' + P.href + '">Arrange its cards</a>') + (P.arranged() ? ' <button type="button" class="btn ghost" data-dz="reset" data-p="' + P.route + '">Back to normal</button>' : ''),
          off.length ? 'Hidden: ' + esc(off.join(', ')) + '.' : hub ? 'Move or hide the cards of its four views. It counts for every team\'s page.' : 'Move its cards, or hide the ones you never read.', 'set-' + P.key);
      }).join('') +
      line('My Page', '<a class="btn" href="#/mypage' + (DP.inSeason('mypage') ? '">Open it' : '?edit=1">Build one') + '</a>', 'A page of your own from small cards: your matchup, your watchlist, a rival, the standings. ' + (DP.inSeason('mypage') ? 'It is in the menu under Home.' : 'Once you have one it is in the menu under Home.'), 'set-mypage') +
      line('The menu', '<button type="button" class="btn" data-act="menu-edit">Change the menu</button>', DP.menuHidden().length ? 'Hidden: ' + esc(DP.menuHidden().join(', ')) + '. They stand at the bottom of the menu.' : 'Hide pages you never open, or put its sections in your order. What you hide stays at the bottom of the menu.', 'set-menu') +
      line('Favorites', DP.starRows() + '<select id="set-fav" aria-label="Add a page to favorites"><option value="">Add a page…</option>' + pages('') + '</select>', 'They stand at the top of the menu. The ☆ next to a page\'s title does the same, and on a tab or a filtered table it keeps that view, under a name of yours. A star can also go in the bar above.', 'set-favs') + '</div>';
  }
  function look() {
    var E = DP.E, L = S.get('look', {}) || {}, th = S.get('theme', null), me = DP.state.team, ps = (me ? E.rosters[me] : E.P.filter(function (p) { return p.gm; })).filter(function (p) { return p.ct !== 'MNR'; }).sort(U.by(function (p) { return p.WAR; }, true)).slice(0, 3);
    var os = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, clear = DP.CLEAR.filter(function (x) { return x[0] === L.scheme; })[0];
    return '<div class="card"><h2 aria-label="Look">' + ui.icon('styleguide') + 'Look' + back('look') + '</h2>' +
      line('Dark or light', seg('theme', th === 'light' || th === 'auto' ? th : 'dark', [['dark', 'Dark'], ['light', 'Light'], ['auto', 'Same as the device']], 'Dark or light')) +
      line('Color scheme', looks(L), 'Each has a dark and a light side. Only you see it, on this device.', 'set-scheme') +
      line('Easier to tell apart', schemes(DP.CLEAR, L.scheme || '', 'Schemes that are easier to tell apart', true), 'For color blindness: good, bad and careful, the contracts and the charts change too. Red-green is for both kinds (deutan and protan), Light and dark works without seeing color. High contrast has no grays that are hard to read.', 'set-clear') +
      line('Accent', part('accent', L, [['', 'The scheme\'s'], ['team', me ? 'Your team\'s color' : 'Your team\'s color (pick a team first)', !me]], 'Accent color'), 'For what is selected, the main buttons and your team\'s rows. ' + U.hue('Green, red and yellow') + ', the categories and the teams keep their own colors.') +
      line('Background and menu', '<details class="sch-w"' + (L.page || L.menu ? ' open' : '') + '><summary>' + (L.page || L.menu ? 'Your own colors' : 'Pick your own colors') + '</summary>' +
        [['Background', part('page', L, [['', 'The scheme\'s']], 'Background')], ['Menu and bars', part('menu', L, [['', (DP.lookPic(L.scheme, 'dark') || {})['--m-bg'] ? 'The scheme\'s' : 'Like the page'], ['s', 'In color']], 'Menu and bars')]].map(function (x) { return '<p class="sch-l"><b>' + x[0] + '</b></p>' + x[1]; }).join('') +
        '<p class="small muted">They go on top of the scheme. A color that would make words hard to read is made a little lighter or darker. Choosing another scheme takes your own colors off again.</p></details>', '', 'set-own') +
      line('Good and bad', clear ? '<span class="small">' + esc(clear[1]) + ' has its own: <b class="good">+2.4</b> <b class="bad">-1.8</b></span>' : seg('gb', L.gb === 'b' ? 'b' : '', [['', 'Green and red'], ['b', 'Blue and red']], 'Colors for good and bad'), clear ? '' : '<b class="good">+2.4</b> <b class="bad">-1.8</b> Hard to tell apart? The four schemes above that are easier to tell apart change more than these two.') +
      line('Text', seg('text', L.text || '', [['', 'Normal'], ['l', 'Large'], ['xl', 'Larger']], 'Text size')) +
      line('Rows', seg('rows', L.rows || '', [['c', 'Compact'], ['', 'Normal'], ['r', 'Roomy']], 'Row height in tables and lists')) +
      line('Player pictures', seg('pics', L.pics || '', [['', 'Photos'], ['i', 'Initials'], ['n', 'Names only']], 'Pictures of players'), 'The photos come from NHL.com. Without them a long list loads less; “Names only” also leaves more room in a table on a phone.') +
      line('Motion', '<label class="tog"><input type="checkbox" id="set-calm"' + (L.calm || os ? ' checked' : '') + (os ? ' disabled' : '') + '>Less motion</label>', os ? 'Your device asks for less motion, so the site does too.' : 'Panels and pages change without sliding or blinking.') +
      '<div class="set-ex"><p class="lab">For example</p><div class="tbl-wrap"><table class="t"><thead><tr><th>Player</th><th class="num sorted">WAR ▾</th><th class="num">Value</th></tr></thead><tbody>' + ps.map(function (p, i) { return '<tr' + (i === 1 ? ' class="mine"' : '') + '><td>' + ui.pcell(p, { pos: 1 }) + '</td><td class="num">' + U.fmt(p.WAR, 1) + '</td><td class="num">' + U.fmt(p.DV, 1) + '</td></tr>'; }).join('') + '</tbody></table></div></div></div>';
  }
  function how() {
    var E = DP.E, own = S.get('zone', '') === 'own', wi = E.lockWeek(), at = wi === null ? (E.RULES.tradeDeadline ? new Date(E.RULES.tradeDeadline) : null) : E.lockTime(wi), p = (DP.state.team ? E.rosters[DP.state.team] : E.P).slice().sort(U.by(function (q) { return q.DV; }, true))[0];
    var tm = function (z) { return at.toLocaleString('en-US', { timeZone: z, day: 'numeric', hour: 'numeric', minute: '2-digit' }); }, same = at && tm('America/New_York') === tm(undefined);
    return '<div class="card" id="set-how"><h2 aria-label="How it works">' + ui.icon('sliders') + 'How it works' + back('how') + '</h2>' +
      line('Player names', DP.quickSettingsHtml(), p ? 'Try it: ' + ui.plink(p) : '') +
      line('Live rosters', '<label class="tog"><input type="checkbox" id="set-live"' + (S.get('liveOff', false) ? '' : ' checked') + '>Follow Fantrax on game days</label>', 'Off, the site shows the rosters and standings of its last nightly refresh. The live scores aren\'t affected.') +
      line('Lineup locks, deadlines and World Juniors games', seg('zone', own ? 'own' : '', [['', 'Eastern time'], ['own', 'My time zone']], 'Time zone of league times'), (at ? (wi === null ? 'The trade deadline: ' + esc(E.deadlineText()) : esc(DP.weekName ? DP.weekName(wi) : 'The next week') + ' ' + esc(DP.lockText(wi))) + '. ' : '') + (same ? 'This device is on Eastern time, so both are the same.' : 'Other times, like when the data was updated, are in your own zone already.')) + '</div>';
  }
  function moveCard() {
    var prev = S.get(PREV, null), old = prev && prev.was && Date.now() - prev.at < KEEP_DAYS * DAY, has = Object.keys(DP.setupNow());
    var names = has.map(function (k) { return spec(k).say(here(k), k); });
    return '<div class="card" id="set-move"' + (old || qrOpen ? '' : ' data-fold="Your whole setup as a link, a code or a file, for a new phone"') + '><h2>' + ui.icon('phone') + 'Take it with you</h2><div class="hint">Your whole setup as one link or code, for a new phone or another browser. It is made on this device and holds everything itself: nothing is sent to a server, and it is a copy of today, not a connection.</div>' +
      (old ? '<div class="callout info small">Your setup was changed on ' + esc(new Date(prev.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + '. <button type="button" class="btn sm" id="set-prev">Put back what was here before</button></div>' : '') +
      '<div class="controls"><button type="button" class="btn primary" data-give="link">' + ui.icon('link') + 'Copy the link</button><button type="button" class="btn" data-give="code">' + ui.icon('copy') + 'Copy the code</button><button type="button" class="btn" data-give="qr" aria-expanded="' + qrOpen + '">' + ui.icon('phone') + 'Show a QR code</button><button type="button" class="btn" data-give="file">' + ui.icon('download') + 'Save as a file</button></div>' +
      '<p class="small muted" id="set-size">Working out its size…</p><div id="set-qr"' + (qrOpen ? '' : ' hidden') + '></div>' +
      '<details class="fine"><summary>What goes with it, and what stays here</summary><p><b>Goes:</b> ' + (names.length ? esc(names.join(', ')) : 'nothing yet: everything here is as a fresh device has it') + '.</p>' +
      '<p><b>Stays:</b> ' + (DP.auctionQuiet() ? '' : 'everything of the auction room (your sign-in, your bids and your plan), ') + 'alerts, data files you uploaded, your last searches, and which part of a page was open last. Your notes on players and on My Page do go with it, so send the link only to yourself.</p></details>' +
      '<h3>From another device</h3><form class="controls" id="set-in"><label for="set-code">Code or link <input id="set-code" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="DP1…"></label><button class="btn">Use it</button><button type="button" class="btn" id="set-open">Open a file</button><input type="file" id="set-file" accept=".json,.txt,application/json" hidden aria-label="Setup file"></form>' +
      '<p class="small muted">Before anything changes you see what is replaced and what is added. On an iPhone the site on the home screen keeps its own setup, apart from the browser\'s: paste the code there.</p></div>';
  }
  function resetCard() {
    return '<div class="card"><h2>' + ui.icon('refresh') + 'Back to normal</h2><div class="hint">Each can be undone. Your team stays picked.</div><div class="controls"><button type="button" class="btn" data-reset="you look how">Every choice on this page</button><button type="button" class="btn" data-reset="mine">My Page, watchlist, tags, notes, kept deals and plans</button></div></div>';
  }

  DP.pages = DP.pages || {};
  DP.pages.settings = {
    title: 'Settings',
    render: function (el, hsh) {
      var given = hsh.q.c; if (given) U.setQuery({ c: '' });   // out of the address bar at once: a reload doesn't ask again
      el.innerHTML = '<div class="page-head"><h1>' + DP.pageHead('settings') + '</h1><p class="sub">Your team, your first page, the look and how things work. Every choice acts at once and is kept on this device' + (DP.STAGING ? ', for this preview only' : '') + '.</p><p class="small u-m0"><a href="#/settings?at=set-scheme">90 color schemes</a> · <a href="#/settings?at=set-move">Copy your setup to another device</a></p></div>' +
        '<div class="grid g2 set-g"><div class="grid">' + you() + how() + moveCard() + '</div><div class="grid">' + look() + resetCard() + '</div></div>';
      var on = function (sel, ev, fn) { U.qsa(sel, el).forEach(function (x) { x.addEventListener(ev, function (e) { fn(x, e); if ((ev === 'change' || x.dataset.set) && !U.keeps()) U.notKept(); }); }); };   // (nothing is said to be so when the browser didn't take it)
      on('#set-team', 'change', function (x) { DP.setTeam(x.value || null); });
      on('#set-start', 'change', function (x) { DP.startPut(x.value); U.toast('The site opens on ' + DP.starItem(DP.startStar()).n + ' now'); });
      on('[data-bar]', 'change', function (x) { DP.tabPut(+x.dataset.bar, x.value); DP.render(); });
      on('#set-fav', 'change', function (x) { if (x.value && DP.favs().indexOf(x.value) < 0) DP.flipFav(x.value); else DP.render(); });
      DP.starWire(el); on('[data-dz=reset]', 'click', function (x) { DP.dash.pages.filter(function (P) { return P.route === x.dataset.p; })[0].reset(); });
      on('[data-set]', 'click', function (x) {
        var k = x.dataset.set, v = x.dataset.v, L, old, own = false;
        if (k === 'theme' || k === 'zone') S.set(k, v); else { L = Object.assign({}, S.get('look', {})); old = Object.assign({}, L); if (v) L[k] = v; else delete L[k];
          if (k === 'scheme') ['page', 'menu', 'accent'].forEach(function (p) { if (/^#/.test(L[p] || '') || (L[p] && inGroup(v))) { delete L[p]; own = true; } });   // (a scheme is a whole look: a color of your own over it would hide it)
          S.set('look', L); }
        DP.applyLook(); DP.render(); if (own) U.undo('Your own colors are off', function () { S.set('look', old); DP.applyLook(); DP.render(); });
      });
      on('[data-schg]', 'click', function (x) { schAt = x.dataset.schg; DP.render(); var b = U.qs('[data-schg="' + schAt + '"]'); if (b) b.focus({ preventScroll: true }); });
      on('#sch-any', 'click', function () {
        var A = DP.LOOKS.reduce(function (a, g) { return a.concat(g[2]); }, DP.SCHEMES).filter(function (x) { return x[0] !== ((S.get('look', {}) || {}).scheme || ''); }), pick = A[Math.floor(Math.random() * A.length)], old = Object.assign({}, S.get('look', {})), L = Object.assign({}, old);
        ['page', 'menu', 'accent', 'scheme'].forEach(function (p) { delete L[p]; }); if (pick[0]) L.scheme = pick[0]; schAt = null; S.set('look', L); DP.applyLook(); DP.render(); U.undo(pick[1], function () { schAt = null; S.set('look', old); DP.applyLook(); DP.render(); }); var b = U.qs('#sch-any'); if (b) b.focus({ preventScroll: true });
      });
      // a color of your own: seen at once while it is being picked, kept when the picker is closed
      on('[data-own]', 'input', function (x) { var L = Object.assign({}, S.get('look', {})); L[x.dataset.own] = x.value; DP.applyLook(L); });
      on('[data-own]', 'change', function (x) { var L = Object.assign({}, S.get('look', {})), k = x.dataset.own; L[k] = x.value; S.set('look', L); DP.applyLook(); DP.render(); var f = U.qs('[data-own="' + k + '"]'); if (f) f.focus({ preventScroll: true }); });
      on('#set-calm', 'change', function (x) { var L = Object.assign({}, S.get('look', {})); if (x.checked) L.calm = 1; else delete L.calm; S.set('look', L); DP.applyLook(); });
      on('#set-live', 'change', function (x) { S.set('liveOff', !x.checked); if (DP.live && DP.live.start) DP.live.start(); });
      on('[data-reset]', 'click', function (x) { var g = x.dataset.reset; reset(g.split(' '), { you: 'Start page, tabs, favorites, menu, Dashboard, Team Hub and your categories are back to normal', look: 'The look is back to normal', how: 'Back to normal', mine: 'My Page, watchlist, tags, notes, kept deals and plans cleared' }[g] || 'Every choice is back to normal', g === 'mine' || g.length > 5); });
      on('#set-prev', 'click', function () { var p = S.get(PREV, null); if (p) { S.del(PREV); restore(p.was); U.toast('Your setup from before is back'); } });
      on('#set-in', 'submit', function (x, e) { e.preventDefault(); offer(U.qs('#set-code', el).value); });
      on('#set-open', 'click', function () { U.qs('#set-file', el).click(); });
      on('#set-file', 'change', function (x) { var f = x.files[0], R = new FileReader(); if (!f) return; if (f.size > MAXLEN) { U.toast('That is too long to be a setup.'); return; } R.onload = function () { offer(R.result); }; R.readAsText(f); x.value = ''; });
      DP.setupCode(DP.setupNow()).then(function (code) {
        if (!el.isConnected) return;
        var url = link(code), svg = null, box = U.qs('#set-qr', el), sz = U.qs('#set-size', el), can = unescape(encodeURIComponent(url)).length <= 1732;
        var qr = function () { svg = svg || (can ? DP.qr(url) : null); box.innerHTML = svg ? svg + '<p class="small muted">Point the other phone\'s camera at it and open the link.</p>' : '<p class="small">Your setup is too long for a QR code a phone can read. The link, the code and the file work.</p>'; };
        sz.textContent = 'The link has ' + size(url.length) + '.' + (url.length > 8000 ? ' Some chat apps cut a link that long: the file is the safe way.' : '');
        if (qrOpen) qr();
        on('[data-give]', 'click', function (x) {
          var k = x.dataset.give;
          if (k === 'link') U.copy(url, 'Link copied. Open it on the other device.');
          else if (k === 'code') U.copy(code, 'Code copied. Paste it under Settings on the other device.');
          else if (k === 'file') U.download('dynasty-puck-setup.json', JSON.stringify({ what: 'Dynasty Puck HQ setup: open it under Settings, Take it with you', made: new Date().toISOString().slice(0, 10), k: DP.setupNow() }, null, 1), 'application/json');
          else { qrOpen = box.hidden; box.hidden = !qrOpen; x.setAttribute('aria-expanded', String(qrOpen)); if (qrOpen) qr(); }
        });
      });
      if (given) offer(given);
    }
  };
})();
