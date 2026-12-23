// Random use of every page: clicks, typing, sorting, tabs, menus, back and forward, odd addresses, resizing, themes, on a
// phone and a desktop, from a seed, so every run can be repeated. After each step the page must show no error, no
// "undefined" / "NaN" / "[object Object]", no blank page, nothing stuck loading, no sideways scroll, and typed text
// must not turn into page code.
//   node tools/test/monkey_check.js                    a minute, seed = today's date; exit 1 on a finding
//   node tools/test/monkey_check.js --seed=7 --minutes=30   longer: when the pages run out, the next seed
//   node tools/test/monkey_check.js --replay=phone:cap:7    one page again, printing its steps (each finding names this)
//   --steps=6 a page   --pages=cap,trade only these
// The same page, screen and seed always make the same steps, on their own fresh browser data. The hidden auction pages
// are left out (they have their own checks) unless --pages names them.
const K = require('./page_kit.js');
const arg = (k, d) => { const a = process.argv.find((x) => x.indexOf('--' + k + '=') === 0); return a ? a.slice(k.length + 3) : d; };
const REPLAY = arg('replay', '').split(':'), today = new Date(), SEED = +arg('seed', today.getFullYear() * 1e4 + (today.getMonth() + 1) * 100 + today.getDate());
const STEPS = +arg('steps', REPLAY[0] ? 40 : 6), MS = (REPLAY[0] ? 60 : +arg('minutes', 1)) * 6e4, ONLY = arg('pages', '').split(',').filter(Boolean);
const WORDS = ['a', 'mc', 'sebastian', 'zzzz', '12', '0', '-5', '1e9', '2.75', '<b class="mkx">x</b>', '"\'&', '100%', 'é', ' ', ''];

function rng(str) { let h = 1779033703; for (const c of str) { h = Math.imul(h ^ c.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); } let a = h >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// in the page: one press, choice or word, picked by the numbers u and v; returns what it did
function act(kind, u, v, words) {
  const vis = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.disabled;
  const name = (e) => (e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + ' "' + (e.getAttribute('aria-label') || e.textContent || e.placeholder || e.name || '').replace(/\s+/g, ' ').trim().slice(0, 40) + '"');
  const box = document.querySelector('#modal-bg.open') || (kind === 'menu' ? document.querySelector('header') || document.body : document.getElementById('main'));
  const pick = (sel) => { const L = [...box.querySelectorAll(sel)].filter(vis); return L.length ? L[Math.floor(u * L.length)] : null; };
  if (kind === 'type') {
    const e = pick('input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):not([type=button]), textarea'); if (!e) return null;
    const w = words[Math.floor(v * words.length)]; try { e.focus(); e.value = w; } catch (x) { return null; }
    e.dispatchEvent(new Event('input', { bubbles: true })); if (v * 97 % 1 < 0.7) e.dispatchEvent(new Event('change', { bubbles: true })); if (v * 31 % 1 < 0.3) e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    return 'type ' + JSON.stringify(w) + ' in ' + name(e);
  }
  if (kind === 'menu' && v < 0.5) { if (document.querySelector('#modal-bg.open')) return null; const e = document.getElementById('gsearch'), w = ['mc', 'cap', 'roo', 'zzzz'][Math.floor(v * 8)]; e.focus(); e.value = w; e.dispatchEvent(new Event('input', { bubbles: true })); return 'search for "' + w + '"'; }
  if (kind === 'choose') {
    const e = pick('select, input[type=checkbox], input[type=radio], input[type=range]'); if (!e) return null;
    if (e.tagName === 'SELECT') { if (!e.options.length) return null; e.selectedIndex = Math.floor(v * e.options.length); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return 'choose "' + (e.options[e.selectedIndex] || { text: '' }).text.slice(0, 40) + '" in select' + (e.id ? '#' + e.id : ''); }
    if (e.type === 'range') { e.value = +(e.min || 0) + v * (+(e.max || 100) - +(e.min || 0)); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return 'slide ' + name(e) + ' to ' + e.value; }
    e.click(); return 'tick ' + name(e);
  }
  if (kind === 'key') { const k = ['Escape', 'Enter', 'ArrowDown', 'ArrowRight', '/', '?'][Math.floor(u * 6)]; (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); return 'key ' + k; }
  if (kind === 'hover') { const e = pick('[data-tip], [title], .pc, td, svg rect, svg circle, svg path'); if (!e) return null; ['pointerover', 'mouseover', 'mouseenter', 'mousemove'].forEach((t) => e.dispatchEvent(new MouseEvent(t, { bubbles: true, clientX: 60, clientY: 60 }))); return 'point at ' + name(e); }
  const e = pick(kind === 'sort' ? 'th' : kind === 'tab' ? '[data-tview], [role=tab], .seg button, .tabs button, .tabs a, summary' : 'a, button, summary, [role=button], [data-pid], [data-href], tr[tabindex], th'); if (!e) return null;
  const s = 'press ' + name(e); if (e.click) e.click(); else e.dispatchEvent(new MouseEvent('click', { bubbles: true })); return s;
}
const ADDR = (r, u, v) => { const T = ['?team=nobody', '?w=99', '?w=-3', '?w=abc', '/nobody', '/%E0%A4%A', '?view=nothing', '?p=*zzz*', '?q=%', '?a=1&b=2', '?sort=x&page=9', '?ids=1,2,3,4,5,6', '?y=1999', '?t=ROO,XX']; return (u < 0.8 ? r : 'no-such-page') + T[Math.floor(v * T.length)]; };

(async () => {
  const t0 = Date.now(), browser = await K.chromium.launch(), found = {}; let nRuns = 0, nSteps = 0, seed = SEED, lastSeed = SEED;
  let S = {}; const get = async (scr) => { if (!S[scr]) { S[scr] = await K.open({ browser, phone: scr === 'phone', team: 'ROO' }); S[scr].n = 0;
    await S[scr].page.evaluate(() => {
      // links out of the site and files are not followed; nothing opens a window, prints or asks
      window.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[href]'); if (a && !/^#/.test(a.getAttribute('href'))) e.preventDefault(); }, true);
      window.open = () => null; window.print = () => {}; window.confirm = () => true; window.prompt = () => '5'; window.alert = () => {};
    }); } return S[scr]; };
  const routes = async () => K.routes((await get('desktop')).page);
  const ALL = REPLAY[1] ? [REPLAY[1]] : ONLY.length ? ONLY : (await routes()).concat(['team/ROO?view=season', 'team/ROO?view=strat', 'team/ROO?view=roster', 'player/*05w9c*', 'player/*0457k*', 'cats?view=mine']);

  async function run(r, scr, sd) {
    const X = await get(scr), page = X.page, R = rng(sd + '|' + r + '|' + scr), log = [], id = scr + ':' + r + ':' + sd; nRuns++; lastSeed = sd;
    const size = scr === 'phone' ? K.PHONE : K.DESK; await page.setViewportSize(size);
    const team = R() < 0.25 ? null : await page.evaluate((u) => DP.meta.gms[Math.floor(u * DP.meta.gms.length)].code, R());
    // fresh data for this page: nothing carried over from the page before
    await page.evaluate((t) => { if (document.querySelector('#modal-bg.open')) DP.ui.closeModal(true); localStorage.clear(); sessionStorage.clear(); DP.state.team = t; if (t) DP.U.store.set('team', t); document.documentElement.dataset.theme = 'dark'; if (location.hash !== '#/rules') location.hash = '#/rules'; }, team);
    await K.settle(page, 4000, 60); X.errs.length = 0;
    const check = async (what) => {
      const stuck = await K.settle(page, 9000, 90), out = [];
      X.errs.splice(0).forEach((e) => out.push(e));
      if (stuck) out.push('stuck: ' + stuck);
      const c = await page.evaluate((re) => { const m = document.getElementById('main'), b = document.querySelector('#modal-bg.open') ? document.getElementById('modal-body') : m, t = (b.innerText || '').replace(/\s+/g, ' ').trim(), j = t.match(new RegExp(re)), d = document.documentElement;
        const over = d.scrollWidth - d.clientWidth; let who = ''; if (over > 1) {   // the deepest element without which the page is no longer too wide
          const wide = () => d.scrollWidth - d.clientWidth > 1, without = (e) => { const o = e.style.cssText; e.style.setProperty('display', 'none', 'important'); const r = !wide(); e.style.cssText = o; return r; };
          let e = document.body, c; while (e.children.length < 400 && (c = [...e.children].find((x) => x.style && without(x)))) e = c;
          const cs = getComputedStyle(e), q = e.getBoundingClientRect(), nm = (x) => x ? x.tagName.toLowerCase() + (x.id ? '#' + x.id : '') + '.' + String(x.className.baseVal === undefined ? x.className : x.className.baseVal).trim().replace(/\s+/g, '.') : '';
          who = nm(e) + ' "' + (e.textContent || '').trim().slice(0, 30) + '" in ' + nm(e.parentElement) + ' in ' + nm(e.parentElement && e.parentElement.parentElement) + ', ' + Math.round(q.left) + ' to ' + Math.round(q.right) + ' px, ' + cs.position + ' ' + cs.display + ' overflow ' + cs.overflowX;
          // which remedy would cure it (one run on GitHub then says it: only there is a Safari)
          const st = document.head.appendChild(document.createElement('style')), cures = { 'select overflow hidden': 'select{overflow:hidden!important}', 'label clip': 'label{overflow-x:clip!important}', 'controls clip': '.controls{overflow-x:clip!important}', 'select width 100%': 'select{width:100%!important;max-width:100%!important}', 'main clip': '#main{overflow-x:clip!important}', 'grid stepper': '.stepper{display:grid!important;grid-template-columns:44px minmax(0,1fr) 44px!important}.stepper select{width:100%!important;min-width:0!important}' };
          const W = (x) => x ? x.tagName.toLowerCase() + '.' + String(x.className).split(' ')[0] + ' ' + Math.round(x.getBoundingClientRect().left) + '-' + Math.round(x.getBoundingClientRect().right) : '';
          who += '; around it: ' + [e.parentElement && e.parentElement.parentElement, e.parentElement].concat([...(e.parentElement || e).children]).slice(0, 8).map(W).join(', ') + '; cured by: ' + (Object.keys(cures).filter((k) => { st.textContent = cures[k]; return !wide(); }).join(', ') || 'none of them'); st.remove();
          const sl = e.matches('select') ? e : e.querySelector('select'); if (sl) who += '; select ' + Math.round(sl.getBoundingClientRect().width) + ' wide, inside ' + sl.scrollWidth; }
        return { n: (m.innerText || '').trim().length, junk: j ? t.slice(Math.max(0, j.index - 40), j.index + 40) : null, wrong: /Something went wrong rendering/.test(t) ? t.slice(0, 160) : null, over, who, w: d.clientWidth, inj: !!document.querySelector('.mkx'), h: location.hash }; }, K.JUNK.source);
      if (c.wrong) out.push('broken page: ' + c.wrong); else if (c.n < 80) out.push('blank page at ' + c.h);
      if (c.junk) out.push('on screen: "' + c.junk + '"'); if (c.over > 1) out.push('sideways scroll ' + (c.over > 40 ? 'over 40' : c.over) + ' px at ' + (c.w < 480 ? 'phone' : 'wider') + ' width: ' + c.who); if (c.inj) out.push('typed text became page code');
      if (REPLAY[0]) console.log('  ' + log.length + '. ' + what + '  → ' + c.h + (out.length ? '   ✗ ' + out.join(' | ') : ''));
      out.forEach((o) => { const k = o.replace(/\d+/g, '#').slice(0, 160) + ' @' + c.h.replace(/^#\//, '').split(/[/?]/)[0]; if (!found[k]) { found[k] = { o, id, log: log.slice(), h: c.h, team, n: 1, prev: X.prev }; if (MS > 1e5) console.log('✗ ' + o.slice(0, 260) + '\n    at ' + c.h + ', team ' + team + ', replay ' + id + '\n    ' + log.slice(-6).join(' → ')); } else found[k].n++; });
      return out.length;
    };
    await page.evaluate((x) => { location.hash = '#/' + x; }, r); log.push('open #/' + r);
    const done = async (hit) => { X.prev = id; if (hit || ++X.n > 120) { await X.ctx.close(); S[scr] = null; } };   // a fresh tab after a finding and now and then: nothing one page left behind counts twice
    if (await check('open #/' + r)) return done(true);
    for (let i = 0; i < STEPS; i++) {
      const p = R(), u = R(), v = R(); let did = null;
      if (p < 0.34) did = await page.evaluate(new Function('a', 'return (' + act + ')(...a)'), ['press', u, v, WORDS]);
      else if (p < 0.46) did = await page.evaluate(new Function('a', 'return (' + act + ')(...a)'), ['tab', u, v, WORDS]);
      else if (p < 0.56) did = await page.evaluate(new Function('a', 'return (' + act + ')(...a)'), ['sort', u, v, WORDS]);
      else if (p < 0.67) did = await page.evaluate(new Function('a', 'return (' + act + ')(...a)'), ['choose', u, v, WORDS]);
      else if (p < 0.77) did = await page.evaluate(new Function('a', 'return (' + act + ')(...a)'), ['type', u, v, WORDS]);
      else if (p < 0.80) did = await page.evaluate(new Function('a', 'return (' + act + ')(...a)'), ['key', u, v, WORDS]);
      else if (p < 0.83) did = await page.evaluate(new Function('a', 'return (' + act + ')(...a)'), ['hover', u, v, WORDS]);
      else if (p < 0.86) did = await page.evaluate(new Function('a', 'return (' + act + ')(...a)'), ['menu', u, v, WORDS]);
      else if (p < 0.90) { const back = u < 0.7; did = back ? 'back' : 'forward'; await page.evaluate((b) => { if (b) history.back(); else history.forward(); }, back); await page.waitForTimeout(40); if (await page.evaluate(() => !location.hash || location.hash === '#/rules')) await page.evaluate((x) => { location.hash = '#/' + x; }, r); }
      else if (p < 0.94) { const w = scr === 'phone' ? 340 + Math.floor(u * 110) : 700 + Math.floor(u * 800); await page.setViewportSize({ width: w, height: size.height }); did = 'resize to ' + w; }
      else if (p < 0.96) { await page.evaluate(() => { const b = document.querySelector('#themebtn'); if (b) b.click(); }); did = 'switch theme'; }
      else { const a = ADDR(r.split(/[/?]/)[0], u, v); await page.evaluate((x) => { location.hash = '#/' + x; }, a); did = 'address #/' + a; }
      if (!did) continue; nSteps++; log.push(did);
      if (await check(did) && !REPLAY[0]) return done(true);   // one finding a run: what follows would only repeat it
    }
    return done(false);
  }

  if (REPLAY[0]) await run(REPLAY.slice(1, -1).join(':'), REPLAY[0], +REPLAY[REPLAY.length - 1]);
  else for (; Date.now() - t0 < MS; seed++) {
    const R = rng('order' + seed), order = []; ALL.forEach((r) => ['phone', 'desktop'].forEach((s) => order.push([R(), r, s]))); order.sort((a, b) => a[0] - b[0]);
    for (const [, r, s] of order) { if (Date.now() - t0 >= MS) break;
      try { await run(r, s, seed); } catch (e) { const k = 'the tab stopped answering @' + r; if (!found[k]) found[k] = { o: k + ' ' + e.message.split('\n')[0], id: s + ':' + r + ':' + seed, log: [], h: r, n: 1 }; try { await S[s].ctx.close(); } catch (x) { /* gone */ } S[s] = null; } }
  }
  await browser.close();
  const F = Object.values(found);
  F.forEach((f) => console.log('✗ ' + f.o.slice(0, 300) + (f.n > 1 ? '  (x' + f.n + ')' : '') + '\n    at ' + f.h + ', team ' + f.team + '\n    steps: ' + f.log.join(' → ') + '\n    replay: node tools/test/monkey_check.js \'--replay=' + f.id + '\'' + ' --steps=' + STEPS + (f.log.length < 2 && f.prev ? '   (or left behind by the page before: ' + f.prev + ')' : '')));
  console.log(`${F.length ? '✗' : '✓'} ${nRuns} page runs, ${nSteps} random steps, seeds ${SEED}${lastSeed !== SEED ? '-' + lastSeed : ''}, ${F.length} findings (${Math.round((Date.now() - t0) / 1000)} s)`);
  process.exit(F.length ? 1 : 0);
})();
