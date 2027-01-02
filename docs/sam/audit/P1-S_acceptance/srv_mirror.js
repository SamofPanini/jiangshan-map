// Same as ../P1-S_browser/srv.js but bound to 127.0.0.2, which is not an official host, so the mirror guard runs.
// Local static server with request log, delay and block controls. Binds 127.0.0.2 only.
const http = require('http'), fs = require('fs'), path = require('path'), url = require('url');
const [,, root, port] = process.argv;
const ROOT = path.resolve(root);
const MIME = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.geojson':'application/geo+json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.woff':'font/woff','.mp3':'audio/mpeg','.ico':'image/x-icon','.txt':'text/plain','.xml':'application/xml','.webmanifest':'application/manifest+json','.gz':'application/gzip','.bin':'application/octet-stream'};
let log = [], ctl = {delay: null, ms: 0, block: null};
http.createServer((req, res) => {
  const u = url.parse(req.url, true);
  if (u.pathname === '/__ctl') { ctl = {delay: u.query.delay ? new RegExp(u.query.delay) : null, ms: +(u.query.ms||0), block: u.query.block ? new RegExp(u.query.block) : null}; res.end('ok'); return; }
  if (u.pathname === '/__log') { res.setHeader('content-type','application/json'); res.end(JSON.stringify(log)); if (u.query.reset) log = []; return; }
  const t = Date.now();
  log.push({t, path: u.pathname, q: u.search || ''});
  const go = () => {
    if (ctl.block && ctl.block.test(u.pathname)) { res.statusCode = 404; res.end('blocked'); return; }
    let p = path.join(ROOT, decodeURIComponent(u.pathname));
    if (!p.startsWith(ROOT)) { res.statusCode = 403; res.end(); return; }
    fs.stat(p, (e, st) => {
      if (!e && st.isDirectory()) p = path.join(p, 'index.html');
      fs.readFile(p, (e2, buf) => {
        if (e2) { res.statusCode = 404; res.end('nf'); return; }
        res.setHeader('content-type', MIME[path.extname(p).toLowerCase()] || 'application/octet-stream');
        res.end(buf);
      });
    });
  };
  if (ctl.delay && ctl.delay.test(u.pathname)) setTimeout(go, ctl.ms); else go();
}).listen(+port, '127.0.0.2');
