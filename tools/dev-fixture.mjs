// R-16、R-100 仅限本机的合成数据开发服务器
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { buildSiteData } from './build.mjs';
import { writePwaManifest } from './pwa-assets.mjs';

const root = path.resolve(import.meta.dirname, '..');
const fixture = path.join(root, 'tests', 'fixture', 'generated');
const assets = path.join(fixture, 'site');
const password = ['123', '456'].join('');
await buildSiteData({ root, output: assets, input: path.join(fixture, 'input'), password, prepared: true });
await writePwaManifest(root, assets);
const shell = /^(?:index\.html|robots\.txt|manifest\.webmanifest|sw\.js|icons\/[a-z0-9-]+\.png|css\/[a-z0-9-]+\.css|js\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.js|vendor\/gsap\/(?:gsap|ScrollTrigger)\.min\.js|vendor\/photoswipe\/photoswipe\.(?:css|esm\.min\.js))$/;
const generated = /^(?:sw-assets\.js|data\.enc|crypto\.json|js\/public-copy\.js|fonts\/[a-z0-9-]+\.(?:woff2|css)|media\/[pa]\/[a-f0-9]{16}(?:-[a-z0-9]+)?\.(?:webp|m4a))$/;
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.enc': 'application/octet-stream', '.woff2': 'font/woff2', '.m4a': 'audio/mp4', '.webp': 'image/webp',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png' };

const server = createServer(async (req, res) => {
  const host = req.headers.host ?? '';
  if (!/^localhost:\d+$/i.test(host) && !/^127\.0\.0\.1:\d+$/.test(host)) {
    res.writeHead(403).end();
    return;
  }
  try {
    const address = new URL(req.url, 'http://localhost');
    const asset = address.pathname === '/' ? 'index.html' : address.pathname.slice(1);
    const location = generated.test(asset) ? assets : shell.test(asset) ? root : null;
    if (!location || !['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(404).end();
      return;
    }
    const file = path.join(location, asset);
    const size = (await stat(file)).size;
    const headers = { 'Content-Type': types[path.extname(file)] ?? 'text/plain', 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes' };
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (size < 1 || start > end || end >= size) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
      return;
    }
    if (range) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
    headers['Content-Length'] = end - start + 1;
    res.writeHead(range ? 206 : 200, headers);
    if (req.method === 'HEAD') res.end();
    else createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
  } catch {
    if (!res.headersSent) res.writeHead(404).end();
    else res.destroy();
  }
});
const port = Number(process.argv[2] ?? 4178);
server.listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}/`));
