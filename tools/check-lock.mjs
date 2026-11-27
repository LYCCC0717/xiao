// R-50 至 R-56、R-101 密码、开场截图和设备状态检查
import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { buildAudio } from './build-audio.mjs';
import { buildPhotos } from './build-photos.mjs';
import { mapContent } from './content.mjs';
import { encryptContent } from './crypto.mjs';
import { checkLayout } from './check-layout.mjs';
import { generatedFile, shellFile } from './local-site.mjs';

const root = path.resolve(import.meta.dirname, '..');
const site = process.env.LB_CHECK_FIXTURE ? path.join(process.env.LB_CHECK_FIXTURE, 'site') :
  path.join(root, 'tests', 'fixture', 'generated', 'site');
const input = path.join(site, '..', 'input');
const { love: LOVE, copy: COPY } = await (await import('./validate.mjs')).validate(input);
const layout = new Set();
const password = String(randomInt(900_000) + 100_000);
const wrong = String((Number(password) + 1) % 1_000_000).padStart(6, '0');
const options = { output: site, cache: path.join(site, '.cache'), secret: await readFile(path.join(site, 'secret.key')) };
const { photos, map } = await buildPhotos({ ...options, input: path.join(input, 'photos-raw'), captions: LOVE.captions });
const { audio } = await buildAudio({ ...options, input: path.join(input, 'music-raw'), playlist: LOVE.playlist });
const fixture = mapContent(LOVE, COPY, photos, map, audio);
const { parameters, bytes } = await encryptContent(fixture, password);
const host = 'http://localhost:4176';
const originTime = new Date('2026-11-24T04:00:00Z');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.webp': 'image/webp', '.m4a': 'audio/mp4' };
const screens = [
  ['xiaomi', 400, 869, 3, { top: 40, bottom: 24 }],
  ['xiaomi-land', 869, 400, 3, {}],
  ['iphone', 402, 874, 3, { top: 59, bottom: 34 }],
  ['iphone-land', 874, 402, 3, { left: 59, right: 59, bottom: 21 }],
  ['pad', 820, 1180, 2, {}],
  ['pc', 1440, 900, 1, {}],
];
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser = await chromium.launch({ executablePath: process.env.LB_BROWSER || (process.platform === 'win32' ? edge : undefined) });
async function waitPanel(page, id) {
  await page.locator(id).waitFor({ state: 'visible' });
}
async function visit(page, safe, errors, { freeze = false } = {}) {
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript((values) => {
    Object.defineProperty(navigator, 'serviceWorker', { value: undefined });
    document.addEventListener('DOMContentLoaded', () => {
      for (const [key, px] of Object.entries(values)) document.documentElement.style.setProperty('--safe-' + key, px + 'px');
    }, { once: true });
  }, safe);
  let deny = false;
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    const resource = url.pathname.slice(1) || 'index.html';
    const generated = generatedFile.test(resource);
    if (url.origin !== host || (!generated && !shellFile.test(resource))) {
      errors.push('Unexpected request: ' + url.pathname);
      return route.abort();
    }
    if (resource === 'crypto.json') return route.fulfill({ json: parameters });
    if (resource === 'data.enc') return deny ? route.abort() : route.fulfill({ body: bytes, contentType: 'application/octet-stream' });
    if (resource === 'js/public-copy.js') return route.fulfill({ contentType: 'text/javascript', body: 'export const PUBLIC_COPY = ' + JSON.stringify(COPY.public) });
    const file = path.join(generated ? site : root, resource);
    const body = await readFile(file);
    return route.fulfill({ body, contentType: types[path.extname(file)] ?? 'application/octet-stream' });
  });
  await page.clock.install({ time: freeze ? new Date(+originTime - 86_400_000) : originTime });
  if (freeze) await page.clock.pauseAt(originTime);
  await page.goto(host);
  await waitPanel(page, '#lock');
  return (failed) => { deny = failed; };
}

try {
  for (const [name, width, height, ratio, safe] of screens) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: ratio, timezoneId: 'Asia/Shanghai' });
    try {
      const page = await context.newPage();
      const errors = [];
      const deny = await visit(page, safe, errors, { freeze: true });
      const folder = path.join(root, 'screenshots', name);
      await mkdir(folder, { recursive: true });
      const shot = async (file) => {
        if (process.env.LB_LOCK_LAYOUT) for (const issue of await checkLayout(page, name !== 'pc')) layout.add(name + '/' + file + ': ' + issue);
        await page.screenshot({ path: path.join(folder, file + '.png'), fullPage: true });
      };
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.locator('#home-view').isVisible(), false);
      assert.equal(await page.locator('#names').textContent(), '');
      assert.equal(await page.locator('#lock-dots i').count(), 6);
      await shot('lock');
      const inputBox = page.locator('#lock-input');
      if (name === 'pc') {
        await inputBox.fill(wrong);
        await page.waitForFunction(() => document.getElementById('lock-error').textContent !== '', undefined, { polling: 50 });
        assert.equal(await page.locator('#lock-error').textContent(), COPY.public.lock.wrong);
        assert.equal(await inputBox.inputValue(), '');
        deny(true);
        await inputBox.fill(password);
        await page.waitForFunction(() => !document.getElementById('lock-retry').hidden, undefined, { polling: 50 });
        assert.equal(await page.locator('#lock-error').textContent(), COPY.public.lock.loadFail);
        deny(false);
        await page.locator('#lock-retry').click();
      } else await inputBox.fill(password);
      await waitPanel(page, '#opening');
      assert.ok((await page.locator('#opening-count').textContent()).includes(COPY.opening.days.split('{d}')[0]));
      for (const t of [800, 1600, 2400]) {
        await page.clock.runFor(800);
        await page.evaluate((time) => {
          const first = new Set(['opening-names', 'opening-count', 'opening-welcome']);
          const transition = new Set(['opening', 'topbar', 'home-view']);
          const frozen = (window.lbOpeningSnapshotAnimations ??= new Set());
          for (const animation of document.getAnimations()) {
            const target = animation.effect?.target;
            if (!target || animation.constructor !== Animation ||
              !Number.isFinite(animation.effect.getComputedTiming().endTime)) continue;
            const openingText = first.has(target.id) || target.parentElement?.id === 'opening-welcome';
            const openingTransition = time >= 2300 && transition.has(target.id);
            if (!openingText && !openingTransition) continue;
            animation.pause();
            animation.currentTime = openingText ? time : time - 2300;
            frozen.add(animation);
          }
        }, t);
        if (t === 2400) {
          assert.equal(await page.locator('#home-view').isVisible(), true);
          assert.equal(await page.locator('.rolling-days').count(), 0, 'R-41: 首页接场时不重复滚动天数');
        }
        await shot('opening-' + t);
      }
      await page.evaluate(() => {
        for (const animation of window.lbOpeningSnapshotAnimations ?? []) {
          if (animation.playState === 'paused' && Number.isFinite(animation.effect?.getComputedTiming().endTime)) {
            animation.finish();
          }
        }
        delete window.lbOpeningSnapshotAnimations;
      });
      await page.clock.runFor(750);
      await page.clock.resume();
      await waitPanel(page, '#home-view');
      await page.locator('#opening').waitFor({ state: 'hidden' });
      assert.deepEqual(errors, []);
      if (name === 'pc') {
        await page.reload();
        await waitPanel(page, '#home-view');
        assert.equal(await page.locator('#lock').isVisible(), false);
        assert.equal(await page.locator('#opening').isVisible(), false);
        await page.clock.setSystemTime(new Date(originTime.getTime() + 31 * 86_400_000));
        await page.reload();
        await waitPanel(page, '#lock');
        assert.equal(await page.locator('#names').textContent(), '');
        await inputBox.fill(password);
        await waitPanel(page, '#opening');
        await page.keyboard.press('Escape');
        await waitPanel(page, '#home-view');
        await page.locator('#opening').waitFor({ state: 'hidden' });
        await page.evaluate(async () => {
          localStorage.setItem('lb.unit', 'day');
          localStorage.setItem('unrelated', 'keep');
          const cache = await caches.open('lb.spec-check');
          await cache.put('/data.enc', new Response('encrypted-placeholder'));
        });
        await page.locator('.forget-area > button').click();
        await page.locator('.forget-dialog button[value="confirm"]').click();
        await waitPanel(page, '#lock');
        assert.ok(await page.evaluate(async () => !localStorage.getItem('lb.unit') &&
          localStorage.getItem('unrelated') === 'keep' && !(await caches.match('/data.enc'))));
      }
      console.log(name + ': password/opening screenshots passed');
    } finally {
      await context.close();
    }
  }
  const reduced = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 400, height: 869 } });
  try {
    const page = await reduced.newPage();
    const errors = [];
    await visit(page, {}, errors);
    await page.locator('#lock-input').fill(password);
    await waitPanel(page, '#opening');
    assert.equal(await page.locator('#opening-welcome').textContent(), LOVE.welcome);
    assert.equal(await page.locator('#opening-names').evaluate((node) => node.getAnimations().length), 0);
    await waitPanel(page, '#home-view');
    await page.locator('#opening').waitFor({ state: 'hidden' });
    assert.deepEqual(errors, []);
  } finally {
    await reduced.close();
  }
  const noCrypto = await browser.newContext();
  try {
    const page = await noCrypto.newPage();
    await page.addInitScript(() => Object.defineProperty(window.crypto, 'subtle', { value: undefined }));
    const errors = [];
    await visit(page, {}, errors);
    assert.equal(await page.locator('#lock-entry').isVisible(), false);
    assert.equal(await page.locator('#lock-error').textContent(), COPY.public.lock.noCrypto);
    assert.deepEqual(errors, []);
  } finally {
    await noCrypto.close();
  }
} finally {
  await browser.close();
  if (process.env.LB_LOCK_LAYOUT) await writeFile(process.env.LB_LOCK_LAYOUT, JSON.stringify([...layout], null, 2));
}
