// What every page stands on, when it doesn't go by the book: the site left open for days, a tap in the middle of something slow, and
// what an older version (or a broken one) left on the device.
//   node tools/test/shell_check.js            about a minute     --port=8391    parts: open late kept small
// Built like the published site (tools/bundle_site.py, not minified) and served from this machine.
// open    a page left open while the site was refreshed says so when somebody comes back to it, once, and "Show them" brings the new
//         numbers and the place they were at; nothing newer, no connection: not a word
// late    newer rosters or scores that come while a card or a phone's menu is open or something is typed are drawn right after; the Dashboard opened without its
//         later code has it after Back; the first page of a visit (My Page, say) comes back as it was left
// kept    every name the pages keep on a device, in six wrong shapes: the site opens, and so do the pages that read it
// small   a click on a button's icon is a click on the button; names are found without their accents; a CSV that Excel can read;
//         messages are read out over an open card, and one with a link stays while the keyboard is on it
'use strict';
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), kit = require('./ask_kit'), K = require('./page_kit.js');
const ROOT = K.ROOT, PORT = +(process.env.PORT || (process.argv.find((a) => /^--port=/.test(a)) || '=8391').split('=')[1]), AT = 'http://localhost:' + PORT + '/';
const ONLY = process.argv.slice(2).filter((a) => !/^-/.test(a)), run = (p) => !ONLY.length || ONLY.includes(p), D = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-shell-'));
let n = 0, bad = 0; const ok = (c, m, more) => { n++; if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (c || more === undefined ? '' : ': ' + (typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 900))); };
for (const x of ['assets', 'data', 'config', 'index.html']) fs.cpSync(path.join(ROOT, x), path.join(D, x), { recursive: true, dereference: true });
process.on('exit', () => fs.rmSync(D, { recursive: true, force: true }));
const b = cp.spawnSync('python3', [path.join(__dirname, '..', 'bundle_site.py'), D, '--plain'], { encoding: 'utf8' }); console.log((b.stdout + b.stderr).trim());
const S = { next: false, rest: true, down: false, page: 0 }, TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => {
  const f = decodeURIComponent(new URL(q.url, AT).pathname).slice(1) || 'index.html', p = path.join(D, f); if (f === 'index.html') S.page++;
  if (S.down || f === 'assets/rest.min.js' && !S.rest) return q.socket.destroy();
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
  let t = fs.readFileSync(p); if (S.next && f === 'index.html') t = String(t).replace(/(data\/start\.js\?v=)\w+/, '$1ffffffffff');
  r.writeHead(200, { 'content-type': TYPE[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(t);
});
(async () => {
  const t0 = Date.now(); await new Promise((f) => server.listen(PORT, f)); const browser = await K.chromium.launch(), errs = [];
  const device = async (kept, opts) => {
    const c = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block' }, opts)); await c.route((u) => /^http/.test(u.protocol) && u.port !== String(PORT), (r) => r.abort());
    await c.addInitScript((o) => { if (sessionStorage.getItem('kit')) return; sessionStorage.setItem('kit', '1'); Object.keys(o).forEach((k) => localStorage.setItem(k, o[k])); }, Object.assign({ dp_team: '"ROO"', dp_newlook: '{"done":1}' }, kept));
    const p = await c.newPage(); kit(p, (d) => d.accept()); p.errs = []; p.on('pageerror', (e) => { p.errs.push(e.message); errs.push(e.message.split('\n')[0]); }); return p;
  };
  const up = (p, sel) => p.waitForSelector(sel || '#main .foot', { state: 'attached', timeout: 20000 }).then(() => true, () => false), h1 = (p) => p.evaluate(() => (document.querySelector('#main h1') || { innerText: '' }).innerText.trim());
  const note = (p, k) => p.evaluate((k) => { const e = document.querySelector('#main [data-note=' + k + ']'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; }, k), back = (p) => p.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); }).then(() => p.waitForTimeout(400));
  const find = (p, q) => p.evaluate((q) => { const i = document.querySelector('#pl-t [data-r=q]'); i.value = q; i.dispatchEvent(new Event('input', { bubbles: true })); return document.querySelector('#pl-t [data-r=count]').textContent; }, q);
  ok(b.status === 0 && fs.existsSync(D + '/data/start.js'), 'the site is put together');

  if (run('open')) {
    const p = await device(); await p.goto(AT + '#/players'); await up(p, '#pl-t tbody tr'); await p.waitForTimeout(600); S.page = 0;
    await back(p); ok(S.page === 0 && !(await note(p, 'new')), 'open: looked at again a minute later: nothing is asked');
    await p.evaluate(() => { DP.lookEvery = 0; }); await back(p); ok(S.page === 1 && !(await note(p, 'new')), 'open: an hour later, nothing newer: not a word', S.page);
    S.down = true; await back(p); ok(!(await note(p, 'new')) && !p.errs.length, 'open: no connection: not a word', p.errs); S.down = false;
    S.next = true; await find(p, 'mc'); await p.evaluate(() => window.scrollTo(0, 500)); for (let i = 0; i < 5; i++) { await back(p); if (await p.waitForSelector('[data-note=new]', { state: 'attached', timeout: 3000 }).then(() => 1, () => 0)) break; }   /* (on a slow machine the look that found no connection may still be out: the next one asks) */ ok(/There are newer numbers/.test(await note(p, 'new')), 'open: the site was refreshed meanwhile: it says so', await note(p, 'new'));
    await p.evaluate(() => { location.hash = '#/standings'; }); await up(p); await p.waitForTimeout(400); ok(/There are newer numbers/.test(await note(p, 'new')) && await p.evaluate(() => document.querySelectorAll('[data-note]').length) === 1, 'open: on the next page too, once');
    const y0 = S.page; await back(p); ok(S.page === y0, 'open: known once, it isn\'t asked again'); S.next = false;
    await p.goBack(); await up(p, '#pl-t tbody tr'); await p.waitForTimeout(300); await p.evaluate(() => { location.hash = '#/standings'; }); await up(p); await p.waitForTimeout(300);
    await p.evaluate(() => { window.__old = 1; }); await p.click('#main [data-note=new] button'); await p.waitForFunction(() => !window.__old && document.querySelector('#main .foot'), null, { timeout: 15000 }); ok(/Standings/.test(await h1(p)) && !(await note(p, 'new')), 'open: "Show them" opens the new numbers on the same page', await h1(p));
    await p.context().close();
  }

  if (run('late')) {
    // the page a visit starts on, chosen in the settings
    let p = await device({ dp_startPage: '"players"' }); await p.goto(AT); await up(p, '#pl-t tbody tr'); await p.waitForTimeout(500); const cnt = await find(p, 'mc'); await p.evaluate(() => window.scrollTo(0, 400)); await p.waitForTimeout(200);
    await p.evaluate(() => { location.hash = '#/standings'; }); await p.waitForFunction(() => /Standings/.test((document.querySelector('#main h1') || {}).textContent || '')); await p.waitForTimeout(500); await p.goBack(); await up(p, '#pl-t tbody tr'); await p.waitForTimeout(500);
    const st = await p.evaluate(() => [document.querySelector('#pl-t [data-r=q]').value, document.querySelector('#pl-t [data-r=count]').textContent, Math.round(scrollY)]); ok(st[0] === 'mc' && st[1] === cnt && Math.abs(st[2] - 400) < 5, 'late: Back to the page the visit started on: as it was left', st);
    // drawn again right after the card closes, or the field is left
    await p.evaluate(() => { document.querySelector('#main h1').textContent = 'OLD'; DP.openPlayer(DP.E.P[0].id); DP.renderSoon(); DP.renderSoon(); }); await p.waitForTimeout(400); const under = await h1(p); await p.keyboard.press('Escape'); const drawn = await p.waitForFunction(() => /Players/.test(document.querySelector('#main h1').textContent), null, { timeout: 4000 }).then(() => 1, () => 0);
    ok(under === 'OLD' && drawn && await p.evaluate(() => document.querySelector('#pl-t [data-r=q]').value) === 'mc', 'late: something newer came while a card was open: the page is drawn again once it is closed', [under, drawn]);
    await p.evaluate(() => { document.querySelector('#pl-t [data-r=q]').focus(); document.querySelector('#main h1').textContent = 'OLD'; DP.renderSoon(); }); await p.waitForTimeout(1800); const typing = await h1(p); await p.evaluate(() => { location.hash = '#/standings'; }); await p.waitForFunction(() => /Standings/.test(document.querySelector('#main h1').textContent)); await p.waitForTimeout(400); await p.goBack(); await up(p, '#pl-t tbody tr'); await p.waitForTimeout(400);
    ok(typing === 'OLD' && /Players/.test(await h1(p)), 'late: not while something is typed; left before that, Back draws it new', [typing, await h1(p)]); await p.evaluate(() => { document.querySelector('#main h1').insertAdjacentHTML('afterend', '<input id="mine-t">'); }); await p.fill('#mine-t', 'half a sentence'); await p.evaluate(() => { document.activeElement.blur(); DP.renderSoon(); }); await p.waitForTimeout(1800);
    ok(await p.evaluate(() => (document.querySelector('#mine-t') || {}).value) === 'half a sentence', 'late: nor over something typed and left standing'); await p.context().close();
    p = await device(); await p.goto(AT + '#/players'); await up(p, '#pl-t tbody tr'); await p.waitForTimeout(400); await p.evaluate(() => { window.__asked = []; window.__ask = () => new Promise(() => 0); DP.openPlayer(DP.E.P[0].id); }); await p.waitForTimeout(400); await p.evaluate(() => { DP.ui.ask('Clear it?', 'Clear it').then((v) => window.__asked.push(v)); }); await p.waitForTimeout(200); await p.goBack(); await p.waitForTimeout(400);
    ok(await p.evaluate(() => !document.querySelector('dialog.ask') && !document.querySelector('#modal-bg.open') && JSON.stringify(window.__asked) === '[null]' && /players/.test(location.hash)), 'late: Back with a question open over a card closes both, and the answer is no', await p.evaluate(() => [!!document.querySelector('dialog.ask'), window.__asked, location.hash])); await p.context().close();
    // newer live scores while a phone's menu is open: it stays open, and the page has them once it is closed (it snapped shut, a second after the site was opened on a game night)
    p = await device(); await p.setViewportSize({ width: 390, height: 700 }); await p.goto(AT + '#/live'); await up(p, '#menubtn'); await p.waitForTimeout(1500); await p.click('#menubtn'); await p.waitForTimeout(400);
    const at = await p.evaluate(() => { const sc = JSON.parse(JSON.stringify(DP.league.score)); sc.asOf = new Date().toISOString(); window.fetch = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(sc) }); document.querySelector('#main h1').textContent = 'OLD'; DP.scoreFeed.tick(); return sc.asOf; }); await p.waitForTimeout(900);
    const menu = await p.evaluate((at) => [document.querySelector('#nav').classList.contains('open'), DP.league.score.asOf === at, document.querySelector('#main h1').textContent], at); await p.keyboard.press('Escape'); const fresh = await p.waitForFunction(() => /Scoreboard/.test(document.querySelector('#main h1').textContent), null, { timeout: 4000 }).then(() => 1, () => 0);
    ok(menu[0] && menu[1] && menu[2] === 'OLD' && fresh, 'late: newer scores leave a phone\'s menu open, and are drawn once it is closed', [menu, fresh]); await p.context().close();
    // and what somebody has open on the page stays open: a matchup on the scoreboard, a folded part, a choice in a calculator; the page doesn't jump
    p = await device(); await p.goto(AT + '#/live'); await up(p, '.lv-card:not(.mine-card) [data-lvtg]'); await p.waitForTimeout(1500);
    const newer = () => p.evaluate(() => { const sc = JSON.parse(JSON.stringify(DP.league.score)); sc.asOf = new Date().toISOString(); window.fetch = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(sc) }); document.querySelector('#main h1').setAttribute('data-old', 1); DP.scoreFeed.tick(); }).then(() => p.waitForFunction(() => !document.querySelector('#main h1[data-old]'))).then(() => p.waitForTimeout(500));
    const lv = () => p.evaluate(() => [[...document.querySelectorAll('.lv-open [data-lvtg]')].map((x) => x.getAttribute('aria-label') + x.getAttribute('aria-expanded')).join(), document.querySelector('[data-lvall]') && document.querySelector('[data-lvall]').textContent, Math.round(scrollY)].join(' | '));
    await p.click('.lv-card:not(.mine-card) [data-lvtg] >> nth=2'); await p.evaluate(() => { document.activeElement.blur(); window.scrollTo(0, 500); }); await p.waitForTimeout(200); const l1 = await lv(); await newer(); const l2 = await lv(); await p.click('[data-lvall]'); await p.evaluate(() => { document.activeElement.blur(); window.scrollTo(0, 1500); }); await p.waitForTimeout(200); const l3 = await lv(); await newer(); const l4 = await lv();
    ok(/true/.test(l1) && l1 === l2 && l3 === l4 && /Fold/.test(l3) && (l3.match(/true/g) || []).length > 3, 'late: newer scores leave the matchups open that were open, one or all of them, and the page where it was', [l1, l2, l3, l4]);
    for (const [h, sel] of [['playoffs', '#main details'], ['wjc', '#main details'], ['cap?view=tools', '#cap-opt']]) {
      await p.evaluate((h) => { location.hash = '#/' + h; }, h); await up(p, sel); await p.waitForTimeout(700); const st = () => p.evaluate(() => [[...document.querySelectorAll('#main details')].map((d) => +d.open).join(''), [...document.querySelectorAll('#main [data-keep]')].map((x) => x.value).join(), (document.querySelector('#ext-out') || {}).textContent].join(' | '));
      await p.evaluate(() => { document.querySelectorAll('#main details').forEach((d) => { d.open = !d.open; }); const x = document.querySelector('#ext-p'); if (x) { x.selectedIndex = 5; x.dispatchEvent(new Event('change', { bubbles: true })); } }); await p.waitForTimeout(500); const b1 = await st(); await p.evaluate(() => { document.querySelector('#main h1').setAttribute('data-old', 1); DP.renderSoon(); }); await p.waitForFunction(() => !document.querySelector('#main h1[data-old]')); await p.waitForTimeout(500); const b2 = await st();
      ok(b1 === b2 && /[01]/.test(b1), 'late: ' + h.split('?')[0] + ', drawn again: what was unfolded and chosen still is', [b1.slice(0, 200), b2.slice(0, 200)]);
    } await p.context().close();
    // a phone: a table's filters, and a folded card that a link opened
    p = await device(); await p.setViewportSize({ width: 390, height: 800 }); await p.goto(AT + '#/wjc'); await up(p, '#main .tf-b'); await up(p, '#main .fold-b'); await p.waitForTimeout(700);
    const ph = () => p.evaluate(() => [document.querySelector('#main .tf-b').getAttribute('aria-expanded'), [...document.querySelectorAll('#main .fold-b')].map((b) => b.getAttribute('aria-expanded') + b.closest('.card').classList.contains('fo')).join()].join(' | ')), w0 = await ph();
    await p.evaluate(() => { document.querySelector('#main .tf-b').click(); document.querySelectorAll('#main .fold-b').forEach((b) => DP.unfold(b)); }); await p.waitForTimeout(300); const w1 = await ph(); await p.evaluate(() => { document.querySelector('#main h1').setAttribute('data-old', 1); DP.renderSoon(); }); await p.waitForFunction(() => !document.querySelector('#main h1[data-old]')); await p.waitForTimeout(600); const w2 = await ph();
    ok(w0 !== w1 && /^true/.test(w1) && !/false/.test(w1) && w1 === w2, 'late: a phone, drawn again: a table\'s filters and the unfolded cards stay open', [w0, w1, w2]);
    await p.evaluate(() => { location.hash = '#/standings'; }); await up(p, '#main .tbl-wrap.wide'); await p.waitForTimeout(500); const wide = () => p.evaluate(() => [...document.querySelectorAll('#main .tbl-wrap')].map((x) => Math.round(x.scrollLeft)).join());
    await p.evaluate(() => { document.querySelector('#main .tbl-wrap.wide').scrollLeft = 60; }); await p.waitForTimeout(300); const s1 = await wide(); await p.evaluate(() => { document.querySelector('#main h1').setAttribute('data-old', 1); DP.renderSoon(); }); await p.waitForFunction(() => !document.querySelector('#main h1[data-old]')); await p.waitForTimeout(600);
    ok(/60/.test(s1) && s1 === await wide(), 'late: and a wide table stays where it was scrolled to', [s1, await wide()]);
    await p.evaluate(() => { DP.renderSoon(); location.hash = '#/schedule'; }); await p.waitForTimeout(1600); ok(await p.evaluate(() => document.querySelector('#main').style.minHeight === '' && /schedule/.test(location.hash)), 'late: a page opened right after that has its own height'); await p.context().close();
    // the Dashboard without the code that comes later, and Back to it once it is there
    S.rest = false; p = await device({ dp_visitAt: String(Date.now() - 9 * 864e5) }); await p.goto(AT); await up(p); await p.waitForFunction(() => window.dpParts && DP.E && !DP.partDue('rest'), null, { timeout: 9000 }).catch(() => 0);
    const mark = () => p.evaluate(() => { const m = document.querySelector('#main'); const was = !!m.__first; m.__first = 1; return was; }); await mark();
    await p.evaluate(() => { location.hash = '#/standings'; }); await p.waitForSelector('#part-again', { timeout: 25000 }).catch(() => 0); const no = await p.evaluate(() => !!document.querySelector('#part-again')); S.rest = true; await p.click('#part-again').catch(() => 0); await p.waitForFunction(() => /Standings/.test((document.querySelector('#main h1') || {}).textContent || ''), null, { timeout: 25000 }).catch(() => 0); await p.waitForTimeout(500);
    const draws = await p.evaluate(() => document.querySelectorAll('#main .foot').length); await p.goBack(); await up(p); await p.waitForTimeout(600); ok(no && draws === 1 && !(await mark()) && await p.evaluate(() => !!document.querySelector('#main .page-head, #main h1')), 'late: the Dashboard drawn without its later code isn\'t put back as it was once the code is there', [no, draws]); await p.context().close();
  }

  if (run('small')) {
    const p = await device(null, { acceptDownloads: true }); await p.goto(AT + '#/players'); await up(p, '#pl-t tbody tr'); await p.waitForTimeout(400);
    const ic = await (await p.$('#pl-t [data-r=csv] svg')).boundingBox(), dl = p.waitForEvent('download', { timeout: 5000 }).catch(() => null); await p.mouse.click(ic.x + ic.width / 2, ic.y + ic.height / 2); const f = await dl;
    ok(!!f && /^Player,/.test(fs.readFileSync(await f.path(), 'utf8')), 'small: a click on the CSV button\'s icon downloads it');
    const d2 = p.waitForEvent('download', { timeout: 5000 }).catch(() => null); await p.evaluate(() => DP.U.download('x.csv', DP.U.csv([{ n: 'Noah \u00d6stlund', g: 1 }], [{ l: 'Player', k: 'n' }, { l: 'GP', k: 'g' }]))); const f2 = await d2, t2 = f2 ? fs.readFileSync(await f2.path(), 'utf8') : ''; ok(/^\ufeffPlayer,GP\r?\nNoah \u00d6stlund,1/.test(t2) && await p.evaluate((t) => DP.U.parseCSV(t)[0].Player, t2) === 'Noah \u00d6stlund', 'small: a CSV with an accent in it is marked, so Excel reads it right', t2);
    const o = await p.evaluate(() => DP.E.P.map((x) => x.n).filter((x) => /^[A-Z][a-z]+ [A-Z][a-z]*o/.test(x))[0]), acc = o.replace(/o(?!.*o)/, '\u00f6'), cn = [await find(p, o), await find(p, acc), await find(p, acc.toUpperCase())]; ok(/^[1-9]/.test(cn[0]) && cn[0] === cn[1] && cn[0] === cn[2], 'small: a table finds ' + o + ' typed as ' + acc, cn); await find(p, '');
    await p.evaluate(() => { const i = DP.E.P.filter((x) => x.gm === 'ROO')[0]; DP.openPlayer(i.id); }); await p.waitForTimeout(300); await p.evaluate(() => DP.U.toast('Kept')); await p.waitForTimeout(200);
    ok(await p.evaluate(() => { const s = document.querySelector('#say'); return !s.closest('[inert]') && s.textContent === 'Kept' && document.querySelector('#main').closest('[inert]') !== null; }), 'small: a message over an open card is read out, the page behind it isn\'t', await p.evaluate(() => document.querySelector('#say').textContent)); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    await p.evaluate(() => { DP.U.toastLink('Kept', 'See the list', '#/standings'); document.querySelector('#toast a').focus(); }); await p.waitForTimeout(6400); ok(await p.evaluate(() => document.querySelector('#toast').style.display === 'block' && document.activeElement.textContent === 'See the list'), 'small: a message with a link stays while the keyboard is on it');
    ok(await p.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }); const x = document.querySelector('#pl-t [data-r=csv]'); x.focus(); DP.U.copy('x', 'Copied'); return document.activeElement === x; }), 'small: copied the old way (a server without https), the keyboard stays on the button');
    for (const h of ['team/constructor', 'player/constructor', 'team/__proto__', 'constructor']) { await K.go(p, h, 5000); ok(!(await p.evaluate(() => /Something went wrong/.test(document.querySelector('#main').innerText))), 'small: the address #/' + h + ' opens a page'); } await p.context().close();
  }

  if (run('kept')) {
    const src = fs.readdirSync(path.join(ROOT, 'assets/js')).filter((f) => /^(?!fx-|auction|pages-auction).*\.js$/.test(f)).map((f) => fs.readFileSync(path.join(ROOT, 'assets/js', f), 'utf8')).join('\n'), names = {};
    (src.match(/(?:store|S)\.get\('[\w:]+'/g) || []).forEach((x) => { const k = /'(.*)'/.exec(x)[1]; names[/_$/.test(k) ? k + 'ROO' : k] = 1; }); ['dash', 'dash_team', 'mypage', 'setup_prev', 'overrides_v1', 'mockq_M.M', 'went', 'visitAt'].forEach((k) => { names[k] = 1; }); delete names.team; delete names.sign_ROO; delete names.overrides_v1;   // (a plan of signings and an uploaded file, half there: their own pages' business)
    const L = Object.keys(names), shapes = ['null', '5', '{}', '[null,1,{"a":null}]', '{"a":null,"o":5,"h":"x","w":[null,5,{"k":"note","o":5}],"v":1}', '[["a",null],{"h":5,"n":{}}]'];
    const pages = ['home', 'mypage?edit=1', 'settings', 'players', 'compare', 'trade', 'finder', 'offseason?tab=try', 'cap?view=calls', 'mock', 'draft?tab=day', 'radar', 'records', 'team/ROO', 'team?view=strat', 'feed', 'alerts', 'tour', 'matchup?view=try', 'playoffs'];
    const JUNK = K.JUNK, wrong = []; let seen = 0;
    for (const s of shapes) {
      const p = await device(Object.assign({}, ...L.map((k) => ({ ['dp_' + k]: s })), { dp_team: '"ROO"' })); let at = 'the first page'; p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load|net::ERR/.test(m.text())) wrong.push([s, at, m.text().slice(0, 160)]); });
      await p.goto(AT); if (!(await up(p))) { wrong.push([s, 'does not open', p.errs[0]]); await p.context().close(); continue; }
      for (at of pages) { await K.go(p, at, 4000); seen++; const t = await p.evaluate(() => document.querySelector('#main').innerText), j = JUNK.exec(t); if (j || /Something went wrong|could not load/.test(t) || p.errs.length) wrong.push([s, at, p.errs.splice(0)[0] || (j ? t.slice(Math.max(0, j.index - 40), j.index + 30) : t.slice(0, 120))]); }
      await p.context().close();
    }
    errs.length = 0; ok(!wrong.length && seen === shapes.length * pages.length, 'kept: ' + L.length + ' names in ' + shapes.length + ' wrong shapes, ' + pages.length + ' pages each', wrong);
  }
  ok(!errs.length, 'no page errors', errs); await browser.close(); server.close();
  console.log((bad ? '❌ ' : '✅ ') + (n - bad) + '/' + n + ' checks of what the pages stand on passed (' + Math.round((Date.now() - t0) / 1000) + ' s)'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
