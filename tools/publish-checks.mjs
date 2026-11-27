// R-97 发布依赖检测和真实 Chromium 解锁冒烟
import { execFile } from 'node:child_process';
import { access, stat } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { chromium } from 'playwright';
import { findFFmpeg } from './ffmpeg.mjs';
import { openLocalSite } from './local-site.mjs';

const run = promisify(execFile);
async function check(command, args, message, env = process.env) {
  try { await run(command, args, { env, windowsHide: true, timeout: 20_000 }); }
  catch { throw new Error(message); }
}

export async function checkEnvironment(root, input, forPublish) {
  if (Number(process.versions.node.split('.')[0]) < 22) throw new Error('请安装 Node.js 22 或更新的 LTS 版，然后重新打开命令窗口');
  const ffmpeg = await findFFmpeg();
  if (!ffmpeg) throw new Error('找不到 FFmpeg；请运行 winget install ffmpeg');
  await check(ffmpeg, ['-version'], 'FFmpeg 无法运行，请检查 PATH 或重新安装');
  const local = path.join(root, '.build-tools', 'python');
  const exists = await stat(local).then((info) => info.isDirectory(), () => false);
  const env = exists ? { ...process.env, PYTHONPATH: local } : process.env;
  await check('python', ['-c', 'import fontTools.subset, brotli'], '请安装 Python，并运行 python -m pip install fonttools brotli', env);
  for (const font of ['noto.ttf', 'playfair.ttf', 'playfair-italic.ttf', 'mashan.ttf', 'noto-OFL.txt', 'playfair-OFL.txt', 'mashan-OFL.txt']) {
    try { await access(path.join(root, '.build-tools', 'font-source', font)); }
    catch { throw new Error('缺少字体源文件 ' + font + '；请按 README 的字体下载步骤处理'); }
  }
  if (forPublish) await check('git', ['--version'], '找不到 Git；请安装 Git for Windows');
  for (const name of ['data.js', 'copy.js']) {
    try { await access(path.join(input, name)); }
    catch { throw new Error('缺少 ' + path.basename(input) + '/' + name + '；请按 README 准备资料'); }
  }
}

export async function smoke({ root, output, password }) {
  const server = await openLocalSite({ root, output });
  let browser;
  try {
    const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
    const executablePath = process.env.LB_BROWSER ||
      (process.platform === 'win32' && await stat(edge).then(() => true, () => false) ? edge : undefined);
    browser = await chromium.launch({ executablePath });
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', () => errors.push('脚本错误'));
    page.on('console', (msg) => { if (msg.type() === 'error') errors.push('控制台 error'); });
    page.on('response', (res) => { if (res.status() >= 400) errors.push('本机资源加载失败'); });
    await page.route('**/*', (route) => {
      if (route.request().url().startsWith(server.url)) return route.continue();
      errors.push('本站尝试访问外部地址');
      return route.abort();
    });
    await page.goto(server.url);
    await page.locator('#lock-input').fill(password, { timeout: 10_000 });
    await page.locator('#home-view').waitFor({ state: 'visible', timeout: 15_000 });
    await page.locator('#opening').waitFor({ state: 'hidden', timeout: 10_000 });
    await page.evaluate(async () => { await document.fonts.ready; });
    if (errors.length) throw new Error([...new Set(errors)].join('、'));
  } catch (error) {
    // Playwright 的调用日志可能包含输入值，不能透传。
    throw new Error('Chromium 冒烟未通过；请用预览脚本检查密码页、首页或浏览器安装');
  } finally {
    await browser?.close();
    await server.close();
  }
}
