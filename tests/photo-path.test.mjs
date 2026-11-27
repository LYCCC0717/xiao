// R-87、R-103 照片路径解析与非法输入
import assert from 'node:assert/strict';
import test from 'node:test';
import { parseFolder, parsePhotoRef } from '../tools/photo-path.mjs';

test('normalizes Windows separators and preserves spaces, Unicode and the featured mark', () => {
  const folder = '2024-08 \u4e8c \u57ce';
  const name = '\u2605 \u76f8\u7247.JPEG';
  assert.deepEqual(parseFolder(folder), { ym: '2024-08', city: '\u4e8c \u57ce' });
  assert.deepEqual(parsePhotoRef(folder + '\\' + name), {
    ym: '2024-08', city: '\u4e8c \u57ce', relative: folder + '/' + name, name, best: true,
  });
});

test('rejects malformed folders, root files, traversal, nesting and unsupported images', () => {
  for (const invalid of ['2024-13 A', '2024-8 A', '2024-01 ', '2024-01 .', '2024-01 ..']) {
    assert.throws(() => parseFolder(invalid));
  }
  for (const invalid of ['photo.jpg', '../photo.jpg', 'C:/2024-01 A/1.jpg', '2024-01 A/../1.jpg', '2024-01 A/nested/1.jpg', '2024-01 A/1.gif']) {
    assert.throws(() => parsePhotoRef(invalid));
  }
});
