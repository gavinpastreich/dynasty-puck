// Team colors (assets/js/pages-colors.js), about 15 seconds:
//   node tools/test/teamcolor_check.js        needs Playwright
// 1. the colors on offer carry white letters, on a phone and a computer; the marks say whose color looks like it today
// 2. a color, a second one, letters: kept on the device, and the answer to copy says exactly them
// 3. the answers of a whole chat put together: first come first served, nobody's color looks like another's, and the lines are the settings file's own
const K = require('./page_kit.js'), fs = require('fs'), path = require('path');
let n = 0, fails = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 600)); } else console.log('ok  ', m); };
(async () => {
  const S = await K.open({ phone: true, team: 'SPG', first: 'team-colors' }), { page, errs, browser } = S, sent = [];
  page.on('request', (r) => { if (/^https?:/.test(r.url()) && r.postData()) sent.push(r.url()); });
  await page.waitForSelector('.tcl-c'); await page.evaluate(() => { window.__t = []; DP.U.copy = (t) => window.__t.push(t); });
  const last = () => page.evaluate(() => window.__t[window.__t.length - 1]), wide = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const C = await page.evaluate(() => { const P = window.PAINT, now = DP.E.teams.map((t) => [t, DP.U.teamColor(t).toLowerCase()]); return [...document.querySelectorAll('.tcl-c')].map((b) => { const c = b.dataset.c, r = b.getBoundingClientRect(), near = now.filter((x) => x[0] !== 'SPG').map((x) => [P.far(c, x[1]), DP.U.teamAbbr(x[0])]).sort((a, b) => a[0] - b[0])[0]; return { c, w: P.contrast('#ffffff', c), h: r.height, name: b.title, mark: b.querySelector('[aria-hidden]') ? b.querySelector('[aria-hidden]').textContent : '', near }; }); });
  ok(C.length > 40 && C.every((x) => /^#[0-9a-f]{6}$/.test(x.c) && x.w >= 4.5 && x.name), C.length + ' colors to pick from, each with a name, white letters readable on all', C.filter((x) => x.w < 4.5));
  ok(C.every((x) => x.h >= 36) && !(await wide()), 'big enough for a thumb, nothing off the side', C.map((x) => x.h).slice(0, 3));
  ok(C.every((x) => (x.near[0] < 5) === !!x.mark && (!x.mark || x.mark === x.near[1])), 'a mark on every color that looks like another team\'s today, and only there', C.filter((x) => (x.near[0] < 5) !== !!x.mark));
  const free = C.filter((x) => x.near[0] > 9 && x.c !== '#101418'), a = free[0].c, b = free[free.length - 1].c, taken = C.find((x) => x.mark).c;
  await page.tap(`[data-c="${a}"]`); await page.tap('[data-slot="c2"]'); await page.tap(`[data-c="${b}"]`); await page.tap('[data-part="mark"]'); await page.fill('#tc-a', 'sp!g9'); await page.evaluate(() => document.querySelector('#tc-a').dispatchEvent(new Event('change')));
  await page.tap('#tc-copy'); const mine = await last();
  ok(mine === `Team color, South Philly Gravy: ${a}, or ${b}, letters ` + await page.inputValue('#tc-a') && /letters SP/.test(mine), 'the answer to copy is what was picked', mine);
  ok(/^The site keeps today's colors until the league has picked\./.test(await page.innerText('.tcl-send p')), 'and that picking alone changes nothing on the site');
  await page.reload(); await page.waitForSelector('.tcl-c'); ok((await page.innerText('#tc-line')) === mine, 'and it is still there after a reload'); await page.evaluate(() => { window.__t = []; DP.U.copy = (t) => window.__t.push(t); });
  await page.tap(`[data-c="${taken}"]`); ok(await page.evaluate(() => /looks like|is close to|today/.test(document.querySelector('.tcl-w').textContent)), 'one that looks like another team\'s says so');
  await page.evaluate(() => { const i = document.querySelector('#tc-own'); i.value = '#ffe066'; i.dispatchEvent(new Event('change')); }); ok(/is light/.test(await page.innerText('.tcl-w')), 'a light one: the letters can\'t be read');
  await page.tap('[data-deep]'); ok(await page.evaluate(() => window.PAINT.contrast('#ffffff', document.querySelector('#tc-own').value) >= 4.5 && !/is light/.test((document.querySelector('.tcl-w') || { textContent: '' }).textContent)), '... and one tap makes it dark enough');
  await page.tap('[data-back]'); ok(await page.evaluate(() => document.querySelector('#tc-line').textContent.includes(DP.U.teamColor('SPG'))), 'back to today\'s color');
  // typed letters are in the answer at the first press of the button (it was drawn again under the finger), and "Back to today's" takes them back too
  await page.tap('[data-part="mark"]'); await page.tap('#tc-a'); await page.keyboard.press('Control+A'); await page.keyboard.type('zap'); await page.tap('#tc-copy'); ok(/letters ZAP$/.test(await last()) && await page.inputValue('#tc-a') === 'ZAP' && await page.evaluate(() => [...document.querySelectorAll('.tcl-h .tbadge, .tcl-bar > span:first-child')].every((e) => e.textContent === 'ZAP')), 'letters typed, one press on "Copy my answer": copied, and shown', await last());
  await page.tap('[data-part="color"]'); await page.tap(`[data-c="${a}"]`); await page.tap('[data-slot="c2"]'); await page.tap(`[data-c="${b}"]`); await page.tap('[data-slot="c"]'); await page.tap(`[data-c="${b}"]`); ok(!/, or/.test(await page.innerText('#tc-line')), 'the second color taken as the first: no second choice that is the same', await page.innerText('#tc-line'));
  await page.focus('[data-back]'); await page.keyboard.press('Enter'); const back = await page.innerText('#tc-line'); ok(await page.evaluate(() => document.activeElement.dataset.part === 'color'), 'the keyboard stays where it was after a button that goes away'); await page.reload(); await page.waitForSelector('.tcl-c'); ok(back === await page.innerText('#tc-line') && !/ZAP/.test(back), 'back to today\'s, letters too: the same after a reload', back); await page.evaluate(() => { window.__t = []; DP.U.copy = (t) => window.__t.push(t); });
  // ---- everybody's answers
  await page.evaluate(() => document.querySelector('#tc-all summary').click()); await page.tap('#tc-ask'); ok(/#\/team-colors\n/.test(await last()), 'a message that asks the league, with the link', await last());
  const R = await page.evaluate(([a, b]) => {
    const E = DP.E, N = DP.U.teamName, T = E.teams, chat = ['[12/27, 8:01 PM] Sam: who changed my color', `Team color, ${N(T[0])}: ${a}, letters AAA`, 'lol ' + N(T[1]) + ' would pick pink', `[8:05 PM] Kim: Team color, ${N(T[1])}: ${a}, or ${b}, letters B2`, `Team color, ${N(T[2])}: #FFD700, letters c`, `Team color, ${N(T[2])}: #ffd700`].join('\n');
    const L = DP.readColors(chat), R = DP.sortColors(L), P = window.PAINT, near = []; T.forEach((t, i) => T.slice(i + 1).forEach((u) => near.push(P.far(R.color[t], R.color[u]))));
    // all fourteen want the same two
    const X = DP.sortColors(T.map((t) => ({ t, c: a, c2: b, a: '' })));
    return { L, T, col: R.color, ab: R.abbr, note: R.note, min: Math.min(...near), ink: T.map((t) => P.contrast('#ffffff', R.color[t])), lines: DP.colorLines(R), X: X.clash.length, gms: DP.meta.gms };
  }, [a, b]);
  ok(R.L.length === 3 && R.L[1].c === a && R.L[1].c2 === b && R.L[1].a === 'B2', 'three answers read out of a chat, the talk around them left alone', R.L);
  ok(R.col[R.T[0]] === a && R.col[R.T[1]] === b && /backup color/.test(R.note[R.T[1]]) && R.ab[R.T[0]] === 'AAA', 'the same color twice: the first to answer has it, the other one gets the backup color', [R.col, R.note]);
  ok(R.min >= 5 && R.ink.every((x) => x >= 4.5), 'all fourteen can be told apart, white letters readable on each', [R.min, R.ink]); ok(R.X > 0, 'fourteen who want the same two: said, not hidden');
  // what people paste: a chat as one long line, other languages, a team's name inside another's, a phone's curly apostrophe, HTML, 5,000 answers
  const Z = await page.evaluate(() => {
    const E = DP.E, U = DP.U, T = E.teams, was = U.teamName, line = (t, c, a, n) => `Team color, ${n || was(t)}: ${c}, letters ${a}`, read = (s) => DP.readColors(s).map((x) => [x.t, x.c, x.c2, x.a].join()), two = [line(T[0], '#111111', 'AAA'), line(T[1], '#222222', 'BBB')], want = [T[0] + ',#111111,,AAA', T[1] + ',#222222,,BBB'].join('|');
    const o = { want, one: read(two.join(' ')).join('|'), cr: read(two.join('\r')).join('|'), tr: read('\u0130'.repeat(40) + ' ' + two[0] + '\n\u0130\u015fte: ' + two[1]).join('|') };
    U.teamName = (t) => (t === T[1] ? was(T[0]) + ' II' : t === T[2] ? "Nobody's (Luck)" : was(t)); o.inside = read(line(T[1], '#222222', 'BBB', was(T[0]) + ' II') + '\n' + line(T[2], '#333333', 'CC', 'nobody\u2019s (luck)')); U.teamName = was;
    const big = Array.from({ length: 5000 }, (_, i) => line(T[i % T.length], '#1c8271', 'AAA')).join('\n'), t0 = performance.now(); o.big = DP.readColors(big).length; o.ms = Math.round(performance.now() - t0);
    const box = document.querySelector('#tc-in'); box.value = two[0] + ' <img src=x onerror="window.__x=1">\n<script>window.__x=1</scr' + 'ipt>'; box.dispatchEvent(new Event('input')); o.html = !!document.querySelector('#tc-out img, #tc-out script') || !!window.__x; o.n = document.querySelector('#tc-out').textContent.slice(0, 8);
    return Object.assign(o, { T });
  });
  ok(Z.one === Z.want && Z.cr === Z.want && Z.tr === Z.want, 'a chat pasted as one line, and in another language: each team its own answer', Z);
  ok(Z.inside.join('|') === `${Z.T[1]},#222222,,BBB|${Z.T[2]},#333333,,CC`, 'a team\'s name inside another\'s, a curly apostrophe: the right team, once', Z.inside);
  ok(Z.big === Z.T.length && Z.ms < 150, '5,000 answers in a moment', Z.ms); ok(!Z.html && Z.n === '1 of ' + Z.T.length + ' '.repeat(Z.n.length - 5 - String(Z.T.length).length), 'HTML in it is only text', Z);
  // what an older page or a broken copy could have left on the device
  for (const v of ['{"SPG":{"c":"blue","c2":7,"a":{}}}', '{"SPG":{"c":["#112233"],"b":5}}', '{"SPG":"#112233"}', '["#112233"]', '"x"', 'null']) { await page.evaluate((v) => { localStorage.setItem('dp_teamcolor', v); localStorage.setItem('dp_look', '{"scheme":"team"}'); }, v); await page.reload(); await page.waitForSelector('.tcl-c').catch(() => {}); ok(await page.evaluate(() => { const l = document.querySelector('#tc-line'); return !!l && l.textContent.includes(DP.U.teamColor('SPG').toLowerCase() + ', letters SPG'); }), 'kept on the device: ' + v + ' reads as nothing picked'); }
  await page.evaluate(() => { localStorage.removeItem('dp_teamcolor'); localStorage.removeItem('dp_look'); window.__t = []; DP.U.copy = (t) => window.__t.push(t); document.querySelector('#tc-all').open = true; });
  const J = JSON.parse('{' + R.lines + '}').teams, cfg = fs.readFileSync(path.join(__dirname, '../../config/league.json'), 'utf8'), old = JSON.parse(cfg).teams;
  ok(J.length === old.length && J.every((x, i) => x.code === old[i].code && x.name === old[i].name && Object.keys(x).join() === 'code,name,color,abbr' && x.color === R.col[x.code]), 'the lines for the settings file: the same teams in the same order', J[0]);
  const at = cfg.indexOf('"teams": [\n'), swapped = cfg.slice(0, at) + R.lines + cfg.slice(cfg.indexOf('\n  ]', at) + 4); ok(at > 0 && JSON.parse(swapped).teams[1].abbr === 'B2' && Object.keys(JSON.parse(swapped)).join() === Object.keys(JSON.parse(cfg)).join(), 'put in the place of the old block, the file still reads');
  await page.fill('#tc-in', mine); await page.waitForSelector('#tc-json'); ok(/^1 of \d+ teams answered/.test(await page.innerText('#tc-out')) && /They keep today's color, or get a free one/.test(await page.innerText('#tc-out')) && !(await wide()), 'pasted on the page: who answered and who hasn\'t');
  await page.setViewportSize({ width: 1360, height: 900 }); ok(!(await wide()), 'and on a computer'); ok(!sent.length, 'nothing was sent anywhere', sent); ok(!errs.length, 'no page errors', errs);
  await browser.close(); console.log(`${fails ? '✗' : '✓'} ${n - fails}/${n} team color checks passed`); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.stack); process.exit(1); });
