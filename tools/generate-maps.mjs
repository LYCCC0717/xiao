// R-76 将 Natural Earth 公有领域的公开边界整理为本地 SVG 路径
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const read = async (size) => JSON.parse(await readFile(path.join('.build-tools', 'maps-' + size + '.geojson'), 'utf8')).features;
const world = await read('110m');
const cn = (await read('50m')).filter(({ properties }) => ['China', 'Taiwan'].includes(properties.NAME));
const inset = (await read('10m')).filter(({ properties }) => ['Paracel Is.', 'Spratly Is.', 'Scarborough Reef'].includes(properties.NAME));

const cos = Math.cos(35 * Math.PI / 180);
const scale = 380 / ((135.2 - 73.3) * cos);
const china = ([lon, lat]) => [10 + (lon - 73.3) * cos * scale, 16 + (53.6 - lat) * scale];
const sea = ([lon, lat]) => [348 + (lon - 108) * 3.2, 289 - (lat - 3.5) * 3.2];
const earth = ([lon, lat]) => [15 + (lon + 180) * 370 / 360, 17 + (90 - lat) * 236 / 180];
const getPolygons = ({ geometry }) => !geometry ? [] : geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates];

function simplify(points, epsilon) {
  if (points.length < 4) return points;
  const a = points[0], b = points.at(-1);
  const dx = b[0] - a[0], dy = b[1] - a[1], length = dx * dx + dy * dy;
  let most = epsilon ** 2, index = -1;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const factor = length ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / length)) : 0;
    const d = (x - a[0] - factor * dx) ** 2 + (y - a[1] - factor * dy) ** 2;
    if (d > most) { most = d; index = i; }
  }
  if (index < 0) return [a, b];
  return simplify(points.slice(0, index + 1), epsilon).slice(0, -1).concat(simplify(points.slice(index), epsilon));
}

function svgPaths(features, project, epsilon, minorMarks = false) {
  return features.flatMap(getPolygons).map((polygon) => polygon.map((ring) => {
    const points = ring.map(project);
    const line = simplify(points, epsilon);
    const coord = (number) => Number(number.toFixed(1));
    if (line.length < 4) {
      if (!minorMarks) return '';
      const [[x, y]] = line;
      return `M${coord(x)} ${coord(y)}h.6v.6h-.6Z`;
    }
    return 'M' + line.slice(0, -1).map(([x, y]) => coord(x) + ',' + coord(y)).join('L') + 'Z';
  }).join('')).filter(Boolean).join('');
}

await mkdir(path.join('js', 'maps'), { recursive: true });
const write = (name, exports, max) => {
  const data = '// R-76 Natural Earth 公有领域数据，保留原始数据中的轮廓。\n' + Object.entries(exports)
    .map(([key, value]) => 'export const ' + key + ' = ' + JSON.stringify(value) + ';\n').join('');
  if (Buffer.byteLength(data) > max) throw new Error(name + ' exceeds the map data budget');
  return writeFile(path.join('js', 'maps', name + '.js'), data);
};
await Promise.all([
  write('china', { chinaPath: svgPaths(cn, china, .29), insetPath: svgPaths(inset, sea, .12, true) }, 80_000),
  write('world', { worldPath: svgPaths(world, earth, .26) }, 120_000),
]);
