// R-16、R-97 本机预览与发布冒烟测试共用的静态服务
import { createReadStream } from 'node:fs';
import { lstat, realpath } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';

export const shellFile = /^(?:index\.html|robots\.txt|manifest\.webmanifest|sw\.js|icons\/[a-z0-9-]+\.png|css\/[a-z0-9-]+\.css|js\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.js|vendor\/gsap\/(?:gsap|ScrollTrigger)\.min\.js|vendor\/photoswipe\/photoswipe\.(?:css|esm\.min\.js))$/;
export const generatedFile = /^(?:sw-assets\.js|data\.enc|crypto\.json|js\/public-copy\.js|fonts\/[a-z0-9-]+\.(?:woff2|css)|media\/[pa]\/[a-f0-9]{16}(?:-[a-z0-9]+)?\.(?:webp|m4a))$/;
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.enc': 'application/octet-stream', '.woff2': 'font/woff2', '.m4a': 'audio/mp4',
  '.webp': 'image/webp', '.webmanifest': 'application/manifest+json', '.png': 'image/png',
};

async function serve(req, res, root, output) {
  if (!/^(?:localhost|127\.0\.0\.1):\d+$/i.test(req.headers.host ?? '')) return res.writeHead(403).end();
  if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
  try {
    const address = new URL(req.url, 'http://localhost');
    const asset = address.pathname === '/' ? 'index.html' : address.pathname.slice(1);
    const folder = generatedFile.test(asset) ? output : shellFile.test(asset) ? root : null;
    if (!folder) return res.writeHead(404).end();
    const file = path.join(folder, asset);
    const info = await lstat(file);
    if (!info.isFile() || await realpath(file) !== file) return res.writeHead(404).end();
    const size = info.size;
    const headers = { 'Content-Type': types[path.extname(file)] ?? 'text/plain', 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes' };
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
    const start = Number(range?.[1] ?? 0);
    const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (!size || start > end) return res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
    if (range) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size;
    headers['Content-Length'] = end - start + 1;
    res.writeHead(range ? 206 : 200, headers);
    if (req.method === 'HEAD') res.end();
    else createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
  } catch {
    if (!res.headersSent) res.writeHead(404).end();
    else res.destroy();
  }
}

export async function openLocalSite({ root, output, port = 0 }) {
  [root, output] = await Promise.all([realpath(root), realpath(output)]);
  const server = createServer((req, res) => void serve(req, res, root, output));
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  return {
    url: 'http://localhost:' + server.address().port + '/',
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
