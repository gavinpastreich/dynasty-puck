/* Dynasty Puck HQ - Style guide: every shared piece of the site once, in both themes. For whoever changes the site next:
   use what is here (assets/app.css, assets/js/ui.js, assets/js/charts.js) before writing a new style. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, C = DP.C, esc = U.esc;
  DP.pages = DP.pages || {};
  var row = function (h) { return '<div class="sg-row">' + h + '</div>'; };
  var sw = function (v, l) { return '<span class="sg-sw"><i style="background:var(--' + v + ')"></i>' + l + '<code>--' + v + '</code></span>'; };
  var btn = function (cls, l, x) { return '<button type="button" class="btn ' + cls + '"' + (x || '') + '>' + l + '</button>'; };

  // [title, when to use it, html(theme)]; the players, teams and numbers are the site's own
  function parts() {
    var E = DP.E, me = DP.state.team || E.teams[0], other = E.teams.filter(function (t) { return t !== me; })[0];
    var ps = DP.players.filter(function (p) { return p.gm === me && p.ct !== 'MNR'; }).sort(function (a, b) { return b.WAR - a.WAR; });
    var hurt = DP.players.filter(function (p) { return p.gm && p.inj; })[0], few = ps.slice(0, 4);
    var ct = ['BID', 'RFA1', 'ELC1', 'MNR', 'FA'];
    return [
      ['Colors', 'The accent (orange, another scheme\'s, or your team\'s color, as chosen in Settings) marks the main button, what is selected, and your team. ' + U.hue('Green, red and yellow') + ' always mean good, bad and careful, and come with a word or a sign.', function () {
        return '<div class="sg-sws">' + sw('bg', 'Page') + sw('card', 'Card') + sw('card2', 'Box in a card') + sw('line', 'Border') + sw('ink', 'Text') + sw('muted', 'Quiet text') + sw('accent', 'Accent') + sw('link', 'Link') + sw('good', 'Good') + sw('warn', 'Careful') + sw('bad', 'Bad') + '</div>';
      }],
      ['Chart colors', 'In this order, never repeated. Checked for the common kinds of color-blindness.', function () {
        return '<div class="sg-sws">' + C.SERIES.map(function (_, i) { return sw('s' + (i + 1), String(i + 1)); }).join('') + '</div>';
      }],
      ['Type', 'Eight sizes, used by name.', function () {
        return [['3xl', 'Big number'], ['2xl', 'Page title'], ['xl', 'Card title'], ['lg', 'Small heading'], ['md', 'Body text'], ['sm', 'Tables and notes'], ['xs', 'Tags'], ['micro', 'Labels']].map(function (x) {
          return '<div class="sg-type"><span style="font-size:var(--fs-' + x[0] + ')">' + x[1] + '</span><code>--fs-' + x[0] + '</code></div>'; }).join('');
      }],
      ['Buttons', 'One main button per card at most.', function () {
        return row(btn('primary', 'Main button') + btn('', 'Button') + btn('', ui.icon('copy') + 'With icon') + btn('ghost', 'Quiet')) + row(btn('sm', 'Small') + btn('on', 'Switched on') + btn('danger', 'Delete') + btn('', 'Not now', ' disabled'));
      }],
      ['Views and filters', 'Views change what the page shows. Pills switch things on and off.', function (th) {
        return row('<div class="seg"><button type="button" class="on">This week</button><button type="button">Season</button><button type="button">Dynasty</button></div>') +
          row(['Trades', 'Results'].map(function (l, i) { return '<label class="tog"><input type="checkbox"' + (i ? '' : ' checked') + '>' + l + '</label>'; }).join('') + '<span class="chip">Tag</span>') +
          '<div class="controls"><label>Position<select id="sg-pos-' + th + '"><option>All positions</option><option>Forwards</option></select></label><label>Name<input id="sg-nm-' + th + '" type="search" placeholder="Filter by name"></label></div>';
      }],
      ['Tags', 'Contracts have a color each. A status is a word on a tint.', function () {
        return row(ct.map(ui.pill).join(' ')) + row('<span class="badge good">safe</span><span class="badge warn">swing</span><span class="badge bad">uphill</span>' + (hurt ? ui.injBadge(hurt) : '') + DP.tierBadge(me));
      }],
      ['Players and teams', 'A player is a photo, the name, then position, NHL team and age. A fantasy team is its badge and full name.', function () {
        return '<ul class="list-plain">' + few.slice(0, 2).map(function (p) { return '<li>' + ui.pcell(p, { pos: 1 }) + '<span class="u-right num"><b>' + U.fmt(p.WAR, 1) + '</b> WAR</span></li>'; }).join('') +
          '<li>' + U.teamChip(me, { link: 1, b: 1 }) + '<span class="u-right num">' + ui.delta(1.4, 1) + '</span></li><li>' + U.teamChip(other, { link: 1 }) + '<span class="u-right num">' + ui.delta(-0.6, 1) + '</span></li></ul>';
      }],
      ['Table', 'Numbers line up on the right. Your team\'s row is tinted. Wide tables scroll inside their card with the first column in place.', function () {
        return '<div class="tbl-wrap"><table class="t"><thead><tr><th>Player</th><th>Contract</th><th class="num">Salary</th><th class="num">WAR</th></tr></thead><tbody>' + few.map(function (p, i) {
          return '<tr' + (i === 1 ? ' class="mine"' : '') + '><td>' + ui.pcell(p, { pos: 1, av: false }) + '</td><td>' + ui.pill(p.ct) + '</td><td class="num">' + U.sal(p.sal26) + '</td><td class="num">' + U.fmt(p.WAR, 1) + '</td></tr>'; }).join('') + '</tbody></table></div>';
      }],
      ['Number tiles', 'The three to six numbers a page is about.', function () {
        return '<div class="stats">' + DP.statTile('Salary cap', U.m(E.CAP), DP.sy(0)) + DP.statTile('Players', String(ps.length), 'not counting minors') + '</div>' + ui.meter(0.62, 'good', '62%');
      }],
      ['Messages', 'Blue explains, ' + U.hue('yellow') + ' asks you to look, ' + U.hue('red') + ' says something is wrong, ' + U.hue('green') + ' says it is done.', function () {
        return '<div class="callout">Lineups lock on Monday.</div><div class="callout warn">' + ui.icon('alert') + ' <b>Two starters</b> have no games this week.</div><div class="callout bad">' + ui.icon('alert') + ' <b>Over the cap</b> once your injured players are back.</div><div class="callout good">' + ui.icon('check') + ' <b>All set.</b> Your best lineup is in.</div>' +
          '<details class="fine"><summary>Small print folds away</summary><p>How a number is worked out goes here, one tap from the number.</p></details><p class="muted">Nothing to show yet: say why, and what will fill it.</p>';
      }],
      ['Questions', 'The site asks its own questions (ui.ask), never the browser\'s pop-up. The first sentence is the question, the button says what it does. On a phone it comes up from the bottom.', function () {
        return '<div class="ask"><h2>Clear this plan?</h2><p>Every player, price and budget in it goes.</p><div class="controls"><button type="button" class="btn primary">Clear it</button><button type="button" class="btn ghost">Cancel</button></div></div>';
      }],
      ['Suggested and typed numbers', 'Gray in a box is the site\'s suggestion. What you type over it is yours, in full color.', function (th) {
        var bx = function (l, v, g) { return '<label>' + l + ' <input type="text" inputmode="decimal" id="sg-' + l.slice(0, 2) + '-' + th + '" value="' + v + '" placeholder="' + g + '"></label>'; };
        return '<div class="aur-gpp">' + bx('Target', '', '4.8') + bx('Stop at', '6.0', '6.1') + '</div>';
      }],
      ['Cards that open', 'On a phone the cards after a page\'s first ones start as a heading and a line on what is inside (data-fold). On a computer they are open.', function (th) {
        return '<div class="card" id="sg-fold-' + th + '" data-fold="What is inside, in a few words"><h2>A card further down</h2><p>What the card says, once it is open.</p></div>';
      }],
      ['Charts', 'Thin lines, quiet grid, values when you point or tap. Your team is the one in the accent color.', function () {
        var cv = E.pickCurve().slice(0, 28), w = C.phone() ? 560 : Math.min(560, (C.full() - 48) / 2);
        return C.lines(cv.map(function (_, i) { return String(i + 1); }), [{ name: 'Value', values: cv.map(function (v) { return +v.toFixed(2); }), area: true }], { width: w, height: 160, maxLabels: 8, title: 'Value of a draft pick by overall number' }) +
          C.hbars(few.map(function (p, i) { return { label: p.n, value: p.WAR, hl: i === 0 }; }), { width: w, title: 'Projected wins above replacement', valW: 44 });
      }]
    ];
  }
  DP.pages.styleguide = {
    title: 'Style guide',
    render: function (el) {
      var P = parts(), th = ['dark', 'light'];
      if (document.documentElement.dataset.theme === 'light') th.reverse();   // the one you are using comes first
      var h = '<div class="page-head"><h1>' + ui.icon('styleguide') + 'Style guide</h1><p class="sub">Every shared piece of the site once, in both themes. New pages are built from these.</p></div>';
      h += P.map(function (x) {
        return '<section class="sg"><h2>' + esc(x[0]) + '</h2><p class="hint">' + esc(x[1]) + '</p><div class="sg-two">' + th.map(function (t) { return '<div class="sg-pane card" data-theme="' + t + '"' + (document.documentElement.dataset.scheme ? ' data-scheme="' + document.documentElement.dataset.scheme + '"' : '') + ' aria-label="' + (t === 'dark' ? 'Dark theme' : 'Light theme') + '" role="group">' + x[2](t) + '</div>'; }).join('') + '</div></section>';
      }).join('');
      h += '<section class="sg"><h2>Icons</h2><p class="hint">Line icons in the color and size of the text beside them. A page keeps its icon in the menu and in its title.</p><div class="card sg-ics">' + Object.keys(ui.ICONS).map(function (k) { return '<span>' + ui.icon(k) + '<small>' + esc(k) + '</small></span>'; }).join('') + '</div></section>';
      el.innerHTML = h;
    }
  };
})();
