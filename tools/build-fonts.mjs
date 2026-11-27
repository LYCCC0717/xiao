// R-31、R-89 本地字体分片、许可和字体样式
import { execFile } from 'node:child_process';
import { copyFile, mkdir, readFile, stat, unlink, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { promisify } from 'node:util';
import { complete, loadCache, prune, saveCache } from './media-cache.mjs';

const run = promisify(execFile);
// 国务院《通用规范汉字表》一级字表，按原表顺序保存码点。
const standard = new URL('./common-hanzi.json', import.meta.url);
const ascii = Array.from({ length: 95 }, (_, n) => String.fromCodePoint(n + 32)).join('');
const punctuation = '，。；：！？、“”‘’《》〈〉「」『』【】（）〔〕…—–·〇＊％＋＆・→←×÷✓';
const cacheFile = 'fonts.json';
const allowed = /^fonts\/(?:noto-\d+|mashan|playfair(?:-italic)?)\.woff2$/;
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const unique = (value) => [...new Set(value)];
const charset = (value) => unique(value).filter((ch) => !/[\p{Cc}\p{Cs}]/u.test(ch));
const unicode = (characters) => characters.map((char) => 'U+' + char.codePointAt(0).toString(16).toUpperCase()).join(',');
const families = {
  noto: ['Noto Serif SC', 'normal', '400 900'],
  mashan: ['Ma Shan Zheng', 'normal', '400'],
  playfair: ['Playfair Display', 'normal', '400 900'],
  'playfair-italic': ['Playfair Display', 'italic', '400 700'],
};

function makeCss(name, family, characters) {
  const [label, style, weight] = families[family];
  return [
    '@font-face {',
    `  font-family: '${label}';`,
    `  font-weight: ${weight};`,
    `  font-style: ${style};`,
    '  font-display: swap;',
    `  src: url('./${name}.woff2') format('woff2');`,
    ...(family === 'noto' ? ['  unicode-range: ' + unicode(characters) + ';'] : []),
    '}',
  ].join('\n');
}

export async function buildFonts({ source, output, cache, inputText, shellText = '', priorityText = '', python = 'python', pythonPackages }) {
  const list = charset(JSON.parse(await readFile(standard, 'utf8')).map((n) => String.fromCodePoint(n)).join(''));
  if (list.length !== 3500) throw new Error('一级常用字应为 3500 个不同字符');
  const priority = charset(ascii + punctuation + priorityText);
  const all = charset(priority.join('') + inputText + shellText + list.join(''));
  const playfair = charset(ascii + punctuation);
  const handwriting = charset(ascii + punctuation + inputText + shellText);
  const firstChars = priority.slice(0, 800);
  const base = new Set(firstChars);
  const remaining = all.filter((c) => !base.has(c));
  const chunks = [firstChars];
  for (let i = 0; i < remaining.length; i += 800) chunks.push(remaining.slice(i, i + 800));
  const jobs = [
    ...chunks.map((chars, i) => ['noto-' + i, 'noto', chars, 600_000]),
    ['playfair', 'playfair', playfair, 600_000],
    ['playfair-italic', 'playfair-italic', playfair, 600_000],
    ['mashan', 'mashan', handwriting, 300_000],
  ];
  const folder = path.join(output, 'fonts');
  await mkdir(folder, { recursive: true });
  await mkdir(cache, { recursive: true });
  const previous = await loadCache(cache, cacheFile, output);
  const next = {};
  const css = ['/* R-31 R-89 */'];
  const warnings = [];
  const sourceHash = Object.fromEntries(await Promise.all(Object.keys(families).map(async (key) =>
    [key, digest(await readFile(path.join(source, key + '.ttf')))])));
  let added = 0;
  for (const [name, family, chars, maxSize] of jobs) {
    const destination = `fonts/${name}.woff2`;
    const signature = digest(['1', sourceHash[family], chars.join('')].join('\0'));
    if (previous[destination] !== signature || !(await complete(output, [destination]))) {
      const textFile = path.join(cache, name + '-chars.txt');
      try {
        await writeFile(textFile, chars.join(''), 'utf8');
        await run(python, [
          '-m', 'fontTools.subset', path.join(source, family + '.ttf'),
          '--flavor=woff2', '--output-file=' + path.join(output, destination), '--text-file=' + textFile,
          '--layout-features=*',
        ], {
          windowsHide: true,
          env: pythonPackages ? { ...process.env, PYTHONPATH: path.resolve(pythonPackages) } : process.env,
        });
      } finally {
        try { await unlink(textFile); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
      added++;
    }
    const size = (await stat(path.join(output, destination))).size;
    if (size > maxSize) warnings.push({ file: destination, size, max: maxSize });
    next[destination] = signature;
    css.push(makeCss(name, family, chars));
  }
  const licenses = ['noto', 'playfair', 'mashan'];
  for (const license of licenses) await copyFile(path.join(source, license + '-OFL.txt'), path.join(folder, license + '-OFL.txt'));
  await writeFile(path.join(folder, 'fonts.css'), css.join('\n') + '\n');
  await prune(output, Object.keys(previous), new Set(Object.keys(next)), allowed);
  await saveCache(cache, cacheFile, output, next);
  return { added, files: Object.keys(next), warnings, preload: ['fonts/noto-0.woff2', 'fonts/playfair.woff2', 'fonts/mashan.woff2'] };
}
