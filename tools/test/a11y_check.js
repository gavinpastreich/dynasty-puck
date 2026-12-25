// Can everyone use the site? Every page on a phone and a computer, in both themes, and the main jobs with the keyboard alone:
//   node tools/test/a11y_check.js              all of it, about two minutes; exit 1 on a finding
//   node tools/test/a11y_check.js cap,form     these pages only (no keyboard jobs)
//   node tools/test/a11y_check.js --phone      one part of it (all.js runs the three side by side): every page and a running
//                                              practice auction on a phone, --desk the same on a computer, --keys the keyboard
//                                              jobs, the questions and "less motion"
//   AXE=path/to/axe.min.js                     also runs the axe rules on every page (the file is not in the repository)
// On each page: text against what is behind it (4.5:1, large text 3:1), controls without a name or with only a sign for one,
// headings that skip a level, labels that point nowhere, a focus ring on every kind of control, things to tap under 24 px
// (44 px for the main button of a page), and with the browser's text at 200% on a phone: nothing off the side or cut off.
'use strict';
if (process.env.DP_BROWSER && !/^(chromium|http)$/.test(process.env.DP_BROWSER)) { console.log('✓ runs in Chromium only (the keyboard and the text size are Chromium\'s here)'); process.exit(0); }
const fs = require('fs');
const K = require('./page_kit.js');
const ARG = process.argv.slice(2), ONLY = (ARG.find((a) => !a.startsWith('--')) || '').split(',').filter(Boolean), PART = ['--phone', '--desk', '--keys'].filter((a) => ARG.includes(a)), on = (p) => !PART.length || PART.includes(p);
const AXE = process.env.AXE ? fs.readFileSync(process.env.AXE, 'utf8') : null, TEAM = 'ROO', t0 = Date.now();
const AUCTION = ['auction-setup', 'auction-plan', 'auction-room', 'auction-teams', 'auction-market', 'auction-board', 'auction-rules', 'auction-results', 'auction-recap?example=1', 'auction-log', 'auction-admin', ...['draft', 'inbox', 'stage', 'chat', 'board', 'sheet', 'desk', 'arena'].map((r) => 'try-rooms?r=' + r)];
const found = {}; let nPages = 0, nLook = 0, nKeys = 0;
const say = (what, where) => { (found[what] = found[what] || new Set()).add(where); };
const ok = (c, m, more) => { nKeys++; if (!c) say('keyboard: ' + m + (more === undefined ? '' : ' (' + JSON.stringify(more).slice(0, 200) + ')'), 'keys'); };

// runs in the page: what is wrong with what is on screen now
function look(o) {
  const out = [], box = document.querySelector('dialog[open]') || (document.querySelector('#modal-bg.open') ? document.getElementById('modal-body') : null), root = box || document.body;
  const push = (k, e, more) => out.push(k + ': ' + name(e) + (more ? ' ' + more : ''));
  const name = (e) => { const c = (typeof e.className === 'string' ? e.className : '').trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.'), t = (e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 24); return e.tagName.toLowerCase() + (c ? '.' + c : '') + (t ? ' "' + t.replace(/\d+/g, '#') + '"' : ''); };
  const shown = (e) => e.getClientRects().length > 0 && e.checkVisibility({ visibilityProperty: true }) && !e.closest('[inert]');
  // ---- colors: read back from a canvas, so any way of writing one works
  const cv = window.__cv = window.__cv || Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }), memo = window.__memo = window.__memo || {};
  const rgba = (c) => { if (memo[c]) return memo[c]; cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return (memo[c] = [d[0], d[1], d[2], d[3] / 255]); };
  const over = (a, b) => { const k = a[3]; return [a[0] * k + b[0] * (1 - k), a[1] * k + b[1] * (1 - k), a[2] * k + b[2] * (1 - k), 1]; };
  const lum = (c) => { const f = (x) => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const stops = (img) => (img.match(/(?:rgba?|color|oklab|oklch|hsla?)\([^()]*\)|#[0-9a-f]{3,8}\b/gi) || []);
  // everything that can be behind an element: one color, or each end of a gradient
  const behind = (e) => {
    if (e.closest('.cl-top .cl-pic, .co-str .cl-pic')) return [rgba(getComputedStyle(e).getPropertyValue('--cb').trim())];   // (the letters in place of a photo stand on the card's slanted band, which no element is)
    const lay = []; let n = e, base = null;
    for (; n && n.nodeType === 1; n = n.parentElement) {
      const s = getComputedStyle(n); let img = null;
      if (s.backgroundImage !== 'none') { const g = stops(s.backgroundImage).map(rgba); if (/url\(/.test(s.backgroundImage) || !g.length) return null; img = g; }
      // the top of a player's card: his club's two colors with a hard edge between them. The words stand on the first, the initials on the second (cards_check.js measures all 32 clubs)
      if (img && n.matches('.cl-top, .co-slim, .tcd-w, .co-big .cl-pic')) img = [rgba(s.getPropertyValue(e.matches('.noimg') && n.matches('.cl-top, .co-slim') ? '--cb' : '--ca').trim())];
      const c = rgba(s.backgroundColor); if (img) lay.push(img); if (c[3] > 0) lay.push([c]);
      if (c[3] >= .999 || (img && img.every((x) => x[3] >= .999))) { base = true; break; }
      if (s.position === 'fixed' && !base) { /* what lies under a floating box can't be told from here */ }
    }
    let bs = [rgba(document.documentElement.dataset.theme === 'light' ? '#fff' : '#0d1117')];
    for (let i = lay.length - 1; i >= 0; i--) { const nx = []; lay[i].forEach((c) => bs.forEach((b) => nx.push(over(c, b)))); bs = nx.slice(0, 8); }
    return bs;
  };
  const dim = (e) => { let k = 1; for (let n = e; n && n.nodeType === 1; n = n.parentElement) k *= +getComputedStyle(n).opacity; return k; };
  if (o.contrast) {
    const seen = new Set(), w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let t;
    while ((t = w.nextNode())) {
      if (!t.nodeValue.trim()) continue; const e = t.parentElement; if (seen.has(e)) continue; seen.add(e);
      if (/^(SCRIPT|STYLE|OPTION|NOSCRIPT|TITLE)$/.test(e.tagName) || !shown(e) || e.closest('[disabled], [aria-disabled="true"], label:has(:disabled)')) continue;
      const s = getComputedStyle(e), svg = e instanceof SVGElement, r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
      const bs = behind(svg ? e.ownerSVGElement || e : e); if (!bs) continue;
      if (svg && e.tagName !== 'text' && e.tagName !== 'tspan') continue;
      if (svg && e.closest('[data-on]')) continue;   // (a label drawn on a mark of its own color)
      const c = rgba(svg ? s.fill : s.color).slice(), op = dim(e); c[3] *= op; const px = parseFloat(s.fontSize), big = px >= 24 || (px >= 18.66 && +s.fontWeight >= 700), sign = !/[\p{L}\p{N}]/u.test(e.textContent), need = big || sign ? 3 : 4.5; if (op < .02) continue;   // (a star, an arrow: a sign, 3:1; one that shows on hover or focus only)
      const worst = Math.min(...bs.map((b) => ratio(over(c, b), b)));
      out.n = (out.n || 0) + 1;
      if (worst < need - .02) push('faint text (' + document.documentElement.dataset.theme + ')', e, worst.toFixed(1) + ':1 needs ' + need);
    }
    root.querySelectorAll('input[placeholder], textarea[placeholder]').forEach((e) => { if (!shown(e) || e.disabled) return; const s = getComputedStyle(e, '::placeholder'), bs = behind(e); if (!bs) return; const c = rgba(s.color).slice(); c[3] *= +s.opacity; const x = Math.min(...bs.map((b) => ratio(over(c, b), b))); if (x < 4.48) push('faint hint in a box (' + document.documentElement.dataset.theme + ')', e, '"' + e.placeholder.slice(0, 20) + '" ' + x.toFixed(1) + ':1'); });
  }
  if (o.names) {
    const byId = (s) => String(s || '').split(/\s+/).filter(Boolean).map((i) => document.getElementById(i)), text = (e) => { let s = ''; e.childNodes.forEach((n) => { if (n.nodeType === 3) s += n.nodeValue; else if (n.nodeType === 1 && n.getAttribute('aria-hidden') !== 'true') s += n.getAttribute('aria-label') || (n.tagName === 'IMG' ? n.alt : n.tagName === 'svg' ? (n.querySelector('title') || {}).textContent || '' : ' ' + text(n)); }); return s; };
    const nm = (e) => { const l = byId(e.getAttribute('aria-labelledby')).filter(Boolean).map(text).join(' ') || e.getAttribute('aria-label') || (e.labels && [...e.labels].map(text).join(' ')) || (/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) ? (/^(submit|button|reset)$/.test(e.type) ? e.value : '') : text(e)) || e.title || ''; return l.replace(/\s+/g, ' ').trim(); };
    root.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=option], [tabindex="0"]').forEach((e) => {
      if (!shown(e) || e.closest('[aria-hidden="true"]')) { if (shown(e) && e.closest('[aria-hidden="true"]') && e.tabIndex >= 0) push('a control hidden from screen readers', e); return; }
      const n = nm(e); if (!n) push('no name', e, e.id ? '#' + e.id : e.outerHTML.slice(0, 80)); else if (!/[\p{L}\p{N}]/u.test(n) && !e.title) push('only a sign for a name', e, '"' + n + '"');
    });
    root.querySelectorAll('img').forEach((e) => { if (shown(e) && !e.hasAttribute('alt')) push('a picture without alt', e, e.outerHTML.slice(0, 80)); });
    ['aria-labelledby', 'aria-describedby', 'aria-controls', 'for'].forEach((a) => root.querySelectorAll('[' + a + ']').forEach((e) => { if (shown(e) && byId(e.getAttribute(a)).some((x) => !x) && !(a === 'aria-controls' && e.getAttribute('aria-expanded') === 'false')) push(a + ' points nowhere', e, e.getAttribute(a)); }));
    const ids = {}; root.querySelectorAll('[id]').forEach((e) => { if (e.closest('svg')) return; if (ids[e.id]) push('the same id twice', e, e.id); ids[e.id] = 1; });
    // headings: one h1, no level left out
    const main = box || document.getElementById('main'), lv = (e) => +(e.getAttribute('aria-level') || e.tagName[1]), H = [...main.querySelectorAll('h1, h2, h3, h4, h5, h6, [role=heading]')].filter((e) => shown(e) && !e.closest('[aria-hidden=true]') && e.textContent.trim()), n1 = H.filter((e) => lv(e) === 1).length;
    if (!box && n1 !== 1) out.push('headings: ' + n1 + ' h1 on the page');
    H.forEach((e, i) => { const a = i ? lv(H[i - 1]) : box ? lv(e) : 0, b = lv(e); if (b > a + 1) push('a heading level left out: h' + a + ' then h' + b, e); });
    // a list, table or tab bar has only what belongs in it
    root.querySelectorAll('ul, ol').forEach((e) => { if (shown(e) && !e.getAttribute('role') && [...e.children].some((c) => !/^(LI|SCRIPT|TEMPLATE)$/.test(c.tagName))) push('something in a list that is not an item', e); });
    root.querySelectorAll('[role=tablist]').forEach((e) => { if (shown(e) && !e.querySelector('[role=tab]')) push('a tab bar without tabs', e); });
    root.querySelectorAll('[role=tab]').forEach((e) => { if (shown(e) && !e.closest('[role=tablist]')) push('a tab outside a tab bar', e); });
  }
  if (o.focus) {
    const was = document.activeElement, kinds = {}, y = scrollY; if (was) was.blur();
    root.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary, [tabindex]:not([tabindex="-1"])').forEach((e) => {
      if (!shown(e) || e.disabled) return; const k = e.tagName + '|' + (typeof e.className === 'string' ? e.className.replace(/\b(on|sorted)\b/g, '').trim() : '') + '|' + (e.parentElement ? e.parentElement.className : ''); if (kinds[k]) return; kinds[k] = 1;
      const look1 = (x) => { const s = getComputedStyle(x); return [s.outlineStyle === 'none' || parseFloat(s.outlineWidth) < 1 ? '' : s.outlineWidth + s.outlineColor, s.boxShadow, s.borderColor, s.backgroundColor].join('|'); }, wrap = e.closest('label') || e.parentElement;
      const a = look1(e) + look1(wrap); e.focus({ preventScroll: true, focusVisible: true }); if (document.activeElement !== e) return;
      const s = getComputedStyle(e), b = look1(e) + look1(wrap); if (a === b) { push('no focus ring', e); return; }
      if (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 1) { const bs = behind(e.parentElement || e), c = rgba(s.outlineColor); if (bs && Math.min(...bs.map((q) => ratio(over(c, q), q))) < 2.98) push('a focus ring that is hard to see', e); }
    });
    if (was && was.focus) was.focus({ preventScroll: true }); if (document.activeElement && document.activeElement !== was) document.activeElement.blur(); scrollTo(0, y);
  }
  if (o.touch) {
    // what a tap can hit: the element's box and any larger area it answers to
    const all = [...root.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], th.sortable')].filter((e) => shown(e) && !e.disabled), box2 = (e) => (e.closest('label') || e).getBoundingClientRect();
    const mid = all.map((e) => { const r = box2(e); return [r.left + r.width / 2, r.top + r.height / 2, r]; });
    // what stays on the screen (the tab bar) lies over whatever line of the page is there just now: not a neighbour of it
    const bar = all.map((e) => { for (let x = e; x && x !== document.body; x = x.parentElement) if (getComputedStyle(x).position === 'fixed') return true; return false; });
    // where a tap really lands: some small controls answer to more than they show (::after)
    const reach = (e, d) => { e.scrollIntoView({ block: 'center' }); const z = box2(e), x = z.left + z.width / 2, c = z.top + z.height / 2, hit = (y) => { const q = document.elementFromPoint(x, y); return !!q && (q === e || e.contains(q)); }; return hit(c - d) && hit(c + d); };
    all.forEach((e, i) => {
      const r = mid[i][2]; if (r.width < 1 || r.height < 1) return;
      if (e.matches('.btn.primary') && r.height < 43.5 && !reach(e, 21)) push('a main button under 44 px', e, Math.round(r.height) + ' px high');
      if (r.width >= 23.5 && r.height >= 23.5) return;
      if (e.tagName === 'A' && getComputedStyle(e).display === 'inline' && e.parentElement && e.parentElement.textContent.trim().length > e.textContent.trim().length + 3) return;   // a link inside a sentence
      // small is fine with room around it: a 24 px circle on it touches no other target
      const [cx, cy] = mid[i]; const near = mid.some((q, j) => { if (j === i || bar[i] !== bar[j] || all[j].contains(e) || e.contains(all[j])) return false; const dx = Math.max(q[2].left - cx, 0, cx - q[2].right), dy = Math.max(q[2].top - cy, 0, cy - q[2].bottom); return dx * dx + dy * dy < 143; });
      if (near && !(r.width >= 23.5 && reach(e, 11))) { const c = String(e.className).trim().split(/\s+/)[0]; out.push('too small to tap: ' + e.tagName.toLowerCase() + (c ? '.' + c : '') + ', ' + Math.round(r.height) + ' px high, in ' + (() => { const q = e.closest('[class]:not(' + (c ? '.' + CSS.escape(c) : 'a') + ')'); return q ? q.tagName.toLowerCase() + '.' + String(q.className).split(' ')[0] : '-'; })()); }
    });
  }
  if (o.zoom) {
    const d = document.documentElement, W = d.clientWidth;
    // who widens the page: go down to the smallest part without which it fits (what reaches furthest is often a row that scrolls on its own)
    if (d.scrollWidth > W + 1) {
      const over = d.scrollWidth - W; let at = document.body;
      for (let g = 0; g < 25; g++) { let hit = null; for (const k of at.children) { if (!k.style || !k.getClientRects().length) continue; const was = k.style.display; k.style.display = 'none'; const w = d.scrollWidth; k.style.display = was; if (w <= W + 1) { hit = k; break; } } if (!hit) break; at = hit; }
      out.push('text at 200%: ' + (over > 30 ? 'more than 30' : 'a few') + ' px off the side, ' + name(at) + (at.parentElement ? ' in ' + String(at.parentElement.className || at.parentElement.tagName).slice(0, 40) : ''));
    }
    // words cut off by a box of a fixed height
    root.querySelectorAll('button, a.btn, .tab, h1, h2, h3, .badge, .pill, .stat, .callout, label').forEach((e) => { if (!shown(e)) return; const s = getComputedStyle(e); if (/hidden|clip/.test(s.overflowY) && e.clientHeight > 2 && e.scrollHeight > e.clientHeight + 4 && s.webkitLineClamp === 'none') push('text at 200%: cut off', e); });
  }
  return { out: [...new Set(out)], n: out.n || 0 };
}
const audit = async (P, where, o) => {
  const r = await P.evaluate('(' + look.toString() + ')(' + JSON.stringify(o) + ')'); nLook += r.n; r.out.forEach((x) => say(x, where));
  if (AXE && !o.zoom) { await P.evaluate(() => DP.focusScrollers()); await P.evaluate(AXE); (await P.evaluate(() => window.axe.run(document, { preload: false, runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'], rules: { region: { enabled: false } } }).then((v) => v.violations.map((q) => q.id + ' ' + q.nodes[0].target.join(' ') + ' ' + ((q.nodes[0].any[0] || {}).message || '').slice(0, 120))))).forEach((x) => say('axe: ' + x, where)); }
};

const theme = (P, t) => P.evaluate((x) => { document.documentElement.dataset.theme = x; }, t);
// one page at one size: names, headings and focus once, colors in both themes, then (phone) taps and large text
async function onePage(S, h, phone) {
  const P = S.page, at = h + (phone ? ' (phone)' : ''); await K.go(P, h); nPages++;
  await theme(P, 'dark'); await audit(P, at, { contrast: 1, names: 1, focus: !phone, touch: phone });
  await theme(P, 'light'); await audit(P, at, { contrast: 1, focus: !phone && /^(home|styleguide|trade|mypage|auction-room)$/.test(h) }); await theme(P, 'dark');
  if (phone) { S.cd = S.cd || await S.ctx.newCDPSession(P); await S.cd.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } }); await P.waitForTimeout(30); await audit(P, at, { zoom: 1 }); await S.cd.send('Page.setFontSizes', { fontSizes: { standard: 16, fixed: 13 } }); }   // the browser's own text size, doubled
  S.errs.splice(0).forEach((e) => say(e, at));
}

// ---- the main jobs with the keyboard alone
async function keyboard(browser) {
  const S = await K.open({ browser, first: 'home' }), P = S.page, key = (k) => P.keyboard.press(k);
  const on = (sel) => P.evaluate((q) => { const a = document.activeElement; return !!(a && a.matches(q)); }, sel), inside = (sel) => P.evaluate((q) => { const a = document.activeElement; return !!(a && a.closest(q)); }, sel);
  const seen = () => P.evaluate(() => { const a = document.activeElement; if (!a || a === document.body) return false; const r = a.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight; });
  // Tab until the thing is reached (at most n presses); every stop on the way has to be on screen
  const tabTo = async (sel, n, back) => { let lost = 0; for (let i = 0; i < n; i++) { if (await on(sel)) return { i, lost }; await key(back ? 'Shift+Tab' : 'Tab'); if (!await seen()) lost++; } return null; };
  const trapped = async (sel, n) => { for (let i = 0; i < n; i++) { await key('Tab'); if (!await inside(sel)) return false; } for (let i = 0; i < 3; i++) { await key('Shift+Tab'); if (!await inside(sel)) return false; } return true; };

  // pick a team: the question opens by itself on a first visit
  await P.waitForTimeout(150);
  ok(await inside('#picker-bg.open'), 'pick a team: the question has the keyboard');
  ok(await trapped('#picker-bg', 18), 'pick a team: Tab stays in the question');
  ok(await tabTo('[data-team="SPG"]', 20), 'pick a team: every team can be reached'); await key('Enter'); await K.settle(P);
  ok(await P.evaluate(() => DP.state.team === 'SPG' && !document.querySelector('#picker-bg.open')), 'pick a team: Enter picks it');
  ok(!await P.evaluate(() => document.activeElement === document.body), 'pick a team: the keyboard is still somewhere afterwards');
  await P.focus('#teambtn'); await key('Enter'); await P.waitForTimeout(60); await key('Escape'); await P.waitForTimeout(80);
  ok(await on('#teambtn') && !await P.$('#picker-bg.open'), 'pick a team: Escape closes it and gives the button back');

  // find a player: "/" , a name, Enter
  await P.evaluate(() => { if (document.activeElement) document.activeElement.blur(); }); await key('/');
  ok(await on('#gsearch'), 'find a player: "/" goes to the search box');
  await P.keyboard.type('draisaitl'); await P.waitForTimeout(250);
  ok(await P.evaluate(() => { const i = document.getElementById('gsearch'), l = document.getElementById('gresults'); return /Draisaitl/.test(l.textContent) && i.getAttribute('aria-expanded') === 'true' && i.getAttribute('aria-controls') === 'gresults'; }), 'find a player: the box says it has a list open');
  await key('ArrowDown'); ok(await P.evaluate(() => { const a = document.getElementById('gsearch').getAttribute('aria-activedescendant') || (document.activeElement.closest('#gresults') ? 'x' : ''); return a === 'x' || !!document.getElementById(a); }), 'find a player: the arrow keys pick from the list, and a screen reader is told which'); await key('ArrowUp');
  await key('Enter'); await P.waitForTimeout(250); await K.settle(P);
  ok(await P.evaluate(() => /Draisaitl/.test((document.querySelector('#modal-bg.open') ? document.querySelector('#modal-body h2') : document.querySelector('#main h1')).textContent || '')), 'find a player: Enter opens him');
  if (await P.$('#modal-bg.open')) { ok(await inside('#modal-bg'), 'find a player: the card has the keyboard'); ok(await trapped('#modal-bg', 40), 'find a player: Tab stays in the card'); await key('Escape'); await P.waitForTimeout(120); }

  // a player's quick view from a table, and back to the same name
  await K.go(P, 'players'); await P.focus('#main tbody a[data-pid]'); const who = await P.evaluate(() => document.activeElement.textContent); await key('Enter'); await P.waitForTimeout(200);
  ok(await inside('#modal-bg.open'), 'a name in a table: Enter opens the card and the card has the keyboard'); await key('Escape'); await P.waitForTimeout(150);
  ok(await P.evaluate((w) => document.activeElement && document.activeElement.textContent === w, who), 'a name in a table: Escape gives the name back');
  // sort a table: the heading is a stop, and says how it is sorted
  await P.focus('#main th.sortable'); const s0 = await P.evaluate(() => document.activeElement.getAttribute('aria-sort')); await key('Enter');
  ok(await P.evaluate((b) => { const a = document.activeElement; return a.matches('th.sortable') && a.getAttribute('aria-sort') !== b; }, s0), 'a table: Enter on a heading sorts by it and stays there');

  // set up a trade: a list that adds what you pick must open for the arrow keys, not take the first name
  await K.go(P, 'trade?t=SPG,ROO'); await P.focus('[data-add="SPG"]'); await key('ArrowDown'); await P.waitForTimeout(150);
  ok(await P.evaluate(() => !document.querySelector('#tr-cols [data-rm]')), 'trade: the first press of an arrow key only opens the list');
  await key('ArrowDown'); await key('Enter'); await P.waitForTimeout(250); await K.settle(P);
  ok(await P.evaluate(() => document.querySelectorAll('#tr-cols .pl').length) === 1, 'trade: a player is added with the arrow keys and Enter', await P.evaluate(() => document.querySelectorAll('#tr-cols .pl').length));
  ok(await on('[data-add="SPG"]') || await inside('#tr-cols'), 'trade: the keyboard is still at the list afterwards');
  ok(await tabTo('[data-add="ROO"]', 12), 'trade: the other team\'s list is a few stops on'); await key('ArrowDown'); await P.waitForTimeout(100); await key('ArrowDown'); await key('Enter'); await P.waitForTimeout(250); await K.settle(P);
  ok(await P.evaluate(() => document.querySelectorAll('#tr-cols .pl').length) === 2 && await P.evaluate(() => document.getElementById('tr-res').textContent.length > 100), 'trade: both sides in, and the result is on the page');
  ok(await tabTo('#tr-cols [data-rm]', 14, true), 'trade: the ✕ of a player can be reached'); await key('Enter'); await K.settle(P);
  ok(await P.evaluate(() => document.querySelectorAll('#tr-cols .pl').length) === 1 && !await P.evaluate(() => document.activeElement === document.body), 'trade: Enter takes him out, and the keyboard is still somewhere');

  // check the lineup: past the menu with the skip link, take a starter out
  await K.go(P, 'matchup'); await P.reload(); await P.waitForFunction(() => window.DP && document.querySelector('.lineup [data-out]')); await P.evaluate(() => { document.activeElement.blur(); }); await key('Tab');
  ok(await on('.skip'), 'lineup: the first stop is "Skip to content"'); await key('Enter'); ok(await inside('#main'), 'lineup: it goes past the menu');
  const l = await tabTo('.lineup [data-out]', 60); ok(l && !l.lost, 'lineup: every stop on the way to a starter\'s ✕ is on screen', l);
  const n0 = await P.evaluate(() => document.querySelectorAll('.lineup [data-out]').length); await key('Enter'); await K.settle(P);
  ok(n0 > 20 && await P.evaluate(() => /[?&](x|out)=|out/i.test(location.hash) || !!document.querySelector('[data-in], [data-back], #m-reset, [data-clear]')) && !await P.evaluate(() => document.activeElement === document.body), 'lineup: Enter takes the starter out, and the keyboard is still somewhere');

  // change a My Page block, and answer the site's questions
  await K.go(P, 'mypage'); await P.focus('#mp-edit'); await key('Enter'); await K.settle(P);
  const names = () => P.evaluate(() => [...document.querySelectorAll('#main .mw .mw-head')].map((x) => x.textContent.slice(0, 18)).slice(0, 4)), b0 = await names();
  ok(await tabTo('[data-mv="1"]', 40), 'My Page: a block\'s "move later" can be reached'); await key('Enter'); await K.settle(P); const b1 = await names();
  ok(b1[0] === b0[1] && b1[1] === b0[0], 'My Page: Enter moves the block', [b0, b1]); ok(await inside('.mw'), 'My Page: the keyboard is still on the block');
  S.errs.splice(0).forEach((e) => say(e, 'keys')); await S.ctx.close();
}

// ---- questions, motion, and the practice auction while it runs
async function rest(browser) {
  // the site's questions are answered by hand here, so this page has no ask_kit
  const ctx = await browser.newContext({ viewport: K.DESK, reducedMotion: 'reduce' }), P = await ctx.newPage(), key = (k) => P.keyboard.press(k); await ctx.route(/^https?:/, (r) => r.abort());
  await ctx.addInitScript((t) => { try { localStorage.setItem('dp_team', JSON.stringify(t)); } catch (e) { /* no storage */ } }, TEAM);
  await P.goto(K.URL0 + '#/rules'); await P.waitForFunction(() => window.DP && document.querySelector('#main .foot'));
  const active = () => P.evaluate(() => { const a = document.activeElement; return a ? (a.id || a.value || a.tagName) : ''; });
  await P.focus('#themebtn'); await P.evaluate(() => { DP.ui.ask('Clear it? It stops bidding.', 'Clear it', { careful: true }).then((r) => { window.__r = String(r); }); }); await P.waitForTimeout(60);
  ok(await active() === 'no', 'a question: a careful one starts on "Cancel"', await active());
  let in1 = true; for (let i = 0; i < 6; i++) { await key('Tab'); if (!await P.evaluate(() => { const a = document.activeElement; return a === document.body || !!a.closest('dialog.ask'); })) in1 = false; } ok(in1, 'a question: Tab never reaches the page behind it');
  await P.waitForTimeout(300); await key('Escape'); await P.waitForTimeout(80); ok(await P.evaluate(() => window.__r) === 'null' && await active() === 'themebtn', 'a question: Escape is "no" and gives the keyboard back', [await P.evaluate(() => window.__r), await active()]);
  await P.evaluate(() => { DP.ui.ask('Undo the bid? It is taken back.', 'Undo it', { input: '', label: 'Reason' }).then((r) => { window.__r = String(r); }); }); await P.waitForTimeout(350); await audit(P, 'a question', { contrast: 1, names: 1, focus: 1 }); await P.keyboard.type('typed wrong'); await key('Enter'); await P.waitForTimeout(80);
  ok(await P.evaluate(() => window.__r) === 'typed wrong' && await active() === 'themebtn', 'a question with a line to type: Enter sends it and gives the keyboard back');
  // nothing moves for someone who asked for less motion
  const moving = () => P.evaluate(() => document.getAnimations().filter((a) => { const t = a.effect && a.effect.getComputedTiming(); return t && t.duration > 50 && a.playState === 'running'; }).map((a) => (a.animationName || a.transitionProperty) + ' on ' + (a.effect.target.className || a.effect.target.tagName)));
  for (const h of ['home', 'live', 'players', 'mypage']) { await K.go(P, h); const m = await moving(); if (m.length) say('moves although less motion was asked for: ' + m[0], h); }
  await P.evaluate(() => { document.querySelectorAll('.livedot').length || document.getElementById('main').insertAdjacentHTML('beforeend', '<span class="livedot">x</span>'); document.getElementById('livebtn').classList.add('loading'); DP.quickOpen && DP.quickOpen(DP.E.P[0].id); }); let m = await moving(); if (m.length) say('moves although less motion was asked for: ' + m[0], 'the quick view, the live dot');
  await P.evaluate(() => { DP.ui.closeModal(); document.getElementById('livebtn').classList.remove('loading'); }); m = await P.evaluate(() => DP.U.glide ? DP.U.glide() : 'smooth'); if (m !== 'auto') say('a page glides to a card although less motion was asked for', 'scrolling');
  await ctx.close();
}
async function auctionPages(browser, phone) {
  const S = await K.open({ browser, team: TEAM, phone }), P = S.page;
  await K.go(P, 'auction-setup?practice=1'); await P.click('#aur-pf button'); await P.waitForFunction(() => DP.AU && DP.AU.v && DP.AU.live === 'practice', null, { timeout: 15000 }); await P.waitForTimeout(700);
  for (const h of AUCTION) await onePage(S, h, phone);
  await S.ctx.close();
}

(async () => {
  if (require.main !== module) return;
  const browser = await K.chromium.launch();
  for (const phone of [false, true]) {
    if (!on(phone ? '--phone' : '--desk')) continue;
    const S = await K.open({ browser, team: TEAM, phone });
    const R = ONLY.length ? ONLY : (await K.routes(S.page)).concat(['team/' + TEAM + '?view=season', 'team/' + TEAM + '?view=strat', 'team/' + TEAM + '?view=roster', 'draft?tab=day', 'player/*05w9c*', 'player/*0457k*', 'cats?view=mine', 'rules?view=methods', 'mypage?edit=1', 'matchup?view=try', 'try-cards?view=build']);
    for (const h of R) await onePage(S, h, phone);
    if (!ONLY.length) { await K.go(S.page, 'players'); await S.page.evaluate(() => DP.quickOpen(DP.E.P[0].id)); await S.page.waitForTimeout(250); await audit(S.page, 'the quick view' + (phone ? ' (phone)' : ''), { contrast: 1, names: 1, focus: !phone, touch: phone }); }
    await S.ctx.close();
    if (!ONLY.length) await auctionPages(browser, phone);
  }
  if (!ONLY.length && on('--keys')) { await keyboard(browser); await rest(browser); }
  await browser.close();
  const L = Object.keys(found).sort(); L.forEach((k) => { const w = [...found[k]]; console.log('✗ ' + k + '   [' + w.slice(0, 4).join(', ') + (w.length > 4 ? ' +' + (w.length - 4) + ' more' : '') + ']'); });
  console.log((L.length ? '✗ ' : '✓ ') + nPages + ' page views, ' + nLook + ' texts against their background, ' + nKeys + ' keyboard steps, ' + L.length + ' findings (' + Math.round((Date.now() - t0) / 1000) + ' s)');
  process.exit(L.length ? 1 : 0);
})().catch((e) => { console.log('✗ the check stopped: ' + e.message.split('\n')[0]); Object.keys(found).forEach((k) => console.log('✗ ' + k + ' [' + [...found[k]].slice(0, 3).join(', ') + ']')); process.exit(1); });
