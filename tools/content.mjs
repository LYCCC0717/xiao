// R-80、R-87、R-88 替换原始媒体引用并封装加密数据
import { mkdir, writeFile } from 'node:fs/promises';
import { createHmac } from 'node:crypto';
import path from 'node:path';
import { parsePhotoRef } from './photo-path.mjs';
import { encryptContent } from './crypto.mjs';

export function mapContent(love, copy, photos, lookup, audio, secret) {
  const data = structuredClone(love);
  const resolve = (ref) => ref ? lookup.get(parsePhotoRef(ref).relative)?.l ?? '' : '';
  for (const key of ['events', 'things']) {
    for (const entry of data[key] ?? []) if (entry.photo) entry.photo = resolve(entry.photo);
  }
  for (const entry of [data.lastDate, ...Object.values(data.special ?? {})].filter(Boolean)) {
    if (entry.photo) entry.photo = resolve(entry.photo);
  }
  if (data.hero) data.hero = resolve(data.hero);
  data.playlist = audio.map(({ src, cover160, cover512, title, artist, note }) => ({
    file: src, cover: cover160, cover512, title, artist, note,
  }));
  const cityId = (name) => name && secret ? 'c' + createHmac('sha256', secret).update('city\0' + name).digest('hex').slice(0, 16) : '';
  for (const city of data.cities ?? []) city.id = cityId(city.name);
  photos = photos.map((photo) => ({ ...photo, cityId: cityId(photo.city) }));
  delete data.captions;
  return { love: data, copy, photos, audio };
}

export async function writeContent(output, input, password, previous) {
  const { parameters, bytes } = await encryptContent(input, password, previous);
  await mkdir(path.join(output, 'js'), { recursive: true });
  const publicCopy = JSON.stringify(input.copy.public ?? {}, null, 2);
  await Promise.all([
    writeFile(path.join(output, 'data.enc'), bytes),
    writeFile(path.join(output, 'crypto.json'), JSON.stringify(parameters, null, 2) + '\n'),
    writeFile(path.join(output, 'js', 'public-copy.js'), '// R-80\nexport const PUBLIC_COPY = ' + publicCopy + ';\n'),
  ]);
  return parameters;
}
