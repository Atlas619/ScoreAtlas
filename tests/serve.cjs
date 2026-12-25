// A tiny static web server for the browser tests, so pages load exactly as they do from GitHub Pages.
const http = require('http');
const fs = require('fs');
const path = require('path');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.json': 'application/json' };

function serve(root, port = +process.env.PORT || 8765) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const file = path.join(root, p);
      if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404);
        return res.end('not found');
      }
      const head = { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes' };
      const size = fs.statSync(file).size, part = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || ''); // (a browser jumps inside a sound file with these, as on the real servers)
      if (part && +part[1] < size) {
        const start = +part[1], end = Math.min(part[2] ? +part[2] : size - 1, size - 1);
        res.writeHead(206, { ...head, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1 });
        return fs.createReadStream(file, { start, end }).pipe(res);
      }
      res.writeHead(200, { ...head, 'content-length': size });
      fs.createReadStream(file).pipe(res);
    });
    server.on('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

module.exports = { serve };
// what moves has come to rest (a slow computer needs longer than a test's pause); at most 5 s
module.exports.still = (page) => page.evaluate(() => Promise.race([new Promise((r) => setTimeout(r, 5000)), (async () => { for (let rest = 0; rest < 3; ) { await new Promise((r) => setTimeout(r, 50)); rest = document.getAnimations().some((a) => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime)) ? 0 : rest + 1; } })()]));
