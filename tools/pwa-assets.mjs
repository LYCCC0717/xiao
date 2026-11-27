// R-93、R-94 安装图标与构建版本清单
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

async function files(root, directory, allow) {
  const items = await readdir(path.join(root, directory), { withFileTypes: true });
  const result = await Promise.all(items.map((item) => {
    const name = directory + '/' + item.name;
    return item.isDirectory() ? files(root, name, allow) : allow.test(name) ? [name] : [];
  }));
  return result.flat().sort();
}

export async function writePwaManifest(root, assets, version = new Date().toISOString()) {
  const shell = [
    'index.html', 'manifest.webmanifest', 'robots.txt', 'js/public-copy.js',
    ...await files(root, 'css', /\.css$/), ...await files(root, 'js', /(?<!public-copy)\.js$/),
    ...await files(root, 'icons', /\.png$/), ...await files(root, 'vendor', /\.(?:js|css)$/),
    ...await files(assets, 'fonts', /\.(?:woff2|css)$/),
  ];
  await writeFile(path.join(assets, 'sw-assets.js'), '// R-94\nself.LB_VERSION = ' + JSON.stringify(version) +
    ';\nself.LB_SHELL = ' + JSON.stringify([...new Set(shell)]) + ';\n', 'utf8');
}

export async function writeIcons(root) {
  const folder = path.join(root, 'icons');
  await mkdir(folder, { recursive: true });
  const icon = (mask) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    ${mask ? '<rect width="512" height="512" fill="#EDE5D8"/>' : ''}<circle cx="256" cy="256" r="${mask ? 153 : 256}" fill="#6B1E2A"/>
    <text x="256" y="${mask ? 303 : 327}" text-anchor="middle" fill="#FBF8F3" font-family="Georgia, serif" font-style="italic" font-weight="700" font-size="${mask ? 118 : 184}">Us</text>
  </svg>`);
  await Promise.all([['us-192', 192], ['us-512', 512], ['us-mask', 512], ['apple-touch-icon', 180]].map(([name, size]) =>
    sharp(icon(name === 'us-mask')).resize(size, size).png().toFile(path.join(folder, name + '.png'))));
}

if (process.argv[2] === '--icons') await writeIcons(path.resolve(import.meta.dirname, '..'));
