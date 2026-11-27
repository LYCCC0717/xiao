// R-60、R-100、R-140 原型截图与本地测试素材
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { chromium } from 'playwright';
import sharp from 'sharp';

const run = promisify(execFile);
const origin = 'http://localhost:4173';
const app = path.resolve(process.argv[2] ?? 'D:/codex/CCL/love-bento');
const legacy = process.argv[3] !== 'current';
const cached = path.resolve('.baseline-assets');
const out = path.resolve('screenshots', legacy ? 'baseline' : 'stage-1');
const sourceNames = ['index.html', 'style.css', 'app.js', 'data.js'];
const prototype = path.resolve('D:/codex/CCL/love-bento');
const sourceText = (await Promise.all(sourceNames.map((f) => readFile(path.join(prototype, f), 'utf8')))).join('');
const glyphs = [...new Set([...sourceText].filter((ch) => /[\p{Script=Han}\u2000-\u3000]/u.test(ch)))].join('');
const alphabet = Array.from({ length: 95 }, (_, i) => String.fromCharCode(i + 32)).join('');
const fonts = 'Ma+Shan+Zheng&family=Noto+Serif+SC:wght@400;600;900&family=Playfair+Display:ital,wght@0,400;0,700;0,900;1,400;1,600;1,700';
const images = new Map();
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.woff2': 'font/woff2' };

await mkdir(cached, { recursive: true });
await mkdir(out, { recursive: true });
async function fontCss() {
  const saved = path.join(cached, 'baseline.css');
  try { return await readFile(saved, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const url = `https://fonts.googleapis.com/css2?family=${fonts}&display=swap&text=${encodeURIComponent(alphabet + glyphs)}`;
  const { stdout } = await run('curl.exe', ['-fsSL', '--retry', '1', '--max-time', '20', '-A',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36', url]);
  const urls = [...new Set(stdout.match(/https:\/\/fonts\.gstatic\.com\/[^)\s]+/g))];
  const replacements = await Promise.all(urls.map(async (src, i) => {
    const name = `baseline-${i}.woff2`;
    await run('curl.exe', ['-fsSL', '--retry', '1', '--max-time', '20', '-o', path.join(cached, name), src]);
    return [src, `/baseline-fonts/${name}`];
  }));
  const result = replacements.reduce((css, [src, target]) => css.replaceAll(src, target), stdout);
  await writeFile(saved, result);
  return result;
}

async function picture(key) {
  if (images.has(key)) return images.get(key);
  const [, seed, a, b] = key.match(/^\/baseline-media\/([^/]+)\/(\d+)\/(\d+)$/) ?? [];
  if (!seed) throw new Error('Invalid baseline image');
  const palette = ['#E8CFC4', '#C29A62', '#A87E48', '#6B1E2A', '#8C2F3A', '#8A7F74', '#3A2A20', '#1C1816'];
  const hash = createHash('sha256').update(seed).digest();
  const w = Number(a), h = Number(b);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs><linearGradient id="g" x2="95%" y2="100%"><stop stop-color="${palette[hash[0] % palette.length]}"/><stop offset="1" stop-color="${palette[hash[1] % palette.length]}"/></linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/><text x="50%" y="48%" text-anchor="middle" fill="#FBF8F3" opacity=".5" font-family="serif" font-size="${Math.min(w, h) / 7}">${hash.readUInt16BE() % 1000}</text></svg>`;
  const task = sharp(Buffer.from(svg)).webp({ quality: 80 }).toBuffer();
  images.set(key, task);
  return task;
}

const css = await fontCss();
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser = await chromium.launch({ executablePath: process.env.LB_BROWSER || edge });
try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 400, height: 869 }]) {
    const page = await browser.newPage({ viewport, timezoneId: 'Asia/Shanghai', locale: 'zh-CN' });
    const faults = [];
    page.on('pageerror', (error) => faults.push(error.message));
    await page.clock.setFixedTime(new Date('2026-11-24T04:00:00Z'));
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) {
        faults.push('External request: ' + url.origin);
        return route.abort();
      }
      try {
        if (url.pathname === '/baseline-fonts.css') return route.fulfill({ contentType: 'text/css', body: css });
        if (url.pathname.startsWith('/baseline-fonts/')) return route.fulfill({ contentType: 'font/woff2', body: await readFile(path.join(cached, path.basename(url.pathname))) });
        if (url.pathname.startsWith('/baseline-media/')) return route.fulfill({ contentType: 'image/webp', body: await picture(url.pathname) });
        const name = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).slice(1);
        let body = await readFile(path.join(app, name));
        if (legacy && name === 'index.html') body = body.toString().replace(/^<link [^\n]*fonts\.g(?:oogleapis|static)\.com[^\n]*\n/gm, '').replace('</head>', '<link rel="stylesheet" href="/baseline-fonts.css">\n</head>');
        if (!legacy && name === 'index.html') body = body.toString()
          .replace(/^<link [^\n]*href="fonts\/[^"]+"[^\n]*\n/gm, '')
          .replace('<script type="module" src="js/bootstrap.js"></script>', '')
          .replace('</head>', '<link rel="stylesheet" href="/baseline-fonts.css">\n</head>')
          .replace('</body>', '<script type="module">import { start } from "/js/main.js"; import { fixture } from "/tests/fixture/baseline.js"; start(location.search ? {} : fixture);</script></body>');
        if (legacy && name === 'data.js') body = body.toString().replaceAll('https://picsum.photos/seed/', '/baseline-media/');
        return route.fulfill({ contentType: mime[path.extname(name)] ?? 'application/octet-stream', body });
      } catch {
        faults.push('Could not load: ' + url.pathname);
        return route.fulfill({ status: 404, body: '' });
      }
    });
    await page.goto(origin);
    await page.evaluate(async () => {
      document.querySelectorAll('img').forEach((img) => { img.loading = 'eager'; });
      await document.fonts.ready;
      await Promise.all([...document.images].filter((img) => img.hasAttribute('src')).map((img) => img.decode()));
    });
    if (faults.length) throw new Error(faults.join('\n'));
    const result = path.join(out, `${viewport.width}x${viewport.height}.png`);
    await page.screenshot({ path: result, fullPage: true });
    console.log(result);
    if (!legacy && viewport.width === 1440) {
      await page.evaluate(() => window.scrollTo(0, 700));
      await page.waitForFunction(() => scrollY === 700);
      await page.locator('.tabs a[href="#/album"]').evaluate((node) => node.click());
      await page.waitForFunction(() => location.hash === '#/album' && !document.querySelector('#detail-view').hidden && scrollY === 0);
      await page.goBack();
      await page.waitForFunction(() => !document.querySelector('#home-view').hidden && scrollY === 700);
      await page.goForward();
      await page.waitForFunction(() => location.hash === '#/album' && !document.querySelector('#detail-view').hidden);
      await page.goto(origin + '/?empty=1');
      await page.waitForFunction(() => !document.querySelector('#home-view').hidden && document.querySelector('#names').textContent === '');
      if (faults.length) throw new Error(faults.join('\n'));
    }
    await page.close();
  }
} finally {
  await browser.close();
}
