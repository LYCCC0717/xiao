// R-99 本机 Lighthouse 手机模式、真实首页 JS 和交互帧计时
import assert from 'node:assert/strict';
import { access, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';

async function localLighthouse(root) {
  const require = createRequire(path.join(root, '.build-tools', 'lighthouse', 'package.json'));
  let resolved;
  try { resolved = require.resolve('lighthouse'); }
  catch { throw new Error('Lighthouse 未安装；运行 npm install --prefix .build-tools/lighthouse --no-save --no-package-lock lighthouse@13.6.0'); }
  const withDependencies = createRequire(resolved);
  const [{ startFlow }, { default: puppeteer }] = await Promise.all([
    import(pathToFileURL(resolved)), import(pathToFileURL(withDependencies.resolve('puppeteer-core'))),
  ]);
  return { startFlow, puppeteer };
}

async function sizeOfJavaScript(url, root, requests) {
  const base = new URL(url).origin;
  const scripts = [...new Set(requests.filter((address) => new URL(address).origin === base && /\.js$/.test(new URL(address).pathname)))];
  let bytes = 0;
  for (const address of scripts) {
    const file = new URL(address).pathname.slice(1);
    bytes += gzipSync(await readFile(path.join(file === 'js/public-copy.js' ? root.output : root.site, file))).length;
  }
  return { bytes, count: scripts.length };
}

async function interaction(page) {
  await page.mouse.move(100, 110);
  await page.evaluate(() => {
    const data = { long: [], frames: [], shifts: [] };
    window.lbMeasure = data;
    const watch = (type, callback) => {
      if (PerformanceObserver.supportedEntryTypes.includes(type)) {
        new PerformanceObserver((entries) => callback(entries.getEntries())).observe({ type, buffered: false });
      }
    };
    watch('longtask', (entries) => data.long.push(...entries.map((entry) => entry.duration)));
    watch('layout-shift', (entries) => data.shifts.push(...entries.filter((e) => !e.hadRecentInput).map((e) => e.value)));
    let previous;
    const tick = (at) => {
      if (previous !== undefined) data.frames.push(at - previous);
      previous = at;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  for (let index = 0; index < 50; index++) {
    await page.mouse.move(75 + index * 4, 112 + index % 12 * 12);
    if (index % 4 === 0) await page.mouse.wheel({ deltaY: index < 35 ? 65 : -95 });
    await new Promise((resolve) => setTimeout(resolve, 26));
  }
  return page.evaluate(() => {
    const { long, frames, shifts } = window.lbMeasure;
    return {
      samples: frames.length,
      fps: 1000 * frames.length / frames.reduce((sum, n) => sum + n, 0),
      longTasks: long,
      interactionLayoutShift: shifts.reduce((sum, n) => sum + n, 0),
    };
  });
}

export async function checkPerformance({ url, root, output, target, password }) {
  const { startFlow, puppeteer } = await localLighthouse(root);
  const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
  const executablePath = process.env.LB_BROWSER ||
    (process.platform === 'win32' && await access(edge).then(() => true, () => false) ? edge : chromium.executablePath());
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--disable-background-networking'] });
  const requests = [];
  try {
    const page = await browser.newPage();
    page.on('request', (request) => requests.push(request.url()));
    await page.goto(url);
    await page.waitForSelector('#lock-input', { visible: true });
    await page.type('#lock-input', password);
    await page.waitForSelector('#opening-skip', { visible: true });
    await page.click('#opening-skip');
    await page.waitForSelector('#home-view', { visible: true });
    requests.length = 0;

    const flow = await startFlow(page, {
      name: 'R-99 Unlocked home',
      config: { extends: 'lighthouse:default', settings: {
        disableStorageReset: true, onlyCategories: ['performance', 'accessibility', 'best-practices'],
      } },
    });
    await flow.navigate(url, { stepName: 'Unlocked mobile homepage' });
    const result = await flow.createFlowResult();
    const lhr = result.steps[0].lhr;
    assert.equal(lhr.configSettings.formFactor, 'mobile');
    assert.ok(requests.some((value) => new URL(value).pathname === '/data.enc'), 'Lighthouse did not fetch unlocked content');
    assert.ok(await page.$eval('#home-view', (home) => !home.hidden), 'Lighthouse left the browser on the locked screen');
    const js = await sizeOfJavaScript(url, { site: root, output }, requests);
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    await page.evaluate(() => document.fonts.ready);
    const motion = await interaction(page);
    const scores = Object.fromEntries(Object.entries(lhr.categories).map(([category, value]) => [category, Math.round(value.score * 100)]));
    const summary = { browser: await browser.version(), lighthouse: lhr.lighthouseVersion, scores, js,
      cls: lhr.audits['cumulative-layout-shift'].numericValue, motion,
      findings: Object.values(lhr.audits).filter((audit) => audit.score !== null && audit.score < 1).map(({ id, title, displayValue }) =>
        ({ id, title, value: displayValue })),
    };
    await writeFile(path.join(target, 'lighthouse.html'), await flow.generateReport());
    await writeFile(path.join(target, 'performance.json'), JSON.stringify(summary, null, 2) + '\n');
    console.log('R-99:', JSON.stringify(summary));
    assert.ok(scores.performance >= 90 && scores.accessibility >= 95 && scores['best-practices'] >= 95, 'Lighthouse scores below spec');
    assert.ok(js.bytes <= 120_000, 'Initial JS exceeds the gzip budget');
    assert.ok(summary.cls < 0.05, 'CLS is 0.05 or greater');
    assert.ok(motion.samples >= 60 && Math.round(motion.fps) >= 60 && !motion.longTasks.some((ms) => ms > 50), 'Interaction does not sustain 60 fps without long tasks');
  } finally {
    await browser.close();
  }
}
