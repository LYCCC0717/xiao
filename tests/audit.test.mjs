// R-83、R-103 发布扫描各项拦截测试
import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { auditFiles } from '../tools/audit.mjs';

const sentence = '\u7279\u5b9a\u7684\u6d4b\u8bd5\u53e5\u5b50';
const person = '\u67d0\u4eba';
const pwd = String(randomInt(1_000_000)).padStart(6, '0');
async function sandbox(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'lb-audit-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return {
    root,
    async put(name, bytes) {
      const target = path.join(root, name);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, bytes);
      return name;
    },
  };
}
const rules = (issues) => issues.map((issue) => issue.rule);

test('rejects private paths, env files and key', async (t) => {
  const { root, put } = await sandbox(t);
  const files = await Promise.all(['private/info.txt', 'tools/.env.local', 'secret.key'].map((p) => put(p, 'a')));
  assert.equal((await auditFiles({ root, files })).filter((x) => x.rule === 1).length, 3);
});
test('rejects private names, cities and sentences in source text', async (t) => {
  const { root, put } = await sandbox(t);
  const files = [await put('one.js', person), await put('two.js', sentence)];
  const issues = await auditFiles({ root, files, love: { names: { her: person } }, copy: { home: { title: sentence } } });
  assert.equal(issues.filter((x) => x.rule === 2).length, 2);
});
test('rejects metadata in an image, including under an unexpected extension', async (t) => {
  const { root, put } = await sandbox(t);
  const bytes = await sharp({ create: { width: 32, height: 32, channels: 3, background: 'red' } })
    .withExif({ IFD0: { Artist: 'fixture' }, IFD2: { DateTimeOriginal: '2024:02:29 12:00:00' } }).jpeg().toBuffer();
  const files = [await put('picture.bin', bytes)];
  assert.ok(rules(await auditFiles({ root, files })).includes(3));
});
test('rejects original filenames, allowing the two specified commands and valid HMAC paths', async (t) => {
  const { root, put } = await sandbox(t);
  const files = await Promise.all(['photo-20241201.jpg','IMG_123.jpg','\u539f.jpg','\u66f4\u65b0\u7f51\u7ad9.bat','media/p/aa2024aa8145aabc-s.webp'].map((p) => put(p, '')));
  const issues = await auditFiles({ root, files });
  assert.equal(issues.filter((x) => x.rule === 4).length, 3);
});
test('rejects individual and total size over the configured limits', async (t) => {
  const { root, put } = await sandbox(t);
  const files = [await put('a.txt', '1234'), await put('b.txt', '12345')];
  const issues = await auditFiles({ root, files, maxFile: 4, maxTotal: 8 });
  assert.equal(issues.filter((x) => x.rule === 5).length, 2);
});
test('rejects exact password in text, including public copy, without disclosing it', async (t) => {
  const { root, put } = await sandbox(t);
  const files = [await put('js/public-copy.js', `const x = '${pwd}';`)];
  const issues = await auditFiles({ root, files, password: pwd });
  assert.ok(rules(issues).includes(6));
  assert.ok(!JSON.stringify(issues).includes(pwd));
});
