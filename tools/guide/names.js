// The links in the league guide's text (guide.html): {{go:address}}, {{go:address|a button there}} and [[address|the name it is given]].
// For shoot.js, which builds the guide, and tools/test/moved_check.js, which checks on every push that the site still has them.
exports.links = (html) => [...html.matchAll(/\[\[([^|\]]+)\|([^\]]+)\]\]/g)].map((x) => ({ a: x[1], name: x[2] })).concat([...html.matchAll(/\{\{go:([^|}]+)(?:\|([^}]+))?\}\}/g)].map((x) => ({ a: x[1], btn: x[2] })));
// (runs in the page) for each address where it is in the menu, [section, page, its button when the page is made of several], and
// every name it goes by; nothing for one that isn't a page
exports.where = (list) => {
  const U = DP.U, R = { where: {}, names: {} };
  if (DP.jumpFind) DP.jumpFind('make room');   // (the search lists the cards)
  list.forEach((a) => {
    const h = U.parseHash('#/' + a), r = h.route, i = DP.pages[r] && DP.pageInfo(r), hub = DP.HUBS.find((x) => x[3].some((t) => t[1].indexOf(r) >= 0)); if (!i || !hub) return;
    const J = (DP.JOINED || []).find((j) => j.r.indexOf(r) >= 0), of = (b) => U.parseHash('#/' + b[0]);
    const b = J && J.b.filter((x) => of(x).route === r && Object.keys(of(x).q).every((k) => String(h.q[k]) === of(x).q[k])).sort((x, y) => y[0].length - x[0].length)[0];
    R.where[a] = [hub[2], J ? J.name : i[2]].concat(b ? [b[1]] : []);
    R.names[a] = [i[2], hub[3].find((t) => t[1].indexOf(r) >= 0)[0]].concat(R.where[a], DP.viewName ? [DP.viewName(r, h.q)] : [],
      (DP.CARDS || []).filter((c) => c[1] === r && Object.keys(c[2]).every((k) => String(h.q[k]) === c[2][k])).map((c) => c[3]));   // a card with a name of its own (jump.js)
  });
  return R;
};
