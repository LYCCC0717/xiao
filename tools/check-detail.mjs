// R-36、R-74 至 R-79、R-101 详情页浏览器交互检查
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

async function checkMapTargets(page) {
  const targets = page.locator('#mapSvg .city-target');
  assert.ok(await targets.count() > 1);
  for (const target of await targets.all()) {
    const hit = await target.locator('.map-hit').boundingBox();
    assert.ok(hit.width >= 44 && hit.height >= 44);
    const expected = await target.getAttribute('href');
    const dot = target.locator('.dot');
    await dot.scrollIntoViewIfNeeded();
    const box = await dot.boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForURL((url) => url.hash === expected);
    await page.locator('.foot-city[open]').waitFor();
    const sizes = await page.evaluate(() => new Promise((resolve) => {
      window.addEventListener('hashchange', () => {
        resolve([...document.querySelectorAll('#mapSvg .map-hit')].map((item) => {
          const { width, height } = item.getBoundingClientRect();
          return [width, height];
        }));
      }, { once: true });
      location.hash = '#/';
    }));
    assert.ok(sizes.length > 1 && sizes.every(([width, height]) => width >= 44 && height >= 44), 'City hit areas at the moment of return');
  }
  const first = targets.first();
  const expected = await first.getAttribute('href');
  await first.focus();
  await page.keyboard.press('Enter');
  await page.waitForURL((url) => url.hash === expected);
  await page.locator('.foot-city[open]').waitFor();
}

const root = process.argv[2] ?? 'http://localhost:4180/';
const browser = await chromium.launch({
  executablePath: process.env.LB_BROWSER ||
    (process.platform === 'win32' ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : undefined),
});
try {
  for (const [width, height] of [[400, 869], [1440, 900]]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 400, reducedMotion: 'reduce' });
    page.setDefaultTimeout(6500);
    const errors = [], requests = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => requests.push(request.url()));
    const hash = (value) => page.waitForURL((address) => address.hash === value);
    await page.goto(root + '?today=2026-11-24');
    await page.locator('#lock-input').fill(['123', '456'].join(''));
    await page.locator('#opening-skip').click();
    await page.locator('#home-view').waitFor();
    await page.locator('#opening').waitFor({ state: 'hidden' });
    if (width === 400) {
      const toggle = page.locator('#site-menu-toggle');
      await toggle.click();
      const menu = page.locator('#site-menu[open]');
      assert.equal(await menu.locator('nav a').count(), 6);
      await page.keyboard.press('Shift+Tab');
      assert.equal(await page.evaluate(() => document.activeElement.getAttribute('href')), '#/moments');
      await page.keyboard.press('Escape');
      await menu.waitFor({ state: 'hidden' });
      assert.equal(await toggle.evaluate((el) => document.activeElement === el), true);
      await toggle.click();
      await menu.locator('a[href="#/things"]').click();
    } else {
      const tabs = page.locator('.site-top .tabs');
      assert.equal(await tabs.locator('a').count(), 6);
      await tabs.locator('a[href="#/things"]').click();
    }
    await hash('#/things');
    await page.locator('.things-today').waitFor();
    assert.equal(await page.locator('.detail-wishes li').count(), 2);
    await page.evaluate(() => { location.hash = '#/album?view=time'; });
    await page.locator('.album-grid button').first().waitFor();
    assert.ok(await page.locator('.album-grid button').count() >= 40);
    assert.ok(!requests.some((url) => url.includes('/vendor/photoswipe/')));
    const photo = page.locator('.album-grid button').first();
    await photo.click();
    await page.locator('.pswp__memory-caption').waitFor();
    assert.ok(requests.some((url) => url.endsWith('/vendor/photoswipe/photoswipe.esm.min.js')));
    await page.keyboard.press('Escape');
    await page.locator('.pswp').waitFor({ state: 'hidden' });
    assert.equal(await photo.evaluate((el) => document.activeElement === el), true);
    await page.locator('.album-tabs a').nth(1).click();
    await hash('#/album?view=city');
    await page.locator('.city-cover').first().click();
    await page.locator('.album-city-photos').waitFor();
    await page.evaluate(() => { location.hash = '#/album?view=best'; });
    await page.locator('.album-best figure').first().waitFor();
    assert.equal(await page.locator('.album-best figure').count(), 8);
    await page.evaluate(() => { location.hash = '#/map'; });
    await page.locator('.foot-map .map-inset').waitFor({ state: 'attached' });
    await page.locator('.foot-switch button').nth(1).click();
    await page.locator('.foot-map [data-aggregate]').waitFor();
    await page.locator('.foot-map [data-aggregate]').click();
    await page.locator('.foot-map .map-inset').waitFor({ state: 'attached' });
    const city = page.locator('.foot-row').first();
    await city.click();
    const panel = page.locator('.foot-city[open]');
    await panel.waitFor();
    assert.match(new URL(page.url()).hash, /^#\/map\?city=c[0-9a-f]{16}$/);
    await panel.locator('.foot-city-images button').first().click();
    await panel.locator('.pswp__memory-caption').waitFor();
    await panel.locator('.pswp__button--close').click();
    await panel.locator('.pswp').waitFor({ state: 'hidden' });
    await panel.locator('.foot-city-close').click();
    await hash('#/map');
    await panel.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.activeElement?.classList.contains('foot-row'));
    await page.evaluate(() => { location.hash = '#/letters'; });
    assert.equal(await page.locator('.letter-preview').count(), 3);
    await page.locator('.letter-preview').nth(1).click();
    await page.locator('.letter-paper').waitFor();
    assert.ok((await page.locator('.letter-body').textContent()).length > 800);
    assert.equal(await page.locator('.envelope-screen').count(), 0);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('lb.opened')).includes(2)), true);
    await page.evaluate(() => { location.hash = '#/moments'; });
    await page.locator('.moment-timeline').waitFor();
    assert.equal(await page.locator('.moment-countdown').count(), 3);
    assert.ok(await page.locator('.moment-mark').count() >= 10);
    await page.evaluate(() => { location.hash = '#/nonexistent'; });
    assert.equal(await page.locator('.detail-title em').textContent(), '404');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (width === 400) {
      await page.evaluate(() => { location.hash = '#/'; });
      await page.locator('#home-view').waitFor();
      await checkMapTargets(page);
    }
    assert.deepEqual(errors, []);
    await page.close();
    console.log(width + ': navigation, album, lightbox, footprints, things, letters, moments and 404 passed');
  }
} finally {
  await browser.close();
}
