// R-87 照片校验、匿名 WebP、模糊预览和增量构建
import { mkdir, readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { isPhotoName, parseFolder, parsePhotoRef } from './photo-path.mjs';
import { exifDate } from './exif-date.mjs';
import { complete, loadCache, mediaId, prune, saveCache } from './media-cache.mjs';

const cacheFile = 'photos.json';
const outputPattern = /^media\/p\/[a-f0-9]{16}-[sl]\.webp$/;
const pathsFor = (id) => [`media/p/${id}-s.webp`, `media/p/${id}-l.webp`];
const ignore = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);

export async function scanPhotos(input) {
  const entries = [];
  const errors = [];
  let top;
  try { top = await readdir(input, { withFileTypes: true }); }
  catch (error) { if (error.code === 'ENOENT') return { entries, errors }; throw error; }
  for (const folder of top) {
    if (ignore.has(folder.name)) continue;
    if (!folder.isDirectory()) {
      if (folder.isSymbolicLink() || isPhotoName(folder.name)) errors.push({ path: folder.name, message: '照片必须放在对应年月和城市的文件夹中' });
      continue;
    }
    try { parseFolder(folder.name); }
    catch (error) { errors.push({ path: folder.name, message: error.message }); continue; }
    for (const item of await readdir(path.join(input, folder.name), { withFileTypes: true })) {
      if (ignore.has(item.name)) continue;
      const relative = folder.name + '/' + item.name;
      if (!item.isFile()) {
        errors.push({ path: relative, message: '照片文件夹内不得再放子目录或链接' });
        continue;
      }
      try { entries.push(parsePhotoRef(relative)); }
      catch (error) { errors.push({ path: relative, message: error.message }); }
    }
  }
  return { entries, errors };
}

async function convert(source, output, id) {
  const image = sharp(source);
  const meta = await image.metadata();
  const w = meta.autoOrient.width, h = meta.autoOrient.height;
  const [s, l] = pathsFor(id);
  const thumb = w <= h ? { width: 480 } : { height: 480 };
  const large = w >= h ? { width: 1920 } : { height: 1920 };
  const buffer = await image.clone().autoOrient().resize({ width: 16 }).blur(0.8).webp({ quality: 65 }).toBuffer();
  await Promise.all([
    image.clone().autoOrient().resize({ ...thumb, withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(output, s)),
    image.clone().autoOrient().resize({ ...large, withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(output, l)),
  ]);
  return { id, s, l, w, h, lqip: buffer.toString('base64'), taken: exifDate(meta.exif) };
}

export async function buildPhotos({ input, output, cache, secret, captions = {} }) {
  const { entries, errors } = await scanPhotos(input);
  if (errors.length) throw new AggregateError(errors.map((e) => new Error(e.path + '：' + e.message)), '照片目录校验失败');
  const previous = await loadCache(cache, cacheFile, output);
  const map = new Map();
  const photos = [];
  const next = Object.create(null);
  const used = new Set();
  let added = 0, removed = 0, bytes = 0;
  await mkdir(path.join(output, 'media', 'p'), { recursive: true });
  for (const { relative, ym, city, best } of entries) {
    const source = await readFile(path.join(input, ...relative.split('/')));
    const id = mediaId(secret, relative, source);
    const paths = pathsFor(id);
    let image = Object.hasOwn(previous, relative) ? previous[relative] : null;
    if (image?.id !== id || !(await complete(output, paths))) {
      try { image = await convert(source, output, id); }
      catch (error) { throw new Error('照片转换失败；若为 HEIC，请先导出 JPEG 再运行。', { cause: error }); }
      added++;
    }
    const entry = { ...image, ym, city, best, caption: best ? captions[relative] ?? '' : '' };
    next[relative] = image;
    map.set(relative, entry);
    photos.push(entry);
    for (const p of paths) {
      used.add(p);
      bytes += (await stat(path.join(output, p))).size;
    }
  }
  for (const relative of Object.keys(previous)) if (!Object.hasOwn(next, relative)) removed++;
  await prune(output, Object.values(previous).flatMap((m) => [m.s, m.l]), used, outputPattern);
  await saveCache(cache, cacheFile, output, next);
  photos.sort((a, b) => a.ym.localeCompare(b.ym) || (a.taken || a.ym).localeCompare(b.taken || b.ym));
  return { photos, map, stats: { count: photos.length, added, removed, bytes, overBudget: bytes > 300_000_000 } };
}
