// The Settings page (assets/js/pages-settings.js), the way back after a removal (U.undo) and the look before the first paint:
//   choices   each choice acts at once, is there after a reload, and the places that offered it before show the same
//   code      (with the preview at /staging/, which starts from the live site's choices) the code and the file carry every allowed key and bring it back exactly; a code that was cut, changed or made up
//             is refused, and nothing outside the list gets in or out (sign-ins, the auction room's plan, unknown keys, HTML)
//   contrast  the accent in each of the 14 teams' colors, both themes, measured on the page's own colors
//   undo      a watched player, a favorite, a My Page widget, a saved plan, resets: gone, then back exactly (button, Ctrl+Z, keyboard)
//   wide      no page scrolls sideways at 390 px with the largest text and roomy rows
//   node tools/test/settings_check.js [parts]          (about 45 s; exit 1 on a finding; --shots=DIR keeps pictures)
'use strict';
const crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path'), K = require('./page_kit.js');
const parts = process.argv.slice(2).filter((a) => !/^--/.test(a)), run = (p) => !parts.length || parts.includes(p);
let bad = 0, good = 0; const ok = (c, what) => { if (c) good++; else { bad++; console.log('  ✗ ' + what); } };
// a setup with something under every key of the list, in the shape the pages save
const FULL = (P) => ({ team: 'CGN', startPage: 'live', favs: ['radar', { h: 'feed?view=moves', n: 'Büchel\'s <b> "moves"' }, 'cap'], tabs: ['live', 'radar', { h: 'players?tv=pl-t~s.DV.1~f.Pos.G&view=proj', n: 'Goalies' }, 'fa'], dash: { o: ['board', 'week', 'tiles', 'news', 'since', 'activity'], h: ['activity'] }, navOpen: { trades: true }, menu: { hide: ['finder', 'h:prospects', 'x:guide'], order: ['league', 'home'] }, theme: 'light', look: { scheme: 'ice', text: 'l', rows: 'c', calm: 1, accent: 'team' },
  quick: 'page', cardLook: 'own', cardOwn: { v: 1, top: 'slim', rows: 't', lines: false, parts: ['dv', 'next', 'mine', 'btns'] }, quickEnter: true, liveOff: true, zone: 'own', mypage: { v: 1, w: [{ k: 'matchup', s: 2, o: {} }, { k: 'note', s: 1, o: { text: 'Ask about Büchel & <b>his</b> "deal"\nžluťoučký 🏒' } }] },
  watch: { [P.nhl]: { d: '2026-12-01', n: 'Someone O\'Neil', dv: 12.3 }, n8480000: { s: 55.5, r: 12, d: '2026-11-20', n: 'A Prospect' } }, cmp: [P.nhl, P.fa],
  notes: { [P.nhl]: { g: 'keep', t: 'Not for less than two firsts', d: '2026-12-01', n: 'Someone O\'Neil' }, [P.fa]: { g: 'want', d: '2026-12-02', n: 'A Free Agent' } },
  folds: ['player|Trade market'],
  deals: [{ a: 'p:x1>SPG|c:2:SPG>ROO', t: 'ROO,SPG', o: 'ROO,SPG', d: '2026-12-01', m: 'ROO', v: 1.25 }],
  tcols: { 'players|pl-t': { o: [], h: ['WAR', 'pos'], s: [] }, 'fa|fa-t': { o: ['WAR', 'pos'], h: [], s: [] } }, tviews: { 'players|pl-t': [{ q: { view: 'proj' }, v: 'proj', c: { o: [], h: ['gp'], s: [] }, s: 'DV', d: 1, t: 'li', f: { Pos: 'D' }, id: 'abc1', n: 'Büchel & D <b>' }] },
  mycats: { CGN: ['PIM', 'Hit'] }, sign_CGN: { adds: [{ id: P.fa, sal: 2.5, kind: 'fa' }], drops: [P.nhl] }, plan_CGN: { _s: '2027-28', [P.nhl]: { dec: { 1: 3 } }, [P.fa]: { elc: 2 } }, mockq_CGN: ['c:landondupont', 'n8480000'],
  draftday_2027: { y: 2027, o: P.gms.map((t, i) => Object.assign({ r: 1, f: t, t: i === 2 ? P.gms[0] : t }, i === 2 ? { h: 1 } : {}, i === 1 ? { x: 1 } : {}, i ? {} : { p: { k: 'c:landondupont', n: 'Landon "L." DuPont', g: 'D', m: 'Michigan (NCAA)', v: 9.5 } })), on: '2027-06-20', lim: 3 }, 'dealkeep:CGN': ['p:' + P.nhl, 'k:2027-1-CGN'], finder_give: P.nhl, finder_get: P.fa, tradeWith: P.gms[1], radarShow: 'fa' });
const SECRET = { aur_conn: { url: 'https://x', token: 'SECRET-1' }, aur_plan_1: { max: 'SECRET-2' }, fxnet: { token: 'SECRET-3' }, overrides: { players: 'SECRET-4' }, jump: ['player:SECRET-5'], alertTeam: 'SECRET-6', setup_prev: { was: { team: 'SECRET-7' } } };

(async () => {
  const t0 = Date.now(), browser = await K.chromium.launch(), errs = [];
  const put = (page, o) => page.evaluate((x) => Object.keys(x).forEach((k) => localStorage.setItem('dp_' + k, JSON.stringify(x[k]))), o);
  const kept = (page) => page.evaluate(() => { const o = {}; Object.keys(localStorage).forEach((k) => { o[k.slice(3)] = JSON.parse(localStorage.getItem(k)); }); return o; });
  // a reload of a file:// page often gets a new process: what was just stored needs a moment to arrive there
  const again = async (page) => { await page.waitForTimeout(200); await page.reload(); await page.waitForFunction(() => window.DP && DP.E && document.querySelector('#main .foot'), null, { timeout: 20000 }); };
  const same = (a, b) => { const s = (v) => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, k) => { o[k] = x[k]; return o; }, {}) : x)); return s(a) === s(b); };
  const ids = (page) => page.evaluate(() => ({ nhl: DP.E.rosters.CGN.filter((p) => p.r && p.ct !== 'MNR')[0].id, fa: DP.E.P.filter((p) => !p.gm && p.r)[0].id, gms: DP.E.teams }));
  const asks = [];
  // (the kit's own `team` would be set again at such a reload, because sessionStorage doesn't move along)
  const S = await K.open({ browser, first: 'settings' }), page = S.page; await put(page, { team: 'ROO' }); await again(page);

  if (run('choices')) {
    const look = () => page.evaluate(() => { const c = getComputedStyle(document.documentElement), d = document.querySelector('.set-ex td'); return { th: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor, fs: parseFloat(c.fontSize), acc: c.getPropertyValue('--accent').trim(), pad: parseFloat(getComputedStyle(d).paddingTop), anim: getComputedStyle(document.querySelector('.livebtn .dot')).transitionDuration, on: [...document.querySelectorAll('[data-set][aria-pressed="true"]')].map((b) => b.dataset.set + '=' + b.dataset.v).join(' ') }; });
    const press = (k, v) => page.click('[data-set="' + k + '"][data-v="' + v + '"]');
    const was = await look();
    ok(await page.evaluate(() => { const o = [...document.querySelectorAll('#main option')].map((x) => x.value); return o.includes('trade') && o.includes('auction-room') && !o.includes('styleguide') && !o.includes('try-cards'); }), 'the pages to choose from: all but the two that are in no menu');
    ok(was.th === 'dark' && was.fs === 16 && was.pad === 6 && was.on === 'zone= theme=dark scheme= accent= page= menu= gb= text= rows= pics=', 'a fresh device is dark, normal text, normal rows, site orange: ' + JSON.stringify(was));
    await press('theme', 'light'); await press('text', 'xl'); await press('rows', 'c'); await press('accent', 'team'); await page.click('label:has(#set-calm)');
    const now = await look(), tint = await page.evaluate(() => DP.tint(DP.U.teamColor('ROO')).l);
    ok(now.th === 'light' && now.bg !== was.bg && now.fs === 20 && now.pad === 3 && now.acc === tint && now.acc !== was.acc, 'light, larger, compact and the team color act at once: ' + JSON.stringify(now));
    ok(await page.evaluate(() => document.activeElement && document.activeElement.id === 'set-calm'), 'the keyboard stays on the control that was used');
    // before the first paint: at the first element of the body the look is already there
    await page.addInitScript(() => { const o = new MutationObserver(() => { if (document.body && !window.__first) { const c = document.documentElement; window.__first = c.dataset.theme + ' ' + c.dataset.text + ' ' + c.dataset.rows + ' ' + c.style.getPropertyValue('--accent'); o.disconnect(); } }); o.observe(document, { childList: true, subtree: true }); });
    await again(page);
    ok(await page.evaluate(() => window.__first) === 'light xl c ' + tint, 'the look is set before anything is drawn: ' + await page.evaluate(() => window.__first));
    ok(same(await look(), now), 'the look is the same after a reload');
    ok(await page.evaluate(() => document.querySelector('meta[name=theme-color]').content) === '#f6f8fa', 'the phone\'s status bar follows the theme');
    // good and bad: blue for green, everywhere the color is used and in the texts that name it, readable on both themes
    const good = () => page.evaluate(() => { const c = getComputedStyle(document.querySelector('.set-l .good')).color, w = DP.U.hue('Green'), b = getComputedStyle(document.querySelector('.card')).backgroundColor, h = (x) => '#' + x.match(/\d+/g).slice(0, 3).map((v) => ('0' + (+v).toString(16)).slice(-2)).join(''); return { c, w, n: DP.contrast(h(c), h(b)) }; });
    const g0 = await good(); await press('gb', 'b'); const g1 = await good(), txt = await page.evaluate(() => document.querySelector('#main').textContent);
    ok(g0.w === 'Green' && g1.w === 'Blue' && g0.c !== g1.c && g1.n >= 4.5 && /Blue, red and yellow, the categories/.test(txt), 'good can be blue in place of green, light theme: ' + JSON.stringify([g0, g1]));
    // the color schemes: twelve, each shown in its own colors; one acts at once, on the phone's status bar too, with the team color made readable on it, and is there before the first paint
    { const sch = () => page.evaluate(() => { const R = document.documentElement, c = getComputedStyle(R); return { k: R.dataset.scheme || '', bg: c.getPropertyValue('--bg').trim(), bar: document.querySelector('meta[name=theme-color]').content, on: [...document.querySelectorAll('.sch[aria-pressed="true"]')].map((x) => x.textContent).join() }; }), s0 = await sch();
      ok(await page.evaluate(() => { const b = [...document.querySelectorAll('.sch-p')].map((x) => getComputedStyle(x).backgroundColor + getComputedStyle(x.lastChild).backgroundColor), c = [...document.querySelectorAll('.sch-c')].map((x) => { const s = getComputedStyle(x.children[1]); return s.backgroundColor + s.boxShadow; }); return b.length === 16 && new Set(b.slice(0, 12)).size === 12 && c.length === 4 && new Set(c).size === 4; }) && s0.k === '' && s0.on === 'Puck', 'twelve color schemes and four that are easier to tell apart, each in its own colors: ' + JSON.stringify(s0));
      await press('scheme', 'midnight'); const s1 = await sch(), acc = await page.evaluate(() => { const c = getComputedStyle(document.documentElement), a = c.getPropertyValue('--accent').trim(); return [a === DP.tint(DP.U.teamColor('ROO')).l, ...['--bg', '--card', '--card2'].map((v) => DP.contrast(a, c.getPropertyValue(v).trim()) >= 4.5)].every(Boolean); });
      ok(s1.k === 'midnight' && s1.on === 'Midnight' && s1.bg !== s0.bg && s1.bar === s1.bg && acc, 'a scheme acts at once, with the team color readable on it: ' + JSON.stringify(s1));
      ok(await page.evaluate(() => [...document.querySelectorAll('.sch-p')].map((x) => getComputedStyle(x).backgroundColor).filter((c, i, a) => a.indexOf(c) === i).length > 9), 'the others are still shown in their own colors');
      await again(page); ok(same(await sch(), s1), 'the scheme is the same after a reload: ' + JSON.stringify(await sch()));
      await page.emulateMedia({ media: 'print' }); const pr = await page.evaluate(() => { window.dispatchEvent(new Event('beforeprint')); const a = document.documentElement.dataset.scheme || 'none'; window.dispatchEvent(new Event('afterprint')); return a + ' ' + document.documentElement.dataset.scheme; }); await page.emulateMedia({ media: null }); ok(pr === 'none midnight', 'paper is white in every scheme: ' + pr);
      // the four that are easier to tell apart: good and bad are others, and the texts say so; on paper too
      for (const [k, w] of [['rg', 'Blue orange pale yellow'], ['by', 'Teal red yellow'], ['any', 'Blue orange yellow'], ['high', 'Green red yellow']]) { await press('scheme', k); const x = await page.evaluate(() => [DP.U.hue('Green red yellow'), document.querySelectorAll('[data-set="gb"]').length, getComputedStyle(document.documentElement).getPropertyValue('--good').trim()]); ok(x[0] === w && x[1] === 0 && x[2] !== '#14692f', k + ': its own colors for good and bad, by their names: ' + JSON.stringify(x)); }
      await page.emulateMedia({ media: 'print' }); ok(await page.evaluate(() => { window.dispatchEvent(new Event('beforeprint')); const a = document.documentElement.dataset.scheme; window.dispatchEvent(new Event('afterprint')); return a; }) === 'high', 'on paper they stay'); await page.emulateMedia({ media: null });
      await press('scheme', ''); ok(same(await sch(), s0), 'and back to the site\'s own');
      // the many more, in groups: each tile in its own colors; one with a menu in color is there after a reload, before the first paint; the team's accent makes way and can come back
      const group = (g) => page.evaluate((k) => { document.querySelector('[data-schg="' + k + '"]').click(); const t = [...document.querySelectorAll('#set-scheme .sch-p')], c = t.map((x) => { const s = getComputedStyle(x); return ['--bg', '--card', '--accent', '--m-bg'].map((v) => s.getPropertyValue(v).trim()).join(); }); return [t.length, new Set(c).size, document.activeElement.dataset.schg === k]; }, g);
      const n = {}; for (const g of ['menu', 'ice', 'nhl']) n[g] = await group(g); ok(n.menu[0] === 24 && n.ice[0] === 18 && n.nhl[0] === 32 && ['menu', 'ice', 'nhl'].every((g) => n[g][1] === n[g][0] && n[g][2]), 'three groups with many more, in their own colors: ' + JSON.stringify(n));
      const seen = () => page.evaluate(async () => { await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const c = getComputedStyle(document.documentElement), m = getComputedStyle(document.querySelector('header.top')).backgroundColor; return [document.documentElement.dataset.scheme || '', document.documentElement.dataset.menu || '', ...['--bg', '--accent', '--m-bg'].map((v) => c.getPropertyValue(v).trim()), m, (JSON.parse(localStorage.getItem('dp_look')) || {}).accent || ''].join(' '); });
      const w0 = await seen(); await press('scheme', 'det'); const w1 = await seen(); ok(/^det 1 /.test(w1) && w1 !== w0 && / $/.test(w1), 'a club: its page, its accent and its menu: ' + w1);
      await again(page); ok(await seen() === w1 && await page.evaluate(() => document.querySelector('[data-schg="nhl"]').getAttribute('aria-pressed')) === 'true', 'the same after a reload, with its group open: ' + w1 + ' -> ' + await seen());
      ok(await page.evaluate(async () => { const r = await DP.readSetup(await DP.setupCode(DP.setupNow())); return r.ok.look.scheme; }) === 'det', 'it goes along to another device');
      await page.click('#sch-any'); const w2 = await seen(); ok(!/^det /.test(w2), 'Surprise me: another one: ' + w2); await page.click('.toast button'); ok(await seen() === w1, 'and back with Undo');
      await press('gb', 'b'); ok(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--good').trim()) === '#0069a8', 'the blue "good" counts there too'); await press('gb', '');
      await group(''); await press('scheme', ''); await page.evaluate(() => { const L = JSON.parse(localStorage.getItem('dp_look')); L.accent = 'team'; localStorage.setItem('dp_look', JSON.stringify(L)); }); await again(page); ok(await seen() === w0, 'and back to the site\'s own again');
      // colors of one's own: seen while they are being picked, kept afterwards, readable whatever they are, off on paper and with another scheme
      await page.click('#set-own summary'); const v = (n) => page.evaluate((n) => getComputedStyle(document.querySelector(n[0] === 'm' ? 'nav.side' : 'main')).getPropertyValue('--' + n.replace(/^m-/, '')).trim(), n), own = (k, c, done) => page.evaluate(([k, c, done]) => { const i = document.querySelector('[data-own="' + k + '"]'); i.value = c; i.dispatchEvent(new Event('input', { bubbles: true })); if (done) i.dispatchEvent(new Event('change', { bubbles: true })); }, [k, c, done]);
      const b0 = await v('bg'); await own('page', '#d8ecd0'); const b1 = await v('bg'), k1 = await page.evaluate(() => (JSON.parse(localStorage.getItem('dp_look')) || {}).page); ok(b1 !== b0 && !k1, 'a page color shows while it is being picked, and isn\'t kept yet: ' + b1);
      await own('page', '#d8ecd0', true); await own('menu', '#2f4f2f', true); await own('accent', '#b03060', true); const o1 = await page.evaluate(() => { const L = JSON.parse(localStorage.getItem('dp_look')); return [L.page, L.menu, L.accent, document.documentElement.dataset.menu, [...document.querySelectorAll('.cpick.on input')].map((x) => x.dataset.own).join(), document.activeElement.dataset.own].join(' '); }), b2 = await v('bg'), m2 = await v('m-bg'), a2 = await v('accent');
      ok(o1 === '#d8ecd0 #2f4f2f #b03060 1 accent,page,menu accent' && b2 === b1 && m2 === '#2f4f2f' && m2 !== b2, 'page, menu and accent of one\'s own: ' + JSON.stringify([o1, b2, m2, a2]));
      await again(page); ok(await v('bg') === b2 && await v('m-bg') === m2 && await v('accent') === a2 && await page.evaluate(() => document.querySelector('#set-own details').open), 'the same after a reload');
      await page.emulateMedia({ media: 'print' }); ok((await page.evaluate(() => { window.dispatchEvent(new Event('beforeprint')); const a = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(); window.dispatchEvent(new Event('afterprint')); return a; })) === '#f6f8fa' && await v('bg') === b2, 'paper is white'); await page.emulateMedia({ media: null });
      const low = await page.evaluate(() => { const C = ['#000000', '#ffffff', '#808080', '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#00ffff', '#ff00ff', '#7f3f00', '#3f7f7f', '#c0c0c0', '#663399', '#b8860b', '#ff69b4', '#556b2f'], P = window.PAINT; let min = [99, ''], n = 0; ['', 'bw', 'ice', 'rg', 'high'].forEach((k) => C.forEach((c, i) => { const m = i % 4 === 3 ? 's' : C[(i * 5 + 3) % C.length], X = DP.paint({ scheme: k, page: c, menu: m, accent: C[(i * 7 + 1) % C.length] }); ['d', 'l'].forEach((t) => ['--', '--m-'].forEach((p) => { const G = ['bg', 'card', 'card2'].map((g) => X[t][p + g]); P.TEXT.concat(P.MEAN, 'accent').forEach((w) => G.forEach((g) => { const r = P.contrast(X[t][p + w], g); n++; if (r < min[0]) min = [r, [k, c, m, t, p + w, g].join(' ')]; })); const r = P.contrast(X[t][p + 'on-accent'], X[t][p + 'accent']); if (r < min[0]) min = [r, [k, c, t, p + 'on-accent'].join(' ')]; })); })); return [min[0].toFixed(2), min[1], n]; });
      ok(+low[0] >= 4.5, 'whatever somebody picks, every word can be read, on the page and in the menu: ' + JSON.stringify(low));
      const c1 = await page.evaluate(async () => { const r = await DP.readSetup(await DP.setupCode(DP.setupNow())), j = await DP.readSetup(await DP.setupCode({ look: { page: 'url(x)', menu: '#12', accent: 'red;}', scheme: 'nope', text: 'l' } })); return [r.ok.look.page, r.ok.look.menu, r.ok.look.accent, JSON.stringify(j.ok.look)]; }); ok(c1.slice(0, 3).join() === '#d8ecd0,#2f4f2f,#b03060' && c1[3] === '{"text":"l"}', 'they go along in the setup code, and nothing that isn\'t a color does: ' + JSON.stringify(c1));
      // "good" in blue, with a page of one's own: at once, on the way back too, and with a ready-made look
      { const g = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--good').trim()), hue = (h) => { const x = h.slice(1).match(/../g).map((y) => parseInt(y, 16)); return x[2] > x[1] ? 'blue' : 'green'; }, L = [], keep = await page.evaluate(() => localStorage.getItem('dp_look'));
        for (const k of ['', 'eggplant']) { await page.evaluate((k) => { const L = JSON.parse(localStorage.getItem('dp_look')); L.scheme = k; L.page = '#203040'; delete L.gb; localStorage.setItem('dp_look', JSON.stringify(L)); DP.applyLook(); DP.render(); }, k); await page.waitForSelector('[data-set=gb]'); for (const v of ['b', '', 'b', '']) { await press('gb', v); L.push(hue(await g())); } }
        ok(L.join() === 'blue,green,blue,green,blue,green,blue,green', '"good" in blue, with a page color of one\'s own: ' + L.join()); await page.evaluate((k) => localStorage.setItem('dp_look', k), keep); await again(page); await page.evaluate(() => { document.querySelector('#set-own details').open = true; }); }
      await press('scheme', 'pine'); const t1 = await page.evaluate(() => { const L = JSON.parse(localStorage.getItem('dp_look')); return [L.page, L.menu, L.accent, L.scheme, document.documentElement.dataset.menu].join(); }); await page.click('.toast button'); ok(t1 === ',,,pine,' && await v('bg') === b2 && await v('m-bg') === m2, 'choosing a scheme takes them off, and Undo brings them back: ' + t1);
      await press('scheme', ''); await page.evaluate(() => { document.querySelector('#set-own details').open = true; }); await press('menu', 's'); const m3 = await v('m-bg'); await press('scheme', 'royal'); ok(m3 !== await v('m-bg') && await v('m-bg') !== await v('bg'), 'a menu "in color" follows the scheme'); await press('menu', ''); await press('scheme', ''); await press('accent', 'team'); ok(same(await sch(), s0), 'and back again'); }
    // pictures of players: photos, initials (nothing is fetched), or names only in lists; the example under it shows which
    const pics = () => page.evaluate(() => { const c = document.querySelector('.set-ex'), p = DP.E.rosters.ROO.filter((q) => q.nhl)[0]; return [c.querySelectorAll('.av').length, /<img/.test(DP.headshot(p)), DP.headshot(p, 24) === ''].join(); });
    const p0 = await pics(); await press('pics', 'i'); const p1 = await pics(); await press('pics', 'n'); const p2 = await pics(); await again(page); const p3 = await pics(); await press('pics', '');
    ok(p0 === '3,true,false' && p1 === '3,false,false' && p2 === '0,false,true' && p3 === p2 && await pics() === p0, 'player pictures: photos, initials, names only: ' + JSON.stringify([p0, p1, p2, p3]));
    await press('theme', 'dark'); let g2 = await good(); for (let k = 0; k < 20 && g2.n < 4.5; k++) { await page.waitForTimeout(100); g2 = await good(); }   // (Safari's engine fades the card's color a moment longer)
    ok(g2.c !== g1.c && g2.n >= 4.5, 'and in the dark theme: ' + JSON.stringify(g2));
    await again(page); ok(same(await good(), g2), 'and after a reload'); await press('gb', ''); ok((await good()).w === 'Green', 'and back'); await press('theme', 'light');
    await page.click('#themebtn'); ok((await look()).th === 'dark' && /theme=dark/.test((await look()).on), 'the button in the header and the Settings page say the same');
    await press('theme', 'auto'); await page.emulateMedia({ colorScheme: 'light' }); await page.waitForTimeout(60); ok((await look()).th === 'light', 'same as the device: light when the device is');
    await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForTimeout(60); ok((await look()).th === 'dark' && /theme=auto/.test((await look()).on), 'same as the device: dark when the device is');
    await page.selectOption('#set-team', 'CGN'); ok(await page.evaluate(() => DP.state.team === 'CGN' && document.querySelector('#teambtn').textContent.includes(DP.U.teamName('CGN')) && getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() === DP.tint(DP.U.teamColor('CGN')).d), 'another team: the header and the accent follow');
    await page.selectOption('#set-team', ''); ok(await page.evaluate(() => DP.state.team === null && !document.documentElement.style.getPropertyValue('--accent') && document.querySelector('[data-set="accent"][data-v="team"]').disabled) && (await look()).acc === was.acc, 'just browsing: site orange, and the team color waits for a team'); await page.selectOption('#set-team', 'CGN');
    // the places that offered a choice before
    await page.selectOption('[data-bar="1"]', 'radar'); await page.selectOption('#set-start', 'mypage'); await page.selectOption('#set-fav', 'cap'); await page.selectOption('[data-qset="mode"]', 'page'); await page.uncheck('#set-live', { force: true });
    ok(await page.evaluate(() => document.querySelector('#nav .fav.on').dataset.fav === 'cap' && /#\/radar/.test(document.querySelector('#tabbar').innerHTML) && DP.live.state === 'off' && DP.quickMode() === 'page'), 'favorites, tabs, live rosters and names act at once');
    await page.selectOption('[data-bar="0"]', 'radar'); ok(same(await page.evaluate(() => DP.tabRoutes()), ['radar', 'home', 'live', 'trade']), 'a page that has a tab already changes places');
    await K.go(page, 'mypage'); ok(await page.evaluate(() => document.querySelector('#mp-start').checked && document.querySelector('[data-tab="0"]').value === 'radar' && document.querySelector('[data-favpick="cap"]').checked && document.querySelector('.mp-cust [data-qset="mode"]').value === 'page'), 'My Page shows the same start page, tabs, favorites and tap');
    await page.evaluate(() => { location.hash = ''; history.replaceState(null, '', location.pathname); }); await again(page); ok(await page.evaluate(() => DP._navCur) === 'mypage', 'the site opens on the chosen page');
    // the picture of the tabs, with something waiting for the team: the number stays on the real tab
    await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => { DP.needBadge = () => '<span class="tab-n"><span aria-hidden="true">1</span><span class="sr-only">1 thing to look at: </span></span>'; DP.setTabs(['home', 'team', 'live', 'trade']); }); await K.go(page, 'rules'); await K.go(page, 'settings');
    ok(same(await page.evaluate(() => [document.querySelectorAll('#tabbar .tab-n').length, document.querySelectorAll('.set-bar > span').length, document.querySelectorAll('#main .tab-n').length]), [1, 5, 0]), 'no number lands on the page from the picture of the tabs'); await page.setViewportSize({ width: 1360, height: 900 });
    // league times
    await K.go(page, 'settings'); const tz = await browser.newContext({ timezoneId: 'America/Los_Angeles' }), pv = await tz.newPage(); await tz.route(/^https?:/, (r) => r.abort()); await pv.goto(K.URL0 + '#/settings'); await pv.waitForFunction(() => window.DP && DP.E && document.querySelector('#main .foot'));
    const lock = () => pv.evaluate(() => [DP.lockText(13), DP.E.deadlineText()].join(' | ')); const et = await lock(); await pv.click('[data-set="zone"][data-v="own"]'); const own = await lock();
    ok(/2:00 PM ET/.test(et) && /11:59 PM ET$/.test(et) && /11:00 AM PST/.test(own) && /8:59 PM PST$/.test(own), 'locks and the deadline in Eastern time, or in the reader\'s: ' + et + ' / ' + own); await tz.close();
    // back to normal, and undone
    const full = await kept(page); await page.click('[data-reset="you look how"]'); const z = await kept(page); delete z.setup_prev; delete z.paint;
    const after = (await look()).on; ok(['theme', 'look', 'tabs', 'favs', 'startPage', 'quick', 'liveOff'].every((k) => z[k] === undefined) && z.team === 'CGN' && after === was.on, 'back to normal takes every choice, not the team: ' + JSON.stringify(z) + ' · ' + after);
    await page.click('#undo'); const f2 = await kept(page); delete full.paint; delete f2.paint; ok(same(full, f2), 'undo brings every choice back'); ok(!f2.setup_prev, 'and nothing is left of the undo');
    ok(!S.errs.length, 'no errors: ' + S.errs.splice(0).slice(0, 2));
  }

  if (run('contrast')) {
    const C = await page.evaluate(() => {
      const me = DP.state.team, out = [], R = document.documentElement, v = (n) => getComputedStyle(R).getPropertyValue(n).trim(), mix = (a, b, p) => '#' + [1, 3, 5].map((i) => ('0' + Math.round(parseInt(a.substr(i, 2), 16) * p + parseInt(b.substr(i, 2), 16) * (1 - p)).toString(16)).slice(-2)).join('');
      const hue = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16) / 255), M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m; return !d ? 0 : 60 * (M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4); };
      ['dark', 'light'].forEach((th) => { R.dataset.theme = th; [null].concat(DP.meta.gms.map((g) => g.code)).forEach((t) => {
        ['--accent', '--on-accent'].forEach((k) => R.style.removeProperty(k)); if (t) { DP.state.team = t; const X = DP.paint({ accent: 'team' })[th[0]]; Object.keys(X).forEach((k) => R.style.setProperty(k, X[k])); } const a = v('--accent');
        const g = ['--bg', '--card', '--card2'].map(v), c = DP.contrast, mine = g.map((x) => mix(a, x, 0.09)), on = g.map((x) => mix(a, x, 0.17));
        out.push({ th, t, a, text: Math.min(...g.map((x) => c(a, x))), btn: c(a, v('--on-accent')), on: Math.min(...on.map((x) => c(v('--ink'), x))), mine: Math.min(...mine.flatMap((x) => ['--ink', '--ink2', '--muted', '--link', '--good', '--bad'].map((k) => c(v(k), x)))),
          keep: ['--good', '--bad', '--warn', '--link', '--s1', '--s2', '--ct-bid'].map(v).join(), dh: t ? Math.abs(((hue(a) - hue(DP.U.teamColor(t)) + 540) % 360) - 180) : 0 }); }); });
      DP.state.team = me; ['--accent', '--on-accent'].forEach((k) => R.style.removeProperty(k)); window.dpLook(); return out;
    });
    const base = {}; C.filter((x) => !x.t).forEach((x) => { base[x.th] = x; });
    C.forEach((x) => { const w = x.th + ' ' + (x.t || 'site orange') + ' ' + x.a + ': ';
      if (x.t) { ok(x.text >= 4.5, w + 'as text ' + x.text.toFixed(2)); ok(x.btn >= 4.5, w + 'main button ' + x.btn.toFixed(2)); ok(x.on >= 4.5, w + 'selected ' + x.on.toFixed(2)); ok(x.keep === base[x.th].keep, w + 'another color changed with it'); ok(x.dh < 14, w + 'not the team\'s hue any more, off by ' + x.dh.toFixed(0) + '°'); ok(x.mine >= Math.min(4.5, base[x.th].mine - 0.15), w + 'text in a row of your team ' + x.mine.toFixed(2) + ' (site orange: ' + base[x.th].mine.toFixed(2) + ')'); } });
    const w = C.filter((x) => x.t); console.log('  contrast, 14 teams x 2 themes, lowest: text ' + Math.min(...w.map((x) => x.text)).toFixed(2) + ', main button ' + Math.min(...w.map((x) => x.btn)).toFixed(2) + ', selected ' + Math.min(...w.map((x) => x.on)).toFixed(2) + ', your team\'s rows ' + Math.min(...w.map((x) => x.mine)).toFixed(2) + ' (site orange ' + Math.min(base.dark.mine, base.light.mine).toFixed(2) + ')');
  }

  if (run('code')) {
    const P = await ids(page), F = FULL(P); await page.evaluate(() => localStorage.clear()); await put(page, Object.assign({}, F, SECRET));
    const G = await page.evaluate(async () => { const o = DP.setupNow(), code = await DP.setupCode(o), CS = window.CompressionStream; window.CompressionStream = undefined; const plain = await DP.setupCode(o); window.CompressionStream = CS; return { o, code, plain, a: await DP.readSetup(code), b: await DP.readSetup('look: https://x.y/#/settings?c=' + plain + '\n'), listed: DP.SETUP.map((s) => String(s.k)) }; });
    ok(same(G.o, F), 'every key of the list goes with it: missing or changed ' + Object.keys(F).filter((k) => !same(G.o[k], F[k])));
    ok(G.listed.every((k) => Object.keys(F).some((f) => (k[0] === '/' ? new RegExp(k.slice(1, -1)).test(f) : k === f))), 'this check has a value for every key of the list: ' + G.listed);
    ok(!G.listed.some((k) => /aur|fx|token|pass|push|setup_prev/i.test(k)), 'nothing of the auction room, sign-ins or push is on the list');
    ok(!/SECRET/.test(JSON.stringify(G.o)) && !/SECRET/.test(Buffer.from(G.plain.slice(4).split('.')[0], 'base64url').toString()), 'nothing outside the list goes with it');
    ok(same(G.a.ok, F) && same(G.b.ok, F) && !G.a.left && G.code.startsWith('DP1z') && G.plain.startsWith('DP1j') && G.code.length < G.plain.length, 'the short code, and the plain one inside a link, read back the same (' + G.code.length + ' and ' + G.plain.length + ' characters)');
    // made up, cut, changed
    const mk = (k) => { const c = 'DP1j' + Buffer.from(JSON.stringify({ v: 1, k })).toString('base64url'); let h = 0x811c9dc5; for (const x of c) h = Math.imul(h ^ x.charCodeAt(0), 0x01000193); return c + '.' + (h >>> 0).toString(16).padStart(8, '0'); };
    const bomb = (() => { const c = 'DP1z' + require('zlib').deflateRawSync(Buffer.alloc(3e7, 'a')).toString('base64url'); let h = 0x811c9dc5; for (const x of c) h = Math.imul(h ^ x.charCodeAt(0), 0x01000193); return c + '.' + (h >>> 0).toString(16).padStart(8, '0'); })();
    const no = await page.evaluate((L) => Promise.all(L.map((x) => DP.readSetup(x).then(() => 'read', (e) => e.message))), [G.code.slice(0, -20), G.code.replace(/^(DP1z.{30})./, (_, a) => a + (G.code[34] === 'A' ? 'B' : 'A')), G.code.split('.')[0], 'hello', '', '{"k":', '{"a":1}', '[1]', mk(null), 'DP1j!!!.00000000', bomb]);
    no.forEach((m, i) => ok(m !== 'read' && /[a-z ]{10,}/i.test(m) && !/undefined|JSON|Unexpected/.test(m), 'a bad code is refused in words, no. ' + i + ': ' + m));
    const X = '<img src=x onerror="window.__xss=1">', evil = { aur_conn: { token: 'x' }, aur_plan_1: 1, fxnet: 1, nonsense: 1, paint: { d: "red" }, setup_prev: 1, __proto__x: 1, team: X, theme: X, startPage: X, favs: [X, 'cap', { h: X, n: X }, { h: 'nopage?a=1' }, { n: 'x' }], tabs: ['cap', X, 'fa', 'live'], look: { text: X, accent: X, rows: 'c' }, zone: X, quick: X, quickEnter: 'yes', cmp: [X], navOpen: { [X]: true },
      watch: { [X]: { d: '2026-01-01', n: 'x' }, abc1: { d: X, n: 'x' }, abc2: { d: '2026-01-01', n: X, s: X } }, mypage: { w: [{ k: X, s: 1 }, { k: 'constructor' }, { k: 'note', s: X, o: { text: X, team: X, n: X, ids: [X], pages: [X] } }] }, plan_CGN: { [X]: { elc: 1 }, abc: { elc: X } }, ['plan_' + X]: {}, sign_CGN: { adds: [{ id: X, sal: 1, kind: 'fa' }], drops: [X] }, 'dealkeep:CGN': [X], mockq_CGN: [X], draftday_2027: { y: 2027, o: [{ r: 1, f: X, t: X, p: { k: X, n: X } }], on: X, lim: X }, finder_give: X };
    const E = await page.evaluate((c) => DP.readSetup(c), mk(evil));
    ok(same(E.ok, { favs: ['cap'], look: { rows: 'c' }, watch: { abc2: { d: '2026-01-01', n: 'abc2' } }, mypage: { v: 1, w: [{ k: 'note', s: 1, o: { text: X, ids: [], pages: [] } }] } }), 'of a made-up code only the sound parts are read: ' + JSON.stringify(E.ok)); ok(E.left >= 12, 'and it says how many were left out: ' + E.left);
    // another device: asked once, everything arrives, what was there is said and comes back
    const T = await browser.newContext({ viewport: K.PHONE, isMobile: true, hasTouch: true }), q = await T.newPage(); await T.route(/^https?:/, (r) => r.abort()); let yes = false; q.on('pageerror', (e) => errs.push(e.message));
    require('./ask_kit')(q, (d) => { asks.push(d.message()); if (yes) d.accept(); else d.dismiss(); });
    await q.goto(K.URL0); await q.waitForFunction(() => window.DP && DP.E && document.querySelector('#main .foot')); const old = { team: 'ROO', theme: 'dark', watch: { mine1: { d: '2026-10-10', n: 'Mine' }, n8480000: { s: 1, r: 1, d: '2026-10-01', n: 'Kept' } }, plan_ROO: { a1: { rebuy: 1 } }, aur_conn: { token: 'STAYS' } };
    await q.evaluate(() => localStorage.clear()); await put(q, old); const go = async () => { await q.goto('about:blank'); await q.goto(K.URL0 + '#/settings?c=' + G.code); await q.waitForFunction(() => window.DP && DP.E && document.querySelector('#main .foot')); await q.waitForFunction((n) => window.__n === undefined || true, 0); for (let i = 0; i < 60 && asks.length < want; i++) await q.waitForTimeout(50); await q.waitForTimeout(500); };
    let want = 1; await go(); const strip = (o) => { ['visitAt', 'visitSince', 'paint', 'setup_prev', 'jump', 'newlook'].forEach((k) => delete o[k]); return o; };
    ok(asks.length === 1 && /^Use this setup on this device\?/.test(asks[0]) && /Replaced:[^\n]*your team \(Colganites\)[^\n]*light mode/.test(asks[0]) && /Added:[^\n]*1 player on your watchlist/.test(asks[0]), 'asks once, saying what is replaced and what is added: ' + asks[0]);
    ok(same(strip(await kept(q)), old), '“Not now” changes nothing'); ok(!/c=/.test(q.url()), 'the code leaves the address bar'); await again(q); await q.waitForTimeout(300); ok(asks.length === 1, 'a reload doesn\'t ask again');
    yes = true; want = 2; await go(); const got = strip(await kept(q)), exp = Object.assign({}, old, F, { watch: Object.assign({}, F.watch, old.watch) }); ok(same(got, exp), 'the setup is there, the watchlists are joined, the rest stays: ' + Object.keys(exp).filter((k) => !same(got[k], exp[k])));
    ok(await q.evaluate(() => document.documentElement.dataset.theme === 'light' && DP.state.team === 'CGN' && /Colganites/.test(document.querySelector('#teambtn').getAttribute('aria-label'))), 'and the site shows it without a reload');
    await again(q); await q.click('#set-prev'); await q.waitForTimeout(100); ok(same(strip(await kept(q)), old), 'the way back is on the page after a reload too');
    // a file, and a page with a note full of HTML
    await q.setInputFiles('#set-file', { name: 's.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ what: 'x', k: Object.assign({}, evil, { team: 'M.M' }) })) }); await q.waitForTimeout(900); ok(asks.length === 3 && await q.evaluate(() => DP.state.team) === 'M.M', 'a file works the same way');
    for (const r of ['settings', 'mypage', 'radar?tab=watch', 'compare', 'offseason']) await K.go(q, r); ok(!(await q.evaluate(() => window.__xss)) && await q.evaluate(() => { location.hash = '#/mypage'; return true; }), 'HTML in a code never runs');
    await K.go(q, 'mypage'); ok(await q.evaluate(() => /<img src=x/.test(document.querySelector('.mw-note').textContent) && !document.querySelector('.mw-note img')), 'a note with HTML shows as text');
    await T.close();
    // the preview at /staging/ starts from the live site's choices and never writes them: a reset there holds too
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-set-')), st = path.join(tmp, 'staging'); fs.symlinkSync(K.ROOT, st); const V = await browser.newContext(), v = await V.newPage(); await V.route(/^https?:/, (r) => r.abort()); v.on('pageerror', (e) => errs.push('preview: ' + e.message));
    const at = async () => { await v.goto('about:blank'); await v.goto('file://' + st + '/index.html#/settings'); await v.waitForFunction(() => window.DP && DP.E && document.querySelector('#main .foot')); }; await at(); await v.evaluate(() => localStorage.clear()); await put(v, F); const live = await v.evaluate(() => JSON.stringify(Object.keys(localStorage).filter((k) => /^dp_/.test(k)).sort().map((k) => [k, localStorage.getItem(k)]))); await v.waitForTimeout(200); await at();
    ok(await v.evaluate(() => DP.STAGING && document.documentElement.dataset.theme === 'light' && document.documentElement.dataset.text === 'l') && same(await v.evaluate(() => DP.setupNow()), F), 'the preview starts with the live site\'s setup');
    await v.click('[data-reset="you look how"]'); await v.click('[data-reset="mine"]'); await v.waitForTimeout(200); await at();
    ok(await v.evaluate(() => document.documentElement.dataset.theme === 'dark' && !document.documentElement.dataset.text) && same(await v.evaluate(() => DP.setupNow()), { team: 'CGN' }), 'a reset on the preview holds after a reload: ' + JSON.stringify(await v.evaluate(() => DP.setupNow())));
    for (const r of ['home', 'mypage', 'compare', 'offseason?tab=plan', 'offseason?tab=try', 'finder', 'mock', 'radar?tab=watch']) { await K.go(v, r); ok(!/Something went wrong/.test(await v.evaluate(() => document.querySelector('#main').textContent)), 'the preview after a reset: ' + r); }
    await v.click('#themebtn'); ok(await v.evaluate(() => document.documentElement.dataset.theme) === 'light' && live === await v.evaluate(() => JSON.stringify(Object.keys(localStorage).filter((k) => /^dp_/.test(k)).sort().map((k) => [k, localStorage.getItem(k)]))), 'and the live site\'s choices are as they were');
    await V.close(); fs.unlinkSync(st); fs.rmdirSync(tmp);
    const QR = await page.evaluate(() => ['HELLO', 'https://gavinpastreich.github.io/dynasty-puck/#/settings?c=DP1z', 'x'.repeat(1000)].map((t) => DP.qrGrid(t).map((r) => Array.from(r).join('')).join('\n')).concat([DP.qr('x'.repeat(1733))]));
    // (these three were read back by two readers, ZXing and OpenCV, when the function was written: docs/BUILD_NOTES.md)
    ok(QR[3] === null && QR.slice(0, 3).map((g) => crypto.createHash('sha1').update(g).digest('hex').slice(0, 10)).join() === 'b1c5a0950e,88d1b51018,928c9587c7', 'the QR codes are the ones two readers read: ' + QR.slice(0, 3).map((g) => crypto.createHash('sha1').update(g).digest('hex').slice(0, 10)).join());
    ok(!errs.length && !S.errs.length, 'no errors: ' + errs.concat(S.errs.splice(0)).slice(0, 2));
  }

  if (run('undo')) {
    await page.evaluate(() => localStorage.clear()); const P = await ids(page), F = FULL(P), base = { team: 'ROO', favs: ['cap', 'radar'], watch: F.watch, mypage: F.mypage, notes: F.notes, sign_ROO: { adds: [], drops: [] }, cmp: F.cmp }; await put(page, base); await again(page);
    const drop = await page.evaluate(() => DP.E.rosters.ROO.filter((p) => p.ct !== 'MNR')[0].id); await put(page, { sign_ROO: { adds: [], drops: [drop] } }); base.sign_ROO.drops = [drop];
    const thing = async (what, key, route, act, how) => {
      await K.go(page, route); const was = (await kept(page))[key]; await act(); await page.waitForTimeout(120); const gone = (await kept(page))[key], t = await page.evaluate(() => { const x = document.querySelector('#toast'); return { up: x.style.display === 'block', said: document.querySelector('#say[role=status]').textContent, btn: !!x.querySelector('#undo'), txt: x.textContent }; });
      ok(!same(gone, was) && t.up && t.btn && t.said.startsWith(t.txt.replace(/ Undo$/, '')) && /Undo with Control Z$/.test(t.said), what + ': gone, with an Undo: ' + t.txt); await (how || (() => page.click('#undo')))(); await page.waitForTimeout(120); ok(same((await kept(page))[key], was), what + ': back exactly as it was');
    };
    await thing('a watched player', 'watch', 'radar?tab=watch', () => page.evaluate(() => document.querySelector('#main [data-watch].on').click()));
    await thing('a watched player, by Ctrl+Z', 'watch', 'home', () => page.evaluate((k) => { DP.quickView(k); document.querySelector('.modal [data-watch].on').click(); }, P.nhl), () => page.keyboard.press('Control+z'));
    await thing('a favorite in the menu', 'favs', 'home', () => page.click('#nav [data-fav="cap"]'));
    await thing('a favorite on Settings', 'favs', 'settings', () => page.click('[data-unfav="cap"]')); ok(await page.evaluate(() => !!document.querySelector('[data-unfav="cap"]') && !!document.querySelector('#nav [data-fav="cap"]')), 'and it is on the page and in the menu again');
    await thing('a My Page widget', 'mypage', 'mypage?edit=1', () => page.click('[data-i="1"] [data-rm]'));
    await thing('a My Page preset', 'mypage', 'mypage', () => page.selectOption('#mp-preset', 'dynasty'));
    await thing('a tag and note', 'notes', 'radar?tab=watch', () => page.evaluate((k) => document.querySelector('[data-ndel="' + k + '"]').click(), P.nhl));
    // a call on the first player whose deal is up
    await K.go(page, 'offseason?tab=plan'); await page.evaluate(() => { const s = document.querySelector('select[data-plan]'); s.value = [...s.options].map((o) => o.value).filter((v) => v && v !== s.value)[0]; s.dispatchEvent(new Event('change', { bubbles: true })); }); base.plan_ROO = (await kept(page)).plan_ROO;
    await thing('an offseason plan', 'plan_ROO', 'offseason?tab=plan', () => page.click('#pl-reset'));
    await thing('a Signing Sim plan', 'sign_ROO', 'offseason?tab=try', () => page.click('#g-reset'));
    await thing('a move in the Signing Sim', 'sign_ROO', 'offseason?tab=try', () => page.click('#g-out [data-rm]'));
    await thing('the compare list', 'cmp', 'compare', () => page.click('#c-clear'));
    await thing('My Page, watchlist and plans at once', 'watch', 'settings', () => page.click('[data-reset="mine"]')); ok(same(await kept(page).then((o) => o.plan_ROO), base.plan_ROO), 'and the plan with it');
    // the keyboard: the control that was pressed is gone, so the focus is on Undo; Enter puts it back and the focus returns
    await K.go(page, 'mypage?edit=1'); await page.focus('[data-i="1"] [data-rm]'); await page.keyboard.press('Enter'); await page.waitForTimeout(250); ok(await page.evaluate(() => !!document.activeElement.closest('#undo, [data-rm]')), 'from the keyboard the focus isn\'t lost');
    await page.focus('#undo'); await page.keyboard.press('Enter'); await page.waitForTimeout(200); ok(await page.evaluate(() => document.querySelectorAll('#mp-grid .mw').length === 2 && document.activeElement !== document.body), 'Enter on Undo puts it back, and the focus is on the page again');
    await page.evaluate(() => { const U = DP.U; window.__b = 0; U.undo('One', () => { window.__b++; }); U.toast('Two'); }); await page.keyboard.press('Control+z'); ok(await page.evaluate(() => window.__b) === 0, 'a newer message ends the older way back');
    ok(!S.errs.length, 'no errors: ' + S.errs.splice(0).slice(0, 2));
  }
  await S.ctx.close();

  if (run('wide')) {
    const W = await K.open({ browser, phone: true, first: 'settings' }), p = W.page; await put(p, { team: 'ROO', look: { text: 'xl', rows: 'r', accent: 'team' } }); await again(p);
    const R = (await K.routes(p)).concat(await p.evaluate(() => Object.keys(DP.pages).filter((r) => /^auction-/.test(r)))); let n = 0;
    for (const r of R) {
      await K.go(p, r, 5000); n++;
      const o = await p.evaluate(() => { const w = 390, R = document.documentElement, clip = (e) => { for (let q = e.parentElement; q && q !== document.body; q = q.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(q).overflowX)) return true; return false; };
        const out = Math.max(R.scrollWidth, document.body.scrollWidth) > w ? [...document.querySelectorAll('body *')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && b.right > w + 1 && !clip(e); }).slice(-1).map((e) => e.tagName + '.' + e.className) : null; return { sw: R.scrollWidth, out, fs: getComputedStyle(R).fontSize }; });
      ok(!o.out && o.fs === '20px', r + ' scrolls sideways at the largest text: ' + JSON.stringify(o));
    }
    // on a narrower phone with the browser's own text at 200% as well: the words in the bottom bar and its picture on Settings whole,
    // and no category's numbers over the edge of its row on the Weekly Matchup
    // (only Chrome lets a test change its text size)
    // in a font wider than most phones' own, the one GitHub's machines have too: what fits there fits in all of them
    const WIDE = '* { font-family: "DejaVu Sans", Verdana, sans-serif !important; }';
    const CR = !process.env.DP_BROWSER || /^(chromium|http)$/.test(process.env.DP_BROWSER), cd = CR ? await W.ctx.newCDPSession(p) : null; await p.setViewportSize({ width: 360, height: 780 });
    for (const [big, look] of CR ? [[0, 'xl'], [32, '']] : [[0, 'xl']]) {
      await put(p, { look: { text: look } }); if (big) await cd.send('Page.setFontSizes', { fontSizes: { standard: big, fixed: 26 } }); await again(p);
      for (const r of ['settings', 'matchup']) {
        await K.go(p, r, 5000); await p.addStyleTag({ content: WIDE }); const o = await p.evaluate(() => { const cut = (e) => e.scrollWidth > e.clientWidth + 1; return { n: document.querySelectorAll('#tabbar a, #tabbar button').length, sw: document.documentElement.scrollWidth, cut: [...document.querySelectorAll('#tabbar a, #tabbar button, #tabbar .tb-n, .set-bar > span, .probrow > *')].filter((e) => e.getClientRects().length && cut(e)).map((e) => e.textContent) }; });
        ok(o.n >= 4 && o.sw <= 360 && !o.cut.length, r + ' at 360 px, ' + (big ? 'the browser\'s text at 200%' : 'the largest text') + ': something is cut off ' + JSON.stringify(o));
      }
    }
    ok(n > 60, 'every page was opened: ' + n); ok(!W.errs.length, 'no errors: ' + W.errs.slice(0, 2)); await W.ctx.close();
  }
  await browser.close();
  console.log((bad ? '❌ ' + bad + ' of ' + (good + bad) : '✅ all ' + good) + ' settings checks ' + (bad ? 'failed' : 'passed') + ' in ' + Math.round((Date.now() - t0) / 1000) + ' s'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
