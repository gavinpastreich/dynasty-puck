// A stand-in for the browser's sound, for a machine with no sound card: there Firefox's and Safari's engines never get their
// audio going, so a sound that is only played once it runs was never heard by a check. It has the browser's own rule: silent
// until the person has clicked, tapped or typed on the page.
//   const { QUIET, NEED } = require('./quiet_audio.js'); if (NEED) await ctx.addInitScript(QUIET);     (before the page's own scripts)
// NEED: DP_BROWSER is one of those two, or DP_NO_AUDIO=1 (to try it in Chrome). Used by draftroom_check.js and auction_night_browser_check.js
'use strict';
const QUIET = () => {
  let used = false; ['pointerdown', 'keydown', 'click', 'touchend'].forEach((k) => window.addEventListener(k, () => { used = true; }, true));
  window.AudioContext = class Quiet extends EventTarget {
    constructor() { super(); this.state = used ? 'running' : 'suspended'; this.destination = {}; this.onstatechange = null; }
    get currentTime() { return performance.now() / 1000; }
    resume() { return used ? Promise.resolve().then(() => { if (this.state === 'suspended') { this.state = 'running'; const e = new Event('statechange'); this.dispatchEvent(e); if (this.onstatechange) this.onstatechange(e); } }) : new Promise(() => {}); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); } close() { this.state = 'closed'; return Promise.resolve(); }
    part() { const n = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} }); return { type: 'sine', frequency: n(), gain: n(), connect() {}, disconnect() {}, start() {}, stop() {} }; }
    createOscillator() { return this.part(); } createGain() { return this.part(); }
  };
};
module.exports = { QUIET, NEED: /^(webkit|firefox)$/.test(process.env.DP_BROWSER || '') || !!process.env.DP_NO_AUDIO };
