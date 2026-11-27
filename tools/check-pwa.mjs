// R-93 至 R-96 浏览器离线、版本激活、微信提示与安全区
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { writePwaManifest } from './pwa-assets.mjs';

const url = process.argv[2] ?? 'http://localhost:4181/';
const root = path.resolve(import.meta.dirname, '..');
const fixture = path.join(root, 'tests', 'fixture', 'generated', 'site');
const list = path.join(fixture, 'sw-assets.js');
const original = await readFile(list);
const browser = await chromium.launch({ executablePath: process.env.LB_BROWSER ||
  (process.platform === 'win32' ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : undefined) });
const errors = [];

try {
  const manifest = await fetch(new URL('manifest.webmanifest', url)).then((res) => res.json());
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.scope, './');
  for (const icon of [...manifest.icons, { src: 'icons/apple-touch-icon.png', sizes: '180x180' }]) {
    const bytes = await fetch(new URL(icon.src, url)).then((res) => res.arrayBuffer());
    const size = await sharp(Buffer.from(bytes)).metadata();
    assert.equal(size.width + 'x' + size.height, icon.sizes);
  }
  const context = await browser.newContext({
    viewport: { width: 400, height: 869 }, hasTouch: true, reducedMotion: 'reduce',
    userAgent: 'Mozilla/5.0 Mobile MicroMessenger/8.0',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(url);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.locator('#lock-input').fill(['123', '456'].join(''));
  await page.locator('#opening-skip').click();
  await page.locator('.wx-notice').waitFor();
  await page.addStyleTag({ content: ':root{--safe-top:40px;--safe-bottom:24px}' });
  assert.ok((await page.locator('.wx-notice').boundingBox()).y >= 40);
  await page.screenshot({ path: path.join(root, 'screenshots', 'xiaomi', 'wechat-home.png'), fullPage: true });
  await page.locator('.wx-notice button').click();
  assert.equal(await page.evaluate(() => localStorage.getItem('lb.wxTip')), '1');
  await page.locator('#heroImg').evaluate((img) => img.decode());
  const image = await page.locator('#heroImg').getAttribute('src');
  await context.setOffline(true);
  await page.reload();
  await page.locator('#home-view').waitFor();
  assert.equal(await page.locator('.wx-notice').count(), 0);
  assert.equal(await page.locator('#lock').isVisible(), false);
  assert.equal(await page.locator('#heroImg').getAttribute('src'), image);
  await page.locator('#heroImg').evaluate((img) => img.decode());
  await page.evaluate(() => { location.hash = '#/moments'; });
  await page.locator('.moment-timeline').waitFor();
  await context.setOffline(false);
  await writePwaManifest(root, fixture, new Date(Date.now() + 1000).toISOString());
  await page.evaluate(async () => { (await navigator.serviceWorker.ready).update(); });
  await page.locator('.update-notice').waitFor();
  assert.equal(await page.evaluate(() => Boolean(window.performance.getEntriesByType('navigation').length)), true);
  assert.equal(await page.locator('.moment-timeline').isVisible(), true);
  await Promise.all([page.waitForEvent('load'), page.locator('.update-notice button').click()]);
  await page.locator('.moment-timeline').waitFor();
  assert.equal(await page.locator('.update-notice').count(), 0);
  await page.evaluate(() => { location.hash = '#/'; });
  await page.locator('#home-view').waitFor();
  await context.setOffline(true);
  await page.locator('.forget-area button').first().click();
  await page.locator('.forget-dialog button[value=confirm]').click();
  await page.locator('#lock-input').waitFor();
  assert.equal(await page.evaluate(async () => Boolean(await caches.match(new URL('./data.enc', location.href)))), false);
  assert.deepEqual(errors, []);
  console.log('Manifest and icons, offline home and detail, explicit update, WeChat and offline forget passed.');
} finally {
  await browser.close();
  await writeFile(list, original);
}
