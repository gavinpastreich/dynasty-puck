// A player's card as a picture (assets/js/card-picture.js) and as text ("Copy for the chat"), about 40 seconds:
//   node tools/test/card_picture_check.js        needs Playwright
// 1. every owned player and a few hundred others: everything written on the picture stands on his card (Hat trick, drawn on the page beside it),
//    each number beside the word it belongs to, against the data; the card's halves, seasons, bars and table are all there; nothing off the edge,
//    nothing over something else, his name clear of the stripes, no broken values. Dark, light and two color schemes
// 2. the text for the chat says what the card says: every owned player and the others
// 3. the button: in every look, the preview fits the screen with its buttons, the file is that picture, Share hands it
//    over, "Copy as text"; and where the browser can't draw (or hands out noise instead) there is no button and the card is whole
// 4. a week's scores as a picture (share.js): no team's name against the small line under the score, none over the score, whatever the names
const K = require('./page_kit.js');
let n = 0, fails = 0;
const ok = (c, m, more) => { n++; if (!c) { fails++; if (fails < 40) console.log('FAIL', m, more === undefined ? '' : '→ ' + JSON.stringify(more).slice(0, 500)); } };
const ready = async (page) => { await K.go(page, 'players', 30000); await page.waitForFunction(() => DP.CARDS && DP.whySlot && DP.cardPicture && !DP.partDue('more'), null, { timeout: 30000 }); };

// in the page: his picture's words and his card's, side by side
function look(ids) {
  const E = DP.E, U = DP.U, out = [], box = document.createElement('div'); box.style.cssText = 'position:absolute;left:0;top:0;width:360px;visibility:hidden'; document.body.appendChild(box);
  const T = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : ''), flat = (s) => s.replace(/\s+/g, '');
  for (const id of ids) {
    const p = E.byId[id], bad = [], no = (c, m, x) => { if (!c) bad.push([m, x]); }, cv = DP.cardPicture(p), w = cv.words, H = cv.height * 390 / 1080;
    box.innerHTML = DP.quickHtml(p, 'hat'); const card = box.querySelector('.hc'), all = flat(card.textContent).toLowerCase(), url = DP.meta.alerts.siteUrl.replace(/^https?:\/\/|\/$/g, '');
    // everything on it is on the card (his initials, the day and the address aside)
    const small = [url, E.now().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' }), DP.initials(p.n)], extra = w.filter((x) => !small.includes(x.t) && !all.includes(flat(x.t).toLowerCase()) && !flat(card.innerHTML.replace(/&nbsp;/g, ' ')).toLowerCase().includes(flat(x.t).toLowerCase()));
    no(!extra.length, 'words that are not on his card', extra.map((x) => x.t)); no(small.every((s) => w.some((x) => x.t === s)), 'day, address, initials', small);
    no(!w.some((x) => /NaN|undefined|null|\[object|Infinity/.test(x.t)), 'broken values', w.map((x) => x.t).join('|'));
    // where: inside the edges, clear of each other, and none too small to read (10 of the 390 pixels a phone has)
    const off = w.filter((x) => x.x < 15 || x.x + x.w > 374.5 && x.t !== DP.initials(p.n) || x.y < 8 || x.y + x.h > H - 6); no(!off.length, 'off the edge', off);
    const over = []; w.forEach((a, i) => w.slice(i + 1).forEach((b) => { if (Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.8 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1.2 || a !== b && Math.abs(a.y + a.h - b.y - b.h) < 2 && Math.min(a.x + a.w, b.x + b.w) > Math.max(a.x, b.x) + 0.8) over.push([a.t, b.t]); })); no(!over.length, 'one over the other', over);
    const tiny = w.filter((x) => x.h / 0.95 < 10); no(!tiny.length, 'too small', tiny.map((x) => [x.t, x.h / 0.95]));
    // the top: his whole name, before the first stripe wherever it stands (the stripes lean 14 degrees)
    const top = w.filter((x) => x.y < cv.top && x.x < 200), name = flat(p.n); no(flat(top.map((x) => x.t).join('')).includes(name) || name.split('').sort().join('') === top.slice(1).filter((x) => !/, age|^(Forward|Defenseman|Goalie|F and D)$/.test(x.t)).map((x) => flat(x.t)).join('').split('').sort().join(''), 'his whole name', top.map((x) => x.t));
    const stripe = (y) => 390 - 188 - 25.4 + Math.tan(14 * Math.PI / 180) * (cv.top / 2 - y); no(top.every((x) => x.x + x.w < stripe(x.y + x.h) + 1.5), 'his name reaches into the stripes', top.map((x) => [x.t, Math.round(x.x + x.w - stripe(x.y + x.h))]));
    // what stands under or beside a word
    const at = (t, from) => w.find((x) => x.t === t && x.y > (from || cv.top)), under = (a, i) => { const L = w.filter((x) => a && x !== a && x.y > a.y + 5 && x.y < a.y + 60 && Math.abs(x.x - a.x) < 1.6).sort((x, y) => x.y - y.y); return L[i || 0] ? L[i || 0].t : ''; }, beside = (a) => w.filter((x) => a && x !== a && Math.abs(x.y + x.h - a.y - a.h) < 2).sort((x, y) => x.x - y.x).map((x) => x.t);
    const lines = (a) => { const L = w.filter((x) => a && x !== a && x.y > a.y + 40 && x.y < a.y + 95 && Math.abs(x.x - a.x) < 0.5 && x.h < 11.6).sort((x, y) => x.y - y.y); let s = '', y = 0; for (const x of L) { if (y && x.y - y > 19) break; s += (s ? ' ' : '') + x.t; y = x.y; } return s; };
    const dv = at('Dynasty value'), war = at('Season value (WAR)'), r = DP.dvRank(p), one = { F: 'forward', D: 'defenseman', G: 'goalie' }[p.slot], pays = p.gm && p.ct !== 'MNR';
    no(under(dv) === U.fmt(p.DV, 1), 'dynasty value', [under(dv), p.DV]); no(r ? lines(dv) === U.ord(r.all) + ' overall, ' + U.ord(r.pos) + ' ' + one : /^(wins )?over 7 seasons/.test(lines(dv)), 'its rank', [lines(dv), r]);
    if (p.r) no(war && under(war) === U.fmt(p.WAR, 1) && lines(war) === U.ord(p.posRank) + ' ' + one, 'season value', [under(war), lines(war), p.WAR, p.posRank]);
    const line = (a) => w.filter((x) => a && x.y > a.y + 5 && x.y < a.y + 30 && x.x > (a.x > 180 ? 195 : 0) && x.x < (a.x > 180 ? 380 : 195)).sort((x, y) => x.x - y.x).map((x) => x.t).join(' ');
    no(line(at('Team')).endsWith(p.gm ? U.teamName(p.gm) : p.wv ? 'On waivers' : 'Free agent'), 'his team', line(at('Team'))); if (pays) no(line(at('Contract')).startsWith(U.sal(p.sal26)), 'his salary', [line(at('Contract')), p.sal26]);
    if (p.gm) no(beside(at('Contract')).includes(DP.ui.ct(p)), 'the kind of contract', beside(at('Contract'))); if (p.inj) no(at('Injury'), 'his injury');
    // each season: what he costs and is worth, against the data; the bars and the numbers of his season; all of what the card has
    const sea = E.YEARS.map((y, i) => DP.sy(i).slice(2)), col = sea.map((s) => { const a = w.find((x) => x.t === s && Math.abs(x.h / 0.95 - 10.5) < 0.2); return a && w.filter((x) => Math.abs(x.x + x.w / 2 - a.x - a.w / 2) < 1 && x.y < a.y - 5 && x.y > a.y - 45).sort((x, y) => x.y - y.y).map((x) => x.t); });
    if (card.querySelector('.cp-yw')) { const li = [...card.querySelectorAll('.cp-yw li:not(.yl)')]; no(col.every((c, y) => c && (p.yCost[y] == null || c[0] === '–' || Math.abs(+c[c.length - 2].replace('~', '') - p.yCost[y]) < (c[c.length - 2][0] === '~' ? 0.051 : 0.0051)) && c[c.length - 2] === T(li[y].querySelector('b')) && 'worth ' + c[c.length - 1] === T(li[y].querySelector('.yw')).replace(/^(worth)?\s*/, 'worth ')), 'season by season', [col, p.yCost]); }
    else no(!col.some(Boolean) && (!p.gm || /MNR/.test(p.ct) || !p.yCost), 'no seasons', col);
    const S = {}; (DP.seasonLine(p) || []).forEach((x) => { S[x[0]] = String(x[1]); }); const bars = [...card.querySelectorAll('.cl-bars > div')], hd = w.find((x) => x.t.startsWith(DP.sy(0)) && x.y > cv.top);
    no(!bars.length || bars.every((b) => { const k = T(b.children[0]), q = w.find((x) => x.t === k && x.y > hd.y); return beside(q).join() === S[k] + ',' + T(b.children[3]); }), 'the bars', bars.map(T));
    if (bars.length && !p.G) no(under(at('GP')) === S.GP && under(at('2G+A')) === S['2G+A'], 'games and 2G+A', [under(at('GP')), S.GP]);
    if (!bars.length) [...card.querySelectorAll('[data-fp=season] .hc-4 > div')].forEach((d) => { const k = T(d.children[0]); no(under(w.find((x) => x.t === k && x.y > hd.y)) === T(d.children[1]) && (!S[k] || S[k] === T(d.children[1])), 'number of his season: ' + k, under(w.find((x) => x.t === k && x.y > hd.y))); });
    [...card.querySelectorAll('[data-fp=season] table tr')].forEach((tr) => { const c = [...tr.children].map(T), a = w.find((x) => x.t === c[0] && beside(x).join() === c.slice(1).join()); no(a, 'the seasons before', c); });
    no(H < 990 && cv.width === 1080, 'its size', H);
    // the text for the chat
    const c = DP.chat.player(p), L = c.split('\n'), pos = p.fd ? 'F/D' : p.pos, say = T(card), wants = [L[0].startsWith(p.n + ', ' + pos), !p.age || L[0].includes(', age ' + Math.floor(+/age ([\d.]+)/.exec(say)[1])), !!p.inj === /\(.+\)$/.test(L[0]), L[1].startsWith(p.gm ? U.teamName(p.gm) + ', ' + DP.ui.ct(p) : p.wv ? 'On waivers' : 'Free agent')];
    const v = L.find((x) => /^Dynasty value /.test(x)) || '', k2 = under(dv), ct = line(at('Contract')), last = / to (\d{4}-\d\d)$/.exec(ct), s1 = L.find((x) => x.startsWith(DP.sy(0))) || '', on = p.inj && T(card.querySelector('.pinj .badge'));
    wants.push(v.startsWith('Dynasty value ' + k2), !r || v.includes('(' + U.ord(r.all) + ' overall, ' + U.ord(r.pos) + ' among '), r || !/^wins/.test(lines(dv)) || v.endsWith('(' + lines(dv) + ')'), !pays || L[1].includes(' ' + ct.split(' ')[0]) && (last ? L[1].endsWith(' through ' + last[1]) : /this season/.test(ct) === /last season of the deal$/.test(L[1])), !on || L[0].includes(on), c.includes('#/player/' + encodeURIComponent(p.id).replace(/\*/g, '%2A')));
    const nums = [...card.querySelectorAll('[data-fp=season] .hc-4 > div')].map((d) => [T(d.children[0]), T(d.children[1])]).concat(bars.map((b) => [T(b.children[0]), T(b.children[1])])).filter((x) => !/^(P a game|Ice time|GS)$/.test(x[0]) && !(x[0] === 'P' && Object.keys(S).length)); wants.push(nums.every((x) => (s1 + ',').includes(' ' + x[1] + ' ' + x[0] + ',')), !nums.length === !s1);
    if (Object.keys(S).length) wants.push(+S.GP === p.ytd[0] && s1.includes(': ' + S.GP + ' GP')); else if (s1) wants.push(!!hd && s1.startsWith(hd.t) && beside(hd).some((x) => x === s1.split(': ')[1].split(' ')[0] + (/: 1 GP/.test(s1) ? ' game' : ' games')));
    no(wants.every(Boolean), 'the text for the chat, thing ' + wants.map((x, i) => x ? '' : i).filter((x) => x !== '').join(), [c, line(at('Contract')), nums]);
    out.push({ id, n: p.n, bad });
  }
  box.remove(); return out;
}

(async () => {
  let browser = null;
  for (const [theme, scheme, phone] of [['dark', '', true], ['light', '', false], ['light', 'any', true], ['dark', 'rg', false]]) {
    const S = await K.open({ browser, theme, phone, team: 'ROO', first: 'players' }), { page, errs } = S, dev = theme + (scheme ? ' ' + scheme : ''); browser = S.browser; await ready(page);
    if (scheme) await page.evaluate((s) => { document.documentElement.dataset.scheme = s; }, scheme);
    // everybody once, in dark; in the others the far ends: longest names, no club, hurt, free, no games, a big minus
    const ids = await page.evaluate((all) => {
      const P = DP.E.P, L = [], put = (a) => a.forEach((p) => { if (p && !L.includes(p.id)) L.push(p.id); }), by = (f) => P.slice().sort((a, b) => f(b) - f(a));
      put(by((p) => p.n.length).slice(0, 12)); put(by((p) => Math.max(...p.n.split(/[ -]/).map((w) => w.length))).slice(0, 12)); put(by((p) => -p.DV).slice(0, 3)); put(by((p) => p.DV).slice(0, 3)); put(by((p) => (p.inj ? p.inj.join('').length : 0)).slice(0, 8)); put(P.filter((p) => !p.gm && p.ytd).slice(0, 6)); put(P.filter((p) => p.ct === 'MNR' && !p.ytd).slice(0, 8)); put(P.filter((p) => p.fd || p.wv).slice(0, 4)); put(P.filter((p) => !p.nt && !p.t).slice(0, 3));
      ['Oliver Ekman-Larsson', 'Jesperi Kotkaniemi', 'Connor Bedard', 'Jake Walman'].forEach((n) => put(P.filter((p) => p.n === n)));
      if (all) { put(P.filter((p) => p.gm)); put(P.filter((p, i) => i % 9 === 0)); } return L;
    }, !scheme && theme === 'dark');
    for (let i = 0; i < ids.length; i += 40) for (const r of await page.evaluate(look, ids.slice(i, i + 40))) ok(!r.bad.length, dev + ', ' + r.n + ' ' + r.id, r.bad);
    ok(ids.length > (scheme || theme === 'light' ? 40 : 400), dev + ': enough players', ids.length);
    // a team may call itself anything: a name that is too long at the smallest size ends in "…" before the salary
    const long = await page.evaluate(() => { const p = DP.E.P.find((x) => x.gm && x.sal26 > 0), N = DP.E.teamName, was = N[p.gm]; return ['THE GREAT WHITE NORTH WARRIORS OF MILWAUKEE', "L'Équipe Fantôme d'Île-à-la-Crosse", 'A'].map((n) => { N[p.gm] = n; const w = DP.cardPicture(p).words, t = w.find((x) => x.t === 'Team'), c = w.find((x) => x.t === 'Contract'), l = w.filter((x) => x.y > t.y + 10 && x.y < t.y + 30 && x.x < c.x)[0]; N[p.gm] = was; return [l.t, n.startsWith(l.t.replace('…', '')) && l.x + l.w < c.x - 5 && (l.t === n || l.t.length > 14)]; }); });
    ok(long.every((x) => x[1]) && long[0][0].endsWith('…') && long[2][0] === 'A', dev + ': a very long team name stops before the salary', long);
    // its ground is the page's, and what is written on it can be read
    const px = await page.evaluate((id) => { const c = DP.cardPicture(DP.E.byId[id]), d = c.getContext('2d').getImageData(4, c.height - 4, 1, 1).data; return ['rgb(' + d[0] + ', ' + d[1] + ', ' + d[2] + ')', getComputedStyle(document.body).backgroundColor]; }, ids[0]); ok(px[0] === px[1], dev + ': the reader\'s own colors', px);
    if (scheme) { ok(!errs.length, dev + ': no errors', errs.slice(0, 3)); await S.ctx.close(); continue; }

    // the button, in every look
    await page.evaluate(() => { window.__t = []; window.__f = []; DP.U.copy = (t) => window.__t.push(t); navigator.canShare = () => true; navigator.share = (d) => { window.__f.push(d); return Promise.resolve(); }; });
    const id = ids.find((x) => x === '*04y4m*') || ids[0], sel = '[data-cardpic="' + id + '"]';
    for (const k of await page.evaluate(() => DP.CARD_LOOKS.map((x) => x[0]))) { const b = await page.evaluate(([id, k]) => { DP.U.store.set('cardLook', k); DP.quickView(id); const m = document.querySelector('#modal-bg'), b = [...m.querySelectorAll('[data-cardpic]')], c = m.querySelector('[data-chat^=player]'); return [b.length, b[0] && b[0].textContent, !!c && c.nextElementSibling === b[0], document.documentElement.scrollWidth - innerWidth]; }, [id, k]); ok(b[0] === 1 && b[1] === 'Save as a picture' && b[2] && b[3] <= 0, dev + ', ' + k + ': the button beside "Copy for the chat"', b); }
    await page.evaluate((id) => { DP.U.store.set('cardLook', 'hat'); DP.quickView(id); }, id); await page.waitForTimeout(600); await page.locator('#modal-bg ' + sel).scrollIntoViewIfNeeded(); await page.locator('#modal-bg ' + sel).click(); await page.waitForSelector('#modal-bg #sh-text'); await page.waitForTimeout(700);
    const m = await page.evaluate(async (id) => {
      const M = document.querySelector('#modal-bg'), i = M.querySelector('img'), a = M.querySelector('a[download]'), r = i.getBoundingClientRect(), b = [...M.querySelectorAll('.controls .btn')].map((x) => x.getBoundingClientRect()), buf = new Uint8Array(await (await fetch(a.href)).arrayBuffer()), im = new Image(); im.src = a.href; await im.decode();
      return { h: M.querySelector('h2').textContent, alt: i.alt, w: [im.naturalWidth, im.naturalHeight], png: [...buf.slice(1, 4)].map((x) => String.fromCharCode(x)).join(''), kb: Math.round(buf.length / 1024), file: a.download, same: a.href === DP.cardPicture(DP.E.byId[id]).toDataURL('image/png'), ratio: Math.abs(r.width / r.height - im.naturalWidth / im.naturalHeight), seen: r.top >= 0 && b.every((x) => x.bottom <= innerHeight && x.top >= r.bottom && x.right <= innerWidth), tall: r.height, n: b.length };
    }, id);
    ok(m.png === 'PNG' && m.w[0] === 1080 && m.same && m.kb < 900 && /^dynasty-puck-[a-z0-9-]+\.png$/.test(m.file), dev + ': the file is the picture', m); ok(m.ratio < 0.02 && m.seen && m.tall >= 300 && m.n === 3, dev + ': the preview is whole, and its buttons on the screen', m);
    await page.click('#sh-text'); ok(await page.evaluate((id) => window.__t.pop() === DP.chat.player(DP.E.byId[id]), id), dev + ': "Copy as text" is the text for the chat');
    await page.click('#sh-share'); await page.waitForFunction(() => window.__f.length, null, { timeout: 5000 }).catch(() => {}); ok(await page.evaluate(() => { const f = window.__f[0] && window.__f[0].files; return !!f && f.length === 1 && f[0].type === 'image/png' && f[0].size > 50000 && /\.png$/.test(f[0].name); }), dev + ': Share hands the file to the phone');
    ok(!errs.length, dev + ': no errors', errs.slice(0, 3)); await S.ctx.close();
  }
  // a browser that can't: no canvas, one that may not be read, one that hands out noise
  for (const [why, stop] of [['no canvas', () => { window.HTMLCanvasElement.prototype.getContext = () => null; }], ['no reading', () => { window.HTMLCanvasElement.prototype.toDataURL = () => { throw new Error('no'); }; }], ['noise', () => { const g = window.CanvasRenderingContext2D.prototype.getImageData; window.CanvasRenderingContext2D.prototype.getImageData = function (...a) { const d = g.apply(this, a); d.data.forEach((x, i) => { d.data[i] = x ^ 37; }); return d; }; }]]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await ctx.newPage(), errs = []; page.on('pageerror', (e) => errs.push(e.message)); await ctx.route(/^https?:/, (r) => r.abort()); await ctx.addInitScript(stop);
    await page.goto('file://' + require('path').resolve(process.env.DP_ROOT || require('path').join(__dirname, '..', '..'), 'index.html') + '#/players'); await page.waitForFunction(() => window.DP && DP.CARDS && DP.whySlot && DP.cardPicture, null, { timeout: 30000 });
    const r = await page.evaluate(() => { const p = DP.E.P.find((x) => x.gm && x.ytd); DP.quickView(p.id); const m = document.querySelector('#modal-bg'); return [m.querySelectorAll('[data-cardpic]').length, m.querySelectorAll('[data-chat^=player]').length, !!m.querySelector('.qv-b'), DP.canDraw()]; });
    ok(r[0] === 0 && r[1] === 1 && r[2] && r[3] === false && !errs.length, why + ': no button, the card as ever', [r, errs.slice(0, 2)]); await ctx.close();
  }
  // every team against every other, with the longest lines the scoreboard writes
  { const S = await K.open({ browser, team: 'ROO', first: 'live' }), page = S.page; await page.waitForFunction(() => window.DP && DP.drawCard, null, { timeout: 30000 });
    const r = await page.evaluate(() => {
      const X = window.CanvasRenderingContext2D.prototype, t0 = X.fillText, T = DP.E.teams, near = [], cut = [], M = document.createElement('canvas').getContext('2d'); let box = [], n = 0;
      X.fillText = function (s, x, y) { const m = this.measureText(s), up = m.actualBoundingBoxAscent, down = m.actualBoundingBoxDescent; box.push({ s: String(s), l: x - m.actualBoundingBoxLeft, r: x + m.actualBoundingBoxRight, t: y - up, b: y + down }); return t0.apply(this, arguments); };
      try { T.forEach((a, i) => { const rows = T.filter((b) => b !== a).map((b, k) => ({ kind: 'game', a, b, sa: k % 2 ? 7 : '67%', sb: k % 2 ? 11 : '28%', win: k % 3 ? a : b, note: ['3 tied', '1 tied · ' + DP.U.teamName(b) + ' 69% to win', '3 tied · ' + DP.U.teamName(a) + ' 67% to win, 12 more games left', ''][(i + k) % 4] }));
        box = []; DP.drawCard({ title: 'T', rows }); let at = box.findIndex((x) => x.s === 'T') + 1;
        rows.forEach((g) => { const L = []; [a, g.b].forEach((t) => { if (!(window.Path2D && DP.U.badgeOf(t))) at++; }); for (let k = 0; k < (g.note ? 4 : 3); k++) L.push(box[at++]); n++;
          // (330: what is there beside a score like 7 – 11; with a wider font, as on GitHub's machines, the longest name may lose its end)
          M.font = '700 29px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'; [a, g.b].forEach((t, j) => { if (g.sa === 7 && /…/.test(L[j].s) && M.measureText(DP.U.teamName(t)).width <= 330) cut.push(L[j].s); });
          L.slice(0, 2).forEach((x) => L.slice(2).forEach((y) => { if (Math.min(x.r, y.r) - Math.max(x.l, y.l) > -8 && Math.min(x.b, y.b) - Math.max(x.t, y.t) > -3) near.push(x.s + ' | ' + y.s); })); }); }); } finally { X.fillText = t0; }
      return { n, near, cut }; });
    ok(r.n > 150 && !r.near.length && !r.cut.length, 'a week as a picture: every name whole, and clear of the score and of the line under it', { n: r.n, near: r.near.length, first: r.near.slice(0, 3), cut: r.cut.slice(0, 2) }); await S.ctx.close(); }
  await browser.close(); console.log(fails ? fails + ' of ' + n + ' FAILED' : 'all ' + n + ' checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
