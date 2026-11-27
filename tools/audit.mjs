// R-22、R-83 发布文件安全审计
import { lstat, readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const commandFiles = new Set(['更新网站.bat', '预览网站.bat']);
const mediaName = /^media\/(?:p\/[a-f0-9]{16}-[sl]\.webp|a\/[a-f0-9]{16}(?:\.m4a|-(?:160|512)\.webp))$/;
const sourceName = /\p{Script=Han}|(?:^|[^\d])(?:19|20)\d{2}(?:(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01]))?(?!\d)|(?:^|[^a-z])(?:IMG_|DSC_|PXL_|VID_)/iu;
const textExt = /\.(?:html?|css|m?js|cjs|json|txt|md|svg|xml|webmanifest|ya?ml|bat|ps1|py)$/iu;
const knownImage = /\.(?:jpe?g|png|webp|heic|heif|tiff?|avif|gif)$/i;
const forbiddenPath = /(?:^|\/)(?:private(?:\/|$)|\.env(?:[./]|$)|secret\.key(?:\/|$))/i;
const publicCopyPath = 'js/public-copy.js';

function strings(input) {
  if (typeof input === 'string') return [input];
  if (!input || typeof input !== 'object') return [];
  return Object.values(input).flatMap(strings);
}

function needles(love, copy) {
  const identifiers = [...strings(love.names), ...(Array.isArray(love.cities) ? love.cities.map((c) => c?.name) : [])];
  const { public: publicCopy, ...privateCopy } = copy;
  const phrases = [...strings(love), ...strings(privateCopy)].flatMap((value) =>
    value.split(/[。！？；!?;\r\n]/u).map((s) => s.trim()).filter((s) => (s.match(/\p{Script=Han}/gu)?.length ?? 0) >= 6));
  return [...new Set([...identifiers, ...phrases].filter((s) => typeof s === 'string' && s.trim()))];
}

function resemblesImage(bytes) {
  const start = bytes.subarray(0, 16);
  return start[0] === 0xff && start[1] === 0xd8 || start[0] === 0x89 && start.toString('ascii', 1, 4) === 'PNG' ||
    /^(?:GIF8|II\*|MM\x00)/.test(start.toString('ascii')) || start.toString('ascii', 8, 12) === 'WEBP' ||
    /^(?:avif|avis|heic|heix|heif|mif1|msf1)$/.test(start.toString('ascii', 8, 12));
}

export async function auditFiles({ root, files, love = {}, copy = {}, password, maxFile = 20_000_000, maxTotal = 900_000_000 }) {
  const base = await realpath(root);
  const privateStrings = needles(love, copy);
  const issues = [];
  let total = 0;
  const add = (rule, file, message) => issues.push({ rule, file, message });
  for (const raw of new Set(files)) {
    const file = raw.replaceAll('\\', '/');
    if (forbiddenPath.test(file) || file.split('/').some((p) => !p || p === '.' || p === '..') || path.win32.isAbsolute(file) || file.includes(':')) {
      add(1, file, '禁止提交该路径');
      continue;
    }
    if (!commandFiles.has(file) && !mediaName.test(file) && file.split('/').some((p) => sourceName.test(p))) {
      add(4, file, '路径含姓名原始特征、中文或日期');
    }
    const full = path.join(base, ...file.split('/'));
    const info = await lstat(full);
    const resolved = await realpath(full);
    if (!info.isFile() || path.relative(base, resolved) !== path.relative(base, full)) {
      add(1, file, '不是发布目录内的普通文件');
      continue;
    }
    total += info.size;
    if (info.size > maxFile) {
      add(5, file, '单文件超出大小上限');
      continue;
    }
    const bytes = await readFile(full);
    const image = resemblesImage(bytes) || knownImage.test(file) && bytes.length > 0;
    if (image) {
      try {
        const m = await sharp(bytes).metadata();
        if (m.exif || m.iptc || m.xmp || m.xmpAsString || m.tifftagPhotoshop) add(3, file, '图像仍含元数据');
      } catch {
        add(3, file, '无法验证图像元数据');
      }
    }
    const asText = textExt.test(file) || !image && !bytes.includes(0) && !bytes.includes(0xff);
    if (asText) {
      const content = bytes.toString('utf8');
      if (file !== publicCopyPath && privateStrings.some((s) => content.includes(s))) add(2, file, '检测到明文内容');
      if (password && content.includes(password)) add(6, file, '检测到当次密码');
    }
  }
  if (total > maxTotal) add(5, '.', '发布文件总量超出上限');
  return issues;
}
