// R-60 至 R-73、R-101 五种本地日期与播放器检查
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { dateAtDay, dateKey } from '../js/lib/dates.js';

const url = process.argv[2] ?? 'http://localhost:4178/';
const out = path.resolve('screenshots', 'stage-4');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.LB_BROWSER ||
  (process.platform === 'win32' ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : undefined) });
const states = [
  ['anniversary', '2027-05-20', 'full'],
  ['birthday', '2026-12-12', 'full'],
  ['day-1300', dateKey(dateAtDay('2023-05-20', 1300)), 'light'],
  ['qixi', '2027-08-08', 'light'],
  ['ordinary', '2026-11-24', ''],
];
try {
  for (const [width, height] of [[1440, 900], [400, 869]]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce', timezoneId: 'Asia/Shanghai' });
    page.setDefaultTimeout(8000);
    const errors = [];
    const audio = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (req) => {
      if (!req.url().startsWith(url) && !req.url().startsWith('data:')) errors.push('External request');
      if (req.url().endsWith('.m4a')) audio.push(req.url());
    });
    for (const [name, today, kind] of states) {
      await page.goto(url + '?today=' + today);
      if (await page.locator('#lock').isVisible() || name === states[0][0]) {
        await page.locator('#lock-input').fill(['123', '456'].join(''));
        await page.locator('#opening').waitFor({ state: 'visible' });
      }
      await page.locator('#home-view').waitFor({ state: 'visible' });
      await page.locator('#opening').waitFor({ state: 'hidden' });
      assert.equal(await page.locator('#home-view').getAttribute('data-special'), kind);
      assert.equal(await page.locator('#hero-wish').isVisible(), kind === 'full');
      assert.equal(await page.locator('#next-wish').isVisible(), kind === 'light');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.evaluate(async () => {
        const images = [...document.images].filter((img) => !img.hidden && img.getAttribute('src'));
        for (const image of images) image.loading = 'eager';
        await document.fonts.ready;
        await Promise.allSettled(images.map((img) => img.decode()));
      });
      await page.screenshot({ path: path.join(out, name + '-' + width + '.png'), fullPage: true });
      console.log(width + ': ' + name);
    }
    assert.equal(audio.length, 0);
    if (width === 1440) {
      const card = page.locator('.days');
      assert.equal(await page.locator('#days').textContent(), '1,285');
      for (const unit of ['hour', 'minute', 'beat', 'day']) {
        await card.press('Enter');
        await page.waitForFunction((name) => localStorage.getItem('lb.unit') === name, unit);
      }
      assert.equal(await page.locator('#days-hint').isVisible(), false);
      await page.locator('#songPlay').click();
      await page.waitForFunction(() => !document.querySelector('#audio').paused);
      await page.evaluate(() => { location.hash = '#/album'; });
      await page.locator('#mini-player').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#audio').evaluate((el) => el.paused), false);
      await page.locator('#mini-play').click();
      assert.equal(await page.locator('#audio').evaluate((el) => el.paused), true);
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Shanghai' });
  const motionErrors = [];
  page.on('pageerror', (error) => motionErrors.push(error.message));
  await page.goto(url + '?today=2027-05-20');
  await page.locator('#lock-input').fill(['123', '456'].join(''));
  await page.locator('#opening-skip').click();
  await page.locator('.petals').waitFor();
  assert.equal(await page.locator('.petals svg').count(), 12);
  await page.waitForFunction(() => window.ScrollTrigger?.getAll().length === 1);
  await page.locator('#mapSvg').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector('#mapSvg').classList.contains('is-drawn'));
  const playState = () => page.locator('.route').evaluate((node) => getComputedStyle(node).animationPlayState);
  assert.equal(await playState(), 'running');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForFunction(() => !document.querySelector('#mapSvg').classList.contains('is-visible'));
  assert.equal(await playState(), 'paused');
  await page.locator('.hero').press('Enter');
  await page.waitForURL((address) => address.hash === '#/album?view=best', { timeout: 8000 });
  await page.goBack();
  await page.locator('#nextBtn').click();
  assert.equal(new URL(page.url()).hash, '');
  await page.locator('.city-list a').first().click();
  await page.waitForURL((address) => address.hash.startsWith('#/map?city='), { timeout: 8000 });
  assert.deepEqual(motionErrors, []);
  await page.close();
} finally {
  await browser.close();
}
console.log('Five dates, two viewports, units, continuous playback, local parallax, petals, map motion and routes passed.');
