// R-34、R-98 至 R-101 六档手机和平板安全区、首页状态和播放器截图
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { dateAtDay, dateKey } from '../js/lib/dates.js';
import { checkLayout, monitorPage, settleImages } from './check-layout.mjs';

export const viewports = [
  ['xiaomi', 400, 869, 3, '--safe-top:40px;--safe-bottom:24px'],
  ['xiaomi-land', 869, 400, 3],
  ['iphone', 402, 874, 3, '--safe-top:59px;--safe-bottom:34px'],
  ['iphone-land', 874, 402, 3, '--safe-left:59px;--safe-right:59px;--safe-bottom:21px'],
  ['pad', 820, 1180, 2],
  ['pc', 1440, 900, 1],
];
const dates = [
  ['home-anniversary', '2027-05-20', 'full'],
  ['home-birthday', '2026-12-12', 'full'],
  ['home-day-1300', dateKey(dateAtDay('2023-05-20', 1300)), 'light'],
  ['home-qixi', '2027-08-08', 'light'],
  ['home', '2026-11-24', ''],
];

async function open(browser, viewport, options = {}) {
  const [name, width, height, deviceScaleFactor] = viewport;
  return browser.newPage({
    viewport: { width, height }, deviceScaleFactor, hasTouch: name !== 'pc',
    timezoneId: 'Asia/Shanghai', reducedMotion: 'reduce', ...options,
  });
}

async function home(page, url, safe, day = dates.at(-1)[1]) {
  await page.goto(url + '?today=' + day);
  if (safe) await page.addStyleTag({ content: ':root{' + safe + '}' });
  await page.waitForFunction(() => !document.getElementById('lock').hidden || !document.getElementById('home-view').hidden);
  if (await page.locator('#lock-input').isVisible()) {
    await page.locator('#lock-input').fill(['123', '456'].join(''));
    await page.locator('#opening-skip').click();
  }
  await page.locator('#home-view').waitFor();
  await page.locator('#opening').waitFor({ state: 'hidden' });
}

async function take(page, folder, frame, mobile, issues) {
  await settleImages(page);
  for (const rule of await checkLayout(page, mobile)) issues.add(path.basename(folder) + '/' + frame + ': ' + rule);
  await page.screenshot({ path: path.join(folder, frame + '.png'), fullPage: true, timeout: 35_000 });
}

export async function homeScreens(browser, { url, emptyUrl, target, issues }) {
  for (const viewport of viewports) {
    const [name, , , , safe] = viewport;
    const mobile = name !== 'pc';
    const page = await open(browser, viewport);
    const errors = monitorPage(page, new URL(url).origin);
    const folder = path.join(target, name);
    await mkdir(folder, { recursive: true });
    try {
      for (const [frame, date, special] of dates) {
        await home(page, url, safe, date);
        if ((await page.locator('#home-view').getAttribute('data-special') ?? '') !== special) issues.add(name + '/' + frame + ': incorrect anniversary state');
        await take(page, folder, frame, mobile, issues);
      }
      await take(page, folder, 'home-reduced', mobile, issues);
      await page.locator('#songPlay').click();
      await page.waitForFunction(() => !document.querySelector('#audio').paused);
      await page.evaluate(() => { location.hash = '#/things'; });
      await page.locator('#mini-player').waitFor();
      await take(page, folder, 'mini-player', mobile, issues);
      for (const error of errors) issues.add(name + '/home: ' + error);
      console.log(name + ': home, five dates, reduced motion and mini player screenshots saved');
    } finally {
      await page.close();
    }
  }

  const [viewport] = viewports;
  const folder = path.join(target, viewport[0]);
  const empty = await open(browser, viewport);
  const emptyErrors = monitorPage(empty, new URL(emptyUrl).origin);
  try {
    await home(empty, emptyUrl, viewport[4]);
    await take(empty, folder, 'home-nearly-empty', true, issues);
    for (const error of emptyErrors) issues.add(viewport[0] + '/home-nearly-empty: ' + error);
  } finally { await empty.close(); }

  const wx = await open(browser, viewport, { userAgent: 'Mozilla/5.0 Mobile MicroMessenger/8.0' });
  const wxErrors = monitorPage(wx, new URL(url).origin);
  try {
    await home(wx, url, viewport[4]);
    await wx.locator('.wx-notice').waitFor();
    await take(wx, folder, 'wechat-home', true, issues);
    await wx.evaluate(() => { location.hash = '#/moments'; });
    await wx.locator('.moment-share').click();
    await wx.locator('.share-preview .share-wechat').waitFor();
    await take(wx, folder, 'wechat-share', true, issues);
    for (const error of wxErrors) issues.add(viewport[0] + '/wechat: ' + error);
  } finally { await wx.close(); }
}
