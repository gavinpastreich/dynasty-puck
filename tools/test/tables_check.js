// Every sortable table on every page: does its CSV say what the page says, does its search box find a team by the name
// shown, and does the owner column sort by that name? And no zero in green or red. About a minute.
//   node tools/test/tables_check.js              every page; exit 1 on a finding
//   node tools/test/tables_check.js form,usage   these pages only
// A column sorts by a number or word of its own, sometimes one that only holds a row's place (-99 for "no ice time last
// season", "zz" for a free agent). None of those may reach a CSV, and neither may a Fantrax account for a team.
const K = require('./page_kit.js');
const only = process.argv[2] ? process.argv[2].split(',') : null, TEAM = 'ROO', t0 = Date.now();
(async () => {
  const S = await K.open({ team: TEAM }), P = S.page, bad = {}; let nT = 0, nC = 0, nS = 0;
  await P.evaluate(() => {
    window.__T = []; window.__csv = null; window.__n = 0;
    const t = DP.ui.table; DP.ui.table = function (el, o) { const r = t.apply(this, arguments); __T.push({ el: el, o: o }); return r; };
    DP.U.download = function (name, text) { window.__csv = text; window.__n++; };
  });
  const pages = only || (await K.routes(P)).concat(['luck?k=G', 'prospects?tab=grad', 'team/' + TEAM + '?view=roster', 'cap?view=calls']);
  for (const h of pages) {
    await P.evaluate(() => { __T.length = 0; });
    const stuck = await K.go(P, h); if (stuck) (bad['still "' + stuck + '"'] = bad['still "' + stuck + '"'] || []).push(h);
    const R = await P.evaluate(() => {
      const names = DP.E.teamName, codes = Object.keys(names).filter((c) => names[c] !== c), out = { f: [], t: 0, c: 0, s: 0 }, say = (s) => { if (out.f.indexOf(s) < 0) out.f.push(s); };
      const inert = document.implementation.createHTMLDocument('').body, text = (html) => { inert.innerHTML = String(html); return inert.textContent.replace(/\s+/g, ' ').trim(); };
      const parse = (csv) => { const rows = [[]]; let q = false, cell = ''; for (let i = 0; i < csv.length; i++) { const ch = csv[i]; if (q) { if (ch === '"') { if (csv[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; } else if (ch === '"') q = true; else if (ch === ',') { rows[rows.length - 1].push(cell); cell = ''; } else if (ch === '\n') { rows[rows.length - 1].push(cell); cell = ''; rows.push([]); } else cell += ch; } rows[rows.length - 1].push(cell); return rows; };
      __T.filter((x, i) => x.el && x.el.isConnected && !__T.slice(i + 1).some((y) => y.el === x.el)).forEach((x) => {   // the newest in each place
        const el = x.el, o = x.o, name = o.csv || 'a table'; out.t++;
        const btn = el.querySelector('[data-r=csv]');
        if (btn) {
          window.__csv = null; window.__n = 0; btn.click();
          if (!window.__csv) { say(name + ': the CSV button gives nothing'); return; }
          if (__n > 1) say(name + ': one press on CSV downloads ' + __n + ' files');
          const T = parse(__csv), cols = o.cols.filter((c) => c.csv !== false);
          T.slice(1).forEach((r) => { if (r.length !== cols.length) say(name + ': a row with ' + r.length + ' cells under ' + cols.length + ' headings'); });
          cols.forEach((c, i) => {
            const vals = T.slice(1).map((r) => r[i]); out.c += vals.length;
            const j = vals.find((v) => v === 'zz' || /\[object|undefined|NaN|<\w|&amp;|&#/.test(v)); if (j !== undefined) say(name + ' "' + c.l + '": "' + String(j).slice(0, 60) + '" in the CSV');
            const g = vals.find((v) => codes.indexOf(v) >= 0); if (g !== undefined) say(name + ' "' + c.l + '": the Fantrax account "' + g + '" in the CSV, the page says ' + names[g]);
            // a number in the CSV where the page has a dash or only words: the row's place holder, not a value
            if (c.f && !c.csv) o.rows.forEach((r) => { let v; try { v = c.v ? c.v(r) : r[c.k]; } catch (e) { return; } if (typeof v !== 'number' || !v || !isFinite(v)) return; const s = text(c.f(r)); if (!/^[–—-]$/.test(s) && !(/[a-z]/i.test(s) && !/\d/.test(s))) return; const as = String(+v.toFixed(4)); const n = vals.filter((y) => y === as).length, m = o.rows.filter((q2) => { const w = c.v ? c.v(q2) : q2[c.k]; return typeof w === 'number' && String(+w.toFixed(4)) === as && /\d/.test(text(c.f(q2))); }).length; if (n > m) say(name + ' "' + c.l + '": ' + as + ' in the CSV where the page says "' + s.slice(0, 40) + '"'); });
          });
        }
        // a team by its name: in the search box, and in the order of the owner column
        const q = el.querySelector('[data-r=q]'), code = codes.find((c) => o.search && o.rows.some((r) => (' ' + o.search(r) + ' ').indexOf(' ' + c + ' ') >= 0));
        if (q && code) {
          const type = (s) => { q.value = s; q.dispatchEvent(new Event('input', { bubbles: true })); };
          out.s++; type(names[code]); if (!el.querySelector('tbody tr td:nth-child(2)')) say(name + ': searching "' + names[code] + '" finds nobody'); type('');
        }
        const oi = o.cols.findIndex((c) => /^(Owner|GM|Team|Current GM)$/.test(c.l) && o.rows.some((r) => { try { return codes.indexOf(c.v ? c.v(r) : r[c.k]) >= 0; } catch (e) { return false; } }));
        if (oi >= 0 && btn) {
          const th = () => el.querySelector('th[data-i="' + oi + '"].sortable'); if (!th()) return;
          out.s++; th().click(); if (th().getAttribute('aria-sort') !== 'ascending') th().click();
          window.__csv = null; el.querySelector('[data-r=csv]').click();
          const ci = o.cols.filter((c) => c.csv !== false).indexOf(o.cols[oi]), own = parse(__csv).slice(1).map((r) => r[ci]).filter((v) => Object.values(names).indexOf(v) >= 0);
          if (own.some((v, i) => i && own[i - 1].localeCompare(v) > 0)) say(name + ': sorted by ' + o.cols[oi].l + ', the team names aren\'t in order');
        }
      });
      // what reads "0.0" is no change: green or red on it looks like one (a plain 0 is a count)
      document.querySelectorAll('#main .good, #main .bad').forEach((e) => { const x = e.textContent.trim(); if (/^[+−-]?0\.0+[%M]?$/.test(x)) say('"' + x + '" in ' + (e.classList.contains('good') ? 'green' : 'red') + ': ' + (e.closest('tr, li, .stat, p') || e).textContent.trim().slice(0, 50)); });
      return out;
    });
    nT += R.t; nC += R.c; nS += R.s;
    R.f.forEach((f) => (bad[f] = bad[f] || []).push(h));
    S.errs.splice(0).forEach((e) => (bad[e] = bad[e] || []).push(h));
  }
  await S.browser.close();
  Object.keys(bad).forEach((k) => console.log('✗ ' + k + '   [' + bad[k].slice(0, 4).join(', ') + (bad[k].length > 4 ? ' +' + (bad[k].length - 4) + ' more' : '') + ']'));
  const n = Object.keys(bad).length;
  console.log((n ? '✗ ' : '✓ ') + nT + ' tables on ' + pages.length + ' pages, ' + nC + ' CSV cells, ' + nS + ' searches and sorts by team, ' + n + ' findings (' + Math.round((Date.now() - t0) / 1000) + ' s)');
  process.exit(n ? 1 : 0);
})();
