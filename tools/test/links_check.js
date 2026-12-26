// Does every link and button lead somewhere? On every page, with no team picked and with one:
//  - a link inside the site opens a page that exists, for a player and team that exist, and that page draws (each
//    different link is opened once; players and teams by a sample, the rest by looking them up)
//  - a link to a file of the site (calendars, PDFs) has that file; a link out is a well-formed address (not fetched)
//  - a button does something when pressed: the page, the address, the clipboard, a download, a window, focus or saved data
//    changes. Each kind of button once a page.
//  - no name is escaped twice ("Beginner&#39;s Luck")
//  - no page has more than three different links or buttons with the same short name, or a heading that skips a level
//   node tools/test/links_check.js [ROO]          (about two minutes; exit 1 on a finding)
//   node tools/test/links_check.js --pages=cap,trade  only these pages;  --links / --buttons  only that half
const fs = require('fs'), path = require('path');
const K = require('./page_kit.js');
const opt = (f) => process.argv.includes(f), TEAM = process.argv.slice(2).find((a) => !/^--/.test(a)) || 'ROO';
const ONLY = (process.argv.find((a) => /^--pages=/.test(a)) || '').slice(8).split(',').filter(Boolean);
const LINKS = !opt('--buttons'), BUTTONS = !opt('--links');

(async () => {
  const t0 = Date.now(), bad = {}, say = (kind, what, where) => { const k = kind + ': ' + what; (bad[k] = bad[k] || new Set()).add(where); };
  let nPages = 0, nLinks = 0, nOpened = 0, nButtons = 0, nOut = 0;
  const targets = {};   // a different link inside the site -> the first page that has it
  const browser = await K.chromium.launch();
  for (const team of [null, TEAM]) {
    const S = await K.open({ team, browser }), page = S.page, who = team ? '' : ' (no team picked)';
    // the fantasy app's pages (app-…) and the auction room have their own checks; the room is opened for errors only
    const routes = ONLY.length ? ONLY : (await K.routes(page)).filter((r) => r !== 'player');
    const subs = team && !ONLY.length ? ['team/' + encodeURIComponent(team) + '?view=season', 'team/' + encodeURIComponent(team) + '?view=strat', 'team/' + encodeURIComponent(team) + '?view=roster', 'cats?view=mine', 'cap?view=room', 'player/*05w9c*', 'player/*0457k*'] : [];
    if (team) await page.evaluate(() => {
      // what a press can do besides changing the page, written down instead of done
      const W = window.__did = { n: 0 }, hit = (k) => { W.n++; W.last = k; };
      window.open = () => { hit('window'); return null; }; window.print = () => hit('print'); window.confirm = () => { hit('confirm'); return false; }; window.prompt = () => { hit('prompt'); return null; }; window.alert = () => hit('alert');
      const clip = { writeText: () => { hit('copy'); return Promise.resolve(); }, write: () => { hit('copy'); return Promise.resolve(); } }; try { Object.defineProperty(navigator, 'clipboard', { value: clip, configurable: true }); } catch (e) { /* the button's own message counts */ }
      try { navigator.share = () => { hit('share'); return Promise.resolve(); }; } catch (e) { /* not there */ }
      const ex = document.execCommand; document.execCommand = function () { hit('copy'); return ex.apply(document, arguments); };
      const ck = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.hasAttribute('download') || /^(blob|data):/.test(this.href)) { hit('download'); return undefined; } return ck.apply(this); };
      const inp = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { hit('input'); if (this.type !== 'file') return inp.apply(this); return undefined; };
      const si = Storage.prototype.setItem; Storage.prototype.setItem = function () { hit('saved'); return si.apply(this, arguments); };
      const sv = Element.prototype.scrollIntoView; Element.prototype.scrollIntoView = function () { hit('scroll'); return sv.apply(this, arguments); };
      const st = window.scrollTo; window.scrollTo = function () { hit('scroll'); return st.apply(window, arguments); };
      new MutationObserver((L) => { if (L.some((m) => !(m.target.closest && m.target.closest('#tip')))) hit('page'); }).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
      document.addEventListener('focusin', () => hit('focus'));
    });
    for (const r of routes.concat(subs)) {
      const stuck = await K.go(page, r).catch((e) => { throw new Error(r + who + ' (after ' + nPages + ' pages): ' + e.message); }); nPages++;
      S.errs.splice(0).forEach((e) => say('error', e, r + who)); if (stuck) say('stuck', stuck, r + who);
      // heard one after the other (a screen reader's list of links), "Open, Open, Open" says nothing: each needs its own name
      // (aria-label); and headings don't skip a level
      if (LINKS && team) (await page.evaluate(() => {
        const o = [], seen = {}, vis = (e) => e.getClientRects().length > 0; let last = 0;
        document.querySelectorAll('#main a[href], #main button, #main summary').forEach((e) => { if (!vis(e) || e.closest('[inert]')) return; const n = (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' '); if (n.length < 14) (seen[n] = seen[n] || new Set()).add(e.getAttribute('href') || Math.random()); });
        Object.keys(seen).forEach((n) => { if (seen[n].size > 3 && !/^\d|^[A-Z]{2,3}[\d-]*$|^no pick$/.test(n)) o.push(seen[n].size + ' different things called "' + n + '"'); });
        document.querySelectorAll('#main h1, #main h2, #main h3, #main h4, #main h5, #main [role=heading]').forEach((h) => { if (!vis(h)) return; const l = +(h.getAttribute('aria-level') || h.tagName[1]); if (l > last + 1) o.push('heading level ' + l + ' right after ' + last + ': "' + h.textContent.trim().slice(0, 40) + '"'); last = l; });
        return o;
      })).forEach((x) => say('for a screen reader', x, r));
      // a name escaped twice: "Beginner&#39;s Luck" in a tooltip of Contracts & Cap
      if (LINKS) (await page.evaluate(() => {
        const o = new Set(), E = /.{0,30}&(amp|lt|gt|quot|#\d+);.{0,20}/, at = (t) => { const m = E.exec(t || ''); if (m) o.add(m[0]); };
        document.querySelectorAll('#main [title], #main [aria-label], #main [placeholder]').forEach((e) => { at(e.title); at(e.getAttribute('aria-label')); at(e.placeholder); }); document.querySelectorAll('#main [data-tip]').forEach((e) => { const d = document.createElement('div'); d.innerHTML = e.dataset.tip; at(d.textContent); }); at(document.querySelector('#main').textContent);
        return [...o];
      })).forEach((x) => say('escaped twice', x, r + who));
      if (LINKS) {
        const L = await page.evaluate(() => {
          document.querySelectorAll('[data-more="all"]').forEach((b) => { if (b.getClientRects().length) b.click(); });
          const o = []; document.querySelectorAll('a').forEach((a) => {
            if (a.parentNode === document.body && /^blob:/.test(a.href)) return;   // a download just started: its link goes away by itself
            const h = a.getAttribute('href'), t = (a.textContent || a.getAttribute('aria-label') || a.title || '').replace(/\s+/g, ' ').trim().slice(0, 50), out = /^https?:/i.test(h || '');
            let why = null;
            if (h === null) { if (!a.dataset || !Object.keys(a.dataset).length) why = 'a link with no address and nothing attached'; }
            else if (/^#\//.test(h)) {
              let seg, id; try { seg = h.slice(2).split('?')[0].split('/'); id = seg[1] && decodeURIComponent(seg[1]); } catch (e) { why = 'an address the browser can\'t read'; seg = ['']; }
              if (seg[0] && !Object.prototype.hasOwnProperty.call(DP.pages, seg[0])) why = 'no such page';
              else if (seg[0] === 'player' && !(id && DP.E.byId[id])) why = 'no such player';
              else if (seg[0] === 'team' && id && !DP.E.rosters[id]) why = 'no such team';
              const q = {}; (h.split('?')[1] || '').split('&').forEach((x) => { const kv = x.split('='); try { q[kv[0]] = decodeURIComponent(kv[1] || ''); } catch (e) { why = 'an address the browser can\'t read'; } });
              (/^(matchup|tape|preview)$/.test(seg[0]) ? ['team', 'a', 'b'] : ['team']).forEach((k) => { if (q[k] && !DP.E.rosters[q[k]]) why = 'no such team in ' + k + '='; });
              if (/undefined|null|NaN|\[object/.test(h)) why = 'a made-up part in the address';
            } else if (/^#/.test(h)) { const was = location.hash; a.click(); if (location.hash !== was) { location.hash = was; why = 'the site reads this address as a page'; } }   // fine when a click is handled (skip to the content)
            else if (out) { try { const u = new URL(h); if (!/\./.test(u.hostname) || /\s/.test(h) || /undefined|null|NaN|\[object/.test(h)) why = 'not a well-formed address'; if (a.target === '_blank' && !/noopener|noreferrer/.test(a.rel)) why = 'opens a window that can steer this one (rel="noopener" missing)'; } catch (e) { why = 'not a well-formed address'; } }
            else if (!/^(mailto|webcal|blob|data|sms|tel|ntfy):/i.test(h)) o.push({ file: h, t }); else if (/undefined|null|NaN|\[object|\s/.test(h.slice(0, 200)) && !/^(data|blob):/.test(h)) why = 'not a well-formed address';
            if (!t && !a.querySelector('img,svg') && a.getClientRects().length) why = why || 'a link with nothing to read';
            o.push({ h: h || '', t, why, out });
          }); return o;
        });
        L.forEach((x) => {
          if (x.file !== undefined) { const f = path.join(K.ROOT, decodeURIComponent(x.file.split(/[?#]/)[0])); if (!fs.existsSync(f)) say('link', x.file + ' "' + x.t + '": no such file', r + who); return; }
          nLinks++; if (x.out) nOut++;
          if (x.why) say('link', x.h.slice(0, 120) + ' "' + x.t + '": ' + x.why, r + who);
          else if (/^#\//.test(x.h)) { const k = x.h.slice(2); if (!targets[k]) targets[k] = r; }
        });
      }
      if (BUTTONS && team) {
        await K.go(page, r);
        for (let i = 0; i < 80; i++) {
          // the next kind of button on the page not pressed yet
          const b = await page.evaluate((first) => {
            const X = window.__btn = first ? {} : window.__btn, vis = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
            const sig = (e) => e.tagName + '|' + String(e.className).replace(/\b(on|open|active|sel|ghost)\b/g, '').trim() + '|' + Object.keys(e.dataset).sort().join(',') + '|' + (e.tagName === 'SUMMARY' ? '' : (e.textContent || '').replace(/[\d.,$%+-]+/g, '#').replace(/\s+/g, ' ').trim().slice(0, 30));
            const seen = {};
            const e = [...document.querySelectorAll('#main button, #main summary, #main [role="button"], #main th[data-s], #main input[type="button"]')].find((x) => {
              if (!vis(x) || x.disabled || x.getAttribute('aria-disabled') === 'true') return false;
              if (/\bon\b/.test(x.className) || x.getAttribute('aria-pressed') === 'true' || x.getAttribute('aria-selected') === 'true' || x.getAttribute('aria-current')) return false;   // already chosen
              // many buttons that differ only by the player or team on them: one stands for all
              const k0 = x.tagName + '|' + x.className + '|' + Object.keys(x.dataset).sort().join(','); seen[k0] = (seen[k0] || 0) + 1;
              const k = sig(x); if (X[k]) return false; if (Object.keys(x.dataset).length && Object.keys(X).filter((q) => q.indexOf(k0) === 0).length >= 6) return false; X[k] = 1; return true;
            });
            if (!e) return null;
            window.__did.n = 0; window.__e = e; return { t: (e.textContent || e.title || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 50), c: e.tagName.toLowerCase() + '.' + e.className, h: location.hash };
          }, i === 0);
          if (!b) break; nButtons++;
          const did = await page.evaluate(async () => {
            const h = location.hash, d = window.__did; try { window.__e.click(); } catch (e) { return 'threw ' + e.message; }
            for (const w of [25, 60, 250, 900]) { if (d.n || location.hash !== h) return 'ok'; await new Promise((f) => setTimeout(f, w)); }
            return d.n || location.hash !== h ? 'ok' : 'nothing';
          });
          if (did !== 'ok') say('button', '"' + b.t + '" (' + b.c + '): ' + (did === 'nothing' ? 'nothing happens' : did), r);
          S.errs.splice(0).forEach((e) => say('error', e + ' after pressing "' + b.t + '"', r));
          // back to the page as it was, for the next one
          const moved = await page.evaluate((h) => { const m = document.querySelector('#modal-bg.open'); if (m) DP.ui.closeModal(true); if (DP.closePicker) DP.closePicker(); return location.hash !== h; }, b.h);
          if (moved) { const st = await K.go(page, b.h.slice(2)); if (st) say('stuck', st, r + ' after "' + b.t + '"'); }
        }
        // choices the presses saved (My Page's layout, hidden cards, stars) don't carry over to the next page
        await page.evaluate((t) => { Object.keys(localStorage).forEach((k) => { if (k !== 'dp_team' && !/^dp_(aur|dr)_link$/.test(k)) localStorage.removeItem(k); }); DP.U.store.set('team', t); DP.state.team = t; }, team);
      }
    }
    if (LINKS && team) {
      // every different place the links go, opened once: players by 40, teams by all 14, plus every page-with-options link by kind
      const kind = {}, list = [];
      Object.keys(targets).forEach((k) => { const g = k.split('?'), base = g[0].split('/')[0], q = (g[1] || '').split('&').map((x) => x.split('=')[0]).sort().join(','), kk = base + '|' + (g[0].split('/')[1] ? 'x' : '') + '|' + q; kind[kk] = (kind[kk] || 0) + 1; const max = base === 'player' && !q ? 40 : base === 'team' ? 14 : 6; if (kind[kk] <= max) list.push(k); });
      for (const k of list) {
        const st = await K.go(page, k); nOpened++;
        const x = await page.evaluate(() => { const m = document.getElementById('main'), t = (m.innerText || '').replace(/\s+/g, ' ').trim(); return { n: t.length, wrong: /Something went wrong rendering|There is no page called/.test(t), junk: t }; });
        if (st) say('stuck', st, '#/' + k + ' (linked from ' + targets[k] + ')');
        if (x.n < 120) say('blank', '#/' + k, 'linked from ' + targets[k]); if (x.wrong) say('page', '#/' + k + ' doesn\'t draw', 'linked from ' + targets[k]);
        const j = x.junk.match(K.JUNK); if (j) say('text', '"' + x.junk.slice(Math.max(0, j.index - 30), j.index + 30) + '"', '#/' + k);
        S.errs.splice(0).forEach((e) => say('error', e, '#/' + k + ' (linked from ' + targets[k] + ')'));
      }
    }
    await S.ctx.close();
  }
  await browser.close();
  const B = Object.keys(bad);
  B.forEach((k) => { const w = [...bad[k]]; console.log('✗ ' + k + '   [' + w.slice(0, 4).join(', ') + (w.length > 4 ? ' +' + (w.length - 4) + ' more' : '') + ']'); });
  console.log(`${B.length ? '✗' : '✓'} ${nPages} page views, ${nLinks} links (${Object.keys(targets).length} different places in the site, ${nOpened} opened; ${nOut} out), ${nButtons} buttons pressed, ${B.length} findings (${Math.round((Date.now() - t0) / 1000)} s)`);
  process.exit(B.length ? 1 : 0);
})();
