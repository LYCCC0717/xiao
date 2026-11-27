// R-87、R-97 照片目录和引用格式
const forbidden = /[<>:"|?*\x00-\x1f]/;
const badEnd = /[. ]$/;
const extensions = /\.(?:jpe?g|png|heic|heif|webp)$/i;
const windowsDevice = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;
export const isPhotoName = (name) => extensions.test(name);
export const isLeaf = (name) => typeof name === 'string' && name !== '' && !/[\\/]/.test(name) &&
  !forbidden.test(name) && !badEnd.test(name) && !windowsDevice.test(name);

export function parseFolder(value) {
  const match = typeof value === 'string' && /^(\d{4}-(?:0[1-9]|1[0-2])) (\S(?:.*\S)?)$/u.exec(value);
  if (!match || !isLeaf(value) || match[1].startsWith('0000') || /^\.{1,2}$/.test(match[2])) {
    throw new Error('照片文件夹名称应为 YYYY-MM 城市');
  }
  return { ym: match[1], city: match[2] };
}

export function parsePhotoRef(value) {
  const pieces = typeof value === 'string' ? value.replaceAll('\\', '/').split('/') : [];
  if (pieces.length !== 2 || !isLeaf(pieces[1]) || !isPhotoName(pieces[1])) {
    throw new Error('照片引用应为一层文件夹下的受支持图片');
  }
  const [folder, name] = pieces;
  return { ...parseFolder(folder), relative: pieces.join('/'), name, best: name.startsWith('\u2605') };
}
