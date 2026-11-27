// R-88 音频和封面增量转换
import { lstat, mkdir, readFile, rename, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { complete, loadCache, mediaId, prune, saveCache } from './media-cache.mjs';
import { isLeaf } from './photo-path.mjs';
import { findFFmpeg, runFFmpeg } from './ffmpeg.mjs';

const outputPattern = /^media\/a\/[a-f0-9]{16}(?:\.m4a|-(?:512|160)\.webp)$/;
const cacheFile = 'audio.json';

async function readInput(input, name) {
  if (!isLeaf(name)) throw new Error('音频和封面须使用原始目录中的单个文件名');
  const full = path.join(input, name);
  const info = await lstat(full);
  if (!info.isFile()) throw new Error('音频或封面不是普通文件');
  return { full, bytes: await readFile(full) };
}

async function converted(executable, source, destination) {
  const temporary = destination + '.tmp.m4a';
  try {
    await runFFmpeg(executable, [
      '-i', source, '-map', '0:a:0', '-map_metadata', '-1', '-map_metadata:s:a', '-1', '-map_chapters', '-1',
      '-vn', '-sn', '-dn', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', temporary,
    ]);
    await rename(temporary, destination);
  } catch (error) {
    try { await unlink(temporary); } catch (cleanup) { if (cleanup.code !== 'ENOENT') throw cleanup; }
    throw new Error('FFmpeg 无法转码这首音频', { cause: error });
  }
}

export async function buildAudio({ input, output, cache, secret, playlist = [], executable }) {
  const previous = await loadCache(cache, cacheFile, output);
  const next = Object.create(null);
  const used = new Set();
  const audio = [];
  let added = 0, bytes = 0;
  await mkdir(path.join(output, 'media', 'a'), { recursive: true });
  for (const { file, cover, title, artist, note } of playlist) {
    const asset = await readInput(input, file);
    const id = mediaId(secret, file, asset.bytes);
    const src = `media/a/${id}.m4a`;
    let changed = false;
    if (!(await complete(output, [src]))) {
      executable ??= await findFFmpeg();
      await converted(executable, asset.full, path.join(output, src));
      changed = true;
    }
    let cover160 = '', cover512 = '';
    if (cover) {
      const coverAsset = await readInput(input, cover);
      const coverId = mediaId(secret, cover, coverAsset.bytes);
      cover160 = `media/a/${coverId}-160.webp`;
      cover512 = `media/a/${coverId}-512.webp`;
      for (const [size, target] of [[160, cover160], [512, cover512]]) {
        if (!(await complete(output, [target]))) {
          await sharp(coverAsset.bytes).autoOrient().resize(size, size, { fit: 'cover' }).webp({ quality: 80 })
            .toFile(path.join(output, target));
          changed = true;
        }
      }
    }
    if (changed) added++;
    next[file] = { src, cover160, cover512 };
    audio.push({ id, src, cover160, cover512, title, artist, note });
    for (const entry of [src, cover160, cover512].filter(Boolean)) {
      if (!used.has(entry)) bytes += (await stat(path.join(output, entry))).size;
      used.add(entry);
    }
  }
  await prune(output, Object.values(previous).flatMap((m) => [m.src, m.cover160, m.cover512]), used, outputPattern);
  await saveCache(cache, cacheFile, output, next);
  const removed = Object.keys(previous).filter((name) => !Object.hasOwn(next, name)).length;
  return { audio, stats: { count: audio.length, added, removed, bytes } };
}
