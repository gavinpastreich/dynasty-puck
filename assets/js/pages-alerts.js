/* Dynasty Puck HQ - Alerts: opt-in phone push (ntfy), calendar feeds and the weekly email digest.
 * Everything is sent by GitHub Actions (.github/workflows/alerts.yml); nothing here needs an account on this site. */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc;
  DP.pages = DP.pages || {};

  function slug(code) { return String(code).replace(/[^A-Za-z0-9]/g, ''); }
  DP.alertTopic = function (code) { var A = DP.meta.alerts || {}; return (A.ntfyPrefix || 'dynastypuck') + '-' + slug(code || 'league'); };
  function siteBase() {
    var A = DP.meta.alerts || {};
    if (/^https?:/.test(location.protocol) && location.hostname !== 'localhost') return location.origin + location.pathname.replace(/[^/]*$/, '');
    return A.siteUrl || '';
  }

  DP.pages.alerts = {
    title: 'Alerts',
    render: function (el, hsh) {
      // H: the hours before a lock in which the reminder goes out, on the first run of the job in them (doLock in tools/alerts.js: GitHub
      // starts it hours apart, so "about 3 hours before" wasn't what came. The calendar's own reminder is)
      var A = DP.meta.alerts || {}, H = Math.max(A.lockReminderHours || 3, 8), WHEN = 'some time in the ' + H + ' hours before every lock', LAST = 'a last call in the final 90 minutes if something is still open',
        t = hsh.q.team || DP.state.team || U.store.get('alertTeam', null) || '';   // (your team first: a choice kept here from before you switched teams won over it)
      var h = '<div class="page-head"><h1>' + DP.pageHead('alerts') + '</h1><p class="sub">Heads-ups for your team: pick any, all or none, and stop any time. They go to whoever signs up here, never to the league\'s group chat. A lineup reminder comes in the ' + H + ' hours before each lock, a note in the morning when something has happened to your team, and a digest on Mondays.</p></div>';
      h += '<div class="controls"><label>My team ' + ui.teamSelect('al-team', t, 'Choose your team…') + '</label></div>';
      if (!t) { el.innerHTML = h + ui.teamAsk('the calendar and alerts made for it'); bind(el); return; }
      var lock = hsh.q.only === 'lock', topic = DP.alertTopic(t) + (lock ? '-lock' : ''), league = DP.alertTopic('league'), base = siteBase();
      var ics = base + 'data/cal/' + slug(t) + '.ics', icsL = base + 'data/cal/league.ics';
      var webcal = ics.replace(/^https?:/, 'webcal:');
      h += '<div class="grid g3">';
      // push
      h += '<div class="card"><h2>Phone push</h2><div class="controls"><div class="seg" role="group" aria-label="What comes to your phone">' + [['', 'Everything'], ['lock', 'Only reminders']].map(function (x) { var on = (lock ? 'lock' : '') === x[0]; return '<button type="button" data-only="' + x[0] + '" class="' + (on ? 'on' : '') + '" aria-pressed="' + on + '">' + x[1] + '</button>'; }).join('') + '</div></div>' +
        '<p class="small">' + (lock ? 'Your Fantrax lineup check, <b>' + WHEN + '</b> (who to start or sit, injured starters, goalie-minimum risk), ' + LAST + ', and a heads-up the day before the trade deadline. Nothing else.' + (DP.STAGING ? ' <b>These start when the new version goes live.</b>' : '')
          : '<b>A morning note when one of your players gets hurt</b>, your roster changes, a player moves up or down a line or power-play unit, or a prospect is about to graduate. Plus the reminders: your Fantrax lineup check, <b>' + WHEN + '</b> (who to start or sit, injured starters, goalie-minimum risk), ' + LAST + ', and a heads-up the day before the trade deadline.') + '</p>' +
        '<div class="hint">Free <a href="https://ntfy.sh" target="_blank" rel="noopener">ntfy</a> app, no account needed. So the topic isn\'t locked: anybody who knows its name can follow it, and nothing in it is secret (it is what this site shows about your team).' + (lock ? ' Had everything before? Unsubscribe from ' + esc(DP.alertTopic(t)) + ' in the app, or both come.' : '') + '</div>' +
        '<ol class="u-ul small"><li>Install ntfy: <a href="https://apps.apple.com/app/ntfy/id1625396347" target="_blank" rel="noopener">iPhone</a> · <a href="https://play.google.com/store/apps/details?id=io.heckel.ntfy" target="_blank" rel="noopener">Android</a> (or use the <a href="https://ntfy.sh/app" target="_blank" rel="noopener">web app</a> on a computer)</li>' +
        '<li>Tap <b>Subscribe</b> below on your phone, or add this topic in the app: <code id="al-topic">' + esc(topic) + '</code> <button class="btn sm ghost" data-copy="' + esc(topic) + '" aria-label="Copy your topic">Copy</button></li>' +
        '<li>Send yourself a test to check it works.</li></ol>' +
        '<p><a class="btn primary" href="ntfy://ntfy.sh/' + esc(topic) + '">Subscribe in the app</a> <a class="btn" href="https://ntfy.sh/' + esc(topic) + '" target="_blank" rel="noopener">Open on the web</a> <button class="btn" id="al-test">Send a test</button></p>' +
        '<p class="small muted">League-wide trades topic (optional): <code>' + esc(league) + '</code> <button class="btn sm ghost" data-copy="' + esc(league) + '" aria-label="Copy the league topic">Copy</button>. ' + (DP.leagueDates && DP.leagueDates().length ? 'The day before one of the <a href="#/calendar?at=league-dates">league\'s dates</a> (optional): <code>' + esc(DP.alertTopic('dates')) + '</code> <button class="btn sm ghost" data-copy="' + esc(DP.alertTopic('dates')) + '" aria-label="Copy the topic for the league\'s dates">Copy</button>. ' : '') + 'Topics are public by name, so they only ever carry lineup and roster notes that are already on this site.</p><div id="al-test-out" class="small"></div></div>';
      // calendar
      h += '<div class="card"><h2>Calendar</h2><div class="hint">Every lineup lock of the season as an event with your opponent and a reminder ' + (A.lockReminderHours || 3) + ' hours before' + (DP.leagueDates && DP.leagueDates().length ? ', and the <a href="#/calendar?at=league-dates">league\'s dates</a>' : '') + '. Subscribing keeps it up to date (calendar apps refresh it every few hours).</div>' +
        '<p><a class="btn primary" href="https://calendar.google.com/calendar/render?cid=' + encodeURIComponent(webcal) + '" target="_blank" rel="noopener">Add to Google Calendar</a></p>' +
        '<p><a class="btn" href="' + esc(webcal) + '">Apple / Outlook (subscribe)</a> <a class="btn ghost" href="' + esc(ics) + '" download>Download .ics</a></p>' +
        '<p class="small muted">Feed link: <code style="word-break:break-all">' + esc(ics) + '</code> <button class="btn sm ghost" data-copy="' + esc(ics) + '" aria-label="Copy the calendar link">Copy</button><br>Just the lock times for everyone: <a href="' + esc(icsL) + '">league feed</a>. Google Calendar ignores feed reminders, so add a notification to the calendar in Google\'s settings if you want one.</p></div>';
      // email
      h += '<div class="card"><h2>Weekly email</h2><div class="hint">Every ' + esc(A.weeklyDigestDay || 'Monday') + ' morning: this week\'s matchups and odds, lineup watch for every team, standings, graduation watch and roster moves.</div>';
      if (A.emailAddress) {
        var sub = 'mailto:' + A.emailAddress + '?subject=' + encodeURIComponent('Dynasty Puck HQ: subscribe ' + t) + '&body=' + encodeURIComponent('Please add me to the weekly Dynasty Puck digest.');
        var uns = 'mailto:' + A.emailAddress + '?subject=' + encodeURIComponent('Dynasty Puck HQ: unsubscribe');
        h += '<p class="small">Tap the button: your email app opens with a message ready to send. Send it and you\'re on the list (you\'ll get a confirmation within the hour). Your address stays private: it only lives in the league mailbox.</p>' +
          '<p><a class="btn primary" href="' + esc(sub) + '">Sign me up</a> <a class="btn ghost" href="' + esc(uns) + '">Unsubscribe</a></p>' +
          '<p class="small muted">Or email <b style="overflow-wrap:anywhere">' + esc(A.emailAddress) + '</b> with "subscribe" in the subject. Emails come from that league address.</p>';
      } else {
        h += '<div class="callout small">Email sign-up isn\'t switched on yet. The commissioner turns it on by connecting a league Gmail account (5 minutes, see docs/COMMISSIONER.md in the repo).</div>';
      }
      h += '</div></div>';
      h += '<p class="small muted">Each device signs up for itself: do it again on a new phone.' + (DP.auctionQuiet() ? '' : ' Outbid, sold and your turn come from the <a href="#/auction-room">Auction room</a>, by the bell at its top.') + '</p>';
      h += '<div class="u-mt card"><h2>What a lineup reminder looks like</h2><div class="hint">Built from your lineup as set in Fantrax right now (live).</div><pre class="small" id="al-preview" style="white-space:pre-wrap;margin:0"></pre></div>';
      el.innerHTML = h;
      bind(el);
      var wi = DP.E.lockWeek(), pre = U.qs('#al-preview', el);
      pre.textContent = wi === null ? 'No lineup locks left this season.' : DP.lockSample(t, wi);
      U.qs('#al-test', el).addEventListener('click', function () {
        var out = U.qs('#al-test-out', el);
        fetch('https://ntfy.sh/', { method: 'POST', body: JSON.stringify({ topic: topic, title: 'Dynasty Puck HQ', message: 'Test alert for ' + U.teamName(t) + ': you\'re all set ✓', tags: ['ice_hockey'], click: base + '#/team/' + encodeURIComponent(t) }) })
          .then(function (r) { out.innerHTML = r.ok ? '<span class="good">✓ Sent. It should pop up on every device subscribed to ' + esc(topic) + '.</span>' : '<span class="bad">ntfy answered ' + r.status + '.</span>'; })
          .catch(function () { out.innerHTML = '<span class="bad">Couldn\'t reach ntfy.sh from this browser.</span>'; });
      });
    }
  };
  // the reminder for a lock, shortened (lockMessage in tools/alerts.js writes the one that goes out; the numbers are the same)
  DP.lockSample = function (t, wi) {
    var c = DP.lineupChk(t, wi), lines = [U.wk(DP.E.weeks[wi]) + ' ' + DP.lockText(wi)];
    if (!c) lines.push('No lineup set in Fantrax yet.');
    else {
      var d = c.eSet.toFixed(1) === c.eOpt.toFixed(1) ? 2 : 1;   // ("projects 7.6 (optimal 7.6)" and a change to make)
      lines.push((c.opp ? 'vs ' + U.teamName(c.opp) + ' · ' : '') + 'your Fantrax lineup projects ' + c.eSet.toFixed(d) + ' of 15 cats' + (c.eOpt - c.eSet >= 0.05 ? ' (optimal ' + c.eOpt.toFixed(d) + ').' : ', and no change is worth making. ✓'));
      if (c.start.length) lines.push('Start: ' + c.start.map(function (x) { return x.p.n + (x.p.fs && x.p.fs !== 'A' ? ' (' + DP.SLOT_NAME[x.p.fs] + ')' : ''); }).join(', ') + '.');
      if (c.sit.length) lines.push('Sit: ' + c.sit.map(function (x) { return x.p.n; }).join(', ') + '.');
    }
    return lines.join('\n');
  };
  function bind(el) {
    var s = U.qs('#al-team', el);
    if (s) s.addEventListener('change', function (e) { U.store.set('alertTeam', e.target.value); DP.go('alerts', null, { team: e.target.value, only: U.parseHash().q.only || null }); });
    U.qsa('[data-only]', el).forEach(function (b) { b.addEventListener('click', function () { var h = U.parseHash(); DP.go('alerts', null, { team: h.q.team, only: b.dataset.only || null }); }); });
    U.qsa('[data-copy]', el).forEach(function (b) {
      b.addEventListener('click', function () { U.copy(b.dataset.copy, 'Copied'); });
    });
  }
})();
