// R-34、R-36、R-74 至 R-79、R-101 六视口详情页截图
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { checkLayout, settleImages } from './check-layout.mjs';

const url = process.argv[2] ?? 'http://localhost:4180/';
const selectedViews = new Set(process.argv.slice(3).filter((item) => !item.includes('=')));
const selectedFrames = new Set((process.argv.find((item) => item.startsWith('--frames=')) ?? '').slice(9).split(',').filter(Boolean));
const layoutReport = process.argv.find((item) => item.startsWith('--layout='))?.slice(9);
const layout = new Set();
const variants = [
  ['xiaomi', 400, 869, 3, '--safe-top:40px;--safe-bottom:24px'],
  ['xiaomi-land', 869, 400, 3],
  ['iphone', 402, 874, 3, '--safe-top:59px;--safe-bottom:34px'],
  ['iphone-land', 874, 402, 3, '--safe-left:59px;--safe-right:59px;--safe-bottom:21px'],
  ['pad', 820, 1180, 2],
  ['pc', 1440, 900, 1],
];

async function fullScreenshot(page, file, dpr) {
  const { width, height } = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    height: document.documentElement.scrollHeight,
  }));
  const tileHeight = Math.floor(15_000 / dpr);
  const settings = { fullPage: true, timeout: 35_000 };
  if (height <= tileHeight) return page.screenshot({ ...settings, path: file });
  const tiles = [];
  for (let top = 0; top < height; top += tileHeight) {
    const input = await page.screenshot({ ...settings, clip: {
      x: 0, y: top, width, height: Math.min(tileHeight, height - top),
    } });
    tiles.push({ input, top: top * dpr, left: 0 });
  }
  await sharp({ create: { width: width * dpr, height: height * dpr, channels: 3, background: '#EDE5D8' } })
    .composite(tiles).png().toFile(file);
}
const browser = await chromium.launch({
  executablePath: process.env.LB_BROWSER ||
    (process.platform === 'win32' ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : undefined),
});
try {
  for (const [name, width, height, deviceScaleFactor, safe] of variants) {
    if (selectedViews.size && !selectedViews.has(name)) continue;
    const target = path.resolve('screenshots', name);
    await mkdir(target, { recursive: true });
    const page = await browser.newPage({
      viewport: { width, height }, deviceScaleFactor, reducedMotion: 'reduce',
      hasTouch: name !== 'pc', timezoneId: 'Asia/Shanghai',
    });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text() + ' ' + (message.location().url ?? ''));
    });
    page.on('response', (response) => {
      if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
    });
    page.on('request', (request) => {
      if (!request.url().startsWith(url) && !request.url().startsWith('data:')) errors.push('External request');
    });
    async function move(dest, selector) {
      await page.evaluate((hash) => { location.hash = hash; }, dest);
      await page.locator(selector).first().waitFor();
    }
    async function shot(frame) {
      if (selectedFrames.size && !selectedFrames.has(frame)) return;
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      assert.ok(!overflow, name + ': ' + frame + ' horizontal page overflow');
      await settleImages(page);
      if (layoutReport) for (const issue of await checkLayout(page, name !== 'pc')) layout.add(name + '/' + frame + ': ' + issue);
      await fullScreenshot(page, path.join(target, frame + '.png'), deviceScaleFactor);
    }
    await page.goto(url + '?today=2026-11-24');
    if (safe) await page.addStyleTag({ content: ':root{' + safe + '}' });
    await page.locator('#lock-input').fill(['123', '456'].join(''));
    await page.locator('#opening-skip').click();
    await page.locator('#home-view').waitFor();
    await page.locator('#opening').waitFor({ state: 'hidden' });
    if (name !== 'pc') {
      await page.locator('#site-menu-toggle').click();
      await shot('menu');
      await page.keyboard.press('Escape');
    }
    await move('#/album?view=time', '.album-segment');
    await shot('album-time');
    await page.locator('.album-grid button').first().click();
    await page.locator('.pswp__memory-caption').waitFor();
    await page.locator('.pswp__img').first().waitFor({ state: 'attached' });
    await shot('lightbox');
    await page.keyboard.press('Escape');
    await move('#/album?view=city', '.city-cover');
    await shot('album-cities');
    await page.locator('.city-cover').first().click();
    await page.locator('.album-city-photos').waitFor();
    await shot('album-city');
    await move('#/album?view=best', '.album-best figure');
    await shot('album-best');
    await move('#/map', '.foot-map path.land');
    await shot('map');
    await page.locator('.foot-row').first().click();
    await page.locator('.foot-city[open]').waitFor();
    await shot('map-city');
    await page.locator('.foot-city-close').click();
    await move('#/things', '.things-today');
    await shot('things');
    await move('#/letters', '.letter-preview');
    await shot('letters');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await move('#/letters/2', '.envelope-screen');
    await page.waitForFunction(() => document.querySelectorAll('.opening-envelope *').length && document.getAnimations().length >= 8);
    await page.evaluate(() => {
      for (const animation of document.getAnimations()) {
        const target = animation.effect?.target;
        if (!target?.closest('.opening-envelope')) continue;
        animation.pause();
        animation.currentTime = 830;
      }
    });
    await shot('letter-opening');
    await page.locator('.envelope-screen').click();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator('.letter-paper').waitFor();
    await shot('letter-read-reduced');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await shot('letter-read');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await move('#/moments', '.moment-timeline');
    await shot('moments');
    await move('#/not-a-view', '.detail-not-found');
    await shot('404');
    assert.deepEqual(errors, [], name);
    await page.close();
    console.log(name + ': detail screenshots saved');
  }
} finally {
  await browser.close();
  if (layoutReport) await writeFile(layoutReport, JSON.stringify([...layout], null, 2));
}
