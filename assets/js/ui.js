/* Dynasty Puck HQ - shared UI components: sortable/searchable tables, tooltips, labels, modal. */
(function () {
  'use strict';
  var DP = window.DP = window.DP || {};
  var U = DP.U, esc = U.esc;
  var vw = U.vw || function () { return window.innerWidth || 1200; };   // (a slow connection can get an older util.js from the saved copy)
  var ui = DP.ui = {};

  // ---------------------------------------------------------------- icons
  // One set of line icons, drawn for this site on a 24 x 24 grid, in the text's own color and size. ui.icon(name) takes an
  // icon's name or a page's route ('trade', 'live'); ui.em(emoji) gives the icon for an emoji a page keeps in its data
  // (My Page widgets, the feed, to-do lines), or the emoji itself when there is none. Every icon is on the Style guide page.
  var C0 = 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z';   // the circle several icons sit in
  var G = ui.ICONS = {
    tick: 'M5 12.5l4.5 4.5L19 7.5',
    home: 'M3 11.5 12 4l9 7.5M5.5 9.7V20h13V9.7M10 20v-5.5h4V20',
    layout: 'M4 4h7v9H4zM13.5 4H20v5h-6.5zM13.5 11.5H20V20h-6.5zM4 15.5h7V20H4z',
    feed: 'M4.5 6h.01M8.5 6H20M4.5 12h.01M8.5 12H20M4.5 18h.01M8.5 18h7',
    jersey: 'M8.5 4 3.5 6.5 5 11.5l2-.7V20h10v-9.2l2 .7 1.5-5L15.5 4a3.6 3.6 0 0 1-7 0z',
    calendar: 'M4 5.5h16V20H4zM4 10h16M8 3.5V7M16 3.5V7',
    plan: 'M4 5.5h16V20H4zM4 10h16M8 3.5V7M16 3.5V7M9 15l2.2 2 3.8-4',
    days: 'M4 5.5h16V20H4zM4 10h16M8 3.5V7M16 3.5V7M8 13.5h.01M12 13.5h.01M16 13.5h.01M8 16.8h.01M12 16.8h.01',
    finish: 'M5 21V4h14.5v9H5M5 8.5h14.5M9.8 4v9M14.6 4v9',
    grid: 'M4 4h16v16H4zM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16',
    money: C0 + 'M14.8 9.3c-.4-1-1.5-1.6-2.8-1.6-1.6 0-2.8.8-2.8 2.1 0 3 5.7 1.4 5.7 4.5 0 1.3-1.3 2.1-2.9 2.1s-2.7-.7-3-1.8M12 6.2v1.5M12 16.4v1.5',
    gavel: 'm13.5 3.5 7 7-3.2 3.2-7-7zM13.8 10.2 4.5 19.5M11.5 20.5h9',
    pen: 'm4 20 1-4L16.3 4.7a2.1 2.1 0 0 1 3 3L8 19zM14 7l3 3',
    bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5a2.2 2.2 0 0 0 4 0',
    live: 'M12 10.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6zM8 16a5.7 5.7 0 0 1 0-8M16 8a5.7 5.7 0 0 1 0 8M5.2 18.8a9.6 9.6 0 0 1 0-13.6M18.8 5.2a9.6 9.6 0 0 1 0 13.6',
    sticks: 'M5 3.5 14.7 18H20M19 3.5 9.3 18H4M10 21h4',
    puck: 'M4 9.5C4 7.8 7.6 6.5 12 6.5s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 9.5v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5',
    eyeoff: 'M4 4l16 16M9.8 5.8A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.7M14.2 14A2.8 2.8 0 0 1 10 9.9M6.2 7.6A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4-.9',
    eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z',
    bars: 'M5 20v-8M12 20V4M19 20v-6',
    sliders: 'M4 7.5h9M17.5 7.5H20M4 16.5h2.5M11 16.5h9M15.2 5.2v4.6M8.8 14.2v4.6',
    useradd: 'M9.5 11.5a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4zM3 20c0-3.5 2.8-5.6 6.5-5.6S16 16.5 16 20M18.5 7.5v6M15.5 10.5h6',
    inbox: 'M12 3.5v10M8 10l4 4 4-4M4 14.5V20h16v-5.5',
    next: 'm5 5.5 6.5 6.5L5 18.5M12.5 5.5 19 12l-6.5 6.5',
    news: 'M4 5h13v14.5H6a2 2 0 0 1-2-2zM17 9.5h3v8a2 2 0 0 1-2 2h-1M7.5 9h6M7.5 12.5h6M7.5 16H11',
    users: 'M9 11.5a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4zM2.5 20c0-3.5 2.8-5.6 6.5-5.6s6.5 2.1 6.5 5.6M15.5 4.5a3.7 3.7 0 0 1 0 6.7M18 14.9c2.1.8 3.5 2.6 3.5 5.1',
    compare: 'M12 3.5v17M4 6.5h5v11H4zM15 6.5h5v11h-5z',
    star: 'm12 3.8 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z',
    podium: 'M3.5 20v-6.5H9V20M9 20V6h6v14M15 20v-9.5h5.5V20M2.5 20h19',
    flame: 'M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-4 3.6-5.8 4.3-11.3 3 1.6 4.7 4.2 4.7 6.9.8-.5 1.3-1.3 1.5-2.3 1.7 1.7 2.5 4.2 2.5 6.7 0 3.6-2.6 6.2-6.5 6.2z',
    clock: C0 + 'M12 7.5V12l3 2',
    up: 'm3.5 17 6-6 4 4 7-8M15.5 7h5v5',
    down: 'm3.5 7 6 6 4-4 7 8M15.5 17h5v-5',
    updown: 'M8 20V4.5M4.5 8 8 4.5 11.5 8M16 4v15.5M12.5 16l3.5 3.5 3.5-3.5',
    percent: 'M18.5 5.5l-13 13M7.7 10a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6zM16.3 18.6a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6z',
    target: C0 + 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 12h.01',
    cross: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z',
    shuffle: 'M3.5 7H7c5 0 5 10 10 10h3M3.5 17H7c1.7 0 2.8-1.2 3.7-2.7M13.4 9.6C14.3 8.2 15.4 7 17 7h3M17.5 4.3 20.3 7l-2.8 2.7M17.5 14.3l2.8 2.7-2.8 2.7',
    layers: 'M12 3.5 20.5 8 12 12.5 3.5 8zM3.5 12l8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5',
    swap: 'M4 8.5h15.5M16 5l3.5 3.5L16 12M20 15.5H4.5M8 12l-3.5 3.5L8 19',
    search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.3 15.3l5.2 5.2',
    gem: 'M7 4.5h10l4 5L12 20 3 9.5zM3 9.5h18M9 9.5 12 20l3-10.5-3-5z',
    tag: 'M4 4h8l8.5 8.5-8 8L4 12zM8.3 8.3h.01',
    history: 'M4 12a8 8 0 1 0 2.4-5.7L4 8.5M4 4v4.5h4.5M12 8v4.2l3 1.8',
    crown: 'M4 18.5h16M4.5 15.5 3.5 7.5l4.7 3.5L12 5.5l3.8 5.5 4.7-3.5-1 8z',
    list: 'M10 6h10M10 12h10M10 18h10M4 6l1 1 2-2.2M4 12l1 1 2-2.2M4 18l1 1 2-2.2',
    ticket: 'M3.5 6.5h17V10a2 2 0 0 0 0 4v3.5h-17V14a2 2 0 0 0 0-4zM14 6.5v2M14 11v2M14 15.5v2',
    hourglass: 'M6.5 3.5h11M6.5 20.5h11M8 3.5v3.8l4 4.7 4-4.7V3.5M8 20.5v-3.8l4-4.7 4 4.7v3.8',
    table: 'M4 5h16v14H4zM4 9.7h16M4 14.3h16M10 9.7V19',
    bracket: 'M4 4.5h5v6H4M4 13.5h5v6H4M9 7.5h5.5v9H9M14.5 12H20',
    ranks: 'M11 6h9M11 12h9M11 18h9M4.5 4.5 6 4v5M4.3 15.2c.3-1 2.7-1.2 2.7.3 0 1-2.7 2-2.7 4H7.2',
    bolt: 'M13 3 5 13.5h6L10.5 21 19 10.5h-6z',
    pulse: 'M3 12h4l3-8 4.5 16 3-8H21',
    shield: 'M12 3.5 5 6v5.5c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6zM12 3.5v17',
    ruler: 'M3.5 15.5 15.5 3.5l5 5-12 12zM7 12l2.2 2.2M10 9l2.2 2.2M13 6l2.2 2.2',
    book: 'M4 5.5c3-1.3 5.8-1 8 .8 2.2-1.8 5-2.1 8-.8V19c-3-1.2-5.8-.9-8 .8-2.2-1.7-5-2-8-.8zM12 6.3v13.5',
    trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 5.5H4.5c0 3 1.5 4.5 3.8 4.7M16 5.5h3.5c0 3-1.5 4.5-3.8 4.7M12 13v3.5M8.5 20h7c0-2-1.3-3.5-3.5-3.5S8.5 18 8.5 20z',
    medal: 'M12 21a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM8.7 11.5 5.5 3.5H10l2 4.5M15.3 11.5l3.2-8H14l-2 4.5',
    check: 'M8 5H5.5v15.5h13V5H16M8.5 3.5h7V7h-7zM9 13.8l2.2 2.2 4-4.2',
    timeline: 'M4 5.5h8M8 10.2h9M6 14.9h6M12 19.6h8',
    dice: 'M6.5 4.5h11a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2zM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01',
    branch: 'M6 4a2.3 2.3 0 1 0 0 4.6A2.3 2.3 0 0 0 6 4zM6 15.4A2.3 2.3 0 1 0 6 20a2.3 2.3 0 0 0 0-4.6zM18 6.5a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6zM6 8.6v6.8M18 11.1c0 4.4-6.5 2.4-9.8 5.2',
    route: 'M6 15.5a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6zM18 3.9a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6zM8.3 17.8h6.5a2.9 2.9 0 0 0 0-5.8H9.2a2.9 2.9 0 0 1 0-5.8h6.5',
    minus: C0 + 'M8 12h8',
    gauge: 'M5 18.5a9 9 0 1 1 14 0M12 14l4-5M12 14h.01',
    radar: 'M12 3.5a8.5 8.5 0 1 0 8.5 8.5M12 7.7a4.3 4.3 0 1 0 4.3 4.3M12 12l6.5-6.5',
    sprout: 'M12 20.5V12M12 13.5c0-4-2.5-6-7.5-6 0 4.5 2.5 6.5 7.5 6zM12 11.5c0-4 2.5-6 7.5-6 0 4.5-2.5 6.5-7.5 6z',
    board: 'M4 6h16M4 11h10M4 16h6M13.5 17.2l2.2 2.2 4.8-4.9',
    flask: 'M9.5 3.5h5M10.5 3.5V9L5 18.4a1.4 1.4 0 0 0 1.2 2.1h11.6a1.4 1.4 0 0 0 1.2-2.1L13.5 9V3.5M7.8 14.5h8.4',
    flag: 'M5.5 21V4H18l-2.5 4.5L18 13H5.5',
    globe: C0 + 'M3.5 12h17M12 3.5c2.4 2.5 3.5 5.3 3.5 8.5s-1.1 6-3.5 8.5c-2.4-2.5-3.5-5.3-3.5-8.5s1.1-6 3.5-8.5z',
    signpost: 'M12 3v2.5M12 11v2.5M12 18.5V21M5 5.5h11.5L19 8.2 16.5 11H5zM19 13.5H7.5L5 16l2.5 2.5H19z',
    guard: 'M12 3.5 5 6v5.5c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6zM9 12l2.2 2.2 4-4.4',
    database: 'M4.5 6c0-1.4 3.4-2.5 7.5-2.5S19.5 4.6 19.5 6 16.1 8.5 12 8.5 4.5 7.4 4.5 6zM4.5 6v12c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5V6M4.5 12c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5',
    key: 'M15 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM11 13l-7 7h3.5v-2.5H10V15M16 8h.01',
    screen: 'M3.5 5h17v11h-17zM8.5 20h7M12 16v4',
    info: C0 + 'M12 11v5M12 8h.01',
    palette: 'M12 3.5a8.5 8.5 0 1 0 0 17c1.5 0 2-1 1.5-2.1-.6-1.2.3-2.4 1.7-2.4h2a3.3 3.3 0 0 0 3.3-3.3c0-5.2-3.8-9.2-8.5-9.2zM8 11.5h.01M11 7.8h.01M15.5 8.7h.01',
    menu: 'M4 6.5h16M4 12h16M4 17.5h16',
    moon: 'M20 14.5A8.5 8.5 0 1 1 9.5 4 7 7 0 0 0 20 14.5z',
    columns: 'M4 5h16v14H4zM9.3 5v14M14.7 5v14',
    sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4',
    ban: C0 + 'M6.2 6.2l11.6 11.6',
    lock: 'M6 10.5h12v10H6zM8.5 10.5v-3a3.5 3.5 0 0 1 7 0v3',
    play: C0 + 'M10 8.2v7.6l6-3.8z',
    pointer: 'M5 4l6 15.5 2.2-6.3L19.5 11zM14.5 14.5l4.5 4.5',
    download: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M4.5 19.5h15',
    copy: 'M8.5 8.5h11v11h-11zM15.5 8.5v-4h-11v11h4',
    image: 'M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 9h.01',
    link: 'M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7L12 7M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7L12 17',
    print: 'M7 8.5V4h10v4.5M7 17H4.5V8.5h15V17H17M7 13.5h10V20H7z',
    refresh: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3l2.2 2.2M19.5 4.5v4.4H15',
    phone: 'M7 3h10v18H7zM11 18h2',
    mail: 'M3.5 5.5h17v13h-17zM3.5 7l8.5 6.5L20.5 7',
    note: 'M5 4h14v11l-4.5 5H5zM19 15h-4.5v5M8.5 8.5h7M8.5 12h4',
    snow: 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5',
    alert: 'M12 4 2.8 19.5h18.4zM12 10v4.5M12 17h.01',
    speaker: 'M4 9.5v5h3.5L15 19V5L7.5 9.5zM18 9.5a4 4 0 0 1 0 5',
    net: 'M4 19.5V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12.5M4 10h16M4 15h16M9 5v14.5M15 5v14.5'
  };
  // a page's icon, by route
  var ROUTE_IC = { mypage: 'layout', team: 'jersey', myteam: 'jersey', weekly: 'news', standings: 'table', playoffs: 'bracket', players: 'users', rater: 'star', breakout: 'up', fa: 'useradd', pickup: 'inbox', form: 'flame',
    movers: 'updown', luck: 'percent', shots: 'target', leaders: 'podium', injuries: 'cross', lines: 'shuffle', usage: 'clock', deadline: 'hourglass', trade: 'swap', trades: 'swap', finder: 'search', values: 'gem', adp: 'tag', moves: 'list',
    picks: 'ticket', scout: 'eye', matchup: 'sticks', outlook: 'bars', season: 'dice', models: 'dice', scenarios: 'branch', path: 'route', punt: 'minus', scorecard: 'gauge', aging: 'down', settings: 'sliders', 'team-colors': 'palette', yours: 'palette', signing: 'pen', rankings: 'ranks', power: 'bolt', elo: 'pulse',
    rivals: 'shield', tape: 'ruler', records: 'book', grades: 'check', trophies: 'trophy', cats: 'sliders', windows: 'timeline', awards: 'medal', cap: 'money', offseason: 'plan', auction: 'gavel', prospects: 'sprout', wjc: 'globe', draft: 'board', 'draft-room': 'target', mock: 'flask',
    draftrace: 'flag', race: 'finish', fixtures: 'grid', schedule: 'days', stacks: 'layers', nhlteams: 'puck', tour: 'signpost', alerts: 'bell', commish: 'guard', rules: 'book', data: 'database', preview: 'next', styleguide: 'palette', week: 'live', league: 'table', about: 'info',
    auctionroom: 'gavel', 'auction-room': 'gavel', 'auction-plan': 'plan', 'try-rooms': 'grid', 'try-cards': 'jersey', 'auction-calls': 'pen', 'auction-market': 'updown', 'auction-board': 'screen', 'auction-log': 'history', 'auction-results': 'trophy', 'auction-recap': 'podium', 'auction-teams': 'users', 'auction-rules': 'book', 'auction-admin': 'guard', 'auction-setup': 'key' };
  ui.icon = function (name, cls) {
    var d = G[ROUTE_IC[name] || name];
    return d ? '<svg class="gi' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' + d + '"/></svg>' : '';
  };
  var EM = { '🏠': 'home', '🛠': 'layout', '🧢': 'jersey', '📺': 'live', '🗞': 'news', '📰': 'news', '📊': 'table', '🏆': 'trophy', '📋': 'list', '⭐': 'star', '★': 'star', '🚀': 'up', '🛒': 'useradd', '📥': 'inbox', '🔥': 'flame', '📈': 'up', '📉': 'down', '🎰': 'percent', '🎯': 'target',
    '⚖': 'compare', '🥇': 'podium', '🩹': 'cross', '🔀': 'shuffle', '🕒': 'clock', '⏳': 'hourglass', '⏰': 'clock', '🔁': 'swap', '🤝': 'swap', '🔎': 'search', '💎': 'gem', '🏷': 'tag', '📜': 'history', '🧾': 'list', '🎟': 'ticket', '🔭': 'eye', '🥊': 'sticks', '⚔': 'sticks', '🌡': 'bars', '🎲': 'dice',
    '🔮': 'branch', '🗺': 'route', '🧮': 'gauge', '✍': 'pen', '✏': 'pen', '🧭': 'ranks', '📣': 'speaker', '⚡': 'bolt', '📐': 'pulse', '📏': 'ruler', '📚': 'book', '📖': 'book', '📘': 'book', '📝': 'check', '🏅': 'medal', '🧩': 'sliders', '🪟': 'timeline', '🎁': 'medal', '💰': 'money', '💸': 'money', '💵': 'money',
    '📅': 'plan', '📆': 'calendar', '🗓': 'days', '🔨': 'gavel', '📡': 'radar', '🌱': 'sprout', '🌍': 'globe', '🧪': 'flask', '🏁': 'flag', '🧱': 'layers', '🏒': 'puck', '👋': 'signpost', '🔔': 'bell', '🗂': 'database', '🔒': 'lock', '🌙': 'moon', '🧊': 'snow', '🥅': 'net', '📱': 'phone', '✉': 'mail', '🔗': 'link',
    '🖼': 'image', '⬇': 'download', '⚙': 'sliders', '⚠': 'alert', '🗒': 'note', '🧬': 'users', '📤': 'swap', '🔑': 'key', '🎓': 'check', '🪑': 'users', '🏟': 'home', '👀': 'eye', '🤏': 'compare', '🕸': 'branch', '🏋': 'podium', '🔢': 'ranks', '💡': 'info', '⬆': 'up', '💯': 'check', '💥': 'bolt', '👑': 'crown', '📸': 'flag', '🧼': 'net', '🦹': 'key' };
  ui.em = function (e, cls) { var k = String(e || '').replace(/\uFE0F/g, ''); return EM[k] ? ui.icon(EM[k], cls) : e || ''; };

  // ---------------------------------------------------------------- labels
  // what each contract type means (league rules), as hover text on the pill and the team roster's legend
  ui.CT_DESC = { BID: 'won at the auction; the winning bid set the term', RFA1: 're-signed as a restricted free agent', get ELC1() { return 'entry-level contract, ' + U.rule('elc') + ' a season'; },
    MNR: 'minor-league, $0; can be started; once past the career-games graduation line he signs an ELC (or is dropped) in the offseason', FA: 'in-season free-agent pickup; dropping it leaves no dead cap' };
  ui.pill = function (ct) { return ct ? '<span class="pill ' + esc(ct) + '"' + (ui.CT_DESC[ct] ? ' title="' + esc(ct + ': ' + ui.CT_DESC[ct]) + '"' : '') + '>' + esc(ct) + '</span>' : ''; };
  // the contract he is on: Fantrax's player list goes on naming the old one of somebody who was dropped ("Free agent BID"), and whoever signs him signs a free agent
  ui.ct = function (p) { return p.gm ? p.ct : 'FA'; };
  ui.pos = function (p) { return '<span class="pos">' + esc(p.fd ? 'F/D' : p.pos) + '</span>'; };
  ui.plink = function (p, label) {
    if (!p) return '';
    return '<a class="plink" href="#/player/' + encodeURIComponent(p.id) + '" data-pid="' + esc(p.id) + '">' + esc(label || p.n) + '</a>';
  };
  ui.pcell = function (p, opts) { // name + small context line
    opts = opts || {};
    var sub = [];
    if (opts.team !== false) sub.push(esc(p.t || ''));
    if (opts.age !== false && p.age) sub.push(Math.floor(U.ageNow(p)) + 'y');
    if (p.wv) sub.push('<span class="pill W" title="On waivers in Fantrax">waivers</span>');
    // a small headshot in front of the name (opts.av === false or DP.state.noAv leaves it out)
    var av = opts.av !== false && !(DP.state && DP.state.noAv) && DP.headshot ? DP.headshot(p, 24) : '';
    var pos = opts.pos ? ui.pos(p) : '';
    // phones: the position moves from the tag in front to the line under the name (app.css .ph-pos)
    var txt = ui.plink(p) + (DP.notes ? DP.notes.mark(p) : '') + ui.injBadge(p) + ' <span class="faint small psub">' + (pos ? '<span class="ph-pos">' + esc(p.fd ? 'F/D' : p.pos) + (sub.length ? ' · ' : '') + '</span>' : '') + sub.join(' · ') + '</span>' + (opts.more ? '<span class="pmore small muted">' + opts.more + '</span>' : '');   // more: a second line under the name, for lists
    return av || pos || (opts.av !== false && document.documentElement.dataset.pics === 'n') ? '<span class="pc">' + pos + av + '<span class="pct">' + txt + '</span></span>' : txt;
  };
  // the badge's word alone, for plain-text places (the share image). IR where the injury list says so: he was "(IR)" on the
  // Dashboard and "OUT" everywhere else the same day
  ui.injWord = function (p) { return !p.inj ? '' : p.inj[4] ? 'HOLD' : /IR|Injured reserve/i.test(p.inj[0]) ? 'IR' : /OUT|Injured/i.test(p.inj[0]) ? 'OUT' : 'DTD'; };
  ui.injBadge = function (p) {
    if (!p.inj) return '';
    var st = p.inj[0], hold = p.inj[4], bad = /OUT|IR|Injured/i.test(st);
    var t = (hold ? 'Contract holdout' : st) + (p.inj[1] ? ' · ' + p.inj[1] : '') + (p.inj[2] ? ' · ' + p.inj[2] : '') + ' (Daily Faceoff, ' + U.date(new Date(p.inj[3] + 'T12:00:00Z')) + ')';
    var E = DP.E, lw = E && E.injWeek ? E.lockWeek() : null, iw = lw !== null && lw !== undefined ? E.injWeek(p, lw) : null;
    if (iw) t += '. Week ' + (lw + 1) + ': players listed this way played about ' + U.fmt(iw.curve, 1) + ' of ' + iw.N + (iw.N === 1 ? ' game' : ' games') + (U.fmt(iw.set, 1) === U.fmt(iw.curve, 1) ? '' : '; ' + U.fmt(iw.set, 1) + ' when their manager locked them in');
    return ' <span class="badge ' + (bad ? 'bad' : 'warn') + '" title="' + esc(t) + '" aria-label="' + esc(t) + '">' + ui.injWord(p) + '</span>';
  };
  ui.depBadge = function (p) {
    if (!p.dep) return '';
    var d = p.dep, parts = [];
    if (d.ln) parts.push(d.ln.replace('F', 'L').replace(/^D/, 'D'));
    if (d.pp) parts.push('PP' + d.pp);
    if (d.g) parts.push(d.g === 1 ? 'G1' : 'G2');
    return parts.length ? ' <span class="chip" title="Daily Faceoff projected deployment">' + esc(parts.join(' · ')) + '</span>' : '';
  };
  ui.owner = function (p) { return p.gm ? U.teamLabel(p.gm) : (p.wv ? '<span class="pill W">Waivers</span>' : '<span class="muted">FA</span>'); };
  // p (optional): season WAR is a total against a replacement-level regular's games (about 77), so a player projected for
  // far fewer reads as one of the league's worst (Mrtka -14.9 on 1.6 projected games; HQ usability test). When the
  // missing games cost him at least 2 WAR, the cell gets a † and, on hover, his WAR over a replacement's games at his
  // projected rates; its color follows that rate. Tables with one get a footnote (ui.table)
  // a wide table of weeks or days starts at now on a phone (the column whose heading is .wk-at, or else .wk-now), next to the names that stay in sight
  ui.toNow = function (wrap) {
    var n = wrap && (U.qs('.wk-at', wrap) || U.qs('.wk-now', wrap)); if (!n || wrap.scrollWidth <= wrap.clientWidth) return;
    wrap.scrollLeft += n.getBoundingClientRect().left - U.qs('th', wrap).getBoundingClientRect().right;
  };
  ui.warCell = function (x, p) {
    var E = DP.E, rep = x < 0 && p && p.r && E && E.repl ? E.repl[p.slot] : null, at = null;
    if (rep && rep.gp > 0 && p.projGP < rep.gp) {
      var w = E.warOf(p, E.seasonTotals({ projGP: rep.gp, r: p.r, G: p.G }), rep);
      if (w && w.total - x >= 2) at = w.total;
    }
    if (at !== null) {
      var t = 'Projected for ' + U.fmt(p.projGP, p.projGP < 10 ? 1 : 0) + ' NHL games this season. Season WAR is a total, measured against a replacement-level player\'s ' + U.fmt(rep.gp, 0) + ' games, so the missing games cost him about ' + U.fmt(at - x, 1) + '. Over ' + U.fmt(rep.gp, 0) + ' games at his projected rates: ' + U.sgn(at, 1) + '.';
      return '<span class="' + (at < -0.05 ? 'bad' : 'faint') + '" title="' + esc(t) + '" aria-label="' + esc(U.fmt(x, 1) + '. ' + t) + '">' + U.fmt(x, 1) + '<sup>†</sup></span>';
    }
    var cls = x >= 8 ? 'good' : x >= 2 ? '' : x < -0.05 ? 'bad' : 'muted';
    return '<span class="' + cls + '">' + U.fmt(x, 1) + '</span>';
  };
  ui.delta = function (x, d, good) { // colored signed number; good = +1 if up is good
    if (x === null || x === undefined || isNaN(x)) return '–';
    var g = (good || 1) * x, t = U.sgn(x, d);   // what reads "0.0" is no change: a red zero looked like a loss
    return '<span class="' + (!/[1-9]/.test(t) ? 'muted' : g > 0 ? 'good' : 'bad') + '">' + t + '</span>';
  };
  ui.meter = function (frac, cls, title) {
    return '<div class="meter ' + (cls || '') + '"' + (title ? ' title="' + esc(title) + '"' : '') + '><span style="width:' + (U.clamp(frac, 0, 1) * 100).toFixed(1) + '%"></span></div>';
  };
  ui.gradeOf = function (pctile) { // 0..1 -> letter
    return pctile >= .9 ? 'A+' : pctile >= .78 ? 'A' : pctile >= .64 ? 'B+' : pctile >= .5 ? 'B' : pctile >= .36 ? 'C+' : pctile >= .22 ? 'C' : pctile >= .1 ? 'D' : 'F';
  };
  // A long page in views: segmented buttons above the page; cards marked data-tv="<key>" show only in their view.
  // The choice is remembered on this device under `store`; ?view=<key> in the address wins.
  // phone-only "show all": items from index n on get ui.xm(i, n) as an extra class, ui.xmore(total, n, what) adds the
  // button (desktop always shows the whole list; app.js opens the card around the button)
  ui.xm = function (i, n) { return i >= n ? ' xrowm' : ''; };
  ui.xmore = function (total, n, what) { return total > n ? '<div class="tbl-more xm"><button class="btn sm" data-xrows>Show all ' + total + (what ? ' ' + what : '') + '</button></div>' : ''; };
  // the same with a longer list on desktop too: the first nPhone items on a phone, the first nAll everywhere else
  // a long note in a table cell: three lines, plus a "more" button when it is cut off (app.js clampCheck adds it)
  ui.clampTxt = function (html, cls) { return '<span class="tclamp' + (cls ? ' ' + cls : '') + '">' + html + '</span>'; };
  ui.xm2 = function (i, nPhone, nAll) { return i >= nAll ? ' xrow' : ui.xm(i, nPhone); };
  ui.xmore2 = function (total, nPhone, nAll, what) { return total > nAll ? '<div class="tbl-more"><button class="btn sm" data-xrows>Show all ' + total + (what ? ' ' + what : '') + '</button></div>' : ui.xmore(total, nPhone, what); };
  // how much of the screen's top is taken: the header, and on a phone the Team Hub's view buttons once they stand under it
  // (t: something to scroll to; they will stand there by then when it comes after them)
  ui.headH = function (t) {
    var hd = U.qs('header.top'), H = hd ? hd.getBoundingClientRect().bottom : 0, s = U.qs('#main .tvrow.stay'), c = s && getComputedStyle(s);
    if (!c || c.position !== 'sticky') return H;
    var top = Math.max(H, parseFloat(c.top) || 0);   // where the row stands: with a mouse the header is a little lower than the place kept for it (51 of 53 px), and a table's heading lay over the buttons
    return (t ? s.compareDocumentPosition(t) & 4 : s.getBoundingClientRect().top <= top + 1) ? top + s.offsetHeight : H;
  };
  // the card a link names (needs.js, at=), its view opened first when it stands in another one; null when it isn't here. A page
  // that builds a view only when it is opened puts _bring(id) on its <main>: it gives the card, built if need be
  ui.bring = function (id) {
    var m = U.page, c = (m && m._bring && m._bring(id)) || document.getElementById(id), v = c && c.closest('[data-tv].tv-off'), b = v && U.qs('[data-tview="' + v.dataset.tv.split(' ')[0] + '"]', m);
    if (b) b.click();
    else if (v && m._view) { m._view(b = v.dataset.tv.split(' ')[0]); said(b); }
    return c;
  };
  // a view opened by something else than its button in the row (a card it holds, a search): the address and the row say so
  function said(v) { var h = U.parseHash(); h.q.view = v; try { U.setQuery({ view: v }); } catch (e) { /* the view is open all the same */ } DP.famAgain(); document.title = DP.viewName(h.route, h.q) + ' · Dynasty Puck HQ'; }
  // a page's own row of buttons: on a phone it goes on past the side, fades there, and an arrow brings the next ones (rowFade() in app.js)
  ui.moreRow = function (row, cls) { return '<div class="tvrow' + (cls ? ' ' + cls : '') + '">' + row + '<button type="button" class="famnext" tabindex="-1" aria-hidden="true" title="More buttons">›</button></div>'; };
  // a phone shows the first few only: the one that is on comes into view, clear of the arrow
  ui.showOn = function (el) { var on = U.qs('.tviews .on', el), row = on && on.parentNode; if (row && row.scrollWidth > row.clientWidth && on.offsetLeft + on.offsetWidth > row.clientWidth - 40) row.scrollLeft = on.offsetLeft - 24; };
  ui.views = function (views, q, store, label) {
    var has = function (k) { return views.some(function (v) { return v[0] === k; }); };
    var row = DP.inRow && DP.inRow('view');   // its views are buttons in the row under the tabs (app.js): the address says which, and there is no second row
    var cur = has(q) ? q : row ? views[0][0] : U.store.get(store, views[0][0]);
    if (!has(cur)) cur = views[0][0];
    if (row && cur !== (U.parseHash().q.view || views[0][0])) said(cur);
    var o = {
      cur: cur,
      html: row ? '' : ui.moreRow('<div class="seg tviews" role="tablist" aria-label="' + esc(label || 'Views') + '">' + views.map(function (v) { return '<button type="button" role="tab" data-tview="' + v[0] + '" aria-selected="' + (v[0] === cur) + '" class="' + (v[0] === cur ? 'on' : '') + '">' + v[1] + '</button>'; }).join('') + '</div>'),
      wire: function (el, onShow) {
        var show = function (v) {
          cur = o.cur = v; if (!row) U.store.set(store, v);
          U.qsa('[data-tv]', el).forEach(function (c) { c.classList.toggle('tv-off', c.dataset.tv.split(' ').indexOf(v) < 0); });
          U.qsa('[data-tview]', el).forEach(function (b) { var on = b.dataset.tview === v; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
          if (onShow) onShow(v);
          if (DP.starMark) DP.starMark();   // a starred view of this page lights up in the menu (stars.js)
        };
        show(cur); if (row) { el._view = show; el._front = views[0][0]; }   // (the view the page opens on: stars.js)
        ui.showOn(el);
        // where what a button shows starts below the screen (Team Hub on a phone: the tiles stand in between), the tap goes there:
        // it looked as if nothing had happened
        U.qsa('[data-tview]', el).forEach(function (b) { b.addEventListener('click', function () {
          show(b.dataset.tview);
          // (data-tvph: part of a view on a phone only)
          var c = U.qsa('[data-tv]:not(.tv-off)' + (U.vw() <= 600 ? ', [data-tvph]' : ''), el).filter(function (x) { return x.getClientRects().length; })[0], to = b.closest('.tvrow');
          if (!c) return; var y = c.getBoundingClientRect().top, up = ui.headH(c) + 8;
          if (y < up - 60) { window.scrollTo(0, window.scrollY + y - up); return; }   // tapped from further down (the buttons stay on screen): the new view from its start, not from its middle
          if (y <= window.innerHeight * 0.75) return;
          var p = getComputedStyle(to).position === 'sticky' ? c : to;   // where the buttons don't stay in view, they go to the top and what they show follows
          window.scrollTo(0, window.scrollY + p.getBoundingClientRect().top - ui.headH(p) - 8);
        }); });
        return show;
      }
    };
    return o;
  };
  ui.teamSelect = function (id, sel, blank) {
    return '<select id="' + esc(id) + '" aria-label="Team">' + U.teamOptions(sel, { blank: blank }) + '</select>';
  };
  // a choice that changes what a page shows, as a list: a page has one row of buttons, the one under the tabs. opts: [[value, name]]
  ui.choice = function (id, label, opts, cur) {
    return '<label>' + esc(label) + ' <select id="' + esc(id) + '">' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(cur) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>';
  };
  // a page that is about one team, and none is chosen: the fourteen, right there to tap (data-myteam: app.js). `what` ends the
  // sentence "Pick your team to see ..."; `any` = the page also has a list to look at a team without making it yours
  ui.teamAsk = function (what, any) {
    return '<section class="card teamask" aria-label="Pick your team"><h2>Which team is yours?</h2><p class="small muted">Pick it to see ' + esc(what || 'this page') + '. It stays on this device, and you can change it at the top right.' + (any ? ' Just looking? Use the list above.' : '') + '</p><div class="ta-grid">' +
      DP.meta.gms.slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); }).map(function (g) { return '<button type="button" class="btn" data-myteam="' + esc(g.code) + '">' + U.teamBadge(g.code) + '<span>' + esc(g.name) + '</span></button>'; }).join('') + '</div></section>';
  };
  ui.needTeam = function (el, what) { el.innerHTML = ui.teamAsk(what); };

  // short facts in a row, each kept in one piece, with the dot in front of the next one (at the end of a line it looked like a slip)
  ui.facts = function (L) { return L.map(function (x, i) { var short = x.replace(/<[^>]*>/g, '').length < 34; return '<span' + (short ? ' class="nw fact"' : '') + '>' + (i ? short ? '· ' : '·\u00a0' : '') + x + '</span>'; }).join(' '); };

  // ---------------------------------------------------------------- tooltip (delegated, for any [data-tip])
  var tipEl;
  function tipShow(e, html) {
    if (!tipEl) tipEl = U.qs('#tip');
    if (!tipEl) return;
    tipEl.innerHTML = html; tipEl.style.display = 'block';
    var x = e.clientX + 14, y = e.clientY + 14, w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    if (x + w > window.innerWidth - 8) x = e.clientX - w - 14;
    if (y + h > window.innerHeight - 8 || e.pointerType === 'touch') y = Math.max(8, e.clientY - h - 22);   // over the finger, not under it
    tipEl.style.left = Math.max(4, x) + 'px'; tipEl.style.top = Math.max(4, y) + 'px';
  }
  ui.tipShow = tipShow;
  ui.tipHide = function () { if (tipEl) tipEl.style.display = 'none'; };
  document.addEventListener('pointerover', function (e) {
    var t = e.target.closest && e.target.closest('[data-tip]');
    if (t) tipShow(e, t.getAttribute('data-tip'));
  });
  document.addEventListener('pointermove', function (e) {
    var t = e.target.closest && e.target.closest('[data-tip]');
    if (t) tipShow(e, t.getAttribute('data-tip'));
  });
  document.addEventListener('pointerout', function (e) {
    var t = e.target.closest && e.target.closest('[data-tip]');
    if (e.pointerType === 'touch') return;   // a tap's values stay up until the next tap or a scroll (they went with the finger)
    if (t && !(e.relatedTarget && t.contains(e.relatedTarget))) ui.tipHide();
  });
  document.addEventListener('pointerdown', function (e) { if (e.pointerType === 'touch' && !(e.target.closest && e.target.closest('[data-tip]'))) ui.tipHide(); });
  document.addEventListener('scroll', function () { if (tipEl && tipEl.style.display === 'block') ui.tipHide(); }, { passive: true, capture: true });
  document.addEventListener('focusin', function (e) {
    var t = e.target.closest && e.target.closest('[data-tip]');
    if (t) { var r = t.getBoundingClientRect(); tipShow({ clientX: r.right, clientY: r.top }, t.getAttribute('data-tip')); }
  });
  document.addEventListener('focusout', function () { if (!ui.tipHeld) ui.tipHide(); });   // (tipHeld: a finger is holding it, words.js)
  ui.tip = function (value, label) { return '<div class="tv">' + value + '</div>' + (label ? '<div class="tl">' + label + '</div>' : ''); };

  // ---------------------------------------------------------------- table
  ui._tstate = {}; ui._tn = 0; ui._tk = []; ui.restore = false;
  // a page that changes its own address (U.setQuery) keeps its tables' sort and search: what they remembered moves to the new
  // address, and what they remember from now on goes there too
  ui.tablesTo = function (was) {
    var T = ui._tstate, now = location.hash; if (was === now) return;
    if (ui._at === was) ui._at = now;   // (still the same page: drawn again, its tables come back. app.js)
    Object.keys(T).forEach(function (k) { if (k.indexOf(was + '|') === 0) T[now + k.slice(was.length)] = T[k]; });
    ui._tk.forEach(function (x) { x.to(was, now); });
  };
  // a page drawn again keeps a table (a) on the screen until the new one is worked out: the old table itself stands in for the
  // new page's empty box (b), so sorting it still works and counts, and it goes when the new one is drawn
  ui.tableStay = function (a, b) { var t = a._table; if (!t) return; a._new = b; b.parentNode.replaceChild(a, b); t.tk.on = true; ui._tk.push(t.tk); };
  // the columns of two drawings of one table: the same, or one has a few more (a column whose numbers come later)
  function akin(a, b) { var A = a.split(','), B = b.split(','), S = A.length < B.length ? A : B, L = S === A ? B : A; return S.length * 2 > L.length && S.every(function (k) { return L.indexOf(k) >= 0; }); }
  // cols: [{k, l, v(row)->sort value, f(row)->html, cls, title, csv(row), ph: next to the name on a phone, off: starts hidden,
  // lead: the name column when it isn't the first one}]. k is how a manager's own choice of columns finds the column again
  // (tables.js): keep it when a column's heading or place changes. o.variant: for a place that shows tables with different columns
  // the one trade button on a player: yours opens what he could bring (Trade Finder), anybody else's the Trade Machine with him in the deal,
  // which has the way to offers that suit both teams
  DP.tradeBtn = function (p, cls) {
    if (!p.gm) return '';
    return '<a class="' + (cls || 'btn') + '" href="' + (p.gm === DP.state.team ? U.hash('finder', null, { mode: 'give', p: p.id }) : U.hash('trade', null, { p: p.id })) + '">' + ui.icon('swap') + 'Trade</a>';
  };
  ui.table = function (el, o) {
    // somebody is typing in its search box, or on a heading, while it is drawn again: they stay there (unless it is off the screen)
    var fm = el._table && DP.focusMark ? DP.focusMark(el) : null, fr = fm && document.activeElement.getBoundingClientRect();
    if (fm && (fr.top < 0 || fr.bottom > window.innerHeight)) fm = null; if (fm && fm.tag === 'TH') fm.attrs = [];   // (a heading by its name: its number changes with a new column)
    if (el._new) { var nb = el._new; el._new = null; if (el.parentNode) el.parentNode.replaceChild(nb, el); el = nb; }   // (ui.tableStay)
    var TS = DP.tset; if (o._shown && o._shown === o.cols) o.cols = o._all;   // the same options drawn again
    o.cols = o.cols.filter(Boolean);
    // phones: columns marked ph (the ones a decision turns on) move up next to the name column, so they show without
    // scrolling sideways (sixth HQ usability test: the Trade Finder's For you / Mutual fit sat 669-887px across a 358px screen)
    if (o.cols.some(function (c) { return c.ph; }) && window.matchMedia && window.matchMedia('(max-width: 600px)').matches) {
      var s0 = Math.max(0, o.cols.findIndex(function (c) { return c.l !== '#' && c.l !== ''; })); if (s0 > 1) s0 = 0;
      var rest = o.cols.slice(s0 + 1);
      o.cols = o.cols.slice(0, s0 + 1).concat(rest.filter(function (c) { return c.ph; }), rest.filter(function (c) { return !c.ph; }));
    }
    // the column that stays in view when a wide table is scrolled sideways on a phone: the first one that isn't a rank number
    var stick = Math.max(0, o.cols.findIndex(function (c) { return c.l !== '#' && c.l !== ''; }));
    if (stick > 1) stick = 0;
    var ld = o.cols.findIndex(function (c) { return c.lead; }); if (ld >= 0 && ld < 3) stick = ld;
    var all = o.cols, T = TS ? TS.attach(el, o, all, stick + 1) : null;   // a table with columns to choose from: T.c is this manager's choice
    if (T && T.c || all.some(function (c) { return c.off; })) o.cols = TS ? TS.cols(all, stick + 1, T && T.c) : all.filter(function (c) { return !c.off; });
    // rows per page: the table's own choice, else 60; at most 25 on a phone, where every row is a thumb-scroll
    var PS = typeof window !== 'undefined' && vw() <= 700 ? Math.min(o.phPage || o.page || 25, 25) : o.page || 60;   // phPage: fewer still on a phone, for a table that isn't the last thing on its page
    var st = { sort: o.sort || null, desc: o.desc !== undefined ? o.desc : true, q: '', f: {}, shown: PS };
    (o.filters || []).forEach(function (f, i) { st.f[i] = f.def || ''; });
    // o.start = {filter index: value}: a link can open the table on one filter (the app's watch-list alerts)
    if (o.start) Object.keys(o.start).forEach(function (i) { var f = (o.filters || [])[i], v = o.start[i]; if (f && v != null && f.opts.some(function (op) { return op[0] === v; })) st.f[i] = v; });
    // Back / Forward to a page: the table comes back as it was left (sort, search, filters, rows shown). The key is
    // the page address plus the table's id (or its place on the page); app.js sets ui.restore only while re-rendering for Back/Forward.
    var DEF = { sort: st.sort, desc: st.desc, f: Object.assign({}, st.f) }, n0 = ui._tn = (ui._tn || 0) + 1;
    var tkey = location.hash + '|' + (el.id || n0), sig = all.map(function (c) { return c.k; }).sort().join(','), old = ((ui.restore || ui._again && !ui._again[tkey]) && ui._tstate[tkey]) || o.state;   // o.state: a state from api.state() to start from (a page redrawn with a new setting)
    var def = [o.variant || '', o.sort, o.desc].concat((o.filters || []).map(function (f) { return f.l + '=' + (f.def || ''); })).join('|');   // how it opens
    var pv = el._table, pg = U.page && el.id ? U.page._ts = U.page._ts || {} : null;   // pg: how this page's tables were last left, by id
    // (one entry a table: drawn again into its place, or gone from the page, the one before goes, with the rows it held)
    ui._tk = ui._tk.filter(function (x) { x.on = x.on || x.el.isConnected; return x.el !== el && (x.el.isConnected || !x.on); });
    var tk = { el: el, to: function (was, now) { if (tkey.indexOf(was + '|') === 0) tkey = now + tkey.slice(was.length); } }; ui._tk.push(tk);
    if (ui._again) ui._again[tkey] = 1;
    // drawn again into the same place with the same columns and order (a new week, data that came late), or with a column more
    // or less, or its card is a new one: what was typed and picked stays
    if (!old && (pv || pg)) {
      var ps = pv ? pv.state() : pg[el.id];
      if (ps && (pv && pv.o0 === sig + '|' + o.sort + '|' + o.desc || ps.def === def && akin(ps.sig, sig))) old = ps;
    }
    // the same table, with a column that comes later or came first: the order, search and filters are for this drawing too (sorted
    // before the "30 days" column was there and reloaded, the order was gone). Sorted by a column that isn't here yet, the state
    // waits (hold) for the drawing that has it, and is what is remembered until then, or until somebody sorts it another way
    var kin = !!old && (old.sig === sig || old.def === def && akin(old.sig, sig)), hold = null;
    if (old && !(kin && (!old.sort || all.some(function (c) { return c.k === old.sort; })))) hold = Object.assign({}, old);
    if (!kin) old = null;
    var hand = function (order) { if (hold) hold = order || !kin ? null : Object.assign({}, hold, { q: st.q, f: Object.assign({}, st.f), shown: st.shown }); };
    var sv = T ? TS.start(T, old) : null;   // a saved view just picked, or one that came in the address
    if (T && T.view) o.cols = TS.cols(all, stick + 1, T.c);
    if (sv) setState(sv);
    if (old) { if (!hold) { st.sort = old.sort; st.desc = old.desc; } st.q = o.search ? old.q : ''; st.shown = old.shown; (o.filters || []).forEach(function (f, i) { if (old.f[i] !== undefined && !(old.d && old.f[i] === old.d[i]) && f.opts.some(function (op) { return op[0] === old.f[i]; })) st.f[i] = old.f[i]; }); }   // (old.d: a filter left as it opened opens anew: Prospects kept the other team's rows after a switch of teams)
    var id = 't' + Math.random().toString(36).slice(2, 8);
    // phones: the search box and one Filters button on a line, the choices behind it, the ones in use as chips to tap off (app.css .tf)
    var tools = '', FL = (o.filters || []).length;
    if (o.search || o.filters || o.csv) {
      tools = '<div class="tbl-tools' + (o.search ? ' tf' : '') + '">';
      if (o.search) tools += '<input type="search" placeholder="' + esc(o.searchPh || 'Search…') + '" aria-label="Search table" data-r="q" value="' + esc(st.q) + '">' + (FL ? '<button type="button" class="btn tf-b" data-r="flt" aria-expanded="false">Filters</button>' : '');
      (o.filters || []).forEach(function (f, i) {
        tools += '<label class="small muted">' + esc(f.l) + ' <select data-r="f' + i + '" aria-label="' + esc(f.l) + '">' +
          f.opts.map(function (op) { return '<option value="' + esc(op[0]) + '"' + (op[0] === st.f[i] ? ' selected' : '') + '>' + esc(op[1]) + '</option>'; }).join('') + '</select></label>';
      });
      tools += '<span class="grow"></span><span class="small muted" data-r="count"></span>' + (o.search && FL ? '<span class="tf-c"></span>' : '');
      if (T) tools += (o.filters ? '<button type="button" class="tv-s" data-r="save" hidden>Save view</button><button type="button" class="tv-s" data-r="link" hidden title="A link that opens this table with the same filters, order and columns">Copy link</button>' : '') + '<button type="button" class="btn sm" data-r="cols" title="Choose the columns and their order' + (o.csv ? ', or download the table (CSV)' : '') + '">' + ui.icon('columns') + '<span class="tf-w">Columns</span></button>';
      if (o.csv) tools += '<button class="btn sm" data-r="csv" title="Download as CSV">' + ui.icon('download') + 'CSV</button>';
      tools += '</div>';
      if (T && o.filters) tools = '<div class="tv-row" data-r="views" role="group" aria-label="Saved views" hidden></div>' + tools;
    }
    el.innerHTML = tools + '<div class="tbl-wrap"' + (o.maxH ? ' style="max-height:' + o.maxH + 'px;overflow:auto"' : '') + '><table class="t hasstick' + (o.cls ? ' ' + o.cls : '') + '" id="' + id + '"><thead><tr></tr></thead><tbody></tbody></table></div><div class="tbl-more"></div>';
    var table = U.qs('#' + id, el), thead = U.qs('thead tr', table), tbody = U.qs('tbody', table), more = U.qs('.tbl-more', el);
    function hdr() {
      thead.innerHTML = o.cols.map(function (c, i) {
        var sortable = c.v !== null && c.sortable !== false;
        var cls = [c.cls || '', sortable ? 'sortable' : '', st.sort === c.k ? 'sorted' : '', i === stick ? 'stick' : '', / /.test(c.l || '') && !/\S-\S/.test(c.l) ? 'hw' : ''].join(' ');   // hw: a few words, which may take two lines (one with a hyphen would break at it)
        var arrow = st.sort === c.k ? '<span aria-hidden="true">\u00a0' + (st.desc ? '▾' : '▴') + '</span>' : '';   // (aria-sort says it)
        return '<th class="' + cls + '" data-i="' + i + '"' + (c.title ? ' title="' + esc(c.title) + '"' : '') + (sortable ? ' tabindex="0" aria-sort="' + (st.sort === c.k ? (st.desc ? 'descending' : 'ascending') : 'none') + '"' : '') + '>' + (c.l ? esc(c.l) : '<span class="sr-only">' + esc(c.title || 'Actions') + '</span>') + arrow + '</th>';
      }).join('');
    }
    // a team counts by its name (sorting, the search box, the CSV), not by the Fantrax code the rows carry
    var TN = (DP.E && DP.E.teamName) || {};
    function val(c, r) { var v = c.v ? c.v(r) : r[c.k]; return typeof v === 'string' && TN[v] ? TN[v] : v; }
    // the CSV: the exact number behind a column when that is the number its cells show first, and otherwise what the page says.
    // Many columns sort by something that only stands in for it: "–", "FA" and "needs help" by -99, "zz", 199.5, a record by its
    // win %, the last season of a contract by its place in the row (a "31 RFA" came out as 4). A dash, or a cell still being
    // worked out, is left empty. "3/8" becomes "3 of 8": a spreadsheet would make it a date. One answer for a whole column
    var ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
    function says(h) { return String(h).replace(/<span class="sr-only">[^<]*<\/span>/g, '').replace(/<svg.*?<\/svg>/g, '').replace(/<[^>]*>/g, ' ').replace(/&(nbsp|amp|lt|gt|quot|#39);/g, function (m, k) { return ENT[k]; }).replace(/\s+/g, ' ').trim(); }
    var none = function (t) { return /^[–—…-]?$/.test(t); }, wordy = function (t) { return /[a-z]/i.test(t) && !/\d/.test(t); };
    function first(v, t) {   // is v (or v as a percentage, in millions, in minutes) the first number in the text?
      var x = (t.replace(/(\d),(?=\d{3})/g, '$1').match(/\d+:\d\d|\d+\.?\d*|\.\d+/) || [])[0]; if (x === undefined) return false;
      var m = x.split(':'), n = m.length > 1 ? +m[0] + m[1] / 60 : +x, e = m.length > 1 ? 0.02 : 0.51 * Math.pow(10, -((x.split('.')[1] || '').length));
      return [1, 100, 1e-6].some(function (k) { return (k === 1 || (k === 100 ? /%/ : /\$/).test(t)) && Math.abs(Math.abs(v) * k - n) <= e + 1e-9; });
    }
    function csvCol(c) {
      if (!c.f) return function (r) { return val(c, r); };
      var exact = o.rows.every(function (r) { var v = val(c, r), t; if (typeof v !== 'number') return true; t = says(c.f(r)); return none(t) || wordy(t) || /^[<>]/.test(t) || first(v, t); });
      return function (r) {
        var v = val(c, r), nil = v === null || v === undefined, h; if (typeof v !== 'number' && v !== 'zz' && !nil) return v;
        h = c.f(r); if (nil && (!c.l || /<button|class="[^"]*\bbtn\b/.test(h))) return '';   // (a column nothing sorts by: its words, not its buttons)
        var t = says(h); if (none(t)) return '';
        if (nil || v === 'zz' || wordy(t) || !exact) return t.replace(/^(\d+) ?\/ ?(\d+)$/, '$1 of $2');
        return v < 0 && /^[\d.,]+$/.test(t) ? -v : v;   // (sorted the other way round: a seed)
      };
    }
    var plain = DP.jumpNorm || function (s) { return s.toLowerCase(); };   // ("ostlund" finds Östlund, as in the search box at the top)
    function words(r) { var s = o.search(r); return plain(s + ' ' + s.split(' ').map(function (w) { return TN[w] || ''; }).join(' ')); }
    function filtered() {
      var rows = o.rows.slice(), q = plain(st.q);
      if (q && o.search) rows = rows.filter(function (r) { return words(r).indexOf(q) >= 0; });
      (o.filters || []).forEach(function (f, i) { if (st.f[i] !== '') rows = rows.filter(function (r) { return f.fn(r, st.f[i]); }); });
      if (st.sort) {
        var c = all.find(function (x) { return x.k === st.sort; });   // (also a column that is hidden)
        if (c) rows.sort(function (a, b) {
          var x = val(c, a), y = val(c, b);
          if (x === null || x === undefined || (typeof x === 'number' && isNaN(x))) return 1;
          if (y === null || y === undefined || (typeof y === 'number' && isNaN(y))) return -1;
          var r = typeof x === 'string' ? x.localeCompare(y) : x - y;
          return st.desc ? -r : r;
        });
      }
      return rows;
    }
    // drawn again into the same place (a filter, data that came late): only the newest table answers. The old one's CSV button
    // used to download its file too
    var api = el._table = { rows: null, tk: tk, o0: sig + '|' + o.sort + '|' + o.desc };
    function body() {
      var rows = filtered(); api.rows = rows;
      var shown = rows.slice(0, st.shown), h = '';
      for (var i = 0; i < shown.length; i++) {
        var r = shown[i], rc = o.rowCls ? o.rowCls(r, i) : '';
        h += '<tr' + (rc ? ' class="' + rc + '"' : '') + '>';
        for (var j = 0; j < o.cols.length; j++) {
          var c = o.cols[j], v = c.f ? c.f(r, i) : esc(val(c, r));
          h += '<td' + (j === stick ? ' role="rowheader"' : '') + (c.cls || j === stick ? ' class="' + (c.cls || '') + (j === stick ? ' stick' : '') + '"' : '') + '>' + (v === undefined || v === null ? '' : v) + '</td>';
        }
        h += '</tr>';
      }
      // nothing left after a search or a filter: say so and offer to clear them (filters are remembered between visits)
      var narrowed = (st.q && o.search) || (o.filters || []).some(function (f, i) { return st.f[i] !== (f.def || ''); });
      // a filter can say why one of its choices is empty ("Nobody is on waivers right now") instead of the generic line
      var why = '';
      if (!rows.length && !st.q) (o.filters || []).forEach(function (f, i) { var m = f.empty && f.empty[st.f[i]]; if (!why && m) why = typeof m === 'function' ? m() : m; });
      if (!rows.length) h = '<tr><td colspan="' + o.cols.length + '" class="muted">' + (why ? esc(why) + ' <button class="btn sm" type="button" data-r="clear">Clear search and filters</button>' : narrowed && o.rows.length ? 'Nothing matches this search and these filters. <button class="btn sm" type="button" data-r="clear">Clear search and filters</button>' : esc(o.empty || 'Nothing to show.')) + '</td></tr>';
      tbody.innerHTML = h;
      more.innerHTML = rows.length > st.shown ? '<button class="btn sm" data-more="page">Show more (' + (rows.length - st.shown) + ' left)</button>' + (rows.length - st.shown > PS && rows.length <= 1500 ? ' <button class="btn sm ghost" data-more="all">Show all ' + rows.length + '</button>' : '') : '';
      // the footnote for greyed WAR cells (ui.warCell): phones can't hover for the reason
      if (h.indexOf('<sup>†</sup>') >= 0) more.insertAdjacentHTML('beforeend', '<p class="u-mts u-mb0 small faint">† Projected for fewer NHL games than a replacement-level regular plays. Season WAR is a total, so the missing games pull it below zero (point at it, or hold a finger on it, for his WAR over a full share of games at his rates). His dynasty value counts the seasons ahead.</p>');
      if (o.search) inUse();
      var bar = U.qs('.tbl-tools', el); if (bar) bar.hidden = !o.rows.length;   // nothing to search or download
      var cnt = U.qs('[data-r=count]', el);
      if (cnt) cnt.textContent = rows.length + (rows.length === 1 ? ' row' : ' rows');
      ui._tstate[tkey] = hold || { sig: sig, def: def, sort: st.sort, desc: st.desc, q: st.q, f: Object.assign({}, st.f), d: DEF.f, shown: st.shown };
      if (pg) pg[el.id] = ui._tstate[tkey];
      if (T) { if (T.view && !hold) Object.assign(ui._tstate[tkey], { view: T.view, vw: T.vw, vc: T.c }); TS.sync(T); }
      if (o.onRender) o.onRender(rows);
    }
    thead.addEventListener('click', function (e) {
      var th = e.target.closest('th'); if (!th) return;
      var c = o.cols[+th.dataset.i]; if (!c || c.v === null || c.sortable === false) return;
      if (st.sort === c.k) st.desc = !st.desc; else { st.sort = c.k; st.desc = c.asc ? false : true; }
      hand(1);
      // the headings are drawn again: the keyboard stays on the one that was pressed
      var had = thead.contains(document.activeElement); hdr(); body(); if (had) thead.children[+th.dataset.i].focus({ preventScroll: true });
    });
    thead.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.target.click(); } });
    more.addEventListener('click', function (e) {
      var b = e.target.closest('[data-more]'), n = st.shown; if (!b) return; st.shown = b.dataset.more === 'all' ? o.rows.length : st.shown + PS; hand(); body();
      // the button is gone: on to the first of the new rows
      var c = tbody.rows[n] && U.qs('a, button', tbody.rows[n]); if (c) c.focus({ preventScroll: true });
    });
    // for a screen reader: how many rows a search or a filter leaves, once the typing stops
    var cntT = 0;
    function heard() { clearTimeout(cntT);   /* (not over a card opened since) */ cntT = setTimeout(function () { if (el._table === api && el.isConnected && !el.closest('[inert]')) U.say(api.rows.length ? api.rows.length + (api.rows.length === 1 ? ' row' : ' rows') : 'Nothing matches'); }, 700); }
    el.addEventListener('input', function (e) {
      if (el._table !== api) return;
      var r = e.target.dataset && e.target.dataset.r;
      if (r === 'q') { st.q = e.target.value; st.shown = PS; hand(); body(); heard(); }
    });
    el.addEventListener('change', function (e) {
      if (el._table !== api) return;
      var r = e.target.dataset && e.target.dataset.r;
      if (r && r[0] === 'f') { st.f[+r.slice(1)] = e.target.value; st.shown = PS; hand(); body(); heard(); }
    });
    el.addEventListener('click', function (e) {
      if (el._table !== api) return;
      var on = e.target.closest('[data-r], [data-fx]') || el, r = on.dataset.r;   // (a tap on the icon in a button is a tap on the button)
      if (r === 'clear') {
        st.q = ''; (o.filters || []).forEach(function (f, i) { st.f[i] = f.def || ''; }); st.shown = PS; hand();
        controls(); body(); var q2 = U.qs('[data-r=q]', el) || U.qs('[data-r=f0]', el); if (q2) q2.focus();
        return;
      }
      if (r === 'csv') {
        csv(o.cols); if (o.cols.length < all.length && T && T.c) U.toast('Downloaded the columns shown. For all ' + all.length + ': Columns → CSV with all columns', 5000);
      } else if (r === 'flt') {
        on.setAttribute('aria-expanded', U.qs('.tbl-tools', el).classList.toggle('open'));
      } else if (on.dataset.fx) {
        var fi = +on.dataset.fx; st.f[fi] = off(o.filters[fi]); st.shown = PS; hand(); controls(); body(); U.qs('[data-r=flt]', el).focus({ preventScroll: true }); heard();
      } else if (T) TS.click(T, e);
    });
    function csv(cols) {
      U.download(o.csv, U.csv(filtered(), cols.filter(function (c) { return c.csv !== false; }).map(function (c) { return { l: c.l, v: c.csv || csvCol(c) }; })));
    }
    // the search box and the filters say what the table shows
    function controls() {
      var qi = U.qs('[data-r=q]', el); if (qi) qi.value = st.q;
      (o.filters || []).forEach(function (f, i) { var se = U.qs('[data-r=f' + i + ']', el); if (se) se.value = st.f[i]; });
    }
    // phones: how many filters are in use, on the button, and each as a chip. "All" is '' (a page can open on another choice)
    var off = function (f) { return f.opts.some(function (op) { return op[0] === ''; }) ? '' : f.def || ''; }, usedH = '';
    function inUse() {
      var box = U.qs('.tf-c', el), n = 0, h = !box ? '' : (o.filters || []).map(function (f, i) {
        var v = st.f[i], op = v !== off(f) && f.opts.filter(function (x) { return x[0] === v; })[0]; if (!op) return ''; n++;
        return '<button type="button" class="chip" data-fx="' + i + '" aria-label="' + esc('Take off the filter ' + f.l + ': ' + op[1]) + '">' + esc(f.l + ': ' + op[1]) + ' ✕</button>';
      }).join(''), k = h + (st.q ? '|q' : ''); if (k === usedH) return; usedH = k;
      U.qs('.tbl-tools', el).classList.toggle('act', !!(n || st.q)); if (!box) return;
      box.innerHTML = h; U.qs('[data-r=flt]', el).innerHTML = 'Filters' + (n ? ' <b>' + n + '</b>' : '');
    }
    // a saved view's order, search and filters (by the filter's name); one the table doesn't have today is passed over
    function setState(v) {
      var c = v && all.find(function (x) { return x.k === v.s; });
      st.sort = c ? v.s : DEF.sort; st.desc = c ? !!v.d : DEF.desc; st.q = (v && o.search && v.t) || ''; st.f = Object.assign({}, DEF.f); st.shown = PS;
      (o.filters || []).forEach(function (f, i) { var x = v ? (v.f || {})[f.l] : undefined; if (v) st.f[i] = f.def || ''; if (x !== undefined && f.opts.some(function (op) { return op[0] === x; })) st.f[i] = x; });
    }
    if (T) {
      T.row = U.qs('[data-r=views]', el);
      T.redraw = function () { o.cols = o._shown = TS.cols(all, stick + 1, T.c); hdr(); body(); };
      T.get = function (x) { x = x || st; var f = {}; (o.filters || []).forEach(function (y, i) { if (x.f[i] !== (y.def || '')) f[y.l] = x.f[i]; }); return { s: x.sort, d: x.desc ? 1 : 0, t: x.q || '', f: f }; };
      T.def = T.get(DEF); api.T = T;   // how it opens at this address, for a star (stars.js)
      T.put = function (v) { hand(1); setState(v); controls(); T.redraw(); };
      T.csv = function (every) { csv(every ? all : o.cols); };
    }
    if (o.cols !== all) { o._all = all; o._shown = o.cols; }
    hdr(); body(); if (fm) DP.focusBack(fm, el, true);
    api.update = function (rows) { if (rows) o.rows = rows; body(); };
    api.state = function () { return ui._tstate[tkey]; };
    return api;
  };

  // ---------------------------------------------------------------- modal
  // An open card gets its own history entry, so the Back button (or the back swipe on a phone) closes the card
  // instead of leaving the page underneath it. ui.onModal is set by app.js, which numbers the history entries.
  // Keyboard and screen readers: the dialog is named by its first heading, the page behind it is inert (Tab stays in
  // the dialog, and the page leaves the accessibility tree) and, once closed, focus goes back to what opened it (or,
  // when the page drew itself again, the same control in the new page)
  var KEEP = { 'modal-bg': 1, 'picker-bg': 1, toast: 1, say: 1, fxtoast: 1, tip: 1, showme: 1 };
  var opener = null, openMark = null, openAt = '';
  function setInert(on) {
    Array.prototype.forEach.call(document.body.children, function (c) {
      if (KEEP[c.id] || c.tagName === 'SCRIPT') return;
      if (on) { if (!c.hasAttribute('inert')) { c.setAttribute('inert', ''); c.dataset.mInert = '1'; } }
      else if (c.dataset.mInert) { c.removeAttribute('inert'); delete c.dataset.mInert; }
    });
  }
  ui.modal = function (html) {
    var bg = U.qs('#modal-bg'), body = U.qs('#modal-body'), was = bg.classList.contains('open');
    if (!was) { var a = document.activeElement; opener = a && a !== document.body && !bg.contains(a) ? a : null; openMark = opener && DP.focusMark ? DP.focusMark(document.body) : null; openAt = location.hash.split('?')[0]; }
    body.innerHTML = html; bg.classList.add('open');
    var hd = U.qs('h1, h2, h3', body);
    if (hd) { if (!hd.id) hd.id = 'modal-title'; bg.setAttribute('aria-labelledby', hd.id); bg.removeAttribute('aria-label'); }
    else { bg.removeAttribute('aria-labelledby'); bg.setAttribute('aria-label', 'Details'); }
    document.body.style.overflow = 'hidden';
    bg.scrollTop = 0;   // last: it makes the browser lay the page out, once for all of the above
    // (the page behind goes to sleep right after the first picture, before the box takes the keyboard: the browser goes over every line of it
    // for that, a third of the time a name took to open on a slow phone)
    if (was) setInert(true); else requestAnimationFrame(function () { setTimeout(function () { if (bg.classList.contains('open')) setInert(true); }, 0); });
    if (!was && ui.onModal) ui.onModal();
    setTimeout(function () { var b = U.qs('#modal-close'); if (b && bg.classList.contains('open') && !bg.contains(document.activeElement)) b.focus(); }, 30);
    return body;
  };
  // A question with a yes and a no, or one line to type, over whatever is open (a <dialog>, so also over ui.modal). The browser's own
  // confirm() and prompt() aren't used: they stop the page's clocks, and after a few of them a browser offers to show no more,
  // which answers every later question with "no" without a word. The words up to the first "?" (or line end) are the heading.
  //   ui.ask('Clear it? It stops bidding.', 'Clear it').then(function (yes) { … })         yes: true or null
  //   ui.ask('Undo the bid? …', 'Undo it', { input: '', label: 'Reason' }).then(…)         the text, or null when cancelled
  //   { careful: true }: the "no" has the keyboard's focus, not the "yes"
  //   { careful: 'anyway' }: the "yes" goes against a rule: not the orange main button either
  ui.ask = function (msg, ok, o) {
    o = o || {};
    var typed = o.input !== undefined, d = document.createElement('dialog');
    if (!d.showModal) return Promise.resolve(typed ? window.prompt(msg + (o.label ? '\n\n' + o.label : ''), o.input) : window.confirm(msg) || null);
    var m = /^([^?\n]{1,140}\?|[^\n]+)\s*([\s\S]*)$/.exec(String(msg)) || [0, msg, ''], old = U.qs('dialog.ask'), t0 = Date.now(), mark = DP.focusMark ? DP.focusMark(document.body) : null;
    if (old) old.close('no');
    d.className = 'ask'; d.setAttribute('aria-labelledby', 'ask-t'); if (m[2]) d.setAttribute('aria-describedby', 'ask-m');
    d.innerHTML = '<form method="dialog"><h2 id="ask-t">' + U.esc(m[1]) + '</h2>' + (m[2] ? '<p id="ask-m">' + U.esc(m[2]) + '</p>' : '') +
      (typed ? '<label>' + U.esc(o.label || '') + ' <input type="text" maxlength="200" autocomplete="off"' + (o.num ? ' inputmode="decimal"' : '') + '></label>' : '') +
      '<div class="controls"><button class="btn' + (o.careful === 'anyway' ? '' : ' primary') + '" value="ok">' + U.esc(ok || 'OK') + '</button><button class="btn ghost" value="no" formnovalidate>' + U.esc(o.no || 'Cancel') + '</button></div></form>';
    document.body.appendChild(d);
    var inp = U.qs('input', d), yes = U.qs('[value="ok"]', d);
    if (inp) inp.value = o.input == null ? '' : o.input;
    return new Promise(function (done) {
      var away = function () { d.close('no'); };
      // the second tap of a double tap, or a key held down, isn't an answer
      d.addEventListener('click', function (e) { if (Date.now() - t0 < 300 && e.target.closest('button')) e.preventDefault(); else if (e.target === d) { var r = d.getBoundingClientRect(); if (e.clientX && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close('no'); } });
      d.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter' && e.repeat) e.preventDefault(); });   // (Escape closes this one, not the dialog under it)
      window.addEventListener('hashchange', away);
      d.addEventListener('close', function () {
        window.removeEventListener('hashchange', away); d.remove();
        var a = document.activeElement; if (mark && DP.focusBack && (!a || a === document.body)) DP.focusBack(mark, document.body);   // the page was redrawn under it
        done(d.returnValue === 'ok' ? (typed ? inp.value : true) : null);
      });
      d.showModal(); d.returnValue = 'no';
      // (opt: an answer that can stay as it is. On a phone its keyboard isn't opened over the buttons: a tap on the box does that)
      var type = inp && !(o.opt && window.matchMedia && matchMedia('(pointer: coarse)').matches);
      (type ? inp : o.careful ? U.qs('[value="no"]', d) : yes).focus(); if (type) inp.select();
    });
  };
  ui.modalFrom = function () { return opener; };
  ui.closeModal = function (keepHistory) { // keepHistory === true: the history already moved (Back pressed, or a link followed)
    var bg = U.qs('#modal-bg'), was = bg.classList.contains('open');
    bg.classList.remove('open'); document.body.style.overflow = '';
    setInert(false);
    ui.tipHide();
    // the dialog's own history entry is stepped back over once whatever closed it is done: if that opened a page or another
    // dialog, the step isn't taken at all (it would undo it; app.js steps over the leftover entry when the reader goes Back)
    if (was && keepHistory !== true) setTimeout(function () {
      if (ui.selfBack && Date.now() - ui.selfBack < 5000) return;   // (a step is on its way: a dialog opened and closed meanwhile has no entry of its own, and a second step left the page)
      try { if (history.state && history.state.dpModal && !bg.classList.contains('open')) { ui.selfBack = Date.now(); history.back(); } } catch (e) { /* ignore */ }   // ui.selfBack: app.js knows this Back was ours
    }, 0);
    if (!was) return;
    var op = opener, mk = openMark, from = openAt; opener = openMark = null;
    // after the click handler that closed it has redrawn the page (most do)
    setTimeout(function () {
      if (bg.classList.contains('open')) return;   // another dialog opened meanwhile
      var a = document.activeElement; if (a && a !== document.body && !bg.contains(a)) return;   // focus already placed
      if (a && bg.contains(a)) a.blur();
      if (op && op.isConnected && op.getClientRects().length && !op.disabled && !op.closest('[inert]')) { try { op.focus({ preventScroll: true }); } catch (e) { op.focus(); } return; }
      if (mk && DP.focusBack && location.hash.split('?')[0] === from) DP.focusBack(mk, document.body);   // (a link in the box opened another page: a button there about the same player pulled it down to itself)
      a = document.activeElement;
      if (!a || a === document.body) { var m = U.qs('#main'); if (m) { try { m.focus({ preventScroll: true }); } catch (e) { m.focus(); } } }
    }, 60);
  };
})();
