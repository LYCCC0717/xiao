// R-20、R-80 至 R-89 只向指定输出和生成缓存写入
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { buildAudio } from './build-audio.mjs';
import { buildFonts } from './build-fonts.mjs';
import { buildPhotos } from './build-photos.mjs';
import { mapContent, writeContent } from './content.mjs';
import { parsePhotoRef } from './photo-path.mjs';
import { validate } from './validate.mjs';

async function ensureKey(dir) {
  const file = path.join(dir, 'secret.key');
  try {
    const key = await readFile(file);
    if (key.length !== 32) throw new Error('secret.key 长度无效；文件未改动');
    return key;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const key = randomBytes(32);
    try { await writeFile(file, key, { flag: 'wx', mode: 0o600 }); }
    catch (exists) { if (exists.code === 'EEXIST') return ensureKey(dir); throw exists; }
    return key;
  }
}

async function exists(dir) {
  try { return (await stat(dir)).isDirectory(); }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}

async function shellSource(root) {
  const result = [await readFile(path.join(root, 'index.html'), 'utf8')];
  async function walk(dir) {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const item = path.join(dir, e.name);
      if (e.isDirectory()) await walk(item);
      else if (e.isFile() && e.name.endsWith('.js') && e.name !== 'public-copy.js') {
        result.push(await readFile(item, 'utf8'));
      }
    }
  }
  await walk(path.join(root, 'js'));
  return result.join('\n');
}

export async function prepareSiteData({ root, input, output, strict = true, prepared = false, validated }) {
  const { love, copy, issues } = validated ?? await validate(input, { strict });
  if (issues.length) {
    throw new AggregateError(issues.map(({ source, field, message }) => new Error(source + ' ' + field + '：' + message)), '数据校验未通过');
  }
  const cache = prepared ? path.join(output, '.cache') : path.join(input, '.cache');
  await mkdir(output, { recursive: true });
  const secret = await ensureKey(prepared ? output : input);
  const captions = Object.fromEntries(Object.entries(love.captions ?? {}).map(([k, value]) => [parsePhotoRef(k).relative, value]));
  const photo = await buildPhotos({ input: path.join(input, 'photos-raw'), output, cache, secret, captions });
  const songs = await buildAudio({ input: path.join(input, 'music-raw'), output, cache, secret, playlist: love.playlist });
  const content = mapContent(love, copy, photo.photos, photo.map, songs.audio, secret);
  const pythonPackages = path.join(root, '.build-tools', 'python');
  const fonts = await buildFonts({
    source: path.join(root, '.build-tools', 'font-source'),
    output,
    cache,
    pythonPackages: await exists(pythonPackages) ? pythonPackages : undefined,
    inputText: JSON.stringify(content),
    shellText: await shellSource(root),
    priorityText: JSON.stringify([love.names, love.startNote, love.vow, love.welcome, copy.public, copy.home, copy.nav]),
  });
  return { photo: photo.stats, audio: songs.stats, fonts, content };
}

export async function buildSiteData({ password, previous, ...options }) {
  const { content, ...stats } = await prepareSiteData(options);
  const parameters = await writeContent(options.output, content, password, previous);
  return { ...stats, parameters };
}
