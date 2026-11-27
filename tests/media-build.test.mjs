// R-87、R-88 增量构建与元数据检查
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, stat, unlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { buildPhotos } from '../tools/build-photos.mjs';
import { buildAudio } from '../tools/build-audio.mjs';
import { runFFmpeg, findFFmpeg } from '../tools/ffmpeg.mjs';

async function setup() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'lb-media-'));
  return { root, input: path.join(root, 'raw'), output: path.join(root, 'output'), cache: path.join(root, 'cache'), secret: randomBytes(32) };
}

test('photo build rotates, strips EXIF, extracts dates, skips unchanged input and prunes outputs', async () => {
  const options = await setup();
  const folder = '2024-02 \u793a \u4f8b';
  const file = '\u2605 portrait.jpg';
  await mkdir(path.join(options.input, folder), { recursive: true });
  const source = path.join(options.input, folder, file);
  await sharp({ create: { width: 800, height: 600, channels: 3, background: '#ce9a65' } })
    .withExif({ IFD2: { DateTimeOriginal: '2024:02:29 07:15:03' } }).withMetadata({ orientation: 6 })
    .jpeg().toFile(source);
  const first = await buildPhotos({ ...options, captions: { [folder + '/' + file]: 'Caption' } });
  assert.equal(first.stats.added, 1);
  const [entry] = first.photos;
  assert.deepEqual([entry.w, entry.h, entry.taken, entry.caption, entry.best], [600, 800, '2024-02-29T07:15:03', 'Caption', true]);
  const thumb = path.join(options.output, entry.s);
  const meta = await sharp(await readFile(thumb)).metadata();
  assert.deepEqual([meta.width, meta.height, meta.exif], [480, 640, undefined]);
  assert.equal((await sharp(Buffer.from(entry.lqip, 'base64')).metadata()).width, 16);
  const before = await stat(thumb);
  assert.equal((await buildPhotos(options)).stats.added, 0);
  assert.equal((await stat(thumb)).mtimeMs, before.mtimeMs);
  await unlink(source);
  assert.equal((await buildPhotos(options)).stats.removed, 1);
  assert.deepEqual(await readdir(path.dirname(thumb)), []);
});

test('audio build transcodes to AAC faststart, makes covers and skips unchanged input', async (t) => {
  const executable = await findFFmpeg();
  if (!executable) return t.skip('FFmpeg is not installed');
  const options = await setup();
  await mkdir(options.input, { recursive: true });
  const song = { file: '\u6d4b \u8bd5.wav', cover: '\u5c01\u9762.jpg' };
  await runFFmpeg(executable, ['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-t', '0.3', path.join(options.input, song.file)]);
  await sharp({ create: { width: 512, height: 512, channels: 3, background: '#a87e48' } }).jpeg().toFile(path.join(options.input, song.cover));
  const first = await buildAudio({ ...options, playlist: [song], executable });
  assert.equal(first.stats.added, 1);
  const [entry] = first.audio;
  const bytes = await readFile(path.join(options.output, entry.src));
  assert.ok(bytes.includes(Buffer.from('mp4a')));
  assert.ok(bytes.indexOf('moov') < bytes.indexOf('mdat'));
  assert.equal((await sharp(await readFile(path.join(options.output, entry.cover512))).metadata()).width, 512);
  assert.equal((await sharp(await readFile(path.join(options.output, entry.cover160))).metadata()).width, 160);
  assert.equal((await buildAudio({ ...options, playlist: [song], executable })).stats.added, 0);
});
