/* Dynasty Puck HQ - Team colors: a manager picks the color (and the letters) of the team's badge, sees it where the site uses it, and copies
   the answer for the group chat; whoever keeps the site puts the answers together below and gets the lines for config/league.json.
   (The owner, 2026-12-24: "Not sure if we have clubs colors, I could send out a survey for people to decide team colors if they want".)
   Until then the fourteen colors are the site's own pick. An answer stays on the device ('teamcolor': {team: {c, c2, a}}); nothing is sent. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};
  // white letters stand on the color: 4.5 to 1 at least. Two colors nearer than SAME look alike on a badge, nearer than NEAR in a thin line
  // and a line in it has to show on a dark page (DIM to 1)
  var INK = 4.5, DIM = 1.8, SAME = 5, NEAR = 7, HEX = /#[0-9a-f]{6}\b/ig, KEY = 'teamcolor', FILE = 'https://github.com/gavinpastreich/dynasty-puck/edit/main/config/league.json';
  var P = function () { return window.PAINT; };

  // a color made dark enough for white letters, no darker than that; the same hue
  function deep(c) {
    var x = P().polar(c), n = 0; while (P().contrast('#ffffff', c) < INK && n++ < 100) { x[0] -= 0.008; c = P().of(x[0], x[1], x[2]); } return c;
  }
  DP.teamInk = deep;
  // the plain colors on offer: twelve hues, each strong and dark, then three without one
  function plain() {
    var names = ['Red', 'Orange', 'Bronze', 'Olive', 'Green', 'Pine', 'Teal', 'Sky', 'Blue', 'Indigo', 'Purple', 'Magenta'], hue = [25, 45, 70, 105, 145, 165, 195, 230, 260, 282, 308, 345], out = [];
    hue.forEach(function (h, i) { out.push([names[i], deep(P().of(0.62, 0.2, h * Math.PI / 180))]); });
    hue.forEach(function (h, i) { out.push(['Dark ' + names[i].toLowerCase(), P().of(0.45, 0.13, h * Math.PI / 180)]); });
    return out.concat([['Black', '#101418'], ['Slate', '#475569'], ['Stone', '#6b6257']]);
  }
  // the 32 NHL clubs' first colors, dark enough for white letters; one of each
  function clubs() {
    var S = P().PRESETS, seen = {}; return Object.keys(S).filter(function (k) { return P().CLUB.test(k); }).map(function (k) { return [S[k][0], deep(S[k][1])]; }).filter(function (x) { if (seen[x[1]]) return false; seen[x[1]] = 1; return true; });
  }
  // the team whose color is nearest to c among cols {team: color}, itself left out: [team, how far]
  function nearest(c, me, cols) {
    return Object.keys(cols).filter(function (t) { return t !== me; }).map(function (t) { return [t, P().far(c, cols[t])]; }).sort(function (a, b) { return a[1] - b[1]; })[0] || ['', 99];
  }
  function today() { var o = {}; DP.E.teams.forEach(function (t) { o[t] = U.teamColor(t).toLowerCase(); }); return o; }
  // (what is kept is read as it should be, or not at all)
  function mine(t) { var x = U.store.get(KEY, {})[t] || {}, hex = function (c) { return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : ''; }; return { c: hex(x.c), c2: hex(x.c2), a: typeof x.a === 'string' ? letters(x.a) : '' }; }
  function keep(t, v) { var a = U.store.get(KEY, {}); a[t] = v; if (!U.store.set(KEY, a)) U.notKept(); }
  function letters(s) { return String(s || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase(); }
  function badge(c, a, size) { return '<span class="tbadge' + (size ? ' ' + size : '') + '" style="--tc:' + c + '" aria-hidden="true">' + esc(a) + '</span>'; }

  // one line for the chat; what `read` below understands again
  function answer(t, v) { return 'Team color, ' + U.teamName(t) + ': ' + v.c + (v.c2 ? ', or ' + v.c2 : '') + ', letters ' + v.a; }
  DP.askColors = function () { return 'Pick your team\'s color for the site: ' + location.href.replace(/#.*/, '') + '#/team-colors\nTap a color you like, and a second choice in case somebody else has it. Then tap "Copy my answer" and paste it here. No answer: your team keeps a color the site picks.'; };
  // the answers in a pasted chat: [{t, c, c2, a}], the first to answer first; a later one of the same team counts instead
  DP.readColors = function (text) {
    // line by line, a name from there to the next team's name: a chat pasted as one long line gave a team the next one's color as its second choice.
    // The longest name first: "Cake Eaters II" is no answer of a team called Cake Eaters. A phone's curly apostrophe is an apostrophe
    var by = {}, L = DP.E.teams.map(function (t) { var n = U.teamName(t).replace(/[\u2018\u2019]/g, "'").toLowerCase(); by[n] = t; return n; }).sort(function (a, b) { return b.length - a.length; }), last = {}, n = 0;
    var re = new RegExp(L.map(function (x) { return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|'), 'ig');
    String(text || '').replace(/[\u2018\u2019]/g, "'").split(/[\r\n\u2028\u2029]+/).forEach(function (line) {
      var at = [], m; re.lastIndex = 0; while ((m = re.exec(line)) && m[0]) at.push([by[m[0].toLowerCase()], m.index, m.index + m[0].length]);
      // (a name in a sentence of its own is no answer: a color has to follow)
      at.forEach(function (x, i) {
        var s = line.slice(x[2], i + 1 < at.length ? at[i + 1][1] : line.length), c = (s.match(HEX) || []).map(function (h) { return h.toLowerCase(); }), a = /letters\s+([A-Za-z0-9]{1,3})\b/i.exec(s);
        if (c.length && x[0]) last[x[0]] = { t: x[0], i: n++, c: c[0], c2: c[1] && c[1] !== c[0] ? c[1] : '', a: a ? a[1].toUpperCase() : '' };
      });
    });
    return Object.keys(last).map(function (t) { return last[t]; }).sort(function (a, b) { return a.i - b.i; });
  };
  // who gets what: in the order of the answers, the first choice unless it looks like one already given, then the second; teams without an answer keep
  // today's. {color: {team: hex}, abbr, note: {team: why}, clash: [[team, team]]}
  DP.sortColors = function (list) {
    var col = {}, ab = {}, note = {}, now = today(), clash = [];
    list.forEach(function (x) {
      var free = function (c) { return c && nearest(c, x.t, col)[1] >= SAME; }, c = deep(x.c), d = x.c2 && deep(x.c2);
      if (free(c)) col[x.t] = c; else if (free(d)) { col[x.t] = d; note[x.t] = 'second choice: the first looks like ' + U.poss(U.teamName(nearest(c, x.t, col)[0])); } else { col[x.t] = c; note[x.t] = 'looks like ' + U.poss(U.teamName(nearest(c, x.t, col)[0])) + ', who answered first'; }
      if (col[x.t] !== x.c && col[x.t] !== x.c2) note[x.t] = (note[x.t] ? note[x.t] + '; ' : '') + 'a little darker, for the white letters';
      ab[x.t] = x.a || U.teamAbbr(x.t);
    });
// (no answer: today's color, unless it looks like one taken by now; then the plain color furthest from all of them)
    var pool = plain().map(function (x) { return x[1]; }), rest = DP.E.teams.filter(function (t) { return !col[t]; }); rest.forEach(function (t) { ab[t] = U.teamAbbr(t); if (nearest(now[t], t, col)[1] >= SAME) col[t] = now[t]; });
    rest.forEach(function (t) {
      if (col[t]) return; var n = nearest(now[t], t, col)[0], best = pool.map(function (c) { return [nearest(c, t, col)[1], c]; }).sort(function (a, b) { return b[0] - a[0]; })[0];
      col[t] = best[1]; note[t] = 'no answer, and today\'s looks like ' + U.poss(U.teamName(n)) + ': a free color instead';
    });
    DP.E.teams.forEach(function (t, i) { DP.E.teams.slice(i + 1).forEach(function (u) { if (P().far(col[t], col[u]) < SAME) clash.push([t, u]); }); });
    return { color: col, abbr: ab, note: note, clash: clash };
  };
  // the lines for the settings file, as they stand there
  DP.colorLines = function (R) {
    var g = {}; (DP.meta.gms || []).forEach(function (x) { g[x.code] = x; });
    return '"teams": [\n' + (DP.meta.gms || []).map(function (x) { return '    ' + JSON.stringify({ code: x.code, name: x.name, color: R.color[x.code] || x.color, abbr: R.abbr[x.code] || x.abbr }).replace(/":/g, '": ').replace(/,"/g, ', "'); }).join(',\n') + '\n  ]';
  };

  // where the site shows a team's color, on dark and on light: the badge, a list, a matchup's bar, a line among the others
  function sample(t, v, cols) {
    var E = DP.E, H = E.history(), W = H.weeks || [], others = E.teams.filter(function (u) { return u !== t; }), opp = others[0], g = (DP.meta.h2h || []).filter(function (x) { return x[1] === t || x[2] === t; }).slice(-1)[0]; if (g) opp = g[1] === t ? g[2] : g[1];
    var run = {}; E.teams.forEach(function (u) { var s = 0; run[u] = W.filter(function (w) { return w.ap && w.ap[u]; }).map(function (w) { return (s += w.ap[u][0]); }); });
    var n = (run[t] || []).length, near = others.slice().sort(function (a, b) { return Math.abs((run[a][n - 1] || 0) - run[t][n - 1]) - Math.abs((run[b][n - 1] || 0) - run[t][n - 1]); }).slice(0, 3);
    var mean = n ? run[t].map(function (x, i) { return E.sum(E.teams.map(function (u) { return run[u][i]; })) / E.teams.length; }) : [], X = 260, Y = 96, top = n ? Math.max.apply(null, E.teams.map(function (u) { return Math.max.apply(null, run[u].map(function (x, i) { return Math.abs(x - mean[i]); })); })) : 1;
    var path = function (u, c, w) { return '<path d="' + run[u].map(function (x, i) { return (i ? 'L' : 'M') + (4 + i / Math.max(1, n - 1) * (X - 8)).toFixed(1) + ',' + (Y / 2 - (x - mean[i]) / (top || 1) * (Y / 2 - 6)).toFixed(1); }).join('') + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linejoin="round" stroke-linecap="round"/>'; };
    var one = function (cls, name) {
      return '<div class="tcl-s ' + cls + '"><div class="tcl-g">' + name + '</div><div class="tcl-h">' + badge(v.c, v.a, 'lg') + '<b>' + esc(U.teamName(t)) + '</b></div>' +
        '<div class="tcl-row">' + [t].concat(near).map(function (u) { return '<span>' + badge(u === t ? v.c : cols[u], u === t ? v.a : U.teamAbbr(u), 'sm') + ' ' + esc(U.teamName(u)) + '</span>'; }).join('') + '</div>' +
        '<div class="tcl-bar" role="img" aria-label="A matchup in both teams\' colors"><span style="background:' + v.c + ';width:56%">' + esc(v.a) + '</span><span style="background:' + cols[opp] + '">' + esc(U.teamAbbr(opp)) + '</span></div>' +
        (n > 1 ? '<svg viewBox="0 0 ' + X + ' ' + Y + '" role="img" aria-label="A line chart in the teams\' colors">' + others.filter(function (u) { return near.indexOf(u) < 0; }).map(function (u) { return path(u, 'currentColor', 0.4); }).join('') + near.map(function (u) { return path(u, cols[u], 2); }).join('') + path(t, v.c, 3) + '</svg>' : '') + '</div>';
    };
    return '<div class="tcl-both">' + one('tcl-d', 'Dark') + one('tcl-l', 'Light') + '</div>' + (n > 1 ? '<p class="small muted">The line is real: category wins against everybody after each week, over or under the league\'s average, with the three teams closest to you in theirs.</p>' : '');
  }

  DP.pages['team-colors'] = {
    title: 'Team colors',
    render: function (el, arg) {
      var E = DP.E, q = U.parseHash().q, t = E.rosters[arg] ? arg : DP.state.team || E.teams[0], cols = today();
      var v = { c: mine(t).c || cols[t], c2: mine(t).c2 || '', a: mine(t).a || U.teamAbbr(t) }, slot = q.two ? 'c2' : 'c', groups = [['Plain colors', plain()], ['NHL clubs', clubs()]];
      var close = function (c) { return nearest(c, t, cols); };
      var warn = function (c, what) {
        var n = close(c), h = P().contrast('#ffffff', c), out = [];
        if (h < INK) out.push(what + ' is light: the white letters are hard to read on it. <button type="button" class="btn sm" data-deep>Make it a little darker</button>');
        if (P().contrast('#161b22', c) < DIM) out.push(what + ' is very dark: on a dark page its line in a chart is hard to see.');
var who = badge(cols[n[0]], U.teamAbbr(n[0]), 'sm') + ' ' + esc(U.poss(U.teamName(n[0]))) + ' today';
        if (n[1] < NEAR && c === cols[t]) out.push('Your color today ' + (n[1] < SAME ? 'looks like ' : 'is close to ') + who.replace(/ today$/, '') + ': easy to mix up in a chart. A good reason to pick another one.');
        else if (n[1] < NEAR) out.push(what + (n[1] < 1 ? ' is ' + who : n[1] < SAME ? ' looks like ' + who : ' is close to ' + who + ': easy to mix up in a chart') + '. Teams can change, so pick it if you want it, with a second choice.');
        return out.map(function (x) { return '<li>' + ui.icon('alert') + '<span>' + x + '</span></li>'; }).join('');
      };
      var sw = function (x) {
        var n = close(x[1]), on = v[slot] === x[1], tk = n[1] < SAME;
        return '<button type="button" class="tcl-c' + (on ? ' on' : '') + '" data-c="' + x[1] + '" aria-pressed="' + on + '" style="background:' + x[1] + '" title="' + esc(x[0] + (tk ? ', like ' + U.poss(U.teamName(n[0])) + ' today' : '')) + '"><span class="sr-only">' + esc(x[0]) + (tk ? ', like ' + esc(U.poss(U.teamName(n[0]))) + ' today' : '') + '</span>' + (on ? ui.icon('tick') : tk ? '<span aria-hidden="true">' + esc(U.teamAbbr(n[0])) + '</span>' : '') + '</button>';
      };
      var draw = function () {
        var c = v[slot] || v.c, w = warn(v.c, 'Your color') + (v.c2 ? warn(v.c2, 'Your second choice').replace('data-deep', 'data-deep="2"') : '');
        el.innerHTML = '<div class="page-head"><h1>' + DP.pageHead('team-colors') + '</h1><p class="sub"><b>Team colors.</b> Pick your team\'s color for the badge, the charts and the matchups. Today\'s fourteen were the site\'s own pick.</p></div>' +
          '<div class="tcl"><div class="card tcl-pick"><div class="controls"><label>Team <select id="tc-t">' + E.teams.slice().sort(function (a, b) { return U.teamName(a).toLowerCase() < U.teamName(b).toLowerCase() ? -1 : 1; }).map(function (x) { return '<option value="' + esc(x) + '"' + (x === t ? ' selected' : '') + '>' + esc(U.teamName(x)) + '</option>'; }).join('') + '</select></label>' +
          '<label>Letters <input id="tc-a" type="text" maxlength="3" size="4" autocomplete="off" value="' + esc(v.a) + '"></label></div>' +
          '<div class="seg tcl-slot" role="group" aria-label="Which choice">' + [['c', 'First choice'], ['c2', 'Second choice']].map(function (x) { return '<button type="button" data-slot="' + x[0] + '" class="' + (slot === x[0] ? 'on' : '') + '" aria-pressed="' + (slot === x[0]) + '">' + (v[x[0]] ? '<span class="tcl-dot" style="background:' + v[x[0]] + '"></span>' : '') + x[1] + '</button>'; }).join('') + '</div>' +
          groups.map(function (g) { return '<p class="lab tcl-hd">' + g[0] + '</p><div class="tcl-cs" role="group" aria-label="' + g[0] + '">' + g[1].map(sw).join('') + '</div>'; }).join('') +
          '<div class="controls u-mts"><label class="cpick" id="tc-pickown"><input type="color" id="tc-own" value="' + c + '">Any other color</label><code>' + c + '</code>' + (slot === 'c2' && v.c2 ? '<button type="button" class="btn sm" data-no2>No second choice</button>' : '') + (v.c !== cols[t] ? '<button type="button" class="btn sm" data-back>Back to today\'s</button>' : '') + '</div>' +
          '<p class="small muted">Letters in a square: that team\'s color looks like it today.</p></div>' +
          '<div class="card tcl-see"><h2>How it looks</h2>' + (w ? '<ul class="tcl-w small">' + w + '</ul>' : '') + sample(t, slot === 'c2' && v.c2 ? { c: v.c2, a: v.a } : v, cols) +
          '<div class="tcl-send"><button type="button" class="btn primary" id="tc-copy">' + ui.icon('copy') + 'Copy my answer</button><p class="small muted">The site keeps today\'s colors until the league has picked. Paste yours into the group chat: <span id="tc-line">' + esc(answer(t, v)) + '</span></p></div></div></div>' +
          '<details class="card" id="tc-all"' + (q.all ? ' open' : '') + '><summary><h2>Ask the league, and put the answers together</h2></summary><p class="small">First ask: <button type="button" class="btn sm" id="tc-ask">' + ui.icon('copy') + 'Copy a message for the group chat</button></p><p class="small">Then copy the answers out of the group chat, all at once, and paste them here. Whoever answered first gets the color when two look alike; the other one gets the second choice.</p>' +
          '<textarea id="tc-in" rows="6" aria-label="The answers from the chat" placeholder="' + esc(answer(t, v)) + '"></textarea><div id="tc-out"></div></details>';
        wire();
      };
      var all = function () {
        var L = DP.readColors(U.qs('#tc-in', el).value), out = U.qs('#tc-out', el); if (!L.length) { out.innerHTML = U.qs('#tc-in', el).value.trim() ? '<p class="small muted">No answer in there yet: a team\'s name with a color like #1c8271 after it.</p>' : ''; return; }
        var R = DP.sortColors(L), miss = E.teams.filter(function (x) { return !L.some(function (y) { return y.t === x; }); });
        out.innerHTML = '<p><b>' + L.length + ' of ' + E.teams.length + ' teams answered.</b>' + (miss.length ? ' Still to come: ' + miss.map(function (x) { return esc(U.teamName(x)); }).join(', ') + '. They keep today\'s color, or get a free one when somebody took it.' : '') + '</p><ul class="tcl-res">' + E.teams.map(function (x) { return '<li>' + badge(R.color[x], R.abbr[x]) + '<span><b>' + esc(U.teamName(x)) + '</b>' + (R.note[x] ? '<span class="small muted">' + esc(R.note[x]) + '</span>' : '') + '</span></li>'; }).join('') + '</ul>' +
          (R.clash.length ? '<div class="callout warn">Look alike: ' + R.clash.map(function (x) { return esc(U.teamName(x[0])) + ' and ' + esc(U.teamName(x[1])); }).join('; ') + '. Ask one of them for another color.</div>' : '') +
          '<div class="controls"><button type="button" class="btn" id="tc-json">' + ui.icon('copy') + 'Copy the lines for the settings file</button><a class="btn" href="' + FILE + '" target="_blank" rel="noopener">Open the settings file on GitHub</a></div><p class="small muted">In config/league.json they take the place of the block that starts with "teams": [. The site has the new colors the next morning.</p>';
        U.qs('#tc-json', el).addEventListener('click', function () { U.copy(DP.colorLines(R), 'Copied: the lines for config/league.json'); });
      };
      var set = function (c) { v[slot] = c.toLowerCase(); if (v.c2 === v.c) v.c2 = ''; keep(t, v); redraw(); };
      var redraw = function () { var a = document.activeElement, k = a && (a.id ? '#' + a.id : a.dataset && a.dataset.c ? '[data-c="' + a.dataset.c + '"]' : a.dataset && a.dataset.slot ? '[data-slot="' + a.dataset.slot + '"]' : ''), y = window.scrollY, txt = (U.qs('#tc-in', el) || {}).value, op = (U.qs('#tc-all', el) || {}).open; draw(); if (txt) { U.qs('#tc-in', el).value = txt; all(); } if (op) U.qs('#tc-all', el).open = true; var f = a && a !== document.body && (k && U.qs(k, el) || U.qs('[data-slot="' + slot + '"]', el)); if (f) f.focus({ preventScroll: true }); window.scrollTo(0, y); };
      var wire = function () {
        U.qs('#tc-t', el).addEventListener('change', function () { location.hash = '#/team-colors/' + encodeURIComponent(this.value); });
        // the letters go in while they are typed: drawn again on leaving the field, the press that left it ("Copy my answer") hit a button that was gone
        U.qs('#tc-a', el).addEventListener('input', function () {
          v.a = letters(this.value) || U.teamAbbr(t); keep(t, v); U.qs('#tc-line', el).textContent = answer(t, v);
          U.qsa('.tcl-h .tbadge, .tcl-row > span:first-child > .tbadge, .tcl-bar > span:first-child', el).forEach(function (b) { b.textContent = v.a; });
        });
        U.qs('#tc-a', el).addEventListener('change', function () { this.value = v.a; });
        U.qsa('[data-slot]', el).forEach(function (b) { b.addEventListener('click', function () { slot = b.dataset.slot; redraw(); }); });
        U.qsa('[data-c]', el).forEach(function (b) { b.addEventListener('click', function () { set(b.dataset.c); }); });
        U.qs('#tc-own', el).addEventListener('change', function () { set(this.value); });
        U.qsa('[data-deep]', el).forEach(function (b) { b.addEventListener('click', function () { var k = b.dataset.deep === '2' ? 'c2' : 'c'; v[k] = deep(v[k]); keep(t, v); redraw(); }); });
        var no = U.qs('[data-no2]', el); if (no) no.addEventListener('click', function () { v.c2 = ''; keep(t, v); redraw(); });
        var bk = U.qs('[data-back]', el); if (bk) bk.addEventListener('click', function () { v = { c: cols[t], c2: '', a: U.teamAbbr(t) }; slot = 'c'; keep(t, {}); redraw(); });
        U.qs('#tc-copy', el).addEventListener('click', function () { U.copy(answer(t, v), 'Copied. Paste it into the group chat.'); });
        U.qs('#tc-in', el).addEventListener('input', all);
        U.qs('#tc-ask', el).addEventListener('click', function () { U.copy(DP.askColors(), 'Copied. Paste it into the group chat.'); });
      };
      draw();
    }
  };
})();
