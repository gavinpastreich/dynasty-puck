#!/usr/bin/env node
/* The instructions the owner and the managers follow, checked against what is really there (about a second, no browser):
   every link, file, folder, setting, job, check, server option and page address a document names exists; every button
   it says to press is a text of the site, the server or a GitHub job; and no table row has a cell too many (an unescaped
   "|" cuts the rest of a row off on GitHub). In docs/BUILD_NOTES.md: the links in its contents, and every title that the code or
   another document names. In Rules & Methods, "How the numbers are made": every card, column or button it names is on a page. And nothing private in any file: e-mail addresses, keys, names of people in the league.
     node tools/test/check_docs.js            Failures say file:line. A renamed button fails here until the text follows it. */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..'), at = (p) => path.join(ROOT, p), read = (p) => fs.readFileSync(at(p), 'utf8');
let n = 0, fails = 0; const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } };
const DOCS = ['README', 'COMMISSIONER', 'GO_LIVE', 'STAGING_REVIEW', 'wip/staging-pages', 'AUCTION_ROOM', 'AUCTION_AT_HOME', 'DRAFT_AT_HOME', 'AUCTION_SUMMER', 'AUCTION_TEST_NIGHT', 'AUCTION_DECISIONS', 'AUCTION_FOR_THE_COMMISSIONER', 'AUCTION_REVIEW_BRIEF', 'AUCTION_ROOMS_TO_TRY', 'IDEAS'].concat(['1-for-the-league', '2-for-the-commissioner', '3-for-your-friend-with-claude', 'README'].map((x) => '2026-12-26-messages-for-saturday/' + x)).map((x) => 'docs/' + x + '.md');
const GUIDES = ['tools/guide/guide.html', 'tools/guide/auction_guide.html', 'tools/guide/auction_commissioner.html', 'tools/guide/draft_commissioner.html'];
const cfg = JSON.parse(read('config/league.json'));

// ---- what the screens say: the site's code without its comments, the auction server, the jobs on GitHub, the setup files
const walk = (d, re) => fs.readdirSync(at(d), { withFileTypes: true }).reduce((l, e) => l.concat(e.isDirectory() ? walk(d + '/' + e.name, re) : re.test(e.name) ? [d + '/' + e.name] : []), []);
const plain = (s) => s.replace(/\\'/g, "'").replace(/&amp;/g, '&').replace(/’/g, "'");
const code = walk('assets/js', /\.js$/).filter((f) => !/\/(fx-|parked\/)/.test(f)).concat(['index.html', 'tools/auction-server/server.js', 'tools/auction-server/test-night.js', 'tools/auction-server/home.js']);
const JOBS = walk('.github/workflows', /\.yml$/).map((f) => (/^name: (.+)$/m.exec(read(f)) || [])[1].trim());
const SCREEN = plain(code.map((f) => read(f).split('\n').filter((l) => !/^\s*(\/\/|\*)/.test(l)).join('\n')).join('\n') + '\n' + walk('.github', /\.yml$/).map(read).join('\n'));
// buttons and pages that aren't ours: GitHub's, Fantrax's, a phone's
const ELSEWHERE = ['Actions', 'Run workflow', 'Disable workflow', 'Add file', 'Upload files', 'Create new file', 'Commit changes', 'History', 'Settings', 'Secrets and variables', 'Create codespace', 'Delete', '⋯',
  'Request an API Key', 'My own league', 'Share', 'Add to Home Screen', 'Install app'];
// a label with a season or a number in it is put together on the screen
const vague = (t) => t.replace(/\b20\d\d-\d\d\b/g, '\u0000').replace(/\bN\b/g, '\u0000').split('\u0000').map((x) => x.trim()).filter((x) => x.length > 2);
const shown = (t0) => { const t = t0.replace(/^\+ /, ''); return seen(t); };   // (the plus is a picture there)
const seen = (t) => ELSEWHERE.includes(t) || JOBS.includes(t) || SCREEN.includes(t) || (vague(t)[0] !== t && vague(t).length > 0 && vague(t).every((x) => SCREEN.includes(x)));
const routes = new Set((read('assets/js/app.js') + walk('assets/js', /^pages-.*\.js$/).map(read).join('')).match(/(?:DP\.pages(?:\.|\[')|\[')([a-z][\w-]*)/g).map((x) => x.replace(/^.*(?:\.|')/, '')));

// ---- files that don't exist yet, or live on another machine
const LATER = /^\.\/|<|…|\.\.\.|\*|^\/|^~|2027-28|raw\/seasons\/|^auction-20|board_2030|draft_2027_rookie|^(claude|data\/weeks|contracts\/owner)\/|example\.com|matchup_unread|^data\/health\.json$|^league\/|^backups\/|\.env$/;
const slug = (h) => h.toLowerCase().replace(/`|\*/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[^\w\- ]/g, '').trim().replace(/ /g, '-');

DOCS.forEach((f) => {
  const src = read(f), lines = src.split('\n'), heads = new Set(lines.filter((l) => /^#+ /.test(l)).map((l) => slug(l.replace(/^#+ /, ''))));
  let fence = false, cells = 0;
  lines.forEach((l, i) => {
    const where = f + ':' + (i + 1) + ' ';
    if (/^\s*```/.test(l)) { fence = !fence; return; }
    if (fence) return;
    // a table's rows have the cells of its heading
    if (/^\s*\|/.test(l)) { const c = (l.match(/(?<!\\)\|/g) || []).length; if (cells) ok(c === cells, where + 'this row has ' + (c - 1) + ' cells, its table ' + (cells - 1) + ' (write \\| for a bar inside a cell)'); else cells = c; } else cells = 0;
    // links
    for (const m of l.matchAll(/\]\(([^)\s]+)\)/g)) {
      const t = m[1]; if (/^(https?|mailto):/.test(t)) continue;
      const [p, h] = t.split('#');
      if (p) ok(fs.existsSync(path.join(path.dirname(at(f)), p)), where + 'the link ' + t + ' leads nowhere');
      else ok(heads.has(h), where + 'no heading #' + h + ' on this page');
    }
    // files, folders and checks
    for (const m of l.matchAll(/`([^`]+)`/g)) {
      const t = fs.existsSync(at(m[1])) ? m[1].split(' ')[0].replace(/[^/]*$/, '') : m[1].replace(/^(sudo )?(node|bash|python3?) /, '').split(' ')[0].replace(/:\d+$/, '');
      if (/^[\w.][\w./-]*\/[\w.-]*$/.test(t) && !LATER.test(m[1]) && !LATER.test(t) && !/^[\w-]+\.[a-z]+\//.test(t)) ok([t, 'docs/' + t, 'assets/js/' + t].some((x) => fs.existsSync(at(x))), where + 'no file or folder ' + t);
      else if (/^(auction|check|summer|site|live)[\w]*\.(js|py)$/.test(t) && f !== 'docs/GO_LIVE.md') ok(fs.existsSync(at('tools/test/' + t)), where + 'no check ' + t);
    }
    // what it says to press: a bold text after "press", "tap", "open", "choose" ..., or in a row of → steps
    const press = l.replace(/\]\([^)]*\)/g, ']');
    for (const m of press.matchAll(/(?:\b(?:[Pp]ress|[Tt]ap|[Oo]pen|[Cc]hoose|[Tt]ick|[Pp]ick)(?: the)? |→ )\*\*([^*]+)\*\*|\*\*([^*]+)\*\*(?= →)/g)) {
      const t = plain((m[1] || m[2]).replace(/[.,:]$/, '').replace(/`/g, '')).trim();
      if (/^(the |https?:)/i.test(t)) continue;
      ok(shown(t), where + 'nothing on the screen says "' + t + '"');
    }
    for (const m of l.matchAll(/dynasty-puck\/(?:staging\/)?#\/([\w-]+)/g)) ok(routes.has(m[1]), where + 'no page #/' + m[1]);
  });
  // the jobs a text sends somebody to
  for (const m of src.matchAll(/\*\*Actions\*\* → \*\*([^*]+)\*\*/g)) ok(JOBS.includes(m[1]), f + ' no job called "' + m[1] + '" in .github/workflows');
});

// ---- the guides: every page they link to, every bold label that is a name on the screen
GUIDES.forEach((f) => {
  const s = read(f);
  for (const m of s.matchAll(/\[\[([\w-]+)[^|\]]*\|/g)) ok(routes.has(m[1]), f + ' links to a page that isn\'t there: ' + m[1]);
  for (const m of s.matchAll(/(?:[Pp]ress|[Tt]ap|→) <b>([^<{]+)<\/b>/g)) { const t = plain(m[1]).replace(/[.,:]$/, ''); ok(shown(t), f + ' nothing on the screen says "' + t + '"'); }
});

// ---- the news: every page loads the newest ones (pages-info.js), Data & Updates the older ones too (pages-about.js). Over 39 in the
// first file? Move its oldest to the top of the second
{
  const s = read('assets/js/pages-info.js'), n = (s.slice(s.indexOf('DP.NEWS = ['), s.indexOf('\n  ];', s.indexOf('DP.NEWS = ['))).match(/^\s+\['20/gm) || []).length;
  ok(n >= 10 && n < 40, 'assets/js/pages-info.js has ' + n + ' news entries (10 to 39 belong there)');
}

// ---- nothing private in what anybody can read (this repository is public): no person's e-mail address or name, no key, no path on
// somebody's computer. The names are the ones in the league's draft sheets, by their fingerprints (PEOPLE in tools/build_data.py)
{
  const T = /\.(js|py|md|html|json|ya?ml|sh|bat|txt|css|R|toml|example|patch|ics)$|\/(Caddyfile|Dockerfile[.\w]*)$/, files = ['docs', 'assets', 'config', 'tools', '.github', '.devcontainer', 'fa', 'prospects', 'legacy'].reduce((l, d) => l.concat(walk(d, T)), ['index.html', 'sw.js', 'manifest.json', 'README.md', 'CLAUDE.md']).filter((f) => !/\/(node_modules|out|cache)\//.test(f));
  const people = new Set(((/^PEOPLE = \{([\s\S]*?)^\}/m.exec(read('tools/build_data.py')) || [])[1] || '').match(/"[0-9a-f]{12}"/g)), key = (t) => '"' + require('crypto').createHash('sha256').update(t.toLowerCase()).digest('hex').slice(0, 12) + '"';
  const MAIL = /[\w.%+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi, FINE = /@([\w-]+\.)*(example\.\w+|[\w-]+\.(test|invalid)|users\.noreply\.github\.com)$|^noreply@anthropic\.com$|@(smtp\.|fcm\.)|^you@/i, own = ((cfg.alerts || {}).emailAddress || '').toLowerCase();
  const KEY = /\bgh[pousr]_[A-Za-z0-9]{30}|\bgithub_pat_\w{20}|\bsk-[\w-]{24}|\bAKIA[0-9A-Z]{16}\b|\bAIza[\w-]{35}|\bxox[abprs]-\w{8}|-----BEGIN [A-Z ]*PRIVATE KEY-----/, HOME = /[A-Z]:[\\/]+Users[\\/]+[\w.]+|\/Users\/[a-z][\w.]*\//;
  const pairs = new Map(), at1 = (s, i) => ':' + (s.slice(0, i).split('\n').length);
  files.forEach((f) => {
    const s = read(f), k = KEY.exec(s), h = HOME.exec(s);   // (what is found isn't printed: this check's output is public as well)
    for (const m of s.matchAll(MAIL)) if (!FINE.test(m[0]) && m[0].toLowerCase() !== own) ok(false, f + at1(s, m.index) + ' has somebody\'s e-mail address');
    if (k) ok(false, f + at1(s, k.index) + ' looks like a key or a token'); if (h && f !== 'tools/test/check_docs.js') ok(false, f + at1(s, h.index) + ' has a path on somebody\'s computer');
    if (!/^legacy\/|\.ics$|^tools\/research\/.*\.json$/.test(f)) for (const m of s.matchAll(/\b([A-Z][a-z]+)(?= ([A-Z][A-Za-z]*)\b)/g)) { const t = m[1] + ' ' + m[2]; if (!pairs.has(t)) pairs.set(t, f + at1(s, m.index)); }
  });
  ok(people.size > 13, 'tools/build_data.py has the fingerprints of the names in the draft sheets: ' + people.size);
  for (const [t, where] of pairs) if (people.has(key(t))) ok(false, where + ' has the name of somebody in the league');
  ok(files.length > 500 && pairs.size > 1000, 'read for private details: ' + files.length + ' files, ' + pairs.size + ' names');
}

// ---- docs/README.md says which document is for whom: every file of the folder is in it (or its other format is)
{
  const idx = read('docs/README.md');
  fs.readdirSync(at('docs')).filter((f) => /\.\w+$/.test(f) && f !== 'README.md').forEach((f) => ok(idx.indexOf('(' + f + ')') > 0 || new RegExp('\\(' + f.replace(/\.\w+$/, '') + '\\.\\w+\\)').test(idx), 'docs/README.md doesn\'t name docs/' + f));
}

// ---- the summer's papers (rehearsed 2026-12-26): what the auction runs from is the live site and its branch, never the preview (its own sign-ins, a banner);
// the way into the room for a manager who comes from the menu is on the list; and the server isn't switched off before the last thing that needs it
{
  const run = walk('tools/auction-server', /\.(js|sh|bat|yml|example)$|Caddyfile|Dockerfile/).concat(['docs/AUCTION_AT_HOME.md', 'docs/DRAFT_AT_HOME.md', 'docs/AUCTION_SUMMER.md']), prev = run.filter((f) => /happy-lamport|\/staging\//.test(read(f)));
  ok(run.length > 8 && !prev.length, 'the auction runs from the live site and main, not from the preview: ' + prev.join(', '));
  const sum = read('docs/AUCTION_SUMMER.md'), row = (re) => sum.split('\n').findIndex((l) => /^\|/.test(l) && re.test(l)), menu = row(/`auctionRoom` to `"menu"`/), calls = row(/Until the calls close/), check = row(/It now checks every player/), off = row(/Switch the server off/), home = read('docs/AUCTION_AT_HOME.md');
  ok(menu > 0 && menu < calls, 'docs/AUCTION_SUMMER.md: the room is shown to everybody ("auctionRoom") before the calls'); ok(check > 0 && off > check && sum.toLowerCase().split('switch the server off').length === 2, 'docs/AUCTION_SUMMER.md: the server goes off after the last check of "Enter on Fantrax", and only there');
  ok(home.indexOf('needed until September') > 0 && home.indexOf('needed until September') < home.indexOf('`tailscale funnel reset`'), 'docs/AUCTION_AT_HOME.md: the address goes after the last check too');
}

// ---- the steps of docs/AUCTION_AT_HOME.md that the program for a home PC sends its host to. For the draft (--draft) it names docs/DRAFT_AT_HOME.md with the
// same numbers, and that paper sends its reader to steps of the auction's
{
  const step = (d, n) => (new RegExp('^' + n + '\\. \\*\\*(.*?)\\*\\*', 'm').exec(d) || [])[1] || '', src = read('tools/auction-server/home.js') + read('tools/auction-server/test-night.js') + read('tools/auction-server/start-at-home.bat') + read('tools/auction-server/start-draft-at-home.bat');
  const said = [...src.matchAll(/([Ss]teps? [\d, and]+\d|[Ss]tep \d) (?:of docs\/AUCTION_AT_HOME|of ' \+ PAPER|there)/g)].map((m) => m[1].toLowerCase()), papers = ['AUCTION_AT_HOME', 'DRAFT_AT_HOME'].map((f) => read('docs/' + f + '.md'));
  papers.forEach((d, i) => ok(/address/.test(step(d, 2)) && /copies/.test(step(d, 3)) && /Start the room/.test(step(d, 4)), 'docs/' + ['AUCTION', 'DRAFT'][i] + '_AT_HOME.md: step 2 is the address, 3 the copies, 4 the start: ' + [2, 3, 4].map((n) => step(d, n)).join(' / ')));
  ok(said.length > 5 && said.every((x) => ['step 2', 'steps 3 and 4', 'step 4'].includes(x)), 'tools/auction-server/home.js names steps of docs/AUCTION_AT_HOME.md: ' + said.join(', '));
  ok(/programs and the code/.test(step(papers[0], 1)) && /Keep the computer on/.test(step(papers[0], 5)) && /Keep the computer on/.test(step(papers[1], 5)), 'the steps 1 and 5 docs/DRAFT_AT_HOME.md points to are what it says');
  // the draft's port and its public one are in the paper as the program has them, and switching it off never takes the auction's address along
  const home = read('tools/auction-server/home.js'), port = (/DRAFT \? (\d+) : 8810/.exec(home) || [])[1], pub = (/au\.address \+ ':(\d+)'/.exec(home) || [])[1];
  ok(port && pub && papers[1].includes('\n   tailscale funnel --bg --https=' + pub + ' ' + port + '\n') && papers[1].includes('`tailscale funnel --bg --https=' + pub + ' ' + port + ' off`') && papers[0].includes('tailscale funnel --bg 8810 off'), 'docs/DRAFT_AT_HOME.md: the line for the address has the ports of home.js (' + pub + ' to ' + port + '), and only that one goes off');
}

// ---- "How the numbers are made" (pages-about.js): what it calls by a name in quotes is on a page of the site (2026-12-25: a card of Draft Picks,
// two columns of What moved and a scale of Trade Values had gone and were still explained), a "section N" is one of its chapters, and
// nobody outside it is sent to a number: the chapters show names, not numbers
{
  const L = read('assets/js/pages-about.js').split('\n'), a = L.findIndex((l) => /<h3>1 · /.test(l)), z = L.length - 1 - [...L].reverse().findIndex((l) => /<h3>\d+ · /.test(l));
  const nums = new Set(L.map((l) => (/<h3>(\d+) · /.exec(l) || [])[1]).filter(Boolean)), text = L.slice(a, z + 6).filter((l) => !/^\s*\/\//.test(l));
  const rest = plain(code.filter((f) => !/\/(pages-about|pages-info|app|jump)\.js$/.test(f)).map((f) => read(f).split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n').replace(/\s\/\/ .*/g, '')).join('\n')).toLowerCase();
  const own = ['like …', 'who would help most', 'who could want him', "with week n's live score", '2027 tab', 'salary cap: $x'];   // (put together on the screen, or a way to say it)
  let k = 0; ok(a > 0 && nums.size > 60, 'the chapters of "How the numbers are made" are found: ' + nums.size);
  text.forEach((l) => {
    for (const m of plain(l).replace(/<[^>]*>/g, '').matchAll(/"([A-Za-z][^"<>+]{2,60})"/g)) { const t = m[1].replace(/[ ,.\\]+$/, '').toLowerCase(); k++; ok(own.includes(t) || rest.includes(t), 'assets/js/pages-about.js, "How the numbers are made" names "' + m[1] + '", which no page shows'); }
    for (const m of l.matchAll(/\b(?:section|entry) (\d+)/g)) ok(/^section/.test(m[0]) && nums.has(m[1]), 'assets/js/pages-about.js: "' + m[0] + '" is no chapter');
  });
  ok(k > 20, 'names in quotes read: ' + k);
  code.filter((f) => !/pages-about|auction/.test(f)).concat(DOCS, 'docs/MODEL_CHANGES.md').forEach((f) => { const i = read(f).split('\n').findIndex((l) => !/^\s*(\/\/|\*)/.test(l) && /(Methods|Rules)[^.<]{0,12}, section \d+/.test(l.replace(/\s\/\/ .*/, ''))); ok(i < 0, f + ':' + (i + 1) + ' sends to a section by its number, and they have names'); });
}

// ---- the PDF for the league's commissioner: its questions are the ones in docs/AUCTION_DECISIONS.md (same number, same page: the
// league's five, then the rest), with the same names and measured lengths; its link opens a page; no step number is missing
{
  const f = 'tools/guide/auction_commissioner.html', s = read(f), d = read('docs/AUCTION_DECISIONS.md'), five = d.indexOf('## Only your league'), rest = d.indexOf('## The rest'), end = d.indexOf('## How long');
  // (the PDF counts from 1; the document's second column has the PDF's number next to its own)
  const said = (t) => [...t.matchAll(/^\| (\d+) \| (\d+) \|/gm)].map((m) => m[2] + '=' + m[1]).join(), asked = (t) => [...t.matchAll(/data-q="(\d+)" data-decision="(\d+)"><i>(\d+)<\/i>/g)].map((m) => (m[1] === m[3] ? m[1] : '?') + '=' + m[2]).join(), cut = s.indexOf('6  THE DEFAULTS');
  ok(five > 0 && rest > five && end > rest && cut > 0, f + ' and docs/AUCTION_DECISIONS.md have their two lists of questions');
  ok(asked(s.slice(0, cut)) === said(d.slice(five, rest)), f + ', page 5: the questions are (PDF = document) ' + asked(s.slice(0, cut)) + ', in docs/AUCTION_DECISIONS.md ' + said(d.slice(five, rest)));
  ok(asked(s.slice(cut)) === said(d.slice(rest, end)), f + ', page 6: the questions are ' + asked(s.slice(cut)) + ', in docs/AUCTION_DECISIONS.md ' + said(d.slice(rest, end)));
  ok([...s.matchAll(/data-q="(\d+)"/g)].every((m, i) => +m[1] === i + 1), f + ': the questions are numbered 1, 2, 3 ... in order');
  // the ones the PDF only tells in its last lines: "smaller" in the document's second column
  { const small = [...d.matchAll(/^\| (\d+) \| smaller \|/gm)].map((m) => m[1]).join(' '), told = (/data-smaller="([\d ]+)"/.exec(s) || [])[1]; ok(small && small === told, f + ': the smaller questions are ' + told + ', in docs/AUCTION_DECISIONS.md ' + small); }
  for (const m of s.matchAll(/data-q="(\d+)" data-decision="\d+">(.*?)<\/div>/gs)) ok((m[2].match(/class="d"/g) || []).length === 1 && (m[2].match(/<span/g) || []).length > 1, f + ' question ' + m[1] + ': one answer in bold (what the room does now) and at least one other');
  ['Edvinsson, Byram, Kasper', '5.2 days', '8.1 days', '3.1 days', '6.5 days', '2.1 hours', 'all 15'].forEach((x) => { const t = x === '8.1 days' ? 'the slowest 8.1' : x; ok(s.includes(t) && d.includes(x), 'the same in ' + f + ' and docs/AUCTION_DECISIONS.md: ' + x); });
  // (question 21's prices are worked out from config/league.json when the PDF is built; the words around them are these)
  const F = cfg.initialAuctionRfa, more = F.sheet2027Tab.base.map((x, i) => x - F.formula.base[i]); ok(Math.min(...more) === 0.5 && Math.max(...more) === 1 && F.formula.mult.join() === F.sheet2027Tab.mult.join() && s.includes('$0.5M to $1M more per season'), f + ', question 21: the 2027 tab is $0.5M to $1M dearer');
  const L = /^LINK = "(.*)"$/m.exec(read('tools/guide/build_auction_commissioner.py')), r = L && /#\/([\w-]+)/.exec(L[1]); ok(r && routes.has(r[1]) && read('tools/guide/shoot_commissioner.js').includes(L[1].replace(/^[^#]*/, '')), 'the practice link of ' + f + ' opens a page, and the steps start from it');
  ok([...s.matchAll(/<h2><i>(\d+)<\/i>/g)].map((m) => m[1]).join() === '1,2,3,4,5,6,7,8,9,10', f + ': the steps are numbered 1 to 10');
  // a link in a PDF goes to the web, never to the folder it was built in (2026-12-24: two in the work summary did)
  ['docs', 'assets'].forEach((d) => fs.readdirSync(at(d)).filter((f) => /\.pdf$/.test(f)).forEach((f) => ok(!fs.readFileSync(at(d + '/' + f), 'latin1').includes('file:///'), d + '/' + f + ': no link to a file on the computer that built it')));
  ok(fs.existsSync(at('docs/AUCTION_FOR_THE_COMMISSIONER.pdf')), 'docs/AUCTION_FOR_THE_COMMISSIONER.pdf is there');
  // while the league isn't told about the auction room, the guide in the menu has no way into it (built once before guide.html was cleaned, it did)
  if (cfg.auctionRoom !== 'menu') ok(!/URI \([^)]*(#\/(auction-(?!plan)|try-rooms)|Auction-Quick-Guide)/.test(fs.readFileSync(at('assets/Dynasty-Puck-HQ-Guide.pdf'), 'latin1')), 'assets/Dynasty-Puck-HQ-Guide.pdf: no link to the auction room (build it again: tools/guide/build_guide.py)');
}

// ---- the paper on the draft room for the commissioner: every name in it is in the room's own code (not only somewhere on the site), its questions are
// the ones in docs/wip/DRAFT_ROOM.md in their order, its link opens the room, and it stays short, plain and without values of ours
{
  const f = 'tools/guide/draft_commissioner.html', s = read(f), room = plain(['pages-draftroom', 'pages-draftbell', 'draft-core'].map((x) => read('assets/js/' + x + '.js').split('\n').filter((l) => !/^\s*(\/\/|\*)/.test(l)).join('\n')).join('\n'));
  // (a text of its own there, between quotes or tags: "Pick" and "Mine" are in many words)
  const names = [...new Set([...s.matchAll(/<b class="k">([^<…]+)<\/b>/g)].map((m) => plain(m[1])))], own = (t) => new RegExp('[\'">]\\s*' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[\'"<]').test(room);
  ok(names.length > 30, f + ' marks the names on the screen: ' + names.length); names.forEach((t) => ok(own(t), f + ': nothing in the draft room is called "' + t + '"'));
  const d = read('docs/wip/DRAFT_ROOM.md'), a = d.indexOf('\n## Questions for the league'), qs = [...d.slice(a, d.indexOf('\n## ', a + 5)).matchAll(/^\d+\. (.*)$/gm)].map((m) => m[1].replace(/\*\*/g, '')), asked = [...s.matchAll(/data-q="(\d+)" data-doc="([^"]+)"><i>(\d+)<\/i>/g)];
  ok(a > 0 && qs.length > 5 && asked.length === qs.length, f + ' asks ' + asked.length + ' questions, docs/wip/DRAFT_ROOM.md has ' + qs.length);
  asked.forEach((m, i) => ok(+m[1] === i + 1 && m[1] === m[3] && (qs[i] || '').startsWith(m[2]), f + ', question ' + m[1] + ' ("' + m[2] + '"): number ' + (i + 1) + ' in docs/wip/DRAFT_ROOM.md is "' + (qs[i] || '').slice(0, 60) + '"'));
  const L = /^LINK = "(.*)"$/m.exec(read('tools/guide/build_draft_commissioner.py')); ok(L && /#\/draft-room$/.test(L[1]) && routes.has('draft-room') && read('tools/guide/shoot_draft.js').includes("LINK = '#/draft-room'"), 'the link of ' + f + ' opens the draft room, and its steps start from it');
  const words = s.slice(s.indexOf('<body>')).replace(/<!--[^]*?-->/g, '').replace(/<[^>]+>/g, ' '), n = (s.match(/<section class="page">/g) || []).length; ok(n > 0 && n < 5 && s.includes('>' + n + ' of ' + n + '<'), f + ' has four pages at most: ' + n);
  ok(!/[!\u2013\u2014]/.test(words), f + ': no exclamation mark and no long dash'); ok(!/HQ expects|\blikely\b|\bworth\b|suggest/i.test(words), f + ': no values of ours and no advice on players');
  ok(fs.existsSync(at('docs/DRAFT_FOR_THE_COMMISSIONER.pdf')), 'docs/DRAFT_FOR_THE_COMMISSIONER.pdf is there (tools/guide/build_draft_commissioner.py)');
}

// ---- the commissioner's table of settings: each one exists, and none is missing from it
{
  const t = read('docs/COMMISSIONER.md'), a = t.indexOf('| Setting | Meaning |'), rows = t.slice(a, t.indexOf('\n\n', a)).split('\n').slice(2), named = new Set();
  rows.forEach((r) => (r.split('|')[1].match(/`(\w+)`/g) || []).forEach((k) => named.add(k.replace(/`/g, ''))));
  ok(named.size > 15, 'the table of settings is in docs/COMMISSIONER.md');
  named.forEach((k) => ok(k in cfg, 'docs/COMMISSIONER.md explains `' + k + '`, which isn\'t in config/league.json'));
  // (the season's own four are in the new-season checklist)
  Object.keys(cfg).filter((k) => !/^_|(N|n)ote$/.test(k)).forEach((k) => ok(named.has(k) || new RegExp('`' + k + '`').test(t), 'config/league.json has `' + k + '`, docs/COMMISSIONER.md doesn\'t mention it'));
}
// ---- the auction server's options, both ways, and the list of its checks
{
  const t = read('docs/AUCTION_ROOM.md'), srv = read('tools/auction-server/server.js') + read('tools/auction-server/alerts.js'), a = t.indexOf('| Flag | Environment |'), tab = t.slice(a, t.indexOf('\n\n', a));
  const have = new Set([...srv.matchAll(/(?:arg|flag)\('(--[\w-]+)'/g)].map((m) => m[1])), say = new Set((tab.match(/`(--[\w-]+)/g) || []).map((x) => x.slice(1)));
  ok(say.size > 10, 'the table of server options is in docs/AUCTION_ROOM.md');
  say.forEach((x) => ok(have.has(x), 'docs/AUCTION_ROOM.md: the server has no option ' + x));
  (t.match(/\bAUCTION_[A-Z_]+\b/g) || []).forEach((x) => ok(['.md', '.pdf'].some((e) => fs.existsSync(at('docs/' + x + e))) || [srv, read('tools/auction-server/deploy/docker-compose.yml'), read('tools/auction-server/deploy/env.example')].some((s) => s.includes(x)), 'docs/AUCTION_ROOM.md: nothing reads ' + x));
  const sec = t.slice(t.indexOf('\n## Tests'));
  fs.readdirSync(at('tools/test')).filter((x) => /^(check_auction_\w+|auction_\w*check|auction_soak|auction_https_rehearsal)\.js$/.test(x)).forEach((x) => ok(sec.includes('`' + x + '`'), 'docs/AUCTION_ROOM.md, "Tests", leaves out ' + x));
}
// ---- docs/BUILD_NOTES.md: its links lead to a heading, and a title named in the code ('docs/BUILD_NOTES.md "The data gate"') is one
{
  const t = read('docs/BUILD_NOTES.md'), names = t.split('\n').filter((l) => /^#+ /.test(l)).map((l) => l.replace(/^#+ /, '')), seenAt = {}, ids = new Set();
  names.forEach((h) => { const a = slug(h), k = seenAt[a] = (seenAt[a] || 0) + 1; ids.add(k > 1 ? a + '-' + (k - 1) : a); });
  for (const m of t.matchAll(/\]\(#([^)\s]+)\)/g)) ok(ids.has(m[1]), 'docs/BUILD_NOTES.md: no heading #' + m[1]);
  ok(names.includes('New notes, not sorted yet'), 'docs/BUILD_NOTES.md has a place for new notes');
  // (a merge with a branch from before the notes were sorted kept both orders: 7,000 lines instead of 4,500. "Smaller things" and the like may repeat)
  const twice = t.split('\n').filter((l) => l.length > 90 && !/^\|/.test(l)).filter((l, i, L) => L.indexOf(l) !== i); ok(twice.length < 5, 'docs/BUILD_NOTES.md has ' + twice.length + ' lines twice, e.g. "' + (twice[0] || '').slice(0, 80) + '"');
  const has = (q) => names.some((h) => h.startsWith(q));
  // "Replaced on <date>: see "<title>"" under an older note's heading: all the titles in that paragraph
  t.split(/\n\n+/).filter((x) => /^\*\*[^*]*\bsee "/.test(x)).forEach((x) => { for (const m of x.replace(/\n/g, ' ').matchAll(/"([^"]+)"/g)) ok(has(m[1]), 'docs/BUILD_NOTES.md: "' + m[1] + '" is no heading (' + x.slice(0, 60) + '...)'); });
  walk('assets/js', /\.js$/).concat(walk('tools', /\.(js|py|sh)$/), walk('docs', /\.md$/), 'CLAUDE.md', 'README.md').forEach((f) => {
    const s = read(f).replace(/\n[ \t]*(\/\/|\*|#)?[ \t]*/g, ' ');   // (a title can run over two lines of a comment)
    if (f !== 'tools/test/check_docs.js') for (const m of s.matchAll(/BUILD_NOTES(?:\.md)?`? "([^"]{4,120})"/g)) ok(has(m[1]), f + ' points to a note that isn\'t in docs/BUILD_NOTES.md: "' + m[1] + '"');
  });
}
// ---- all.js --port=N: the first check gets N itself, the next N + 100 (it began at N + 100, in the next helper's ports)
{
  const l = require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'all.js'), 'check_docs', 'check_names', '--list', '--port=28500'], { encoding: 'utf8' }).trim().split('\n');
  ok(l.join() === 'check_docs  28500,check_names  28600', 'all.js --port=28500 gives its checks the ports 28500 and 28600: ' + l.join(', '));
}
console.log(`${n - fails}/${n} checks of the instructions passed`);
process.exit(fails ? 1 : 0);
