// R-87、R-88 媒体内容指纹、匿名名称和构建缓存
import { createHash, createHmac } from 'node:crypto';
import { mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

export function mediaId(secret, relative, bytes) {
  const hash = createHash('sha256').update(bytes).digest('hex');
  return createHmac('sha256', secret).update(relative).update('\0').update(hash).digest('hex').slice(0, 16);
}

export async function loadCache(dir, file, output) {
  try {
    const found = JSON.parse(await readFile(path.join(dir, file), 'utf8'));
    return found.v === 1 && found.output === path.resolve(output) ? found.entries ?? {} : {};
  } catch (error) {
    if (error.code === 'ENOENT' || error instanceof SyntaxError) return {};
    throw error;
  }
}

export async function saveCache(dir, file, output, entries) {
  await mkdir(dir, { recursive: true });
  const target = path.join(dir, file);
  const temporary = target + '.tmp';
  await writeFile(temporary, JSON.stringify({ v: 1, output: path.resolve(output), entries }));
  await rename(temporary, target);
}

export async function complete(output, files) {
  const result = await Promise.all(files.map(async (file) => {
    try { return (await stat(path.join(output, file))).size > 0; }
    catch (error) { if (error.code === 'ENOENT') return false; throw error; }
  }));
  return result.every(Boolean);
}

export async function prune(output, previous, current, permitted) {
  for (const file of new Set(previous)) {
    if (!permitted.test(file) || current.has(file)) continue;
    try { await unlink(path.join(output, file)); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
}
