/* Dynasty Puck HQ - a team's badge: a shape, a pattern, two colors, and one to three letters, a drawing, or both. One short code says it all, in
   config/league.json (teams[].badge), in a message and in a link:
     shield-stripe-0b2a5c-f2b632-crown      shape-pattern-first color-second color-letters (up to three) or a drawing (four letters and more)
     free-plain-14613a-ffd54a-gator-WG      a drawing with the letters on a ribbon below it; "free" is a logo without a frame
   read() takes nothing else: a code it doesn't know is null, and the team keeps the plain square with its letters (U.teamBadge in util.js).
   Sixteen drawings are in here; badge-art.js has many more and adds them with more(). read(code, true) also takes a code whose drawing isn't here.
   parts() works a badge out once, as a list of filled or stroked paths in a box of 48 by 48; svg() and paint() draw that list, on a page and
   in a shared picture. No page and no storage in here. The letters are paths too (LET), so they look the same on every phone.
   Contrast is worked out: the letters have 4.5 to 1 on whatever is right behind them. Test: tools/test/check_badge.js */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(function () { return require('./paint.js'); }); else root.BADGE = make(function () { return root.PAINT; }); })(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  var NEED = 4.5, DARK = '#161b22', own = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  // ---- the shapes: an outline of points and curves (M L C Q Z only, every number of a pair), where letters go [x, y, width, height] and a drawing
  // [x, y, size], both again for a pattern that keeps to the lower part (its height: low), yb where a drawing goes above a ribbon if not at RIB.y
  var K = 0.5523, ring = function (x, y, a, b) { var k = K; return 'M' + [x, y - b] + 'C' + [x + a * k, y - b, x + a, y - b * k, x + a, y] + 'C' + [x + a, y + b * k, x + a * k, y + b, x, y + b] + 'C' + [x - a * k, y + b, x - a, y + b * k, x - a, y] + 'C' + [x - a, y - b * k, x - a * k, y - b, x, y - b] + 'Z'; };
  // a round edge of n small bows: out to r, their controls to q
  function scallops(n, r, q) { var o = '', i, a, at = function (g, s) { return (Math.round((24 + Math.cos(g) * s) * 100) / 100).toFixed(2) + ',' + (Math.round((24 + Math.sin(g) * s) * 100) / 100).toFixed(2); }; for (i = 0; i <= n; i++) { a = 2 * Math.PI * i / n; o += i ? 'Q' + at(a - Math.PI / n, q) + ',' + at(a, r) : 'M' + at(a, r); } return o + 'Z'; }
  var SHAPE = {
    square: { n: 'Square', d: 'M12,0L36,0C43,0,48,5,48,12L48,36C48,43,43,48,36,48L12,48C5,48,0,43,0,36L0,12C0,5,5,0,12,0Z', l: [24, 24, 39, 23], y: [24, 24, 36], low: 35, ll: [24, 18.5, 39, 21], yl: [24, 18, 27] },
    circle: { n: 'Circle', d: ring(24, 24, 24, 24), l: [24, 24, 37, 21], y: [24, 24, 32], low: 33, ll: [24, 19.5, 37, 18.5], yl: [24, 18.5, 24] },
    shield: { n: 'Shield', d: 'M3,3.5C10,4,18,3,24,0C30,3,38,4,45,3.5L45,22C45,35,36,43,24,48C12,43,3,35,3,22Z', l: [24, 21, 36, 21.5], y: [24, 22, 31], low: 31.5, ll: [24, 17.5, 36, 19], yl: [24, 17.5, 23.5] },
    hexagon: { n: 'Hexagon', d: 'M21,0.8Q24,-0.8,27,0.8L42,9.4Q45,11.2,45,14.6L45,33.4Q45,36.8,42,38.6L27,47.2Q24,48.8,21,47.2L6,38.6Q3,36.8,3,33.4L3,14.6Q3,11.2,6,9.4Z', l: [24, 24, 36, 21], y: [24, 24, 29.5], yb: [17.4, 22, 19.2, 19.5], low: 33, ll: [24, 20, 36, 18.5], yl: [24, 18.8, 22.5] },
    banner: { n: 'Banner', d: 'M4,0L44,0L44,48L24,39L4,48Z', l: [24, 20, 33, 22], y: [24, 20, 31], low: 30, ll: [24, 16, 33, 19.5], yl: [24, 15.5, 24] },
    puck: { n: 'Puck', d: 'M24,1C38,1,48,9,48,20L48,28C48,39,38,47,24,47C10,47,0,39,0,28L0,20C0,9,10,1,24,1Z', face: ring(24, 20, 24, 19), l: [24, 20, 36, 20], y: [24, 20, 28], low: 28, ll: [24, 16.5, 35, 16], yl: [24, 15.5, 20] },
    diamond: { n: 'Diamond', d: 'M20.5,1.5Q24,-1.5,27.5,1.5L46.5,20.5Q49.5,24,46.5,27.5L27.5,46.5Q24,49.5,20.5,46.5L1.5,27.5Q-1.5,24,1.5,20.5Z', l: [24, 24, 29, 17], y: [24, 24, 25], yb: [18.7, 20, 20.2, 17], low: 31.5, ll: [24, 21.5, 28, 15.5], yl: [24, 20, 20] },
    crest: { n: 'Crest', d: 'M24,0C21,3.5,14,5.5,6,2.5L1,10C4.5,14,4,18,3,23C1.5,34,11,42,24,48C37,42,46.5,34,45,23C44,18,43.5,14,47,10L42,2.500C34,5.5,27,3.5,24,0Z', l: [24, 22, 36, 20.5], y: [24, 23, 31], low: 32, ll: [24, 18.5, 36, 18], yl: [24, 18, 23] },
    // (a hockey sweater: a band also goes around its cuffs)
    sweater: { n: 'Sweater', d: 'M15.500,1C18,4.8,30,4.8,32.500,1L40.500,4.500C43,5.6,44.2,7.5,45,10.500L48,26L38.800,29L37.500,23L37.500,47L10.500,47L10.500,23L9.200,29L0,26L3,10.500C3.8,7.5,5,5.6,7.500,4.500Z', cuff: [[[0.8, 21.8], [10.7, 24.6], [9.2, 29], [0, 26]], [[37.3, 24.6], [47.2, 21.8], [48, 26], [38.8, 29]]], l: [24, 25, 23, 16], y: [24, 26, 24], low: 36, ll: [24, 21, 23, 15], yl: [24, 20.5, 21.5] },
    rink: { n: 'Rink', d: 'M15,7L33,7C41.500,7,48,13.500,48,22L48,26C48,34.500,41.500,41,33,41L15,41C6.500,41,0,34.500,0,26L0,22C0,13.500,6.500,7,15,7Z', l: [24, 24, 40, 21.5], y: [24, 24, 27.5], yb: [18.4, 21, 19.7, 18.5], low: 32.5, ll: [24, 19.8, 36.5, 17], yl: [24, 19.6, 20] },
    seal: { n: 'Seal', d: scallops(16, 22, 25.9), l: [24, 24, 34, 20], y: [24, 24, 29.5], low: 32.5, ll: [24, 19.5, 34, 17.5], yl: [24, 18.5, 22.5] },
    // (no frame: the drawing or the letters alone, with an outline in the first color)
    free: { n: 'No frame', d: '', l: [24, 24, 39, 25], y: [24, 24, 41], low: 48, ll: [24, 24, 39, 25], yl: [24, 24, 41] }
  };
  // ---- the patterns, in the second color. low: it stays under the letters' place, so nothing stands behind them
  var rect = function (a, b, c, d) { return [[a, b], [c, b], [c, d], [a, d]]; };
  var PATTERN = {
    plain: { n: 'Plain' },
    ring: { n: 'Ring' },
    stripe: { n: 'Stripe', low: 1, of: function (y) { return [rect(-1, y, 49, y + 7)]; } },
    chevron: { n: 'Chevron', low: 1, of: function (y) { return [[[-1, y - 5], [24, y + 4], [24, y + 11], [-1, y + 2]], [[24, y + 4], [49, y - 5], [49, y + 2], [24, y + 11]]]; } },
    checks: { n: 'Checks', low: 1, of: function (y, small) { var o = [], s = small ? 8 : 6, x, r; for (r = 0; r < (small ? 1 : 2); r++) for (x = r; x * s < 48; x += 2) o.push(rect(x * s, y + r * s - (small ? 0 : 1), x * s + s, y + r * s + s - (small ? 0 : 1))); return o; } },
    half: { n: 'Halves', of: function () { return [rect(24, -1, 49, 49)]; } },
    sash: { n: 'Sash', of: function () { return [[[-16, 52], [52, -16], [64, -4], [-4, 64]]]; } },
    quarters: { n: 'Quarters', of: function () { return [rect(24, -1, 49, 24), rect(-1, 24, 24, 49)]; } },
    split: { n: 'Split', of: function () { return [[[49, -1], [49, 49], [-1, 49]]]; } },
    rays: { n: 'Rays', of: function () { var o = [], i, at = function (g) { return [24 + 60 * Math.cos(g), 24 + 60 * Math.sin(g)]; }; for (i = 0; i < 8; i++) o.push([[24, 24], at((i / 4 - 1 / 16) * Math.PI), at((i / 4 + 1 / 16) * Math.PI)]); return o; } },
    hoops: { n: 'Hoops', of: function () { return [rect(-1, 9.6, 49, 19.2), rect(-1, 28.8, 49, 38.4)]; } },
    bars: { n: 'Bars', of: function () { return [rect(9.6, -1, 19.2, 49), rect(28.8, -1, 38.4, 49)]; } }
  };
  // ---- the letters: their middle lines in a box of 4 (or `w`) by 6; drawn as thick lines with cut corners, like on a hockey sweater
  var LET = {
    A: '0,6 0,1.2 1.2,0 2.8,0 4,1.2 4,6|0,3.7 4,3.7', B: '0,0 3,0 3.9,0.9 3.9,2.1 3.1,3 4,3.9 4,5 3,6 0,6 z|0,3 3.1,3', C: '4,1.1 4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5 4,4.9', D: '0,0 2.8,0 4,1.2 4,4.8 2.8,6 0,6 z',
    E: '3.8,0 0,0 0,6 3.8,6|0,3 3.1,3', F: '3.8,0 0,0 0,6|0,3.1 3.1,3.1', G: '4,0.9 4,0.8 3.2,0 1,0 0,1 0,5 1,6 3,6 4,5 4,3.5 2.7,3.5', H: '0,0 0,6|4,0 4,6|0,3 4,3', I: '0,0 2.4,0|1.2,0 1.2,6|0,6 2.4,6',
    J: '3.8,0 3.8,5 2.8,6 1,6 0,5 0,4.6', K: '0,0 0,6|4,0 4,0.6 1.5,3 4,5.4 4,6|0,3 1.4,3', L: '0,0 0,6 3.6,6', M: '0,0 0,6|5.2,0 5.2,6|0.5,1 2.6,3.5 4.7,1', N: '0,0 0,6|4.2,0 4.2,6|0.4,1 3.8,5', O: '1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 z',
    P: '0,6 0,0 3,0 4,1 4,2.5 3,3.5 0,3.5', Q: '1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 z|2.6,4.2 3.5,5.4', R: '0,6 0,0 3,0 4,1 4,2.4 3,3.4 0,3.4|2.2,3.4 4,5 4,6', S: '4,0.6 4,0.55 3.45,0 1,0 0,1 0,2 1,3 3,3 4,4 4,5 3,6 0.55,6 0,5.45 0,5.4', T: '0,0 4,0|2,0 2,6',
    U: '0,0 0,5 1,6 3,6 4,5 4,0', V: '0,0 0,2.8 1.6,6 2.6,6 4.2,2.8 4.2,0', W: '0,0 0,6|5.2,0 5.2,6|0.5,5 2.6,2.5 4.7,5', X: '0,0 0,0.9 4,5.1 4,6|4,0 4,0.9 0,5.1 0,6', Y: '0,0 0,1.7 1.5,3.3 2.5,3.3 4,1.7 4,0|2,3.3 2,6', Z: '0,0 4,0 4,1.1 0,4.9 0,6 4,6',
    0: '0.9,0 2.7,0 3.6,0.9 3.6,5.1 2.7,6 0.9,6 0,5.1 0,0.9 z', 1: '0.3,0 1.6,0 1.6,6|0,6 3.2,6', 2: '0,1.4 0,1 1,0 3,0 4,1 4,2.4 0,5.1 0,6 4,6', 3: '0,0.65 0,0.6 0.6,0 3,0 3.9,0.9 3.9,2.1 3.1,3 4,3.9 4,5 3,6 0.6,6 0,5.4 0,5.35|1.7,3 3.1,3', 4: '0,0 0,3.7 4,3.7|3.4,0 3.4,6',
    5: '3.8,0 0,0 0,2.6 3,2.6 4,3.6 4,5 3,6 0.6,6 0,5.4 0,5.35', 6: '3.8,0.55 3.8,0.5 3.3,0 1,0 0,1 0,5 1,6 3,6 4,5 4,3.9 3,2.9 0,2.9', 7: '0,0 4,0 4,1.1 1.6,3.8 1.6,6', 8: '1,0 3,0 3.9,0.9 3.9,2.1 3.1,3 4,3.9 4,5 3,6 1,6 0,5 0,3.9 0.9,3 0.1,2.1 0.1,0.9 z|0.9,3 3.1,3', 9: '0.2,5.45 0.2,5.5 0.7,6 3,6 4,5 4,1 3,0 1,0 0,1 0,2.1 1,3.1 4,3.1'
  };
  // ---- the drawings, in a box of 48 by 48: one silhouette each, a part inside another is a hole
  var SYM = {
    sticks: ['Crossed sticks', 'M37.5,2L42,5L18.5,38.5C17,41,15,42.5,12,43L3,44.5C0.8,44.8,0,43.5,0.3,41.5L0.6,39.5L10.5,38.2C12,38,13,37.4,13.8,36.2ZM10.5,2L6,5L19.8,24.7L23,20.1ZM28.2,27.5L25,32.1L29.5,38.5C31,41,33,42.5,36,43L45,44.5C47.2,44.8,48,43.5,47.7,41.5L47.4,39.5L37.5,38.2C36,38,35,37.4,34.2,36.2ZM19.5,42.5L28.5,42.5C29.5,42.5,30,43,30,43.8L30,46.2C30,47,29.5,47.5,28.5,47.5L19.5,47.5C18.5,47.5,18,47,18,46.2L18,43.8C18,43,18.5,42.5,19.5,42.5Z'],
    mask: ['Goalie mask', 'M24,1C37,1,43,10.5,43,21C43,31,38,37,34,41L30,47L18,47L14,41C10,37,5,31,5,21C5,10.5,11,1,24,1ZM11,17.500L22.5,17.500L22.5,23.500L11.8,23.500ZM37,17.500L25.5,17.500L25.5,23.500L36.2,23.500ZM12.5,26.500L22.5,26.500L22.5,31.500L15.2,31.500ZM35.5,26.500L25.5,26.500L25.5,31.500L32.8,31.500ZM17,34.500L22.5,34.500L22.5,39.500L20,39.500ZM31,34.500L25.5,34.500L25.5,39.500L28,39.500ZM19,6.500L22.5,6L22.5,12L18,12.500ZM29,6.500L25.5,6L25.5,12L30,12.500Z'],
    skate: ['Skate', 'M7,2L25,2L26.5,13C27,16,29,17.5,32,18.500L40,21C44.5,22.5,46,25,46,29L46,32L7,32C7,24,9,16,7,2ZM11,32L17,32L17,38L34,38L34,32L40,32L40,38C43,38,44.5,37,45,35L48,35.500C48,40,45.5,43,41,43L4,43L4,38L11,38ZM22,8.500L16.5,9L16.5,11.500L22.5,11ZM23,14L17.5,14.500L17.5,17L24,16.500Z'],
    star: ['Star', 'M24,1L31,16.500L47.5,18.300L35.2,29.500L38.7,46L24,37.600L9.3,46L12.8,29.500L0.5,18.300L17,16.500Z'],
    flame: ['Flame', 'M25,0C27,9,38,14.5,40,27C41.8,38.5,34,48,24,48C14,48,7,40.5,7.5,30.500C7.8,24.5,11,20.5,13.5,16C14.5,20,16,22,18.5,23C17.5,14,20,6,25,0ZM25,24.500C24,29.5,17,31.5,17,37.500C17,41.5,20,44,24,44C28.5,44,31.5,41,31,36.500C30.6,32.5,26.5,30,25,24.500Z'],
    bolt: ['Bolt', 'M30,0L8,27L21,27L15,48L41,18.500L27,18.500L36,0Z'],
    crown: ['Crown', 'M7,37L2,12L14.5,21.500L24,4L33.5,21.500L46,12L41,37ZM7.5,40.500L40.5,40.500L40.5,46L7.5,46Z'],
    anchor: ['Anchor', 'M24,0C28,0,31,3,31,6.800C31,9.6,29.4,11.9,27,13L27,16L35,16L35,21.500L27,21.500L27,41C33,40,37,36.5,38.5,32L34.5,33L41.5,23L47,34L43.5,33C41,41.5,33.5,47.5,24,48C14.5,47.5,7,41.5,4.5,33L1,34L6.5,23L13.5,33L9.5,32C11,36.5,15,40,21,41L21,21.500L13,21.500L13,16L21,16L21,13C18.6,11.9,17,9.6,17,6.800C17,3,20,0,24,0ZM24,4.300C22.5,4.3,21.4,5.4,21.4,6.800C21.4,8.2,22.5,9.3,24,9.300C25.5,9.3,26.6,8.2,26.6,6.800C26.6,5.4,25.5,4.3,24,4.300Z'],
    peaks: ['Mountains', 'M18.5,4L26.2,18.5L22.5,22L18.5,18L14.5,22L10.8,18.5ZM9.6,20.8L14.6,25.4L18.5,21.4L22.4,25.4L27.4,20.8L29,23.8L33.5,15.5L48,43L0,43Z'],
    wave: ['Wave', 'M0,43C2,20,13,5,29,5C39.5,5,47,12,47.5,22C43.5,16.5,35,16,31.5,21.5C28.5,27,33,33.5,48,33.5L48,43ZM10,38.5C11,26,16,16.5,24.5,11.500C13.5,13.5,6.5,24,5,38.5ZM20,38.5C18.5,31,19.5,24,23.5,18C16.5,23,14.2,30.5,14.5,38.5Z'],
    bear: ['Bear', 'M10.5,3C13.5,3,16,4.5,17.5,6.700C21.5,5.5,26.5,5.5,30.5,6.700C32,4.5,34.5,3,37.5,3C42.5,3,46,6.8,46,11.300C46,14.5,44.5,17,42,18.500C43.5,21.5,44,24.5,44,27.500C44,38.5,35.5,46,24,46C12.5,46,4,38.5,4,27.500C4,24.5,4.5,21.5,6,18.500C3.5,17,2,14.5,2,11.300C2,6.8,5.5,3,10.5,3ZM13,19.500L20,22.500L18.5,26C15.5,26,13.5,23.5,13,19.500ZM35,19.500L28,22.500L29.5,26C32.5,26,34.5,23.5,35,19.500ZM18.5,30L29.5,30C29.5,33.5,27.5,35.5,25.2,36.200L25.2,38.500L30.5,38.500L28.5,41.500L19.5,41.500L17.5,38.500L22.8,38.500L22.8,36.200C20.5,35.5,18.5,33.5,18.5,30Z'],
    wildcat: ['Wildcat', 'M5,0L17,8.500C21.5,7.5,26.5,7.5,31,8.500L43,0L44,18L47,26L42,27L45,34L37,35.500L31,44L24,48L17,44L11,35.500L3,34L6,27L1,26L4,18ZM10.5,19L20,23.500L18,27.500C14,27.5,11,24,10.5,19ZM37.5,19L28,23.500L30,27.500C34,27.5,37,24,37.5,19ZM19.5,33L28.5,33L25.3,36.800L25.3,39L30,40.500L24,43.500L18,40.500L22.7,39L22.7,36.800Z'],
    bull: ['Bull', 'M0,2C0.5,10,4,14.5,11.5,15.500C15,13.5,19,12.5,24,12.500C29,12.5,33,13.5,36.5,15.500C44,14.5,47.5,10,48,2C49,13,45,21,37.5,22.500L46,25.500C43.5,30,40,31.5,35.5,30.500L32,40C31,45,28,47,24,47C20,47,17,45,16,40L12.5,30.500C8,31.5,4.5,30,2,25.500L10.5,22.500C3,21,-1,13,0,2ZM15.5,24L22,27L21,30.500C18,30.5,16,28,15.5,24ZM32.5,24L26,27L27,30.500C30,30.5,32,28,32.5,24ZM19,38L22.5,38L22.5,41.500C20.5,41.5,19.3,40.2,19,38ZM29,38L25.5,38L25.5,41.500C27.5,41.5,28.7,40.2,29,38Z'],
    paws: ['Paw', 'M24,23C32,23,41,33,39.5,41C38.5,46.5,32,46,24,44.500C16,46,9.5,46.5,8.5,41C7,33,16,23,24,23ZM16.5,2C20,2,22.3,6,22.3,11C22.3,16,20,19.5,16.5,19.500C13,19.5,10.7,16,10.7,11C10.7,6,13,2,16.5,2ZM31.5,2C35,2,37.3,6,37.3,11C37.3,16,35,19.5,31.5,19.500C28,19.5,25.7,16,25.7,11C25.7,6,28,2,31.5,2ZM5,15.500C8.5,14.5,11.5,18,12,22.500C12.4,26.5,10.8,29.5,7.8,30C4.5,30.5,1.2,27.5,0.7,23C0.3,19,2,16.3,5,15.500ZM43,15.500C39.5,14.5,36.5,18,36,22.500C35.6,26.5,37.2,29.5,40.2,30C43.5,30.5,46.8,27.5,47.3,23C47.7,19,46,16.3,43,15.500Z'],
    clover: ['Clover', 'M22.5,20.500C16,17,12.5,13,12.5,8.500C12.5,4,15.5,1,19,1C21.3,1,23,2.2,24,4C25,2.2,26.7,1,29,1C32.5,1,35.5,4,35.5,8.500C35.5,13,32,17,25.5,20.500C29,14,33,10.5,37.5,10.500C42,10.5,45,13.5,45,17C45,19.3,43.8,21,42,22C43.8,23,45,24.7,45,27C45,30.5,42,33.5,37.5,33.500C33,33.5,29,30,25.5,23.500C32,27,35.5,31,35.5,35.500C35.5,40,32.5,43,29,43C27.5,43,26.2,42.4,25.3,41.500C25.8,43.5,27,45.5,29,47L24,48C22,45,21.5,42.5,22,40C21.3,42,19.5,43,19,43C15.5,43,12.5,40,12.5,35.500C12.5,31,16,27,22.5,23.500C19,30,15,33.5,10.5,33.500C6,33.5,3,30.5,3,27C3,24.7,4.2,23,6,22C4.2,21,3,19.3,3,17C3,13.5,6,10.5,10.5,10.500C15,10.5,19,14,22.5,20.500Z'],
    swords: ['Swords', 'M45.9,-0.4L45.2,5.9L16.9,34.2L20.5,37.8L17.6,40.6L13,35.9L8.4,40.5L5,37.1L9.6,32.5L4.9,27.9L7.7,25L11.3,28.6L39.6,0.3ZM2,43.5L3.6,44.4L5.5,44.4L7.1,43.5L8,41.9L8,40L7.1,38.4L5.5,37.5L3.6,37.5L2,38.4L1.1,40L1.1,41.9ZM2.1,-0.4L2.8,5.9L17.1,20.2L22.7,14.6L8.4,0.3ZM25.3,28.4L31.1,34.2L27.5,37.8L30.4,40.6L35,35.9L39.6,40.5L43,37.1L38.4,32.5L43.1,27.9L40.3,25L36.7,28.6L30.9,22.8ZM46,43.5L44.4,44.4L42.5,44.4L40.9,43.5L40,41.9L40,40L40.9,38.4L42.5,37.5L44.4,37.5L46,38.4L46.9,40L46.9,41.9Z']
  };

  // ---- one code: read as it is written, or not at all
  var FORM = /^([a-z]{4,10})-([a-z]{4,10})-([0-9a-f]{6})-([0-9a-f]{6})-(?:([a-z0-9]{1,3})|([a-z]{4,10})(?:-([a-z0-9]{1,3}))?)$/i;
  function read(code, any) {
    var m = typeof code === 'string' && code.length < 64 ? FORM.exec(code) : null; if (!m) return null;
    var b = { s: m[1].toLowerCase(), p: m[2].toLowerCase(), a: '#' + m[3].toLowerCase(), b: '#' + m[4].toLowerCase(), l: (m[5] || m[7] || '').toUpperCase(), y: (m[6] || '').toLowerCase() };
    return own(SHAPE, b.s) && own(PATTERN, b.p) && (!b.y || own(SYM, b.y) || any) ? b : null;
  }
  function code(b) { return [b.s, b.p, b.a.slice(1), b.b.slice(1)].concat(b.y || [], b.l || []).join('-'); }
  // more drawings: {name: [title, path, group]}, or a path alone (the one a badge in the settings needs, in data/league.js)
  function more(o) {
    Object.keys(o || {}).forEach(function (k) {
      var x = Array.isArray(o[k]) ? o[k] : ['', o[k]], had = own(SYM, k); if (!/^[a-z]{4,10}$/.test(k) || typeof x[1] !== 'string' || !/^M[-0-9.,MLCQZ]+Z$/.test(x[1])) return;
      if (had && SYM[k][0]) return; SYM[k] = [x[0], x[1], x[2]]; if (x[0]) API.SYMBOLS.push([k, x[0], x[2]]);
    });
  }

  // ---- arithmetic: a path's numbers scaled around a point, an outline as a row of points, and that cut to a piece without dents (Sutherland and Hodgman)
  var r1 = function (v) { return String(Math.round(v * 10) / 10); };
  function scaled(d, x, y, k, X, Y) { var i = 0; return d.replace(/-?\d+(?:\.\d+)?/g, function (v) { return i++ % 2 ? r1(Y + (v - y) * k) : r1(X + (v - x) * k); }); }
  function points(d) {
    var out = [], at = [0, 0];
    (d.match(/[MLCQZ][^MLCQZ]*/g) || []).forEach(function (s) {
      var n = (s.slice(1).match(/-?\d+(?:\.\d+)?/g) || []).map(Number), i, t, u, c = s[0] === 'C' ? 6 : 4; if (s[0] === 'Z') return;
      if (s[0] === 'M' || s[0] === 'L') { out.push(at = [n[0], n[1]]); return; }
      for (i = 1; i <= 8; i++) { t = i / 8; u = 1 - t; out.push(c === 6 ? [0, 1].map(function (j) { return u * u * u * at[j] + 3 * u * u * t * n[j] + 3 * u * t * t * n[2 + j] + t * t * t * n[4 + j]; }) : [0, 1].map(function (j) { return u * u * at[j] + 2 * u * t * n[j] + t * t * n[2 + j]; })); }
      at = [n[c - 2], n[c - 1]];
    });
    return out;
  }
  function cut(poly, piece) {
    piece.forEach(function (a, i) {
      var b = piece[(i + 1) % piece.length], side = function (p) { return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); }, out = [];
      poly.forEach(function (q, j) { var p = poly[(j + poly.length - 1) % poly.length], x = side(p), y = side(q); if ((x >= 0) !== (y >= 0)) out.push([p[0] + (q[0] - p[0]) * x / (x - y), p[1] + (q[1] - p[1]) * x / (x - y)]); if (y >= 0) out.push(q); });
      poly = out;
    });
    return poly;
  }
  var line = function (pts) { return pts.length > 2 ? 'M' + pts.map(function (p) { return r1(p[0]) + ',' + r1(p[1]); }).join('L') + 'Z' : ''; };

  // ---- colors
  var con = function (a, b) { return P().contrast(a, b); }, mix = function (a, b, p) { var x = P().rgb(a), y = P().rgb(b); return P().hex(x.map(function (v, i) { return v * p + y[i] * (1 - p); })); };
  var best = function (c) { return con('#ffffff', c) >= NEED ? '#ffffff' : con('#101418', c) >= NEED ? '#101418' : '#000000'; };
  // an ink every kind of eye can read on c
  var EYE = ['protan', 'deutan', 'tritan', 'none'], sure = function (ink, c) { return con(ink, c) >= NEED && EYE.every(function (e) { return con(P().unlab(P().seen(ink, e)), P().unlab(P().seen(c, e))) >= NEED; }); };
  // seen on a dark page and on a white one
  var seen2 = function (c) { return con(c, DARK) >= 1.7 && con(c, '#ffffff') >= 1.35; };

  // letters as lines in a box [middle x, middle y, width, height]: {d, w (how thick)}
  function lettersIn(s, box, thick) {
    var h = box[3], G = s.split('').map(function (c) { return LET[c].split('|').map(function (l) { return l.split(' ').map(function (p) { return p === 'z' ? p : p.split(',').map(Number); }); }); });
    var wide = G.map(function (g) { return Math.max.apply(null, [].concat.apply([], g).filter(function (p) { return p !== 'z'; }).map(function (p) { return p[0]; })); });
    var t = h * thick, gap = h * 0.13, k = (h - t) / 6 * 0.93, sum = wide.reduce(function (a, b) { return a + b; }, 0), full = function () { return sum * k + s.length * t + (s.length - 1) * gap; };
    if (full() > box[2]) { t = Math.min(t, box[2] / (sum / 4 + s.length) / 1.35 * (s.length > 2 ? 0.86 : 1)); gap = Math.min(gap, t * 0.62); k = Math.max(0.2, (box[2] - s.length * t - (s.length - 1) * gap) / sum); }
    var x = box[0] - full() / 2 + t / 2, top = box[1] - h / 2 + t / 2, ky = (h - t) / 6;
    return { w: t, d: G.map(function (g, i) { var at = x; x += wide[i] * k + t + gap; return g.map(function (l) { return 'M' + l.map(function (p) { return p === 'z' ? 'Z' : r1(at + p[0] * k) + ',' + r1(top + p[1] * ky); }).join('L').replace(/LZ/, 'Z'); }).join(''); }).join('') };
  }

  // the ribbon the letters are on when there is a drawing too: across the lower part, a little wider than most shapes
  var RIB = { d: 'M1,29.500L47,29.500L44.400,36.200L47,43L1,43L3.600,36.200Z', l: [24, 36.250, 33, 9.400], y: [16.3, 23, 18.2, 20.5], free: [24, 15.300, 24.500], two: [24, 16, 21.500] };

  // ---- a badge as a list of paths: {d, f: fill} or {d, s: stroke, w: how thick} (all: what the line goes around too, so that no fleck of the
  // pattern is left inside a B). small: under about 30 pixels
  var MADE = {};
  // the ribbon in the second color with an outline in the first one, and the letters on it
  function ribbon(out, b) {
    var ink = sure(b.a, b.b) ? b.a : best(b.b), L = lettersIn(b.l, RIB.l, 0.225), rim = P().far(b.a, b.b) < 12 ? best(b.a) : b.a; out.push({ d: RIB.d, s: rim, w: 2.4, all: 1, m: 1 }, { d: RIB.d, f: b.b }, { d: L.d, s: ink, w: L.w, word: 1 }); out.word = ink; out.band = b.b;
  }
  // no frame: the drawing or the letters with a thick outline in the first color, whose gaps it fills too; with "ring" a second line around that in the
  // second color. What is inside has 4.5 to 1 on the outline, so one of the two shows on every page
  function alone(b, small, band) {
    var a = b.a, c = b.b, two = b.p === 'ring' && P().far(a, c) >= 12, ink = two ? best(a) : sure(c, a) ? c : best(a), out = [], w = small ? 6.4 : 5, S = SHAPE.free, m, q;
    if (b.y) { var B = band ? RIB[two ? 'two' : 'free'] : S.y, z = B[2] - (band ? 0 : two ? 4.5 : 1); q = { d: scaled(SYM[b.y][1], 24, 24, z / 48, B[0], B[1]), f: ink, mark: 1 }; m = 0; } else { var L = lettersIn(b.l, two ? [24, 24, 35, 22] : S.l, 0.235); q = { d: L.d, s: ink, w: L.w, mark: 1 }; m = L.w; }
    var edge = function (col, wide) { var x = { d: q.d, s: col, w: m + wide, r: 1 }; if (b.y) x.all = 1; else x.o = 1; return x; };
    if (two) out.push(edge(c, w + 4)); out.push(edge(a, w), q);
    if (band) ribbon(out, b); out.ink = ink; out.edge = a; out.on = [a]; out.pattern = two; return out;
  }
  function parts(b, small) {
    var key = code(b) + (small ? '*' : ''); if (MADE[key]) return MADE[key];
    var S = SHAPE[b.s], T = PATTERN[b.p], low = !!T.low, a = b.a, c = b.b, out = [], rng = b.p === 'ring', under = !!T.of && !low, band = !!(b.y && b.l) && !small;
    if (b.s === 'free') return (MADE[key] = alone(b, small, band));
    // the ink: the second color where it can be read on the first one, else white or dark. With a pattern behind it, one that can be read on both
    // colors; else the letters get an edge in the first color (large), or the pattern is left out (small: an edge would be thinner than a dot)
    var ink = sure(c, a) ? c : best(a), edge = '';
    if (under) { var both = ['#ffffff', '#101418'].filter(function (i) { return con(i, a) >= NEED && con(i, c) >= NEED; })[0]; if (both) ink = both; else if (small) under = false; else { ink = best(a); edge = a; } }
    var drawn = !!T.of && (low || under), side = S.face ? mix(c, '#000000', 0.82) : '';
    // what a page sees at its edge: where one of those would melt into a dark or a white page, a thin rim goes around everything. Also where the
    // second color shows nowhere else
    var rim = (rng ? [c] : drawn ? [a, c] : [a]).concat(side || []).every(seen2) ? '' : (rng ? [a] : [a, c]).concat([mix(a, c, 0.5), mix(a, '#ffffff', 0.6), mix(a, '#000000', 0.7), '#7d8590']).filter(seen2)[0];
    if (!rng && !drawn && !side && !band && ink !== c && seen2(c)) rim = c;
    var k = rim ? 1 - (small ? 4 : 3.2) / 48 : 1, put = function (d) { return rim ? scaled(d, 24, 24, k, 24, 24) : d; }, face = put(S.face || S.d), my = S.face ? 24 - 4 * k : 24, q = small ? 0.83 : 0.82;
    if (rim) out.push({ d: S.d, f: rim });
    if (side) out.push({ d: put(S.d), f: side });
    out.push({ d: face, f: rng ? c : a });
    if (rng) out.push({ d: scaled(face, 24, my, q, 24, my), f: a });
    if (drawn) {
      var poly = points(face), pd = T.of(band ? Math.max(S.low, 32) : S.low, small).map(function (x) { return line(cut(poly, x)); }).join('') + (low && S.cuff ? S.cuff.map(function (x) { return put(line(x)); }).join('') : ''); if (pd) out.push({ d: pd, f: c });
    }
    low = low && drawn;
    if (b.l && !b.y) {
      var at = low ? S.ll : S.l, L = lettersIn(b.l, rng ? [at[0], my + (at[1] - my) * 0.86, at[2] * 0.84, at[3] * 0.88] : at, 0.225); if (edge) out.push({ d: L.d, s: edge, w: L.w + 3.4, all: 1 }); out.push({ d: L.d, s: ink, w: L.w, mark: 1 });
    } else {
      // (above a ribbon: how high and how large, then the same within a ring. With a rim around it the shape is a little smaller, and so is the drawing)
      var B = low ? S.yl : S.y, size = B[2] * (rng ? 0.8 : 1), y = rng ? my + (B[1] - my) * 0.8 : B[1], R = S.yb || RIB.y; if (band) { y = R[rng ? 2 : 0]; size = R[rng ? 3 : 1]; } else if (!rng) y = 24 + (y - 24) * k;
      var d = scaled(SYM[b.y][1], 24, 24, size * k / 48, B[0], y); if (edge) out.push({ d: d, s: edge, w: 3.6, r: 1, all: 1 }); out.push({ d: d, f: ink, mark: 1 });
      if (band) ribbon(out, b);
    }
    out.ink = ink; out.edge = edge; out.on = under && !edge ? [a, c] : [a]; out.pattern = drawn || rng;
    return (MADE[key] = out);
  }
  function svg(b, small) {
    return '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">' + parts(b, small).map(function (x) {
      return '<path d="' + x.d + '"' + (x.s ? ' fill="' + (x.all ? x.s : 'none') + '" stroke="' + x.s + '" stroke-width="' + r1(x.w) + '"' + (x.r ? ' stroke-linejoin="round"' + (x.o ? ' stroke-linecap="round"' : '') : x.m ? '' : ' stroke-linecap="square"') : ' fill="' + x.f + '" fill-rule="evenodd"') + '/>';
    }).join('') + '</svg>';
  }
  function paint(ctx, b, x, y, size, small) {
    ctx.save(); ctx.translate(x, y); ctx.scale(size / 48, size / 48);
    parts(b, small).forEach(function (q) { var p = new window.Path2D(q.d); if (q.s) { if (q.all) { ctx.fillStyle = q.s; ctx.fill(p); } ctx.lineWidth = q.w; ctx.strokeStyle = q.s; ctx.lineJoin = q.r ? 'round' : 'miter'; ctx.lineCap = q.o ? 'round' : q.r || q.m ? 'butt' : 'square'; ctx.stroke(p); } else { ctx.fillStyle = q.f; ctx.fill(p, 'evenodd'); } });
    ctx.restore();
  }
  // how far two badges are from each other as somebody sees them in a list, in the steps of PAINT.far: mostly the first color, then shape, drawing
  // or letters, second color, pattern. Under 8 they are easy to mix up
  function apart(x, y) {
    var f = P().far; return f(x.a, y.a) + Math.min(6, f(x.b, y.b) * 0.15) + (x.s === y.s ? 0 : 5) + (x.p === y.p ? 0 : 2) + (x.y !== y.y ? 5 : x.l !== y.l ? 1 : 0);
  }
  // (words() in pages-colors.js and the tests go by these; the drawings in their order, those of badge-art.js after them)
  var names = function (o) { return Object.keys(o).map(function (k) { return [k, Array.isArray(o[k]) ? o[k][0] : o[k].n]; }); };
  var API = { read: read, code: code, more: more, parts: parts, svg: svg, paint: paint, apart: apart, SHAPES: names(SHAPE), PATTERNS: names(PATTERN), SYMBOLS: names(SYM), LETTERS: Object.keys(LET), SHAPE: SHAPE, points: points, con: con, mix: mix, sure: sure, NEED: NEED };
  return API;
});
