// R-22、R-23、R-83、R-97 构造白名单计划，确认前仅读取 Git 状态
import { spawn, execFile } from 'node:child_process';
import { lstat, readdir, realpath } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { auditFiles } from './audit.mjs';
import { generatedFile, shellFile } from './local-site.mjs';

const run = promisify(execFile);
const generated = (name) => generatedFile.test(name) || /^fonts\/(?:noto|playfair|mashan)-OFL\.txt$/.test(name);
const source = (name) => (!generated(name) && shellFile.test(name) &&
  (name === 'js/lib/data.js' || !/(^|\/)(?:data|copy)\.js$/.test(name))) ||
  /^(?:\.gitignore|\.nojekyll|CNAME|README\.md|package(?:-lock)?\.json|更新网站\.bat|预览网站\.bat|vendor\/(?:gsap|photoswipe)\/LICENSE(?:\.txt)?|tools\/[a-z][a-z0-9-]*\.(?:mjs|json)|tests\/[a-z][a-z0-9-]*\.test\.mjs|tests\/fixture\/seed\.mjs)$/.test(name);
const oldSite = /^(?:assets\/(?:bg|food|music|photos|play)\/[^/]+|css\/music\.css|js\/(?:china-map|data|dates-data|field|food-data|glass|morph|music|photo-bg|play-data|time-data|water)\.js)$/;
const lines = (str) => str.split('\0').filter(Boolean);
const options = (cwd) => ({ cwd, windowsHide: true, maxBuffer: 8 * 1024 * 1024, env: { ...process.env, GIT_LITERAL_PATHSPECS: '1' } });
const git = async (root, args) => (await run('git', args, options(root))).stdout;

async function listGenerated(root) {
  const files = ['sw-assets.js', 'data.enc', 'crypto.json', 'js/public-copy.js'];
  for (const folder of ['fonts', 'media/p', 'media/a']) {
    try {
      for (const name of await readdir(path.join(root, folder))) if (generated(folder + '/' + name)) files.push(folder + '/' + name);
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return files;
}

export async function checkBranch(root) {
  const top = path.resolve((await git(root, ['rev-parse', '--show-toplevel'])).trim());
  if (await realpath(top) !== await realpath(root) || (await git(root, ['branch', '--show-current'])).trim() !== 'main') {
    throw new Error('请从发布仓库的 main 分支根目录运行');
  }
  if (await git(root, ['diff', '--cached', '--name-only', '-z'])) throw new Error('暂存区已有改动；请先处理，再重新运行');
  const gitDir = path.resolve(root, (await git(root, ['rev-parse', '--git-dir'])).trim());
  for (const name of ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-apply', 'rebase-merge', 'sequencer']) {
    try {
      await lstat(path.join(gitDir, name));
      throw new Error('Git 有未完成的操作；请先处理冲突，再重新运行');
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
}

export async function releasePlan(root, output) {
  await checkBranch(root);
  const status = lines(await git(root, ['-c', 'status.renames=false', 'status', '--porcelain=v1', '-z', '--untracked-files=all']));
  const changed = [];
  for (const row of status) {
    const mode = row.slice(0, 2), name = row.slice(3);
    if (mode === ' D' && oldSite.test(name)) changed.push({ name, kind: '删除' });
    else if (mode !== '??' && !source(name) && !generated(name)) throw new Error('有非白名单的 Git 变更：' + name + '；请先处理');
    else if ((source(name) || generated(name)) && name !== 'CNAME') {
      changed.push({ name, kind: mode === '??' ? '新增' : mode === ' D' ? '删除' : '修改' });
    } else if (name === 'CNAME') throw new Error('CNAME 有改动；请确认保留原域名配置后再运行');
  }
  const tracked = lines(await git(root, ['ls-files', '--cached', '-z']));
  const deleted = new Set(changed.filter((item) => item.kind === '删除').map((item) => item.name));
  const include = [...new Set([...tracked, ...changed.map((row) => row.name)])].filter((name) => !deleted.has(name));
  const unexpected = include.filter((name) => !source(name) && !generated(name));
  if (unexpected.length) throw new Error('仓库仍有白名单外的跟踪文件：' + unexpected.slice(0, 20).join('、'));
  const assets = output === root ? include.filter(generated) : await listGenerated(output);
  if (output !== root) for (const name of assets) {
    changed.push({ name, kind: tracked.includes(name) ? '修改' : '新增' });
  }
  return { changed, sources: include.filter(source), assets };
}

export async function auditRelease({ root, output, plan, love, copy, password }) {
  const payload = { love, copy, password };
  const issues = output === root ? await auditFiles({ root, files: [...plan.sources, ...plan.assets], ...payload }) :
    [...await auditFiles({ root, files: plan.sources, ...payload }), ...await auditFiles({ root: output, files: plan.assets, ...payload })];
  if (issues.length) throw new AggregateError(issues.map(({ rule, file, message }) =>
    new Error('R-83 第 ' + rule + ' 条，' + file + '：' + message)), '发布前安全检查未通过');
}

export function showPlan(plan) {
  for (const kind of ['新增', '修改', '删除']) {
    const files = plan.changed.filter((item) => item.kind === kind);
    const types = new Map();
    for (const { name } of files) {
      const ext = path.extname(name) || '无后缀';
      types.set(ext, (types.get(ext) ?? 0) + 1);
    }
    console.log(kind + ' ' + files.length + ' 个；' + [...types].map(([ext, n]) => ext + ' ' + n).join('、'));
  }
  for (const { name, kind } of plan.changed.slice(0, 20)) console.log(kind + '  ' + name);
}

export async function commitAndPush(root, plan, setPhase) {
  await checkBranch(root);
  if (!plan.changed.length) return false;
  await new Promise((resolve, reject) => {
    const child = spawn('git', ['add', '--pathspec-from-file=-', '--pathspec-file-nul'], { ...options(root), stdio: ['pipe', 'inherit', 'inherit'] });
    child.once('error', reject);
    child.once('exit', (status) => status === 0 ? resolve() : reject(new Error('git add 失败；请检查文件与暂存区')));
    child.stdin.on('error', reject);
    child.stdin.end(plan.changed.map(({ name }) => name + '\0').join(''), 'utf8');
  });
  const stamp = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeStyle: 'medium' }).format(new Date());
  await git(root, ['commit', '-m', '更新 ' + stamp]);
  setPhase('推送；如果提示远端有新提交或网络错误，请先处理再手动推送，脚本不会拉取或改写历史');
  await git(root, ['push', 'origin', 'main']);
  return true;
}
