/* Dynasty Puck HQ - shared UI components: sortable/searchable tables, tooltips, labels, modal. */
(function () {
  'use strict';
  var DP = window.DP = window.DP || {};
  var U = DP.U, esc = U.esc;
  var ui = DP.ui = {};

  // ---------------------------------------------------------------- labels
  // what each contract type means (league rules), as hover text on the pill and the team roster's legend
  ui.CT_DESC = { BID: 'won at the auction; the winning bid set the term', RFA1: 're-signed as a restricted free agent', ELC1: 'entry-level contract, $1.5M a season',
    MNR: 'minor-league, $0; can be started; once past the career-games graduation line he signs an ELC (or is dropped) in the offseason', FA: 'in-season free-agent pickup; dropping it leaves no dead cap' };
  ui.pill = function (ct) { return ct ? '<span class="pill ' + esc(ct) + '"' + (ui.CT_DESC[ct] ? ' title="' + esc(ct + ': ' + ui.CT_DESC[ct]) + '"' : '') + '>' + esc(ct) + '</span>' : ''; };
  ui.pos = function (p) { return '<span class="pos">' + esc(p.fd ? 'F/D' : p.pos) + '</span>'; };
  ui.plink = function (p, label) {
    if (!p) return '';
    return '<a class="plink" href="#/player/' + encodeURIComponent(p.id) + '" data-pid="' + esc(p.id) + '">' + esc(label || p.n) + '</a>';
  };
  ui.pcell = function (p, opts) { // name + small context line
    opts = opts || {};
    var sub = [];
    if (opts.team !== false) sub.push(esc(p.t || ''));
    if (opts.age !== false && p.age) sub.push(Math.floor(U.ageNow(p)) + 'y');
    if (p.wv) sub.push('<span class="pill W" title="On waivers in Fantrax">waivers</span>');
    // a small headshot in front of the name (opts.av === false or DP.state.noAv leaves it out)
    var av = opts.av !== false && !(DP.state && DP.state.noAv) && DP.headshot ? DP.headshot(p, 24) : '';
    var txt = ui.plink(p) + ui.injBadge(p) + ' <span class="faint small">' + sub.join(' · ') + '</span>';
    var pos = opts.pos ? ui.pos(p) : '';
    return av || pos ? '<span class="pc">' + pos + av + '<span class="pct">' + txt + '</span></span>' : txt;
  };
  // the badge's word alone, for plain-text places (the share image)
  ui.injWord = function (p) { return !p.inj ? '' : p.inj[4] ? 'HOLD' : /OUT|IR|Injured/i.test(p.inj[0]) ? 'OUT' : 'DTD'; };
  ui.injBadge = function (p) {
    if (!p.inj) return '';
    var st = p.inj[0], hold = p.inj[4], bad = /OUT|IR|Injured/i.test(st);
    var t = (hold ? 'Contract holdout' : st) + (p.inj[1] ? ' · ' + p.inj[1] : '') + (p.inj[2] ? ' · ' + p.inj[2] : '') + ' (Daily Faceoff, ' + p.inj[3] + ')';
    var E = DP.E, lw = E && E.injWeek ? E.lockWeek() : null, iw = lw !== null && lw !== undefined ? E.injWeek(p, lw) : null;
    if (iw) t += '. Week ' + (lw + 1) + ': players listed this way played about ' + U.fmt(iw.curve, 1) + ' of ' + iw.N + ' games; ' + U.fmt(iw.set, 1) + ' when their manager locked them in';
    return ' <span class="badge ' + (bad ? 'bad' : 'warn') + '" title="' + esc(t) + '" aria-label="' + esc(t) + '">' + (hold ? 'HOLD' : bad ? 'OUT' : 'DTD') + '</span>';
  };
  ui.depBadge = function (p) {
    if (!p.dep) return '';
    var d = p.dep, parts = [];
    if (d.ln) parts.push(d.ln.replace('F', 'L').replace(/^D/, 'D'));
    if (d.pp) parts.push('PP' + d.pp);
    if (d.g) parts.push(d.g === 1 ? 'G1' : 'G2');
    return parts.length ? ' <span class="chip" title="Daily Faceoff projected deployment">' + esc(parts.join(' · ')) + '</span>' : '';
  };
  ui.owner = function (p) { return p.gm ? U.teamLabel(p.gm) : (p.wv ? '<span class="pill W">Waivers</span>' : '<span class="muted">FA</span>'); };
  // p (optional): season WAR is a total against a replacement-level regular's games (about 77), so a player projected for
  // far fewer reads as one of the league's worst (Mrtka -14.9 on 1.6 projected games; HQ usability test). When the
  // missing games cost him at least 2 WAR, the cell gets a † and, on hover, his WAR over a replacement's games at his
  // projected rates; its color follows that rate. Tables with one get a footnote (ui.table)
  ui.warCell = function (x, p) {
    var E = DP.E, rep = x < 0 && p && p.r && E && E.repl ? E.repl[p.slot] : null, at = null;
    if (rep && rep.gp > 0 && p.projGP < rep.gp) {
      var w = E.warOf(p, E.seasonTotals({ projGP: rep.gp, r: p.r, G: p.G }), rep);
      if (w && w.total - x >= 2) at = w.total;
    }
    if (at !== null) {
      var t = 'Projected for ' + U.fmt(p.projGP, p.projGP < 10 ? 1 : 0) + ' NHL games this season. Season WAR is a total, measured against a replacement-level player\'s ' + U.fmt(rep.gp, 0) + ' games, so the missing games cost him about ' + U.fmt(at - x, 1) + '. Over ' + U.fmt(rep.gp, 0) + ' games at his projected rates: ' + U.sgn(at, 1) + '.';
      return '<span class="' + (at < 0 ? 'bad' : 'faint') + '" title="' + esc(t) + '" aria-label="' + esc(U.fmt(x, 1) + '. ' + t) + '">' + U.fmt(x, 1) + '<sup>†</sup></span>';
    }
    var cls = x >= 8 ? 'good' : x >= 2 ? '' : x < 0 ? 'bad' : 'muted';
    return '<span class="' + cls + '">' + U.fmt(x, 1) + '</span>';
  };
  ui.delta = function (x, d, good) { // colored signed number; good = +1 if up is good
    if (x === null || x === undefined || isNaN(x)) return '–';
    var g = (good || 1) * x;
    return '<span class="' + (g > 0.0001 ? 'good' : g < -0.0001 ? 'bad' : 'muted') + '">' + U.sgn(x, d) + '</span>';
  };
  ui.meter = function (frac, cls, title) {
    return '<div class="meter ' + (cls || '') + '"' + (title ? ' title="' + esc(title) + '"' : '') + '><span style="width:' + (U.clamp(frac, 0, 1) * 100).toFixed(1) + '%"></span></div>';
  };
  ui.gradeOf = function (pctile) { // 0..1 -> letter
    return pctile >= .9 ? 'A+' : pctile >= .78 ? 'A' : pctile >= .64 ? 'B+' : pctile >= .5 ? 'B' : pctile >= .36 ? 'C+' : pctile >= .22 ? 'C' : pctile >= .1 ? 'D' : 'F';
  };
  ui.teamSelect = function (id, sel, blank) {
    return '<select id="' + esc(id) + '" aria-label="Team">' + U.teamOptions(sel, { blank: blank }) + '</select>';
  };
  ui.needTeam = function (el, what) {
    el.innerHTML = '<div class="callout">Pick your team to see ' + esc(what || 'this page') + '. <button class="btn sm primary" data-act="pick-team">Choose team</button></div>';
  };

  // ---------------------------------------------------------------- tooltip (delegated, for any [data-tip])
  var tipEl;
  function tipShow(e, html) {
    if (!tipEl) tipEl = U.qs('#tip');
    if (!tipEl) return;
    tipEl.innerHTML = html; tipEl.style.display = 'block';
    var x = e.clientX + 14, y = e.clientY + 14, w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    if (x + w > window.innerWidth - 8) x = e.clientX - w - 14;
    if (y + h > window.innerHeight - 8) y = e.clientY - h - 14;
    tipEl.style.left = Math.max(4, x) + 'px'; tipEl.style.top = Math.max(4, y) + 'px';
  }
  ui.tipShow = tipShow;
  ui.tipHide = function () { if (tipEl) tipEl.style.display = 'none'; };
  document.addEventListener('pointerover', function (e) {
    var t = e.target.closest && e.target.closest('[data-tip]');
    if (t) tipShow(e, t.getAttribute('data-tip'));
  });
  document.addEventListener('pointermove', function (e) {
    var t = e.target.closest && e.target.closest('[data-tip]');
    if (t) tipShow(e, t.getAttribute('data-tip'));
  });
  document.addEventListener('pointerout', function (e) {
    var t = e.target.closest && e.target.closest('[data-tip]');
    if (t && !(e.relatedTarget && t.contains(e.relatedTarget))) ui.tipHide();
  });
  document.addEventListener('focusin', function (e) {
    var t = e.target.closest && e.target.closest('[data-tip]');
    if (t) { var r = t.getBoundingClientRect(); tipShow({ clientX: r.right, clientY: r.top }, t.getAttribute('data-tip')); }
  });
  document.addEventListener('focusout', ui.tipHide);
  ui.tip = function (value, label) { return '<div class="tv">' + value + '</div>' + (label ? '<div class="tl">' + label + '</div>' : ''); };

  // ---------------------------------------------------------------- table
  ui._tstate = {}; ui._tn = 0; ui.restore = false;
  // cols: [{k, l, v(row)->sort value, f(row)->html, cls, title, csv(row), hide}]
  ui.table = function (el, o) {
    o.cols = o.cols.filter(Boolean);
    // phones: columns marked ph (the ones a decision turns on) move up next to the name column, so they show without
    // scrolling sideways (sixth HQ usability test: the Trade Finder's For you / Mutual fit sat 669-887px across a 358px screen)
    if (o.cols.some(function (c) { return c.ph; }) && window.matchMedia && window.matchMedia('(max-width: 600px)').matches) {
      var s0 = Math.max(0, o.cols.findIndex(function (c) { return c.l !== '#' && c.l !== ''; })); if (s0 > 1) s0 = 0;
      var rest = o.cols.slice(s0 + 1);
      o.cols = o.cols.slice(0, s0 + 1).concat(rest.filter(function (c) { return c.ph; }), rest.filter(function (c) { return !c.ph; }));
    }
    // the column that stays in view when a wide table is scrolled sideways on a phone: the first one that isn't a rank number
    var stick = Math.max(0, o.cols.findIndex(function (c) { return c.l !== '#' && c.l !== ''; }));
    if (stick > 1) stick = 0;
    var st = { sort: o.sort || null, desc: o.desc !== undefined ? o.desc : true, q: '', f: {}, shown: o.page || 60 };
    (o.filters || []).forEach(function (f, i) { st.f[i] = f.def || ''; });
    // Back / Forward to a page: the table comes back as it was left (sort, search, filters, rows shown). The key is
    // the page address plus the table's place on the page; app.js sets ui.restore only while re-rendering for Back/Forward.
    var tkey = location.hash + '|' + (ui._tn = (ui._tn || 0) + 1), sig = o.cols.map(function (c) { return c.k; }).join(','), old = (ui.restore && ui._tstate[tkey]) || o.state;   // o.state: a state from api.state() to start from (a page redrawn with a new setting)
    if (old && old.sig === sig) { st.sort = old.sort; st.desc = old.desc; st.q = o.search ? old.q : ''; st.shown = old.shown; (o.filters || []).forEach(function (f, i) { if (old.f[i] !== undefined && f.opts.some(function (op) { return op[0] === old.f[i]; })) st.f[i] = old.f[i]; }); }
    var id = 't' + Math.random().toString(36).slice(2, 8);
    var tools = '';
    if (o.search || o.filters || o.csv || o.extra) {
      tools = '<div class="tbl-tools">';
      if (o.search) tools += '<input type="search" placeholder="' + esc(o.searchPh || 'Search…') + '" aria-label="Search table" data-r="q" value="' + esc(st.q) + '">';
      (o.filters || []).forEach(function (f, i) {
        tools += '<label class="small muted">' + esc(f.l) + ' <select data-r="f' + i + '" aria-label="' + esc(f.l) + '">' +
          f.opts.map(function (op) { return '<option value="' + esc(op[0]) + '"' + (op[0] === st.f[i] ? ' selected' : '') + '>' + esc(op[1]) + '</option>'; }).join('') + '</select></label>';
      });
      tools += '<span class="grow"></span>' + (o.extra || '') + '<span class="small muted" data-r="count"></span>';
      if (o.csv) tools += '<button class="btn sm" data-r="csv" title="Download as CSV">⬇ CSV</button>';
      tools += '</div>';
    }
    el.innerHTML = tools + '<div class="tbl-wrap"' + (o.maxH ? ' style="max-height:' + o.maxH + 'px;overflow:auto"' : '') + '><table class="t hasstick' + (o.cls ? ' ' + o.cls : '') + '" id="' + id + '"><thead><tr></tr></thead><tbody></tbody></table></div><div class="tbl-more"></div>';
    var table = U.qs('#' + id, el), thead = U.qs('thead tr', table), tbody = U.qs('tbody', table), more = U.qs('.tbl-more', el);
    function hdr() {
      thead.innerHTML = o.cols.map(function (c, i) {
        var sortable = c.v !== null && c.sortable !== false;
        var cls = [c.cls || '', sortable ? 'sortable' : '', st.sort === c.k ? 'sorted' : '', i === stick ? 'stick' : ''].join(' ');
        var arrow = st.sort === c.k ? (st.desc ? ' ▾' : ' ▴') : '';
        return '<th class="' + cls + '" data-i="' + i + '"' + (c.title ? ' title="' + esc(c.title) + '"' : '') + (sortable ? ' tabindex="0" aria-sort="' + (st.sort === c.k ? (st.desc ? 'descending' : 'ascending') : 'none') + '"' : '') + '>' + esc(c.l) + arrow + '</th>';
      }).join('');
    }
    // a team counts by its name (sorting, the search box, the CSV), not by the Fantrax code the rows carry
    var TN = (DP.E && DP.E.teamName) || {};
    function val(c, r) { var v = c.v ? c.v(r) : r[c.k]; return typeof v === 'string' && TN[v] ? TN[v] : v; }
    // the CSV: what a column sorts by, except where that only stands in for something the page says in words ("–", "FA",
    // "needs help" sort as -99, "zz", 199.5): those cells say what the page says, a dash is left empty
    function csvVal(c, r) {
      var v = val(c, r); if (!c.f || (typeof v !== 'number' && v !== 'zz')) return v;
      var t = String(c.f(r)).replace(/<[^>]*>/g, '').trim();
      return /^[–—-]$/.test(t) ? '' : v === 'zz' || (/[a-z]/i.test(t) && !/\d/.test(t)) ? t : v;
    }
    function words(r) { var s = o.search(r); return (s + ' ' + s.split(' ').map(function (w) { return TN[w] || ''; }).join(' ')).toLowerCase(); }
    function filtered() {
      var rows = o.rows.slice(), q = st.q.toLowerCase();
      if (q && o.search) rows = rows.filter(function (r) { return words(r).indexOf(q) >= 0; });
      (o.filters || []).forEach(function (f, i) { if (st.f[i] !== '') rows = rows.filter(function (r) { return f.fn(r, st.f[i]); }); });
      if (st.sort) {
        var c = o.cols.find(function (x) { return x.k === st.sort; });
        if (c) rows.sort(function (a, b) {
          var x = val(c, a), y = val(c, b);
          if (x === null || x === undefined || (typeof x === 'number' && isNaN(x))) return 1;
          if (y === null || y === undefined || (typeof y === 'number' && isNaN(y))) return -1;
          var r = typeof x === 'string' ? x.localeCompare(y) : x - y;
          return st.desc ? -r : r;
        });
      }
      return rows;
    }
    // drawn again into the same place (a filter, data that came late): only the newest table answers. The old one's CSV button
    // used to download its file too
    var api = el._table = { rows: null };
    function body() {
      var rows = filtered(); api.rows = rows;
      var shown = rows.slice(0, st.shown), h = '';
      for (var i = 0; i < shown.length; i++) {
        var r = shown[i], rc = o.rowCls ? o.rowCls(r, i) : '';
        h += '<tr' + (rc ? ' class="' + rc + '"' : '') + '>';
        for (var j = 0; j < o.cols.length; j++) {
          var c = o.cols[j], v = c.f ? c.f(r, i) : esc(val(c, r));
          h += '<td' + (c.cls || j === stick ? ' class="' + (c.cls || '') + (j === stick ? ' stick' : '') + '"' : '') + '>' + (v === undefined || v === null ? '' : v) + '</td>';
        }
        h += '</tr>';
      }
      // nothing left after a search or a filter: say so and offer to clear them (filters are remembered between visits)
      var narrowed = (st.q && o.search) || (o.filters || []).some(function (f, i) { return st.f[i] !== (f.def || ''); });
      if (!rows.length) h = '<tr><td colspan="' + o.cols.length + '" class="muted">' + (narrowed && o.rows.length ? 'Nothing matches this search and these filters. <button class="btn sm" type="button" data-r="clear">Clear search and filters</button>' : esc(o.empty || 'Nothing to show.')) + '</td></tr>';
      tbody.innerHTML = h;
      more.innerHTML = rows.length > st.shown ? '<button class="btn sm" data-more="page">Show more (' + (rows.length - st.shown) + ' left)</button>' + (rows.length - st.shown > (o.page || 60) && rows.length <= 1500 ? ' <button class="btn sm ghost" data-more="all">Show all ' + rows.length + '</button>' : '') : '';
      // the footnote for greyed WAR cells (ui.warCell): phones can't hover for the reason
      if (h.indexOf('<sup>†</sup>') >= 0) more.insertAdjacentHTML('beforeend', '<p class="small faint" style="margin:6px 0 0">† Projected for fewer NHL games than a replacement-level regular plays. Season WAR is a total, so the missing games pull it below zero (hover for his WAR over a full share of games at his rates). His dynasty value counts the seasons ahead.</p>');
      var cnt = U.qs('[data-r=count]', el);
      if (cnt) cnt.textContent = rows.length + (rows.length === 1 ? ' row' : ' rows');
      ui._tstate[tkey] = { sig: sig, sort: st.sort, desc: st.desc, q: st.q, f: Object.assign({}, st.f), shown: st.shown };
      if (o.onRender) o.onRender(rows);
    }
    thead.addEventListener('click', function (e) {
      var th = e.target.closest('th'); if (!th) return;
      var c = o.cols[+th.dataset.i]; if (!c || c.v === null || c.sortable === false) return;
      if (st.sort === c.k) st.desc = !st.desc; else { st.sort = c.k; st.desc = c.asc ? false : true; }
      hdr(); body();
    });
    thead.addEventListener('keydown', function (e) { if (e.key === 'Enter') e.target.click(); });
    more.addEventListener('click', function (e) { var b = e.target.closest('[data-more]'); if (!b) return; st.shown = b.dataset.more === 'all' ? o.rows.length : st.shown + (o.page || 60); body(); });
    el.addEventListener('input', function (e) {
      if (el._table !== api) return;
      var r = e.target.dataset && e.target.dataset.r;
      if (r === 'q') { st.q = e.target.value; st.shown = o.page || 60; body(); }
    });
    el.addEventListener('change', function (e) {
      if (el._table !== api) return;
      var r = e.target.dataset && e.target.dataset.r;
      if (r && r[0] === 'f') { st.f[+r.slice(1)] = e.target.value; st.shown = o.page || 60; body(); }
    });
    el.addEventListener('click', function (e) {
      if (el._table !== api) return;
      if (e.target.dataset && e.target.dataset.r === 'clear') {
        st.q = ''; (o.filters || []).forEach(function (f, i) { st.f[i] = f.def || ''; }); st.shown = o.page || 60;
        var qi = U.qs('[data-r=q]', el); if (qi) qi.value = '';
        (o.filters || []).forEach(function (f, i) { var se = U.qs('[data-r=f' + i + ']', el); if (se) se.value = st.f[i]; });
        body(); var q2 = U.qs('[data-r=q]', el) || U.qs('[data-r=f0]', el); if (q2) q2.focus();
        return;
      }
      if (e.target.dataset && e.target.dataset.r === 'csv') {
        var cols = o.cols.filter(function (c) { return c.csv !== false; });
        U.download(o.csv, U.csv(filtered(), cols.map(function (c) { return { l: c.l, v: function (r) { return c.csv ? c.csv(r) : csvVal(c, r); } }; })));
      }
    });
    hdr(); body();
    api.update = function (rows) { if (rows) o.rows = rows; body(); };
    api.state = function () { return ui._tstate[tkey]; };
    return api;
  };

  // ---------------------------------------------------------------- section jump bar (a sticky row of buttons that scroll to a card)
  DP.jumpNav = function (root) {
    var nav = U.qs('.jump', root); if (!nav) return;
    var btns = U.qsa('[data-jump]', nav), calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    nav.addEventListener('click', function (e) {
      var b = e.target.closest('[data-jump]'); if (!b) return;
      var t = document.getElementById(b.dataset.jump); if (t) t.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    });
    // a fade at the edge while more buttons sit off-screen (a phone shows only the first few)
    var edge = function () { nav.classList.toggle('more-r', nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 4); };
    nav.addEventListener('scroll', edge, { passive: true }); window.addEventListener('resize', edge);
    // checked once the page is laid out: read in the middle of a render, scrollWidth laid out the whole page early (a
    // tenth of a second on a phone-speed CPU, done again once the rest went in)
    (window.requestAnimationFrame || setTimeout)(edge);
    if (!('IntersectionObserver' in window)) return;
    var seen = {};
    var io = new IntersectionObserver(function (ents) {
      ents.forEach(function (en) { seen[en.target.id] = en.isIntersecting; });
      var cur = btns.filter(function (b) { return seen[b.dataset.jump]; })[0];
      btns.forEach(function (b) { b.classList.toggle('on', b === cur); });
      if (cur && (cur.offsetLeft < nav.scrollLeft || cur.offsetLeft + cur.offsetWidth > nav.scrollLeft + nav.clientWidth)) nav.scrollLeft = cur.offsetLeft - 16; // keep the current section's button in view
    }, { rootMargin: '-110px 0px -55% 0px' });
    btns.forEach(function (b) { var t = document.getElementById(b.dataset.jump); if (t) io.observe(t); });
  };

  // ---------------------------------------------------------------- modal
  // An open card gets its own history entry, so the Back button (or the back swipe on a phone) closes the card
  // instead of leaving the page underneath it. ui.onModal is set by app.js, which numbers the history entries.
  ui.modal = function (html) {
    var bg = U.qs('#modal-bg'), body = U.qs('#modal-body'), was = bg.classList.contains('open');
    body.innerHTML = html; bg.classList.add('open'); bg.scrollTop = 0;
    document.body.style.overflow = 'hidden';
    if (!was && ui.onModal) ui.onModal();
    setTimeout(function () { var b = U.qs('#modal-close'); if (b) b.focus(); }, 30);
    return body;
  };
  ui.closeModal = function (keepHistory) { // keepHistory === true: the history already moved (Back pressed, or a link followed)
    var bg = U.qs('#modal-bg'), was = bg.classList.contains('open');
    bg.classList.remove('open'); document.body.style.overflow = '';
    ui.tipHide();
    try { if (was && keepHistory !== true && history.state && history.state.dpModal) { ui.selfBack = Date.now(); history.back(); } } catch (e) { /* ignore */ }   // ui.selfBack: app.js knows this Back was ours
  };
})();
