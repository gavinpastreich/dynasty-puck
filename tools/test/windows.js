/* What a check needs to do the real thing on a Windows machine, where there are no signals: a console window as a double click opens it, Ctrl+C pressed
   in it, a program frozen for a while. Used by check_home_pc.js, check_auction_testnight.js, check_draft_home.js and check_auction_crash.js; elsewhere
   they go on using signals, and spawn() is Node's own.
   Loaded into a program with -r (spawn below) it passes on a Ctrl+C sent by message: without a window of its own it can't be sent one. */
'use strict';
const cp = require('child_process'), WIN = process.platform === 'win32';
if (process.env.DP_CTRL_C && process.send) { delete process.env.DP_CTRL_C; process.on('message', (m) => { if (m === 'SIGINT') process.emit('SIGINT'); }); process.channel.unref(); }

const K = "$k = Add-Type -Name K -Namespace W -PassThru -MemberDefinition '" + ['bool FreeConsole()', 'bool AttachConsole(uint p)', 'bool SetConsoleCtrlHandler(IntPtr h, bool a)', 'bool GenerateConsoleCtrlEvent(uint e, uint g)'].map((x) => '[DllImport("kernel32.dll")] public static extern ' + x + ';').join(' ') +
  ' ' + ['int NtSuspendProcess(IntPtr h)', 'int NtResumeProcess(IntPtr h)'].map((x) => '[DllImport("ntdll.dll")] public static extern ' + x + ';').join(' ') + "'; ";
const args = (s) => ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from("$ProgressPreference = 'SilentlyContinue'; " + s, 'utf16le').toString('base64')], ps = (s, o) => cp.spawnSync('powershell', args(s), Object.assign({ encoding: 'utf8', timeout: 60000 }, o));

exports.WIN = WIN;
// a .cmd in a window of its own. Whoever is started by a program that ignores Ctrl+C ignores it too, and GitHub's steps do: a double click doesn't
exports.open = (file, env) => { const r = ps(K + "[void]$k::SetConsoleCtrlHandler([IntPtr]::Zero, $false); Start-Process cmd.exe -ArgumentList '/d /s /c \"\"" + file.replace(/'/g, "''") + "\"\"' -WindowStyle Minimized", { env }); if (r.status) console.log('  (no window: ' + r.status + ' ' + String(r.stderr).slice(0, 400) + ')'); };
exports.parent = (pid) => +(ps('(Get-CimInstance Win32_Process -Filter "ProcessId=' + pid + '").ParentProcessId').stdout || '').trim() || 0;
// Ctrl+C in the window that program runs in: everything in it hears it
exports.ctrlC = (pid) => { const r = ps(K + '[void]$k::FreeConsole(); if (-not $k::AttachConsole(' + pid + ')) { exit 7 }; [void]$k::SetConsoleCtrlHandler([IntPtr]::Zero, $true); if (-not $k::GenerateConsoleCtrlEvent(0, 0)) { exit 8 }; Start-Sleep -Milliseconds 300; exit 0'); if (r.status !== 0) console.log('  (Ctrl+C: ' + r.status + ' ' + String(r.stderr).slice(0, 400) + ')'); };
// a program that hears "SIGINT" (p.kill) as the others do
exports.spawn = (a, o) => { if (!WIN) return cp.spawn(process.execPath, a, o); const p = cp.spawn(process.execPath, ['-r', __filename].concat(a), Object.assign({}, o, { stdio: o.stdio.concat('ipc'), env: Object.assign({}, o.env || process.env, { DP_CTRL_C: '1' }) })), kill = p.kill.bind(p); p.kill = (s) => (s === 'SIGINT' && p.connected ? p.send('SIGINT') : kill(s)); return p; };
// frozen and going on again, at once: the helper that does it is started before (await freezer())
exports.freezer = async () => {
  if (!WIN) return { stop: (p) => p.kill('SIGSTOP'), go: (p) => p.kill('SIGCONT'), end: () => {} };
  const h = cp.spawn('powershell', args(K + "'ready'; while ($null -ne ($l = [Console]::In.ReadLine())) { $a = $l.Split(' '); $p = Get-Process -Id ([int]$a[1]); if ($a[0] -eq 's') { [void]$k::NtSuspendProcess($p.Handle) } else { [void]$k::NtResumeProcess($p.Handle) }; 'done' }"), { stdio: ['pipe', 'pipe', 'inherit'] });
  let out = ''; const heard = []; h.stdout.on('data', (d) => { out += d; let i; while ((i = out.indexOf('\n')) >= 0) { out = out.slice(i + 1); const f = heard.shift(); if (f) f(); } }); const line = () => new Promise((r) => { const t = setTimeout(() => { console.log('  (the freezer says nothing)'); r(); }, 30000); heard.push(() => { clearTimeout(t); r(); }); });
  await line(); const say = (x, p) => { const l = line(); h.stdin.write(x + ' ' + p.pid + '\n'); return l; };
  return { stop: (p) => say('s', p), go: (p) => say('r', p), end: () => h.kill() };
};
