// the auction's views with parts left out (A.leave and A.fromServer in auction-core.js), held against the whole ones. Every
// view that a page or a stand-in for one puts together has to be, letter for letter, the one the server sends to somebody who
// said nothing about what it has. Used by check_auction_random.js (link), auction_soak.js and auction_network_check.js
// (follow, watch). stale: a page planted wrong, that keeps an old list of sales under the new one's hash: it has to be noticed
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module');
const CORE = path.join(__dirname, '..', '..', 'assets', 'js', 'auction-core.js');
const GOOD = 'now[k] = [hashOf(k, txt), txt, ODD.test(txt)];', BAD = "now[k] = [hashOf(k, txt), k === 'done' && had[k] ? had[k][1] : txt, ODD.test(txt)];";
const plant = (src) => { if (src.split(GOOD).length !== 2) throw new Error('view_kit: no place for the planted fault in auction-core.js'); return src.replace(GOOD, BAD); };
let bad = null;
const staleCore = () => { if (!bad) { const m = new Module(CORE); m.filename = CORE; m.paths = []; m._compile(plant(fs.readFileSync(CORE, 'utf8')), CORE); bad = m.exports; } return bad; };
// a view as text, but for the moment it was made
const text = (v) => { const n = v.now; if (n !== undefined) v.now = 0; const t = JSON.stringify(v); if (n !== undefined) v.now = n; return t; };

// one page and its line to the server, without either: change(view, r) is called at each change of the auction with a function
// that makes the page's own view, r a random number function. Messages arrive, wait, get lost or come twice, and the line drops
function link(A, page) {
  const P = page || A, n = { put: 0, whole: 0, miss: 0, lost: 0 }; let have = null, line = null;
  const got = (raw, whole, box, from) => {
    const d = P.fromServer(raw, box);
    if (box.miss) { if (d.view) return 'a view was given out with a part missing'; n.miss++; have = null; return null; }
    const left = Object.keys(d.left || {}).length; if (left) n.put++; else n.whole++; have = box.has;
    return JSON.stringify(d.view) === JSON.stringify(P.fromServer(whole).view) ? '' : 'a view put together (' + from + ', ' + left + ' parts left out) isn\'t the whole one';
  };
  const make = (view, h) => { const v = view(), whole = JSON.stringify({ view: view() }), x = A.leave(v, h); return { raw: JSON.stringify({ view: v, left: x.left }), whole, have: x.have }; };
  const ask = (view, from) => { const box = { has: have }, m = make(view, A.haveOf(P.haveTxt(have))); return got(m.raw, m.whole, box, from); };
  const change = (view, r) => {
    let e = '';
    if (!line) line = { have: A.haveOf(P.haveTxt(have)), box: { has: have }, q: [] };
    const m = make(view, line.have); line.have = m.have; line.q.push(m);
    if (r() < 0.04 && line.q.length) { line.q.splice(Math.floor(r() * line.q.length), 1); n.lost++; }
    if (r() < 0.05) line.q.push(line.q[line.q.length - 1]);
    if (r() < 0.7) while (line && line.q.length) { const x = line.q.shift(); if (!x) continue; e = got(x.raw, x.whole, line.box, 'the stream'); if (e) return e; if (e === null) { line = null; e = ask(view, 'asked again'); if (e !== '') return e || 'a part was missing from an answer that had to be whole'; } }
    if (r() < 0.1) { e = ask(view, 'asked'); if (e) return e; if (e === null) return 'a part this page said it has was missing from the answer'; }
    if (r() < 0.03) line = null;
    return '';
  };
  return { change, n };
}

// a live stream read the way the room reads it. o: {url, tok, parts: 1 (says what it has), A, on(tag, text, left), gone()}. It opens
// another one whenever it ends (until the sign-in does), and says at its start what it still has, as the room does. n: messages, bytes, views put together, missing
function follow(o) {
  const A = o.A || require(CORE), n = { msgs: 0, bytes: 0, put: 0, whole: 0, miss: 0 }; let on = true, has = null, ctl = null;
  const post = (p, b) => fetch(o.url + p, { method: 'POST', headers: { Authorization: 'Bearer ' + o.tok, 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json());
  const run = async () => {
    while (on) {
      try {
        const t = await post('/api/ticket', {}); if (/sign/i.test(t.err || '')) { on = false; return; } if (!t.ok) throw new Error(t.err); ctl = new AbortController(); const box = o.parts ? { has } : null;
        const r = await fetch(o.url + '/api/events?ticket=' + t.ticket + '&seq=999999999' + (o.parts ? '&have=' + encodeURIComponent(A.haveTxt(has)) : ''), { signal: ctl.signal }), rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
        for (;;) {
          const x = await rd.read(); if (x.done) break; buf += dec.decode(x.value, { stream: true });
          for (let i; (i = buf.indexOf('\n\n')) >= 0;) {
            const m = buf.slice(0, i); buf = buf.slice(i + 2); if (!/^event: s\n/.test(m)) continue;
            n.msgs++; n.bytes += Buffer.byteLength(m) + 2; const d = A.fromServer(m.slice(m.indexOf('data: ') + 6), box);
            if (box && box.miss) { n.miss++; has = null; ctl.abort(); break; }
            if (box) has = box.has; const left = Object.keys(d.left || {}).length; if (left) n.put++; else n.whole++; me.last = text(d.view); o.on(d.view.tag, me.last, left);
          }
        }
      } catch (e) { /* the server is away, or the stream was ended */ }
      if (on) await new Promise((r) => setTimeout(r, 60));
    }
  };
  const me = { n, last: '', live: () => on, stop: async () => { on = false; if (ctl) ctl.abort(); await p; } }, p = run(); return me;
}

// what was seen, held against the whole ones: whole(tag, text) for each that came whole, seen(who, tag, text or its hash). A number
// can stand for two auctions (an older copy of the folder put back): either will do
function ledger() {
  const A = require(CORE), W = new Map(), S = [];
  return { whole: (tag, t) => { if (!W.has(tag)) W.set(tag, new Set()); W.get(tag).add(A.partHash(t)); }, seen: (who, tag, h) => S.push([who, tag, h.charAt(0) === '{' ? A.partHash(h) : h]),
    sum: () => { let same = 0, wrong = 0, alone = 0; const who = {}, first = []; S.forEach(([w, tag, h]) => { const x = W.get(tag); if (!x) alone++; else if (x.has(h)) { same++; who[w] = (who[w] || 0) + 1; } else { wrong++; if (first.length < 3) first.push(w + ' at ' + tag); } }); return { same, wrong, alone, who, first }; } };
}
// a browser page: every auction it takes over goes to on(tag, hash of its text), and window.__parts counts the answers with parts left
// out and the ones it couldn't use. Before the page is opened. (window.__saw = 0 holds it for a while)
async function watch(pg, on, stale) {
  await pg.exposeFunction('__sawView', on);
  if (stale) await pg.route('**/auction-core.js*', async (q) => { const x = await q.fetch(); await q.fulfill({ response: x, body: plant(await x.text()) }); });
  await pg.addInitScript(() => {
    window.__parts = { put: 0, whole: 0, miss: 0 }; window.__saw = 1;
    const t = setInterval(() => {
      const AU = window.DP && window.DP.AU, A = window.DPA; if (!AU || !A || !AU.h) return; clearInterval(t); let cur = AU.v; const real = A.fromServer;
      const saw = (v) => { if (!v || !v.tag || !window.__saw || (AU.conn && AU.conn.mode !== 'server')) return; const n = v.now; v.now = 0; const x = JSON.stringify(v); v.now = n; window.__sawView(v.tag, A.partHash(x)); };
      Object.defineProperty(AU, 'v', { configurable: true, enumerable: true, get: () => cur, set: (v) => { cur = v; saw(v); } }); saw(cur);
      A.fromServer = (raw, box) => { const d = real(raw, box); if (box && box.miss) window.__parts.miss++; else if (d && d.view) window.__parts[d.left && Object.keys(d.left).length ? 'put' : 'whole']++; return d; };
    }, 2);
  });
}
module.exports = { link, follow, ledger, watch, staleCore, plant, text };
