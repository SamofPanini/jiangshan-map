// Minimal W3C WebDriver client for WebKitWebDriver.
const BASE = 'http://127.0.0.1:4444';
async function call(method, p, body) {
  const r = await fetch(BASE + p, {method, headers: {'content-type': 'application/json'}, body: body ? JSON.stringify(body) : undefined});
  const j = await r.json();
  if (j.value && j.value.error) throw new Error(p + ': ' + j.value.error + ' ' + j.value.message);
  return j.value;
}
class S {
  static async create(w = 1440, h = 900, pls = 'normal') {
    const v = await call('POST', '/session', {capabilities: {alwaysMatch: {pageLoadStrategy: pls, browserName: 'MiniBrowser', 'webkitgtk:browserOptions': {binary: '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser', args: ['--automation']}}}}).catch(async e => {
      return call('POST', '/session', {capabilities: {alwaysMatch: {}}});
    });
    const s = new S(); s.id = v.sessionId; s.caps = v.capabilities;
    await s.size(w, h); return s;
  }
  p(x) { return '/session/' + this.id + x; }
  size(w, h) { return call('POST', this.p('/window/rect'), {width: w, height: h}); }
  go(u) { return call('POST', this.p('/url'), {url: u}); }
  url() { return call('GET', this.p('/url')); }
  js(script, ...args) { return call('POST', this.p('/execute/sync'), {script, args}); }
  ajs(script, ...args) { return call('POST', this.p('/execute/async'), {script, args}); }
  timeouts(t) { return call('POST', this.p('/timeouts'), t); }
  async shot(file) { const b = await call('GET', this.p('/screenshot')); require('fs').writeFileSync(file, Buffer.from(b, 'base64')); }
  quit() { return call('DELETE', this.p('')); }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function ctl(port, q) { return (await fetch(`http://127.0.0.1:${port}/__ctl?${q}`)).text(); }
async function slog(port, reset) { return (await fetch(`http://127.0.0.1:${port}/__log${reset ? '?reset=1' : ''}`)).json(); }
module.exports = {S, sleep, ctl, slog, call};
S.prototype.find = async function (css) { const v = await call('POST', this.p('/elements'), {using: 'css selector', value: css}); return v.map(e => Object.values(e)[0]); };
S.prototype.click = function (id) { return call('POST', this.p('/element/' + id + '/click'), {}); };
S.prototype.actions = function (actions) { return call('POST', this.p('/actions'), {actions}); };
