// R-16、R-82、R-97 Windows 发布与隔离预览入口
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { prepareSiteData } from './build.mjs';
import { writeContent } from './content.mjs';
import { decryptContent } from './crypto.mjs';
import { openLocalSite } from './local-site.mjs';
import { checkEnvironment, smoke } from './publish-checks.mjs';
import { auditRelease, checkBranch, commitAndPush, releasePlan, showPlan } from './publish-git.mjs';
import { confirm, readPassword } from './publish-terminal.mjs';
import { writePwaManifest } from './pwa-assets.mjs';
import { validate } from './validate.mjs';

const root = path.resolve(import.meta.dirname, '..');
const flags = new Set(process.argv.slice(2));
const preview = flags.has('--preview');
const fixture = flags.has('--fixture');
const input = fixture ? path.join(root, 'tests', 'fixture', 'generated', 'input') : path.join(root, 'private');
const output = preview || fixture ? path.join(root, '.preview', ...(fixture ? [preview ? 'fixture-preview' : 'fixture-release'] : [])) : root;
let phase;
const step = (name) => { phase = name; console.log('\n' + name); };

async function previousPassword(password) {
  let parameters;
  try { parameters = JSON.parse(await readFile(path.join(output, 'crypto.json'), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return undefined; throw error; }
  const bytes = await readFile(path.join(output, 'data.enc'));
  try {
    await decryptContent(bytes, password, parameters);
    return parameters;
  } catch {
    if (await confirm('和上次的密码不一样，确定要换密码吗？这会让所有设备重新输密码。')) return undefined;
    throw new Error('密码未变更；请重新运行并输入原密码');
  }
}

function openBrowser(url) {
  const cmd = process.platform === 'win32' ? 'rundll32.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open';
  execFile(cmd, process.platform === 'win32' ? ['url.dll,FileProtocolHandler', url] : [url],
    { windowsHide: true }, (error) => { if (error) console.log('浏览器未自动打开，请手动访问上面的本机地址。'); });
}

async function main() {
  step('1. 检查环境和输入目录');
  if ([...flags].some((flag) => !['--preview', '--fixture', '--no-open'].includes(flag))) throw new Error('不认识的运行选项');
  await checkEnvironment(root, input, !preview);
  if (!preview) await checkBranch(root);

  step('2. 校验数据与文件引用');
  const validated = await validate(input);
  if (validated.issues.length) throw new AggregateError(validated.issues.map(({ source, field, message }) =>
    new Error(source + ' ' + field + '：' + message)), '资料校验未通过；请按以下位置修改后重试');

  step('3. 增量处理照片、音频与字体');
  const { photo, audio, fonts, content } = await prepareSiteData({ root, input, output, validated, prepared: preview || fixture });
  console.log('照片 ' + photo.count + ' 张，新增 ' + photo.added + '，删除 ' + photo.removed +
    '，共 ' + (photo.bytes / 1_000_000).toFixed(2) + ' MB；音频 ' + audio.count + ' 首；字体 ' + fonts.files.length + ' 个。');
  if (photo.overBudget) console.log('提示：照片超过 300 MB。');
  for (const warning of fonts.warnings) console.log('提示：字体 ' + warning.file + ' 超出体积目标。');

  step('4. 确认加密密码');
  let password = preview ? ['123', '456'].join('') : await readPassword();
  try {
    const previous = preview ? undefined : await previousPassword(password);
    step('5. 加密内容并生成离线版本清单');
    await writeContent(output, content, password, previous);
    await writePwaManifest(root, output);
    if (preview) {
      const server = await openLocalSite({ root, output });
      console.log('本机预览：' + server.url + '    测试密码：' + password + '    关闭窗口即停止预览。');
      if (!flags.has('--no-open')) openBrowser(server.url);
      return;
    }

    step('6. 扫描候选发布文件');
    const plan = await releasePlan(root, output);
    await auditRelease({ root, output, plan, ...validated, password });

    step('7. 在 Chromium 中验证解锁与首页');
    await smoke({ root, output, password });
    step('8. 核对本次文件清单');
    showPlan(plan);

    const publish = await confirm('确认发布？');
    if (!publish) {
      console.log('已保留生成的文件；未暂存、未提交、未推送。');
      return;
    }
    if (fixture) throw new Error('合成内容只用于演练；请重跑并选择 N');
    step('9. 核对确认后暂存、提交并推送');
    const current = await releasePlan(root, output);
    if (JSON.stringify(plan) !== JSON.stringify(current)) throw new Error('文件清单在确认期间发生了变化；请重新运行');
    await auditRelease({ root, output, plan: current, ...validated, password });
    password = '';
    const pushed = await commitAndPush(root, current, (name) => { phase = name; });
    if (pushed) console.log('完成：线上一般 1 到 3 分钟后更新');
    else console.log('没有待发布的文件。');
  } finally {
    password = '';
  }
}

try {
  await main();
} catch (error) {
  console.error('\n已停止：' + phase);
  console.error(error.stderr?.trim() || error.message);
  if (error instanceof AggregateError) for (const item of error.errors) console.error('- ' + item.message);
  console.error('请修正上面的问题后重试。');
  process.exitCode = 1;
}
