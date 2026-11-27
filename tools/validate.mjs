// R-97、R-120、R-130 发布前数据校验，只读取用户输入
import { lstat } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseDate } from '../js/lib/dates.js';
import { scanPhotos } from './build-photos.mjs';
import { isLeaf, parsePhotoRef } from './photo-path.mjs';
import { copyRules } from './copy-rules.mjs';

const map = (value) => value && typeof value === 'object' && !Array.isArray(value);
const integer = (v) => Number.isSafeInteger(v) && v >= 0;
const specialTypes = ['anniversary', 'herBirthday', 'hundred', 'myBirthday', 'valentine', 'd520', 'qixi'];
const length = (s) => [...s].length;

async function ordinaryFile(full) {
  try { return (await lstat(full)).isFile(); }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}

export async function readContent(input) {
  const load = async (file, symbol) => {
    const absolute = path.join(input, file);
    try {
      if (!(await ordinaryFile(absolute))) return { error: '文件不存在或不是普通文件' };
      const module = await import(pathToFileURL(absolute).href);
      return map(module[symbol]) ? { value: module[symbol] } : { error: '缺少对象导出 ' + symbol };
    } catch {
      return { error: '无法加载模块；请检查是否使用正确的 JS 模块语法' };
    }
  };
  const [data, copy] = await Promise.all([load('data.js', 'LOVE'), load('copy.js', 'COPY')]);
  return { data, copy };
}

export async function validate(input, { strict = true } = {}) {
  const { data, copy } = await readContent(input);
  const love = data.value ?? {};
  const words = copy.value ?? {};
  const issues = [];
  const add = (source, field, message) => issues.push({ source, field, message });
  const problem = (field, message) => add('data.js', field, message);
  const photos = await scanPhotos(path.join(input, 'photos-raw'));
  for (const item of photos.errors) add('photos-raw', item.path, item.message);
  const refs = new Set(photos.entries.map((item) => item.relative));
  const present = (value) => value !== undefined && value !== null && value !== '';
  const object = (value, field, required = strict) => {
    if (!map(value)) {
      if (present(value) || required) problem(field, '应为对象');
      return {};
    }
    return value;
  };
  const str = (value, field, { required = false, max, min = 0 } = {}) => {
    if (!present(value)) { if (required) problem(field, '不能为空'); return; }
    if (typeof value !== 'string') { problem(field, '应为字符串'); return; }
    if (length(value) < min || (max != null && length(value) > max)) problem(field, '字符数应在 ' + min + ' 到 ' + (max ?? '不限') + ' 之间');
  };
  const date = (value, field, { required = false, month = false, birthday = false } = {}) => {
    if (!present(value)) { if (required) problem(field, '日期不能为空'); return; }
    const normalized = typeof value === 'string' && (birthday ? value.replace(/^0000-/, '2000-') : value);
    if (parseDate(normalized)) return;
    if (month && typeof normalized === 'string' && /^\d{4}-\d{2}$/.test(normalized) && parseDate(normalized + '-01')) return;
    problem(field, month ? '应为 YYYY-MM-DD 或 YYYY-MM' : '应为有效的 YYYY-MM-DD');
  };
  const ref = (value, field, featured = false) => {
    if (!present(value)) return;
    try {
      const photo = parsePhotoRef(value);
      if (featured && !photo.best) problem(field, '说明只能给精选照片');
      if (!refs.has(photo.relative)) problem(field, '在 photos-raw 下找不到引用的照片');
    } catch (error) { problem(field, error.message); }
  };
  const each = async (key, fn) => {
    if (!Array.isArray(love[key])) {
      if (present(love[key]) || strict) problem(key, '应为数组');
      return;
    }
    for (const [i, value] of love[key].entries()) await fn(value, key + ' 第 ' + (i + 1) + ' 条');
  };
  if (data.error) add('data.js', 'LOVE', data.error);
  else {
    const names = object(love.names, 'names');
    const both = ['me', 'her'];
    for (const name of both) str(names[name], 'names.' + name, { required: strict });
    date(love.start, 'start', { required: strict });
    str(love.startNote, 'startNote', { max: 15 });
    str(typeof love.vow === 'string' ? love.vow.replace(/ /g, '') : love.vow, 'vow', { min: 8, max: 10 });
    str(love.welcome, 'welcome', { max: 14 });
    const birthdays = object(love.birthdays, 'birthdays');
    for (const name of both) date(birthdays[name], 'birthdays.' + name, { birthday: true });
    ref(love.hero, 'hero');
    await each('dates', (v, key) => date(v, key, { required: true }));
    await each('events', (v, key) => {
      const e = object(v, key, true);
      date(e.date, key + '：date', { required: true });
      str(e.title, key + '：title', { required: true });
      for (const name of ['place', 'story']) str(e[name], key + '：' + name);
      if (present(e.key) && typeof e.key !== 'boolean') problem(key + '：key', '应为布尔值');
      ref(e.photo, key + '：photo');
    });
    const last = object(love.lastDate, 'lastDate', false);
    date(last.date, 'lastDate.date');
    for (const key of ['place', 'note']) str(last[key], 'lastDate.' + key);
    ref(last.photo, 'lastDate.photo');
    await each('cities', (v, key) => {
      const c = object(v, key, true);
      for (const name of ['name', 'country']) str(c[name], key + '：' + name, { required: true });
      str(c.story, key + '：story');
      for (const [name, max] of [['lon', 180], ['lat', 90]]) {
        if (!Number.isFinite(c[name]) || Math.abs(c[name]) > max) problem(key + '：' + name, '坐标无效');
      }
      if (present(c.label) && !['left', 'right', 'top', 'bottom'].includes(c.label)) problem(key + '：label', '方向无效');
      if (present(c.visits) && !integer(c.visits)) problem(key + '：visits', '应为非负整数或 null');
    });
    for (const [key, caption] of Object.entries(object(love.captions, 'captions', false))) {
      ref(key, 'captions', true);
      str(caption, 'captions', { max: 30 });
    }
    await each('things', (v, key) => {
      const item = object(v, key, true);
      date(item.date, key + '：date', { required: true, month: true });
      str(item.text, key + '：text', { required: true });
      ref(item.photo, key + '：photo');
    });
    await each('playlist', async (v, key) => {
      const song = object(v, key, true);
      for (const name of ['title', 'artist', 'note']) str(song[name], key + '：' + name, { required: name === 'title' });
      for (const name of ['file', 'cover']) {
        const value = song[name];
        if (name === 'cover' && !present(value)) continue;
        if (!isLeaf(value) || !(await ordinaryFile(path.join(input, 'music-raw', value)))) {
          problem(key + '：' + name, '在 music-raw 下找不到有效的文件名');
        }
      }
    });
    const counts = object(love.stats, 'stats', false);
    for (const name of ['movies', 'meals']) if (present(counts[name]) && !integer(counts[name])) problem('stats.' + name, '应为非负整数');
    await each('wishes', (v, key) => {
      const item = object(v, key, true);
      str(item.text, key + '：text', { required: true });
      if (typeof item.done !== 'boolean') problem(key + '：done', '应为布尔值');
      date(item.doneDate, key + '：doneDate');
    });
    const numbers = new Set();
    await each('letters', (v, key) => {
      const letter = object(v, key, true);
      if (!integer(letter.no) || letter.no === 0 || numbers.has(letter.no)) problem(key + '：no', '应为不重复的正整数');
      else numbers.add(letter.no);
      date(letter.date, key + '：date', { required: true });
      for (const name of ['title', 'to', 'from', 'body']) str(letter[name], key + '：' + name, { required: name === 'body' });
    });
    const specialized = object(love.special, 'special');
    for (const [i, type] of specialTypes.entries()) {
      const prefix = 'special.' + type;
      const item = object(specialized[type], prefix);
      const allowed = new Set(['n', 'd', 'me', 'her']);
      for (const name of ['name', 'wish']) {
        const value = item[name];
        str(value, prefix + '.' + name, { required: strict, max: name === 'wish' ? i < 2 ? 24 : 18 : undefined });
        if (typeof value === 'string' && [...value.matchAll(/\{(\w+)\}/g)].some((m) => !allowed.has(m[1]))) {
          problem(prefix + '.' + name, '含不支持的变量');
        }
      }
      if (i < 2) ref(item.photo, prefix + '.photo');
      else if (present(item.photo)) problem(prefix + '.photo', '仅完整版特别日可配置照片');
    }
  }
  const copyError = (key, message) => add('copy.js', key, message);
  const ids = [...Object.values(map(love.names) ? love.names : {}), ...(Array.isArray(love.cities) ? love.cities.map((c) => c?.name) : [])]
    .filter((value) => typeof value === 'string' && value.trim());
  if (copy.error) copyError('COPY', copy.error);
  else {
    function verify(rules, content, keys = []) {
      for (const [key, rule] of Object.entries(rules)) {
        const next = [...keys, key];
        const field = next.join('.');
        const value = content?.[key];
        if (!Object.hasOwn(rule, 'placeholders')) { verify(rule, value, next); continue; }
        if (!present(value)) {
          if (strict && !rule.optional) copyError(field, '不能为空');
          continue;
        }
        if (typeof value !== 'string') { copyError(field, '应为字符串'); continue; }
        if (rule.max != null && length(value) > rule.max) copyError(field, '字符数不能超过 ' + rule.max);
        const placeholders = [...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
        if (placeholders.sort().join(',') !== [...rule.placeholders].sort().join(',')) copyError(field, '模板变量与规范不一致');
        if (next[0] === 'public' && (ids.some((id) => value.includes(id)) || /\d{4}[-/.年]\d{1,2}|\d{1,2}月\d{1,2}日/u.test(value))) {
          copyError(field, '公开文案不应包含私人称呼、城市或日期');
        }
      }
    }
    verify(copyRules, words);
  }
  return { love, copy: words, issues };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const result = await validate(path.resolve(process.argv[2] ?? 'private'));
  for (const { source, field, message } of result.issues) console.error(`${source} ${field}：${message}`);
  if (result.issues.length) process.exitCode = 1;
  else console.log('数据校验通过');
}
