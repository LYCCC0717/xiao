// R-98 至 R-103 只使用合成资料，生成截图并保存可定位的验收结果
import { spawn } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { access, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { seed } from '../tests/fixture/seed.mjs';
import { buildSiteData } from './build.mjs';
import { homeScreens } from './check-home-screens.mjs';
import { checkPerformance } from './check-performance.mjs';
import { writeContent } from './content.mjs';
import { openLocalSite } from './local-site.mjs';
import { auditRelease, releasePlan } from './publish-git.mjs';
import { writePwaManifest } from './pwa-assets.mjs';
import { validate } from './validate.mjs';

const root = path.resolve(import.meta.dirname, '..');
const target = path.join(root, 'screenshots');
const fixture = path.join(root, 'tests', 'fixture', 'generated', 'stage-check');
const input = path.join(fixture, 'input');
const output = path.join(fixture, 'site');
const empty = path.join(fixture, 'empty');
const tmp = path.join(target, 'check');
const password = ['123', '456'].join('');
const issues = new Set();

async function run(script, args = [], env = {}) {
  await new Promise((resolve, reject) => {
    const command = spawn(process.execPath, [path.join(root, 'tools', script), ...args], {
      cwd: root, env: { ...process.env, ...env }, stdio: 'inherit', windowsHide: true,
    });
    command.once('error', reject);
    command.once('exit', (status) => status === 0 ? resolve() : reject(new Error(script + ' exited with ' + status)));
  });
}

async function record(label, fn) {
  try { await fn(); }
  catch (error) {
    issues.add(label + ': ' + error.message);
    if (error instanceof AggregateError) for (const item of error.errors) issues.add(label + ': ' + item.message);
  }
}

async function importIssues(name) {
  const list = JSON.parse(await readFile(path.join(tmp, name), 'utf8'));
  for (const issue of list) issues.add(issue);
}

async function build() {
  await mkdir(tmp, { recursive: true });
  try { await access(path.join(input, 'copy.js')); }
  catch { await seed(input); }
  await buildSiteData({ root, input, output, password, prepared: true });
  await writePwaManifest(root, output);
  const { copy } = await validate(input);
  await mkdir(path.join(empty, 'input'), { recursive: true });
  await writeFile(path.join(empty, 'input', 'data.js'), 'export const LOVE = { names: {}, things: [], letters: [] };\n');
  await writeFile(path.join(empty, 'input', 'copy.js'), 'export const COPY = ' + JSON.stringify({ public: copy.public }) + ';\n');
  const almostEmpty = await validate(path.join(empty, 'input'), { strict: false });
  await cp(path.join(output, 'fonts'), path.join(empty, 'fonts'), { recursive: true });
  await writeContent(empty, { love: almostEmpty.love, copy: almostEmpty.copy, audio: [], photos: [] }, password);
  await writePwaManifest(root, empty);
}

let site, emptySite, browser;
try {
  await build();
  site = await openLocalSite({ root, output });
  emptySite = await openLocalSite({ root, output: empty });
  const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
  browser = await chromium.launch({
    executablePath: process.env.LB_BROWSER || (process.platform === 'win32' && await access(edge).then(() => true, () => false) ? edge : undefined),
  });
  await record('home screenshots', () => homeScreens(browser, { url: site.url, emptyUrl: emptySite.url, target, issues }));
  await browser.close();
  browser = undefined;
  await record('lock and opening', () => run('check-lock.mjs', [], {
    LB_CHECK_FIXTURE: fixture, LB_LOCK_LAYOUT: path.join(tmp, 'lock-layout.json'),
  }));
  await record('lock layout', () => importIssues('lock-layout.json'));
  await record('detail screenshots', () => run('detail-screens.mjs', [site.url, '--layout=' + path.join(tmp, 'detail-layout.json')]));
  await record('detail layout', () => importIssues('detail-layout.json'));
  await record('detail interactions', () => run('check-detail.mjs', [site.url]));
  await record('share', () => run('check-share.mjs', [site.url]));
  await record('release audit', async () => {
    const { love, copy } = await validate(input);
    const auditOutput = path.join(fixture, 'audit');
    const auditPassword = String(randomInt(1_000_000)).padStart(6, '0');
    await buildSiteData({ root, input, output: auditOutput, password: auditPassword, prepared: true });
    await writePwaManifest(root, auditOutput);
    await auditRelease({ root, output: auditOutput, plan: await releasePlan(root, auditOutput), love, copy, password: auditPassword });
  });
  if (!issues.size) await record('Lighthouse and performance', () => checkPerformance({ url: site.url, root, output, target: tmp, password }));
} catch (error) {
  issues.add('check setup: ' + error.message);
} finally {
  await browser?.close();
  await emptySite?.close();
  await site?.close();
  await mkdir(tmp, { recursive: true });
  await writeFile(path.join(tmp, 'issues.json'), JSON.stringify([...issues], null, 2) + '\n');
}

if (issues.size) {
  for (const issue of issues) console.error(issue);
  console.error(issues.size + ' findings; screenshots/check/issues.json');
  process.exitCode = 1;
} else console.log('All automated screenshot, network, interaction and release safety checks passed.');
