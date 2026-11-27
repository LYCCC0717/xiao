// R-90 至 R-92、R-96 四张 PNG、下载、选区与微信预览
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';

const base = process.argv[2] ?? 'http://localhost:4180/';
const folder = path.resolve('screenshots', 'share');
await mkdir(folder, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.LB_BROWSER ||
  (process.platform === 'win32' ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : undefined) });
const errors = [];
async function open(mode = 'download') {
  const wx = mode === 'wechat';
  const page = await browser.newPage({
    viewport: { width: 400, height: 869 }, hasTouch: true, reducedMotion: 'reduce',
    ...(wx ? { userAgent: 'Mozilla/5.0 Mobile MicroMessenger/8.0' } : {}),
  });
  await page.addInitScript((mode) => {
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: ({ files }) => mode === 'system' && files.length === 1 });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async ({ files }) => {
      const [file] = files;
      window.shareResult = { name: file.name, type: file.type, bytes: file.size };
    } });
  }, mode);
  page.setDefaultTimeout(7500);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (![new URL(base).origin + '/', 'blob:', 'data:'].some((prefix) => request.url().startsWith(prefix))) errors.push('Cross-origin request');
  });
  await page.goto(base + '?today=2026-11-24');
  await page.locator('#lock-input').fill(['123', '456'].join(''));
  await page.locator('#opening-skip').click();
  await page.locator('#home-view').waitFor({ state: 'visible' });
  return page;
}

async function move(page, hash, selector) {
  await page.evaluate((value) => { location.hash = value; }, hash);
  await page.locator(selector).first().waitFor();
}

async function extract(page, type, trigger) {
  const dialog = page.locator('.share-preview[data-share-type="' + type + '"]');
  const start = performance.now();
  await trigger.click();
  const image = dialog.locator('img');
  assert.equal(await image.evaluate(async (node) => { await node.decode(); return node.naturalWidth + 'x' + node.naturalHeight; }), '1080x1920');
  const elapsed = Math.round(performance.now() - start);
  const save = page.waitForEvent('download');
  await dialog.locator('.share-controls button').first().click();
  const result = await save;
  assert.match(result.suggestedFilename(), new RegExp('^our-little-world-' + type + '-\\d{4}-\\d{2}-\\d{2}\\.png$'));
  const out = path.join(folder, type + '.png');
  await result.saveAs(out);
  const found = await sharp(out).metadata();
  assert.equal(found.width, 1080);
  assert.equal(found.height, 1920);
  const stats = await sharp(out).stats();
  assert.ok(stats.entropy > 0.25);
  await dialog.locator('button').last().click();
  await dialog.waitFor({ state: 'detached' });
  return elapsed;
}

try {
  const page = await open();
  await page.locator('.days').click({ button: 'right' });
  const days = await extract(page, 'days', page.locator('.share-menu button'));
  await move(page, '#/map', '.foot-share');
  const map = await extract(page, 'map', page.locator('.foot-share'));
  await move(page, '#/album?view=time', '.album-share');
  const year = await extract(page, 'year', page.locator('.album-share').first());
  await move(page, '#/letters/2', '.letter-body');
  const footer = page.locator('.letter-controls button');
  assert.equal(await footer.getAttribute('aria-disabled'), 'true');
  await page.locator('.letter-body p').first().evaluate((node) => {
    const range = document.createRange();
    range.setStart(node.firstChild, 0);
    range.setEnd(node.firstChild, 15);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await page.locator('.letter-quote').waitFor();
  assert.equal(await footer.getAttribute('aria-disabled'), 'false');
  const quote = await extract(page, 'quote', page.locator('.letter-quote'));
  await page.close();
  const system = await open('system');
  await move(system, '#/moments', '.moment-share');
  await system.locator('.moment-share').click();
  await system.locator('.share-preview .share-controls button').first().click();
  await system.waitForFunction(() => window.shareResult);
  const shared = await system.evaluate(() => window.shareResult);
  assert.match(shared.name, /^our-little-world-days-/);
  assert.equal(shared.type, 'image/png');
  assert.ok(shared.bytes > 1000);
  await system.close();
  const wx = await open('wechat');
  await move(wx, '#/moments', '.moment-share');
  await wx.locator('.moment-share').click();
  const preview = wx.locator('.share-preview');
  assert.match(await preview.locator('img').getAttribute('src'), /^blob:/);
  assert.equal(await preview.locator('.share-wechat').isVisible(), true);
  assert.equal(await preview.locator('.share-controls button').count(), 1);
  await wx.screenshot({ path: path.join(folder, 'wechat-preview.png') });
  await wx.close();
  assert.deepEqual(errors, []);
  console.log('Viewport 400px, click to decoded PNG:', { days, map, year, quote });
  console.log('Four exports, no network uploads, quote selection and WeChat preview passed.');
} finally {
  await browser.close();
}
