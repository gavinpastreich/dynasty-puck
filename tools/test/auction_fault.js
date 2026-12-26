/* Loaded into the auction server with `node -r` by check_auction_crash.js: a machine having a bad day. The test sends
   messages: {kill: n, half: 0|1} stops the process dead (SIGKILL) at the n-th file operation from now in the data folder
   (half: after writing half of it); {full: 1} every write runs out of space part way (a short write first, then ENOSPC,
   the way a disk fills up); {fail: n} only the n-th file operation from now fails; {ro: 1} a read-only folder; {skew: ms} the machine's clock jumps; {busy: n} the next n renames are refused (EPERM), as
   on Windows while a virus scanner has the file open ({win: 1} at the start: the server takes the machine for a Windows PC); {ops: 1} answers with the
   file operations counted since the last arm. FAULT_AT_START takes the same object from the first line on. */
'use strict';
const fs = require('fs'), path = require('path');
const DIR = path.resolve(process.env.FAULT_DIR || '.');
let st = JSON.parse(process.env.FAULT_AT_START || '{}'), n = 0, inside = 0, list = [];
const real = {}, now0 = Date.now;
['openSync', 'writeSync', 'writeFileSync', 'appendFileSync', 'renameSync', 'truncateSync', 'fsyncSync', 'unlinkSync', 'mkdirSync'].forEach((k) => { real[k] = fs[k]; });
const fds = new Map();
if (st.win) Object.defineProperty(process, 'platform', { value: 'win32' });
const err = (code, f) => Object.assign(new Error(code + ': ' + (code === 'ENOSPC' ? 'no space left on device' : 'read-only file system') + ', ' + f), { code, syscall: 'write' });
const die = () => process.kill(process.pid, 'SIGKILL');
const mine = (f) => typeof f === 'string' && path.resolve(f).startsWith(DIR) && path.basename(f) !== 'alive' && path.basename(f) !== 'alive.tmp';
// one operation on a file of ours: name, the operation, half of it (or nothing for a rename)
function op(name, f, full, half) {
  if (inside) return full();
  n++; list.push(name + ' ' + path.basename(f)); if (list.length > 500) list.shift();
  if (st.kill && n >= st.kill) { if (st.half && half) { inside = 1; try { half(); } finally { inside = 0; } } die(); for (;;) { /* the signal is on its way */ } }
  if (st.ro && name !== 'fsync') throw err('EROFS', f);
  if (st.fail && n === st.fail) throw err('ENOSPC', f);
  if (st.full && half) { inside = 1; let r; try { r = half(); } finally { inside = 0; } st.short = !st.short; if (name === 'write' && st.short && r > 0) return r; throw err('ENOSPC', f); }
  inside = 1; try { return full(); } finally { inside = 0; }
}
const cut = (d) => (Buffer.isBuffer(d) ? d.subarray(0, d.length >> 1) : String(d).slice(0, String(d).length >> 1));
fs.openSync = function (f, fl, m) {
  if (!mine(f) || !/[wa+]/.test(String(fl || 'r'))) return real.openSync.apply(fs, arguments);
  const fd = op('open', f, () => real.openSync(f, fl, m)); fds.set(fd, f); return fd;
};
fs.writeSync = function (fd, d) { const f = fds.get(fd); if (!f) return real.writeSync.apply(fs, arguments); const a = arguments; return op('write', f, () => real.writeSync.apply(fs, a), () => (typeof d === 'string' ? real.writeSync(fd, cut(d)) : real.writeSync(fd, d, a[2] || 0, Math.max(1, ((a[3] === undefined ? d.length - (a[2] || 0) : a[3]) >> 1))))); };
fs.fsyncSync = function (fd) { const f = fds.get(fd); return f ? op('fsync', f, () => real.fsyncSync(fd)) : real.fsyncSync(fd); };
fs.writeFileSync = function (f, d, o) { const p = typeof f === 'number' ? fds.get(f) : f; if (!mine(p)) return real.writeFileSync.apply(fs, arguments); return op('writeFile', p, () => real.writeFileSync(f, d, o), () => { real.writeFileSync(f, cut(d), o); return 0; }); };
fs.appendFileSync = function (f, d, o) { if (!mine(f)) return real.appendFileSync.apply(fs, arguments); return op('append', f, () => real.appendFileSync(f, d, o), () => { real.appendFileSync(f, cut(d), o); return 0; }); };
fs.renameSync = function (a, b) { if (st.busy > 0 && mine(b)) { st.busy--; throw err('EPERM', b); } return mine(b) ? op('rename', b, () => real.renameSync(a, b)) : real.renameSync(a, b); };
fs.truncateSync = function (f, l) { return mine(f) ? op('truncate', f, () => real.truncateSync(f, l)) : real.truncateSync(f, l); };
fs.unlinkSync = function (f) { return real.unlinkSync(f); };
Date.now = () => now0() + (st.skew || 0);
if (process.on && process.send) {
  process.on('message', (m) => { if (m.ops) { process.send({ n, list: list.slice() }); return; } st = m; n = 0; list = []; process.send({ armed: 1 }); });
  process.channel.unref();
}
