/* Why a player's dynasty value moved between two nights (tools/value_history.js puts the result in data/values.js; the
   words are DP.whyParts / DP.whyText in assets/js/pages-movers.js; how it works: docs/BUILD_NOTES.md "Why a value moved").

   Tonight's world is held still (replacement level, category weights, the market, the prospect fits: today's engine on
   tonight's data) and one group of the player's own numbers at a time is put back to what it was on the earlier night
   (E.revalue). The change is split over the groups with the Shapley value: each group's effect averaged over every order
   of putting them back, so no order has to be picked and the parts add up. What is left of the change shown is the league:
   everything that moved for everyone.
     p  production     his projected numbers per game (the projection follows what he does in his NHL games)
     g  games          how many games he is projected to play: injuries, scratches, a starter's share of the games, and the games
                       he and his team have played so far (`_tg`: his share of the later seasons' games follows from the two together)
     c  contract       on a roster or not, contract type, salary, years
     e  record         what the prospect model reads: this season's lines in every league, NHL games so far, draft, birth date
     t  the calendar   this season counts only for the part still to play, so it shrinks every week for everybody
   Today's engine does the reading on both nights, so "the model changed" is never a reason. Age isn't one either: the
   engine takes a player's age as of September, so it doesn't move during a season. */
const vm = require('vm');
const r2 = (x) => Math.round(x * 100) / 100;
const MIN = 0.3;                                   // a smaller change is "no real change": no reason is filed
const GAMES = ['av', 'pre', 'ig', 'mis', 'al', 'inj', 'ytd', '_tg'], DEAL = ['gm', 'ct', 'sal', 'c'], RECORD = ['cgp', 'car', 'h', 'dr', 'dob', 'fxage'];

// one night's data files in today's engine: { E, P: {id: player}, date, rem, DV: {id: value} }
function world(leagueSrc, prospectsSrc, engineSrc, pinNow) {
  const ctx = vm.createContext({ console }); ctx.window = ctx; ctx.self = ctx;
  vm.runInContext(leagueSrc, ctx, { filename: 'data/league.js' });
  vm.runInContext(prospectsSrc, ctx, { filename: 'data/prospects.js' });
  vm.runInContext(engineSrc, ctx, { filename: 'assets/js/engine.js' });
  if (pinNow) ctx.DP.nowOverride = ctx.DP.meta.built + ':00Z';
  return wrap(ctx.DP, true);
}
function wrap(DP, init) {
  const E = DP.E; if (init) E.init();
  // his team's games as of the night his numbers are from, not of the world they are read in: fewer games played against as many
  // team games looked like games missed, and every regular's value seemed to have gone up since
  if (!E._tg) { const tg = E._tg = E.teamGP; E.teamGP = (p) => (p._tg === undefined ? tg(p) : p._tg); }
  E.P.forEach((p) => { p._tg = E._tg(p); });
  const DV = {}; E.P.forEach((p) => { DV[p.id] = p.DV; });
  return { DP, E, P: E.byId, DV, built: DP.meta.built, date: DP.meta.built.slice(0, 10), rem: E.remFrac(), day: E.dayIndex(new Date(DP.meta.built.slice(0, 16) + ':00Z').toLocaleDateString('en-CA', { timeZone: 'America/New_York' })) };
}

// tonight's player b with some groups as they were for a (m = { p, g, c, e }: true = the earlier night's)
function mix(a, b, m) {
  const q = Object.assign({}, b), put = (from, ks) => ks.forEach((k) => { if (from[k] === undefined) delete q[k]; else q[k] = from[k]; });
  put(m.g ? a : b, GAMES); put(m.c ? a : b, DEAL); put(m.e ? a : b, RECORD);
  // before the season the files have no "pre" (the preseason projection): it is that night's projection itself
  if (m.g && !a.pre && b.pre) q.pre = a.p26;
  const R = m.p ? a : b, other = m.p ? b : a, gp = (m.g ? a : b).p26[0], from = R.p26[0] > 0 ? R : other, r = from.p26;
  q.pos = from.pos;
  // projected totals = the rates of one night x the games of the other. No projection at all on one night: there is no
  // rate to put back, and the games carry it ("expected in the NHL now")
  q.p26 = !(gp > 0) || !(r[0] > 0) ? b.p26.map(() => 0) : from.pos === 'G' ? [gp, r[1] / r[0] * gp, r[2], r[3], r[4] / r[0] * gp] : r.map((x, i) => (i ? x / r[0] * gp : gp));
  return q;
}
const js = JSON.stringify;
function differ(a, b) {
  const pick = (p, ks) => js(ks.map((k) => (p[k] === undefined ? null : p[k]))), rate = (p) => js(p.p26[0] > 0 ? (p.pos === 'G' ? p.p26.slice(1) : p.p26.slice(1).map((x) => x / p.p26[0])) : null);
  return { p: a.pos !== b.pos || rate(a) !== rate(b), g: a.p26[0] !== b.p26[0] || pick(a, GAMES) !== pick(b, GAMES),
    c: !a.gm !== !b.gm || pick(a, DEAL.slice(1)) !== pick(b, DEAL.slice(1)), e: pick(a, RECORD) !== pick(b, RECORD) };
}
const FACT = [1, 1, 2, 6, 24, 120];
// a (earlier) -> b (later), both read in the world of W; remA, remB = the share of the season still to play on each night
function split(W, a, b, remA, remB) {
  const d = differ(a, b), on = ['p', 'g', 'c', 'e'].filter((k) => d[k]), out = { p: 0, g: 0, c: 0, e: 0, t: 0 };
  if (remA !== remB) on.push('t');
  const n = on.length, val = [];
  for (let s = 0; s < 1 << n; s++) {              // bit set = that group is the earlier night's
    const m = {}; on.forEach((k, i) => { m[k] = !!(s & (1 << i)); });
    val[s] = W.E.revalue(mix(a, b, m), m.t ? remA : remB);
  }
  on.forEach((k, i) => {
    for (let s = 0; s < 1 << n; s++) {
      if (s & (1 << i)) continue;
      let c = 0; for (let x = s; x; x &= x - 1) c++;
      out[k] += FACT[c] * FACT[n - c - 1] / FACT[n] * (val[s] - val[s | (1 << i)]);
    }
  });
  return out;
}

// ---- the numbers behind the parts: his own, from the two nights' files
const I = { G: 2, A: 3, PIM: 4, SOG: 5, Hit: 7, Blk: 8, Tk: 9, Cor: 10 };
const CODE = { p: ['PtD', 'G', 'A', 'GA2', 'STP'], s: ['SOG'], h: ['Hit'], b: ['Blk'], i: ['PIM'], t: ['Tk'], c: ['Cor'] }, GCODE = { v: ['GAA', 'SV'], w: ['W'], o: ['SHO'] };
const count = (y, k) => (k === 'p' ? y[2] + y[3] : k === 'g' ? y[2] : k === 'a' ? y[3] : y[I[{ s: 'SOG', h: 'Hit', b: 'Blk', i: 'PIM', t: 'Tk', c: 'Cor' }[k]]]);
const SOLID = 5;   // games before a "before" average is worth quoting; under that, his projection on the earlier night
// which of his numbers carried the production part from a to b (in W's world): { by: {code: value}, G, A: goals and assists a game }
function carried(W, a, b, into) {
  if (!(a.p26[0] > 0) || !(b.p26[0] > 0) || a.pos !== b.pos) return;
  const set = b.pos === 'G' ? GCODE : CODE, q = mix(a, b, { p: true }), b1 = mix(a, b, {}); W.E.revalue(q); W.E.revalue(b1);
  if (!q.war || !b1.war) return;
  Object.keys(set).forEach((k) => { into.by[k] = (into.by[k] || 0) + W.E.sum(set[k].map((c) => (b1.war[c] || 0) - (q.war[c] || 0))); });
  if (b.pos !== 'G') { into.G += b1.r.G - q.r.G; into.A += b1.r.A - q.r.A; }
}
// "codes games count before b|j [shots]": what he did in between, against his average before (b) or his projection (j);
// "codes r then now": his projection a game, when nothing he did in between shows it; goalies' save %: "codes games now before
// b|j", or "codes s now then" (this season's so far on both nights: the older files don't have the shots he faced)
function prodFact(sum, a, b, up, oneModel) {
  const G = b.pos === 'G', by = Object.keys(sum.by).map((k) => ({ k, v: sum.by[k] * (up ? 1 : -1) })).filter((x) => x.v > 0).sort((x, y) => y.v - x.v);
  if (!by.length || !(a.p26[0] > 0) || !(b.p26[0] > 0)) return 0;
  let k = by[0].k; const two = by[1] && by[1].v >= 0.35 * by[0].v ? by[1].k : '';
  if (k === 'p') {   // mostly goals, or mostly assists?
    const dg = sum.G * (up ? 1 : -1), da = sum.A * (up ? 1 : -1);
    if (dg > 0 && da < 0.25 * dg) k = 'g'; else if (da > 0 && dg < 0.25 * da) k = 'a';
  }
  const ya = a.ytd, yb = b.ytd, gp0 = ya ? ya[0] : 0, gp = yb ? yb[0] - gp0 : 0, codes = k + two, r1 = (x) => Math.round(x * 10) / 10, r4 = (x) => Math.round(x * 1000) / 1000;
  const refs = (was, proj) => (gp0 >= SOLID ? [[was, 'b'], [proj, 'j']] : [[proj, 'j']]);
  if (k === 'v') {
    const ga = (p) => (p.ytd ? Math.round(p.sa * (1 - p.ytd[3])) : 0), sa = yb && b.sa && (!gp0 || a.sa) ? b.sa - (gp0 ? a.sa : 0) : 0, now = sa > 0 ? 1 - (ga(b) - ga(a)) / sa : null;
    if (gp > 0 && sa > 0) for (const [x, c] of refs(ya && ya[3], a.p26[3])) if (up ? r4(now) > r4(x) : r4(now) < r4(x)) return [codes, gp, r4(now), r4(x), c].join(' ');
    if (gp > 0 && !sa && gp0 >= SOLID && (up ? r4(yb[3]) > r4(ya[3]) : r4(yb[3]) < r4(ya[3]))) return [codes, 's', r4(yb[3]), r4(ya[3])].join(' ');
    return !oneModel || (up ? r4(b.p26[3]) <= r4(a.p26[3]) : r4(b.p26[3]) >= r4(a.p26[3])) ? codes : [codes, 'r', r4(a.p26[3]), r4(b.p26[3])].join(' ');
  }
  if (G) {
    const j = k === 'w' ? 1 : 4, won = yb ? yb[j] - (ya ? ya[j] : 0) : 0;
    if (gp > 0) for (const [x, c] of refs(ya && ya[j] / gp0, a.p26[j] / a.p26[0])) if (up ? won / gp > x : won / gp < x) return [codes, gp, won, r2(x), c].join(' ');
    return codes;
  }
  const rate = (p) => count(p.p26, k) / p.p26[0], n = gp > 0 ? count(yb, k) - (ya ? count(ya, k) : 0) : 0;
  if (gp > 0) for (const [x, c] of refs(ya && count(ya, k) / gp0, rate(a))) {
    if (up ? r1(n / gp) > r1(x) : r1(n / gp) < r1(x)) return [codes, gp, r1(n), r2(x), c].concat(k === 'g' ? [yb[5] - (ya ? ya[5] : 0)] : []).join(' ');
  }
  return !oneModel || (up ? r2(rate(b)) <= r2(rate(a)) : r2(rate(b)) >= r2(rate(a))) ? codes : [codes, 'r', r2(rate(a)), r2(rate(b))].join(' ');
}
// "code projected-games-then now [missed of]" (then = "-" when a projection update moved it in between: the two don't compare): h on the injury list since, s still on it, b off it and playing (i after an illness), o off it,
// c on it but nearer to coming back, m missed games without a listing, x none of these
function gamesFact(W, a, b, up, dayA, dayB, step) {
  const list = (p) => (W.E.injGroup(p) ? 1 : 0), ia = list(a), ib = list(b), his = (b.ytd ? b.ytd[0] : 0) - (a.ytd ? a.ytd[0] : 0);
  let k = up ? (ia && !ib ? (!his ? 'o' : a.inj[1] === 'illness' ? 'i' : 'b') : ia && ib ? 'c' : 'x') : (ib && !ia ? 'h' : ib ? 's' : 'x'), extra = [];
  if (k === 'x' && !up && b.pos !== 'G' && a.nt === b.nt && b.nt) {
    const team = (W.DP.nhl.sched[b.nt] || []).filter((r) => r[0] >= dayA && r[0] < dayB).length;
    if (his >= 0 && team - his > 0 && (team - his > 1 || team < 5)) { k = 'm'; extra = [team - his, team]; }
  }
  return [k, Math.abs(step) >= 0.5 ? '-' : Math.round(a.p26[0]), Math.round(b.p26[0])].concat(extra).join(' ');
}
// "league|games|points|before" (skaters: this season's games in between), "league|g|save % then|now" (goalies), "150" (below)
function recordFact(W, a, b, up) {
  // a young player off his rookie deals leaves the prospect model at 150 NHL games (E.projectYears)
  if ((a.cgp || 0) < 150 && (b.cgp || 0) >= 150 && !b._pros) return '150';
  const id = W.DP.meta.seasonId, by = {};   // this season's lines by league, a traded player's teams together
  const add = (p, k) => (p.car || []).forEach((s) => { if (s[0] !== id || !(s[3] > 0)) return; const o = by[s[1]] || (by[s[1]] = { lg: s[1], a: [0, 0], b: [0, 0] }); o[k][0] += s[3]; o[k][1] += s[6]; o[k][2] = o[k][2] ? 0 : s[6]; });
  add(a, 'a'); add(b, 'b');
  const best = Object.values(by).filter((x) => x.b[0] > x.a[0]).sort((x, y) => (y.b[0] - y.a[0]) * (y.lg === 'NHL' ? W.E.NHLE_NHL_W : 1) - (x.b[0] - x.a[0]) * (x.lg === 'NHL' ? W.E.NHLE_NHL_W : 1))[0];
  if (!best) return 0;
  const o = best.a, s = best.b, gp = s[0] - o[0];
  if (b.pos === 'G') {   // one team's save % each night
    const was = o[0] >= SOLID ? o[2] : 0;
    return s[2] && (!was || (up ? s[2] > was : s[2] < was)) ? [best.lg, 'g', was || '', s[2]].join('|') : 0;
  }
  const pts = s[1] - o[1], before = o[0] >= SOLID ? o[1] / o[0] : null;
  if (before !== null && (up ? pts / gp <= before : pts / gp >= before)) return 0;
  return [best.lg, gp, pts].concat(before === null ? [] : [r2(before)]).join('|');
}

/* reasons for one window. W = tonight's world; segs = [[A, B], ...]: the nights compared, each pair in its own later
   night's world (more than one pair when a projection update in between is left out of the change shown: A to the night
   before it, then from the night of it to tonight, so its step is in nobody's reasons); shown = { id: change shown on the pages };
   -> { id: [p, g, c, e, t (hundredths), facts...] } for every player who moved by MIN or more. The league's part is what
   is left of the change shown. */
function reasons(W, segs, shown) {
  const out = {}, A = segs[0][0], Z = segs[segs.length - 1][1];
  Object.keys(shown).forEach((id) => {
    if (!(Math.abs(shown[id]) >= MIN - 1e-9)) return;
    if (!segs.every((s) => s[0].P[id] && s[1].P[id])) return;
    const x = { p: 0, g: 0, c: 0, e: 0, t: 0 }, by = { by: {}, G: 0, A: 0 }; let step = 0;
    segs.forEach((s, i) => {
      carried(s[1], s[0].P[id], s[1].P[id], by); if (i) step += s[0].P[id].p26[0] - segs[i - 1][1].P[id].p26[0];
      const y = split(s[1], s[0].P[id], s[1].P[id], s[0].rem, s[1].rem); Object.keys(x).forEach((k) => { x[k] += y[k]; }); });
    if (Object.values(x).some((v) => !Number.isFinite(v))) return;
    const a = A.P[id], b = Z.P[id], c = ['p', 'g', 'c', 'e', 't'].map((k) => Math.round(x[k] * 100)), big = (v) => Math.abs(v) >= 100 * MIN - 1e-9 || Math.abs(v) >= 40 * Math.abs(shown[id]);
    // his NHL games count in his projection and in the prospect model; pointing the same way they are one reason on the
    // pages, told with the numbers of the bigger part
    const rec = big(c[3]) || big(c[0]) || big(c[0] + c[3]) ? recordFact(W, a, b, c[3] > 0) : 0, one = c[0] * c[3] > 0 && /^NHL\|/.test(rec || '');
    const made = big(c[0]) || one ? prodFact(by, a, b, c[0] > 0, segs.length === 1) : 0;
    const f = [one ? Math.abs(c[0]) >= 0.25 * Math.abs(c[3]) && big(c[0] + c[3]) && made : big(c[0]) && made,
      big(c[1]) && gamesFact(W, a, b, c[1] > 0, A.day, Z.day, step), (one || big(c[3])) && rec, a.nt && b.nt && a.nt !== b.nt && a.nt].map((x) => x || 0);
    while (f.length && !f[f.length - 1]) f.pop();
    out[id] = c.concat(f);
  });
  return out;
}
module.exports = { world, wrap, mix, split, reasons, MIN };
