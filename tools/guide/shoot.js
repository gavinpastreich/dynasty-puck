// The pictures of the league guide (tools/guide/build_guide.py runs this).
//   node tools/guide/shoot.js <outdir> [--old=DIR] [--draft] [names...]     needs Playwright (PW_PATH to point at it)
//   DP_ROOT=path   take them from another checkout          --old=DIR   the site before the new menu, for "Before and now"
// Every picture is a part of the site as it stands in this checkout, on a phone, cut to its first `h` pixels, with an orange ring
// around the thing to tap. Player photos come from the NHL; nothing else is fetched. facts.json holds what the guide's text takes
// from the site: the rules, the dates, the list of pages that moved, and where in the menu each link of guide.html is.
// A ring or a link that isn't there stops the build; with --draft it is only said.
const kit = require('../test/page_kit'), N = require('./names');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path');
const ARGS = process.argv.slice(2), opt = (k) => (ARGS.find((a) => a.startsWith('--' + k + '=')) || '').split('=').slice(1).join('=');
const REST = ARGS.filter((a) => !a.startsWith('--')), OUT = path.resolve(REST[0] || 'shots'), ONLY = REST.slice(1), DRAFT = ARGS.includes('--draft'), OLD = opt('old') && path.resolve(opt('old'));
const ROOT = path.resolve(process.env.DP_ROOT || path.resolve(__dirname, '../..')), at = (dir) => 'file://' + path.join(dir, 'index.html');
const W = 360;   // a narrow phone: the letters come out bigger in print
const card = (t) => `[...document.querySelectorAll('#main .card')].find((c) => { const h = c.querySelector('h2,h3'); return h && c.offsetHeight && h.textContent.includes(${JSON.stringify(t)}); })`;
const el = (s) => `document.querySelector(${JSON.stringify(s)})`;
const tap = (t) => `[...document.querySelectorAll('#main a, #main button, #main label')].find((b) => b.offsetHeight && b.textContent.trim().startsWith(${JSON.stringify(t)}))`;

// two players of about the same trade value on two teams, for a trade that looks like one
const fair = (p) => p.evaluate(() => {
  const E = DP.E, top = (t) => E.P.filter((x) => x.gm === t && x.ct !== 'MNR' && !x.G).map((x) => ({ id: x.id, v: E.assetValue({ t: 'p', p: x }) || E.assetValue({ p: x }) || x.DV })).sort((a, b) => b.v - a.v).slice(1, 9);
  let best = null;
  top('BHHC').forEach((a) => top('SPG').forEach((b) => { const d = Math.abs(a.v - b.v); if (!best || d < best.d) best = { d, a: a.id, b: b.id }; }));
  return 'trade?t=BHHC,SPG&a=' + encodeURIComponent('p:' + best.a + '>SPG|p:' + best.b + '>BHHC');
});
// [name, team (null: somebody new), route (a function of the page for one that needs live data), the element (an expression; null: the
//  whole screen, its bars too), { h: most pixels of it (the cut goes up to the end of a line or a box), from: start at this element
//  inside it, vh: the phone's height, top: leave out so much of the screen, wait: for this, act: something to do first, mark: [[what to ring, its letter]] }]
const SHOTS = [
  ['new', null, 'home', null, { vh: 700, top: 16, h: 662, mark: [[`[...document.querySelectorAll('#picker-bg button')].map((b) => b.parentElement).sort((a, b) => b.children.length - a.children.length)[0]`]] }],
  ['around', 'BULLIES', 'home', null, { vh: 500, mark: [[el('#gsearch'), 'A'], [`[...document.querySelectorAll('#tabbar > *')].find((b) => /My team/i.test(b.textContent))`, 'B'], [`[...document.querySelectorAll('#tabbar > *')].pop()`, 'C']] }],
  ['week', 'BULLIES', 'team?view=week', el('#tj-lineup'), { h: 460 }],
  ['pickups', 'CGN', 'pickup', card('Best adds'), { h: 372, low: 1, mark: [[tap('Try in my lineup')]] }],
  ['odds', 'CGN', 'matchup', card('Category by category'), { h: 430 }],
  ['needs', 'BULLIES', 'home', card('What needs me today'), { h: 480 }],
  ['score', 'CGN', 'live', el('#main .card'), { h: 400 }],
  ['news', 'CGN', 'feed', el('#main'), { h: 480, from: `${el('#fd-team')}.closest('label')`, mark: [[tap('Just my team')]] }],
  ['deal', 'BHHC', fair, el('.tr-short'), { h: 620, mark: [[el('#tr-share')]] }],
  ['ideas', 'CGN', 'finder', el('#main .card.deal'), { h: 400, wait: '#main .card.deal', mark: [[tap('Open')]] }],
  ['worth', 'CGN', 'values', el('#main .twrap, #main table'), { h: 285 }],
  ['space', 'CGN', 'cap?view=cap', card('Team cap by season'), { h: 430 }],
  ['drop', 'CGN', 'cap?view=tools', card('Dead-cap calculator'), { h: 400, mark: [[el('#dc-p')]], act: async (p) => { // the biggest contract of the team with at least two seasons after this one
    const id = await p.evaluate(() => DP.E.rosters.CGN.filter((x) => ['BID', 'RFA1'].includes(x.ct) && !DP.E.offCap(x) && x.cy[1] > 0 && x.cy[2] > 0).sort((a, b) => b.sal26 - a.sal26)[0].id);
    await p.selectOption('#dc-p', id);
  } }],
  ['room', 'CGN', 'cap?view=room', el('#cap-room'), { h: 490, from: `${el('#mr-need')}.closest('label')`, mark: [[el('#mr-need')]] }],
  ['callup', 'CGN', 'prospects', el('#callup'), { h: 420 }],
  ['picks', 'CGN', 'draft', el('#dc-mine'), { h: 345 }],
  ['summer', 'CGN', 'offseason', el('#pl-calls'), { h: 425 }],
  // before and now: the old site's folder, and this one
  ['old_home', 'ROO', 'home', null, { vh: 330, old: 1 }],
  ['old_menu', 'ROO', 'standings', null, { vh: 330, old: 1, act: (p) => p.tap('#menubtn') }],
  ['now_home', 'ROO', 'home', null, { vh: 330 }],
  ['now_menu', 'ROO', 'standings', null, { vh: 330, act: (p) => p.tap('#menubtn') }],
  // only for the picture for the group chat (build_news_card.py), taken when asked for by name
  ['today', 'BULLIES', 'home', card('What needs me today'), { h: 397, chat: 390 }],
  ['live', 'CGN', 'live', el('#main .card'), { h: 352, chat: 390 }],
  ['short', 'BHHC', fair, el('.tr-short'), { h: 420, chat: 390 }],
  ['juniors', 'ROO', 'wjc', el('#wj-mine'), { h: 420, chat: 390 }],
  // (the card with his initials: the photos belong to the NHL, none in a file that is passed on)
  ['pcard', 'TommyG10', 'players', el('.modal .mbody'), { h: 326, chat: 390, act: async (p) => { await p.evaluate(() => localStorage.setItem('dp_look', '{"pics":"i"}')); await p.reload(); await p.waitForSelector('#main a.plink'); await p.locator('#main a.plink').first().click(); await p.waitForSelector('.modal .hc'); } }],
  ['schemes', 'TommyG10', 'yours', `${el('#yo-sch')}.lastElementChild`, { h: 460, chat: 640, act: (p) => p.evaluate(() => { [...document.querySelectorAll('[data-schg]')].find((b) => /NHL/.test(b.textContent)).click(); document.querySelector('#yo-sch').lastElementChild.style.padding = '2px 14px'; }) }]
];

// rings around what to tap, with a letter when there are several: drawn over the page just before the picture
function rings(list) {
  const host = document.body;
  return list.map(([src, letter]) => {
    let e = null; try { e = eval(src); } catch (x) { /* not there */ } if (!e || !e.getClientRects().length) return src;
    const r = e.getBoundingClientRect(), g = 5, x = Math.max(3, r.left - g), y = Math.max(3, r.top - g), w = Math.min(innerWidth - 3, r.right + g) - x, h = Math.min(innerHeight - 3, r.bottom + g) - y;
    const d = host.appendChild(document.createElement('div')); d.className = 'guide-ring';
    d.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;box-sizing:border-box;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border:4px solid #ff8a2b;border-radius:${Math.min(16, h / 2)}px;box-shadow:0 0 0 2px rgba(255,255,255,.92),inset 0 0 0 1.5px rgba(255,255,255,.85),0 4px 14px rgba(0,0,0,.5)`;
    if (letter) { const b = d.appendChild(document.createElement('b')); b.textContent = letter; b.style.cssText = `position:absolute;${y < 26 ? 'bottom:-17px' : 'top:-19px'};left:50%;transform:translateX(-50%);width:27px;height:27px;border-radius:50%;background:#ff8a2b;color:#1b1005;border:2px solid #fff;font:800 15px/23px Inter,sans-serif;text-align:center;box-sizing:border-box`; }
    return null;
  }).filter(Boolean);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch(), photos = {}, pages = {};
  const miss = (s) => { console.log('  ! ' + s); if (!DRAFT) process.exitCode = 1; };
  const open = async (team, w, root) => {
    const ctx = await browser.newContext({ viewport: { width: w || W, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, serviceWorkers: 'block', timezoneId: 'America/New_York' });
    // somebody who has used the site before: no welcome, no news of an update
    if (team) await ctx.addInitScript((t) => { try { if (localStorage.getItem('dp_team')) return; const o = { team: t, newsTop: '*', tourSeen: 1, newlook: { at: Date.now(), ok: 1 }, visitAt: Date.now() - 864e5 }; Object.keys(o).forEach((k) => localStorage.setItem('dp_' + k, JSON.stringify(o[k]))); } catch (e) {} }, team);
    await ctx.route(/^https?:/, (r) => r.abort());
    await ctx.route('https://assets.nhle.com/**', (r) => {
      const u = r.request().url();
      try { photos[u] = photos[u] || execFileSync('curl', ['-sSf', '--max-time', '20', u], { maxBuffer: 1e8 }); r.fulfill({ status: 200, contentType: /\.svg/.test(u) ? 'image/svg+xml' : 'image/png', body: photos[u] }); } catch (e) { r.abort(); }
    });
    const page = await ctx.newPage(); await page.goto(at(root || ROOT) + (team ? '#/rules' : '')); await page.waitForFunction(() => window.DP && DP.E && DP.E.P && document.querySelector('#main .foot'), null, { timeout: 40000 });
    return page;
  };
  // how many pages a site's menu offers now (without the auction room's and the hidden app's): a page made of several is one
  const inMenu = (p) => p.evaluate(() => (DP.tourWent ? DP.HUBS.filter((h) => !/^(fxapp|auctionroom)$/.test(h[0])).reduce((n, h) => n + h[3].reduce((k, t) => { const on = t[1].filter(DP.inSeason).length; return k + (t.J ? Math.min(1, on) : on); }, 0), 0)
    : new Set([...document.querySelectorAll('#nav a[href^="#/"]')].map((a) => a.getAttribute('href')).filter((h) => !/^#\/(app(-|$)|auction-)/.test(h))).size));

  if (!ONLY.length || ONLY.includes('facts')) {
    const p = await open('CGN'); await kit.go(p, 'tour', 9000);
    const L = N.links(fs.readFileSync(path.join(__dirname, 'guide.html'), 'utf8')), all = [...new Set(L.map((x) => x.a))];
    const F = await p.evaluate(() => {
      const E = DP.E, R = E.RULES, year = Object.keys(R.bands).filter((y) => +y <= E.Y0 + 1).sort().pop();
      return { season: DP.sy(0), y0: E.Y0, rules: R, bands: R.bands[year].bands, caps: [0, 1, 2].map((k) => [DP.sy(k), E.capY(k)]), gmin: E.gMinLabel(), weeks: DP.meta.weeks, playoffs: DP.meta.playoffs,
        moved: [...document.querySelectorAll('#tour-went .went li')].map((l) => { const a = l.querySelector('a'); return [l.firstElementChild.textContent.trim(), a.textContent.trim(), !!l.querySelector('.faint')]; }) };
    });
    Object.assign(F, await p.evaluate(N.where, all));
    if (!F.moved.length) miss('no list of moved pages on Start Here');
    all.filter((a) => !F.where[a]).forEach((a) => miss('guide.html links #/' + a + ', which is not a page of this site'));
    for (const x of L.filter((y) => y.btn && F.where[y.a])) { await kit.go(p, x.a, 20000); if (!(await p.evaluate((t) => [...document.querySelectorAll('#main button, #main a')].some((e) => e.offsetHeight && e.textContent.trim() === t), x.btn))) miss('no button "' + x.btn + '" on #/' + x.a); }
    F.menu = await inMenu(p);
    if (OLD) { const q = pages[['ROO', W, 'old'].join()] = await open('ROO', W, OLD); if (await q.evaluate(() => !!DP.tourWent)) throw new Error('--old is a site with the new menu already'); F.menuOld = await inMenu(q); }
    await p.context().close(); fs.writeFileSync(path.join(OUT, 'facts.json'), JSON.stringify(F));
    console.log('facts: ' + all.length + ' links, pages in the menu ' + (F.menuOld || '?') + ' -> ' + F.menu);
  }
  for (const [name, team, route, what, o] of SHOTS) {
    if (ONLY.length ? !ONLY.includes(name) : o.chat) continue;
    if (o.old && !OLD) { miss(name + ': no --old folder, so no picture of the old site'); continue; }
    const key = [team, o.chat || W, o.old ? 'old' : ''].join(), p = pages[key] = pages[key] || await open(team, o.chat, o.old && OLD);
    await p.setViewportSize({ width: o.chat || W, height: o.vh || 844 });
    if (team) { const r = typeof route === 'function' ? await route(p) : route, stuck = await kit.go(p, r, 20000); if (stuck) console.log('  ! ' + name + ': ' + stuck); }
    if (o.wait) await p.waitForSelector(o.wait, { timeout: 60000 }).catch(() => {});   // (a search that takes a while)
    if (o.act) { await o.act(p); await kit.settle(p, 5000); }
    await p.waitForTimeout(700); await p.evaluate(() => { const t = document.querySelector('#toast'); if (t) t.style.display = 'none'; });
    let c = { x: 0, y: o.top || 0, width: W, height: o.h || o.vh }, full = '';
    if (what) {
      const h = await p.evaluateHandle(what).catch(() => null), e = h && h.asElement(), g = o.from && await p.evaluateHandle(o.from).catch(() => null), f = o.from ? g && g.asElement() : e;
      if (!e || !f) { console.log('  ! ' + name + ': not on the page'); process.exitCode = 1; continue; }
      if (o.chat) await e.evaluate((n) => Object.assign(n.style, { borderColor: 'transparent', borderRadius: '0', boxShadow: 'none' }));   // (it gets the tile's own edge)
      // the bars that stay on screen don't belong in a picture
      await p.evaluate((x) => document.querySelectorAll('body *').forEach((n) => { const c = getComputedStyle(n).position; if ((c === 'fixed' || c === 'sticky') && !n.contains(x) && !x.contains(n)) { n.dataset.v = n.style.visibility; n.style.visibility = 'hidden'; } }), e);
      const up = () => f.evaluate((n) => window.scrollTo(0, n.getBoundingClientRect().top + scrollY - 90)); await up();
      await f.evaluate(async (n) => { let last = '', same = 0; for (let i = 0; i < 40 && same < 4; i++) { const q = n.getBoundingClientRect(), k = [q.top + scrollY, q.height].join(); same = k === last ? same + 1 : 0; last = k; await new Promise((r) => setTimeout(r, 120)); } }); // photos and late cards push it down
      await up();
      const b = await e.evaluate((n, { f, most, low }) => {
        const q = n.getBoundingClientRect(), top = f === n ? q.top : f.getBoundingClientRect().top - 9, all = q.bottom - top; let y = Math.min(all, most);
        if (all > most) { // up to where no line, row or small box is cut through
          const R = [...n.querySelectorAll('*')].filter((x) => x.checkVisibility() && !x.closest('.fade, .faint-edge')).map((x) => x.getBoundingClientRect()).filter((r) => r.height > 3 && r.height < 190 && r.width > 3 && r.bottom > top && r.top < top + most);
          const cut = (k) => R.some((r) => r.top < top + k - 1 && r.bottom > top + k + 1);
          for (let k = most; k > most * 0.72; k--) if (!cut(k)) { let j = k; while (k - j < 14 && !cut(j - 1)) j--; y = low ? k + 9 : Math.round((k + j) / 2);   // (in the middle of the gap; low: a little under it, for a ring on the last line, with what comes next hidden)
            if (low) n.querySelectorAll('*').forEach((x) => { if (x.dataset.v === undefined && x.getBoundingClientRect().top >= top + k - 1.5) { x.dataset.v = x.style.visibility; x.style.visibility = 'hidden'; } }); break; }
        }
        return { x: q.left, y: top, w: q.width, h: y, all };
      }, { f, most: o.h || 1e5, low: o.low }); full = ' of ' + Math.round(b.all);
      c = { x: Math.max(0, b.x), y: b.y, width: Math.min(o.chat || W, b.w), height: b.h };
    } else await p.evaluate(() => scrollTo(0, 0));
    if (o.mark) (await p.evaluate(rings, o.mark)).forEach((s) => miss(name + ': nothing to ring at ' + s));
    await p.screenshot({ path: path.join(OUT, name + '.png'), clip: c });
    await p.evaluate(() => { document.querySelectorAll('.guide-ring').forEach((n) => n.remove()); document.querySelectorAll('[data-v]').forEach((n) => { n.style.visibility = n.dataset.v; delete n.dataset.v; }); });
    console.log('shot', name, Math.round(c.width) + 'x' + Math.round(c.height) + full);
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
