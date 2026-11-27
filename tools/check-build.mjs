// R-81、R-83、R-87 至 R-89、R-100 全量与增量构建集成检查
import { strict as assert } from 'node:assert';
import { randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { seed } from '../tests/fixture/seed.mjs';
import { auditFiles } from './audit.mjs';
import { buildSiteData } from './build.mjs';
import { decryptContent } from './crypto.mjs';
import { readContent } from './validate.mjs';

const root = path.resolve(import.meta.dirname, '..');
const fixture = path.join(root, 'tests', 'fixture', 'generated', 'check-build');
const input = path.join(fixture, 'input');
const output = path.join(fixture, 'site');
const password = String(randomInt(1_000_000)).padStart(6, '0');
await seed(input);
const args = { root, input, output, password, prepared: true };
const first = await buildSiteData(args);
const next = await buildSiteData({ ...args, previous: first.parameters });
assert.equal(next.photo.count, 60);
assert.equal(next.audio.count, 1);
assert.equal(next.photo.added + next.audio.added + next.fonts.added, 0);
assert.deepEqual(next.fonts.warnings, []);
assert.equal(next.parameters.salt, first.parameters.salt);
const { love, copy, photos, audio } = await decryptContent(await readFile(path.join(output, 'data.enc')), password, next.parameters);
assert.equal(photos.filter((p) => p.best).length, 8);
assert.equal(photos.filter((p) => p.taken).length, 60);
assert.ok(love.hero.startsWith('media/p/'));
assert.ok(love.playlist[0].file.startsWith('media/a/'));
assert.ok(!Object.hasOwn(love, 'captions'));
assert.equal(love.letters.length, 3);
assert.ok(love.letters[1].body.length > 800);
const base = await readContent(input);
const scan = await auditFiles({
  root: output, love: base.data.value, copy: base.copy.value, password,
  files: ['data.enc', 'crypto.json', 'js/public-copy.js', 'fonts/fonts.css', ...next.fonts.files,
    ...photos.flatMap((p) => [p.s, p.l]), ...audio.flatMap((a) => [a.src, a.cover160, a.cover512])],
});
assert.deepEqual(scan, []);
assert.ok(!copy.public.lock.title.includes(love.names.her));
console.log(JSON.stringify({
  photo: { first: first.photo, second: next.photo },
  audio: { first: first.audio, second: next.audio },
  fonts: { first: first.fonts.added, second: next.fonts.added, files: next.fonts.files.length },
  audit: 'passed',
}, null, 2));
